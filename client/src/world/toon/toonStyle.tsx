import React, { createContext, forwardRef, useContext, useEffect, useMemo } from 'react';
import { Outlines } from '@react-three/drei';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const OUTLINE_COLOR = '#3a332c';

export const OUTLINE_THICKNESS = {
  character: 0.025,
  prop: 0.02,
  architecture: 0.018
} as const;

const DEFAULT_OUTLINE_THICKNESS = 0.022;

/** Creates the 2-step cel-shading ramp used by every toon material. */
export function createToonGradientTexture(): THREE.DataTexture {
  const texture = new THREE.DataTexture(new Uint8Array([180, 255]), 2, 1, THREE.RedFormat);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

/** Creates the 3-step cel-shading ramp (shadow / mid / light) used by creature bean variants. */
export function createToonGradientTexture3Step(): THREE.DataTexture {
  const texture = new THREE.DataTexture(new Uint8Array([105, 185, 255]), 3, 1, THREE.RedFormat);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

let sharedGradient3Step: THREE.DataTexture | null = null;

/** Module-level shared 3-step gradient (never disposed; 3 texels). */
export function getSharedToonGradient3Step(): THREE.DataTexture {
  sharedGradient3Step ??= createToonGradientTexture3Step();
  return sharedGradient3Step;
}

/** Memoized 2-tone gradient `DataTexture`, disposed on unmount. */
export function useToonGradient(): THREE.DataTexture {
  const texture = useMemo(() => createToonGradientTexture(), []);
  useEffect(
    () => () => {
      texture.dispose();
    },
    [texture]
  );
  return texture;
}

const ToonGradientContext = createContext<THREE.DataTexture | null>(null);

let fallbackGradient: THREE.DataTexture | null = null;

/** One gradient texture per `<Canvas>`; every ToonPart/ToonMaterial below shares it. */
export function ToonGradientProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const gradient = useToonGradient();
  return <ToonGradientContext.Provider value={gradient}>{children}</ToonGradientContext.Provider>;
}

/** Re-provides the 3-step ramp to everything inside (creature bodies + their accessories). */
export function CreatureToonScope({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <ToonGradientContext.Provider value={getSharedToonGradient3Step()}>
      {children}
    </ToonGradientContext.Provider>
  );
}

/** Shared gradient; falls back to a module-level texture when no provider is mounted. */
export function useSharedToonGradient(): THREE.DataTexture {
  const ctx = useContext(ToonGradientContext);
  if (ctx) return ctx;
  fallbackGradient ??= createToonGradientTexture();
  return fallbackGradient;
}

export interface ToonSurfaceProps {
  color?: THREE.ColorRepresentation;
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  depthWrite?: boolean;
  side?: THREE.Side;
  map?: THREE.Texture | null;
  emissiveMap?: THREE.Texture | null;
  outline?: boolean;
  outlineThickness?: number;
  outlineColor?: string;
}

/**
 * Drop-in replacement for `<meshStandardMaterial>` inside a `<mesh>`: toon material with the
 * shared gradient plus an optional inverted-hull outline.
 */
export function ToonMaterial({
  outline = true,
  outlineThickness = DEFAULT_OUTLINE_THICKNESS,
  outlineColor = OUTLINE_COLOR,
  ...rest
}: ToonSurfaceProps): React.JSX.Element {
  const gradient = useSharedToonGradient();
  return (
    <>
      <meshToonMaterial gradientMap={gradient} {...rest} />
      {outline && <Outlines thickness={outlineThickness} color={outlineColor} />}
    </>
  );
}

export interface ToonPartProps extends ToonSurfaceProps {
  name?: string;
  position?: readonly [number, number, number];
  rotation?: readonly [number, number, number];
  scale?: readonly [number, number, number] | number;
  visible?: boolean;
  castShadow?: boolean;
  receiveShadow?: boolean;
  /** Optional explicit gradient (defaults to the shared one). */
  gradient?: THREE.DataTexture;
  /** Geometry element(s), e.g. `<sphereGeometry />`. */
  children: React.ReactNode;
}

/** Toon-shaded mesh with the shared cartoon outline; forwards its ref to the `THREE.Mesh`. */
export const ToonPart = forwardRef<THREE.Mesh, ToonPartProps>(function ToonPart(
  {
    position,
    rotation,
    scale,
    castShadow = true,
    receiveShadow = false,
    gradient,
    children,
    name,
    visible,
    ...surface
  },
  ref
) {
  const shared = useSharedToonGradient();
  const map = gradient ?? shared;
  return (
    <mesh
      ref={ref}
      name={name}
      visible={visible}
      position={position as [number, number, number] | undefined}
      rotation={rotation as [number, number, number] | undefined}
      scale={scale as [number, number, number] | number | undefined}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
    >
      {children}
      <ToonGradientOverride gradient={map}>
        <ToonMaterial {...surface} />
      </ToonGradientOverride>
    </mesh>
  );
});

function ToonGradientOverride({
  gradient,
  children
}: {
  gradient: THREE.DataTexture;
  children: React.ReactNode;
}): React.JSX.Element {
  return <ToonGradientContext.Provider value={gradient}>{children}</ToonGradientContext.Provider>;
}

/** Box with softly rounded edges (falls back to a plain box when too thin to round). */
export function SoftBoxGeometry({
  args
}: {
  args: readonly [number, number, number] | [number, number, number];
}): React.JSX.Element {
  const [w, h, d] = args;
  const geometry = useMemo(() => {
    const minDim = Math.min(w, h, d);
    if (minDim < 0.02) return new THREE.BoxGeometry(w, h, d);
    const radius = Math.min(0.03, minDim * 0.18);
    return new RoundedBoxGeometry(w, h, d, 3, radius);
  }, [w, h, d]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <primitive object={geometry} attach="geometry" />;
}
