import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CAT_PALETTE, type CatState } from './catTypes.js';
import { useToonGradient } from './useToonGradient.js';
import { ToonPart } from './ToonPart.js';

/* ---------------- Procedural poses ---------------- */

export interface CatPose {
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

export const CAT_POSE_KEYS = [
  'bodyY', 'bodyRotX', 'bodyRotZ', 'scaleX', 'scaleY', 'scaleZ',
  'headX', 'headY', 'headZ', 'headRotX', 'headRotY', 'headRotZ',
  'tailRotX', 'tailRotY', 'tailRotZ',
  'flX', 'flY', 'flZ', 'frX', 'frY', 'frZ', 'blX', 'blY', 'blZ', 'brX', 'brY', 'brZ'
] as const satisfies readonly (keyof CatPose)[];

const STANDING_POSE: CatPose = {
  bodyY: 0.36, bodyRotX: 0, bodyRotZ: 0, scaleX: 1, scaleY: 1, scaleZ: 1,
  headX: 0, headY: 0.18, headZ: 0.34, headRotX: 0, headRotY: 0, headRotZ: 0,
  tailRotX: -0.4, tailRotY: 0, tailRotZ: 0,
  flX: -0.1, flY: 0.12, flZ: 0.2, frX: 0.1, frY: 0.12, frZ: 0.2,
  blX: -0.11, blY: 0.12, blZ: -0.2, brX: 0.11, brY: 0.12, brZ: -0.2
};

const SITTING_POSE: CatPose = {
  ...STANDING_POSE,
  bodyY: 0.22, bodyRotX: -0.45,
  headY: 0.2, headZ: 0.3, headRotX: 0.4,
  tailRotX: -1.25, tailRotY: 0.25,
  flX: -0.08, flY: 0.13, flZ: 0.24, frX: 0.08, frY: 0.13, frZ: 0.24,
  blX: -0.17, blY: 0.07, blZ: -0.06, brX: 0.17, brY: 0.07, brZ: -0.06
};

const PETTING_POSE: CatPose = {
  ...SITTING_POSE,
  scaleX: 1.12, scaleY: 0.88, scaleZ: 1.12,
  headRotX: 0.15 // extra upward tilt toward the player's hand
};

const SLEEPING_POSE: CatPose = {
  ...STANDING_POSE,
  bodyY: 0.14, bodyRotX: 0.15, bodyRotZ: 0.25, scaleX: 1.12, scaleY: 0.82, scaleZ: 0.92,
  headX: 0.1, headY: 0.08, headZ: 0.3, headRotX: 0.35, headRotY: -0.5, headRotZ: 0.25,
  tailRotX: -1.45, tailRotY: 1.1,
  flX: -0.08, flY: 0.05, flZ: 0.1, frX: 0.08, frY: 0.05, frZ: 0.1,
  blX: -0.15, blY: 0.05, blZ: -0.06, brX: 0.15, brY: 0.05, brZ: -0.06
};

export const CAT_POSE_TARGETS: Readonly<Record<CatState, Readonly<CatPose>>> = {
  WANDERING: STANDING_POSE,
  IDLE_PAUSE: STANDING_POSE,
  GOING_TO_SLEEP: STANDING_POSE,
  SITTING: SITTING_POSE,
  PETTING: PETTING_POSE,
  SLEEPING: SLEEPING_POSE
};

/** `OpenEyesGroup` is visible while awake; `ClosedEyesGroup` while petted or asleep. */
export function areEyesClosed(state: CatState, isPetted = false): boolean {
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

export interface CatModelProps {
  state: CatState;
  /** Horizontal speed (m/s) from the controller; drives the walk cycle. */
  moveSpeed?: number;
  /** World-space point (player head/camera) the head tracks while sitting / being petted. */
  lookTarget?: THREE.Vector3 | null;
  isPetted?: boolean;
}

function ToonPaw({
  gradient,
  pawRef
}: {
  gradient: THREE.DataTexture;
  pawRef: (g: THREE.Group | null) => void;
}): React.JSX.Element {
  return (
    <group ref={pawRef} name="CatPaw">
      <ToonPart color={CAT_PALETTE.fur} gradient={gradient}>
        <capsuleGeometry args={[0.05, 0.08, 4, 8]} />
      </ToonPart>
      <ToonPart color={CAT_PALETTE.muzzle} gradient={gradient} position={[0, -0.07, 0.01]}>
        <sphereGeometry args={[0.048, 12, 8]} />
      </ToonPart>
    </group>
  );
}

/** Pure visual cat: a hierarchy of detached primitives animated procedurally in `useFrame`. */
export function CatModel({
  state,
  moveSpeed = 0,
  lookTarget = null,
  isPetted = false
}: CatModelProps): React.JSX.Element {
  const gradient = useToonGradient();
  const eyesClosed = areEyesClosed(state, isPetted);

  const rootRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const tailRef = useRef<THREE.Group>(null);
  const pawRefs = useRef<Record<string, THREE.Group | null>>({});
  const poseRef = useRef<CatPose>({ ...CAT_POSE_TARGETS[state] });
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

  useFrame((frame, delta) => {
    const body = bodyRef.current;
    const head = headRef.current;
    const tail = tailRef.current;
    const root = rootRef.current;
    if (!body || !head || !tail || !root) return;
    const dt = Math.min(Math.max(delta, 0), 0.1);
    const t = frame.clock.elapsedTime;
    const current = stateRef.current;
    const target = CAT_POSE_TARGETS[current];
    const pose = poseRef.current;
    for (const key of CAT_POSE_KEYS) {
      pose[key] = THREE.MathUtils.damp(pose[key], target[key], POSE_DAMP, dt);
    }

    const walking = current === 'WANDERING' || current === 'GOING_TO_SLEEP';
    walkRef.current = THREE.MathUtils.damp(
      walkRef.current,
      walking ? Math.min(1, moveSpeedRef.current / 1.2) : 0,
      8,
      dt
    );
    const walk = walkRef.current;

    // Look-at: head yaw/pitch toward the player's head while sitting / being petted.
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

    // Body: walk bob/roll, petting squash & stretch, sleeping breathing.
    const bob = Math.abs(Math.sin(t * 8)) * 0.03 * walk;
    const roll = Math.sin(t * 4) * 0.04 * walk;
    let sx = pose.scaleX;
    let sy = pose.scaleY;
    let sz = pose.scaleZ;
    if (current === 'PETTING') {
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
      pose.headRotX - lookPitchRef.current + Math.sin(t * 8) * 0.03 * walk,
      pose.headRotY + lookYawRef.current,
      pose.headRotZ
    );

    // Tail sway per state.
    let sway = Math.sin(t * 2) * 0.1;
    if (current === 'WANDERING' || current === 'GOING_TO_SLEEP') sway = Math.sin(t * 3) * 0.25;
    else if (current === 'SITTING') sway = Math.sin(t * 2) * 0.15;
    else if (current === 'PETTING') sway = Math.sin(t * 10) * 0.35;
    else if (current === 'SLEEPING') sway = 0;
    tail.rotation.set(pose.tailRotX, pose.tailRotY, pose.tailRotZ + sway);

    // Floating paws: diagonal gait while walking.
    for (const paw of PAWS) {
      const g = pawRefs.current[paw.key];
      if (!g) continue;
      const phase = Math.sin(t * 8 + paw.phase);
      const lift = Math.max(0, Math.cos(t * 8 + paw.phase)) * 0.06 * walk;
      g.position.set(
        pose[`${paw.key}X` as keyof CatPose],
        pose[`${paw.key}Y` as keyof CatPose] + lift,
        pose[`${paw.key}Z` as keyof CatPose] + phase * 0.07 * walk
      );
    }
  });

  const setPaw = (key: string) => (g: THREE.Group | null) => {
    pawRefs.current[key] = g;
  };

  return (
    <group ref={rootRef} name="CatModel" userData={{ catState: state }}>
      <group ref={bodyRef} name="BodyGroup">
        <ToonPart name="TorsoMesh" color={CAT_PALETTE.fur} gradient={gradient} rotation={[Math.PI / 2, 0, 0]}>
          <capsuleGeometry args={[0.17, 0.36, 6, 14]} />
        </ToonPart>
        {/* Ginger stripes on the back */}
        <ToonPart color={CAT_PALETTE.accent} gradient={gradient} outline={false} position={[0, 0.15, -0.05]} scale={[1, 0.25, 0.4]}>
          <sphereGeometry args={[0.17, 12, 8]} />
        </ToonPart>
        <ToonPart name="CollarMesh" color={CAT_PALETTE.collar} gradient={gradient} position={[0, 0.1, 0.27]}>
          <torusGeometry args={[0.14, 0.025, 8, 20]} />
        </ToonPart>
        <group ref={tailRef} name="TailPivot" position={[0, 0.08, -0.36]}>
          <ToonPart name="TailMesh" color={CAT_PALETTE.accent} gradient={gradient} position={[0, 0.18, 0]}>
            <capsuleGeometry args={[0.045, 0.3, 4, 10]} />
          </ToonPart>
        </group>
        <group ref={headRef} name="HeadGroup" position={[0, 0.18, 0.34]}>
          <ToonPart name="HeadMesh" color={CAT_PALETTE.fur} gradient={gradient}>
            <sphereGeometry args={[0.17, 18, 14]} />
          </ToonPart>
          <ToonPart name="LeftEarMesh" color={CAT_PALETTE.accent} gradient={gradient} position={[-0.1, 0.17, 0]} rotation={[0, 0, 0.25]}>
            <coneGeometry args={[0.06, 0.14, 4]} />
          </ToonPart>
          <ToonPart name="RightEarMesh" color={CAT_PALETTE.accent} gradient={gradient} position={[0.1, 0.17, 0]} rotation={[0, 0, -0.25]}>
            <coneGeometry args={[0.06, 0.14, 4]} />
          </ToonPart>
          <ToonPart name="MuzzleMesh" color={CAT_PALETTE.muzzle} gradient={gradient} position={[0, -0.05, 0.14]} scale={[1, 0.7, 0.8]}>
            <sphereGeometry args={[0.08, 12, 10]} />
          </ToonPart>
          <ToonPart name="NoseMesh" color={CAT_PALETTE.nose} gradient={gradient} outline={false} position={[0, -0.02, 0.21]} rotation={[0, 0, Math.PI]}>
            <coneGeometry args={[0.025, 0.03, 3]} />
          </ToonPart>
          <group name="OpenEyesGroup" visible={!eyesClosed}>
            <ToonPart color={CAT_PALETTE.eyes} gradient={gradient} outline={false} position={[-0.07, 0.04, 0.15]}>
              <sphereGeometry args={[0.03, 10, 8]} />
            </ToonPart>
            <ToonPart color={CAT_PALETTE.eyes} gradient={gradient} outline={false} position={[0.07, 0.04, 0.15]}>
              <sphereGeometry args={[0.03, 10, 8]} />
            </ToonPart>
          </group>
          <group name="ClosedEyesGroup" visible={eyesClosed}>
            <ToonPart color={CAT_PALETTE.eyes} gradient={gradient} outline={false} position={[-0.07, 0.04, 0.155]} rotation={[0, 0, 0.35]}>
              <boxGeometry args={[0.06, 0.014, 0.012]} />
            </ToonPart>
            <ToonPart color={CAT_PALETTE.eyes} gradient={gradient} outline={false} position={[0.07, 0.04, 0.155]} rotation={[0, 0, -0.35]}>
              <boxGeometry args={[0.06, 0.014, 0.012]} />
            </ToonPart>
          </group>
        </group>
      </group>
      <ToonPaw gradient={gradient} pawRef={setPaw('fl')} />
      <ToonPaw gradient={gradient} pawRef={setPaw('fr')} />
      <ToonPaw gradient={gradient} pawRef={setPaw('bl')} />
      <ToonPaw gradient={gradient} pawRef={setPaw('br')} />
    </group>
  );
}

export default CatModel;
