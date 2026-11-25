import { describe, expect, it } from 'vitest';
import type { Agent, Desk, Task } from '@creature/shared';
import {
  bindWorkstationsToBackend,
  getCreaturePostureSpec,
  getCreatureSpeciesVisualSpec,
  getScreenVisualSpec
} from './workstationBinding.js';
import { resolveWorkstations, ROOM, WORKSTATIONS } from './worldConfig.js';
import { buildInteractables } from './interaction.js';

const NOW = '2026-10-25T12:00:00.000Z';

function makeDesk(overrides: Partial<Desk> = {}): Desk {
  return {
    id: 'desk-1',
    name: 'Desk 1 — Sunlight Window',
    position: { x: -4, y: 0, z: -3 },
    rotation: 0,
    assignedAgentId: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides
  };
}

function makeAgent(overrides: Partial<Agent> = {}): Agent {
  return {
    id: 'agent-fox',
    name: 'Kit the Fox',
    role: 'Full-Stack Builder',
    speciesId: 'species-fox',
    appearanceId: 'appearance-amber',
    deskId: 'desk-1',
    profileId: 'mock',
    workspace: './workspaces/default',
    repositoryId: null,
    version: 1,
    status: 'idle',
    processStatus: 'stopped',
    currentTaskId: null,
    currentSessionId: null,
    startedAt: null,
    stoppedAt: null,
    exitCode: null,
    terminationSignal: null,
    waitingReason: null,
    lastError: null,
    createdAt: NOW,
    updatedAt: NOW,
    archivedAt: null,
    ...overrides
  };
}

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-1',
    title: 'Wire 3D office workstations',
    description: 'Bind 3D office to backend state',
    status: 'in_progress',
    assignedAgentId: 'agent-fox',
    repositoryId: null,
    promptSnapshot: null,
    previewConfirmedAt: NOW,
    startedAt: NOW,
    completedAt: null,
    resultMetadata: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides
  };
}

describe('P12.1 Workstation layout & persistence', () => {
  it('falls back to designated WORKSTATIONS when backend desks are empty', () => {
    const resolved = resolveWorkstations([]);
    expect(resolved).toHaveLength(WORKSTATIONS.length);
    expect(resolved.map((w) => w.deskId)).toEqual(['desk-1', 'desk-2', 'desk-3', 'desk-4']);
  });

  it('restores persisted workstation layout, positions, rotations, and additional desks from backend', () => {
    const backendDesks: Desk[] = [
      makeDesk({
        id: 'desk-1',
        name: 'Custom Desk 1',
        position: { x: -3.5, y: 0, z: -2.8 },
        rotation: 90,
        assignedAgentId: 'agent-fox'
      }),
      makeDesk({
        id: 'desk-5',
        name: 'Desk 5 — Center Pod B',
        position: { x: 0, y: 0, z: 2 },
        rotation: 180,
        assignedAgentId: null
      })
    ];

    const resolved = resolveWorkstations(backendDesks);
    const d1 = resolved.find((w) => w.deskId === 'desk-1')!;
    expect(d1.name).toBe('Custom Desk 1');
    expect(d1.position).toEqual([-3.5, 0, -2.8]);
    expect(d1.rotationDeg).toBe(90);
    expect(d1.assignedAgentId).toBe('agent-fox');

    // Designated desks 2..4 remain preserved even if omitted in partial list
    expect(resolved.some((w) => w.deskId === 'desk-2')).toBe(true);
    expect(resolved.some((w) => w.deskId === 'desk-3')).toBe(true);
    expect(resolved.some((w) => w.deskId === 'desk-4')).toBe(true);

    // Additional backend desk is restored
    const d5 = resolved.find((w) => w.deskId === 'desk-5')!;
    expect(d5).toBeDefined();
    expect(d5.position).toEqual([0, 0, 2]);
    expect(d5.rotationDeg).toBe(180);
  });

  it('clamps out-of-bounds custom desk coordinates safely inside room walls', () => {
    const resolved = resolveWorkstations([
      makeDesk({
        id: 'desk-custom',
        position: { x: 99, y: 0, z: -99 },
        rotation: 0
      })
    ]);
    const custom = resolved.find((w) => w.deskId === 'desk-custom')!;
    expect(Math.abs(custom.position[0])).toBeLessThan(ROOM.width / 2);
    expect(Math.abs(custom.position[2])).toBeLessThan(ROOM.depth / 2);
  });

  it('renders vacant workstations with unlit screen and vacant status', () => {
    const bound = bindWorkstationsToBackend(WORKSTATIONS, [], []);
    expect(bound).toHaveLength(WORKSTATIONS.length);
    for (const item of bound) {
      expect(item.occupied).toBe(false);
      expect(item.agent).toBeNull();
      expect(item.posture).toBeNull();
      expect(item.screen.state).toBe('vacant');
      expect(item.screen.lit).toBe(false);
      expect(item.screen.emissiveIntensity).toBe(0);
    }
  });
});

describe('P12.2 Desk-to-agent mapping & synchronization', () => {
  it('positions the assigned creature at the workstation facing its monitor', () => {
    const fox = makeAgent({ id: 'agent-fox', deskId: 'desk-1' });
    const owl = makeAgent({
      id: 'agent-owl',
      name: 'Archimedes',
      speciesId: 'species-owl',
      deskId: 'desk-4'
    });

    const bound = bindWorkstationsToBackend(WORKSTATIONS, [fox, owl], []);
    const b1 = bound.find((b) => b.ws.deskId === 'desk-1')!;
    const b2 = bound.find((b) => b.ws.deskId === 'desk-2')!;
    const b4 = bound.find((b) => b.ws.deskId === 'desk-4')!;

    expect(b1.occupied).toBe(true);
    expect(b1.agent?.id).toBe('agent-fox');
    // Desk 1 is at (-4, 0, -3) with rot 0 -> creature sits at (-4, 0, -3.9) facing +Z (rot 0)
    expect(b1.seatPosition[0]).toBeCloseTo(-4);
    expect(b1.seatPosition[2]).toBeCloseTo(-3.9);
    expect(b1.rotationRad).toBeCloseTo(0);

    expect(b2.occupied).toBe(false);
    expect(b2.agent).toBeNull();

    // Desk 4 is at (-4, 0, 2) with rot 180 -> creature sits at (-4, 0, 2.9) facing -Z (rot PI)
    expect(b4.occupied).toBe(true);
    expect(b4.agent?.id).toBe('agent-owl');
    expect(b4.seatPosition[0]).toBeCloseTo(-4);
    expect(b4.seatPosition[2]).toBeCloseTo(2.9);
    expect(b4.rotationRad).toBeCloseTo(Math.PI);
  });

  it('handles missing or archived agent references safely without crashing', () => {
    const desksWithStaleRefs: Desk[] = [
      makeDesk({ id: 'desk-1', assignedAgentId: 'non-existent-agent' }),
      makeDesk({
        id: 'desk-2',
        position: { x: 0, y: 0, z: -3 },
        assignedAgentId: 'agent-archived'
      })
    ];
    const archivedAgent = makeAgent({
      id: 'agent-archived',
      deskId: 'desk-2',
      archivedAt: NOW
    });

    const ws = resolveWorkstations(desksWithStaleRefs);
    const bound = bindWorkstationsToBackend(ws, [archivedAgent], [], desksWithStaleRefs);

    expect(bound.find((b) => b.ws.deskId === 'desk-1')?.occupied).toBe(false);
    expect(bound.find((b) => b.ws.deskId === 'desk-2')?.occupied).toBe(false);
  });

  it('synchronizes immediately when an agent is reassigned across desks or unassigned', () => {
    const initialAgent = makeAgent({ id: 'agent-fox', deskId: 'desk-1' });
    const initialBound = bindWorkstationsToBackend(WORKSTATIONS, [initialAgent], []);
    expect(initialBound.find((b) => b.ws.deskId === 'desk-1')?.agent?.id).toBe('agent-fox');
    expect(initialBound.find((b) => b.ws.deskId === 'desk-3')?.agent).toBeNull();

    // Reassign agent-fox from desk-1 to desk-3
    const movedAgent = makeAgent({ id: 'agent-fox', deskId: 'desk-3' });
    const movedBound = bindWorkstationsToBackend(WORKSTATIONS, [movedAgent], []);
    expect(movedBound.find((b) => b.ws.deskId === 'desk-1')?.occupied).toBe(false);
    expect(movedBound.find((b) => b.ws.deskId === 'desk-1')?.screen.state).toBe('vacant');
    expect(movedBound.find((b) => b.ws.deskId === 'desk-3')?.agent?.id).toBe('agent-fox');
    expect(movedBound.find((b) => b.ws.deskId === 'desk-3')?.occupied).toBe(true);

    // Interaction targets update immediately to expose creature target at desk-3 and remove from desk-1
    const byDesk = new Map<string, string>();
    for (const b of movedBound) {
      if (b.agent) byDesk.set(b.ws.deskId, b.agent.id);
    }
    const interactables = buildInteractables(byDesk, WORKSTATIONS);
    expect(interactables.some((i) => i.id === 'creature:desk-1')).toBe(false);
    expect(interactables.some((i) => i.id === 'creature:desk-3')).toBe(true);
  });
});

describe('P12.3 Cartoon creature characters by species and appearance', () => {
  it('resolves distinct cartoon anatomy traits and appearance colors for every species', () => {
    const fox = getCreatureSpeciesVisualSpec('species-fox', 'appearance-arctic');
    expect(fox.earStyle).toBe('fox_pointed');
    expect(fox.tailStyle).toBe('bushy');
    expect(fox.primaryColor).toBe('#38bdf8');

    const owl = getCreatureSpeciesVisualSpec('species-owl', 'appearance-golden');
    expect(owl.earStyle).toBe('owl_tufts');
    expect(owl.hasWings).toBe(true);
    expect(owl.hasBeak).toBe(true);
    expect(owl.primaryColor).toBe('#eab308');

    const otter = getCreatureSpeciesVisualSpec('species-otter', 'appearance-coral');
    expect(otter.earStyle).toBe('otter_round');
    expect(otter.tailStyle).toBe('sleek');
    expect(otter.primaryColor).toBe('#f43f5e');

    const dragon = getCreatureSpeciesVisualSpec('species-dragon', 'appearance-crimson');
    expect(dragon.earStyle).toBe('dragon_horns');
    expect(dragon.tailStyle).toBe('spined');
    expect(dragon.hasWings).toBe(true);

    const capybara = getCreatureSpeciesVisualSpec('species-capybara', 'appearance-yuzu');
    expect(capybara.earStyle).toBe('capybara_small');
    expect(capybara.hasHeadProp).toBe(true);

    const axolotl = getCreatureSpeciesVisualSpec('species-axolotl', 'appearance-sakura');
    expect(axolotl.earStyle).toBe('axolotl_gills');
    expect(axolotl.tailStyle).toBe('fin');

    const fallback = getCreatureSpeciesVisualSpec('unknown-species', 'unknown-appearance');
    expect(fallback.earStyle).toBe('sprite_antenna');
  });
});

describe('P12.4 Truthful visual states (idle, working, waiting, completed, error)', () => {
  it('maps idle state to relaxed posture, idle wallpaper screen, and "Ready" speech bubble', () => {
    const agent = makeAgent({ status: 'idle', processStatus: 'stopped' });
    const [b1] = bindWorkstationsToBackend([WORKSTATIONS[0]!], [agent], []);

    expect(b1!.visualStatus).toBe('idle');
    expect(b1!.posture?.postureName).toBe('relaxed');
    expect(b1!.screen.state).toBe('idle');
    expect(b1!.screen.lit).toBe(true);
    expect(b1!.screen.hasWallpaper).toBe(true);
    expect(b1!.screen.hasLockScreen).toBe(true);
    expect(b1!.screen.lockScreenTheme).toBe('mountain_sunset');
    expect(b1!.presentation?.bubble).toEqual({ tone: 'idle', text: 'Ready' });
  });

  it('maps working state to active posture, scrolling text shimmer screen, and active status badge', () => {
    const agent = makeAgent({
      status: 'running',
      processStatus: 'running',
      currentTaskId: 'task-1'
    });
    const [b1] = bindWorkstationsToBackend([WORKSTATIONS[0]!], [agent], [makeTask()]);

    expect(b1!.visualStatus).toBe('working');
    expect(b1!.posture?.postureName).toBe('active');
    expect(b1!.posture?.indicator).toBe('working_pulse');
    expect(b1!.screen.state).toBe('working');
    expect(b1!.screen.hasScrollingText).toBe(true);
    expect(b1!.presentation?.statusMeta.label).toBe('Working');
    expect(b1!.presentation?.bubble.text).toContain('Working: Wire 3D office workstations');
  });

  it('maps waiting state to questioning posture, waiting prompt screen, and exact waiting reason bubble', () => {
    const agent = makeAgent({
      status: 'waiting',
      processStatus: 'running',
      waitingReason: 'permission_approval',
      currentTaskId: 'task-1'
    });
    const [b1] = bindWorkstationsToBackend([WORKSTATIONS[0]!], [agent], [makeTask()]);

    expect(b1!.visualStatus).toBe('waiting');
    expect(b1!.posture?.postureName).toBe('questioning');
    expect(b1!.posture?.indicator).toBe('question_mark');
    expect(b1!.screen.state).toBe('waiting');
    expect(b1!.screen.hasWaitingPrompt).toBe(true);
    expect(b1!.presentation?.bubble.text).toBe(
      'Needs your approval: Wire 3D office workstations'
    );
  });

  it('maps completed state to cheerful posture, celebratory indicator, and completion bubble', () => {
    const agent = makeAgent({
      status: 'stopped',
      processStatus: 'stopped',
      exitCode: 0,
      currentTaskId: 'task-1'
    });
    const completedTask = makeTask({ status: 'completed' });
    const [b1] = bindWorkstationsToBackend([WORKSTATIONS[0]!], [agent], [completedTask]);

    expect(b1!.visualStatus).toBe('completed');
    expect(b1!.posture?.postureName).toBe('cheerful');
    expect(b1!.posture?.indicator).toBe('celebration_star');
    expect(b1!.screen.state).toBe('completed');
    expect(b1!.screen.hasCompletionBanner).toBe(true);
    expect(b1!.presentation?.bubble.text).toBe('Done: Wire 3D office workstations');
  });

  it('maps error state to alerted posture, warning indicator, and sanitized error bubble', () => {
    const agent = makeAgent({
      status: 'error',
      processStatus: 'crashed',
      exitCode: 1,
      lastError: 'Spawn failed with Bearer secret_token_123\nat child_process.js:99'
    });
    const [b1] = bindWorkstationsToBackend([WORKSTATIONS[0]!], [agent], []);

    expect(b1!.visualStatus).toBe('error');
    expect(b1!.posture?.postureName).toBe('alerted');
    expect(b1!.posture?.indicator).toBe('warning_bang');
    expect(b1!.screen.state).toBe('error');
    expect(b1!.screen.hasErrorAlert).toBe(true);
    expect(b1!.presentation?.bubble.text).toContain('[REDACTED]');
    expect(b1!.presentation?.bubble.text).not.toContain('secret_token_123');
    expect(b1!.presentation?.bubble.text).not.toContain('child_process.js');
  });

  it('exposes distinct posture and screen specs across all states', () => {
    const statuses = ['idle', 'working', 'waiting', 'completed', 'error'] as const;
    const postures = statuses.map((s) => getCreaturePostureSpec(s).postureName);
    expect(new Set(postures).size).toBe(5);

    const screens = (['vacant', ...statuses] as const).map((s) => getScreenVisualSpec(s).state);
    expect(new Set(screens).size).toBe(6);
  });
});

