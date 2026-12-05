import React from 'react';
import { CuboidCollider, RigidBody, interactionGroups } from '@react-three/rapier';
import { LAYER } from '../worldConfig.js';
import {
  DOG_BED_CONFIG,
  DOG_BED_FOOTPRINT,
  DOG_PALETTE,
  type DogVec3
} from './dogTypes.js';
import { useToonGradient } from '../cat/useToonGradient.js';
import { ToonPart } from '../cat/ToonPart.js';

export { DOG_BED_CONFIG };

const WORLD_GROUPS = interactionGroups(LAYER.WORLD, [LAYER.PLAYER]);

const RIM = '#5c85d6';
const CUSHION = '#fff3db';
const BOWL = '#fbbf24';

/**
 * Cozy open-front cushioned dog bed (front = local +Z) with a bolster rim, soft cream cushion,
 * and a small water bowl beside it.
 */
export function DogBed({
  position = DOG_BED_CONFIG.bedPosition,
  rotationY = DOG_BED_CONFIG.bedRotationY
}: {
  position?: DogVec3;
  rotationY?: number;
}): React.JSX.Element {
  const gradient = useToonGradient();
  const { halfX, halfZ, height } = DOG_BED_FOOTPRINT;

  return (
    <RigidBody
      type="fixed"
      colliders={false}
      position={position as [number, number, number]}
      rotation={[0, rotationY, 0]}
      name="dog-bed"
      userData={{ testId: 'world-dog-bed' }}
    >
      <CuboidCollider
        args={[halfX, height / 2, halfZ]}
        position={[0, height / 2, 0]}
        collisionGroups={WORLD_GROUPS}
      />
      <group name="DogBed">
        {/* Soft inner cushion */}
        <ToonPart name="DogBedCushion" color={CUSHION} gradient={gradient} position={[0, 0.045, 0]}>
          <cylinderGeometry args={[0.42, 0.45, 0.09, 20]} />
        </ToonPart>
        {/* Bolster rim */}
        <ToonPart name="DogBedRim" color={RIM} gradient={gradient} position={[0, 0.1, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.46, 0.085, 10, 24]} />
        </ToonPart>
        {/* Small bone/tag accent on the front rim */}
        <ToonPart color={DOG_PALETTE.collarTag} gradient={gradient} outline={false} position={[0, 0.11, 0.54]}>
          <boxGeometry args={[0.14, 0.045, 0.025]} />
        </ToonPart>
        {/* Water bowl beside the bed */}
        <ToonPart name="DogBedBowl" color={BOWL} gradient={gradient} position={[0.62, 0.04, 0.35]}>
          <cylinderGeometry args={[0.11, 0.08, 0.08, 14]} />
        </ToonPart>
      </group>
    </RigidBody>
  );
}

export default DogBed;
