/**
 * 2D/3D Waypoint Navigation Graph, A* Pathfinder, Creature Autonomous State Machine,
 * and Breakroom Caffeinated Speed Buff Store (P18.4).
 *
 * Pure data and math logic with zero Three.js or React imports so it is 100% unit-testable in Node.
 */
import type { Agent, Task } from '@creature/shared';
import type { VisualAgentStatus } from '../domain/creatures.js';
import { soundEngine, type SoundEngine } from '../audio/soundEngine.js';
import {
  BREAKROOM_TV,
  CAFFEINATED_BUFF_DURATION_MS,
  CAFFEINATED_SPEED_MULTIPLIER,
  PATIO_PICNIC_TABLES,
  PATIO_PLANTERS,
  PLAYER,
  ROOMS,
  SUGAR_RUSH_BUFF_DURATION_MS,
  SUGAR_RUSH_SPEED_MULTIPLIER,
  VENDING_SNACK_ITEMS,
  isPointInAnyRoom,
  pointInsideFurniture,
  type RoomDef,
  type Vec3,
  type VendingSnackItem
} from './worldConfig.js';
import { getTvChannelSpec, type TvChannelId } from './tv/TvChannelManager.js';

export type NavNodeId =
  | 'desk-1-seat'
  | 'desk-2-seat'
  | 'desk-3-seat'
  | 'desk-4-seat'
  | 'office-center-north'
  | 'office-center-south'
  | 'doorway-breakroom-in'
  | 'doorway-breakroom-out'
  | 'doorway-workshop-in'
  | 'doorway-workshop-out'
  | 'doorway-conference-in'
  | 'doorway-conference-out'
  | 'breakroom-coffee-station'
  | 'breakroom-water-cooler'
  | 'breakroom-beanbag-1'
  | 'breakroom-beanbag-2'
  | 'conference-chair-1'
  | 'conference-chair-2'
  | 'conference-chair-3'
  | 'conference-chair-4'
  | 'patio-entrance'
  | 'patio-center'
  | 'patio-table-west'
  | 'patio-table-east'
  | 'patio-railing-north';

export type PatioCompanionSlotAlias = 'patio-table-1' | 'patio-table-2' | 'patio-railing-1';

export type NavNodeOrAliasId = NavNodeId | 'desk-1' | 'desk-2' | 'desk-3' | 'desk-4' | 'office-center' | PatioCompanionSlotAlias;

export interface NavNode {
  id: NavNodeId;
  roomId: RoomDef['id'];
  position: Vec3;
  neighbors: readonly NavNodeId[];
  /** Default facing yaw (radians around Y) when seated or standing at rest at this node. */
  restingRotationRad: number;
}

/**
 * Pure-data graph of named waypoints spanning Main Office, Breakroom, Conference Room,
 * Creature Workshop doorways, and the Outdoor Patio & Rooftop Garden (P18.4 + P20.4).
 * Every connected edge is verified free of wall and furniture clipping.
 */
export const NAV_NODES: readonly NavNode[] = [
  {
    id: 'desk-1-seat',
    roomId: 'main',
    position: [-4, 0, -3.9],
    neighbors: ['desk-2-seat', 'office-center-north', 'patio-entrance'],
    restingRotationRad: 0
  },
  {
    id: 'desk-2-seat',
    roomId: 'main',
    position: [0, 0, -3.9],
    neighbors: ['desk-1-seat', 'desk-3-seat', 'patio-entrance'],
    restingRotationRad: 0
  },
  {
    id: 'desk-3-seat',
    roomId: 'main',
    position: [4, 0, -3.9],
    neighbors: ['desk-2-seat', 'office-center-north', 'patio-entrance'],
    restingRotationRad: 0
  },
  {
    id: 'desk-4-seat',
    roomId: 'main',
    position: [-4, 0, 2.9],
    neighbors: ['office-center-south'],
    restingRotationRad: Math.PI
  },
  {
    id: 'office-center-north',
    roomId: 'main',
    position: [0, 0, -1.2],
    neighbors: [
      'desk-1-seat',
      'desk-3-seat',
      'office-center-south',
      'doorway-conference-in',
      'doorway-workshop-in'
    ],
    restingRotationRad: 0
  },
  {
    id: 'office-center-south',
    roomId: 'main',
    position: [0, 0, 3.4],
    neighbors: ['desk-4-seat', 'office-center-north', 'doorway-breakroom-in'],
    restingRotationRad: 0
  },
  {
    id: 'doorway-breakroom-in',
    roomId: 'main',
    position: [5.0, 0, 4.8],
    neighbors: ['office-center-south', 'doorway-breakroom-out', 'doorway-workshop-in'],
    restingRotationRad: 0
  },
  {
    id: 'doorway-breakroom-out',
    roomId: 'breakroom',
    position: [5.0, 0, 7.6],
    neighbors: [
      'doorway-breakroom-in',
      'breakroom-coffee-station',
      'breakroom-water-cooler',
      'breakroom-beanbag-1',
      'breakroom-beanbag-2'
    ],
    restingRotationRad: 0
  },
  {
    id: 'doorway-workshop-in',
    roomId: 'main',
    position: [5.6, 0, -2.4],
    neighbors: ['office-center-north', 'doorway-breakroom-in', 'doorway-workshop-out'],
    restingRotationRad: Math.PI / 2
  },
  {
    id: 'doorway-workshop-out',
    roomId: 'workshop',
    position: [8.4, 0, -3.0],
    neighbors: ['doorway-workshop-in'],
    restingRotationRad: Math.PI / 2
  },
  {
    id: 'doorway-conference-in',
    roomId: 'main',
    position: [-5.8, 0, -2.0],
    neighbors: ['office-center-north', 'doorway-conference-out'],
    restingRotationRad: -Math.PI / 2
  },
  {
    id: 'doorway-conference-out',
    roomId: 'conference',
    position: [-8.4, 0, -2.0],
    neighbors: ['doorway-conference-in', 'conference-chair-2', 'conference-chair-4'],
    restingRotationRad: -Math.PI / 2
  },
  {
    id: 'breakroom-coffee-station',
    roomId: 'breakroom',
    position: [1.6, 0, 9.4],
    neighbors: ['doorway-breakroom-out', 'breakroom-beanbag-1'],
    restingRotationRad: Math.PI
  },
  {
    id: 'breakroom-water-cooler',
    roomId: 'breakroom',
    position: [8.4, 0, 9.4],
    neighbors: ['doorway-breakroom-out', 'breakroom-beanbag-2'],
    restingRotationRad: Math.PI
  },
  {
    id: 'breakroom-beanbag-1',
    roomId: 'breakroom',
    position: [3.2, 0, 12.6],
    neighbors: ['doorway-breakroom-out', 'breakroom-coffee-station', 'breakroom-beanbag-2'],
    restingRotationRad: Math.PI
  },
  {
    id: 'breakroom-beanbag-2',
    roomId: 'breakroom',
    position: [6.8, 0, 12.6],
    neighbors: ['doorway-breakroom-out', 'breakroom-water-cooler', 'breakroom-beanbag-1'],
    restingRotationRad: Math.PI
  },
  {
    id: 'conference-chair-1',
    roomId: 'conference',
    position: [-14.0, 0, -3.25],
    neighbors: ['conference-chair-2'],
    restingRotationRad: 0
  },
  {
    id: 'conference-chair-2',
    roomId: 'conference',
    position: [-12.0, 0, -3.25],
    neighbors: ['doorway-conference-out', 'conference-chair-1'],
    restingRotationRad: 0
  },
  {
    id: 'conference-chair-3',
    roomId: 'conference',
    position: [-14.0, 0, -0.75],
    neighbors: ['conference-chair-4'],
    restingRotationRad: Math.PI
  },
  {
    id: 'conference-chair-4',
    roomId: 'conference',
    position: [-12.0, 0, -0.75],
    neighbors: ['doorway-conference-out', 'conference-chair-3'],
    restingRotationRad: Math.PI
  },
  {
    id: 'patio-entrance',
    roomId: 'patio',
    position: [0, 0, -6.8],
    neighbors: ['desk-1-seat', 'desk-2-seat', 'desk-3-seat', 'patio-center'],
    restingRotationRad: 0
  },
  {
    id: 'patio-center',
    roomId: 'patio',
    position: [0, 0, -10.5],
    neighbors: [
      'patio-entrance',
      'patio-table-west',
      'patio-table-east',
      'patio-railing-north'
    ],
    restingRotationRad: 0
  },
  {
    id: 'patio-table-west',
    roomId: 'patio',
    position: [-3.2, 0, -11.0],
    neighbors: ['patio-center'],
    restingRotationRad: 0.8
  },
  {
    id: 'patio-table-east',
    roomId: 'patio',
    position: [3.2, 0, -11.0],
    neighbors: ['patio-center'],
    restingRotationRad: -0.8
  },
  {
    id: 'patio-railing-north',
    roomId: 'patio',
    position: [0, 0, -14.2],
    neighbors: ['patio-center'],
    restingRotationRad: 0
  }
];

export const NAV_NODE_ALIASES: Readonly<Record<string, NavNodeId>> = {
  'desk-1': 'desk-1-seat',
  'desk-2': 'desk-2-seat',
  'desk-3': 'desk-3-seat',
  'desk-4': 'desk-4-seat',
  'office-center': 'office-center-north',
  'patio-table-1': 'patio-table-west',
  'patio-table-2': 'patio-table-east',
  'patio-railing-1': 'patio-railing-north'
};

export function normalizeNavNodeId(id: string): NavNodeId | string {
  return NAV_NODE_ALIASES[id] ?? id;
}

export const NAV_GRAPH: ReadonlyMap<string, NavNode> = new Map(
  NAV_NODES.map((node) => [node.id, node])
);

export function distanceVec3(a: Vec3, b: Vec3): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
}

/**
 * Checks that every sample point along the straight-line segment `from -> to`
 * stays strictly inside room/doorway bounds and never clips through room walls or solid furniture.
 */
export function isSegmentWallAndFurnitureFree(
  from: Vec3,
  to: Vec3,
  checkFurniture = true
): boolean {
  const dist = distanceVec3(from, to);
  const steps = Math.max(4, Math.ceil(dist / 0.15));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = from[0] + (to[0] - from[0]) * t;
    const z = from[2] + (to[2] - from[2]) * t;
    if (!isPointInAnyRoom(x, z, 0.02)) {
      return false;
    }
    if (checkFurniture && pointInsideFurniture(x, z, 0.02)) {
      return false;
    }
  }
  return true;
}

export interface FindPathOptions {
  /** Node IDs that are momentarily occluded or unavailable. */
  blockedNodeIds?: ReadonlySet<string> | readonly string[];
  /** Custom segment occlusion predicate `(from, to) => boolean` (returns true when blocked). */
  isSegmentOccluded?: (from: Vec3, to: Vec3) => boolean;
}

function toBlockedSet(
  blocked?: ReadonlySet<string> | readonly string[]
): ReadonlySet<string> {
  if (!blocked) return new Set();
  if (blocked instanceof Set) return blocked;
  return new Set(blocked);
}

/**
 * Finds the shortest path of node IDs from `startNodeId` to `endNodeId` using A* search.
 * - Handles identical start/end nodes gracefully (`[startNodeId]`) without looping.
 * - Routes around momentarily occluded nodes/segments when an alternate route exists.
 * - Falls back gracefully to `[startNodeId]` if all routes to `endNodeId` are occluded.
 */
export function findNodePath(
  startNodeId: string,
  endNodeId: string,
  options?: FindPathOptions
): NavNodeId[] {
  const normalizedStart = normalizeNavNodeId(startNodeId);
  const normalizedEnd = normalizeNavNodeId(endNodeId);
  const startNode = NAV_GRAPH.get(normalizedStart);
  const endNode = NAV_GRAPH.get(normalizedEnd);
  if (!startNode) {
    return [];
  }
  if (normalizedStart === normalizedEnd || !endNode) {
    return [startNode.id];
  }

  const rawBlocked = toBlockedSet(options?.blockedNodeIds);
  const blocked = new Set<string>();
  for (const id of rawBlocked) {
    blocked.add(id);
    blocked.add(normalizeNavNodeId(id));
  }
  if (blocked.has(normalizedEnd)) {
    return [startNode.id];
  }

  const openSet = new Set<NavNodeId>([startNode.id]);
  const closedSet = new Set<NavNodeId>();
  const cameFrom = new Map<NavNodeId, NavNodeId>();
  const gScore = new Map<NavNodeId, number>([[startNode.id, 0]]);
  const fScore = new Map<NavNodeId, number>([
    [startNode.id, distanceVec3(startNode.position, endNode.position)]
  ]);

  let iterations = 0;
  const maxIterations = NAV_NODES.length * NAV_NODES.length + 10;

  while (openSet.size > 0 && iterations < maxIterations) {
    iterations++;
    let currentId: NavNodeId | null = null;
    let bestF = Number.POSITIVE_INFINITY;

    for (const candidateId of openSet) {
      const f = fScore.get(candidateId) ?? Number.POSITIVE_INFINITY;
      if (f < bestF) {
        bestF = f;
        currentId = candidateId;
      }
    }

    if (!currentId) break;

    if (currentId === endNode.id) {
      const path: NavNodeId[] = [currentId];
      let cur: NavNodeId = currentId;
      const seen = new Set<NavNodeId>([cur]);
      while (cameFrom.has(cur)) {
        const prev = cameFrom.get(cur)!;
        if (seen.has(prev)) break;
        seen.add(prev);
        path.unshift(prev);
        cur = prev;
      }
      return path;
    }

    openSet.delete(currentId);
    closedSet.add(currentId);

    const currentNode = NAV_GRAPH.get(currentId);
    if (!currentNode) continue;

    for (const neighborId of currentNode.neighbors) {
      if (closedSet.has(neighborId)) continue;
      if (neighborId !== startNode.id && blocked.has(neighborId)) continue;

      const neighborNode = NAV_GRAPH.get(neighborId);
      if (!neighborNode) continue;

      if (
        options?.isSegmentOccluded &&
        options.isSegmentOccluded(currentNode.position, neighborNode.position)
      ) {
        continue;
      }

      if (!isSegmentWallAndFurnitureFree(currentNode.position, neighborNode.position, false)) {
        continue;
      }

      const tentativeG =
        (gScore.get(currentId) ?? Number.POSITIVE_INFINITY) +
        distanceVec3(currentNode.position, neighborNode.position);

      if (tentativeG < (gScore.get(neighborId) ?? Number.POSITIVE_INFINITY)) {
        cameFrom.set(neighborId, currentId);
        gScore.set(neighborId, tentativeG);
        fScore.set(
          neighborId,
          tentativeG + distanceVec3(neighborNode.position, endNode.position)
        );
        openSet.add(neighborId);
      }
    }
  }

  // Fallback when destination is momentarily occluded: remain safely at start node
  return [startNode.id];
}

/**
 * Finds the 3D waypoint vector path (`Vec3[]`) from `startNodeId` to `endNodeId` using A* search.
 */
export function findPath(
  startNodeId: string,
  endNodeId: string,
  options?: FindPathOptions
): Vec3[] {
  const nodeIds = findNodePath(startNodeId, endNodeId, options);
  return nodeIds
    .map((id) => NAV_GRAPH.get(id)?.position)
    .filter((pos): pos is Vec3 => Boolean(pos));
}

/**
 * Resolves the closest named NavNode ID for a desk ID or arbitrary 3D position.
 */
export function resolveDeskSeatNodeId(deskId: string, position?: Vec3): NavNodeId {
  const directId = `${deskId}-seat` as NavNodeId;
  if (NAV_GRAPH.has(directId)) {
    return directId;
  }
  if (position) {
    let bestId: NavNodeId = 'office-center-south';
    let bestDist = Number.POSITIVE_INFINITY;
    for (const node of NAV_NODES) {
      const d = distanceVec3(position, node.position);
      if (d < bestDist) {
        bestDist = d;
        bestId = node.id;
      }
    }
    return bestId;
  }
  return 'desk-1-seat';
}

/* ---------------- Creature Autonomous State Machine (P18.4) ---------------- */

export type CreatureAutonomousState =
  | 'WORKING'
  | 'TRANSITIONING'
  | 'IDLE_BREAKROOM'
  | 'MEETING';

export type BreakroomActivityPosture = 'lounge' | 'holding_coffee' | 'leaning';

/** Creature walking speed along path vectors (m/s). */
export const CREATURE_WALK_SPEED = 1.8;

/** Speech bubble text when creature reaches the Breakroom. */
export const BREAKROOM_SPEECH_BUBBLE = 'Grabbing an espresso...';

/** Speech bubble text when creature attends a Conference Room multi-agent meeting. */
export const MEETING_SPEECH_BUBBLE = 'Collaborating in Conference Room...';

/** Contextual outdoor dialogue strings displayed when creatures lounge on the Outdoor Patio (P20.4). */
export const PATIO_OUTDOOR_DIALOGUE: readonly string[] = [
  'The fresh air really clears my memory cache.',
  'Taking a quick breather before the next sprint!',
  'Nice view from the rooftop garden today.',
  'Can we do our daily standup out here?',
  'Basking in the low-poly sunshine.'
] as const;

export const PATIO_IDLE_NODES: readonly NavNodeId[] = [
  'patio-table-west',
  'patio-table-east',
  'patio-railing-north'
];

export const PATIO_COMPANION_SLOT_ALIASES: readonly PatioCompanionSlotAlias[] = [
  'patio-table-1',
  'patio-table-2',
  'patio-railing-1'
];

export function isPatioNodeId(nodeId: string | null | undefined): boolean {
  if (!nodeId) return false;
  const normalized = normalizeNavNodeId(nodeId);
  const node = NAV_GRAPH.get(normalized);
  if (node?.roomId === 'patio') return true;
  return normalized.startsWith('patio-');
}

/**
 * Resolves a contextual outdoor speech bubble when a creature is lounging on an Outdoor Patio node (P20.4).
 */
export function resolvePatioOutdoorSpeechBubble(
  nodeId?: string | null,
  variantIndex = 0
): string {
  const count = PATIO_OUTDOOR_DIALOGUE.length;
  const nodeOffset =
    nodeId === 'patio-table-east' || nodeId === 'patio-table-2'
      ? 1
      : nodeId === 'patio-railing-north' || nodeId === 'patio-railing-1'
        ? 2
        : 0;
  const idx = (((Math.trunc(variantIndex) + nodeOffset) % count) + count) % count;
  return PATIO_OUTDOOR_DIALOGUE[idx] ?? PATIO_OUTDOOR_DIALOGUE[0]!;
}

/**
 * Verifies that a patio waypoint or companion resting coordinate maintains at least
 * `minClearanceM` (`0.8m` default for waypoints) clearance from patio planters and perimeter railings.
 */
export function hasPatioWaypointClearance(
  position: Vec3,
  minClearanceM = 0.8
): boolean {
  const patioRoom = ROOMS.find((r) => r.id === 'patio');
  if (!patioRoom) return false;
  const [cx, , cz] = patioRoom.center;
  const [W, D] = patioRoom.size;
  const [x, , z] = position;

  // Check distance to West, East, and North perimeter railings
  const distWest = x - (cx - W / 2);
  const distEast = cx + W / 2 - x;
  const distNorth = z - (cz - D / 2);
  if (distWest < minClearanceM - 1e-4 || distEast < minClearanceM - 1e-4 || distNorth < minClearanceM - 1e-4) {
    return false;
  }

  // Check center-to-center and AABB clearance from all 4 corner planter boxes
  for (const planter of PATIO_PLANTERS) {
    const centerDist = Math.hypot(x - planter.position[0], z - planter.position[2]);
    if (centerDist < minClearanceM - 1e-4) {
      return false;
    }
    const dx = Math.max(0, Math.abs(x - planter.position[0]) - planter.size[0] / 2);
    const dz = Math.max(0, Math.abs(z - planter.position[2]) - planter.size[2] / 2);
    if (Math.hypot(dx, dz) < minClearanceM - 1e-4) {
      return false;
    }
  }

  // Ensure waypoint is not inside picnic table tabletop collider
  for (const table of PATIO_PICNIC_TABLES) {
    const tableTopHalfW = 0.43;
    const tableTopHalfD = table.size[2] / 2;
    if (
      Math.abs(x - table.position[0]) < tableTopHalfW - 0.15 &&
      Math.abs(z - table.position[2]) < tableTopHalfD - 0.15
    ) {
      return false;
    }
  }

  return true;
}

/** Contextual Breakroom TV-watching speech reactions by active TV channel (P19.4). */
export const BREAKROOM_TV_SPEECH_REACTIONS: Readonly<Record<TvChannelId, readonly string[]>> = {
  cctv: ['Look at the office on the camera!', "Someone's typing at desk 2..."],
  news: ['Did you see that headline?', 'Breaking news about our build!'],
  lofi: ['Love this breakroom music.', 'Zzz...'],
  off: [BREAKROOM_SPEECH_BUBBLE]
};

/**
 * Resolves a contextual speech bubble reaction for a creature idling in the Breakroom
 * watching the TV on the given `channelOrIndex` (P19.4).
 */
export function resolveBreakroomTvSpeechBubble(
  channelOrIndex: TvChannelId | number = 'off',
  variantIndex = 0
): string {
  const channelId: TvChannelId =
    typeof channelOrIndex === 'number'
      ? getTvChannelSpec(channelOrIndex).id
      : channelOrIndex;
  if (channelId === 'off') {
    return BREAKROOM_SPEECH_BUBBLE;
  }
  const reactions = BREAKROOM_TV_SPEECH_REACTIONS[channelId] ?? [BREAKROOM_SPEECH_BUBBLE];
  const idx = ((Math.trunc(variantIndex) % reactions.length) + reactions.length) % reactions.length;
  return reactions[idx] ?? BREAKROOM_SPEECH_BUBBLE;
}

/**
 * Computes subtle head-tracking yaw and pitch orientation (radians) in local creature space
 * pointing toward the Breakroom TV coordinate `[5.0, 1.85, 14.85]` (P19.4).
 */
export function computeBreakroomTvHeadOrientation(
  creaturePos: Vec3,
  creatureRotationRad: number,
  tvPos: Vec3 = BREAKROOM_TV.position
): { yawRad: number; pitchRad: number } {
  const headY = creaturePos[1] + 1.15;
  const dx = tvPos[0] - creaturePos[0];
  const dy = tvPos[1] - headY;
  const dz = tvPos[2] - creaturePos[2];
  const horizDist = Math.hypot(dx, dz);
  if (horizDist < 1e-4) {
    return { yawRad: 0, pitchRad: 0 };
  }

  // Creature forward in world space is (-sin(rotY), 0, -cos(rotY)), so facing South (+Z) is rotY = Math.PI
  const targetWorldYaw = Math.atan2(-dx, -dz);
  let deltaYaw = targetWorldYaw - creatureRotationRad;
  while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
  while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;

  const clampedYaw = Math.max(-0.55, Math.min(0.55, deltaYaw * 0.65));
  const rawPitchUp = Math.atan2(dy, horizDist);
  const clampedPitch = -Math.max(-0.25, Math.min(0.35, rawPitchUp * 0.75));
  return { yawRad: clampedYaw, pitchRad: clampedPitch };
}

export const BREAKROOM_IDLE_NODES: readonly NavNodeId[] = [
  'breakroom-beanbag-1',
  'breakroom-coffee-station',
  'breakroom-beanbag-2',
  'breakroom-water-cooler'
];

export const CONFERENCE_MEETING_NODES: readonly NavNodeId[] = [
  'conference-chair-1',
  'conference-chair-2',
  'conference-chair-3',
  'conference-chair-4'
];

export interface NodeOccupantRestingPose {
  position: Vec3;
  rotationRad: number;
  postureOverride: BreakroomActivityPosture | null;
}

const PATIO_TABLE_WEST_SLOTS: readonly {
  position: Vec3;
  rotationRad: number;
  postureOverride?: BreakroomActivityPosture;
}[] = [
  { position: [-2.55, 0, -10.85], rotationRad: 0.8, postureOverride: 'holding_coffee' },
  { position: [-4.45, 0, -11.15], rotationRad: 0.8, postureOverride: 'holding_coffee' },
  { position: [-2.55, 0, -11.45], rotationRad: 0.8, postureOverride: 'holding_coffee' }
];

const PATIO_TABLE_EAST_SLOTS: readonly {
  position: Vec3;
  rotationRad: number;
  postureOverride?: BreakroomActivityPosture;
}[] = [
  { position: [2.55, 0, -10.85], rotationRad: -0.8, postureOverride: 'holding_coffee' },
  { position: [4.45, 0, -11.15], rotationRad: -0.8, postureOverride: 'holding_coffee' },
  { position: [2.55, 0, -11.45], rotationRad: -0.8, postureOverride: 'holding_coffee' }
];

const PATIO_RAILING_NORTH_SLOTS: readonly {
  position: Vec3;
  rotationRad: number;
  postureOverride?: BreakroomActivityPosture;
}[] = [
  { position: [-1.4, 0, -14.1], rotationRad: 0, postureOverride: 'leaning' },
  { position: [1.4, 0, -14.1], rotationRad: 0, postureOverride: 'leaning' },
  { position: [-2.6, 0, -14.0], rotationRad: 0, postureOverride: 'leaning' }
];

export const NODE_COMPANION_SLOTS: Partial<
  Record<
    NavNodeId | PatioCompanionSlotAlias,
    readonly {
      position: Vec3;
      rotationRad: number;
      postureOverride?: BreakroomActivityPosture;
    }[]
  >
> = {
  'breakroom-coffee-station': [
    { position: [2.7, 0, 9.6], rotationRad: Math.PI - 0.3, postureOverride: 'holding_coffee' },
    { position: [0.5, 0, 9.6], rotationRad: Math.PI - 0.3, postureOverride: 'holding_coffee' },
    { position: [2.2, 0, 10.6], rotationRad: Math.PI - 0.3, postureOverride: 'holding_coffee' },
    { position: [1.0, 0, 10.6], rotationRad: Math.PI - 0.3, postureOverride: 'holding_coffee' }
  ],
  'breakroom-beanbag-1': [
    { position: [4.4, 0, 11.4], rotationRad: Math.PI, postureOverride: 'lounge' },
    { position: [1.9, 0, 11.4], rotationRad: Math.PI - 0.12, postureOverride: 'lounge' },
    { position: [4.4, 0, 12.8], rotationRad: Math.PI - 0.08, postureOverride: 'lounge' }
  ],
  'breakroom-beanbag-2': [
    { position: [5.6, 0, 11.4], rotationRad: Math.PI, postureOverride: 'lounge' },
    { position: [8.1, 0, 11.4], rotationRad: Math.PI + 0.12, postureOverride: 'lounge' },
    { position: [5.6, 0, 12.8], rotationRad: Math.PI + 0.08, postureOverride: 'lounge' }
  ],
  'breakroom-water-cooler': [
    { position: [7.3, 0, 9.6], rotationRad: Math.PI + 0.3, postureOverride: 'holding_coffee' },
    { position: [9.5, 0, 9.6], rotationRad: Math.PI + 0.3, postureOverride: 'holding_coffee' },
    { position: [7.9, 0, 10.6], rotationRad: Math.PI + 0.3, postureOverride: 'holding_coffee' }
  ],
  'conference-chair-1': [{ position: [-10.9, 0, -2.0], rotationRad: -Math.PI / 2 }],
  'conference-chair-2': [{ position: [-15.1, 0, -2.0], rotationRad: Math.PI / 2 }],
  'conference-chair-3': [{ position: [-13.0, 0, -3.25], rotationRad: 0 }],
  'conference-chair-4': [{ position: [-13.0, 0, -0.75], rotationRad: Math.PI }],
  'patio-table-west': PATIO_TABLE_WEST_SLOTS,
  'patio-table-east': PATIO_TABLE_EAST_SLOTS,
  'patio-railing-north': PATIO_RAILING_NORTH_SLOTS,
  'patio-table-1': PATIO_TABLE_WEST_SLOTS,
  'patio-table-2': PATIO_TABLE_EAST_SLOTS,
  'patio-railing-1': PATIO_RAILING_NORTH_SLOTS
};

/**
 * Resolves a non-overlapping resting position and facing rotation for the `occupantSlot`-th
 * creature arriving at `nodeId`. Slot 0 uses the node's primary anchor; slots >= 1 use
 * well-spaced companion spots so creatures never stack or overlap on the same coordinates.
 */
export function resolveNodeOccupantRestingPose(
  nodeId: NavNodeId | PatioCompanionSlotAlias,
  occupantSlot = 0
): NodeOccupantRestingPose {
  const normalizedId = normalizeNavNodeId(nodeId) as NavNodeId;
  const node = NAV_GRAPH.get(normalizedId);
  const basePos: Vec3 = node?.position ?? [0, 0, 0];
  const baseRot = node?.restingRotationRad ?? 0;
  const defaultPatioPosture: BreakroomActivityPosture | null =
    normalizedId === 'patio-railing-north'
      ? 'leaning'
      : normalizedId === 'patio-table-west' || normalizedId === 'patio-table-east'
        ? 'holding_coffee'
        : null;
  if (occupantSlot <= 0) {
    return {
      position: basePos,
      rotationRad: baseRot,
      postureOverride: defaultPatioPosture
    };
  }
  const companions = NODE_COMPANION_SLOTS[nodeId] ?? NODE_COMPANION_SLOTS[normalizedId];
  if (companions && occupantSlot - 1 < companions.length) {
    const slot = companions[occupantSlot - 1]!;
    return {
      position: slot.position,
      rotationRad: slot.rotationRad,
      postureOverride: slot.postureOverride ?? defaultPatioPosture
    };
  }
  // Fallback radial spacing for additional occupants beyond predefined companion slots
  const angle = ((occupantSlot - 1) * (Math.PI * 2)) / 6;
  const radius = 0.95 + Math.floor((occupantSlot - 1) / 6) * 0.75;
  const candidate: Vec3 = [
    basePos[0] + Math.cos(angle) * radius,
    basePos[1],
    basePos[2] + Math.sin(angle) * radius
  ];
  return {
    position: candidate,
    rotationRad: baseRot,
    postureOverride:
      defaultPatioPosture ?? (node?.roomId === 'breakroom' ? 'holding_coffee' : null)
  };
}

/**
 * Selects which Outdoor Patio waypoint (`patio-table-west`, `patio-table-east`, or
 * `patio-railing-north`) an outdoor-break creature prefers (P20.4).
 */
export function selectPatioNodeForAgent(
  deskId: string,
  agentIndex = 0
): { nodeId: NavNodeId; posture: BreakroomActivityPosture } {
  const deskMatch = /^desk-(\d+)$/.exec(deskId);
  const slot = deskMatch ? Math.max(0, Number(deskMatch[1]) - 1) : agentIndex;
  const nodeId = PATIO_IDLE_NODES[slot % PATIO_IDLE_NODES.length] ?? 'patio-table-west';
  const posture: BreakroomActivityPosture =
    nodeId === 'patio-railing-north' ? 'leaning' : 'holding_coffee';
  return { nodeId, posture };
}

export interface CreatureAutonomousGoal {
  targetState: Exclude<CreatureAutonomousState, 'TRANSITIONING'>;
  targetNodeId: NavNodeId;
  breakroomPosture: BreakroomActivityPosture | null;
}

/**
 * Determines whether a collaborative multi-agent meeting is currently active for `agent`.
 * A meeting is triggered when:
 * - An `in_progress` task assigned to `agent` explicitly mentions meeting/collaborative/swarm/sync, OR
 * - 2 or more agents have concurrent `in_progress` tasks and `agent` is one of them.
 */
export function isCollaborativeMultiAgentTaskActive(
  agent: Agent,
  allAgents: readonly Agent[],
  tasks: readonly Task[]
): boolean {
  const inProgressTasks = tasks.filter((t) => t.status === 'in_progress');
  if (inProgressTasks.length === 0) return false;

  const agentActiveTask =
    inProgressTasks.find((t) => t.id === agent.currentTaskId) ??
    inProgressTasks.find((t) => t.assignedAgentId === agent.id);

  if (!agentActiveTask) return false;

  const text = `${agentActiveTask.title} ${agentActiveTask.description}`.toLowerCase();
  if (/\b(meeting|collaborat|swarm|conference|standup|sync)\b/.test(text)) {
    return true;
  }

  const activeAgentIds = new Set<string>();
  for (const t of inProgressTasks) {
    if (t.assignedAgentId) activeAgentIds.add(t.assignedAgentId);
  }
  for (const a of allAgents) {
    if (!a.archivedAt && a.currentTaskId && inProgressTasks.some((t) => t.id === a.currentTaskId)) {
      activeAgentIds.add(a.id);
    }
  }

  return activeAgentIds.size >= 2 && activeAgentIds.has(agent.id);
}

/**
 * Selects which Breakroom waypoint (`breakroom-beanbag-1`, `breakroom-coffee-station`,
 * `breakroom-beanbag-2`, or `breakroom-water-cooler`) an idle/completed creature prefers.
 */
export function selectBreakroomNodeForAgent(
  deskId: string,
  agentIndex = 0
): { nodeId: NavNodeId; posture: BreakroomActivityPosture } {
  const deskMatch = /^desk-(\d+)$/.exec(deskId);
  const slot = deskMatch ? Math.max(0, Number(deskMatch[1]) - 1) : agentIndex;
  const nodeId = BREAKROOM_IDLE_NODES[slot % BREAKROOM_IDLE_NODES.length] ?? 'breakroom-beanbag-1';
  const posture: BreakroomActivityPosture =
    nodeId === 'breakroom-beanbag-1' || nodeId === 'breakroom-beanbag-2'
      ? 'lounge'
      : 'holding_coffee';
  return { nodeId, posture };
}

function isAgentEligibleForBreakroom(
  candidate: Agent,
  allAgents: readonly Agent[],
  tasks: readonly Task[]
): boolean {
  if (candidate.archivedAt) return false;
  if (isCollaborativeMultiAgentTaskActive(candidate, allAgents, tasks)) return false;
  const hasPendingOrActiveTask = tasks.some(
    (t) =>
      t.assignedAgentId === candidate.id &&
      (t.status === 'pending' || t.status === 'in_progress')
  );
  if (hasPendingOrActiveTask) return false;
  if (
    candidate.status === 'running' ||
    candidate.status === 'waiting' ||
    candidate.status === 'error'
  ) {
    return false;
  }
  if (
    candidate.processStatus === 'running' ||
    candidate.processStatus === 'starting' ||
    candidate.processStatus === 'crashed'
  ) {
    return false;
  }
  return true;
}

function selectDistributedBreakroomNodeForAgent(
  agent: Agent,
  deskId: string,
  allAgents: readonly Agent[],
  tasks: readonly Task[],
  agentIndex: number
): { nodeId: NavNodeId; posture: BreakroomActivityPosture } {
  if (allAgents.length <= 1) {
    return selectBreakroomNodeForAgent(deskId, agentIndex);
  }

  const idleCandidates = allAgents.filter(
    (a) =>
      a.id === agent.id ||
      (Boolean(a.deskId) && isAgentEligibleForBreakroom(a, allAgents, tasks))
  );
  if (idleCandidates.length <= 1) {
    return selectBreakroomNodeForAgent(deskId, agentIndex);
  }

  const usageCounts = new Map<NavNodeId, number>(
    BREAKROOM_IDLE_NODES.map((n) => [n, 0])
  );

  for (let i = 0; i < idleCandidates.length; i++) {
    const candidate = idleCandidates[i]!;
    const candidateDeskId = candidate.id === agent.id ? deskId : (candidate.deskId ?? '');
    const preferred = selectBreakroomNodeForAgent(candidateDeskId, i).nodeId;
    const preferredIdx = Math.max(0, BREAKROOM_IDLE_NODES.indexOf(preferred));
    const minUsage = Math.min(
      ...BREAKROOM_IDLE_NODES.map((n) => usageCounts.get(n) ?? 0)
    );

    let chosen: NavNodeId = preferred;
    if ((usageCounts.get(preferred) ?? 0) > minUsage) {
      for (let offset = 1; offset < BREAKROOM_IDLE_NODES.length; offset++) {
        const alt =
          BREAKROOM_IDLE_NODES[(preferredIdx + offset) % BREAKROOM_IDLE_NODES.length]!;
        if ((usageCounts.get(alt) ?? 0) <= minUsage) {
          chosen = alt;
          break;
        }
      }
    }

    usageCounts.set(chosen, (usageCounts.get(chosen) ?? 0) + 1);
    if (candidate.id === agent.id) {
      const posture: BreakroomActivityPosture =
        chosen === 'breakroom-beanbag-1' || chosen === 'breakroom-beanbag-2'
          ? 'lounge'
          : 'holding_coffee';
      return { nodeId: chosen, posture };
    }
  }

  return selectBreakroomNodeForAgent(deskId, agentIndex);
}

/**
 * Resolves the target autonomous goal (`WORKING` at desk, `IDLE_BREAKROOM` in Breakroom or Outdoor Patio,
 * or `MEETING` in Conference Room) from authoritative backend agent/task state.
 */
export function resolveCreatureAutonomousGoal(
  agent: Agent,
  visualStatus: VisualAgentStatus,
  deskId: string,
  allAgents: readonly Agent[] = [],
  tasks: readonly Task[] = [],
  agentIndex = 0,
  seatPosition?: Vec3,
  options?: { preferPatio?: boolean }
): CreatureAutonomousGoal {
  const deskNodeId = resolveDeskSeatNodeId(deskId, seatPosition);

  if (isCollaborativeMultiAgentTaskActive(agent, allAgents, tasks)) {
    const chairNodeId =
      CONFERENCE_MEETING_NODES[agentIndex % CONFERENCE_MEETING_NODES.length] ??
      'conference-chair-1';
    return {
      targetState: 'MEETING',
      targetNodeId: chairNodeId,
      breakroomPosture: null
    };
  }

  // If a pending or in_progress task is assigned to this agent, or the agent is working/waiting/error,
  // the creature stays at (or walks back to) its desk workstation.
  const hasAssignedPendingOrActiveTask = tasks.some(
    (t) =>
      t.assignedAgentId === agent.id &&
      (t.status === 'pending' || t.status === 'in_progress')
  );

  if (
    visualStatus === 'working' ||
    visualStatus === 'waiting' ||
    visualStatus === 'error' ||
    hasAssignedPendingOrActiveTask
  ) {
    return {
      targetState: 'WORKING',
      targetNodeId: deskNodeId,
      breakroomPosture: null
    };
  }

  // If an idle/completed creature has at least one completed task and prefers outdoor breaks
  // (or when `options.preferPatio` is set, or when overflow idle creatures spill onto the rooftop garden),
  // route to the Outdoor Patio!
  const completedTaskForAgent = tasks.some(
    (t) =>
      t.status === 'completed' &&
      (t.assignedAgentId === agent.id || t.id === agent.currentTaskId) &&
      /\b(patio|rooftop|outdoor|garden|sunshine)\b/i.test(`${t.title} ${t.description}`)
  );
  if (options?.preferPatio || completedTaskForAgent || agentIndex >= BREAKROOM_IDLE_NODES.length * 4) {
    const patioTarget = selectPatioNodeForAgent(deskId, agentIndex);
    return {
      targetState: 'IDLE_BREAKROOM',
      targetNodeId: patioTarget.nodeId,
      breakroomPosture: patioTarget.posture
    };
  }

  // When idle or completed with no pending/running task, walk to the Breakroom!
  const breakroomTarget = selectDistributedBreakroomNodeForAgent(
    agent,
    deskId,
    allAgents,
    tasks,
    agentIndex
  );
  return {
    targetState: 'IDLE_BREAKROOM',
    targetNodeId: breakroomTarget.nodeId,
    breakroomPosture: breakroomTarget.posture
  };
}

export interface CreatureNavMachineState {
  agentId: string;
  deskId: string;
  state: CreatureAutonomousState;
  currentNodeId: NavNodeId;
  targetNodeId: NavNodeId;
  targetGoalState: Exclude<CreatureAutonomousState, 'TRANSITIONING'>;
  path: Vec3[];
  pathIndex: number;
  position: Vec3;
  rotationRad: number;
  walkTime: number;
  breakroomPosture: BreakroomActivityPosture | null;
}

export function createInitialCreatureNavState(
  agentId: string,
  deskId: string,
  seatPosition: Vec3,
  rotationRad: number
): CreatureNavMachineState {
  const seatNodeId = resolveDeskSeatNodeId(deskId, seatPosition);
  return {
    agentId,
    deskId,
    state: 'WORKING',
    currentNodeId: seatNodeId,
    targetNodeId: seatNodeId,
    targetGoalState: 'WORKING',
    path: [seatPosition],
    pathIndex: 0,
    position: seatPosition,
    rotationRad,
    walkTime: 0,
    breakroomPosture: null
  };
}

/** Cartoon foot/body wobble wave (`Math.sin(t * 10)`) while transitioning along a path. */
export function computeCreatureWalkWobble(walkTime: number): number {
  return Math.sin(walkTime * 10);
}

/**
 * Steps the creature's autonomous navigation state machine by `dt` seconds.
 * Moves at `1.8 m/s` (`CREATURE_WALK_SPEED`) while `TRANSITIONING`, turns to face each
 * waypoint vector, and transitions to `WORKING`, `IDLE_BREAKROOM`, or `MEETING` upon arrival.
 * When `occupantSlot >= 1`, routes to a dedicated non-overlapping companion slot around the target node.
 */
export function stepCreatureNavState(
  current: CreatureNavMachineState,
  goal: CreatureAutonomousGoal,
  dt: number,
  deskSeatPosition?: Vec3,
  deskRotationRad?: number,
  pathOptions?: FindPathOptions,
  occupantSlot = 0
): CreatureNavMachineState {
  const safeDt = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 1.0)) : 0;
  let next: CreatureNavMachineState = { ...current };

  const effectiveSlot = goal.targetState === 'WORKING' ? 0 : Math.max(0, occupantSlot);
  const occupantPose = resolveNodeOccupantRestingPose(goal.targetNodeId, effectiveSlot);
  const effectiveBreakroomPosture =
    goal.targetState === 'IDLE_BREAKROOM'
      ? (occupantPose.postureOverride ?? goal.breakroomPosture)
      : goal.breakroomPosture;
  const targetRestingPos =
    goal.targetState === 'WORKING' && deskSeatPosition
      ? deskSeatPosition
      : occupantPose.position;
  const targetRestingRot =
    goal.targetState === 'WORKING' && deskRotationRad !== undefined
      ? deskRotationRad
      : occupantPose.rotationRad;

  // Check if the goal destination node or target state changed
  if (
    goal.targetNodeId !== next.targetNodeId ||
    goal.targetState !== next.targetGoalState
  ) {
    const computedPath = findPath(next.currentNodeId, goal.targetNodeId, pathOptions);
    const finalDestination =
      goal.targetState === 'WORKING' && deskSeatPosition
        ? deskSeatPosition
        : effectiveSlot > 0
          ? targetRestingPos
          : (computedPath[computedPath.length - 1] ?? next.position);

    const fullPath: Vec3[] =
      computedPath.length > 1
        ? [next.position, ...computedPath.slice(1, -1), finalDestination]
        : distanceVec3(next.position, finalDestination) > 0.04
          ? [next.position, finalDestination]
          : [finalDestination];

    next = {
      ...next,
      targetNodeId: goal.targetNodeId,
      targetGoalState: goal.targetState,
      breakroomPosture: effectiveBreakroomPosture,
      path: fullPath,
      pathIndex: fullPath.length > 1 ? 1 : 0,
      state: fullPath.length > 1 ? 'TRANSITIONING' : goal.targetState
    };
  } else {
    const currentPathEnd = next.path[next.path.length - 1] ?? next.position;
    if (distanceVec3(currentPathEnd, targetRestingPos) > 0.04) {
      if (next.state === 'TRANSITIONING' && next.path.length > 1) {
        next = {
          ...next,
          breakroomPosture: effectiveBreakroomPosture,
          path: [...next.path.slice(0, -1), targetRestingPos]
        };
      } else if (distanceVec3(next.position, targetRestingPos) > 0.04) {
        next = {
          ...next,
          breakroomPosture: effectiveBreakroomPosture,
          path: [next.position, targetRestingPos],
          pathIndex: 1,
          state: 'TRANSITIONING'
        };
      }
    } else if (next.breakroomPosture !== effectiveBreakroomPosture) {
      next = {
        ...next,
        breakroomPosture: effectiveBreakroomPosture
      };
    }
  }

  if (next.state !== 'TRANSITIONING') {
    return {
      ...next,
      position: targetRestingPos,
      rotationRad: targetRestingRot,
      currentNodeId: next.targetNodeId,
      breakroomPosture: effectiveBreakroomPosture
    };
  }

  let remainingDist = CREATURE_WALK_SPEED * safeDt;
  let pos: Vec3 = next.position;
  let idx = next.pathIndex;
  let rot = next.rotationRad;

  while (remainingDist > 0 && idx < next.path.length) {
    const target = next.path[idx]!;
    const dx = target[0] - pos[0];
    const dy = target[1] - pos[1];
    const dz = target[2] - pos[2];
    const dist = Math.hypot(dx, dy, dz);

    if (dist > 1e-4) {
      rot = Math.atan2(dx, dz);
    }

    if (dist <= remainingDist + 1e-4) {
      pos = target;
      remainingDist -= dist;
      idx += 1;
    } else {
      const ratio = remainingDist / dist;
      pos = [pos[0] + dx * ratio, pos[1] + dy * ratio, pos[2] + dz * ratio];
      remainingDist = 0;
    }
  }

  const arrived = idx >= next.path.length;
  if (arrived) {
    return {
      ...next,
      state: next.targetGoalState,
      currentNodeId: next.targetNodeId,
      position: pos,
      rotationRad: targetRestingRot,
      pathIndex: next.path.length - 1,
      walkTime: next.walkTime + safeDt,
      breakroomPosture: effectiveBreakroomPosture
    };
  }

  return {
    ...next,
    position: pos,
    rotationRad: rot,
    pathIndex: idx,
    walkTime: next.walkTime + safeDt
  };
}

/* ---------------- Interactive Coffee Machine & Caffeinated Speed Buff Store ---------------- */

export interface PlayerBuffSnapshot {
  caffeinated: boolean;
  caffeinatedUntilMs: number | null;
  remainingMs: number;
  sugarRush: boolean;
  sugarRushUntilMs: number | null;
  sugarRushRemainingMs: number;
  lastSnack: VendingSnackItem | null;
  vendingCount: number;
  speedMultiplier: number;
  effectiveWalkSpeed: number;
  brewCount: number;
}

export type PlayerBuffListener = (snapshot: PlayerBuffSnapshot) => void;

export class PlayerBuffStore {
  private caffeinatedUntilMs: number | null = null;
  private sugarRushUntilMs: number | null = null;
  private lastSnack: VendingSnackItem | null = null;
  private brewCount = 0;
  private vendingCount = 0;
  private listeners = new Set<PlayerBuffListener>();

  constructor(private readonly now: () => number = () => Date.now()) {}

  getState(nowMs: number = this.now()): PlayerBuffSnapshot {
    const active =
      this.caffeinatedUntilMs !== null && nowMs < this.caffeinatedUntilMs;
    const remainingMs = active && this.caffeinatedUntilMs !== null
      ? Math.max(0, this.caffeinatedUntilMs - nowMs)
      : 0;
    const sugarActive =
      this.sugarRushUntilMs !== null && nowMs < this.sugarRushUntilMs;
    const sugarRushRemainingMs = sugarActive && this.sugarRushUntilMs !== null
      ? Math.max(0, this.sugarRushUntilMs - nowMs)
      : 0;
    const speedMultiplier =
      (active ? CAFFEINATED_SPEED_MULTIPLIER : 1.0) *
      (sugarActive ? SUGAR_RUSH_SPEED_MULTIPLIER : 1.0);
    return {
      caffeinated: active,
      caffeinatedUntilMs: active ? this.caffeinatedUntilMs : null,
      remainingMs,
      sugarRush: sugarActive,
      sugarRushUntilMs: sugarActive ? this.sugarRushUntilMs : null,
      sugarRushRemainingMs,
      lastSnack: sugarActive ? this.lastSnack : null,
      vendingCount: this.vendingCount,
      speedMultiplier,
      effectiveWalkSpeed: PLAYER.walkSpeed * speedMultiplier,
      brewCount: this.brewCount
    };
  }

  activateCaffeinatedBuff(
    durationMs: number = CAFFEINATED_BUFF_DURATION_MS,
    nowMs: number = this.now()
  ): PlayerBuffSnapshot {
    this.caffeinatedUntilMs = nowMs + Math.max(0, durationMs);
    this.brewCount += 1;
    const snap = this.getState(nowMs);
    for (const listener of this.listeners) {
      listener(snap);
    }
    return snap;
  }

  activateSugarRushBuff(
    snack?: VendingSnackItem,
    durationMs: number = SUGAR_RUSH_BUFF_DURATION_MS,
    nowMs: number = this.now()
  ): PlayerBuffSnapshot {
    this.sugarRushUntilMs = nowMs + Math.max(0, durationMs);
    this.vendingCount += 1;
    const fallback = VENDING_SNACK_ITEMS[this.vendingCount % VENDING_SNACK_ITEMS.length]!;
    this.lastSnack = snack ?? fallback;
    const snap = this.getState(nowMs);
    for (const listener of this.listeners) {
      listener(snap);
    }
    return snap;
  }

  reset(nowMs: number = this.now()): PlayerBuffSnapshot {
    this.caffeinatedUntilMs = null;
    this.sugarRushUntilMs = null;
    this.lastSnack = null;
    this.brewCount = 0;
    this.vendingCount = 0;
    const snap = this.getState(nowMs);
    for (const listener of this.listeners) {
      listener(snap);
    }
    return snap;
  }

  subscribe(listener: PlayerBuffListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const playerBuffStore = new PlayerBuffStore();

/**
 * Triggers the Breakroom coffee machine interaction (`breakroom-coffee-1`):
 * plays the `brew` audio chime and activates the 30-second `+20%` walk speed buff in `store`.
 */
export function triggerCoffeeMachineInteraction(
  engine: SoundEngine = soundEngine,
  store: PlayerBuffStore = playerBuffStore,
  nowMs?: number
): { audioPlayed: boolean; buff: PlayerBuffSnapshot } {
  const audioPlayed = engine.play('brew');
  const buff = store.activateCaffeinatedBuff(CAFFEINATED_BUFF_DURATION_MS, nowMs);
  return { audioPlayed, buff };
}

/**
 * Triggers the Breakroom vending machine interaction (`breakroom-vending-1`):
 * plays the `activate` sound, picks a snack, and grants a 20-second `+15%` Sugar Rush walk boost.
 */
export function triggerVendingMachineInteraction(
  engine: SoundEngine = soundEngine,
  store: PlayerBuffStore = playerBuffStore,
  nowMs?: number
): { audioPlayed: boolean; snack: VendingSnackItem; buff: PlayerBuffSnapshot } {
  const audioPlayed = engine.play('activate');
  const idx = Math.floor(Math.random() * VENDING_SNACK_ITEMS.length);
  const snack = VENDING_SNACK_ITEMS[idx] ?? VENDING_SNACK_ITEMS[0]!;
  const buff = store.activateSugarRushBuff(snack, SUGAR_RUSH_BUFF_DURATION_MS, nowMs);
  return { audioPlayed, snack, buff };
}
