import React, { Suspense } from 'react';
import { act, advance, createRoot, extend } from '@react-three/fiber';
import * as THREE from 'three';

extend(THREE as unknown as Parameters<typeof extend>[0]);

export function makeMockRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
  return {
    domElement: canvas,
    shadowMap: { enabled: false, type: THREE.PCFSoftShadowMap },
    setSize: () => {},
    setPixelRatio: () => {},
    getPixelRatio: () => 1,
    getDrawingBufferSize: (target: THREE.Vector2) => target.set(800, 600),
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

class ErrorCatcher extends React.Component<{
  children: React.ReactNode;
  errors: unknown[];
}> {
  componentDidCatch(err: unknown): void {
    this.props.errors.push(err);
  }
  render(): React.ReactNode {
    return this.props.children;
  }
}

export interface MountedScene {
  scene: THREE.Scene;
  errors: unknown[];
  render: (node: React.ReactNode) => Promise<void>;
  /** Advances `frames` render frames of `dtMs` each (deterministic timestamps). */
  frames: (frames: number, dtMs?: number) => Promise<void>;
  unmount: () => Promise<void>;
}

export async function mountScene(node: React.ReactNode): Promise<MountedScene> {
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
  let clock = 1000;

  const render = async (next: React.ReactNode): Promise<void> => {
    await act(async () => {
      root.render(
        <ErrorCatcher errors={errors}>
          <Suspense fallback={null}>{next}</Suspense>
        </ErrorCatcher>
      );
    });
  };
  await render(node);

  return {
    scene,
    errors,
    render,
    frames: async (frames, dtMs = 33) => {
      for (let i = 0; i < frames; i += 1) {
        clock += dtMs;
        await act(async () => {
          advance(clock);
        });
      }
    },
    unmount: async () => {
      await act(async () => {
        root.unmount();
      });
    }
  };
}
