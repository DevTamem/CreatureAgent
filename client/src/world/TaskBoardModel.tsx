import React, { useEffect, useMemo } from 'react';
import type { Agent, Task } from '@creature/shared';
import { ObjectLabel } from './ObjectLabel.js';
import { PALETTE, TASK_BOARD } from './worldConfig.js';
import type { AtmosphereSample } from './environmentConfig.js';
import { OUTLINE_THICKNESS, SoftBoxGeometry, ToonMaterial } from './toon/toonStyle.js';
import {
  buildTaskBoardLayout,
  createTaskBoardTexture,
  type BoardPinPlacement
} from './taskBoardTexture.js';

export interface TaskBoardModelProps {
  tasks?: readonly Task[];
  agents?: readonly Agent[];
  atmosphere?: AtmosphereSample;
  targeted?: boolean;
}

const FRAME_WOOD = PALETTE.desk;
const FRAME_DARK_WOOD = '#8c5a34';
const FRAME_INNER_TRIM = '#f5ebd6';
const BRASS_GOLD = '#e5b94c';
const LAMP_METAL = '#342d3d';
const LAMP_GLOW = '#fff3c4';

const MARKER_SPECS = [
  { id: 'marker-coral', z: -0.42, body: '#f8fafc', cap: '#ef4444' },
  { id: 'marker-sky', z: -0.21, body: '#f8fafc', cap: '#0ea5e9' },
  { id: 'marker-mint', z: 0.0, body: '#f8fafc', cap: '#10b981' }
] as const;

function PushPin({
  pin,
  surfaceX,
  boardW,
  boardH
}: {
  pin: BoardPinPlacement;
  surfaceX: number;
  boardW: number;
  boardH: number;
}): React.JSX.Element {
  // Plane is rotated +PI/2 around Y: canvas u (0..1 left->right) maps to +Z..-Z
  const localZ = (0.5 - pin.u) * boardW;
  const localY = (0.5 - pin.v) * boardH;

  return (
    <group position={[surfaceX, localY, localZ]} name={`task-board-pin-${pin.id}`}>
      {/* Metallic pin needle */}
      <mesh position={[0.008, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.004, 0.004, 0.016, 6]} />
        <ToonMaterial color="#cbd5e1" outline={false} />
      </mesh>
      {/* Colorful cartoon pin collar + head */}
      <mesh position={[0.017, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.012, 0.016, 0.008, 10]} />
        <ToonMaterial color={pin.color} outlineThickness={0.006} />
      </mesh>
      <mesh position={[0.024, 0, 0]}>
        <sphereGeometry args={[0.015, 10, 8]} />
        <ToonMaterial color={pin.color} outlineThickness={0.006} />
      </mesh>
    </group>
  );
}

/**
 * Wall-mounted 3D Kanban Task Board on the Main Office west wall (facing +X).
 * Features a recessed cel-shaded wooden frame, brass corner brackets, overhead
 * gallery lamp, bottom marker/supply tray, live Kanban canvas texture synced to
 * backend tasks & agents, and 3D push-pins aligned to every visible task card.
 */
export function TaskBoardModel({
  tasks = [],
  agents = [],
  atmosphere,
  targeted = false
}: TaskBoardModelProps): React.JSX.Element {
  const [tx, ty, tz] = TASK_BOARD.size;
  const railThickness = 0.085;
  const railDepth = 0.095;
  const outerH = ty + railThickness * 2;
  const outerW = tz + railThickness * 2;
  const boardW = tz - 0.02;
  const boardH = ty - 0.02;
  const surfaceX = tx / 2 + 0.008;

  const textureManager = useMemo(() => createTaskBoardTexture(), []);

  useEffect(
    () => () => {
      textureManager.dispose();
    },
    [textureManager]
  );

  const layout = useMemo(() => {
    textureManager.update(tasks, agents);
    return buildTaskBoardLayout(tasks, agents);
  }, [textureManager, tasks, agents]);

  const nightBoost = atmosphere ? Math.min(1, atmosphere.ceilingLightIntensity * 1.1) : 0.25;
  const lampEmissiveIntensity = targeted ? 1.35 : 0.65 + nightBoost * 0.55;
  const boardEmissiveIntensity = targeted ? 0.28 : 0.12 + nightBoost * 0.14;

  const cornerPositions: readonly [number, number][] = [
    [ty / 2 + railThickness * 0.55, tz / 2 + railThickness * 0.55],
    [ty / 2 + railThickness * 0.55, -(tz / 2 + railThickness * 0.55)],
    [-(ty / 2 + railThickness * 0.55), tz / 2 + railThickness * 0.55],
    [-(ty / 2 + railThickness * 0.55), -(tz / 2 + railThickness * 0.55)]
  ];

  return (
    <group
      position={TASK_BOARD.position}
      name="world-task-board"
      userData={{
        testId: 'world-task-board',
        taskCount: layout.totalActive,
        completionPercent: layout.completionPercent,
        targeted
      }}
    >
      {/* Solid recessed backing panel flush against the west wall */}
      <mesh position={[-0.015, 0, 0]} castShadow receiveShadow>
        <SoftBoxGeometry args={[tx - 0.02, outerH - 0.04, outerW - 0.04]} />
        <ToonMaterial color={FRAME_DARK_WOOD} outlineThickness={OUTLINE_THICKNESS.prop} />
      </mesh>

      {/* 4-piece mitered wooden outer frame creating a real recessed shadow box */}
      {/* Top wooden rail */}
      <mesh position={[0.02, ty / 2 + railThickness / 2, 0]} castShadow receiveShadow>
        <SoftBoxGeometry args={[railDepth, railThickness, outerW]} />
        <ToonMaterial color={FRAME_WOOD} outlineThickness={OUTLINE_THICKNESS.prop} />
      </mesh>
      {/* Bottom wooden rail */}
      <mesh position={[0.02, -(ty / 2 + railThickness / 2), 0]} castShadow receiveShadow>
        <SoftBoxGeometry args={[railDepth, railThickness, outerW]} />
        <ToonMaterial color={FRAME_WOOD} outlineThickness={OUTLINE_THICKNESS.prop} />
      </mesh>
      {/* Left (+Z) wooden rail */}
      <mesh position={[0.02, 0, tz / 2 + railThickness / 2]} castShadow receiveShadow>
        <SoftBoxGeometry args={[railDepth, ty, railThickness]} />
        <ToonMaterial color={FRAME_WOOD} outlineThickness={OUTLINE_THICKNESS.prop} />
      </mesh>
      {/* Right (-Z) wooden rail */}
      <mesh position={[0.02, 0, -(tz / 2 + railThickness / 2)]} castShadow receiveShadow>
        <SoftBoxGeometry args={[railDepth, ty, railThickness]} />
        <ToonMaterial color={FRAME_WOOD} outlineThickness={OUTLINE_THICKNESS.prop} />
      </mesh>

      {/* Inner warm cream trim bevel inside the recess */}
      <mesh position={[surfaceX - 0.016, 0, 0]} receiveShadow>
        <SoftBoxGeometry args={[0.024, ty + 0.02, tz + 0.02]} />
        <ToonMaterial color={FRAME_INNER_TRIM} outline={false} />
      </mesh>

      {/* 4 Brushed Brass Corner Brackets + Decorative Studs */}
      {cornerPositions.map(([cy, cz], idx) => (
        <group key={`corner-${idx}`} position={[0.032, cy, cz]}>
          <mesh castShadow>
            <SoftBoxGeometry args={[0.088, 0.098, 0.098]} />
            <ToonMaterial
              color={BRASS_GOLD}
              emissive={targeted ? '#f59e0b' : '#000000'}
              emissiveIntensity={targeted ? 0.35 : 0}
              outlineThickness={0.01}
            />
          </mesh>
          <mesh position={[0.046, 0, 0]}>
            <sphereGeometry args={[0.012, 8, 6]} />
            <ToonMaterial color={FRAME_DARK_WOOD} outline={false} />
          </mesh>
        </group>
      ))}

      {/* Live Kanban Canvas Surface facing +X */}
      <mesh
        position={[surfaceX, 0, 0]}
        rotation={[0, Math.PI / 2, 0]}
        name="world-task-board-canvas"
      >
        <planeGeometry args={[boardW, boardH]} />
        <meshStandardMaterial
          map={textureManager.texture}
          emissive="#fff7ed"
          emissiveMap={textureManager.texture}
          emissiveIntensity={boardEmissiveIntensity}
          roughness={0.82}
          metalness={0.02}
        />
      </mesh>

      {/* 3D Push-Pins dynamically synced to every rendered card on the board */}
      <group name="world-task-board-pins">
        {layout.pins.map((pin) => (
          <PushPin
            key={pin.id}
            pin={pin}
            surfaceX={surfaceX}
            boardW={boardW}
            boardH={boardH}
          />
        ))}
      </group>

      {/* Overhead Architectural Gallery Light Bar */}
      <group position={[0.02, ty / 2 + railThickness + 0.075, 0]} name="world-task-board-lamp">
        {/* Two mounting brackets */}
        {[-0.46, 0.46].map((armZ) => (
          <group key={`lamp-arm-${armZ}`} position={[0, 0, armZ]}>
            <mesh position={[0.08, 0, 0]} castShadow>
              <SoftBoxGeometry args={[0.2, 0.026, 0.032]} />
              <ToonMaterial color={LAMP_METAL} outlineThickness={0.008} />
            </mesh>
            <mesh position={[-0.01, -0.02, 0]}>
              <SoftBoxGeometry args={[0.03, 0.06, 0.055]} />
              <ToonMaterial color={BRASS_GOLD} outlineThickness={0.008} />
            </mesh>
          </group>
        ))}
        {/* Lamp shade housing */}
        <mesh position={[0.19, -0.005, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.032, 0.032, 1.24, 12]} />
          <ToonMaterial color={LAMP_METAL} outlineThickness={0.01} />
        </mesh>
        {/* Brass lamp end caps */}
        {[-0.63, 0.63].map((capZ) => (
          <mesh key={`lamp-cap-${capZ}`} position={[0.19, -0.005, capZ]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.034, 0.034, 0.026, 12]} />
            <ToonMaterial color={BRASS_GOLD} outline={false} />
          </mesh>
        ))}
        {/* Warm glowing LED diffuser strip facing down toward the board */}
        <mesh position={[0.17, -0.034, 0]}>
          <boxGeometry args={[0.028, 0.014, 1.16]} />
          <ToonMaterial
            color={LAMP_GLOW}
            emissive="#fde68a"
            emissiveIntensity={lampEmissiveIntensity}
            outline={false}
          />
        </mesh>
      </group>

      {/* Bottom Wooden Marker & Supply Tray with Tactile Office Props */}
      <group position={[0.095, -(ty / 2 + railThickness + 0.018), 0]} name="world-task-board-tray">
        {/* Main shelf ledge */}
        <mesh castShadow receiveShadow>
          <SoftBoxGeometry args={[0.13, 0.034, tz - 0.14]} />
          <ToonMaterial color={FRAME_WOOD} outlineThickness={0.012} />
        </mesh>
        {/* Front raised lip */}
        <mesh position={[0.055, 0.018, 0]} castShadow>
          <SoftBoxGeometry args={[0.022, 0.032, tz - 0.14]} />
          <ToonMaterial color={FRAME_DARK_WOOD} outlineThickness={0.008} />
        </mesh>

        {/* Spare pastel sticky-note stack on the left (+Z) side of the tray */}
        <group position={[0.005, 0.032, 0.68]} rotation={[0, 0.12, 0]}>
          <mesh castShadow>
            <SoftBoxGeometry args={[0.085, 0.022, 0.085]} />
            <ToonMaterial color="#fde047" outlineThickness={0.007} />
          </mesh>
          <mesh position={[0.004, 0.018, -0.005]} rotation={[0, -0.18, 0]} castShadow>
            <SoftBoxGeometry args={[0.082, 0.014, 0.082]} />
            <ToonMaterial color="#fda4af" outlineThickness={0.006} />
          </mesh>
        </group>

        {/* Felt board eraser resting near center-left */}
        <group position={[0.004, 0.035, 0.34]} rotation={[0, -0.06, 0]}>
          <mesh position={[0, -0.008, 0]}>
            <SoftBoxGeometry args={[0.052, 0.016, 0.13]} />
            <ToonMaterial color="#334155" outlineThickness={0.006} />
          </mesh>
          <mesh position={[0, 0.009, 0]} castShadow>
            <SoftBoxGeometry args={[0.054, 0.022, 0.132]} />
            <ToonMaterial color="#d4a373" outlineThickness={0.007} />
          </mesh>
        </group>

        {/* 3 Colorful Dry-Erase Markers */}
        {MARKER_SPECS.map((marker) => (
          <group key={marker.id} position={[0.006, 0.028, marker.z]}>
            <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.011, 0.011, 0.11, 8]} />
              <ToonMaterial color={marker.body} outlineThickness={0.005} />
            </mesh>
            <mesh position={[0, 0, -0.068]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.012, 0.012, 0.034, 8]} />
              <ToonMaterial color={marker.cap} outlineThickness={0.005} />
            </mesh>
          </group>
        ))}

        {/* Small brass push-pin dish on the right (-Z) side of the tray */}
        <group position={[0.004, 0.032, -0.7]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.042, 0.032, 0.028, 12]} />
            <ToonMaterial color={BRASS_GOLD} outlineThickness={0.007} />
          </mesh>
          <mesh position={[-0.01, 0.018, 0.01]}>
            <sphereGeometry args={[0.011, 8, 6]} />
            <ToonMaterial color="#ff6b6b" outline={false} />
          </mesh>
          <mesh position={[0.012, 0.018, -0.008]}>
            <sphereGeometry args={[0.011, 8, 6]} />
            <ToonMaterial color="#38bdf8" outline={false} />
          </mesh>
          <mesh position={[0.002, 0.02, 0.014]}>
            <sphereGeometry args={[0.011, 8, 6]} />
            <ToonMaterial color="#34d399" outline={false} />
          </mesh>
        </group>
      </group>

      <ObjectLabel position={[0.2, ty / 2 + 0.36, 0]} data-testid="world-label-task-board">
        Task Board
      </ObjectLabel>
    </group>
  );
}
