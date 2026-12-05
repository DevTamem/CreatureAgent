import crypto from 'node:crypto';
import {
  CreateTaskSchema,
  UpdateTaskSchema,
  transitionTask,
  ApprovedProfileIdSchema,
  type Task,
  type TaskAttempt,
  type CreateTaskDto,
  type UpdateTaskDto,
  type TaskFilter,
  type TaskPromptPreviewResponse
} from '@creature/shared';
import type {
  ITaskRepository,
  ITaskAttemptRepository,
  IAgentRepository,
  IWorkspaceRepositoryRepository
} from '../repositories/interfaces.js';
import type { ConfigService } from './configService.js';
import type { AgentService } from './agentService.js';
import {
  TaskNotFoundError,
  TaskConflictError,
  TaskUnconfirmedError,
  AgentNotFoundError,
  AgentBusyError,
  RepositoryNotFoundError,
  InvalidProfileError
} from '../domain/errors.js';
import { AgentEventEmitter, type IAgentEventEmitter } from '../domain/events.js';
import { assertWorkspaceAllowed } from '../utils/workspaceValidation.js';
import { generateTaskPrompt } from './promptGenerator.js';
import type { MockScenarioType, MockScenarioOptions } from '../process/interfaces.js';

export interface ExecuteTaskOptions {
  mockScenario?: MockScenarioType;
  mockOptions?: MockScenarioOptions;
}

interface ActiveTaskExecution {
  taskId: string;
  attemptId: string;
}

export class TaskService {
  private readonly activeExecutions = new Map<string, ActiveTaskExecution>(); // agentId -> ActiveTaskExecution
  public readonly events: IAgentEventEmitter;

  constructor(
    private readonly taskRepo: ITaskRepository,
    private readonly attemptRepo: ITaskAttemptRepository,
    private readonly agentRepo: IAgentRepository,
    private readonly workspaceRepo: IWorkspaceRepositoryRepository,
    private readonly agentService: AgentService,
    private readonly configService: ConfigService,
    eventEmitter?: IAgentEventEmitter
  ) {
    this.events = eventEmitter ?? new AgentEventEmitter();
    this.agentService.setTaskRepository?.(this.taskRepo);

    // Listen to agent lifecycle / process termination to complete or fail active tasks
    this.events.on('process:exit', (evt) => {
      const agentId = evt.agentId;
      if (!agentId) return;
      void this.handleProcessExit(
        agentId,
        evt.payload as { exitCode?: number; signal?: string }
      );
    });

    this.events.on('agent:error', (evt) => {
      const agentId = evt.agentId;
      if (!agentId) return;
      void this.handleProcessError(
        agentId,
        evt.payload as { error?: string }
      );
    });
  }

  public async reconcileStaleTasks(): Promise<number> {
    const inProgressTasks = await this.taskRepo.findAll({ status: 'in_progress' });
    let reconciledCount = 0;
    const now = new Date().toISOString();
    const errorMsg = 'Server restarted; task execution was interrupted';

    for (const task of inProgressTasks) {
      const isAgentAlive =
        task.assignedAgentId !== null &&
        task.assignedAgentId !== undefined &&
        this.agentService.getProcessManager().isRunning(task.assignedAgentId);

      if (!isAgentAlive) {
        if (task.assignedAgentId) {
          this.activeExecutions.delete(task.assignedAgentId);
        }

        const attempts = await this.attemptRepo.findByTaskId(task.id);
        for (const attempt of attempts) {
          if (attempt.status === 'running') {
            await this.attemptRepo.update(attempt.id, {
              status: 'failed',
              endedAt: now,
              errorMessage: errorMsg,
              resultMetadata: {
                ...(attempt.resultMetadata ?? {}),
                error: errorMsg,
                reconciledOnStartup: true
              }
            });
          }
        }

        await this.taskRepo.update(task.id, {
          status: 'failed',
          completedAt: now,
          resultMetadata: {
            ...(task.resultMetadata ?? {}),
            error: errorMsg,
            reconciledOnStartup: true
          }
        });

        reconciledCount++;
      }
    }

    return reconciledCount;
  }

  public async createTask(input: CreateTaskDto): Promise<Task> {
    const validated = CreateTaskSchema.parse(input);

    // Validate assigned agent if provided
    if (validated.assignedAgentId) {
      const agent = await this.agentRepo.findById(validated.assignedAgentId);
      if (!agent || agent.archivedAt) {
        throw new AgentNotFoundError(validated.assignedAgentId);
      }

      // Check if agent is currently busy
      const isRunning = this.agentService.getProcessManager().isRunning(validated.assignedAgentId);
      if (isRunning) {
        throw new AgentBusyError(
          validated.assignedAgentId,
          'process is already running'
        );
      }

      const activeTasks = await this.taskRepo.findAll({
        assignedAgentId: validated.assignedAgentId,
        status: 'in_progress'
      });
      if (activeTasks.length > 0) {
        throw new AgentBusyError(
          validated.assignedAgentId,
          'agent already has an in-progress task'
        );
      }
    }

    // Validate repository if provided
    if (validated.repositoryId) {
      const repo = await this.workspaceRepo.findById(validated.repositoryId);
      if (!repo) {
        throw new RepositoryNotFoundError(validated.repositoryId);
      }
    }

    const taskId =
      input.id && input.id.trim().length > 0
        ? input.id.trim()
        : `task-${crypto.randomUUID().slice(0, 8)}`;

    const created = await this.taskRepo.create({
      id: taskId,
      title: validated.title,
      description: validated.description ?? '',
      status: 'pending',
      assignedAgentId: validated.assignedAgentId ?? null,
      repositoryId: validated.repositoryId ?? null,
      externalIssueId: validated.externalIssueId ?? null,
      issueNumber: validated.issueNumber ?? null,
      issueUrl: validated.issueUrl ?? null
    });

    this.events.emit({
      type: 'task:created',
      taskId: created.id,
      agentId: created.assignedAgentId ?? '',
      timestamp: new Date().toISOString(),
      payload: { task: created }
    });

    return created;
  }

  public async getTask(id: string): Promise<Task> {
    const task = await this.taskRepo.findById(id);
    if (!task) {
      throw new TaskNotFoundError(id);
    }
    return task;
  }

  public async listTasks(filter?: TaskFilter): Promise<Task[]> {
    return this.taskRepo.findAll(filter);
  }

  public async updateTask(id: string, updates: UpdateTaskDto): Promise<Task> {
    const existing = await this.getTask(id);
    const validated = UpdateTaskSchema.parse(updates);

    // If status is transitioning, validate via state machine
    if (validated.status && validated.status !== existing.status) {
      transitionTask(existing.status, validated.status);
    }

    // If changing assigned agent, validate target agent
    if (
      validated.assignedAgentId !== undefined &&
      validated.assignedAgentId !== existing.assignedAgentId
    ) {
      if (validated.assignedAgentId !== null) {
        const agent = await this.agentRepo.findById(validated.assignedAgentId);
        if (!agent || agent.archivedAt) {
          throw new AgentNotFoundError(validated.assignedAgentId);
        }
        if (this.agentService.getProcessManager().isRunning(validated.assignedAgentId)) {
          throw new AgentBusyError(validated.assignedAgentId, 'process is already running');
        }
      }
    }

    // If changing repository, validate repository exists
    if (validated.repositoryId !== undefined && validated.repositoryId !== null) {
      const repo = await this.workspaceRepo.findById(validated.repositoryId);
      if (!repo) {
        throw new RepositoryNotFoundError(validated.repositoryId);
      }
    }

    const updated = await this.taskRepo.update(id, validated);
    if (!updated) {
      throw new TaskNotFoundError(id);
    }

    this.events.emit({
      type: 'task:updated',
      taskId: updated.id,
      agentId: updated.assignedAgentId ?? '',
      timestamp: new Date().toISOString(),
      payload: { task: updated }
    });

    return updated;
  }

  public async assignTask(taskId: string, agentId: string | null): Promise<Task> {
    const task = await this.getTask(taskId);

    if (task.status === 'in_progress') {
      throw new TaskConflictError(
        `Cannot reassign task '${taskId}' while it is in progress.`
      );
    }

    // Unassign agent
    if (agentId === null) {
      const updated = await this.taskRepo.update(taskId, { assignedAgentId: null });
      if (!updated) throw new TaskNotFoundError(taskId);

      this.events.emit({
        type: 'task:assigned',
        taskId,
        agentId: '',
        timestamp: new Date().toISOString(),
        payload: { task: updated, agentId: null }
      });

      return updated;
    }

    // Check if already assigned to this agent
    if (task.assignedAgentId === agentId) {
      return task;
    }

    // Validate target agent exists and not archived
    const agent = await this.agentRepo.findById(agentId);
    if (!agent || agent.archivedAt) {
      throw new AgentNotFoundError(agentId);
    }

    // Check if agent is currently busy
    if (this.agentService.getProcessManager().isRunning(agentId)) {
      throw new AgentBusyError(agentId, 'agent process is currently running');
    }

    const activeTasks = await this.taskRepo.findAll({
      assignedAgentId: agentId,
      status: 'in_progress'
    });
    if (activeTasks.length > 0) {
      throw new AgentBusyError(agentId, 'agent already has an in-progress task');
    }

    const updated = await this.taskRepo.update(taskId, { assignedAgentId: agentId });
    if (!updated) throw new TaskNotFoundError(taskId);

    this.events.emit({
      type: 'task:assigned',
      taskId,
      agentId,
      timestamp: new Date().toISOString(),
      payload: { task: updated, agentId }
    });

    return updated;
  }

  public async previewPrompt(taskId: string): Promise<TaskPromptPreviewResponse> {
    const task = await this.getTask(taskId);

    let workspacePath = './workspaces/default';
    let repositoryName: string | null = null;

    if (task.assignedAgentId) {
      const agent = await this.agentRepo.findById(task.assignedAgentId);
      if (agent) {
        workspacePath = agent.workspace;
      }
    }

    if (task.repositoryId) {
      const repo = await this.workspaceRepo.findById(task.repositoryId);
      if (repo) {
        repositoryName = repo.fullName ?? repo.name;
        if (!task.assignedAgentId) {
          workspacePath = repo.path;
        }
      }
    }

    const externalIssue =
      task.externalIssueId && task.issueNumber && task.issueUrl
        ? {
            id: task.externalIssueId,
            number: task.issueNumber,
            url: task.issueUrl
          }
        : null;

    const prompt = generateTaskPrompt({
      title: task.title,
      description: task.description,
      workspacePath,
      repositoryName,
      externalIssue
    });

    return {
      taskId: task.id,
      prompt,
      previewGeneratedAt: new Date().toISOString()
    };
  }

  public async confirmPrompt(
    taskId: string,
    options?: { promptSnapshot?: string }
  ): Promise<Task> {
    const task = await this.getTask(taskId);

    if (task.status === 'completed') {
      throw new TaskConflictError(`Cannot confirm prompt for completed task '${taskId}'.`);
    }

    let finalPrompt: string;
    if (options?.promptSnapshot && options.promptSnapshot.trim().length > 0) {
      finalPrompt = options.promptSnapshot.trim();
    } else {
      const preview = await this.previewPrompt(taskId);
      finalPrompt = preview.prompt;
    }

    const now = new Date().toISOString();
    const updated = await this.taskRepo.update(taskId, {
      promptSnapshot: finalPrompt,
      previewConfirmedAt: now
    });

    if (!updated) throw new TaskNotFoundError(taskId);

    this.events.emit({
      type: 'task:updated',
      taskId: updated.id,
      agentId: updated.assignedAgentId ?? '',
      timestamp: now,
      payload: { task: updated }
    });

    return updated;
  }

  public async executeTask(
    taskId: string,
    options?: ExecuteTaskOptions
  ): Promise<{ task: Task; attempt: TaskAttempt }> {
    const task = await this.getTask(taskId);

    // 1. Validate status
    if (task.status !== 'pending') {
      throw new TaskConflictError(
        `Task '${taskId}' status is '${task.status}'; task must be in 'pending' status to execute.`
      );
    }

    // 2. Validate prompt confirmation (P07.3: no execution before confirmation)
    if (!task.promptSnapshot || !task.previewConfirmedAt) {
      throw new TaskUnconfirmedError(
        `Task '${taskId}' prompt must be previewed and confirmed before execution.`
      );
    }

    // 3. Validate assigned agent
    if (!task.assignedAgentId) {
      throw new TaskConflictError(
        `Task '${taskId}' must be assigned to an agent before execution.`
      );
    }

    const agent = await this.agentRepo.findById(task.assignedAgentId);
    if (!agent || agent.archivedAt) {
      throw new AgentNotFoundError(task.assignedAgentId);
    }

    // 4. Validate agent is not busy
    if (this.agentService.getProcessManager().isRunning(agent.id)) {
      throw new AgentBusyError(agent.id, 'agent process is already running');
    }

    if (this.activeExecutions.has(agent.id)) {
      throw new AgentBusyError(agent.id, 'agent is currently executing another task');
    }

    // 5. Validate workspace path boundary
    const rawConfig = await this.configService.getRawConfig();
    assertWorkspaceAllowed(agent.workspace, rawConfig.allowedWorkspaceRoots);

    // 6. Validate approved profile
    const profileResult = ApprovedProfileIdSchema.safeParse(agent.profileId);
    if (!profileResult.success) {
      throw new InvalidProfileError(agent.profileId);
    }

    const now = new Date().toISOString();

    // 7. Transition status and create attempt in DB before emitting events (P07.4)
    transitionTask(task.status, 'in_progress');

    const attemptId = `attempt-${crypto.randomUUID().slice(0, 8)}`;
    const attempt = await this.attemptRepo.create({
      id: attemptId,
      taskId: task.id,
      agentId: agent.id,
      status: 'running',
      promptSnapshot: task.promptSnapshot,
      startedAt: now
    });

    const updatedTask = await this.taskRepo.update(task.id, {
      status: 'in_progress',
      startedAt: now
    });

    if (!updatedTask) throw new TaskNotFoundError(task.id);

    // Persisted before emitting events
    this.events.emit({
      type: 'task:attempt_started',
      taskId: task.id,
      agentId: agent.id,
      timestamp: now,
      payload: { attemptId, attempt }
    });

    this.events.emit({
      type: 'task:status_changed',
      taskId: task.id,
      agentId: agent.id,
      timestamp: now,
      payload: { status: 'in_progress', task: updatedTask }
    });

    // 8. Register active execution
    this.activeExecutions.set(agent.id, { taskId: task.id, attemptId });

    // 9. Deliver context via documented profile mechanism and launch process
    try {
      await this.agentService.startAgent(agent.id, {
        taskId: task.id,
        prompt: task.promptSnapshot,
        mockScenario: options?.mockScenario,
        mockOptions: options?.mockOptions
      });
    } catch (err) {
      // If start fails, reconcile attempt and task to failed
      this.activeExecutions.delete(agent.id);
      const failNow = new Date().toISOString();
      const errorMsg = err instanceof Error ? err.message : String(err);

      await this.attemptRepo.update(attemptId, {
        status: 'failed',
        endedAt: failNow,
        errorMessage: errorMsg
      });

      const failedTask = await this.taskRepo.update(task.id, {
        status: 'failed',
        completedAt: failNow,
        resultMetadata: { error: errorMsg }
      });

      this.events.emit({
        type: 'task:attempt_failed',
        taskId: task.id,
        agentId: agent.id,
        timestamp: failNow,
        payload: { attemptId, error: errorMsg }
      });

      this.events.emit({
        type: 'task:status_changed',
        taskId: task.id,
        agentId: agent.id,
        timestamp: failNow,
        payload: { status: 'failed', error: errorMsg, task: failedTask }
      });

      throw err;
    }

    return { task: updatedTask, attempt };
  }

  private async stopActiveExecutionForTask(taskId: string): Promise<string | null> {
    let activeAgentId: string | null = null;
    let attemptId: string | null = null;

    for (const [agentId, exec] of this.activeExecutions.entries()) {
      if (exec.taskId === taskId) {
        activeAgentId = agentId;
        attemptId = exec.attemptId;
        break;
      }
    }

    if (activeAgentId) {
      this.activeExecutions.delete(activeAgentId);
      // Stop agent process
      try {
        await this.agentService.stopAgent(activeAgentId, { force: true });
      } catch {
        // Process may have already exited
      }
    }

    return attemptId;
  }

  public async cancelTask(taskId: string): Promise<Task> {
    const task = await this.getTask(taskId);

    if (task.status === 'completed') {
      throw new TaskConflictError(`Cannot cancel completed task '${taskId}'.`);
    }

    if (task.status === 'cancelled') {
      return task;
    }

    const now = new Date().toISOString();

    if (task.status === 'in_progress') {
      const attemptId = await this.stopActiveExecutionForTask(taskId);

      if (attemptId) {
        await this.attemptRepo.update(attemptId, {
          status: 'cancelled',
          endedAt: now,
          errorMessage: 'Task cancelled by user'
        });
      } else {
        // Find latest running attempt for task
        const attempts = await this.attemptRepo.findByTaskId(taskId);
        const runningAttempt = attempts.reverse().find((a) => a.status === 'running');
        if (runningAttempt) {
          await this.attemptRepo.update(runningAttempt.id, {
            status: 'cancelled',
            endedAt: now,
            errorMessage: 'Task cancelled by user'
          });
        }
      }

      transitionTask(task.status, 'cancelled');
      const updated = await this.taskRepo.update(taskId, {
        status: 'cancelled',
        completedAt: now
      });

      if (!updated) throw new TaskNotFoundError(taskId);

      this.events.emit({
        type: 'task:status_changed',
        taskId,
        agentId: task.assignedAgentId ?? '',
        timestamp: now,
        payload: { status: 'cancelled', task: updated }
      });

      return updated;
    }

    // Pending -> Cancelled
    transitionTask(task.status, 'cancelled');
    const updated = await this.taskRepo.update(taskId, {
      status: 'cancelled',
      completedAt: now
    });

    if (!updated) throw new TaskNotFoundError(taskId);

    this.events.emit({
      type: 'task:status_changed',
      taskId,
      agentId: task.assignedAgentId ?? '',
      timestamp: now,
      payload: { status: 'cancelled', task: updated }
    });

    return updated;
  }

  public async deleteTask(taskId: string): Promise<void> {
    const task = await this.getTask(taskId);

    if (task.status === 'in_progress') {
      await this.stopActiveExecutionForTask(taskId);
    }

    const deleted = await this.taskRepo.delete(taskId);
    if (!deleted) {
      throw new TaskNotFoundError(taskId);
    }

    this.events.emit({
      type: 'task:deleted',
      taskId,
      agentId: task.assignedAgentId ?? '',
      timestamp: new Date().toISOString(),
      payload: { taskId }
    });
  }

  public async retryTask(taskId: string): Promise<Task> {
    const task = await this.getTask(taskId);

    if (task.status !== 'failed' && task.status !== 'cancelled') {
      throw new TaskConflictError(
        `Only failed or cancelled tasks can be retried (current status: '${task.status}').`
      );
    }

    transitionTask(task.status, 'pending');

    const updated = await this.taskRepo.update(taskId, {
      status: 'pending',
      startedAt: null,
      completedAt: null,
      resultMetadata: null
    });

    if (!updated) throw new TaskNotFoundError(taskId);

    this.events.emit({
      type: 'task:status_changed',
      taskId,
      agentId: task.assignedAgentId ?? '',
      timestamp: new Date().toISOString(),
      payload: { status: 'pending', task: updated }
    });

    return updated;
  }

  public async listAttempts(taskId: string): Promise<TaskAttempt[]> {
    await this.getTask(taskId); // Asserts task exists
    return this.attemptRepo.findByTaskId(taskId);
  }

  private async handleProcessExit(
    agentId: string,
    payload: { exitCode?: number; signal?: string }
  ): Promise<void> {
    const execution = this.activeExecutions.get(agentId);
    if (!execution) return;

    this.activeExecutions.delete(agentId);
    const { taskId, attemptId } = execution;
    const now = new Date().toISOString();
    const exitCode = payload.exitCode ?? 0;

    const task = await this.taskRepo.findById(taskId);
    if (!task) return;

    if (exitCode === 0 && !payload.signal) {
      // Completed successfully
      await this.attemptRepo.update(attemptId, {
        status: 'completed',
        endedAt: now,
        exitCode: 0,
        resultMetadata: { exitCode: 0, success: true }
      });

      try {
        transitionTask(task.status, 'completed');
      } catch {
        // already in final state or same
      }

      const updated = await this.taskRepo.update(taskId, {
        status: 'completed',
        completedAt: now,
        resultMetadata: { exitCode: 0, success: true }
      });

      this.events.emit({
        type: 'task:attempt_completed',
        taskId,
        agentId,
        timestamp: now,
        payload: { attemptId, exitCode: 0 }
      });

      this.events.emit({
        type: 'task:status_changed',
        taskId,
        agentId,
        timestamp: now,
        payload: { status: 'completed', task: updated }
      });
    } else {
      // Failed with non-zero exit code or terminated by signal
      const errorMsg = payload.signal
        ? `Process terminated by signal ${payload.signal}`
        : `Process exited with code ${exitCode}`;
      await this.attemptRepo.update(attemptId, {
        status: 'failed',
        endedAt: now,
        exitCode,
        errorMessage: errorMsg,
        resultMetadata: { exitCode, signal: payload.signal ?? null, success: false }
      });

      try {
        transitionTask(task.status, 'failed');
      } catch {
        // already in final state or same
      }

      const updated = await this.taskRepo.update(taskId, {
        status: 'failed',
        completedAt: now,
        resultMetadata: { exitCode, error: errorMsg, success: false }
      });

      this.events.emit({
        type: 'task:attempt_failed',
        taskId,
        agentId,
        timestamp: now,
        payload: { attemptId, exitCode, error: errorMsg }
      });

      this.events.emit({
        type: 'task:status_changed',
        taskId,
        agentId,
        timestamp: now,
        payload: { status: 'failed', task: updated }
      });
    }
  }

  private async handleProcessError(
    agentId: string,
    payload: { error?: string }
  ): Promise<void> {
    const execution = this.activeExecutions.get(agentId);
    if (!execution) return;

    this.activeExecutions.delete(agentId);
    const { taskId, attemptId } = execution;
    const now = new Date().toISOString();
    const errorMsg = payload.error ?? 'Process crashed or errored';

    await this.attemptRepo.update(attemptId, {
      status: 'failed',
      endedAt: now,
      exitCode: 1,
      errorMessage: errorMsg,
      resultMetadata: { error: errorMsg, success: false }
    });

    const task = await this.taskRepo.findById(taskId);
    if (task && task.status === 'in_progress') {
      try {
        transitionTask(task.status, 'failed');
      } catch {
        // ignore
      }
      const updated = await this.taskRepo.update(taskId, {
        status: 'failed',
        completedAt: now,
        resultMetadata: { error: errorMsg, success: false }
      });

      this.events.emit({
        type: 'task:attempt_failed',
        taskId,
        agentId,
        timestamp: now,
        payload: { attemptId, exitCode: 1, error: errorMsg }
      });

      this.events.emit({
        type: 'task:status_changed',
        taskId,
        agentId,
        timestamp: now,
        payload: { status: 'failed', error: errorMsg, task: updated }
      });
    }
  }
}
