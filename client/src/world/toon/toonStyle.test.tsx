// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import * as THREE from 'three';
import { mountScene } from '../cat/catTestUtils.js';
import { ToonGradientProvider, ToonPart, useSharedToonGradient } from './toonStyle.js';

function toonMeshes(scene: THREE.Scene): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  scene.traverse((o: THREE.Object3D) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.material instanceof THREE.MeshToonMaterial) out.push(m);
  });
  return out;
}

describe('shared toon style', () => {
  it('falls back to a gradient without a provider', () => {
    const { result } = renderHook(() => useSharedToonGradient());
    expect(result.current).toBeInstanceOf(THREE.DataTexture);
  });

  it('shares one gradient, forwards refs, and toggles outlines', async () => {
    const ref = React.createRef<THREE.Mesh>();
    const scene = await mountScene(
      <ToonGradientProvider>
        <ToonPart ref={ref} color="#ff0000" emissive="#00ff00" transparent opacity={0.5}>
          <boxGeometry />
        </ToonPart>
        <ToonPart color="#0000ff" outline={false}>
          <boxGeometry />
        </ToonPart>
      </ToonGradientProvider>
    );
    expect(scene.errors).toEqual([]);
    expect(ref.current).toBeInstanceOf(THREE.Mesh);
    const mats = toonMeshes(scene.scene).map((m) => m.material as THREE.MeshToonMaterial);
    const first = mats.find((m) => m.color.getHexString() === 'ff0000')!;
    const second = mats.find((m) => m.color.getHexString() === '0000ff')!;
    expect(first.gradientMap).toBeInstanceOf(THREE.DataTexture);
    expect(first.gradientMap).toBe(second.gradientMap);
    expect(first.transparent).toBe(true);
    expect(first.emissive.getHexString()).toBe('00ff00');
    const dispose = vi.spyOn(first.gradientMap!, 'dispose');
    await scene.unmount();
    expect(dispose).toHaveBeenCalled();
  });
});
