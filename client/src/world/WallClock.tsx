import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { normalizeTimeOfDay } from './environmentConfig.js';
import { PALETTE } from './worldConfig.js';
import { ToonMaterial } from './toon/toonStyle.js';

export interface ClockHandAngles {
  /** Z-rotation in radians for the hour hand (clockwise negative in Three.js). */
  hourZ: number;
  /** Z-rotation in radians for the minute hand. */
  minuteZ: number;
  /** Z-rotation in radians for the second hand. */
  secondZ: number;
}

/**
 * Pure helper converting normalized 3D world `timeOfDay` [0, 1) into analog clock hand
 * Z-rotations. An optional `extraSeconds` offset lets the second hand sweep smoothly
 * when the day/night cycle is paused in `fixed` mode.
 */
export function computeClockHandAngles(
  timeOfDay: number,
  extraSeconds = 0
): ClockHandAngles {
  const t = normalizeTimeOfDay(timeOfDay);
  const totalSeconds = t * 86400 + extraSeconds;
  const seconds = ((totalSeconds % 60) + 60) % 60;
  const minutes = (((totalSeconds / 60) % 60) + 60) % 60;
  const hours = (((totalSeconds / 3600) % 12) + 12) % 12;

  return {
    hourZ: -(hours / 12) * Math.PI * 2,
    minuteZ: -(minutes / 60) * Math.PI * 2,
    secondZ: -(seconds / 60) * Math.PI * 2
  };
}

const CLOCK_RADIUS = 0.34;
const MARKER_RADIUS = 0.255;
const HOUR_INDICES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;

export interface WallClockProps {
  position: [number, number, number];
  /** Normalized 3D world time of day [0, 1). Defaults to 0.45 (10:48 AM). */
  timeOfDay?: number;
  /** When true (fixed mode), the second hand sweeps smoothly using elapsed real time. */
  sweepSecondsWhenFixed?: boolean;
}

/**
 * Clean cel-shaded analog wall clock matching the cozy cartoon office aesthetic,
 * synced to the 3D world Day/Night Cycle.
 */
export function WallClock({
  position,
  timeOfDay = 0.45,
  sweepSecondsWhenFixed = false
}: WallClockProps): React.JSX.Element {
  const hourRef = useRef<THREE.Group>(null);
  const minuteRef = useRef<THREE.Group>(null);
  const secondRef = useRef<THREE.Group>(null);
  const sweepAccumulatorRef = useRef(0);

  useFrame((_, dt) => {
    if (sweepSecondsWhenFixed) {
      sweepAccumulatorRef.current = (sweepAccumulatorRef.current + dt) % 60;
    } else {
      sweepAccumulatorRef.current = 0;
    }
    const { hourZ, minuteZ, secondZ } = computeClockHandAngles(
      timeOfDay,
      sweepSecondsWhenFixed ? sweepAccumulatorRef.current : 0
    );
    if (hourRef.current) hourRef.current.rotation.z = hourZ;
    if (minuteRef.current) minuteRef.current.rotation.z = minuteZ;
    if (secondRef.current) secondRef.current.rotation.z = secondZ;
  });

  return (
    <group
      position={position}
      name="world-wall-clock"
      userData={{ testId: 'world-wall-clock', timeOfDay }}
    >
      {/* Warm cream clock face */}
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[CLOCK_RADIUS, CLOCK_RADIUS, 0.055, 28]} />
        <ToonMaterial color="#fffaf0" />
      </mesh>

      {/* Matching warm-oak cartoon rim */}
      <mesh position={[0, 0, 0.008]}>
        <torusGeometry args={[CLOCK_RADIUS + 0.01, 0.032, 10, 28]} />
        <ToonMaterial color={PALETTE.desk} />
      </mesh>

      {/* Clean geometric 3D hour markers (bold bars at 12/3/6/9, subtle dots in between) */}
      {HOUR_INDICES.map((i) => {
        const angle = -(i / 12) * Math.PI * 2;
        const x = Math.sin(-angle) * MARKER_RADIUS;
        const y = Math.cos(-angle) * MARKER_RADIUS;
        const isCardinal = i % 3 === 0;
        return isCardinal ? (
          <mesh key={i} position={[x, y, 0.032]} rotation={[0, 0, angle]}>
            <boxGeometry args={[0.022, 0.056, 0.008]} />
            <meshBasicMaterial color="#2b2d42" />
          </mesh>
        ) : (
          <mesh key={i} position={[x, y, 0.032]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.011, 0.011, 0.008, 10]} />
            <meshBasicMaterial color="#b08968" />
          </mesh>
        );
      })}

      {/* Hour hand */}
      <group ref={hourRef} position={[0, 0, 0.039]}>
        <mesh position={[0, 0.075, 0]}>
          <boxGeometry args={[0.028, 0.16, 0.01]} />
          <meshBasicMaterial color="#2b2d42" />
        </mesh>
      </group>

      {/* Minute hand */}
      <group ref={minuteRef} position={[0, 0, 0.047]}>
        <mesh position={[0, 0.105, 0]}>
          <boxGeometry args={[0.02, 0.22, 0.01]} />
          <meshBasicMaterial color="#2b2d42" />
        </mesh>
      </group>

      {/* Coral-red second hand */}
      <group ref={secondRef} position={[0, 0, 0.054]}>
        <mesh position={[0, 0.11, 0]}>
          <boxGeometry args={[0.01, 0.24, 0.006]} />
          <meshBasicMaterial color="#ef476f" />
        </mesh>
      </group>

      {/* Center cap pin */}
      <mesh position={[0, 0, 0.058]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.022, 0.022, 0.014, 14]} />
        <meshBasicMaterial color="#ef476f" />
      </mesh>
    </group>
  );
}
