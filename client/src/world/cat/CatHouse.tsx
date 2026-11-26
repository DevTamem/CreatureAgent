import React from 'react';
import { CuboidCollider, RigidBody, interactionGroups } from '@react-three/rapier';
import { LAYER } from '../worldConfig.js';
import {
  CAT_HOUSE_CONFIG,
  CAT_HOUSE_FOOTPRINT,
  CAT_PALETTE,
  type CatVec3
} from './catTypes.js';
import { useToonGradient } from './useToonGradient.js';
import { ToonPart } from './ToonPart.js';

export { CAT_HOUSE_CONFIG };

const WORLD_GROUPS = interactionGroups(LAYER.WORLD, [LAYER.PLAYER]);

const CUSHION = '#c5f5a4';
const WOOD = '#e9b97f';
const ROOF = '#e07a5f';
const TRIM = '#fff4e0';
const BOWL = '#7bdff2';

const ROOF_ANGLE = 0.6;

/**
 * Cozy open-front A-frame cat house (front = local +Z) with a mint cushion, pitched roof,
 * paw nameplate and a small food bowl. The solid footprint blocks the player, while the cat
 * (a non-physical actor) walks to `sleepAnchorPosition` on the cushion.
 */
export function CatHouse({
  position = CAT_HOUSE_CONFIG.housePosition,
  rotationY = CAT_HOUSE_CONFIG.houseRotationY
}: {
  position?: CatVec3;
  rotationY?: number;
}): React.JSX.Element {
  const gradient = useToonGradient();
  const { halfX, halfZ, height } = CAT_HOUSE_FOOTPRINT;

  return (
    <RigidBody
      type="fixed"
      colliders={false}
      position={position as [number, number, number]}
      rotation={[0, rotationY, 0]}
      name="cat-house"
      userData={{ testId: 'world-cat-house' }}
    >
      <CuboidCollider
        args={[halfX, height / 2, halfZ]}
        position={[0, height / 2, 0]}
        collisionGroups={WORLD_GROUPS}
      />
      <group name="CatHouse">
        <ToonPart name="CatHouseCushion" color={CUSHION} gradient={gradient} position={[0, 0.04, 0]}>
          <cylinderGeometry args={[0.42, 0.44, 0.08, 20]} />
        </ToonPart>
        <group name="CatHouseShell">
          {/* Back wall + side walls */}
          <ToonPart color={WOOD} gradient={gradient} position={[0, 0.28, -0.47]}>
            <boxGeometry args={[1.0, 0.56, 0.06]} />
          </ToonPart>
          <ToonPart color={WOOD} gradient={gradient} position={[-0.47, 0.28, 0]}>
            <boxGeometry args={[0.06, 0.56, 0.94]} />
          </ToonPart>
          <ToonPart color={WOOD} gradient={gradient} position={[0.47, 0.28, 0]}>
            <boxGeometry args={[0.06, 0.56, 0.94]} />
          </ToonPart>
          {/* Pitched roof panels */}
          <ToonPart color={ROOF} gradient={gradient} position={[-0.35, 0.71, 0]} rotation={[0, 0, ROOF_ANGLE]}>
            <boxGeometry args={[0.85, 0.05, 1.1]} />
          </ToonPart>
          <ToonPart color={ROOF} gradient={gradient} position={[0.35, 0.71, 0]} rotation={[0, 0, -ROOF_ANGLE]}>
            <boxGeometry args={[0.85, 0.05, 1.1]} />
          </ToonPart>
          {/* Front lintel above the doorway + paw nameplate */}
          <ToonPart color={TRIM} gradient={gradient} position={[0, 0.5, 0.49]}>
            <boxGeometry args={[0.88, 0.14, 0.05]} />
          </ToonPart>
          <ToonPart color={TRIM} gradient={gradient} position={[0, 0.72, 0.5]}>
            <boxGeometry args={[0.32, 0.2, 0.03]} />
          </ToonPart>
          <ToonPart color={CAT_PALETTE.nose} gradient={gradient} outline={false} position={[0, 0.71, 0.53]}>
            <sphereGeometry args={[0.04, 10, 8]} />
          </ToonPart>
          {[-0.065, 0, 0.065].map((x) => (
            <ToonPart
              key={x}
              color={CAT_PALETTE.nose}
              gradient={gradient}
              outline={false}
              position={[x, 0.76, 0.53]}
            >
              <sphereGeometry args={[0.018, 8, 6]} />
            </ToonPart>
          ))}
        </group>
        {/* Food / water bowl beside the entrance */}
        <ToonPart name="CatHouseBowl" color={BOWL} gradient={gradient} position={[0.65, 0.04, 0.9]}>
          <cylinderGeometry args={[0.11, 0.08, 0.08, 14]} />
        </ToonPart>
      </group>
    </RigidBody>
  );
}

export default CatHouse;
