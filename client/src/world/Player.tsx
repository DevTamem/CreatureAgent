import React, { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CapsuleCollider, RigidBody, interactionGroups } from '@react-three/rapier';
import type { RapierRigidBody } from '@react-three/rapier';
import * as THREE from 'three';
import {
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

export interface PlayerProps {
  sensitivity: number;
  /** When true, movement stops, pointer lock is released and not restored automatically. */
  overlayOpen: boolean;
  onLockChange: (locked: boolean) => void;
}

const CAPSULE_HALF = (PLAYER.height - 2 * PLAYER.radius) / 2;
const BODY_Y = PLAYER.height / 2 + 0.02;

/**
 * First-person controller: explicit click -> pointer lock, mouse look with pitch clamp,
 * normalized WASD, damped velocity applied to a Rapier dynamic capsule (no jumping).
 */
export function Player({ sensitivity, overlayOpen, onLockChange }: PlayerProps): React.JSX.Element {
  const body = useRef<RapierRigidBody>(null);
  const keys = useRef<MoveKeys>({ ...NO_KEYS });
  const look = useRef<{ yaw: number; pitch: number }>({ yaw: PLAYER.spawnYaw, pitch: 0 });
  const vel = useRef({ x: 0, z: 0 });
  const locked = useRef(false);
  const overlayRef = useRef(overlayOpen);
  const sensRef = useRef(sensitivity);
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);

  sensRef.current = sensitivity;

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
      if (!locked.current || overlayRef.current) return;
      if (
        e.target instanceof HTMLElement &&
        (e.target.isContentEditable ||
          /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) ||
          Boolean(e.target.closest('.terminal-panel, .slide-over-drawer, .game-modal')))
      ) {
        return;
      }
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

  useFrame((_, dt) => {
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
      { x: wish.x * PLAYER.walkSpeed, z: wish.z * PLAYER.walkSpeed },
      dt
    );
    const lv = rb.linvel();
    // Keep vertical velocity for gravity only; never apply upward input (no jumping).
    rb.setLinvel({ x: vel.current.x, y: Math.min(lv.y, 0), z: vel.current.z }, true);

    camera.position.set(t.x, t.y - PLAYER.height / 2 + PLAYER.eyeHeight, t.z);
    euler.current.set(look.current.pitch, look.current.yaw, 0);
    camera.quaternion.setFromEuler(euler.current);
  });

  return (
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
  );
}
