/**
 * Pure cat finite-state machine. `stepCat` mutates a `CatBrain` in place (zero allocation per
 * frame in the hot path) and is driven by the `CatPet` controller from `useFrame`.
 *
 * Transition priority: (1) sleep schedule, (2) player proximity, (3) petting, (4) wandering.
 */
import {
  CAT_HOUSE_CONFIG,
  HOUSE_ENTER_SPEED,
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
  type CatState,
  type Waypoint
} from './catTypes.js';
import { findNearestWaypoint, findPath, getWaypoint, pickRandomDestination } from './catNavigation.js';

export { isSleepTime };

export type SleepPhase = 'walking' | 'entering' | null;

export interface CatBrain {
  state: CatState;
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

export interface CatStepInput {
  dt: number;
  isSleepTime: boolean;
  player: { x: number; z: number } | null;
  /** True for one step when the player pressed `E`. */
  petRequested?: boolean;
  rng?: () => number;
}

export interface CatStepResult {
  /** Petting started on this step. */
  petted: boolean;
  /** `E` was pressed while the cat was sleeping (cat stays asleep). */
  sleepingPoke: boolean;
}

const RESULT: CatStepResult = { petted: false, sleepingPoke: false };

export function createCatBrain(options: { isSleepTime: boolean; rng?: () => number }): CatBrain {
  const { sleepAnchorPosition, sleepFacingRotationY } = CAT_HOUSE_CONFIG;
  if (options.isSleepTime) {
    // Midnight load edge case: spawn already curled up inside the Cat House.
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
  const spawn = getWaypoint('main_west')!;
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
export function canPetCat(state: CatState, playerDistance: number): boolean {
  return state === 'SITTING' && playerDistance <= SIT_ENTER_RADIUS + PET_RADIUS_BONUS;
}

function angleDiff(target: number, current: number): number {
  const d = target - current;
  return Math.atan2(Math.sin(d), Math.cos(d));
}

function turnToward(brain: CatBrain, targetY: number, dt: number, rate = 8): void {
  brain.rotationY += angleDiff(targetY, brain.rotationY) * Math.min(1, dt * rate);
}

function followPath(brain: CatBrain, speed: number, dt: number): boolean {
  for (let guard = 0; guard < 64; guard += 1) {
    const target = brain.path[brain.pathIndex];
    if (!target) {
      brain.moveSpeed = 0;
      return true;
    }
    const dx = target.position[0] - brain.x;
    const dz = target.position[2] - brain.z;
    const dist = Math.hypot(dx, dz);
    if (dist < WAYPOINT_REACH_DISTANCE) {
      brain.pathIndex += 1;
      continue;
    }
    const step = Math.min(speed * dt, dist);
    brain.x += (dx / dist) * step;
    brain.z += (dz / dist) * step;
    brain.moveSpeed = speed;
    turnToward(brain, Math.atan2(dx, dz), dt);
    if (Math.hypot(target.position[0] - brain.x, target.position[2] - brain.z) < WAYPOINT_REACH_DISTANCE) {
      brain.pathIndex += 1;
    }
    return brain.pathIndex >= brain.path.length;
  }
  return true;
}

function enterIdlePause(brain: CatBrain, rng: () => number): void {
  brain.state = 'IDLE_PAUSE';
  brain.moveSpeed = 0;
  brain.timer = IDLE_PAUSE_MIN_S + rng() * (IDLE_PAUSE_MAX_S - IDLE_PAUSE_MIN_S);
}

function pickNewDestination(brain: CatBrain, rng: () => number): void {
  const nearest = findNearestWaypoint(brain.x, brain.z);
  const dest = pickRandomDestination(nearest.id, rng);
  const path = dest ? findPath(nearest.id, dest.id) : [];
  if (path.length === 0) {
    enterIdlePause(brain, rng);
    return;
  }
  brain.path = path;
  brain.pathIndex = 0;
  brain.state = 'WANDERING';
  brain.sleepPhase = null;
}

function resumeRoaming(brain: CatBrain, rng: () => number): void {
  if (brain.pathIndex < brain.path.length) {
    brain.state = 'WANDERING';
  } else {
    pickNewDestination(brain, rng);
  }
}

function beginGoingToSleep(brain: CatBrain): void {
  const nearest = findNearestWaypoint(brain.x, brain.z);
  brain.path = findPath(nearest.id, CAT_HOUSE_CONFIG.entranceWaypointId);
  brain.pathIndex = 0;
  brain.state = 'GOING_TO_SLEEP';
  brain.sleepPhase = brain.path.length > 0 ? 'walking' : 'entering';
  brain.timer = 0;
}

function wakeUp(brain: CatBrain, rng: () => number): void {
  // Step out of the house to the entrance waypoint, then roam to a random destination.
  const entranceId = CAT_HOUSE_CONFIG.entranceWaypointId;
  const dest = pickRandomDestination(entranceId, rng);
  const path = dest ? findPath(entranceId, dest.id) : [];
  brain.state = 'WANDERING';
  brain.sleepPhase = null;
  brain.timer = 0;
  if (path.length > 0) {
    brain.path = path;
    brain.pathIndex = 0;
  } else {
    brain.path = [];
    brain.pathIndex = 0;
    enterIdlePause(brain, rng);
  }
}

function dampY(brain: CatBrain, targetY: number, dt: number): void {
  brain.y += (targetY - brain.y) * Math.min(1, dt * 6);
  if (Math.abs(targetY - brain.y) < 1e-4) brain.y = targetY;
}

export function stepCat(brain: CatBrain, input: CatStepInput): CatStepResult {
  RESULT.petted = false;
  RESULT.sleepingPoke = false;
  const dt = Math.max(0, Number.isFinite(input.dt) ? input.dt : 0);
  const rng = input.rng ?? Math.random;
  const { sleepAnchorPosition, sleepFacingRotationY } = CAT_HOUSE_CONFIG;
  const dist = input.player
    ? Math.hypot(input.player.x - brain.x, input.player.z - brain.z)
    : Infinity;
  brain.playerDistance = dist;

  /* 1. Sleep schedule override (highest priority). */
  if (input.isSleepTime) {
    if (brain.state !== 'GOING_TO_SLEEP' && brain.state !== 'SLEEPING') {
      beginGoingToSleep(brain);
    }
  } else if (brain.state === 'GOING_TO_SLEEP') {
    pickNewDestination(brain, rng);
  } else if (brain.state === 'SLEEPING') {
    wakeUp(brain, rng);
  }

  let targetY = 0;

  if (brain.state === 'GOING_TO_SLEEP') {
    if (brain.sleepPhase === 'walking') {
      if (followPath(brain, SLEEP_WALK_SPEED, dt)) brain.sleepPhase = 'entering';
    }
    if (brain.sleepPhase === 'entering') {
      const dx = sleepAnchorPosition[0] - brain.x;
      const dz = sleepAnchorPosition[2] - brain.z;
      const d = Math.hypot(dx, dz);
      const step = HOUSE_ENTER_SPEED * dt;
      if (d <= Math.max(step, 0.03)) {
        brain.x = sleepAnchorPosition[0];
        brain.z = sleepAnchorPosition[2];
        brain.rotationY = sleepFacingRotationY;
        brain.state = 'SLEEPING';
        brain.sleepPhase = null;
        brain.moveSpeed = 0;
        brain.path = [];
        brain.pathIndex = 0;
      } else {
        brain.x += (dx / d) * step;
        brain.z += (dz / d) * step;
        brain.moveSpeed = HOUSE_ENTER_SPEED;
        turnToward(brain, Math.atan2(dx, dz), dt);
        targetY = sleepAnchorPosition[1] * (1 - Math.min(1, d / 0.9));
      }
    }
    if (brain.state === 'SLEEPING') targetY = sleepAnchorPosition[1];
  } else if (brain.state === 'SLEEPING') {
    brain.moveSpeed = 0;
    brain.x = sleepAnchorPosition[0];
    brain.z = sleepAnchorPosition[2];
    brain.rotationY = sleepFacingRotationY;
    targetY = sleepAnchorPosition[1];
    if (input.petRequested && dist <= SIT_ENTER_RADIUS + PET_RADIUS_BONUS) {
      RESULT.sleepingPoke = true; // the cat does not wake up
    }
  } else {
    /* 2. Player proximity (awake states only), with hysteresis. */
    if ((brain.state === 'WANDERING' || brain.state === 'IDLE_PAUSE') && dist <= SIT_ENTER_RADIUS) {
      brain.state = 'SITTING';
      brain.moveSpeed = 0;
    } else if (brain.state === 'SITTING' && dist >= SIT_EXIT_RADIUS) {
      resumeRoaming(brain, rng);
    }

    /* 3. Petting. */
    if (brain.state === 'SITTING') {
      if (input.player) {
        turnToward(brain, Math.atan2(input.player.x - brain.x, input.player.z - brain.z), dt, 6);
      }
      brain.moveSpeed = 0;
      if (input.petRequested && canPetCat(brain.state, dist)) {
        brain.state = 'PETTING';
        brain.timer = PET_DURATION_S;
        RESULT.petted = true;
      }
    } else if (brain.state === 'PETTING') {
      brain.moveSpeed = 0;
      brain.timer -= dt;
      if (input.player) {
        turnToward(brain, Math.atan2(input.player.x - brain.x, input.player.z - brain.z), dt, 6);
      }
      if (brain.timer <= 0) {
        brain.timer = 0;
        if (dist < SIT_EXIT_RADIUS) brain.state = 'SITTING';
        else resumeRoaming(brain, rng);
      }
    }

    /* 4. Wandering loop. */
    if (brain.state === 'WANDERING') {
      if (followPath(brain, WALK_SPEED, dt)) enterIdlePause(brain, rng);
    } else if (brain.state === 'IDLE_PAUSE') {
      brain.moveSpeed = 0;
      brain.timer -= dt;
      if (brain.timer <= 0) pickNewDestination(brain, rng);
    }
  }

  dampY(brain, targetY, dt);
  return RESULT;
}
