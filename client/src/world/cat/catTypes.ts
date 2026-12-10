/**
 * Cartoon office cat pet: FSM state enum, waypoint types, tuning constants, and Cat House config.
 * Pure data/logic only (no three.js / React imports) so it is unit-testable in node.
 */

export type CatVec3 = readonly [number, number, number];

export type CatState =
  | 'WANDERING' // Walking along a path to a random room waypoint
  | 'IDLE_PAUSE' // Brief standing pause at a waypoint before picking the next
  | 'SITTING' // Player is nearby; cat sits and tracks the player with its head
  | 'PETTING' // Player pressed E; plays a happy reaction
  | 'GOING_TO_SLEEP' // Clock is between 00:00 and 07:00; walking to the Cat House
  | 'SLEEPING'; // Curled up inside the Cat House until 07:00

export const CAT_STATES: readonly CatState[] = [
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

export const WALK_SPEED = 1.2;
export const SLEEP_WALK_SPEED = 1.5;
/** Speed (m/s) of the final step from the Cat House entrance onto the cushion. */
export const HOUSE_ENTER_SPEED = 0.9;
export const SIT_ENTER_RADIUS = 2.6;
export const SIT_EXIT_RADIUS = 4.2;
export const PET_RADIUS_BONUS = 0.5;
export const PET_DURATION_S = 1.8;
export const IDLE_PAUSE_MIN_S = 2.0;
export const IDLE_PAUSE_MAX_S = 4.5;
export const WAYPOINT_REACH_DISTANCE = 0.2;
/** Sleep window: 12:00 AM (inclusive) to 7:00 AM (exclusive). */
export const SLEEP_START_HOUR = 0;
export const WAKE_HOUR = 7;

/** `hour` is the normalized 24-hour clock value (0 <= hour < 24). */
export function isSleepTime(hour: number): boolean {
  return hour >= SLEEP_START_HOUR && hour < WAKE_HOUR;
}

/** Converts the office's normalized `timeOfDay` (0..1, 0 = midnight) into a 24h hour value. */
export function hourFromTimeOfDay(timeOfDay: number): number {
  if (!Number.isFinite(timeOfDay)) return 12;
  const wrapped = ((timeOfDay % 1) + 1) % 1;
  return wrapped * 24;
}

/* ---------------- Visual style ---------------- */

export const CAT_PALETTE = {
  fur: '#f2c894',
  accent: '#d98c4a',
  muzzle: '#fff6e8',
  collar: '#e83b5b',
  nose: '#ff8da1',
  heart: '#ff8da1',
  eyes: '#1a1a1a'
} as const;

export const CAT_OUTLINE_COLOR = '#3a332c';
export const CAT_OUTLINE_THICKNESS = 0.025;

/* ---------------- Cat House ---------------- */

export const CAT_HOUSE_ENTRANCE_ID = 'cat_house_entrance';

/**
 * Cat House in the south-west corner of the main office (away from doorways and desks).
 * House local +Z is the open front; `houseRotationY = PI/2` makes it face +X (into the office).
 */
export const CAT_HOUSE_CONFIG = {
  housePosition: [-5.9, 0, 5.2] as [number, number, number],
  houseRotationY: Math.PI / 2,
  entranceWaypointId: CAT_HOUSE_ENTRANCE_ID,
  sleepAnchorPosition: [-5.9, 0.08, 5.2] as [number, number, number],
  sleepFacingRotationY: Math.PI / 2
} as const;

/** Square solid footprint (full extents, XZ) used for the player collider and clearance checks. */
export const CAT_HOUSE_FOOTPRINT = { halfX: 0.55, halfZ: 0.55, height: 1.0 } as const;
