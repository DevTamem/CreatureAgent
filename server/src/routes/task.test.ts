import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createServer, type CreatureServer } from '../server.js';

describe('Task REST API (P07.2, P07.3, P07.4)', () => {
  let server: CreatureServer;

  beforeEach(() => {
    server = createServer({ nodeEnv: 'test', databasePath: ':memory:' });
  });

  afterEach(async () => {
    await server.stop();
  });

  describe('POST /api/tasks & GET /api/tasks', () => {
    it('creates a task with valid payload and retrieves it via GET', async () => {
      const createRes = await request(server.app)
        .post('/api/tasks')
        .send({
          title: 'Implement task runner',
          description: 'Build robust execution coordination'
        });

      expect(createRes.status).toBe(201);
      expect(createRes.body.id).toMatch(/^task-/);
      expect(createRes.body.title).toBe('Implement task runner');
      expect(createRes.body.status).toBe('pending');

      const getRes = await request(server.app).get(`/api/tasks/${createRes.body.id}`);
      expect(getRes.status).toBe(200);
      expect(getRes.body.id).toBe(createRes.body.id);

      const listRes = await request(server.app).get('/api/tasks');
      expect(listRes.status).toBe(200);
      expect(listRes.body).toHaveLength(1);
    });

    it('rejects invalid task creation with 400 validation error', async () => {
      const res = await request(server.app)
        .post('/api/tasks')
        .send({
          title: '   ' // empty after trim
        });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    });

    it('filters tasks by status and assignedAgentId', async () => {
      const agent = await server.agentService.createAgent({ name: 'FilterBot' });

      await request(server.app).post('/api/tasks').send({
        title: 'Task A',
        assignedAgentId: agent.id
      });
      await request(server.app).post('/api/tasks').send({
        title: 'Task B'
      });

      const filteredByAgent = await request(server.app)
        .get(`/api/tasks?assignedAgentId=${agent.id}`);
      expect(filteredByAgent.status).toBe(200);
      expect(filteredByAgent.body).toHaveLength(1);
      expect(filteredByAgent.body[0].title).toBe('Task A');

      const filteredByPending = await request(server.app)
        .get('/api/tasks?status=pending');
      expect(filteredByPending.status).toBe(200);
      expect(filteredByPending.body).toHaveLength(2);
    });

    it('returns 404 when querying a non-existent task', async () => {
      const res = await request(server.app).get('/api/tasks/task-missing');
      expect(res.status).toBe(404);
      expect(res.body.code).toBe('TASK_NOT_FOUND');
    });
  });

  describe('POST /api/tasks/:id/assign', () => {
    it('assigns agent to task and unassigns when agentId is null', async () => {
      const agent = await server.agentService.createAgent({ name: 'WorkerBot' });
      const createRes = await request(server.app)
        .post('/api/tasks')
        .send({ title: 'Task to assign' });
      const taskId = createRes.body.id;

      // Assign
      const assignRes = await request(server.app)
        .post(`/api/tasks/${taskId}/assign`)
        .send({ agentId: agent.id });
      expect(assignRes.status).toBe(200);
      expect(assignRes.body.assignedAgentId).toBe(agent.id);

      // Unassign
      const unassignRes = await request(server.app)
        .post(`/api/tasks/${taskId}/assign`)
        .send({ agentId: null });
      expect(unassignRes.status).toBe(200);
      expect(unassignRes.body.assignedAgentId).toBeNull();
    });

    it('rejects assignment to non-existent agent with 404', async () => {
      const createRes = await request(server.app)
        .post('/api/tasks')
        .send({ title: 'Ghost task' });

      const res = await request(server.app)
        .post(`/api/tasks/${createRes.body.id}/assign`)
        .send({ agentId: 'agent-does-not-exist' });

      expect(res.status).toBe(404);
      expect(res.body.code).toBe('AGENT_NOT_FOUND');
    });

    it('rejects assignment when agent is already busy running a process (409)', async () => {
      const agent = await server.agentService.createAgent({ name: 'ActiveBot' });
      await server.agentService.startAgent(agent.id);

      const createRes = await request(server.app)
        .post('/api/tasks')
        .send({ title: 'Task while busy' });

      const res = await request(server.app)
        .post(`/api/tasks/${createRes.body.id}/assign`)
        .send({ agentId: agent.id });

      expect(res.status).toBe(409);
      expect(res.body.code).toBe('AGENT_BUSY');

      await server.agentService.stopAgent(agent.id);
    });
  });

  describe('P07.3 Prompt Preview & Confirm API', () => {
    it('generates prompt preview and confirms prompt snapshot via REST', async () => {
      const agent = await server.agentService.createAgent({ name: 'PromptAgent' });
      const createRes = await request(server.app)
        .post('/api/tasks')
        .send({
          title: 'Secure database tables',
          description: 'Add WAL mode and foreign key constraints',
          assignedAgentId: agent.id
        });
      const taskId = createRes.body.id;

      // 1. Preview prompt
      const previewRes = await request(server.app).get(`/api/tasks/${taskId}/preview-prompt`);
      expect(previewRes.status).toBe(200);
      expect(previewRes.body.taskId).toBe(taskId);
      expect(previewRes.body.prompt).toContain('# Task: Secure database tables');
      expect(previewRes.body.prompt).toContain('Add WAL mode and foreign key constraints');
      expect(previewRes.body.prompt).toContain('Safety & Execution Instructions');

      // 2. Confirm prompt
      const confirmRes = await request(server.app)
        .post(`/api/tasks/${taskId}/confirm-prompt`)
        .send({});
      expect(confirmRes.status).toBe(200);
      expect(confirmRes.body.promptSnapshot).toContain('# Task: Secure database tables');
      expect(confirmRes.body.previewConfirmedAt).not.toBeNull();
    });

    it('rejects execution with 400 when prompt is unconfirmed (P07.3 safety gate)', async () => {
      const agent = await server.agentService.createAgent({ name: 'GateAgent' });
      const createRes = await request(server.app)
        .post('/api/tasks')
        .send({
          title: 'Unconfirmed prompt task',
          assignedAgentId: agent.id
        });
      const taskId = createRes.body.id;

      const execRes = await request(server.app).post(`/api/tasks/${taskId}/execute`).send({});
      expect(execRes.status).toBe(400);
      expect(execRes.body.code).toBe('TASK_UNCONFIRMED');
    });
  });

  describe('P07.4 Execution Coordination via REST', () => {
    it('executes task, streams completion, and records attempt (end-to-end)', async () => {
      const agent = await server.agentService.createAgent({ name: 'ExecAgent' });
      const createRes = await request(server.app)
        .post('/api/tasks')
        .send({
          title: 'Run mock build',
          description: 'Simulate successful compilation',
          assignedAgentId: agent.id
        });
      const taskId = createRes.body.id;

      // Confirm prompt
      await request(server.app).post(`/api/tasks/${taskId}/confirm-prompt`).send({});

      // Execute task with mock success scenario
      const execRes = await request(server.app)
        .post(`/api/tasks/${taskId}/execute`)
        .send({ mockScenario: 'success' });

      expect(execRes.status).toBe(200);
      expect(execRes.body.task.status).toBe('in_progress');
      expect(execRes.body.attempt.status).toBe('running');

      // Wait for mock process exit
      await new Promise((r) => setTimeout(r, 60));

      const taskAfter = await request(server.app).get(`/api/tasks/${taskId}`);
      expect(taskAfter.body.status).toBe('completed');
      expect(taskAfter.body.completedAt).not.toBeNull();

      // Check attempts endpoint
      const attemptsRes = await request(server.app).get(`/api/tasks/${taskId}/attempts`);
      expect(attemptsRes.status).toBe(200);
      expect(attemptsRes.body).toHaveLength(1);
      expect(attemptsRes.body[0].status).toBe('completed');
      expect(attemptsRes.body[0].exitCode).toBe(0);
    });

    it('cancels an in-progress task via POST /cancel', async () => {
      const agent = await server.agentService.createAgent({ name: 'CancelAgent' });
      const createRes = await request(server.app)
        .post('/api/tasks')
        .send({
          title: 'Cancellable task',
          assignedAgentId: agent.id
        });
      const taskId = createRes.body.id;

      await request(server.app).post(`/api/tasks/${taskId}/confirm-prompt`).send({});
      await request(server.app)
        .post(`/api/tasks/${taskId}/execute`)
        .send({ mockScenario: 'default' });

      const cancelRes = await request(server.app).post(`/api/tasks/${taskId}/cancel`);
      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.status).toBe('cancelled');

      // Verify agent process was stopped
      expect(server.agentService.getProcessManager().isRunning(agent.id)).toBe(false);
    });

    it('retries a cancelled task back to pending via POST /retry', async () => {
      const agent = await server.agentService.createAgent({ name: 'RetryBot' });
      const createRes = await request(server.app)
        .post('/api/tasks')
        .send({
          title: 'Task to cancel then retry',
          assignedAgentId: agent.id
        });
      const taskId = createRes.body.id;

      // Cancel task
      await request(server.app).post(`/api/tasks/${taskId}/cancel`);

      // Retry task
      const retryRes = await request(server.app).post(`/api/tasks/${taskId}/retry`);
      expect(retryRes.status).toBe(200);
      expect(retryRes.body.status).toBe('pending');
    });

    it('rejects retrying completed task with 409 TaskConflictError', async () => {
      const agent = await server.agentService.createAgent({ name: 'DoneBot' });
      const createRes = await request(server.app)
        .post('/api/tasks')
        .send({
          title: 'Finish task',
          assignedAgentId: agent.id
        });
      const taskId = createRes.body.id;

      await request(server.app).post(`/api/tasks/${taskId}/confirm-prompt`).send({});
      await request(server.app)
        .post(`/api/tasks/${taskId}/execute`)
        .send({ mockScenario: 'success' });

      await new Promise((r) => setTimeout(r, 60));

      const retryRes = await request(server.app).post(`/api/tasks/${taskId}/retry`);
      expect(retryRes.status).toBe(409);
      expect(retryRes.body.code).toBe('TASK_CONFLICT');
    });

    it('permanently deletes a task via DELETE /api/tasks/:id', async () => {
      const createRes = await request(server.app)
        .post('/api/tasks')
        .send({ title: 'Task to delete' });
      const taskId = createRes.body.id;

      const deleteRes = await request(server.app).delete(`/api/tasks/${taskId}`);
      expect(deleteRes.status).toBe(200);
      expect(deleteRes.body.deleted).toBe(true);

      const getRes = await request(server.app).get(`/api/tasks/${taskId}`);
      expect(getRes.status).toBe(404);
    });
  });
});

