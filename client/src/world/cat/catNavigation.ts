/**
 * Office/room waypoint graph + A* shortest path finder for the cat pet.
 * Coordinates are derived from the office floorplan in `worldConfig.ts`
 * (rooms, doorways, desks, planters, props). Pure data/logic only.
 */
import { CAT_HOUSE_CONFIG, CAT_HOUSE_ENTRANCE_ID, type Waypoint } from './catTypes.js';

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
  // Main open office (desks at z=-3, x=-4/0/4; desk-4 at (-4, 2); planter at (2, 2))
  N('main_west', 'main', -5.5, -0.5),
  N('main_center', 'main', 0, 0.5),
  N('main_east', 'main', 4.5, 0.5),
  N('main_south', 'main', -1, 4.5),
  N('main_gap_w', 'main', -2, -3, false),
  N(CAT_HOUSE_ENTRANCE_ID, 'main', CAT_HOUSE_CONFIG.housePosition[0] + 1.3, CAT_HOUSE_CONFIG.housePosition[2], false),

  // Doorway pass-through nodes: one inside each side of every doorway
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

  // Conference room (table at (-13, -2), chairs around it)
  N('conf_east', 'conference', -9.2, -2),
  N('conf_ne', 'conference', -10, -4.5, false),
  N('conf_north', 'conference', -12.5, -4.8),
  N('conf_se', 'conference', -10, 1.0, false),
  N('conf_south', 'conference', -12.5, 1.3),

  // Creature Workshop & Trophy Gallery (open center floor between stage, workbench & trophy wall)
  N('workshop_west', 'workshop', 9.2, -1.2),
  N('workshop_center', 'workshop', 13, -2.5),
  N('workshop_east', 'workshop', 15.2, -2.5),

  // Breakroom (coffee bar (1.6, 8.2), cooler (8.4, 8.2), beanbags at z=12.6)
  N('break_center', 'breakroom', 5, 9.5),
  N('break_west', 'breakroom', 2.5, 10.5),
  N('break_east', 'breakroom', 8, 10.5),
  N('break_south', 'breakroom', 5, 13.2),

  // Patio (picnic tables at (+-3.5, -11))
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
  ['main_south', CAT_HOUSE_ENTRANCE_ID],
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
  ['main_gap_w', 'door_patio_main'],
  ['door_patio_main', 'door_patio_patio'],
  ['door_patio_patio', 'patio_center'],
  ['patio_center', 'patio_north']
];

function buildWaypoints(): Waypoint[] {
  const byId = new Map<string, Waypoint>();
  for (const spec of NODE_SPECS) {
    byId.set(spec.id, {
      id: spec.id,
      room: spec.room,
      position: [...spec.position],
      neighbors: [],
      isDestination: spec.isDestination
    });
  }
  // Connections are declared once and mirrored so the graph is always undirected/symmetric.
  for (const [a, b] of EDGES) {
    const wa = byId.get(a);
    const wb = byId.get(b);
    if (!wa || !wb) throw new Error(`catNavigation: unknown edge ${a} <-> ${b}`);
    if (!wa.neighbors.includes(b)) wa.neighbors.push(b);
    if (!wb.neighbors.includes(a)) wb.neighbors.push(a);
  }
  return [...byId.values()];
}

export const CAT_WAYPOINTS: readonly Waypoint[] = buildWaypoints();

const WAYPOINT_BY_ID: ReadonlyMap<string, Waypoint> = new Map(
  CAT_WAYPOINTS.map((w) => [w.id, w])
);

export function getWaypoint(id: string): Waypoint | undefined {
  return WAYPOINT_BY_ID.get(id);
}

function distXZ(a: readonly number[], b: readonly number[]): number {
  return Math.hypot(a[0]! - b[0]!, a[2]! - b[2]!);
}

/** Returns the waypoint closest to (x, z) by XZ distance. */
export function findNearestWaypoint(x: number, z: number): Waypoint {
  let best = CAT_WAYPOINTS[0]!;
  let bestDist = Infinity;
  for (const w of CAT_WAYPOINTS) {
    const d = Math.hypot(w.position[0] - x, w.position[2] - z);
    if (d < bestDist) {
      bestDist = d;
      best = w;
    }
  }
  return best;
}

/**
 * A* shortest path over the waypoint graph. Returns the ordered waypoints from `startId` to
 * `targetId` inclusive (`[waypoint]` when identical), or `[]` for unknown ids / no route.
 */
export function findPath(startId: string, targetId: string): Waypoint[] {
  const start = WAYPOINT_BY_ID.get(startId);
  const target = WAYPOINT_BY_ID.get(targetId);
  if (!start || !target) return [];
  if (start.id === target.id) return [start];

  const gScore = new Map<string, number>([[start.id, 0]]);
  const cameFrom = new Map<string, string>();
  const open = new Set<string>([start.id]);
  const closed = new Set<string>();

  while (open.size > 0) {
    let currentId = '';
    let bestF = Infinity;
    for (const id of open) {
      const w = WAYPOINT_BY_ID.get(id)!;
      const f = (gScore.get(id) ?? Infinity) + distXZ(w.position, target.position);
      if (f < bestF) {
        bestF = f;
        currentId = id;
      }
    }
    if (currentId === target.id) {
      const path: Waypoint[] = [];
      let cursor: string | undefined = currentId;
      while (cursor !== undefined) {
        path.unshift(WAYPOINT_BY_ID.get(cursor)!);
        cursor = cameFrom.get(cursor);
      }
      return path;
    }
    open.delete(currentId);
    closed.add(currentId);
    const current = WAYPOINT_BY_ID.get(currentId)!;
    for (const nid of current.neighbors) {
      if (closed.has(nid)) continue;
      const neighbor = WAYPOINT_BY_ID.get(nid);
      if (!neighbor) continue;
      const tentative = (gScore.get(currentId) ?? Infinity) + distXZ(current.position, neighbor.position);
      if (tentative < (gScore.get(nid) ?? Infinity)) {
        cameFrom.set(nid, currentId);
        gScore.set(nid, tentative);
        open.add(nid);
      }
    }
  }
  return [];
}

/** All valid wandering destinations (room spots; excludes doorway pass-through nodes). */
export function getDestinationWaypoints(): Waypoint[] {
  return CAT_WAYPOINTS.filter((w) => w.isDestination !== false);
}

/**
 * Picks a random destination waypoint other than `fromId`, preferring a different room when one
 * exists. Returns `null` only if no destination is available.
 */
export function pickRandomDestination(
  fromId: string,
  rng: () => number = Math.random
): Waypoint | null {
  const from = WAYPOINT_BY_ID.get(fromId);
  const candidates = getDestinationWaypoints().filter((w) => w.id !== fromId);
  if (candidates.length === 0) return null;
  const otherRoom = from ? candidates.filter((w) => w.room !== from.room) : candidates;
  const pool = otherRoom.length > 0 ? otherRoom : candidates;
  const index = Math.min(pool.length - 1, Math.floor(rng() * pool.length));
  return pool[index] ?? null;
}
