// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it } from 'vitest';
import { act } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import * as THREE from 'three';
import { CatHouse, CAT_HOUSE_CONFIG } from './CatHouse.js';
import { getWaypoint } from './catNavigation.js';
import { CAT_HOUSE_FOOTPRINT } from './catTypes.js';
import { isPointInAnyRoom, pointInsideFurniture } from '../worldConfig.js';
import { mountScene } from './catTestUtils.js';

describe('CAT_HOUSE_CONFIG', () => {
  it('exports a valid placement, entrance and sleep anchor', () => {
    const c = CAT_HOUSE_CONFIG;
    expect(c.housePosition).toHaveLength(3);
    expect(c.sleepAnchorPosition).toHaveLength(3);
    expect([...c.housePosition, ...c.sleepAnchorPosition].every(Number.isFinite)).toBe(true);
    expect(Number.isFinite(c.houseRotationY)).toBe(true);
    expect(Number.isFinite(c.sleepFacingRotationY)).toBe(true);
    expect(getWaypoint(c.entranceWaypointId)).toBeDefined();
  });

  it('sits in a main-office corner, clear of walls, with the entrance ~0.8 units in front of the opening', () => {
    const [hx, , hz] = CAT_HOUSE_CONFIG.housePosition;
    // Whole footprint lies inside the main office (x +-7, z +-6).
    expect(Math.abs(hx) + CAT_HOUSE_FOOTPRINT.halfX).toBeLessThan(7);
    expect(Math.abs(hz) + CAT_HOUSE_FOOTPRINT.halfZ).toBeLessThan(6);
    expect(isPointInAnyRoom(hx, hz)).toBe(true);
    // Not blocking any doorway.
    expect(Math.hypot(hx - 5, hz - 6)).toBeGreaterThan(5);
    // The sleep anchor is the exact interior center of the cushion.
    expect(CAT_HOUSE_CONFIG.sleepAnchorPosition[0]).toBeCloseTo(hx, 5);
    expect(CAT_HOUSE_CONFIG.sleepAnchorPosition[2]).toBeCloseTo(hz, 5);
    // House opening is 0.5 in front of center along the facing direction; entrance ~0.8 beyond it.
    const fx = Math.sin(CAT_HOUSE_CONFIG.houseRotationY);
    const fz = Math.cos(CAT_HOUSE_CONFIG.houseRotationY);
    const entrance = getWaypoint(CAT_HOUSE_CONFIG.entranceWaypointId)!;
    const along = (entrance.position[0] - hx) * fx + (entrance.position[2] - hz) * fz;
    expect(along - 0.5).toBeGreaterThan(0.7);
    expect(along - 0.5).toBeLessThan(0.9);
    // The house footprint is registered as furniture so waypoints stay clear of it.
    expect(pointInsideFurniture(hx, hz)).toBe(true);
  });
});

describe('CatHouse', () => {
  it('renders the cushion, shell, outlines and toon materials without errors', async () => {
    const mounted = await mountScene(
      <Physics gravity={[0, -12, 0]}>
        <CatHouse />
      </Physics>
    );
    await act(async () => {
      await new Promise((r) => setTimeout(r, 250));
    });
    await mounted.frames(2);
    expect(mounted.errors).toEqual([]);
    const cushion = mounted.scene.getObjectByName('CatHouseCushion') as THREE.Mesh;
    expect(cushion).toBeDefined();
    expect((cushion.material as THREE.MeshToonMaterial).color.getHexString()).toBe('c5f5a4');
    expect(cushion.children.length).toBeGreaterThan(0); // outline mesh
    const shell = mounted.scene.getObjectByName('CatHouseShell')!;
    expect(shell).toBeDefined();
    let meshes = 0;
    shell.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes += 1;
    });
    expect(meshes).toBeGreaterThan(6);
    expect(mounted.scene.getObjectByName('CatHouseBowl')).toBeDefined();
    await mounted.unmount();
  });
});
