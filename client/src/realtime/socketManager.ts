import { io } from 'socket.io-client';
import {
  StateSnapshotPayloadSchema,
  AgentStatePayloadSchema,
  TaskStatePayloadSchema,
  TerminalAttachedPayloadSchema,
  TerminalOutputPayloadSchema,
  TerminalExitPayloadSchema,
  OperationErrorPayloadSchema,
  NotificationCreatedPayloadSchema,
  AgentWearablesUpdatedPayloadSchema,
  DeskAccessoriesUpdatedPayloadSchema,
  AgentDeletedPayloadSchema,
  TaskDeletedPayloadSchema,
  type StateSnapshotPayload,
  type AgentStatePayload,
  type TaskStatePayload,
  type TerminalAttachedPayload,
  type TerminalOutputPayload,
  type TerminalExitPayload,
  type OperationErrorPayload,
  type NotificationCreatedPayload,
  type AgentWearablesUpdatedPayload,
  type DeskAccessoriesUpdatedPayload,
  type AgentDeletedPayload,
  type TaskDeletedPayload
} from '@creature/shared';

export type RealtimeConnectionStatus =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'backend_down';

export interface ConnectionStateSnapshot {
  status: RealtimeConnectionStatus;
  socketId: string | null;
  reconnectAttempt: number;
  lastSnapshotSeq: number;
  lastConnectedAt: string | null;
  lastError: string | null;
}

export interface SocketLike {
  id?: string;
  connected: boolean;
  on(event: string, listener: (...args: unknown[]) => void): this;
  off(event: string, listener?: (...args: unknown[]) => void): this;
  emit(event: string, ...args: unknown[]): this;
  connect(): this;
  disconnect(): this;
  io?: {
    on(event: string, listener: (...args: unknown[]) => void): void;
    off(event: string, listener?: (...args: unknown[]) => void): void;
  };
}

export interface SocketManagerOptions {
  url?: string;
  autoConnect?: boolean;
  socketFactory?: () => SocketLike;
}

type Listener<T> = (payload: T) => void;

export class SocketConnectionManager {
  private socket: SocketLike | null = null;
  private state: ConnectionStateSnapshot = {
    status: 'disconnected',
    socketId: null,
    reconnectAttempt: 0,
    lastSnapshotSeq: 0,
    lastConnectedAt: null,
    lastError: null
  };
  private hasConnectedOnce = false;
  private readonly url?: string;
  private readonly socketFactory?: () => SocketLike;

  private readonly connectionListeners = new Set<Listener<ConnectionStateSnapshot>>();
  private readonly snapshotListeners = new Set<Listener<StateSnapshotPayload>>();
  private readonly agentStateListeners = new Set<Listener<AgentStatePayload>>();
  private readonly taskStateListeners = new Set<Listener<TaskStatePayload>>();
  private readonly terminalAttachedListeners = new Set<Listener<TerminalAttachedPayload>>();
  private readonly terminalOutputListeners = new Set<Listener<TerminalOutputPayload>>();
  private readonly terminalExitListeners = new Set<Listener<TerminalExitPayload>>();
  private readonly operationErrorListeners = new Set<Listener<OperationErrorPayload>>();
  private readonly notificationListeners = new Set<Listener<NotificationCreatedPayload>>();
  private readonly agentWearablesUpdatedListeners = new Set<Listener<AgentWearablesUpdatedPayload>>();
  private readonly deskAccessoriesUpdatedListeners = new Set<Listener<DeskAccessoriesUpdatedPayload>>();
  private readonly agentDeletedListeners = new Set<Listener<AgentDeletedPayload>>();
  private readonly taskDeletedListeners = new Set<Listener<TaskDeletedPayload>>();
  private readonly reconnectListeners = new Set<Listener<void>>();

  constructor(options: SocketManagerOptions = {}) {
    this.url = options.url;
    this.socketFactory = options.socketFactory;
    if (options.autoConnect !== false) {
      this.connect();
    }
  }

  public getState(): ConnectionStateSnapshot {
    return { ...this.state };
  }

  private updateState(patch: Partial<ConnectionStateSnapshot>): void {
    this.state = {
      ...this.state,
      ...patch
    };
    const snapshot = this.getState();
    for (const listener of this.connectionListeners) {
      listener(snapshot);
    }
  }

  public connect(): void {
    if (this.socket && this.socket.connected) {
      return;
    }

    this.updateState({
      status: this.hasConnectedOnce ? 'reconnecting' : 'connecting',
      lastError: null
    });

    if (!this.socket) {
      this.socket = this.socketFactory
        ? this.socketFactory()
        : (io(this.url ?? undefined, {
            transports: ['polling', 'websocket'],
            reconnection: true,
            reconnectionAttempts: Infinity,
            reconnectionDelay: 1000,
            reconnectionDelayMax: 5000
          }) as unknown as SocketLike);

      this.bindSocketEvents(this.socket);
    } else {
      this.socket.connect();
    }
  }

  public disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
    }
    this.updateState({
      status: 'disconnected',
      socketId: null
    });
  }

  public reconnectNow(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.updateState({
        status: 'reconnecting',
        reconnectAttempt: this.state.reconnectAttempt + 1
      });
      this.socket.connect();
    } else {
      this.connect();
    }
  }

  public markBackendDown(reason: string): void {
    if (this.state.status !== 'connected') {
      this.updateState({
        status: 'backend_down',
        lastError: reason
      });
    }
  }

  private bindSocketEvents(socket: SocketLike): void {
    socket.on('connect', () => {
      const wasReconnect = this.hasConnectedOnce;
      this.hasConnectedOnce = true;

      this.updateState({
        status: 'connected',
        socketId: socket.id ?? 'connected',
        reconnectAttempt: 0,
        lastConnectedAt: new Date().toISOString(),
        lastError: null
      });

      // Subscribe to all agent updates and request authoritative state snapshot
      socket.emit('agent:subscribe', {});
      socket.emit('state:snapshot');

      if (wasReconnect) {
        for (const cb of this.reconnectListeners) {
          cb();
        }
      }
    });

    socket.on('disconnect', (reason: unknown) => {
      const reasonStr = typeof reason === 'string' ? reason : 'Socket disconnected';
      const isManual = reasonStr === 'io client disconnect';
      this.updateState({
        status: isManual ? 'disconnected' : 'reconnecting',
        socketId: null,
        lastError: isManual ? null : reasonStr
      });
    });

    socket.on('connect_error', (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Unable to connect to backend socket';
      this.updateState({
        status: 'backend_down',
        socketId: null,
        reconnectAttempt: this.state.reconnectAttempt + 1,
        lastError: msg
      });
    });

    if (socket.io) {
      socket.io.on('reconnect_attempt', (attempt: unknown) => {
        const num = typeof attempt === 'number' ? attempt : this.state.reconnectAttempt + 1;
        this.updateState({
          status: 'reconnecting',
          reconnectAttempt: num
        });
      });
    }

    socket.on('state:snapshot', (raw: unknown) => {
      const parsed = StateSnapshotPayloadSchema.safeParse(raw);
      if (!parsed.success) return;
      this.updateState({
        lastSnapshotSeq: parsed.data.seq
      });
      for (const listener of this.snapshotListeners) {
        listener(parsed.data);
      }
    });

    socket.on('agent:state', (raw: unknown) => {
      const parsed = AgentStatePayloadSchema.safeParse(raw);
      if (!parsed.success) return;
      for (const listener of this.agentStateListeners) {
        listener(parsed.data);
      }
    });

    socket.on('task:state', (raw: unknown) => {
      const parsed = TaskStatePayloadSchema.safeParse(raw);
      if (!parsed.success) return;
      for (const listener of this.taskStateListeners) {
        listener(parsed.data);
      }
    });

    socket.on('terminal:attached', (raw: unknown) => {
      const parsed = TerminalAttachedPayloadSchema.safeParse(raw);
      if (!parsed.success) return;
      for (const listener of this.terminalAttachedListeners) {
        listener(parsed.data);
      }
    });

    socket.on('terminal:output', (raw: unknown) => {
      const parsed = TerminalOutputPayloadSchema.safeParse(raw);
      if (!parsed.success) return;
      for (const listener of this.terminalOutputListeners) {
        listener(parsed.data);
      }
    });

    socket.on('terminal:exit', (raw: unknown) => {
      const parsed = TerminalExitPayloadSchema.safeParse(raw);
      if (!parsed.success) return;
      for (const listener of this.terminalExitListeners) {
        listener(parsed.data);
      }
    });

    socket.on('operation:error', (raw: unknown) => {
      const parsed = OperationErrorPayloadSchema.safeParse(raw);
      if (!parsed.success) return;
      for (const listener of this.operationErrorListeners) {
        listener(parsed.data);
      }
    });

    socket.on('notification:created', (raw: unknown) => {
      const parsed = NotificationCreatedPayloadSchema.safeParse(raw);
      if (!parsed.success) return;
      for (const listener of this.notificationListeners) {
        listener(parsed.data);
      }
    });

    socket.on('agent:wearables_updated', (raw: unknown) => {
      const parsed = AgentWearablesUpdatedPayloadSchema.safeParse(raw);
      if (!parsed.success) return;
      for (const listener of this.agentWearablesUpdatedListeners) {
        listener(parsed.data);
      }
    });

    socket.on('desk:accessories_updated', (raw: unknown) => {
      const parsed = DeskAccessoriesUpdatedPayloadSchema.safeParse(raw);
      if (!parsed.success) return;
      for (const listener of this.deskAccessoriesUpdatedListeners) {
        listener(parsed.data);
      }
    });

    socket.on('agent:deleted', (raw: unknown) => {
      const parsed = AgentDeletedPayloadSchema.safeParse(raw);
      if (!parsed.success) return;
      for (const listener of this.agentDeletedListeners) {
        listener(parsed.data);
      }
    });

    socket.on('task:deleted', (raw: unknown) => {
      const parsed = TaskDeletedPayloadSchema.safeParse(raw);
      if (!parsed.success) return;
      for (const listener of this.taskDeletedListeners) {
        listener(parsed.data);
      }
    });
  }

  // --- Client Actions ---
  public requestSnapshot(): void {
    this.socket?.emit('state:snapshot');
  }

  public attachTerminal(agentId: string, cols = 80, rows = 24): void {
    this.socket?.emit('terminal:attach', {
      agentId,
      cols: Math.max(10, Math.min(500, Math.round(cols))),
      rows: Math.max(2, Math.min(200, Math.round(rows)))
    });
  }

  public detachTerminal(sessionId: string, agentId?: string): void {
    this.socket?.emit('terminal:detach', { sessionId, agentId });
  }

  public sendTerminalInput(sessionId: string, data: string): void {
    if (!sessionId || !data) return;
    this.socket?.emit('terminal:input', { sessionId, data });
  }

  public resizeTerminal(sessionId: string, cols: number, rows: number): void {
    if (!sessionId) return;
    this.socket?.emit('terminal:resize', {
      sessionId,
      cols: Math.max(10, Math.min(500, Math.round(cols))),
      rows: Math.max(2, Math.min(200, Math.round(rows)))
    });
  }

  // --- Subscriptions ---
  public onConnectionState(listener: Listener<ConnectionStateSnapshot>): () => void {
    this.connectionListeners.add(listener);
    listener(this.getState());
    return () => {
      this.connectionListeners.delete(listener);
    };
  }

  public onReconnect(listener: Listener<void>): () => void {
    this.reconnectListeners.add(listener);
    return () => {
      this.reconnectListeners.delete(listener);
    };
  }

  public onStateSnapshot(listener: Listener<StateSnapshotPayload>): () => void {
    this.snapshotListeners.add(listener);
    return () => {
      this.snapshotListeners.delete(listener);
    };
  }

  public onAgentState(listener: Listener<AgentStatePayload>): () => void {
    this.agentStateListeners.add(listener);
    return () => {
      this.agentStateListeners.delete(listener);
    };
  }

  public onTaskState(listener: Listener<TaskStatePayload>): () => void {
    this.taskStateListeners.add(listener);
    return () => {
      this.taskStateListeners.delete(listener);
    };
  }

  public onTerminalAttached(listener: Listener<TerminalAttachedPayload>): () => void {
    this.terminalAttachedListeners.add(listener);
    return () => {
      this.terminalAttachedListeners.delete(listener);
    };
  }

  public onTerminalOutput(listener: Listener<TerminalOutputPayload>): () => void {
    this.terminalOutputListeners.add(listener);
    return () => {
      this.terminalOutputListeners.delete(listener);
    };
  }

  public onTerminalExit(listener: Listener<TerminalExitPayload>): () => void {
    this.terminalExitListeners.add(listener);
    return () => {
      this.terminalExitListeners.delete(listener);
    };
  }

  public onOperationError(listener: Listener<OperationErrorPayload>): () => void {
    this.operationErrorListeners.add(listener);
    return () => {
      this.operationErrorListeners.delete(listener);
    };
  }

  public onNotification(listener: Listener<NotificationCreatedPayload>): () => void {
    this.notificationListeners.add(listener);
    return () => {
      this.notificationListeners.delete(listener);
    };
  }

  public onAgentWearablesUpdated(listener: Listener<AgentWearablesUpdatedPayload>): () => void {
    this.agentWearablesUpdatedListeners.add(listener);
    return () => {
      this.agentWearablesUpdatedListeners.delete(listener);
    };
  }

  public onDeskAccessoriesUpdated(listener: Listener<DeskAccessoriesUpdatedPayload>): () => void {
    this.deskAccessoriesUpdatedListeners.add(listener);
    return () => {
      this.deskAccessoriesUpdatedListeners.delete(listener);
    };
  }

  public onAgentDeleted(listener: Listener<AgentDeletedPayload>): () => void {
    this.agentDeletedListeners.add(listener);
    return () => {
      this.agentDeletedListeners.delete(listener);
    };
  }

  public onTaskDeleted(listener: Listener<TaskDeletedPayload>): () => void {
    this.taskDeletedListeners.add(listener);
    return () => {
      this.taskDeletedListeners.delete(listener);
    };
  }

  public dispose(): void {
    this.disconnect();
    this.connectionListeners.clear();
    this.snapshotListeners.clear();
    this.agentStateListeners.clear();
    this.taskStateListeners.clear();
    this.terminalAttachedListeners.clear();
    this.terminalOutputListeners.clear();
    this.terminalExitListeners.clear();
    this.operationErrorListeners.clear();
    this.notificationListeners.clear();
    this.agentWearablesUpdatedListeners.clear();
    this.deskAccessoriesUpdatedListeners.clear();
    this.agentDeletedListeners.clear();
    this.taskDeletedListeners.clear();
    this.reconnectListeners.clear();
  }
}
