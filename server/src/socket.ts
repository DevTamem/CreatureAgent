import { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import {
  TerminalAttachPayloadSchema,
  TerminalDetachPayloadSchema,
  TerminalInputPayloadSchema,
  TerminalResizePayloadSchema,
  AgentSubscribePayloadSchema,
  AgentUnsubscribePayloadSchema,
  type StateSnapshotPayload,
  type TerminalAttachedPayload,
  type TerminalOutputPayload,
  type TerminalExitPayload,
  type OperationErrorPayload,
  type AgentStatePayload,
  type AgentRuntimeState,
  type Task,
  type TaskStatePayload,
  type AgentWearablesUpdatedPayload,
  type DeskAccessoriesUpdatedPayload,
  type CreatureWearables,
  type DeskAccessories
} from '@creature/shared';
import { type ServerConfig } from './config.js';
import { logger } from './logger.js';
import type { AgentService } from './services/agentService.js';
import type { TaskService } from './services/taskService.js';
import type { ProcessManager } from './process/processManager.js';
import type { TerminalSessionManager } from './terminal/terminalSessionManager.js';
import type { IAgentEventEmitter } from './domain/events.js';

export interface SocketDependencies {
  agentService?: AgentService;
  taskService?: TaskService;
  processManager?: ProcessManager;
  sessionManager?: TerminalSessionManager;
  events?: IAgentEventEmitter;
}

/**
 * Splits large string into UTF-8 safe chunks of max byte size.
 */
export function chunkString(str: string, maxBytes: number = 4096): string[] {
  if (Buffer.byteLength(str, 'utf-8') <= maxBytes) {
    return [str];
  }

  const chunks: string[] = [];
  const buf = Buffer.from(str, 'utf-8');
  let offset = 0;

  while (offset < buf.length) {
    let end = Math.min(offset + maxBytes, buf.length);
    // Ensure we do not slice in the middle of a multibyte UTF-8 sequence
    if (end < buf.length) {
      while (end > offset && (buf[end] & 0xc0) === 0x80) {
        end--;
      }
    }
    chunks.push(buf.subarray(offset, end).toString('utf-8'));
    offset = end;
  }

  return chunks;
}

export function setupSocketServer(
  httpServer: HttpServer,
  config: ServerConfig,
  dependencies: SocketDependencies = {}
): SocketIOServer {
  const isOriginAllowed = (origin: string | undefined): boolean => {
    if (!origin) return true; // non-browser clients may not send origin
    if (config.corsOrigins.includes('*')) return true;
    return config.corsOrigins.includes(origin);
  };

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (isOriginAllowed(origin)) {
          callback(null, true);
        } else {
          callback(new Error('Origin not allowed by CORS'));
        }
      },
      methods: ['GET', 'POST'],
      credentials: true
    },
    allowRequest: (req, callback) => {
      const origin = req.headers.origin;
      if (origin && !isOriginAllowed(origin)) {
        logger.warn(`Socket connection rejected: unauthorized origin "${origin}"`, {
          origin,
          allowedOrigins: config.corsOrigins
        });
        return callback(null, false);
      }
      callback(null, true);
    }
  });

  const { agentService, taskService, sessionManager, events } = dependencies;
  let snapshotSeqCounter = 0;

  // Bind domain events to Socket.IO ONCE at initialization
  if (events && sessionManager) {
    if (!sessionManager.hasBoundEvents()) {
      sessionManager.bindDomainEvents(events);
    }

    sessionManager.onOutput(({ session, data, seq }) => {
      const payload: TerminalOutputPayload = {
        sessionId: session.id,
        agentId: session.agentId,
        data,
        seq,
        timestamp: new Date().toISOString()
      };
      io.to(`session:${session.id}`).emit('terminal:output', payload);
    });

    sessionManager.onExit(({ session, exitPayload }) => {
      const payload: TerminalExitPayload = {
        sessionId: session.id,
        agentId: session.agentId,
        exitCode: exitPayload.exitCode,
        signal: exitPayload.signal,
        timestamp: new Date().toISOString()
      };
      io.to(`session:${session.id}`).emit('terminal:exit', payload);
    });

    const emitAgentState = (agentId: string) => {
      if (!agentService) return;
      const runtimeState = agentService.getRuntimeState(agentId);
      if (runtimeState) {
        const payload: AgentStatePayload = {
          agentId,
          runtimeState,
          timestamp: new Date().toISOString()
        };
        io.to(`agent:${agentId}`).emit('agent:state', payload);
        io.to('agents:all').emit('agent:state', payload);
      }
    };

    events.on('agent:status_changed', (event) => {
      if (event.agentId) emitAgentState(event.agentId);
    });

    events.on('agent:started', (event) => {
      if (event.agentId) emitAgentState(event.agentId);
    });

    events.on('agent:stopped', (event) => {
      if (event.agentId) emitAgentState(event.agentId);
    });

    events.on('agent:error', (event) => {
      const agentId = event.agentId ?? 'unknown';
      const errorMsg =
        typeof event.payload?.error === 'string' ? event.payload.error : 'Unknown agent error';
      const payload: OperationErrorPayload = {
        code: 'AGENT_ERROR',
        message: errorMsg,
        context: `agent:${agentId}`,
        timestamp: new Date().toISOString()
      };
      io.to(`agent:${agentId}`).emit('operation:error', payload);
      io.to('agents:all').emit('operation:error', payload);
    });

    events.on('task:status_changed', (event) => {
      const task = event.payload?.task as Task | undefined;
      const taskId = event.taskId ?? task?.id;
      if (taskId) {
        const payload: TaskStatePayload = {
          taskId,
          agentId: (event.payload?.agentId as string | undefined) ?? task?.assignedAgentId ?? null,
          status: (event.payload?.status as string | undefined) ?? task?.status ?? 'pending',
          timestamp: event.timestamp,
          payload: event.payload
        };
        io.to(`task:${taskId}`).emit('task:state', payload);
        io.to('tasks:all').emit('task:state', payload);
        io.emit('task:state', payload);
      }
    });

    events.on('agent:wearables_updated', (event) => {
      const agentId = event.agentId;
      const wearables = event.payload?.wearables;
      if (agentId && wearables) {
        const payload: AgentWearablesUpdatedPayload = {
          agentId,
          wearables: wearables as CreatureWearables,
          timestamp: event.timestamp
        };
        io.to(`agent:${agentId}`).emit('agent:wearables_updated', payload);
        io.to('agents:all').emit('agent:wearables_updated', payload);
        io.emit('agent:wearables_updated', payload);
      }
    });

    events.on('desk:accessories_updated', (event) => {
      const deskId = (event.payload?.deskId as string) || event.agentId;
      const accessories = event.payload?.accessories;
      if (deskId && accessories) {
        const payload: DeskAccessoriesUpdatedPayload = {
          deskId,
          accessories: accessories as DeskAccessories,
          timestamp: event.timestamp
        };
        io.to(`desk:${deskId}`).emit('desk:accessories_updated', payload);
        io.to('desks:all').emit('desk:accessories_updated', payload);
        io.emit('desk:accessories_updated', payload);
      }
    });

    events.on('agent:deleted', (event) => {
      if (event.agentId) {
        const payload = {
          agentId: event.agentId,
          timestamp: event.timestamp
        };
        io.to(`agent:${event.agentId}`).emit('agent:deleted', payload);
        io.to('agents:all').emit('agent:deleted', payload);
        io.emit('agent:deleted', payload);
      }
    });

    events.on('task:deleted', (event) => {
      const taskId = event.taskId ?? (event.payload?.taskId as string | undefined);
      if (taskId) {
        const payload = {
          taskId,
          timestamp: event.timestamp
        };
        io.to(`task:${taskId}`).emit('task:deleted', payload);
        io.to('tasks:all').emit('task:deleted', payload);
        io.emit('task:deleted', payload);
      }
    });
  }

  // Socket connection lifecycle
  io.on('connection', (socket: Socket) => {
    logger.info(`Socket client connected: ${socket.id}`, {
      socketId: socket.id,
      transport: socket.conn.transport.name,
      remoteAddress: socket.handshake.address,
      origin: socket.handshake.headers.origin
    });

    const attachedSessions = new Set<string>();

    // Rate limiting tracking for terminal input (max 100 inputs / second per socket)
    let inputCountInWindow = 0;
    let windowStartTime = Date.now();
    const MAX_INPUTS_PER_SECOND = 100;

    const checkRateLimit = (): boolean => {
      const now = Date.now();
      if (now - windowStartTime >= 1000) {
        inputCountInWindow = 0;
        windowStartTime = now;
      }
      inputCountInWindow++;
      return inputCountInWindow <= MAX_INPUTS_PER_SECOND;
    };

    // Keepalive ping / pong
    socket.on('ping', (ack) => {
      if (typeof ack === 'function') {
        ack({ pong: true, timestamp: Date.now() });
      } else {
        socket.emit('pong', { timestamp: Date.now() });
      }
    });

    // Client requests complete state snapshot (P05.3 / P05.4)
    socket.on('state:snapshot', async () => {
      if (!agentService) return;
      try {
        const agents = await agentService.listAgents();
        const runtimeStates: Record<string, AgentRuntimeState> = {};
        for (const agent of agents) {
          const state = agentService.getRuntimeState(agent.id);
          if (state) {
            runtimeStates[agent.id] = state;
          }
        }

        const tasks = taskService ? await taskService.listTasks() : [];

        const snapshot: StateSnapshotPayload = {
          agents,
          runtimeStates,
          tasks,
          timestamp: new Date().toISOString(),
          seq: ++snapshotSeqCounter
        };

        socket.emit('state:snapshot', snapshot);
      } catch (err: unknown) {
        const error = err as Error;
        const errorPayload: OperationErrorPayload = {
          code: 'SNAPSHOT_ERROR',
          message: error.message || 'Failed to generate state snapshot',
          context: 'state:snapshot',
          timestamp: new Date().toISOString()
        };
        socket.emit('operation:error', errorPayload);
      }
    });

    // Agent room subscription
    socket.on('agent:subscribe', (data) => {
      const parsed = AgentSubscribePayloadSchema.safeParse(data ?? {});
      if (!parsed.success) {
        const errorPayload: OperationErrorPayload = {
          code: 'INVALID_PAYLOAD',
          message: parsed.error.message,
          context: 'agent:subscribe',
          timestamp: new Date().toISOString()
        };
        socket.emit('operation:error', errorPayload);
        return;
      }

      if (parsed.data.agentId) {
        socket.join(`agent:${parsed.data.agentId}`);
      } else {
        socket.join('agents:all');
      }
    });

    socket.on('agent:unsubscribe', (data) => {
      const parsed = AgentUnsubscribePayloadSchema.safeParse(data ?? {});
      if (!parsed.success) return;

      if (parsed.data.agentId) {
        socket.leave(`agent:${parsed.data.agentId}`);
      } else {
        socket.leave('agents:all');
      }
    });

    // Terminal attach
    socket.on('terminal:attach', (data) => {
      if (!sessionManager) {
        socket.emit('operation:error', {
          code: 'TERMINAL_NOT_AVAILABLE',
          message: 'Terminal session manager is not available',
          context: 'terminal:attach',
          timestamp: new Date().toISOString()
        } satisfies OperationErrorPayload);
        return;
      }

      const parsed = TerminalAttachPayloadSchema.safeParse(data);
      if (!parsed.success) {
        socket.emit('operation:error', {
          code: 'INVALID_PAYLOAD',
          message: parsed.error.message,
          context: 'terminal:attach',
          timestamp: new Date().toISOString()
        } satisfies OperationErrorPayload);
        return;
      }

      try {
        const { session } = sessionManager.attach(parsed.data.agentId, socket.id, {
          cols: parsed.data.cols,
          rows: parsed.data.rows
        });

        socket.join(`session:${session.id}`);
        attachedSessions.add(session.id);

        const attachedPayload: TerminalAttachedPayload = {
          sessionId: session.id,
          agentId: session.agentId,
          history: session.buffer.getHistory(),
          cols: session.dimensions.cols,
          rows: session.dimensions.rows,
          status: session.status,
          seq: session.seq,
          timestamp: new Date().toISOString()
        };

        socket.emit('terminal:attached', attachedPayload);
      } catch (err: unknown) {
        const error = err as Error & { code?: string };
        socket.emit('operation:error', {
          code: error.code || 'ATTACH_FAILED',
          message: error.message || 'Failed to attach to terminal session',
          context: 'terminal:attach',
          timestamp: new Date().toISOString()
        } satisfies OperationErrorPayload);
      }
    });

    // Terminal detach
    socket.on('terminal:detach', (data) => {
      if (!sessionManager) return;
      const parsed = TerminalDetachPayloadSchema.safeParse(data);
      if (!parsed.success) return;

      sessionManager.detach(parsed.data.sessionId, socket.id);
      socket.leave(`session:${parsed.data.sessionId}`);
      attachedSessions.delete(parsed.data.sessionId);
    });

    // Terminal input
    socket.on('terminal:input', (data) => {
      if (!sessionManager) return;

      if (!checkRateLimit()) {
        socket.emit('operation:error', {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Terminal input rate limit exceeded. Please throttle your input.',
          context: 'terminal:input',
          timestamp: new Date().toISOString()
        } satisfies OperationErrorPayload);
        return;
      }

      const parsed = TerminalInputPayloadSchema.safeParse(data);
      if (!parsed.success) {
        socket.emit('operation:error', {
          code: 'INVALID_PAYLOAD',
          message: parsed.error.message,
          context: 'terminal:input',
          timestamp: new Date().toISOString()
        } satisfies OperationErrorPayload);
        return;
      }

      // Reject unauthorized input if client never attached to this session
      if (!attachedSessions.has(parsed.data.sessionId)) {
        socket.emit('operation:error', {
          code: 'UNAUTHORIZED_VIEWER',
          message: `Socket is not attached to terminal session '${parsed.data.sessionId}'`,
          context: 'terminal:input',
          timestamp: new Date().toISOString()
        } satisfies OperationErrorPayload);
        return;
      }

      try {
        sessionManager.writeInput(parsed.data.sessionId, parsed.data.data, socket.id);
      } catch (err: unknown) {
        const error = err as Error & { code?: string };
        socket.emit('operation:error', {
          code: error.code || 'INPUT_FAILED',
          message: error.message,
          context: 'terminal:input',
          timestamp: new Date().toISOString()
        } satisfies OperationErrorPayload);
      }
    });

    // Terminal resize
    socket.on('terminal:resize', (data) => {
      if (!sessionManager) return;
      const parsed = TerminalResizePayloadSchema.safeParse(data);
      if (!parsed.success) {
        socket.emit('operation:error', {
          code: 'INVALID_PAYLOAD',
          message: parsed.error.message,
          context: 'terminal:resize',
          timestamp: new Date().toISOString()
        } satisfies OperationErrorPayload);
        return;
      }

      if (!attachedSessions.has(parsed.data.sessionId)) {
        socket.emit('operation:error', {
          code: 'UNAUTHORIZED_VIEWER',
          message: `Socket is not attached to terminal session '${parsed.data.sessionId}'`,
          context: 'terminal:resize',
          timestamp: new Date().toISOString()
        } satisfies OperationErrorPayload);
        return;
      }

      try {
        sessionManager.resize(
          parsed.data.sessionId,
          parsed.data.cols,
          parsed.data.rows,
          socket.id
        );
      } catch (err: unknown) {
        const error = err as Error & { code?: string };
        socket.emit('operation:error', {
          code: error.code || 'RESIZE_FAILED',
          message: error.message,
          context: 'terminal:resize',
          timestamp: new Date().toISOString()
        } satisfies OperationErrorPayload);
      }
    });

    // Cleanup on disconnect
    socket.on('disconnect', (reason) => {
      logger.info(`Socket client disconnected: ${socket.id}`, {
        socketId: socket.id,
        reason
      });

      if (sessionManager) {
        sessionManager.detachViewerFromAll(socket.id);
      }
      attachedSessions.clear();
    });
  });

  return io;
}
