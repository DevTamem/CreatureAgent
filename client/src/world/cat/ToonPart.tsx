import React from 'react';
import { Outlines } from '@react-three/drei';
import type * as THREE from 'three';
import { CAT_OUTLINE_COLOR, CAT_OUTLINE_THICKNESS } from './catTypes.js';

export interface ToonPartProps {
  color: string;
  gradient: THREE.DataTexture;
  outline?: boolean;
  name?: string;
  position?: readonly [number, number, number];
  rotation?: readonly [number, number, number];
  scale?: readonly [number, number, number] | number;
  visible?: boolean;
  /** Geometry element(s), e.g. `<sphereGeometry />`. */
  children: React.ReactNode;
}

/** Toon-shaded mesh with the shared dark-brown cartoon outline. */
export function ToonPart({
  color,
  gradient,
  outline = true,
  position,
  rotation,
  scale,
  children,
  ...rest
}: ToonPartProps): React.JSX.Element {
  return (
    <mesh
      position={position as [number, number, number] | undefined}
      rotation={rotation as [number, number, number] | undefined}
      scale={scale as [number, number, number] | number | undefined}
      castShadow
      {...rest}
    >
      {children}
      <meshToonMaterial color={color} gradientMap={gradient} />
      {outline && <Outlines thickness={CAT_OUTLINE_THICKNESS} color={CAT_OUTLINE_COLOR} />}
    </mesh>
  );
}
