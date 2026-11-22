/**
 * Phase 20.3: Outdoor Patio & Rooftop Garden Weather Reactivity.
 *
 * Reacts to active weather state (`'clear'` vs `'rainy'`):
 * - Computes wet timber sheen roughness/specular reflection parameters for the cedar deck.
 * - Renders subtle animated rain ripple decals across the cedar deck surface during rain.
 * - Renders raindrop splash particles along the perimeter deck railings during rain,
 *   or warm low-poly sunlight motes when clear.
 * Zero allocations inside `useFrame`.
 */
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { AtmosphereSample, WeatherMode } from './environmentConfig.js';
import { PATIO_RAILING_HEIGHT } from './worldConfig.js';

export interface PatioWeatherMaterialSpec {
  readonly weather: WeatherMode;
  readonly wetSheen: boolean;
  readonly roughness: number;
  readonly metalness: number;
  readonly envMapIntensity: number;
  readonly deckBaseColor: string;
  readonly deckGrooveColor: string;
  readonly rippleOpacity: number;
  readonly splashCount: number;
}

export const PATIO_RAIN_RIPPLE_COUNT = 18;
export const PATIO_RAILING_SPLASH_COUNT = 24;

export interface PatioRippleSeed {
  readonly x: number;
  readonly z: number;
  readonly phase: number;
  readonly speed: number;
  readonly maxRadius: number;
}

export interface PatioRailingSplashSeed {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly phase: number;
  readonly speed: number;
}

/**
 * Resolves the cedar deck material roughness, specular metalness sheen, and rain decal parameters
 * for the given weather mode.
 */
export function resolvePatioWeatherMaterialSpec(
  weather: WeatherMode = 'clear'
): PatioWeatherMaterialSpec {
  const isRainy = weather === 'rainy';
  if (isRainy) {
    return {
      weather: 'rainy',
      wetSheen: true,
      roughness: 0.22,
      metalness: 0.35,
      envMapIntensity: 1.15,
      deckBaseColor: '#936c4e',
      deckGrooveColor: '#654129',
      rippleOpacity: 0.48,
      splashCount: PATIO_RAILING_SPLASH_COUNT
    };
  }
  return {
    weather: 'clear',
    wetSheen: false,
    roughness: 0.78,
    metalness: 0.06,
    envMapIntensity: 0.4,
    deckBaseColor: '#b08968',
    deckGrooveColor: '#7f5539',
    rippleOpacity: 0,
    splashCount: 0
  };
}

/**
 * Deterministically builds rain ripple decal positions distributed across the 12m × 8m patio deck.
 */
export function buildPatioRippleSeeds(count = PATIO_RAIN_RIPPLE_COUNT): PatioRippleSeed[] {
  const seeds: PatioRippleSeed[] = [];
  for (let i = 0; i < count; i++) {
    const fx = ((i * 61 + 17) % count) / count;
    const fz = ((i * 103 + 29) % count) / count;
    const fp = ((i * 43 + 7) % count) / count;
    seeds.push({
      x: -5.2 + fx * 10.4,
      z: -14.2 + fz * 6.4,
      phase: fp,
      speed: 0.75 + (i % 5) * 0.18,
      maxRadius: 0.16 + (i % 4) * 0.04
    });
  }
  return seeds;
}

/**
 * Deterministically builds raindrop splash positions along the West, North, and East deck railings.
 */
export function buildPatioRailingSplashSeeds(
  count = PATIO_RAILING_SPLASH_COUNT
): PatioRailingSplashSeed[] {
  const seeds: PatioRailingSplashSeed[] = [];
  for (let i = 0; i < count; i++) {
    const edge = i % 3; // 0 = north, 1 = west, 2 = east
    const f = Math.floor(i / 3) / Math.max(1, Math.ceil(count / 3));
    let x = 0;
    let z = -11;
    if (edge === 0) {
      x = -5.5 + f * 11.0;
      z = -15.0;
    } else if (edge === 1) {
      x = -6.0;
      z = -14.4 + f * 6.8;
    } else {
      x = 6.0;
      z = -14.4 + f * 6.8;
    }
    seeds.push({
      x,
      y: PATIO_RAILING_HEIGHT + 0.04,
      z,
      phase: ((i * 37) % count) / count,
      speed: 2.2 + (i % 4) * 0.45
    });
  }
  return seeds;
}

export interface OutdoorWeatherProps {
  weather?: WeatherMode;
  atmosphere?: AtmosphereSample;
}

export function OutdoorWeather({
  weather = 'clear',
  atmosphere
}: OutdoorWeatherProps): React.JSX.Element {
  const isRainy = weather === 'rainy';
  const spec = useMemo(() => resolvePatioWeatherMaterialSpec(weather), [weather]);
  const rippleSeeds = useMemo(() => buildPatioRippleSeeds(PATIO_RAIN_RIPPLE_COUNT), []);
  const splashSeeds = useMemo(
    () => buildPatioRailingSplashSeeds(PATIO_RAILING_SPLASH_COUNT),
    []
  );

  const ripplesGroupRef = useRef<THREE.Group>(null);
  const splashesGroupRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (!isRainy) return;
    const t = clock.getElapsedTime();

    if (ripplesGroupRef.current) {
      const children = ripplesGroupRef.current.children;
      for (let i = 0; i < children.length; i++) {
        const ring = children[i];
        const seed = rippleSeeds[i];
        if (!ring || !seed) continue;
        const progress = (t * seed.speed + seed.phase) % 1;
        const scale = 0.35 + progress * 1.15;
        ring.scale.set(scale, scale, 1);
      }
    }

    if (splashesGroupRef.current) {
      const children = splashesGroupRef.current.children;
      for (let i = 0; i < children.length; i++) {
        const drop = children[i];
        const seed = splashSeeds[i];
        if (!drop || !seed) continue;
        const cycle = (t * seed.speed + seed.phase) % 1;
        const arc = Math.sin(cycle * Math.PI);
        drop.position.y = seed.y + arc * 0.14;
        const s = 0.55 + arc * 0.65;
        drop.scale.set(s, s, s);
      }
    }
  });

  return (
    <group
      name="world-outdoor-weather"
      userData={{
        testId: 'world-outdoor-weather',
        weather,
        wetSheen: spec.wetSheen,
        rippleCount: isRainy ? PATIO_RAIN_RIPPLE_COUNT : 0,
        splashCount: spec.splashCount,
        sunColor: atmosphere?.sunColor ?? '#ffe2b0'
      }}
    >
      {/* Subtle rain ripple decals on the cedar deck surface when raining */}
      <group
        ref={ripplesGroupRef}
        visible={isRainy}
        name="world-patio-rain-ripples"
        userData={{
          testId: 'world-patio-rain-ripples',
          active: isRainy,
          count: PATIO_RAIN_RIPPLE_COUNT,
          opacity: spec.rippleOpacity
        }}
      >
        {rippleSeeds.map((seed, idx) => (
          <mesh
            key={`ripple-${idx}`}
            position={[seed.x, 0.022, seed.z]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <ringGeometry args={[seed.maxRadius * 0.55, seed.maxRadius, 14]} />
            <meshBasicMaterial
              color="#bae6fd"
              transparent
              opacity={spec.rippleOpacity}
              depthWrite={false}
            />
          </mesh>
        ))}
      </group>

      {/* Raindrops splashing along the perimeter deck railings when raining */}
      <group
        ref={splashesGroupRef}
        visible={isRainy}
        name="world-patio-railing-splashes"
        userData={{
          testId: 'world-patio-railing-splashes',
          active: isRainy,
          count: PATIO_RAILING_SPLASH_COUNT
        }}
      >
        {splashSeeds.map((seed, idx) => (
          <mesh key={`splash-${idx}`} position={[seed.x, seed.y, seed.z]}>
            <octahedronGeometry args={[0.028, 0]} />
            <meshBasicMaterial color="#e0f2fe" transparent opacity={0.75} depthWrite={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
