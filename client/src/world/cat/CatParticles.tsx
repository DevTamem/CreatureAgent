import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CAT_PALETTE, type CatState } from './catTypes.js';

export const MAX_HEARTS = 8;
export const MAX_ZS = 6;
export const HEART_LIFE_S = 1.2;
export const Z_LIFE_S = 2.4;
export const Z_EMIT_INTERVAL_S = 1.5;

export type ParticleKind = 'heart' | 'z';

export interface Particle {
  active: boolean;
  kind: ParticleKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
}

/** Fixed-size pools: particle counts can never grow unbounded. */
export interface ParticleSystem {
  hearts: Particle[];
  zs: Particle[];
  zTimer: number;
}

function makePool(kind: ParticleKind, size: number): Particle[] {
  return Array.from({ length: size }, () => ({
    active: false, kind, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 1
  }));
}

export function createParticleSystem(): ParticleSystem {
  return { hearts: makePool('heart', MAX_HEARTS), zs: makePool('z', MAX_ZS), zTimer: 0 };
}

function acquire(pool: Particle[]): Particle {
  const free = pool.find((p) => !p.active);
  if (free) return free;
  // Recycle the oldest particle when the pool is saturated.
  return pool.reduce((oldest, p) => (p.age > oldest.age ? p : oldest), pool[0]!);
}

/** Spawns 3-5 hearts above `origin` that float up, drift sideways and fade over ~1.2s. */
export function spawnHearts(
  sys: ParticleSystem,
  origin: readonly [number, number, number],
  rng: () => number = Math.random
): number {
  const count = 3 + Math.min(2, Math.floor(rng() * 3));
  for (let i = 0; i < count; i += 1) {
    const p = acquire(sys.hearts);
    p.active = true;
    p.x = origin[0] + (rng() - 0.5) * 0.25;
    p.y = origin[1] + rng() * 0.1;
    p.z = origin[2] + (rng() - 0.5) * 0.25;
    p.vx = (rng() - 0.5) * 0.3;
    p.vy = 0.35 + rng() * 0.15;
    p.vz = (rng() - 0.5) * 0.3;
    p.age = 0;
    p.life = HEART_LIFE_S;
  }
  return count;
}

export function emitZ(
  sys: ParticleSystem,
  origin: readonly [number, number, number],
  rng: () => number = Math.random
): void {
  const p = acquire(sys.zs);
  p.active = true;
  p.x = origin[0] + (rng() - 0.5) * 0.1;
  p.y = origin[1];
  p.z = origin[2] + (rng() - 0.5) * 0.1;
  p.vx = 0.08 + rng() * 0.06;
  p.vy = 0.22 + rng() * 0.06;
  p.vz = 0;
  p.age = 0;
  p.life = Z_LIFE_S;
}

/** Emits one `Z` every `Z_EMIT_INTERVAL_S` while sleeping; resets the timer otherwise. */
export function updateSleepEmitter(
  sys: ParticleSystem,
  dt: number,
  sleeping: boolean,
  origin: readonly [number, number, number],
  rng: () => number = Math.random
): void {
  if (!sleeping) {
    sys.zTimer = 0;
    return;
  }
  sys.zTimer += dt;
  while (sys.zTimer >= Z_EMIT_INTERVAL_S) {
    sys.zTimer -= Z_EMIT_INTERVAL_S;
    emitZ(sys, origin, rng);
  }
}

export function updateParticles(sys: ParticleSystem, dt: number): void {
  for (const pool of [sys.hearts, sys.zs]) {
    for (const p of pool) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
    }
  }
}

export function countActiveParticles(sys: ParticleSystem, kind?: ParticleKind): number {
  const count = (pool: Particle[]) => pool.filter((p) => p.active).length;
  if (kind === 'heart') return count(sys.hearts);
  if (kind === 'z') return count(sys.zs);
  return count(sys.hearts) + count(sys.zs);
}

function createHeartGeometry(): THREE.ShapeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, -0.5);
  s.bezierCurveTo(-0.9, 0.1, -0.5, 0.8, 0, 0.4);
  s.bezierCurveTo(0.5, 0.8, 0.9, 0.1, 0, -0.5);
  const geo = new THREE.ShapeGeometry(s, 10);
  geo.scale(0.14, 0.14, 0.14);
  return geo;
}

export interface CatParticlesProps {
  state: CatState;
  /** World position just above the cat's head. */
  getOrigin: () => readonly [number, number, number];
  rng?: () => number;
}

/** Pink hearts when petted and floating `Z`s when sleeping (billboarded, pooled meshes). */
export function CatParticles({ state, getOrigin, rng }: CatParticlesProps): React.JSX.Element {
  const system = useRef<ParticleSystem>(createParticleSystem());
  const prevState = useRef<CatState | null>(null);
  const heartRefs = useRef<(THREE.Mesh | null)[]>([]);
  const zRefs = useRef<(THREE.Group | null)[]>([]);

  const resources = useMemo(
    () => ({
      heartGeometry: createHeartGeometry(),
      heartMaterials: Array.from(
        { length: MAX_HEARTS },
        () => new THREE.MeshBasicMaterial({ color: CAT_PALETTE.heart, transparent: true, side: THREE.DoubleSide })
      ),
      zBar: new THREE.BoxGeometry(0.1, 0.02, 0.01),
      zDiagonal: new THREE.BoxGeometry(0.13, 0.02, 0.01),
      zMaterials: Array.from(
        { length: MAX_ZS },
        () => new THREE.MeshBasicMaterial({ color: '#8fa8ff', transparent: true })
      )
    }),
    []
  );
  useEffect(
    () => () => {
      resources.heartGeometry.dispose();
      resources.zBar.dispose();
      resources.zDiagonal.dispose();
      resources.heartMaterials.forEach((m) => m.dispose());
      resources.zMaterials.forEach((m) => m.dispose());
    },
    [resources]
  );

  const stateRef = useRef(state);
  stateRef.current = state;

  useFrame((frame, delta) => {
    const sys = system.current;
    const dt = Math.min(Math.max(delta, 0), 0.1);
    const random = rng ?? Math.random;
    const current = stateRef.current;
    if (current === 'PETTING' && prevState.current !== 'PETTING') {
      spawnHearts(sys, getOrigin(), random);
    }
    prevState.current = current;
    updateSleepEmitter(sys, dt, current === 'SLEEPING', getOrigin(), random);
    updateParticles(sys, dt);

    sys.hearts.forEach((p, i) => {
      const mesh = heartRefs.current[i];
      if (!mesh) return;
      mesh.visible = p.active;
      if (!p.active) return;
      mesh.position.set(p.x, p.y, p.z);
      mesh.quaternion.copy(frame.camera.quaternion);
      const fade = Math.max(0, Math.min(1, (p.life - p.age) / (p.life * 0.5)));
      resources.heartMaterials[i]!.opacity = fade;
      mesh.scale.setScalar(0.8 + 0.4 * Math.min(1, p.age / 0.3));
    });
    sys.zs.forEach((p, i) => {
      const group = zRefs.current[i];
      if (!group) return;
      group.visible = p.active;
      if (!p.active) return;
      group.position.set(p.x, p.y, p.z);
      group.quaternion.copy(frame.camera.quaternion);
      resources.zMaterials[i]!.opacity = Math.max(0, Math.min(1, (p.life - p.age) / (p.life * 0.5)));
      group.scale.setScalar(0.8 + 0.5 * (p.age / p.life));
    });
  });

  return (
    <group name="CatParticles">
      {resources.heartMaterials.map((material, i) => (
        <mesh
          key={`heart-${i}`}
          name="CatHeartParticle"
          ref={(m) => {
            heartRefs.current[i] = m;
          }}
          geometry={resources.heartGeometry}
          material={material}
          visible={false}
        />
      ))}
      {resources.zMaterials.map((material, i) => (
        <group
          key={`z-${i}`}
          name="CatZParticle"
          ref={(g) => {
            zRefs.current[i] = g;
          }}
          visible={false}
        >
          <mesh geometry={resources.zBar} material={material} position={[0, 0.06, 0]} />
          <mesh geometry={resources.zBar} material={material} position={[0, -0.06, 0]} />
          <mesh geometry={resources.zDiagonal} material={material} rotation={[0, 0, 0.8]} />
        </group>
      ))}
    </group>
  );
}

export default CatParticles;
