import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, CylinderCollider, RigidBody, interactionGroups } from '@react-three/rapier';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import {
  BOOKSHELF,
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
import {
  bindWorkstationsToBackend,
  getScreenVisualSpec,
  type BoundWorkstation,
  type ScreenVisualSpec
} from './workstationBinding.js';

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

const CODE_LINE_WIDTHS = [0.46, 0.34, 0.5, 0.28] as const;
const CODE_LINE_BASE_Y = [0.1, 0.03, -0.04, -0.11] as const;

function MonitorScreenSurface({
  screen,
  zOffset,
  flipY = false
}: {
  screen: ScreenVisualSpec;
  zOffset: number;
  flipY?: boolean;
}): React.JSX.Element {
  const shimmerGroupRef = useRef<THREE.Group>(null);
  const promptCursorRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (screen.hasScrollingText && shimmerGroupRef.current) {
      const children = shimmerGroupRef.current.children;
      for (let i = 0; i < children.length; i++) {
        const line = children[i];
        if (!line) continue;
        const base = CODE_LINE_BASE_Y[i] ?? 0;
        const scrolled = ((base + t * 0.14 + 0.16) % 0.32) - 0.16;
        line.position.y = scrolled;
        line.scale.x = 0.75 + 0.25 * Math.sin(t * 5 + i * 1.4);
      }
    }
    if (screen.hasWaitingPrompt && promptCursorRef.current) {
      promptCursorRef.current.visible = Math.sin(t * 6) >= 0;
    }
  });

  const overlayZ = zOffset > 0 ? 0.003 : -0.003;

  return (
    <group position={[0, 0, zOffset]} rotation={[0, flipY ? Math.PI : 0, 0]}>
      <mesh>
        <planeGeometry args={[0.62, 0.37]} />
        <meshStandardMaterial
          color={screen.baseColor}
          emissive={screen.emissiveColor}
          emissiveIntensity={screen.emissiveIntensity}
        />
      </mesh>

      {/* Idle Cartoon Wallpaper: pastel sun & rolling hill */}
      {screen.hasWallpaper && (
        <group position={[0, 0, overlayZ]}>
          <mesh position={[-0.16, 0.08, 0]}>
            <circleGeometry args={[0.055, 12]} />
            <meshBasicMaterial color="#ffd166" />
          </mesh>
          <mesh position={[0, -0.11, 0]}>
            <planeGeometry args={[0.58, 0.11]} />
            <meshBasicMaterial color="#52b788" />
          </mesh>
        </group>
      )}

      {/* Working Scrolling Text Shimmer */}
      {screen.hasScrollingText && (
        <group ref={shimmerGroupRef} position={[0, 0, overlayZ]}>
          {CODE_LINE_WIDTHS.map((width, idx) => (
            <mesh key={idx} position={[-0.26 + width / 2, CODE_LINE_BASE_Y[idx] ?? 0, 0]}>
              <planeGeometry args={[width, 0.028]} />
              <meshBasicMaterial color={idx % 2 === 0 ? '#4ade80' : '#7dd3fc'} />
            </mesh>
          ))}
        </group>
      )}

      {/* Waiting Prompt Indicator */}
      {screen.hasWaitingPrompt && (
        <group position={[0, 0, overlayZ]}>
          <mesh position={[-0.06, 0.03, 0]}>
            <planeGeometry args={[0.34, 0.04]} />
            <meshBasicMaterial color="#fde68a" />
          </mesh>
          <mesh ref={promptCursorRef} position={[0.16, 0.03, 0]}>
            <planeGeometry args={[0.04, 0.06]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
        </group>
      )}

      {/* Completed Celebration Banner */}
      {screen.hasCompletionBanner && (
        <group position={[0, 0, overlayZ]}>
          <mesh position={[0, 0, 0]}>
            <planeGeometry args={[0.44, 0.09]} />
            <meshBasicMaterial color="#a7f3d0" />
          </mesh>
        </group>
      )}

      {/* Error Warning Stripe */}
      {screen.hasErrorAlert && (
        <group position={[0, 0, overlayZ]}>
          <mesh position={[0, 0.04, 0]}>
            <planeGeometry args={[0.46, 0.06]} />
            <meshBasicMaterial color="#fecaca" />
          </mesh>
          <mesh position={[0, -0.05, 0]}>
            <planeGeometry args={[0.3, 0.04]} />
            <meshBasicMaterial color="#fca5a5" />
          </mesh>
        </group>
      )}
    </group>
  );
}

export function WorkstationModel({
  ws,
  bound
}: {
  ws: Workstation;
  bound?: BoundWorkstation;
}): React.JSX.Element {
  const { width: w, depth: d, height: h } = DESK_DIMENSIONS;
  const rot = (ws.rotationDeg * Math.PI) / 180;
  const occupied = bound?.occupied ?? false;
  const screen = bound?.screen ?? getScreenVisualSpec('vacant');
  const agentName = bound?.agent?.name ?? null;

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

      {/* Monitor stand + bezel */}
      <Box size={[0.08, 0.2, 0.08]} position={[0, h + 0.1, -0.05]} color={PALETTE.monitor} />
      <Box size={[0.7, 0.45, 0.05]} position={[0, h + 0.4, -0.05]} color={PALETTE.monitor} />

      {/* Monitor screens: player side (+Z) and creature side (-Z) */}
      <group
        position={[0, h + 0.4, -0.05]}
        name={`world-monitor-${ws.deskId}`}
        userData={{
          testId: `world-monitor-${ws.deskId}`,
          screenState: screen.state,
          lit: screen.lit
        }}
      >
        <MonitorScreenSurface screen={screen} zOffset={0.028} />
        <MonitorScreenSurface screen={screen} zOffset={-0.028} flipY />
        {/* Power LED indicator on lower-right bezel */}
        <mesh position={[0.28, -0.19, 0.028]}>
          <sphereGeometry args={[0.014, 6, 5]} />
          <meshStandardMaterial
            color={screen.ledColor}
            emissive={screen.lit ? screen.ledColor : '#000000'}
            emissiveIntensity={screen.lit ? 0.9 : 0}
          />
        </mesh>
      </group>

      {/* Keyboard & desktop PC tower */}
      <Box size={[0.45, 0.025, 0.15]} position={[0, h + 0.015, 0.18]} color="#e9ecef" />
      <Box size={[0.2, 0.4, 0.4]} position={[-w / 2 + 0.25, h + 0.2, -0.05]} color="#adb5bd" />

      {/* Occupied workstation desk accessory (warm coffee mug when occupied; clean desk when vacant) */}
      {occupied && (
        <mesh position={[w / 2 - 0.26, h + 0.055, 0.14]} castShadow>
          <cylinderGeometry args={[0.045, 0.04, 0.11, 8]} />
          <meshStandardMaterial color="#ffd166" flatShading />
        </mesh>
      )}

      {/* Chair at the creature seat (behind the desk, facing +Z) */}
      <group position={[0, 0, -0.9]}>
        <Box size={[0.5, 0.08, 0.5]} position={[0, 0.45, 0]} color={PALETTE.chair} />
        <Box size={[0.5, 0.5, 0.08]} position={[0, 0.74, -0.22]} color={PALETTE.chair} />
        <Box size={[0.08, 0.4, 0.08]} position={[0, 0.2, 0]} color={PALETTE.monitor} />
        <Box size={[0.5, 0.05, 0.05]} position={[0, 0.03, 0]} color={PALETTE.monitor} />
        <Box size={[0.05, 0.05, 0.5]} position={[0, 0.03, 0]} color={PALETTE.monitor} />
      </group>

      <Html position={[0, h + 0.95, 0]} center distanceFactor={6} zIndexRange={[10, 0]}>
        <div
          className={`world-desk-label ${occupied ? 'world-desk-occupied' : 'world-desk-vacant'}`}
          data-testid={`world-label-${ws.deskId}`}
          data-occupied={occupied ? '1' : '0'}
          data-screen-state={screen.state}
        >
          <span>{ws.deskId}</span>
          <small>{agentName ? ` · ${agentName}` : ' · Vacant'}</small>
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

/** Shared cartoon blob-shadow resources: one geometry + material reused by every instance. */
const BLOB_GEOMETRY = new THREE.CircleGeometry(1, 20);
const BLOB_MATERIAL = new THREE.MeshBasicMaterial({
  color: '#3a2f4a',
  transparent: true,
  opacity: 0.22,
  depthWrite: false
});

/** Cheap contact shadow under furniture (no extra shadow-map cost). */
function BlobShadow({
  position,
  scale
}: {
  position: readonly [number, number, number];
  scale: readonly [number, number];
}): React.JSX.Element {
  return (
    <mesh
      geometry={BLOB_GEOMETRY}
      material={BLOB_MATERIAL}
      position={[position[0], 0.012, position[2]]}
      rotation={[-Math.PI / 2, 0, 0]}
      scale={[scale[0], scale[1], 1]}
      renderOrder={1}
    />
  );
}

const CLOCK_FACE = new THREE.CylinderGeometry(0.28, 0.28, 0.05, 20);
const BOOK_COLORS = ['#e76f51', '#2a9d8f', '#e9c46a', '#8ab17d', '#9d4edd', '#4cc9f0'];

/** Wall clock whose hands show the real local time (updated at most once per second). */
export function WallClock({ position }: { position: [number, number, number] }): React.JSX.Element {
  const hourRef = useRef<THREE.Group>(null);
  const minuteRef = useRef<THREE.Group>(null);
  const lastSecond = useRef(-1);
  useFrame(() => {
    const now = new Date();
    const sec = now.getSeconds();
    if (sec === lastSecond.current) return;
    lastSecond.current = sec;
    const minutes = now.getMinutes() + sec / 60;
    const hours = (now.getHours() % 12) + minutes / 60;
    if (minuteRef.current) minuteRef.current.rotation.z = -(minutes / 60) * Math.PI * 2;
    if (hourRef.current) hourRef.current.rotation.z = -(hours / 12) * Math.PI * 2;
  });
  return (
    <group position={position} name="world-wall-clock">
      <mesh geometry={CLOCK_FACE} rotation={[Math.PI / 2, 0, 0]}>
        <meshStandardMaterial color="#fffaf0" flatShading />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.01]}>
        <torusGeometry args={[0.29, 0.03, 6, 20]} />
        <meshStandardMaterial color={PALETTE.desk} flatShading />
      </mesh>
      <group ref={hourRef} position={[0, 0, 0.035]}>
        <mesh position={[0, 0.07, 0]}>
          <boxGeometry args={[0.03, 0.14, 0.01]} />
          <meshBasicMaterial color="#2b2d42" />
        </mesh>
      </group>
      <group ref={minuteRef} position={[0, 0, 0.045]}>
        <mesh position={[0, 0.1, 0]}>
          <boxGeometry args={[0.02, 0.2, 0.01]} />
          <meshBasicMaterial color="#ef476f" />
        </mesh>
      </group>
    </group>
  );
}

/** Cozy bookshelf along the east wall; solid box collider keeps collision fidelity simple. */
export function Bookshelf(): React.JSX.Element {
  const [dx, dy, dz] = BOOKSHELF.size;
  const shelves = [0.25, 0.75, 1.25, 1.75];
  return (
    <RigidBody type="fixed" position={BOOKSHELF.position} colliders={false} name={BOOKSHELF.id}>
      <CuboidCollider args={[dx / 2, dy / 2, dz / 2]} collisionGroups={WORLD_GROUPS} />
      <Box size={[dx, dy, 0.05]} position={[0, 0, -dz / 2 + 0.025]} color={PALETTE.desk} />
      <Box size={[dx, dy, 0.05]} position={[0, 0, dz / 2 - 0.025]} color={PALETTE.desk} />
      <Box size={[dx * 0.2, dy, dz]} position={[dx * 0.4, 0, 0]} color={PALETTE.desk} />
      {shelves.map((y, row) => (
        <React.Fragment key={y}>
          <Box size={[dx, 0.04, dz]} position={[0, y - dy / 2, 0]} color={PALETTE.deskTop} />
          {[0, 1, 2, 3, 4].map((i) => (
            <Box
              key={i}
              size={[0.22, 0.34, 0.1]}
              position={[-0.04, y - dy / 2 + 0.2, -dz / 2 + 0.25 + i * 0.36]}
              color={BOOK_COLORS[(i + row * 2) % BOOK_COLORS.length]!}
              shadow={false}
            />
          ))}
        </React.Fragment>
      ))}
    </RigidBody>
  );
}
export function Room({
  boundWorkstations
}: {
  boundWorkstations?: readonly BoundWorkstation[];
} = {}): React.JSX.Element {
  const { width: W, depth: D, wallHeight: H, wallThickness: T } = ROOM;
  const effectiveBounds = useMemo(
    () => boundWorkstations ?? bindWorkstationsToBackend(WORKSTATIONS),
    [boundWorkstations]
  );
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
      <Bookshelf />
      <WallClock position={[-2, 2.45, -D / 2 + 0.04]} />
      <BlobShadow position={[BOOKSHELF.position[0], 0, BOOKSHELF.position[2]]} scale={[0.6, 1.2]} />

      {effectiveBounds.map((bound) => (
        <React.Fragment key={bound.ws.deskId}>
          <BlobShadow position={bound.ws.position} scale={[1.1, 0.8]} />
          <WorkstationModel ws={bound.ws} bound={bound} />
        </React.Fragment>
      ))}
      {PLANTERS.map((p) => (
        <React.Fragment key={p.id}>
          <BlobShadow position={p.position} scale={[p.radius * 1.5, p.radius * 1.5]} />
          <Plant def={p} />
        </React.Fragment>
      ))}

      {/* Lighting: warm ambient + directional sunlight with soft shadows */}
      <ambientLight intensity={0.75} color={PALETTE.light} />
      <hemisphereLight args={['#bde0fe', '#ffd9b8', 0.65]} />
      <directionalLight
        castShadow
        position={[-6, 9, 8]}
        intensity={1.9}
        color="#ffe2b0"
        shadow-radius={4}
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
