import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseManager } from '../db/connection.js';
import {
  SqliteConfigRepository,
  SqliteAgentRepository,
  SqliteDeskRepository,
  SqliteTaskRepository,
  SqliteWorkspaceRepositoryRepository,
  SqliteAttemptRepository
} from './sqlite/index.js';

describe('Repository Implementations (P02.3)', () => {
  let dbManager: DatabaseManager;

  beforeEach(() => {
    dbManager = new DatabaseManager(':memory:');
    dbManager.open();
  });

  afterEach(() => {
    dbManager.close();
  });

  describe('SqliteConfigRepository', () => {
    it('initializes safe defaults on first run and persists updates', async () => {
      const repo = new SqliteConfigRepository(dbManager.getDb());

      // First run: retrieves default config
      const initial = await repo.getConfig();
      expect(initial.schemaVersion).toBe(1);
      expect(initial.officeName).toBe('AI Creature Office');
      expect(initial.maxConcurrentProcesses).toBe(4);

      // Save updated config
      const updated = await repo.saveConfig({
        ...initial,
        officeName: 'Quantum Creature Labs',
        maxConcurrentProcesses: 8
      });
      expect(updated.officeName).toBe('Quantum Creature Labs');
      expect(updated.maxConcurrentProcesses).toBe(8);

      // Re-read confirms persistence
      const retrieved = await repo.getConfig();
      expect(retrieved.officeName).toBe('Quantum Creature Labs');
      expect(retrieved.maxConcurrentProcesses).toBe(8);
    });
  });

  describe('SqliteDeskRepository', () => {
    it('creates, queries, updates and deletes desks with 3D positions', async () => {
      const repo = new SqliteDeskRepository(dbManager.getDb());

      const created = await repo.create({
        id: 'desk-engineering-1',
        name: 'Desk 101',
        position: { x: 10, y: 0, z: -5 },
        rotation: 45
      });

      expect(created.id).toBe('desk-engineering-1');
      expect(created.position).toEqual({ x: 10, y: 0, z: -5 });
      expect(created.rotation).toBe(45);

      const found = await repo.findById('desk-engineering-1');
      expect(found).not.toBeNull();
      expect(found?.name).toBe('Desk 101');

      const updated = await repo.update('desk-engineering-1', {
        name: 'Desk 101 - Upgraded',
        position: { x: 12, y: 0, z: -5 }
      });
      expect(updated?.name).toBe('Desk 101 - Upgraded');
      expect(updated?.position.x).toBe(12);

      const deleted = await repo.delete('desk-engineering-1');
      expect(deleted).toBe(true);
      expect(await repo.findById('desk-engineering-1')).toBeNull();
    });

    it('persists and updates desk accessories safely', async () => {
      const repo = new SqliteDeskRepository(dbManager.getDb());

      const created = await repo.create({
        id: 'desk-accessories-test',
        name: 'Accessorized Desk',
        position: { x: 1, y: 0, z: 2 },
        accessories: {
          plant: 'bonsai_tree',
          toy: 'mini_duck',
          keyboard: 'pastel_mechanical',
          poster: 'git_push',
          stickyNote: {
            text: 'Important task',
            color: '#fbcfe8'
          }
        }
      });

      expect(created.accessories).toEqual({
        plant: 'bonsai_tree',
        toy: 'mini_duck',
        keyboard: 'pastel_mechanical',
        poster: 'git_push',
        stickyNote: {
          text: 'Important task',
          color: '#fbcfe8'
        }
      });

      const found = await repo.findById('desk-accessories-test');
      expect(found?.accessories?.plant).toBe('bonsai_tree');
      expect(found?.accessories?.keyboard).toBe('pastel_mechanical');
      expect(found?.accessories?.stickyNote?.text).toBe('Important task');

      const updated = await repo.update('desk-accessories-test', {
        accessories: {
          plant: 'succulent_pot',
          toy: 'newtons_cradle',
          keyboard: 'cyber_rgb_split',
          poster: 'code_or_die'
        }
      });

      expect(updated?.accessories?.plant).toBe('succulent_pot');
      expect(updated?.accessories?.toy).toBe('newtons_cradle');
      expect(updated?.accessories?.keyboard).toBe('cyber_rgb_split');
    });
  });

  describe('SqliteAgentRepository', () => {
    it('creates, queries, updates and handles desk assignment', async () => {
      const deskRepo = new SqliteDeskRepository(dbManager.getDb());
      const agentRepo = new SqliteAgentRepository(dbManager.getDb());

      const desk = await deskRepo.create({
        id: 'desk-alice',
        name: 'Alice Desk',
        position: { x: 0, y: 0, z: 0 }
      });

      const agent = await agentRepo.create({
        id: 'agent-alice',
        name: 'Alice',
        role: 'Architect',
        deskId: desk.id,
        metadata: { model: 'claude-3', color: 'orange' }
      });

      expect(agent.id).toBe('agent-alice');
      expect(agent.deskId).toBe('desk-alice');
      expect(agent.metadata).toEqual({ model: 'claude-3', color: 'orange' });

      // Update status and role
      const updated = await agentRepo.update('agent-alice', {
        status: 'running',
        role: 'Principal Architect'
      });
      expect(updated?.status).toBe('running');
      expect(updated?.role).toBe('Principal Architect');

      // When desk is deleted, agent's desk_id is set to null (ON DELETE SET NULL)
      await deskRepo.delete('desk-alice');
      const agentAfterDeskDelete = await agentRepo.findById('agent-alice');
      expect(agentAfterDeskDelete?.deskId).toBeNull();
    });

    it('persists and updates agent wearables safely', async () => {
      const agentRepo = new SqliteAgentRepository(dbManager.getDb());

      const agent = await agentRepo.create({
        id: 'agent-wearables-test',
        name: 'Dressed Agent',
        wearables: {
          headwear: 'top_hat',
          eyewear: 'monocle',
          neckwear: 'bowtie',
          handheld: 'coffee_mug'
        }
      });

      expect(agent.wearables).toEqual({
        headwear: 'top_hat',
        eyewear: 'monocle',
        neckwear: 'bowtie',
        handheld: 'coffee_mug'
      });

      const found = await agentRepo.findById('agent-wearables-test');
      expect(found?.wearables).toEqual({
        headwear: 'top_hat',
        eyewear: 'monocle',
        neckwear: 'bowtie',
        handheld: 'coffee_mug'
      });

      const updated = await agentRepo.update('agent-wearables-test', {
        wearables: {
          headwear: 'beanie',
          eyewear: 'nerd_glasses',
          neckwear: 'winter_scarf',
          handheld: 'rubber_duck'
        }
      });

      expect(updated?.wearables).toEqual({
        headwear: 'beanie',
        eyewear: 'nerd_glasses',
        neckwear: 'winter_scarf',
        handheld: 'rubber_duck'
      });
    });
  });

  describe('SqliteTaskRepository and Attempts', () => {
    it('creates tasks, filters tasks, and cascades delete to attempts', async () => {
      const taskRepo = new SqliteTaskRepository(dbManager.getDb());
      const attemptRepo = new SqliteAttemptRepository(dbManager.getDb());

      const task1 = await taskRepo.create({
        id: 'task-build-ui',
        title: 'Build 3D Graybox',
        description: 'Set up R3F scene',
        status: 'pending'
      });

      const task2 = await taskRepo.create({
        id: 'task-write-docs',
        title: 'Write Documentation',
        status: 'completed'
      });
      expect(task2.id).toBe('task-write-docs');

      // Filter tasks
      const pendingTasks = await taskRepo.findAll({ status: 'pending' });
      expect(pendingTasks.map((t) => t.id)).toEqual(['task-build-ui']);

      // Create attempts for task 1
      const attempt1 = await attemptRepo.create({
        id: 'attempt-101',
        taskId: task1.id,
        status: 'in_progress'
      });
      expect(attempt1.taskId).toBe('task-build-ui');

      const attempts = await attemptRepo.findByTaskId('task-build-ui');
      expect(attempts).toHaveLength(1);
      expect(attempts[0].id).toBe('attempt-101');

      // Update attempt
      const finishedAttempt = await attemptRepo.update('attempt-101', {
        status: 'completed',
        exitCode: 0,
        endedAt: new Date().toISOString()
      });
      expect(finishedAttempt?.status).toBe('completed');
      expect(finishedAttempt?.exitCode).toBe(0);

      // Deleting task cascades and deletes attempts
      await taskRepo.delete('task-build-ui');
      expect(await taskRepo.findById('task-build-ui')).toBeNull();
      expect(await attemptRepo.findById('attempt-101')).toBeNull();
      expect(await attemptRepo.findByTaskId('task-build-ui')).toHaveLength(0);
    });

    it('round-trips prompt snapshot, timestamps, and result metadata on task and attempt (P07.1)', async () => {
      const taskRepo = new SqliteTaskRepository(dbManager.getDb());
      const attemptRepo = new SqliteAttemptRepository(dbManager.getDb());

      const now = new Date().toISOString();
      const createdTask = await taskRepo.create({
        id: 'task-roundtrip-1',
        title: 'Task Roundtrip Test',
        description: 'Verify all metadata fields',
        status: 'pending',
        promptSnapshot: '# Task: Test\nInstructions here...',
        previewConfirmedAt: now,
        startedAt: null,
        completedAt: null,
        resultMetadata: null
      });

      expect(createdTask.promptSnapshot).toBe('# Task: Test\nInstructions here...');
      expect(createdTask.previewConfirmedAt).toBe(now);
      expect(createdTask.resultMetadata).toBeNull();

      // Update task with timestamps and metadata
      const updatedTask = await taskRepo.update('task-roundtrip-1', {
        status: 'completed',
        startedAt: now,
        completedAt: now,
        resultMetadata: { success: true, steps: 3, agent: 'agy' }
      });

      expect(updatedTask?.status).toBe('completed');
      expect(updatedTask?.startedAt).toBe(now);
      expect(updatedTask?.completedAt).toBe(now);
      expect(updatedTask?.resultMetadata).toEqual({ success: true, steps: 3, agent: 'agy' });

      // Create and update attempt with promptSnapshot and resultMetadata
      const attempt = await attemptRepo.create({
        id: 'attempt-roundtrip-1',
        taskId: 'task-roundtrip-1',
        status: 'running',
        promptSnapshot: createdTask.promptSnapshot,
        startedAt: now,
        resultMetadata: { initialCheck: 'ok' }
      });

      expect(attempt.promptSnapshot).toBe('# Task: Test\nInstructions here...');
      expect(attempt.resultMetadata).toEqual({ initialCheck: 'ok' });

      const updatedAttempt = await attemptRepo.update('attempt-roundtrip-1', {
        status: 'completed',
        exitCode: 0,
        endedAt: now,
        resultMetadata: { finalResult: 'all passed', exitCode: 0 }
      });

      expect(updatedAttempt?.status).toBe('completed');
      expect(updatedAttempt?.exitCode).toBe(0);
      expect(updatedAttempt?.resultMetadata).toEqual({ finalResult: 'all passed', exitCode: 0 });

      // Verify fetched from fresh query
      const fetchedTask = await taskRepo.findById('task-roundtrip-1');
      expect(fetchedTask?.resultMetadata).toEqual({ success: true, steps: 3, agent: 'agy' });

      const fetchedAttempt = await attemptRepo.findById('attempt-roundtrip-1');
      expect(fetchedAttempt?.resultMetadata).toEqual({ finalResult: 'all passed', exitCode: 0 });
    });
  });

  describe('SqliteWorkspaceRepositoryRepository', () => {
    it('creates, queries and deletes workspace repositories', async () => {
      const repo = new SqliteWorkspaceRepositoryRepository(dbManager.getDb());

      const created = await repo.create({
        id: 'repo-office',
        name: 'creature-office',
        path: '/workspaces/creature-office'
      });
      expect(created.id).toBe('repo-office');

      const all = await repo.findAll();
      expect(all).toHaveLength(1);
      expect(all[0].name).toBe('creature-office');

      const deleted = await repo.delete('repo-office');
      expect(deleted).toBe(true);
      expect(await repo.findById('repo-office')).toBeNull();
    });
  });

  describe('Architectural Boundary: Domain Services decouple from SQLite', () => {
    it('verifies domain services do not import better-sqlite3 driver', () => {
      const servicesDir = path.resolve(__dirname, '../services');
      const serviceFiles = fs.readdirSync(servicesDir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));

      expect(serviceFiles.length).toBeGreaterThan(0);

      for (const file of serviceFiles) {
        const content = fs.readFileSync(path.join(servicesDir, file), 'utf-8');
        expect(content).not.toContain("from 'better-sqlite3'");
        expect(content).not.toContain('from "better-sqlite3"');
        expect(content).not.toContain("require('better-sqlite3')");
      }
    });
  });
});
