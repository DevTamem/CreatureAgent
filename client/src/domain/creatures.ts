import type { Agent, ApprovedProfileId, Task } from '@creature/shared';

export type VisualAgentStatus = 'working' | 'idle' | 'waiting' | 'completed' | 'error';

export interface AppearanceOption {
  id: string;
  label: string;
  colorHex: string;
}

export interface CreatureSpeciesMeta {
  id: string;
  name: string;
  emoji: string;
  tagline: string;
  defaultRole: string;
  primaryColor: string;
  surfaceColor: string;
  appearances: AppearanceOption[];
}

export const CREATURE_SPECIES_CATALOG: readonly CreatureSpeciesMeta[] = [
  {
    id: 'species-fox',
    name: 'Kit Fox',
    emoji: '🦊',
    tagline: 'Nimble full-stack builder with sharp instincts for refactoring',
    defaultRole: 'Full-Stack Builder',
    primaryColor: '#f97316',
    surfaceColor: '#ffedd5',
    appearances: [
      { id: 'appearance-amber', label: 'Amber Coat', colorHex: '#f97316' },
      { id: 'appearance-arctic', label: 'Arctic Frost', colorHex: '#38bdf8' },
      { id: 'appearance-starlight', label: 'Starlight Violet', colorHex: '#a855f7' }
    ]
  },
  {
    id: 'species-owl',
    name: 'Barn Owl',
    emoji: '🦉',
    tagline: 'Patient systems architect who spots edge cases in the dark',
    defaultRole: 'Systems Architect',
    primaryColor: '#8b5cf6',
    surfaceColor: '#ede9fe',
    appearances: [
      { id: 'appearance-midnight', label: 'Midnight Plum', colorHex: '#8b5cf6' },
      { id: 'appearance-snowy', label: 'Snowy Feather', colorHex: '#64748b' },
      { id: 'appearance-golden', label: 'Golden Crest', colorHex: '#eab308' }
    ]
  },
  {
    id: 'species-otter',
    name: 'River Otter',
    emoji: '🦦',
    tagline: 'Playful stream debugger who keeps data pipelines flowing',
    defaultRole: 'Backend & Data Engineer',
    primaryColor: '#06b6d4',
    surfaceColor: '#cffafe',
    appearances: [
      { id: 'appearance-lagoon', label: 'Lagoon Teal', colorHex: '#06b6d4' },
      { id: 'appearance-coral', label: 'Coral Reef', colorHex: '#f43f5e' },
      { id: 'appearance-kelp', label: 'Kelp Forest', colorHex: '#10b981' }
    ]
  },
  {
    id: 'species-dragon',
    name: 'Pocket Dragon',
    emoji: '🐉',
    tagline: 'High-energy compiler guardian who torches flaky builds',
    defaultRole: 'Performance & Build Specialist',
    primaryColor: '#10b981',
    surfaceColor: '#d1fae5',
    appearances: [
      { id: 'appearance-emerald', label: 'Emerald Scale', colorHex: '#10b981' },
      { id: 'appearance-crimson', label: 'Crimson Flame', colorHex: '#ef4444' },
      { id: 'appearance-cobalt', label: 'Cobalt Spark', colorHex: '#3b82f6' }
    ]
  },
  {
    id: 'species-capybara',
    name: 'Zen Capybara',
    emoji: '🦫',
    tagline: 'Unflappable reliability engineer who stays calm under load',
    defaultRole: 'Reliability & Security Guardian',
    primaryColor: '#d97706',
    surfaceColor: '#fef3c7',
    appearances: [
      { id: 'appearance-yuzu', label: 'Yuzu Citrus', colorHex: '#d97706' },
      { id: 'appearance-matcha', label: 'Matcha Breeze', colorHex: '#65a30d' },
      { id: 'appearance-berry', label: 'Berry Chill', colorHex: '#db2777' }
    ]
  },
  {
    id: 'species-axolotl',
    name: 'Pixel Axolotl',
    emoji: '🦎',
    tagline: 'Regenerative QA explorer who recovers fast from test failures',
    defaultRole: 'QA & Test Architect',
    primaryColor: '#ec4899',
    surfaceColor: '#fce7f3',
    appearances: [
      { id: 'appearance-sakura', label: 'Sakura Pink', colorHex: '#ec4899' },
      { id: 'appearance-nebula', label: 'Nebula Indigo', colorHex: '#6366f1' },
      { id: 'appearance-sunbeam', label: 'Sunbeam Gold', colorHex: '#f59e0b' }
    ]
  },
  {
    id: 'default',
    name: 'Office Sprite',
    emoji: '👾',
    tagline: 'Versatile digital companion ready for any coding quest',
    defaultRole: 'Engineer',
    primaryColor: '#6366f1',
    surfaceColor: '#e0e7ff',
    appearances: [
      { id: 'default', label: 'Classic Pixel', colorHex: '#6366f1' }
    ]
  }
] as const;

export const ROLE_PRESETS: readonly string[] = [
  'Full-Stack Builder',
  'Systems Architect',
  'Backend & Data Engineer',
  'Frontend Artisan',
  'QA & Test Architect',
  'Reliability & Security Guardian',
  'Performance & Build Specialist'
];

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

export function getSpeciesMeta(speciesId: string | undefined | null): CreatureSpeciesMeta {
  if (!speciesId) {
    return CREATURE_SPECIES_CATALOG[CREATURE_SPECIES_CATALOG.length - 1];
  }
  return (
    CREATURE_SPECIES_CATALOG.find((s) => s.id === speciesId) ??
    CREATURE_SPECIES_CATALOG[CREATURE_SPECIES_CATALOG.length - 1]
  );
}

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
