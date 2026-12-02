/**
 * Phase 20.1: Headless Offscreen 2D Canvas Drawing Engine (`1024×512`)
 * Produces real-time `THREE.CanvasTexture` updates for the 3D Conference Room East wall
 * and manages freehand marker strokes, radius-based felt eraser, sticky notes, and a 50-action
 * undo/redo history buffer with `localStorage` persistence.
 */
import * as THREE from 'three';
import { getSafe2dContext } from '../tv/CctvChannel.js';
import {
  WHITEBOARD_CANVAS_RESOLUTION,
  WHITEBOARD_ERASER_RADIUS,
  WHITEBOARD_MAX_HISTORY,
  type WhiteboardMarkerColor,
  type WhiteboardPoint,
  type WhiteboardSnapshot,
  type WhiteboardSticky,
  type WhiteboardStickyColor,
  type WhiteboardStroke,
  type WhiteboardStrokeWidth,
  type WhiteboardTool
} from './whiteboardTypes.js';
import {
  clampStickyCoords,
  createEmptyWhiteboardSnapshot,
  loadWhiteboardSnapshot,
  saveWhiteboardSnapshot
} from './whiteboardStorage.js';

interface HistoryState {
  strokes: readonly WhiteboardStroke[];
  stickies: readonly WhiteboardSticky[];
}

export type WhiteboardChangeListener = (snapshot: WhiteboardSnapshot) => void;

/**
 * Distance from point `p` to line segment `a`–`b`.
 */
export function pointToSegmentDistance(
  p: WhiteboardPoint,
  a: WhiteboardPoint,
  b: WhiteboardPoint
): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) {
    return Math.hypot(p.x - a.x, p.y - a.y);
  }
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  const projX = a.x + t * dx;
  const projY = a.y + t * dy;
  return Math.hypot(p.x - projX, p.y - projY);
}

/**
 * Checks whether any point or segment of `stroke` falls within `radius` pixels of `center`.
 */
export function doesStrokeIntersectCircle(
  stroke: WhiteboardStroke,
  center: WhiteboardPoint,
  radius: number = WHITEBOARD_ERASER_RADIUS
): boolean {
  const effectiveRadius = radius + (stroke.width || 3) * 0.5;
  const pts = stroke.points;
  if (pts.length === 0) return false;
  if (pts.length === 1) {
    const p0 = pts[0]!;
    return Math.hypot(center.x - p0.x, center.y - p0.y) <= effectiveRadius;
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    if (pointToSegmentDistance(center, a, b) <= effectiveRadius) {
      return true;
    }
  }
  return false;
}

/**
 * Renders the full whiteboard state (glossy dry-erase background, subtle dot grid,
 * freehand marker strokes, and pastel sticky notes) onto any 2D canvas context.
 */
export function renderWhiteboardToContext(
  ctx: CanvasRenderingContext2D,
  snapshot: Pick<WhiteboardSnapshot, 'strokes' | 'stickies'>,
  activeStroke: WhiteboardStroke | null = null
): void {
  const { width: w, height: h } = WHITEBOARD_CANVAS_RESOLUTION;

  ctx.clearRect(0, 0, w, h);

  // Glossy white writing plane (#f8fafc)
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural grid dots
  ctx.fillStyle = '#cbd5e1';
  for (let x = 32; x < w; x += 32) {
    for (let y = 32; y < h; y += 32) {
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // Subtle inner frame shadow
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);

  const allStrokes = activeStroke ? [...snapshot.strokes, activeStroke] : snapshot.strokes;

  // Draw freehand marker strokes
  for (const stroke of allStrokes) {
    if (!stroke.points || stroke.points.length === 0) continue;
    ctx.save();
    ctx.strokeStyle = stroke.color;
    ctx.fillStyle = stroke.color;
    ctx.lineWidth = stroke.width;
    if ('lineCap' in ctx) ctx.lineCap = 'round';
    if ('lineJoin' in ctx) ctx.lineJoin = 'round';

    const pts = stroke.points;
    if (pts.length === 1) {
      const p0 = pts[0]!;
      ctx.beginPath();
      ctx.arc(p0.x, p0.y, Math.max(1.5, stroke.width / 2), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(pts[0]!.x, pts[0]!.y);
      for (let i = 1; i < pts.length; i++) {
        const pt = pts[i]!;
        ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // Draw pastel sticky notes
  for (const sticky of snapshot.stickies) {
    const sw = 148;
    const sh = 104;
    ctx.save();

    // Soft drop shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
    ctx.fillRect(sticky.x + 4, sticky.y + 5, sw, sh);

    // Sticky note body
    ctx.fillStyle = sticky.color;
    ctx.fillRect(sticky.x, sticky.y, sw, sh);

    // Top adhesive strip
    ctx.fillStyle = 'rgba(15, 23, 42, 0.06)';
    ctx.fillRect(sticky.x, sticky.y, sw, 18);

    // Crisp cartoon border
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(sticky.x, sticky.y, sw, sh);

    // Sticky text lines
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 13px sans-serif';
    const rawLines = (sticky.text || '').split('\n');
    let lineY = sticky.y + 34;
    for (const rawLine of rawLines) {
      const text = rawLine.trim();
      if (text.length === 0) {
        lineY += 16;
        continue;
      }
      // Simple word wrap at ~18 chars per line
      for (let offset = 0; offset < text.length; offset += 18) {
        if (lineY > sticky.y + sh - 10) break;
        ctx.fillText(text.slice(offset, offset + 18), sticky.x + 10, lineY);
        lineY += 16;
      }
    }

    ctx.restore();
  }
}

export interface WhiteboardCanvasOptions {
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
  autoLoad?: boolean;
}

export class WhiteboardCanvas {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;

  private readonly ctx: CanvasRenderingContext2D;
  private readonly storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null | undefined;
  private strokes: WhiteboardStroke[] = [];
  private stickies: WhiteboardSticky[] = [];
  private updatedAt: number = Date.now();

  private activeTool: WhiteboardTool = 'marker';
  private activeColor: WhiteboardMarkerColor = '#1e293b';
  private activeWidth: WhiteboardStrokeWidth = 6;
  private activeStickyColor: WhiteboardStickyColor = '#fef08a';

  private inProgressStroke: WhiteboardStroke | null = null;
  private undoStack: HistoryState[] = [];
  private redoStack: HistoryState[] = [];
  private listeners = new Set<WhiteboardChangeListener>();
  private rafHandle: number | null = null;
  private textFlushRafHandle: number | null = null;
  private disposed = false;
  private strokeCounter = 0;

  constructor(options: WhiteboardCanvasOptions = {}) {
    this.storage = options.storage;
    this.canvas = document.createElement('canvas');
    this.canvas.width = WHITEBOARD_CANVAS_RESOLUTION.width;
    this.canvas.height = WHITEBOARD_CANVAS_RESOLUTION.height;
    this.ctx = getSafe2dContext(this.canvas);

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;

    if (options.autoLoad !== false) {
      const initial = loadWhiteboardSnapshot(this.storage);
      this.strokes = [...initial.strokes];
      this.stickies = [...initial.stickies];
      this.updatedAt = initial.updatedAt;
    }

    this.renderImmediate();
  }

  public getTool(): WhiteboardTool {
    return this.activeTool;
  }

  public setTool(tool: WhiteboardTool): void {
    this.activeTool = tool;
  }

  public getColor(): WhiteboardMarkerColor {
    return this.activeColor;
  }

  public setColor(color: WhiteboardMarkerColor): void {
    this.activeColor = color;
  }

  public getStrokeWidth(): WhiteboardStrokeWidth {
    return this.activeWidth;
  }

  public setStrokeWidth(width: WhiteboardStrokeWidth): void {
    this.activeWidth = width;
  }

  public getStickyColor(): WhiteboardStickyColor {
    return this.activeStickyColor;
  }

  public setStickyColor(color: WhiteboardStickyColor): void {
    this.activeStickyColor = color;
  }

  public getInProgressStroke(): WhiteboardStroke | null {
    return this.inProgressStroke;
  }

  public getSnapshot(): WhiteboardSnapshot {
    return {
      version: 1,
      updatedAt: this.updatedAt,
      strokes: [...this.strokes],
      stickies: [...this.stickies]
    };
  }

  public loadSnapshot(snapshot: WhiteboardSnapshot, persist = false): void {
    this.strokes = snapshot.strokes.map((s) => ({
      ...s,
      points: [...s.points]
    }));
    this.stickies = snapshot.stickies.map((s) => ({ ...s }));
    this.updatedAt = snapshot.updatedAt || Date.now();
    this.undoStack = [];
    this.redoStack = [];
    this.inProgressStroke = null;
    if (persist) {
      saveWhiteboardSnapshot(this.getSnapshot(), this.storage);
    }
    this.renderImmediate();
    this.notifyListeners();
  }

  private pushHistory(): void {
    this.undoStack.push({
      strokes: this.strokes.map((s) => ({ ...s, points: [...s.points] })),
      stickies: this.stickies.map((s) => ({ ...s }))
    });
    if (this.undoStack.length > WHITEBOARD_MAX_HISTORY) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  public canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public getUndoCount(): number {
    return this.undoStack.length;
  }

  public getRedoCount(): number {
    return this.redoStack.length;
  }

  public beginStroke(point: WhiteboardPoint): string {
    this.strokeCounter += 1;
    const id = `stroke-${Date.now()}-${this.strokeCounter}`;
    this.inProgressStroke = {
      id,
      color: this.activeColor,
      width: this.activeWidth,
      points: [{ x: point.x, y: point.y }]
    };
    this.renderImmediate();
    this.scheduleTextureUpdate();
    return id;
  }

  public appendStrokePoint(point: WhiteboardPoint): void {
    if (!this.inProgressStroke) return;
    this.inProgressStroke = {
      ...this.inProgressStroke,
      points: [...this.inProgressStroke.points, { x: point.x, y: point.y }]
    };
    this.renderImmediate();
    this.scheduleTextureUpdate();
  }

  public endStroke(): WhiteboardStroke | null {
    if (!this.inProgressStroke) return null;
    const completed = this.inProgressStroke;
    this.inProgressStroke = null;
    if (completed.points.length === 0) return null;
    this.pushHistory();
    this.strokes = [...this.strokes, completed];
    this.commitMutation();
    return completed;
  }

  public addStroke(stroke: WhiteboardStroke): WhiteboardStroke {
    if (!stroke.points || stroke.points.length === 0) return stroke;
    this.pushHistory();
    const copy: WhiteboardStroke = {
      id: stroke.id,
      color: stroke.color,
      width: stroke.width,
      points: stroke.points.map((p) => ({ x: p.x, y: p.y }))
    };
    this.strokes = [...this.strokes, copy];
    this.commitMutation();
    return copy;
  }

  /**
   * Felt block eraser (`24px` default radius): removes any stroke intersecting `point`.
   */
  public eraseAt(point: WhiteboardPoint, radius: number = WHITEBOARD_ERASER_RADIUS): boolean {
    const remaining = this.strokes.filter(
      (stroke) => !doesStrokeIntersectCircle(stroke, point, radius)
    );
    if (remaining.length === this.strokes.length) {
      return false;
    }
    this.pushHistory();
    this.strokes = remaining;
    this.commitMutation();
    return true;
  }

  public addSticky(input: {
    id?: string;
    x: number;
    y: number;
    color?: WhiteboardStickyColor;
    text?: string;
  }): WhiteboardSticky {
    this.pushHistory();
    const coords = clampStickyCoords(input.x, input.y);
    const sticky: WhiteboardSticky = {
      id: input.id ?? `sticky-${Date.now()}-${this.stickies.length + 1}`,
      x: coords.x,
      y: coords.y,
      color: input.color ?? this.activeStickyColor,
      text: input.text ?? ''
    };
    this.stickies = [...this.stickies, sticky];
    this.commitMutation();
    return sticky;
  }

  public updateStickyText(id: string, text: string): boolean {
    const existing = this.stickies.find((s) => s.id === id);
    if (!existing || existing.text === text) return false;
    this.pushHistory();
    this.stickies = this.stickies.map((s) => (s.id === id ? { ...s, text } : s));
    this.updatedAt = Date.now();
    this.notifyListeners();
    this.scheduleDeferredPersistAndRender();
    return true;
  }

  public moveSticky(id: string, x: number, y: number): boolean {
    const existing = this.stickies.find((s) => s.id === id);
    if (!existing) return false;
    const coords = clampStickyCoords(x, y);
    if (existing.x === coords.x && existing.y === coords.y) return false;
    this.pushHistory();
    this.stickies = this.stickies.map((s) =>
      s.id === id ? { ...s, x: coords.x, y: coords.y } : s
    );
    this.commitMutation();
    return true;
  }

  public removeSticky(id: string): boolean {
    if (!this.stickies.some((s) => s.id === id)) return false;
    this.pushHistory();
    this.stickies = this.stickies.filter((s) => s.id !== id);
    this.commitMutation();
    return true;
  }

  public undo(): boolean {
    const prev = this.undoStack.pop();
    if (!prev) return false;
    this.redoStack.push({
      strokes: this.strokes.map((s) => ({ ...s, points: [...s.points] })),
      stickies: this.stickies.map((s) => ({ ...s }))
    });
    if (this.redoStack.length > WHITEBOARD_MAX_HISTORY) {
      this.redoStack.shift();
    }
    this.strokes = prev.strokes.map((s) => ({ ...s, points: [...s.points] }));
    this.stickies = prev.stickies.map((s) => ({ ...s }));
    this.commitMutation();
    return true;
  }

  public redo(): boolean {
    const next = this.redoStack.pop();
    if (!next) return false;
    this.undoStack.push({
      strokes: this.strokes.map((s) => ({ ...s, points: [...s.points] })),
      stickies: this.stickies.map((s) => ({ ...s }))
    });
    if (this.undoStack.length > WHITEBOARD_MAX_HISTORY) {
      this.undoStack.shift();
    }
    this.strokes = next.strokes.map((s) => ({ ...s, points: [...s.points] }));
    this.stickies = next.stickies.map((s) => ({ ...s }));
    this.commitMutation();
    return true;
  }

  public clear(): void {
    if (this.strokes.length === 0 && this.stickies.length === 0) {
      return;
    }
    this.pushHistory();
    this.strokes = [];
    this.stickies = [];
    this.inProgressStroke = null;
    this.commitMutation();
  }

  private commitMutation(): void {
    this.cancelDeferredPersistAndRender();
    this.updatedAt = Date.now();
    const snapshot = this.getSnapshot();
    saveWhiteboardSnapshot(snapshot, this.storage);
    this.renderImmediate();
    this.scheduleTextureUpdate();
    this.notifyListeners();
  }

  private cancelDeferredPersistAndRender(): void {
    if (this.textFlushRafHandle !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.textFlushRafHandle);
      this.textFlushRafHandle = null;
    }
  }

  private scheduleDeferredPersistAndRender(): void {
    if (this.disposed) return;
    if (typeof requestAnimationFrame !== 'function') {
      saveWhiteboardSnapshot(this.getSnapshot(), this.storage);
      this.renderImmediate();
      this.scheduleTextureUpdate();
      return;
    }
    if (this.textFlushRafHandle !== null) return;
    this.textFlushRafHandle = requestAnimationFrame(() => {
      this.textFlushRafHandle = null;
      if (this.disposed) return;
      saveWhiteboardSnapshot(this.getSnapshot(), this.storage);
      this.renderImmediate();
      this.scheduleTextureUpdate();
    });
  }

  public renderImmediate(): void {
    if (this.disposed) return;
    renderWhiteboardToContext(
      this.ctx,
      { strokes: this.strokes, stickies: this.stickies },
      this.inProgressStroke
    );
    this.texture.needsUpdate = true;
  }

  private scheduleTextureUpdate(): void {
    if (this.disposed) return;
    this.texture.needsUpdate = true;
    if (this.rafHandle !== null) return;
    if (typeof requestAnimationFrame === 'function') {
      this.rafHandle = requestAnimationFrame(() => {
        this.rafHandle = null;
        if (!this.disposed) {
          this.texture.needsUpdate = true;
        }
      });
    }
  }

  public subscribe(listener: WhiteboardChangeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  public isDisposed(): boolean {
    return this.disposed;
  }

  public dispose(): void {
    if (this.disposed) return;
    if (this.textFlushRafHandle !== null) {
      this.cancelDeferredPersistAndRender();
      saveWhiteboardSnapshot(this.getSnapshot(), this.storage);
    }
    this.disposed = true;
    if (this.rafHandle !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafHandle);
      this.rafHandle = null;
    }
    this.listeners.clear();
    this.texture.dispose();
  }
}

let sharedConferenceWhiteboard: WhiteboardCanvas | null = null;

/**
 * Returns the shared Conference Room WhiteboardCanvas engine so 2D overlay edits
 * immediately mirror onto the 3D Conference Room East wall mesh.
 */
export function getSharedConferenceWhiteboardCanvas(): WhiteboardCanvas {
  if (!sharedConferenceWhiteboard || sharedConferenceWhiteboard.isDisposed()) {
    sharedConferenceWhiteboard = new WhiteboardCanvas();
  } else {
    // Re-sync with localStorage if external storage was updated before mount
    const persisted = loadWhiteboardSnapshot();
    const current = sharedConferenceWhiteboard.getSnapshot();
    if (
      persisted.updatedAt !== current.updatedAt &&
      (persisted.strokes.length > 0 ||
        persisted.stickies.length > 0 ||
        current.strokes.length > 0 ||
        current.stickies.length > 0)
    ) {
      sharedConferenceWhiteboard.loadSnapshot(persisted, false);
    } else if (
      persisted.strokes.length === 0 &&
      persisted.stickies.length === 0 &&
      current.strokes.length === 0 &&
      current.stickies.length === 0
    ) {
      sharedConferenceWhiteboard.loadSnapshot(createEmptyWhiteboardSnapshot(persisted.updatedAt), false);
    }
  }
  return sharedConferenceWhiteboard;
}

export function resetSharedConferenceWhiteboardCanvas(): void {
  if (sharedConferenceWhiteboard && !sharedConferenceWhiteboard.isDisposed()) {
    sharedConferenceWhiteboard.dispose();
  }
  sharedConferenceWhiteboard = null;
}
