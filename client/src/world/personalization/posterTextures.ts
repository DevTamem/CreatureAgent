/**
 * Curated procedural CanvasTexture generators for wall posters (Phase 21.3).
 * Zero external image dependencies: draws high-contrast pixel, typographic,
 * and low-poly graphic artwork using the HTML5 2D Canvas API.
 */
import * as THREE from 'three';
import type { DeskPoster } from '@creature/shared';
import { getSafe2dContext } from '../tv/CctvChannel.js';

export const POSTER_CANVAS_WIDTH = 512;
export const POSTER_CANVAS_HEIGHT = 716;

const posterTextureCache = new Map<DeskPoster, THREE.CanvasTexture>();

/**
 * Draws the high-contrast "Code or Die" pixel skull & terminal poster.
 */
function drawCodeOrDiePoster(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Deep dark background
  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, w, h);

  // Neon green border frame
  ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = 12;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  // Terminal header bar
  ctx.fillStyle = '#166534';
  ctx.fillRect(36, 36, w - 72, 44);
  ctx.fillStyle = '#4ade80';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('>_ DEV_TERMINAL // STRICT', 52, 58);

  // Pixel skull drawing (grid of blocks)
  const skullPattern = [
    '  XXXXXX  ',
    ' XXXXXXXX ',
    'XXXXXXXXXX',
    'XX  XX  XX',
    'XX  XX  XX',
    'XXXXXXXXXX',
    ' XXXXXXXX ',
    '  XX  XX  ',
    '  XX  XX  '
  ];
  const blockSize = 24;
  const startX = (w - 10 * blockSize) / 2;
  const startY = 180;

  ctx.fillStyle = '#22c55e';
  for (let r = 0; r < skullPattern.length; r++) {
    const row = skullPattern[r]!;
    for (let c = 0; c < row.length; c++) {
      if (row[c] === 'X') {
        ctx.fillRect(startX + c * blockSize, startY + r * blockSize, blockSize - 2, blockSize - 2);
      }
    }
  }

  // Crossbones / terminal text
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 46px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CODE OR DIE', w / 2, 490);

  ctx.fillStyle = '#86efac';
  ctx.font = 'bold 22px monospace';
  ctx.fillText('rm -rf /excuses && git push', w / 2, 550);

  // Footer status tag
  ctx.fillStyle = '#15803d';
  ctx.fillRect(w / 2 - 110, 600, 220, 36);
  ctx.fillStyle = '#f0fdf4';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('SYS_OK : 100%', w / 2, 618);
}

/**
 * Draws the classic minimalist "Keep Calm and Git Push" typographic poster.
 */
function drawGitPushPoster(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Deep ruby red background
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(0, 0, w, h);

  // White inner margin border
  ctx.strokeStyle = '#fca5a5';
  ctx.lineWidth = 6;
  ctx.strokeRect(28, 28, w - 56, h - 56);

  // Stylized crown / git branch emblem
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(w / 2, 130, 26, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(w / 2 - 60, 95, 18, 0, Math.PI * 2);
  ctx.arc(w / 2 + 60, 95, 18, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 60, 110);
  ctx.lineTo(w / 2, 150);
  ctx.lineTo(w / 2 + 60, 110);
  ctx.stroke();

  // Bold typography
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = '900 52px system-ui, sans-serif';
  ctx.fillText('KEEP', w / 2, 230);
  ctx.fillText('CALM', w / 2, 300);

  ctx.font = 'italic 700 36px Georgia, serif';
  ctx.fillText('and', w / 2, 365);

  ctx.font = '900 58px system-ui, sans-serif';
  ctx.fillText('GIT PUSH', w / 2, 440);

  // Terminal flag badge
  ctx.fillStyle = '#7f1d1d';
  ctx.fillRect(w / 2 - 130, 505, 260, 48);

  ctx.fillStyle = '#fef2f2';
  ctx.font = 'bold 28px monospace';
  ctx.fillText('--FORCE', w / 2, 529);

  ctx.fillStyle = '#fecaca';
  ctx.font = '500 18px system-ui, sans-serif';
  ctx.fillText('WHAT COULD POSSIBLY GO WRONG?', w / 2, 600);
}

/**
 * Draws the atmospheric low-poly "Pixel Mountains" sunset gradient poster.
 */
function drawPixelMountainsPoster(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Sunset sky gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#2e1065'); // Deep purple
  grad.addColorStop(0.35, '#7c2d12'); // Amber orange
  grad.addColorStop(0.65, '#ea580c'); // Bright orange
  grad.addColorStop(1, '#facc15'); // Golden yellow

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Glowing sunset sun
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(w / 2, 340, 100, 0, Math.PI * 2);
  ctx.fill();

  // Sharp silhouette mountains (background layer)
  ctx.fillStyle = '#4c1d95';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(60, 390);
  ctx.lineTo(190, 500);
  ctx.lineTo(340, 360);
  ctx.lineTo(460, 480);
  ctx.lineTo(w, 410);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Foreground dark jagged mountain peaks
  ctx.fillStyle = '#1e1b4b';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(110, 450);
  ctx.lineTo(240, 560);
  ctx.lineTo(380, 430);
  ctx.lineTo(480, 540);
  ctx.lineTo(w, 470);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Typography header & footer
  ctx.fillStyle = '#fef08a';
  ctx.font = '800 36px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PEAK PERFORMANCE', w / 2, 80);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('ELEVATION: 4096m // PING: 1ms', w / 2, 640);
}

/**
 * Draws the developer "Coffee Syntax" espresso typographic poster.
 */
function drawCoffeeSyntaxPoster(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Warm cream background
  ctx.fillStyle = '#fffbeb';
  ctx.fillRect(0, 0, w, h);

  // Deep espresso border
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 14;
  ctx.strokeRect(26, 26, w - 52, h - 52);

  // Steaming coffee mug silhouette
  ctx.fillStyle = '#78350f';
  // Mug body
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(w / 2 - 70, 160, 120, 110, [8, 8, 30, 30]);
  } else {
    ctx.fillRect(w / 2 - 70, 160, 120, 110);
  }
  ctx.fill();

  // Mug handle
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(w / 2 + 65, 215, 28, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();

  // Steam curls
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 40, 140);
  if (typeof ctx.quadraticCurveTo === 'function') {
    ctx.quadraticCurveTo(w / 2 - 50, 115, w / 2 - 35, 95);
    ctx.moveTo(w / 2 - 10, 140);
    ctx.quadraticCurveTo(w / 2, 115, w / 2 + 15, 95);
    ctx.moveTo(w / 2 + 20, 140);
    ctx.quadraticCurveTo(w / 2 + 10, 115, w / 2 + 25, 95);
  } else {
    ctx.lineTo(w / 2 - 35, 95);
    ctx.moveTo(w / 2 - 10, 140);
    ctx.lineTo(w / 2 + 15, 95);
    ctx.moveTo(w / 2 + 20, 140);
    ctx.lineTo(w / 2 + 25, 95);
  }
  ctx.stroke();

  // Code editor snippet box
  ctx.fillStyle = '#1e1b4b';
  ctx.fillRect(50, 320, w - 100, 240);

  // Code lines
  ctx.fillStyle = '#93c5fd';
  ctx.font = 'bold 22px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  const codeLines = [
    'while (!caffeine) {',
    '  brain.sleep();',
    '  cup.refill();',
    '}',
    'agent.shipFeature();'
  ];

  codeLines.forEach((line, i) => {
    ctx.fillStyle = i === 0 || i === 3 ? '#ec4899' : i === 4 ? '#4ade80' : '#fef08a';
    ctx.fillText(line, 75, 350 + i * 40);
  });

  // Footer slogan
  ctx.fillStyle = '#78350f';
  ctx.font = '900 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('FUELING CODE SINCE 1970', w / 2, 615);
}

/**
 * Returns a cached procedural `THREE.CanvasTexture` for the given poster catalog ID.
 */
export function getPosterTexture(poster: DeskPoster): THREE.CanvasTexture | null {
  if (poster === 'none') return null;

  const existing = posterTextureCache.get(poster);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = POSTER_CANVAS_WIDTH;
  canvas.height = POSTER_CANVAS_HEIGHT;
  const ctx = getSafe2dContext(canvas);

  switch (poster) {
    case 'code_or_die':
      drawCodeOrDiePoster(ctx, POSTER_CANVAS_WIDTH, POSTER_CANVAS_HEIGHT);
      break;
    case 'git_push':
      drawGitPushPoster(ctx, POSTER_CANVAS_WIDTH, POSTER_CANVAS_HEIGHT);
      break;
    case 'pixel_mountains':
      drawPixelMountainsPoster(ctx, POSTER_CANVAS_WIDTH, POSTER_CANVAS_HEIGHT);
      break;
    case 'coffee_syntax':
      drawCoffeeSyntaxPoster(ctx, POSTER_CANVAS_WIDTH, POSTER_CANVAS_HEIGHT);
      break;
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  posterTextureCache.set(poster, texture);
  return texture;
}

/**
 * Disposes all cached poster textures (useful for test resets).
 */
export function clearPosterTextureCache(): void {
  for (const texture of posterTextureCache.values()) {
    texture.dispose();
  }
  posterTextureCache.clear();
}
