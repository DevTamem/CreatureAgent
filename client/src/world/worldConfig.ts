/**
 * 3D world conventions (see docs/3d-world-conventions.md).
 * 1 unit = 1 meter, Y-up. Pure data/logic only - no three.js imports so it is unit-testable in node.
 */
import type { Desk } from '@creature/shared';

export type Vec3 = readonly [number, number, number];

export const PLAYER = {
  eyeHeight: 1.65,
  radius: 0.35,
  height: 1.8,
  walkSpeed: 3.2,
  /** Velocity smoothing rate (1/s) for exponential damping. */
  damping: 12,
  defaultSensitivity: 0.0022,
  maxPitch: (85 * Math.PI) / 180,
  spawn: [0, 0, 4.5] as Vec3,
  spawnYaw: 0
} as const;

export const ROOM = {
  width: 14, // X extent (interior)
  depth: 12, // Z extent (interior)
  wallHeight: 3.2,
  wallThickness: 0.3,
  boundsMargin: 1
} as const;

export const WORLD_BOUNDS = {
  minX: -ROOM.width / 2 - ROOM.boundsMargin,
  maxX: ROOM.width / 2 + ROOM.boundsMargin,
  minZ: -ROOM.depth / 2 - ROOM.boundsMargin,
  maxZ: ROOM.depth / 2 + ROOM.boundsMargin,
  minY: -2,
  maxY: 6
} as const;

/** Rapier collision group layers. */
export const LAYER = { WORLD: 0, PLAYER: 1 } as const;

export const PALETTE = {
  floor: '#a8e6cf',
  floorAccent: '#8fd9bb',
  wall: '#ffd3b6',
  trim: '#fff4e0',
  sky: '#8ecae6',
  desk: '#d9a066',
  deskTop: '#f2c48d',
  monitor: '#2b2d42',
  screen: '#7bdff2',
  chair: '#ff8fab',
  plantPot: '#ff9f68',
  plantLeaf: '#52b788',
  door: '#b5838d',
  light: '#fff1d6'
} as const;

export interface Workstation {
  deskId: string;
  name?: string;
  position: Vec3;
  /** Rotation about Y in degrees. 0 => player side faces +Z, creature sits toward -Z. */
  rotationDeg: number;
  seatAnchor: Vec3;
  interactionAnchor: Vec3;
  interactionRadius: number;
  assignedAgentId?: string | null;
}

export const DESK_DIMENSIONS = { width: 1.4, depth: 0.7, height: 0.75 } as const;
export const INTERACTION_RADIUS = 1.8;

export function makeWorkstation(
  deskId: string,
  x: number,
  z: number,
  rotationDeg: number,
  extra?: { name?: string; assignedAgentId?: string | null }
): Workstation {
  const rad = (rotationDeg * Math.PI) / 180;
  // Local +Z (player side) rotated about Y.
  const fx = Math.sin(rad);
  const fz = Math.cos(rad);
  return {
    deskId,
    name: extra?.name,
    position: [x, 0, z],
    rotationDeg,
    seatAnchor: [x - fx * 0.9, 0, z - fz * 0.9],
    interactionAnchor: [x + fx * 1.2, 0, z + fz * 1.2],
    interactionRadius: INTERACTION_RADIUS,
    assignedAgentId: extra?.assignedAgentId ?? null
  };
}

/** Ids and positions match backend desk seeding (server/src/routes/deskRoutes.ts). */
export const WORKSTATIONS: readonly Workstation[] = [
  makeWorkstation('desk-1', -4, -3, 0, { name: 'Desk 1 — Sunlight Window' }),
  makeWorkstation('desk-2', 0, -3, 0, { name: 'Desk 2 — North Corner' }),
  makeWorkstation('desk-3', 4, -3, 0, { name: 'Desk 3 — Plant Nook' }),
  makeWorkstation('desk-4', -4, 2, 180, { name: 'Desk 4 — Center Pod A' })
];

/** Clamps a desk coordinate so a persisted/custom backend desk stays safely inside the room walls. */
export function clampDeskCoordToRoom(x: number, z: number): { x: number; z: number } {
  const maxAbsX = ROOM.width / 2 - DESK_DIMENSIONS.width / 2 - 0.35;
  const maxAbsZ = ROOM.depth / 2 - DESK_DIMENSIONS.depth / 2 - 1.1;
  const safeX = Number.isFinite(x) ? Math.max(-maxAbsX, Math.min(maxAbsX, x)) : 0;
  const safeZ = Number.isFinite(z) ? Math.max(-maxAbsZ, Math.min(maxAbsZ, z)) : 0;
  return { x: safeX, z: safeZ };
}

/**
 * Restores workstation layout from backend `Desk[]` configuration while maintaining
 * the designated office workstations if backend desks have not loaded yet.
 */
export function resolveWorkstations(desks?: readonly Desk[]): Workstation[] {
  if (!desks || desks.length === 0) {
    return [...WORKSTATIONS];
  }

  const byId = new Map<string, Desk>();
  for (const d of desks) {
    if (d && typeof d.id === 'string' && d.id.trim().length > 0) {
      byId.set(d.id, d);
    }
  }

  const resolved: Workstation[] = [];
  const seenIds = new Set<string>();

  for (const base of WORKSTATIONS) {
    const persisted = byId.get(base.deskId);
    seenIds.add(base.deskId);
    if (!persisted) {
      resolved.push(base);
      continue;
    }
    const rawX = persisted.position?.x ?? base.position[0];
    const rawZ = persisted.position?.z ?? base.position[2];
    const { x, z } = clampDeskCoordToRoom(rawX, rawZ);
    const rot = Number.isFinite(persisted.rotation) ? persisted.rotation : base.rotationDeg;
    resolved.push(
      makeWorkstation(persisted.id, x, z, rot, {
        name: persisted.name,
        assignedAgentId: persisted.assignedAgentId ?? null
      })
    );
  }

  for (const d of desks) {
    if (!d || seenIds.has(d.id)) continue;
    seenIds.add(d.id);
    const rawX = d.position?.x ?? 0;
    const rawZ = d.position?.z ?? 0;
    const { x, z } = clampDeskCoordToRoom(rawX, rawZ);
    const rot = Number.isFinite(d.rotation) ? d.rotation : 0;
    resolved.push(
      makeWorkstation(d.id, x, z, rot, {
        name: d.name,
        assignedAgentId: d.assignedAgentId ?? null
      })
    );
  }

  return resolved;
}

export interface PlanterDef {
  id: string;
  position: Vec3;
  radius: number;
  height: number;
}

export const PLANTERS: readonly PlanterDef[] = [
  { id: 'planter-nw', position: [-6.2, 0, -5.2], radius: 0.4, height: 0.6 },
  { id: 'planter-ne', position: [6.2, 0, -5.2], radius: 0.4, height: 0.6 },
  { id: 'planter-se', position: [6.2, 0, 5.2], radius: 0.45, height: 0.7 },
  { id: 'planter-mid', position: [2, 0, 2], radius: 0.4, height: 0.6 }
];

/** Window openings on the north wall: centers along X. */
/** East-wall bookshelf (solid box collider); size is full extents (x depth, y height, z width). */
export const BOOKSHELF = {
  id: 'bookshelf-east',
  position: [6.55, 1.0, -1] as Vec3,
  size: [0.4, 2.0, 2.0] as Vec3
} as const;

export const WINDOWS = {
  centersX: [-4, 0, 4],
  width: 2,
  sillHeight: 1.0,
  height: 1.4
} as const;

export const DOOR = { centerX: 5, width: 1.1, height: 2.3 } as const;

/** Maximum distance (m) from the camera at which an interactable can be targeted. */
export const INTERACTION_RANGE = 2.5;

/** Wall-mounted task board on the west wall, facing +X (into the room). */
export const TASK_BOARD = {
  id: 'task-board-1',
  position: [-6.93, 1.6, 0] as Vec3,
  /** Full size (x thickness, y height, z width). */
  size: [0.14, 1.2, 2] as Vec3
} as const;

/* ---------------- Pure movement / camera logic ---------------- */

export function clampPitch(pitch: number): number {
  return Math.max(-PLAYER.maxPitch, Math.min(PLAYER.maxPitch, pitch));
}

export interface MoveKeys {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
}

export const NO_KEYS: MoveKeys = { forward: false, backward: false, left: false, right: false };

/** Normalized world-space horizontal wish direction for a yaw angle (yaw 0 faces -Z). */
export function wishDirection(keys: MoveKeys, yaw: number): { x: number; z: number } {
  const f = (keys.forward ? 1 : 0) - (keys.backward ? 1 : 0);
  const r = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  if (f === 0 && r === 0) return { x: 0, z: 0 };
  const len = Math.hypot(f, r);
  const nf = f / len;
  const nr = r / len;
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  // forward = (-sin, -cos), right = (cos, -sin)
  return { x: -sin * nf + cos * nr, z: -cos * nf - sin * nr };
}

/** Frame-rate independent exponential smoothing toward a target velocity. */
export function dampVelocity(
  current: { x: number; z: number },
  target: { x: number; z: number },
  dt: number
): { x: number; z: number } {
  const t = 1 - Math.exp(-PLAYER.damping * Math.max(0, Math.min(dt, 0.1)));
  return { x: current.x + (target.x - current.x) * t, z: current.z + (target.z - current.z) * t };
}

export function isOutOfBounds(p: { x: number; y: number; z: number }): boolean {
  return (
    !Number.isFinite(p.x + p.y + p.z) ||
    p.x < WORLD_BOUNDS.minX ||
    p.x > WORLD_BOUNDS.maxX ||
    p.z < WORLD_BOUNDS.minZ ||
    p.z > WORLD_BOUNDS.maxZ ||
    p.y < WORLD_BOUNDS.minY ||
    p.y > WORLD_BOUNDS.maxY
  );
}

export function keyToMove(code: string): keyof MoveKeys | null {
  switch (code) {
    case 'KeyW':
    case 'ArrowUp':
      return 'forward';
    case 'KeyS':
    case 'ArrowDown':
      return 'backward';
    case 'KeyA':
    case 'ArrowLeft':
      return 'left';
    case 'KeyD':
    case 'ArrowRight':
      return 'right';
    default:
      return null;
  }
}

/** Applies mouse delta to yaw/pitch; yaw is wrapped, pitch clamped. */
export function applyMouseLook(
  state: { yaw: number; pitch: number },
  dx: number,
  dy: number,
  sensitivity: number
): { yaw: number; pitch: number } {
  const yaw = (state.yaw - dx * sensitivity) % (Math.PI * 2);
  return { yaw, pitch: clampPitch(state.pitch - dy * sensitivity) };
}

/** Checks 2D point against solid footprints (desks/planters) for static validation tests. */
export function pointInsideFurniture(
  x: number,
  z: number,
  margin = 0,
  workstations: readonly Workstation[] = WORKSTATIONS
): boolean {
  for (const w of workstations) {
    const rad = (w.rotationDeg * Math.PI) / 180;
    const dx = x - w.position[0];
    const dz = z - w.position[2];
    const lx = dx * Math.cos(rad) - dz * Math.sin(rad);
    const lz = dx * Math.sin(rad) + dz * Math.cos(rad);
    if (
      Math.abs(lx) <= DESK_DIMENSIONS.width / 2 + margin &&
      Math.abs(lz) <= DESK_DIMENSIONS.depth / 2 + margin
    ) {
      return true;
    }
  }
  for (const p of PLANTERS) {
    if (Math.hypot(x - p.position[0], z - p.position[2]) <= p.radius + margin) return true;
  }
  if (
    Math.abs(x - BOOKSHELF.position[0]) <= BOOKSHELF.size[0] / 2 + margin &&
    Math.abs(z - BOOKSHELF.position[2]) <= BOOKSHELF.size[2] / 2 + margin
  ) {
    return true;
  }
  return false;
}
