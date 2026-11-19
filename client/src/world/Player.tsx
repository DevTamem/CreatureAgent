import React, { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CapsuleCollider, RigidBody, interactionGroups } from '@react-three/rapier';
import type { RapierRigidBody } from '@react-three/rapier';
import * as THREE from 'three';
import {
  CAFFEINATED_SPEED_MULTIPLIER,
  LAYER,
  NO_KEYS,
  PLAYER,
  applyMouseLook,
  dampVelocity,
  isOutOfBounds,
  keyToMove,
  wishDirection
} from './worldConfig.js';
import type { MoveKeys } from './worldConfig.js';
import { playerBuffStore } from './navGraph.js';

export interface PlayerProps {
  sensitivity: number;
  /** When true, movement stops, pointer lock is released and not restored automatically. */
  overlayOpen: boolean;
  onLockChange: (locked: boolean) => void;
  /** Incremented whenever the player triggers an in-world interaction (e.g. pressing 'E'). */
  pointTrigger?: number;
  /** Optional explicit override for the 30s caffeinated +20% walk speed buff. */
  caffeinated?: boolean;
}

export const HAND_POINT_DURATION = 0.65;

const HAND_SKIN_COLOR = '#ffcdb2';
const HAND_PALM_ACCENT = '#f4a28c';
const HAND_CUFF_COLOR = '#fff4e0';
const HAND_SLEEVE_COLOR = '#6366f1';

/**
 * Computes the normalized [0..1] pointing animation weight for a remaining timer in seconds.
 * Smoothly reaches forward (0 -> 1), holds briefly at apex, and smoothly returns to rest (1 -> 0).
 */
export function computeHandPointWeight(remainingTimer: number): number {
  if (remainingTimer <= 0) return 0;
  const elapsed = Math.max(0, Math.min(HAND_POINT_DURATION, HAND_POINT_DURATION - remainingTimer));
  const progress = elapsed / HAND_POINT_DURATION;
  if (progress < 0.35) {
    const t = progress / 0.35;
    return Math.sin(t * (Math.PI / 2));
  }
  if (progress < 0.55) {
    return 1;
  }
  const t = (progress - 0.55) / 0.45;
  return 0.5 * (1 + Math.cos(t * Math.PI));
}

const CAPSULE_HALF = (PLAYER.height - 2 * PLAYER.radius) / 2;
const BODY_Y = PLAYER.height / 2 + 0.02;

/**
 * First-person controller: explicit click -> pointer lock, mouse look with pitch clamp,
 * normalized WASD, damped velocity applied to a Rapier dynamic capsule (no jumping),
 * and camera-attached cartoon hands with contextual pointing animation.
 */
export function Player({
  sensitivity,
  overlayOpen,
  onLockChange,
  pointTrigger = 0,
  caffeinated
}: PlayerProps): React.JSX.Element {
  const body = useRef<RapierRigidBody>(null);
  const keys = useRef<MoveKeys>({ ...NO_KEYS });
  const look = useRef<{ yaw: number; pitch: number }>({ yaw: PLAYER.spawnYaw, pitch: 0 });
  const vel = useRef({ x: 0, z: 0 });
  const locked = useRef(false);
  const overlayRef = useRef(overlayOpen);
  const sensRef = useRef(sensitivity);
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);

  // First-person cartoon hand & speed trail refs
  const handsRootRef = useRef<THREE.Group>(null);
  const speedTrailsRef = useRef<THREE.Group>(null);
  const leftHandRef = useRef<THREE.Group>(null);
  const rightHandRef = useRef<THREE.Group>(null);
  const rightIndexRef = useRef<THREE.Group>(null);
  const rightMiddleRef = useRef<THREE.Group>(null);
  const rightRingRef = useRef<THREE.Group>(null);
  const rightPinkyRef = useRef<THREE.Group>(null);
  const rightThumbRef = useRef<THREE.Group>(null);

  const pointTimerRef = useRef(0);
  const pointBlendRef = useRef(0);
  const prevPointTriggerRef = useRef(pointTrigger);

  sensRef.current = sensitivity;

  // Trigger pointing animation when pointTrigger increments from parent interaction
  useEffect(() => {
    if (pointTrigger !== prevPointTriggerRef.current) {
      prevPointTriggerRef.current = pointTrigger;
      pointTimerRef.current = HAND_POINT_DURATION;
    }
  }, [pointTrigger]);

  // Attach first-person cartoon hands directly to the camera so they follow the player's view
  useEffect(() => {
    const hands = handsRootRef.current;
    if (!hands) return;
    if (!camera.parent) {
      scene.add(camera);
    }
    camera.add(hands);
    return () => {
      camera.remove(hands);
    };
  }, [camera, scene]);

  const wasOverlayOpen = useRef(overlayOpen);

  useEffect(() => {
    overlayRef.current = overlayOpen;
    if (overlayOpen) {
      keys.current = { ...NO_KEYS };
      vel.current = { x: 0, z: 0 };
      if (document.pointerLockElement) document.exitPointerLock();
    } else if (wasOverlayOpen.current) {
      // Overlay just closed (e.g. Escape): attempt to resume first-person control. Browsers may
      // refuse without a fresh user gesture; the HUD then shows "Click to look around".
      try {
        const result = gl.domElement.requestPointerLock() as unknown;
        if (result instanceof Promise) result.catch(() => undefined);
      } catch {
        /* refused; player clicks to resume */
      }
    }
    wasOverlayOpen.current = overlayOpen;
  }, [overlayOpen, gl]);

  useEffect(() => {
    const canvas = gl.domElement;
    const clearKeys = (): void => {
      keys.current = { ...NO_KEYS };
    };

    const onClick = (): void => {
      if (overlayRef.current || document.pointerLockElement === canvas) return;
      try {
        const result = canvas.requestPointerLock() as unknown;
        if (result instanceof Promise) result.catch(() => undefined);
      } catch {
        /* lock refused; player can click again */
      }
    };
    const onLockState = (): void => {
      const isLocked = document.pointerLockElement === canvas;
      locked.current = isLocked;
      if (!isLocked) clearKeys();
      onLockChange(isLocked);
    };
    const onMouseMove = (e: MouseEvent): void => {
      if (!locked.current) return;
      look.current = applyMouseLook(look.current, e.movementX, e.movementY, sensRef.current);
    };
    const onKey = (down: boolean) => (e: KeyboardEvent) => {
      if (overlayRef.current) return;
      if (
        e.target instanceof HTMLElement &&
        (e.target.isContentEditable ||
          /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) ||
          Boolean(
            e.target.closest(
              '.terminal-panel, .slide-over-drawer, .game-modal, .dashboard-overlay-open'
            )
          ))
      ) {
        return;
      }
      if (down && e.code === 'KeyE' && !e.repeat) {
        pointTimerRef.current = HAND_POINT_DURATION;
      }
      if (!locked.current) return;
      const k = keyToMove(e.code);
      if (!k) return;
      e.preventDefault();
      keys.current = { ...keys.current, [k]: down };
    };
    const onKeyDown = onKey(true);
    const onKeyUp = (e: KeyboardEvent): void => {
      // Always honor key release so keys can never get stuck.
      const k = keyToMove(e.code);
      if (k) keys.current = { ...keys.current, [k]: false };
    };

    canvas.addEventListener('click', onClick);
    document.addEventListener('pointerlockchange', onLockState);
    document.addEventListener('pointerlockerror', onLockState);
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearKeys);
    document.addEventListener('visibilitychange', clearKeys);

    return () => {
      canvas.removeEventListener('click', onClick);
      document.removeEventListener('pointerlockchange', onLockState);
      document.removeEventListener('pointerlockerror', onLockState);
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearKeys);
      document.removeEventListener('visibilitychange', clearKeys);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      keys.current = { ...NO_KEYS };
    };
  }, [gl, onLockChange]);

  const euler = useRef(new THREE.Euler(0, 0, 0, 'YXZ'));

  useFrame(({ clock }, dt) => {
    const safeDt = Math.max(0, Math.min(dt, 0.1));
    const elapsed = clock.getElapsedTime();

    // Update pointing animation timer & smooth blend factor
    if (pointTimerRef.current > 0) {
      pointTimerRef.current = Math.max(0, pointTimerRef.current - safeDt);
    }
    const targetPointWeight = computeHandPointWeight(pointTimerRef.current);
    const blendRate = 1 - Math.exp(-18 * (safeDt || 1 / 60));
    pointBlendRef.current += (targetPointWeight - pointBlendRef.current) * blendRate;
    if (pointTimerRef.current === 0 && pointBlendRef.current < 0.001) {
      pointBlendRef.current = 0;
    }
    const p = pointBlendRef.current;

    const isCaffeinated = caffeinated ?? playerBuffStore.getState().caffeinated;
    const effectiveWalkSpeed = isCaffeinated
      ? PLAYER.walkSpeed * CAFFEINATED_SPEED_MULTIPLIER
      : PLAYER.walkSpeed;

    const speed = Math.hypot(vel.current.x, vel.current.z);
    const walkRatio = Math.min(1, speed / effectiveWalkSpeed);
    const idleBobY = Math.sin(elapsed * 2.2) * 0.005;
    const walkBobY = Math.abs(Math.sin(elapsed * (isCaffeinated ? 10.5 : 8.5))) * 0.014 * walkRatio;
    const walkSwayX = Math.cos(elapsed * (isCaffeinated ? 5.25 : 4.25)) * 0.01 * walkRatio;

    if (speedTrailsRef.current) {
      speedTrailsRef.current.visible = isCaffeinated;
      speedTrailsRef.current.userData.caffeinated = isCaffeinated;
      speedTrailsRef.current.userData.effectiveWalkSpeed = effectiveWalkSpeed;
    }

    const leftHand = leftHandRef.current;
    if (leftHand) {
      leftHand.position.set(
        -0.25 + walkSwayX - p * 0.015,
        -0.21 + idleBobY - walkBobY - p * 0.025,
        -0.36 + p * 0.02
      );
      leftHand.rotation.set(0.22 - p * 0.06, 0.2, -0.1 - p * 0.04);
    }

    const rightHand = rightHandRef.current;
    if (rightHand) {
      rightHand.position.set(
        0.25 - walkSwayX - p * 0.11,
        -0.21 + idleBobY + walkBobY * (1 - p) + p * 0.1,
        -0.36 - p * 0.16
      );
      rightHand.rotation.set(
        0.22 * (1 - p) + 0.02 * p,
        -0.2 * (1 - p) - 0.05 * p,
        0.1 * (1 - p) - 0.04 * p
      );
      rightHand.userData.pointingWeight = p;
    }

    // Articulate right-hand fingers for human pointing gesture:
    // Index finger extends straight forward while middle, ring, and pinky curl into the palm.
    if (rightIndexRef.current) {
      rightIndexRef.current.rotation.x = -0.35 * (1 - p) + 0.04 * p;
    }
    if (rightMiddleRef.current) {
      rightMiddleRef.current.rotation.x = -0.42 * (1 - p) - 1.35 * p;
    }
    if (rightRingRef.current) {
      rightRingRef.current.rotation.x = -0.48 * (1 - p) - 1.42 * p;
    }
    if (rightPinkyRef.current) {
      rightPinkyRef.current.rotation.x = -0.54 * (1 - p) - 1.48 * p;
    }
    if (rightThumbRef.current) {
      rightThumbRef.current.rotation.set(
        0.15 * (1 - p) - 0.25 * p,
        0.35 * (1 - p) + 0.65 * p,
        0.4 * (1 - p) + 0.2 * p
      );
    }

    const rb = body.current;
    if (!rb) return;
    const t = rb.translation();
    if (isOutOfBounds(t)) {
      rb.setTranslation({ x: PLAYER.spawn[0], y: BODY_Y, z: PLAYER.spawn[2] }, true);
      rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
      vel.current = { x: 0, z: 0 };
      look.current = { yaw: PLAYER.spawnYaw, pitch: 0 };
      return;
    }

    const active = locked.current && !overlayRef.current;
    const wish = active ? wishDirection(keys.current, look.current.yaw) : { x: 0, z: 0 };
    vel.current = dampVelocity(
      vel.current,
      { x: wish.x * effectiveWalkSpeed, z: wish.z * effectiveWalkSpeed },
      dt
    );
    const lv = rb.linvel();
    // Keep vertical velocity for gravity only; never apply upward input (no jumping).
    rb.setLinvel({ x: vel.current.x, y: Math.min(lv.y, 0), z: vel.current.z }, true);

    camera.position.set(t.x, t.y - PLAYER.height / 2 + PLAYER.eyeHeight, t.z);
    euler.current.set(look.current.pitch, look.current.yaw, 0);
    camera.quaternion.setFromEuler(euler.current);
    camera.updateMatrixWorld();
  });

  return (
    <>
      <RigidBody
        ref={body}
        name="player"
        type="dynamic"
        position={[PLAYER.spawn[0], BODY_Y, PLAYER.spawn[2]]}
        enabledRotations={[false, false, false]}
        linearDamping={0}
        canSleep={false}
        ccd
      >
        <CapsuleCollider
          args={[CAPSULE_HALF, PLAYER.radius]}
          friction={0}
          collisionGroups={interactionGroups(LAYER.PLAYER, [LAYER.WORLD])}
        />
      </RigidBody>

      {/* First-person cartoon hands attached directly to the player's camera */}
      <group
        ref={handsRootRef}
        name="player-hands"
        userData={{ testId: 'player-hands' }}
      >
        {/* Subtle cartoon speed trails shown during the 30-second caffeinated buff */}
        <group
          ref={speedTrailsRef}
          name="player-speed-trails"
          visible={Boolean(caffeinated)}
          userData={{
            testId: 'player-speed-trails',
            caffeinated: Boolean(caffeinated),
            effectiveWalkSpeed: caffeinated
              ? PLAYER.walkSpeed * CAFFEINATED_SPEED_MULTIPLIER
              : PLAYER.walkSpeed
          }}
        >
          <mesh position={[-0.38, -0.06, -0.45]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.004, 0.001, 0.28, 6]} />
            <meshBasicMaterial color="#fbbf24" transparent opacity={0.55} />
          </mesh>
          <mesh position={[0.38, -0.06, -0.45]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.004, 0.001, 0.28, 6]} />
            <meshBasicMaterial color="#fbbf24" transparent opacity={0.55} />
          </mesh>
        </group>

        {/* Left Cartoon Hand */}
        <group
          ref={leftHandRef}
          name="player-hand-left"
          position={[-0.25, -0.21, -0.36]}
          rotation={[0.22, 0.2, -0.1]}
          userData={{ testId: 'player-hand-left', side: 'left' }}
        >
          {/* Sleeve & Cuff */}
          <mesh position={[0, -0.008, 0.11]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.036, 0.042, 0.11, 8]} />
            <meshStandardMaterial color={HAND_SLEEVE_COLOR} flatShading />
          </mesh>
          <mesh position={[0, -0.006, 0.056]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.033, 0.035, 0.022, 8]} />
            <meshStandardMaterial color={HAND_CUFF_COLOR} flatShading />
          </mesh>
          {/* Wrist & Palm */}
          <mesh position={[0, -0.004, 0.036]}>
            <boxGeometry args={[0.056, 0.026, 0.032]} />
            <meshStandardMaterial color={HAND_SKIN_COLOR} flatShading />
          </mesh>
          <mesh position={[0, 0, 0]}>
            <boxGeometry args={[0.074, 0.03, 0.076]} />
            <meshStandardMaterial color={HAND_SKIN_COLOR} flatShading />
          </mesh>
          <mesh position={[0, -0.009, 0]}>
            <sphereGeometry args={[0.031, 8, 6]} />
            <meshStandardMaterial color={HAND_PALM_ACCENT} flatShading />
          </mesh>
          {/* Left Thumb (inward on +X side) */}
          <group position={[0.042, -0.004, -0.008]} rotation={[0.15, -0.35, -0.4]}>
            <mesh position={[0, 0, -0.022]}>
              <boxGeometry args={[0.02, 0.02, 0.044]} />
              <meshStandardMaterial color={HAND_SKIN_COLOR} flatShading />
            </mesh>
            <mesh position={[0, 0, -0.045]}>
              <sphereGeometry args={[0.011, 6, 5]} />
              <meshStandardMaterial color={HAND_SKIN_COLOR} flatShading />
            </mesh>
          </group>
          {/* Left 4 Fingers (Index, Middle, Ring, Pinky) */}
          {[
            { x: 0.025, len: 0.056, curl: -0.35 },
            { x: 0.008, len: 0.062, curl: -0.42 },
            { x: -0.009, len: 0.056, curl: -0.48 },
            { x: -0.026, len: 0.046, curl: -0.54 }
          ].map((f, idx) => (
            <group key={idx} position={[f.x, 0.003, -0.038]} rotation={[f.curl, 0, 0]}>
              <mesh position={[0, 0, -f.len / 2]}>
                <boxGeometry args={[0.015, 0.016, f.len]} />
                <meshStandardMaterial color={HAND_SKIN_COLOR} flatShading />
              </mesh>
              <mesh position={[0, 0, -f.len]}>
                <sphereGeometry args={[0.0085, 6, 5]} />
                <meshStandardMaterial color={HAND_SKIN_COLOR} flatShading />
              </mesh>
            </group>
          ))}
        </group>

        {/* Right Cartoon Hand (Contextually points forward on interact 'E') */}
        <group
          ref={rightHandRef}
          name="player-hand-right"
          position={[0.25, -0.21, -0.36]}
          rotation={[0.22, -0.2, 0.1]}
          userData={{ testId: 'player-hand-right', side: 'right', pointingWeight: 0 }}
        >
          {/* Sleeve & Cuff */}
          <mesh position={[0, -0.008, 0.11]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.036, 0.042, 0.11, 8]} />
            <meshStandardMaterial color={HAND_SLEEVE_COLOR} flatShading />
          </mesh>
          <mesh position={[0, -0.006, 0.056]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.033, 0.035, 0.022, 8]} />
            <meshStandardMaterial color={HAND_CUFF_COLOR} flatShading />
          </mesh>
          {/* Wrist & Palm */}
          <mesh position={[0, -0.004, 0.036]}>
            <boxGeometry args={[0.056, 0.026, 0.032]} />
            <meshStandardMaterial color={HAND_SKIN_COLOR} flatShading />
          </mesh>
          <mesh position={[0, 0, 0]}>
            <boxGeometry args={[0.074, 0.03, 0.076]} />
            <meshStandardMaterial color={HAND_SKIN_COLOR} flatShading />
          </mesh>
          <mesh position={[0, -0.009, 0]}>
            <sphereGeometry args={[0.031, 8, 6]} />
            <meshStandardMaterial color={HAND_PALM_ACCENT} flatShading />
          </mesh>
          {/* Right Thumb (inward on -X side) */}
          <group
            ref={rightThumbRef}
            name="player-hand-right-thumb"
            position={[-0.042, -0.004, -0.008]}
            rotation={[0.15, 0.35, 0.4]}
          >
            <mesh position={[0, 0, -0.022]}>
              <boxGeometry args={[0.02, 0.02, 0.044]} />
              <meshStandardMaterial color={HAND_SKIN_COLOR} flatShading />
            </mesh>
            <mesh position={[0, 0, -0.045]}>
              <sphereGeometry args={[0.011, 6, 5]} />
              <meshStandardMaterial color={HAND_SKIN_COLOR} flatShading />
            </mesh>
          </group>
          {/* Right Index Finger (Points straight out when interacting) */}
          <group
            ref={rightIndexRef}
            name="player-hand-right-index"
            position={[-0.025, 0.003, -0.038]}
            rotation={[-0.35, 0, 0]}
          >
            <mesh position={[0, 0, -0.03]}>
              <boxGeometry args={[0.016, 0.016, 0.06]} />
              <meshStandardMaterial color={HAND_SKIN_COLOR} flatShading />
            </mesh>
            <mesh position={[0, 0, -0.062]}>
              <sphereGeometry args={[0.009, 6, 5]} />
              <meshStandardMaterial color={HAND_SKIN_COLOR} flatShading />
            </mesh>
          </group>
          {/* Right Middle Finger */}
          <group
            ref={rightMiddleRef}
            name="player-hand-right-middle"
            position={[-0.008, 0.003, -0.038]}
            rotation={[-0.42, 0, 0]}
          >
            <mesh position={[0, 0, -0.031]}>
              <boxGeometry args={[0.015, 0.016, 0.062]} />
              <meshStandardMaterial color={HAND_SKIN_COLOR} flatShading />
            </mesh>
            <mesh position={[0, 0, -0.063]}>
              <sphereGeometry args={[0.0085, 6, 5]} />
              <meshStandardMaterial color={HAND_SKIN_COLOR} flatShading />
            </mesh>
          </group>
          {/* Right Ring Finger */}
          <group
            ref={rightRingRef}
            name="player-hand-right-ring"
            position={[0.009, 0.002, -0.038]}
            rotation={[-0.48, 0, 0]}
          >
            <mesh position={[0, 0, -0.028]}>
              <boxGeometry args={[0.015, 0.016, 0.056]} />
              <meshStandardMaterial color={HAND_SKIN_COLOR} flatShading />
            </mesh>
            <mesh position={[0, 0, -0.057]}>
              <sphereGeometry args={[0.0085, 6, 5]} />
              <meshStandardMaterial color={HAND_SKIN_COLOR} flatShading />
            </mesh>
          </group>
          {/* Right Pinky Finger */}
          <group
            ref={rightPinkyRef}
            name="player-hand-right-pinky"
            position={[0.026, 0.001, -0.038]}
            rotation={[-0.54, 0, 0]}
          >
            <mesh position={[0, 0, -0.023]}>
              <boxGeometry args={[0.014, 0.015, 0.046]} />
              <meshStandardMaterial color={HAND_SKIN_COLOR} flatShading />
            </mesh>
            <mesh position={[0, 0, -0.047]}>
              <sphereGeometry args={[0.008, 6, 5]} />
              <meshStandardMaterial color={HAND_SKIN_COLOR} flatShading />
            </mesh>
          </group>
        </group>
      </group>
    </>
  );
}
