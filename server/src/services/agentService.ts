import crypto from 'node:crypto';
import {
  AgentSchema,
  CreateAgentSchema,
  UpdateAgentSchema,
  ApprovedProfileIdSchema,
  CreatureWearablesSchema,
  transitionProcess,
  transitionAgent,
  type Agent,
  type AgentRuntimeState,
  type CreateAgentDto,
  type UpdateAgentDto,
  type CreatureWearables,
  type WaitingReason
} from '@creature/shared';
import type {
  IAgentRepository,
  IDeskRepository,
  ITaskRepository
} from '../repositories/interfaces.js';
import type { ConfigService } from './configService.js';
import {
  AgentNotFoundError,
  DeskNotFoundError,
  DeskAlreadyOccupiedError,
  InvalidProfileError,
  AgentConflictError
} from '../domain/errors.js';
import {
  AgentEventEmitter,
  type IAgentEventEmitter
} from '../domain/events.js';
import { assertWorkspaceAllowed } from '../utils/workspaceValidation.js';
import {
  ProcessManager,
  type StartProcessOptions,
  type StopProcessOptions
} from '../process/processManager.js';
import type { MockScenarioType, MockScenarioOptions } from '../process/interfaces.js';

export interface StartAgentOptions extends StartProcessOptions {
  taskId?: string;
  sessionId?: string;
  cols?: number;
  rows?: number;
  mockScenario?: MockScenarioType;
  mockOptions?: MockScenarioOptions;
}

export interface StopAgentOptions extends StopProcessOptions {
  exitCode?: number;
  signal?: string;
  force?: boolean;
  timeoutMs?: number;
}

export interface ArchiveAgentOptions {
  confirmStop?: boolean;
}

export class AgentService {
  private readonly runtimeStates = new Map<string, AgentRuntimeState>();
  public readonly events: IAgentEventEmitter;
  private readonly processManager: ProcessManager;
  private taskRepo?: ITaskRepository;

  constructor(
    private readonly agentRepo: IAgentRepository,
    private readonly deskRepo: IDeskRepository,
    private readonly configService: ConfigService,
    eventEmitter?: IAgentEventEmitter,
    processManager?: ProcessManager,
    taskRepo?: ITaskRepository
  ) {
    this.events = eventEmitter ?? new AgentEventEmitter();
    this.processManager =
      processManager ?? new ProcessManager(this.configService, this.events);
    this.taskRepo = taskRepo;

    // Synchronize agent runtime state and DB when processes terminate or error
    this.events.on('process:exit', (evt) => {
      void this.handleProcessExit(
        evt.agentId,
        evt.payload as { exitCode?: number; signal?: string }
      );
    });

    this.events.on('agent:error', (evt) => {
      void this.handleProcessError(
        evt.agentId,
        evt.payload as { error?: string }
      );
    });
  }

  public setTaskRepository(taskRepo: ITaskRepository): void {
    this.taskRepo = taskRepo;
  }

  public async hasActiveWork(agentId: string): Promise<{
    isRunning: boolean;
    hasActiveTask: boolean;
    activeTaskIds: string[];
  }> {
    const existing = await this.agentRepo.findById(agentId);
    const runtime = existing ? this.getOrCreateRuntimeState(existing) : null;
    const isRunning =
      this.processManager.isRunning(agentId) ||
      runtime?.processStatus === 'running' ||
      runtime?.processStatus === 'starting';

    const inProgressTasks = this.taskRepo
      ? await this.taskRepo.findAll({ assignedAgentId: agentId, status: 'in_progress' })
      : [];
    const activeTaskIds = [...new Set([
      ...(runtime?.currentTaskId ? [runtime.currentTaskId] : []),
      ...inProgressTasks.map((t) => t.id)
    ])];

    return {
      isRunning,
      hasActiveTask: activeTaskIds.length > 0,
      activeTaskIds
    };
  }

  private async stopActiveWorkForAgent(agentId: string, reason: string): Promise<void> {
    const existing = await this.agentRepo.findById(agentId);
    if (!existing) return;
    const runtime = this.getOrCreateRuntimeState(existing);

    if (
      this.processManager.isRunning(agentId) ||
      runtime.processStatus === 'running' ||
      runtime.processStatus === 'starting'
    ) {
      await this.stopAgent(agentId, { force: true });
    }

    runtime.currentTaskId = null;
    runtime.currentSessionId = null;

    if (this.taskRepo) {
      const inProgressTasks = await this.taskRepo.findAll({
        assignedAgentId: agentId,
        status: 'in_progress'
      });
      const now = new Date().toISOString();
      for (const task of inProgressTasks) {
        const updatedTask = await this.taskRepo.update(task.id, {
          status: 'failed',
          completedAt: now,
          resultMetadata: {
            ...(task.resultMetadata ?? {}),
            error: reason,
            stoppedByConfirmation: true
          }
        });
        this.events.emit({
          type: 'task:status_changed',
          taskId: task.id,
          agentId,
          timestamp: now,
          payload: { status: 'failed', error: reason, task: updatedTask }
        });
      }
    }
  }

  public async reconcileStaleStates(): Promise<number> {
    const allAgents = await this.agentRepo.findAll({ includeArchived: true });
    let reconciledCount = 0;
    const now = new Date().toISOString();

    for (const agent of allAgents) {
      const isAlive = this.processManager.isRunning(agent.id);
      if (!isAlive && (agent.status === 'running' || agent.status === 'waiting')) {
        const runtime = this.getOrCreateRuntimeState(agent);
        runtime.status = 'stopped';
        runtime.processStatus = 'stopped';
        runtime.currentTaskId = null;
        runtime.currentSessionId = null;
        runtime.waitingReason = null;
        runtime.stoppedAt = now;
        runtime.lastError = 'Server restarted; previous session was terminated';
        runtime.updatedAt = now;
        await this.agentRepo.update(agent.id, { status: 'stopped' });
        reconciledCount++;
      }
    }
    return reconciledCount;
  }

  private getOrCreateRuntimeState(agent: Agent): AgentRuntimeState {
    let state = this.runtimeStates.get(agent.id);
    if (!state) {
      const isAlive = this.processManager.isRunning(agent.id);
      const isStale =
        !isAlive &&
        (agent.status === 'running' ||
          agent.status === 'waiting' ||
          agent.processStatus === 'running');
      state = {
        agentId: agent.id,
        status: isStale ? 'stopped' : (agent.status ?? 'idle'),
        processStatus: isStale ? 'stopped' : (agent.processStatus ?? 'stopped'),
        currentTaskId: isStale ? null : (agent.currentTaskId ?? null),
        currentSessionId: isStale ? null : (agent.currentSessionId ?? null),
        startedAt: agent.startedAt ?? null,
        stoppedAt: isStale ? new Date().toISOString() : (agent.stoppedAt ?? null),
        exitCode: agent.exitCode ?? null,
        terminationSignal: agent.terminationSignal ?? null,
        waitingReason: isStale ? null : (agent.waitingReason ?? null),
        lastError: isStale
          ? 'Server restarted; previous session was terminated'
          : (agent.lastError ?? null),
        updatedAt: agent.updatedAt
      };
      this.runtimeStates.set(agent.id, state);
    }
    return state;
  }

  private mergeRuntimeSnapshot(agent: Agent): Agent {
    const runtime = this.getOrCreateRuntimeState(agent);
    return AgentSchema.parse({
      ...agent,
      status: runtime.status,
      processStatus: runtime.processStatus,
      currentTaskId: runtime.currentTaskId ?? null,
      currentSessionId: runtime.currentSessionId ?? null,
      startedAt: runtime.startedAt ?? null,
      stoppedAt: runtime.stoppedAt ?? null,
      exitCode: runtime.exitCode ?? null,
      terminationSignal: runtime.terminationSignal ?? null,
      waitingReason: runtime.waitingReason ?? null,
      lastError: runtime.lastError ?? null
    });
  }

  public async getAgent(id: string): Promise<Agent | null> {
    const persistent = await this.agentRepo.findById(id);
    if (!persistent) {
      return null;
    }
    return this.mergeRuntimeSnapshot(persistent);
  }

  public async listAgents(filter?: { includeArchived?: boolean }): Promise<Agent[]> {
    const agents = await this.agentRepo.findAll(filter);
    return agents.map((agent) => this.mergeRuntimeSnapshot(agent));
  }

  public async createAgent(input: CreateAgentDto & { id?: string }): Promise<Agent> {
    const validated = CreateAgentSchema.parse(input);

    // Validate approved profile ID
    const profileResult = ApprovedProfileIdSchema.safeParse(validated.profileId);
    if (!profileResult.success) {
      throw new InvalidProfileError(validated.profileId);
    }

    // Validate workspace path on server against allowed workspace roots
    const config = await this.configService.getRawConfig();
    assertWorkspaceAllowed(validated.workspace, config.allowedWorkspaceRoots);

    const agentId = input.id && input.id.trim().length > 0
      ? input.id.trim()
      : `agent-${crypto.randomUUID().slice(0, 8)}`;

    // If deskId is specified, check uniqueness and desk existence
    if (validated.deskId) {
      const desk = await this.deskRepo.findById(validated.deskId);
      if (!desk) {
        throw new DeskNotFoundError(validated.deskId);
      }

      const occupying = await this.agentRepo.findByDeskId(validated.deskId);
      if (occupying && occupying.id !== agentId) {
        throw new DeskAlreadyOccupiedError(validated.deskId, occupying.id);
      }
    }

    const created = await this.agentRepo.create({
      id: agentId,
      name: validated.name,
      role: validated.role,
      speciesId: validated.speciesId,
      appearanceId: validated.appearanceId,
      variant: validated.variant,
      deskId: validated.deskId ?? null,
      profileId: validated.profileId,
      workspace: validated.workspace,
      repositoryId: validated.repositoryId ?? null,
      metadata: validated.metadata
    });

    // Ensure desk's assignedAgentId is synced (transactional inside SqliteAgentRepository)
    if (validated.deskId) {
      await this.deskRepo.update(validated.deskId, {
        assignedAgentId: agentId
      });
    }

    const merged = this.mergeRuntimeSnapshot(created);

    this.events.emit({
      type: 'agent:created',
      agentId: merged.id,
      timestamp: new Date().toISOString(),
      payload: { agent: merged }
    });

    return merged;
  }

  public async updateAgent(id: string, updates: UpdateAgentDto): Promise<Agent> {
    const validated = UpdateAgentSchema.parse(updates);

    const existing = await this.agentRepo.findById(id);
    if (!existing) {
      throw new AgentNotFoundError(id);
    }

    if (existing.archivedAt) {
      throw new AgentConflictError(`Cannot update archived agent '${id}'`);
    }

    // Validate profile ID if provided
    if (validated.profileId !== undefined) {
      const profileResult = ApprovedProfileIdSchema.safeParse(validated.profileId);
      if (!profileResult.success) {
        throw new InvalidProfileError(validated.profileId);
      }
    }

    // Validate workspace path if provided
    if (validated.workspace !== undefined) {
      const config = await this.configService.getRawConfig();
      assertWorkspaceAllowed(validated.workspace, config.allowedWorkspaceRoots);
    }

    const isReassigningDesk =
      validated.deskId !== undefined && (validated.deskId ?? null) !== (existing.deskId ?? null);
    const isChangingExecutionEnv =
      (validated.workspace !== undefined && validated.workspace !== existing.workspace) ||
      (validated.profileId !== undefined && validated.profileId !== existing.profileId);

    if (isReassigningDesk || isChangingExecutionEnv) {
      const activeWork = await this.hasActiveWork(id);
      if (activeWork.isRunning || activeWork.hasActiveTask) {
        if (!validated.confirmStop) {
          throw new AgentConflictError(
            `Cannot reassign desk or change workspace/profile for agent '${id}' while its process is running or a task is in progress. Stop the agent first or confirm stopping active work.`
          );
        }
        await this.stopActiveWorkForAgent(id, 'Agent desk or configuration was reassigned');
      }
    }

    // Validate desk assignment and optional occupant displacement BEFORE writing
    let displacedOccupantId: string | null = null;
    if (validated.deskId !== undefined && validated.deskId !== null) {
      const desk = await this.deskRepo.findById(validated.deskId);
      if (!desk) {
        throw new DeskNotFoundError(validated.deskId);
      }

      const occupying = await this.agentRepo.findByDeskId(validated.deskId);
      if (occupying && occupying.id !== id) {
        if (!validated.displaceOccupant) {
          throw new DeskAlreadyOccupiedError(validated.deskId, occupying.id);
        }

        const occupantWork = await this.hasActiveWork(occupying.id);
        if (occupantWork.isRunning || occupantWork.hasActiveTask) {
          if (!validated.confirmStop) {
            throw new AgentConflictError(
              `Cannot displace occupying agent '${occupying.id}' from desk '${validated.deskId}' while its process is running or a task is in progress. Stop the agent first or confirm stopping active work.`
            );
          }
          await this.stopActiveWorkForAgent(
            occupying.id,
            `Displaced from desk '${validated.deskId}'`
          );
        }
        displacedOccupantId = occupying.id;
      }
    }

    const { confirmStop: _confirmStop, displaceOccupant, ...repoFields } = validated;
    const updated = await this.agentRepo.update(id, {
      ...repoFields,
      displaceOccupant
    });
    if (!updated) {
      throw new AgentNotFoundError(id);
    }

    // Keep deskRepo synchronized after transactional agent update
    if (validated.deskId !== undefined) {
      if (validated.deskId !== null) {
        if (existing.deskId && existing.deskId !== validated.deskId) {
          await this.deskRepo.update(existing.deskId, { assignedAgentId: null });
        }
        await this.deskRepo.update(validated.deskId, { assignedAgentId: id });
      } else if (existing.deskId) {
        await this.deskRepo.update(existing.deskId, { assignedAgentId: null });
      }
    }

    if (displacedOccupantId) {
      const refreshedDisplaced = await this.agentRepo.findById(displacedOccupantId);
      if (refreshedDisplaced) {
        const mergedDisplaced = this.mergeRuntimeSnapshot(refreshedDisplaced);
        this.events.emit({
          type: 'agent:updated',
          agentId: displacedOccupantId,
          timestamp: new Date().toISOString(),
          payload: { updates: { deskId: null }, agent: mergedDisplaced }
        });
      }
    }

    const merged = this.mergeRuntimeSnapshot(updated);
    const now = new Date().toISOString();

    this.events.emit({
      type: 'agent:updated',
      agentId: id,
      timestamp: now,
      payload: { updates: validated, agent: merged }
    });

    return merged;
  }

  public async updateWearables(id: string, wearables: CreatureWearables): Promise<Agent> {
    const validated = CreatureWearablesSchema.parse(wearables);

    const existing = await this.agentRepo.findById(id);
    if (!existing) {
      throw new AgentNotFoundError(id);
    }

    if (existing.archivedAt) {
      throw new AgentConflictError(`Cannot update wearables for archived agent '${id}'`);
    }

    const updated = await this.agentRepo.update(id, { wearables: validated });
    if (!updated) {
      throw new AgentNotFoundError(id);
    }

    const merged = this.mergeRuntimeSnapshot(updated);
    const now = new Date().toISOString();

    this.events.emit({
      type: 'agent:wearables_updated',
      agentId: id,
      timestamp: now,
      payload: { wearables: validated, agent: merged }
    });

    this.events.emit({
      type: 'agent:updated',
      agentId: id,
      timestamp: now,
      payload: { updates: { wearables: validated }, agent: merged }
    });

    return merged;
  }

  private async handleProcessExit(
    agentId: string,
    payload: { exitCode?: number; signal?: string }
  ): Promise<void> {
    const existing = await this.agentRepo.findById(agentId);
    if (!existing) return;

    const runtime = this.getOrCreateRuntimeState(existing);
    if (runtime.processStatus === 'stopped' || runtime.processStatus === 'stopping') return;

    const exitCode = payload.exitCode ?? 0;
    const now = new Date().toISOString();

    if (exitCode === 0) {
      try {
        transitionProcess(runtime.processStatus, 'stopping');
      } catch {
        // ignore
      }
      try {
        runtime.processStatus = transitionProcess('stopping', 'stopped');
      } catch {
        runtime.processStatus = 'stopped';
      }
      try {
        runtime.status = transitionAgent(runtime.status, 'stopped');
      } catch {
        runtime.status = 'stopped';
      }
      runtime.stoppedAt = now;
      runtime.exitCode = 0;
      runtime.terminationSignal = payload.signal ?? null;
      runtime.currentTaskId = null;
      runtime.currentSessionId = null;
      runtime.waitingReason = null;
      runtime.updatedAt = now;

      await this.agentRepo.update(agentId, { status: runtime.status });

      this.events.emit({
        type: 'agent:stopped',
        agentId,
        timestamp: now,
        payload: { agent: this.mergeRuntimeSnapshot(existing) }
      });
      this.events.emit({
        type: 'agent:status_changed',
        agentId,
        timestamp: now,
        payload: { status: runtime.status, processStatus: runtime.processStatus }
      });
    } else {
      const wasAlreadyCrashed = runtime.processStatus === 'crashed';
      try {
        runtime.processStatus = transitionProcess(runtime.processStatus, 'crashed');
      } catch {
        runtime.processStatus = 'crashed';
      }
      try {
        runtime.status = transitionAgent(runtime.status, 'error');
      } catch {
        runtime.status = 'error';
      }
      runtime.stoppedAt = now;
      runtime.exitCode = exitCode;
      runtime.terminationSignal = payload.signal ?? null;
      runtime.currentTaskId = null;
      runtime.currentSessionId = null;
      runtime.waitingReason = null;
      if (!wasAlreadyCrashed || !runtime.lastError) {
        runtime.lastError = `Process exited with code ${exitCode}`;
      }
      runtime.updatedAt = now;

      await this.agentRepo.update(agentId, { status: runtime.status });

      this.events.emit({
        type: 'agent:status_changed',
        agentId,
        timestamp: now,
        payload: { status: runtime.status, processStatus: runtime.processStatus }
      });
    }
  }

  private async handleProcessError(
    agentId: string,
    payload: { error?: string }
  ): Promise<void> {
    const existing = await this.agentRepo.findById(agentId);
    if (!existing) return;

    const runtime = this.getOrCreateRuntimeState(existing);
    if (runtime.processStatus === 'crashed') return;

    try {
      runtime.processStatus = transitionProcess(runtime.processStatus, 'crashed');
    } catch {
      runtime.processStatus = 'crashed';
    }
    try {
      runtime.status = transitionAgent(runtime.status, 'error');
    } catch {
      runtime.status = 'error';
    }
    const now = new Date().toISOString();
    runtime.stoppedAt = now;
    runtime.currentTaskId = null;
    runtime.currentSessionId = null;
    runtime.waitingReason = null;
    runtime.lastError = payload.error ?? 'Unknown process error';
    runtime.updatedAt = now;

    await this.agentRepo.update(agentId, { status: runtime.status });

    this.events.emit({
      type: 'agent:status_changed',
      agentId,
      timestamp: now,
      payload: { status: runtime.status, processStatus: runtime.processStatus }
    });
  }

  public async archiveAgent(id: string, options?: ArchiveAgentOptions): Promise<Agent> {
    const existing = await this.agentRepo.findById(id);
    if (!existing) {
      throw new AgentNotFoundError(id);
    }

    // Requirement: "Do not silently kill a process on archive."
    const runtime = this.getOrCreateRuntimeState(existing);
    const activeWork = await this.hasActiveWork(id);
    if (activeWork.isRunning || activeWork.hasActiveTask) {
      if (!options?.confirmStop) {
        throw new AgentConflictError(
          `Cannot archive agent '${id}' while its process is running (status: ${runtime.processStatus}). Stop the agent before archiving.`
        );
      }
      await this.stopActiveWorkForAgent(id, 'Agent was archived');
    }

    const archived = await this.agentRepo.archive(id);
    if (!archived) {
      throw new AgentNotFoundError(id);
    }

    // Keep deskRepo synchronized after transactional archive
    if (existing.deskId) {
      await this.deskRepo.update(existing.deskId, { assignedAgentId: null });
    }

    runtime.status = 'stopped';
    runtime.processStatus = 'stopped';
    runtime.currentTaskId = null;
    runtime.currentSessionId = null;
    runtime.waitingReason = null;
    runtime.updatedAt = new Date().toISOString();

    const merged = this.mergeRuntimeSnapshot(archived);

    this.events.emit({
      type: 'agent:archived',
      agentId: id,
      timestamp: new Date().toISOString(),
      payload: { agent: merged }
    });

    return merged;
  }

  public async deleteAgent(id: string, options?: ArchiveAgentOptions): Promise<boolean> {
    const existing = await this.agentRepo.findById(id);
    if (!existing) {
      return false;
    }

    const activeWork = await this.hasActiveWork(id);
    if (activeWork.isRunning || activeWork.hasActiveTask) {
      if (!options?.confirmStop) {
        throw new AgentConflictError(
          `Cannot delete agent '${id}' while its process is running. Stop the agent before deleting.`
        );
      }
      await this.stopActiveWorkForAgent(id, 'Agent was deleted');
    }

    const deleted = await this.agentRepo.delete(id);
    if (existing.deskId) {
      await this.deskRepo.update(existing.deskId, { assignedAgentId: null });
    }
    if (deleted) {
      this.runtimeStates.delete(id);
      this.events.emit({
        type: 'agent:deleted',
        agentId: id,
        timestamp: new Date().toISOString(),
        payload: { agentId: id }
      });
    }
    return deleted;
  }

  public getActiveProcessesCount(): number {
    return this.processManager.getActiveCount();
  }

  public async startAgent(id: string, options?: StartAgentOptions): Promise<Agent> {
    const existing = await this.agentRepo.findById(id);
    if (!existing) {
      throw new AgentNotFoundError(id);
    }

    if (existing.archivedAt) {
      throw new AgentConflictError(`Cannot start archived agent '${id}'`);
    }

    const config = await this.configService.getRawConfig();

    // Validate workspace path at launch boundary
    assertWorkspaceAllowed(existing.workspace, config.allowedWorkspaceRoots);

    const runtime = this.getOrCreateRuntimeState(existing);

    // Prevent duplicate starts
    if (
      this.processManager.isRunning(id) ||
      runtime.processStatus === 'running' ||
      runtime.processStatus === 'starting'
    ) {
      throw new AgentConflictError(`Process for agent '${id}' is already running.`);
    }

    // If agent was stopped, transition to idle first
    if (runtime.status === 'stopped') {
      transitionAgent(runtime.status, 'idle');
      runtime.status = 'idle';
    }

    // Transition process status: stopped/crashed -> starting
    transitionProcess(runtime.processStatus, 'starting');
    runtime.processStatus = 'starting';

    // Resolve model & effort from explicit start options or saved agent metadata
    const meta = (existing.metadata ?? {}) as Record<string, unknown>;
    const resolvedModel =
      options?.model ??
      (typeof meta.model === 'string' && meta.model.trim().length > 0
        ? meta.model.trim()
        : undefined);
    const validEfforts = new Set(['low', 'medium', 'high', 'xhigh', 'max']);
    const resolvedEffort =
      options?.effort ??
      (typeof meta.effort === 'string' && validEfforts.has(meta.effort)
        ? (meta.effort as StartProcessOptions['effort'])
        : undefined);
    const resolvedOptions: StartProcessOptions = {
      ...options,
      ...(resolvedModel !== undefined ? { model: resolvedModel } : {}),
      ...(resolvedEffort !== undefined ? { effort: resolvedEffort } : {})
    };

    // Attempt process spawn via ProcessManager
    try {
      await this.processManager.start(existing, resolvedOptions);
    } catch (err) {
      // Spawn failed: mark running ONLY after successful spawn!
      const now = new Date().toISOString();
      try {
        runtime.processStatus = transitionProcess('starting', 'crashed');
      } catch {
        runtime.processStatus = 'crashed';
      }
      try {
        runtime.status = transitionAgent(runtime.status, 'error');
      } catch {
        runtime.status = 'error';
      }
      runtime.lastError = err instanceof Error ? err.message : String(err);
      runtime.updatedAt = now;
      await this.agentRepo.update(id, { status: 'error' });

      this.events.emit({
        type: 'agent:status_changed',
        agentId: id,
        timestamp: now,
        payload: { status: 'error', processStatus: 'crashed' }
      });

      throw err;
    }

    // Transition process status: starting -> running
    const newProcessStatus = transitionProcess('starting', 'running');
    // Transition agent status: idle -> running
    const newAgentStatus = transitionAgent(runtime.status, 'running');

    const now = new Date().toISOString();
    runtime.processStatus = newProcessStatus;
    runtime.status = newAgentStatus;
    runtime.startedAt = now;
    runtime.stoppedAt = null;
    runtime.currentTaskId = options?.taskId ?? null;
    runtime.currentSessionId = options?.sessionId ?? null;
    runtime.waitingReason = null;
    runtime.lastError = null;
    runtime.exitCode = null;
    runtime.terminationSignal = null;
    runtime.updatedAt = now;

    // Persist status change in DB
    await this.agentRepo.update(id, { status: newAgentStatus });

    const merged = this.mergeRuntimeSnapshot(existing);

    this.events.emit({
      type: 'agent:started',
      agentId: id,
      timestamp: now,
      payload: { agent: merged }
    });

    this.events.emit({
      type: 'agent:status_changed',
      agentId: id,
      timestamp: now,
      payload: { status: newAgentStatus, processStatus: newProcessStatus }
    });

    return merged;
  }

  public async stopAgent(id: string, options?: StopAgentOptions): Promise<Agent> {
    const existing = await this.agentRepo.findById(id);
    if (!existing) {
      throw new AgentNotFoundError(id);
    }

    const runtime = this.getOrCreateRuntimeState(existing);

    if (runtime.processStatus === 'stopped' && !this.processManager.isRunning(id)) {
      return this.mergeRuntimeSnapshot(existing);
    }

    if (runtime.processStatus === 'crashed' && !this.processManager.isRunning(id)) {
      const now = new Date().toISOString();
      const newProcessStatus = transitionProcess('crashed', 'stopped');
      const newAgentStatus = transitionAgent(runtime.status, 'stopped');
      runtime.processStatus = newProcessStatus;
      runtime.status = newAgentStatus;
      runtime.stoppedAt = runtime.stoppedAt ?? now;
      runtime.waitingReason = null;
      runtime.updatedAt = now;

      await this.agentRepo.update(id, { status: newAgentStatus });
      const merged = this.mergeRuntimeSnapshot(existing);

      this.events.emit({
        type: 'agent:stopped',
        agentId: id,
        timestamp: now,
        payload: { agent: merged }
      });

      this.events.emit({
        type: 'agent:status_changed',
        agentId: id,
        timestamp: now,
        payload: { status: newAgentStatus, processStatus: newProcessStatus }
      });

      return merged;
    }

    // Transition process status: running/starting -> stopping
    if (runtime.processStatus !== 'stopping') {
      transitionProcess(runtime.processStatus, 'stopping');
      runtime.processStatus = 'stopping';
    }

    // Stop process via ProcessManager with bounded forced-stop fallback
    const payload = await this.processManager.stop(id, options);

    const newProcessStatus = transitionProcess('stopping', 'stopped');
    const newAgentStatus = transitionAgent(runtime.status, 'stopped');

    const now = new Date().toISOString();
    runtime.processStatus = newProcessStatus;
    runtime.status = newAgentStatus;
    runtime.stoppedAt = now;
    runtime.exitCode = payload.exitCode ?? options?.exitCode ?? 0;
    runtime.terminationSignal = payload.signal ?? options?.signal ?? null;
    runtime.currentTaskId = null;
    runtime.currentSessionId = null;
    runtime.waitingReason = null;
    runtime.updatedAt = now;

    await this.agentRepo.update(id, { status: newAgentStatus });

    const merged = this.mergeRuntimeSnapshot(existing);

    this.events.emit({
      type: 'agent:stopped',
      agentId: id,
      timestamp: now,
      payload: { agent: merged }
    });

    this.events.emit({
      type: 'agent:status_changed',
      agentId: id,
      timestamp: now,
      payload: { status: newAgentStatus, processStatus: newProcessStatus }
    });

    return merged;
  }

  public async writeInput(id: string, data: string): Promise<void> {
    const existing = await this.agentRepo.findById(id);
    if (!existing) {
      throw new AgentNotFoundError(id);
    }
    this.processManager.write(id, data);
  }

  public async resizeProcess(id: string, cols: number, rows: number): Promise<void> {
    const existing = await this.agentRepo.findById(id);
    if (!existing) {
      throw new AgentNotFoundError(id);
    }
    this.processManager.resize(id, cols, rows);
  }

  public getProcessManager(): ProcessManager {
    return this.processManager;
  }

  public async setAgentWaiting(
    id: string,
    reason: WaitingReason
  ): Promise<Agent> {
    const existing = await this.agentRepo.findById(id);
    if (!existing) {
      throw new AgentNotFoundError(id);
    }

    const runtime = this.getOrCreateRuntimeState(existing);
    const newAgentStatus = transitionAgent(runtime.status, 'waiting');

    const now = new Date().toISOString();
    runtime.status = newAgentStatus;
    runtime.waitingReason = reason;
    runtime.updatedAt = now;

    await this.agentRepo.update(id, { status: newAgentStatus });

    const merged = this.mergeRuntimeSnapshot(existing);

    this.events.emit({
      type: 'agent:status_changed',
      agentId: id,
      timestamp: now,
      payload: { status: newAgentStatus, waitingReason: reason }
    });

    return merged;
  }

  public async setAgentError(id: string, errorMessage: string): Promise<Agent> {
    const existing = await this.agentRepo.findById(id);
    if (!existing) {
      throw new AgentNotFoundError(id);
    }

    if (this.processManager.isRunning(id)) {
      await this.processManager.stop(id, { force: true });
    }

    const runtime = this.getOrCreateRuntimeState(existing);
    const newProcessStatus = transitionProcess(runtime.processStatus, 'crashed');
    const newAgentStatus = transitionAgent(runtime.status, 'error');

    const now = new Date().toISOString();
    runtime.processStatus = newProcessStatus;
    runtime.status = newAgentStatus;
    runtime.lastError = errorMessage;
    runtime.updatedAt = now;

    await this.agentRepo.update(id, { status: newAgentStatus });

    const merged = this.mergeRuntimeSnapshot(existing);

    this.events.emit({
      type: 'agent:error',
      agentId: id,
      timestamp: now,
      payload: { error: errorMessage }
    });

    this.events.emit({
      type: 'agent:status_changed',
      agentId: id,
      timestamp: now,
      payload: { status: newAgentStatus, processStatus: newProcessStatus }
    });

    return merged;
  }

  public async resetAgent(id: string): Promise<Agent> {
    const existing = await this.agentRepo.findById(id);
    if (!existing) {
      throw new AgentNotFoundError(id);
    }

    if (this.processManager.isRunning(id)) {
      await this.processManager.stop(id, { force: true });
    }

    const runtime = this.getOrCreateRuntimeState(existing);
    const newAgentStatus = transitionAgent(runtime.status, 'idle');
    const newProcessStatus = runtime.processStatus === 'crashed'
      ? transitionProcess(runtime.processStatus, 'stopped')
      : runtime.processStatus;

    const now = new Date().toISOString();
    runtime.status = newAgentStatus;
    runtime.processStatus = newProcessStatus;
    runtime.lastError = null;
    runtime.waitingReason = null;
    runtime.updatedAt = now;

    await this.agentRepo.update(id, { status: newAgentStatus });

    const merged = this.mergeRuntimeSnapshot(existing);

    this.events.emit({
      type: 'agent:status_changed',
      agentId: id,
      timestamp: now,
      payload: { status: newAgentStatus, processStatus: newProcessStatus }
    });

    return merged;
  }

  public getRuntimeState(id: string): AgentRuntimeState | null {
    return this.runtimeStates.get(id) ?? null;
  }
}

