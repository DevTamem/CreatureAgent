/**
 * Live Terminal Texture Generator for Active Workstation Monitors.
 * Paints an xterm.js active buffer (with ANSI 16/256/RGB colors, inverse, bold,
 * and blinking cursor) onto a 1024x640 offscreen canvas backed by THREE.CanvasTexture.
 */
import * as THREE from 'three';
import type { IBufferCell, Terminal } from '@xterm/xterm';
import { getSafeLockScreenContext } from './lockScreenTexture.js';

export const LIVE_TERMINAL_CANVAS_WIDTH = 1024;
export const LIVE_TERMINAL_CANVAS_HEIGHT = 640;
export const LIVE_TERMINAL_HEADER_HEIGHT = 32;
export const LIVE_TERMINAL_FRAME_INTERVAL_MS = 66; // ~15 FPS cap

const DEFAULT_FG = '#e2e8f0';
const DEFAULT_BG = '#0b1120';
const HEADER_BG = '#162032';

const ANSI_16_PALETTE: readonly string[] = [
  '#1e293b', // 0 black
  '#ef4444', // 1 red
  '#22c55e', // 2 green
  '#eab308', // 3 yellow
  '#3b82f6', // 4 blue
  '#a855f7', // 5 magenta
  '#06b6d4', // 6 cyan
  '#e2e8f0', // 7 white
  '#64748b', // 8 bright black
  '#f87171', // 9 bright red
  '#4ade80', // 10 bright green
  '#facc15', // 11 bright yellow
  '#60a5fa', // 12 bright blue
  '#c084fc', // 13 bright magenta
  '#22d3ee', // 14 bright cyan
  '#f8fafc'  // 15 bright white
];

export function resolvePalette256Color(index: number): string {
  if (index < 16) {
    return ANSI_16_PALETTE[index] ?? DEFAULT_FG;
  }
  if (index < 232) {
    const c = index - 16;
    const b = c % 6;
    const g = Math.floor(c / 6) % 6;
    const r = Math.floor(c / 36);
    const toByte = (v: number) => (v === 0 ? 0 : 55 + v * 40);
    return `rgb(${toByte(r)}, ${toByte(g)}, ${toByte(b)})`;
  }
  const gray = 8 + (index - 232) * 10;
  return `rgb(${gray}, ${gray}, ${gray})`;
}

function resolveRgbNumber(color: number): string {
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  return `rgb(${r}, ${g}, ${b})`;
}

export function resolveCellColors(cell: IBufferCell): { fg: string; bg: string | null } {
  let fg = DEFAULT_FG;
  let bg: string | null = null;

  if (cell.isFgRGB()) {
    fg = resolveRgbNumber(cell.getFgColor());
  } else if (cell.isFgPalette()) {
    fg = resolvePalette256Color(cell.getFgColor());
  }

  if (cell.isBgRGB()) {
    bg = resolveRgbNumber(cell.getBgColor());
  } else if (cell.isBgPalette()) {
    bg = resolvePalette256Color(cell.getBgColor());
  }

  if (cell.isInverse()) {
    const prevFg = fg;
    fg = bg ?? DEFAULT_BG;
    bg = prevFg;
  }

  return { fg, bg };
}

export interface RenderTerminalCanvasOptions {
  agentName?: string;
  status?: 'working' | 'waiting' | 'exited';
  cursorVisible?: boolean;
}

export function renderTerminalToCanvas(
  ctx: CanvasRenderingContext2D,
  xterm: Terminal,
  options: RenderTerminalCanvasOptions = {}
): void {
  const width = LIVE_TERMINAL_CANVAS_WIDTH;
  const height = LIVE_TERMINAL_CANVAS_HEIGHT;
  const headerH = LIVE_TERMINAL_HEADER_HEIGHT;

  // Terminal background
  ctx.fillStyle = DEFAULT_BG;
  ctx.fillRect(0, 0, width, height);

  // Subtle top bar
  ctx.fillStyle = HEADER_BG;
  ctx.fillRect(0, 0, width, headerH);

  const statusColor =
    options.status === 'waiting'
      ? '#f59e0b'
      : options.status === 'exited'
        ? '#64748b'
        : '#22c55e';
  ctx.fillStyle = statusColor;
  ctx.beginPath();
  ctx.arc(18, headerH / 2, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 14px "Cascadia Code", "Fira Code", Consolas, monospace';
  ctx.textBaseline = 'middle';
  const title = options.agentName ? `agy — ${options.agentName}` : 'agy — live terminal';
  ctx.fillText(title, 34, headerH / 2);

  // Grid geometry
  const padX = 12;
  const padY = 8;
  const cols = Math.max(1, xterm.cols);
  const rows = Math.max(1, xterm.rows);
  const usableW = width - padX * 2;
  const usableH = height - headerH - padY * 2;
  const cellW = usableW / cols;
  const cellH = usableH / rows;
  const fontSize = Math.max(10, Math.min(20, Math.floor(Math.min(cellH * 0.78, cellW * 1.65))));

  ctx.textBaseline = 'top';
  const buffer = xterm.buffer.active;
  const cellRef = buffer.getNullCell();

  for (let r = 0; r < rows; r++) {
    const line = buffer.getLine(buffer.viewportY + r);
    if (!line) continue;

    const y = headerH + padY + r * cellH;
    let runText = '';
    let runStartCol = 0;
    let runFg = DEFAULT_FG;
    let runBg: string | null = null;
    let runBold = false;

    const flushRun = () => {
      if (runText.length === 0) return;
      const x = padX + runStartCol * cellW;
      if (runBg !== null) {
        ctx.fillStyle = runBg;
        ctx.fillRect(x, y, runText.length * cellW + 0.5, cellH);
      }
      if (runText.trim().length > 0) {
        ctx.fillStyle = runFg;
        ctx.font = `${runBold ? '700 ' : ''}${fontSize}px "Cascadia Code", "Fira Code", Consolas, monospace`;
        ctx.fillText(runText, x, y + (cellH - fontSize) * 0.35);
      }
      runText = '';
    };

    for (let c = 0; c < cols; c++) {
      const cell = line.getCell(c, cellRef);
      if (!cell) continue;
      const charWidth = cell.getWidth();
      if (charWidth === 0) continue; // trailing cell of wide char

      const ch = cell.getChars() || ' ';
      const { fg, bg } = resolveCellColors(cell);
      const bold = Boolean(cell.isBold());

      if (
        runText.length > 0 &&
        (fg !== runFg || bg !== runBg || bold !== runBold)
      ) {
        flushRun();
      }

      if (runText.length === 0) {
        runStartCol = c;
        runFg = fg;
        runBg = bg;
        runBold = bold;
      }
      runText += ch;
    }
    flushRun();
  }

  // Blinking cursor
  if (options.cursorVisible !== false && options.status !== 'exited') {
    const cx = padX + Math.min(cols - 1, Math.max(0, buffer.cursorX)) * cellW;
    const cy = headerH + padY + Math.min(rows - 1, Math.max(0, buffer.cursorY)) * cellH;
    ctx.fillStyle = 'rgba(56, 189, 248, 0.75)';
    ctx.fillRect(cx, cy, Math.max(3, cellW * 0.85), cellH);
  }
}

export interface LiveTerminalTextureManager {
  readonly texture: THREE.CanvasTexture;
  readonly canvas: HTMLCanvasElement;
  tick: (
    xterm: Terminal | null | undefined,
    dirty: boolean,
    markClean: (() => void) | undefined,
    options?: RenderTerminalCanvasOptions,
    nowMs?: number
  ) => boolean;
  dispose: () => void;
}

export function createLiveTerminalTexture(): LiveTerminalTextureManager {
  const canvas = document.createElement('canvas');
  canvas.width = LIVE_TERMINAL_CANVAS_WIDTH;
  canvas.height = LIVE_TERMINAL_CANVAS_HEIGHT;

  const ctx = getSafeLockScreenContext(canvas);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 8;

  // Initial dark boot frame
  ctx.fillStyle = DEFAULT_BG;
  ctx.fillRect(0, 0, LIVE_TERMINAL_CANVAS_WIDTH, LIVE_TERMINAL_CANVAS_HEIGHT);
  texture.needsUpdate = true;

  let lastDrawMs = -Infinity;
  let lastCursorBlink = true;

  return {
    texture,
    canvas,
    tick(xterm, dirty, markClean, options = {}, nowMs = performance.now()): boolean {
      if (!xterm) return false;
      const cursorBlink = Math.floor(nowMs / 530) % 2 === 0;
      const blinkChanged = cursorBlink !== lastCursorBlink && options.status !== 'exited';

      if (!dirty && !blinkChanged) {
        return false;
      }
      if (nowMs - lastDrawMs < LIVE_TERMINAL_FRAME_INTERVAL_MS) {
        return false;
      }

      lastDrawMs = nowMs;
      lastCursorBlink = cursorBlink;
      renderTerminalToCanvas(ctx, xterm, {
        ...options,
        cursorVisible: cursorBlink
      });
      markClean?.();
      texture.needsUpdate = true;
      return true;
    },
    dispose(): void {
      texture.dispose();
    }
  };
}
