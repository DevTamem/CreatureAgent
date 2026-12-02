// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { Terminal } from '@xterm/xterm';
import {
  createLiveTerminalTexture,
  LIVE_TERMINAL_CANVAS_HEIGHT,
  LIVE_TERMINAL_CANVAS_WIDTH,
  renderTerminalToCanvas,
  resolvePalette256Color
} from './liveTerminalTexture.js';
import { getSafeLockScreenContext } from './lockScreenTexture.js';

describe('liveTerminalTexture', () => {
  it('resolves ANSI 16, 256-cube, and grayscale palette colors', () => {
    expect(resolvePalette256Color(2)).toBe('#22c55e');
    expect(resolvePalette256Color(196)).toMatch(/^rgb\(/);
    expect(resolvePalette256Color(244)).toMatch(/^rgb\(/);
  });

  it('renders xterm buffer text and header onto a 1024x640 canvas', async () => {
    const canvas = document.createElement('canvas');
    canvas.width = LIVE_TERMINAL_CANVAS_WIDTH;
    canvas.height = LIVE_TERMINAL_CANVAS_HEIGHT;
    const ctx = getSafeLockScreenContext(canvas);
    const fillTextSpy = vi.spyOn(ctx, 'fillText');

    const xterm = new Terminal({ cols: 40, rows: 10, allowProposedApi: true });
    xterm.write('\x1b[32magy>\x1b[0m hello world');
    await new Promise((r) => setTimeout(r, 20));

    renderTerminalToCanvas(ctx, xterm, {
      agentName: 'Fox',
      status: 'working',
      cursorVisible: true
    });

    const drawnStrings = fillTextSpy.mock.calls.map((c) => String(c[0]));
    expect(drawnStrings.some((s) => s.includes('agy — Fox'))).toBe(true);
    expect(drawnStrings.some((s) => s.includes('agy>'))).toBe(true);
    expect(drawnStrings.some((s) => s.includes('hello world'))).toBe(true);

    xterm.dispose();
  });

  it('throttles CanvasTexture updates and clears dirty flag when rendered', async () => {
    const manager = createLiveTerminalTexture();
    const xterm = new Terminal({ cols: 40, rows: 10, allowProposedApi: true });
    xterm.write('running tests...');
    await new Promise((r) => setTimeout(r, 20));

    let dirty = true;
    const markClean = () => {
      dirty = false;
    };

    const first = manager.tick(xterm, dirty, markClean, { status: 'working' }, 1000);
    expect(first).toBe(true);
    expect(dirty).toBe(false);

    // Within 66ms frame interval -> throttled even if dirty
    const throttled = manager.tick(xterm, true, markClean, { status: 'working' }, 1020);
    expect(throttled).toBe(false);

    // After 66ms -> renders again
    const second = manager.tick(xterm, true, markClean, { status: 'working' }, 1100);
    expect(second).toBe(true);

    xterm.dispose();
    manager.dispose();
  });
});
