import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import { Player } from './Player.js';
import { Room } from './Room.js';
import { PALETTE, PLAYER } from './worldConfig.js';

export function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      (window as unknown as { WebGLRenderingContext?: unknown }).WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    );
  } catch {
    return false;
  }
}

class WorldErrorBoundary extends React.Component<
  { children: React.ReactNode; onError: (message: string) => void },
  { error: string | null }
> {
  state = { error: null as string | null };

  static getDerivedStateFromError(error: unknown): { error: string } {
    return { error: error instanceof Error ? error.message : String(error) };
  }

  componentDidCatch(error: unknown): void {
    this.props.onError(error instanceof Error ? error.message : String(error));
  }

  render(): React.ReactNode {
    if (this.state.error) return null;
    return this.props.children;
  }
}

export function WorldFallback({
  reason,
  onOpenDashboard
}: {
  reason: string;
  onOpenDashboard?: () => void;
}): React.JSX.Element {
  return (
    <div className="world-fallback" role="alert" data-testid="world-fallback">
      <h2>3D office unavailable</h2>
      <p>{reason}</p>
      <p>The 2D dashboard still has every essential action.</p>
      {onOpenDashboard && (
        <button type="button" className="game-btn game-btn-primary" onClick={onOpenDashboard}>
          Open 2D Dashboard
        </button>
      )}
    </div>
  );
}

export interface OfficeWorldProps {
  /** True while any overlay/modal is open: releases pointer lock and stops movement. */
  overlayOpen?: boolean;
  onOpenDashboard?: () => void;
}

export function OfficeWorld({ overlayOpen = false, onOpenDashboard }: OfficeWorldProps): React.JSX.Element {
  const [webgl] = useState(() => isWebGLAvailable());
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [debug, setDebug] = useState(false);
  const [sensitivity, setSensitivity] = useState<number>(PLAYER.defaultSensitivity);
  const handleLock = useCallback((v: boolean) => setLocked(v), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.code === 'F3') {
        e.preventDefault();
        setDebug((d) => !d);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  if (!webgl) {
    return <WorldFallback reason="WebGL is not available in this browser." onOpenDashboard={onOpenDashboard} />;
  }
  if (error) {
    return <WorldFallback reason={`The 3D scene failed to start: ${error}`} onOpenDashboard={onOpenDashboard} />;
  }

  return (
    <div className="world-root" data-testid="office-world">
      <WorldErrorBoundary onError={setError}>
        <Canvas
          shadows="soft"
          camera={{ fov: 70, near: 0.05, far: 100, position: [PLAYER.spawn[0], PLAYER.eyeHeight, PLAYER.spawn[2]] }}
          dpr={[1, 2]}
          onCreated={({ gl }) => {
            gl.domElement.addEventListener('webglcontextlost', (e) => {
              e.preventDefault();
              setError('The WebGL context was lost.');
            });
          }}
        >
          <color attach="background" args={[PALETTE.sky]} />
          <Suspense fallback={null}>
            <Physics gravity={[0, -12, 0]} debug={debug} timeStep="vary">
              <Room />
              <Player sensitivity={sensitivity} overlayOpen={overlayOpen} onLockChange={handleLock} />
            </Physics>
          </Suspense>
        </Canvas>
      </WorldErrorBoundary>

      <div className="world-hud" data-testid="world-hud">
        <div className="world-crosshair" aria-hidden="true" />
        {!locked && !overlayOpen && (
          <div className="world-click-prompt" data-testid="world-click-prompt">
            Click to look around · WASD to walk · Esc to release the mouse
          </div>
        )}
        <div className="world-hud-controls">
          <label>
            Sensitivity
            <input
              type="range"
              min={0.0008}
              max={0.006}
              step={0.0002}
              value={sensitivity}
              onChange={(e) => setSensitivity(Number(e.target.value))}
              aria-label="Mouse sensitivity"
            />
          </label>
          <button
            type="button"
            className="game-btn game-btn-xs game-btn-secondary"
            aria-pressed={debug}
            onClick={() => setDebug((d) => !d)}
            data-testid="world-debug-toggle"
          >
            Colliders (F3)
          </button>
        </div>
      </div>
    </div>
  );
}

export default OfficeWorld;
