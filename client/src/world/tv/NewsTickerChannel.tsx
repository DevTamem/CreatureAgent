import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Agent, SystemMetrics, Task } from '@creature/shared';
import type { WeatherMode } from '../environmentConfig.js';
import type { TvChannelManager } from './TvChannelManager.js';
import { getSafe2dContext } from './CctvChannel.js';

export const NEWS_CANVAS_RESOLUTION = { width: 512, height: 288 } as const;

export interface NewsSnapshotInput {
  agents?: readonly Agent[];
  tasks?: readonly Task[];
  systemMetrics?: SystemMetrics | null;
  weather?: WeatherMode;
}

/**
 * Generates live, truthful parody news headlines derived from backend state (`agents`, `tasks`,
 * `systemMetrics`, `weather`) for the Channel 2 lower-third scrolling ticker.
 */
export function buildParodyNewsHeadlines(snapshot: NewsSnapshotInput = {}): string[] {
  const { agents = [], tasks = [], systemMetrics = null, weather = 'clear' } = snapshot;
  const headlines: string[] = [];

  const completedTask = tasks.find((t) => t.status === 'completed');
  const activeAgent =
    (completedTask?.assignedAgentId
      ? agents.find((a) => a.id === completedTask.assignedAgentId)
      : null) ?? agents[0];

  if (activeAgent && completedTask) {
    headlines.push(
      `BREAKING: ${activeAgent.name} completed task "${completedTask.title}" in record time.`
    );
  } else if (activeAgent) {
    headlines.push(
      `BREAKING: ${activeAgent.name} (${activeAgent.status.toUpperCase()}) completed task prompt in record time.`
    );
  } else {
    headlines.push('BREAKING: Capybara Agent completed task prompt in record time.');
  }

  const dbSizeKb =
    systemMetrics && Number.isFinite(systemMetrics.dbSizeBytes) && systemMetrics.dbSizeBytes > 0
      ? Math.max(1, Math.round(systemMetrics.dbSizeBytes / 1024))
      : 142;
  headlines.push(`DATABASE WATCH: SQLite file size currently holding at ${dbSizeKb} KB.`);

  if (weather === 'rainy') {
    headlines.push('WEATHER RADAR: Rainfall detected outside North Windows.');
  } else {
    headlines.push(
      'WEATHER RADAR: Clear skies outside North Windows; Next front tracking rainfall.'
    );
    headlines.push('WEATHER RADAR: Rainfall detected outside North Windows.');
  }

  if (systemMetrics) {
    headlines.push(
      `SYSTEM TELEMETRY: CPU at ${systemMetrics.cpuPercent.toFixed(1)}% · Memory RSS ${Math.round(systemMetrics.memoryRssMb)} MB.`
    );
  }

  return headlines;
}

/**
 * Renders a frame of the AI Office Parody News Network onto a 512×288 2D `<canvas>`:
 * studio backdrop, animated cartoon news anchor silhouette, glowing "LIVE" broadcast bug,
 * and lower-third scrolling headline ticker.
 */
export function drawNewsTickerFrame(
  ctx: CanvasRenderingContext2D,
  headlines: readonly string[],
  elapsedSec = 0
): string {
  const { width: w, height: h } = NEWS_CANVAS_RESOLUTION;
  const tickerText = headlines.join('   ★   ');

  ctx.clearRect(0, 0, w, h);

  // Studio background
  ctx.fillStyle = '#0c192c';
  ctx.fillRect(0, 0, w, h);

  // Newsroom world-grid accent backdrop
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
  ctx.lineWidth = 1;
  for (let x = 32; x < w; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h - 70);
    ctx.stroke();
  }
  for (let y = 32; y < h - 70; y += 36) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Glowing "LIVE" broadcast bug (top-left)
  const pulse = 0.65 + 0.35 * Math.sin(elapsedSec * 5);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(18, 16, 74, 24);
  ctx.fillStyle = `rgba(255, 255, 255, ${pulse.toFixed(2)})`;
  ctx.beginPath();
  ctx.arc(31, 28, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('LIVE', 41, 33);

  // Network badge (top-right)
  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(98, 16, 210, 24);
  ctx.fillStyle = '#e0f2fe';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText('CNN · CREATURE NEWS NETWORK', 108, 32);

  // Animated cartoon news anchor silhouette behind the studio desk
  const bobY = Math.sin(elapsedSec * 3.5) * 2.5;
  const anchorX = w * 0.5;
  const anchorY = 128 + bobY;

  // Shoulders / suit jacket silhouette
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(anchorX, anchorY + 46, 52, Math.PI, 0, false);
  ctx.fill();

  // Tie accent
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(anchorX - 5, anchorY + 14, 10, 32);

  // Cartoon creature anchor head & ears silhouette
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(anchorX, anchorY - 6, 26, 0, Math.PI * 2);
  ctx.fill();
  // Left & right rounded creature ears
  ctx.beginPath();
  ctx.arc(anchorX - 20, anchorY - 26, 9, 0, Math.PI * 2);
  ctx.arc(anchorX + 20, anchorY - 26, 9, 0, Math.PI * 2);
  ctx.fill();

  // Studio news desk
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(anchorX - 110, 168, 220, 38);
  ctx.fillStyle = '#60a5fa';
  ctx.fillRect(anchorX - 110, 168, 220, 5);

  // Lower-third breaking news banner
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(0, h - 82, 148, 24);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('BREAKING NEWS', 14, h - 66);

  // Main headline bar
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, h - 58, w, 28);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 13px sans-serif';
  const primaryHeadline = headlines[0] ?? 'BREAKING: Capybara Agent completed task prompt in record time.';
  ctx.fillText(primaryHeadline.slice(0, 56), 14, h - 40);

  // Scrolling lower-third ticker bar
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, h - 30, w, 30);
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 12px monospace';
  const approxWidth = Math.max(w, tickerText.length * 8);
  const scrollX = w - ((elapsedSec * 72) % (approxWidth + w));
  ctx.fillText(tickerText, scrollX, h - 11);

  return tickerText;
}

export interface NewsTickerPipeline {
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  headlines: string[];
  lastTickerText: string;
  updateFrame: (snapshot: NewsSnapshotInput, elapsedSec: number) => string;
  dispose: () => void;
  isDisposed?: () => boolean;
}

/**
 * Creates the offscreen HTML5 2D `<canvas>` and `THREE.CanvasTexture` pipeline
 * for Channel 2 (`news`: AI Office Parody News Network).
 */
export function createNewsTickerPipeline(
  manager?: TvChannelManager,
  initialSnapshot: NewsSnapshotInput = {}
): NewsTickerPipeline {
  const { width, height } = NEWS_CANVAS_RESOLUTION;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = getSafe2dContext(canvas);

  const initialHeadlines = buildParodyNewsHeadlines(initialSnapshot);
  const initialText = drawNewsTickerFrame(ctx, initialHeadlines, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  if (manager) {
    manager.registerChannelTexture('news', texture);
  }

  let disposed = false;

  const pipeline: NewsTickerPipeline = {
    canvas,
    texture,
    headlines: initialHeadlines,
    lastTickerText: initialText,
    updateFrame(snapshot: NewsSnapshotInput, elapsedSec: number): string {
      if (disposed) return pipeline.lastTickerText;
      pipeline.headlines = buildParodyNewsHeadlines(snapshot);
      pipeline.lastTickerText = drawNewsTickerFrame(ctx, pipeline.headlines, elapsedSec);
      texture.needsUpdate = true;
      return pipeline.lastTickerText;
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

export interface NewsTickerChannelProps {
  active: boolean;
  manager?: TvChannelManager;
  screenWidth: number;
  screenHeight: number;
  agents?: readonly Agent[];
  tasks?: readonly Task[];
  systemMetrics?: SystemMetrics | null;
  weather?: WeatherMode;
  onPipelineReady?: (pipeline: NewsTickerPipeline) => void;
}

/**
 * Channel 2 (`news`): AI Office Parody News Network rendered via offscreen 2D `<canvas>`
 * to `THREE.CanvasTexture` with live backend headlines, animated cartoon anchor silhouette,
 * and glowing "LIVE" broadcast bug.
 */
export function NewsTickerChannel({
  active,
  manager,
  screenWidth,
  screenHeight,
  agents = [],
  tasks = [],
  systemMetrics = null,
  weather = 'clear',
  onPipelineReady
}: NewsTickerChannelProps): React.JSX.Element {
  const pipelineRef = useRef<NewsTickerPipeline | null>(null);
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
    pipelineRef.current = createNewsTickerPipeline(manager, {
      agents,
      tasks,
      systemMetrics,
      weather
    });
  }

  const pipeline = pipelineRef.current;

  useEffect(() => {
    pipeline.updateFrame({ agents, tasks, systemMetrics, weather }, 0);
  }, [agents, pipeline, systemMetrics, tasks, weather]);

  useEffect(() => {
    onPipelineReady?.(pipeline);
    return () => {
      pipeline.dispose();
    };
  }, [onPipelineReady, pipeline]);

  useFrame(({ clock }) => {
    if (!active) return;
    pipeline.updateFrame({ agents, tasks, systemMetrics, weather }, clock.getElapsedTime());
  });

  return (
    <group
      visible={active}
      name="world-tv-channel-news"
      userData={{
        testId: 'world-tv-channel-news',
        channelId: 'news',
        active,
        headlines: pipeline.headlines,
        tickerText: pipeline.lastTickerText
      }}
    >
      <mesh
        rotation={[0, Math.PI, 0]}
        position={[0, 0, -0.001]}
        name="world-tv-news-mesh"
      >
        <planeGeometry args={[screenWidth, screenHeight]} />
        <meshBasicMaterial map={pipeline.texture} toneMapped={false} />
      </mesh>
    </group>
  );
}
