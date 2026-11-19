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
    skyTop: '#1e1b4b',
    skyBottom: '#701a75',
    sunColor: '#f472b6',
    gridColor: '#38bdf8',
    accentColor: '#c084fc'
  },
  {
    skyTop: '#0f172a',
    skyBottom: '#4c1d95',
    sunColor: '#fb923c',
    gridColor: '#a855f7',
    accentColor: '#34d399'
  },
  {
    skyTop: '#172554',
    skyBottom: '#831843',
    sunColor: '#facc15',
    gridColor: '#2dd4bf',
    accentColor: '#f43f5e'
  }
] as const;

export function sampleLofiPalette(elapsedSec = 0): LofiPaletteSample {
  const idx = Math.floor(Math.max(0, elapsedSec) / 4) % LOFI_PALETTES.length;
  return LOFI_PALETTES[idx]!;
}

/**
 * Draws a frame of the Lo-Fi Chill / Cartoon Synthwave Visualizer stream onto a 512×288 canvas:
 * relaxing color transitions, retro synthwave sun & horizon grid, floating low-poly geometric
 * shapes, and animated equalizer bars.
 */
export function drawMediaStreamFrame(
  ctx: CanvasRenderingContext2D,
  elapsedSec = 0
): LofiPaletteSample {
  const safeElapsed = Number.isFinite(elapsedSec) ? elapsedSec : 0;
  const { width: w, height: h } = MEDIA_STREAM_RESOLUTION;
  const palette = sampleLofiPalette(safeElapsed);
  const horizonY = Math.floor(h * 0.58);

  ctx.clearRect(0, 0, w, h);

  // Relaxing twilight sky backdrop
  ctx.fillStyle = palette.skyTop;
  ctx.fillRect(0, 0, w, horizonY);
  ctx.fillStyle = palette.skyBottom;
  ctx.fillRect(0, Math.floor(horizonY * 0.45), w, Math.ceil(horizonY * 0.55));

  // Stylized synthwave sun with horizontal slice bands and subtle rhythmic pulse
  const sunPulse = Math.sin(safeElapsed * 2.0) * 2;
  const sunX = w * 0.5;
  const sunY = horizonY - 26;
  ctx.fillStyle = palette.sunColor;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 54 + sunPulse, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = palette.skyBottom;
  for (let i = 0; i < 4; i++) {
    const bandY = sunY + 10 + i * 11;
    ctx.fillRect(sunX - 58, bandY, 116, 3 + i);
  }

  // Low-poly mountain silhouettes along the horizon
  ctx.fillStyle = '#090d16';
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  ctx.lineTo(70, horizonY - 38);
  ctx.lineTo(150, horizonY - 12);
  ctx.lineTo(220, horizonY - 46);
  ctx.lineTo(310, horizonY - 14);
  ctx.lineTo(395, horizonY - 44);
  ctx.lineTo(465, horizonY - 18);
  ctx.lineTo(w, horizonY);
  ctx.closePath();
  ctx.fill();

  // Synthwave ground plane & scrolling perspective grid
  ctx.fillStyle = '#0f0722';
  ctx.fillRect(0, horizonY, w, h - horizonY);

  ctx.strokeStyle = palette.gridColor;
  ctx.lineWidth = 1.2;
  for (let i = -5; i <= 5; i++) {
    ctx.beginPath();
    ctx.moveTo(sunX + i * 24, horizonY);
    ctx.lineTo(sunX + i * 95, h);
    ctx.stroke();
  }

  // Perspective horizontal grid scrolling continuously toward the camera
  const gridPhase = (safeElapsed * 24) % 18;
  for (let y = horizonY + gridPhase; y < h; y += 18) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Floating low-poly geometric diamond / triangle shapes rotating & floating
  ctx.strokeStyle = palette.accentColor;
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const cx = 80 + i * 116;
    const cy = 54 + Math.sin(safeElapsed * 2.2 + i * 1.5) * 16;
    const r = 16 + Math.cos(safeElapsed * 1.8 + i) * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
    ctx.stroke();
  }

  // Lo-Fi audio equalizer bars along bottom
  ctx.fillStyle = palette.accentColor;
  for (let i = 0; i < 18; i++) {
    const barH = 8 + Math.abs(Math.sin(safeElapsed * 4.8 + i * 0.55)) * 28;
    ctx.fillRect(20 + i * 12, h - 18 - barH, 8, barH);
  }

  // Channel 3 HUD badge & Live indicator
  ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
  ctx.fillRect(w - 238, 14, 222, 26);
  ctx.fillStyle = '#f5d0fe';
  ctx.font = 'bold 11px monospace';
  ctx.fillText('♫ CH3 · LO-FI RADIO LIVE', w - 212, 31);

  // Pulsing magenta broadcast indicator dot
  const dotAlpha = Math.sin(safeElapsed * 4.0) * 0.35 + 0.65;
  ctx.fillStyle = `rgba(244, 114, 182, ${dotAlpha.toFixed(2)})`;
  ctx.beginPath();
  ctx.arc(w - 224, 27, 4.5, 0, Math.PI * 2);
  ctx.fill();

  return palette;
}

export interface MediaStreamPipeline {
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  lastPalette: LofiPaletteSample;
  updateFrame: (elapsedSec: number) => LofiPaletteSample;
  dispose: () => void;
  isDisposed?: () => boolean;
}

/**
 * Creates the procedural Lo-Fi Chill / Cartoon Media Stream texture pipeline for Channel 3 (`lofi`).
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
    updateFrame(elapsedSec: number): LofiPaletteSample {
      if (disposed) return pipeline.lastPalette;
      const safeElapsed = Number.isFinite(elapsedSec)
        ? elapsedSec
        : typeof performance !== 'undefined'
          ? performance.now() * 0.001
          : 0;
      pipeline.lastPalette = drawMediaStreamFrame(ctx, safeElapsed);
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
  onPipelineReady?: (pipeline: MediaStreamPipeline) => void;
}

/**
 * Channel 3 (`lofi`): Lo-Fi Chill / Cartoon Media Stream rendering a color-shifting
 * synthwave visualizer with floating low-poly geometric patterns to a `THREE.CanvasTexture`.
 */
export function MediaStreamChannel({
  active,
  manager,
  screenWidth,
  screenHeight,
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
      pipeline.updateFrame(performance.now() * 0.001);
    }
  }, [active, pipeline]);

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
    pipeline.updateFrame(t);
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
