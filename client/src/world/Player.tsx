import React, { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CapsuleCollider, RigidBody, interactionGroups } from '@react-three/rapier';
import type { RapierRigidBody } from '@react-three/rapier';
import * as THREE from 'three';
import {
  LAYER,
  NO_KEYS,
  PERSONAL_CHAIR,
  PLAYER,
  applyMouseLook,
  dampVelocity,
  isOutOfBounds,
  keyToMove,
  wishDirection
} from './worldConfig.js';
import type { MoveKeys, SeatAnchor } from './worldConfig.js';
import { playerBuffStore } from './navGraph.js';
import { ToonMaterial } from './toon/toonStyle.js';

export interface PlayerProps {
  sensitivity: number;
  /** When true, movement stops, pointer lock is released and not restored automatically. */
  overlayOpen: boolean;
  onLockChange: (locked: boolean) => void;
  /** Incremented whenever the player triggers an in-world interaction (e.g. pressing 'E'). */
  pointTrigger?: number;
  /** Optional explicit override for the 30s caffeinated +20% walk speed buff. */
  caffeinated?: boolean;
  /** When true, player is smoothly seated at `seatAnchor` (defaults to `PERSONAL_CHAIR`). */
  seated?: boolean;
  /** Optional seat anchor (Personal Office chair or Cinema Room recliner). */
  seatAnchor?: SeatAnchor | null;
  /** Called when the player requests to stand up from seated mode (e.g. Space or Q). */
  onStandUp?: () => void;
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

/** Shared sleeve, cuff, and plump rounded wrist/palm shared by both player hands. */
function HandBase(): React.JSX.Element {
  return (
    <>
      {/* Sleeve & Cuff */}
      <mesh position={[0, -0.008, 0.11]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.036, 0.042, 0.11, 20]} />
        <ToonMaterial color={HAND_SLEEVE_COLOR} />
      </mesh>
      <mesh position={[0, -0.006, 0.056]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.034, 0.036, 0.022, 20]} />
        <ToonMaterial color={HAND_CUFF_COLOR} />
      </mesh>
      {/* Plump Wrist & Chubby Palm */}
      <mesh position={[0, -0.004, 0.036]} scale={[1.25, 0.75, 1.0]}>
        <sphereGeometry args={[0.026, 20, 14]} />
        <ToonMaterial color={HAND_SKIN_COLOR} />
      </mesh>
      <mesh position={[0, 0, 0]} scale={[1.08, 0.58, 1.06]}>
        <sphereGeometry args={[0.044, 24, 18]} />
        <ToonMaterial color={HAND_SKIN_COLOR} />
      </mesh>
      <mesh position={[0, -0.009, 0.006]} scale={[1.05, 0.65, 1.0]}>
        <sphereGeometry args={[0.03, 18, 12]} />
        <ToonMaterial color={HAND_PALM_ACCENT} outline={false} />
      </mesh>
    </>
  );
}

/** Chubby capsule finger/thumb segment oriented along -Z. */
function RoundFingerMesh({
  radius,
  bodyLen
}: {
  radius: number;
  bodyLen: number;
}): React.JSX.Element {
  return (
    <mesh position={[0, 0, -(bodyLen / 2 + radius * 0.45)]} rotation={[Math.PI / 2, 0, 0]}>
      <capsuleGeometry args={[radius, bodyLen, 10, 18]} />
      <ToonMaterial color={HAND_SKIN_COLOR} />
    </mesh>
  );
}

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
  caffeinated,
  seated = false,
  seatAnchor = null,
  onStandUp
}: PlayerProps): React.JSX.Element {
  const body = useRef<RapierRigidBody>(null);
  const keys = useRef<MoveKeys>({ ...NO_KEYS });
  const look = useRef<{ yaw: number; pitch: number }>({ yaw: PLAYER.spawnYaw, pitch: 0 });
  const vel = useRef({ x: 0, z: 0 });
  const locked = useRef(false);
  /** Unlocked mouse-look fallback engaged when an overlay closes (e.g. via Escape where browsers refuse Pointer Lock). */
  const softLook = useRef(false);
  const lastPointer = useRef<{ x: number; y: number } | null>(null);
  const overlayRef = useRef(overlayOpen);
  const effectiveSeated = seated || seatAnchor !== null;
  const currentSeatAnchor: SeatAnchor | null = effectiveSeated ? (seatAnchor ?? PERSONAL_CHAIR) : null;
  const seatedRef = useRef(effectiveSeated);
  const activeSeatRef = useRef<SeatAnchor>(currentSeatAnchor ?? PERSONAL_CHAIR);
  const onStandUpRef = useRef(onStandUp);
  const seatBlendRef = useRef(effectiveSeated ? 1 : 0);
  const prevSeatIdRef = useRef<string | null>(currentSeatAnchor?.id ?? null);
  const sensRef = useRef(sensitivity);
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);

  // First-person cartoon hand refs
  const handsRootRef = useRef<THREE.Group>(null);
  const leftHandRef = useRef<THREE.Group>(null);
  const rightHandRef = useRef<THREE.Group>(null);
  const rightIndexRef = useRef<THREE.Group>(null);
  const rightMiddleRef = useRef<THREE.Group>(null);
  const rightPinkyRef = useRef<THREE.Group>(null);
  const rightThumbRef = useRef<THREE.Group>(null);

  const pointTimerRef = useRef(0);
  const pointBlendRef = useRef(0);
  const prevPointTriggerRef = useRef(pointTrigger);

  sensRef.current = sensitivity;
  seatedRef.current = effectiveSeated;
  onStandUpRef.current = onStandUp;

  // Snap gaze toward the seat's focal point when sitting down (or switching seats) and park body at its stand spot
  useEffect(() => {
    const nextSeatId = currentSeatAnchor?.id ?? null;
    if (currentSeatAnchor && nextSeatId !== prevSeatIdRef.current) {
      activeSeatRef.current = currentSeatAnchor;
      keys.current = { ...NO_KEYS };
      vel.current = { x: 0, z: 0 };
      look.current = { yaw: currentSeatAnchor.seatYaw, pitch: currentSeatAnchor.seatPitch };
      const rb = body.current;
      if (rb) {
        rb.setTranslation(
          {
            x: currentSeatAnchor.standPosition[0],
            y: BODY_Y,
            z: currentSeatAnchor.standPosition[2]
          },
          true
        );
        rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
      }
    }
    prevSeatIdRef.current = nextSeatId;
  }, [currentSeatAnchor]);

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
      softLook.current = false;
      lastPointer.current = null;
      if (document.pointerLockElement) document.exitPointerLock();
      onLockChange(false);
    } else if (wasOverlayOpen.current) {
      // Overlay just closed (e.g. Escape): browsers reject requestPointerLock() on Escape because
      // Escape does not grant user activation. Engage soft mouse-look immediately so the player
      // can look around right away without clicking, and still attempt native Pointer Lock (which
      // succeeds on click-dismiss and auto-upgrades on the next movement/action key or click).
      softLook.current = true;
      lastPointer.current = null;
      onLockChange(true);
      try {
        const result = gl.domElement.requestPointerLock() as unknown;
        if (result instanceof Promise) result.catch(() => undefined);
      } catch {
        /* refused (e.g. Escape); softLook keeps mouse look active until next gesture */
      }
    }
    wasOverlayOpen.current = overlayOpen;
  }, [overlayOpen, gl, onLockChange]);

  useEffect(() => {
    const canvas = gl.domElement;
    const clearKeys = (): void => {
      keys.current = { ...NO_KEYS };
      lastPointer.current = null;
    };

    const tryRequestLock = (): void => {
      if (overlayRef.current || document.pointerLockElement === canvas) return;
      try {
        const result = canvas.requestPointerLock() as unknown;
        if (result instanceof Promise) result.catch(() => undefined);
      } catch {
        /* lock refused; softLook or a later gesture will handle it */
      }
    };

    const onClick = (): void => {
      tryRequestLock();
    };
    const onLockState = (): void => {
      const isLocked = document.pointerLockElement === canvas;
      locked.current = isLocked;
      if (isLocked) {
        softLook.current = false;
        lastPointer.current = null;
        onLockChange(true);
      } else if (!softLook.current) {
        clearKeys();
        onLockChange(false);
      }
    };
    const onLockError = (): void => {
      const isLocked = document.pointerLockElement === canvas;
      locked.current = isLocked;
      if (!isLocked && !softLook.current) {
        clearKeys();
        onLockChange(false);
      }
    };
    const onMouseMove = (e: MouseEvent): void => {
      if (overlayRef.current) return;
      if (locked.current) {
        look.current = applyMouseLook(look.current, e.movementX, e.movementY, sensRef.current);
        return;
      }
      if (!softLook.current) return;
      if (
        e.target instanceof HTMLElement &&
        Boolean(
          e.target.closest(
            '.world-hud-dock, .hud-dashboard-toggle-btn, .world-controls-popover, .dashboard-overlay-open'
          )
        )
      ) {
        lastPointer.current = null;
        return;
      }
      const prev = lastPointer.current;
      const dx = prev !== null ? e.clientX - prev.x : e.movementX || 0;
      const dy = prev !== null ? e.clientY - prev.y : e.movementY || 0;
      lastPointer.current = { x: e.clientX, y: e.clientY };
      if (dx !== 0 || dy !== 0) {
        look.current = applyMouseLook(look.current, dx, dy, sensRef.current);
      }
    };
    const onMouseLeave = (): void => {
      lastPointer.current = null;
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
      // Silently upgrade softLook -> native Pointer Lock on the first valid user-activation key
      if (down && softLook.current && !locked.current && e.code !== 'Escape' && e.code !== 'Tab') {
        tryRequestLock();
      }
      if (down && e.code === 'KeyE' && !e.repeat) {
        pointTimerRef.current = HAND_POINT_DURATION;
      }
      if (down && seatedRef.current && !e.repeat && (e.code === 'Space' || e.code === 'KeyQ')) {
        e.preventDefault();
        onStandUpRef.current?.();
        return;
      }
      if ((!locked.current && !softLook.current) || seatedRef.current) return;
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
    document.addEventListener('pointerlockerror', onLockError);
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseleave', onMouseLeave);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearKeys);
    document.addEventListener('visibilitychange', clearKeys);

    return () => {
      canvas.removeEventListener('click', onClick);
      document.removeEventListener('pointerlockchange', onLockState);
      document.removeEventListener('pointerlockerror', onLockError);
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseleave', onMouseLeave);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearKeys);
      document.removeEventListener('visibilitychange', clearKeys);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      softLook.current = false;
      lastPointer.current = null;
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

    const buffSnap = playerBuffStore.getState();
    const isCaffeinated = caffeinated ?? buffSnap.caffeinated;
    const effectiveWalkSpeed = PLAYER.walkSpeed * buffSnap.speedMultiplier;

    const speed = Math.hypot(vel.current.x, vel.current.z);
    const walkRatio = Math.min(1, speed / effectiveWalkSpeed);
    const idleBobY = Math.sin(elapsed * 2.2) * 0.005;
    const walkBobY = Math.abs(Math.sin(elapsed * (isCaffeinated ? 10.5 : 8.5))) * 0.014 * walkRatio;
    const walkSwayX = Math.cos(elapsed * (isCaffeinated ? 5.25 : 4.25)) * 0.01 * walkRatio;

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
    // Index finger extends straight forward while middle and outer fingers curl into the palm.
    if (rightIndexRef.current) {
      rightIndexRef.current.rotation.x = -0.35 * (1 - p) + 0.04 * p;
    }
    if (rightMiddleRef.current) {
      rightMiddleRef.current.rotation.x = -0.42 * (1 - p) - 1.35 * p;
    }
    if (rightPinkyRef.current) {
      rightPinkyRef.current.rotation.x = -0.5 * (1 - p) - 1.45 * p;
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

    const isSeated = seatedRef.current;
    const seatTarget = isSeated ? 1 : 0;
    const seatLerp = 1 - Math.exp(-10 * (safeDt || 1 / 60));
    seatBlendRef.current += (seatTarget - seatBlendRef.current) * seatLerp;
    if (!isSeated && seatBlendRef.current < 0.002) seatBlendRef.current = 0;
    if (isSeated && seatBlendRef.current > 0.998) seatBlendRef.current = 1;

    const active = (locked.current || softLook.current) && !overlayRef.current && !isSeated;
    const wish = active ? wishDirection(keys.current, look.current.yaw) : { x: 0, z: 0 };
    vel.current = dampVelocity(
      vel.current,
      { x: wish.x * effectiveWalkSpeed, z: wish.z * effectiveWalkSpeed },
      dt
    );
    const lv = rb.linvel();
    // Keep vertical velocity for gravity only; never apply upward input (no jumping).
    if (isSeated) {
      rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
    } else {
      rb.setLinvel({ x: vel.current.x, y: Math.min(lv.y, 0), z: vel.current.z }, true);
    }

    const standX = t.x;
    const standY = t.y - PLAYER.height / 2 + PLAYER.eyeHeight;
    const standZ = t.z;
    const sb = seatBlendRef.current;
    const seatCam = activeSeatRef.current.seatCameraPos;
    const camX = standX + (seatCam[0] - standX) * sb;
    const camY = standY + (seatCam[1] - standY) * sb;
    const camZ = standZ + (seatCam[2] - standZ) * sb;

    camera.position.set(camX, camY, camZ);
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
        {/* Left Cartoon Hand */}
        <group
          ref={leftHandRef}
          name="player-hand-left"
          position={[-0.25, -0.21, -0.36]}
          rotation={[0.22, 0.2, -0.1]}
          userData={{ testId: 'player-hand-left', side: 'left' }}
        >
          <HandBase />
          {/* Left Thumb (inward on +X side) */}
          <group position={[0.043, -0.004, -0.006]} rotation={[0.15, -0.35, -0.4]}>
            <RoundFingerMesh radius={0.0155} bodyLen={0.028} />
          </group>
          {/* Left 3 Fingers (Index, Middle, Outer) */}
          {[
            { x: 0.023, y: 0.003, radius: 0.0132, bodyLen: 0.042, curl: -0.35 },
            { x: 0, y: 0.004, radius: 0.0135, bodyLen: 0.047, curl: -0.42 },
            { x: -0.023, y: 0.001, radius: 0.0122, bodyLen: 0.036, curl: -0.5 }
          ].map((f, idx) => (
            <group key={idx} position={[f.x, f.y, -0.032]} rotation={[f.curl, 0, 0]}>
              <RoundFingerMesh radius={f.radius} bodyLen={f.bodyLen} />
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
          <HandBase />
          {/* Right Thumb (inward on -X side) */}
          <group
            ref={rightThumbRef}
            name="player-hand-right-thumb"
            position={[-0.043, -0.004, -0.006]}
            rotation={[0.15, 0.35, 0.4]}
          >
            <RoundFingerMesh radius={0.0155} bodyLen={0.028} />
          </group>
          {/* Right Index Finger (Points straight out when interacting) */}
          <group
            ref={rightIndexRef}
            name="player-hand-right-index"
            position={[-0.023, 0.003, -0.032]}
            rotation={[-0.35, 0, 0]}
          >
            <RoundFingerMesh radius={0.0132} bodyLen={0.042} />
          </group>
          {/* Right Middle Finger */}
          <group
            ref={rightMiddleRef}
            name="player-hand-right-middle"
            position={[0, 0.004, -0.032]}
            rotation={[-0.42, 0, 0]}
          >
            <RoundFingerMesh radius={0.0135} bodyLen={0.047} />
          </group>
          {/* Right Outer Finger */}
          <group
            ref={rightPinkyRef}
            name="player-hand-right-pinky"
            position={[0.023, 0.001, -0.032]}
            rotation={[-0.5, 0, 0]}
          >
            <RoundFingerMesh radius={0.0122} bodyLen={0.036} />
          </group>
        </group>
      </group>
    </>
  );
}
