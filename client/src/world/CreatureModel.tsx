import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { MathUtils } from 'three';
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
import { CreatureToonScope, ToonMaterial } from './toon/toonStyle.js';
import {
  GOOGLY_PUPIL_RATIO,
  getCreatureVariantSpec,
  type BodyLobe,
  type CreatureVariantId,
  type CreatureVariantSpec,
  type GooglyEyeSpec
} from '../config/creatureVariants.js';
import {
  POSE_FIELDS,
  POSE_KINDS,
  clamp,
  createDoneFxState,
  createFxOutput,
  createNubState,
  createPose,
  createPupilState,
  fillStatePose,
  gazeModeForPose,
  nubRestAngle,
  statusToPoseKind,
  stepDoneFx,
  stepNub,
  stepPupil,
  type DoneFxState,
  type FxOutput,
  type NubState,
  type Pose,
  type PoseKind,
  type PupilState
} from './creatureAnimation.js';

export interface CreatureModelProps {
  agentId: string;
  seatPosition: Vec3;
  rotationRad: number;
  speciesVisuals: CreatureSpeciesVisualSpec;
  posture: CreaturePostureSpec;
  /** Squishy bean silhouette; unknown/missing values safely fall back to `'pudding'`. */
  variant?: CreatureVariantId;
  wearables?: CreatureWearablesType;
  autonomousState?: CreatureAutonomousState;
  breakroomPosture?: BreakroomActivityPosture | null;
  targetNodeId?: NavNodeId;
  tvChannelId?: TvChannelId;
  liveNavRef?: React.MutableRefObject<Map<string, CreatureNavMachineState>>;
}

/** Seated body baseline (bottom of the bean sits on the chair). */
const BODY_BASE_Y = 0.54;
const PUPIL_COLOR = '#14121f';

interface AnimState {
  weights: Record<PoseKind, number>;
  poses: Record<PoseKind, Pose>;
  out: Pose;
  fx: FxOutput;
  done: DoneFxState;
  pupils: PupilState[];
  nubs: NubState[];
  legs: number[];
  prevKind: PoseKind | null;
  errorStart: number;
  prevBodyY: number;
  prevBodyVy: number;
  prevHeadY: number;
  prevHeadVy: number;
  initialised: boolean;
}

function createAnimState(eyeCount: number): AnimState {
  const poses = {} as Record<PoseKind, Pose>;
  const weights = {} as Record<PoseKind, number>;
  for (const k of POSE_KINDS) {
    poses[k] = createPose();
    weights[k] = 0;
  }
  return {
    weights,
    poses,
    out: createPose(),
    fx: createFxOutput(),
    done: createDoneFxState(),
    pupils: Array.from({ length: eyeCount }, () => createPupilState()),
    nubs: [createNubState(), createNubState()],
    // [lx, ly, lz, lrx, rx, ry, rz, rrx]
    legs: [-0.12, 0.5, 0.12, 0, 0.12, 0.5, 0.12, 0],
    prevKind: null,
    errorStart: -100,
    prevBodyY: 0,
    prevBodyVy: 0,
    prevHeadY: 0,
    prevHeadVy: 0,
    initialised: false
  };
}

function BodyLobeMesh({ lobe, color }: { lobe: BodyLobe; color: string }): React.JSX.Element {
  return (
    <mesh position={lobe.position as [number, number, number]} scale={lobe.scale as [number, number, number]} castShadow>
      {lobe.shape === 'sphere' && <sphereGeometry args={[lobe.radius, 32, 24]} />}
      {lobe.shape === 'capsule' && (
        <capsuleGeometry args={[lobe.radius, lobe.length ?? 0.3, 10, 28]} />
      )}
      {lobe.shape === 'cone' && <coneGeometry args={[lobe.radius, lobe.length ?? 0.4, 32, 1]} />}
      <ToonMaterial color={color} />
    </mesh>
  );
}

interface GooglyEyeProps {
  spec: GooglyEyeSpec;
  index: number;
  eyeRefs: React.MutableRefObject<(THREE.Group | null)[]>;
  pupilRefs: React.MutableRefObject<(THREE.Mesh | null)[]>;
}

/** Googly eye: white sclera plus a *separate child mesh* pupil that is driven in `useFrame`. */
function GooglyEye({ spec, index, eyeRefs, pupilRefs }: GooglyEyeProps): React.JSX.Element {
  const r = spec.radius;
  const pr = r * GOOGLY_PUPIL_RATIO;
  return (
    <group
      ref={(g) => {
        eyeRefs.current[index] = g;
      }}
      position={spec.position as [number, number, number]}
      name={`world-creature-eye-${index}`}
    >
      <mesh castShadow>
        <sphereGeometry args={[r, 24, 18]} />
        <ToonMaterial color="#ffffff" outlineThickness={0.014} />
      </mesh>
      <mesh
        ref={(m) => {
          pupilRefs.current[index] = m;
        }}
        position={[0, 0, r * 0.7]}
        name={`world-creature-pupil-${index}`}
      >
        <sphereGeometry args={[pr, 16, 12]} />
        <meshBasicMaterial color={PUPIL_COLOR} />
      </mesh>
    </group>
  );
}

function ArmMesh({
  variant,
  primaryColor,
  surfaceColor
}: {
  variant: CreatureVariantSpec;
  primaryColor: string;
  surfaceColor: string;
}): React.JSX.Element {
  const ls = variant.arms.lengthScale;
  const th = variant.arms.thickness;
  return (
    <>
      <mesh position={[0, -0.11 * ls, 0]} scale={[th, ls, th]} castShadow>
        <capsuleGeometry args={[0.045, 0.15, 6, 14]} />
        <ToonMaterial color={primaryColor} />
      </mesh>
      <mesh position={[0, -0.23 * ls, 0]} scale={th}>
        <sphereGeometry args={[0.055, 16, 12]} />
        <ToonMaterial color={surfaceColor} />
      </mesh>
    </>
  );
}

/**
 * Squishy "bean gremlin" creature seated at a workstation, walking along navGraph waypoints,
 * lounging in the Breakroom or attending a Conference Room meeting.
 *
 * The silhouette comes from the variant registry; all state animation is driven through
 * ref-based transform updates in a single `useFrame` (squash-and-stretch pose blending with
 * damped cross-fades, spring-driven googly pupils and nubs) so rendering never re-renders React.
 */
export function CreatureModel({
  agentId,
  seatPosition,
  rotationRad,
  speciesVisuals,
  posture,
  variant: variantId,
  wearables,
  autonomousState = 'WORKING',
  breakroomPosture = null,
  targetNodeId,
  tvChannelId = 'cctv',
  liveNavRef
}: CreatureModelProps): React.JSX.Element {
  const variant = getCreatureVariantSpec(variantId);
  const rootRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const tiltRef = useRef<THREE.Group>(null);
  const squashRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Mesh>(null);
  const rightLegRef = useRef<THREE.Mesh>(null);
  const coffeeMugRef = useRef<THREE.Group>(null);
  const indicatorRef = useRef<THREE.Group>(null);
  const mouthRef = useRef<THREE.Group>(null);
  const eyeRefs = useRef<(THREE.Group | null)[]>([]);
  const pupilRefs = useRef<(THREE.Mesh | null)[]>([]);
  const nubRefs = useRef<(THREE.Group | null)[]>([]);
  const animRef = useRef<AnimState | null>(null);

  const seed = seedFromId(agentId);
  const effectiveWearables = resolveCreatureWearables(wearables);
  const isComponentWalking = autonomousState === 'TRANSITIONING';

  // Species coat colours still apply; the untouched default sprite coat adopts the variant palette.
  const isDefaultCoat =
    speciesVisuals.speciesId === 'default' && speciesVisuals.appearanceId === 'default';
  const primaryColor = isDefaultCoat ? variant.palette.primary : speciesVisuals.primaryColor;
  const surfaceColor = isDefaultCoat ? variant.palette.surface : speciesVisuals.surfaceColor;
  const { earStyle, hasHeadProp } = speciesVisuals;
  const { anchors, face, arms, legs: legSpec, motion } = variant;
  const handLift = -0.23 * (arms.lengthScale - 1);
  const hasHeadwear = effectiveWearables.headwear !== 'none';

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(Math.max(rawDt, 1 / 240), 1 / 20);
    const t = clock.getElapsedTime();
    const root = rootRef.current;
    const torso = torsoRef.current;
    const tilt = tiltRef.current;
    const squash = squashRef.current;
    const head = headRef.current;
    const leftArm = leftArmRef.current;
    const rightArm = rightArmRef.current;
    const leftLeg = leftLegRef.current;
    const rightLeg = rightLegRef.current;
    const mug = coffeeMugRef.current;
    const ind = indicatorRef.current;
    const mouth = mouthRef.current;

    const A = (animRef.current ??= createAnimState(face.eyes.length));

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
      root.userData.variant = variant.id;
    }

    if (mug) {
      mug.visible = effectiveWearables.handheld === 'none' && (isBreakroom || isOnPatio);
    }

    // ── 1. Which pose kind is active? (scripted nav postures override status poses) ──
    const isAway = isWalking || isLounge || isLeaning || isHoldingCoffee;
    const kind: PoseKind = isAway ? 'away' : statusToPoseKind(posture.status);
    if (!A.initialised) {
      A.weights[kind] = 1;
      A.initialised = true;
    }
    if (A.prevKind !== kind) {
      if (kind === 'error') A.errorStart = t;
      A.prevKind = kind;
    }
    const errorAge = kind === 'error' ? t - A.errorStart : 100;

    // ── 2. Build every state pose, cross-fade weights with damping (smooth lerping) ──
    const ctx = { t, seed, posture, motion, errorAge };
    fillStatePose(A.poses.idle, 'idle', ctx);
    fillStatePose(A.poses.working, 'working', ctx);
    fillStatePose(A.poses.thinking, 'thinking', ctx);
    fillStatePose(A.poses.error, 'error', ctx);
    fillStatePose(A.poses.done, 'done', ctx);

    if (isAway) {
      const away = A.poses.away;
      away.headZ = posture.headTiltZ;
      away.mouth = 0.8;
      away.armLZ = posture.armSpreadZ;
      away.armRZ = -posture.armSpreadZ;
      if (isWalking) {
        away.y = 0.04 + Math.abs(wobble) * 0.045;
        away.lean = 0.08;
        away.roll = wobble * 0.07;
        away.sq = -Math.abs(wobble) * 0.05;
        away.armLX = -0.35 - wobble * 0.35;
        away.armLZ = 0.1;
        away.armRX = -0.35 + wobble * 0.35;
        away.armRZ = -0.1;
      } else if (isLounge) {
        away.y = -0.14 + Math.sin(t * 1.6) * 0.014;
        away.lean = -0.28;
        away.roll = 0;
        away.sq = Math.sin(t * 1.6) * 0.03 * motion.squash;
        away.armLX = -0.18;
        away.armLZ = 0.22;
        away.armRX = -0.85 + Math.sin(t * 1.8) * 0.05;
        away.armRZ = -0.14;
      } else if (isLeaning) {
        away.y = -0.01 + Math.sin(t * 1.4) * 0.012;
        away.lean = 0.18;
        away.roll = 0.05;
        away.sq = Math.sin(t * 1.4) * 0.03 * motion.squash;
        away.armLX = -0.78;
        away.armLZ = 0.18;
        away.armRX = -1.05 + Math.sin(t * 1.8) * 0.06;
        away.armRZ = -0.12;
      } else {
        away.y = 0.02 + Math.sin(t * 2.0) * 0.012;
        away.lean = -0.04;
        away.roll = 0;
        away.sq = Math.sin(t * 2.0) * 0.035 * motion.squash;
        away.armLX = -0.25;
        away.armLZ = 0.12;
        away.armRX = -1.18 + Math.sin(t * 2.2) * 0.08;
        away.armRZ = -0.08;
      }
      away.headX = posture.headTiltX;
      away.headY = posture.headYawY;
    }

    let weightSum = 0;
    for (const k of POSE_KINDS) {
      const lambda = k === 'error' && kind === 'error' ? 16 : 9;
      A.weights[k] = MathUtils.damp(A.weights[k], k === kind ? 1 : 0, lambda, dt);
      weightSum += A.weights[k];
    }
    const out = A.out;
    for (const f of POSE_FIELDS) out[f] = 0;
    for (const k of POSE_KINDS) {
      const w = A.weights[k] / (weightSum || 1);
      if (w < 1e-4) continue;
      const p = A.poses[k];
      for (const f of POSE_FIELDS) out[f] += p[f] * w;
    }

    // ── 3. Celebration hop / spin overlay (self-contained smooth timeline) ──
    const fx = stepDoneFx(A.done, t, kind === 'done', motion.hop, A.fx);

    // ── 4. Head: breakroom / patio / walking keep their legacy look-direction logic ──
    let headX = out.headX;
    let headY = out.headY;
    let headZ = out.headZ;
    if (isWalking || isOnPatio || isBreakroom) {
      let extraYaw = 0;
      let pitch = isLounge ? 0.14 : isLeaning ? -0.1 : posture.headTiltX;
      if (isWalking) {
        extraYaw = wobble * 0.05;
      } else if (isOnPatio) {
        extraYaw = lookAroundYaw(t, seed) * 0.45;
        pitch = isLeaning ? -0.12 + Math.sin(t * 1.2) * 0.03 : 0.04;
        if (head) {
          head.userData.watchingTv = false;
          head.userData.lookingOutPatio = true;
        }
      } else {
        const tvHead = computeBreakroomTvHeadOrientation(activePos, activeRot, BREAKROOM_TV.position);
        const lofiNod =
          tvChannelId === 'lofi'
            ? Math.sin(t * 4.2) * 0.09
            : Math.sin(t * 1.8 + seed * 3) * 0.025;
        pitch = (isLounge ? 0.12 : 0) + tvHead.pitchRad + lofiNod;
        extraYaw = tvHead.yawRad + lookAroundYaw(t, seed) * 0.25;
        if (head) {
          head.userData.watchingTv = tvChannelId !== 'off';
          head.userData.tvTarget = BREAKROOM_TV.position;
          head.userData.tvHeadYaw = tvHead.yawRad;
          head.userData.tvHeadPitch = tvHead.pitchRad;
        }
      }
      headX = pitch;
      headY = posture.headYawY + extraYaw;
      headZ = posture.headTiltZ;
    }

    // ── 5. Apply body transforms ──
    const bodyBase = BODY_BASE_Y + variant.seatDrop;
    const sqTotal = clamp(out.sq + fx.sq, -0.45, 0.5);
    const bodyY = bodyBase + out.y + fx.hopY;
    if (torso) {
      torso.position.y = bodyY;
      torso.rotation.y = fx.spin;
    }
    if (tilt) {
      tilt.rotation.x = out.lean + fx.lean;
      tilt.rotation.z = out.roll;
    }
    if (squash) {
      const sy = 1 + sqTotal;
      const sxz = 1 / Math.sqrt(sy);
      squash.scale.set(sxz, sy, sxz);
    }
    if (head) {
      head.rotation.set(headX, headY, headZ);
    }
    if (leftArm && rightArm) {
      leftArm.rotation.x = out.armLX;
      leftArm.rotation.z = out.armLZ;
      rightArm.rotation.x = out.armRX;
      rightArm.rotation.z = out.armRZ;
    }
    if (mouth) {
      const m = out.mouth;
      const mag = Math.max(0.12, Math.abs(m));
      mouth.scale.set(1 + Math.abs(m) * 0.15, m < 0 ? -mag : mag, 1);
    }

    // ── 6. Legs (damped between seated / walking / lounging poses) ──
    if (leftLeg && rightLeg) {
      const lx = legSpec.x;
      let target: number[];
      if (isWalking) {
        target = [
          -lx, 0.34, 0.04 + wobble * 0.06, wobble * 0.45,
          lx, 0.34, 0.04 - wobble * 0.06, -wobble * 0.45
        ];
      } else if (isLounge) {
        target = [-lx, 0.36, 0.18, -0.25, lx, 0.36, 0.18, -0.25];
      } else if (isLeaning) {
        target = [-lx, 0.48, 0.06, 0.08, lx, 0.48, 0.14, -0.12];
      } else {
        target = [-lx, 0.5, 0.12, 0, lx, 0.5, 0.12, 0];
      }
      const lambda = isWalking ? 26 : 14;
      for (let i = 0; i < 8; i++) A.legs[i] = MathUtils.damp(A.legs[i], target[i], lambda, dt);
      leftLeg.position.set(A.legs[0], A.legs[1], A.legs[2]);
      leftLeg.rotation.x = A.legs[3];
      rightLeg.position.set(A.legs[4], A.legs[5], A.legs[6]);
      rightLeg.rotation.x = A.legs[7];
    }

    // ── 7. Googly eyes: blink + jiggling, darting pupils with body inertia ──
    const bodyYWorld = bodyY + sqTotal * variant.height * 0.5;
    const bodyVy = (bodyYWorld - A.prevBodyY) / dt;
    const bodyAcc = clamp(bodyVy - A.prevBodyVy, -3, 3);
    const headVy = (headY - A.prevHeadY) / dt;
    const headAcc = clamp(headVy - A.prevHeadVy, -3, 3);
    // Skip the very first frame so the initial pop does not slam the pupils.
    const kickY = A.prevBodyY === 0 ? 0 : -bodyAcc * 0.45;
    const kickX = A.prevBodyY === 0 ? 0 : -headAcc * 0.18;
    A.prevBodyY = bodyYWorld;
    A.prevBodyVy = bodyVy;
    A.prevHeadY = headY;
    A.prevHeadVy = headVy;

    const blinkSeed = isBreakroom && !isOnPatio && tvChannelId !== 'off' ? 0.25 : seed;
    const open = blinkOpenness(t, blinkSeed) * (posture.status === 'working' ? 0.85 : 1);
    const gaze = gazeModeForPose(kind);
    for (let i = 0; i < face.eyes.length; i++) {
      const eye = eyeRefs.current[i];
      const pupilMesh = pupilRefs.current[i];
      if (eye) eye.scale.y = open;
      const P = A.pupils[i];
      stepPupil(P, dt, t, gaze, i, kickX * (i === 0 ? 1 : 0.8), kickY * (i === 0 ? 1 : 1.15));
      if (pupilMesh) {
        const er = face.eyes[i].radius;
        const a = 0.62;
        const px = P.x * a;
        const py = P.y * a;
        const pz = Math.sqrt(Math.max(0.05, 1 - px * px - py * py));
        pupilMesh.position.set(px * er * 0.78, py * er * 0.78, pz * er * 0.78);
      }
    }

    // ── 8. Sprout nubs bounce with body motion and droop on error ──
    if (variant.nubs) {
      ([0, 1] as const).forEach((side) => {
        const nub = nubRefs.current[side];
        const state = A.nubs[side];
        stepNub(
          state,
          dt,
          nubRestAngle(kind, side),
          -bodyAcc * 0.9 + (side === 0 ? -1 : 1) * headAcc * 0.25
        );
        if (nub) {
          nub.rotation.z = side === 0 ? state.angle : -state.angle;
          nub.rotation.x = -out.lean * 0.4;
          nub.visible = effectiveWearables.headwear === 'none';
        }
      });
    }
    if (ind) {
      ind.rotation.y = t * 1.8;
      ind.position.y = variant.indicatorY + out.y + fx.hopY + Math.sin(t * 3) * 0.03;
      const pulse =
        posture.indicator === 'question_mark'
          ? questionPulse(t)
          : posture.indicator === 'celebration_star'
            ? 1 + Math.abs(Math.sin(t * 4)) * 0.2
            : 1;
      ind.scale.setScalar(pulse);
    }
  });

  const nubSpec = variant.nubs;
  const faceOrigin = face.origin as [number, number, number];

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
        variant: variant.id,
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
      <CreatureToonScope>
        {/* Stubby seated legs (chair / beanbag / walking) */}
        <mesh ref={leftLegRef} position={[-legSpec.x, 0.5, 0.12]} castShadow>
          <capsuleGeometry args={[legSpec.width * 0.5, 0.16, 6, 12]} />
          <ToonMaterial color={primaryColor} />
        </mesh>
        <mesh ref={rightLegRef} position={[legSpec.x, 0.5, 0.12]} castShadow>
          <capsuleGeometry args={[legSpec.width * 0.5, 0.16, 6, 12]} />
          <ToonMaterial color={primaryColor} />
        </mesh>

        {/* Body rig: position/spin -> lean/roll -> squash-and-stretch (planted at the bean's bottom) */}
        <group
          ref={torsoRef}
          position={[0, BODY_BASE_Y + variant.seatDrop, 0]}
          name={`world-creature-body-${agentId}`}
        >
          <group ref={tiltRef}>
            <group ref={squashRef}>
              {/* Silhouette */}
              {variant.lobes.map((lobe, i) => (
                <BodyLobeMesh key={i} lobe={lobe} color={primaryColor} />
              ))}
              {variant.belly && (
                <mesh
                  position={variant.belly.position as [number, number, number]}
                  scale={variant.belly.scale as [number, number, number]}
                >
                  <sphereGeometry args={[variant.belly.radius, 20, 14]} />
                  <ToonMaterial color={surfaceColor} outline={false} />
                </mesh>
              )}

              {/* Body accessory anchor (scarves, lanyards, bowties) */}
              <group
                name={`creature-body-anchor-${agentId}`}
                position={anchors.bodyAnchor.position as [number, number, number]}
                scale={anchors.bodyAnchor.scale as [number, number, number]}
              >
                <CreatureNeckwear
                  neckwear={effectiveWearables.neckwear}
                  isWalking={isComponentWalking}
                />
              </group>

              {/* Stubby arms (typing slaps) */}
              <group
                ref={leftArmRef}
                position={[-arms.shoulderX, arms.shoulderY, arms.shoulderZ]}
                rotation={[-posture.leftArmPitchX, 0, posture.armSpreadZ]}
              >
                <ArmMesh variant={variant} primaryColor={primaryColor} surfaceColor={surfaceColor} />
              </group>
              <group
                ref={rightArmRef}
                position={[arms.shoulderX, arms.shoulderY, arms.shoulderZ]}
                rotation={[-posture.rightArmPitchX, 0, -posture.armSpreadZ]}
              >
                <ArmMesh variant={variant} primaryColor={primaryColor} surfaceColor={surfaceColor} />
                {/* Handheld accessory rides on the right hand */}
                <group position={[0, handLift, 0]}>
                  <CreatureHandheld handheld={effectiveWearables.handheld} />
                </group>
                {/* Held Breakroom Espresso / Patio Tea Mug */}
                <group
                  ref={coffeeMugRef}
                  position={[0, -0.24 + handLift, 0.055]}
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
                    <cylinderGeometry args={[0.042, 0.036, 0.095, 20]} />
                    <ToonMaterial color="#ffd166" />
                  </mesh>
                  <mesh position={[0.044, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
                    <torusGeometry args={[0.022, 0.007, 6, 10, Math.PI]} />
                    <ToonMaterial color="#f4a261" />
                  </mesh>
                </group>
              </group>

              {/* Face / head pivot */}
              <group ref={headRef} position={faceOrigin} name={`creature-face-${agentId}`}>
                {face.eyes.map((eye, i) => (
                  <GooglyEye key={i} spec={eye} index={i} eyeRefs={eyeRefs} pupilRefs={pupilRefs} />
                ))}

                <group
                  ref={mouthRef}
                  position={face.mouth.position as [number, number, number]}
                  name={`creature-mouth-${agentId}`}
                >
                  <mesh rotation={[0, 0, Math.PI]}>
                    <torusGeometry args={[face.mouth.radius, face.mouth.radius * 0.26, 6, 16, Math.PI]} />
                    <meshBasicMaterial color="#3a2430" />
                  </mesh>
                </group>

                {/* Face accessory anchor (glasses, visors, monocle) */}
                <group
                  name={`creature-face-anchor-${agentId}`}
                  position={anchors.faceAnchor.position as [number, number, number]}
                  scale={anchors.faceAnchor.scale as [number, number, number]}
                >
                  <CreatureEyewear eyewear={effectiveWearables.eyewear} />
                </group>

                {/* Head accessory anchor (hats, headphones) */}
                <group
                  name={`creature-head-anchor-${agentId}`}
                  position={anchors.headAnchor.position as [number, number, number]}
                  scale={anchors.headAnchor.scale as [number, number, number]}
                >
                  <CreatureHeadwear
                    headwear={effectiveWearables.headwear}
                    earStyle={earStyle}
                    isWalking={isComponentWalking}
                    isWorking={posture.status === 'working'}
                  />

                  {/* Zen Capybara yuzu prop (hidden when wearing headwear) */}
                  {hasHeadProp && !hasHeadwear && (
                    <group position={[0, 0.22, 0.02]}>
                      <mesh>
                        <sphereGeometry args={[0.055, 16, 12]} />
                        <ToonMaterial color="#facc15" />
                      </mesh>
                      <mesh position={[0.02, 0.055, 0]} rotation={[0, 0, -0.4]}>
                        <boxGeometry args={[0.04, 0.015, 0.02]} />
                        <ToonMaterial color="#4ade80" />
                      </mesh>
                    </group>
                  )}
                </group>

                {/* Sprout floppy ear / antenna nubs */}
                {nubSpec &&
                  [0, 1].map((side) => (
                    <group
                      key={side}
                      ref={(g) => {
                        nubRefs.current[side] = g;
                      }}
                      position={[
                        (side === 0 ? -1 : 1) * nubSpec.x,
                        nubSpec.y - face.origin[1],
                        0
                      ]}
                      name={`creature-nub-${side}`}
                    >
                      <mesh position={[0, nubSpec.length * 0.5, 0]} castShadow>
                        <capsuleGeometry args={[nubSpec.radius, nubSpec.length, 6, 12]} />
                        <ToonMaterial color={primaryColor} />
                      </mesh>
                      <mesh position={[0, nubSpec.length + nubSpec.radius * 1.4, 0]}>
                        <sphereGeometry args={[nubSpec.radius * 1.5, 14, 10]} />
                        <ToonMaterial color={variant.palette.accent} />
                      </mesh>
                    </group>
                  ))}
              </group>
            </group>
          </group>
        </group>
      </CreatureToonScope>

      {/* Overhead 3D Status Indicator */}
      {posture.indicator !== 'none' && (
        <group
          ref={indicatorRef}
          position={[0, variant.indicatorY, 0.02]}
          name={`world-creature-indicator-${agentId}`}
          userData={{
            testId: `world-creature-indicator-${agentId}`,
            indicator: posture.indicator
          }}
        >
          {posture.indicator === 'working_pulse' && (
            <mesh>
              <octahedronGeometry args={[0.075, 0]} />
              <ToonMaterial
                color="#38bdf8"
                emissive="#38bdf8"
                emissiveIntensity={0.85}
                outline={false}
              />
            </mesh>
          )}
          {posture.indicator === 'question_mark' && (
            <group>
              <mesh position={[0, 0.05, 0]}>
                <torusGeometry args={[0.055, 0.02, 6, 12, Math.PI * 1.35]} />
                <ToonMaterial
                  color="#fbbf24"
                  emissive="#f59e0b"
                  emissiveIntensity={0.8}
                  outline={false}
                />
              </mesh>
              <mesh position={[0, -0.05, 0]}>
                <sphereGeometry args={[0.022, 16, 12]} />
                <ToonMaterial
                  color="#fbbf24"
                  emissive="#f59e0b"
                  emissiveIntensity={0.8}
                  outline={false}
                />
              </mesh>
            </group>
          )}
          {posture.indicator === 'celebration_star' && (
            <mesh>
              <octahedronGeometry args={[0.095, 0]} />
              <ToonMaterial
                color="#34d399"
                emissive="#10b981"
                emissiveIntensity={0.9}
                outline={false}
              />
            </mesh>
          )}
          {posture.indicator === 'warning_bang' && (
            <group>
              <mesh position={[0, 0.05, 0]}>
                <cylinderGeometry args={[0.024, 0.018, 0.11, 20]} />
                <ToonMaterial
                  color="#f87171"
                  emissive="#ef4444"
                  emissiveIntensity={0.9}
                  outline={false}
                />
              </mesh>
              <mesh position={[0, -0.045, 0]}>
                <sphereGeometry args={[0.024, 16, 12]} />
                <ToonMaterial
                  color="#f87171"
                  emissive="#ef4444"
                  emissiveIntensity={0.9}
                  outline={false}
                />
              </mesh>
            </group>
          )}
        </group>
      )}
    </group>
  );
}
