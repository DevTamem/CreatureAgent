import { describe, expect, it } from 'vitest';
import {
  canPetCat,
  createCatBrain,
  isSleepTime,
  stepCat,
  type CatBrain,
  type CatStepInput
} from './catFsm.js';
import { findNearestWaypoint } from './catNavigation.js';
import {
  CAT_HOUSE_CONFIG,
  PET_DURATION_S,
  SIT_ENTER_RADIUS,
  SIT_EXIT_RADIUS,
  hourFromTimeOfDay,
  type CatState
} from './catTypes.js';

const rng = () => 0.5;
const FAR = { x: 100, z: 100 };

function brainIn(state: CatState, overrides: Partial<CatBrain> = {}): CatBrain {
  const b = createCatBrain({ isSleepTime: false, rng });
  b.state = state;
  return Object.assign(b, overrides);
}

function playerAt(brain: CatBrain, distance: number): { x: number; z: number } {
  return { x: brain.x + distance, z: brain.z };
}

function step(brain: CatBrain, input: Partial<CatStepInput> = {}): void {
  stepCat(brain, { dt: 1 / 30, isSleepTime: false, player: FAR, rng, ...input });
}

function run(brain: CatBrain, seconds: number, input: Partial<CatStepInput> = {}): void {
  const n = Math.round(seconds * 30);
  for (let i = 0; i < n; i += 1) step(brain, input);
}

describe('isSleepTime', () => {
  it('is true for 0 <= hour < 7 and false otherwise', () => {
    for (const h of [0, 3.5, 6.99]) expect(isSleepTime(h)).toBe(true);
    for (const h of [7, 12, 23.99]) expect(isSleepTime(h)).toBe(false);
  });

  it('maps the office normalized timeOfDay (0 = midnight) to hours', () => {
    expect(hourFromTimeOfDay(0)).toBe(0);
    expect(hourFromTimeOfDay(0.5)).toBe(12);
    expect(isSleepTime(hourFromTimeOfDay(7 / 24 - 1e-6))).toBe(true);
    expect(isSleepTime(hourFromTimeOfDay(7 / 24 + 1e-6))).toBe(false);
  });
});

describe('sleep schedule override', () => {
  it.each(['WANDERING', 'IDLE_PAUSE', 'SITTING', 'PETTING'] as CatState[])(
    'transitions %s -> GOING_TO_SLEEP as soon as sleep time starts',
    (state) => {
      const brain = brainIn(state);
      brain.timer = 1;
      step(brain, { isSleepTime: true, player: playerAt(brain, 1) });
      expect(brain.state).toBe('GOING_TO_SLEEP');
      expect(brain.path.length).toBeGreaterThan(0);
      expect(brain.path[brain.path.length - 1]!.id).toBe(CAT_HOUSE_CONFIG.entranceWaypointId);
    }
  );

  it('walks to the entrance, enters the house and sleeps at the anchor facing the configured angle', () => {
    const brain = brainIn('WANDERING');
    let reachedEntrance = false;
    for (let i = 0; i < 30 * 120 && brain.state !== 'SLEEPING'; i += 1) {
      step(brain, { isSleepTime: true });
      if (brain.sleepPhase === 'entering') reachedEntrance = true;
    }
    expect(reachedEntrance).toBe(true);
    expect(brain.state).toBe('SLEEPING');
    expect(brain.x).toBeCloseTo(CAT_HOUSE_CONFIG.sleepAnchorPosition[0], 5);
    expect(brain.z).toBeCloseTo(CAT_HOUSE_CONFIG.sleepAnchorPosition[2], 5);
    expect(brain.rotationY).toBeCloseTo(CAT_HOUSE_CONFIG.sleepFacingRotationY, 5);
    run(brain, 1, { isSleepTime: true });
    expect(brain.y).toBeCloseTo(CAT_HOUSE_CONFIG.sleepAnchorPosition[1], 3);
  });

  it('wakes at 07:00, steps out via the entrance waypoint and resumes wandering', () => {
    const brain = createCatBrain({ isSleepTime: true, rng });
    expect(brain.state).toBe('SLEEPING');
    step(brain, { isSleepTime: false });
    expect(brain.state).toBe('WANDERING');
    expect(brain.path[0]!.id).toBe(CAT_HOUSE_CONFIG.entranceWaypointId);
    run(brain, 3);
    expect(Math.hypot(brain.x - CAT_HOUSE_CONFIG.sleepAnchorPosition[0], brain.z - CAT_HOUSE_CONFIG.sleepAnchorPosition[2])).toBeGreaterThan(1);
  });

  it('abandons the trip to bed if the clock leaves the sleep window before arrival', () => {
    const brain = brainIn('WANDERING');
    step(brain, { isSleepTime: true });
    expect(brain.state).toBe('GOING_TO_SLEEP');
    step(brain, { isSleepTime: false });
    expect(['WANDERING', 'IDLE_PAUSE']).toContain(brain.state);
  });

  it('midnight load edge case: spawns directly asleep at the sleep anchor', () => {
    const brain = createCatBrain({ isSleepTime: true, rng });
    expect(brain.state).toBe('SLEEPING');
    expect([brain.x, brain.y, brain.z]).toEqual([...CAT_HOUSE_CONFIG.sleepAnchorPosition]);
    expect(brain.rotationY).toBe(CAT_HOUSE_CONFIG.sleepFacingRotationY);
  });

  it('spawns awake near the main office when loaded during the day', () => {
    const brain = createCatBrain({ isSleepTime: false, rng });
    expect(brain.state).toBe('IDLE_PAUSE');
    expect(findNearestWaypoint(brain.x, brain.z).room).toBe('main');
  });
});

describe('proximity hysteresis', () => {
  it.each(['WANDERING', 'IDLE_PAUSE'] as CatState[])(
    'sits from %s when the player is within SIT_ENTER_RADIUS',
    (state) => {
      const brain = brainIn(state);
      brain.timer = 3;
      step(brain, { player: playerAt(brain, SIT_ENTER_RADIUS) });
      expect(brain.state).toBe('SITTING');
      expect(brain.moveSpeed).toBe(0);
    }
  );

  it('does not sit just outside SIT_ENTER_RADIUS', () => {
    const brain = brainIn('IDLE_PAUSE');
    brain.timer = 3;
    step(brain, { player: playerAt(brain, SIT_ENTER_RADIUS + 0.05) });
    expect(brain.state).toBe('IDLE_PAUSE');
  });

  it('stays seated between the enter and exit radii and resumes at SIT_EXIT_RADIUS', () => {
    const brain = brainIn('SITTING');
    for (const d of [2.7, 3.0, 3.5, 4.0, 4.19, 2.7]) {
      step(brain, { player: playerAt(brain, d) });
      expect(brain.state).toBe('SITTING');
    }
    step(brain, { player: playerAt(brain, SIT_EXIT_RADIUS) });
    expect(brain.state).toBe('WANDERING');
  });

  it('keeps and resumes the in-progress path after sitting down mid-walk', () => {
    const brain = brainIn('IDLE_PAUSE');
    brain.timer = 0;
    step(brain); // picks a destination
    expect(brain.state).toBe('WANDERING');
    const path = brain.path;
    step(brain, { player: playerAt(brain, 1) });
    expect(brain.state).toBe('SITTING');
    step(brain, { player: FAR });
    expect(brain.state).toBe('WANDERING');
    expect(brain.path).toBe(path);
  });

  it('turns to face the player while sitting', () => {
    const brain = brainIn('SITTING');
    brain.rotationY = 0;
    run(brain, 2, { player: { x: brain.x + 2, z: brain.z } });
    expect(brain.rotationY).toBeCloseTo(Math.PI / 2, 1);
  });
});

describe('petting', () => {
  it('canPetCat only when SITTING within SIT_ENTER_RADIUS + 0.5', () => {
    expect(canPetCat('SITTING', 3.1)).toBe(true);
    expect(canPetCat('SITTING', 3.11)).toBe(false);
    for (const s of ['WANDERING', 'IDLE_PAUSE', 'PETTING', 'GOING_TO_SLEEP', 'SLEEPING'] as CatState[]) {
      expect(canPetCat(s, 1)).toBe(false);
    }
  });

  it('E while SITTING enters PETTING for ~1.8s then returns to SITTING', () => {
    const brain = brainIn('SITTING');
    const result = stepCat(brain, { dt: 1 / 30, isSleepTime: false, player: playerAt(brain, 2), petRequested: true, rng });
    expect(result.petted).toBe(true);
    expect(brain.state).toBe('PETTING');
    expect(brain.timer).toBeCloseTo(PET_DURATION_S, 5);
    run(brain, PET_DURATION_S - 0.3, { player: playerAt(brain, 2) });
    expect(brain.state).toBe('PETTING');
    run(brain, 0.5, { player: playerAt(brain, 2) });
    expect(brain.state).toBe('SITTING');
  });

  it('returns to WANDERING after petting if the player walked away', () => {
    const brain = brainIn('SITTING');
    step(brain, { player: playerAt(brain, 2), petRequested: true });
    expect(brain.state).toBe('PETTING');
    run(brain, PET_DURATION_S + 0.2, { player: FAR });
    expect(brain.state).toBe('WANDERING');
  });

  it('ignores E while WANDERING / IDLE_PAUSE', () => {
    for (const state of ['WANDERING', 'IDLE_PAUSE'] as CatState[]) {
      const brain = brainIn(state);
      brain.timer = 3;
      brain.path = [];
      const result = stepCat(brain, { dt: 1 / 30, isSleepTime: false, player: FAR, petRequested: true, rng });
      expect(result.petted).toBe(false);
      expect(brain.state).not.toBe('PETTING');
    }
  });

  it('does not pet when the player is beyond range even if seated', () => {
    const brain = brainIn('SITTING');
    step(brain, { player: playerAt(brain, 3.6), petRequested: true });
    expect(brain.state).toBe('SITTING');
  });

  it('never wakes a sleeping cat (approach or E); E only reports a sleeping poke', () => {
    const brain = createCatBrain({ isSleepTime: true, rng });
    run(brain, 1, { isSleepTime: true, player: playerAt(brain, 0.5) });
    expect(brain.state).toBe('SLEEPING');
    const result = stepCat(brain, { dt: 1 / 30, isSleepTime: true, player: playerAt(brain, 1), petRequested: true, rng });
    expect(result.sleepingPoke).toBe(true);
    expect(result.petted).toBe(false);
    expect(brain.state).toBe('SLEEPING');
  });
});

describe('wandering loop', () => {
  it('walks to a destination then pauses 2.0-4.5s before choosing the next one', () => {
    const brain = brainIn('IDLE_PAUSE');
    brain.timer = 0;
    step(brain);
    expect(brain.state).toBe('WANDERING');
    const targetId = brain.path[brain.path.length - 1]!.id;
    let guard = 0;
    while (brain.state === 'WANDERING' && guard++ < 30 * 200) step(brain);
    expect(brain.state).toBe('IDLE_PAUSE');
    expect(brain.timer).toBeGreaterThanOrEqual(2.0);
    expect(brain.timer).toBeLessThanOrEqual(4.5);
    const last = brain.path[brain.path.length - 1]!;
    expect(last.id).toBe(targetId);
    expect(Math.hypot(brain.x - last.position[0], brain.z - last.position[2])).toBeLessThan(0.21);
    run(brain, 4.6);
    expect(brain.state).toBe('WANDERING');
    expect(brain.path[brain.path.length - 1]!.id).not.toBe(targetId);
  });

  it('moves at WALK_SPEED while wandering', () => {
    const brain = brainIn('IDLE_PAUSE');
    brain.timer = 0;
    step(brain);
    run(brain, 0.5);
    expect(brain.moveSpeed).toBeCloseTo(1.2, 5);
  });
});
