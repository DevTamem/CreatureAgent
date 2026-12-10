// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Physics } from '@react-three/rapier';
import { mountScene } from './cat/catTestUtils.js';
import { BreakroomProps } from './BreakroomProps.js';
import { WorkshopRoomProps } from './WorkshopRoomProps.js';
import { ConferenceRoomProps } from './ConferenceRoomProps.js';
import { PatioProps } from './PatioProps.js';
import { ToonGradientProvider } from './toon/toonStyle.js';

describe('cartoon style consistency', () => {
  it('uses toon materials with one shared gradient and no flat-shaded standard materials', async () => {
    const scene = await mountScene(
      <ToonGradientProvider>
        <Physics>
          <BreakroomProps caffeinated={false} />
          <WorkshopRoomProps agents={[]} tasks={[]} desks={[]} />
          <ConferenceRoomProps slideIndex={0} agents={[]} tasks={[]} metrics={null} />
          <PatioProps />
        </Physics>
      </ToonGradientProvider>
    );
    await new Promise((r) => setTimeout(r, 1500));
    await scene.frames(5);
    expect(scene.errors).toEqual([]);
    const gradients = new Set<THREE.Texture>();
    let toon = 0;
    scene.scene.traverse((o: THREE.Object3D) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = mesh.material as THREE.Material;
      if (mat instanceof THREE.MeshStandardMaterial) expect(mat.flatShading).toBe(false);
      if (mat instanceof THREE.MeshToonMaterial) {
        toon += 1;
        expect(mat.gradientMap).toBeTruthy();
        gradients.add(mat.gradientMap!);
      }
    });
    expect(toon).toBeGreaterThan(20);
    expect(gradients.size).toBe(1);
    await scene.unmount();
  }, 20000);
});
