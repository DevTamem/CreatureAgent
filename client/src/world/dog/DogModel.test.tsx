// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { DogModel, DOG_POSE_TARGETS, areDogEyesClosed } from './DogModel.js';
import { DOG_STATES } from './dogTypes.js';
import { mountScene } from '../cat/catTestUtils.js';

function findGroup(scene: THREE.Scene, name: string): THREE.Object3D {
  const node = scene.getObjectByName(name);
  expect(node, name).toBeDefined();
  return node!;
}

describe('DogModel', () => {
  it('mounts in every FSM state without Three.js warnings or exceptions', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const mounted = await mountScene(<DogModel state="WANDERING" moveSpeed={1.35} />);
    for (const state of DOG_STATES) {
      await mounted.render(
        <DogModel
          state={state}
          moveSpeed={state === 'WANDERING' || state === 'GOING_TO_SLEEP' ? 1.35 : 0}
          lookTarget={new THREE.Vector3(1, 1.6, 2)}
          isPetted={state === 'PETTING'}
        />
      );
      await mounted.frames(5);
    }
    await mounted.unmount();
    const nonClockWarnings = warn.mock.calls.filter(
      (args) => !String(args[0] ?? '').includes('THREE.Clock')
    );
    const realErrors = error.mock.calls.filter(
      (args) => !String(args[0] ?? '').includes('not configured to support act')
    );
    expect(nonClockWarnings).toEqual([]);
    expect(realErrors).toEqual([]);
    warn.mockRestore();
    error.mockRestore();
  });

  it('builds ear pivots, tongue group, and open/closed eye groups', async () => {
    const mounted = await mountScene(<DogModel state="SITTING" />);
    findGroup(mounted.scene, 'LeftEarPivot');
    findGroup(mounted.scene, 'RightEarPivot');
    const tongue = findGroup(mounted.scene, 'TongueGroup');
    const openEyes = findGroup(mounted.scene, 'OpenEyesGroup');
    const closedEyes = findGroup(mounted.scene, 'ClosedEyesGroup');

    expect(tongue.visible).toBe(false);
    expect(openEyes.visible).toBe(true);
    expect(closedEyes.visible).toBe(false);
    await mounted.unmount();
  });

  it('lowers ears, sticks tongue out, and closes eyes when petted', async () => {
    const mounted = await mountScene(<DogModel state="SITTING" />);
    const leftEar = findGroup(mounted.scene, 'LeftEarPivot');
    const rightEar = findGroup(mounted.scene, 'RightEarPivot');
    const tongue = findGroup(mounted.scene, 'TongueGroup');

    await mounted.frames(20, 0.05);
    const sittingEarZ = leftEar.rotation.z;
    expect(tongue.visible).toBe(false);

    await mounted.render(<DogModel state="PETTING" isPetted />);
    await mounted.frames(20, 0.05);

    // Ears go down (larger earRotZ magnitude and earRotX tilt).
    expect(leftEar.rotation.z).toBeGreaterThan(sittingEarZ + 0.3);
    expect(rightEar.rotation.z).toBeLessThan(-sittingEarZ - 0.3);
    expect(leftEar.rotation.x).toBeGreaterThan(DOG_POSE_TARGETS.SITTING.earRotX + 0.2);

    // Tongue sticks out and eyes close happily.
    expect(tongue.visible).toBe(true);
    expect(tongue.position.z).toBeGreaterThan(0.15);
    expect(areDogEyesClosed('PETTING', true)).toBe(true);
    expect(findGroup(mounted.scene, 'ClosedEyesGroup').visible).toBe(true);
    expect(findGroup(mounted.scene, 'OpenEyesGroup').visible).toBe(false);

    await mounted.unmount();
  });
});
