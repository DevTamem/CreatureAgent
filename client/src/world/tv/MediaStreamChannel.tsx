import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { TvChannelManager } from './TvChannelManager.js';
import { getSafe2dContext } from './CctvChannel.js';

export const MEDIA_STREAM_RESOLUTION = { width: 512, height: 288 } as const;

export interface LofiPaletteSample {
  skyTop: string;
  skyBottom: string;
  sunColor: string;
  gridColor: string;
  accentColor: string;
}

const LOFI_PALETTES: readonly LofiPaletteSample[] = [
  {
    // Amber Hearth
    skyTop: '#231411',
    skyBottom: '#431a12',
    sunColor: '#fb923c',
    gridColor: '#7c2d12',
    accentColor: '#fbbf24'
  },
  {
    // Candlelit Dusk
    skyTop: '#1c1524',
    skyBottom: '#3b1d2e',
    sunColor: '#f97316',
    gridColor: '#854d0e',
    accentColor: '#f472b6'
  },
  {
    // Ember Glow
    skyTop: '#1f1610',
    skyBottom: '#4a1d18',
    sunColor: '#facc15',
    gridColor: '#9a3412',
    accentColor: '#fdba74'
  }
] as const;

export function sampleLofiPalette(elapsedSec = 0): LofiPaletteSample {
  const idx = Math.floor(Math.max(0, elapsedSec) / 4) % LOFI_PALETTES.length;
  return LOFI_PALETTES[idx]!;
}

/**
 * Draws a frame of the Cozy Lounge Fireplace stream onto a 512×288 canvas:
 * warm wood-paneled lounge, crackling brick fireplace with flickering flames & rising embers,
 * glowing floor rug, mantlepiece candle, and active radio station HUD.
 */
export function drawMediaStreamFrame(
  ctx: CanvasRenderingContext2D,
  elapsedSec = 0,
  stationLabel = 'LOFI GIRL'
): LofiPaletteSample {
  const safeElapsed = Number.isFinite(elapsedSec) ? elapsedSec : 0;
  const { width: w, height: h } = MEDIA_STREAM_RESOLUTION;
  const palette = sampleLofiPalette(safeElapsed);
  const floorY = Math.floor(h * 0.72);
  const hearthX = Math.floor(w * 0.44);

  ctx.clearRect(0, 0, w, h);

  // Warm lounge wall backdrop
  ctx.fillStyle = palette.skyTop;
  ctx.fillRect(0, 0, w, floorY);
  ctx.fillStyle = palette.skyBottom;
  ctx.fillRect(0, Math.floor(floorY * 0.48), w, Math.ceil(floorY * 0.52));

  // Subtle vertical wood paneling lines on the wall
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.lineWidth = 1;
  for (let x = 24; x < w; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, floorY);
    ctx.stroke();
  }

  // Soft pulsing fireplace glow across the room
  const flicker = Math.sin(safeElapsed * 7.5) * 0.06 + Math.cos(safeElapsed * 13.0) * 0.04;
  const glowRadius = 195 + flicker * 80;
  const glowGrad = ctx.createRadialGradient(
    hearthX,
    floorY - 34,
    12,
    hearthX,
    floorY - 34,
    glowRadius
  );
  glowGrad.addColorStop(0, 'rgba(251, 146, 60, 0.34)');
  glowGrad.addColorStop(0.5, 'rgba(234, 88, 12, 0.14)');
  glowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glowGrad;
  ctx.fillRect(0, 0, w, h);

  // Wooden floor & cozy woven rug
  ctx.fillStyle = '#1c100d';
  ctx.fillRect(0, floorY, w, h - floorY);
  ctx.strokeStyle = 'rgba(120, 53, 15, 0.35)';
  ctx.lineWidth = 1;
  for (let y = floorY + 12; y < h; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Woven area rug in front of the hearth
  ctx.fillStyle = '#5c1d1a';
  ctx.beginPath();
  ctx.moveTo(hearthX - 138, floorY + 8);
  ctx.lineTo(hearthX + 138, floorY + 8);
  ctx.lineTo(hearthX + 178, h - 10);
  ctx.lineTo(hearthX - 178, h - 10);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = palette.accentColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(hearthX - 122, floorY + 14);
  ctx.lineTo(hearthX + 122, floorY + 14);
  ctx.lineTo(hearthX + 152, h - 16);
  ctx.lineTo(hearthX - 152, h - 16);
  ctx.closePath();
  ctx.stroke();

  // Brick chimney breast & stone hearth
  const fpW = 148;
  const fpH = 128;
  const fpLeft = hearthX - fpW / 2;
  const fpTop = floorY - fpH;
  ctx.fillStyle = '#3b1d17';
  ctx.fillRect(fpLeft, 0, fpW, floorY);

  // Subtle brick courses
  ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
  for (let row = 0; row < 12; row++) {
    const by = row * 18;
    const offset = row % 2 === 0 ? 0 : 18;
    for (let bx = fpLeft + offset; bx < fpLeft + fpW - 8; bx += 36) {
      ctx.fillRect(bx, by, 30, 12);
    }
  }

  // Wooden mantlepiece
  ctx.fillStyle = '#5c3317';
  ctx.fillRect(fpLeft - 14, fpTop - 12, fpW + 28, 14);
  ctx.fillStyle = '#7c4722';
  ctx.fillRect(fpLeft - 14, fpTop - 12, fpW + 28, 4);

  // Mantle candle + flickering flame
  const candleX = fpLeft + 18;
  const candleY = fpTop - 30;
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(candleX, candleY, 10, 18);
  const candleFlicker = Math.sin(safeElapsed * 11.2) * 1.5;
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.ellipse(candleX + 5 + candleFlicker * 0.3, candleY - 5, 3.2, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Mantle potted plant silhouette
  ctx.fillStyle = '#9a3412';
  ctx.fillRect(fpLeft + fpW - 34, fpTop - 26, 18, 14);
  ctx.fillStyle = '#15803d';
  ctx.beginPath();
  ctx.arc(fpLeft + fpW - 25, fpTop - 32, 11, 0, Math.PI * 2);
  ctx.fill();

  // Firebox recess
  const boxW = 98;
  const boxH = 82;
  const boxLeft = hearthX - boxW / 2;
  const boxTop = floorY - boxH;
  ctx.fillStyle = '#120806';
  ctx.fillRect(boxLeft, boxTop, boxW, boxH);

  // Stone hearth base
  ctx.fillStyle = '#44403c';
  ctx.fillRect(fpLeft - 10, floorY - 4, fpW + 20, 10);

  // Glowing firewood logs
  ctx.fillStyle = '#451a03';
  ctx.fillRect(hearthX - 34, floorY - 16, 68, 10);
  ctx.fillStyle = '#78350f';
  ctx.fillRect(hearthX - 28, floorY - 22, 56, 8);
  ctx.fillStyle = '#ea580c';
  ctx.fillRect(hearthX - 24, floorY - 12, 48, 3);

  // Multi-layered animated flames
  for (let i = 0; i < 5; i++) {
    const fx = hearthX - 24 + i * 12;
    const sway = Math.sin(safeElapsed * (6.2 + i * 0.9) + i) * 4;
    const flameH = 28 + Math.sin(safeElapsed * (8.5 + i * 1.3) + i * 2) * 10;

    // Outer orange flame
    ctx.fillStyle = palette.sunColor;
    ctx.beginPath();
    ctx.moveTo(fx - 11, floorY - 14);
    ctx.quadraticCurveTo(fx + sway, floorY - 14 - flameH, fx + 11, floorY - 14);
    ctx.closePath();
    ctx.fill();

    // Inner bright yellow core
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(fx - 5, floorY - 14);
    ctx.quadraticCurveTo(fx + sway * 0.6, floorY - 14 - flameH * 0.6, fx + 5, floorY - 14);
    ctx.closePath();
    ctx.fill();
  }

  // Rising glowing embers
  for (let i = 0; i < 12; i++) {
    const cycle = (safeElapsed * (0.45 + (i % 4) * 0.12) + i * 0.23) % 1;
    const ex = hearthX - 26 + ((i * 19) % 52) + Math.sin(safeElapsed * 4 + i) * 5;
    const ey = floorY - 22 - cycle * 58;
    const alpha = Math.max(0, 1 - cycle);
    ctx.fillStyle = `rgba(253, 186, 116, ${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(ex, ey, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cozy side table & warm lamp on the right
  const lampX = w - 82;
  ctx.fillStyle = '#451a03';
  ctx.fillRect(lampX - 18, floorY - 36, 36, 36);
  // Lamp stand & warm shade
  ctx.fillStyle = '#78350f';
  ctx.fillRect(lampX - 2, floorY - 68, 4, 32);
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.moveTo(lampX - 14, floorY - 64);
  ctx.lineTo(lampX + 14, floorY - 64);
  ctx.lineTo(lampX + 9, floorY - 84);
  ctx.lineTo(lampX - 9, floorY - 84);
  ctx.closePath();
  ctx.fill();

  // Subtle warm audio equalizer bars along bottom-left
  ctx.fillStyle = palette.accentColor;
  for (let i = 0; i < 12; i++) {
    const barH = 5 + Math.abs(Math.sin(safeElapsed * 4.2 + i * 0.6)) * 18;
    ctx.fillRect(18 + i * 9, h - 14 - barH, 6, barH);
  }

  // Channel 3 HUD badge & Live indicator
  const badgeText = `♫ CH3 · ${stationLabel}`;
  ctx.font = 'bold 11px monospace';
  const textWidth = Math.min(200, Math.max(120, ctx.measureText(badgeText).width + 36));
  const badgeX = w - textWidth - 14;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
  ctx.fillRect(badgeX, 14, textWidth, 26);
  ctx.fillStyle = '#fde68a';
  ctx.fillText(badgeText, badgeX + 24, 31);

  // Pulsing warm amber broadcast indicator dot
  const dotAlpha = Math.sin(safeElapsed * 4.0) * 0.35 + 0.65;
  ctx.fillStyle = `rgba(251, 146, 60, ${dotAlpha.toFixed(2)})`;
  ctx.beginPath();
  ctx.arc(badgeX + 12, 27, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Subtle [R] keybind hint pill
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.fillRect(w - 118, 44, 104, 18);
  ctx.fillStyle = '#fed7aa';
  ctx.font = '10px monospace';
  ctx.fillText('[R] NEXT RADIO', w - 110, 56);

  return palette;
}

export interface MediaStreamPipeline {
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  lastPalette: LofiPaletteSample;
  updateFrame: (elapsedSec: number, stationLabel?: string) => LofiPaletteSample;
  dispose: () => void;
  isDisposed?: () => boolean;
}

/**
 * Creates the procedural Cozy Lounge / Lo-Fi Media Stream texture pipeline for Channel 3 (`lofi`).
 */
export function createMediaStreamPipeline(manager?: TvChannelManager): MediaStreamPipeline {
  const { width, height } = MEDIA_STREAM_RESOLUTION;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = getSafe2dContext(canvas);

  const initialPalette = drawMediaStreamFrame(ctx, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  if (manager) {
    manager.registerChannelTexture('lofi', texture);
  }

  let disposed = false;

  const pipeline: MediaStreamPipeline = {
    canvas,
    texture,
    lastPalette: initialPalette,
    updateFrame(elapsedSec: number, stationLabel = 'LOFI GIRL'): LofiPaletteSample {
      if (disposed) return pipeline.lastPalette;
      const safeElapsed = Number.isFinite(elapsedSec)
        ? elapsedSec
        : typeof performance !== 'undefined'
          ? performance.now() * 0.001
          : 0;
      pipeline.lastPalette = drawMediaStreamFrame(ctx, safeElapsed, stationLabel);
      texture.needsUpdate = true;
      return pipeline.lastPalette;
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      texture.dispose();
    },
    isDisposed(): boolean {
      return disposed;
    }
  };

  return pipeline;
}

export interface MediaStreamChannelProps {
  active: boolean;
  manager?: TvChannelManager;
  screenWidth: number;
  screenHeight: number;
  stationLabel?: string;
  onPipelineReady?: (pipeline: MediaStreamPipeline) => void;
}

/**
 * Channel 3 (`lofi`): Cozy Lounge Fireplace stream rendering a warm brick hearth,
 * flickering flames, rising embers, and active radio station HUD to a `THREE.CanvasTexture`.
 */
export function MediaStreamChannel({
  active,
  manager,
  screenWidth,
  screenHeight,
  stationLabel = 'LOFI GIRL',
  onPipelineReady
}: MediaStreamChannelProps): React.JSX.Element {
  const pipelineRef = useRef<MediaStreamPipeline | null>(null);
  const lastManagerRef = useRef<TvChannelManager | undefined>(manager);

  if (
    !pipelineRef.current ||
    Boolean(pipelineRef.current.isDisposed?.()) ||
    lastManagerRef.current !== manager
  ) {
    if (pipelineRef.current && !pipelineRef.current.isDisposed?.()) {
      pipelineRef.current.dispose();
    }
    lastManagerRef.current = manager;
    pipelineRef.current = createMediaStreamPipeline(manager);
  }

  const pipeline = pipelineRef.current;

  useEffect(() => {
    if (active) {
      pipeline.updateFrame(performance.now() * 0.001, stationLabel);
    }
  }, [active, pipeline, stationLabel]);

  useEffect(() => {
    onPipelineReady?.(pipeline);
    return () => {
      pipeline.dispose();
    };
  }, [onPipelineReady, pipeline]);

  useFrame(({ clock }) => {
    if (!active) return;
    const t = typeof clock?.getElapsedTime === 'function'
      ? clock.getElapsedTime()
      : typeof performance !== 'undefined'
        ? performance.now() * 0.001
        : 0;
    pipeline.updateFrame(t, stationLabel);
  });

  return (
    <group
      visible={active}
      name="world-tv-channel-lofi"
      userData={{
        testId: 'world-tv-channel-lofi',
        channelId: 'lofi',
        active,
        palette: pipeline.lastPalette
      }}
    >
      <mesh
        rotation={[0, Math.PI, 0]}
        position={[0, 0, -0.001]}
        name="world-tv-lofi-mesh"
      >
        <planeGeometry args={[screenWidth, screenHeight]} />
        <meshBasicMaterial map={pipeline.texture} toneMapped={false} />
      </mesh>
    </group>
  );
}
