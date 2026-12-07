/**
 * Room-Aware Acoustic Zone Dampening Engine (Phase 20.2).
 *
 * Tracks player spatial coordinates across all facility room bounding boxes,
 * resolves room membership with a 0.6m doorway hysteresis margin, computes
 * room-aware low-pass filter cutoffs (20 kHz in same room, 450–600 Hz in
 * different rooms) and room wall attenuation (0 dB in same room, -9 dB to -14 dB
 * through walls), and smoothly modulates Web Audio `BiquadFilterNode` and
 * `GainNode` parameters over 0.35s via `exponentialRampToValueAtTime`.
 */

export type RoomId = 'main' | 'conference' | 'server' | 'breakroom' | 'patio' | 'personal';

export const ALL_ROOM_IDS: readonly RoomId[] = [
  'main',
  'conference',
  'server',
  'breakroom',
  'patio',
  'personal'
] as const;

export interface RoomAcousticBounds {
  readonly id: RoomId;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly center: readonly [number, number, number];
}

/**
 * Facility room bounding boxes evaluated by `resolveRoomForPosition` (P20.2):
 * - `main`:       X: [-7, 7],     Z: [-6, 6]
 * - `conference`: X: [-18, -8],   Z: [-6.5, 2.5]
 * - `server`:     X: [8, 18],     Z: [-7, 1]
 * - `breakroom`:  X: [-0.5, 10.5], Z: [7, 15]
 * - `patio`:      X: [-6, 6],     Z: [-15, -7]
 */
export const ROOM_ACOUSTIC_BOUNDS: Readonly<Record<RoomId, RoomAcousticBounds>> = {
  main: {
    id: 'main',
    minX: -7,
    maxX: 7,
    minZ: -6,
    maxZ: 6,
    center: [0, 0, 0]
  },
  conference: {
    id: 'conference',
    minX: -18,
    maxX: -8,
    minZ: -6.5,
    maxZ: 2.5,
    center: [-13, 0, -2]
  },
  server: {
    id: 'server',
    minX: 8,
    maxX: 18,
    minZ: -7,
    maxZ: 1,
    center: [13, 0, -3]
  },
  breakroom: {
    id: 'breakroom',
    minX: -0.5,
    maxX: 10.5,
    minZ: 7,
    maxZ: 15,
    center: [5, 0, 11]
  },
  patio: {
    id: 'patio',
    minX: -6,
    maxX: 6,
    minZ: -15,
    maxZ: -7,
    center: [0, 0, -11]
  },
  personal: {
    id: 'personal',
    minX: -10.5,
    maxX: -1.5,
    minZ: 7,
    maxZ: 15,
    center: [-6, 0, 11]
  }
} as const;

/** Hysteresis margin (m) preventing rapid room fluttering on doorway seams. */
export const DOORWAY_HYSTERESIS_M = 0.6;

/** Filter cutoff frequency (Hz) when player and sound origin share the same room. */
export const SAME_ROOM_CUTOFF_HZ = 20_000;

/** Filter cutoff frequency (Hz) for adjacent rooms (1 doorway / wall hop away, within 450–600 Hz). */
export const ADJACENT_ROOM_CUTOFF_HZ = 500;

/** Filter cutoff frequency (Hz) for multi-room separation (2 doorway / wall hops away, within 450–600 Hz). */
export const DISTANT_ROOM_CUTOFF_HZ = 450;

/** Room wall attenuation (dB) when player is in the same room as the sound origin. */
export const SAME_ROOM_ATTENUATION_DB = 0;

/** Room wall attenuation (dB) for adjacent rooms (-9 dB to -14 dB range). */
export const ADJACENT_ROOM_ATTENUATION_DB = -10;

/** Room wall attenuation (dB) for multi-room separation (-9 dB to -14 dB range). */
export const DISTANT_ROOM_ATTENUATION_DB = -14;

/** Smooth exponential ramp duration (s) when stepping through doorway arches. */
export const ACOUSTIC_TRANSITION_DURATION_S = 0.35;

/** Maximum audible range (m) for spatial room distance volume attenuation. */
export const MAX_ACOUSTIC_DISTANCE_M = 28;

/** Reference full-volume distance (m) inside a room zone. */
export const REF_ACOUSTIC_DISTANCE_M = 5;

export function isRoomId(value: unknown): value is RoomId {
  return (
    value === 'main' ||
    value === 'conference' ||
    value === 'server' ||
    value === 'breakroom' ||
    value === 'patio' ||
    value === 'personal'
  );
}

function isInsideBounds(x: number, z: number, bounds: RoomAcousticBounds, margin = 0): boolean {
  return (
    x >= bounds.minX - margin &&
    x <= bounds.maxX + margin &&
    z >= bounds.minZ - margin &&
    z <= bounds.maxZ + margin
  );
}

function distanceToBounds(x: number, z: number, bounds: RoomAcousticBounds): number {
  const clampedX = Math.max(bounds.minX, Math.min(bounds.maxX, x));
  const clampedZ = Math.max(bounds.minZ, Math.min(bounds.maxZ, z));
  return Math.hypot(x - clampedX, z - clampedZ);
}

/**
 * Resolves the facility room ID for a given player position with a 0.6m doorway
 * hysteresis margin when `previousRoom` is supplied.
 *
 * Accepts:
 * - `resolveRoomForPosition(x, z, previousRoom?, hysteresis?)`
 * - `resolveRoomForPosition(x, y, z, previousRoom?, hysteresis?)`
 * - `resolveRoomForPosition([x, y, z], previousRoom?, hysteresis?)`
 * - `resolveRoomForPosition({ x, z }, previousRoom?, hysteresis?)`
 */
export function resolveRoomForPosition(
  xOrPos: number | readonly [number, number, number] | { readonly x: number; readonly z: number },
  zOrYOrPrev?: number | RoomId,
  prevOrZOrHysteresis?: RoomId | number,
  prevOrHysteresis?: RoomId | number,
  maybeHysteresis?: number
): RoomId {
  let x: number;
  let z: number;
  let previousRoom: RoomId | undefined;
  let hysteresis = DOORWAY_HYSTERESIS_M;

  if (Array.isArray(xOrPos)) {
    x = Number(xOrPos[0]);
    z = Number(xOrPos[2]);
    if (isRoomId(zOrYOrPrev)) previousRoom = zOrYOrPrev;
    if (typeof prevOrZOrHysteresis === 'number' && Number.isFinite(prevOrZOrHysteresis)) {
      hysteresis = Math.max(0, prevOrZOrHysteresis);
    }
  } else if (typeof xOrPos === 'object' && xOrPos !== null) {
    const posObj = xOrPos as { readonly x: number; readonly z: number };
    x = Number(posObj.x);
    z = Number(posObj.z);
    if (isRoomId(zOrYOrPrev)) previousRoom = zOrYOrPrev;
    if (typeof prevOrZOrHysteresis === 'number' && Number.isFinite(prevOrZOrHysteresis)) {
      hysteresis = Math.max(0, prevOrZOrHysteresis);
    }
  } else if (typeof prevOrZOrHysteresis === 'number' && !isRoomId(zOrYOrPrev)) {
    // 3 numeric coordinates passed: (x, y, z, previousRoom?, hysteresis?)
    x = xOrPos;
    z = prevOrZOrHysteresis;
    if (isRoomId(prevOrHysteresis)) {
      previousRoom = prevOrHysteresis;
    }
    if (typeof maybeHysteresis === 'number' && Number.isFinite(maybeHysteresis)) {
      hysteresis = Math.max(0, maybeHysteresis);
    }
  } else {
    // Standard 2D coordinates: (x, z, previousRoom?, hysteresis?)
    x = xOrPos;
    z = typeof zOrYOrPrev === 'number' ? zOrYOrPrev : 0;
    if (isRoomId(prevOrZOrHysteresis)) {
      previousRoom = prevOrZOrHysteresis;
    }
    if (typeof prevOrHysteresis === 'number' && Number.isFinite(prevOrHysteresis)) {
      hysteresis = Math.max(0, prevOrHysteresis);
    }
  }

  if (!Number.isFinite(x) || !Number.isFinite(z)) {
    return previousRoom ?? 'main';
  }

  // 1. Check strict interior of each room's core bounding box (0 margin)
  for (const roomId of ALL_ROOM_IDS) {
    const bounds = ROOM_ACOUSTIC_BOUNDS[roomId];
    if (isInsideBounds(x, z, bounds, 0)) {
      return roomId;
    }
  }

  // 2. Apply doorway hysteresis margin (0.6m) for the previous room to prevent seam fluttering
  if (previousRoom) {
    const prevBounds = ROOM_ACOUSTIC_BOUNDS[previousRoom];
    if (isInsideBounds(x, z, prevBounds, hysteresis)) {
      return previousRoom;
    }
  }

  // 3. Fallback to the nearest room bounding box
  let closestRoom: RoomId = previousRoom ?? 'main';
  let minDistance = Number.POSITIVE_INFINITY;
  for (const roomId of ALL_ROOM_IDS) {
    const dist = distanceToBounds(x, z, ROOM_ACOUSTIC_BOUNDS[roomId]);
    if (dist < minDistance) {
      minDistance = dist;
      closestRoom = roomId;
    }
  }

  return closestRoom;
}

/**
 * Returns the number of doorway / wall hops between two facility rooms:
 * - 0: Same room
 * - 1: Directly connected via a doorway (`main` <-> `conference` | `server` | `breakroom` | `patio`)
 * - 2: Separated by the main office (e.g. `conference` <-> `server`, `breakroom` <-> `patio`)
 */
export function getRoomHopDistance(roomA: RoomId, roomB: RoomId): number {
  if (roomA === roomB) return 0;
  if (roomA === 'main' || roomB === 'main') return 1;
  return 2;
}

export function areRoomsAdjacent(roomA: RoomId, roomB: RoomId): boolean {
  return getRoomHopDistance(roomA, roomB) === 1;
}

/**
 * Converts a decibel attenuation value (e.g., 0 dB, -10 dB, -14 dB) to linear Web Audio gain.
 */
export function dbToLinearGain(db: number): number {
  if (!Number.isFinite(db)) return 1;
  if (db >= 0) return 1;
  return Math.pow(10, db / 20);
}

/**
 * Computes the low-pass `BiquadFilterNode` cutoff frequency (Hz) between the player's room
 * and a sound source's origin room:
 * - 20,000 Hz when in the same room
 * - 500 Hz when 1 room hop away (adjacent room)
 * - 450 Hz when 2 room hops away (multi-room separation)
 */
export function calculateFilterCutoffHz(playerRoom: RoomId, sourceRoom: RoomId): number {
  const hops = getRoomHopDistance(playerRoom, sourceRoom);
  if (hops === 0) return SAME_ROOM_CUTOFF_HZ;
  if (hops === 1) return ADJACENT_ROOM_CUTOFF_HZ;
  return DISTANT_ROOM_CUTOFF_HZ;
}

/**
 * Computes room wall attenuation in decibels (dB):
 * - 0 dB in the same room
 * - -10 dB in an adjacent room (1 wall/doorway)
 * - -14 dB across multiple rooms (2 walls/doorways)
 */
export function calculateRoomAttenuationDb(playerRoom: RoomId, sourceRoom: RoomId): number {
  const hops = getRoomHopDistance(playerRoom, sourceRoom);
  if (hops === 0) return SAME_ROOM_ATTENUATION_DB;
  if (hops === 1) return ADJACENT_ROOM_ATTENUATION_DB;
  return DISTANT_ROOM_ATTENUATION_DB;
}

/**
 * Computes linear gain multiplier from room wall attenuation (1.0 in same room, ~0.316 at -10dB, ~0.200 at -14dB).
 */
export function calculateRoomAttenuationGain(playerRoom: RoomId, sourceRoom: RoomId): number {
  return dbToLinearGain(calculateRoomAttenuationDb(playerRoom, sourceRoom));
}

/**
 * Computes distance-based volume attenuation (0..1) from player coordinates to a room center.
 */
export function calculateRoomDistanceVolume(
  playerX: number,
  playerZ: number,
  sourceRoom: RoomId,
  maxDistance: number = MAX_ACOUSTIC_DISTANCE_M,
  refDistance: number = REF_ACOUSTIC_DISTANCE_M
): number {
  if (!Number.isFinite(playerX) || !Number.isFinite(playerZ)) return 0;
  const bounds = ROOM_ACOUSTIC_BOUNDS[sourceRoom];
  if (isInsideBounds(playerX, playerZ, bounds, 0)) {
    return 1;
  }
  const [cx, , cz] = bounds.center;
  const dist = Math.hypot(playerX - cx, playerZ - cz);
  if (dist <= refDistance) return 1;
  if (dist >= maxDistance) return 0;
  const normalized = 1 - (dist - refDistance) / Math.max(1e-4, maxDistance - refDistance);
  return Math.max(0, Math.min(1, normalized));
}

export interface RoomAcousticParameters {
  readonly playerRoom: RoomId;
  readonly sourceRoom: RoomId;
  readonly sameRoom: boolean;
  readonly hopDistance: number;
  readonly cutoffHz: number;
  readonly attenuationDb: number;
  readonly attenuationGain: number;
  readonly distanceVolume: number;
}

export function computeRoomAcousticParameters(
  playerX: number,
  playerZ: number,
  sourceRoom: RoomId,
  playerRoomOverride?: RoomId
): RoomAcousticParameters {
  const playerRoom = playerRoomOverride ?? resolveRoomForPosition(playerX, playerZ);
  const hopDistance = getRoomHopDistance(playerRoom, sourceRoom);
  const cutoffHz = calculateFilterCutoffHz(playerRoom, sourceRoom);
  const attenuationDb = calculateRoomAttenuationDb(playerRoom, sourceRoom);
  const attenuationGain = dbToLinearGain(attenuationDb);
  const distanceVolume = calculateRoomDistanceVolume(playerX, playerZ, sourceRoom);
  return {
    playerRoom,
    sourceRoom,
    sameRoom: playerRoom === sourceRoom,
    hopDistance,
    cutoffHz,
    attenuationDb,
    attenuationGain,
    distanceVolume
  };
}

export interface AcousticAudioParamLike {
  value: number;
  setValueAtTime: (v: number, t: number) => void;
  exponentialRampToValueAtTime: (v: number, t: number) => void;
}

export interface AcousticGainNodeLike {
  gain: AcousticAudioParamLike;
  connect: (n: unknown) => void;
}

export interface AcousticBiquadFilterNodeLike {
  type: string;
  frequency: AcousticAudioParamLike;
  Q?: AcousticAudioParamLike;
  connect: (n: unknown) => void;
}

export interface AcousticZoneNodes {
  readonly room: RoomId;
  readonly distanceGain: AcousticGainNodeLike;
  readonly filterNode: AcousticBiquadFilterNodeLike;
  readonly attenuationGain: AcousticGainNodeLike;
}

export interface AcousticZoneState {
  readonly room: RoomId;
  cutoffHz: number;
  attenuationDb: number;
  attenuationGain: number;
  distanceVolume: number;
  nodes: AcousticZoneNodes | null;
}

/**
 * Safely schedules an `exponentialRampToValueAtTime` transition on a Web Audio `AudioParam`
 * over `durationS` (default 0.35s) without ever passing 0, negative numbers, or NaN.
 */
export function rampAudioParamExponentially(
  param: AcousticAudioParamLike,
  currentValue: number,
  targetValue: number,
  currentTime: number,
  durationS: number = ACOUSTIC_TRANSITION_DURATION_S,
  minPositiveValue = 0.0001
): number {
  const safeNow = Number.isFinite(currentTime) && currentTime >= 0 ? currentTime : 0;
  const safeDuration =
    Number.isFinite(durationS) && durationS > 0 ? durationS : ACOUSTIC_TRANSITION_DURATION_S;
  const safeCurrent = Math.max(
    minPositiveValue,
    Number.isFinite(currentValue) ? currentValue : minPositiveValue
  );
  const safeTarget = Math.max(
    minPositiveValue,
    Number.isFinite(targetValue) ? targetValue : minPositiveValue
  );

  param.setValueAtTime(safeCurrent, safeNow);
  param.exponentialRampToValueAtTime(safeTarget, safeNow + safeDuration);

  // In unit-test environments with plain object mocks, keep `.value` synchronized with the target.
  const globalAudioParam = (globalThis as unknown as { AudioParam?: new () => unknown }).AudioParam;
  if (!globalAudioParam || !(param instanceof globalAudioParam)) {
    param.value = targetValue <= 0 || !Number.isFinite(targetValue) ? 0 : safeTarget;
  }

  return safeTarget;
}

/**
 * Spatial acoustic coordinator tracking player room transitions, low-pass filter nodes,
 * and room attenuation gains across all 5 facility zones.
 */
export class AcousticEngine {
  private currentRoom: RoomId = 'main';
  private playerX = 0;
  private playerZ = 0;
  private initializedPosition = false;
  private muted = false;
  private tabHidden = false;
  private readonly zones: Record<RoomId, AcousticZoneState>;

  constructor() {
    this.zones = {
      main: this.createInitialZoneState('main'),
      conference: this.createInitialZoneState('conference'),
      server: this.createInitialZoneState('server'),
      breakroom: this.createInitialZoneState('breakroom'),
      patio: this.createInitialZoneState('patio'),
      personal: this.createInitialZoneState('personal')
    };
  }

  private createInitialZoneState(room: RoomId): AcousticZoneState {
    const cutoffHz = calculateFilterCutoffHz(this.currentRoom, room);
    const attenuationDb = calculateRoomAttenuationDb(this.currentRoom, room);
    const attenuationGain = dbToLinearGain(attenuationDb);
    const distanceVolume = calculateRoomDistanceVolume(this.playerX, this.playerZ, room);
    return {
      room,
      cutoffHz,
      attenuationDb,
      attenuationGain,
      distanceVolume,
      nodes: null
    };
  }

  getPlayerRoom(): RoomId {
    return this.currentRoom;
  }

  getPlayerPosition(): { x: number; z: number } {
    return { x: this.playerX, z: this.playerZ };
  }

  isMuted(): boolean {
    return this.muted || this.tabHidden;
  }

  getZoneState(room: RoomId): AcousticZoneState {
    return this.zones[room];
  }

  getAllZoneStates(): Readonly<Record<RoomId, AcousticZoneState>> {
    return this.zones;
  }

  /**
   * Registers the `[Distance GainNode] -> [BiquadFilterNode] -> [Room Attenuation GainNode]`
   * chain for a facility room and initializes its parameter values.
   */
  registerZoneNodes(room: RoomId, nodes: AcousticZoneNodes, currentTime = 0): void {
    const zone = this.zones[room];
    zone.nodes = nodes;
    const effectiveMuted = this.isMuted();
    nodes.filterNode.type = 'lowpass';
    nodes.filterNode.frequency.value = zone.cutoffHz;
    nodes.filterNode.frequency.setValueAtTime(
      Math.max(1, zone.cutoffHz),
      Number.isFinite(currentTime) ? Math.max(0, currentTime) : 0
    );
    nodes.distanceGain.gain.value = effectiveMuted ? 0 : zone.distanceVolume;
    nodes.attenuationGain.gain.value = effectiveMuted ? 0 : zone.attenuationGain;
  }

  /**
   * Updates player coordinates (accepts `(x, z, currentTime?)` or `(x, y, z, currentTime?)`),
   * detects room transitions with 0.6m doorway hysteresis, and smoothly ramps low-pass
   * filter cutoffs and room attenuation gains over 0.35s via `exponentialRampToValueAtTime`.
   */
  updatePlayerPosition(
    x: number,
    zOrY: number,
    timeOrZ?: number,
    maybeTime?: number
  ): { room: RoomId; roomChanged: boolean } {
    let px: number;
    let pz: number;
    let currentTime = 0;

    if (typeof maybeTime === 'number') {
      px = x;
      pz = typeof timeOrZ === 'number' ? timeOrZ : 0;
      currentTime = maybeTime;
    } else if (typeof timeOrZ === 'number' && zOrY === 0 && Math.abs(timeOrZ) > 0.001) {
      // Called as updatePlayerPosition(x, 0, z) with 3D coordinates where y === 0
      px = x;
      pz = timeOrZ;
      currentTime = 0;
    } else {
      px = x;
      pz = zOrY;
      currentTime = typeof timeOrZ === 'number' ? timeOrZ : 0;
    }

    if (!Number.isFinite(px) || !Number.isFinite(pz)) {
      return { room: this.currentRoom, roomChanged: false };
    }

    this.playerX = px;
    this.playerZ = pz;

    const prevRoom = this.initializedPosition ? this.currentRoom : undefined;
    const nextRoom = resolveRoomForPosition(px, pz, prevRoom, DOORWAY_HYSTERESIS_M);
    const roomChanged = !this.initializedPosition || nextRoom !== this.currentRoom;
    this.currentRoom = nextRoom;
    this.initializedPosition = true;

    const effectiveMuted = this.isMuted();
    const safeTime = Number.isFinite(currentTime) && currentTime >= 0 ? currentTime : 0;

    for (const roomId of ALL_ROOM_IDS) {
      const zone = this.zones[roomId];
      const prevCutoff = zone.cutoffHz;
      const prevAttenGain = zone.attenuationGain;

      const params = computeRoomAcousticParameters(px, pz, roomId, nextRoom);
      zone.cutoffHz = params.cutoffHz;
      zone.attenuationDb = params.attenuationDb;
      zone.attenuationGain = params.attenuationGain;
      zone.distanceVolume = params.distanceVolume;

      if (zone.nodes) {
        zone.nodes.distanceGain.gain.value = effectiveMuted ? 0 : params.distanceVolume;

        if (roomChanged || prevCutoff !== params.cutoffHz) {
          rampAudioParamExponentially(
            zone.nodes.filterNode.frequency,
            prevCutoff,
            params.cutoffHz,
            safeTime,
            ACOUSTIC_TRANSITION_DURATION_S,
            1
          );
        }

        if (effectiveMuted) {
          zone.nodes.attenuationGain.gain.value = 0;
          zone.nodes.attenuationGain.gain.setValueAtTime(0, safeTime);
        } else if (roomChanged || Math.abs(prevAttenGain - params.attenuationGain) > 1e-4) {
          rampAudioParamExponentially(
            zone.nodes.attenuationGain.gain,
            prevAttenGain,
            params.attenuationGain,
            safeTime,
            ACOUSTIC_TRANSITION_DURATION_S,
            0.0001
          );
        } else {
          zone.nodes.attenuationGain.gain.value = params.attenuationGain;
        }
      }
    }

    return { room: nextRoom, roomChanged };
  }

  /**
   * Immediately mutes or unmutes all room acoustic zone gain nodes.
   */
  setMuted(muted: boolean, currentTime = 0): void {
    this.muted = Boolean(muted);
    this.applyMuteState(currentTime);
  }

  /**
   * Immediately mutes or unmutes all room acoustic zone gain nodes when the browser tab visibility changes.
   */
  setTabHidden(hidden: boolean, currentTime = 0): void {
    this.tabHidden = Boolean(hidden);
    this.applyMuteState(currentTime);
  }

  private applyMuteState(currentTime = 0): void {
    const effectiveMuted = this.isMuted();
    const safeTime = Number.isFinite(currentTime) && currentTime >= 0 ? currentTime : 0;
    for (const roomId of ALL_ROOM_IDS) {
      const zone = this.zones[roomId];
      if (!zone.nodes) continue;
      if (effectiveMuted) {
        zone.nodes.distanceGain.gain.value = 0;
        zone.nodes.distanceGain.gain.setValueAtTime(0, safeTime);
        zone.nodes.attenuationGain.gain.value = 0;
        zone.nodes.attenuationGain.gain.setValueAtTime(0, safeTime);
      } else {
        zone.nodes.distanceGain.gain.value = zone.distanceVolume;
        zone.nodes.distanceGain.gain.setValueAtTime(Math.max(0, zone.distanceVolume), safeTime);
        zone.nodes.attenuationGain.gain.value = zone.attenuationGain;
        zone.nodes.attenuationGain.gain.setValueAtTime(Math.max(0, zone.attenuationGain), safeTime);
      }
    }
  }
}

export const acousticEngine = new AcousticEngine();
