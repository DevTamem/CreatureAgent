import { describe, expect, it } from 'vitest';
import { canPetDog, createDogBrain, stepDog } from './dogFsm.js';
import {
  DOG_BED_CONFIG,
  IDLE_PAUSE_MIN_S,
  PET_DURATION_S,
  SIT_ENTER_RADIUS,
  SIT_EXIT_RADIUS
} from './dogTypes.js';
import { findPath } from './dogNavigation.js';

describe('dogFsm', () => {
  it('spawns awake in breakroom during daytime and asleep on DogBed at night', () => {
    const day = createDogBrain({ isSleepTime: false });
    expect(day.state).toBe('IDLE_PAUSE');

    const night = createDogBrain({ isSleepTime: true });
    expect(night.state).toBe('SLEEPING');
    expect(night.x).toBe(DOG_BED_CONFIG.sleepAnchorPosition[0]);
    expect(night.z).toBe(DOG_BED_CONFIG.sleepAnchorPosition[2]);
  });

  it('sits when player approaches, pets on request, and returns to sitting', () => {
    const brain = createDogBrain({ isSleepTime: false });
    brain.state = 'WANDERING';

    stepDog(brain, {
      dt: 0.016,
      isSleepTime: false,
      player: { x: brain.x + SIT_ENTER_RADIUS - 0.5, z: brain.z }
    });
    expect(brain.state).toBe('SITTING');
    expect(canPetDog(brain.state, brain.playerDistance)).toBe(true);

    const petRes = stepDog(brain, {
      dt: 0.016,
      isSleepTime: false,
      player: { x: brain.x + 1.0, z: brain.z },
      petRequested: true
    });
    expect(petRes.petted).toBe(true);
    expect(brain.state).toBe('PETTING');

    stepDog(brain, {
      dt: PET_DURATION_S + 0.1,
      isSleepTime: false,
      player: { x: brain.x + 1.0, z: brain.z }
    });
    expect(brain.state).toBe('SITTING');

    stepDog(brain, {
      dt: 0.016,
      isSleepTime: false,
      player: { x: brain.x + SIT_EXIT_RADIUS + 1, z: brain.z }
    });
    expect(brain.state).toBe('WANDERING');
  });

  it('transitions to GOING_TO_SLEEP at sleep time and wakes up in the morning', () => {
    const brain = createDogBrain({ isSleepTime: false });
    brain.timer = IDLE_PAUSE_MIN_S;

    stepDog(brain, { dt: 0.05, isSleepTime: true, player: null });
    expect(brain.state).toBe('GOING_TO_SLEEP');

    for (let i = 0; i < 400 && brain.state !== 'SLEEPING'; i += 1) {
      stepDog(brain, { dt: 0.1, isSleepTime: true, player: null });
    }
    expect(brain.state).toBe('SLEEPING');

    const poke = stepDog(brain, {
      dt: 0.05,
      isSleepTime: true,
      player: { x: brain.x + 0.8, z: brain.z },
      petRequested: true
    });
    expect(poke.sleepingPoke).toBe(true);
    expect(brain.state).toBe('SLEEPING');

    stepDog(brain, { dt: 0.05, isSleepTime: false, player: null, rng: () => 0.1 });
    expect(brain.state).toBe('WANDERING');
  });

  it('connects main office to breakroom Dog Bed entrance', () => {
    const path = findPath('main_center', DOG_BED_CONFIG.entranceWaypointId);
    expect(path.length).toBeGreaterThan(2);
    expect(path[path.length - 1]?.id).toBe(DOG_BED_CONFIG.entranceWaypointId);
  });
});
