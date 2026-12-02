import React, { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { RoomDef, Vec3 } from './worldConfig.js';
import {
  OBJECT_LABEL_MAX_DISTANCE,
  isObjectLabelVisibleFrom
} from './objectLabelVisibility.js';

export interface ObjectLabelProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'className'> {
  /** Local position relative to the parent object's group. */
  position: Vec3;
  /** Additional CSS class names appended after `world-desk-label`. */
  className?: string;
  /** Maximum distance (m) from the camera at which the label is visible. */
  maxDistance?: number;
  /** Optional explicit room ID; otherwise inferred from the label's world position. */
  roomId?: RoomDef['id'];
  distanceFactor?: number;
  zIndexRange?: [number, number];
  /** Optional external gate (e.g. only show when targeted). Defaults to true. */
  visible?: boolean;
  children: React.ReactNode;
}

/**
 * Distance- and room-gated floating label for 3D office objects.
 * Updates `data-visible` directly on the DOM node inside `useFrame` to avoid
 * per-frame React re-renders while smoothly fading out when the player moves away
 * or enters another room.
 */
export function ObjectLabel({
  position,
  className,
  maxDistance = OBJECT_LABEL_MAX_DISTANCE,
  roomId,
  distanceFactor = 6,
  zIndexRange = [10, 0],
  visible: visibleGate = true,
  children,
  ...divProps
}: ObjectLabelProps): React.JSX.Element {
  const groupRef = useRef<THREE.Group>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const worldPosRef = useRef(new THREE.Vector3());
  const camera = useThree((s) => s.camera);

  useFrame(() => {
    const el = labelRef.current;
    const group = groupRef.current;
    if (!el || !group) return;

    group.getWorldPosition(worldPosRef.current);
    const visible =
      visibleGate &&
      isObjectLabelVisibleFrom(
        [camera.position.x, camera.position.y, camera.position.z],
        [worldPosRef.current.x, worldPosRef.current.y, worldPosRef.current.z],
        maxDistance,
        roomId
      );
    const flag = visible ? '1' : '0';
    if (el.dataset.visible !== flag) {
      el.dataset.visible = flag;
    }
  });

  const mergedClassName = className ? `world-desk-label ${className}` : 'world-desk-label';

  return (
    <group ref={groupRef} position={position}>
      <Html
        position={[0, 0, 0]}
        center
        distanceFactor={distanceFactor}
        zIndexRange={zIndexRange}
        style={{ pointerEvents: 'none' }}
      >
        <div
          ref={labelRef}
          className={mergedClassName}
          data-visible="0"
          {...divProps}
        >
          {children}
        </div>
      </Html>
    </group>
  );
}
