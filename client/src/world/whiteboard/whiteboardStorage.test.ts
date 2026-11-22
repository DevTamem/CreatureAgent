// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import {
  WHITEBOARD_CANVAS_RESOLUTION,
  WHITEBOARD_MAX_HISTORY,
  WHITEBOARD_STORAGE_KEY,
  type WhiteboardSnapshot,
  type WhiteboardStroke
} from './whiteboardTypes.js';
import {
  addStickyToSnapshot,
  appendStrokeToSnapshot,
  clearWhiteboardSnapshot,
  createEmptyWhiteboardSnapshot,
  loadWhiteboardSnapshot,
  removeStickyFromSnapshot,
  saveWhiteboardSnapshot,
  updateStickyInSnapshot
} from './whiteboardStorage.js';
import { WhiteboardCanvas, doesStrokeIntersectCircle } from './WhiteboardCanvas.js';

describe('Phase 20.1 — whiteboardStorage & WhiteboardCanvas', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('initializes with a clean blank snapshot when localStorage is empty or corrupted', () => {
    const empty = loadWhiteboardSnapshot();
    expect(empty.version).toBe(1);
    expect(empty.strokes).toEqual([]);
    expect(empty.stickies).toEqual([]);

    // Corrupted JSON falls back cleanly
    window.localStorage.setItem(WHITEBOARD_STORAGE_KEY, '{corrupted json');
    const recoveredFromBadJson = loadWhiteboardSnapshot();
    expect(recoveredFromBadJson.strokes).toEqual([]);
    expect(recoveredFromBadJson.stickies).toEqual([]);

    // Schema mismatch falls back cleanly
    window.localStorage.setItem(
      WHITEBOARD_STORAGE_KEY,
      JSON.stringify({ version: 99, strokes: 'invalid' })
    );
    const recoveredFromBadSchema = loadWhiteboardSnapshot();
    expect(recoveredFromBadSchema.version).toBe(1);
    expect(recoveredFromBadSchema.strokes).toEqual([]);
  });

  it('round-trips empty, partial, and max-stroke payloads through localStorage', () => {
    // 1. Empty payload round-trip
    const empty = createEmptyWhiteboardSnapshot(1700000000000);
    saveWhiteboardSnapshot(empty);
    expect(loadWhiteboardSnapshot()).toEqual(empty);

    // 2. Partial payload with strokes and sticky notes
    let partial = appendStrokeToSnapshot(
      empty,
      {
        id: 'stroke-1',
        color: '#2563eb',
        width: 6,
        points: [
          { x: 100, y: 120 },
          { x: 240, y: 180 }
        ]
      },
      1700000001000
    );
    const addedSticky = addStickyToSnapshot(
      partial,
      {
        id: 'sticky-1',
        x: 320,
        y: 160,
        color: '#fef08a',
        text: 'Architecture review at 2 PM'
      },
      1700000002000
    );
    partial = addedSticky.snapshot;
    saveWhiteboardSnapshot(partial);

    const restoredPartial = loadWhiteboardSnapshot();
    expect(restoredPartial.strokes).toHaveLength(1);
    expect(restoredPartial.strokes[0]?.color).toBe('#2563eb');
    expect(restoredPartial.stickies).toHaveLength(1);
    expect(restoredPartial.stickies[0]?.text).toBe('Architecture review at 2 PM');

    // 3. Max-stroke payload (60 strokes) round-trip
    const manyStrokes: WhiteboardStroke[] = Array.from({ length: 60 }, (_, idx) => ({
      id: `stroke-${idx}`,
      color: idx % 2 === 0 ? '#1e293b' : '#059669',
      width: 3,
      points: [
        { x: idx * 10, y: 50 },
        { x: idx * 10 + 25, y: 150 }
      ]
    }));
    const maxPayload: WhiteboardSnapshot = {
      version: 1,
      updatedAt: 1700000005000,
      strokes: manyStrokes,
      stickies: partial.stickies
    };
    saveWhiteboardSnapshot(maxPayload);

    const restoredMax = loadWhiteboardSnapshot();
    expect(restoredMax.strokes).toHaveLength(60);
    expect(restoredMax.strokes[59]?.id).toBe('stroke-59');

    // Clear resets storage
    clearWhiteboardSnapshot();
    expect(loadWhiteboardSnapshot().strokes).toHaveLength(0);
  });

  it('supports sticky note CRUD (add, update text, move with boundary clamping, remove)', () => {
    const base = createEmptyWhiteboardSnapshot(1000);
    const { snapshot: withSticky, sticky } = addStickyToSnapshot(
      base,
      {
        id: 'sticky-crud-1',
        x: 2000, // out-of-bounds right, should clamp
        y: -50, // out-of-bounds top, should clamp
        color: '#bae6fd',
        text: 'Initial note'
      },
      2000
    );
    expect(sticky.x).toBeLessThanOrEqual(WHITEBOARD_CANVAS_RESOLUTION.width - 140);
    expect(sticky.y).toBeGreaterThanOrEqual(8);

    const updated = updateStickyInSnapshot(
      withSticky,
      'sticky-crud-1',
      { text: 'Updated note text', x: 180, y: 200 },
      3000
    );
    expect(updated.stickies[0]?.text).toBe('Updated note text');
    expect(updated.stickies[0]?.x).toBe(180);
    expect(updated.stickies[0]?.y).toBe(200);

    const afterRemove = removeStickyFromSnapshot(updated, 'sticky-crud-1', 4000);
    expect(afterRemove.stickies).toHaveLength(0);
  });

  it('renders strokes on WhiteboardCanvas, updates Three.js CanvasTexture, and enforces 50-action undo/redo buffer', () => {
    const engine = new WhiteboardCanvas({ autoLoad: true });
    expect(engine.canvas.width).toBe(1024);
    expect(engine.canvas.height).toBe(512);
    expect(engine.texture).toBeDefined();

    // Draw a freehand stroke with Emerald Green (#059669) and Bold width (12px)
    engine.setColor('#059669');
    engine.setStrokeWidth(12);
    engine.beginStroke({ x: 50, y: 50 });
    engine.appendStrokePoint({ x: 100, y: 100 });
    const completed = engine.endStroke();

    expect(completed).not.toBeNull();
    expect(completed?.color).toBe('#059669');
    expect(completed?.width).toBe(12);
    expect(engine.getSnapshot().strokes).toHaveLength(1);

    // Persisted automatically to localStorage
    expect(loadWhiteboardSnapshot().strokes).toHaveLength(1);

    // Undo and Redo restore stroke
    expect(engine.canUndo()).toBe(true);
    expect(engine.undo()).toBe(true);
    expect(engine.getSnapshot().strokes).toHaveLength(0);
    expect(engine.canRedo()).toBe(true);
    expect(engine.redo()).toBe(true);
    expect(engine.getSnapshot().strokes).toHaveLength(1);

    // Felt eraser removes intersecting stroke
    expect(
      doesStrokeIntersectCircle(engine.getSnapshot().strokes[0]!, { x: 75, y: 75 }, 24)
    ).toBe(true);
    expect(engine.eraseAt({ x: 75, y: 75 }, 24)).toBe(true);
    expect(engine.getSnapshot().strokes).toHaveLength(0);

    // Verify 50-action undo history cap
    for (let i = 0; i < 60; i++) {
      engine.addStroke({
        id: `s-${i}`,
        color: '#dc2626',
        width: 3,
        points: [
          { x: i * 5, y: 20 },
          { x: i * 5 + 10, y: 40 }
        ]
      });
    }
    expect(engine.getUndoCount()).toBe(WHITEBOARD_MAX_HISTORY);

    engine.dispose();
    expect(engine.isDisposed()).toBe(true);
  });
});
