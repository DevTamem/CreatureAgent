import React, { useEffect, useMemo, useRef } from 'react';
import { createPortal, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { TvChannelManager } from './TvChannelManager.js';

export const CCTV_CAMERA_POSITION = [0, 5.5, -5.5] as const;
export const CCTV_CAMERA_LOOK_AT = [0, 0, 0] as const;
export const CCTV_CAMERA_PITCH_DEG = 45;
export const CCTV_RESOLUTION = { width: 512, height: 288 } as const;
/** Throttles CCTV offscreen rendering to authentic ~15 FPS security camera framerate (eliminates GPU lag) */
export const CCTV_THROTTLE_INTERVAL_MS = 66;

/**
 * Copies the offscreen CCTV WebGLRenderTarget pixels to an HTML 2D canvas with vertical
 * flip and overlays the surveillance HUD canvas (scanlines, REC timestamp, framing).
 */
export function copyCctvToCanvas(
  gl: THREE.WebGLRenderer,
  renderTarget: THREE.WebGLRenderTarget,
  hudCanvas: HTMLCanvasElement,
  targetCanvas: HTMLCanvasElement
): void {
  const { width, height } = renderTarget;
  if (targetCanvas.width !== width || targetCanvas.height !== height) {
    targetCanvas.width = width;
    targetCanvas.height = height;
  }
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return;

  if (typeof gl.readRenderTargetPixels === 'function') {
    const buffer = new Uint8Array(width * height * 4);
    gl.readRenderTargetPixels(renderTarget, 0, 0, width, height, buffer);
    // Invert Y because WebGL framebuffer is bottom-to-top Y while 2D canvas is top-to-bottom Y
    const clamped = new Uint8ClampedArray(width * height * 4);
    const rowBytes = width * 4;
    for (let y = 0; y < height; y++) {
      const src = y * rowBytes;
      const dst = (height - 1 - y) * rowBytes;
      clamped.set(buffer.subarray(src, src + rowBytes), dst);
    }
    try {
      const imgData = new ImageData(clamped, width, height);
      ctx.putImageData(imgData, 0, 0);
    } catch {
      /* fallback if ImageData is not supported in environment */
    }
  }
  // Draw HUD overlay (REC ● timestamp, scanlines, framing brackets) on top
  try {
    ctx.drawImage(hudCanvas, 0, 0);
  } catch {
    /* fallback in mock testing environments */
  }
}

function pad2(n: number): string {
  return String(Math.trunc(n)).padStart(2, '0');
}

/**
 * Formats the retro digital CCTV surveillance HUD timestamp:
 * `"REC ● YYYY-MM-DD HH:MM:SS"` (e.g. `"REC ● 2026-11-19 17:58:12"`).
 */
export function formatCctvTimestamp(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  const hours = pad2(date.getHours());
  const minutes = pad2(date.getMinutes());
  const seconds = pad2(date.getSeconds());
  return `REC ● ${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

/**
 * Safe 2D canvas context helper that returns a real browser `CanvasRenderingContext2D`
 * or a lightweight no-op shim in jsdom unit test environments.
 */
export function getSafe2dContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const isJsdom =
    typeof navigator !== 'undefined' &&
    typeof navigator.userAgent === 'string' &&
    /jsdom/i.test(navigator.userAgent);
  if (!isJsdom) {
    try {
      const ctx = canvas.getContext('2d');
      if (ctx) return ctx;
    } catch {
      /* fallback below */
    }
  }
  const noop = () => {};
  return {
    canvas,
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    font: '12px monospace',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
    fillRect: noop,
    clearRect: noop,
    strokeRect: noop,
    fillText: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    ellipse: noop,
    quadraticCurveTo: noop,
    closePath: noop,
    fill: noop,
    stroke: noop,
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    createLinearGradient: () => ({
      addColorStop: noop
    }),
    createRadialGradient: () => ({
      addColorStop: noop
    }),
    measureText: (text: string) => ({ width: text.length * 8 })
  } as unknown as CanvasRenderingContext2D;
}

/**
 * Draws the monochrome green-tinted surveillance overlay, retro digital timestamp HUD,
 * main office wireframe layout preview, and CRT scanlines onto a 512×288 canvas.
 */
export function drawCctvSurveillanceHud(
  ctx: CanvasRenderingContext2D,
  date: Date = new Date(),
  activeObjectsCount = 4
): string {
  const { width: w, height: h } = CCTV_RESOLUTION;
  const timestamp = formatCctvTimestamp(date);

  ctx.clearRect(0, 0, w, h);

  // Subtle dark-green camera vignette around screen borders (center remains transparent for live 3D office feed)
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(2, 28, 12, 0.35)');
  grad.addColorStop(0.12, 'rgba(2, 28, 12, 0.0)');
  grad.addColorStop(0.88, 'rgba(2, 28, 12, 0.0)');
  grad.addColorStop(1, 'rgba(2, 28, 12, 0.35)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Surveillance grid & workstation tactical radar outlines (subtle opacity so live office is clear)
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.08)';
  ctx.lineWidth = 1;
  for (let gx = 64; gx < w; gx += 64) {
    ctx.beginPath();
    ctx.moveTo(gx, 28);
    ctx.lineTo(gx, h - 28);
    ctx.stroke();
  }
  for (let gy = 48; gy < h - 24; gy += 48) {
    ctx.beginPath();
    ctx.moveTo(24, gy);
    ctx.lineTo(w - 24, gy);
    ctx.stroke();
  }

  // Framing corner brackets
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 2;
  const b = 18;
  const len = 22;
  // Top-left
  ctx.beginPath();
  ctx.moveTo(b, b + len);
  ctx.lineTo(b, b);
  ctx.lineTo(b + len, b);
  // Top-right
  ctx.moveTo(w - b - len, b);
  ctx.lineTo(w - b, b);
  ctx.lineTo(w - b, b + len);
  // Bottom-left
  ctx.moveTo(b, h - b - len);
  ctx.lineTo(b, h - b);
  ctx.lineTo(b + len, h - b);
  // Bottom-right
  ctx.moveTo(w - b - len, h - b);
  ctx.lineTo(w - b, h - b);
  ctx.lineTo(w - b, h - b - len);
  ctx.stroke();

  // Top-left timestamp HUD bar (`REC ● YYYY-MM-DD HH:MM:SS`)
  ctx.fillStyle = 'rgba(2, 18, 9, 0.78)';
  ctx.fillRect(26, 24, 256, 26);
  ctx.fillStyle = '#6ee7b7';
  ctx.font = 'bold 13px monospace';
  ctx.fillText(timestamp, 34, 42);

  // Top-right camera identifier badge
  ctx.fillStyle = 'rgba(2, 18, 9, 0.78)';
  ctx.fillRect(w - 196, 24, 170, 26);
  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('CAM-01 · MAIN OFFICE', w - 188, 41);

  // Bottom telemetry bar
  ctx.fillStyle = 'rgba(2, 18, 9, 0.78)';
  ctx.fillRect(26, h - 46, w - 52, 22);
  ctx.fillStyle = '#a7f3d0';
  ctx.font = '11px monospace';
  ctx.fillText(
    `POS [0.0, 5.5, -5.5] · PITCH -45° · DESKS 1-4 & TASK BOARD (${activeObjectsCount} TRACKED)`,
    34,
    h - 31
  );

  // Subtle horizontal CRT scanlines across the 512×288 frame
  ctx.fillStyle = 'rgba(0, 16, 6, 0.24)';
  for (let y = 0; y < h; y += 4) {
    ctx.fillRect(0, y, w, 2);
  }

  return timestamp;
}

export interface CctvPipeline {
  camera: THREE.PerspectiveCamera;
  renderTarget: THREE.WebGLRenderTarget;
  hudCanvas: HTMLCanvasElement;
  hudTexture: THREE.CanvasTexture;
  lastTimestamp: string;
  updateHud: (date?: Date, trackedCount?: number) => string;
  renderScene: (
    gl: THREE.WebGLRenderer,
    scene: THREE.Scene,
    excludeObject?: THREE.Object3D | null
  ) => void;
  dispose: () => void;
  isDisposed?: () => boolean;
}

/**
 * Builds the secondary `THREE.PerspectiveCamera` at `[0, 5.5, -5.5]` angled down 45°
 * and its `512×288` offscreen `THREE.WebGLRenderTarget` + monochrome green HUD overlay.
 */
export function createCctvPipeline(manager?: TvChannelManager): CctvPipeline {
  const { width, height } = CCTV_RESOLUTION;
  const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 45);
  camera.name = 'world-cctv-camera';
  camera.position.set(
    CCTV_CAMERA_POSITION[0],
    CCTV_CAMERA_POSITION[1],
    CCTV_CAMERA_POSITION[2]
  );
  // Look from [0, 5.5, -5.5] toward [0, 0, 0]: depression angle = atan2(5.5, 5.5) = 45°
  camera.lookAt(CCTV_CAMERA_LOOK_AT[0], CCTV_CAMERA_LOOK_AT[1], CCTV_CAMERA_LOOK_AT[2]);
  camera.updateMatrixWorld(true);
  camera.userData = {
    testId: 'world-cctv-camera',
    anchor: CCTV_CAMERA_POSITION,
    lookAt: CCTV_CAMERA_LOOK_AT,
    pitchDeg: CCTV_CAMERA_PITCH_DEG,
    resolution: [width, height]
  };

  const renderTarget = new THREE.WebGLRenderTarget(width, height, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    depthBuffer: true
  });

  const hudCanvas = document.createElement('canvas');
  hudCanvas.width = width;
  hudCanvas.height = height;
  const ctx = getSafe2dContext(hudCanvas);
  const initialTimestamp = drawCctvSurveillanceHud(ctx, new Date(), 4);

  const hudTexture = new THREE.CanvasTexture(hudCanvas);
  hudTexture.minFilter = THREE.LinearFilter;
  hudTexture.magFilter = THREE.LinearFilter;
  hudTexture.needsUpdate = true;

  if (manager) {
    manager.registerRenderTarget('cctv', renderTarget);
    manager.registerChannelTexture('cctv', renderTarget.texture);
    manager.registerDisposable('cctv-hud-texture', hudTexture);
  }

  let disposed = false;

  const pipeline: CctvPipeline = {
    camera,
    renderTarget,
    hudCanvas,
    hudTexture,
    lastTimestamp: initialTimestamp,
    updateHud(date = new Date(), trackedCount = 4): string {
      if (disposed) return pipeline.lastTimestamp;
      pipeline.lastTimestamp = drawCctvSurveillanceHud(ctx, date, trackedCount);
      hudTexture.needsUpdate = true;
      return pipeline.lastTimestamp;
    },
    renderScene(
      gl: THREE.WebGLRenderer,
      scene: THREE.Scene,
      excludeObject?: THREE.Object3D | null
    ): void {
      if (disposed) return;
      if (typeof gl.setRenderTarget !== 'function' || typeof gl.render !== 'function') {
        return;
      }
      const hidden: THREE.Object3D[] = [];
      if (excludeObject && excludeObject.visible) {
        excludeObject.visible = false;
        hidden.push(excludeObject);
      }

      // Temporarily hide room ceilings and ceiling light fixtures during the offscreen CCTV pass
      // so the elevated camera at [0, 5.5, -5.5] has an unobstructed live view of the office floor,
      // desks 1-4, creatures, and furniture.
      scene.traverse((child) => {
        if (
          child.name === 'world-room-ceiling' ||
          child.name.includes('ceiling') ||
          child.name === 'world-pendant-lights' ||
          child.name.includes('tv-breakroom') ||
          (child instanceof THREE.Mesh &&
            child.position.y >= 3.15 &&
            child.position.y <= 3.35)
        ) {
          if (child.visible) {
            child.visible = false;
            hidden.push(child);
          }
        }
      });

      const prevTarget =
        typeof gl.getRenderTarget === 'function' ? gl.getRenderTarget() : null;
      try {
        gl.setRenderTarget(renderTarget);
        gl.render(scene, camera);
      } finally {
        gl.setRenderTarget(prevTarget);
        for (let i = 0; i < hidden.length; i++) {
          hidden[i]!.visible = true;
        }
      }
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      renderTarget.dispose();
      hudTexture.dispose();
    },
    isDisposed(): boolean {
      return disposed;
    }
  };

  return pipeline;
}

export interface CctvChannelProps {
  active: boolean;
  manager?: TvChannelManager;
  screenWidth: number;
  screenHeight: number;
  trackedCount?: number;
  onPipelineReady?: (pipeline: CctvPipeline) => void;
  expanded?: boolean;
}

/**
 * Channel 1 (`cctv`): Live Three.js secondary surveillance camera mounted at `[0, 5.5, -5.5]`
 * in the Main Open Office angled down at `45°`, rendered at `512×288` into an offscreen
 * `WebGLRenderTarget` with monochrome green surveillance styling, `REC ●` timestamp HUD, and CRT scanlines.
 */
export function CctvChannel({
  active,
  manager,
  screenWidth,
  screenHeight,
  trackedCount = 4,
  onPipelineReady,
  expanded = false
}: CctvChannelProps): React.JSX.Element {
  const pipelineRef = useRef<CctvPipeline | null>(null);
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
    pipelineRef.current = createCctvPipeline(manager);
  }

  const pipeline = pipelineRef.current;
  const lastHudSecondRef = useRef<number>(-1);
  const lastRenderTimeRef = useRef<number>(0);
  const groupRef = useRef<THREE.Group>(null);
  const enlargedQuadRef = useRef<THREE.Group>(null);
  const { camera: playerCamera, scene, size } = useThree();

  const fov = (playerCamera as THREE.PerspectiveCamera).fov ?? 70;
  const vFovRad = (fov * Math.PI) / 180;
  const dist = 0.5;
  const frustumH = 2 * dist * Math.tan(vFovRad / 2);
  const aspect = size.width && size.height ? size.width / size.height : 16 / 9;
  const quadH = Math.min(frustumH * 0.7, (frustumH * aspect * 0.7) / (16 / 9));
  const quadW = quadH * (16 / 9);

  useEffect(() => {
    onPipelineReady?.(pipeline);
    return () => {
      pipeline.dispose();
    };
  }, [onPipelineReady, pipeline]);

  useFrame(({ gl }) => {
    if (!active && !expanded) return;
    const nowTime = performance.now();
    const now = new Date();
    const sec = now.getSeconds();
    if (sec !== lastHudSecondRef.current) {
      lastHudSecondRef.current = sec;
      pipeline.updateHud(now, trackedCount);
    }
    // Throttle CCTV 3D scene rendering pass to authentic ~15 FPS to eliminate GPU lag & player movement slowdown
    if (nowTime - lastRenderTimeRef.current >= CCTV_THROTTLE_INTERVAL_MS) {
      lastRenderTimeRef.current = nowTime;
      if (enlargedQuadRef.current) enlargedQuadRef.current.visible = false;
      pipeline.renderScene(gl, scene, groupRef.current);
      if (enlargedQuadRef.current) enlargedQuadRef.current.visible = true;
    }

    // Keep enlarged screen quad locked directly in front of the player's camera in world coordinates
    if (expanded && enlargedQuadRef.current) {
      enlargedQuadRef.current.position.copy(playerCamera.position);
      enlargedQuadRef.current.quaternion.copy(playerCamera.quaternion);
      enlargedQuadRef.current.translateZ(-dist);
    }
  });

  return (
    <>
      <group
        ref={groupRef}
        visible={active}
        name="world-tv-channel-cctv"
        userData={{
          testId: 'world-tv-channel-cctv',
          channelId: 'cctv',
          active,
          expanded,
          cameraAnchor: CCTV_CAMERA_POSITION,
          cameraPitchDeg: CCTV_CAMERA_PITCH_DEG,
          resolution: [CCTV_RESOLUTION.width, CCTV_RESOLUTION.height],
          timestamp: pipeline.lastTimestamp
        }}
      >
        {/* Offscreen WebGLRenderTarget feed displaying the live 3D main office */}
        <mesh
          rotation={[0, Math.PI, 0]}
          position={[0, 0, -0.001]}
          name="world-tv-cctv-feed-mesh"
        >
          <planeGeometry args={[screenWidth, screenHeight]} />
          <meshBasicMaterial
            map={pipeline.renderTarget.texture}
            color="#ffffff"
            toneMapped={false}
          />
        </mesh>
        {/* Monochrome green surveillance HUD overlay with REC timestamp & scanlines */}
        <mesh
          rotation={[0, Math.PI, 0]}
          position={[0, 0, -0.0025]}
          name="world-tv-cctv-hud-mesh"
        >
          <planeGeometry args={[screenWidth, screenHeight]} />
          <meshBasicMaterial
            map={pipeline.hudTexture}
            transparent
            opacity={0.92}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* 70% Viewport Expanded CCTV Screen Quad portaled directly to scene root and locked in front of camera */}
      {expanded &&
        createPortal(
          <group ref={enlargedQuadRef} renderOrder={999}>
            <mesh name="world-cctv-enlarged-mesh">
              <planeGeometry args={[quadW, quadH]} />
              <meshBasicMaterial
                map={pipeline.renderTarget.texture}
                color="#ffffff"
                depthTest={false}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
            <mesh position={[0, 0, 0.001]} name="world-cctv-enlarged-hud">
              <planeGeometry args={[quadW, quadH]} />
              <meshBasicMaterial
                map={pipeline.hudTexture}
                transparent
                opacity={0.92}
                depthTest={false}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
          </group>,
          scene
        )}
    </>
  );
}
