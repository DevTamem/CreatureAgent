import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { DatabaseManager } from '../db/connection.js';
import { SqliteAgentRepository } from '../repositories/sqlite/agentRepository.js';
import { SqliteDeskRepository } from '../repositories/sqlite/deskRepository.js';
import { SqliteConfigRepository } from '../repositories/sqlite/configRepository.js';
import { ConfigService } from '../services/configService.js';
import { AgentService } from '../services/agentService.js';
import { ProcessManager } from './processManager.js';
import { TerminalSessionManager } from '../terminal/terminalSessionManager.js';
import { AgentEventEmitter } from '../domain/events.js';
import { ANTIGRAVITY_PROFILE, resolveProfileExecutable } from './profileConfig.js';

describe('Real CLI & Restart Reconciliation (P06.4 & P06.5)', () => {
  let dbManager: DatabaseManager;
  let agentRepo: SqliteAgentRepository;
  let deskRepo: SqliteDeskRepository;
  let configRepo: SqliteConfigRepository;
  let configService: ConfigService;
  let events: AgentEventEmitter;
  let processManager: ProcessManager;
  let agentService: AgentService;
  let sessionManager: TerminalSessionManager;
  let disposableWorkspace: string;

  beforeEach(async () => {
    disposableWorkspace = fs.mkdtempSync(
      path.join(os.tmpdir(), 'creature-disposable-workspace-')
    );

    dbManager = new DatabaseManager(':memory:');
    dbManager.open();

    agentRepo = new SqliteAgentRepository(dbManager.getDb());
    deskRepo = new SqliteDeskRepository(dbManager.getDb());
    configRepo = new SqliteConfigRepository(dbManager.getDb());
    configService = new ConfigService(configRepo);
    events = new AgentEventEmitter();
    processManager = new ProcessManager(configService, events);
    agentService = new AgentService(
      agentRepo,
      deskRepo,
      configService,
      events,
      processManager
    );
    sessionManager = new TerminalSessionManager(processManager, events);

    // Allow disposable workspace root in configuration
    await configService.updateConfig({
      allowedWorkspaceRoots: [os.tmpdir(), disposableWorkspace]
    });
  });

  afterEach(async () => {
    sessionManager.dispose();
    await processManager.dispose();
    dbManager.close();

    try {
      fs.rmSync(disposableWorkspace, { recursive: true, force: true });
    } catch {
      // ignore
    }
  });

  describe('P06.4 Browser disconnect invariant & Session Service', () => {
    it('detaching viewer from session does not terminate or kill the underlying process', async () => {
      // Create agent
      const agent = await agentService.createAgent({
        name: 'Persistent Agent',
        profileId: 'mock',
        workspace: disposableWorkspace
      });

      // Start agent process
      await agentService.startAgent(agent.id, {
        mockScenario: 'controlled_output',
        mockOptions: { outputChunks: ['hello', 'world'] }
      });

      expect(processManager.isRunning(agent.id)).toBe(true);

      // Attach viewer 1
      const attached = await sessionManager.attach(agent.id, 'viewer-browser-tab-1');
      expect(attached.session.agentId).toBe(agent.id);
      expect(sessionManager.getSession(agent.id)?.attachedViewers.has('viewer-browser-tab-1')).toBe(true);

      // Detach viewer (browser tab closed / disconnect)
      sessionManager.detach(agent.id, 'viewer-browser-tab-1');
      expect(sessionManager.getSession(agent.id)?.attachedViewers.has('viewer-browser-tab-1')).toBe(false);

      // Invariant: process MUST still be running!
      expect(processManager.isRunning(agent.id)).toBe(true);
      const handle = processManager.getHandle(agent.id);
      expect(handle?.isAlive()).toBe(true);

      // Reattach another viewer seamlessly
      const reattached = await sessionManager.attach(agent.id, 'viewer-browser-tab-2');
      expect(reattached.session.id).toBe(attached.session.id);

      // Clean stop
      await agentService.stopAgent(agent.id);
      expect(processManager.isRunning(agent.id)).toBe(false);
    });

    it('rejects start with clear error if executable is missing', async () => {
      const agent = await agentService.createAgent({
        name: 'Missing Executable Agent',
        profileId: 'antigravity',
        workspace: disposableWorkspace
      });

      // Attempting to spawn with non-existent custom executable
      await expect(
        agentService.startAgent(agent.id, {
          customExecutablePath: path.join(disposableWorkspace, 'agy.exe')
        })
      ).rejects.toThrow();

      const updated = await agentService.getAgent(agent.id);
      expect(updated?.status).toBe('error');
      expect(updated?.processStatus).toBe('crashed');
    });

    it('verifies Antigravity CLI binary resolution if installed on system', () => {
      let resolved: string | null = null;
      try {
        resolved = resolveProfileExecutable(ANTIGRAVITY_PROFILE);
      } catch {
        resolved = null;
      }

      if (resolved) {
        expect(fs.existsSync(resolved)).toBe(true);
        expect(path.basename(resolved).toLowerCase()).toMatch(/agy(\.exe)?$/);
      }
    });
  });

  describe('P06.5 Restart reconciliation', () => {
    it('reconciles dead running processes on startup and never falsely reports dead process as running', async () => {
      // Simulate persistent DB state from a previous server session that crashed/exited while running
      const staleAgentId = 'agent-was-running';
      await agentRepo.create({
        id: staleAgentId,
        name: 'Stale Agent',
        role: 'Engineer',
        speciesId: 'default',
        appearanceId: 'default',
        profileId: 'antigravity',
        workspace: disposableWorkspace,
        status: 'running'
      });

      // Verify that raw database record initially has status = 'running'
      const rawInDb = await agentRepo.findById(staleAgentId);
      expect(rawInDb?.status).toBe('running');

      // Now create a fresh AgentService simulating server reboot
      const rebootEvents = new AgentEventEmitter();
      const rebootProcessManager = new ProcessManager(configService, rebootEvents);
      const rebootAgentService = new AgentService(
        agentRepo,
        deskRepo,
        configService,
        rebootEvents,
        rebootProcessManager
      );

      // ProcessManager has no running process for this agent
      expect(rebootProcessManager.isRunning(staleAgentId)).toBe(false);

      // Reconcile stale states
      const reconciledCount = await rebootAgentService.reconcileStaleStates();
      expect(reconciledCount).toBe(1);

      // Verified: getAgent never falsely reports running!
      const reconciled = await rebootAgentService.getAgent(staleAgentId);
      expect(reconciled).not.toBeNull();
      expect(reconciled?.status).toBe('stopped');
      expect(reconciled?.processStatus).toBe('stopped');
      expect(reconciled?.lastError).toContain('Server restarted; previous session was terminated');

      // Verified: database row is updated to stopped as well
      const updatedDbRow = await agentRepo.findById(staleAgentId);
      expect(updatedDbRow?.status).toBe('stopped');
    });

    it('getAgent and listAgents safely reconcile in-memory snapshot if process is not alive', async () => {
      const agentId = 'agent-dead-check';
      await agentRepo.create({
        id: agentId,
        name: 'Snapshot Agent',
        role: 'Engineer',
        speciesId: 'default',
        appearanceId: 'default',
        profileId: 'antigravity',
        workspace: disposableWorkspace,
        status: 'running'
      });

      // Fresh service without explicit reconcile call yet
      const freshProcessManager = new ProcessManager(configService, events);
      const freshAgentService = new AgentService(
        agentRepo,
        deskRepo,
        configService,
        events,
        freshProcessManager
      );

      const agent = await freshAgentService.getAgent(agentId);
      expect(agent?.status).toBe('stopped');
      expect(agent?.processStatus).toBe('stopped');

      const allAgents = await freshAgentService.listAgents();
      const found = allAgents.find((a) => a.id === agentId);
      expect(found?.status).toBe('stopped');
      expect(found?.processStatus).toBe('stopped');
    });
  });
});
