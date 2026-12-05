import React, { memo, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CatModel } from './CatModel.js';
import { CatParticles } from './CatParticles.js';
import { canPetCat, createCatBrain, stepCat, type CatBrain } from './catFsm.js';
import {
  SLEEPING_NOTICE_TEXT,
  catInteractionStore,
  type CatInteractionStore
} from './catInteraction.js';
import { SIT_ENTER_RADIUS, type CatState } from './catTypes.js';
import { petInteractionStore } from '../petInteraction.js';

export interface CatPetProps {
  /** True between 12:00 AM and 7:00 AM; the controller only re-renders when this flips. */
  isSleepTime: boolean;
  /** Player world position; defaults to the first-person camera position. */
  getPlayerPosition?: () => { x: number; y: number; z: number };
  /** Notified whenever the FSM state changes (low frequency). */
  onStateChange?: (state: CatState) => void;
  rng?: () => number;
  store?: CatInteractionStore;
}

const PLAYER_HEAD_HEIGHT_FALLBACK = 1.65;

/**
 * Autonomous cat controller: FSM, waypoint navigation, proximity detection, petting and the
 * day/night sleep schedule. Mount inside the R3F `<Canvas>` (outside `<Physics>`).
 */
function CatPetInner({
  isSleepTime,
  getPlayerPosition,
  onStateChange,
  rng,
  store = catInteractionStore
}: CatPetProps): React.JSX.Element {
  const camera = useThree((s) => s.camera);
  // Created once on mount: if the clock is already in the sleep window the cat spawns asleep.
  const [brain] = useState<CatBrain>(() => createCatBrain({ isSleepTime, rng }));
  const rootRef = useRef<THREE.Group>(null);
  const [view, setView] = useState({ state: brain.state, moveSpeed: brain.moveSpeed });
  const [lookTarget] = useState(() => new THREE.Vector3(0, PLAYER_HEAD_HEIGHT_FALLBACK, 0));
  const sleepRef = useRef(isSleepTime);
  sleepRef.current = isSleepTime;
  const visualYaw = useRef(brain.rotationY);
  const callbacks = useRef({ onStateChange, getPlayerPosition });
  callbacks.current = { onStateChange, getPlayerPosition };

  useEffect(() => {
    callbacks.current.onStateChange?.(brain.state);
    return () => {
      store.reset();
      if (store === catInteractionStore) {
        petInteractionStore.resetPet('cat');
      }
    };
  }, [brain, store]);

  useFrame((_, delta) => {
    const dt = Math.min(Math.max(delta, 0), 0.1);
    const pos = callbacks.current.getPlayerPosition?.() ?? camera.position;
    lookTarget.set(pos.x, pos.y, pos.z);

    const petRequested =
      store.consumePetRequest() ||
      (store === catInteractionStore && petInteractionStore.consumePetRequest('cat'));

    const previousState = brain.state;
    stepCat(brain, {
      dt,
      isSleepTime: sleepRef.current,
      player: { x: pos.x, z: pos.z },
      petRequested,
      rng
    });

    const root = rootRef.current;
    if (root) {
      root.position.set(brain.x, brain.y, brain.z);
      const diff = Math.atan2(
        Math.sin(brain.rotationY - visualYaw.current),
        Math.cos(brain.rotationY - visualYaw.current)
      );
      visualYaw.current += diff * Math.min(1, dt * 10);
      root.rotation.y = visualYaw.current;
    }

    const canPet = canPetCat(brain.state, brain.playerDistance);
    const nearSleeping = brain.state === 'SLEEPING' && brain.playerDistance <= SIT_ENTER_RADIUS + 0.5;
    store.setStatus(canPet, nearSleeping);
    if (store === catInteractionStore) {
      petInteractionStore.setPetStatus('cat', canPet, nearSleeping, brain.playerDistance);
    }

    // React state only changes on discrete transitions, never every frame.
    const moveSpeed = Math.round(brain.moveSpeed * 10) / 10;
    if (brain.state !== previousState) callbacks.current.onStateChange?.(brain.state);
    setView((prev) =>
      prev.state === brain.state && prev.moveSpeed === moveSpeed
        ? prev
        : { state: brain.state, moveSpeed }
    );
  });

  const getOrigin = (): readonly [number, number, number] => [brain.x, brain.y + 0.85, brain.z];

  return (
    <group name="CatPet" userData={{ catState: view.state }}>
      <group ref={rootRef} name="CatRoot" position={[brain.x, brain.y, brain.z]}>
        <CatModel
          state={view.state}
          moveSpeed={view.moveSpeed}
          lookTarget={lookTarget}
          isPetted={view.state === 'PETTING'}
        />
      </group>
      <CatParticles state={view.state} getOrigin={getOrigin} rng={rng} />
    </group>
  );
}

export const CatPet = memo(CatPetInner);

/** HUD prompt: `E Pet Cat` when pettable, plus the quiet "Shh..." notice near a sleeping cat. */
export function CatInteractionPrompt({
  store = catInteractionStore
}: {
  store?: CatInteractionStore;
}): React.JSX.Element | null {
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  if (snap.sleepingNotice) {
    return (
      <div className="world-interact-prompt" data-testid="cat-sleeping-notice" role="status">
        {SLEEPING_NOTICE_TEXT}
      </div>
    );
  }
  if (!snap.canPet) return null;
  return (
    <div className="world-interact-prompt" data-testid="cat-pet-prompt" role="status">
      <kbd>E</kbd> Pet Cat
    </div>
  );
}

export default CatPet;
