// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import * as THREE from 'three';
import { useToonGradient } from './useToonGradient.js';
import { CatModel, CAT_POSE_TARGETS, areEyesClosed } from './CatModel.js';
import {
  CatParticles,
  HEART_LIFE_S,
  MAX_HEARTS,
  MAX_ZS,
  Z_EMIT_INTERVAL_S,
  countActiveParticles,
  createParticleSystem,
  emitZ,
  spawnHearts,
  updateParticles,
  updateSleepEmitter
} from './CatParticles.js';
import { CAT_STATES, type CatState } from './catTypes.js';
import { mountScene } from './catTestUtils.js';

describe('useToonGradient', () => {
  it('produces a 2-step nearest-filtered red DataTexture and disposes it on unmount', () => {
    const { result, unmount } = renderHook(() => useToonGradient());
    const tex = result.current;
    expect(tex).toBeInstanceOf(THREE.DataTexture);
    expect(Array.from(tex.image.data as Uint8Array)).toEqual([180, 255]);
    expect(tex.format).toBe(THREE.RedFormat);
    expect(tex.minFilter).toBe(THREE.NearestFilter);
    expect(tex.magFilter).toBe(THREE.NearestFilter);
    const dispose = vi.spyOn(tex, 'dispose');
    unmount();
    expect(dispose).toHaveBeenCalledTimes(1);
  });
});

function findGroup(scene: THREE.Scene, name: string): THREE.Object3D {
  const node = scene.getObjectByName(name);
  expect(node, name).toBeDefined();
  return node!;
}

describe('CatModel', () => {
  it('mounts in every FSM state with no Three.js warnings or exceptions', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const mounted = await mountScene(<CatModel state="WANDERING" moveSpeed={1.2} />);
    for (const state of CAT_STATES) {
      await mounted.render(
        <CatModel
          state={state}
          moveSpeed={state === 'WANDERING' || state === 'GOING_TO_SLEEP' ? 1.2 : 0}
          lookTarget={new THREE.Vector3(1, 1.6, 2)}
          isPetted={state === 'PETTING'}
        />
      );
      await mounted.frames(5);
    }
    expect(mounted.errors).toEqual([]);
    // R3F itself logs a one-off THREE.Clock deprecation on canvas creation; ignore only that.
    const relevant = warn.mock.calls.filter((c) => !String(c[0]).includes('THREE.Clock'));
    expect(relevant).toEqual([]);
    expect(error).not.toHaveBeenCalled();
    await mounted.unmount();
    warn.mockRestore();
    error.mockRestore();
  });

  it('builds the specified rig hierarchy with outlines and detached paws', async () => {
    const mounted = await mountScene(<CatModel state="IDLE_PAUSE" />);
    const root = findGroup(mounted.scene, 'CatModel');
    const body = findGroup(mounted.scene, 'BodyGroup');
    for (const name of ['TorsoMesh', 'CollarMesh', 'TailPivot', 'TailMesh', 'HeadGroup', 'HeadMesh', 'LeftEarMesh', 'RightEarMesh', 'MuzzleMesh', 'NoseMesh', 'OpenEyesGroup', 'ClosedEyesGroup']) {
      expect(body.getObjectByName(name), name).toBeDefined();
    }
    expect(findGroup(mounted.scene, 'TailMesh').parent?.name).toBe('TailPivot');
    expect(findGroup(mounted.scene, 'HeadMesh').parent?.name).toBe('HeadGroup');
    const paws = root.children.filter((c) => c.name === 'CatPaw');
    expect(paws).toHaveLength(4);
    expect(paws.every((p) => p.parent === root)).toBe(true);
    // Each major mesh carries a toon material and an outline child mesh.
    const torso = findGroup(mounted.scene, 'TorsoMesh') as THREE.Mesh;
    expect(torso.material).toBeInstanceOf(THREE.MeshToonMaterial);
    expect((torso.material as THREE.MeshToonMaterial).gradientMap).toBeInstanceOf(THREE.DataTexture);
    expect(torso.children.length).toBeGreaterThan(0);
    await mounted.unmount();
  });

  it('swaps open/closed eyes by state', async () => {
    const mounted = await mountScene(<CatModel state="WANDERING" />);
    const expected: Record<CatState, boolean> = {
      WANDERING: false,
      IDLE_PAUSE: false,
      SITTING: false,
      GOING_TO_SLEEP: false,
      PETTING: true,
      SLEEPING: true
    };
    for (const state of CAT_STATES) {
      await mounted.render(<CatModel state={state} />);
      expect(findGroup(mounted.scene, 'OpenEyesGroup').visible, `${state} open`).toBe(!expected[state]);
      expect(findGroup(mounted.scene, 'ClosedEyesGroup').visible, `${state} closed`).toBe(expected[state]);
      expect(areEyesClosed(state)).toBe(expected[state]);
    }
    await mounted.render(<CatModel state="SITTING" isPetted />);
    expect(findGroup(mounted.scene, 'ClosedEyesGroup').visible).toBe(true);
    await mounted.unmount();
  });

  it('eases into the sitting and sleeping poses without snapping', async () => {
    const mounted = await mountScene(<CatModel state="WANDERING" />);
    const body = findGroup(mounted.scene, 'BodyGroup');
    await mounted.frames(3);
    const standingY = body.position.y;
    expect(standingY).toBeGreaterThan(0.3);
    await mounted.render(<CatModel state="SITTING" />);
    await mounted.frames(1);
    expect(body.rotation.x).toBeLessThan(0);
    expect(body.rotation.x).toBeGreaterThan(CAT_POSE_TARGETS.SITTING.bodyRotX); // not yet there
    await mounted.frames(60);
    expect(body.rotation.x).toBeCloseTo(-0.45, 1);
    expect(body.position.y).toBeCloseTo(0.22, 1);
    await mounted.render(<CatModel state="SLEEPING" />);
    await mounted.frames(90);
    expect(body.position.y).toBeCloseTo(0.14, 1);
    expect(body.rotation.z).toBeCloseTo(0.25, 1);
    expect(body.scale.y).toBeLessThan(0.9);
    await mounted.unmount();
  });
});

describe('cat particle system', () => {
  const rng = () => 0.5;

  it('spawns 3-5 hearts that expire after ~1.2s', () => {
    for (const r of [0, 0.5, 0.99]) {
      const sys = createParticleSystem();
      const n = spawnHearts(sys, [0, 1, 0], () => r);
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(5);
      expect(countActiveParticles(sys, 'heart')).toBe(n);
    }
    const sys = createParticleSystem();
    spawnHearts(sys, [0, 1, 0], rng);
    updateParticles(sys, HEART_LIFE_S / 2);
    expect(countActiveParticles(sys, 'heart')).toBeGreaterThan(0);
    expect(sys.hearts.find((p) => p.active)!.y).toBeGreaterThan(1);
    updateParticles(sys, HEART_LIFE_S / 2 + 0.01);
    expect(countActiveParticles(sys, 'heart')).toBe(0);
  });

  it('emits a Z every 1.5s only while sleeping', () => {
    const sys = createParticleSystem();
    updateSleepEmitter(sys, 1.4, true, [0, 1, 0], rng);
    expect(countActiveParticles(sys, 'z')).toBe(0);
    updateSleepEmitter(sys, 0.2, true, [0, 1, 0], rng);
    expect(countActiveParticles(sys, 'z')).toBe(1);
    updateSleepEmitter(sys, Z_EMIT_INTERVAL_S, true, [0, 1, 0], rng);
    expect(countActiveParticles(sys, 'z')).toBe(2);
    updateSleepEmitter(sys, 5, false, [0, 1, 0], rng);
    expect(countActiveParticles(sys, 'z')).toBe(2);
    expect(sys.zTimer).toBe(0);
  });

  it('cleans up expired particles and never grows beyond the fixed pools', () => {
    const sys = createParticleSystem();
    for (let i = 0; i < 100; i += 1) {
      spawnHearts(sys, [0, 1, 0], rng);
      emitZ(sys, [0, 1, 0], rng);
    }
    expect(sys.hearts).toHaveLength(MAX_HEARTS);
    expect(sys.zs).toHaveLength(MAX_ZS);
    expect(countActiveParticles(sys, 'heart')).toBeLessThanOrEqual(MAX_HEARTS);
    expect(countActiveParticles(sys, 'z')).toBeLessThanOrEqual(MAX_ZS);
    for (let i = 0; i < 100; i += 1) updateParticles(sys, 0.1);
    expect(countActiveParticles(sys)).toBe(0);
  });

  it('CatParticles shows hearts on PETTING and Zs while SLEEPING, then hides them', async () => {
    const origin = () => [0, 1, 0] as const;
    const visible = (scene: THREE.Scene, name: string) =>
      scene.children[0] && (() => {
        const out: THREE.Object3D[] = [];
        scene.traverse((o) => {
          if (o.name === name && o.visible) out.push(o);
        });
        return out.length;
      })();
    const mounted = await mountScene(<CatParticles state="SITTING" getOrigin={origin} rng={() => 0.5} />);
    await mounted.frames(2);
    expect(visible(mounted.scene, 'CatHeartParticle')).toBe(0);
    await mounted.render(<CatParticles state="PETTING" getOrigin={origin} rng={() => 0.5} />);
    await mounted.frames(2);
    expect(visible(mounted.scene, 'CatHeartParticle')).toBeGreaterThanOrEqual(3);
    await mounted.frames(60, 33); // ~2s
    expect(visible(mounted.scene, 'CatHeartParticle')).toBe(0);
    await mounted.render(<CatParticles state="SLEEPING" getOrigin={origin} rng={() => 0.5} />);
    await mounted.frames(60, 33);
    expect(visible(mounted.scene, 'CatZParticle')).toBeGreaterThanOrEqual(1);
    await mounted.render(<CatParticles state="SITTING" getOrigin={origin} rng={() => 0.5} />);
    await mounted.frames(120, 33);
    expect(visible(mounted.scene, 'CatZParticle')).toBe(0);
    expect(mounted.errors).toEqual([]);
    await mounted.unmount();
  });
});
