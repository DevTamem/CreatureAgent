import React, { useMemo, useRef, useState } from 'react';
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
import {
  BREAKROOM_SPEECH_BUBBLE,
  MEETING_SPEECH_BUBBLE,
  createInitialCreatureNavState,
  isPatioNodeId,
  resolveBreakroomTvSpeechBubble,
  resolveCreatureAutonomousGoal,
  resolvePatioOutdoorSpeechBubble,
  stepCreatureNavState,
  type BreakroomActivityPosture,
  type CreatureAutonomousState,
  type CreatureNavMachineState,
  type NavNodeId
} from './navGraph.js';
import { getTvChannelSpec, type TvChannelId } from './tv/TvChannelManager.js';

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
 * or when furniture blocks the line of sight to the camera, and follows moving creatures.
 */
export function WorldLabel({
  position,
  occluders,
  children,
  testId,
  agentId,
  liveNavRef
}: {
  position: Vec3;
  occluders: readonly Occluder[];
  children: React.ReactNode;
  testId?: string;
  agentId?: string;
  liveNavRef?: React.MutableRefObject<Map<string, CreatureNavMachineState>>;
}): React.JSX.Element {
  const groupRef = useRef<THREE.Group>(null);
  const ref = useRef<HTMLDivElement>(null);
  const camera = useThree((s) => s.camera);

  useFrame(() => {
    const liveNav = agentId ? liveNavRef?.current.get(agentId) : undefined;
    const currentPos: Vec3 = liveNav
      ? [liveNav.position[0], liveNav.position[1] + 1.85, liveNav.position[2]]
      : position;

    if (groupRef.current) {
      groupRef.current.position.set(currentPos[0], currentPos[1], currentPos[2]);
    }

    const el = ref.current;
    if (!el) return;
    const dx = camera.position.x - currentPos[0];
    const dy = camera.position.y - currentPos[1];
    const dz = camera.position.z - currentPos[2];
    const near = Math.hypot(dx, dy, dz) <= LABEL_MAX_DISTANCE;
    const visible =
      near &&
      !segmentBlocked(
        [camera.position.x, camera.position.y, camera.position.z],
        currentPos,
        occluders
      );
    const flag = visible ? '1' : '0';
    if (el.dataset.visible !== flag) el.dataset.visible = flag;
  });

  return (
    <group ref={groupRef} position={position}>
      <Html position={[0, 0, 0]} center distanceFactor={7} zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
        <div ref={ref} className="world-billboard" data-visible="1" data-testid={testId}>
          {children}
        </div>
      </Html>
    </group>
  );
}

const EMPTY_AGENTS: readonly Agent[] = [];
const EMPTY_TASKS: readonly Task[] = [];

/**
 * Cartoon/low-poly creatures with autonomous waypoint navigation (`WORKING`, `TRANSITIONING`,
 * `IDLE_BREAKROOM`, `MEETING`), floating name tags, status badges, and speech bubbles.
 * All visual states and navigation targets derive strictly from backend-confirmed state.
 */
export function WorldCreatures({
  boundWorkstations,
  agents = EMPTY_AGENTS,
  tasks = EMPTY_TASKS,
  occluders,
  tvChannelIndex,
  tvPoweredOn = true,
  onCreaturePositionsChange
}: {
  boundWorkstations?: readonly BoundWorkstation[];
  agents?: readonly Agent[];
  tasks?: readonly Task[];
  occluders: readonly Occluder[];
  tvChannelIndex?: number;
  tvPoweredOn?: boolean;
  onCreaturePositionsChange?: (positions: ReadonlyMap<string, Vec3>) => void;
}): React.JSX.Element {
  const activeTvChannelId: TvChannelId = useMemo(() => {
    if (!tvPoweredOn) return 'off';
    if (tvChannelIndex === undefined) return 'off';
    return getTvChannelSpec(tvChannelIndex).id;
  }, [tvChannelIndex, tvPoweredOn]);

  const [speechTick, setSpeechTick] = useState(0);
  const speechClockRef = useRef(0);
  const occupied = useMemo(() => {
    const resolved =
      boundWorkstations ?? bindWorkstationsToBackend(WORKSTATIONS, agents, tasks);
    return resolved.filter(
      (
        b
      ): b is BoundWorkstation & {
        agent: Agent;
        visualStatus: NonNullable<BoundWorkstation['visualStatus']>;
        posture: NonNullable<BoundWorkstation['posture']>;
        speciesVisuals: NonNullable<BoundWorkstation['speciesVisuals']>;
        wearables: NonNullable<BoundWorkstation['wearables']>;
        presentation: NonNullable<BoundWorkstation['presentation']>;
      } =>
        Boolean(
          b.occupied &&
            b.agent &&
            b.visualStatus &&
            b.posture &&
            b.speciesVisuals &&
            b.wearables &&
            b.presentation
        )
    );
  }, [boundWorkstations, agents, tasks]);

  const navMapRef = useRef<Map<string, CreatureNavMachineState>>(new Map());
  const [navStateByAgent, setNavStateByAgent] = useState<
    Record<
      string,
      {
        state: CreatureAutonomousState;
        breakroomPosture: BreakroomActivityPosture | null;
        targetNodeId: NavNodeId;
      }
    >
  >({});

  // Ensure every active occupied creature has an initialized nav state entry
  for (const item of occupied) {
    const existing = navMapRef.current.get(item.agent.id);
    if (!existing || existing.deskId !== item.ws.deskId) {
      navMapRef.current.set(
        item.agent.id,
        createInitialCreatureNavState(
          item.agent.id,
          item.ws.deskId,
          item.seatPosition,
          item.rotationRad
        )
      );
    }
  }

  const allAgentsList = useMemo(
    () => (agents.length > 0 ? agents : occupied.map((o) => o.agent)),
    [agents, occupied]
  );

  useFrame((_, dt) => {
    let stateChanged = false;
    const nextStates: Record<
      string,
      {
        state: CreatureAutonomousState;
        breakroomPosture: BreakroomActivityPosture | null;
        targetNodeId: NavNodeId;
      }
    > = {};
    const nodeOccupantCounts = new Map<string, number>();

    occupied.forEach((item, idx) => {
      const { agent, ws, visualStatus, seatPosition, rotationRad } = item;
      const currentNav =
        navMapRef.current.get(agent.id) ??
        createInitialCreatureNavState(agent.id, ws.deskId, seatPosition, rotationRad);

      const goal = resolveCreatureAutonomousGoal(
        agent,
        visualStatus,
        ws.deskId,
        allAgentsList,
        tasks,
        idx,
        seatPosition
      );

      const occupantSlot =
        goal.targetState === 'WORKING'
          ? 0
          : (nodeOccupantCounts.get(goal.targetNodeId) ?? 0);
      if (goal.targetState !== 'WORKING') {
        nodeOccupantCounts.set(goal.targetNodeId, occupantSlot + 1);
      }

      const updatedNav = stepCreatureNavState(
        currentNav,
        goal,
        dt,
        seatPosition,
        rotationRad,
        undefined,
        occupantSlot
      );

      navMapRef.current.set(agent.id, updatedNav);
      nextStates[agent.id] = {
        state: updatedNav.state,
        breakroomPosture: updatedNav.breakroomPosture,
        targetNodeId: updatedNav.targetNodeId
      };

      const prevTracked = navStateByAgent[agent.id];
      if (
        !prevTracked ||
        prevTracked.state !== updatedNav.state ||
        prevTracked.breakroomPosture !== updatedNav.breakroomPosture ||
        prevTracked.targetNodeId !== updatedNav.targetNodeId
      ) {
        stateChanged = true;
      }
    });

    speechClockRef.current += dt;
    const nextSpeechTick = Math.floor(speechClockRef.current / 6);
    if (nextSpeechTick !== speechTick) {
      setSpeechTick(nextSpeechTick);
    }

    if (stateChanged) {
      setNavStateByAgent(nextStates);
      if (onCreaturePositionsChange) {
        const posMap = new Map<string, Vec3>();
        for (const [id, nav] of navMapRef.current.entries()) {
          posMap.set(id, nav.position);
        }
        onCreaturePositionsChange(posMap);
      }
    }
  });

  return (
    <>
      {occupied.map((item, idx) => {
        const {
          agent,
          seatPosition,
          headPosition,
          rotationRad,
          posture,
          speciesVisuals,
          presentation,
          wearables
        } = item;
        const liveNav = navMapRef.current.get(agent.id);
        const autonomousState =
          navStateByAgent[agent.id]?.state ?? liveNav?.state ?? 'WORKING';
        const breakroomPosture =
          navStateByAgent[agent.id]?.breakroomPosture ?? liveNav?.breakroomPosture ?? null;
        const targetNodeId =
          navStateByAgent[agent.id]?.targetNodeId ??
          liveNav?.currentNodeId ??
          liveNav?.targetNodeId;
        const onPatio = isPatioNodeId(targetNodeId);

        const bubbleText =
          autonomousState === 'IDLE_BREAKROOM'
            ? onPatio
              ? resolvePatioOutdoorSpeechBubble(targetNodeId, speechTick + idx)
              : activeTvChannelId !== 'off'
                ? resolveBreakroomTvSpeechBubble(activeTvChannelId, speechTick + idx)
                : BREAKROOM_SPEECH_BUBBLE
            : autonomousState === 'MEETING'
              ? MEETING_SPEECH_BUBBLE
              : presentation.bubble?.text;

        return (
          <group key={agent.id}>
            <CreatureModel
              agentId={agent.id}
              seatPosition={seatPosition}
              rotationRad={rotationRad}
              speciesVisuals={speciesVisuals}
              variant={agent.variant}
              posture={posture}
              wearables={wearables ?? agent.wearables}
              autonomousState={autonomousState}
              breakroomPosture={breakroomPosture}
              targetNodeId={targetNodeId}
              tvChannelId={activeTvChannelId}
              liveNavRef={navMapRef}
            />
            <WorldLabel
              position={headPosition}
              occluders={occluders}
              testId={`world-nametag-${agent.id}`}
              agentId={agent.id}
              liveNavRef={navMapRef}
            >
              {presentation.bubble && (
                <div
                  className={`world-speech-bubble world-bubble-${presentation.bubble.tone}`}
                  data-testid={`world-bubble-${agent.id}`}
                  data-tone={presentation.bubble.tone}
                  data-autonomous-state={autonomousState}
                  data-patio-node={onPatio ? targetNodeId : undefined}
                  data-tv-channel={
                    autonomousState === 'IDLE_BREAKROOM' && !onPatio ? activeTvChannelId : undefined
                  }
                  role="status"
                >
                  {bubbleText}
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

/**
 * Interactive action trigger for workstation desk personalization (P21.4).
 * Surfaces a "Customize Desk" action trigger button when inspecting or clicking a workstation.
 */
export function WorkstationDeskActionTrigger({
  deskId,
  onCustomizeDesk
}: {
  deskId: string;
  onCustomizeDesk: (deskId: string) => void;
}): React.JSX.Element {
  return (
    <button
      type="button"
      className="game-btn game-btn-xs game-btn-secondary world-desk-customize-trigger"
      onClick={(e) => {
        e.stopPropagation();
        onCustomizeDesk(deskId);
      }}
      data-testid={`world-desk-customize-trigger-${deskId}`}
    >
      🎨 Customize Desk
    </button>
  );
}
