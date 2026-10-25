import React, { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Edges, Html } from '@react-three/drei';
import * as THREE from 'three';
import type { Agent, Task } from '@creature/shared';
import { findTarget, segmentBlocked } from './interaction.js';
import type { Interactable, Occluder } from './interaction.js';
import { CreatureModel } from './CreatureModel.js';
import { bindWorkstationsToBackend, type BoundWorkstation } from './workstationBinding.js';
import { INTERACTION_RANGE, WORKSTATIONS } from './worldConfig.js';
import type { Vec3 } from './worldConfig.js';

/** Labels farther than this (m) from the camera are hidden. */
const LABEL_MAX_DISTANCE = 9;

/** Runs the camera-center targeting query each frame; reports only changes to React. */
export function TargetingSystem({
  enabled,
  interactables,
  occluders,
  onTargetChange
}: {
  enabled: boolean;
  interactables: readonly Interactable[];
  occluders: readonly Occluder[];
  onTargetChange: (id: string | null) => void;
}): null {
  const camera = useThree((s) => s.camera);
  const last = useRef<string | null>(null);
  const dir = useRef(new THREE.Vector3());

  useFrame(() => {
    let id: string | null = null;
    if (enabled) {
      camera.getWorldDirection(dir.current);
      const hit = findTarget(
        [camera.position.x, camera.position.y, camera.position.z],
        [dir.current.x, dir.current.y, dir.current.z],
        interactables,
        occluders,
        INTERACTION_RANGE
      );
      id = hit?.interactable.id ?? null;
    }
    if (id !== last.current) {
      last.current = id;
      onTargetChange(id);
    }
  });
  return null;
}

/** Cartoon hover glow: translucent tinted shell with a bright outline around the target. */
export function TargetHighlight({ target }: { target: Interactable | null }): React.JSX.Element | null {
  if (!target) return null;
  const { center, half, rotY } = target.box;
  const pad = 0.04;
  return (
    <mesh
      position={center}
      rotation={[0, rotY, 0]}
      renderOrder={5}
      name="world-target-highlight"
      userData={{ testId: 'world-target-highlight' }}
    >
      <boxGeometry args={[half[0] * 2 + pad, half[1] * 2 + pad, half[2] * 2 + pad]} />
      <meshBasicMaterial color="#ffe066" transparent opacity={0.22} depthWrite={false} />
      <Edges color="#ffd43b" />
    </mesh>
  );
}

/**
 * Billboard label (drei Html always faces the camera). Fades out beyond LABEL_MAX_DISTANCE
 * or when furniture blocks the line of sight to the camera.
 */
export function WorldLabel({
  position,
  occluders,
  children,
  testId
}: {
  position: Vec3;
  occluders: readonly Occluder[];
  children: React.ReactNode;
  testId?: string;
}): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const camera = useThree((s) => s.camera);

  useFrame(() => {
    const el = ref.current;
    if (!el) return;
    const dx = camera.position.x - position[0];
    const dy = camera.position.y - position[1];
    const dz = camera.position.z - position[2];
    const near = Math.hypot(dx, dy, dz) <= LABEL_MAX_DISTANCE;
    const visible =
      near &&
      !segmentBlocked(
        [camera.position.x, camera.position.y, camera.position.z],
        position,
        occluders
      );
    const flag = visible ? '1' : '0';
    if (el.dataset.visible !== flag) el.dataset.visible = flag;
  });

  return (
    <Html position={position} center distanceFactor={7} zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
      <div ref={ref} className="world-billboard" data-visible="1" data-testid={testId}>
        {children}
      </div>
    </Html>
  );
}

const EMPTY_AGENTS: readonly Agent[] = [];
const EMPTY_TASKS: readonly Task[] = [];

/**
 * Seated cartoon/low-poly creatures with floating name tags, status badges, and speech bubbles
 * for agents assigned to workstations. All visual states derive strictly from backend-confirmed state.
 */
export function WorldCreatures({
  boundWorkstations,
  agents = EMPTY_AGENTS,
  tasks = EMPTY_TASKS,
  occluders
}: {
  boundWorkstations?: readonly BoundWorkstation[];
  agents?: readonly Agent[];
  tasks?: readonly Task[];
  occluders: readonly Occluder[];
}): React.JSX.Element {
  const occupied = useMemo(() => {
    const resolved =
      boundWorkstations ?? bindWorkstationsToBackend(WORKSTATIONS, agents, tasks);
    return resolved.filter(
      (
        b
      ): b is BoundWorkstation & {
        agent: Agent;
        posture: NonNullable<BoundWorkstation['posture']>;
        speciesVisuals: NonNullable<BoundWorkstation['speciesVisuals']>;
        presentation: NonNullable<BoundWorkstation['presentation']>;
      } =>
        Boolean(b.occupied && b.agent && b.posture && b.speciesVisuals && b.presentation)
    );
  }, [boundWorkstations, agents, tasks]);

  return (
    <>
      {occupied.map((item) => {
        const { agent, seatPosition, headPosition, rotationRad, posture, speciesVisuals, presentation } =
          item;
        return (
          <group key={agent.id}>
            <CreatureModel
              agentId={agent.id}
              seatPosition={seatPosition}
              rotationRad={rotationRad}
              speciesVisuals={speciesVisuals}
              posture={posture}
            />
            <WorldLabel
              position={headPosition}
              occluders={occluders}
              testId={`world-nametag-${agent.id}`}
            >
              {presentation.bubble && (
                <div
                  className={`world-speech-bubble world-bubble-${presentation.bubble.tone}`}
                  data-testid={`world-bubble-${agent.id}`}
                  data-tone={presentation.bubble.tone}
                  role="status"
                >
                  {presentation.bubble.text}
                </div>
              )}
              <div
                className={`world-status-badge ${presentation.statusMeta.badgeClass}`}
                data-testid={`world-status-badge-${agent.id}`}
                data-status={presentation.status}
              >
                <span aria-hidden="true">{presentation.statusMeta.icon}</span>{' '}
                <span>{presentation.statusMeta.label}</span>
              </div>
              <div className="world-nametag">
                <strong>{presentation.name}</strong>
                <span>{presentation.role}</span>
              </div>
            </WorldLabel>
          </group>
        );
      })}
    </>
  );
}
