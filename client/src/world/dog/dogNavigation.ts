/**
 * Office/room waypoint graph + A* shortest path finder for the puppy pet.
 * Mirrors the office floorplan graph with the Dog Bed entrance in the Breakroom.
 * Pure data/logic only.
 */
import { DOG_BED_CONFIG, DOG_BED_ENTRANCE_ID, type Waypoint } from './dogTypes.js';

interface NodeSpec {
  id: string;
  room: string;
  position: [number, number, number];
  isDestination?: boolean;
}

const N = (
  id: string,
  room: string,
  x: number,
  z: number,
  isDestination = true
): NodeSpec => ({ id, room, position: [x, 0, z], isDestination });

const NODE_SPECS: readonly NodeSpec[] = [
  // Main open office
  N('main_west', 'main', -5.5, -0.5),
  N('main_center', 'main', 0, 0.5),
  N('main_east', 'main', 4.5, 0.5),
  N('main_south', 'main', -1, 4.5),
  N('main_gap_w', 'main', -2, -3, false),

  // Doorway pass-through nodes
  N('door_conference_main', 'main', -6.3, -2, false),
  N('door_conference_conf', 'conference', -8.7, -2, false),
  N('door_workshop_main', 'main', 6.0, -3, false),
  N('door_workshop_workshop', 'workshop', 8.4, -3, false),
  N('door_breakroom_main', 'main', 5, 5.3, false),
  N('door_breakroom_break', 'breakroom', 5, 7.6, false),
  N('door_patio_main', 'main', 0, -5.3, false),
  N('door_patio_patio', 'patio', 0, -7.6, false),
  N('door_personal_main', 'main', -4, 5.3, false),
  N('door_personal_personal', 'personal', -4, 7.6, false),

  // Conference room
  N('conf_east', 'conference', -9.2, -2),
  N('conf_ne', 'conference', -10, -4.5, false),
  N('conf_north', 'conference', -12.5, -4.8),
  N('conf_se', 'conference', -10, 1.0, false),
  N('conf_south', 'conference', -12.5, 1.3),

  // Creature Workshop & Trophy Gallery (open center floor between stage, workbench & trophy wall)
  N('workshop_west', 'workshop', 9.2, -1.2),
  N('workshop_center', 'workshop', 13, -2.5),
  N('workshop_east', 'workshop', 15.2, -2.5),

  // Breakroom
  N('break_center', 'breakroom', 5, 9.5),
  N('break_west', 'breakroom', 2.5, 10.5),
  N('break_east', 'breakroom', 8, 10.5),
  N('break_south', 'breakroom', 5, 13.2),
  N(
    DOG_BED_ENTRANCE_ID,
    'breakroom',
    DOG_BED_CONFIG.bedPosition[0] + 1.15,
    DOG_BED_CONFIG.bedPosition[2] - 0.3,
    false
  ),

  // Patio
  N('patio_center', 'patio', 0, -10.5),
  N('patio_north', 'patio', 0, -13.5),

  // Personal Office (VIP pet cushion & cozy center)
  N('personal_center', 'personal', -5.5, 10.5),
  N('personal_vip_cushion', 'personal', -4.95, 13.75)
];

const EDGES: ReadonlyArray<readonly [string, string]> = [
  ['main_west', 'main_center'],
  ['main_center', 'main_east'],
  ['main_center', 'main_south'],
  ['main_center', 'main_gap_w'],
  ['main_west', 'door_conference_main'],
  ['door_conference_main', 'door_conference_conf'],
  ['door_conference_conf', 'conf_east'],
  ['conf_east', 'conf_ne'],
  ['conf_ne', 'conf_north'],
  ['conf_east', 'conf_se'],
  ['conf_se', 'conf_south'],
  ['main_east', 'door_workshop_main'],
  ['door_workshop_main', 'door_workshop_workshop'],
  ['door_workshop_workshop', 'workshop_west'],
  ['workshop_west', 'workshop_center'],
  ['workshop_center', 'workshop_east'],
  ['main_east', 'door_breakroom_main'],
  ['main_south', 'door_breakroom_main'],
  ['main_south', 'door_personal_main'],
  ['door_personal_main', 'door_personal_personal'],
  ['door_personal_personal', 'personal_center'],
  ['personal_center', 'personal_vip_cushion'],
  ['door_breakroom_main', 'door_breakroom_break'],
  ['door_breakroom_break', 'break_center'],
  ['break_center', 'break_west'],
  ['break_center', 'break_east'],
  ['break_center', 'break_south'],
  ['break_west', DOG_BED_ENTRANCE_ID],
  ['break_south', DOG_BED_ENTRANCE_ID],
  ['main_gap_w', 'door_patio_main'],
  ['door_patio_main', 'door_patio_patio'],
  ['door_patio_patio', 'patio_center'],
  ['patio_center', 'patio_north'],
  ['main_west', 'main_gap_w'],
  ['main_east', 'main_gap_w']
];

function buildGraph(): {
  waypoints: readonly Waypoint[];
  byId: ReadonlyMap<string, Waypoint>;
} {
  const neighborMap = new Map<string, Set<string>>();
  for (const spec of NODE_SPECS) neighborMap.set(spec.id, new Set());
  for (const [a, b] of EDGES) {
    neighborMap.get(a)?.add(b);
    neighborMap.get(b)?.add(a);
  }
  const waypoints: Waypoint[] = NODE_SPECS.map((spec) => ({
    id: spec.id,
    room: spec.room,
    position: [...spec.position],
    neighbors: [...(neighborMap.get(spec.id) ?? [])],
    isDestination: spec.isDestination
  }));
  const byId = new Map<string, Waypoint>(waypoints.map((w) => [w.id, w]));
  return { waypoints, byId };
}

const { waypoints: BUILT_WAYPOINTS, byId: WAYPOINT_MAP } = buildGraph();

export const OFFICE_WAYPOINTS: readonly Waypoint[] = BUILT_WAYPOINTS;

export function getWaypoint(id: string): Waypoint | undefined {
  return WAYPOINT_MAP.get(id);
}

function distXZ(a: readonly [number, number, number], b: readonly [number, number, number]): number {
  return Math.hypot(a[0] - b[0], a[2] - b[2]);
}

export function findNearestWaypoint(x: number, z: number): Waypoint {
  let best = OFFICE_WAYPOINTS[0]!;
  let bestDist = Infinity;
  for (const wp of OFFICE_WAYPOINTS) {
    const d = Math.hypot(wp.position[0] - x, wp.position[2] - z);
    if (d < bestDist) {
      bestDist = d;
      best = wp;
    }
  }
  return best;
}

/** A* shortest path between two waypoint IDs (inclusive). Returns `[]` if unreachable. */
export function findPath(fromId: string, toId: string): Waypoint[] {
  const start = WAYPOINT_MAP.get(fromId);
  const goal = WAYPOINT_MAP.get(toId);
  if (!start || !goal) return [];
  if (fromId === toId) return [start];

  const open = new Set<string>([fromId]);
  const cameFrom = new Map<string, string>();
  const gScore = new Map<string, number>([[fromId, 0]]);
  const fScore = new Map<string, number>([[fromId, distXZ(start.position, goal.position)]]);

  while (open.size > 0) {
    let currentId = '';
    let currentF = Infinity;
    for (const id of open) {
      const f = fScore.get(id) ?? Infinity;
      if (f < currentF) {
        currentF = f;
        currentId = id;
      }
    }
    if (currentId === toId) {
      const path: Waypoint[] = [];
      let cursor: string | undefined = toId;
      while (cursor) {
        const wp = WAYPOINT_MAP.get(cursor);
        if (wp) path.push(wp);
        cursor = cameFrom.get(cursor);
      }
      path.reverse();
      return path;
    }

    open.delete(currentId);
    const current = WAYPOINT_MAP.get(currentId)!;
    const currentG = gScore.get(currentId) ?? Infinity;

    for (const neighborId of current.neighbors) {
      const neighbor = WAYPOINT_MAP.get(neighborId);
      if (!neighbor) continue;
      const tentativeG = currentG + distXZ(current.position, neighbor.position);
      if (tentativeG < (gScore.get(neighborId) ?? Infinity)) {
        cameFrom.set(neighborId, currentId);
        gScore.set(neighborId, tentativeG);
        fScore.set(neighborId, tentativeG + distXZ(neighbor.position, goal.position));
        open.add(neighborId);
      }
    }
  }

  return [];
}

/** Picks a random destination waypoint, preferring a room other than `excludeRoom`. */
export function pickRandomDestination(
  excludeRoom?: string,
  rng: () => number = Math.random
): Waypoint {
  const destinations = OFFICE_WAYPOINTS.filter((w) => w.isDestination !== false);
  const otherRoom = excludeRoom ? destinations.filter((w) => w.room !== excludeRoom) : destinations;
  const pool = otherRoom.length > 0 ? otherRoom : destinations;
  const index = Math.min(pool.length - 1, Math.floor(rng() * pool.length));
  return pool[index]!;
}
