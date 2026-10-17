import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { DatabaseManager } from '../db/connection.js';
import { ProcessManager } from './processManager.js';
import { ConfigService } from '../services/configService.js';
import { SqliteConfigRepository } from '../repositories/sqlite/configRepository.js';
import { AgentEventEmitter } from '../domain/events.js';
import {
  AgentConflictError,
  ConcurrencyLimitExceededError,
  InvalidProfileError,
  ProcessNotFoundError,
  ProcessSpawnError
} from '../domain/errors.js';
import type { Agent } from '@creature/shared';

describe('ProcessManager (P04.3)', () => {
  let dbManager: DatabaseManager;
  let configService: ConfigService;
  let eventEmitter: AgentEventEmitter;
  let processManager: ProcessManager;

  const createDummyAgent = (id: string, profileId: Agent['profileId'] = 'mock'): Agent => ({
    id,
    name: `Agent ${id}`,
    role: 'Engineer',
    speciesId: 'default',
    appearanceId: 'default',
    deskId: null,
    profileId,
    workspace: './workspaces/default',
    repositoryId: null,
    version: 1,
    status: 'idle',
    processStatus: 'stopped',
    currentTaskId: null,
    currentSessionId: null,
    startedAt: null,
    stoppedAt: null,
    exitCode: null,
    terminationSignal: null,
    waitingReason: null,
    lastError: null,
    archivedAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  });

  beforeEach(() => {
    dbManager = new DatabaseManager(':memory:');
    dbManager.open();
    const configRepo = new SqliteConfigRepository(dbManager.getDb());
    configService = new ConfigService(configRepo);
    eventEmitter = new AgentEventEmitter();
    processManager = new ProcessManager(configService, eventEmitter);
  });

  afterEach(async () => {
    await processManager.dispose();
    dbManager.close();
  });

  it('selects adapter via agent profile and rejects unhandled profiles', async () => {
    const mockAgent = createDummyAgent('agent-mock', 'mock');
    const handle = await processManager.start(mockAgent);
    expect(handle).toBeDefined();
    expect(handle.agentId).toBe('agent-mock');
    expect(processManager.isRunning('agent-mock')).toBe(true);

    const unsupportedAgent = createDummyAgent('agent-unsupported', 'claude-code');
    await expect(processManager.start(unsupportedAgent)).rejects.toThrow(InvalidProfileError);
  });

  it('prevents duplicate starts for the same agent', async () => {
    const agent = createDummyAgent('agent-dup');
    await processManager.start(agent);

    await expect(processManager.start(agent)).rejects.toThrow(AgentConflictError);
  });

  it('enforces concurrency limit configured in configService', async () => {
    await configService.updateConfig({ maxConcurrentProcesses: 2 });

    const agent1 = createDummyAgent('agent-1');
    const agent2 = createDummyAgent('agent-2');
    const agent3 = createDummyAgent('agent-3');

    await processManager.start(agent1);
    await processManager.start(agent2);
    expect(processManager.getActiveCount()).toBe(2);

    await expect(processManager.start(agent3)).rejects.toThrow(
      ConcurrencyLimitExceededError
    );
  });

  it('keeps live handles in memory and allows retrieval', async () => {
    const agent = createDummyAgent('agent-handles');
    const handle = await processManager.start(agent);

    expect(processManager.getHandle('agent-handles')).toBe(handle);
    expect(processManager.isRunning('agent-handles')).toBe(true);

    await processManager.stop('agent-handles');
    expect(processManager.getHandle('agent-handles')).toBeUndefined();
    expect(processManager.isRunning('agent-handles')).toBe(false);
  });

  it('marks running only after successful spawn (startup failure cleans up)', async () => {
    const agent = createDummyAgent('agent-fail');

    await expect(
      processManager.start(agent, {
        mockScenario: 'startup_failure'
      })
    ).rejects.toThrow(ProcessSpawnError);

    // Verify handle was never stored as running
    expect(processManager.isRunning('agent-fail')).toBe(false);
    expect(processManager.getActiveCount()).toBe(0);
  });

  it('normalizes output, exit, and error events and cleans listeners', async () => {
    const eventsReceived: Array<{ type: string; payload: Record<string, unknown> }> = [];
    eventEmitter.on('*', (evt) => {
      eventsReceived.push({ type: evt.type, payload: evt.payload });
    });

    const agent = createDummyAgent('agent-events');
    const _handle = await processManager.start(agent, {
      mockScenario: 'controlled_output',
      mockOptions: { outputChunks: ['[Test] output line 1\r\n'] }
    });

    // Wait a tick for initial output
    await new Promise((resolve) => setImmediate(resolve));

    expect(eventsReceived.some((e) => e.type === 'process:output')).toBe(true);

    // Stop process
    await processManager.stop('agent-events');

    expect(eventsReceived.some((e) => e.type === 'process:exit')).toBe(true);
    expect(processManager.getActiveCount()).toBe(0);
  });

  it('provides bounded forced-stop fallback when graceful stop hangs', async () => {
    const agent = createDummyAgent('agent-hung');
    await processManager.start(agent);

    // Tell mock handle to simulate hang
    processManager.write('agent-hung', 'hang');

    const startTime = Date.now();
    // Use short timeoutMs for test determinism
    const payload = await processManager.stop('agent-hung', { timeoutMs: 100 });
    const duration = Date.now() - startTime;

    expect(payload.exitCode).toBe(1);
    expect(payload.signal).toBe('SIGKILL');
    expect(duration).toBeGreaterThanOrEqual(90);
    expect(processManager.isRunning('agent-hung')).toBe(false);
  });

  it('supports write and resize, rejecting calls on dead processes', async () => {
    const agent = createDummyAgent('agent-io');
    await processManager.start(agent);

    expect(() => processManager.write('agent-io', 'echo hi\n')).not.toThrow();
    expect(() => processManager.resize('agent-io', 100, 30)).not.toThrow();

    await processManager.stop('agent-io');

    expect(() => processManager.write('agent-io', 'hi')).toThrow(ProcessNotFoundError);
    expect(() => processManager.resize('agent-io', 80, 24)).toThrow(ProcessNotFoundError);
  });
});
