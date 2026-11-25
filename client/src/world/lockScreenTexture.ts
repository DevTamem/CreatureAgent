/**
 * Dynamic Lock Screen Texture Generator for Idle Workstation Monitors.
 * Renders multiple curated procedural lock screen backgrounds (Mountain Sunset,
 * Cyberpunk Grid, Aurora Borealis, Deep Space, Ocean Twilight, Matrix Rain,
 * and Minimalist Gradient) alongside a real local time digital clock, date,
 * and lock screen indicators onto an offscreen canvas with THREE.CanvasTexture.
 */
import * as THREE from 'three';
import { getSafe2dContext as getBaseSafeContext } from './tv/CctvChannel.js';

export const LOCK_SCREEN_CANVAS_WIDTH = 512;
export const LOCK_SCREEN_CANVAS_HEIGHT = 320;

export type LockScreenBackgroundTheme =
  | 'mountain_sunset'
  | 'cyberpunk_grid'
  | 'aurora_borealis'
  | 'deep_space'
  | 'ocean_twilight'
  | 'matrix_rain'
  | 'minimal_gradient';

export const LOCK_SCREEN_THEMES: readonly LockScreenBackgroundTheme[] = [
  'mountain_sunset',
  'cyberpunk_grid',
  'aurora_borealis',
  'deep_space',
  'ocean_twilight',
  'matrix_rain',
  'minimal_gradient'
] as const;

/**
 * Returns a robust 2D canvas context safe for both browser and jsdom test environments.
 */
export function getSafeLockScreenContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = getBaseSafeContext(canvas);
  const noop = () => {};
  const anyCtx = ctx as unknown as Record<string, unknown>;

  // Augment context with any methods used during background painting if missing in jsdom
  if (!anyCtx.rect) anyCtx.rect = noop;
  if (!anyCtx.bezierCurveTo) anyCtx.bezierCurveTo = noop;
  if (!anyCtx.quadraticCurveTo) anyCtx.quadraticCurveTo = noop;
  if (!anyCtx.ellipse) anyCtx.ellipse = noop;
  if (!anyCtx.createRadialGradient) {
    anyCtx.createRadialGradient = () => ({
      addColorStop: noop
    });
  }
  if (!anyCtx.setLineDash) anyCtx.setLineDash = noop;
  if (!anyCtx.drawImage) anyCtx.drawImage = noop;
  if (!anyCtx.roundRect) anyCtx.roundRect = noop;

  return ctx;
}

export interface FormattedLockScreenTime {
  timeStr: string;
  hours: number;
  minutes: number;
  seconds: number;
  period: 'AM' | 'PM';
  dateStr: string;
}

/**
 * Formats a Date object into local time (HH:MM), AM/PM period, and human-readable local date string.
 */
export function formatLockScreenDateTime(date: Date = new Date()): FormattedLockScreenTime {
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = date.getSeconds();
  const pad2 = (n: number) => (n < 10 ? `0${n}` : `${n}`);

  const timeStr = `${pad2(hours)}:${pad2(minutes)}`;
  const period: 'AM' | 'PM' = hours >= 12 ? 'PM' : 'AM';

  const dateStr = date.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric'
  });

  return {
    timeStr,
    hours,
    minutes,
    seconds,
    period,
    dateStr
  };
}

/**
 * Deterministically maps a desk ID or index to one of the lock screen background themes.
 */
export function resolveLockScreenTheme(
  deskId?: string | null,
  themeOverride?: LockScreenBackgroundTheme | null
): LockScreenBackgroundTheme {
  if (themeOverride && (LOCK_SCREEN_THEMES as readonly string[]).includes(themeOverride)) {
    return themeOverride;
  }
  if (!deskId) return 'mountain_sunset';

  const match = deskId.match(/\d+/);
  if (match) {
    const num = parseInt(match[0], 10);
    const idx = Math.abs(num - 1) % LOCK_SCREEN_THEMES.length;
    return LOCK_SCREEN_THEMES[idx] ?? 'mountain_sunset';
  }

  let hash = 0;
  for (let i = 0; i < deskId.length; i++) {
    hash = (hash * 31 + deskId.charCodeAt(i)) >>> 0;
  }
  return LOCK_SCREEN_THEMES[hash % LOCK_SCREEN_THEMES.length] ?? 'mountain_sunset';
}

/* -------------------------------------------------------------------------- */
/*                        Procedural Background Painters                      */
/* -------------------------------------------------------------------------- */

function drawMountainSunset(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Sunset vertical gradient sky
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.75);
  sky.addColorStop(0, '#1a0b2e');
  sky.addColorStop(0.3, '#5c165d');
  sky.addColorStop(0.55, '#c026d3');
  sky.addColorStop(0.75, '#ea580c');
  sky.addColorStop(1, '#fde047');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Distant stars in upper violet sky
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  const starCoords: [number, number, number][] = [
    [40, 25, 1.5], [85, 45, 1], [140, 20, 2], [220, 35, 1],
    [310, 18, 1.5], [380, 42, 1], [460, 28, 2], [490, 50, 1]
  ];
  for (const [x, y, r] of starCoords) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glowing Sun near horizon
  ctx.fillStyle = '#fffbeb';
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.58, 38, 0, Math.PI * 2);
  ctx.fill();

  // Distant Mountain Ridge
  ctx.fillStyle = '#4a044e';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.62);
  ctx.lineTo(80, h * 0.48);
  ctx.lineTo(160, h * 0.58);
  ctx.lineTo(240, h * 0.44);
  ctx.lineTo(340, h * 0.6);
  ctx.lineTo(430, h * 0.47);
  ctx.lineTo(w, h * 0.64);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // Mid-ground Mountains
  ctx.fillStyle = '#2e1065';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.72);
  ctx.lineTo(110, h * 0.56);
  ctx.lineTo(200, h * 0.7);
  ctx.lineTo(310, h * 0.54);
  ctx.lineTo(410, h * 0.68);
  ctx.lineTo(w, h * 0.6);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // Foreground Foothills with Pine Tree silhouettes
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.82);
  ctx.lineTo(140, h * 0.75);
  ctx.lineTo(280, h * 0.84);
  ctx.lineTo(w, h * 0.76);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // Pine tree triangles
  const trees = [30, 60, 95, 180, 215, 340, 375, 450, 485];
  for (const tx of trees) {
    const ty = h * 0.78;
    ctx.beginPath();
    ctx.moveTo(tx, ty - 22);
    ctx.lineTo(tx - 9, ty + 4);
    ctx.lineTo(tx + 9, ty + 4);
    ctx.closePath();
    ctx.fill();
  }
}

function drawCyberpunkGrid(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Deep dark sky
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.6);
  sky.addColorStop(0, '#050510');
  sky.addColorStop(0.6, '#180a2e');
  sky.addColorStop(1, '#3b0764');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Neon striped Synthwave Sun
  const sunY = h * 0.52;
  const sunR = 46;
  const sunGrad = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
  sunGrad.addColorStop(0, '#ff007f');
  sunGrad.addColorStop(0.5, '#f43f5e');
  sunGrad.addColorStop(1, '#fde047');

  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(w / 2, sunY, sunR, 0, Math.PI * 2);
  ctx.fill();

  // Horizontal scanline cutouts across sun
  ctx.fillStyle = '#180a2e';
  for (let sy = sunY - 10; sy < sunY + sunR; sy += 9) {
    const sliceHeight = Math.max(2, Math.floor((sy - (sunY - 10)) / 4));
    ctx.fillRect(w / 2 - sunR, sy, sunR * 2, sliceHeight);
  }

  // Horizon line
  const horizonY = h * 0.62;
  ctx.strokeStyle = '#00f5ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  ctx.lineTo(w, horizonY);
  ctx.stroke();

  // Perspective 3D Grid Floor
  ctx.strokeStyle = 'rgba(6, 182, 212, 0.55)';
  ctx.lineWidth = 1;

  // Vanishing point perspective lines
  const vpX = w / 2;
  const vpY = horizonY;
  for (let x = -80; x <= w + 80; x += 36) {
    ctx.beginPath();
    ctx.moveTo(vpX, vpY);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  // Horizontal perspective lines with increasing spacing
  let curY = horizonY + 6;
  let step = 4;
  while (curY < h) {
    ctx.beginPath();
    ctx.moveTo(0, curY);
    ctx.lineTo(w, curY);
    ctx.stroke();
    curY += step;
    step *= 1.35;
  }
}

function drawAuroraBorealis(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Midnight Arctic Sky
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#020617');
  sky.addColorStop(0.4, '#03201a');
  sky.addColorStop(0.8, '#064e3b');
  sky.addColorStop(1, '#022c22');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Stars
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  const stars: [number, number, number][] = [
    [30, 30, 1], [90, 50, 1.5], [160, 25, 1], [220, 40, 2],
    [280, 20, 1], [350, 45, 1.5], [420, 35, 1], [480, 15, 2]
  ];
  for (const [x, y, r] of stars) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crescent Moon
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(440, 55, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#020617';
  ctx.beginPath();
  ctx.arc(447, 51, 18, 0, Math.PI * 2);
  ctx.fill();

  // Wavy glowing Aurora Ribbons
  ctx.save();
  ctx.globalAlpha = 0.45;
  ctx.fillStyle = '#10b981';
  ctx.beginPath();
  ctx.moveTo(0, 70);
  ctx.bezierCurveTo(120, 120, 260, 40, w, 110);
  ctx.lineTo(w, 180);
  ctx.bezierCurveTo(280, 120, 140, 180, 0, 130);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.moveTo(0, 110);
  ctx.bezierCurveTo(150, 60, 310, 150, w, 80);
  ctx.lineTo(w, 140);
  ctx.bezierCurveTo(290, 190, 130, 110, 0, 160);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Snowy mountains silhouette
  ctx.fillStyle = '#03130d';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.78);
  ctx.lineTo(90, h * 0.65);
  ctx.lineTo(190, h * 0.77);
  ctx.lineTo(300, h * 0.62);
  ctx.lineTo(410, h * 0.75);
  ctx.lineTo(w, h * 0.68);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();
}

function drawDeepSpace(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Cosmic dark space
  ctx.fillStyle = '#030712';
  ctx.fillRect(0, 0, w, h);

  // Nebula gas clouds
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = '#8b5cf6';
  ctx.beginPath();
  ctx.arc(w * 0.35, h * 0.45, 120, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#06b6d4';
  ctx.beginPath();
  ctx.arc(w * 0.68, h * 0.55, 110, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ec4899';
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.3, 90, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Dense twinkling stars
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 40; i++) {
    const sx = (i * 73 + 17) % w;
    const sy = (i * 97 + 23) % h;
    const sr = (i % 3 === 0) ? 1.8 : 0.9;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ringed planet in corner
  const px = 90;
  const py = 75;
  const pr = 28;

  // Planet body
  const planetGrad = ctx.createLinearGradient(px - pr, py - pr, px + pr, py + pr);
  planetGrad.addColorStop(0, '#0284c7');
  planetGrad.addColorStop(0.5, '#0369a1');
  planetGrad.addColorStop(1, '#082f49');
  ctx.fillStyle = planetGrad;
  ctx.beginPath();
  ctx.arc(px, py, pr, 0, Math.PI * 2);
  ctx.fill();

  // Planet Ring
  ctx.save();
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse?.(px, py, pr * 1.8, pr * 0.45, -0.4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawOceanTwilight(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Twilight sky
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.65);
  sky.addColorStop(0, '#1e1b4b');
  sky.addColorStop(0.35, '#701a75');
  sky.addColorStop(0.7, '#f43f5e');
  sky.addColorStop(1, '#fb923c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Sunset Sun dipping into ocean
  const sunX = w * 0.65;
  const sunY = h * 0.64;
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 32, 0, Math.PI * 2);
  ctx.fill();

  // Ocean surface
  const water = ctx.createLinearGradient(0, sunY, 0, h);
  water.addColorStop(0, '#0f172a');
  water.addColorStop(0.6, '#1e293b');
  water.addColorStop(1, '#090d16');
  ctx.fillStyle = water;
  ctx.fillRect(0, sunY, w, h - sunY);

  // Sun reflections on calm water
  ctx.fillStyle = 'rgba(254, 240, 138, 0.4)';
  for (let wy = sunY + 8; wy < h; wy += 8) {
    const rw = Math.max(10, 80 - (wy - sunY) * 0.4);
    ctx.fillRect(sunX - rw / 2, wy, rw, 3);
  }

  // Silhouette palm tree on the left
  ctx.fillStyle = '#020617';
  // Trunk
  ctx.beginPath();
  ctx.moveTo(35, h);
  ctx.quadraticCurveTo(45, h * 0.7, 75, h * 0.45);
  ctx.quadraticCurveTo(55, h * 0.7, 45, h);
  ctx.closePath();
  ctx.fill();

  // Palm fronds
  const fronds = [
    [-35, -15], [-25, -30], [5, -35], [30, -25], [35, -10]
  ];
  for (const [dx, dy] of fronds) {
    ctx.beginPath();
    ctx.moveTo(75, h * 0.45);
    ctx.quadraticCurveTo(75 + dx * 0.6, h * 0.45 + dy * 0.5, 75 + dx, h * 0.45 + dy);
    ctx.quadraticCurveTo(75 + dx * 0.4, h * 0.45 + dy * 0.8, 75, h * 0.45);
    ctx.fill();
  }
}

function drawMatrixRain(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Terminal black
  ctx.fillStyle = '#020c06';
  ctx.fillRect(0, 0, w, h);

  // Vertical digital matrix rain streams
  ctx.font = 'bold 12px monospace';
  const columns = Math.floor(w / 18);
  for (let c = 0; c < columns; c++) {
    const x = c * 18 + 4;
    const streamLen = 8 + ((c * 7) % 12);
    const startY = ((c * 29) % (h + 100)) - 50;

    for (let r = 0; r < streamLen; r++) {
      const y = startY + r * 14;
      if (y < 0 || y > h) continue;

      if (r === streamLen - 1) {
        ctx.fillStyle = '#ffffff'; // White head
      } else if (r > streamLen - 4) {
        ctx.fillStyle = '#86efac'; // Light green
      } else {
        ctx.fillStyle = '#16a34a'; // Darker green
      }
      const charCode = 48 + ((c + r * 3) % 40);
      ctx.fillText(String.fromCharCode(charCode), x, y);
    }
  }

  // Tech border frame
  ctx.strokeStyle = 'rgba(34, 197, 94, 0.4)';
  ctx.lineWidth = 2;
  ctx.strokeRect(12, 12, w - 24, h - 24);
}

function drawMinimalGradient(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Modern macOS style dark slate base
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#090d16');
  bg.addColorStop(0.5, '#1e1b4b');
  bg.addColorStop(1, '#2e1065');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Large smooth glowing intersecting ambient color orbs
  ctx.save();
  ctx.globalAlpha = 0.35;

  ctx.fillStyle = '#3b82f6';
  ctx.beginPath();
  ctx.arc(w * 0.25, h * 0.35, 130, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#8b5cf6';
  ctx.beginPath();
  ctx.arc(w * 0.75, h * 0.45, 140, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ec4899';
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.8, 110, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Draws the selected background theme.
 */
export function drawLockScreenBackground(
  ctx: CanvasRenderingContext2D,
  theme: LockScreenBackgroundTheme,
  w: number,
  h: number
): void {
  switch (theme) {
    case 'cyberpunk_grid':
      drawCyberpunkGrid(ctx, w, h);
      break;
    case 'aurora_borealis':
      drawAuroraBorealis(ctx, w, h);
      break;
    case 'deep_space':
      drawDeepSpace(ctx, w, h);
      break;
    case 'ocean_twilight':
      drawOceanTwilight(ctx, w, h);
      break;
    case 'matrix_rain':
      drawMatrixRain(ctx, w, h);
      break;
    case 'minimal_gradient':
      drawMinimalGradient(ctx, w, h);
      break;
    case 'mountain_sunset':
    default:
      drawMountainSunset(ctx, w, h);
      break;
  }
}

/* -------------------------------------------------------------------------- */
/*                 Lock Screen HUD (Padlock, Clock, Date, Hint)               */
/* -------------------------------------------------------------------------- */

/**
 * Draws the padlock icon, large local digital clock, date, and unlock status on top of the background.
 */
export function renderLockScreenHud(
  ctx: CanvasRenderingContext2D,
  date: Date,
  w: number = LOCK_SCREEN_CANVAS_WIDTH,
  h: number = LOCK_SCREEN_CANVAS_HEIGHT
): FormattedLockScreenTime {
  const formatted = formatLockScreenDateTime(date);

  // Subtle dark gradient overlay across center to ensure clock legibility against any background
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // 1. Padlock Icon at top center
  const lockX = w / 2;
  const lockY = 46;
  ctx.save();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5;

  // Shackle
  ctx.beginPath();
  ctx.arc(lockX, lockY - 4, 7, Math.PI, 0, false);
  ctx.stroke();

  // Body
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(lockX - 9, lockY - 4, 18, 14);

  // Keyhole
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(lockX, lockY + 2, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(lockX - 1, lockY + 2, 2, 4);
  ctx.restore();

  // 2. Large Bold Digital Clock (Real Local Time)
  ctx.save();
  ctx.font = 'bold 64px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 2;
  ctx.fillText(formatted.timeStr, w / 2, 125);
  ctx.restore();

  // 3. Real Local Date
  ctx.save();
  ctx.font = '500 18px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 1;
  ctx.fillText(formatted.dateStr, w / 2, 172);
  ctx.restore();

  // 4. Subtle Unlock Status Prompt at bottom
  ctx.save();
  ctx.font = '13px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🔒 Locked · Workstation Idle', w / 2, h - 34);
  ctx.restore();

  return formatted;
}

/**
 * Full render function: paints both background and HUD onto context.
 */
export function renderLockScreenToContext(
  ctx: CanvasRenderingContext2D,
  theme: LockScreenBackgroundTheme,
  date: Date = new Date(),
  w: number = LOCK_SCREEN_CANVAS_WIDTH,
  h: number = LOCK_SCREEN_CANVAS_HEIGHT
): FormattedLockScreenTime {
  ctx.clearRect(0, 0, w, h);
  drawLockScreenBackground(ctx, theme, w, h);
  return renderLockScreenHud(ctx, date, w, h);
}

/* -------------------------------------------------------------------------- */
/*                         LockScreenTextureManager                           */
/* -------------------------------------------------------------------------- */

/**
 * Lifecycle manager for an offscreen lock screen canvas and associated `THREE.CanvasTexture`.
 * Updates texture whenever real local time (minute/second) changes.
 */
export class LockScreenTextureManager {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;
  private currentTheme: LockScreenBackgroundTheme;
  private lastMinuteKey: string = '';
  private disposed: boolean = false;

  constructor(initialTheme: LockScreenBackgroundTheme = 'mountain_sunset') {
    this.currentTheme = initialTheme;
    this.canvas = document.createElement('canvas');
    this.canvas.width = LOCK_SCREEN_CANVAS_WIDTH;
    this.canvas.height = LOCK_SCREEN_CANVAS_HEIGHT;
    this.ctx = getSafeLockScreenContext(this.canvas);

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;

    // Initial render
    const now = new Date();
    this.lastMinuteKey = `${this.currentTheme}_${now.getHours()}:${now.getMinutes()}:${now.getSeconds()}`;
    this.render(now);
  }

  /**
   * Evaluates current time and updates texture if minute/second changed or if forced.
   */
  public tick(forcedDate?: Date, forceRedraw: boolean = false): boolean {
    if (this.disposed) return false;
    const now = forcedDate ?? new Date();
    const key = `${this.currentTheme}_${now.getHours()}:${now.getMinutes()}:${now.getSeconds()}`;

    if (key === this.lastMinuteKey && !forceRedraw) {
      return false;
    }

    this.lastMinuteKey = key;
    this.render(now);
    this.texture.needsUpdate = true;
    return true;
  }

  public setTheme(newTheme: LockScreenBackgroundTheme): void {
    if (this.disposed || newTheme === this.currentTheme) return;
    this.currentTheme = newTheme;
    this.render(new Date());
    this.texture.needsUpdate = true;
  }

  public getTheme(): LockScreenBackgroundTheme {
    return this.currentTheme;
  }

  public isDisposed(): boolean {
    return this.disposed;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.texture.dispose();
  }

  private render(date: Date): void {
    renderLockScreenToContext(
      this.ctx,
      this.currentTheme,
      date,
      LOCK_SCREEN_CANVAS_WIDTH,
      LOCK_SCREEN_CANVAS_HEIGHT
    );
  }
}

/**
 * Factory helper creating a new `LockScreenTextureManager`.
 */
export function createLockScreenTexture(
  theme: LockScreenBackgroundTheme = 'mountain_sunset'
): LockScreenTextureManager {
  return new LockScreenTextureManager(theme);
}
