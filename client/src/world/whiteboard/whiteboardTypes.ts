/**
 * Phase 20.1: Interactive Conference Whiteboard & Canvas Mirroring
 * Data models for strokes, colors, sticky notes, mind-map nodes, and serialized canvas snapshots.
 */

export const WHITEBOARD_CANVAS_RESOLUTION = {
  width: 1024,
  height: 512
} as const;

export const WHITEBOARD_STORAGE_KEY = 'creature_whiteboard_conference_v1' as const;

/** Maximum stroke / edit history actions stored in the undo/redo buffer. */
export const WHITEBOARD_MAX_HISTORY = 50 as const;

/** Radius (px) of the felt block eraser tool on the 1024×512 canvas. */
export const WHITEBOARD_ERASER_RADIUS = 24 as const;

export const WHITEBOARD_MARKER_COLORS = [
  '#1e293b', // Charcoal / Black
  '#2563eb', // Blueprint Blue
  '#059669', // Emerald Green
  '#dc2626' // Coral Red
] as const;

export type WhiteboardMarkerPresetColor = (typeof WHITEBOARD_MARKER_COLORS)[number];
export type WhiteboardMarkerColor = string;

export interface WhiteboardMarkerSpec {
  color: WhiteboardMarkerColor;
  label: string;
}

export const WHITEBOARD_MARKER_PALETTE: readonly WhiteboardMarkerSpec[] = [
  { color: '#1e293b', label: 'Charcoal / Black' },
  { color: '#2563eb', label: 'Blueprint Blue' },
  { color: '#059669', label: 'Emerald Green' },
  { color: '#dc2626', label: 'Coral Red' }
] as const;

export const WHITEBOARD_STROKE_WIDTHS = [3, 6, 12] as const;

export type WhiteboardStrokeWidth = (typeof WHITEBOARD_STROKE_WIDTHS)[number];

export interface WhiteboardStrokeWidthSpec {
  width: WhiteboardStrokeWidth;
  label: 'Fine' | 'Medium' | 'Bold';
}

export const WHITEBOARD_STROKE_WIDTH_SPECS: readonly WhiteboardStrokeWidthSpec[] = [
  { width: 3, label: 'Fine' },
  { width: 6, label: 'Medium' },
  { width: 12, label: 'Bold' }
] as const;

export const WHITEBOARD_STICKY_COLORS = [
  '#fef08a', // Pastel Yellow
  '#bae6fd', // Pastel Cyan
  '#fbcfe8' // Pastel Pink
] as const;

export type WhiteboardStickyColor = (typeof WHITEBOARD_STICKY_COLORS)[number];

export interface WhiteboardStickyColorSpec {
  color: WhiteboardStickyColor;
  label: 'Yellow' | 'Cyan' | 'Pink';
}

export const WHITEBOARD_STICKY_PALETTE: readonly WhiteboardStickyColorSpec[] = [
  { color: '#fef08a', label: 'Yellow' },
  { color: '#bae6fd', label: 'Cyan' },
  { color: '#fbcfe8', label: 'Pink' }
] as const;

export type WhiteboardTool = 'marker' | 'eraser' | 'sticky';

export interface WhiteboardPoint {
  x: number;
  y: number;
}

export interface WhiteboardStroke {
  id: string;
  color: WhiteboardMarkerColor | string;
  width: WhiteboardStrokeWidth | number;
  points: readonly WhiteboardPoint[];
}

export interface WhiteboardSticky {
  id: string;
  x: number;
  y: number;
  color: WhiteboardStickyColor;
  text: string;
}

export interface WhiteboardMindMapNode {
  id: string;
  x: number;
  y: number;
  label: string;
  color: string;
  connectedTo?: readonly string[];
}

export interface WhiteboardSnapshot {
  version: 1;
  updatedAt: number;
  strokes: readonly WhiteboardStroke[];
  stickies: readonly WhiteboardSticky[];
  nodes?: readonly WhiteboardMindMapNode[];
}
