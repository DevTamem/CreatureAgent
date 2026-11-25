/**
 * Phase 21.3: Dynamic HTML5 2D Canvas Generator for 3D Editable Sticky Notes
 * Renders user-typed text with automatic line wrapping (up to 4 lines of readable cartoon typography)
 * onto an offscreen 256×256 canvas and produces real-time `THREE.CanvasTexture` updates.
 */
import * as THREE from 'three';
import { getSafe2dContext } from '../tv/CctvChannel.js';

export const STICKY_NOTE_CANVAS_SIZE = 256;
export const STICKY_NOTE_MAX_LINES = 4;
export const STICKY_NOTE_LINE_HEIGHT = 36;
export const STICKY_NOTE_PADDING = 24;
export const STICKY_NOTE_FONT = 'bold 22px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

/**
 * Wraps arbitrary text into up to `maxLines` lines based on measured text width in `ctx`.
 * Truncates overflowing text on the final line with an ellipsis (`...`).
 */
export function wrapStickyNoteText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number = STICKY_NOTE_MAX_LINES
): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];

  // Split by whitespace
  const words = trimmed.split(/\s+/);
  const lines: string[] = [];
  let currentLine = '';

  for (let i = 0; i < words.length; i++) {
    const word = words[i]!;
    const candidate = currentLine ? `${currentLine} ${word}` : word;
    const measuredWidth = ctx.measureText(candidate).width;

    if (measuredWidth <= maxWidth) {
      currentLine = candidate;
    } else {
      if (currentLine) {
        lines.push(currentLine);
        if (lines.length === maxLines) {
          // Reached line limit; will append ellipsis below
          currentLine = '';
          break;
        }

        // Test single word on new line
        if (ctx.measureText(word).width <= maxWidth) {
          currentLine = word;
        } else {
          // Word itself exceeds maxWidth; break word across character chunks
          let sub = '';
          for (const ch of word) {
            if (ctx.measureText(sub + ch).width <= maxWidth) {
              sub += ch;
            } else {
              if (sub) lines.push(sub);
              if (lines.length === maxLines) {
                sub = '';
                break;
              }
              sub = ch;
            }
          }
          currentLine = sub;
          if (lines.length === maxLines) break;
        }
      } else {
        // First word on line exceeds maxWidth; break characters
        let sub = '';
        for (const ch of word) {
          if (ctx.measureText(sub + ch).width <= maxWidth) {
            sub += ch;
          } else {
            if (sub) lines.push(sub);
            if (lines.length === maxLines) {
              sub = '';
              break;
            }
            sub = ch;
          }
        }
        currentLine = sub;
        if (lines.length === maxLines) break;
      }
    }
  }

  if (currentLine && lines.length < maxLines) {
    lines.push(currentLine);
  }

  // If text exceeded maxLines, ensure the last line has an ellipsis
  const reconstructed = lines.join(' ');
  if (lines.length === maxLines && reconstructed.length < trimmed.length) {
    let lastLine = lines[maxLines - 1]!;
    while (lastLine.length > 0 && ctx.measureText(`${lastLine}...`).width > maxWidth) {
      lastLine = lastLine.slice(0, -1);
    }
    lines[maxLines - 1] = `${lastLine.trim()}...`;
  }

  return lines;
}

/**
 * Renders the sticky note pastel background, top adhesive band, and typography onto a 2D canvas context.
 */
export function renderStickyNoteToContext(
  ctx: CanvasRenderingContext2D,
  text: string,
  color: string = '#fef08a'
): void {
  const size = STICKY_NOTE_CANVAS_SIZE;
  ctx.clearRect(0, 0, size, size);

  // Background pastel color
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);

  // Top adhesive band (subtle darker header area)
  ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
  ctx.fillRect(0, 0, size, 32);

  // Subtle bottom drop-shadow / curl tint
  ctx.fillStyle = 'rgba(0, 0, 0, 0.04)';
  ctx.fillRect(0, size - 8, size, 8);

  // Typography styling
  ctx.font = STICKY_NOTE_FONT;
  ctx.fillStyle = '#1e293b';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  const maxWidth = size - STICKY_NOTE_PADDING * 2;
  const lines = wrapStickyNoteText(ctx, text, maxWidth, STICKY_NOTE_MAX_LINES);

  const startY = 48;
  lines.forEach((line, idx) => {
    ctx.fillText(line, STICKY_NOTE_PADDING, startY + idx * STICKY_NOTE_LINE_HEIGHT);
  });
}

/**
 * Lifecycle manager for an offscreen sticky note canvas and associated `THREE.CanvasTexture`.
 */
export class StickyNoteTextureManager {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;
  private currentText: string = '';
  private currentColor: string = '';
  private disposed: boolean = false;

  constructor(initialText: string = '', initialColor: string = '#fef08a') {
    this.canvas = document.createElement('canvas');
    this.canvas.width = STICKY_NOTE_CANVAS_SIZE;
    this.canvas.height = STICKY_NOTE_CANVAS_SIZE;
    this.ctx = getSafe2dContext(this.canvas);

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;

    this.update(initialText, initialColor);
  }

  public update(text: string, color: string): void {
    if (this.disposed) return;
    this.currentText = text;
    this.currentColor = color;
    renderStickyNoteToContext(this.ctx, text, color);
    this.texture.needsUpdate = true;
  }

  public getText(): string {
    return this.currentText;
  }

  public getColor(): string {
    return this.currentColor;
  }

  public isDisposed(): boolean {
    return this.disposed;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.texture.dispose();
  }
}

/**
 * Factory helper creating a new `StickyNoteTextureManager`.
 */
export function createStickyNoteTexture(
  text: string = '',
  color: string = '#fef08a'
): StickyNoteTextureManager {
  return new StickyNoteTextureManager(text, color);
}
