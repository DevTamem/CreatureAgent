import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createServer, type CreatureServer } from '../server.js';
import { runMigrations } from '../db/migrations/runner.js';
import { migrations } from '../db/migrations/index.js';

describe('P08.3 Task & Persistence Integration Tests', () => {
  let server: CreatureServer;
  let tempDir: string | null = null;

  beforeEach(() => {
    server = createServer({ nodeEnv: 'test', databasePath: ':memory:', port: 0 });
  });

  afterEach(async () => {
    await server.stop();
    if (tempDir && fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
      tempDir = null;
    }
  });

  it('enforces valid task state transitions and rejects illegal transitions', async () => {
    const taskRes = await request(server.app)
      .post('/api/tasks')
      .send({ title: 'Transition Test Task', description: 'Verify state machine' });
    expect(taskRes.status).toBe(201);
    const taskId = taskRes.body.id as string;

    // Illegal jump: pending -> completed directly via PATCH must fail with 400 INVALID_TRANSITION
    const illegalJump = await request(server.app)
      .patch(`/api/tasks/${taskId}`)
      .send({ status: 'completed' });
    expect(illegalJump.status).toBe(400);
    expect(illegalJump.body.code).toBe('INVALID_TRANSITION');

    // Invalid status query filter on GET /api/tasks must fail with 400 VALIDATION_ERROR
    const badFilter = await request(server.app).get('/api/tasks?status=not_a_valid_status');
    expect(badFilter.status).toBe(400);
    expect(badFilter.body.code).toBe('VALIDATION_ERROR');
  });

  it('covers assignment errors (missing agent, archived agent, busy agent, in-progress reassignment)', async () => {
    const activeAgent = await server.agentService.createAgent({
      id: 'agent-assign-1',
      name: 'Active Worker'
    });
    const archivedAgent = await server.agentService.createAgent({
      id: 'agent-archived-1',
      name: 'Archived Worker'
    });
    await server.agentService.archiveAgent(archivedAgent.id);

    const t1Res = await request(server.app)
      .post('/api/tasks')
      .send({ title: 'Task 1' });
    const t2Res = await request(server.app)
      .post('/api/tasks')
      .send({ title: 'Task 2' });

    const task1Id = t1Res.body.id as string;
    const task2Id = t2Res.body.id as string;

    // 1. Assign to non-existent agent -> 404 AGENT_NOT_FOUND
    const missingRes = await request(server.app)
      .post(`/api/tasks/${task1Id}/assign`)
      .send({ agentId: 'agent-ghost' });
    expect(missingRes.status).toBe(404);
    expect(missingRes.body.code).toBe('AGENT_NOT_FOUND');

    // 2. Assign to archived agent -> 404 AGENT_NOT_FOUND
    const archivedRes = await request(server.app)
      .post(`/api/tasks/${task1Id}/assign`)
      .send({ agentId: archivedAgent.id });
    expect(archivedRes.status).toBe(404);
    expect(archivedRes.body.code).toBe('AGENT_NOT_FOUND');

    // 3. Assign task 1 to activeAgent, confirm prompt, and start execution
    await request(server.app)
      .post(`/api/tasks/${task1Id}/assign`)
      .send({ agentId: activeAgent.id })
      .expect(200);
    await request(server.app)
      .post(`/api/tasks/${task1Id}/confirm-prompt`)
      .send({})
      .expect(200);
    await request(server.app)
      .post(`/api/tasks/${task1Id}/execute`)
      .send({ mockScenario: 'input_echo' })
      .expect(200);

    // 4. Reassigning an in-progress task -> 409 TASK_CONFLICT
    const reassignInProgress = await request(server.app)
      .post(`/api/tasks/${task1Id}/assign`)
      .send({ agentId: null });
    expect(reassignInProgress.status).toBe(409);
    expect(reassignInProgress.body.code).toBe('TASK_CONFLICT');

    // 5. Assigning another task to the busy agent -> 409 AGENT_BUSY
    const busyAssign = await request(server.app)
      .post(`/api/tasks/${task2Id}/assign`)
      .send({ agentId: activeAgent.id });
    expect(busyAssign.status).toBe(409);
    expect(busyAssign.body.code).toBe('AGENT_BUSY');

    await request(server.app).post(`/api/tasks/${task1Id}/cancel`).expect(200);
  });

  it('persists prompt snapshot, blocks unconfirmed execution, and supports cancel -> retry -> multi-attempt execution', async () => {
    const agent = await server.agentService.createAgent({
      id: 'agent-retry-flow',
      name: 'Retry Flow Bot'
    });

    const createRes = await request(server.app)
      .post('/api/tasks')
      .send({
        title: 'Harden SQLite WAL & Backups',
        description: 'Special chars: `$(whoami)` && rm -rf / ; "quotes" \'single\' 日本語',
        assignedAgentId: agent.id
      })
      .expect(201);
    const taskId = createRes.body.id as string;

    // 1. Execution before confirmation is blocked (400 TASK_UNCONFIRMED)
    const unconfirmedExec = await request(server.app)
      .post(`/api/tasks/${taskId}/execute`)
      .send({});
    expect(unconfirmedExec.status).toBe(400);
    expect(unconfirmedExec.body.code).toBe('TASK_UNCONFIRMED');

    // 2. Preview prompt and confirm
    const previewRes = await request(server.app)
      .get(`/api/tasks/${taskId}/preview-prompt`)
      .expect(200);
    expect(previewRes.body.prompt).toContain('`$(whoami)` && rm -rf /');

    const confirmRes = await request(server.app)
      .post(`/api/tasks/${taskId}/confirm-prompt`)
      .send({})
      .expect(200);
    expect(confirmRes.body.promptSnapshot).toBe(previewRes.body.prompt);
    expect(confirmRes.body.previewConfirmedAt).not.toBeNull();

    // 3. First attempt: fails with non-zero exit code
    const exit1Promise = new Promise<void>((resolve) => {
      server.events.on('task:attempt_failed', (evt) => {
        if (evt.taskId === taskId) resolve();
      });
    });

    await request(server.app)
      .post(`/api/tasks/${taskId}/execute`)
      .send({ mockScenario: 'nonzero_exit', mockOptions: { exitCode: 2 } })
      .expect(200);

    await exit1Promise;
    await new Promise((r) => setTimeout(r, 25));

    const failedTaskRes = await request(server.app).get(`/api/tasks/${taskId}`).expect(200);
    expect(failedTaskRes.body.status).toBe('failed');

    // 4. Retry task back to pending, then run second attempt to completion
    const retryRes = await request(server.app)
      .post(`/api/tasks/${taskId}/retry`)
      .expect(200);
    expect(retryRes.body.status).toBe('pending');
    // Prompt snapshot remains preserved across retry
    expect(retryRes.body.promptSnapshot).toBe(previewRes.body.prompt);

    const exit2Promise = new Promise<void>((resolve) => {
      server.events.on('task:attempt_completed', (evt) => {
        if (evt.taskId === taskId) resolve();
      });
    });

    await request(server.app)
      .post(`/api/tasks/${taskId}/execute`)
      .send({ mockScenario: 'success' })
      .expect(200);

    await exit2Promise;
    await new Promise((r) => setTimeout(r, 25));

    const completedTaskRes = await request(server.app).get(`/api/tasks/${taskId}`).expect(200);
    expect(completedTaskRes.body.status).toBe('completed');

    // Verify both attempts are preserved in attempt history
    const attemptsRes = await request(server.app)
      .get(`/api/tasks/${taskId}/attempts`)
      .expect(200);
    expect(attemptsRes.body).toHaveLength(2);
    expect(attemptsRes.body[0].status).toBe('failed');
    expect(attemptsRes.body[0].exitCode).toBe(2);
    expect(attemptsRes.body[0].promptSnapshot).toBe(previewRes.body.prompt);
    expect(attemptsRes.body[1].status).toBe('completed');
    expect(attemptsRes.body[1].exitCode).toBe(0);
  });

  it('reconciles stale in-progress tasks and running attempts on server restart and allows restoration/retry', async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'creature-p08-tasks-'));
    const dbPath = path.join(tempDir, 'tasks_restart.db');

    // 1. Server 1: start a task execution so task is 'in_progress' and attempt is 'running'
    const server1 = createServer({ nodeEnv: 'test', databasePath: dbPath, port: 0 });
    await server1.start();

    const agent = await server1.agentService.createAgent({
      id: 'agent-persist-1',
      name: 'Persistent Worker'
    });

    const task = await server1.taskService.createTask({
      id: 'task-interrupted-1',
      title: 'Long running refactoring task',
      description: 'Interrupted by server restart',
      assignedAgentId: agent.id
    });
    await server1.taskService.confirmPrompt(task.id);
    const { attempt } = await server1.taskService.executeTask(task.id, {
      mockScenario: 'input_echo'
    });

    expect((await server1.taskService.getTask(task.id)).status).toBe('in_progress');
    expect((await server1.taskService.listAttempts(task.id))[0].status).toBe('running');

    // Simulate server termination without cancelling the task first
    await server1.stop();

    // 2. Server 2: opens the same DB and reconciles stale agent + stale task/attempt
    const server2 = createServer({ nodeEnv: 'test', databasePath: dbPath, port: 0 });
    try {
      await server2.start();

      // Verify migrations are idempotent on re-run
      const reRunResult = runMigrations(server2.dbManager.getDb(), migrations);
      expect(reRunResult.appliedCount).toBe(0);

      // Agent is reconciled to stopped
      const restoredAgent = await server2.agentService.getAgent(agent.id);
      expect(restoredAgent?.status).toBe('stopped');
      expect(restoredAgent?.processStatus).toBe('stopped');
      expect(restoredAgent?.currentTaskId).toBeNull();
      expect(restoredAgent?.currentSessionId).toBeNull();

      // Task is reconciled from in_progress -> failed with reconciledOnStartup metadata
      const restoredTask = await server2.taskService.getTask(task.id);
      expect(restoredTask.status).toBe('failed');
      expect(restoredTask.completedAt).not.toBeNull();
      expect(restoredTask.resultMetadata?.reconciledOnStartup).toBe(true);
      expect(restoredTask.resultMetadata?.error).toContain('Server restarted');

      // Attempt is reconciled from running -> failed
      const restoredAttempts = await server2.taskService.listAttempts(task.id);
      expect(restoredAttempts).toHaveLength(1);
      expect(restoredAttempts[0].id).toBe(attempt.id);
      expect(restoredAttempts[0].status).toBe('failed');
      expect(restoredAttempts[0].endedAt).not.toBeNull();
      expect(restoredAttempts[0].errorMessage).toContain('Server restarted');

      // Restored task can be retried and executed to completion on Server 2
      const retried = await server2.taskService.retryTask(task.id);
      expect(retried.status).toBe('pending');

      const completedPromise = new Promise<void>((resolve) => {
        server2.events.on('task:attempt_completed', (evt) => {
          if (evt.taskId === task.id) resolve();
        });
      });

      await server2.taskService.executeTask(task.id, { mockScenario: 'success' });
      await completedPromise;
      await new Promise((r) => setTimeout(r, 25));

      const finalTask = await server2.taskService.getTask(task.id);
      expect(finalTask.status).toBe('completed');

      const finalAttempts = await server2.taskService.listAttempts(task.id);
      expect(finalAttempts).toHaveLength(2);
      expect(finalAttempts[1].status).toBe('completed');
    } finally {
      await server2.stop();
    }
  });
});
