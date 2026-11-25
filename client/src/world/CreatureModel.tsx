import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import type { CreatureWearables as CreatureWearablesType } from '@creature/shared';
import {
  resolveCreatureWearables,
  type CreaturePostureSpec,
  type CreatureSpeciesVisualSpec
} from './workstationBinding.js';
import {
  CreatureHeadwear,
  CreatureEyewear,
  CreatureNeckwear,
  CreatureHandheld
} from './personalization/CreatureWearables.js';
import type { Vec3 } from './worldConfig.js';
import { BREAKROOM_TV } from './worldConfig.js';
import { blinkOpenness, lookAroundYaw, questionPulse, seedFromId } from './feedback.js';
import {
  computeBreakroomTvHeadOrientation,
  computeCreatureWalkWobble,
  isPatioNodeId,
  type BreakroomActivityPosture,
  type CreatureAutonomousState,
  type CreatureNavMachineState,
  type NavNodeId
} from './navGraph.js';
import type { TvChannelId } from './tv/TvChannelManager.js';

export interface CreatureModelProps {
  agentId: string;
  seatPosition: Vec3;
  rotationRad: number;
  speciesVisuals: CreatureSpeciesVisualSpec;
  posture: CreaturePostureSpec;
  wearables?: CreatureWearablesType;
  autonomousState?: CreatureAutonomousState;
  breakroomPosture?: BreakroomActivityPosture | null;
  targetNodeId?: NavNodeId;
  tvChannelId?: TvChannelId;
  liveNavRef?: React.MutableRefObject<Map<string, CreatureNavMachineState>>;
}

/**
 * Low-poly cartoon creature character seated at a workstation, walking along navGraph waypoints,
 * lounging on a Breakroom beanbag, holding an espresso cup, or attending a Conference Room meeting.
 * Uses only declarative R3F primitive meshes and ref-based transform updates so rendering
 * never leaks geometries/materials or impacts backend/socket performance.
 */
export function CreatureModel({
  agentId,
  seatPosition,
  rotationRad,
  speciesVisuals,
  posture,
  wearables,
  autonomousState = 'WORKING',
  breakroomPosture = null,
  targetNodeId,
  tvChannelId = 'cctv',
  liveNavRef
}: CreatureModelProps): React.JSX.Element {
  const rootRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Mesh>(null);
  const rightLegRef = useRef<THREE.Mesh>(null);
  const coffeeMugRef = useRef<THREE.Group>(null);
  const indicatorRef = useRef<THREE.Group>(null);
  const leftEyeRef = useRef<THREE.Mesh>(null);
  const rightEyeRef = useRef<THREE.Mesh>(null);
  const seed = seedFromId(agentId);
  const effectiveWearables = resolveCreatureWearables(wearables);
  const isComponentWalking = autonomousState === 'TRANSITIONING';

  const { primaryColor, surfaceColor, earStyle, tailStyle, hasWings, hasBeak, hasHeadProp } =
    speciesVisuals;

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const root = rootRef.current;
    const torso = torsoRef.current;
    const head = headRef.current;
    const leftArm = leftArmRef.current;
    const rightArm = rightArmRef.current;
    const leftLeg = leftLegRef.current;
    const rightLeg = rightLegRef.current;
    const mug = coffeeMugRef.current;
    const ind = indicatorRef.current;
    const leftEye = leftEyeRef.current;
    const rightEye = rightEyeRef.current;

    const liveNav = liveNavRef?.current.get(agentId);
    const activeState = liveNav?.state ?? autonomousState;
    const activeNodeId = liveNav?.currentNodeId ?? liveNav?.targetNodeId ?? targetNodeId;
    const isOnPatio = isPatioNodeId(activeNodeId);
    const activeBreakroomPosture = liveNav?.breakroomPosture ?? breakroomPosture;
    const isWalking = activeState === 'TRANSITIONING';
    const isBreakroom = activeState === 'IDLE_BREAKROOM';
    const isLounge = isBreakroom && activeBreakroomPosture === 'lounge';
    const isLeaning = isBreakroom && activeBreakroomPosture === 'leaning';
    const isHoldingCoffee =
      isBreakroom && (activeBreakroomPosture === 'holding_coffee' || isOnPatio);
    const wobble = computeCreatureWalkWobble(t);
    const activePos = liveNav?.position ?? seatPosition;
    const activeRot = liveNav?.rotationRad ?? rotationRad;

    if (root) {
      root.position.set(activePos[0], activePos[1], activePos[2]);
      root.rotation.y = activeRot;
      root.userData.autonomousState = activeState;
      root.userData.breakroomPosture = activeBreakroomPosture;
      root.userData.isOnPatio = isOnPatio;
      root.userData.isLeaning = isLeaning;
      root.userData.hasCoffeeMug =
        effectiveWearables.handheld === 'none' && (isBreakroom || isOnPatio);
      root.userData.isWalking = isWalking;
      root.userData.tvChannelId = tvChannelId;
      root.userData.wearables = effectiveWearables;
    }

    if (mug) {
      mug.visible =
        effectiveWearables.handheld === 'none' && (isBreakroom || isOnPatio);
    }

    // Blinking runs in every state (alive, not state-specific); synchronized when watching TV in the Breakroom.
    if (leftEye && rightEye) {
      const blinkSeed = isBreakroom && !isOnPatio && tvChannelId !== 'off' ? 0.25 : seed;
      const open = blinkOpenness(t, blinkSeed) * (posture.status === 'working' ? 0.85 : 1);
      leftEye.scale.y = open;
      rightEye.scale.y = open;
    }

    if (leftLeg && rightLeg) {
      if (isWalking) {
        leftLeg.position.set(-0.11, 0.34, 0.04 + wobble * 0.06);
        rightLeg.position.set(0.11, 0.34, 0.04 - wobble * 0.06);
        leftLeg.rotation.x = wobble * 0.45;
        rightLeg.rotation.x = -wobble * 0.45;
      } else if (isLounge) {
        leftLeg.position.set(-0.12, 0.36, 0.18);
        rightLeg.position.set(0.12, 0.36, 0.18);
        leftLeg.rotation.x = -0.25;
        rightLeg.rotation.x = -0.25;
      } else if (isLeaning) {
        leftLeg.position.set(-0.12, 0.48, 0.06);
        rightLeg.position.set(0.12, 0.48, 0.14);
        leftLeg.rotation.x = 0.08;
        rightLeg.rotation.x = -0.12;
      } else {
        leftLeg.position.set(-0.11, 0.5, 0.12);
        rightLeg.position.set(0.11, 0.5, 0.12);
        leftLeg.rotation.x = 0;
        rightLeg.rotation.x = 0;
      }
    }

    if (torso) {
      let bobY = 0;
      if (isWalking) {
        bobY = Math.abs(wobble) * 0.045;
        torso.position.y = 0.66 + bobY;
        torso.rotation.x = 0.08;
        torso.rotation.z = wobble * 0.07;
      } else if (isLounge) {
        bobY = Math.sin(t * 1.6) * 0.014;
        torso.position.y = 0.48 + bobY;
        torso.rotation.x = -0.28;
        torso.rotation.z = 0;
      } else if (isLeaning) {
        bobY = Math.sin(t * 1.4) * 0.012;
        torso.position.y = 0.61 + bobY;
        torso.rotation.x = 0.18;
        torso.rotation.z = 0.05;
      } else if (isHoldingCoffee) {
        bobY = Math.sin(t * 2.0) * 0.012;
        torso.position.y = 0.64 + bobY;
        torso.rotation.x = -0.04;
        torso.rotation.z = 0;
      } else {
        if (posture.status === 'idle') {
          bobY = Math.sin(t * 1.8) * 0.012;
        } else if (posture.status === 'working') {
          bobY = Math.sin(t * 6.5) * 0.008;
        } else if (posture.status === 'completed') {
          bobY = Math.abs(Math.sin(t * 4.2)) * 0.04;
        } else if (posture.status === 'error') {
          bobY = Math.sin(t * 12) * 0.006;
        }
        torso.position.y = 0.62 + posture.torsoOffsetY + bobY;
        torso.rotation.x = posture.torsoTiltX;
        torso.rotation.z = 0;
      }
    }

    if (head) {
      let extraYaw = 0;
      let extraTiltZ = 0;
      let targetPitchX = isLounge ? 0.14 : isLeaning ? -0.1 : posture.headTiltX;
      if (isWalking) {
        extraYaw = wobble * 0.05;
      } else if (isOnPatio) {
        extraYaw = lookAroundYaw(t, seed) * 0.45;
        targetPitchX = isLeaning ? -0.12 + Math.sin(t * 1.2) * 0.03 : 0.04;
        head.userData.watchingTv = false;
        head.userData.lookingOutPatio = true;
      } else if (isBreakroom) {
        const tvHead = computeBreakroomTvHeadOrientation(activePos, activeRot, BREAKROOM_TV.position);
        const lofiNod =
          tvChannelId === 'lofi'
            ? Math.sin(t * 4.2) * 0.09
            : Math.sin(t * 1.8 + seed * 3) * 0.025;
        targetPitchX = (isLounge ? 0.12 : 0) + tvHead.pitchRad + lofiNod;
        extraYaw = tvHead.yawRad + lookAroundYaw(t, seed) * 0.25;
        head.userData.watchingTv = tvChannelId !== 'off';
        head.userData.tvTarget = BREAKROOM_TV.position;
        head.userData.tvHeadYaw = tvHead.yawRad;
        head.userData.tvHeadPitch = tvHead.pitchRad;
      } else if (posture.status === 'idle') {
        extraYaw = lookAroundYaw(t, seed);
      } else if (posture.status === 'working') {
        extraYaw = Math.sin(t * 3.2) * 0.06;
      } else if (posture.status === 'waiting') {
        extraTiltZ = Math.sin(t * 2.2) * 0.04;
      } else if (posture.status === 'error') {
        extraYaw = Math.sin(t * 10) * 0.05;
      }
      head.rotation.x = targetPitchX;
      head.rotation.y = posture.headYawY + extraYaw;
      head.rotation.z = posture.headTiltZ + extraTiltZ;
    }

    if (leftArm && rightArm) {
      if (isWalking) {
        leftArm.rotation.x = -0.35 - wobble * 0.35;
        leftArm.rotation.z = 0.1;
        rightArm.rotation.x = -0.35 + wobble * 0.35;
        rightArm.rotation.z = -0.1;
      } else if (isLeaning) {
        leftArm.rotation.x = -0.78;
        leftArm.rotation.z = 0.18;
        rightArm.rotation.x = -1.05 + Math.sin(t * 1.8) * 0.06;
        rightArm.rotation.z = -0.12;
      } else if (isHoldingCoffee) {
        leftArm.rotation.x = -0.25;
        leftArm.rotation.z = 0.12;
        rightArm.rotation.x = -1.18 + Math.sin(t * 2.2) * 0.08;
        rightArm.rotation.z = -0.08;
      } else if (isLounge) {
        leftArm.rotation.x = -0.18;
        leftArm.rotation.z = 0.22;
        rightArm.rotation.x = -0.85 + Math.sin(t * 1.8) * 0.05;
        rightArm.rotation.z = -0.14;
      } else {
        let leftDelta = 0;
        let rightDelta = 0;
        if (posture.status === 'working') {
          leftDelta = Math.sin(t * 11) * 0.14;
          rightDelta = -Math.sin(t * 11) * 0.14;
        } else if (posture.status === 'completed') {
          leftDelta = Math.sin(t * 5) * 0.12;
          rightDelta = Math.sin(t * 5) * 0.12;
        }
        leftArm.rotation.x = -posture.leftArmPitchX + leftDelta;
        leftArm.rotation.z = posture.armSpreadZ;
        rightArm.rotation.x = -posture.rightArmPitchX + rightDelta;
        rightArm.rotation.z = -posture.armSpreadZ;
      }
    }

    if (ind) {
      ind.rotation.y = t * 1.8;
      ind.position.y = 1.56 + Math.sin(t * 3) * 0.03;
      const pulse =
        posture.indicator === 'question_mark'
          ? questionPulse(t)
          : posture.indicator === 'celebration_star'
            ? 1 + Math.abs(Math.sin(t * 4)) * 0.2
            : 1;
      ind.scale.setScalar(pulse);
    }
  });

  return (
    <group
      ref={rootRef}
      position={seatPosition}
      rotation={[0, rotationRad, 0]}
      name={`world-creature-${agentId}`}
      userData={{
        testId: `world-creature-${agentId}`,
        species: speciesVisuals.speciesId,
        appearance: speciesVisuals.appearanceId,
        posture: posture.postureName,
        visualStatus: posture.status,
        autonomousState,
        breakroomPosture,
        isOnPatio: isPatioNodeId(targetNodeId),
        isLeaning: breakroomPosture === 'leaning',
        hasCoffeeMug:
          effectiveWearables.handheld === 'none' &&
          (autonomousState === 'IDLE_BREAKROOM' || isPatioNodeId(targetNodeId)),
        isWalking: autonomousState === 'TRANSITIONING',
        wearables: effectiveWearables
      }}
    >
      {/* Articulated lower legs (seated on chair/beanbag or walking along waypoints) */}
      <mesh ref={leftLegRef} position={[-0.11, 0.5, 0.12]} castShadow>
        <boxGeometry args={[0.11, 0.1, 0.24]} />
        <meshStandardMaterial color={primaryColor} flatShading />
      </mesh>
      <mesh ref={rightLegRef} position={[0.11, 0.5, 0.12]} castShadow>
        <boxGeometry args={[0.11, 0.1, 0.24]} />
        <meshStandardMaterial color={primaryColor} flatShading />
      </mesh>

      {/* Articulated Torso + Head + Arms + Species Anatomy */}
      <group
        ref={torsoRef}
        position={[0, 0.62 + posture.torsoOffsetY, 0]}
        rotation={[posture.torsoTiltX, 0, 0]}
      >
        {/* Main Torso */}
        <mesh position={[0, 0.18, 0]} castShadow>
          <icosahedronGeometry args={[0.26, 1]} />
          <meshStandardMaterial color={primaryColor} flatShading />
        </mesh>

        {/* Belly Patch */}
        <mesh position={[0, 0.17, 0.17]}>
          <sphereGeometry args={[0.16, 8, 6]} />
          <meshStandardMaterial color={surfaceColor} flatShading />
        </mesh>

        {/* Species Tail (behind torso toward -Z) */}
        {tailStyle === 'bushy' && (
          <group position={[0, 0.06, -0.26]} rotation={[-0.5, 0, 0]}>
            <mesh position={[0, 0, -0.08]} castShadow>
              <coneGeometry args={[0.13, 0.34, 6]} />
              <meshStandardMaterial color={primaryColor} flatShading />
            </mesh>
            <mesh position={[0, 0.14, -0.08]}>
              <sphereGeometry args={[0.08, 6, 5]} />
              <meshStandardMaterial color={surfaceColor} flatShading />
            </mesh>
          </group>
        )}
        {tailStyle === 'sleek' && (
          <mesh position={[0, 0.04, -0.28]} rotation={[-0.7, 0, 0]} castShadow>
            <coneGeometry args={[0.09, 0.32, 6]} />
            <meshStandardMaterial color={primaryColor} flatShading />
          </mesh>
        )}
        {tailStyle === 'spined' && (
          <group position={[0, 0.05, -0.26]} rotation={[-0.55, 0, 0]}>
            <mesh castShadow>
              <coneGeometry args={[0.1, 0.34, 5]} />
              <meshStandardMaterial color={primaryColor} flatShading />
            </mesh>
            <mesh position={[0, 0.16, 0]}>
              <octahedronGeometry args={[0.07, 0]} />
              <meshStandardMaterial color="#fbbf24" flatShading />
            </mesh>
          </group>
        )}
        {tailStyle === 'feathered' && (
          <mesh position={[0, 0.04, -0.24]} rotation={[0.4, 0, 0]} castShadow>
            <boxGeometry args={[0.22, 0.05, 0.18]} />
            <meshStandardMaterial color={primaryColor} flatShading />
          </mesh>
        )}
        {tailStyle === 'fin' && (
          <mesh position={[0, 0.08, -0.27]} rotation={[0.2, 0, 0]} castShadow>
            <boxGeometry args={[0.04, 0.22, 0.26]} />
            <meshStandardMaterial color={surfaceColor} flatShading />
          </mesh>
        )}

        {/* Species Wings (Owl / Dragon) */}
        {hasWings && (
          <>
            <mesh position={[-0.22, 0.22, -0.14]} rotation={[0.2, -0.4, 0.3]} castShadow>
              <boxGeometry args={[0.18, 0.24, 0.04]} />
              <meshStandardMaterial color={primaryColor} flatShading />
            </mesh>
            <mesh position={[0.22, 0.22, -0.14]} rotation={[0.2, 0.4, -0.3]} castShadow>
              <boxGeometry args={[0.18, 0.24, 0.04]} />
              <meshStandardMaterial color={primaryColor} flatShading />
            </mesh>
          </>
        )}

        {/* Neckwear Wearable Socket */}
        <CreatureNeckwear
          neckwear={effectiveWearables.neckwear}
          isWalking={isComponentWalking}
        />

        {/* Left Arm */}
        <group
          ref={leftArmRef}
          position={[-0.25, 0.24, 0.04]}
          rotation={[-posture.leftArmPitchX, 0, posture.armSpreadZ]}
        >
          <mesh position={[0, -0.11, 0]} castShadow>
            <boxGeometry args={[0.09, 0.24, 0.09]} />
            <meshStandardMaterial color={primaryColor} flatShading />
          </mesh>
          <mesh position={[0, -0.23, 0]}>
            <sphereGeometry args={[0.055, 6, 5]} />
            <meshStandardMaterial color={surfaceColor} flatShading />
          </mesh>
        </group>

        {/* Right Arm (with Breakroom Espresso Cup when in IDLE_BREAKROOM) */}
        <group
          ref={rightArmRef}
          position={[0.25, 0.24, 0.04]}
          rotation={[-posture.rightArmPitchX, 0, -posture.armSpreadZ]}
        >
          <mesh position={[0, -0.11, 0]} castShadow>
            <boxGeometry args={[0.09, 0.24, 0.09]} />
            <meshStandardMaterial color={primaryColor} flatShading />
          </mesh>
          <mesh position={[0, -0.23, 0]}>
            <sphereGeometry args={[0.055, 6, 5]} />
            <meshStandardMaterial color={surfaceColor} flatShading />
          </mesh>
          {/* Handheld Wearable Socket */}
          <CreatureHandheld handheld={effectiveWearables.handheld} />

          {/* Held Breakroom Espresso / Patio Tea Mug */}
          <group
            ref={coffeeMugRef}
            position={[0, -0.24, 0.055]}
            rotation={[Math.PI / 2, 0, 0]}
            visible={
              effectiveWearables.handheld === 'none' &&
              (autonomousState === 'IDLE_BREAKROOM' || isPatioNodeId(targetNodeId))
            }
            name={`world-creature-mug-${agentId}`}
            userData={{
              testId: `world-creature-mug-${agentId}`,
              accessory: 'coffee_tea_mug'
            }}
          >
            <mesh castShadow>
              <cylinderGeometry args={[0.042, 0.036, 0.095, 8]} />
              <meshStandardMaterial color="#ffd166" flatShading />
            </mesh>
            {/* Ceramic Mug Side Handle */}
            <mesh position={[0.044, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
              <torusGeometry args={[0.022, 0.007, 6, 10, Math.PI]} />
              <meshStandardMaterial color="#f4a261" flatShading />
            </mesh>
          </group>
        </group>

        {/* Head Assembly */}
        <group
          ref={headRef}
          position={[0, 0.54, 0.02]}
          rotation={[posture.headTiltX, posture.headYawY, posture.headTiltZ]}
        >
          {/* Main Head */}
          <mesh castShadow>
            <icosahedronGeometry args={[0.22, 1]} />
            <meshStandardMaterial color={primaryColor} flatShading />
          </mesh>

          {/* Eyes */}
          <mesh ref={leftEyeRef} position={[-0.08, 0.04, 0.19]}>
            <sphereGeometry args={[0.036, 8, 6]} />
            <meshBasicMaterial color="#1e1b4b" />
          </mesh>
          <mesh ref={rightEyeRef} position={[0.08, 0.04, 0.19]}>
            <sphereGeometry args={[0.036, 8, 6]} />
            <meshBasicMaterial color="#1e1b4b" />
          </mesh>
          {/* Eye catchlights */}
          <mesh position={[-0.068, 0.052, 0.22]}>
            <sphereGeometry args={[0.012, 6, 4]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
          <mesh position={[0.092, 0.052, 0.22]}>
            <sphereGeometry args={[0.012, 6, 4]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>

          {/* Snout or Beak */}
          {hasBeak ? (
            <mesh position={[0, -0.02, 0.23]} rotation={[Math.PI / 2, 0, 0]}>
              <coneGeometry args={[0.045, 0.1, 4]} />
              <meshStandardMaterial color="#fbbf24" flatShading />
            </mesh>
          ) : (
            <group position={[0, -0.03, 0.2]}>
              <mesh>
                <boxGeometry args={[0.12, 0.08, 0.09]} />
                <meshStandardMaterial color={surfaceColor} flatShading />
              </mesh>
              <mesh position={[0, 0.02, 0.05]}>
                <sphereGeometry args={[0.022, 6, 5]} />
                <meshBasicMaterial color="#2b2d42" />
              </mesh>
            </group>
          )}

          {/* Eyewear Wearable Socket */}
          <CreatureEyewear eyewear={effectiveWearables.eyewear} />

          {/* Headwear Wearable Socket */}
          <CreatureHeadwear
            headwear={effectiveWearables.headwear}
            earStyle={earStyle}
            isWalking={isComponentWalking}
            isWorking={posture.status === 'working'}
          />

          {/* Species-specific Ears / Horns / Gills / Antenna */}
          {earStyle === 'fox_pointed' && (
            <>
              <mesh position={[-0.13, 0.22, 0]} rotation={[0, 0, 0.2]} castShadow>
                <coneGeometry args={[0.075, 0.19, 4]} />
                <meshStandardMaterial color={primaryColor} flatShading />
              </mesh>
              <mesh position={[0.13, 0.22, 0]} rotation={[0, 0, -0.2]} castShadow>
                <coneGeometry args={[0.075, 0.19, 4]} />
                <meshStandardMaterial color={primaryColor} flatShading />
              </mesh>
            </>
          )}

          {earStyle === 'owl_tufts' && (
            <>
              <mesh position={[-0.14, 0.2, 0.02]} rotation={[0, 0, 0.35]} castShadow>
                <coneGeometry args={[0.05, 0.14, 4]} />
                <meshStandardMaterial color={primaryColor} flatShading />
              </mesh>
              <mesh position={[0.14, 0.2, 0.02]} rotation={[0, 0, -0.35]} castShadow>
                <coneGeometry args={[0.05, 0.14, 4]} />
                <meshStandardMaterial color={primaryColor} flatShading />
              </mesh>
            </>
          )}

          {earStyle === 'otter_round' && (
            <>
              <mesh position={[-0.18, 0.12, 0]} castShadow>
                <sphereGeometry args={[0.055, 6, 5]} />
                <meshStandardMaterial color={primaryColor} flatShading />
              </mesh>
              <mesh position={[0.18, 0.12, 0]} castShadow>
                <sphereGeometry args={[0.055, 6, 5]} />
                <meshStandardMaterial color={primaryColor} flatShading />
              </mesh>
            </>
          )}

          {earStyle === 'dragon_horns' && (
            <>
              <mesh position={[-0.11, 0.23, -0.02]} rotation={[-0.25, 0, 0.25]} castShadow>
                <coneGeometry args={[0.045, 0.18, 5]} />
                <meshStandardMaterial color="#fde68a" flatShading />
              </mesh>
              <mesh position={[0.11, 0.23, -0.02]} rotation={[-0.25, 0, -0.25]} castShadow>
                <coneGeometry args={[0.045, 0.18, 5]} />
                <meshStandardMaterial color="#fde68a" flatShading />
              </mesh>
            </>
          )}

          {earStyle === 'capybara_small' && (
            <>
              <mesh position={[-0.14, 0.16, -0.04]} castShadow>
                <boxGeometry args={[0.06, 0.07, 0.05]} />
                <meshStandardMaterial color={primaryColor} flatShading />
              </mesh>
              <mesh position={[0.14, 0.16, -0.04]} castShadow>
                <boxGeometry args={[0.06, 0.07, 0.05]} />
                <meshStandardMaterial color={primaryColor} flatShading />
              </mesh>
            </>
          )}

          {earStyle === 'axolotl_gills' && (
            <>
              {[-0.06, 0.02, 0.1].map((yOff, idx) => (
                <React.Fragment key={idx}>
                  <mesh position={[-0.23, yOff, 0]} rotation={[0, 0, 0.4 + idx * 0.2]}>
                    <boxGeometry args={[0.12, 0.035, 0.03]} />
                    <meshStandardMaterial color="#f472b6" flatShading />
                  </mesh>
                  <mesh position={[0.23, yOff, 0]} rotation={[0, 0, -0.4 - idx * 0.2]}>
                    <boxGeometry args={[0.12, 0.035, 0.03]} />
                    <meshStandardMaterial color="#f472b6" flatShading />
                  </mesh>
                </React.Fragment>
              ))}
            </>
          )}

          {earStyle === 'sprite_antenna' && (
            <group position={[0, 0.23, 0]}>
              <mesh position={[0, 0, 0]}>
                <cylinderGeometry args={[0.015, 0.015, 0.12, 6]} />
                <meshStandardMaterial color="#94a3b8" />
              </mesh>
              <mesh position={[0, 0.08, 0]}>
                <sphereGeometry args={[0.04, 8, 6]} />
                <meshStandardMaterial
                  color="#38bdf8"
                  emissive="#38bdf8"
                  emissiveIntensity={0.6}
                />
              </mesh>
            </group>
          )}

          {/* Zen Capybara Yuzu Citrus Head Prop (hidden when wearing headwear) */}
          {hasHeadProp && effectiveWearables.headwear === 'none' && (
            <group position={[0, 0.22, 0.02]}>
              <mesh>
                <sphereGeometry args={[0.055, 8, 6]} />
                <meshStandardMaterial color="#facc15" flatShading />
              </mesh>
              <mesh position={[0.02, 0.055, 0]} rotation={[0, 0, -0.4]}>
                <boxGeometry args={[0.04, 0.015, 0.02]} />
                <meshStandardMaterial color="#4ade80" flatShading />
              </mesh>
            </group>
          )}
        </group>
      </group>

      {/* Overhead 3D Status Indicator */}
      {posture.indicator !== 'none' && (
        <group
          ref={indicatorRef}
          position={[0, 1.56, 0.02]}
          name={`world-creature-indicator-${agentId}`}
          userData={{
            testId: `world-creature-indicator-${agentId}`,
            indicator: posture.indicator
          }}
        >
          {posture.indicator === 'working_pulse' && (
            <mesh>
              <octahedronGeometry args={[0.075, 0]} />
              <meshStandardMaterial
                color="#38bdf8"
                emissive="#38bdf8"
                emissiveIntensity={0.85}
                flatShading
              />
            </mesh>
          )}
          {posture.indicator === 'question_mark' && (
            <group>
              <mesh position={[0, 0.05, 0]}>
                <torusGeometry args={[0.055, 0.02, 6, 12, Math.PI * 1.35]} />
                <meshStandardMaterial
                  color="#fbbf24"
                  emissive="#f59e0b"
                  emissiveIntensity={0.8}
                />
              </mesh>
              <mesh position={[0, -0.05, 0]}>
                <sphereGeometry args={[0.022, 6, 5]} />
                <meshStandardMaterial
                  color="#fbbf24"
                  emissive="#f59e0b"
                  emissiveIntensity={0.8}
                />
              </mesh>
            </group>
          )}
          {posture.indicator === 'celebration_star' && (
            <mesh>
              <octahedronGeometry args={[0.095, 0]} />
              <meshStandardMaterial
                color="#34d399"
                emissive="#10b981"
                emissiveIntensity={0.9}
                flatShading
              />
            </mesh>
          )}
          {posture.indicator === 'warning_bang' && (
            <group>
              <mesh position={[0, 0.05, 0]}>
                <cylinderGeometry args={[0.024, 0.018, 0.11, 6]} />
                <meshStandardMaterial
                  color="#f87171"
                  emissive="#ef4444"
                  emissiveIntensity={0.9}
                />
              </mesh>
              <mesh position={[0, -0.045, 0]}>
                <sphereGeometry args={[0.024, 6, 5]} />
                <meshStandardMaterial
                  color="#f87171"
                  emissive="#ef4444"
                  emissiveIntensity={0.9}
                />
              </mesh>
            </group>
          )}
        </group>
      )}
    </group>
  );
}
