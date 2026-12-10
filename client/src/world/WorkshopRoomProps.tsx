import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, CylinderCollider, RigidBody, interactionGroups } from '@react-three/rapier';
import * as THREE from 'three';
import type { Agent, Desk, Task } from '@creature/shared';
import { ObjectLabel } from './ObjectLabel.js';
import {
  LAYER,
  WORKSHOP_CORNER_PLANTS,
  WORKSHOP_CRAFT_BENCH,
  WORKSHOP_HIRING_BOARD,
  WORKSHOP_TROPHY_CASE,
  WORKSHOP_WARDROBE_STAGE
} from './worldConfig.js';
import {
  DEFAULT_CREATURE_WEARABLES,
  getCreatureSpeciesVisualSpec,
  resolveCreatureWearables
} from './workstationBinding.js';
import {
  CreatureEyewear,
  CreatureHandheld,
  CreatureHeadwear,
  CreatureNeckwear
} from './personalization/CreatureWearables.js';
import { SoftBoxGeometry, ToonMaterial } from './toon/toonStyle.js';
import {
  computeWorkshopTrophies,
  type WorkshopTrophyProgress
} from './workshopTrophies.js';

const WORLD_GROUPS = interactionGroups(LAYER.WORLD, [LAYER.PLAYER]);

const WARM_OAK = '#b87d4b';
const DARK_OAK = '#7c4d2b';
const CREAM_TRIM = '#fff7eb';
const BRASS = '#f4b942';

/**
 * 3D Wardrobe & Fitting Stage: circular wooden turntable displaying the featured
 * creature (with equipped wearables), arched illuminated vanity mirror, and hat rack.
 */
function WardrobeFittingStage({
  featuredAgent
}: {
  featuredAgent: Agent | null;
}): React.JSX.Element {
  const turntableRef = useRef<THREE.Group>(null);
  const [px, py, pz] = WORKSHOP_WARDROBE_STAGE.position;
  const [w, h, d] = WORKSHOP_WARDROBE_STAGE.size;

  const speciesVisuals = useMemo(
    () =>
      getCreatureSpeciesVisualSpec(
        featuredAgent?.speciesId ?? 'species-fox',
        featuredAgent?.appearanceId ?? 'default'
      ),
    [featuredAgent?.speciesId, featuredAgent?.appearanceId]
  );

  const wearables = useMemo(
    () => resolveCreatureWearables(featuredAgent?.wearables ?? DEFAULT_CREATURE_WEARABLES),
    [featuredAgent?.wearables]
  );

  useFrame((_, dt) => {
    if (turntableRef.current) {
      turntableRef.current.rotation.y += dt * 0.45;
    }
  });

  const bulbOffsets: readonly [number, number][] = [
    [-0.56, 0.72],
    [-0.56, 1.15],
    [-0.56, 1.58],
    [-0.3, 1.88],
    [0, 1.94],
    [0.3, 1.88],
    [0.56, 1.58],
    [0.56, 1.15],
    [0.56, 0.72]
  ];

  return (
    <RigidBody
      type="fixed"
      position={[px, py, pz]}
      colliders={false}
      name={WORKSHOP_WARDROBE_STAGE.id}
      userData={{
        testId: `world-${WORKSHOP_WARDROBE_STAGE.id}`,
        featuredAgentId: featuredAgent?.id ?? null
      }}
    >
      <CuboidCollider
        args={[w / 2, h / 2, d / 2]}
        position={[0, h / 2, 0]}
        collisionGroups={WORLD_GROUPS}
      />

      {/* Base wooden stage platform */}
      <mesh position={[0, 0.08, 0.1]} castShadow receiveShadow>
        <SoftBoxGeometry args={[2.3, 0.16, 1.35]} />
        <ToonMaterial color={DARK_OAK} />
      </mesh>

      {/* Circular rotating turntable dais */}
      <mesh position={[-0.18, 0.2, 0.18]} castShadow receiveShadow>
        <cylinderGeometry args={[0.56, 0.62, 0.1, 28]} />
        <ToonMaterial color={WARM_OAK} />
      </mesh>
      <mesh position={[-0.18, 0.252, 0.18]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.56, 0.022, 10, 28]} />
        <ToonMaterial color={BRASS} outline={false} />
      </mesh>

      {/* Slowly spinning featured creature showcase figurine */}
      <group ref={turntableRef} position={[-0.18, 0.26, 0.18]} name="workshop-turntable-creature">
        {/* Squishy bean body */}
        <mesh position={[0, 0.34, 0]} castShadow>
          <sphereGeometry args={[0.26, 20, 16]} />
          <ToonMaterial color={speciesVisuals.primaryColor} />
        </mesh>
        {/* Belly patch */}
        <mesh position={[0, 0.3, 0.19]}>
          <sphereGeometry args={[0.14, 14, 12]} />
          <ToonMaterial color={speciesVisuals.surfaceColor} outline={false} />
        </mesh>
        {/* Head */}
        <mesh position={[0, 0.64, 0]} castShadow>
          <sphereGeometry args={[0.21, 20, 16]} />
          <ToonMaterial color={speciesVisuals.primaryColor} />
        </mesh>
        {/* Cute ears */}
        <mesh position={[-0.13, 0.84, 0]} rotation={[0, 0, 0.25]} castShadow>
          <coneGeometry args={[0.075, 0.16, 10]} />
          <ToonMaterial color={speciesVisuals.primaryColor} />
        </mesh>
        <mesh position={[0.13, 0.84, 0]} rotation={[0, 0, -0.25]} castShadow>
          <coneGeometry args={[0.075, 0.16, 10]} />
          <ToonMaterial color={speciesVisuals.primaryColor} />
        </mesh>
        {/* Googly cartoon eyes */}
        <mesh position={[-0.075, 0.67, 0.185]}>
          <sphereGeometry args={[0.042, 12, 10]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <mesh position={[-0.075, 0.67, 0.218]}>
          <sphereGeometry args={[0.022, 10, 8]} />
          <meshBasicMaterial color="#14121f" />
        </mesh>
        <mesh position={[0.075, 0.67, 0.185]}>
          <sphereGeometry args={[0.042, 12, 10]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <mesh position={[0.075, 0.67, 0.218]}>
          <sphereGeometry args={[0.022, 10, 8]} />
          <meshBasicMaterial color="#14121f" />
        </mesh>

        {/* Equipped wearables rendered directly on the showcase creature */}
        <group position={[0, 0.84, 0]} scale={0.78}>
          <CreatureHeadwear headwear={wearables.headwear} />
        </group>
        <group position={[0, 0.66, 0.19]} scale={0.78}>
          <CreatureEyewear eyewear={wearables.eyewear} />
        </group>
        <group position={[0, 0.49, 0.04]} scale={0.78}>
          <CreatureNeckwear neckwear={wearables.neckwear} />
        </group>
        <group position={[0.24, 0.36, 0.1]} scale={0.78}>
          <CreatureHandheld handheld={wearables.handheld} />
        </group>
      </group>

      {/* Studio vanity mirror backdrop behind the turntable */}
      <group position={[-0.18, 0, -0.45]}>
        <mesh position={[0, 1.15, 0]} castShadow>
          <SoftBoxGeometry args={[1.32, 1.85, 0.1]} />
          <ToonMaterial color={CREAM_TRIM} />
        </mesh>
        {/* Reflective pastel mirror surface */}
        <mesh position={[0, 1.15, 0.056]}>
          <planeGeometry args={[1.04, 1.56]} />
          <meshBasicMaterial color="#dbeafe" />
        </mesh>
        {/* Subtle diagonal mirror shine strips */}
        <mesh position={[-0.18, 1.32, 0.059]} rotation={[0, 0, -0.45]}>
          <planeGeometry args={[0.14, 0.72]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.45} />
        </mesh>
        {/* Warm Hollywood vanity bulbs */}
        {bulbOffsets.map(([bx, by], i) => (
          <mesh key={i} position={[bx, by, 0.07]}>
            <sphereGeometry args={[0.042, 10, 8]} />
            <ToonMaterial color="#fffbeb" emissive="#fde68a" emissiveIntensity={0.95} outline={false} />
          </mesh>
        ))}
      </group>

      {/* Wooden hat & accessory display rack on the right side of the stage */}
      <group position={[0.84, 0.16, 0.08]}>
        <mesh position={[0, 0.72, 0]} castShadow>
          <cylinderGeometry args={[0.04, 0.05, 1.44, 12]} />
          <ToonMaterial color={DARK_OAK} />
        </mesh>
        <mesh position={[0, 1.32, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.025, 0.025, 0.44, 10]} />
          <ToonMaterial color={BRASS} outline={false} />
        </mesh>
        {/* Display wizard hat sample */}
        <mesh position={[-0.16, 1.42, 0]} castShadow>
          <coneGeometry args={[0.11, 0.24, 12]} />
          <ToonMaterial color="#7c3aed" />
        </mesh>
        {/* Display bowler / top hat sample */}
        <mesh position={[0.16, 1.4, 0]} castShadow>
          <cylinderGeometry args={[0.09, 0.1, 0.16, 12]} />
          <ToonMaterial color="#f59e0b" />
        </mesh>
        {/* Cozy red scarf draped on lower peg */}
        <mesh position={[0, 0.96, 0.06]} castShadow>
          <SoftBoxGeometry args={[0.14, 0.34, 0.06]} />
          <ToonMaterial color="#ef4444" />
        </mesh>
      </group>

      <ObjectLabel position={[0, 2.32, 0.1]} roomId="workshop">
        {featuredAgent ? `🎩 Wardrobe: ${featuredAgent.name} [E]` : '🎩 Wardrobe Stage [E]'}
      </ObjectLabel>
    </RigidBody>
  );
}

/**
 * Individual cel-shaded 3D trophy piece inside the Trophy Gallery cabinet.
 */
function TrophyModel({
  trophy,
  position,
  slotIndex
}: {
  trophy: WorkshopTrophyProgress;
  position: [number, number, number];
  slotIndex: number;
}): React.JSX.Element {
  const trophyRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (!trophyRef.current || !trophy.unlocked) return;
    const t = clock.getElapsedTime();
    trophyRef.current.rotation.y = Math.sin(t * 0.9 + slotIndex * 1.1) * 0.35;
    trophyRef.current.position.y = position[1] + 0.08 + Math.sin(t * 2.1 + slotIndex) * 0.015;
  });

  const color = trophy.unlocked ? trophy.color : '#94a3b8';
  const emissive = trophy.unlocked ? trophy.color : '#000000';
  const emissiveIntensity = trophy.unlocked ? 0.22 : 0;

  return (
    <group
      name={`workshop-trophy-${trophy.id}`}
      userData={{ trophyId: trophy.id, unlocked: trophy.unlocked }}
    >
      {/* Display plinth */}
      <mesh position={[position[0], position[1] + 0.035, position[2]]} castShadow>
        <SoftBoxGeometry args={[0.24, 0.07, 0.24]} />
        <ToonMaterial color={trophy.unlocked ? '#334155' : '#64748b'} outline={false} />
      </mesh>
      {/* Brass nameplate */}
      <mesh position={[position[0] - 0.123, position[1] + 0.035, position[2]]}>
        <boxGeometry args={[0.01, 0.032, 0.14]} />
        <meshBasicMaterial color={trophy.unlocked ? BRASS : '#94a3b8'} />
      </mesh>

      <group ref={trophyRef} position={[position[0], position[1] + 0.08, position[2]]}>
        {trophy.shape === 'cup' && (
          <group>
            <mesh position={[0, 0.06, 0]}>
              <cylinderGeometry args={[0.04, 0.07, 0.12, 12]} />
              <ToonMaterial color={color} emissive={emissive} emissiveIntensity={emissiveIntensity} />
            </mesh>
            <mesh position={[0, 0.18, 0]}>
              <cylinderGeometry args={[0.11, 0.065, 0.15, 14]} />
              <ToonMaterial color={color} emissive={emissive} emissiveIntensity={emissiveIntensity} />
            </mesh>
          </group>
        )}
        {trophy.shape === 'crest' && (
          <mesh position={[0, 0.15, 0]} rotation={[0, Math.PI / 4, 0]}>
            <octahedronGeometry args={[0.13, 0]} />
            <ToonMaterial color={color} emissive={emissive} emissiveIntensity={emissiveIntensity} />
          </mesh>
        )}
        {trophy.shape === 'star' && (
          <group position={[0, 0.16, 0]}>
            <mesh>
              <dodecahedronGeometry args={[0.12, 0]} />
              <ToonMaterial color={color} emissive={emissive} emissiveIntensity={emissiveIntensity} />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.15, 0.02, 8, 20]} />
              <ToonMaterial color={trophy.accentColor} outline={false} />
            </mesh>
          </group>
        )}
        {trophy.shape === 'crown' && (
          <group position={[0, 0.12, 0]}>
            <mesh>
              <cylinderGeometry args={[0.11, 0.095, 0.11, 14]} />
              <ToonMaterial color={color} emissive={emissive} emissiveIntensity={emissiveIntensity} />
            </mesh>
            {[-0.07, 0, 0.07].map((dz, idx) => (
              <mesh key={idx} position={[0, 0.09, dz]}>
                <coneGeometry args={[0.032, 0.08, 8]} />
                <ToonMaterial color={BRASS} outline={false} />
              </mesh>
            ))}
          </group>
        )}
        {trophy.shape === 'globe' && (
          <group position={[0, 0.16, 0]}>
            <mesh>
              <sphereGeometry args={[0.11, 16, 14]} />
              <ToonMaterial color={color} emissive={emissive} emissiveIntensity={emissiveIntensity} />
            </mesh>
            <mesh rotation={[0.5, 0, 0.35]}>
              <torusGeometry args={[0.155, 0.016, 8, 24]} />
              <ToonMaterial color={BRASS} outline={false} />
            </mesh>
          </group>
        )}
        {trophy.shape === 'plant' && (
          <group>
            <mesh position={[0, 0.065, 0]}>
              <cylinderGeometry args={[0.085, 0.065, 0.12, 12]} />
              <ToonMaterial color={color} emissive={emissive} emissiveIntensity={emissiveIntensity} />
            </mesh>
            <mesh position={[0, 0.18, 0]}>
              <sphereGeometry args={[0.095, 12, 10]} />
              <ToonMaterial color={trophy.unlocked ? '#22c55e' : '#94a3b8'} />
            </mesh>
          </group>
        )}
      </group>
    </group>
  );
}

/**
 * Dynamic Trophy & Milestone Gallery along the East wall of the Workshop.
 */
function TrophyGalleryCabinet({
  trophies
}: {
  trophies: readonly WorkshopTrophyProgress[];
}): React.JSX.Element {
  const [px, py, pz] = WORKSHOP_TROPHY_CASE.position;
  const [w, h, d] = WORKSHOP_TROPHY_CASE.size;
  const unlockedCount = trophies.filter((t) => t.unlocked).length;

  const slotCoords: readonly [number, number, number][] = [
    [-0.05, 1.32, -1.02],
    [-0.05, 1.32, 0.0],
    [-0.05, 1.32, 1.02],
    [-0.05, 0.72, -1.02],
    [-0.05, 0.72, 0.0],
    [-0.05, 0.72, 1.02]
  ];

  return (
    <RigidBody
      type="fixed"
      position={[px, py, pz]}
      colliders={false}
      name={WORKSHOP_TROPHY_CASE.id}
      userData={{
        testId: `world-${WORKSHOP_TROPHY_CASE.id}`,
        unlockedCount,
        totalCount: trophies.length
      }}
    >
      <CuboidCollider
        args={[w / 2, h / 2, d / 2]}
        position={[0, h / 2, 0]}
        collisionGroups={WORLD_GROUPS}
      />

      {/* Cabinet back panel, base credenza, and crown */}
      <mesh position={[0.32, h / 2, 0]} castShadow receiveShadow>
        <SoftBoxGeometry args={[0.12, h, d]} />
        <ToonMaterial color={DARK_OAK} />
      </mesh>
      <mesh position={[0, 0.34, 0]} castShadow receiveShadow>
        <SoftBoxGeometry args={[w, 0.68, d]} />
        <ToonMaterial color={WARM_OAK} />
      </mesh>
      <mesh position={[0, h - 0.09, 0]} castShadow>
        <SoftBoxGeometry args={[w + 0.04, 0.18, d + 0.06]} />
        <ToonMaterial color={DARK_OAK} />
      </mesh>
      {/* Side pillars */}
      <mesh position={[0, h / 2, -d / 2 + 0.06]} castShadow>
        <SoftBoxGeometry args={[w, h, 0.12]} />
        <ToonMaterial color={WARM_OAK} />
      </mesh>
      <mesh position={[0, h / 2, d / 2 - 0.06]} castShadow>
        <SoftBoxGeometry args={[w, h, 0.12]} />
        <ToonMaterial color={WARM_OAK} />
      </mesh>
      {/* Middle display shelf */}
      <mesh position={[0.02, 1.29, 0]} receiveShadow>
        <SoftBoxGeometry args={[w - 0.14, 0.06, d - 0.24]} />
        <ToonMaterial color={CREAM_TRIM} outline={false} />
      </mesh>
      {/* Warm overhead gallery spotlight bar */}
      <mesh position={[-0.08, h - 0.2, 0]}>
        <boxGeometry args={[0.08, 0.035, d - 0.4]} />
        <ToonMaterial color="#fffbeb" emissive="#fde68a" emissiveIntensity={1.1} outline={false} />
      </mesh>

      {/* 6 Dynamic 3D Trophy Slots */}
      {trophies.slice(0, 6).map((trophy, idx) => (
        <TrophyModel
          key={trophy.id}
          trophy={trophy}
          position={slotCoords[idx]!}
          slotIndex={idx}
        />
      ))}

      {/* Front clear display glass pane */}
      <mesh position={[-w / 2 + 0.03, 1.38, 0]}>
        <boxGeometry args={[0.015, 1.32, d - 0.26]} />
        <meshBasicMaterial color="#e0f2fe" transparent opacity={0.18} depthWrite={false} />
      </mesh>

      <ObjectLabel position={[-0.15, h + 0.26, 0]} roomId="workshop">
        {`🏆 Trophy Gallery (${unlockedCount}/${trophies.length}) [E]`}
      </ObjectLabel>
    </RigidBody>
  );
}

/**
 * Craft Workbench & Desk Decor Showcase along the South wall of the Workshop.
 */
function CraftWorkbench(): React.JSX.Element {
  const [px, py, pz] = WORKSHOP_CRAFT_BENCH.position;
  const [w, h, d] = WORKSHOP_CRAFT_BENCH.size;

  return (
    <RigidBody
      type="fixed"
      position={[px, py, pz]}
      colliders={false}
      name={WORKSHOP_CRAFT_BENCH.id}
      userData={{ testId: `world-${WORKSHOP_CRAFT_BENCH.id}` }}
    >
      <CuboidCollider
        args={[w / 2, h / 2, d / 2]}
        position={[0, h / 2, 0]}
        collisionGroups={WORLD_GROUPS}
      />

      {/* Workbench legs & lower supply shelf */}
      {[-w / 2 + 0.12, w / 2 - 0.12].map((lx) =>
        [-d / 2 + 0.12, d / 2 - 0.12].map((lz) => (
          <mesh key={`${lx}_${lz}`} position={[lx, 0.42, lz]} castShadow>
            <SoftBoxGeometry args={[0.1, 0.84, 0.1]} />
            <ToonMaterial color={DARK_OAK} />
          </mesh>
        ))
      )}
      <mesh position={[0, 0.24, 0]} receiveShadow>
        <SoftBoxGeometry args={[w - 0.24, 0.06, d - 0.22]} />
        <ToonMaterial color={WARM_OAK} />
      </mesh>
      {/* Heavy butcher-block tabletop */}
      <mesh position={[0, 0.87, 0]} castShadow receiveShadow>
        <SoftBoxGeometry args={[w, 0.08, d]} />
        <ToonMaterial color="#d49a6a" />
      </mesh>

      {/* Cutting / blueprint craft mat on top */}
      <mesh position={[-0.35, 0.916, -0.02]}>
        <boxGeometry args={[0.95, 0.012, 0.56]} />
        <ToonMaterial color="#0ea5e9" outline={false} />
      </mesh>
      {/* Miniature desk decor samples: succulent pot, coffee mug, pastel keyboard, rubber duck */}
      <group position={[0.45, 0.91, -0.04]}>
        {/* Mini potted plant */}
        <mesh position={[-0.2, 0.07, 0]} castShadow>
          <cylinderGeometry args={[0.075, 0.06, 0.12, 12]} />
          <ToonMaterial color="#ea580c" />
        </mesh>
        <mesh position={[-0.2, 0.17, 0]} castShadow>
          <sphereGeometry args={[0.085, 12, 10]} />
          <ToonMaterial color="#22c55e" />
        </mesh>
        {/* Mini pastel mechanical keyboard */}
        <mesh position={[0.24, 0.022, 0.04]} castShadow>
          <SoftBoxGeometry args={[0.38, 0.036, 0.16]} />
          <ToonMaterial color="#f472b6" />
        </mesh>
        {/* Colorful paint jars */}
        {(['#ef4444', '#facc15', '#38bdf8'] as const).map((jarColor, idx) => (
          <mesh key={jarColor} position={[0.56 + idx * 0.11, 0.06, -0.14]} castShadow>
            <cylinderGeometry args={[0.038, 0.038, 0.11, 10]} />
            <ToonMaterial color={jarColor} />
          </mesh>
        ))}
      </group>

      {/* Vertical tool pegboard backing on South edge (+Z) */}
      <mesh position={[0, 1.42, d / 2 - 0.05]} castShadow>
        <SoftBoxGeometry args={[w - 0.1, 0.98, 0.07]} />
        <ToonMaterial color="#f3d5b5" />
      </mesh>
      {/* Decorative cartoon tools mounted on pegboard */}
      <mesh position={[-0.75, 1.5, d / 2 - 0.11]} rotation={[0, 0, 0.2]}>
        <SoftBoxGeometry args={[0.07, 0.36, 0.035]} />
        <ToonMaterial color="#64748b" outline={false} />
      </mesh>
      <mesh position={[-0.35, 1.48, d / 2 - 0.11]}>
        <SoftBoxGeometry args={[0.32, 0.06, 0.035]} />
        <ToonMaterial color="#f59e0b" outline={false} />
      </mesh>
      <mesh position={[0.25, 1.52, d / 2 - 0.11]}>
        <SoftBoxGeometry args={[0.24, 0.24, 0.03]} />
        <ToonMaterial color="#a855f7" outline={false} />
      </mesh>
      <mesh position={[0.72, 1.48, d / 2 - 0.11]} rotation={[0, 0, -0.25]}>
        <SoftBoxGeometry args={[0.08, 0.34, 0.035]} />
        <ToonMaterial color="#ef4444" outline={false} />
      </mesh>

      <ObjectLabel position={[0, h + 0.22, -0.1]} roomId="workshop">
        🎨 Desk Decor Bench [E]
      </ObjectLabel>
    </RigidBody>
  );
}

/**
 * Hiring & Blueprint Bulletin Board on the North-West Workshop wall.
 */
function HiringBulletinBoard({
  activeAgentCount
}: {
  activeAgentCount: number;
}): React.JSX.Element {
  const [px, py, pz] = WORKSHOP_HIRING_BOARD.position;
  const [w, h] = WORKSHOP_HIRING_BOARD.size;

  const pinCards: readonly { x: number; y: number; color: string; rot: number }[] = [
    { x: -0.68, y: 0.12, color: '#fef08a', rot: 0.06 },
    { x: -0.18, y: 0.18, color: '#bfdbfe', rot: -0.05 },
    { x: 0.32, y: 0.1, color: '#fbcfe8', rot: 0.04 },
    { x: 0.72, y: 0.16, color: '#bbf7d0', rot: -0.07 },
    { x: -0.45, y: -0.28, color: '#fed7aa', rot: -0.04 },
    { x: 0.12, y: -0.26, color: '#e9d5ff', rot: 0.05 },
    { x: 0.62, y: -0.28, color: '#fef9c3', rot: -0.03 }
  ];

  return (
    <group
      position={[px, py, pz]}
      name={WORKSHOP_HIRING_BOARD.id}
      userData={{ testId: `world-${WORKSHOP_HIRING_BOARD.id}`, activeAgentCount }}
    >
      {/* Oak frame */}
      <mesh castShadow>
        <SoftBoxGeometry args={[w + 0.12, h + 0.12, 0.08]} />
        <ToonMaterial color={DARK_OAK} />
      </mesh>
      {/* Warm corkboard interior */}
      <mesh position={[0, 0, 0.042]}>
        <boxGeometry args={[w, h, 0.02]} />
        <ToonMaterial color="#c9935b" outline={false} />
      </mesh>
      {/* Glowing header sign */}
      <mesh position={[0, h / 2 + 0.16, 0.03]}>
        <SoftBoxGeometry args={[1.05, 0.22, 0.06]} />
        <ToonMaterial color="#fde68a" emissive="#f59e0b" emissiveIntensity={0.65} />
      </mesh>
      {/* Pinned polaroids & sketches */}
      {pinCards.map((card, idx) => (
        <group key={idx} position={[card.x, card.y, 0.06]} rotation={[0, 0, card.rot]}>
          <mesh>
            <boxGeometry args={[0.34, 0.3, 0.012]} />
            <ToonMaterial color={card.color} outline={false} />
          </mesh>
          <mesh position={[0, 0.12, 0.012]}>
            <sphereGeometry args={[0.022, 8, 8]} />
            <meshBasicMaterial color="#ef4444" />
          </mesh>
        </group>
      ))}
      {/* Wooden ledge below board */}
      <mesh position={[0, -h / 2 - 0.08, 0.12]} castShadow>
        <SoftBoxGeometry args={[w + 0.12, 0.06, 0.2]} />
        <ToonMaterial color={WARM_OAK} />
      </mesh>

      <ObjectLabel position={[0, h / 2 + 0.48, 0.1]} roomId="workshop">
        {`✨ Hiring Board (${activeAgentCount} active) [E]`}
      </ObjectLabel>
    </group>
  );
}

/**
 * Corner terracotta planter accents inside the Workshop.
 */
function WorkshopPlanter({
  id,
  position,
  radius
}: {
  id: string;
  position: readonly [number, number, number];
  radius: number;
}): React.JSX.Element {
  return (
    <RigidBody
      type="fixed"
      position={[position[0], position[1], position[2]]}
      colliders={false}
      name={id}
    >
      <CylinderCollider args={[0.55, radius]} position={[0, 0.55, 0]} collisionGroups={WORLD_GROUPS} />
      <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[radius * 0.82, radius * 0.62, 0.48, 14]} />
        <ToonMaterial color="#d97742" />
      </mesh>
      <mesh position={[0, 0.68, 0]} castShadow>
        <sphereGeometry args={[radius * 0.95, 14, 12]} />
        <ToonMaterial color="#2f9e44" />
      </mesh>
      <mesh position={[0.1, 0.94, 0.05]} castShadow>
        <sphereGeometry args={[radius * 0.62, 12, 10]} />
        <ToonMaterial color="#51cf66" />
      </mesh>
    </RigidBody>
  );
}

export interface WorkshopRoomPropsInput {
  agents?: readonly Agent[];
  tasks?: readonly Task[];
  desks?: readonly Desk[];
}

/**
 * Complete 3D Creature Workshop & Trophy Gallery room props.
 */
export function WorkshopRoomProps({
  agents = [],
  tasks = [],
  desks = []
}: WorkshopRoomPropsInput): React.JSX.Element {
  const activeAgents = useMemo(() => agents.filter((a) => !a.archivedAt), [agents]);
  const featuredAgent = activeAgents[0] ?? null;
  const trophies = useMemo(
    () => computeWorkshopTrophies(agents, tasks, desks),
    [agents, tasks, desks]
  );

  return (
    <group name="workshop-room-props" userData={{ testId: 'workshop-room-props' }}>
      {/* Warm woven studio rug in the center of the Workshop floor */}
      <mesh position={[13.0, 0.012, -3.0]} receiveShadow>
        <boxGeometry args={[4.6, 0.018, 2.8]} />
        <ToonMaterial color="#f6bd60" outline={false} />
      </mesh>
      <mesh position={[13.0, 0.016, -3.0]} receiveShadow>
        <boxGeometry args={[4.1, 0.014, 2.3]} />
        <ToonMaterial color="#f5cac3" outline={false} />
      </mesh>

      <WardrobeFittingStage featuredAgent={featuredAgent} />
      <TrophyGalleryCabinet trophies={trophies} />
      <CraftWorkbench />
      <HiringBulletinBoard activeAgentCount={activeAgents.length} />

      {WORKSHOP_CORNER_PLANTS.map((plant) => (
        <WorkshopPlanter
          key={plant.id}
          id={plant.id}
          position={plant.position}
          radius={plant.radius}
        />
      ))}
    </group>
  );
}
