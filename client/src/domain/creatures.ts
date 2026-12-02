import {
  CREATURE_APPEARANCE_IDS,
  CREATURE_SPECIES_CATALOG,
  CREATURE_SPECIES_IDS,
  getSpeciesMeta,
  isSafeCatalogId,
  resolveCreatureAppearance,
  type Agent,
  type AppearanceOption,
  type ApprovedProfileId,
  type CreatureSpeciesMeta,
  type ResolvedCreatureAppearance,
  type Task
} from '@creature/shared';

export type VisualAgentStatus = 'working' | 'idle' | 'waiting' | 'completed' | 'error';

export {
  CREATURE_APPEARANCE_IDS,
  CREATURE_SPECIES_CATALOG,
  CREATURE_SPECIES_IDS,
  getSpeciesMeta,
  isSafeCatalogId,
  resolveCreatureAppearance,
  type AppearanceOption,
  type CreatureSpeciesMeta,
  type ResolvedCreatureAppearance
};

export const ROLE_PRESETS: readonly string[] = [
  'Full-Stack Builder',
  'Systems Architect',
  'Backend & Data Engineer',
  'Frontend Artisan',
  'QA & Test Architect',
  'Reliability & Security Guardian',
  'Performance & Build Specialist'
];

export const AGENT_EFFORT_OPTIONS = [
  { value: '', label: 'CLI Default' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' }
] as const;

export const ANTIGRAVITY_MODEL_PRESETS: readonly string[] = [
  'gemini-4-neon',
  'gemini-4-hydrogen',
  'gemini-4-argon',
  'gemini-4-carbon',
  'gemini-3.8-flash',
  'gemini-3.1-pro',
  'claude-sonnet-5.5',
  'claude-opus-5.5'
];

export function getAgentMetadataModelAndEffort(
  agent: Pick<Agent, 'metadata'> | null | undefined
): { model: string; effort: string } {
  const meta = (agent?.metadata ?? {}) as Record<string, unknown>;
  const model = typeof meta.model === 'string' ? meta.model : '';
  const effort = typeof meta.effort === 'string' ? meta.effort : '';
  return { model, effort };
}

export const PROFILE_DISPLAY_INFO: Record<
  ApprovedProfileId,
  { label: string; badge: string; description: string }
> = {
  mock: {
    label: 'Mock Adapter (Deterministic)',
    badge: 'SAFE MOCK',
    description: 'Local deterministic process simulator for safe offline testing and scenarios.'
  },
  antigravity: {
    label: 'Antigravity CLI (agy)',
    badge: 'REAL CLI',
    description: 'Verified allowlisted Google Antigravity coding CLI via ConPTY / node-pty.'
  },
  'gemini-cli': {
    label: 'Gemini CLI',
    badge: 'ALLOWLISTED',
    description: 'Allowlisted Gemini CLI profile.'
  },
  'claude-code': {
    label: 'Claude Code CLI',
    badge: 'ALLOWLISTED',
    description: 'Allowlisted Claude Code CLI profile.'
  },
  aider: {
    label: 'Aider CLI',
    badge: 'ALLOWLISTED',
    description: 'Allowlisted Aider pair-programming CLI profile.'
  },
  codex: {
    label: 'Codex CLI',
    badge: 'ALLOWLISTED',
    description: 'Allowlisted OpenAI Codex CLI profile.'
  }
};

/**
 * Pure derivation of the 5 visual agent states (`working`, `idle`, `waiting`, `completed`, `error`)
 * directly from authoritative backend Agent state and associated Tasks.
 * Never fabricates or simulates unconfirmed state.
 */
export function deriveVisualAgentStatus(
  agent: Pick<
    Agent,
    'id' | 'status' | 'processStatus' | 'exitCode' | 'lastError' | 'currentTaskId'
  >,
  tasks: readonly Pick<Task, 'id' | 'assignedAgentId' | 'status' | 'updatedAt'>[] = []
): VisualAgentStatus {
  if (
    agent.status === 'error' ||
    agent.processStatus === 'crashed' ||
    (agent.exitCode !== null && agent.exitCode !== undefined && agent.exitCode !== 0)
  ) {
    return 'error';
  }

  if (agent.status === 'waiting') {
    return 'waiting';
  }

  if (
    agent.status === 'running' ||
    agent.processStatus === 'running' ||
    agent.processStatus === 'starting'
  ) {
    return 'working';
  }

  // Check if the agent's current/latest task completed or the last process exited cleanly (0)
  if (agent.status === 'stopped' && agent.exitCode === 0) {
    return 'completed';
  }

  const agentTasks = tasks.filter((t) => t.assignedAgentId === agent.id);
  if (agentTasks.length > 0) {
    const latestTask = [...agentTasks].sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    )[0];
    if (latestTask?.status === 'completed' && (agent.status === 'stopped' || agent.status === 'idle')) {
      return 'completed';
    }
    if (latestTask?.status === 'failed' && agent.lastError) {
      return 'error';
    }
  }

  return 'idle';
}

export interface VisualStatusMeta {
  status: VisualAgentStatus;
  label: string;
  icon: string;
  badgeClass: string;
}

export function getVisualStatusMeta(status: VisualAgentStatus): VisualStatusMeta {
  switch (status) {
    case 'working':
      return {
        status: 'working',
        label: 'Working',
        icon: '⚡',
        badgeClass: 'status-badge-working'
      };
    case 'waiting':
      return {
        status: 'waiting',
        label: 'Waiting for Input',
        icon: '💬',
        badgeClass: 'status-badge-waiting'
      };
    case 'completed':
      return {
        status: 'completed',
        label: 'Completed',
        icon: '✨',
        badgeClass: 'status-badge-completed'
      };
    case 'error':
      return {
        status: 'error',
        label: 'Error',
        icon: '⚠️',
        badgeClass: 'status-badge-error'
      };
    case 'idle':
    default:
      return {
        status: 'idle',
        label: 'Idle',
        icon: '💤',
        badgeClass: 'status-badge-idle'
      };
  }
}

/**
 * Sanitizes backend error messages for safe UI display (strips raw stack traces or tokens).
 */
export function sanitizeErrorMessage(raw: string | null | undefined): string | null {
  if (!raw || raw.trim().length === 0) return null;
  const firstLine = raw.split(/\r?\n/)[0].trim();
  const redacted = firstLine.replace(
    /(ghp_[A-Za-z0-9_]+|Bearer\s+[A-Za-z0-9._-]+|sk-[A-Za-z0-9_-]+)/gi,
    '[REDACTED]'
  );
  return redacted.length > 240 ? `${redacted.slice(0, 237)}...` : redacted;
}
