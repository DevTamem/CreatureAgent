import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DatabaseManager } from '../db/connection.js';
import { SqliteAgentRepository } from '../repositories/sqlite/agentRepository.js';
import { SqliteDeskRepository } from '../repositories/sqlite/deskRepository.js';
import { SqliteConfigRepository } from '../repositories/sqlite/configRepository.js';
import { SqliteTaskRepository } from '../repositories/sqlite/taskRepository.js';
import { ConfigService } from './configService.js';
import { AgentService } from './agentService.js';
import {
  AgentNotFoundError,
  DeskNotFoundError,
  DeskAlreadyOccupiedError,
  ConcurrencyLimitExceededError,
  AgentConflictError
} from '../domain/errors.js';
import { InvalidWorkspaceError } from '../utils/workspaceValidation.js';
import type { AgentDomainEvent } from '../domain/events.js';
import {
  resolveCreatureAppearance,
  type ApprovedProfileId
} from '@creature/shared';

describe('AgentService (P03.4)', () => {
  let dbManager: DatabaseManager;
  let agentRepo: SqliteAgentRepository;
  let deskRepo: SqliteDeskRepository;
  let configRepo: SqliteConfigRepository;
  let configService: ConfigService;
  let agentService: AgentService;
  const capturedEvents: AgentDomainEvent[] = [];

  beforeEach(() => {
    dbManager = new DatabaseManager(':memory:');
    dbManager.open();

    agentRepo = new SqliteAgentRepository(dbManager.getDb());
    deskRepo = new SqliteDeskRepository(dbManager.getDb());
    configRepo = new SqliteConfigRepository(dbManager.getDb());
    configService = new ConfigService(configRepo);
    agentService = new AgentService(agentRepo, deskRepo, configService);

    capturedEvents.length = 0;
    agentService.events.on('*', (event) => {
      capturedEvents.push(event);
    });
  });

  afterEach(() => {
    dbManager.close();
  });

  describe('Agent Creation and Defaults', () => {
    it('creates an agent with valid defaults and emits agent:created event', async () => {
      const agent = await agentService.createAgent({
        id: 'agent-alice',
        name: 'Alice',
        role: 'Staff Engineer'
      });

      expect(agent.id).toBe('agent-alice');
      expect(agent.name).toBe('Alice');
      expect(agent.role).toBe('Staff Engineer');
      expect(agent.speciesId).toBe('default');
      expect(agent.appearanceId).toBe('default');
      expect(agent.profileId).toBe('mock');
      expect(agent.workspace).toBe('./workspaces/default');
      expect(agent.status).toBe('idle');
      expect(agent.processStatus).toBe('stopped');
      expect(agent.version).toBe(1);

      expect(capturedEvents.some((e) => e.type === 'agent:created')).toBe(true);
    });

    it('rejects creation with unapproved profile ID', async () => {
      await expect(
        agentService.createAgent({
          id: 'agent-bad',
          name: 'Bad Agent',
          profileId: 'unapproved-hacker-cli' as unknown as ApprovedProfileId
        })
      ).rejects.toThrow(/Profile must be one of/);
    });

    it('rejects updating non-existent agent with AgentNotFoundError', async () => {
      await expect(
        agentService.updateAgent('agent-nonexistent', { name: 'New Name' })
      ).rejects.toThrow(AgentNotFoundError);
    });
  });

  describe('Desk Assignment Uniqueness', () => {
    it('assigns desk when available and links both ways', async () => {
      await deskRepo.create({
        id: 'desk-1',
        name: 'Desk 1',
        position: { x: 0, y: 0, z: 0 }
      });

      const agent = await agentService.createAgent({
        id: 'agent-bob',
        name: 'Bob',
        deskId: 'desk-1'
      });

      expect(agent.deskId).toBe('desk-1');

      const desk = await deskRepo.findById('desk-1');
      expect(desk?.assignedAgentId).toBe('agent-bob');
    });

    it('rejects assigning agent to non-existent desk', async () => {
      await expect(
        agentService.createAgent({
          id: 'agent-carol',
          name: 'Carol',
          deskId: 'desk-nonexistent'
        })
      ).rejects.toThrow(DeskNotFoundError);
    });

    it('rejects assigning desk that is already occupied by an active agent', async () => {
      await deskRepo.create({
        id: 'desk-shared',
        name: 'Desk Shared',
        position: { x: 0, y: 0, z: 0 }
      });

      await agentService.createAgent({
        id: 'agent-occupier',
        name: 'Occupier',
        deskId: 'desk-shared'
      });

      // Second agent tries to take the same desk
      await expect(
        agentService.createAgent({
          id: 'agent-intruder',
          name: 'Intruder',
          deskId: 'desk-shared'
        })
      ).rejects.toThrow(DeskAlreadyOccupiedError);
    });
  });

  describe('Concurrency-Limit Policy', () => {
    it('enforces maxConcurrentProcesses when starting agents', async () => {
      // Set concurrency limit to 2
      await configService.updateConfig({ maxConcurrentProcesses: 2 });

      await agentService.createAgent({ id: 'agent-1', name: 'Agent 1' });
      await agentService.createAgent({ id: 'agent-2', name: 'Agent 2' });
      await agentService.createAgent({ id: 'agent-3', name: 'Agent 3' });

      // Start first two agents
      const a1 = await agentService.startAgent('agent-1');
      expect(a1.processStatus).toBe('running');
      expect(a1.status).toBe('running');

      const a2 = await agentService.startAgent('agent-2');
      expect(a2.processStatus).toBe('running');

      expect(agentService.getActiveProcessesCount()).toBe(2);

      // Third agent fails due to concurrency limit
      await expect(agentService.startAgent('agent-3')).rejects.toThrow(
        ConcurrencyLimitExceededError
      );

      // Stopping agent-1 frees a process slot
      await agentService.stopAgent('agent-1');
      expect(agentService.getActiveProcessesCount()).toBe(1);

      // Now agent-3 can start successfully
      const a3 = await agentService.startAgent('agent-3');
      expect(a3.processStatus).toBe('running');
    });
  });

  describe('Workspace Validation at Launch Boundary', () => {
    it('validates workspace path against allowed workspace roots upon starting', async () => {
      // Create agent with invalid traversal workspace
      await agentRepo.create({
        id: 'agent-traversal',
        name: 'Traversal',
        role: 'Engineer',
        workspace: './workspaces/../../etc/shadow'
      });

      await expect(agentService.startAgent('agent-traversal')).rejects.toThrow(
        InvalidWorkspaceError
      );
    });
  });

  describe('Agent Process & Status Lifecycle', () => {
    it('transitions through running, waiting, error, reset, and stopped', async () => {
      const agent = await agentService.createAgent({
        id: 'agent-worker',
        name: 'Worker'
      });

      expect(agent.status).toBe('idle');
      expect(agent.processStatus).toBe('stopped');

      // Start
      const started = await agentService.startAgent('agent-worker', {
        taskId: 'task-100',
        sessionId: 'session-200'
      });
      expect(started.status).toBe('running');
      expect(started.processStatus).toBe('running');
      expect(started.currentTaskId).toBe('task-100');
      expect(started.currentSessionId).toBe('session-200');

      // Set waiting (e.g. prompt_input)
      const waiting = await agentService.setAgentWaiting('agent-worker', 'prompt_input');
      expect(waiting.status).toBe('waiting');
      expect(waiting.waitingReason).toBe('prompt_input');
      expect(waiting.processStatus).toBe('running');

      // Crash / error
      const errored = await agentService.setAgentError(
        'agent-worker',
        'Fatal syntax error'
      );
      expect(errored.status).toBe('error');
      expect(errored.processStatus).toBe('crashed');
      expect(errored.lastError).toBe('Fatal syntax error');

      // Reset
      const reset = await agentService.resetAgent('agent-worker');
      expect(reset.status).toBe('idle');
      expect(reset.processStatus).toBe('stopped');

      // Start again and stop
      await agentService.startAgent('agent-worker');
      const stopped = await agentService.stopAgent('agent-worker', { exitCode: 0 });
      expect(stopped.status).toBe('stopped');
      expect(stopped.processStatus).toBe('stopped');
      expect(stopped.exitCode).toBe(0);
    });
  });

  describe('Archive Policy (Safety)', () => {
    it('does not silently kill a running process on archive (rejects with error)', async () => {
      await agentService.createAgent({
        id: 'agent-busy',
        name: 'Busy Agent'
      });
      await agentService.startAgent('agent-busy');

      // Trying to archive while process is running must reject
      await expect(agentService.archiveAgent('agent-busy')).rejects.toThrow(
        AgentConflictError
      );
    });

    it('archives stopped agent, unassigns desk, and frees desk for others', async () => {
      await deskRepo.create({
        id: 'desk-retire',
        name: 'Retire Desk',
        position: { x: 0, y: 0, z: 0 }
      });

      await agentService.createAgent({
        id: 'agent-retiring',
        name: 'Retiring Agent',
        deskId: 'desk-retire'
      });

      const archived = await agentService.archiveAgent('agent-retiring');
      expect(archived.archivedAt).not.toBeNull();
      expect(archived.deskId).toBeNull();

      // Desk is now freed
      const desk = await deskRepo.findById('desk-retire');
      expect(desk?.assignedAgentId).toBeNull();

      // Another agent can now claim this desk
      const newAgent = await agentService.createAgent({
        id: 'agent-successor',
        name: 'Successor',
        deskId: 'desk-retire'
      });
      expect(newAgent.deskId).toBe('desk-retire');
    });
  });

  describe('Phase 14 — Hiring, Appearance Persistence & Safe Reassignment/Archive', () => {
    it('P14.1 validates workspace on createAgent and updateAgent and persists desk assignment', async () => {
      await deskRepo.create({
        id: 'desk-hire-1',
        name: 'Hiring Workstation 1',
        position: { x: -3.4, y: 0, z: -2.2 }
      });

      await expect(
        agentService.createAgent({
          id: 'agent-bad-ws',
          name: 'Bad Workspace Agent',
          workspace: './workspaces/../../outside'
        })
      ).rejects.toThrow(InvalidWorkspaceError);

      const hired = await agentService.createAgent({
        id: 'agent-hired-fox',
        name: 'Kitsune',
        role: 'Systems Architect',
        speciesId: 'fox-ember',
        appearanceId: 'arctic-frost',
        profileId: 'antigravity',
        workspace: './workspaces/fox-lab',
        deskId: 'desk-hire-1'
      });

      expect(hired.deskId).toBe('desk-hire-1');
      expect(hired.speciesId).toBe('fox-ember');
      expect(hired.appearanceId).toBe('arctic-frost');
      expect(hired.profileId).toBe('antigravity');

      const reloaded = await agentService.getAgent('agent-hired-fox');
      expect(reloaded?.deskId).toBe('desk-hire-1');
      expect(reloaded?.speciesId).toBe('fox-ember');
      expect(reloaded?.appearanceId).toBe('arctic-frost');

      await expect(
        agentService.updateAgent('agent-hired-fox', {
          workspace: '../secret-outside-workspace'
        })
      ).rejects.toThrow(InvalidWorkspaceError);
    });

    it('P14.2 rejects arbitrary model paths and falls back safely for unknown or corrupted IDs', async () => {
      // Arbitrary file paths in speciesId/appearanceId are rejected by schema validation
      await expect(
        agentService.createAgent({
          id: 'agent-path-inject',
          name: 'Path Inject',
          speciesId: '../../models/custom.glb',
          appearanceId: 'https://evil.example.com/mesh.gltf'
        })
      ).rejects.toThrow();

      // Arbitrary modelPath in metadata is rejected by SafeAgentMetadataSchema
      await expect(
        agentService.createAgent({
          id: 'agent-meta-inject',
          name: 'Meta Inject',
          metadata: { modelPath: '/tmp/arbitrary.glb' }
        })
      ).rejects.toThrow(/Arbitrary model\/mesh asset paths are not allowed/);

      // Shared catalog resolution matches for known IDs and falls back safely for unknown/invalid IDs
      const resolvedValid = resolveCreatureAppearance('species-owl', 'appearance-snowy');
      expect(resolvedValid.species.id).toBe('species-owl');
      expect(resolvedValid.appearance.id).toBe('appearance-snowy');
      expect(resolvedValid.primaryColor).toBe('#64748b');
      expect(resolvedValid.isFallbackSpecies).toBe(false);
      expect(resolvedValid.isFallbackAppearance).toBe(false);

      const resolvedFallback = resolveCreatureAppearance(
        '../malicious/path.glb',
        'nonexistent-color'
      );
      expect(resolvedFallback.species.id).toBe('default');
      expect(resolvedFallback.appearance.id).toBe('default');
      expect(resolvedFallback.isFallbackSpecies).toBe(true);
      expect(resolvedFallback.isFallbackAppearance).toBe(true);

      // Even if raw DB row is corrupted with a path, SqliteAgentRepository sanitizes on read
      await agentService.createAgent({
        id: 'agent-corrupt-db',
        name: 'Corrupt DB Test'
      });
      dbManager
        .getDb()
        .prepare(
          'UPDATE agents SET species_id = ?, appearance_id = ? WHERE id = ?'
        )
        .run('../hack.glb', '/etc/passwd', 'agent-corrupt-db');

      const sanitized = await agentService.getAgent('agent-corrupt-db');
      expect(sanitized?.speciesId).toBe('default');
      expect(sanitized?.appearanceId).toBe('default');
    });

    it('P14.3 requires confirmation when reassigning or archiving an agent with active work, stops work cleanly, updates desks transactionally, and preserves task history', async () => {
      const taskRepo = new SqliteTaskRepository(dbManager.getDb());
      agentService.setTaskRepository(taskRepo);

      await deskRepo.create({
        id: 'desk-alpha',
        name: 'Desk Alpha',
        position: { x: -2, y: 0, z: 0 }
      });
      await deskRepo.create({
        id: 'desk-beta',
        name: 'Desk Beta',
        position: { x: 2, y: 0, z: 0 }
      });

      await agentService.createAgent({
        id: 'agent-active',
        name: 'Active Otter',
        deskId: 'desk-alpha'
      });
      await agentService.createAgent({
        id: 'agent-second',
        name: 'Second Bear',
        deskId: 'desk-beta'
      });

      // Create an in-progress task for agent-active
      const task = await taskRepo.create({
        id: 'task-active-1',
        title: 'Critical Migration',
        description: 'Run migration scripts',
        assignedAgentId: 'agent-active'
      });
      await taskRepo.update(task.id, { status: 'in_progress' });

      await agentService.startAgent('agent-active', {
        taskId: task.id,
        sessionId: 'session-active-1'
      });

      // Reassigning desk without confirmStop must reject with AgentConflictError
      await expect(
        agentService.updateAgent('agent-active', { deskId: null })
      ).rejects.toThrow(AgentConflictError);

      // Reassigning workspace without confirmStop must reject
      await expect(
        agentService.updateAgent('agent-active', { workspace: './workspaces/other' })
      ).rejects.toThrow(AgentConflictError);

      // Displacing agent-active from desk-alpha by moving agent-second onto desk-alpha without confirmStop must reject
      await expect(
        agentService.updateAgent('agent-second', {
          deskId: 'desk-alpha',
          displaceOccupant: true
        })
      ).rejects.toThrow(AgentConflictError);

      // With confirmStop: true and displaceOccupant: true, active work is stopped cleanly and desk-alpha transfers atomically
      const movedSecond = await agentService.updateAgent('agent-second', {
        deskId: 'desk-alpha',
        displaceOccupant: true,
        confirmStop: true
      });
      expect(movedSecond.deskId).toBe('desk-alpha');

      const displacedActive = await agentService.getAgent('agent-active');
      expect(displacedActive?.deskId).toBeNull();
      expect(displacedActive?.processStatus).toBe('stopped');
      expect(displacedActive?.currentTaskId).toBeNull();

      const deskAlpha = await deskRepo.findById('desk-alpha');
      const deskBeta = await deskRepo.findById('desk-beta');
      expect(deskAlpha?.assignedAgentId).toBe('agent-second');
      expect(deskBeta?.assignedAgentId).toBeNull();

      // Task was reconciled to failed (not silently abandoned in_progress) and history is preserved
      const reconciledTask = await taskRepo.findById(task.id);
      expect(reconciledTask?.status).toBe('failed');
      expect(reconciledTask?.resultMetadata).toMatchObject({
        stoppedByConfirmation: true
      });

      // Start agent-second and verify archive with confirmStop: true stops process and preserves task history
      const task2 = await taskRepo.create({
        id: 'task-active-2',
        title: 'Build Assets',
        description: 'Compile shaders',
        assignedAgentId: 'agent-second'
      });
      await taskRepo.update(task2.id, { status: 'in_progress' });
      await agentService.startAgent('agent-second', { taskId: task2.id });

      await expect(agentService.archiveAgent('agent-second')).rejects.toThrow(
        AgentConflictError
      );

      const archivedSecond = await agentService.archiveAgent('agent-second', {
        confirmStop: true
      });
      expect(archivedSecond.archivedAt).not.toBeNull();
      expect(archivedSecond.deskId).toBeNull();
      expect(archivedSecond.processStatus).toBe('stopped');

      const preservedTask2 = await taskRepo.findById(task2.id);
      expect(preservedTask2).not.toBeNull();
      expect(preservedTask2?.status).toBe('failed');
    });
  });

  describe('Model & Effort Metadata Resolution', () => {
    it('forwards metadata.model and metadata.effort to ProcessManager.start and allows explicit overrides', async () => {
      const startSpy = vi.spyOn(agentService.getProcessManager(), 'start');

      await agentService.createAgent({
        id: 'agent-model-meta',
        name: 'Model Agent',
        metadata: { model: 'gemini-4-hydrogen', effort: 'medium' }
      });

      await agentService.startAgent('agent-model-meta');
      expect(startSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ id: 'agent-model-meta' }),
        expect.objectContaining({ model: 'gemini-4-hydrogen', effort: 'medium' })
      );

      await agentService.stopAgent('agent-model-meta');

      await agentService.startAgent('agent-model-meta', {
        model: 'gemini-4-neon',
        effort: 'low'
      });
      expect(startSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ id: 'agent-model-meta' }),
        expect.objectContaining({ model: 'gemini-4-neon', effort: 'low' })
      );
    });
  });
});
