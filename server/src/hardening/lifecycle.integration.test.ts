import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createServer, type CreatureServer } from '../server.js';
import { ProcessNotFoundError, ProcessSpawnError } from '../domain/errors.js';

describe('P08.1 Lifecycle Integration Tests', () => {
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

  it('covers start, duplicate start rejection, graceful stop, and idempotent repeated stop', async () => {
    const agent = await server.agentService.createAgent({
      id: 'agent-lifecycle-1',
      name: 'Lifecycle Bot',
      profileId: 'mock'
    });

    // 1. Start agent via REST
    const startRes = await request(server.app)
      .post(`/api/agents/${agent.id}/start`)
      .send({ mockScenario: 'input_echo' });
    expect(startRes.status).toBe(200);
    expect(startRes.body.status).toBe('running');
    expect(startRes.body.processStatus).toBe('running');
    expect(server.processManager.getActiveCount()).toBe(1);

    // 2. Duplicate start must be rejected with 409 AGENT_CONFLICT and never spawn a second process
    const dupRes = await request(server.app)
      .post(`/api/agents/${agent.id}/start`)
      .send({ mockScenario: 'input_echo' });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.code).toBe('AGENT_CONFLICT');
    expect(server.processManager.getActiveCount()).toBe(1);

    // 3. Stop agent gracefully
    const stopRes = await request(server.app)
      .post(`/api/agents/${agent.id}/stop`)
      .send({});
    expect(stopRes.status).toBe(200);
    expect(stopRes.body.status).toBe('stopped');
    expect(stopRes.body.processStatus).toBe('stopped');
    expect(server.processManager.getActiveCount()).toBe(0);

    // 4. Repeated stop is idempotent
    const stopAgainRes = await request(server.app)
      .post(`/api/agents/${agent.id}/stop`)
      .send({});
    expect(stopAgainRes.status).toBe(200);
    expect(stopAgainRes.body.status).toBe('stopped');
    expect(stopAgainRes.body.processStatus).toBe('stopped');
  });

  it('handles spawn failure without marking agent running and supports recovery', async () => {
    const agent = await server.agentService.createAgent({
      id: 'agent-spawn-fail',
      name: 'Spawn Fail Bot',
      profileId: 'mock'
    });

    await expect(
      server.agentService.startAgent(agent.id, {
        mockScenario: 'startup_failure',
        mockOptions: { startupErrorMessage: 'Simulated binary missing on host' }
      })
    ).rejects.toThrow(ProcessSpawnError);

    expect(server.processManager.isRunning(agent.id)).toBe(false);
    expect(server.processManager.getActiveCount()).toBe(0);

    const stateAfterFail = await server.agentService.getAgent(agent.id);
    expect(stateAfterFail?.status).toBe('error');
    expect(stateAfterFail?.processStatus).toBe('crashed');
    expect(stateAfterFail?.lastError).toContain('Simulated binary missing on host');

    // Recovery: starting again with valid scenario transitions error/crashed -> running
    const recovered = await server.agentService.startAgent(agent.id, {
      mockScenario: 'input_echo'
    });
    expect(recovered.status).toBe('running');
    expect(recovered.processStatus).toBe('running');
    expect(recovered.lastError).toBeNull();

    await server.agentService.stopAgent(agent.id);
  });

  it('synchronizes non-zero exit code to error status and crashed processStatus', async () => {
    const agent = await server.agentService.createAgent({
      id: 'agent-nonzero',
      name: 'NonZero Exit Bot',
      profileId: 'mock'
    });

    const exitPromise = new Promise<{ exitCode?: number }>((resolve) => {
      server.events.on('process:exit', (evt) => {
        if (evt.agentId === agent.id) {
          resolve(evt.payload as { exitCode?: number });
        }
      });
    });

    await server.agentService.startAgent(agent.id, {
      mockScenario: 'nonzero_exit',
      mockOptions: { exitCode: 42 }
    });

    const exitPayload = await exitPromise;
    expect(exitPayload.exitCode).toBe(42);

    // Allow async DB update in handleProcessExit to settle
    await new Promise((r) => setTimeout(r, 20));

    const updated = await server.agentService.getAgent(agent.id);
    expect(updated?.status).toBe('error');
    expect(updated?.processStatus).toBe('crashed');
    expect(updated?.exitCode).toBe(42);
    expect(updated?.lastError).toContain('42');
    expect(server.processManager.isRunning(agent.id)).toBe(false);
  });

  it('handles abrupt process crash, records signal and error, and allows clean stop/restart', async () => {
    const agent = await server.agentService.createAgent({
      id: 'agent-crash',
      name: 'Crash Bot',
      profileId: 'mock'
    });

    const exitPromise = new Promise<{ exitCode?: number; signal?: string }>((resolve) => {
      server.events.on('process:exit', (evt) => {
        if (evt.agentId === agent.id) {
          resolve(evt.payload as { exitCode?: number; signal?: string });
        }
      });
    });

    await server.agentService.startAgent(agent.id, {
      mockScenario: 'crash'
    });

    const exitPayload = await exitPromise;
    expect(exitPayload.signal).toBe('SIGSEGV');

    await new Promise((r) => setTimeout(r, 20));

    const crashedAgent = await server.agentService.getAgent(agent.id);
    expect(crashedAgent?.status).toBe('error');
    expect(crashedAgent?.processStatus).toBe('crashed');
    expect(crashedAgent?.terminationSignal).toBe('SIGSEGV');
    expect(crashedAgent?.lastError).toContain('Mock process crashed unexpectedly');

    // Calling stopAgent on a crashed agent transitions cleanly to stopped without InvalidTransitionError
    const stoppedAfterCrash = await server.agentService.stopAgent(agent.id);
    expect(stoppedAfterCrash.status).toBe('stopped');
    expect(stoppedAfterCrash.processStatus).toBe('stopped');
  });

  it('rejects input and resize to exited or non-running process across service and REST boundaries', async () => {
    const agent = await server.agentService.createAgent({
      id: 'agent-exited-input',
      name: 'Exited Input Bot',
      profileId: 'mock'
    });

    // 1. Before ever starting
    await expect(server.agentService.writeInput(agent.id, 'ls\n')).rejects.toThrow(
      ProcessNotFoundError
    );

    const preStartRes = await request(server.app)
      .post(`/api/agents/${agent.id}/stdin`)
      .send({ data: 'ls\n' });
    expect(preStartRes.status).toBe(404);
    expect(preStartRes.body.code).toBe('PROCESS_NOT_FOUND');

    // 2. Start and let it exit via exit command
    const exitPromise = new Promise<void>((resolve) => {
      server.events.on('process:exit', (evt) => {
        if (evt.agentId === agent.id) resolve();
      });
    });

    await server.agentService.startAgent(agent.id, { mockScenario: 'input_echo' });
    await server.agentService.writeInput(agent.id, 'exit 0\n');
    await exitPromise;
    await new Promise((r) => setTimeout(r, 20));

    // 3. Input and resize after process exit must fail with 404 PROCESS_NOT_FOUND
    const postExitStdin = await request(server.app)
      .post(`/api/agents/${agent.id}/stdin`)
      .send({ data: 'echo after exit\n' });
    expect(postExitStdin.status).toBe(404);
    expect(postExitStdin.body.code).toBe('PROCESS_NOT_FOUND');

    const postExitResize = await request(server.app)
      .post(`/api/agents/${agent.id}/resize`)
      .send({ cols: 100, rows: 40 });
    expect(postExitResize.status).toBe(404);
    expect(postExitResize.body.code).toBe('PROCESS_NOT_FOUND');
  });

  it('enforces maxConcurrentProcesses limit and frees capacity upon process exit or stop', async () => {
    await server.configService.updateConfig({ maxConcurrentProcesses: 2 });

    const a1 = await server.agentService.createAgent({ id: 'limit-1', name: 'Limit 1' });
    const a2 = await server.agentService.createAgent({ id: 'limit-2', name: 'Limit 2' });
    const a3 = await server.agentService.createAgent({ id: 'limit-3', name: 'Limit 3' });

    await server.agentService.startAgent(a1.id);
    await server.agentService.startAgent(a2.id);
    expect(server.processManager.getActiveCount()).toBe(2);

    const res3 = await request(server.app).post(`/api/agents/${a3.id}/start`).send({});
    expect(res3.status).toBe(409);
    expect(res3.body.code).toBe('CONCURRENCY_LIMIT_EXCEEDED');

    // Crash a1 via stdin command and verify capacity is freed for a3
    const exitPromise = new Promise<void>((resolve) => {
      server.events.on('process:exit', (evt) => {
        if (evt.agentId === a1.id) resolve();
      });
    });
    await server.agentService.writeInput(a1.id, 'crash\n');
    await exitPromise;

    expect(server.processManager.getActiveCount()).toBe(1);

    const res3Retry = await request(server.app).post(`/api/agents/${a3.id}/start`).send({});
    expect(res3Retry.status).toBe(200);
    expect(server.processManager.getActiveCount()).toBe(2);
  });

  it('gracefully shuts down all active processes, terminal sessions, and database connections', async () => {
    const a1 = await server.agentService.createAgent({ id: 'shut-1', name: 'Shut 1' });
    const a2 = await server.agentService.createAgent({ id: 'shut-2', name: 'Shut 2' });

    await server.agentService.startAgent(a1.id);
    await server.agentService.startAgent(a2.id);
    server.sessionManager.attach(a1.id, 'viewer-shut-1');

    expect(server.processManager.getActiveCount()).toBe(2);
    expect(server.sessionManager.getAllSessions()).toHaveLength(1);
    expect(server.dbManager.isOpen).toBe(true);

    await server.stop();

    expect(server.processManager.getActiveCount()).toBe(0);
    expect(server.sessionManager.getAllSessions()).toHaveLength(0);
    expect(server.dbManager.isOpen).toBe(false);

    // Repeated stop() is safe and idempotent
    await expect(server.stop()).resolves.toBeUndefined();
  });

  it('reconciles stale running and waiting agents across server restart on persistent SQLite DB', async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'creature-p08-lifecycle-'));
    const dbPath = path.join(tempDir, 'office.db');

    // 1. First server instance: create agents and leave them in running/waiting states in DB
    const server1 = createServer({ nodeEnv: 'test', databasePath: dbPath, port: 0 });
    await server1.start();

    const runningAgent = await server1.agentService.createAgent({
      id: 'stale-running',
      name: 'Stale Running Bot'
    });
    const waitingAgent = await server1.agentService.createAgent({
      id: 'stale-waiting',
      name: 'Stale Waiting Bot'
    });
    const idleAgent = await server1.agentService.createAgent({
      id: 'clean-idle',
      name: 'Clean Idle Bot'
    });

    await server1.agentService.startAgent(runningAgent.id, {
      taskId: 'task-stale-1',
      sessionId: 'sess-stale-1'
    });
    await server1.agentService.startAgent(waitingAgent.id);
    await server1.agentService.setAgentWaiting(waitingAgent.id, 'prompt_input');

    // Simulate server shutdown/restart while agents were active
    await server1.stop();

    // 2. Second server instance opens the same SQLite DB
    const server2 = createServer({ nodeEnv: 'test', databasePath: dbPath, port: 0 });
    try {
      await server2.start();

      const reconciledRunning = await server2.agentService.getAgent(runningAgent.id);
      expect(reconciledRunning?.status).toBe('stopped');
      expect(reconciledRunning?.processStatus).toBe('stopped');
      expect(reconciledRunning?.currentTaskId).toBeNull();
      expect(reconciledRunning?.currentSessionId).toBeNull();
      expect(reconciledRunning?.lastError).toBe('Server restarted; previous session was terminated');

      const reconciledWaiting = await server2.agentService.getAgent(waitingAgent.id);
      expect(reconciledWaiting?.status).toBe('stopped');
      expect(reconciledWaiting?.processStatus).toBe('stopped');
      expect(reconciledWaiting?.waitingReason).toBeNull();
      expect(reconciledWaiting?.lastError).toBe('Server restarted; previous session was terminated');

      const untouchedIdle = await server2.agentService.getAgent(idleAgent.id);
      expect(untouchedIdle?.status).toBe('idle');
      expect(untouchedIdle?.lastError).toBeNull();

      // Reconciled agent can be cleanly started again on the new server
      const restarted = await server2.agentService.startAgent(runningAgent.id);
      expect(restarted.status).toBe('running');
      expect(restarted.processStatus).toBe('running');
      expect(restarted.lastError).toBeNull();
    } finally {
      await server2.stop();
    }
  });
});
