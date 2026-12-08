import React, { Suspense, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import type { CreatureVariantId, CreatureWearables } from '@creature/shared';
import {
  getCreaturePostureSpec,
  getCreatureSpeciesVisualSpec,
  resolveCreatureWearables
} from '../../world/workstationBinding.js';
import { CreatureModel } from '../../world/CreatureModel.js';
import { ToonGradientProvider, ToonMaterial } from '../../world/toon/toonStyle.js';

export interface AvatarPreviewTurntableProps {
  speciesId?: string;
  appearanceId?: string;
  variant?: CreatureVariantId;
  wearables?: Partial<CreatureWearables> | null;
  className?: string;
  autoRotate?: boolean;
}

function checkWebGL(): boolean {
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

class TurntableErrorBoundary extends React.Component<
  { children: React.ReactNode; fallback?: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback ?? null;
    }
    return this.props.children;
  }
}

export function AvatarPreviewTurntable({
  speciesId = 'species-fox',
  appearanceId = 'appearance-amber',
  variant,
  wearables,
  className = '',
  autoRotate = false
}: AvatarPreviewTurntableProps): React.JSX.Element {
  const [rotationDeg, setRotationDeg] = useState(0);
  const [isAutoSpinning, setIsAutoSpinning] = useState(autoRotate);
  const draggingRef = useRef(false);
  const lastXRef = useRef(0);

  const resolvedWearables = useMemo(
    () => resolveCreatureWearables(wearables),
    [wearables]
  );
  const speciesVisuals = useMemo(
    () => getCreatureSpeciesVisualSpec(speciesId, appearanceId),
    [speciesId, appearanceId]
  );
  const posture = useMemo(() => getCreaturePostureSpec('idle'), []);

  const handlePointerDown = (e: React.PointerEvent) => {
    draggingRef.current = true;
    lastXRef.current = e.clientX;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingRef.current) return;
    const dx = e.clientX - lastXRef.current;
    lastXRef.current = e.clientX;
    setRotationDeg((prev) => (prev + dx * 1.5 + 360) % 360);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    draggingRef.current = false;
    (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
  };

  const handleRotateStep = (deltaDeg: number) => {
    setRotationDeg((prev) => (prev + deltaDeg + 360) % 360);
  };

  const webglAvailable = useMemo(() => checkWebGL(), []);
  const rotationRad = (rotationDeg * Math.PI) / 180;

  return (
    <div
      className={`avatar-turntable-container ${className}`}
      data-testid="avatar-preview-turntable"
    >
      <div
        className="avatar-turntable-viewport"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        title="Drag horizontally to spin 360°"
        data-testid="turntable-drag-surface"
      >
        {webglAvailable ? (
          <TurntableErrorBoundary
            fallback={
              <div className="turntable-fallback" data-testid="turntable-fallback">
                <span>🎨 3D Avatar Preview</span>
              </div>
            }
          >
            <Canvas
              camera={{ position: [0, 0.15, 2.4], fov: 38 }}
              gl={{ antialias: true, alpha: true }}
              style={{ width: '100%', height: '100%' }}
            >
              <Suspense fallback={null}>
                <ToonGradientProvider>
                <ambientLight intensity={0.9} />
                <directionalLight position={[2, 3, 2]} intensity={1.2} />
                <directionalLight position={[-2, 1, -1]} intensity={0.4} />

                {/* Pedestal / Contact Disc */}
                <mesh position={[0, -0.46, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                  <circleGeometry args={[0.55, 32]} />
                  <ToonMaterial  color="#e2e8f0" outline={false} />
                </mesh>

                <group rotation={[0, rotationRad, 0]}>
                  <CreatureModel
                    agentId="preview"
                    seatPosition={[0, -0.90, 0]}
                    rotationRad={0}
                    speciesVisuals={speciesVisuals}
                    variant={variant}
                    posture={posture}
                    wearables={resolvedWearables}
                  />
                </group>
                </ToonGradientProvider>
              </Suspense>
            </Canvas>
          </TurntableErrorBoundary>
        ) : (
          <div className="turntable-fallback" data-testid="turntable-fallback">
            <div className="turntable-fallback-avatar">
              <span style={{ fontSize: '48px' }}>🦊</span>
              <p className="text-xs">
                {speciesVisuals.speciesName} ({speciesVisuals.primaryColor})
              </p>
              <div className="turntable-fallback-wearables">
                {resolvedWearables.headwear !== 'none' && (
                  <span className="game-pill game-pill-xs">
                    Hat: {resolvedWearables.headwear}
                  </span>
                )}
                {resolvedWearables.eyewear !== 'none' && (
                  <span className="game-pill game-pill-xs">
                    Eyes: {resolvedWearables.eyewear}
                  </span>
                )}
                {resolvedWearables.neckwear !== 'none' && (
                  <span className="game-pill game-pill-xs">
                    Neck: {resolvedWearables.neckwear}
                  </span>
                )}
                {resolvedWearables.handheld !== 'none' && (
                  <span className="game-pill game-pill-xs">
                    Hand: {resolvedWearables.handheld}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Interactive Controls Toolbar */}
      <div className="turntable-controls" data-testid="turntable-controls">
        <button
          type="button"
          className="game-btn game-btn-xs game-btn-secondary"
          onClick={() => handleRotateStep(-45)}
          title="Rotate Left 45°"
          data-testid="turntable-rotate-left"
        >
          ⟲
        </button>

        <input
          type="range"
          min="0"
          max="360"
          value={Math.round(rotationDeg)}
          onChange={(e) => setRotationDeg(Number(e.target.value))}
          className="turntable-slider"
          aria-label="Turntable rotation angle"
          data-testid="turntable-slider"
        />

        <button
          type="button"
          className="game-btn game-btn-xs game-btn-secondary"
          onClick={() => handleRotateStep(45)}
          title="Rotate Right 45°"
          data-testid="turntable-rotate-right"
        >
          ⟳
        </button>

        <button
          type="button"
          className={`game-btn game-btn-xs ${
            isAutoSpinning ? 'game-btn-primary' : 'game-btn-ghost'
          }`}
          onClick={() => {
            setIsAutoSpinning(!isAutoSpinning);
            if (!isAutoSpinning) {
              setRotationDeg(0);
            }
          }}
          title="Reset turntable angle"
          data-testid="turntable-reset-angle"
        >
          0°
        </button>
      </div>
    </div>
  );
}
