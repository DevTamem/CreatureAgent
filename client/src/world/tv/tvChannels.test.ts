// @vitest-environment jsdom
import React, { Suspense } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { createRoot, extend, act, advance } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import * as THREE from 'three';
import type { Agent, SystemMetrics, Task } from '@creature/shared';
import {
  STATIC_TRANSITION_DURATION_MS,
  TV_CHANNELS,
  TvChannelManager,
  createStaticBurstShaderMaterial,
  createStaticNoiseTexture,
  cycleChannel,
  getTvChannelById,
  getTvChannelSpec
} from './TvChannelManager.js';
import {
  CCTV_CAMERA_LOOK_AT,
  CCTV_CAMERA_PITCH_DEG,
  CCTV_CAMERA_POSITION,
  CCTV_RESOLUTION,
  CCTV_THROTTLE_INTERVAL_MS,
  DESKTOP_CCTV_CAMERAS,
  DesktopCctvCapture,
  createCctvPipeline,
  formatCctvTimestamp,
  getDesktopCctvCamera
} from './CctvChannel.js';
import { ROOMS } from '../worldConfig.js';
import {
  NEWS_CANVAS_RESOLUTION,
  buildParodyNewsHeadlines,
  createNewsTickerPipeline
} from './NewsTickerChannel.js';
import {
  MEDIA_STREAM_RESOLUTION,
  createMediaStreamPipeline,
  sampleLofiPalette
} from './MediaStreamChannel.js';
import { BreakroomTvModel } from '../BreakroomProps.js';

extend(THREE as unknown as Parameters<typeof extend>[0]);

function makeMockRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
  let currentTarget: THREE.WebGLRenderTarget | null = null;
  return {
    domElement: canvas,
    shadowMap: { enabled: false, type: THREE.PCFSoftShadowMap },
    setSize: () => {},
    setPixelRatio: () => {},
    getDrawingBufferSize: (target: { set: (x: number, y: number) => unknown }) => target.set(800, 600),
    setClearAlpha: () => {},
    getRenderTarget: () => currentTarget,
    setRenderTarget: (target: THREE.WebGLRenderTarget | null) => {
      currentTarget = target;
    },
    render: () => {},
    dispose: () => {},
    xr: {
      enabled: false,
      isPresenting: false,
      addEventListener: () => {},
      removeEventListener: () => {}
    }
  } as unknown as THREE.WebGLRenderer;
}

const NOW = '2026-11-19T17:58:12.000Z';

function makeAgent(id: string, name: string, status: Agent['status']): Agent {
  return {
    id,
    name,
    role: 'Engineer',
    speciesId: 'species-capybara',
    appearanceId: 'default',
    deskId: 'desk-1',
    profileId: 'mock',
    workspace: './workspaces/default',
    repositoryId: null,
    version: 1,
    status,
    processStatus: status === 'running' ? 'running' : 'stopped',
    currentTaskId: null,
    currentSessionId: null,
    startedAt: null,
    stoppedAt: null,
    exitCode: null,
    terminationSignal: null,
    waitingReason: null,
    lastError: null,
    createdAt: NOW,
    updatedAt: NOW,
    archivedAt: null
  };
}

function makeTask(id: string, title: string, status: Task['status']): Task {
  return {
    id,
    title,
    description: 'Phase 19.2 verification task',
    status,
    assignedAgentId: 'a1',
    repositoryId: null,
    promptSnapshot: null,
    previewConfirmedAt: NOW,
    startedAt: NOW,
    completedAt: status === 'completed' ? NOW : null,
    resultMetadata: null,
    createdAt: NOW,
    updatedAt: NOW
  };
}

describe('Phase 19.2 — Multi-Channel Rendering Engine (CCTV, Parody News, Lo-Fi Media)', () => {
  it('cycles channel transition state machine wrapping 0 ➔ 1 ➔ 2 ➔ 3 ➔ 0 ([CCTV Feed] ➔ [Office News] ➔ [Lo-Fi Media] ➔ [Standby / Off] ➔ [CCTV Feed])', () => {
    expect(TV_CHANNELS.map((c) => c.label)).toEqual([
      'CCTV Feed',
      'Office News',
      'Lo-Fi Media',
      'Standby / Off'
    ]);
    expect(cycleChannel(0)).toBe(1);
    expect(cycleChannel(1)).toBe(2);
    expect(cycleChannel(2)).toBe(3);
    expect(cycleChannel(3)).toBe(0);

    const manager = new TvChannelManager(0);
    expect(manager.getChannelIndex()).toBe(0);
    expect(manager.getChannel().id).toBe('cctv');
    expect(manager.isPoweredOn()).toBe(true);

    // 0 -> 1 (Office News) with 150ms static burst
    expect(manager.cycleChannel(1000)).toBe(1);
    expect(manager.getChannel().id).toBe('news');
    expect(manager.isStaticActive(1000)).toBe(true);
    expect(manager.isStaticActive(1000 + STATIC_TRANSITION_DURATION_MS - 1)).toBe(true);
    expect(manager.isStaticActive(1000 + STATIC_TRANSITION_DURATION_MS)).toBe(false);

    // 1 -> 2 (Lo-Fi Media)
    expect(manager.cycleChannel(2000)).toBe(2);
    expect(manager.getChannel().id).toBe('lofi');
    expect(manager.isPoweredOn()).toBe(true);

    // 2 -> 3 (Standby / Off)
    expect(manager.cycleChannel(3000)).toBe(3);
    expect(manager.getChannel().id).toBe('off');
    expect(manager.isPoweredOn()).toBe(false);
    expect(manager.getActiveTexture(3050)).toBeNull();

    // 3 -> 0 (CCTV Feed)
    expect(manager.cycleChannel(4000)).toBe(0);
    expect(manager.getChannel().id).toBe('cctv');
    expect(manager.isPoweredOn()).toBe(true);

    expect(getTvChannelSpec(2).id).toBe('lofi');
    expect(getTvChannelById('news').index).toBe(1);
    manager.dispose();
  });

  it('configures Channel 1 (Live CCTV Surveillance Feed) camera at [0, 5.5, -5.5] angled down at 45° into a 512×288 WebGLRenderTarget', () => {
    const manager = new TvChannelManager(0);
    const cctv = createCctvPipeline(manager);

    expect(CCTV_CAMERA_POSITION).toEqual([0, 5.5, -5.5]);
    expect(CCTV_CAMERA_LOOK_AT).toEqual([0, 0, 0]);
    expect(CCTV_CAMERA_PITCH_DEG).toBe(45);
    expect(CCTV_RESOLUTION).toEqual({ width: 512, height: 288 });

    expect(cctv.camera.position.toArray()).toEqual([0, 5.5, -5.5]);
    expect(cctv.renderTarget.width).toBe(512);
    expect(cctv.renderTarget.height).toBe(288);

    // Verify 45° downward pitch looking south (+Z) across the Main Open Office
    const forward = new THREE.Vector3();
    cctv.camera.getWorldDirection(forward);
    const depressionAngleRad = Math.atan2(-forward.y, forward.z);
    expect(depressionAngleRad).toBeCloseTo(Math.PI / 4, 4);

    // Verify retro digital timestamp HUD format
    const fixedDate = new Date(2026, 10, 19, 17, 58, 12);
    const ts = cctv.updateHud(fixedDate, 6);
    expect(ts).toBe('REC ● 2026-11-19 17:58:12');
    expect(formatCctvTimestamp(fixedDate)).toBe('REC ● 2026-11-19 17:58:12');

    // Verify offscreen scene rendering restores the previous render target
    const canvas = document.createElement('canvas');
    const mockGl = makeMockRenderer(canvas);
    const setTargetSpy = vi.spyOn(mockGl, 'setRenderTarget');
    const dummyScene = new THREE.Scene();
    const tvDummy = new THREE.Group();
    cctv.renderScene(mockGl, dummyScene, tvDummy);
    expect(setTargetSpy).toHaveBeenCalledWith(cctv.renderTarget);
    expect(setTargetSpy).toHaveBeenLastCalledWith(null);
    expect(tvDummy.visible).toBe(true);

    manager.dispose();
  });

  it('renders Channel 2 (AI Office Parody News Network) 2D canvas ticker with live backend snapshot headlines', () => {
    const manager = new TvChannelManager(1);
    const metrics: SystemMetrics = {
      cpuPercent: 18.2,
      memoryRssMb: 148,
      dbSizeBytes: 142 * 1024,
      activeSubagents: 1,
      uptimeSeconds: 600,
      status: 'optimal',
      tableCounts: { agents: 1, tasks: 1, attempts: 1, desks: 4, repositories: 0 }
    };

    const defaultHeadlines = buildParodyNewsHeadlines({
      systemMetrics: metrics,
      weather: 'rainy'
    });
    expect(defaultHeadlines).toContain(
      'BREAKING: Capybara Agent completed task prompt in record time.'
    );
    expect(defaultHeadlines).toContain(
      'DATABASE WATCH: SQLite file size currently holding at 142 KB.'
    );
    expect(defaultHeadlines).toContain(
      'WEATHER RADAR: Rainfall detected outside North Windows.'
    );

    const news = createNewsTickerPipeline(manager, {
      agents: [makeAgent('a1', 'Capybara Agent', 'idle')],
      tasks: [makeTask('t1', 'prompt', 'completed')],
      systemMetrics: metrics,
      weather: 'rainy'
    });

    expect(news.canvas.width).toBe(NEWS_CANVAS_RESOLUTION.width);
    expect(news.canvas.height).toBe(NEWS_CANVAS_RESOLUTION.height);
    expect(news.lastTickerText).toContain('Capybara Agent completed task');
    expect(news.lastTickerText).toContain('SQLite file size currently holding at 142 KB');
    expect(news.lastTickerText).toContain('Rainfall detected outside North Windows');

    manager.dispose();
  });

  it('renders Channel 3 (Lo-Fi Chill / Cartoon Media Stream) procedural synthwave visualizer texture', () => {
    const manager = new TvChannelManager(2);
    const media = createMediaStreamPipeline(manager);

    expect(media.canvas.width).toBe(MEDIA_STREAM_RESOLUTION.width);
    expect(media.canvas.height).toBe(MEDIA_STREAM_RESOLUTION.height);
    const p0 = sampleLofiPalette(0);
    const p1 = media.updateFrame(5);
    expect(p1).not.toEqual(p0);
    expect(manager.getChannelTexture('lofi')).toBe(media.texture);

    manager.dispose();
  });

  it('cleanly disposes WebGLRenderTarget, CanvasTextures, and static resources on unmount without memory leaks', async () => {
    const manager = new TvChannelManager(0);
    const cctv = createCctvPipeline(manager);
    const news = createNewsTickerPipeline(manager);
    const lofi = createMediaStreamPipeline(manager);
    const staticTex = manager.getStaticNoiseTexture();
    const staticShader = manager.getStaticShaderMaterial();

    const rtDisposeSpy = vi.spyOn(cctv.renderTarget, 'dispose');
    const cctvHudDisposeSpy = vi.spyOn(cctv.hudTexture, 'dispose');
    const newsDisposeSpy = vi.spyOn(news.texture, 'dispose');
    const lofiDisposeSpy = vi.spyOn(lofi.texture, 'dispose');
    const staticTexDisposeSpy = vi.spyOn(staticTex, 'dispose');
    const staticShaderDisposeSpy = vi.spyOn(staticShader, 'dispose');

    // Also test standalone static helpers
    const standaloneTex = createStaticNoiseTexture(64, 36, 42);
    const standaloneMat = createStaticBurstShaderMaterial();
    expect(standaloneTex.image.width).toBe(64);
    expect(standaloneMat.uniforms.uIntensity?.value).toBe(1.0);
    standaloneTex.dispose();
    standaloneMat.dispose();

    // Mount BreakroomTvModel across all channels and static transition, then unmount
    const canvas = document.createElement('canvas');
    const root = createRoot(canvas);
    const scene = new THREE.Scene();

    await root.configure({
      gl: makeMockRenderer(canvas),
      scene,
      size: { width: 800, height: 600, top: 0, left: 0 },
      frameloop: 'never'
    });

    const renderTvChannel = async (channelIndex: number, isStatic = false) => {
      await act(async () => {
        root.render(
          React.createElement(
            Suspense,
            { fallback: null },
            React.createElement(
              Physics,
              {
                gravity: [0, -12, 0],
                debug: false,
                timeStep: 'vary',
                children: React.createElement(BreakroomTvModel, {
                  channelIndex,
                  isStatic,
                  manager
                })
              }
            )
          )
        );
      });
    };

    // Channel 0: CCTV Feed
    await renderTvChannel(0, false);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 150));
    });
    await act(async () => {
      advance(performance.now());
    });

    const screenMesh = scene.getObjectByName('world-tv-screen') as THREE.Mesh;
    expect(screenMesh).toBeDefined();
    expect(screenMesh.userData).toMatchObject({
      channelIndex: 0,
      channelId: 'cctv',
      channelLabel: 'CCTV Feed',
      poweredOn: true,
      isStatic: false,
      hasTexture: true
    });
    expect(scene.getObjectByName('world-tv-channel-cctv')?.visible).toBe(true);

    // 150ms static burst during channel switch
    await renderTvChannel(1, true);
    await act(async () => {
      advance(performance.now() + 16);
    });
    expect(scene.getObjectByName('world-tv-static-burst')).toBeDefined();
    expect(scene.getObjectByName('world-tv-screen')?.userData.isStatic).toBe(true);

    // Channel 1: Office News
    await renderTvChannel(1, false);
    await act(async () => {
      advance(performance.now() + 160);
    });
    expect(scene.getObjectByName('world-tv-channel-news')?.visible).toBe(true);
    expect(scene.getObjectByName('world-tv-screen')?.userData).toMatchObject({
      channelIndex: 1,
      channelId: 'news',
      channelLabel: 'Office News',
      poweredOn: true,
      hasTexture: true
    });

    // Channel 2: Lo-Fi Media
    await renderTvChannel(2, false);
    await act(async () => {
      advance(performance.now() + 200);
    });
    expect(scene.getObjectByName('world-tv-channel-lofi')?.visible).toBe(true);
    expect(scene.getObjectByName('world-tv-screen')?.userData).toMatchObject({
      channelIndex: 2,
      channelId: 'lofi',
      channelLabel: 'Lo-Fi Media',
      poweredOn: true,
      hasTexture: true
    });

    // Channel 3: Standby / Off
    await renderTvChannel(3, false);
    await act(async () => {
      advance(performance.now() + 240);
    });
    expect(scene.getObjectByName('world-tv-screen')?.userData).toMatchObject({
      channelIndex: 3,
      channelId: 'off',
      channelLabel: 'Standby / Off',
      poweredOn: false,
      hasTexture: false
    });

    // Unmount and dispose manager: verify all WebGLRenderTargets and textures are disposed
    root.unmount();
    manager.dispose();

    expect(manager.isDisposed()).toBe(true);
    expect(rtDisposeSpy).toHaveBeenCalled();
    expect(cctvHudDisposeSpy).toHaveBeenCalled();
    expect(newsDisposeSpy).toHaveBeenCalled();
    expect(lofiDisposeSpy).toHaveBeenCalled();
    expect(staticTexDisposeSpy).toHaveBeenCalled();
    expect(staticShaderDisposeSpy).toHaveBeenCalled();
  });

  it('supports CCTV authentic ~15 FPS render throttling and Hold E 70% enlarged camera view', async () => {
    expect(CCTV_THROTTLE_INTERVAL_MS).toBe(66);

    const manager = new TvChannelManager(0);
    const canvas = document.createElement('canvas');
    const root = createRoot(canvas);
    const scene = new THREE.Scene();

    await root.configure({
      gl: makeMockRenderer(canvas),
      scene,
      size: { width: 800, height: 600, top: 0, left: 0 },
      frameloop: 'never'
    });

    await act(async () => {
      root.render(
        React.createElement(
          Suspense,
          { fallback: null },
          React.createElement(
            Physics,
            {
              gravity: [0, -12, 0],
              debug: false,
              timeStep: 'vary',
              children: React.createElement(BreakroomTvModel, {
                channelIndex: 0,
                manager,
                tvCctvExpanded: true
              })
            }
          )
        )
      );
    });

    await act(async () => {
      advance(performance.now() + 100);
    });

    // Verify enlarged 70% view screen meshes exist when tvCctvExpanded is true
    const enlargedMesh = scene.getObjectByName('world-cctv-enlarged-mesh') as THREE.Mesh;
    const enlargedHud = scene.getObjectByName('world-cctv-enlarged-hud') as THREE.Mesh;
    expect(enlargedMesh).toBeDefined();
    expect(enlargedHud).toBeDefined();

    root.unmount();
    manager.dispose();
  });

  it('positions all 5 Desktop CCTV room cameras inside their room bounds and captures live frames to a DOM canvas', async () => {
    const roomIdByCam: Record<string, string> = {
      'cam-main': 'main',
      'cam-conf': 'conference',
      'cam-workshop': 'workshop',
      'cam-break': 'breakroom',
      'cam-patio': 'patio'
    };

    const pipeline = createCctvPipeline();
    for (const cam of DESKTOP_CCTV_CAMERAS) {
      const room = ROOMS.find((r) => r.id === roomIdByCam[cam.id]);
      expect(room).toBeDefined();
      const [cx, , cz] = room!.center;
      const [W, D] = room!.size;
      // Camera X/Z must stay strictly inside its room footprint so walls never block the feed
      expect(cam.position[0]).toBeGreaterThanOrEqual(cx - W / 2);
      expect(cam.position[0]).toBeLessThanOrEqual(cx + W / 2);
      expect(cam.position[2]).toBeGreaterThanOrEqual(cz - D / 2);
      expect(cam.position[2]).toBeLessThanOrEqual(cz + D / 2);

      pipeline.setCameraView(cam);
      expect(pipeline.camera.position.toArray()).toEqual([...cam.position]);
      expect(pipeline.camera.fov).toBe(cam.fov);
      expect(getDesktopCctvCamera(cam.id).id).toBe(cam.id);
    }
    pipeline.dispose();

    // Verify DesktopCctvCapture renders to the target DOM canvas when active and skips when inactive
    const webglCanvas = document.createElement('canvas');
    const mockGl = makeMockRenderer(webglCanvas);
    const readPixelsSpy = vi.fn();
    (mockGl as unknown as { readRenderTargetPixels: typeof readPixelsSpy }).readRenderTargetPixels =
      readPixelsSpy;
    const renderSpy = vi.spyOn(mockGl, 'render');

    const targetCanvas = document.createElement('canvas');
    const targetCanvasRef = { current: targetCanvas };
    const root = createRoot(webglCanvas);
    const scene = new THREE.Scene();

    await root.configure({
      gl: mockGl,
      scene,
      size: { width: 800, height: 600, top: 0, left: 0 },
      frameloop: 'never'
    });

    const getCctvRenderCalls = () =>
      renderSpy.mock.calls.filter(([, cam]) => cam.name === 'world-cctv-camera');

    await act(async () => {
      root.render(
        React.createElement(DesktopCctvCapture, {
          active: false,
          cameraId: 'cam-conf',
          targetCanvasRef
        })
      );
    });
    await act(async () => {
      advance(performance.now() + 100);
    });
    expect(getCctvRenderCalls()).toHaveLength(0);

    // Activate and switch rooms: should render immediately on the next frame
    await act(async () => {
      root.render(
        React.createElement(DesktopCctvCapture, {
          active: true,
          cameraId: 'cam-workshop',
          targetCanvasRef,
          trackedCount: 5
        })
      );
    });
    await act(async () => {
      advance(performance.now() + 100);
    });
    expect(getCctvRenderCalls()).toHaveLength(1);
    expect(targetCanvas.width).toBe(CCTV_RESOLUTION.width);
    expect(targetCanvas.height).toBe(CCTV_RESOLUTION.height);

    // Switching to another room forces an immediate capture on the next frame
    await act(async () => {
      root.render(
        React.createElement(DesktopCctvCapture, {
          active: true,
          cameraId: 'cam-patio',
          targetCanvasRef,
          trackedCount: 5
        })
      );
    });
    await act(async () => {
      advance(performance.now() + 10);
    });
    expect(getCctvRenderCalls()).toHaveLength(2);

    root.unmount();
  });
});
