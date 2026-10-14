import {
  AgentId,
  AgentStatus,
  TaskId,
  ApiError
} from '@creature/shared';

export interface ClientAgentViewModel {
  id: AgentId;
  status: AgentStatus;
  activeTaskId?: TaskId;
  lastError?: ApiError;
}

export function formatAgentStatus(status: AgentStatus): string {
  return status.toUpperCase();
}

