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
  CAFFEINATED_BUFF_DURATION_MS,
  CAFFEINATED_SPEED_MULTIPLIER,
  PLAYER,
  isPointInAnyRoom,
  pointInsideFurniture,
  type RoomDef,
  type Vec3
} from './worldConfig.js';

export type NavNodeId =
  | 'desk-1-seat'
  | 'desk-2-seat'
  | 'desk-3-seat'
  | 'desk-4-seat'
  | 'office-center-north'
  | 'office-center-south'
  | 'doorway-breakroom-in'
  | 'doorway-breakroom-out'
  | 'doorway-server-in'
  | 'doorway-server-out'
  | 'doorway-conference-in'
  | 'doorway-conference-out'
  | 'breakroom-coffee-station'
  | 'breakroom-water-cooler'
  | 'breakroom-beanbag-1'
  | 'breakroom-beanbag-2'
  | 'conference-chair-1'
  | 'conference-chair-2'
  | 'conference-chair-3'
  | 'conference-chair-4';

export interface NavNode {
  id: NavNodeId;
  roomId: RoomDef['id'];
  position: Vec3;
  neighbors: readonly NavNodeId[];
  /** Default facing yaw (radians around Y) when seated or standing at rest at this node. */
  restingRotationRad: number;
}

/**
 * Pure-data graph of 20 named waypoints spanning Main Office, Breakroom, Conference Room,
 * and Server Room doorways. Every connected edge is verified free of wall and furniture clipping.
 */
export const NAV_NODES: readonly NavNode[] = [
  {
    id: 'desk-1-seat',
    roomId: 'main',
    position: [-4, 0, -3.9],
    neighbors: ['desk-2-seat', 'office-center-north'],
    restingRotationRad: 0
  },
  {
    id: 'desk-2-seat',
    roomId: 'main',
    position: [0, 0, -3.9],
    neighbors: ['desk-1-seat', 'desk-3-seat'],
    restingRotationRad: 0
  },
  {
    id: 'desk-3-seat',
    roomId: 'main',
    position: [4, 0, -3.9],
    neighbors: ['desk-2-seat', 'office-center-north'],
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
      'doorway-server-in'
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
    neighbors: ['office-center-south', 'doorway-breakroom-out', 'doorway-server-in'],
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
    id: 'doorway-server-in',
    roomId: 'main',
    position: [5.6, 0, -2.4],
    neighbors: ['office-center-north', 'doorway-breakroom-in', 'doorway-server-out'],
    restingRotationRad: Math.PI / 2
  },
  {
    id: 'doorway-server-out',
    roomId: 'server',
    position: [8.4, 0, -3.0],
    neighbors: ['doorway-server-in'],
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
    restingRotationRad: Math.PI - 0.35
  },
  {
    id: 'breakroom-beanbag-2',
    roomId: 'breakroom',
    position: [6.8, 0, 12.6],
    neighbors: ['doorway-breakroom-out', 'breakroom-water-cooler', 'breakroom-beanbag-1'],
    restingRotationRad: Math.PI + 0.35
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
  }
];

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
  const startNode = NAV_GRAPH.get(startNodeId);
  const endNode = NAV_GRAPH.get(endNodeId);
  if (!startNode) {
    return [];
  }
  if (startNodeId === endNodeId || !endNode) {
    return [startNode.id];
  }

  const blocked = toBlockedSet(options?.blockedNodeIds);
  if (blocked.has(endNodeId)) {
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

export type BreakroomActivityPosture = 'lounge' | 'holding_coffee';

/** Creature walking speed along path vectors (m/s). */
export const CREATURE_WALK_SPEED = 1.8;

/** Speech bubble text when creature reaches the Breakroom. */
export const BREAKROOM_SPEECH_BUBBLE = 'Grabbing an espresso...';

/** Speech bubble text when creature attends a Conference Room multi-agent meeting. */
export const MEETING_SPEECH_BUBBLE = 'Collaborating in Conference Room...';

export const BREAKROOM_IDLE_NODES: readonly NavNodeId[] = [
  'breakroom-beanbag-1',
  'breakroom-coffee-station',
  'breakroom-beanbag-2'
];

export const CONFERENCE_MEETING_NODES: readonly NavNodeId[] = [
  'conference-chair-1',
  'conference-chair-2',
  'conference-chair-3',
  'conference-chair-4'
];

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
 * Selects which Breakroom waypoint (`breakroom-beanbag-1`, `breakroom-beanbag-2`,
 * or `breakroom-coffee-station`) an idle/completed creature visits.
 */
export function selectBreakroomNodeForAgent(
  deskId: string,
  agentIndex = 0
): { nodeId: NavNodeId; posture: BreakroomActivityPosture } {
  const deskMatch = /^desk-(\d+)$/.exec(deskId);
  const slot = deskMatch ? Math.max(0, Number(deskMatch[1]) - 1) : agentIndex;
  const nodeId = BREAKROOM_IDLE_NODES[slot % BREAKROOM_IDLE_NODES.length] ?? 'breakroom-beanbag-1';
  const posture: BreakroomActivityPosture =
    nodeId === 'breakroom-coffee-station' ? 'holding_coffee' : 'lounge';
  return { nodeId, posture };
}

/**
 * Resolves the target autonomous goal (`WORKING` at desk, `IDLE_BREAKROOM` in Breakroom,
 * or `MEETING` in Conference Room) from authoritative backend agent/task state.
 */
export function resolveCreatureAutonomousGoal(
  agent: Agent,
  visualStatus: VisualAgentStatus,
  deskId: string,
  allAgents: readonly Agent[] = [],
  tasks: readonly Task[] = [],
  agentIndex = 0,
  seatPosition?: Vec3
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

  // When idle or completed with no pending/running task, walk to the Breakroom!
  const breakroomTarget = selectBreakroomNodeForAgent(deskId, agentIndex);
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
 */
export function stepCreatureNavState(
  current: CreatureNavMachineState,
  goal: CreatureAutonomousGoal,
  dt: number,
  deskSeatPosition?: Vec3,
  deskRotationRad?: number,
  pathOptions?: FindPathOptions
): CreatureNavMachineState {
  const safeDt = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 1.0)) : 0;
  let next: CreatureNavMachineState = { ...current };

  // Check if the goal destination node or target state changed
  if (
    goal.targetNodeId !== next.targetNodeId ||
    goal.targetState !== next.targetGoalState
  ) {
    const computedPath = findPath(next.currentNodeId, goal.targetNodeId, pathOptions);
    const finalDestination =
      goal.targetState === 'WORKING' && deskSeatPosition
        ? deskSeatPosition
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
      breakroomPosture: goal.breakroomPosture,
      path: fullPath,
      pathIndex: fullPath.length > 1 ? 1 : 0,
      state: fullPath.length > 1 ? 'TRANSITIONING' : goal.targetState
    };
  }

  if (next.state !== 'TRANSITIONING') {
    const restNode = NAV_GRAPH.get(next.targetNodeId);
    const restingPos =
      next.targetGoalState === 'WORKING' && deskSeatPosition
        ? deskSeatPosition
        : (restNode?.position ?? next.position);
    const restingRot =
      next.targetGoalState === 'WORKING' && deskRotationRad !== undefined
        ? deskRotationRad
        : (restNode?.restingRotationRad ?? next.rotationRad);
    return {
      ...next,
      position: restingPos,
      rotationRad: restingRot,
      currentNodeId: next.targetNodeId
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
    const restNode = NAV_GRAPH.get(next.targetNodeId);
    const restingRot =
      next.targetGoalState === 'WORKING' && deskRotationRad !== undefined
        ? deskRotationRad
        : (restNode?.restingRotationRad ?? rot);
    return {
      ...next,
      state: next.targetGoalState,
      currentNodeId: next.targetNodeId,
      position: pos,
      rotationRad: restingRot,
      pathIndex: next.path.length - 1,
      walkTime: next.walkTime + safeDt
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
  speedMultiplier: number;
  effectiveWalkSpeed: number;
  brewCount: number;
}

export type PlayerBuffListener = (snapshot: PlayerBuffSnapshot) => void;

export class PlayerBuffStore {
  private caffeinatedUntilMs: number | null = null;
  private brewCount = 0;
  private listeners = new Set<PlayerBuffListener>();

  constructor(private readonly now: () => number = () => Date.now()) {}

  getState(nowMs: number = this.now()): PlayerBuffSnapshot {
    const active =
      this.caffeinatedUntilMs !== null && nowMs < this.caffeinatedUntilMs;
    const remainingMs = active && this.caffeinatedUntilMs !== null
      ? Math.max(0, this.caffeinatedUntilMs - nowMs)
      : 0;
    const speedMultiplier = active ? CAFFEINATED_SPEED_MULTIPLIER : 1.0;
    return {
      caffeinated: active,
      caffeinatedUntilMs: active ? this.caffeinatedUntilMs : null,
      remainingMs,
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

  reset(nowMs: number = this.now()): PlayerBuffSnapshot {
    this.caffeinatedUntilMs = null;
    this.brewCount = 0;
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
