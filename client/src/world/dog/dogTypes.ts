/**
 * Cartoon office puppy pet: FSM state enum, waypoint types, tuning constants, and Dog Bed config.
 * Pure data/logic only (no three.js / React imports) so it is unit-testable in node.
 */

export type DogVec3 = readonly [number, number, number];

export type DogState =
  | 'WANDERING' // Walking along a path to a random room waypoint
  | 'IDLE_PAUSE' // Brief standing pause at a waypoint before picking the next
  | 'SITTING' // Player is nearby; puppy sits and tracks the player with its head
  | 'PETTING' // Player pressed E; ears go down, tongue sticks out, happy wag
  | 'GOING_TO_SLEEP' // Clock is between 00:00 and 07:00; walking to the Dog Bed
  | 'SLEEPING'; // Curled up on the Dog Bed until 07:00

export const DOG_STATES: readonly DogState[] = [
  'WANDERING',
  'IDLE_PAUSE',
  'SITTING',
  'PETTING',
  'GOING_TO_SLEEP',
  'SLEEPING'
];

export interface Waypoint {
  id: string;
  /** e.g. 'main', 'conference', 'workshop', 'breakroom', 'patio'. */
  room: string;
  /** y = floor height (usually 0). */
  position: [number, number, number];
  /** IDs of directly reachable waypoints with clear line-of-sight. */
  neighbors: string[];
  /** true for room spots; false for doorway pass-through nodes. */
  isDestination?: boolean;
}

/* ---------------- Tuning constants ---------------- */

export const WALK_SPEED = 1.35;
export const SLEEP_WALK_SPEED = 1.6;
/** Speed (m/s) of the final step from the Dog Bed entrance onto the cushion. */
export const BED_ENTER_SPEED = 0.95;
export const SIT_ENTER_RADIUS = 2.6;
export const SIT_EXIT_RADIUS = 4.2;
export const PET_RADIUS_BONUS = 0.5;
export const PET_DURATION_S = 2.0;
export const IDLE_PAUSE_MIN_S = 1.8;
export const IDLE_PAUSE_MAX_S = 4.0;
export const WAYPOINT_REACH_DISTANCE = 0.2;
/** Sleep window: 12:00 AM (inclusive) to 7:00 AM (exclusive). */
export const SLEEP_START_HOUR = 0;
export const WAKE_HOUR = 7;

/** `hour` is the normalized 24-hour clock value (0 <= hour < 24). */
export function isSleepTime(hour: number): boolean {
  return hour >= SLEEP_START_HOUR && hour < WAKE_HOUR;
}

/* ---------------- Visual style ---------------- */

export const DOG_PALETTE = {
  fur: '#e8b366',
  ear: '#c68438',
  belly: '#fff3db',
  muzzle: '#fff7e8',
  collar: '#3b82f6',
  collarTag: '#fbbf24',
  nose: '#2b221e',
  tongue: '#ff7b9c',
  heart: '#ff8da1',
  eyes: '#1a1a1a'
} as const;

export const DOG_OUTLINE_COLOR = '#3a332c';
export const DOG_OUTLINE_THICKNESS = 0.025;

/* ---------------- Dog Bed ---------------- */

export const DOG_BED_ENTRANCE_ID = 'dog_bed_entrance';

/**
 * Dog Bed in the south-west corner of the Breakroom (clear of vending machine, coffee bar, and beanbags).
 * Bed local +Z is the open front; `bedRotationY = PI/2` makes it face +X (into the breakroom).
 */
export const DOG_BED_CONFIG = {
  bedPosition: [1.0, 0, 14.0] as [number, number, number],
  bedRotationY: Math.PI / 2,
  entranceWaypointId: DOG_BED_ENTRANCE_ID,
  sleepAnchorPosition: [1.0, 0.08, 14.0] as [number, number, number],
  sleepFacingRotationY: Math.PI / 2
} as const;

/** Square solid footprint (full extents, XZ) used for the player collider and clearance checks. */
export const DOG_BED_FOOTPRINT = { halfX: 0.55, halfZ: 0.55, height: 0.35 } as const;
