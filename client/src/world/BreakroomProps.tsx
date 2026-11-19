import React from 'react';
import { CuboidCollider, RigidBody, interactionGroups } from '@react-three/rapier';
import { Html } from '@react-three/drei';
import {
  BREAKROOM_BEANBAGS,
  BREAKROOM_COFFEE,
  BREAKROOM_WATER_COOLER,
  LAYER,
  PALETTE,
  type BreakroomBeanbagDef
} from './worldConfig.js';

export {
  PlayerBuffStore,
  playerBuffStore,
  triggerCoffeeMachineInteraction,
  type PlayerBuffSnapshot
} from './navGraph.js';

const WORLD_GROUPS = interactionGroups(LAYER.WORLD, [LAYER.PLAYER]);

const MUG_COLORS = ['#ff8fab', '#ffd166', '#7bdff2', '#95d5b2'] as const;

/**
 * Interactable Breakroom Coffee Maker & Espresso Bar (`breakroom-coffee-1`).
 * Pressing `E` plays the `brew` chime and activates a 30-second `+20%` walk speed buff.
 */
function CoffeeStationModel({ caffeinated = false }: { caffeinated?: boolean }): React.JSX.Element {
  const [w, h, d] = BREAKROOM_COFFEE.size;
  const counterH = 0.82;

  return (
    <RigidBody
      type="fixed"
      position={BREAKROOM_COFFEE.position}
      colliders={false}
      name={BREAKROOM_COFFEE.id}
      userData={{
        testId: `world-${BREAKROOM_COFFEE.id}`,
        interactableId: BREAKROOM_COFFEE.id,
        caffeinated
      }}
    >
      <CuboidCollider
        args={[w / 2, h / 2, d / 2]}
        position={[0, h / 2, 0]}
        collisionGroups={WORLD_GROUPS}
      />
      {/* Wooden cafe counter cabinet */}
      <mesh position={[0, counterH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, counterH, d]} />
        <meshStandardMaterial color={PALETTE.desk} flatShading />
      </mesh>
      {/* Warm countertop slab */}
      <mesh position={[0, counterH + 0.025, 0]} castShadow receiveShadow>
        <boxGeometry args={[w + 0.06, 0.05, d + 0.06]} />
        <meshStandardMaterial color={PALETTE.deskTop} flatShading />
      </mesh>

      {/* Cartoon Espresso Machine Chassis */}
      <group position={[-0.24, counterH + 0.05, -0.04]} name="world-coffee-machine-unit">
        {/* Main body */}
        <mesh position={[0, 0.22, 0]} castShadow>
          <boxGeometry args={[0.48, 0.44, 0.36]} />
          <meshStandardMaterial color="#e63946" flatShading />
        </mesh>
        {/* Upper brushed-metal warmer tray */}
        <mesh position={[0, 0.46, 0]} castShadow>
          <boxGeometry args={[0.5, 0.04, 0.38]} />
          <meshStandardMaterial color="#e5e7eb" flatShading />
        </mesh>
        {/* Grouphead & portafilter spout */}
        <mesh position={[0, 0.25, 0.19]}>
          <cylinderGeometry args={[0.065, 0.055, 0.08, 10]} />
          <meshStandardMaterial color="#374151" flatShading />
        </mesh>
        {/* Drip tray */}
        <mesh position={[0, 0.02, 0.16]}>
          <boxGeometry args={[0.42, 0.04, 0.14]} />
          <meshStandardMaterial color="#4b5563" flatShading />
        </mesh>
        {/* Glowing brew status LED */}
        <mesh position={[0.16, 0.34, 0.185]}>
          <sphereGeometry args={[0.022, 8, 6]} />
          <meshStandardMaterial
            color={caffeinated ? '#34d399' : '#fbbf24'}
            emissive={caffeinated ? '#10b981' : '#f59e0b'}
            emissiveIntensity={0.9}
          />
        </mesh>
        {/* Mug currently brewing under portafilter */}
        <mesh position={[0, 0.095, 0.17]} castShadow>
          <cylinderGeometry args={[0.045, 0.038, 0.11, 10]} />
          <meshStandardMaterial color="#fff4e0" flatShading />
        </mesh>
      </group>

      {/* Ceramic Coffee Mugs arranged on counter */}
      {MUG_COLORS.map((color, idx) => (
        <group
          key={color}
          position={[0.2 + (idx % 2) * 0.18, counterH + 0.105, -0.08 + Math.floor(idx / 2) * 0.18]}
        >
          <mesh castShadow>
            <cylinderGeometry args={[0.045, 0.04, 0.11, 10]} />
            <meshStandardMaterial color={color} flatShading />
          </mesh>
          <mesh position={[0, 0.048, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.038, 10]} />
            <meshBasicMaterial color="#3c1518" />
          </mesh>
        </group>
      ))}

      <Html position={[0, h + 0.35, 0]} center distanceFactor={6} zIndexRange={[10, 0]}>
        <div
          className="world-desk-label"
          data-testid="world-label-breakroom-coffee"
          data-caffeinated={caffeinated ? '1' : '0'}
        >
          <span>☕ Espresso Bar</span>
          <small>{caffeinated ? ' · ⚡ +20% Speed Active' : ' · Press [E] to Brew'}</small>
        </div>
      </Html>
    </RigidBody>
  );
}

/** Cartoon Water Cooler Dispenser (`breakroom-water-cooler-1`). */
function WaterCoolerModel(): React.JSX.Element {
  const [w, h, d] = BREAKROOM_WATER_COOLER.size;
  const standH = 0.86;

  return (
    <RigidBody
      type="fixed"
      position={BREAKROOM_WATER_COOLER.position}
      colliders={false}
      name={BREAKROOM_WATER_COOLER.id}
      userData={{
        testId: `world-${BREAKROOM_WATER_COOLER.id}`,
        propId: BREAKROOM_WATER_COOLER.id
      }}
    >
      <CuboidCollider
        args={[w / 2, h / 2, d / 2]}
        position={[0, h / 2, 0]}
        collisionGroups={WORLD_GROUPS}
      />
      {/* White dispenser cabinet */}
      <mesh position={[0, standH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w * 0.85, standH, d * 0.85]} />
        <meshStandardMaterial color="#f8fafc" flatShading />
      </mesh>
      {/* Recessed tap bay */}
      <mesh position={[0, standH * 0.68, d * 0.43]}>
        <boxGeometry args={[0.24, 0.18, 0.02]} />
        <meshStandardMaterial color="#cbd5e1" flatShading />
      </mesh>
      {/* Cold (blue) and Hot (red) spigots */}
      <mesh position={[-0.06, standH * 0.72, d * 0.45]}>
        <boxGeometry args={[0.035, 0.05, 0.035]} />
        <meshStandardMaterial color="#38bdf8" flatShading />
      </mesh>
      <mesh position={[0.06, standH * 0.72, d * 0.45]}>
        <boxGeometry args={[0.035, 0.05, 0.035]} />
        <meshStandardMaterial color="#ef4444" flatShading />
      </mesh>
      {/* Translucent blue water jug on top */}
      <mesh position={[0, standH + 0.24, 0]} castShadow>
        <cylinderGeometry args={[0.19, 0.17, 0.44, 12]} />
        <meshStandardMaterial
          color="#7dd3fc"
          transparent
          opacity={0.78}
          emissive="#38bdf8"
          emissiveIntensity={0.2}
          flatShading
        />
      </mesh>
    </RigidBody>
  );
}

/** Cozy low-poly beanbag chair where idle creatures lounge (`breakroom-beanbag-1`, `breakroom-beanbag-2`). */
function BeanbagModel({ def }: { def: BreakroomBeanbagDef }): React.JSX.Element {
  const rotY = (def.rotationDeg * Math.PI) / 180;
  return (
    <group
      position={def.position}
      rotation={[0, rotY, 0]}
      name={`world-${def.id}`}
      userData={{
        testId: `world-${def.id}`,
        beanbagId: def.id
      }}
    >
      {/* Squashy beanbag base cushion */}
      <mesh position={[0, def.height * 0.38, 0]} scale={[1, 0.55, 1.05]} castShadow receiveShadow>
        <icosahedronGeometry args={[def.radius, 1]} />
        <meshStandardMaterial color={def.color} flatShading />
      </mesh>
      {/* Seated center dimple cushion */}
      <mesh position={[0, def.height * 0.62, 0.05]} scale={[0.7, 0.28, 0.72]} receiveShadow>
        <sphereGeometry args={[def.radius, 10, 8]} />
        <meshStandardMaterial color={def.accentColor} flatShading />
      </mesh>
      {/* Supportive backrest puff */}
      <mesh position={[0, def.height * 0.85, -def.radius * 0.38]} scale={[0.72, 0.62, 0.55]} castShadow>
        <icosahedronGeometry args={[def.radius * 0.78, 1]} />
        <meshStandardMaterial color={def.color} flatShading />
      </mesh>
    </group>
  );
}

export interface BreakroomPropsProps {
  caffeinated?: boolean;
}

export function BreakroomProps({ caffeinated = false }: BreakroomPropsProps): React.JSX.Element {
  return (
    <group
      name="world-breakroom-props"
      userData={{
        testId: 'world-breakroom-props',
        beanbagCount: BREAKROOM_BEANBAGS.length,
        caffeinated
      }}
    >
      <CoffeeStationModel caffeinated={caffeinated} />
      <WaterCoolerModel />
      {BREAKROOM_BEANBAGS.map((beanbag) => (
        <BeanbagModel key={beanbag.id} def={beanbag} />
      ))}
    </group>
  );
}
