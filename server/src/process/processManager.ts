import type { Agent, ApprovedProfileId } from '@creature/shared';
import type {
  IProcessAdapter,
  IProcessHandle,
  ProcessExitPayload,
  ProcessSpawnOptions
} from './interfaces.js';
import { MockProcessAdapter } from './mockAdapter.js';
import { PtyProcessAdapter } from './ptyAdapter.js';
import type { ConfigService } from '../services/configService.js';
import type { IAgentEventEmitter } from '../domain/events.js';
import {
  AgentConflictError,
  ConcurrencyLimitExceededError,
  InvalidProfileError,
  ProcessNotFoundError
} from '../domain/errors.js';
import { logger } from '../logger.js';

export interface StartProcessOptions {
  cols?: number;
  rows?: number;
  mockScenario?: ProcessSpawnOptions['mockScenario'];
  mockOptions?: ProcessSpawnOptions['mockOptions'];
  taskId?: string;
  sessionId?: string;
  prompt?: string;
  mode?: 'auto' | 'plan' | 'accept-edits';
  model?: string;
  effort?: 'low' | 'medium' | 'high' | 'xhigh' | 'max';
  customExecutablePath?: string;
  extraArgs?: string[];
}

export interface StopProcessOptions {
  exitCode?: number;
  signal?: string;
  force?: boolean;
  timeoutMs?: number;
}

export class ProcessManager {
  private readonly adapters = new Map<string, IProcessAdapter>();
  private readonly liveHandles = new Map<string, IProcessHandle>();
  private readonly startingAgents = new Set<string>();
  private readonly listenerCleanups = new Map<string, Array<() => void>>();

  constructor(
    private readonly configService: ConfigService,
    private readonly events?: IAgentEventEmitter
  ) {
    // Register default mock process adapter
    this.registerAdapter(new MockProcessAdapter());
    // Register real CLI node-pty adapter
    this.registerAdapter(new PtyProcessAdapter());
  }

  public registerAdapter(adapter: IProcessAdapter): void {
    this.adapters.set(adapter.name, adapter);
  }

  public getAdapter(profileId: ApprovedProfileId): IProcessAdapter {
    for (const adapter of this.adapters.values()) {
      if (adapter.canHandle(profileId)) {
        return adapter;
      }
    }
    throw new InvalidProfileError(profileId);
  }

  public getActiveCount(): number {
    return this.liveHandles.size + this.startingAgents.size;
  }

  public isRunning(agentId: string): boolean {
    const handle = this.liveHandles.get(agentId);
    return Boolean(handle && handle.isAlive());
  }

  public getHandle(agentId: string): IProcessHandle | undefined {
    return this.liveHandles.get(agentId);
  }

  public async start(agent: Agent, options?: StartProcessOptions): Promise<IProcessHandle> {
    // 1. Prevent duplicate starts
    if (this.isRunning(agent.id) || this.startingAgents.has(agent.id)) {
      throw new AgentConflictError(`Process for agent '${agent.id}' is already running or starting.`);
    }

    // 2. Enforce concurrency limits
    const config = await this.configService.getRawConfig();
    const active = this.getActiveCount();
    if (active >= config.maxConcurrentProcesses) {
      throw new ConcurrencyLimitExceededError(config.maxConcurrentProcesses, active);
    }

    // 3. Mark starting (protects concurrency during async spawn)
    this.startingAgents.add(agent.id);

    // 4. Select adapter via profile
    const adapter = this.getAdapter(agent.profileId);

    // 5. Spawn adapter process
    let handle: IProcessHandle;
    try {
      handle = await adapter.spawn({
        agentId: agent.id,
        profileId: agent.profileId,
        workspacePath: agent.workspace,
        cols: options?.cols ?? 80,
        rows: options?.rows ?? 24,
        prompt: options?.prompt,
        mode: options?.mode,
        model: options?.model,
        effort: options?.effort,
        customExecutablePath: options?.customExecutablePath,
        extraArgs: options?.extraArgs,
        mockScenario: options?.mockScenario,
        mockOptions: options?.mockOptions
      });
    } catch (err) {
      this.startingAgents.delete(agent.id);
      throw err;
    }

    // 6. Mark running ONLY after successful spawn
    this.startingAgents.delete(agent.id);
    this.liveHandles.set(agent.id, handle);

    // 7. Normalize events and clean listeners
    const cleanups: Array<() => void> = [];

    const unOutput = handle.onOutput((data) => {
      this.events?.emit({
        type: 'process:output',
        agentId: agent.id,
        timestamp: new Date().toISOString(),
        payload: { data }
      });
    });
    cleanups.push(unOutput);

    const unExit = handle.onExit((payload) => {
      this.cleanListeners(agent.id);
      this.liveHandles.delete(agent.id);
      this.events?.emit({
        type: 'process:exit',
        agentId: agent.id,
        timestamp: new Date().toISOString(),
        payload: { exitCode: payload.exitCode, signal: payload.signal }
      });
    });
    cleanups.push(unExit);

    const unError = handle.onError((err) => {
      this.cleanListeners(agent.id);
      this.liveHandles.delete(agent.id);
      this.events?.emit({
        type: 'agent:error',
        agentId: agent.id,
        timestamp: new Date().toISOString(),
        payload: { error: err.message }
      });
    });
    cleanups.push(unError);

    this.listenerCleanups.set(agent.id, cleanups);

    return handle;
  }

  public async stop(agentId: string, options?: StopProcessOptions): Promise<ProcessExitPayload> {
    const handle = this.liveHandles.get(agentId);
    if (!handle || !handle.isAlive()) {
      this.cleanListeners(agentId);
      this.liveHandles.delete(agentId);
      return { exitCode: options?.exitCode ?? 0 };
    }

    const timeout = options?.timeoutMs ?? 3000;

    // Forced stop bypasses graceful shutdown
    if (options?.force) {
      const forcedResult = await handle.stopForced();
      this.cleanListeners(agentId);
      this.liveHandles.delete(agentId);
      return forcedResult;
    }

    // Bounded forced-stop fallback
    let timer: NodeJS.Timeout | null = null;
    const gracefulPromise = handle.stopGraceful(timeout);
    const timeoutPromise = new Promise<ProcessExitPayload>((resolve) => {
      timer = setTimeout(async () => {
        logger.warn(
          `Process for agent '${agentId}' did not stop gracefully within ${timeout}ms; applying forced stop fallback.`
        );
        try {
          const forcedResult = await handle.stopForced();
          resolve(forcedResult);
        } catch {
          resolve({ exitCode: 1, signal: 'SIGKILL' });
        }
      }, timeout);
    });

    try {
      const result = await Promise.race([gracefulPromise, timeoutPromise]);
      return result;
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
      this.cleanListeners(agentId);
      this.liveHandles.delete(agentId);
    }
  }

  public write(agentId: string, data: string): void {
    const handle = this.liveHandles.get(agentId);
    if (!handle || !handle.isAlive()) {
      throw new ProcessNotFoundError(agentId);
    }
    handle.write(data);
  }

  public resize(agentId: string, cols: number, rows: number): void {
    const handle = this.liveHandles.get(agentId);
    if (!handle || !handle.isAlive()) {
      throw new ProcessNotFoundError(agentId);
    }
    handle.resize(cols, rows);
  }

  public cleanListeners(agentId: string): void {
    const cleanups = this.listenerCleanups.get(agentId);
    if (cleanups) {
      for (const fn of cleanups) {
        try {
          fn();
        } catch {
          // ignore
        }
      }
      this.listenerCleanups.delete(agentId);
    }
  }

  public async stopAll(): Promise<void> {
    const stopPromises = Array.from(this.liveHandles.keys()).map((agentId) =>
      this.stop(agentId, { force: false, timeoutMs: 1500 }).catch(() => {})
    );
    await Promise.all(stopPromises);
  }

  public async dispose(): Promise<void> {
    await this.stopAll();

    for (const cleanups of this.listenerCleanups.values()) {
      for (const fn of cleanups) {
        try {
          fn();
        } catch {
          // ignore
        }
      }
    }
    this.listenerCleanups.clear();
    this.liveHandles.clear();
    this.startingAgents.clear();

    for (const adapter of this.adapters.values()) {
      try {
        await adapter.dispose?.();
      } catch {
        // ignore
      }
    }
  }
}

