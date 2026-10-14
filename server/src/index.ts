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

