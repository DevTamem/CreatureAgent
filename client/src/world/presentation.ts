/**
 * Text shown on in-world name tags, status badges, and speech bubbles (P11.3 / P12.4).
 * Derived only from backend-confirmed agent/task state via the same helpers the 2D dashboard uses.
 */
import type { Agent, Task } from '@creature/shared';
import {
  deriveVisualAgentStatus,
  getVisualStatusMeta,
  sanitizeErrorMessage
} from '../domain/creatures.js';
import type { VisualAgentStatus, VisualStatusMeta } from '../domain/creatures.js';

export interface SpeechBubble {
  text: string;
  tone: VisualAgentStatus;
}

export interface AgentPresentation {
  name: string;
  role: string;
  status: VisualAgentStatus;
  statusMeta: VisualStatusMeta;
  /** Subtle "Ready" bubble when idle, or contextual status bubble for active/waiting/completed/error states. */
  bubble: SpeechBubble;
}

export function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, Math.max(0, max - 1))}…` : text;
}

const WAITING_TEXT: Record<string, string> = {
  prompt_input: 'Needs input',
  permission_approval: 'Needs your approval',
  resource_wait: 'Waiting on a resource',
  network_wait: 'Waiting on the network',
  other: 'Waiting'
};

export function describeAgent(
  agent: Agent,
  tasks: readonly Task[]
): AgentPresentation {
  const status = deriveVisualAgentStatus(agent, tasks);
  const statusMeta = getVisualStatusMeta(status);
  const task =
    tasks.find((t) => t.id === agent.currentTaskId) ??
    tasks.find((t) => t.assignedAgentId === agent.id && t.status === 'in_progress');
  const taskTitle = task ? truncate(task.title, 40) : null;

  let bubble: SpeechBubble;
  switch (status) {
    case 'working':
      bubble = { tone: status, text: taskTitle ? `Working: ${taskTitle}` : 'Working…' };
      break;
    case 'waiting': {
      const reason = WAITING_TEXT[agent.waitingReason ?? 'other'] ?? 'Waiting';
      bubble = { tone: status, text: taskTitle ? `${reason}: ${taskTitle}` : `${reason}…` };
      break;
    }
    case 'error': {
      const msg = sanitizeErrorMessage(agent.lastError);
      bubble = { tone: status, text: truncate(msg ?? 'Something went wrong', 80) };
      break;
    }
    case 'completed':
      bubble = { tone: status, text: taskTitle ? `Done: ${taskTitle}` : 'All done!' };
      break;
    case 'idle':
    default:
      bubble = { tone: 'idle', text: 'Ready' };
  }
  return { name: agent.name, role: agent.role, status, statusMeta, bubble };
}
