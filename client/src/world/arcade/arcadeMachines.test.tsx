// @vitest-environment jsdom
import React, { Suspense } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { createRoot, extend, act, advance } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import * as THREE from 'three';
import {
  BREAKROOM_ARCADE_MACHINES,
  ROOMS,
  pointInsideFurniture
} from '../worldConfig.js';
import { buildInteractables, resolveInteraction, interactionPrompt } from '../interaction.js';
import { BreakroomProps } from '../BreakroomProps.js';
import { ToonGradientProvider } from '../toon/toonStyle.js';
import { makeMockRenderer } from '../cat/catTestUtils.js';
import { ArcadeOverlay } from './ArcadeOverlay.js';

extend(THREE as unknown as Parameters<typeof extend>[0]);

afterEach(() => {
  cleanup();
});

describe('Breakroom Arcade Machines', () => {
  it('places 2 arcade machines on the Breakroom East wall (left when entering) and registers furniture bounds', () => {
    expect(BREAKROOM_ARCADE_MACHINES).toHaveLength(2);
    const breakroom = ROOMS.find((r) => r.id === 'breakroom')!;
    const minX = breakroom.center[0] - breakroom.size[0] / 2;
    const maxX = breakroom.center[0] + breakroom.size[0] / 2;
    const minZ = breakroom.center[2] - breakroom.size[2] / 2;
    const maxZ = breakroom.center[2] + breakroom.size[2] / 2;

    for (const machine of BREAKROOM_ARCADE_MACHINES) {
      const [x, , z] = machine.position;
      expect(x).toBeGreaterThan(minX);
      expect(x).toBeLessThan(maxX);
      expect(z).toBeGreaterThan(minZ);
      expect(z).toBeLessThan(maxZ);
      expect(machine.rotationY).toBeCloseTo(-Math.PI / 2, 5);
      expect(pointInsideFurniture(x, z)).toBe(true);
    }
  });

  it('registers both arcade machines as interactables resolving to arcade_game', () => {
    const interactables = buildInteractables(new Map());
    for (const machine of BREAKROOM_ARCADE_MACHINES) {
      const target = interactables.find((it) => it.id === machine.id);
      expect(target).toBeDefined();
      expect(target!.type).toBe('breakroom-arcade');
      expect(interactionPrompt(target!)).toBe('Play Arcade Machine');
      expect(resolveInteraction(target!).kind).toBe('arcade_game');
    }
  });

  it('mounts both toon-shaded arcade cabinets inside BreakroomProps without errors', async () => {
    const canvas = document.createElement('canvas');
    const root = createRoot(canvas);
    const scene = new THREE.Scene();

    await root.configure({
      gl: makeMockRenderer(canvas),
      scene,
      size: { width: 800, height: 600, top: 0, left: 0 },
      frameloop: 'never'
    });

    const errors: unknown[] = [];
    class ErrorCatcher extends React.Component<{ children: React.ReactNode }> {
      componentDidCatch(err: unknown): void {
        errors.push(err);
      }
      render(): React.ReactNode {
        return this.props.children;
      }
    }

    await act(async () => {
      root.render(
        <ErrorCatcher>
          <ToonGradientProvider>
            <Suspense fallback={null}>
              <Physics gravity={[0, -12, 0]}>
                <BreakroomProps />
              </Physics>
            </Suspense>
          </ToonGradientProvider>
        </ErrorCatcher>
      );
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 250));
    });
    await act(async () => {
      advance(1000);
    });

    expect(errors).toEqual([]);
    for (const machine of BREAKROOM_ARCADE_MACHINES) {
      const obj = scene.getObjectByName(machine.id);
      expect(obj, machine.id).toBeDefined();
      let toonCount = 0;
      obj!.traverse((child) => {
        if ((child as THREE.Mesh).isMesh && (child as THREE.Mesh).material instanceof THREE.MeshToonMaterial) {
          toonCount += 1;
        }
      });
      expect(toonCount).toBeGreaterThan(0);
    }

    await act(async () => {
      root.unmount();
    });
  });
});

describe('ArcadeOverlay', () => {
  it('renders Neon Snake and Pixel Breaker modals and closes on Escape or button click', () => {
    const onClose = vi.fn();
    const { rerender } = render(<ArcadeOverlay game="snake" onClose={onClose} />);
    expect(screen.getByTestId('arcade-overlay')).toBeTruthy();
    expect(screen.getByTestId('arcade-snake-canvas')).toBeTruthy();

    fireEvent.keyDown(window, { code: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(<ArcadeOverlay game="breakout" onClose={onClose} />);
    expect(screen.getByTestId('arcade-breakout-canvas')).toBeTruthy();
    fireEvent.click(screen.getByTestId('arcade-close-btn'));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
