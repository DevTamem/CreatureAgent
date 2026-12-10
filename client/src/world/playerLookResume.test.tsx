// @vitest-environment jsdom
import React, { Suspense } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { createRoot, extend, act, advance, useThree } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import * as THREE from 'three';
import { Player } from './Player.js';

extend(THREE as unknown as Parameters<typeof extend>[0]);

function CameraCapture({ onCamera }: { onCamera: (cam: THREE.Camera) => void }): null {
  const camera = useThree((s) => s.camera);
  onCamera(camera);
  return null;
}

function makeMockRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
  return {
    domElement: canvas,
    shadowMap: { enabled: false, type: THREE.PCFSoftShadowMap },
    setSize: () => {},
    setPixelRatio: () => {},
    getDrawingBufferSize: (target: { set: (x: number, y: number) => unknown }) => target.set(800, 600),
    setClearAlpha: () => {},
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

describe('Player soft-look resume after closing overlays with Escape', () => {
  it('immediately resumes mouse look without clicking when overlay closes and pointer lock is refused', async () => {
    const canvas = document.createElement('canvas');
    const requestPointerLock = vi.fn(() => Promise.reject(new DOMException('User gesture required', 'NotAllowedError')));
    (canvas as unknown as { requestPointerLock: typeof requestPointerLock }).requestPointerLock =
      requestPointerLock;

    const root = createRoot(canvas);
    const scene = new THREE.Scene();
    let activeCamera: THREE.Camera | null = null;
    const onLockChange = vi.fn();

    await root.configure({
      gl: makeMockRenderer(canvas),
      scene,
      size: { width: 800, height: 600, top: 0, left: 0 },
      frameloop: 'never'
    });

    const renderPlayer = async (overlayOpen: boolean) => {
      await act(async () => {
        root.render(
          <Suspense fallback={null}>
            <CameraCapture onCamera={(cam) => { activeCamera = cam; }} />
            <Physics gravity={[0, 0, 0]} debug={false} timeStep="vary">
              <Player
                sensitivity={0.004}
                overlayOpen={overlayOpen}
                onLockChange={onLockChange}
              />
            </Physics>
          </Suspense>
        );
      });
    };

    // Open overlay (e.g. Personal OS)
    await renderPlayer(true);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 250));
    });
    await act(async () => {
      advance(performance.now());
    });

    expect(activeCamera).not.toBeNull();
    const initialQuat = activeCamera!.quaternion.clone();
    onLockChange.mockClear();
    requestPointerLock.mockClear();

    // Close overlay (e.g. pressing Escape): browser refuses Pointer Lock
    await renderPlayer(false);
    document.dispatchEvent(new Event('pointerlockerror'));

    // Should report active control immediately without reverting to unlocked
    expect(onLockChange).toHaveBeenCalledWith(true);
    expect(onLockChange).not.toHaveBeenCalledWith(false);

    // Moving the mouse immediately rotates the camera without needing a click
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 200, clientY: 200 }));
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 320, clientY: 180 }));
    await act(async () => {
      advance(performance.now() + 16);
    });
    expect(activeCamera!.quaternion.angleTo(initialQuat)).toBeGreaterThan(0.1);

    // Next valid movement key silently retries native Pointer Lock upgrade
    requestPointerLock.mockClear();
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w' }));
    expect(requestPointerLock).toHaveBeenCalledTimes(1);

    // Re-opening an overlay cleanly disengages soft-look
    onLockChange.mockClear();
    await renderPlayer(true);
    expect(onLockChange).toHaveBeenCalledWith(false);

    root.unmount();
  });
});
