/**
 * Pure TypeScript milestone & trophy calculation for the Creature Workshop & Trophy Gallery.
 * Zero WebGL/DOM imports so it is directly unit-testable in Node.
 */
import type { Agent, Desk, Task } from '@creature/shared';

export type WorkshopTrophyId =
  | 'first-hire'
  | 'full-squad'
  | 'first-quest'
  | 'quest-master'
  | 'grand-architect'
  | 'decorated-office';

export type WorkshopTrophyShape = 'cup' | 'crest' | 'star' | 'crown' | 'globe' | 'plant';

export interface WorkshopTrophyProgress {
  readonly id: WorkshopTrophyId;
  readonly title: string;
  readonly description: string;
  readonly icon: string;
  readonly shape: WorkshopTrophyShape;
  readonly color: string;
  readonly accentColor: string;
  readonly current: number;
  readonly target: number;
  readonly unlocked: boolean;
  readonly progressPct: number;
}

/**
 * Counts how many desks have at least one non-default accessory or sticky note applied.
 */
export function countCustomizedDesks(desks: readonly Desk[] = []): number {
  let count = 0;
  for (const desk of desks) {
    const acc = desk.accessories;
    if (!acc) continue;
    const hasCustom =
      (acc.plant !== undefined && acc.plant !== 'none') ||
      (acc.toy !== undefined && acc.toy !== 'none') ||
      (acc.keyboard !== undefined && acc.keyboard !== 'default_office') ||
      (acc.poster !== undefined && acc.poster !== 'none') ||
      Boolean(acc.stickyNote?.text && acc.stickyNote.text.trim().length > 0);
    if (hasCustom) count += 1;
  }
  return count;
}

/**
 * Evaluates all 6 office milestones/trophies from live agents, tasks, and desks.
 */
export function computeWorkshopTrophies(
  agents: readonly Agent[] = [],
  tasks: readonly Task[] = [],
  desks: readonly Desk[] = []
): WorkshopTrophyProgress[] {
  const activeAgentCount = agents.filter((a) => !a.archivedAt).length;
  const completedTaskCount = tasks.filter((t) => t.status === 'completed').length;
  const decoratedDeskCount = countCustomizedDesks(desks);

  const specs: Array<{
    id: WorkshopTrophyId;
    title: string;
    description: string;
    icon: string;
    shape: WorkshopTrophyShape;
    color: string;
    accentColor: string;
    current: number;
    target: number;
  }> = [
    {
      id: 'first-hire',
      title: 'First Hire',
      description: 'Recruit your first creature agent to the office.',
      icon: '🐾',
      shape: 'cup',
      color: '#fbbf24',
      accentColor: '#fde68a',
      current: activeAgentCount,
      target: 1
    },
    {
      id: 'full-squad',
      title: 'Full Squad',
      description: 'Build an active team of 4 or more creature agents.',
      icon: '🦊',
      shape: 'crest',
      color: '#38bdf8',
      accentColor: '#bae6fd',
      current: activeAgentCount,
      target: 4
    },
    {
      id: 'first-quest',
      title: 'First Quest Complete',
      description: 'Finish your very first task in the Creature Office.',
      icon: '⭐',
      shape: 'star',
      color: '#34d399',
      accentColor: '#a7f3d0',
      current: completedTaskCount,
      target: 1
    },
    {
      id: 'quest-master',
      title: 'Quest Master',
      description: 'Complete 5 tasks across your creature squad.',
      icon: '👑',
      shape: 'crown',
      color: '#c084fc',
      accentColor: '#e9d5ff',
      current: completedTaskCount,
      target: 5
    },
    {
      id: 'grand-architect',
      title: 'Grand Architect',
      description: 'Complete 15 tasks to earn the master studio globe.',
      icon: '🌐',
      shape: 'globe',
      color: '#f472b6',
      accentColor: '#fbcfe8',
      current: completedTaskCount,
      target: 15
    },
    {
      id: 'decorated-office',
      title: 'Decorated Office',
      description: 'Personalize at least 1 workstation with custom desk decor.',
      icon: '🪴',
      shape: 'plant',
      color: '#fb923c',
      accentColor: '#fed7aa',
      current: decoratedDeskCount,
      target: 1
    }
  ];

  return specs.map((spec) => {
    const unlocked = spec.current >= spec.target;
    const progressPct = Math.min(100, Math.round((spec.current / spec.target) * 100));
    return {
      ...spec,
      unlocked,
      progressPct
    };
  });
}
