import type { ProcessDimensions, ProcessExitPayload } from '../process/interfaces.js';
import type { ProcessManager } from '../process/processManager.js';
import type { IAgentEventEmitter } from '../domain/events.js';
import { BoundedOutputBuffer } from './ringBuffer.js';
import {
  ProcessNotFoundError,
  SessionClosedError,
  SessionNotFoundError,
  UnauthorizedViewerError
} from '../domain/errors.js';
import { logger } from '../logger.js';

export interface TerminalSession {
  id: string;
  agentId: string;
  buffer: BoundedOutputBuffer;
  dimensions: ProcessDimensions;
  attachedViewers: Set<string>;
  status: 'active' | 'exited';
  exitPayload?: ProcessExitPayload;
  createdAt: string;
  exitedAt?: string;
  seq: number;
}

export interface TerminalSessionManagerOptions {
  maxBufferSize?: number;
  exitedSessionTtlMs?: number;
}

export class TerminalSessionManager {
  private readonly sessionsByAgent = new Map<string, TerminalSession>();
  private readonly sessionsById = new Map<string, TerminalSession>();
  private readonly eventCleanups: Array<() => void> = [];
  private readonly maxBufferSize?: number;
  private readonly exitedSessionTtlMs: number;

  constructor(
    private readonly processManager: ProcessManager,
    private readonly events?: IAgentEventEmitter,
    options?: TerminalSessionManagerOptions
  ) {
    this.maxBufferSize = options?.maxBufferSize;
    this.exitedSessionTtlMs = options?.exitedSessionTtlMs ?? 5 * 60 * 1000; // 5 min TTL

    if (this.events) {
      this.bindDomainEvents(this.events);
    }
  }

  private bindDomainEvents(events: IAgentEventEmitter): void {
    const unOutput = events.on('process:output', (event) => {
      const data = event.payload?.data;
      if (typeof data === 'string') {
        this.appendOutput(event.agentId, data);
      }
    });
    this.eventCleanups.push(unOutput);

    const unExit = events.on('process:exit', (event) => {
      const exitCode = typeof event.payload?.exitCode === 'number' ? event.payload.exitCode : 0;
      const signal = typeof event.payload?.signal === 'string' ? event.payload.signal : undefined;
      this.markExited(event.agentId, { exitCode, signal });
    });
    this.eventCleanups.push(unExit);

    const unStarted = events.on('agent:started', (event) => {
      // If a previous session existed and was exited, clear it so the fresh run has a clean session
      const existing = this.sessionsByAgent.get(event.agentId);
      if (existing && existing.status === 'exited') {
        this.sessionsById.delete(existing.id);
        this.sessionsByAgent.delete(event.agentId);
      }
    });
    this.eventCleanups.push(unStarted);
  }

  public getSessionById(sessionId: string): TerminalSession | undefined {
    return this.sessionsById.get(sessionId);
  }

  public getSessionByAgent(agentId: string): TerminalSession | undefined {
    return this.sessionsByAgent.get(agentId);
  }

  public getSession(sessionIdOrAgentId: string): TerminalSession | undefined {
    return (
      this.sessionsById.get(sessionIdOrAgentId) ??
      this.sessionsByAgent.get(sessionIdOrAgentId)
    );
  }

  public getAllSessions(): TerminalSession[] {
    return Array.from(this.sessionsById.values());
  }

  /**
   * Attaches a viewer to an agent's terminal session.
   * INVARIANT: Attach never spawns a process. If the agent process is not running
   * and no active session exists, attach rejects.
   */
  public attach(
    agentId: string,
    viewerId: string,
    dimensions?: Partial<ProcessDimensions>
  ): { session: TerminalSession; isNewViewer: boolean } {
    let session = this.sessionsByAgent.get(agentId);

    if (session) {
      const isNewViewer = !session.attachedViewers.has(viewerId);
      session.attachedViewers.add(viewerId);

      // If dimensions specified and process is running, optionally update dimensions
      if (dimensions?.cols && dimensions?.rows && session.status === 'active') {
        session.dimensions = { cols: dimensions.cols, rows: dimensions.rows };
        try {
          this.processManager.resize(agentId, dimensions.cols, dimensions.rows);
        } catch {
          // Non-fatal if process cannot resize
        }
      }

      return { session, isNewViewer };
    }

    // No existing session for this agent — check if process is currently running
    if (!this.processManager.isRunning(agentId)) {
      throw new ProcessNotFoundError(agentId);
    }

    // Create a new session for the running process
    const sessionId = `term_${agentId}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    session = {
      id: sessionId,
      agentId,
      buffer: new BoundedOutputBuffer(this.maxBufferSize),
      dimensions: {
        cols: dimensions?.cols ?? 80,
        rows: dimensions?.rows ?? 24
      },
      attachedViewers: new Set([viewerId]),
      status: 'active',
      createdAt: new Date().toISOString(),
      seq: 0
    };

    this.sessionsById.set(sessionId, session);
    this.sessionsByAgent.set(agentId, session);

    logger.debug(`Created terminal session ${sessionId} for agent ${agentId} (viewer: ${viewerId})`);
    return { session, isNewViewer: true };
  }

  /**
   * Detaches a viewer from a terminal session.
   * INVARIANT: Detach never stops the process.
   */
  public detach(sessionIdOrAgentId: string, viewerId: string): void {
    const session = this.getSession(sessionIdOrAgentId);
    if (!session) return;

    session.attachedViewers.delete(viewerId);
    logger.debug(`Viewer ${viewerId} detached from session ${session.id} (agent: ${session.agentId})`);
  }

  /**
   * Detaches a viewer (e.g. disconnected socket) from all terminal sessions.
   */
  public detachViewerFromAll(viewerId: string): void {
    for (const session of this.sessionsById.values()) {
      if (session.attachedViewers.delete(viewerId)) {
        logger.debug(`Viewer ${viewerId} detached from session ${session.id}`);
      }
    }
  }

  /**
   * Writes input to a terminal session.
   * Rejects if session is dead, missing, or viewer is unauthorized.
   */
  public writeInput(sessionId: string, data: string, viewerId?: string): void {
    const session = this.sessionsById.get(sessionId);
    if (!session) {
      throw new SessionNotFoundError(sessionId);
    }

    if (session.status === 'exited') {
      throw new SessionClosedError(sessionId);
    }

    if (viewerId && !session.attachedViewers.has(viewerId)) {
      throw new UnauthorizedViewerError(
        `Viewer '${viewerId}' is not attached to terminal session '${sessionId}'`
      );
    }

    if (!this.processManager.isRunning(session.agentId)) {
      this.markExited(session.agentId, { exitCode: 1, signal: 'PROCESS_UNAVAILABLE' });
      throw new SessionClosedError(sessionId);
    }

    this.processManager.write(session.agentId, data);
  }

  /**
   * Resizes terminal dimensions.
   */
  public resize(
    sessionId: string,
    cols: number,
    rows: number,
    viewerId?: string
  ): void {
    const session = this.sessionsById.get(sessionId);
    if (!session) {
      throw new SessionNotFoundError(sessionId);
    }

    if (session.status === 'exited') {
      throw new SessionClosedError(sessionId);
    }

    if (viewerId && !session.attachedViewers.has(viewerId)) {
      throw new UnauthorizedViewerError(
        `Viewer '${viewerId}' is not attached to terminal session '${sessionId}'`
      );
    }

    session.dimensions = { cols, rows };

    if (this.processManager.isRunning(session.agentId)) {
      this.processManager.resize(session.agentId, cols, rows);
    }
  }

  /**
   * Appends output from process into the session buffer and returns updated sequence.
   */
  public appendOutput(
    agentId: string,
    data: string
  ): { session: TerminalSession; seq: number } | undefined {
    let session = this.sessionsByAgent.get(agentId);

    if (!session) {
      // If process is running, establish the session now so initial output is preserved
      if (this.processManager.isRunning(agentId)) {
        const sessionId = `term_${agentId}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        session = {
          id: sessionId,
          agentId,
          buffer: new BoundedOutputBuffer(this.maxBufferSize),
          dimensions: { cols: 80, rows: 24 },
          attachedViewers: new Set(),
          status: 'active',
          createdAt: new Date().toISOString(),
          seq: 0
        };
        this.sessionsById.set(sessionId, session);
        this.sessionsByAgent.set(agentId, session);
      } else {
        return undefined;
      }
    }

    session.seq++;
    session.buffer.push(data);
    return { session, seq: session.seq };
  }

  /**
   * Marks a session as exited upon process completion.
   */
  public markExited(
    agentId: string,
    exitPayload: ProcessExitPayload
  ): TerminalSession | undefined {
    const session = this.sessionsByAgent.get(agentId);
    if (!session) return undefined;

    session.status = 'exited';
    session.exitPayload = exitPayload;
    session.exitedAt = new Date().toISOString();
    return session;
  }

  /**
   * Clean up exited sessions that exceed the TTL.
   */
  public cleanupExitedSessions(maxAgeMs?: number): number {
    const ttl = maxAgeMs ?? this.exitedSessionTtlMs;
    const now = Date.now();
    let cleaned = 0;

    for (const [sessionId, session] of Array.from(this.sessionsById.entries())) {
      if (session.status === 'exited' && session.exitedAt) {
        const age = now - new Date(session.exitedAt).getTime();
        if (age > ttl) {
          this.sessionsById.delete(sessionId);
          if (this.sessionsByAgent.get(session.agentId)?.id === sessionId) {
            this.sessionsByAgent.delete(session.agentId);
          }
          cleaned++;
        }
      }
    }

    return cleaned;
  }

  public cleanupSession(sessionId: string): boolean {
    const session = this.sessionsById.get(sessionId);
    if (!session) return false;

    this.sessionsById.delete(sessionId);
    if (this.sessionsByAgent.get(session.agentId)?.id === sessionId) {
      this.sessionsByAgent.delete(session.agentId);
    }
    return true;
  }

  public dispose(): void {
    for (const unbind of this.eventCleanups) {
      try {
        unbind();
      } catch {
        // ignore
      }
    }
    this.eventCleanups.length = 0;
    this.sessionsById.clear();
    this.sessionsByAgent.clear();
  }
}

