/**
 * Phase 18.2: Dynamic Weather Shaders & Rain Layer.
 * - Instanced mesh of 250 semi-transparent vertical rain streaks falling outside the north windows.
 * - Procedural window glass shader with UV perturbation simulating running water droplets on glass panes.
 * Zero allocations inside `useFrame`.
 */
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ROOM, WINDOWS } from './worldConfig.js';
import type { AtmosphereSample, WeatherMode } from './environmentConfig.js';

export const RAIN_STREAK_COUNT = 250;

export interface RainStreakSeed {
  x: number;
  yOffset: number;
  z: number;
  speed: number;
  lengthScale: number;
}

const RAIN_MIN_Y = 0.2;
const RAIN_MAX_Y = 5.4;
const RAIN_SPAN_Y = RAIN_MAX_Y - RAIN_MIN_Y;

/**
 * Deterministically generates 250 rain streak seeds positioned outside the north windows.
 */
export function buildRainStreakSeeds(count = RAIN_STREAK_COUNT): RainStreakSeed[] {
  const seeds: RainStreakSeed[] = [];
  for (let i = 0; i < count; i++) {
    // Low-discrepancy Halton-like sequence so streaks cover [-7, 7] outside Z in [-9.6, -6.35]
    const fx = ((i * 73) % count) / count;
    const fy = ((i * 137) % count) / count;
    const fz = ((i * 199) % count) / count;
    const fs = ((i * 53) % count) / count;
    seeds.push({
      x: -7 + fx * 14,
      yOffset: fy * RAIN_SPAN_Y,
      z: -ROOM.depth / 2 - 0.38 - fz * 8.4,
      speed: 4.8 + fs * 3.0,
      lengthScale: 0.75 + fs * 0.55
    });
  }
  return seeds;
}

/**
 * Pure helper computing a rain streak's Y coordinate at elapsed time `timeSeconds`.
 */
export function computeRainStreakY(seed: RainStreakSeed, timeSeconds: number): number {
  const traveled = (seed.yOffset + timeSeconds * seed.speed) % RAIN_SPAN_Y;
  return RAIN_MAX_Y - (traveled < 0 ? traveled + RAIN_SPAN_Y : traveled);
}

export const WINDOW_RAIN_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const WINDOW_RAIN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uRainIntensity;
  uniform vec3 uSkyColor;
  uniform float uEmissiveIntensity;
  varying vec2 vUv;

  float dropletTrail(vec2 uv, float speed, float freq, float phase) {
    vec2 p = vec2(uv.x * freq, uv.y * freq * 0.45 + uTime * speed + phase);
    vec2 cell = fract(p) - 0.5;
    float d = length(cell * vec2(1.4, 0.7));
    return smoothstep(0.28, 0.05, d);
  }

  void main() {
    // UV perturbation simulating running water droplets down the glass pane
    float wave = sin(vUv.y * 28.0 + uTime * 5.0 + vUv.x * 12.0) * 0.015 * uRainIntensity;
    vec2 perturbedUv = vUv + vec2(wave, -uTime * 0.35 * uRainIntensity);

    float trailA = dropletTrail(perturbedUv, 1.4, 10.0, 0.0);
    float trailB = dropletTrail(vUv, 2.1, 16.0, 2.3);
    float droplets = (trailA * 0.65 + trailB * 0.45) * uRainIntensity;

    vec3 glassColor = mix(uSkyColor, vec3(0.88, 0.95, 1.0), 0.25 + droplets * 0.55);
    float alpha = clamp(0.22 + uEmissiveIntensity * 0.2 + droplets * 0.32, 0.18, 0.72);
    gl_FragColor = vec4(glassColor, alpha);
  }
`;

// Pre-allocated scratch math objects for zero-allocation useFrame updates
const SCRATCH_MATRIX = new THREE.Matrix4();
const SCRATCH_POS = new THREE.Vector3();
const SCRATCH_QUAT = new THREE.Quaternion();
const SCRATCH_SCALE = new THREE.Vector3();

/**
 * Procedural window glass surface with running water droplet UV perturbation shader.
 */
export function WindowGlassPane({
  cx,
  atmosphere,
  weather
}: {
  cx: number;
  atmosphere: AtmosphereSample;
  weather: WeatherMode;
}): React.JSX.Element {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const { width: w, height: h, sillHeight: s } = WINDOWS;
  const cy = s + h / 2;
  const isRainy = weather === 'rainy';

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uRainIntensity: { value: isRainy ? 1.0 : 0.0 },
      uSkyColor: { value: new THREE.Color(atmosphere.skyColor) },
      uEmissiveIntensity: { value: atmosphere.windowEmissiveIntensity }
    }),
    // Uniform object identity must remain stable across renders; values are updated via ref
    []
  );

  // Sync reactive props into uniform values without recreating material
  uniforms.uRainIntensity.value = isRainy ? 1.0 : 0.0;
  uniforms.uSkyColor.value.set(atmosphere.skyColor);
  uniforms.uEmissiveIntensity.value = atmosphere.windowEmissiveIntensity;

  useFrame(({ clock }) => {
    if (matRef.current?.uniforms.uTime) {
      matRef.current.uniforms.uTime.value = clock.getElapsedTime();
    }
  });

  return (
    <mesh
      position={[cx, cy, -ROOM.depth / 2 - ROOM.wallThickness / 2]}
      name={`world-window-shader-${cx}`}
      userData={{
        testId: `world-window-shader-${cx}`,
        weather,
        rainIntensity: isRainy ? 1 : 0,
        skyColor: atmosphere.skyColor
      }}
    >
      <planeGeometry args={[w, h]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={WINDOW_RAIN_VERTEX_SHADER}
        fragmentShader={WINDOW_RAIN_FRAGMENT_SHADER}
        uniforms={uniforms}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}

export function WeatherLayer({
  weather,
  atmosphere
}: {
  weather: WeatherMode;
  atmosphere: AtmosphereSample;
}): React.JSX.Element {
  const instancedRef = useRef<THREE.InstancedMesh>(null);
  const seeds = useMemo(() => buildRainStreakSeeds(RAIN_STREAK_COUNT), []);
  const isRainy = weather === 'rainy';

  useFrame(({ clock }) => {
    const mesh = instancedRef.current;
    if (!mesh || !isRainy) return;
    const t = clock.getElapsedTime();
    for (let i = 0; i < seeds.length; i++) {
      const seed = seeds[i]!;
      const y = computeRainStreakY(seed, t);
      SCRATCH_POS.set(seed.x, y, seed.z);
      SCRATCH_SCALE.set(1, seed.lengthScale, 1);
      SCRATCH_MATRIX.compose(SCRATCH_POS, SCRATCH_QUAT, SCRATCH_SCALE);
      mesh.setMatrixAt(i, SCRATCH_MATRIX);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <group
      name="world-weather-layer"
      userData={{
        testId: 'world-weather-layer',
        weather,
        rainStreakCount: RAIN_STREAK_COUNT,
        active: isRainy
      }}
    >
      {/* Procedural window glass shaders on the north windows flanking door-patio */}
      {WINDOWS.centersX
        .filter((cx) => cx !== 0)
        .map((cx) => (
          <WindowGlassPane key={cx} cx={cx} atmosphere={atmosphere} weather={weather} />
        ))}

      {/* Instanced rain streaks falling outside the north windows */}
      <instancedMesh
        ref={instancedRef}
        args={[undefined, undefined, RAIN_STREAK_COUNT]}
        visible={isRainy}
        name="world-rain-instanced-mesh"
        userData={{
          testId: 'world-rain-instanced-mesh',
          count: RAIN_STREAK_COUNT,
          visible: isRainy
        }}
      >
        <boxGeometry args={[0.015, 0.36, 0.015]} />
        <meshBasicMaterial color="#bde0fe" transparent opacity={0.52} depthWrite={false} />
      </instancedMesh>
    </group>
  );
}
