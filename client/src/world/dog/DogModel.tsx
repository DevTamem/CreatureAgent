import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { DOG_PALETTE, type DogState } from './dogTypes.js';
import { useToonGradient } from '../cat/useToonGradient.js';
import { ToonPart } from '../cat/ToonPart.js';

/* ---------------- Procedural poses ---------------- */

export interface DogPose {
  bodyY: number;
  bodyRotX: number;
  bodyRotZ: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  headX: number;
  headY: number;
  headZ: number;
  headRotX: number;
  headRotY: number;
  headRotZ: number;
  earRotX: number;
  earRotZ: number;
  tongueOut: number;
  tailRotX: number;
  tailRotY: number;
  tailRotZ: number;
  flX: number;
  flY: number;
  flZ: number;
  frX: number;
  frY: number;
  frZ: number;
  blX: number;
  blY: number;
  blZ: number;
  brX: number;
  brY: number;
  brZ: number;
}

export const DOG_POSE_KEYS = [
  'bodyY', 'bodyRotX', 'bodyRotZ', 'scaleX', 'scaleY', 'scaleZ',
  'headX', 'headY', 'headZ', 'headRotX', 'headRotY', 'headRotZ',
  'earRotX', 'earRotZ', 'tongueOut',
  'tailRotX', 'tailRotY', 'tailRotZ',
  'flX', 'flY', 'flZ', 'frX', 'frY', 'frZ', 'blX', 'blY', 'blZ', 'brX', 'brY', 'brZ'
] as const satisfies readonly (keyof DogPose)[];

const STANDING_POSE: DogPose = {
  bodyY: 0.35, bodyRotX: 0, bodyRotZ: 0, scaleX: 1, scaleY: 1, scaleZ: 1,
  headX: 0, headY: 0.19, headZ: 0.32, headRotX: 0, headRotY: 0, headRotZ: 0,
  earRotX: 0.12, earRotZ: 0.28, tongueOut: 0,
  tailRotX: -0.55, tailRotY: 0, tailRotZ: 0,
  flX: -0.11, flY: 0.12, flZ: 0.19, frX: 0.11, frY: 0.12, frZ: 0.19,
  blX: -0.12, blY: 0.12, blZ: -0.19, brX: 0.12, brY: 0.12, brZ: -0.19
};

const SITTING_POSE: DogPose = {
  ...STANDING_POSE,
  bodyY: 0.22, bodyRotX: -0.42,
  headY: 0.21, headZ: 0.29, headRotX: 0.38,
  earRotX: 0.1, earRotZ: 0.25, tongueOut: 0,
  tailRotX: -1.15, tailRotY: 0.15,
  flX: -0.09, flY: 0.13, flZ: 0.23, frX: 0.09, frY: 0.13, frZ: 0.23,
  blX: -0.17, blY: 0.07, blZ: -0.06, brX: 0.17, brY: 0.07, brZ: -0.06
};

const PETTING_POSE: DogPose = {
  ...SITTING_POSE,
  scaleX: 1.1, scaleY: 0.9, scaleZ: 1.1,
  headRotX: 0.18,
  // Ears drop down and tilt back along the cheeks; tongue sticks out happily.
  earRotX: 0.45,
  earRotZ: 0.78,
  tongueOut: 1
};

const SLEEPING_POSE: DogPose = {
  ...STANDING_POSE,
  bodyY: 0.14, bodyRotX: 0.15, bodyRotZ: 0.22, scaleX: 1.1, scaleY: 0.84, scaleZ: 0.94,
  headX: 0.09, headY: 0.08, headZ: 0.28, headRotX: 0.35, headRotY: -0.45, headRotZ: 0.22,
  earRotX: 0.35, earRotZ: 0.65, tongueOut: 0,
  tailRotX: -1.4, tailRotY: 0.95,
  flX: -0.08, flY: 0.05, flZ: 0.1, frX: 0.08, frY: 0.05, frZ: 0.1,
  blX: -0.15, blY: 0.05, blZ: -0.06, brX: 0.15, brY: 0.05, brZ: -0.06
};

export const DOG_POSE_TARGETS: Readonly<Record<DogState, Readonly<DogPose>>> = {
  WANDERING: STANDING_POSE,
  IDLE_PAUSE: STANDING_POSE,
  GOING_TO_SLEEP: STANDING_POSE,
  SITTING: SITTING_POSE,
  PETTING: PETTING_POSE,
  SLEEPING: SLEEPING_POSE
};

/** `OpenEyesGroup` is visible while awake; `ClosedEyesGroup` while petted or asleep. */
export function areDogEyesClosed(state: DogState, isPetted = false): boolean {
  return isPetted || state === 'PETTING' || state === 'SLEEPING';
}

const HEAD_YAW_LIMIT = 0.6;
const HEAD_PITCH_MIN = -0.4;
const HEAD_PITCH_MAX = 0.5;
const POSE_DAMP = 7;
const PAWS = [
  { key: 'fl', phase: 0 },
  { key: 'fr', phase: Math.PI },
  { key: 'bl', phase: Math.PI },
  { key: 'br', phase: 0 }
] as const;

export interface DogModelProps {
  state: DogState;
  /** Horizontal speed (m/s) from the controller; drives the walk cycle. */
  moveSpeed?: number;
  /** World-space point (player head/camera) the head tracks while sitting / being petted. */
  lookTarget?: THREE.Vector3 | null;
  isPetted?: boolean;
}

function ToonDogPaw({
  gradient,
  pawRef
}: {
  gradient: THREE.DataTexture;
  pawRef: (g: THREE.Group | null) => void;
}): React.JSX.Element {
  return (
    <group ref={pawRef} name="DogPaw">
      <ToonPart color={DOG_PALETTE.fur} gradient={gradient}>
        <capsuleGeometry args={[0.052, 0.08, 4, 8]} />
      </ToonPart>
      <ToonPart color={DOG_PALETTE.belly} gradient={gradient} position={[0, -0.07, 0.015]}>
        <sphereGeometry args={[0.05, 12, 8]} />
      </ToonPart>
    </group>
  );
}

/** Pure visual puppy: detached toon primitives animated procedurally in `useFrame`. */
export function DogModel({
  state,
  moveSpeed = 0,
  lookTarget = null,
  isPetted = false
}: DogModelProps): React.JSX.Element {
  const gradient = useToonGradient();
  const eyesClosed = areDogEyesClosed(state, isPetted);
  const tongueVisibleInit = isPetted || state === 'PETTING';

  const rootRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const leftEarRef = useRef<THREE.Group>(null);
  const rightEarRef = useRef<THREE.Group>(null);
  const tongueRef = useRef<THREE.Group>(null);
  const tailRef = useRef<THREE.Group>(null);
  const pawRefs = useRef<Record<string, THREE.Group | null>>({});
  const poseRef = useRef<DogPose>({ ...DOG_POSE_TARGETS[state] });
  const walkRef = useRef(0);
  const lookYawRef = useRef(0);
  const lookPitchRef = useRef(0);
  const scratch = useRef(new THREE.Vector3());

  const stateRef = useRef(state);
  stateRef.current = state;
  const moveSpeedRef = useRef(moveSpeed);
  moveSpeedRef.current = moveSpeed;
  const lookTargetRef = useRef(lookTarget);
  lookTargetRef.current = lookTarget;
  const isPettedRef = useRef(isPetted);
  isPettedRef.current = isPetted;

  useFrame((frame, delta) => {
    const body = bodyRef.current;
    const head = headRef.current;
    const tail = tailRef.current;
    const root = rootRef.current;
    if (!body || !head || !tail || !root) return;
    const dt = Math.min(Math.max(delta, 0), 0.1);
    const t = frame.clock.elapsedTime;
    const current = stateRef.current;
    const target = isPettedRef.current ? PETTING_POSE : DOG_POSE_TARGETS[current];
    const pose = poseRef.current;
    for (const key of DOG_POSE_KEYS) {
      pose[key] = THREE.MathUtils.damp(pose[key], target[key], POSE_DAMP, dt);
    }

    const walking = current === 'WANDERING' || current === 'GOING_TO_SLEEP';
    walkRef.current = THREE.MathUtils.damp(
      walkRef.current,
      walking ? Math.min(1, moveSpeedRef.current / 1.35) : 0,
      8,
      dt
    );
    const walk = walkRef.current;

    let desiredYaw = 0;
    let desiredPitch = 0;
    const lt = lookTargetRef.current;
    if (lt && (current === 'SITTING' || current === 'PETTING')) {
      const local = root.worldToLocal(scratch.current.copy(lt));
      desiredYaw = THREE.MathUtils.clamp(Math.atan2(local.x, local.z), -HEAD_YAW_LIMIT, HEAD_YAW_LIMIT);
      desiredPitch = THREE.MathUtils.clamp(
        Math.atan2(local.y - 0.45, Math.hypot(local.x, local.z)),
        HEAD_PITCH_MIN,
        HEAD_PITCH_MAX
      );
    }
    lookYawRef.current = THREE.MathUtils.damp(lookYawRef.current, desiredYaw, 8, dt);
    lookPitchRef.current = THREE.MathUtils.damp(lookPitchRef.current, desiredPitch, 8, dt);

    const bob = Math.abs(Math.sin(t * 9)) * 0.035 * walk;
    const roll = Math.sin(t * 4.5) * 0.04 * walk;
    let sx = pose.scaleX;
    let sy = pose.scaleY;
    let sz = pose.scaleZ;
    if (current === 'PETTING' || isPettedRef.current) {
      const wobble = Math.sin(t * 14) * 0.04;
      sx += wobble;
      sy -= wobble;
      sz += wobble;
    } else if (current === 'SLEEPING') {
      const breath = 1 + Math.sin(t * 1.4) * 0.035;
      sx *= breath;
      sy *= breath;
    }
    body.position.y = pose.bodyY + bob;
    body.rotation.set(pose.bodyRotX, 0, pose.bodyRotZ + roll);
    body.scale.set(sx, sy, sz);

    head.position.set(pose.headX, pose.headY, pose.headZ);
    head.rotation.set(
      pose.headRotX - lookPitchRef.current + Math.sin(t * 9) * 0.03 * walk,
      pose.headRotY + lookYawRef.current,
      pose.headRotZ
    );

    // Floppy ears: bounce subtly while walking; droop down cleanly when petted.
    const earBounce = Math.sin(t * 9) * 0.08 * walk;
    if (leftEarRef.current) {
      leftEarRef.current.rotation.set(pose.earRotX + earBounce, 0, pose.earRotZ);
    }
    if (rightEarRef.current) {
      rightEarRef.current.rotation.set(pose.earRotX + earBounce, 0, -pose.earRotZ);
    }

    // Tongue: extends out of the muzzle with a gentle happy pant when petted.
    if (tongueRef.current) {
      const ext = pose.tongueOut;
      tongueRef.current.visible = ext > 0.02;
      const pant = ext > 0.2 ? Math.sin(t * 16) * 0.01 * ext : 0;
      tongueRef.current.position.set(0, -0.075 - ext * 0.02 + pant, 0.11 + ext * 0.07);
      tongueRef.current.scale.set(1, 1, Math.max(0.1, ext));
      tongueRef.current.rotation.set(0.35 * ext, 0, 0);
    }

    // Tail wag per state.
    let sway = Math.sin(t * 3) * 0.12;
    if (current === 'WANDERING' || current === 'GOING_TO_SLEEP') sway = Math.sin(t * 5) * 0.28;
    else if (current === 'SITTING') sway = Math.sin(t * 7) * 0.25;
    else if (current === 'PETTING' || isPettedRef.current) sway = Math.sin(t * 18) * 0.45;
    else if (current === 'SLEEPING') sway = 0;
    tail.rotation.set(pose.tailRotX, pose.tailRotY, pose.tailRotZ + sway);

    for (const paw of PAWS) {
      const g = pawRefs.current[paw.key];
      if (!g) continue;
      const phase = Math.sin(t * 9 + paw.phase);
      const lift = Math.max(0, Math.cos(t * 9 + paw.phase)) * 0.065 * walk;
      g.position.set(
        pose[`${paw.key}X` as keyof DogPose],
        pose[`${paw.key}Y` as keyof DogPose] + lift,
        pose[`${paw.key}Z` as keyof DogPose] + phase * 0.075 * walk
      );
    }
  });

  const setPaw = (key: string) => (g: THREE.Group | null) => {
    pawRefs.current[key] = g;
  };

  return (
    <group ref={rootRef} name="DogModel" userData={{ dogState: state }}>
      <group ref={bodyRef} name="BodyGroup">
        <ToonPart name="TorsoMesh" color={DOG_PALETTE.fur} gradient={gradient} rotation={[Math.PI / 2, 0, 0]}>
          <capsuleGeometry args={[0.175, 0.34, 6, 14]} />
        </ToonPart>
        {/* Cream belly patch */}
        <ToonPart color={DOG_PALETTE.belly} gradient={gradient} outline={false} position={[0, -0.1, 0.04]} scale={[0.82, 0.45, 1.15]}>
          <sphereGeometry args={[0.14, 12, 8]} />
        </ToonPart>
        {/* Blue collar + gold tag */}
        <ToonPart name="CollarMesh" color={DOG_PALETTE.collar} gradient={gradient} position={[0, 0.1, 0.25]}>
          <torusGeometry args={[0.145, 0.026, 8, 20]} />
        </ToonPart>
        <ToonPart name="CollarTagMesh" color={DOG_PALETTE.collarTag} gradient={gradient} outline={false} position={[0, 0.02, 0.36]}>
          <sphereGeometry args={[0.026, 10, 8]} />
        </ToonPart>
        <group ref={tailRef} name="TailPivot" position={[0, 0.08, -0.34]}>
          <ToonPart name="TailMesh" color={DOG_PALETTE.fur} gradient={gradient} position={[0, 0.14, 0]}>
            <capsuleGeometry args={[0.042, 0.22, 4, 10]} />
          </ToonPart>
          <ToonPart color={DOG_PALETTE.belly} gradient={gradient} outline={false} position={[0, 0.25, 0]}>
            <sphereGeometry args={[0.044, 10, 8]} />
          </ToonPart>
        </group>
        <group ref={headRef} name="HeadGroup" position={[0, 0.19, 0.32]}>
          <ToonPart name="HeadMesh" color={DOG_PALETTE.fur} gradient={gradient}>
            <sphereGeometry args={[0.18, 18, 14]} />
          </ToonPart>
          {/* Floppy ears pivoted at the sides of the head */}
          <group ref={leftEarRef} name="LeftEarPivot" position={[-0.15, 0.07, -0.01]}>
            <ToonPart name="LeftEarMesh" color={DOG_PALETTE.ear} gradient={gradient} position={[-0.03, -0.08, 0]} scale={[0.55, 1.0, 0.72]}>
              <capsuleGeometry args={[0.055, 0.11, 4, 10]} />
            </ToonPart>
          </group>
          <group ref={rightEarRef} name="RightEarPivot" position={[0.15, 0.07, -0.01]}>
            <ToonPart name="RightEarMesh" color={DOG_PALETTE.ear} gradient={gradient} position={[0.03, -0.08, 0]} scale={[0.55, 1.0, 0.72]}>
              <capsuleGeometry args={[0.055, 0.11, 4, 10]} />
            </ToonPart>
          </group>
          {/* Snout & dark puppy nose */}
          <ToonPart name="MuzzleMesh" color={DOG_PALETTE.muzzle} gradient={gradient} position={[0, -0.045, 0.15]} scale={[1.05, 0.75, 0.95]}>
            <sphereGeometry args={[0.085, 12, 10]} />
          </ToonPart>
          <ToonPart name="NoseMesh" color={DOG_PALETTE.nose} gradient={gradient} outline={false} position={[0, -0.015, 0.23]} scale={[1.15, 0.8, 0.8]}>
            <sphereGeometry args={[0.026, 10, 8]} />
          </ToonPart>
          {/* Pink tongue that sticks out when petted */}
          <group ref={tongueRef} name="TongueGroup" visible={tongueVisibleInit} position={[0, -0.075, 0.11]}>
            <ToonPart name="TongueMesh" color={DOG_PALETTE.tongue} gradient={gradient} outline={false} scale={[0.8, 0.35, 1.35]}>
              <sphereGeometry args={[0.032, 10, 8]} />
            </ToonPart>
          </group>
          <group name="OpenEyesGroup" visible={!eyesClosed}>
            <ToonPart color={DOG_PALETTE.eyes} gradient={gradient} outline={false} position={[-0.07, 0.045, 0.155]}>
              <sphereGeometry args={[0.032, 10, 8]} />
            </ToonPart>
            <ToonPart color={DOG_PALETTE.eyes} gradient={gradient} outline={false} position={[0.07, 0.045, 0.155]}>
              <sphereGeometry args={[0.032, 10, 8]} />
            </ToonPart>
          </group>
          <group name="ClosedEyesGroup" visible={eyesClosed}>
            <ToonPart color={DOG_PALETTE.eyes} gradient={gradient} outline={false} position={[-0.07, 0.045, 0.16]} rotation={[0, 0, 0.35]}>
              <boxGeometry args={[0.06, 0.014, 0.012]} />
            </ToonPart>
            <ToonPart color={DOG_PALETTE.eyes} gradient={gradient} outline={false} position={[0.07, 0.045, 0.16]} rotation={[0, 0, -0.35]}>
              <boxGeometry args={[0.06, 0.014, 0.012]} />
            </ToonPart>
          </group>
        </group>
      </group>
      <ToonDogPaw gradient={gradient} pawRef={setPaw('fl')} />
      <ToonDogPaw gradient={gradient} pawRef={setPaw('fr')} />
      <ToonDogPaw gradient={gradient} pawRef={setPaw('bl')} />
      <ToonDogPaw gradient={gradient} pawRef={setPaw('br')} />
    </group>
  );
}

export default DogModel;
