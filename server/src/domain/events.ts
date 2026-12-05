export type AgentEventType =
  | 'agent:created'
  | 'agent:updated'
  | 'agent:wearables_updated'
  | 'desk:accessories_updated'
  | 'agent:archived'
  | 'agent:deleted'
  | 'agent:started'
  | 'agent:stopped'
  | 'agent:status_changed'
  | 'agent:error'
  | 'process:output'
  | 'process:exit'
  | 'process:waiting'
  | 'task:created'
  | 'task:updated'
  | 'task:assigned'
  | 'task:status_changed'
  | 'task:deleted'
  | 'task:attempt_started'
  | 'task:attempt_completed'
  | 'task:attempt_failed';

export interface AgentDomainEvent {
  type: AgentEventType;
  agentId: string;
  taskId?: string;
  timestamp: string;
  payload: Record<string, unknown>;
}

export type AgentEventListener = (event: AgentDomainEvent) => void;

export interface IAgentEventEmitter {
  emit(event: AgentDomainEvent): void;
  on(type: AgentEventType | '*', listener: AgentEventListener): () => void;
}

export class AgentEventEmitter implements IAgentEventEmitter {
  private readonly listeners: Map<string, Set<AgentEventListener>> = new Map();

  public emit(event: AgentDomainEvent): void {
    const specificListeners = this.listeners.get(event.type);
    if (specificListeners) {
      for (const listener of specificListeners) {
        try {
          listener(event);
        } catch {
          // Listeners should never throw back into business flow
        }
      }
    }

    const wildcardListeners = this.listeners.get('*');
    if (wildcardListeners) {
      for (const listener of wildcardListeners) {
        try {
          listener(event);
        } catch {
          // Ignore listener errors
        }
      }
    }
  }

  public on(type: AgentEventType | '*', listener: AgentEventListener): () => void {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, new Set());
    }
    const set = this.listeners.get(type)!;
    set.add(listener);

    return () => {
      set.delete(listener);
      if (set.size === 0) {
        this.listeners.delete(type);
      }
    };
  }
}

