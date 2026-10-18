import React, { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Edges, Html } from '@react-three/drei';
import * as THREE from 'three';
import type { Agent, Task } from '@creature/shared';
import { getSpeciesMeta } from '../domain/creatures.js';
import { deskLocalToWorld, findTarget, segmentBlocked } from './interaction.js';
import type { Interactable, Occluder } from './interaction.js';
import { describeAgent } from './presentation.js';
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
    <mesh position={center} rotation={[0, rotY, 0]} renderOrder={5} data-testid="world-target-highlight">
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

/**
 * Seated creatures with floating name tags and speech bubbles for agents assigned to a desk.
 * The body is a simple stand-in until the real creature models arrive in a later phase;
 * all text comes from backend-confirmed state.
 */
export function WorldCreatures({
  agents,
  tasks,
  occluders
}: {
  agents: readonly Agent[];
  tasks: readonly Task[];
  occluders: readonly Occluder[];
}): React.JSX.Element {
  const seated = useMemo(() => {
    const result: { agent: Agent; seat: Vec3; head: Vec3; rotY: number }[] = [];
    for (const ws of WORKSTATIONS) {
      const agent = agents.find((a) => !a.archivedAt && a.deskId === ws.deskId);
      if (!agent) continue;
      result.push({
        agent,
        seat: deskLocalToWorld(ws, [0, 0, -0.9]),
        head: deskLocalToWorld(ws, [0, 1.85, -0.9]),
        rotY: (ws.rotationDeg * Math.PI) / 180
      });
    }
    return result;
  }, [agents]);

  return (
    <>
      {seated.map(({ agent, seat, head, rotY }) => {
        const species = getSpeciesMeta(agent.speciesId);
        const appearance =
          species.appearances.find((a) => a.id === agent.appearanceId) ?? species.appearances[0];
        const color = appearance?.colorHex ?? species.primaryColor;
        const info = describeAgent(agent, tasks);
        return (
          <group key={agent.id}>
            <group position={seat} rotation={[0, rotY, 0]} data-testid={`world-creature-${agent.id}`}>
              <mesh position={[0, 0.8, 0]} castShadow>
                <icosahedronGeometry args={[0.3, 1]} />
                <meshStandardMaterial color={color} flatShading />
              </mesh>
              <mesh position={[0, 1.2, 0.02]} castShadow>
                <icosahedronGeometry args={[0.22, 1]} />
                <meshStandardMaterial color={color} flatShading />
              </mesh>
              <mesh position={[-0.08, 1.24, 0.2]}>
                <sphereGeometry args={[0.035, 8, 6]} />
                <meshBasicMaterial color="#2b2d42" />
              </mesh>
              <mesh position={[0.08, 1.24, 0.2]}>
                <sphereGeometry args={[0.035, 8, 6]} />
                <meshBasicMaterial color="#2b2d42" />
              </mesh>
            </group>
            <WorldLabel position={head} occluders={occluders} testId={`world-nametag-${agent.id}`}>
              {info.bubble && (
                <div
                  className={`world-speech-bubble world-bubble-${info.bubble.tone}`}
                  data-testid={`world-bubble-${agent.id}`}
                  role="status"
                >
                  {info.bubble.text}
                </div>
              )}
              <div className="world-nametag">
                <strong>{info.name}</strong>
                <span>{info.role}</span>
              </div>
            </WorldLabel>
          </group>
        );
      })}
    </>
  );
}
