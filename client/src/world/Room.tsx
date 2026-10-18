import React from 'react';
import { CuboidCollider, CylinderCollider, RigidBody, interactionGroups } from '@react-three/rapier';
import { Html } from '@react-three/drei';
import {
  DESK_DIMENSIONS,
  DOOR,
  LAYER,
  PALETTE,
  PLANTERS,
  ROOM,
  TASK_BOARD,
  WINDOWS,
  WORKSTATIONS
} from './worldConfig.js';
import type { PlanterDef, Workstation } from './worldConfig.js';

const WORLD_GROUPS = interactionGroups(LAYER.WORLD, [LAYER.PLAYER]);

function Box({
  size,
  position,
  color,
  shadow = true
}: {
  size: [number, number, number];
  position: [number, number, number];
  color: string;
  shadow?: boolean;
}): React.JSX.Element {
  return (
    <mesh position={position} castShadow={shadow} receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} flatShading />
    </mesh>
  );
}

interface Opening {
  cx: number;
  w: number;
  bottom: number;
  top: number;
}

/** Wall of length `length` along local X, built from boxes around openings. Pivot: floor center. */
function WallVisual({
  length,
  openings
}: {
  length: number;
  openings: Opening[];
}): React.JSX.Element {
  const H = ROOM.wallHeight;
  const T = ROOM.wallThickness;
  const sorted = [...openings].sort((a, b) => a.cx - b.cx);
  const parts: React.JSX.Element[] = [];
  let cursor = -length / 2;
  let i = 0;
  for (const o of sorted) {
    const left = o.cx - o.w / 2;
    const right = o.cx + o.w / 2;
    if (left > cursor) {
      parts.push(
        <Box
          key={`s${i++}`}
          size={[left - cursor, H, T]}
          position={[(left + cursor) / 2, H / 2, 0]}
          color={PALETTE.wall}
        />
      );
    }
    if (o.bottom > 0) {
      parts.push(
        <Box
          key={`b${i++}`}
          size={[o.w, o.bottom, T]}
          position={[o.cx, o.bottom / 2, 0]}
          color={PALETTE.wall}
        />
      );
    }
    if (o.top < H) {
      parts.push(
        <Box
          key={`t${i++}`}
          size={[o.w, H - o.top, T]}
          position={[o.cx, (H + o.top) / 2, 0]}
          color={PALETTE.wall}
        />
      );
    }
    cursor = right;
  }
  if (cursor < length / 2) {
    parts.push(
      <Box
        key={`s${i++}`}
        size={[length / 2 - cursor, H, T]}
        position={[(length / 2 + cursor) / 2, H / 2, 0]}
        color={PALETTE.wall}
      />
    );
  }
  return <group>{parts}</group>;
}

function Window({ cx }: { cx: number }): React.JSX.Element {
  const { width: w, height: h, sillHeight: s } = WINDOWS;
  const T = ROOM.wallThickness;
  const f = 0.08;
  const cy = s + h / 2;
  return (
    <group position={[cx, 0, 0]}>
      <Box size={[w + 2 * f, f, T + 0.06]} position={[0, s - f / 2, 0]} color={PALETTE.trim} />
      <Box size={[w + 2 * f, f, T + 0.06]} position={[0, s + h + f / 2, 0]} color={PALETTE.trim} />
      <Box size={[f, h, T + 0.06]} position={[-w / 2 - f / 2, cy, 0]} color={PALETTE.trim} />
      <Box size={[f, h, T + 0.06]} position={[w / 2 + f / 2, cy, 0]} color={PALETTE.trim} />
      <Box size={[0.04, h, 0.04]} position={[0, cy, 0]} color={PALETTE.trim} />
      <mesh position={[0, cy, 0]}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial
          color={PALETTE.sky}
          transparent
          opacity={0.25}
          depthWrite={false}
          emissive={PALETTE.sky}
          emissiveIntensity={0.2}
        />
      </mesh>
    </group>
  );
}

function Door({ cx }: { cx: number }): React.JSX.Element {
  const T = ROOM.wallThickness;
  return (
    <group position={[cx, 0, 0]}>
      <Box size={[DOOR.width - 0.1, DOOR.height - 0.1, 0.06]} position={[0, DOOR.height / 2, 0]} color={PALETTE.door} />
      <Box size={[0.08, 0.08, 0.1]} position={[DOOR.width / 2 - 0.2, 1.05, 0.06]} color={PALETTE.trim} />
      <Box size={[DOOR.width + 0.2, 0.1, T + 0.06]} position={[0, DOOR.height + 0.0, 0]} color={PALETTE.trim} />
    </group>
  );
}

function Sky(): React.JSX.Element {
  // Stylized sky backdrop visible through the north windows.
  return (
    <group position={[0, 0, -ROOM.depth / 2 - 6]}>
      <mesh position={[0, 6, 0]}>
        <planeGeometry args={[60, 24]} />
        <meshBasicMaterial color={PALETTE.sky} />
      </mesh>
      <mesh position={[0, -0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[60, 24]} />
        <meshBasicMaterial color="#b7e4c7" />
      </mesh>
      <mesh position={[-6, 6, 0.5]}>
        <sphereGeometry args={[1.2, 12, 8]} />
        <meshBasicMaterial color="#fffbe6" />
      </mesh>
      <mesh position={[5, 4, 0.5]}>
        <icosahedronGeometry args={[1.4, 0]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      <mesh position={[7, 3.6, 0.5]}>
        <icosahedronGeometry args={[1, 0]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
    </group>
  );
}

export function Plant({ def }: { def: PlanterDef }): React.JSX.Element {
  const { radius: r, height: h } = def;
  return (
    <RigidBody type="fixed" position={def.position} colliders={false} name={def.id}>
      <CylinderCollider
        args={[(h + 0.9) / 2, r]}
        position={[0, (h + 0.9) / 2, 0]}
        collisionGroups={WORLD_GROUPS}
      />
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[r, r * 0.8, h, 8]} />
        <meshStandardMaterial color={PALETTE.plantPot} flatShading />
      </mesh>
      <mesh position={[0, h + 0.35, 0]} castShadow>
        <icosahedronGeometry args={[r * 1.3, 0]} />
        <meshStandardMaterial color={PALETTE.plantLeaf} flatShading />
      </mesh>
      <mesh position={[r * 0.4, h + 0.75, 0]} castShadow>
        <icosahedronGeometry args={[r * 0.8, 0]} />
        <meshStandardMaterial color="#74c69d" flatShading />
      </mesh>
    </RigidBody>
  );
}

export function WorkstationModel({ ws }: { ws: Workstation }): React.JSX.Element {
  const { width: w, depth: d, height: h } = DESK_DIMENSIONS;
  const rot = (ws.rotationDeg * Math.PI) / 180;
  return (
    <RigidBody
      type="fixed"
      colliders={false}
      position={ws.position}
      rotation={[0, rot, 0]}
      name={ws.deskId}
    >
      <CuboidCollider
        args={[w / 2, h / 2, d / 2]}
        position={[0, h / 2, 0]}
        collisionGroups={WORLD_GROUPS}
      />
      {/* Desk: top + two side panels */}
      <Box size={[w, 0.06, d]} position={[0, h - 0.03, 0]} color={PALETTE.deskTop} />
      <Box size={[0.06, h - 0.06, d - 0.06]} position={[-w / 2 + 0.05, (h - 0.06) / 2, 0]} color={PALETTE.desk} />
      <Box size={[0.06, h - 0.06, d - 0.06]} position={[w / 2 - 0.05, (h - 0.06) / 2, 0]} color={PALETTE.desk} />
      {/* Monitor faces the player side (+Z) so terminals are visible to the player */}
      <Box size={[0.08, 0.2, 0.08]} position={[0, h + 0.1, -0.05]} color={PALETTE.monitor} />
      <Box size={[0.7, 0.45, 0.05]} position={[0, h + 0.4, -0.05]} color={PALETTE.monitor} />
      <mesh position={[0, h + 0.4, -0.022]}>
        <planeGeometry args={[0.62, 0.37]} />
        <meshStandardMaterial color={PALETTE.screen} emissive={PALETTE.screen} emissiveIntensity={0.6} />
      </mesh>
      <Box size={[0.45, 0.025, 0.15]} position={[0, h + 0.015, 0.18]} color="#e9ecef" />
      <Box size={[0.2, 0.4, 0.4]} position={[-w / 2 + 0.25, h + 0.2, -0.05]} color="#adb5bd" />
      {/* Chair at the creature seat (behind the desk, facing +Z) */}
      <group position={[0, 0, -0.9]}>
        <Box size={[0.5, 0.08, 0.5]} position={[0, 0.45, 0]} color={PALETTE.chair} />
        <Box size={[0.5, 0.5, 0.08]} position={[0, 0.74, -0.22]} color={PALETTE.chair} />
        <Box size={[0.08, 0.4, 0.08]} position={[0, 0.2, 0]} color={PALETTE.monitor} />
        <Box size={[0.5, 0.05, 0.05]} position={[0, 0.03, 0]} color={PALETTE.monitor} />
        <Box size={[0.05, 0.05, 0.5]} position={[0, 0.03, 0]} color={PALETTE.monitor} />
      </group>
      <Html position={[0, h + 0.95, 0]} center distanceFactor={6} zIndexRange={[10, 0]}>
        <div className="world-desk-label" data-testid={`world-label-${ws.deskId}`}>
          {ws.deskId}
        </div>
      </Html>
    </RigidBody>
  );
}

const NOTE_COLORS = ['#ffd166', '#ef8fab', '#8ecae6', '#95d5b2', '#ffb703', '#cdb4db'];

/** Wall-mounted cork board, facing +X. Purely visual; interaction is handled by the registry. */
export function TaskBoardModel(): React.JSX.Element {
  const [tx, ty, tz] = TASK_BOARD.size;
  return (
    <group position={TASK_BOARD.position}>
      <Box size={[tx, ty + 0.12, tz + 0.12]} position={[-0.01, 0, 0]} color={PALETTE.desk} />
      <Box size={[0.03, ty, tz]} position={[tx / 2, 0, 0]} color="#e9c995" shadow={false} />
      {NOTE_COLORS.map((color, i) => (
        <Box
          key={color}
          size={[0.02, 0.28, 0.3]}
          position={[tx / 2 + 0.025, i % 2 === 0 ? 0.22 : -0.2, -0.75 + i * 0.3]}
          color={color}
          shadow={false}
        />
      ))}
      <Html position={[0.2, ty / 2 + 0.3, 0]} center distanceFactor={6} zIndexRange={[10, 0]}>
        <div className="world-desk-label" data-testid="world-label-task-board">
          Task Board
        </div>
      </Html>
    </group>
  );
}

export function Room(): React.JSX.Element {
  const { width: W, depth: D, wallHeight: H, wallThickness: T } = ROOM;
  const winOpenings: Opening[] = WINDOWS.centersX.map((cx) => ({
    cx,
    w: WINDOWS.width,
    bottom: WINDOWS.sillHeight,
    top: WINDOWS.sillHeight + WINDOWS.height
  }));
  const doorOpening: Opening = { cx: DOOR.centerX, w: DOOR.width, bottom: 0, top: DOOR.height };

  return (
    <>
      {/* Static colliders: floor and four walls, grouped on the WORLD layer. */}
      <RigidBody type="fixed" colliders={false} name="room-shell">
        <CuboidCollider args={[W / 2 + 2, 0.5, D / 2 + 2]} position={[0, -0.5, 0]} collisionGroups={WORLD_GROUPS} />
        <CuboidCollider args={[W / 2 + T, H, T / 2]} position={[0, H, -D / 2 - T / 2]} collisionGroups={WORLD_GROUPS} />
        <CuboidCollider args={[W / 2 + T, H, T / 2]} position={[0, H, D / 2 + T / 2]} collisionGroups={WORLD_GROUPS} />
        <CuboidCollider args={[T / 2, H, D / 2 + T]} position={[-W / 2 - T / 2, H, 0]} collisionGroups={WORLD_GROUPS} />
        <CuboidCollider args={[T / 2, H, D / 2 + T]} position={[W / 2 + T / 2, H, 0]} collisionGroups={WORLD_GROUPS} />
        {/* Ceiling-height invisible lid keeps the capsule inside even without a visual ceiling. */}
        <CuboidCollider args={[W / 2 + T, 0.25, D / 2 + T]} position={[0, H + 1.5, 0]} collisionGroups={WORLD_GROUPS} />
      </RigidBody>

      {/* Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial color={PALETTE.floor} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0.5]} receiveShadow>
        <planeGeometry args={[W - 4, 2]} />
        <meshStandardMaterial color={PALETTE.floorAccent} />
      </mesh>

      {/* North wall (windows) */}
      <group position={[0, 0, -D / 2 - T / 2]}>
        <WallVisual length={W + 2 * T} openings={winOpenings} />
        {WINDOWS.centersX.map((cx) => (
          <Window key={cx} cx={cx} />
        ))}
      </group>
      {/* South wall (door) */}
      <group position={[0, 0, D / 2 + T / 2]}>
        <WallVisual length={W + 2 * T} openings={[doorOpening]} />
        <Door cx={DOOR.centerX} />
      </group>
      {/* West / East walls */}
      <group position={[-W / 2 - T / 2, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <WallVisual length={D} openings={[]} />
      </group>
      <group position={[W / 2 + T / 2, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <WallVisual length={D} openings={[]} />
      </group>
      {/* Baseboard trim (visual only) */}
      <Box size={[W, 0.12, 0.05]} position={[0, 0.06, -D / 2 + 0.025]} color={PALETTE.trim} shadow={false} />
      <Box size={[W, 0.12, 0.05]} position={[0, 0.06, D / 2 - 0.025]} color={PALETTE.trim} shadow={false} />
      <Box size={[0.05, 0.12, D]} position={[-W / 2 + 0.025, 0.06, 0]} color={PALETTE.trim} shadow={false} />
      <Box size={[0.05, 0.12, D]} position={[W / 2 - 0.025, 0.06, 0]} color={PALETTE.trim} shadow={false} />

      <Sky />
      <TaskBoardModel />

      {WORKSTATIONS.map((ws) => (
        <WorkstationModel key={ws.deskId} ws={ws} />
      ))}
      {PLANTERS.map((p) => (
        <Plant key={p.id} def={p} />
      ))}

      {/* Lighting: warm ambient + directional sunlight with soft shadows */}
      <ambientLight intensity={0.9} color={PALETTE.light} />
      <hemisphereLight args={['#bde0fe', '#ffe5d9', 0.5]} />
      <directionalLight
        castShadow
        position={[-6, 9, 8]}
        intensity={1.6}
        color="#fff1d6"
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-10}
        shadow-camera-right={10}
        shadow-camera-top={10}
        shadow-camera-bottom={-10}
        shadow-bias={-0.0005}
      />
    </>
  );
}

