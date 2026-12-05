import React, { memo, useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { DogModel } from './DogModel.js';
import { CatParticles } from '../cat/CatParticles.js';
import { canPetDog, createDogBrain, stepDog, type DogBrain } from './dogFsm.js';
import { petInteractionStore, type PetInteractionStore } from '../petInteraction.js';
import { SIT_ENTER_RADIUS, type DogState } from './dogTypes.js';

export interface DogPetProps {
  /** True between 12:00 AM and 7:00 AM; the controller only re-renders when this flips. */
  isSleepTime: boolean;
  /** Player world position; defaults to the first-person camera position. */
  getPlayerPosition?: () => { x: number; y: number; z: number };
  /** Notified whenever the FSM state changes (low frequency). */
  onStateChange?: (state: DogState) => void;
  rng?: () => number;
  store?: PetInteractionStore;
}

const PLAYER_HEAD_HEIGHT_FALLBACK = 1.65;

/**
 * Autonomous puppy controller: FSM, waypoint navigation, proximity detection, petting and the
 * day/night sleep schedule. Mount inside the R3F `<Canvas>` (outside `<Physics>`).
 */
function DogPetInner({
  isSleepTime,
  getPlayerPosition,
  onStateChange,
  rng,
  store = petInteractionStore
}: DogPetProps): React.JSX.Element {
  const camera = useThree((s) => s.camera);
  const [brain] = useState<DogBrain>(() => createDogBrain({ isSleepTime, rng }));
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
    return () => store.resetPet('dog');
  }, [brain, store]);

  useFrame((_, delta) => {
    const dt = Math.min(Math.max(delta, 0), 0.1);
    const pos = callbacks.current.getPlayerPosition?.() ?? camera.position;
    lookTarget.set(pos.x, pos.y, pos.z);

    const previousState = brain.state;
    stepDog(brain, {
      dt,
      isSleepTime: sleepRef.current,
      player: { x: pos.x, z: pos.z },
      petRequested: store.consumePetRequest('dog'),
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

    store.setPetStatus(
      'dog',
      canPetDog(brain.state, brain.playerDistance),
      brain.state === 'SLEEPING' && brain.playerDistance <= SIT_ENTER_RADIUS + 0.5,
      brain.playerDistance
    );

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
    <group name="DogPet" userData={{ dogState: view.state }}>
      <group ref={rootRef} name="DogRoot" position={[brain.x, brain.y, brain.z]}>
        <DogModel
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

export const DogPet = memo(DogPetInner);

export default DogPet;
