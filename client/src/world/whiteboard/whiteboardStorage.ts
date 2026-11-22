/**
 * Phase 20.1: Whiteboard localStorage Persistence Manager
 * Manages serialization, Zod schema validation, and corruption recovery for
 * `creature_whiteboard_conference_v1`.
 */
import { z } from 'zod';
import {
  WHITEBOARD_CANVAS_RESOLUTION,
  WHITEBOARD_STICKY_COLORS,
  WHITEBOARD_STORAGE_KEY,
  type WhiteboardSnapshot,
  type WhiteboardSticky,
  type WhiteboardStickyColor,
  type WhiteboardStroke
} from './whiteboardTypes.js';

export const WhiteboardPointSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite()
});

export const WhiteboardStrokeSchema = z.object({
  id: z.string().min(1),
  color: z.string().min(1),
  width: z.number().finite().positive().max(64),
  points: z.array(WhiteboardPointSchema).min(1)
});

export const WhiteboardStickyColorSchema = z.enum(WHITEBOARD_STICKY_COLORS);

export const WhiteboardStickySchema = z.object({
  id: z.string().min(1),
  x: z.number().finite(),
  y: z.number().finite(),
  color: WhiteboardStickyColorSchema,
  text: z.string()
});

export const WhiteboardMindMapNodeSchema = z.object({
  id: z.string().min(1),
  x: z.number().finite(),
  y: z.number().finite(),
  label: z.string(),
  color: z.string().min(1),
  connectedTo: z.array(z.string()).optional()
});

export const WhiteboardSnapshotSchema = z.object({
  version: z.literal(1),
  updatedAt: z.number().finite().nonnegative(),
  strokes: z.array(WhiteboardStrokeSchema),
  stickies: z.array(WhiteboardStickySchema),
  nodes: z.array(WhiteboardMindMapNodeSchema).optional()
});

export function createEmptyWhiteboardSnapshot(now: number = Date.now()): WhiteboardSnapshot {
  return {
    version: 1,
    updatedAt: Number.isFinite(now) && now >= 0 ? now : Date.now(),
    strokes: [],
    stickies: []
  };
}

function getDefaultStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof localStorage !== 'undefined') {
      return localStorage;
    }
  } catch {
    /* ignore security/access errors */
  }
  return null;
}

/**
 * Clamps sticky note coordinates so they stay inside the 1024×512 whiteboard surface.
 */
export function clampStickyCoords(x: number, y: number): { x: number; y: number } {
  const maxX = WHITEBOARD_CANVAS_RESOLUTION.width - 140;
  const maxY = WHITEBOARD_CANVAS_RESOLUTION.height - 100;
  const safeX = Number.isFinite(x) ? Math.max(8, Math.min(maxX, x)) : 32;
  const safeY = Number.isFinite(y) ? Math.max(8, Math.min(maxY, y)) : 32;
  return { x: safeX, y: safeY };
}

/**
 * Loads and validates the Conference Whiteboard snapshot from `localStorage`.
 * Falls back to a clean blank snapshot if storage is empty, malformed JSON, or fails Zod validation.
 */
export function loadWhiteboardSnapshot(
  storage: Pick<Storage, 'getItem'> | null = getDefaultStorage()
): WhiteboardSnapshot {
  if (!storage) {
    return createEmptyWhiteboardSnapshot();
  }
  try {
    const raw = storage.getItem(WHITEBOARD_STORAGE_KEY);
    if (!raw || typeof raw !== 'string' || raw.trim().length === 0) {
      return createEmptyWhiteboardSnapshot();
    }
    const parsed: unknown = JSON.parse(raw);
    const result = WhiteboardSnapshotSchema.safeParse(parsed);
    if (!result.success) {
      return createEmptyWhiteboardSnapshot();
    }
    return {
      version: 1,
      updatedAt: result.data.updatedAt,
      strokes: result.data.strokes,
      stickies: result.data.stickies,
      ...(result.data.nodes ? { nodes: result.data.nodes } : {})
    };
  } catch {
    return createEmptyWhiteboardSnapshot();
  }
}

/**
 * Validates and persists a `WhiteboardSnapshot` to `localStorage` under `creature_whiteboard_conference_v1`.
 */
export function saveWhiteboardSnapshot(
  snapshot: WhiteboardSnapshot,
  storage: Pick<Storage, 'setItem'> | null = getDefaultStorage()
): WhiteboardSnapshot {
  const result = WhiteboardSnapshotSchema.safeParse(snapshot);
  const validSnapshot: WhiteboardSnapshot = result.success
    ? {
        version: 1,
        updatedAt: result.data.updatedAt,
        strokes: result.data.strokes,
        stickies: result.data.stickies,
        ...(result.data.nodes ? { nodes: result.data.nodes } : {})
      }
    : createEmptyWhiteboardSnapshot();

  if (storage) {
    try {
      storage.setItem(WHITEBOARD_STORAGE_KEY, JSON.stringify(validSnapshot));
    } catch {
      /* ignore quota / private-browsing storage errors */
    }
  }
  return validSnapshot;
}

/**
 * Clears the persisted Conference Whiteboard snapshot and returns a blank snapshot.
 */
export function clearWhiteboardSnapshot(
  storage: Pick<Storage, 'removeItem' | 'setItem'> | null = getDefaultStorage()
): WhiteboardSnapshot {
  const empty = createEmptyWhiteboardSnapshot();
  if (storage) {
    try {
      storage.removeItem(WHITEBOARD_STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }
  return empty;
}

/**
 * Pure CRUD helpers for strokes and sticky notes on a `WhiteboardSnapshot`.
 */
export function appendStrokeToSnapshot(
  snapshot: WhiteboardSnapshot,
  stroke: WhiteboardStroke,
  now: number = Date.now()
): WhiteboardSnapshot {
  if (!stroke.points || stroke.points.length === 0) {
    return snapshot;
  }
  return {
    ...snapshot,
    version: 1,
    updatedAt: now,
    strokes: [...snapshot.strokes, stroke]
  };
}

export function addStickyToSnapshot(
  snapshot: WhiteboardSnapshot,
  input: { id?: string; x: number; y: number; color: WhiteboardStickyColor; text?: string },
  now: number = Date.now()
): { snapshot: WhiteboardSnapshot; sticky: WhiteboardSticky } {
  const coords = clampStickyCoords(input.x, input.y);
  const sticky: WhiteboardSticky = {
    id: input.id ?? `sticky-${now}-${snapshot.stickies.length + 1}`,
    x: coords.x,
    y: coords.y,
    color: input.color,
    text: input.text ?? ''
  };
  return {
    sticky,
    snapshot: {
      ...snapshot,
      version: 1,
      updatedAt: now,
      stickies: [...snapshot.stickies, sticky]
    }
  };
}

export function updateStickyInSnapshot(
  snapshot: WhiteboardSnapshot,
  id: string,
  updates: Partial<Pick<WhiteboardSticky, 'x' | 'y' | 'color' | 'text'>>,
  now: number = Date.now()
): WhiteboardSnapshot {
  let changed = false;
  const nextStickies = snapshot.stickies.map((sticky) => {
    if (sticky.id !== id) return sticky;
    changed = true;
    const coords =
      updates.x !== undefined || updates.y !== undefined
        ? clampStickyCoords(updates.x ?? sticky.x, updates.y ?? sticky.y)
        : { x: sticky.x, y: sticky.y };
    return {
      ...sticky,
      x: coords.x,
      y: coords.y,
      color: updates.color ?? sticky.color,
      text: updates.text !== undefined ? updates.text : sticky.text
    };
  });
  if (!changed) return snapshot;
  return {
    ...snapshot,
    version: 1,
    updatedAt: now,
    stickies: nextStickies
  };
}

export function removeStickyFromSnapshot(
  snapshot: WhiteboardSnapshot,
  id: string,
  now: number = Date.now()
): WhiteboardSnapshot {
  const filtered = snapshot.stickies.filter((s) => s.id !== id);
  if (filtered.length === snapshot.stickies.length) return snapshot;
  return {
    ...snapshot,
    version: 1,
    updatedAt: now,
    stickies: filtered
  };
}
