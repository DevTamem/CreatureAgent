import crypto from 'node:crypto';
import {
  AgentSchema,
  CreateAgentSchema,
  UpdateAgentSchema,
  ApprovedProfileIdSchema,
  transitionProcess,
  transitionAgent,
  type Agent,
  type AgentRuntimeState,
  type CreateAgentDto,
  type UpdateAgentDto,
  type WaitingReason
} from '@creature/shared';
import type {
  IAgentRepository,
  IDeskRepository
} from '../repositories/interfaces.js';
import type { ConfigService } from './configService.js';
import {
  AgentNotFoundError,
  DeskNotFoundError,
  DeskAlreadyOccupiedError,
  InvalidProfileError,
  ConcurrencyLimitExceededError,
  AgentConflictError
} from '../domain/errors.js';
import {
  AgentEventEmitter,
  type IAgentEventEmitter
} from '../domain/events.js';
import { assertWorkspaceAllowed } from '../utils/workspaceValidation.js';

export interface StartAgentOptions {
  taskId?: string;
  sessionId?: string;
}

export interface StopAgentOptions {
  exitCode?: number;
  signal?: string;
}

export class AgentService {
  private readonly runtimeStates = new Map<string, AgentRuntimeState>();
  public readonly events: IAgentEventEmitter;

  constructor(
    private readonly agentRepo: IAgentRepository,
    private readonly deskRepo: IDeskRepository,
    private readonly configService: ConfigService,
    eventEmitter?: IAgentEventEmitter
  ) {
    this.events = eventEmitter ?? new AgentEventEmitter();
  }

  private getOrCreateRuntimeState(agent: Agent): AgentRuntimeState {
    let state = this.runtimeStates.get(agent.id);
    if (!state) {
      state = {
        agentId: agent.id,
        status: agent.status ?? 'idle',
        processStatus: agent.processStatus ?? 'stopped',
        currentTaskId: agent.currentTaskId ?? null,
        currentSessionId: agent.currentSessionId ?? null,
        startedAt: agent.startedAt ?? null,
        stoppedAt: agent.stoppedAt ?? null,
        exitCode: agent.exitCode ?? null,
        terminationSignal: agent.terminationSignal ?? null,
        waitingReason: agent.waitingReason ?? null,
        lastError: agent.lastError ?? null,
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
      deskId: validated.deskId ?? null,
      profileId: validated.profileId,
      workspace: validated.workspace,
      repositoryId: validated.repositoryId ?? null,
      metadata: validated.metadata
    });

    // If desk was assigned, update desk's assignedAgentId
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

    // Handle desk assignment updates
    if (validated.deskId !== undefined) {
      if (validated.deskId !== null) {
        const desk = await this.deskRepo.findById(validated.deskId);
        if (!desk) {
          throw new DeskNotFoundError(validated.deskId);
        }

        const occupying = await this.agentRepo.findByDeskId(validated.deskId);
        if (occupying && occupying.id !== id) {
          throw new DeskAlreadyOccupiedError(validated.deskId, occupying.id);
        }

        // Free previous desk if changed
        if (existing.deskId && existing.deskId !== validated.deskId) {
          await this.deskRepo.update(existing.deskId, { assignedAgentId: null });
        }

        // Assign to new desk
        await this.deskRepo.update(validated.deskId, { assignedAgentId: id });
      } else if (existing.deskId) {
        // Clearing desk
        await this.deskRepo.update(existing.deskId, { assignedAgentId: null });
      }
    }

    const updated = await this.agentRepo.update(id, validated);
    if (!updated) {
      throw new AgentNotFoundError(id);
    }

    const merged = this.mergeRuntimeSnapshot(updated);

    this.events.emit({
      type: 'agent:updated',
      agentId: id,
      timestamp: new Date().toISOString(),
      payload: { updates: validated, agent: merged }
    });

    return merged;
  }

  public async archiveAgent(id: string): Promise<Agent> {
    const existing = await this.agentRepo.findById(id);
    if (!existing) {
      throw new AgentNotFoundError(id);
    }

    // Requirement: "Do not silently kill a process on archive."
    const runtime = this.getOrCreateRuntimeState(existing);
    if (runtime.processStatus === 'running' || runtime.processStatus === 'starting') {
      throw new AgentConflictError(
        `Cannot archive agent '${id}' while its process is running (status: ${runtime.processStatus}). Stop the agent before archiving.`
      );
    }

    // Unassign desk if assigned
    if (existing.deskId) {
      await this.deskRepo.update(existing.deskId, { assignedAgentId: null });
    }

    const archived = await this.agentRepo.archive(id);
    if (!archived) {
      throw new AgentNotFoundError(id);
    }

    runtime.status = 'stopped';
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

  public async deleteAgent(id: string): Promise<boolean> {
    const existing = await this.agentRepo.findById(id);
    if (!existing) {
      return false;
    }

    const runtime = this.getOrCreateRuntimeState(existing);
    if (runtime.processStatus === 'running' || runtime.processStatus === 'starting') {
      throw new AgentConflictError(
        `Cannot delete agent '${id}' while its process is running. Stop the agent before deleting.`
      );
    }

    if (existing.deskId) {
      await this.deskRepo.update(existing.deskId, { assignedAgentId: null });
    }

    const deleted = await this.agentRepo.delete(id);
    if (deleted) {
      this.runtimeStates.delete(id);
    }
    return deleted;
  }

  public getActiveProcessesCount(): number {
    let count = 0;
    for (const state of this.runtimeStates.values()) {
      if (state.processStatus === 'running' || state.processStatus === 'starting') {
        count++;
      }
    }
    return count;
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

    // Enforce concurrency-limit policy
    const activeCount = this.getActiveProcessesCount();
    if (activeCount >= config.maxConcurrentProcesses) {
      throw new ConcurrencyLimitExceededError(config.maxConcurrentProcesses, activeCount);
    }

    // Validate workspace path at launch boundary
    assertWorkspaceAllowed(existing.workspace, config.allowedWorkspaceRoots);

    const runtime = this.getOrCreateRuntimeState(existing);

    // Transition process status: stopped -> starting -> running
    transitionProcess(runtime.processStatus, 'starting');
    const newProcessStatus = transitionProcess('starting', 'running');

    // Transition agent status: idle (or stopped) -> running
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

    if (runtime.processStatus === 'stopped') {
      return this.mergeRuntimeSnapshot(existing);
    }

    // Transition process status: running/starting -> stopping -> stopped
    transitionProcess(runtime.processStatus, 'stopping');
    const newProcessStatus = transitionProcess('stopping', 'stopped');

    // Transition agent status -> stopped
    const newAgentStatus = transitionAgent(runtime.status, 'stopped');

    const now = new Date().toISOString();
    runtime.processStatus = newProcessStatus;
    runtime.status = newAgentStatus;
    runtime.stoppedAt = now;
    runtime.exitCode = options?.exitCode ?? 0;
    runtime.terminationSignal = options?.signal ?? null;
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

