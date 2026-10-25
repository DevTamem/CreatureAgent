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

export * from './domain/creatures.js';
export * from './api/apiClient.js';
export * from './realtime/socketManager.js';
export * from './components/primitives/notificationStore.js';
export * from './components/primitives/GameModal.js';
export * from './components/primitives/SlideOverPanel.js';
export * from './components/primitives/NotificationCenter.js';
export * from './components/terminal/TerminalPanel.js';
export * from './components/agents/AgentCard.js';
export * from './components/agents/AgentManagementView.js';
export * from './components/tasks/TaskBoardView.js';
export * from './components/hiring/HiringView.js';
export * from './components/settings/SettingsView.js';
export * from './components/overview/OverviewView.js';
export * from './world/worldConfig.js';
export * from './world/presentation.js';
export * from './world/workstationBinding.js';
export * from './App.js';
