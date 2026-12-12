/**
 * 3D world conventions (see docs/3d-world-conventions.md).
 * 1 unit = 1 meter, Y-up. Pure data/logic only - no three.js imports so it is unit-testable in node.
 */
import type { Desk, DeskAccessories } from '@creature/shared';
import { CAT_HOUSE_CONFIG, CAT_HOUSE_FOOTPRINT } from './cat/catTypes.js';
import { DOG_BED_CONFIG, DOG_BED_FOOTPRINT } from './dog/dogTypes.js';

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

export interface RoomDef {
  id: 'main' | 'workshop' | 'breakroom' | 'conference' | 'patio' | 'personal';
  name: string;
  center: [number, number, number];
  size: [width: number, depth: number, height: number];
  floorColor: string;
  floorAccentColor?: string;
  wallColor: string;
}

export interface DoorwayDef {
  id: string;
  fromRoom: string;
  toRoom: string;
  position: [number, number, number];
  width: number;
  height: number;
  rotationDeg: number;
}

export const PATIO_RAILING_HEIGHT = 1.1;

export const ROOMS: readonly RoomDef[] = [
  {
    id: 'main',
    name: 'Main Open Office',
    center: [0, 0, 0],
    size: [14, 12, 3.2],
    floorColor: '#a8e6cf',
    floorAccentColor: '#8fd9bb',
    wallColor: '#ffd3b6'
  },
  {
    id: 'conference',
    name: 'Cinema & Screening Room',
    center: [-13, 0, -2],
    size: [10, 9, 3.2],
    floorColor: '#6b1d2f',
    floorAccentColor: '#4c1321',
    wallColor: '#1f1a2e'
  },
  {
    id: 'workshop',
    name: 'Creature Workshop & Trophy Gallery',
    center: [13, 0, -3],
    size: [10, 8, 3.2],
    floorColor: '#e9d5b5',
    floorAccentColor: '#d9b88c',
    wallColor: '#fff1df'
  },
  {
    id: 'breakroom',
    name: 'Breakroom & Cafe',
    center: [5, 0, 11],
    size: [11, 8, 3.2],
    floorColor: '#ffdfd3',
    floorAccentColor: '#fec89a',
    wallColor: '#ffe5d9'
  },
  {
    id: 'patio',
    name: 'Outdoor Patio & Rooftop Garden',
    center: [0, 0, -11],
    size: [12, 8, 3.2],
    floorColor: '#b08968', // Warm cedar wood planking
    floorAccentColor: '#7f5539',
    wallColor: '#e6ccb2'
  },
  {
    id: 'personal',
    name: 'Personal Office',
    center: [-6, 0, 11],
    size: [9, 8, 3.2],
    floorColor: '#8d5b3c', // Warm walnut executive wood floor
    floorAccentColor: '#3e3546', // Plush dark creator rug
    wallColor: '#36323e' // Moody charcoal-slate study walls
  }
];

export const DOORWAYS: readonly DoorwayDef[] = [
  {
    id: 'door-conference',
    fromRoom: 'main',
    toRoom: 'conference',
    position: [-7, 0, -2],
    width: 1.8,
    height: 2.4,
    rotationDeg: 90
  },
  {
    id: 'door-workshop',
    fromRoom: 'main',
    toRoom: 'workshop',
    position: [7, 0, -3],
    width: 1.8,
    height: 2.4,
    rotationDeg: 90
  },
  {
    id: 'door-breakroom',
    fromRoom: 'main',
    toRoom: 'breakroom',
    position: [5, 0, 6],
    width: 1.8,
    height: 2.4,
    rotationDeg: 0
  },
  {
    id: 'door-patio',
    fromRoom: 'main',
    toRoom: 'patio',
    position: [0, 0, -6],
    width: 2.2,
    height: 2.5,
    rotationDeg: 0
  },
  {
    id: 'door-personal',
    fromRoom: 'main',
    toRoom: 'personal',
    position: [-4, 0, 6],
    width: 1.8,
    height: 2.4,
    rotationDeg: 0
  }
];

export interface WallOpening {
  cx: number;
  w: number;
  bottom: number;
  top: number;
}

export interface WallSegmentSpec {
  size: [number, number, number];
  position: [number, number, number];
}

export interface CuboidColliderSpec {
  id: string;
  halfExtents: [number, number, number];
  position: [number, number, number];
}

/**
 * Splits a wall of `length` along local X (height `H`, thickness `T`) around `openings`
 * into non-overlapping box segments (pivot at floor center of the wall).
 */
export function computeWallSegments(
  length: number,
  H: number,
  T: number,
  openings: readonly WallOpening[]
): WallSegmentSpec[] {
  const sorted = [...openings].sort((a, b) => a.cx - b.cx);
  const parts: WallSegmentSpec[] = [];
  let cursor = -length / 2;
  for (const o of sorted) {
    const left = Math.max(-length / 2, o.cx - o.w / 2);
    const right = Math.min(length / 2, o.cx + o.w / 2);
    if (left > cursor + 1e-4) {
      parts.push({
        size: [left - cursor, H, T],
        position: [(left + cursor) / 2, H / 2, 0]
      });
    }
    if (o.bottom > 1e-4) {
      parts.push({
        size: [right - left, o.bottom, T],
        position: [(left + right) / 2, o.bottom / 2, 0]
      });
    }
    if (o.top < H - 1e-4) {
      parts.push({
        size: [right - left, H - o.top, T],
        position: [(left + right) / 2, (H + o.top) / 2, 0]
      });
    }
    cursor = Math.max(cursor, right);
  }
  if (cursor < length / 2 - 1e-4) {
    parts.push({
      size: [length / 2 - cursor, H, T],
      position: [(length / 2 + cursor) / 2, H / 2, 0]
    });
  }
  return parts;
}

export type WallSide = 'north' | 'south' | 'west' | 'east';

/**
 * Computes doorway openings in the local coordinate frame of a given room's wall.
 */
export function getRoomWallDoorwayOpenings(
  room: RoomDef,
  side: WallSide,
  doorways: readonly DoorwayDef[] = DOORWAYS
): WallOpening[] {
  const [rcx, , rcz] = room.center;
  const openings: WallOpening[] = [];
  for (const door of doorways) {
    if (door.fromRoom !== room.id && door.toRoom !== room.id) continue;
    const [dx, , dz] = door.position;
    const isEastWest = door.rotationDeg === 90 || door.rotationDeg === 270;
    if ((side === 'west' || side === 'east') && isEastWest) {
      const isWest = dx < rcx;
      if ((side === 'west' && isWest) || (side === 'east' && !isWest)) {
        // West/East walls in RoomShell are rotated by +90 deg (+PI/2) around Y,
        // which maps local +X to world -Z (i.e. world Z = rcz - localX).
        openings.push({
          cx: rcz - dz,
          w: door.width,
          bottom: 0,
          top: door.height
        });
      }
    } else if ((side === 'north' || side === 'south') && !isEastWest) {
      const isNorth = dz < rcz;
      if ((side === 'north' && isNorth) || (side === 'south' && !isNorth)) {
        openings.push({
          cx: dx - rcx,
          w: door.width,
          bottom: 0,
          top: door.height
        });
      }
    }
  }
  return openings;
}

/**
 * Generates segmented world-space Rapier cuboid colliders for all rooms (floors, ceilings,
 * segmented walls around doorways, and connecting doorway corridor side walls/floors).
 */
export function buildMultiRoomColliders(
  rooms: readonly RoomDef[] = ROOMS,
  doorways: readonly DoorwayDef[] = DOORWAYS
): CuboidColliderSpec[] {
  const T = ROOM.wallThickness;
  const specs: CuboidColliderSpec[] = [];

  for (const room of rooms) {
    const [cx, , cz] = room.center;
    const [W, D, H] = room.size;
    const isPatio = room.id === 'patio';
    const wallHeight = isPatio ? PATIO_RAILING_HEIGHT : H;
    const wallKind = isPatio ? 'fence' : 'wall';

    // Floor collider for this room
    specs.push({
      id: `${room.id}-floor`,
      halfExtents: [W / 2 + 1.2, 0.5, D / 2 + 1.2],
      position: [cx, -0.5, cz]
    });

    // Solid ceiling lid for indoor rooms only (patio is open to the sky)
    if (!isPatio) {
      specs.push({
        id: `${room.id}-ceiling`,
        halfExtents: [W / 2 + T, 0.25, D / 2 + T],
        position: [cx, H + 1.5, cz]
      });
    }

    // North wall / perimeter fence (along X at Z = cz - D/2 - T/2)
    const northOpenings = getRoomWallDoorwayOpenings(room, 'north', doorways);
    const northSegs = computeWallSegments(W + 2 * T, wallHeight, T, northOpenings);
    northSegs.forEach((seg, idx) => {
      specs.push({
        id: `${room.id}-${wallKind}-north-${idx}`,
        halfExtents: [seg.size[0] / 2, seg.size[1] / 2, seg.size[2] / 2],
        position: [cx + seg.position[0], seg.position[1], cz - D / 2 - T / 2]
      });
    });

    // South wall / perimeter fence (along X at Z = cz + D/2 + T/2)
    const southOpenings = getRoomWallDoorwayOpenings(room, 'south', doorways);
    const southSegs = computeWallSegments(W + 2 * T, wallHeight, T, southOpenings);
    southSegs.forEach((seg, idx) => {
      specs.push({
        id: `${room.id}-${wallKind}-south-${idx}`,
        halfExtents: [seg.size[0] / 2, seg.size[1] / 2, seg.size[2] / 2],
        position: [cx + seg.position[0], seg.position[1], cz + D / 2 + T / 2]
      });
    });

    // West wall / perimeter fence (along Z at X = cx - W/2 - T/2; local +X maps to world -Z)
    const westOpenings = getRoomWallDoorwayOpenings(room, 'west', doorways);
    const westSegs = computeWallSegments(D, wallHeight, T, westOpenings);
    westSegs.forEach((seg, idx) => {
      specs.push({
        id: `${room.id}-${wallKind}-west-${idx}`,
        halfExtents: [seg.size[2] / 2, seg.size[1] / 2, seg.size[0] / 2],
        position: [cx - W / 2 - T / 2, seg.position[1], cz - seg.position[0]]
      });
    });

    // East wall / perimeter fence (along Z at X = cx + W/2 + T/2; local +X maps to world -Z)
    const eastOpenings = getRoomWallDoorwayOpenings(room, 'east', doorways);
    const eastSegs = computeWallSegments(D, wallHeight, T, eastOpenings);
    eastSegs.forEach((seg, idx) => {
      specs.push({
        id: `${room.id}-${wallKind}-east-${idx}`,
        halfExtents: [seg.size[2] / 2, seg.size[1] / 2, seg.size[0] / 2],
        position: [cx + W / 2 + T / 2, seg.position[1], cz - seg.position[0]]
      });
    });
  }

  // Doorway corridor side walls (flush with the interior wall faces of both connected rooms
  // so door frame colliders never stick out into either room or block movement along walls).
  for (const door of doorways) {
    const [dx, , dz] = door.position;
    const H = ROOM.wallHeight;
    const isEastWest = door.rotationDeg === 90 || door.rotationDeg === 270;
    const fromRoom = rooms.find((r) => r.id === door.fromRoom);
    const toRoom = rooms.find((r) => r.id === door.toRoom);

    if (isEastWest) {
      let midX: number;
      let halfSpanX: number;
      if (fromRoom && toRoom) {
        const westRoom = fromRoom.center[0] < toRoom.center[0] ? fromRoom : toRoom;
        const eastRoom = fromRoom.center[0] < toRoom.center[0] ? toRoom : fromRoom;
        const westInteriorFace = westRoom.center[0] + westRoom.size[0] / 2;
        const eastInteriorFace = eastRoom.center[0] - eastRoom.size[0] / 2;
        midX = (westInteriorFace + eastInteriorFace) / 2;
        halfSpanX = Math.max(T / 2, Math.abs(eastInteriorFace - westInteriorFace) / 2);
      } else {
        const corridorSpan = 1.0;
        const sign = dx < 0 ? -1 : 1;
        midX = dx + sign * (corridorSpan / 2);
        halfSpanX = corridorSpan / 2;
      }
      specs.push({
        id: `${door.id}-jamb-north`,
        halfExtents: [halfSpanX, H / 2, T / 2],
        position: [midX, H / 2, dz - door.width / 2 - T / 2]
      });
      specs.push({
        id: `${door.id}-jamb-south`,
        halfExtents: [halfSpanX, H / 2, T / 2],
        position: [midX, H / 2, dz + door.width / 2 + T / 2]
      });
    } else {
      let midZ: number;
      let halfSpanZ: number;
      if (fromRoom && toRoom) {
        const northRoom = fromRoom.center[2] < toRoom.center[2] ? fromRoom : toRoom;
        const southRoom = fromRoom.center[2] < toRoom.center[2] ? toRoom : fromRoom;
        const northInteriorFace = northRoom.center[2] + northRoom.size[1] / 2;
        const southInteriorFace = southRoom.center[2] - southRoom.size[1] / 2;
        midZ = (northInteriorFace + southInteriorFace) / 2;
        halfSpanZ = Math.max(T / 2, Math.abs(southInteriorFace - northInteriorFace) / 2);
      } else {
        const corridorSpan = 1.0;
        const sign = dz < 0 ? -1 : 1;
        midZ = dz + sign * (corridorSpan / 2);
        halfSpanZ = corridorSpan / 2;
      }
      specs.push({
        id: `${door.id}-jamb-west`,
        halfExtents: [T / 2, H / 2, halfSpanZ],
        position: [dx - door.width / 2 - T / 2, H / 2, midZ]
      });
      specs.push({
        id: `${door.id}-jamb-east`,
        halfExtents: [T / 2, H / 2, halfSpanZ],
        position: [dx + door.width / 2 + T / 2, H / 2, midZ]
      });
    }
  }

  return specs;
}

export const WORLD_BOUNDS = {
  minX: -19,
  maxX: 19,
  minZ: -16,
  maxZ: 16,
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
  accessories?: DeskAccessories;
}

export const DESK_DIMENSIONS = { width: 1.4, depth: 0.7, height: 0.75 } as const;
export const INTERACTION_RADIUS = 1.8;

/**
 * Standard local mount positions for desk surface anchors (Phase 21.3).
 * Facing creature side (-Z): keyboard at front typing area (-0.18),
 * plant/toy at sides, and back partition wall at +0.42 facing creature.
 */
export const DESK_ANCHORS = {
  plant: [-0.6, 0.75, 0.25],        // Back-left corner (from player side)
  toy: [0.6, 0.75, 0.25],           // Back-right corner
  keyboard: [0, 0.75, -0.18],        // Front typing area facing creature at seatAnchor (-0.9)
  poster: [0, 1.45, 0.42],           // Back partition wall
  stickyNote: [-0.45, 1.25, 0.41]    // Back partition (facing creature)
} as const;

export function makeWorkstation(
  deskId: string,
  x: number,
  z: number,
  rotationDeg: number,
  extra?: { name?: string; assignedAgentId?: string | null; accessories?: DeskAccessories }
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
    assignedAgentId: extra?.assignedAgentId ?? null,
    accessories: extra?.accessories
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
        assignedAgentId: persisted.assignedAgentId ?? null,
        accessories: persisted.accessories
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
        assignedAgentId: d.assignedAgentId ?? null,
        accessories: d.accessories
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
  position: [6.8, 1.0, -0.5] as Vec3,
  size: [0.4, 2.0, 2.0] as Vec3
} as const;

export const WINDOWS = {
  centersX: [-4, 0, 4],
  width: 2,
  sillHeight: 1.0,
  height: 1.4
} as const;

export const DOOR = { centerX: 5, width: 1.8, height: 2.4 } as const;

/** Maximum distance (m) from the camera at which an interactable can be targeted. */
export const INTERACTION_RANGE = 2.5;

/** Wall-mounted task board on the west wall, facing +X (into the room). */
export const TASK_BOARD = {
  id: 'task-board-1',
  position: [-6.93, 1.6, 0.3] as Vec3,
  /** Full size (x thickness, y height, z width). */
  size: [0.14, 1.2, 2] as Vec3
} as const;

/* ---------------- Creature Workshop & Trophy Gallery Props ---------------- */

/**
 * 3D Wardrobe & Fitting Stage along the North-East wall of the Workshop (`[14.2, 0, -5.6]`),
 * featuring a rotating creature turntable pedestal, studio mirror, and hat/accessory rack.
 */
export const WORKSHOP_WARDROBE_STAGE = {
  id: 'workshop-wardrobe-stage-1',
  position: [14.2, 0, -5.6] as Vec3,
  size: [2.4, 2.2, 1.5] as Vec3,
  interactionRadius: 3.4
} as const;

/**
 * Dynamic Trophy & Milestone Gallery mounted along the Workshop East wall (`X = 17.45`),
 * facing West (`-X`) into the room.
 */
export const WORKSHOP_TROPHY_CASE = {
  id: 'workshop-trophy-case-1',
  position: [17.45, 0, -3.0] as Vec3,
  size: [0.85, 2.2, 3.4] as Vec3,
  interactionRadius: 3.4
} as const;

/**
 * Craft Workbench & Desk Decor Showcase along the Workshop South wall (`[12.6, 0, 0.35]`),
 * facing North (`-Z`) with pegboard tools, paint jars, and miniature desk accessory samples.
 */
export const WORKSHOP_CRAFT_BENCH = {
  id: 'workshop-craft-bench-1',
  position: [12.6, 0, 0.35] as Vec3,
  size: [2.6, 1.9, 0.9] as Vec3,
  interactionRadius: 3.2
} as const;

/**
 * Hiring & Blueprint Bulletin Board mounted on the Workshop North-West wall (`[10.4, 1.55, -6.86]`),
 * facing South (`+Z`) near the Workshop doorway.
 */
export const WORKSHOP_HIRING_BOARD = {
  id: 'workshop-hiring-board-1',
  position: [10.4, 1.55, -6.86] as Vec3,
  size: [2.2, 1.4, 0.16] as Vec3,
  interactionRadius: 3.2
} as const;

export const WORKSHOP_CORNER_PLANTS: readonly { id: string; position: Vec3; radius: number }[] = [
  { id: 'workshop-plant-sw', position: [8.7, 0, 0.25], radius: 0.34 },
  { id: 'workshop-plant-se', position: [17.2, 0, 0.25], radius: 0.34 }
] as const;

/** Oval conference table and chairs in the Conference Room (center [-13, 0, -2]). */
export const CONFERENCE_TABLE = {
  id: 'conference-table-1',
  position: [-13, 0, -2] as Vec3,
  size: [3.2, 0.76, 1.8] as Vec3
} as const;

export interface ConferenceChairDef {
  id: string;
  position: Vec3;
  rotationDeg: number;
}

export const CONFERENCE_CHAIRS: readonly ConferenceChairDef[] = [
  { id: 'conference-chair-1', position: [-14.0, 0, -3.25], rotationDeg: 0 },
  { id: 'conference-chair-2', position: [-12.0, 0, -3.25], rotationDeg: 0 },
  { id: 'conference-chair-3', position: [-14.0, 0, -0.75], rotationDeg: 180 },
  { id: 'conference-chair-4', position: [-12.0, 0, -0.75], rotationDeg: 180 },
  { id: 'conference-chair-head-east', position: [-10.9, 0, -2.0], rotationDeg: -90 },
  { id: 'conference-chair-head-west', position: [-15.1, 0, -2.0], rotationDeg: 90 }
];

/** 16:9 widescreen cinema projector screen mounted on the Cinema Room west wall (X = -18.0), facing +X. */
export const PROJECTOR_SCREEN = {
  id: 'projector-screen-1',
  position: [-17.92, 1.72, -2.0] as Vec3,
  /** Full size: x thickness, y height (2.34m), z width (4.16m => 16:9 widescreen). */
  size: [0.14, 2.34, 4.16] as Vec3
} as const;

export interface SeatAnchor {
  id: string;
  /** Camera position (world XYZ) when seated. */
  seatCameraPos: Vec3;
  /** Initial camera yaw (rad) when sitting down. */
  seatYaw: number;
  /** Initial camera pitch (rad) when sitting down. */
  seatPitch: number;
  /** Safe standing spot (world XYZ, floor Y) when exiting seated mode. */
  standPosition: Vec3;
}

export interface CinemaSeatDef extends SeatAnchor {
  position: Vec3;
  rotationDeg: number;
  row: 1 | 2;
  /** Full bounding size [x, y, z] for interaction targeting. */
  size: Vec3;
  interactionRadius: number;
}

function createCinemaSeat(id: string, position: Vec3, row: 1 | 2): CinemaSeatDef {
  const [x, y, z] = position;
  const seatCameraPos: Vec3 = [x - 0.04, y + 1.24, z];
  const dx = PROJECTOR_SCREEN.position[0] - seatCameraPos[0];
  const dy = PROJECTOR_SCREEN.position[1] - seatCameraPos[1];
  const dz = PROJECTOR_SCREEN.position[2] - seatCameraPos[2];
  const horiz = Math.hypot(dx, dz);
  return {
    id,
    position,
    rotationDeg: -90,
    row,
    size: [0.84, 1.14, 0.84],
    interactionRadius: 2.6,
    seatCameraPos,
    seatYaw: Math.atan2(-dx, -dz),
    seatPitch: Math.atan2(dy, horiz),
    // Row 1 exits to the open floor in front of Row 1; Row 2 exits to the flat walkway between rows.
    standPosition: [row === 1 ? -14.65 : -12.66, 0, z]
  };
}

/** Two rows of plush crimson cinema recliners facing the West screen (-X), with a center aisle at Z = -2.0. */
export const CINEMA_SEATS: readonly CinemaSeatDef[] = [
  // Front row (floor level, Y = 0)
  createCinemaSeat('cinema-seat-r1-1', [-13.6, 0, -3.9], 1),
  createCinemaSeat('cinema-seat-r1-2', [-13.6, 0, -2.9], 1),
  createCinemaSeat('cinema-seat-r1-3', [-13.6, 0, -1.1], 1),
  createCinemaSeat('cinema-seat-r1-4', [-13.6, 0, -0.1], 1),
  // Back row (elevated on 0.24m risers, Y = 0.24)
  createCinemaSeat('cinema-seat-r2-1', [-11.3, 0.24, -3.9], 2),
  createCinemaSeat('cinema-seat-r2-2', [-11.3, 0.24, -2.9], 2),
  createCinemaSeat('cinema-seat-r2-3', [-11.3, 0.24, -1.1], 2),
  createCinemaSeat('cinema-seat-r2-4', [-11.3, 0.24, -0.1], 2)
];

/** Split wooden theater risers for back-row seating, leaving the center aisle (Z = -2.0) flat & walkable. */
export const CINEMA_RISERS = [
  {
    id: 'cinema-riser-north',
    position: [-11.3, 0.12, -3.45] as Vec3,
    size: [1.7, 0.24, 2.2] as Vec3
  },
  {
    id: 'cinema-riser-south',
    position: [-11.3, 0.12, -0.55] as Vec3,
    size: [1.7, 0.24, 2.2] as Vec3
  }
] as const;

/** Wall-mounted Theater Dimmer Switch inside the Cinema Room East wall next to the entrance door. */
export const CINEMA_DIMMER_SWITCH = {
  id: 'cinema-dimmer-switch-1',
  position: [-8.06, 1.35, -0.55] as Vec3,
  /** Full size: x thickness, y height, z width. */
  size: [0.06, 0.24, 0.16] as Vec3,
  interactionRadius: 2.8
} as const;

export const PROJECTOR_SLIDES = [
  'PR Dashboard',
  'Active Swarm Tasks',
  'Backend Diagnostics'
] as const;

export type ProjectorSlideTitle = (typeof PROJECTOR_SLIDES)[number];

/**
 * Interactive widescreen dry-erase whiteboard relocated to the Main Open Office South wall
 * (`whiteboard-conference-1`) at `[0.5, 1.6, 5.95]` facing North (`[0, Math.PI, 0]`)
 * between the Personal Office door (`X = -4`) and the Breakroom door (`X = +5`).
 */
export const CONFERENCE_WHITEBOARD = {
  id: 'whiteboard-conference-1',
  position: [0.5, 1.6, 5.95] as Vec3,
  rotation: [0, Math.PI, 0] as Vec3,
  /** Full size: [width (2.8m), height (1.4m), depth (0.08m)] — 2:1 widescreen dry-erase proportion. */
  size: [2.8, 1.4, 0.08] as Vec3,
  interactionRadius: 2.8
} as const;

/** Ceiling-mounted projector unit aimed `-X` toward the Conference Room West wall projector screen. */
export const CONFERENCE_CEILING_PROJECTOR = {
  id: 'conference-ceiling-projector-1',
  position: [-11.8, 2.88, -2.0] as Vec3,
  size: [0.44, 0.16, 0.36] as Vec3
} as const;

/** Interactive conference speakerphone puck in the center of `conference-table-1`. */
export const CONFERENCE_SPEAKERPHONE = {
  id: 'conference-speakerphone-1',
  position: [-13.0, 0.76, -2.0] as Vec3,
  size: [0.34, 0.08, 0.34] as Vec3,
  interactionRadius: 2.8
} as const;

export interface ConferenceCornerPlantDef {
  id: string;
  position: Vec3;
  radius: number;
  height: number;
  variant: 'fiddle' | 'snake';
  potColor: string;
  foliageColor: string;
}

/** Three tall potted plants in the open corners of the Conference Room (NW, NE, SE). */
export const CONFERENCE_CORNER_PLANTS: readonly ConferenceCornerPlantDef[] = [
  {
    id: 'conference-plant-nw',
    position: [-17.15, 0, -5.65],
    radius: 0.42,
    height: 1.75,
    variant: 'fiddle',
    potColor: '#d97706',
    foliageColor: '#2d9d78'
  },
  {
    id: 'conference-plant-ne',
    position: [-8.85, 0, -5.65],
    radius: 0.42,
    height: 1.65,
    variant: 'fiddle',
    potColor: '#e07a5f',
    foliageColor: '#34a853'
  },
  {
    id: 'conference-plant-se',
    position: [-8.85, 0, 1.65],
    radius: 0.38,
    height: 1.25,
    variant: 'snake',
    potColor: '#cbd5e1',
    foliageColor: '#10b981'
  }
];

/* ---------------- Breakroom & Cafe Props (P18.4) ---------------- */

/** Interactable Breakroom espresso bar & coffee maker (`breakroom-coffee-1`). */
export const BREAKROOM_COFFEE = {
  id: 'breakroom-coffee-1',
  position: [1.6, 0, 8.2] as Vec3,
  size: [1.3, 1.35, 0.65] as Vec3
} as const;

/** Breakroom water cooler stand (`breakroom-water-cooler-1`). */
export const BREAKROOM_WATER_COOLER = {
  id: 'breakroom-water-cooler-1',
  position: [8.4, 0, 8.2] as Vec3,
  size: [0.55, 1.35, 0.55] as Vec3
} as const;

export interface BreakroomBeanbagDef {
  id: 'breakroom-beanbag-1' | 'breakroom-beanbag-2';
  position: Vec3;
  radius: number;
  height: number;
  color: string;
  accentColor: string;
  rotationDeg: number;
}

export const BREAKROOM_BEANBAGS: readonly BreakroomBeanbagDef[] = [
  {
    id: 'breakroom-beanbag-1',
    position: [3.2, 0, 12.6],
    radius: 0.62,
    height: 0.52,
    color: '#ff8fab',
    accentColor: '#ffb3c6',
    rotationDeg: 20
  },
  {
    id: 'breakroom-beanbag-2',
    position: [6.8, 0, 12.6],
    radius: 0.62,
    height: 0.52,
    color: '#7bdff2',
    accentColor: '#b2f7ef',
    rotationDeg: -20
  }
];

/** Temporary 30-second caffeinated player buff (+20% walk speed). */
export const CAFFEINATED_BUFF_DURATION_MS = 30_000;
export const CAFFEINATED_SPEED_MULTIPLIER = 1.2;

/** Temporary 20-second Sugar Rush buff (+15% walk speed) from the Breakroom vending machine. */
export const SUGAR_RUSH_BUFF_DURATION_MS = 20_000;
export const SUGAR_RUSH_SPEED_MULTIPLIER = 1.15;

export interface VendingSnackItem {
  id: string;
  label: string;
  emoji: string;
  color: string;
}

export const VENDING_SNACK_ITEMS: readonly VendingSnackItem[] = [
  { id: 'matcha-can', label: 'Iced Matcha Can', emoji: '🍵', color: '#34d399' },
  { id: 'pixel-chips', label: 'Pixel Sea-Salt Chips', emoji: '🥨', color: '#fbbf24' },
  { id: 'berry-soda', label: 'Sparkling Berry Soda', emoji: '🥤', color: '#f472b6' },
  { id: 'choco-bar', label: 'Dark Choco Bar', emoji: '🍫', color: '#a16207' }
] as const;

/** Interactable Snack & Drink Vending Machine along the Breakroom West wall, facing +X. */
export const BREAKROOM_VENDING_MACHINE = {
  id: 'breakroom-vending-1',
  position: [0.02, 0, 11.2] as Vec3,
  size: [0.85, 1.95, 1.05] as Vec3,
  interactionRadius: 2.6
} as const;

/** Warm coffee-cup + "CAFE" neon sign mounted on the Breakroom West wall, facing +X. */
export const BREAKROOM_NEON_SIGN = {
  id: 'breakroom-neon-cafe',
  position: [-0.44, 2.05, 9.35] as Vec3,
  rotationY: Math.PI / 2,
  size: [0.06, 0.65, 1.15] as Vec3
} as const;

/**
 * Wall-mounted retro/cartoon television on the Breakroom South wall (`tv-breakroom-1`),
 * facing North toward the beanbag lounge (P19.1).
 */
export const BREAKROOM_TV = {
  id: 'tv-breakroom-1',
  position: [5.0, 1.85, 14.85] as Vec3,
  rotation: [0, 0, 0] as Vec3,
  /** Full size: [width (1.5m), height (0.95m), depth (0.22m)] — 16:9 widescreen with chunky bezel. */
  size: [1.5, 0.95, 0.22] as Vec3,
  interactionRadius: 3.0
} as const;

export type ArcadeGameId = 'snake' | 'breakout';

export interface BreakroomArcadeMachineDef {
  id: 'breakroom-arcade-1' | 'breakroom-arcade-2';
  game: ArcadeGameId;
  title: string;
  position: Vec3;
  rotationY: number;
  size: Vec3;
  cabinetColor: string;
  accentColor: string;
  marqueeColor: string;
  interactionRadius: number;
}

/**
 * 2 retro arcade cabinets along the Breakroom's East wall (left wall when entering from Main Office),
 * facing -X into the room and clear of the water cooler and beanbags.
 */
export const BREAKROOM_ARCADE_MACHINES: readonly BreakroomArcadeMachineDef[] = [
  {
    id: 'breakroom-arcade-1',
    game: 'snake',
    title: 'NEON SNAKE',
    position: [9.95, 0, 10.7],
    rotationY: -Math.PI / 2,
    size: [0.76, 1.85, 0.72],
    cabinetColor: '#3b82f6',
    accentColor: '#38bdf8',
    marqueeColor: '#0ea5e9',
    interactionRadius: 2.6
  },
  {
    id: 'breakroom-arcade-2',
    game: 'breakout',
    title: 'PIXEL BREAKER',
    position: [9.95, 0, 12.1],
    rotationY: -Math.PI / 2,
    size: [0.76, 1.85, 0.72],
    cabinetColor: '#ec4899',
    accentColor: '#fbbf24',
    marqueeColor: '#f43f5e',
    interactionRadius: 2.6
  }
];

/* ---------------- Outdoor Patio & Rooftop Garden Props (P20.3) ---------------- */

export interface PatioPlanterBoxDef {
  id: string;
  position: Vec3;
  size: Vec3;
  foliageColor: string;
  blossomColor: string;
}

/** 4 corner and edge planter boxes on the Outdoor Patio containing shrubbery and miniature flowering trees. */
export const PATIO_PLANTERS: readonly PatioPlanterBoxDef[] = [
  {
    id: 'patio-planter-nw',
    position: [-5.1, 0, -14.1],
    size: [1.1, 0.65, 1.1],
    foliageColor: '#10b981',
    blossomColor: '#fbcfe8'
  },
  {
    id: 'patio-planter-ne',
    position: [5.1, 0, -14.1],
    size: [1.1, 0.65, 1.1],
    foliageColor: '#059669',
    blossomColor: '#fde047'
  },
  {
    id: 'patio-planter-sw',
    position: [-5.1, 0, -7.9],
    size: [1.1, 0.65, 1.1],
    foliageColor: '#34d399',
    blossomColor: '#bae6fd'
  },
  {
    id: 'patio-planter-se',
    position: [5.1, 0, -7.9],
    size: [1.1, 0.65, 1.1],
    foliageColor: '#10b981',
    blossomColor: '#fbcfe8'
  }
];

export interface PatioPicnicTableDef {
  id: string;
  position: Vec3;
  size: Vec3;
  umbrellaColor: string;
  umbrellaAccentColor: string;
  rotationDeg: number;
}

/** 2 wooden outdoor picnic tables with attached benches and pastel canvas sun umbrellas. */
export const PATIO_PICNIC_TABLES: readonly PatioPicnicTableDef[] = [
  {
    id: 'patio-table-1',
    position: [-3.5, 0, -11],
    size: [1.6, 0.76, 1.5],
    umbrellaColor: '#ff8fab',
    umbrellaAccentColor: '#ffe5ec',
    rotationDeg: 0
  },
  {
    id: 'patio-table-2',
    position: [3.5, 0, -11],
    size: [1.6, 0.76, 1.5],
    umbrellaColor: '#7bdff2',
    umbrellaAccentColor: '#e0fbfc',
    rotationDeg: 0
  }
];

/** Wall-mounted RGB perimeter light touch pad on the shared west-wall smart panel, facing +X. */
export const RGB_LIGHT_SWITCH = {
  id: 'rgb-light-switch',
  position: [-6.94, 1.35, 2.38] as Vec3,
  /** Full size (x thickness, y height, z width). */
  size: [0.06, 0.22, 0.16] as Vec3,
  interactionRadius: 2.8
} as const;

export interface CornerSpeakerSpec {
  readonly id: string;
  readonly position: Vec3;
  readonly rotY: number;
}

/** Four wall/ceiling-mounted corner speakers in the Main Open Office, angled toward room center. */
export const OFFICE_CORNER_SPEAKERS: readonly CornerSpeakerSpec[] = [
  { id: 'speaker-main-nw', position: [-6.65, 2.68, -5.65], rotY: Math.PI / 4 },
  { id: 'speaker-main-ne', position: [6.65, 2.68, -5.65], rotY: -Math.PI / 4 },
  { id: 'speaker-main-se', position: [6.65, 2.68, 5.65], rotY: (-3 * Math.PI) / 4 },
  { id: 'speaker-main-sw', position: [-6.65, 2.68, 5.65], rotY: (3 * Math.PI) / 4 }
] as const;

/** Wall-mounted office speaker touch pad on the shared west-wall smart panel beside the RGB pad. */
export const OFFICE_SPEAKER_SWITCH = {
  id: 'office-speaker-switch',
  position: [-6.94, 1.35, 2.62] as Vec3,
  /** Full size (x thickness, y height, z width). */
  size: [0.06, 0.22, 0.16] as Vec3,
  interactionRadius: 2.8
} as const;

/** Static interactable prop registry across all office rooms. */
export const INTERACTABLES = {
  TASK_BOARD,
  WORKSHOP_WARDROBE_STAGE,
  WORKSHOP_TROPHY_CASE,
  WORKSHOP_CRAFT_BENCH,
  WORKSHOP_HIRING_BOARD,
  PROJECTOR_SCREEN,
  BREAKROOM_COFFEE,
  BREAKROOM_VENDING_MACHINE,
  BREAKROOM_TV,
  CONFERENCE_WHITEBOARD,
  CONFERENCE_SPEAKERPHONE,
  CINEMA_DIMMER_SWITCH,
  RGB_LIGHT_SWITCH,
  OFFICE_SPEAKER_SWITCH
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

export function isPointInAnyRoom(x: number, z: number, margin = 0): boolean {
  for (const room of ROOMS) {
    const [cx, , cz] = room.center;
    const [w, d] = room.size;
    if (
      Math.abs(x - cx) <= w / 2 + margin &&
      Math.abs(z - cz) <= d / 2 + margin
    ) {
      return true;
    }
  }
  for (const door of DOORWAYS) {
    const [dx, , dz] = door.position;
    const isEastWest = door.rotationDeg === 90 || door.rotationDeg === 270;
    const halfX = (isEastWest ? 1.5 : door.width / 2) + margin;
    const halfZ = (isEastWest ? door.width / 2 : 1.5) + margin;
    if (Math.abs(x - dx) <= halfX && Math.abs(z - dz) <= halfZ) {
      return true;
    }
  }
  return false;
}

export function isOutOfBounds(p: { x: number; y: number; z: number }): boolean {
  if (
    !Number.isFinite(p.x + p.y + p.z) ||
    p.x < WORLD_BOUNDS.minX ||
    p.x > WORLD_BOUNDS.maxX ||
    p.z < WORLD_BOUNDS.minZ ||
    p.z > WORLD_BOUNDS.maxZ ||
    p.y < WORLD_BOUNDS.minY ||
    p.y > WORLD_BOUNDS.maxY
  ) {
    return true;
  }
  return !isPointInAnyRoom(p.x, p.z, ROOM.boundsMargin);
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
  for (const prop of [WORKSHOP_WARDROBE_STAGE, WORKSHOP_TROPHY_CASE, WORKSHOP_CRAFT_BENCH]) {
    if (
      Math.abs(x - prop.position[0]) <= prop.size[0] / 2 + margin &&
      Math.abs(z - prop.position[2]) <= prop.size[2] / 2 + margin
    ) {
      return true;
    }
  }
  for (const plant of WORKSHOP_CORNER_PLANTS) {
    if (Math.hypot(x - plant.position[0], z - plant.position[2]) <= plant.radius + margin) {
      return true;
    }
  }
  if (
    Math.abs(x - CONFERENCE_TABLE.position[0]) <= CONFERENCE_TABLE.size[0] / 2 + margin &&
    Math.abs(z - CONFERENCE_TABLE.position[2]) <= CONFERENCE_TABLE.size[2] / 2 + margin
  ) {
    return true;
  }
  if (
    Math.abs(x - BREAKROOM_COFFEE.position[0]) <= BREAKROOM_COFFEE.size[0] / 2 + margin &&
    Math.abs(z - BREAKROOM_COFFEE.position[2]) <= BREAKROOM_COFFEE.size[2] / 2 + margin
  ) {
    return true;
  }
  if (
    Math.abs(x - BREAKROOM_WATER_COOLER.position[0]) <= BREAKROOM_WATER_COOLER.size[0] / 2 + margin &&
    Math.abs(z - BREAKROOM_WATER_COOLER.position[2]) <= BREAKROOM_WATER_COOLER.size[2] / 2 + margin
  ) {
    return true;
  }
  if (
    Math.abs(x - BREAKROOM_VENDING_MACHINE.position[0]) <=
      BREAKROOM_VENDING_MACHINE.size[0] / 2 + margin &&
    Math.abs(z - BREAKROOM_VENDING_MACHINE.position[2]) <=
      BREAKROOM_VENDING_MACHINE.size[2] / 2 + margin
  ) {
    return true;
  }
  for (const plant of CONFERENCE_CORNER_PLANTS) {
    if (Math.hypot(x - plant.position[0], z - plant.position[2]) <= plant.radius + margin) {
      return true;
    }
  }
  for (const arcade of BREAKROOM_ARCADE_MACHINES) {
    if (
      Math.abs(x - arcade.position[0]) <= arcade.size[2] / 2 + margin &&
      Math.abs(z - arcade.position[2]) <= arcade.size[0] / 2 + margin
    ) {
      return true;
    }
  }
  for (const planter of PATIO_PLANTERS) {
    if (
      Math.abs(x - planter.position[0]) <= planter.size[0] / 2 + margin &&
      Math.abs(z - planter.position[2]) <= planter.size[2] / 2 + margin
    ) {
      return true;
    }
  }
  if (
    Math.abs(x - CAT_HOUSE_CONFIG.housePosition[0]) <= CAT_HOUSE_FOOTPRINT.halfX + margin &&
    Math.abs(z - CAT_HOUSE_CONFIG.housePosition[2]) <= CAT_HOUSE_FOOTPRINT.halfZ + margin
  ) {
    return true;
  }
  if (
    Math.abs(x - DOG_BED_CONFIG.bedPosition[0]) <= DOG_BED_FOOTPRINT.halfX + margin &&
    Math.abs(z - DOG_BED_CONFIG.bedPosition[2]) <= DOG_BED_FOOTPRINT.halfZ + margin
  ) {
    return true;
  }
  if (
    Math.abs(x - PERSONAL_DESK.position[0]) <= PERSONAL_DESK.size[0] / 2 + margin &&
    Math.abs(z - PERSONAL_DESK.position[2]) <= PERSONAL_DESK.size[2] / 2 + margin
  ) {
    return true;
  }
  if (
    Math.abs(x - PERSONAL_BOOKSHELF.position[0]) <= PERSONAL_BOOKSHELF.size[0] / 2 + margin &&
    Math.abs(z - PERSONAL_BOOKSHELF.position[2]) <= PERSONAL_BOOKSHELF.size[2] / 2 + margin
  ) {
    return true;
  }
  if (
    Math.abs(x - PERSONAL_VINYL_CONSOLE.position[0]) <= PERSONAL_VINYL_CONSOLE.size[0] / 2 + margin &&
    Math.abs(z - PERSONAL_VINYL_CONSOLE.position[2]) <= PERSONAL_VINYL_CONSOLE.size[2] / 2 + margin
  ) {
    return true;
  }
  if (
    Math.abs(x - PERSONAL_LOUNGE_CHAIR.position[0]) <= PERSONAL_LOUNGE_CHAIR.size[0] / 2 + margin &&
    Math.abs(z - PERSONAL_LOUNGE_CHAIR.position[2]) <= PERSONAL_LOUNGE_CHAIR.size[2] / 2 + margin
  ) {
    return true;
  }
  return false;
}

/* ---------------- Personal Office Props & Layout ---------------- */

/** Panoramic rain-view window on the Personal Office south wall (Z = 15, centered at local cx = 0). */
export const PERSONAL_OFFICE_WINDOW = {
  cx: 0,
  width: 3.6,
  sillHeight: 0.9,
  height: 1.5
} as const;

/** Executive creator desk flush against the west accent wall of the Personal Office (facing +X). */
export const PERSONAL_DESK = {
  id: 'personal-desk-1',
  position: [-10.025, 0, 11.2] as Vec3,
  size: [0.95, 0.76, 2.2] as Vec3,
  interactionRadius: 2.6
} as const;

/** Ergonomic high-back chair paired with the Personal Desk; defines smooth sit-down camera anchors. */
export const PERSONAL_CHAIR = {
  id: 'personal-chair-1',
  position: [-8.925, 0, 11.2] as Vec3,
  size: [0.68, 1.15, 0.68] as Vec3,
  /** Camera position (world XYZ) when seated at the desk. */
  seatCameraPos: [-8.855, 1.24, 11.2] as Vec3,
  /** Camera yaw (rad) looking west (-X) straight at the ultrawide monitor. */
  seatYaw: Math.PI / 2,
  /** Camera pitch (rad) slightly angled toward the monitor center. */
  seatPitch: -0.04,
  /** Safe standing spot behind the chair when exiting seated mode. */
  standPosition: [-7.925, 0, 11.2] as Vec3,
  interactionRadius: 2.6
} as const;

/** Ultrawide curved personal monitor on top of the Personal Desk. */
export const PERSONAL_MONITOR = {
  id: 'personal-monitor-1',
  position: [-10.195, 1.16, 11.2] as Vec3,
  size: [0.24, 0.56, 1.26] as Vec3,
  interactionRadius: 2.8
} as const;

/** Study bookshelf along the Personal Office north wall (west of door-personal), matching Main Office proportions. */
export const PERSONAL_BOOKSHELF = {
  id: 'personal-bookshelf-1',
  position: [-8.4, 1.0, 7.25] as Vec3,
  size: [2.0, 2.0, 0.4] as Vec3
} as const;

/** Mid-century wooden credenza + spinning Vinyl Turntable in the north-east corner. */
export const PERSONAL_VINYL_CONSOLE = {
  id: 'personal-vinyl-1',
  position: [-2.35, 0, 7.75] as Vec3,
  size: [1.3, 0.95, 0.65] as Vec3,
  interactionRadius: 2.6
} as const;

/** Wall-mounted mini basketball hoop on the east wall of the Personal Office. */
export const PERSONAL_BASKETBALL_HOOP = {
  id: 'personal-hoop-1',
  position: [-1.62, 1.85, 10.6] as Vec3,
  size: [0.45, 0.85, 0.9] as Vec3,
  rimPosition: [-1.92, 1.68, 10.6] as Vec3,
  interactionRadius: 4.5
} as const;

/** Pickable & throwable basketball resting in the Personal Office. */
export const PERSONAL_BASKETBALL = {
  id: 'personal-basketball-1',
  spawnPosition: [-4.2, 0.14, 10.6] as Vec3,
  radius: 0.13,
  interactionRadius: 2.8
} as const;

/** Plush reading armchair in the South-East Cozy Lounge Corner. */
export const PERSONAL_LOUNGE_CHAIR = {
  id: 'personal-lounge-chair-1',
  position: [-3.15, 0, 13.55] as Vec3,
  size: [1.05, 0.95, 1.05] as Vec3
} as const;

/** Warm brass floor lamp beside the Cozy Lounge armchair. */
export const PERSONAL_FLOOR_LAMP = {
  id: 'personal-floor-lamp-1',
  position: [-2.12, 0, 14.15] as Vec3,
  size: [0.42, 1.85, 0.42] as Vec3,
  interactionRadius: 2.6
} as const;

/** VIP Pet Cushion in the Personal Office where the Office Cat & Dog can visit and nap. */
export const PERSONAL_VIP_PET_BED = {
  id: 'personal-vip-pet-bed-1',
  position: [-4.95, 0, 13.75] as Vec3,
  size: [0.95, 0.16, 0.75] as Vec3
} as const;

/** Hallway "Do Not Disturb" sign on the Main Office side of door-personal. */
export const PERSONAL_DND_SIGN = {
  id: 'personal-dnd-sign-1',
  position: [-2.75, 1.48, 5.93] as Vec3,
  size: [0.36, 0.2, 0.08] as Vec3,
  interactionRadius: 2.6
} as const;

/** Clickable Desk Fidgets & Toys on the Personal Desk surface (Y = 0.76). */
export const PERSONAL_FIDGET_CRADLE = {
  id: 'personal-fidget-cradle',
  position: [-9.925, 0.76, 10.36] as Vec3,
  size: [0.24, 0.26, 0.28] as Vec3,
  interactionRadius: 2.6
} as const;

export const PERSONAL_FIDGET_LAVA = {
  id: 'personal-fidget-lava',
  position: [-10.155, 0.76, 12.06] as Vec3,
  size: [0.2, 0.44, 0.2] as Vec3,
  interactionRadius: 2.6
} as const;

export const PERSONAL_FIDGET_DUCK = {
  id: 'personal-fidget-duck',
  position: [-9.795, 0.76, 11.78] as Vec3,
  size: [0.18, 0.18, 0.18] as Vec3,
  interactionRadius: 2.6
} as const;
