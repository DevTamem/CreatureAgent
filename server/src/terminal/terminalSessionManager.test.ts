import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { TerminalSessionManager } from './terminalSessionManager.js';
import { ProcessManager } from '../process/processManager.js';
import { ConfigService } from '../services/configService.js';
import { AgentEventEmitter } from '../domain/events.js';
import {
  ProcessNotFoundError,
  SessionClosedError,
  SessionNotFoundError,
  UnauthorizedViewerError
} from '../domain/errors.js';
import type { Agent } from '@creature/shared';

describe('TerminalSessionManager (P05.2)', () => {
  let configService: ConfigService;
  let processManager: ProcessManager;
  let events: AgentEventEmitter;
  let sessionManager: TerminalSessionManager;

  const mockAgent: Agent = {
    id: 'agent-term-1',
    name: 'TermAgent',
    role: 'Engineer',
    speciesId: 'fox',
    appearanceId: 'default',
    profileId: 'mock',
    workspace: 'c:/test/workspace',
    status: 'idle',
    processStatus: 'stopped',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    version: 1
  };

  beforeEach(() => {
    configService = {
      getRawConfig: vi.fn().mockResolvedValue({
        maxConcurrentProcesses: 5,
        allowedWorkspaceRoots: ['c:/test']
      })
    } as unknown as ConfigService;

    events = new AgentEventEmitter();
    processManager = new ProcessManager(configService, events);
    sessionManager = new TerminalSessionManager(processManager, events);
  });

  afterEach(async () => {
    sessionManager.dispose();
    await processManager.dispose();
  });

  it('rejects attach when agent process is not running (Attach never spawns)', () => {
    expect(() => sessionManager.attach('agent-term-1', 'viewer-socket-1')).toThrow(
      ProcessNotFoundError
    );
    expect(processManager.isRunning('agent-term-1')).toBe(false);
  });

  it('allows attaching when process is running and reuses session for multiple viewers', async () => {
    await processManager.start(mockAgent);
    expect(processManager.isRunning(mockAgent.id)).toBe(true);

    // Viewer 1 attaches
    const { session: session1, isNewViewer: new1 } = sessionManager.attach(
      mockAgent.id,
      'viewer-1'
    );
    expect(session1.id).toBeDefined();
    expect(session1.attachedViewers.has('viewer-1')).toBe(true);
    expect(new1).toBe(true);

    // Viewer 2 attaches to the same agent
    const { session: session2, isNewViewer: new2 } = sessionManager.attach(
      mockAgent.id,
      'viewer-2'
    );
    // Both viewers share the exact same session ID
    expect(session2.id).toBe(session1.id);
    expect(session2.attachedViewers.has('viewer-1')).toBe(true);
    expect(session2.attachedViewers.has('viewer-2')).toBe(true);
    expect(new2).toBe(true);
    // Concurrency / running count is still 1 (no extra process was spawned!)
    expect(processManager.getActiveCount()).toBe(1);
  });

  it('allows detaching without stopping the process (Detach never stops)', async () => {
    await processManager.start(mockAgent);
    const { session } = sessionManager.attach(mockAgent.id, 'viewer-1');

    sessionManager.detach(session.id, 'viewer-1');
    expect(session.attachedViewers.has('viewer-1')).toBe(false);

    // Process is still running!
    expect(processManager.isRunning(mockAgent.id)).toBe(true);
  });

  it('reuses existing session and history on viewer reconnect', async () => {
    await processManager.start(mockAgent);
    const { session: initialSession } = sessionManager.attach(mockAgent.id, 'viewer-1');

    // Simulate process generating output
    sessionManager.appendOutput(mockAgent.id, 'Welcome to Agent PTY\n');
    sessionManager.appendOutput(mockAgent.id, 'Step 1 complete\n');

    // Viewer 1 disconnects/detaches
    sessionManager.detach(initialSession.id, 'viewer-1');

    // Viewer 1 reconnects
    const { session: reconnectedSession, isNewViewer } = sessionManager.attach(
      mockAgent.id,
      'viewer-1'
    );

    expect(reconnectedSession.id).toBe(initialSession.id);
    expect(isNewViewer).toBe(true);
    expect(reconnectedSession.buffer.getHistory()).toEqual([
      'Welcome to Agent PTY\n',
      'Step 1 complete\n'
    ]);
  });

  it('validates and routes terminal input, rejecting unauthorized or dead sessions', async () => {
    await processManager.start(mockAgent);
    const { session } = sessionManager.attach(mockAgent.id, 'viewer-authorized');

    // Reject input to non-existent session
    expect(() =>
      sessionManager.writeInput('non-existent-session', 'ls\n', 'viewer-authorized')
    ).toThrow(SessionNotFoundError);

    // Reject input from unauthorized viewer (not attached to session)
    expect(() =>
      sessionManager.writeInput(session.id, 'ls\n', 'viewer-unauthorized')
    ).toThrow(UnauthorizedViewerError);

    // Successful input from authorized viewer
    expect(() =>
      sessionManager.writeInput(session.id, 'test-input\n', 'viewer-authorized')
    ).not.toThrow();

    // Mark session exited
    sessionManager.markExited(mockAgent.id, { exitCode: 0 });

    // Reject input to exited session
    expect(() =>
      sessionManager.writeInput(session.id, 'ls\n', 'viewer-authorized')
    ).toThrow(SessionClosedError);
  });

  it('forwards resize to process manager for attached viewer', async () => {
    await processManager.start(mockAgent);
    const { session } = sessionManager.attach(mockAgent.id, 'viewer-1');

    expect(() => sessionManager.resize(session.id, 120, 40, 'viewer-1')).not.toThrow();
    expect(session.dimensions).toEqual({ cols: 120, rows: 40 });

    // Unauthorized resize rejected
    expect(() => sessionManager.resize(session.id, 80, 24, 'viewer-stranger')).toThrow(
      UnauthorizedViewerError
    );
  });

  it('cleans up exited sessions after TTL', async () => {
    await processManager.start(mockAgent);
    const { session } = sessionManager.attach(mockAgent.id, 'viewer-1');

    sessionManager.markExited(mockAgent.id, { exitCode: 0 });
    expect(session.status).toBe('exited');

    // Artificially age the session
    session.exitedAt = new Date(Date.now() - 10000).toISOString();

    const cleaned = sessionManager.cleanupExitedSessions(5000); // 5s TTL
    expect(cleaned).toBe(1);
    expect(sessionManager.getSessionById(session.id)).toBeUndefined();
  });
});
