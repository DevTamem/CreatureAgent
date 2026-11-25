// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import {
  wrapStickyNoteText,
  renderStickyNoteToContext,
  StickyNoteTextureManager,
  createStickyNoteTexture,
  STICKY_NOTE_CANVAS_SIZE,
  STICKY_NOTE_MAX_LINES
} from './StickyNoteTexture.js';
import { getSafe2dContext } from '../tv/CctvChannel.js';

describe('StickyNoteTexture Engine (Phase 21.3)', () => {
  it('returns an empty line array for empty or whitespace-only text', () => {
    const canvas = document.createElement('canvas');
    const ctx = getSafe2dContext(canvas);

    expect(wrapStickyNoteText(ctx, '', 200, 4)).toEqual([]);
    expect(wrapStickyNoteText(ctx, '   \n  \t ', 200, 4)).toEqual([]);
  });

  it('preserves single-line text within width limits', () => {
    const canvas = document.createElement('canvas');
    const ctx = getSafe2dContext(canvas);

    const result = wrapStickyNoteText(ctx, 'Fix bug', 200, 4);
    expect(result).toEqual(['Fix bug']);
  });

  it('wraps multiple words across multiple lines when width is exceeded', () => {
    const canvas = document.createElement('canvas');
    const ctx = getSafe2dContext(canvas);

    // Mock ctx.measureText in jsdom is text.length * 8
    // With maxWidth 80 (10 chars), "Refactor auth middleware and tests" should wrap
    const result = wrapStickyNoteText(ctx, 'Alpha Beta Gamma Delta Epsilon', 80, 4);
    expect(result.length).toBeGreaterThan(1);
    expect(result.length).toBeLessThanOrEqual(4);
    for (const line of result) {
      expect(ctx.measureText(line).width).toBeLessThanOrEqual(80);
    }
  });

  it('breaks long words without spaces that exceed maximum width', () => {
    const canvas = document.createElement('canvas');
    const ctx = getSafe2dContext(canvas);

    const longWord = 'Supercalifragilisticexpialidocious';
    // maxWidth = 64 (8 chars per line)
    const result = wrapStickyNoteText(ctx, longWord, 64, 4);
    expect(result.length).toBeGreaterThan(1);
    expect(result.length).toBeLessThanOrEqual(4);
  });

  it('truncates text exceeding 4 lines with an ellipsis on the final line', () => {
    const canvas = document.createElement('canvas');
    const ctx = getSafe2dContext(canvas);

    const longStory =
      'Line one is very detailed. Line two adds more requirements. Line three discusses edge cases. Line four gives steps. Line five exceeds the limit completely.';

    const result = wrapStickyNoteText(ctx, longStory, 100, STICKY_NOTE_MAX_LINES);
    expect(result.length).toBe(STICKY_NOTE_MAX_LINES);
    expect(result[STICKY_NOTE_MAX_LINES - 1]).toMatch(/\.\.\.$/);
  });

  it('renders pastel background and lines without throwing', () => {
    const canvas = document.createElement('canvas');
    canvas.width = STICKY_NOTE_CANVAS_SIZE;
    canvas.height = STICKY_NOTE_CANVAS_SIZE;
    const ctx = getSafe2dContext(canvas);

    const fillRectSpy = vi.spyOn(ctx, 'fillRect');
    const fillTextSpy = vi.spyOn(ctx, 'fillText');

    renderStickyNoteToContext(ctx, 'Deploy to production!', '#fbcfe8');

    expect(fillRectSpy).toHaveBeenCalled();
    expect(fillTextSpy).toHaveBeenCalled();
  });

  it('manages texture updates and cleans up canvas texture on dispose', () => {
    const manager = createStickyNoteTexture('Initial Note', '#bae6fd');
    expect(manager).toBeInstanceOf(StickyNoteTextureManager);
    expect(manager.getText()).toBe('Initial Note');
    expect(manager.getColor()).toBe('#bae6fd');
    expect(manager.canvas.width).toBe(STICKY_NOTE_CANVAS_SIZE);
    expect(manager.texture).toBeInstanceOf(THREE.CanvasTexture);
    expect(manager.isDisposed()).toBe(false);

    // Update
    manager.update('Updated Note Text', '#bbf7d0');
    expect(manager.getText()).toBe('Updated Note Text');
    expect(manager.getColor()).toBe('#bbf7d0');
    expect(manager.texture.version).toBeGreaterThan(0);

    // Dispose
    const disposeSpy = vi.spyOn(manager.texture, 'dispose');
    manager.dispose();

    expect(manager.isDisposed()).toBe(true);
    expect(disposeSpy).toHaveBeenCalled();

    // Calling update or dispose again does not throw
    manager.update('Should not throw', '#fef08a');
    manager.dispose();
  });
});
