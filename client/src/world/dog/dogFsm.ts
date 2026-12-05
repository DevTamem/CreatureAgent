/**
 * Pure puppy finite-state machine. `stepDog` mutates a `DogBrain` in place (zero allocation per
 * frame in the hot path) and is driven by the `DogPet` controller from `useFrame`.
 *
 * Transition priority: (1) sleep schedule, (2) player proximity, (3) petting, (4) wandering.
 */
import {
  BED_ENTER_SPEED,
  DOG_BED_CONFIG,
  IDLE_PAUSE_MAX_S,
  IDLE_PAUSE_MIN_S,
  PET_DURATION_S,
  PET_RADIUS_BONUS,
  SIT_ENTER_RADIUS,
  SIT_EXIT_RADIUS,
  SLEEP_WALK_SPEED,
  WALK_SPEED,
  WAYPOINT_REACH_DISTANCE,
  isSleepTime,
  type DogState,
  type Waypoint
} from './dogTypes.js';
import { findNearestWaypoint, findPath, getWaypoint, pickRandomDestination } from './dogNavigation.js';

export { isSleepTime };

export type SleepPhase = 'walking' | 'entering' | null;

export interface DogBrain {
  state: DogState;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  path: Waypoint[];
  pathIndex: number;
  /** Seconds remaining in `IDLE_PAUSE` / `PETTING`. */
  timer: number;
  /** Current horizontal speed (m/s); 0 when standing still. */
  moveSpeed: number;
  sleepPhase: SleepPhase;
  /** XZ distance to the player on the last step (Infinity when unknown). */
  playerDistance: number;
}

export interface DogStepInput {
  dt: number;
  isSleepTime: boolean;
  player: { x: number; z: number } | null;
  /** True for one step when the player pressed `E`. */
  petRequested?: boolean;
  rng?: () => number;
}

export interface DogStepResult {
  /** Petting started on this step. */
  petted: boolean;
  /** `E` was pressed while the puppy was sleeping (puppy stays asleep). */
  sleepingPoke: boolean;
}

const RESULT: DogStepResult = { petted: false, sleepingPoke: false };

export function createDogBrain(options: { isSleepTime: boolean; rng?: () => number }): DogBrain {
  const { sleepAnchorPosition, sleepFacingRotationY } = DOG_BED_CONFIG;
  if (options.isSleepTime) {
    return {
      state: 'SLEEPING',
      x: sleepAnchorPosition[0],
      y: sleepAnchorPosition[1],
      z: sleepAnchorPosition[2],
      rotationY: sleepFacingRotationY,
      path: [],
      pathIndex: 0,
      timer: 0,
      moveSpeed: 0,
      sleepPhase: null,
      playerDistance: Infinity
    };
  }
  const spawn = getWaypoint('break_center')!;
  return {
    state: 'IDLE_PAUSE',
    x: spawn.position[0],
    y: 0,
    z: spawn.position[2],
    rotationY: 0,
    path: [],
    pathIndex: 0,
    timer: IDLE_PAUSE_MIN_S,
    moveSpeed: 0,
    sleepPhase: null,
    playerDistance: Infinity
  };
}

/** Petting is only allowed while sitting and within `SIT_ENTER_RADIUS + 0.5` of the player. */
export function canPetDog(state: DogState, playerDistance: number): boolean {
  return state === 'SITTING' && playerDistance <= SIT_ENTER_RADIUS + PET_RADIUS_BONUS;
}

function angleDiff(target: number, current: number): number {
  const d = target - current;
  return Math.atan2(Math.sin(d), Math.cos(d));
}

function turnToward(brain: DogBrain, targetY: number, dt: number, rate = 8): void {
  brain.rotationY += angleDiff(targetY, brain.rotationY) * Math.min(1, dt * rate);
}

function followPath(brain: DogBrain, speed: number, dt: number): boolean {
  for (let guard = 0; guard < 64; guard += 1) {
    const target = brain.path[brain.pathIndex];
    if (!target) {
      brain.moveSpeed = 0;
      return true;
    }
    const dx = target.position[0] - brain.x;
    const dz = target.position[2] - brain.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= WAYPOINT_REACH_DISTANCE) {
      brain.x = target.position[0];
      brain.z = target.position[2];
      brain.pathIndex += 1;
      if (brain.pathIndex >= brain.path.length) {
        brain.moveSpeed = 0;
        return true;
      }
      continue;
    }
    const step = Math.min(dist, speed * dt);
    brain.x += (dx / dist) * step;
    brain.z += (dz / dist) * step;
    brain.moveSpeed = speed;
    turnToward(brain, Math.atan2(dx, dz), dt, 10);
    return false;
  }
  return false;
}

function startSleepWalk(brain: DogBrain): void {
  const nearest = findNearestWaypoint(brain.x, brain.z);
  const path = findPath(nearest.id, DOG_BED_CONFIG.entranceWaypointId);
  brain.state = 'GOING_TO_SLEEP';
  brain.sleepPhase = 'walking';
  brain.path = path;
  brain.pathIndex = 0;
  brain.timer = 0;
  if (path.length === 0) {
    brain.sleepPhase = 'entering';
  }
}

function startWander(brain: DogBrain, rng: () => number): void {
  const nearest = findNearestWaypoint(brain.x, brain.z);
  const target = pickRandomDestination(nearest.room, rng);
  let path = findPath(nearest.id, target.id);
  if (path.length === 0) {
    path = [nearest];
  }
  brain.state = 'WANDERING';
  brain.path = path;
  brain.pathIndex = 0;
  brain.timer = 0;
  brain.sleepPhase = null;
}

function enterIdlePause(brain: DogBrain, rng: () => number): void {
  brain.state = 'IDLE_PAUSE';
  brain.moveSpeed = 0;
  brain.path = [];
  brain.pathIndex = 0;
  brain.timer = IDLE_PAUSE_MIN_S + rng() * (IDLE_PAUSE_MAX_S - IDLE_PAUSE_MIN_S);
}

function wakeUp(brain: DogBrain, rng: () => number): void {
  const entrance = getWaypoint(DOG_BED_CONFIG.entranceWaypointId)!;
  brain.x = entrance.position[0];
  brain.y = 0;
  brain.z = entrance.position[2];
  brain.sleepPhase = null;
  brain.moveSpeed = 0;
  startWander(brain, rng);
}

function moveTowardBed(brain: DogBrain, dt: number): boolean {
  const [ax, ay, az] = DOG_BED_CONFIG.sleepAnchorPosition;
  const dx = ax - brain.x;
  const dz = az - brain.z;
  const dist = Math.hypot(dx, dz);
  if (dist <= 0.05) {
    brain.x = ax;
    brain.y = ay;
    brain.z = az;
    brain.rotationY = DOG_BED_CONFIG.sleepFacingRotationY;
    brain.moveSpeed = 0;
    return true;
  }
  const step = Math.min(dist, BED_ENTER_SPEED * dt);
  brain.x += (dx / dist) * step;
  brain.z += (dz / dist) * step;
  brain.y += (ay - brain.y) * Math.min(1, dt * 6);
  brain.moveSpeed = BED_ENTER_SPEED;
  turnToward(brain, Math.atan2(dx, dz), dt, 10);
  return false;
}

export function stepDog(brain: DogBrain, input: DogStepInput): DogStepResult {
  RESULT.petted = false;
  RESULT.sleepingPoke = false;
  const dt = Math.max(0, input.dt);
  const rng = input.rng ?? Math.random;
  const player = input.player;
  const dist = player ? Math.hypot(player.x - brain.x, player.z - brain.z) : Infinity;
  brain.playerDistance = dist;

  // 1. Sleep schedule highest priority.
  if (input.isSleepTime) {
    if (brain.state === 'SLEEPING') {
      brain.moveSpeed = 0;
      if (input.petRequested && dist <= SIT_ENTER_RADIUS + PET_RADIUS_BONUS) {
        RESULT.sleepingPoke = true;
      }
      return RESULT;
    }
    if (brain.state !== 'GOING_TO_SLEEP') {
      startSleepWalk(brain);
    }
  } else if (brain.state === 'SLEEPING' || brain.state === 'GOING_TO_SLEEP') {
    wakeUp(brain, rng);
    return RESULT;
  }

  switch (brain.state) {
    case 'GOING_TO_SLEEP': {
      if (brain.sleepPhase === 'walking') {
        if (followPath(brain, SLEEP_WALK_SPEED, dt)) {
          brain.sleepPhase = 'entering';
        }
      } else if (moveTowardBed(brain, dt)) {
        brain.state = 'SLEEPING';
        brain.sleepPhase = null;
      }
      return RESULT;
    }
    case 'PETTING': {
      brain.moveSpeed = 0;
      if (player) turnToward(brain, Math.atan2(player.x - brain.x, player.z - brain.z), dt, 10);
      brain.timer -= dt;
      if (brain.timer <= 0) {
        if (dist <= SIT_EXIT_RADIUS) {
          brain.state = 'SITTING';
          brain.timer = 0;
        } else {
          startWander(brain, rng);
        }
      }
      return RESULT;
    }
    case 'SITTING': {
      brain.moveSpeed = 0;
      if (player) turnToward(brain, Math.atan2(player.x - brain.x, player.z - brain.z), dt, 8);
      if (input.petRequested && canPetDog('SITTING', dist)) {
        brain.state = 'PETTING';
        brain.timer = PET_DURATION_S;
        RESULT.petted = true;
        return RESULT;
      }
      if (dist > SIT_EXIT_RADIUS) {
        startWander(brain, rng);
      }
      return RESULT;
    }
    case 'WANDERING': {
      if (dist <= SIT_ENTER_RADIUS) {
        brain.state = 'SITTING';
        brain.moveSpeed = 0;
        return RESULT;
      }
      if (followPath(brain, WALK_SPEED, dt)) {
        enterIdlePause(brain, rng);
      }
      return RESULT;
    }
    case 'IDLE_PAUSE': {
      brain.moveSpeed = 0;
      if (dist <= SIT_ENTER_RADIUS) {
        brain.state = 'SITTING';
        brain.timer = 0;
        return RESULT;
      }
      brain.timer -= dt;
      if (brain.timer <= 0) {
        startWander(brain, rng);
      }
      return RESULT;
    }
  }
}
