import type { ProcessStatus, TaskStatus, AgentStatus } from '../schemas/status.js';

export class InvalidTransitionError extends Error {
  public readonly code = 'INVALID_TRANSITION';
  public readonly statusCode = 400;

  constructor(
    public readonly entityType: 'process' | 'task' | 'agent',
    public readonly fromStatus: string,
    public readonly toStatus: string,
    message?: string
  ) {
    super(
      message ||
        `Invalid ${entityType} status transition from '${fromStatus}' to '${toStatus}'`
    );
    this.name = 'InvalidTransitionError';
  }
}

/**
 * Process State Transition Table:
 *
 * - stopped  -> starting
 * - starting -> running, stopped, crashed
 * - running  -> stopping, stopped, crashed
 * - stopping -> stopped, crashed
 * - crashed  -> starting, stopped
 */
export const ALLOWED_PROCESS_TRANSITIONS: Readonly<Record<ProcessStatus, readonly ProcessStatus[]>> = {
  stopped: ['starting'],
  starting: ['running', 'stopped', 'crashed'],
  running: ['stopping', 'stopped', 'crashed'],
  stopping: ['stopped', 'crashed'],
  crashed: ['starting', 'stopped']
};

export function canTransitionProcess(from: ProcessStatus, to: ProcessStatus): boolean {
  if (from === to) return true;
  return ALLOWED_PROCESS_TRANSITIONS[from].includes(to);
}

export function transitionProcess(from: ProcessStatus, to: ProcessStatus): ProcessStatus {
  if (from === to) return to;
  if (!canTransitionProcess(from, to)) {
    throw new InvalidTransitionError('process', from, to);
  }
  return to;
}

/**
 * Task State Transition Table:
 *
 * - pending     -> in_progress, cancelled
 * - in_progress -> completed, failed, cancelled
 * - completed   -> (terminal)
 * - failed      -> pending (retry)
 * - cancelled   -> pending (retry)
 */
export const ALLOWED_TASK_TRANSITIONS: Readonly<Record<TaskStatus, readonly TaskStatus[]>> = {
  pending: ['in_progress', 'cancelled'],
  in_progress: ['completed', 'failed', 'cancelled'],
  completed: [],
  failed: ['pending'],
  cancelled: ['pending']
};

export function canTransitionTask(from: TaskStatus, to: TaskStatus): boolean {
  if (from === to) return true;
  return ALLOWED_TASK_TRANSITIONS[from].includes(to);
}

export function transitionTask(from: TaskStatus, to: TaskStatus): TaskStatus {
  if (from === to) return to;
  if (!canTransitionTask(from, to)) {
    throw new InvalidTransitionError('task', from, to);
  }
  return to;
}

/**
 * Agent State Transition Table (Creature Office High-Level Status):
 *
 * - idle    -> running, stopped
 * - running -> waiting, idle, error, stopped
 * - waiting -> running, idle, error, stopped
 * - error   -> idle, running, stopped
 * - stopped -> idle
 */
export const ALLOWED_AGENT_TRANSITIONS: Readonly<Record<AgentStatus, readonly AgentStatus[]>> = {
  idle: ['running', 'stopped'],
  running: ['waiting', 'idle', 'error', 'stopped'],
  waiting: ['running', 'idle', 'error', 'stopped'],
  error: ['idle', 'running', 'stopped'],
  stopped: ['idle']
};

export function canTransitionAgent(from: AgentStatus, to: AgentStatus): boolean {
  if (from === to) return true;
  return ALLOWED_AGENT_TRANSITIONS[from].includes(to);
}

export function transitionAgent(from: AgentStatus, to: AgentStatus): AgentStatus {
  if (from === to) return to;
  if (!canTransitionAgent(from, to)) {
    throw new InvalidTransitionError('agent', from, to);
  }
  return to;
}

