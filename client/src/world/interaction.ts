/**
 * First-person interaction logic (P11). Pure math/data - no three.js or React imports so it is
 * unit-testable in node. Targeting combines a camera-center ray with a proximity limit
 * (INTERACTION_RANGE) and line-of-sight occlusion against furniture and room walls.
 * The registry only maps interactables to panel requests; it never owns business logic.
 */
import {
  DESK_DIMENSIONS,
  INTERACTION_RANGE,
  PLANTERS,
  ROOM,
  TASK_BOARD,
  WORKSTATIONS
} from './worldConfig.js';
import type { Vec3, Workstation } from './worldConfig.js';

export type InteractableType = 'computer' | 'creature' | 'task_board' | 'desk';

/** Oriented box. `rotY` is a rotation about Y in radians (three.js convention). */
export interface Obb {
  center: Vec3;
  half: Vec3;
  rotY: number;
}

export interface Interactable {
  id: string;
  type: InteractableType;
  deskId: string | null;
  agentId: string | null;
  box: Obb;
  /** Occluder that must be ignored when testing line of sight to this interactable. */
  ignoreOccluderId: string | null;
}

export interface Occluder {
  id: string;
  box: Obb;
}

export interface TargetHit {
  interactable: Interactable;
  distance: number;
}

/** Small padding so tiny objects remain easy to aim at. */
const AIM_PAD = 0.05;
/** Slack when comparing occluder entry distance against the target distance. */
const OCCLUSION_EPS = 0.03;
/** Tolerance for treating a point on a wall surface as inside the room. */
const WALL_TOL = 0.2;

export function deskLocalToWorld(ws: Workstation, local: Vec3): Vec3 {
  const rot = (ws.rotationDeg * Math.PI) / 180;
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return [
    ws.position[0] + local[0] * c + local[2] * s,
    ws.position[1] + local[1],
    ws.position[2] - local[0] * s + local[2] * c
  ];
}

/** Ray vs oriented box. Returns the entry distance (0 if the origin is inside) or null. */
export function rayObb(origin: Vec3, dir: Vec3, box: Obb, pad = 0): number | null {
  const c = Math.cos(box.rotY);
  const s = Math.sin(box.rotY);
  const dx = origin[0] - box.center[0];
  const dy = origin[1] - box.center[1];
  const dz = origin[2] - box.center[2];
  const o = [dx * c - dz * s, dy, dx * s + dz * c];
  const d = [dir[0] * c - dir[2] * s, dir[1], dir[0] * s + dir[2] * c];
  let tMin = 0;
  let tMax = Number.POSITIVE_INFINITY;
  for (let i = 0; i < 3; i++) {
    const h = box.half[i] + pad;
    const oi = o[i] as number;
    const di = d[i] as number;
    if (Math.abs(di) < 1e-9) {
      if (oi < -h || oi > h) return null;
    } else {
      let t1 = (-h - oi) / di;
      let t2 = (h - oi) / di;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) return null;
    }
  }
  return tMin;
}

export function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v[0], v[1], v[2]);
  return len === 0 ? [0, 0, -1] : [v[0] / len, v[1] / len, v[2] / len];
}

/** True when the point is inside the (convex) room interior, allowing wall-surface tolerance. */
export function insideRoom(p: Vec3): boolean {
  return (
    Math.abs(p[0]) <= ROOM.width / 2 + WALL_TOL &&
    Math.abs(p[2]) <= ROOM.depth / 2 + WALL_TOL &&
    p[1] >= -WALL_TOL &&
    p[1] <= ROOM.wallHeight + WALL_TOL
  );
}

/** Furniture that blocks line of sight: desks and planters. Walls are handled by `insideRoom`. */
export function buildOccluders(workstations: readonly Workstation[] = WORKSTATIONS): Occluder[] {
  const { width: w, depth: d, height: h } = DESK_DIMENSIONS;
  const occluders: Occluder[] = workstations.map((ws) => ({
    id: ws.deskId,
    box: {
      center: deskLocalToWorld(ws, [0, h / 2, 0]),
      half: [w / 2, h / 2, d / 2],
      rotY: (ws.rotationDeg * Math.PI) / 180
    }
  }));
  for (const p of PLANTERS) {
    occluders.push({
      id: p.id,
      box: {
        center: [p.position[0], 0.8, p.position[2]],
        half: [p.radius, 0.8, p.radius],
        rotY: 0
      }
    });
  }
  return occluders;
}

/**
 * Interactables for the office. `agentByDesk` maps deskId -> agentId for creatures
 * currently seated at a workstation (backend-confirmed assignment).
 */
export function buildInteractables(
  agentByDesk: ReadonlyMap<string, string>,
  workstations: readonly Workstation[] = WORKSTATIONS
): Interactable[] {
  const { width: w, depth: d, height: h } = DESK_DIMENSIONS;
  const list: Interactable[] = [];
  for (const ws of workstations) {
    const rotY = (ws.rotationDeg * Math.PI) / 180;
    const agentId = agentByDesk.get(ws.deskId) ?? null;
    list.push({
      id: `computer:${ws.deskId}`,
      type: 'computer',
      deskId: ws.deskId,
      agentId,
      box: { center: deskLocalToWorld(ws, [0, h + 0.31, -0.05]), half: [0.4, 0.32, 0.12], rotY },
      ignoreOccluderId: null
    });
    list.push({
      id: `desk:${ws.deskId}`,
      type: 'desk',
      deskId: ws.deskId,
      agentId,
      box: { center: deskLocalToWorld(ws, [0, h / 2, 0]), half: [w / 2, h / 2, d / 2], rotY },
      ignoreOccluderId: ws.deskId
    });
    if (agentId) {
      list.push({
        id: `creature:${ws.deskId}`,
        type: 'creature',
        deskId: ws.deskId,
        agentId,
        box: { center: deskLocalToWorld(ws, [0, 0.95, -0.9]), half: [0.3, 0.5, 0.3], rotY },
        ignoreOccluderId: null
      });
    }
  }
  list.push({
    id: `task_board:${TASK_BOARD.id}`,
    type: 'task_board',
    deskId: null,
    agentId: null,
    box: {
      center: TASK_BOARD.position,
      half: [TASK_BOARD.size[0] / 2, TASK_BOARD.size[1] / 2, TASK_BOARD.size[2] / 2],
      rotY: 0
    },
    ignoreOccluderId: null
  });
  return list;
}

/** True when any occluder lies strictly between `from` and `to`. */
export function segmentBlocked(
  from: Vec3,
  to: Vec3,
  occluders: readonly Occluder[],
  ignoreId: string | null = null
): boolean {
  const dist = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  if (dist < 1e-6) return false;
  const dir = normalize([to[0] - from[0], to[1] - from[1], to[2] - from[2]]);
  for (const occ of occluders) {
    if (occ.id === ignoreId) continue;
    const t = rayObb(from, dir, occ.box);
    if (t !== null && t < dist - OCCLUSION_EPS) return true;
  }
  return false;
}

/**
 * Picks the nearest interactable hit by the camera-center ray that is within `range`,
 * inside the room and not occluded by furniture.
 */
export function findTarget(
  origin: Vec3,
  direction: Vec3,
  interactables: readonly Interactable[],
  occluders: readonly Occluder[],
  range = INTERACTION_RANGE
): TargetHit | null {
  const dir = normalize(direction);
  let best: TargetHit | null = null;
  for (const it of interactables) {
    const t = rayObb(origin, dir, it.box, AIM_PAD);
    if (t === null || t > range) continue;
    if (best && t >= best.distance) continue;
    const hitPoint: Vec3 = [origin[0] + dir[0] * t, origin[1] + dir[1] * t, origin[2] + dir[2] * t];
    if (!insideRoom(hitPoint)) continue;
    if (segmentBlocked(origin, hitPoint, occluders, it.ignoreOccluderId)) continue;
    best = { interactable: it, distance: t };
  }
  return best;
}

/* ---------------- Registry: interactable type -> panel request ---------------- */

export type InteractionPanelKind = 'terminal' | 'agent_details' | 'task_board' | 'desk_info';

export interface InteractionRequest {
  kind: InteractionPanelKind;
  interactableId: string;
  deskId: string | null;
  agentId: string | null;
}

export interface InteractionContext {
  agentName?: string | null;
}

interface RegistryEntry {
  prompt: (ctx: InteractionContext) => string;
  panel: (it: Interactable) => InteractionPanelKind;
}

/** Central registry. Entries only choose a prompt and which shared panel to open. */
export const INTERACTION_REGISTRY: Record<InteractableType, RegistryEntry> = {
  computer: {
    prompt: ({ agentName }) => (agentName ? `Inspect ${agentName}'s Computer` : 'Inspect Computer'),
    // A computer without a seated creature has no terminal to attach to.
    panel: (it) => (it.agentId ? 'terminal' : 'desk_info')
  },
  creature: {
    prompt: ({ agentName }) => (agentName ? `Talk to ${agentName}` : 'Talk to Creature'),
    panel: (it) => (it.agentId ? 'agent_details' : 'desk_info')
  },
  task_board: {
    prompt: () => 'Open Task Board',
    panel: () => 'task_board'
  },
  desk: {
    prompt: () => 'Inspect Desk',
    panel: () => 'desk_info'
  }
};

export function interactionPrompt(it: Interactable, ctx: InteractionContext = {}): string {
  return INTERACTION_REGISTRY[it.type].prompt(ctx);
}

export function resolveInteraction(it: Interactable): InteractionRequest {
  return {
    kind: INTERACTION_REGISTRY[it.type].panel(it),
    interactableId: it.id,
    deskId: it.deskId,
    agentId: it.agentId
  };
}

/** Only a fresh (non-repeat) E press activates; auto-repeat is ignored. */
export function isActivationKey(e: { code: string; repeat: boolean }): boolean {
  return e.code === 'KeyE' && !e.repeat;
}
