// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { WhiteboardCanvas } from './WhiteboardCanvas.js';
import { WhiteboardOverlay } from './WhiteboardOverlay.js';

describe('Phase 20.1 — WhiteboardOverlay Component', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('switches active marker colors, stroke widths, and eraser tool on click', () => {
    const engine = new WhiteboardCanvas();
    const onClose = vi.fn();

    render(<WhiteboardOverlay isOpen={true} onClose={onClose} engine={engine} />);

    const overlay = screen.getByTestId('whiteboard-overlay');
    expect(overlay.getAttribute('data-active-tool')).toBe('marker');
    expect(overlay.getAttribute('data-active-color')).toBe('#1e293b');
    expect(overlay.getAttribute('data-active-width')).toBe('6');

    // Click Blueprint Blue marker (#2563eb)
    fireEvent.click(screen.getByTestId('whiteboard-color-#2563eb'));
    expect(overlay.getAttribute('data-active-color')).toBe('#2563eb');
    expect(engine.getColor()).toBe('#2563eb');

    // Click Coral Red marker (#dc2626)
    fireEvent.click(screen.getByTestId('whiteboard-color-#dc2626'));
    expect(overlay.getAttribute('data-active-color')).toBe('#dc2626');
    expect(engine.getColor()).toBe('#dc2626');

    // Click Bold (12px) stroke width
    fireEvent.click(screen.getByTestId('whiteboard-width-12'));
    expect(overlay.getAttribute('data-active-width')).toBe('12');
    expect(engine.getStrokeWidth()).toBe(12);

    // Switch to Felt Eraser
    fireEvent.click(screen.getByTestId('whiteboard-tool-eraser'));
    expect(overlay.getAttribute('data-active-tool')).toBe('eraser');
    expect(engine.getTool()).toBe('eraser');

    engine.dispose();
  });

  it('records freehand drawing events on the canvas and supports undo/redo and clear confirmation', () => {
    const engine = new WhiteboardCanvas();
    const onClose = vi.fn();

    render(<WhiteboardOverlay isOpen={true} onClose={onClose} engine={engine} />);

    const canvas = screen.getByTestId('whiteboard-drawing-canvas');
    fireEvent.click(screen.getByTestId('whiteboard-color-#059669'));

    fireEvent.mouseDown(canvas, { clientX: 120, clientY: 140 });
    fireEvent.mouseMove(canvas, { clientX: 180, clientY: 200 });
    fireEvent.mouseUp(canvas);

    expect(engine.getSnapshot().strokes).toHaveLength(1);
    expect(engine.getSnapshot().strokes[0]?.color).toBe('#059669');
    expect(engine.getSnapshot().strokes[0]?.points).toHaveLength(2);

    // Undo button reverts the stroke
    const undoBtn = screen.getByTestId('whiteboard-undo-btn');
    fireEvent.click(undoBtn);
    expect(engine.getSnapshot().strokes).toHaveLength(0);

    // Redo button restores the stroke
    const redoBtn = screen.getByTestId('whiteboard-redo-btn');
    fireEvent.click(redoBtn);
    expect(engine.getSnapshot().strokes).toHaveLength(1);

    // Clear Board opens confirmation modal and clears upon confirmation
    fireEvent.click(screen.getByTestId('whiteboard-clear-btn'));
    expect(screen.getByTestId('whiteboard-clear-confirm-modal')).toBeDefined();
    fireEvent.click(screen.getByTestId('whiteboard-clear-confirm-btn'));
    expect(engine.getSnapshot().strokes).toHaveLength(0);

    engine.dispose();
  });

  it('places sticky notes and updates state when typing text inside stickies', () => {
    const engine = new WhiteboardCanvas();
    const onClose = vi.fn();

    render(<WhiteboardOverlay isOpen={true} onClose={onClose} engine={engine} />);

    // Select Cyan sticky color (#bae6fd) and add a sticky note
    fireEvent.click(screen.getByTestId('whiteboard-sticky-color-#bae6fd'));
    fireEvent.click(screen.getByTestId('whiteboard-add-sticky-btn'));

    const stickies = engine.getSnapshot().stickies;
    expect(stickies).toHaveLength(1);
    const stickyId = stickies[0]!.id;
    expect(stickies[0]!.color).toBe('#bae6fd');

    const input = screen.getByTestId(`whiteboard-sticky-input-${stickyId}`);
    fireEvent.change(input, { target: { value: 'Sprint retro notes!' } });

    expect(engine.getSnapshot().stickies[0]?.text).toBe('Sprint retro notes!');

    // Delete sticky note
    fireEvent.click(screen.getByTestId(`whiteboard-sticky-delete-${stickyId}`));
    expect(engine.getSnapshot().stickies).toHaveLength(0);

    engine.dispose();
  });

  it('renders in-progress marker strokes onto the 2D display canvas in real time before mouseUp', () => {
    const engine = new WhiteboardCanvas();
    const onClose = vi.fn();
    const inProgressSpy = vi.spyOn(engine, 'getInProgressStroke');

    render(<WhiteboardOverlay isOpen={true} onClose={onClose} engine={engine} />);

    const canvas = screen.getByTestId('whiteboard-drawing-canvas');
    inProgressSpy.mockClear();

    fireEvent.mouseDown(canvas, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(canvas, { clientX: 160, clientY: 160 });

    expect(engine.getInProgressStroke()?.points).toHaveLength(2);
    expect(inProgressSpy).toHaveBeenCalledTimes(3); // mouseDown, mouseMove, and our assertion above

    inProgressSpy.mockRestore();
    engine.dispose();
  });

  it('closes the whiteboard modal when pressing [Escape]', () => {
    const engine = new WhiteboardCanvas();
    const onClose = vi.fn();

    render(<WhiteboardOverlay isOpen={true} onClose={onClose} engine={engine} />);

    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    engine.dispose();
  });

  it('allows picking an arbitrary custom marker color and drawing with it', () => {
    const engine = new WhiteboardCanvas();
    const onClose = vi.fn();

    render(<WhiteboardOverlay isOpen={true} onClose={onClose} engine={engine} />);

    const overlay = screen.getByTestId('whiteboard-overlay');

    // Switch to eraser first to verify picking a custom color activates the marker tool
    fireEvent.click(screen.getByTestId('whiteboard-tool-eraser'));
    expect(overlay.getAttribute('data-active-tool')).toBe('eraser');

    const customPicker = screen.getByTestId('whiteboard-color-custom') as HTMLInputElement;
    fireEvent.change(customPicker, { target: { value: '#9333ea' } });

    expect(overlay.getAttribute('data-active-tool')).toBe('marker');
    expect(overlay.getAttribute('data-active-color')).toBe('#9333ea');
    expect(engine.getColor()).toBe('#9333ea');

    const canvas = screen.getByTestId('whiteboard-drawing-canvas');
    fireEvent.mouseDown(canvas, { clientX: 90, clientY: 110 });
    fireEvent.mouseMove(canvas, { clientX: 150, clientY: 170 });
    fireEvent.mouseUp(canvas);

    expect(engine.getSnapshot().strokes).toHaveLength(1);
    expect(engine.getSnapshot().strokes[0]?.color).toBe('#9333ea');

    engine.dispose();
  });
});
