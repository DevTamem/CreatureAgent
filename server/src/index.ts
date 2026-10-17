import {
  AgentId,
  AgentStatus,
  TaskId,
  ApiError,
  createApiError
} from '@creature/shared';

export interface ServerAgentSession {
  agentId: AgentId;
  status: AgentStatus;
  currentTaskId?: TaskId;
}

export function handleServerError(message: string, requestId?: string): ApiError {
  return createApiError('INTERNAL_ERROR', message, requestId);
}

export * from './config.js';
export * from './logger.js';
export * from './middleware/requestId.js';
export * from './middleware/requestLogger.js';
export * from './middleware/errorHandler.js';
export * from './app.js';
export * from './socket.js';
export * from './shutdown.js';
export * from './server.js';
export * from './db/index.js';
export * from './repositories/index.js';
export * from './services/configService.js';
export * from './services/agentService.js';
export * from './routes/configRoutes.js';
export * from './routes/agentRoutes.js';
export * from './domain/errors.js';
export * from './domain/events.js';
export * from './utils/workspaceValidation.js';
export * from './process/index.js';
