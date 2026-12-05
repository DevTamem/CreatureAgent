import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import path from 'node:path';
import { DatabaseManager } from '../db/connection.js';
import { SqliteTaskRepository } from '../repositories/sqlite/taskRepository.js';
import { SqliteAttemptRepository } from '../repositories/sqlite/attemptRepository.js';
import { SqliteAgentRepository } from '../repositories/sqlite/agentRepository.js';
import { SqliteDeskRepository } from '../repositories/sqlite/deskRepository.js';
import { SqliteWorkspaceRepositoryRepository } from '../repositories/sqlite/workspaceRepository.js';
import { SqliteConfigRepository } from '../repositories/sqlite/configRepository.js';
import { ConfigService } from './configService.js';
import { AgentService } from './agentService.js';
import { TaskService } from './taskService.js';
import { AgentEventEmitter } from '../domain/events.js';
import { ProcessManager } from '../process/processManager.js';
import {
  TaskNotFoundError,
  TaskConflictError,
  TaskUnconfirmedError,
  AgentNotFoundError,
  AgentBusyError
} from '../domain/errors.js';
import { InvalidWorkspaceError } from '../utils/workspaceValidation.js';

describe('TaskService and Execution Coordinator (P07)', () => {
  let dbManager: DatabaseManager;
  let taskRepo: SqliteTaskRepository;
  let attemptRepo: SqliteAttemptRepository;
  let agentRepo: SqliteAgentRepository;
  let deskRepo: SqliteDeskRepository;
  let workspaceRepo: SqliteWorkspaceRepositoryRepository;
  let configService: ConfigService;
  let agentService: AgentService;
  let taskService: TaskService;
  let events: AgentEventEmitter;
  let processManager: ProcessManager;

  const validWorkspace = path.resolve('./workspaces/default');

  beforeEach(async () => {
    dbManager = new DatabaseManager(':memory:');
    dbManager.open();

    const configRepo = new SqliteConfigRepository(dbManager.getDb());
    configService = new ConfigService(configRepo);
    await configService.getRawConfig();

    events = new AgentEventEmitter();
    processManager = new ProcessManager(configService, events);

    taskRepo = new SqliteTaskRepository(dbManager.getDb());
    attemptRepo = new SqliteAttemptRepository(dbManager.getDb());
    agentRepo = new SqliteAgentRepository(dbManager.getDb());
    deskRepo = new SqliteDeskRepository(dbManager.getDb());
    workspaceRepo = new SqliteWorkspaceRepositoryRepository(dbManager.getDb());

    agentService = new AgentService(
      agentRepo,
      deskRepo,
      configService,
      events,
      processManager
    );

    taskService = new TaskService(
      taskRepo,
      attemptRepo,
      agentRepo,
      workspaceRepo,
      agentService,
      configService,
      events
    );
  });

  afterEach(async () => {
    await processManager.dispose();
    dbManager.close();
  });

  describe('P07.1 Task Schema & CRUD', () => {
    it('creates, lists and gets tasks with initial pending status', async () => {
      const task = await taskService.createTask({
        title: 'Review PR #12',
        description: 'Verify security changes'
      });

      expect(task.id).toMatch(/^task-/);
      expect(task.title).toBe('Review PR #12');
      expect(task.description).toBe('Verify security changes');
      expect(task.status).toBe('pending');
      expect(task.promptSnapshot).toBeNull();
      expect(task.previewConfirmedAt).toBeNull();

      const fetched = await taskService.getTask(task.id);
      expect(fetched.id).toBe(task.id);

      const all = await taskService.listTasks();
      expect(all).toHaveLength(1);
    });

    it('throws TaskNotFoundError when task is missing', async () => {
      await expect(taskService.getTask('non-existent-task')).rejects.toThrow(
        TaskNotFoundError
      );
    });
  });

  describe('P07.2 Create & Assign API', () => {
    it('assigns task to valid idle agent and unassigns when null', async () => {
      const agent = await agentService.createAgent({
        name: 'DevBot',
        profileId: 'mock',
        workspace: validWorkspace
      });

      const task = await taskService.createTask({
        title: 'Run lint check'
      });

      const assigned = await taskService.assignTask(task.id, agent.id);
      expect(assigned.assignedAgentId).toBe(agent.id);

      // Unassign with null
      const unassigned = await taskService.assignTask(task.id, null);
      expect(unassigned.assignedAgentId).toBeNull();
    });

    it('rejects assignment to non-existent agent with AgentNotFoundError', async () => {
      const task = await taskService.createTask({
        title: 'Test task'
      });

      await expect(
        taskService.assignTask(task.id, 'agent-ghost')
      ).rejects.toThrow(AgentNotFoundError);
    });

    it('rejects assignment when target agent is already busy running a process', async () => {
      const agent = await agentService.createAgent({
        name: 'BusyBot',
        profileId: 'mock',
        workspace: validWorkspace
      });

      // Start agent process
      await agentService.startAgent(agent.id);

      const task = await taskService.createTask({
        title: 'New assignment'
      });

      await expect(
        taskService.assignTask(task.id, agent.id)
      ).rejects.toThrow(AgentBusyError);

      await agentService.stopAgent(agent.id);
    });

    it('rejects reassigning a task while it is in progress', async () => {
      const agent1 = await agentService.createAgent({
        name: 'Worker1',
        profileId: 'mock',
        workspace: validWorkspace
      });
      const agent2 = await agentService.createAgent({
        name: 'Worker2',
        profileId: 'mock',
        workspace: validWorkspace
      });

      const task = await taskService.createTask({
        title: 'Long running task',
        assignedAgentId: agent1.id
      });

      // Set task in_progress in DB
      await taskRepo.update(task.id, { status: 'in_progress' });

      await expect(
        taskService.assignTask(task.id, agent2.id)
      ).rejects.toThrow(TaskConflictError);
    });
  });

  describe('P07.3 Prompt Preview & Confirmation', () => {
    it('generates deterministic prompt preview with workspace and safety rules', async () => {
      const agent = await agentService.createAgent({
        name: 'PromptWorker',
        profileId: 'mock',
        workspace: validWorkspace
      });

      const task = await taskService.createTask({
        title: 'Add database index',
        description: 'Index agent_id on tasks',
        assignedAgentId: agent.id
      });

      const preview1 = await taskService.previewPrompt(task.id);
      const preview2 = await taskService.previewPrompt(task.id);

      expect(preview1.prompt).toBe(preview2.prompt);
      expect(preview1.prompt).toContain('# Task: Add database index');
      expect(preview1.prompt).toContain('Index agent_id on tasks');
      expect(preview1.prompt).toContain(validWorkspace);
      expect(preview1.prompt).toContain('Safety & Execution Instructions');
    });

    it('requires explicit confirmation before execution and saves exact snapshot', async () => {
      const agent = await agentService.createAgent({
        name: 'UnconfirmedWorker',
        profileId: 'mock',
        workspace: validWorkspace
      });

      const task = await taskService.createTask({
        title: 'Unconfirmed task',
        assignedAgentId: agent.id
      });

      // Attempting to execute unconfirmed task throws TaskUnconfirmedError
      await expect(taskService.executeTask(task.id)).rejects.toThrow(
        TaskUnconfirmedError
      );

      // Confirm prompt
      const confirmed = await taskService.confirmPrompt(task.id);
      expect(confirmed.promptSnapshot).not.toBeNull();
      expect(confirmed.previewConfirmedAt).not.toBeNull();
    });

    it('preserves special characters and quotes without evaluation in confirmed prompt', async () => {
      const specialTitle = 'Command `cat /etc/passwd` & "test" $HOME $(pwd) ; exit 0';
      const task = await taskService.createTask({
        title: specialTitle,
        description: 'Special characters: <script>alert(1)</script> && echo $SECRET'
      });

      const confirmed = await taskService.confirmPrompt(task.id);
      expect(confirmed.promptSnapshot).toContain(specialTitle);
      expect(confirmed.promptSnapshot).toContain('<script>alert(1)</script> && echo $SECRET');
    });
  });

  describe('P07.4 Execution Coordinator', () => {
    it('executes task end-to-end with mock success (exitCode 0) and records attempt', async () => {
      const agent = await agentService.createAgent({
        name: 'SuccessAgent',
        profileId: 'mock',
        workspace: validWorkspace
      });

      const task = await taskService.createTask({
        title: 'Build project',
        assignedAgentId: agent.id
      });

      await taskService.confirmPrompt(task.id);

      // Execute with mock success scenario
      const { task: runningTask, attempt } = await taskService.executeTask(task.id, {
        mockScenario: 'success'
      });

      expect(runningTask.status).toBe('in_progress');
      expect(attempt.status).toBe('running');
      expect(attempt.taskId).toBe(task.id);
      expect(attempt.agentId).toBe(agent.id);

      // Wait a tick for mock process exit event to be processed
      await new Promise((r) => setTimeout(r, 50));

      const completedTask = await taskService.getTask(task.id);
      expect(completedTask.status).toBe('completed');
      expect(completedTask.completedAt).not.toBeNull();
      expect(completedTask.resultMetadata).toEqual({ exitCode: 0, success: true });

      const attempts = await taskService.listAttempts(task.id);
      expect(attempts).toHaveLength(1);
      expect(attempts[0].status).toBe('completed');
      expect(attempts[0].exitCode).toBe(0);
    });

    it('executes task end-to-end with mock failure (nonzero exit) and records failure', async () => {
      const agent = await agentService.createAgent({
        name: 'FailingAgent',
        profileId: 'mock',
        workspace: validWorkspace
      });

      const task = await taskService.createTask({
        title: 'Run broken tests',
        assignedAgentId: agent.id
      });

      await taskService.confirmPrompt(task.id);

      await taskService.executeTask(task.id, {
        mockScenario: 'nonzero_exit',
        mockOptions: { exitCode: 2 }
      });

      // Wait a tick for exit event
      await new Promise((r) => setTimeout(r, 50));

      const failedTask = await taskService.getTask(task.id);
      expect(failedTask.status).toBe('failed');
      expect(failedTask.completedAt).not.toBeNull();
      expect(failedTask.resultMetadata).toMatchObject({ exitCode: 2, success: false });

      const attempts = await taskService.listAttempts(task.id);
      expect(attempts[0].status).toBe('failed');
      expect(attempts[0].exitCode).toBe(2);
    });

    it('handles cancellation of in-progress task, stops agent process, and marks cancelled', async () => {
      const agent = await agentService.createAgent({
        name: 'HangingAgent',
        profileId: 'mock',
        workspace: validWorkspace
      });

      const task = await taskService.createTask({
        title: 'Long hanging task',
        assignedAgentId: agent.id
      });

      await taskService.confirmPrompt(task.id);

      // Spawn process that stays running (default scenario)
      await taskService.executeTask(task.id, {
        mockScenario: 'default'
      });

      expect(agentService.getProcessManager().isRunning(agent.id)).toBe(true);

      // Cancel task
      const cancelledTask = await taskService.cancelTask(task.id);
      expect(cancelledTask.status).toBe('cancelled');

      // Verify agent process was stopped
      expect(agentService.getProcessManager().isRunning(agent.id)).toBe(false);

      const attempts = await taskService.listAttempts(task.id);
      expect(attempts[0].status).toBe('cancelled');
    });

    it('supports retrying a failed task and executing again', async () => {
      const agent = await agentService.createAgent({
        name: 'RetryAgent',
        profileId: 'mock',
        workspace: validWorkspace
      });

      const task = await taskService.createTask({
        title: 'Flaky task',
        assignedAgentId: agent.id
      });

      await taskService.confirmPrompt(task.id);

      // 1. First execution fails
      await taskService.executeTask(task.id, {
        mockScenario: 'nonzero_exit',
        mockOptions: { exitCode: 1 }
      });

      await new Promise((r) => setTimeout(r, 50));
      expect((await taskService.getTask(task.id)).status).toBe('failed');

      // 2. Retry task transitions back to pending
      const retried = await taskService.retryTask(task.id);
      expect(retried.status).toBe('pending');

      // 3. Second execution succeeds
      await taskService.executeTask(task.id, {
        mockScenario: 'success'
      });

      await new Promise((r) => setTimeout(r, 50));
      expect((await taskService.getTask(task.id)).status).toBe('completed');

      // Total 2 attempt records
      const attempts = await taskService.listAttempts(task.id);
      expect(attempts).toHaveLength(2);
      expect(attempts[0].status).toBe('failed');
      expect(attempts[1].status).toBe('completed');
    });

    it('rejects retrying completed tasks with TaskConflictError', async () => {
      const agent = await agentService.createAgent({
        name: 'CompletedAgent',
        profileId: 'mock',
        workspace: validWorkspace
      });

      const task = await taskService.createTask({
        title: 'Already done task',
        assignedAgentId: agent.id
      });

      await taskService.confirmPrompt(task.id);
      await taskService.executeTask(task.id, { mockScenario: 'success' });
      await new Promise((r) => setTimeout(r, 50));

      await expect(taskService.retryTask(task.id)).rejects.toThrow(
        TaskConflictError
      );
    });

    it('rejects execution if workspace is outside allowed roots (safety check)', async () => {
      // Create agent in forbidden directory (e.g. system folder)
      const forbiddenWorkspace = 'C:\\Windows\\System32';
      // Bypass createAgent check by direct repository insertion to test execute boundary
      const badAgent = await agentRepo.create({
        id: 'agent-rogue',
        name: 'RogueAgent',
        profileId: 'mock',
        workspace: forbiddenWorkspace
      });

      const task = await taskService.createTask({
        title: 'Rogue task',
        assignedAgentId: badAgent.id
      });

      await taskService.confirmPrompt(task.id);

      await expect(taskService.executeTask(task.id)).rejects.toThrow(
        InvalidWorkspaceError
      );
    });

    it('deletes a pending or completed task permanently and emits task:deleted', async () => {
      const task = await taskService.createTask({ title: 'Delete me' });
      const deletedEvents: string[] = [];
      events.on('task:deleted', (ev) => {
        if (ev.taskId) deletedEvents.push(ev.taskId);
      });

      await taskService.deleteTask(task.id);

      await expect(taskService.getTask(task.id)).rejects.toThrow();
      expect(deletedEvents).toContain(task.id);
    });
  });
});
