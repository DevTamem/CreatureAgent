import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, CylinderCollider, RigidBody, interactionGroups } from '@react-three/rapier';
import * as THREE from 'three';
import { ObjectLabel } from './ObjectLabel.js';
import {
  BOOKSHELF,
  DESK_DIMENSIONS,
  DOORWAYS,
  LAYER,
  OFFICE_SPEAKER_SWITCH,
  PALETTE,
  PATIO_RAILING_HEIGHT,
  PERSONAL_OFFICE_WINDOW,
  PLANTERS,
  RGB_LIGHT_SWITCH,
  ROOM,
  ROOMS,
  TASK_BOARD,
  WINDOWS,
  WORKSTATIONS,
  WORLD_BOUNDS,
  buildMultiRoomColliders,
  computeWallSegments,
  getRoomWallDoorwayOpenings
} from './worldConfig.js';
import type {
  DoorwayDef,
  PlanterDef,
  RoomDef,
  Vec3,
  VendingSnackItem,
  WallOpening,
  Workstation
} from './worldConfig.js';
import {
  bindWorkstationsToBackend,
  getScreenVisualSpec,
  resolveDeskAccessories,
  type BoundWorkstation,
  type ScreenVisualSpec
} from './workstationBinding.js';
import {
  createLockScreenTexture,
  resolveLockScreenTheme,
  type LockScreenBackgroundTheme
} from './lockScreenTexture.js';
import { createLiveTerminalTexture } from './liveTerminalTexture.js';
import type { SocketConnectionManager } from '../realtime/socketManager.js';
import { getTerminalStreamStore } from '../realtime/terminalStreamStore.js';
import { DeskAccessoriesModel } from './personalization/DeskAccessories.js';
import {
  CEILING_PENDANTS,
  dateFromTimeOfDay,
  sampleAtmosphere,
  type AtmosphereSample,
  type CeilingPendantDef,
  type TimeMode,
  type WeatherMode
} from './environmentConfig.js';
import { WeatherLayer } from './WeatherLayer.js';
import type { Agent, Desk, SystemMetrics, Task } from '@creature/shared';
import { WorkshopRoomProps } from './WorkshopRoomProps.js';
import { ConferenceRoomProps } from './ConferenceRoomProps.js';
import type { YoutubeVideoItem } from './cinema/cinemaYoutube.js';
import { BreakroomProps } from './BreakroomProps.js';
import { PatioProps } from './PatioProps.js';
import { PersonalOfficeProps, type PersonalOfficePropsState } from './PersonalOfficeProps.js';
import { OfficeCornerSpeakers, OfficeSpeakerSwitch } from './OfficeSpeakers.js';
import { RgbPerimeterLights, RgbWallSwitch } from './RgbPerimeterLights.js';
import { TaskBoardModel } from './TaskBoardModel.js';
import { SoftBoxGeometry, ToonMaterial } from './toon/toonStyle.js';
import { WallClock } from './WallClock.js';
import {
  RoomDoors,
  type RoomDoorId,
  type RoomDoorManualMode
} from './RoomDoors.js';

export { WallClock };

export { TaskBoardModel };

const WORLD_GROUPS = interactionGroups(LAYER.WORLD, [LAYER.PLAYER]);

function Box({
  size,
  position,
  color,
  shadow = true,
  rounded = false
}: {
  size: [number, number, number];
  position: [number, number, number];
  color: string;
  shadow?: boolean;
  rounded?: boolean;
}): React.JSX.Element {
  return (
    <mesh position={position} castShadow={shadow} receiveShadow>
      {rounded ? <SoftBoxGeometry args={size} /> : <boxGeometry args={size} />}
      <ToonMaterial  color={color} />
    </mesh>
  );
}

/** Wall of length `length` along local X, built from boxes around openings. Pivot: floor center. */
export function WallVisual({
  length,
  openings,
  height = ROOM.wallHeight,
  color = PALETTE.wall
}: {
  length: number;
  openings: readonly WallOpening[];
  height?: number;
  color?: string;
}): React.JSX.Element {
  const T = ROOM.wallThickness;
  const segments = useMemo(
    () => computeWallSegments(length, height, T, openings),
    [length, height, T, openings]
  );
  return (
    <group>
      {segments.map((seg, i) => (
        <Box key={`s${i}`} size={seg.size} position={seg.position} color={color} />
      ))}
    </group>
  );
}

function Window({
  cx,
  width = WINDOWS.width,
  height = WINDOWS.height,
  sillHeight = WINDOWS.sillHeight
}: {
  cx: number;
  width?: number;
  height?: number;
  sillHeight?: number;
}): React.JSX.Element {
  const w = width;
  const h = height;
  const s = sillHeight;
  const T = ROOM.wallThickness;
  const f = 0.08;
  const cy = s + h / 2;
  return (
    <group position={[cx, 0, 0]}>
      <Box rounded size={[w + 2 * f, f, T + 0.06]} position={[0, s - f / 2, 0]} color={PALETTE.trim} />
      <Box rounded size={[w + 2 * f, f, T + 0.06]} position={[0, s + h + f / 2, 0]} color={PALETTE.trim} />
      <Box rounded size={[f, h, T + 0.06]} position={[-w / 2 - f / 2, cy, 0]} color={PALETTE.trim} />
      <Box rounded size={[f, h, T + 0.06]} position={[w / 2 + f / 2, cy, 0]} color={PALETTE.trim} />
      <Box rounded size={[0.04, h, 0.04]} position={[0, cy, 0]} color={PALETTE.trim} />
      <mesh position={[0, cy, 0]}>
        <planeGeometry args={[w, h]} />
        <ToonMaterial 
          color={PALETTE.sky}
          transparent
          opacity={0.25}
          depthWrite={false}
          emissive={PALETTE.sky}
          emissiveIntensity={0.2} outline={false} />
      </mesh>
    </group>
  );
}

/** Physical doorway archway & threshold connecting two rooms. */
export function DoorwayArch({ doorway }: { doorway: DoorwayDef }): React.JSX.Element {
  const [dx, , dz] = doorway.position;
  const isEastWest = doorway.rotationDeg === 90 || doorway.rotationDeg === 270;
  const rotY = (doorway.rotationDeg * Math.PI) / 180;
  const span = 0.84;
  const offsetX = isEastWest ? (dx < 0 ? -0.5 : 0.5) : 0;
  const offsetZ = !isEastWest ? (dz < 0 ? -0.5 : 0.5) : 0;
  const w = doorway.width;
  const h = doorway.height;

  return (
    <group
      position={[dx + offsetX, 0, dz + offsetZ]}
      rotation={[0, rotY, 0]}
      name={`world-doorway-${doorway.id}`}
      userData={{ testId: `world-doorway-${doorway.id}`, doorwayId: doorway.id }}
    >
      {/* Connecting threshold floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0]} receiveShadow>
        <planeGeometry args={[w + 0.08, span + 0.2]} />
        <ToonMaterial  color={PALETTE.trim} outline={false} />
      </mesh>
      {/* Doorway side jamb trims (flush with wall thickness) */}
      <Box rounded size={[0.06, h, span + 0.18]} position={[-w / 2, h / 2, 0]} color={PALETTE.trim} />
      <Box rounded size={[0.06, h, span + 0.18]} position={[w / 2, h / 2, 0]} color={PALETTE.trim} />
      {/* Doorway top lintel trim */}
      <Box rounded size={[w + 0.14, 0.1, span + 0.2]} position={[0, h + 0.03, 0]} color={PALETTE.trim} />
    </group>
  );
}

/** Modular room shell rendering floor, accent rug, and four walls with dynamic doorway/window openings. */
export function RoomShell({ room }: { room: RoomDef }): React.JSX.Element {
  const [cx, , cz] = room.center;
  const [W, D, H] = room.size;
  const T = ROOM.wallThickness;
  const isPatio = room.id === 'patio';
  const wallHeight = isPatio ? PATIO_RAILING_HEIGHT : H;

  const northDoorOpenings = useMemo(
    () => getRoomWallDoorwayOpenings(room, 'north', DOORWAYS),
    [room]
  );

  // Exclude any window center that overlaps a north-wall doorway (e.g. door-patio at cx = 0)
  const mainNorthWindowsX = useMemo(
    () =>
      room.id === 'main'
        ? WINDOWS.centersX.filter(
            (wx) =>
              !northDoorOpenings.some(
                (d) => Math.abs(wx - d.cx) < (WINDOWS.width + d.w) / 2
              )
          )
        : [],
    [room.id, northDoorOpenings]
  );

  const northOpenings = useMemo(() => {
    if (room.id === 'main') {
      const wins: WallOpening[] = mainNorthWindowsX.map((wx) => ({
        cx: wx,
        w: WINDOWS.width,
        bottom: WINDOWS.sillHeight,
        top: WINDOWS.sillHeight + WINDOWS.height
      }));
      return [...northDoorOpenings, ...wins];
    }
    return northDoorOpenings;
  }, [room.id, northDoorOpenings, mainNorthWindowsX]);

  const southDoorOpenings = useMemo(() => getRoomWallDoorwayOpenings(room, 'south', DOORWAYS), [room]);
  const southOpenings = useMemo(() => {
    if (room.id === 'personal') {
      return [
        ...southDoorOpenings,
        {
          cx: PERSONAL_OFFICE_WINDOW.cx,
          w: PERSONAL_OFFICE_WINDOW.width,
          bottom: PERSONAL_OFFICE_WINDOW.sillHeight,
          top: PERSONAL_OFFICE_WINDOW.sillHeight + PERSONAL_OFFICE_WINDOW.height
        }
      ];
    }
    return southDoorOpenings;
  }, [room.id, southDoorOpenings]);
  const westOpenings = useMemo(() => getRoomWallDoorwayOpenings(room, 'west', DOORWAYS), [room]);
  const eastOpenings = useMemo(() => getRoomWallDoorwayOpenings(room, 'east', DOORWAYS), [room]);

  return (
    <group
      position={[cx, 0, cz]}
      name={`world-room-${room.id}`}
      userData={{
        testId: `world-room-${room.id}`,
        roomId: room.id,
        roomName: room.name,
        openCeiling: isPatio
      }}
    >
      {/* Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[W, D]} />
        <ToonMaterial  color={room.floorColor} outline={false} />
      </mesh>
      {room.floorAccentColor && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, room.id === 'main' ? 0.5 : 0]} receiveShadow>
          <planeGeometry args={[Math.max(2, W - 4), room.id === 'main' ? 2 : Math.max(2, D - 3)]} />
          <ToonMaterial  color={room.floorAccentColor} outline={false} />
        </mesh>
      )}

      {/* Ceiling (indoor rooms have a ceiling lid; patio is open to the sky) */}
      {isPatio ? (
        <group
          name="world-room-open-ceiling"
          userData={{ testId: 'world-room-open-ceiling', roomId: room.id, openSky: true }}
        />
      ) : (
        <group name="world-room-ceiling">
          <Box
            size={[W + 2 * T, 0.12, D + 2 * T]}
            position={[0, H + 0.06, 0]}
            color={PALETTE.trim}
            shadow={false}
          />
        </group>
      )}

      {/* North wall / perimeter curbing */}
      <group position={[0, 0, -D / 2 - T / 2]}>
        <WallVisual
          length={W + 2 * T}
          height={wallHeight}
          color={room.wallColor}
          openings={northOpenings}
        />
        {room.id === 'main' &&
          mainNorthWindowsX.map((wx) => <Window key={wx} cx={wx} />)}
      </group>

      {/* South wall / perimeter curbing */}
      <group position={[0, 0, D / 2 + T / 2]}>
        <WallVisual
          length={W + 2 * T}
          height={wallHeight}
          color={room.wallColor}
          openings={southOpenings}
        />
        {room.id === 'personal' && (
          <Window
            cx={PERSONAL_OFFICE_WINDOW.cx}
            width={PERSONAL_OFFICE_WINDOW.width}
            height={PERSONAL_OFFICE_WINDOW.height}
            sillHeight={PERSONAL_OFFICE_WINDOW.sillHeight}
          />
        )}
      </group>

      {/* West wall / perimeter curbing */}
      <group position={[-W / 2 - T / 2, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <WallVisual length={D} height={wallHeight} color={room.wallColor} openings={westOpenings} />
      </group>

      {/* East wall / perimeter curbing */}
      <group position={[W / 2 + T / 2, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <WallVisual length={D} height={wallHeight} color={room.wallColor} openings={eastOpenings} />
      </group>
    </group>
  );
}

function Sky({ atmosphere }: { atmosphere: AtmosphereSample }): React.JSX.Element {
  // Stylized sky backdrop positioned north of the Outdoor Patio, responding dynamically to time-of-day.
  return (
    <group
      position={[0, 0, WORLD_BOUNDS.minZ - 4]}
      name="world-sky"
      userData={{
        testId: 'world-sky',
        skyColor: atmosphere.skyColor,
        horizonColor: atmosphere.horizonColor,
        sunColor: atmosphere.sunColor
      }}
    >
      <mesh position={[0, 6, 0]}>
        <planeGeometry args={[60, 24]} />
        <meshBasicMaterial color={atmosphere.skyColor} />
      </mesh>
      <mesh position={[0, 1.4, 0.05]}>
        <planeGeometry args={[60, 3.2]} />
        <meshBasicMaterial color={atmosphere.horizonColor} transparent opacity={0.45} />
      </mesh>
      <mesh position={[0, -0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[60, 24]} />
        <meshBasicMaterial color={atmosphere.hemisphereGroundColor} />
      </mesh>
      <mesh position={[atmosphere.sunPosition[0] * 0.45, Math.max(2.5, atmosphere.sunPosition[1] * 0.55), 0.5]}>
        <sphereGeometry args={[1.2, 16, 12]} />
        <meshBasicMaterial color={atmosphere.sunColor} />
      </mesh>
      <mesh position={[5, 4, 0.5]}>
        <icosahedronGeometry args={[1.4, 2]} />
        <meshBasicMaterial color={atmosphere.horizonColor} />
      </mesh>
      <mesh position={[7, 3.6, 0.5]}>
        <icosahedronGeometry args={[1, 2]} />
        <meshBasicMaterial color={atmosphere.horizonColor} />
      </mesh>
    </group>
  );
}

/**
 * Ceiling pendant light fixture that turns on at dusk/night and casts a warm floor pool.
 */
export function CeilingPendantLight({
  def,
  atmosphere
}: {
  def: CeilingPendantDef;
  atmosphere: AtmosphereSample;
}): React.JSX.Element {
  const intensity = atmosphere.ceilingLightIntensity;
  const active = intensity > 0.01;
  const color = atmosphere.ceilingLightColor;

  return (
    <group
      position={def.position}
      name={`world-pendant-${def.id}`}
      userData={{
        testId: `world-pendant-${def.id}`,
        pendantId: def.id,
        roomId: def.roomId,
        active,
        intensity,
        color
      }}
    >
      {/* Suspension cord */}
      <mesh position={[0, 0.08, 0]}>
        <cylinderGeometry args={[0.015, 0.015, 0.22, 20]} />
        <ToonMaterial  color={PALETTE.monitor} outline={false} />
      </mesh>
      {/* Lamp shade cone */}
      <mesh position={[0, -0.06, 0]}>
        <coneGeometry args={[0.26, 0.16, 20]} />
        <ToonMaterial  color={PALETTE.monitor} />
      </mesh>
      {/* Glowing bulb */}
      <mesh position={[0, -0.14, 0]}>
        <sphereGeometry args={[0.09, 16, 12]} />
        <ToonMaterial 
          color={active ? color : '#e9ecef'}
          emissive={active ? color : '#000000'}
          emissiveIntensity={intensity} outline={false} />
      </mesh>
      {active && (
        <pointLight
          position={[0, -0.25, 0]}
          color={color}
          intensity={intensity}
          distance={9}
          decay={1.8}
        />
      )}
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
        <cylinderGeometry args={[r, r * 0.8, h, 20]} />
        <ToonMaterial  color={PALETTE.plantPot} />
      </mesh>
      <mesh position={[0, h + 0.35, 0]} castShadow>
        <icosahedronGeometry args={[r * 1.3, 2]} />
        <ToonMaterial  color={PALETTE.plantLeaf} />
      </mesh>
      <mesh position={[r * 0.4, h + 0.75, 0]} castShadow>
        <icosahedronGeometry args={[r * 0.8, 2]} />
        <ToonMaterial  color="#74c69d" />
      </mesh>
    </RigidBody>
  );
}

const CODE_LINE_WIDTHS = [0.46, 0.34, 0.5, 0.28] as const;
const CODE_LINE_BASE_Y = [0.1, 0.03, -0.04, -0.11] as const;

function LockScreenMonitorSurface({
  theme,
  deskId,
  timeMode = 'realtime',
  timeOfDay
}: {
  theme?: LockScreenBackgroundTheme;
  deskId?: string;
  timeMode?: TimeMode;
  timeOfDay?: number;
}): React.JSX.Element {
  const resolvedTheme = theme ?? resolveLockScreenTheme(deskId);
  const manager = useMemo(() => createLockScreenTexture(resolvedTheme), [resolvedTheme]);

  useFrame(() => {
    const forcedDate =
      timeMode !== 'realtime' && timeOfDay !== undefined
        ? dateFromTimeOfDay(timeOfDay)
        : undefined;
    manager.tick(forcedDate);
  });

  useEffect(() => {
    return () => {
      manager.dispose();
    };
  }, [manager]);

  return (
    <mesh>
      <planeGeometry args={[0.62, 0.37]} />
      <ToonMaterial 
        map={manager.texture}
        emissiveMap={manager.texture}
        emissive="#ffffff"
        emissiveIntensity={0.65} outline={false} />
    </mesh>
  );
}

function LiveTerminalMonitorSurface({
  agentId,
  agentName,
  status,
  socketManager
}: {
  agentId: string;
  agentName?: string | null;
  status: 'working' | 'waiting';
  socketManager: SocketConnectionManager;
}): React.JSX.Element {
  const manager = useMemo(() => createLiveTerminalTexture(), []);
  const store = useMemo(() => getTerminalStreamStore(socketManager), [socketManager]);

  useEffect(() => {
    return store.acquire(agentId);
  }, [store, agentId]);

  useFrame(() => {
    const entry = store.getEntry(agentId);
    if (!entry) return;
    manager.tick(
      entry.xterm,
      entry.dirty,
      entry.markClean,
      {
        agentName: agentName ?? undefined,
        status: entry.exited ? 'exited' : status
      }
    );
  });

  useEffect(() => {
    return () => {
      manager.dispose();
    };
  }, [manager]);

  return (
    <mesh name={`live-terminal-screen-${agentId}`}>
      <planeGeometry args={[0.62, 0.37]} />
      <ToonMaterial
        map={manager.texture}
        emissiveMap={manager.texture}
        emissive="#ffffff"
        emissiveIntensity={0.75}
        outline={false}
      />
    </mesh>
  );
}

function MonitorScreenSurface({
  screen,
  zOffset,
  flipY = false,
  deskId,
  agentId,
  agentName,
  socketManager,
  timeMode = 'realtime',
  timeOfDay
}: {
  screen: ScreenVisualSpec;
  zOffset: number;
  flipY?: boolean;
  deskId?: string;
  agentId?: string | null;
  agentName?: string | null;
  socketManager?: SocketConnectionManager;
  timeMode?: TimeMode;
  timeOfDay?: number;
}): React.JSX.Element {
  const shimmerGroupRef = useRef<THREE.Group>(null);
  const promptCursorRef = useRef<THREE.Mesh>(null);
  const isLiveTerminal = Boolean(
    socketManager &&
      agentId &&
      (screen.state === 'working' || screen.state === 'waiting')
  );

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (!isLiveTerminal && screen.hasScrollingText && shimmerGroupRef.current) {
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
    if (!isLiveTerminal && screen.hasWaitingPrompt && promptCursorRef.current) {
      promptCursorRef.current.visible = Math.sin(t * 6) >= 0;
    }
  });

  const overlayZ = zOffset > 0 ? 0.003 : -0.003;
  const isLockScreen = screen.state === 'idle' || Boolean(screen.hasLockScreen);

  return (
    <group position={[0, 0, zOffset]} rotation={[0, flipY ? Math.PI : 0, 0]}>
      {isLockScreen ? (
        <LockScreenMonitorSurface
          theme={screen.lockScreenTheme}
          deskId={deskId}
          timeMode={timeMode}
          timeOfDay={timeOfDay}
        />
      ) : isLiveTerminal && agentId && socketManager ? (
        <LiveTerminalMonitorSurface
          agentId={agentId}
          agentName={agentName}
          status={screen.state === 'waiting' ? 'waiting' : 'working'}
          socketManager={socketManager}
        />
      ) : (
        <mesh>
          <planeGeometry args={[0.62, 0.37]} />
          <ToonMaterial 
            color={screen.baseColor}
            emissive={screen.emissiveColor}
            emissiveIntensity={screen.emissiveIntensity} outline={false} />
        </mesh>
      )}

      {/* Fallback Idle Cartoon Wallpaper (if not lock screen) */}
      {screen.hasWallpaper && !isLockScreen && (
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

      {/* Working Scrolling Text Shimmer (fallback when no live socket/agent) */}
      {!isLiveTerminal && screen.hasScrollingText && (
        <group ref={shimmerGroupRef} position={[0, 0, overlayZ]}>
          {CODE_LINE_WIDTHS.map((width, idx) => (
            <mesh key={idx} position={[-0.26 + width / 2, CODE_LINE_BASE_Y[idx] ?? 0, 0]}>
              <planeGeometry args={[width, 0.028]} />
              <meshBasicMaterial color={idx % 2 === 0 ? '#4ade80' : '#7dd3fc'} />
            </mesh>
          ))}
        </group>
      )}

      {/* Waiting Prompt Indicator (fallback when no live socket/agent) */}
      {!isLiveTerminal && screen.hasWaitingPrompt && (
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
  bound,
  socketManager,
  timeMode = 'realtime',
  timeOfDay
}: {
  ws: Workstation;
  bound?: BoundWorkstation;
  socketManager?: SocketConnectionManager;
  timeMode?: TimeMode;
  timeOfDay?: number;
}): React.JSX.Element {
  const { width: w, depth: d, height: h } = DESK_DIMENSIONS;
  const rot = (ws.rotationDeg * Math.PI) / 180;
  const occupied = bound?.occupied ?? false;
  const screen = bound?.screen ?? getScreenVisualSpec('vacant');
  const agentName = bound?.agent?.name ?? null;
  const accessories = bound?.accessories ?? resolveDeskAccessories(ws.accessories);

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
      <Box rounded size={[w, 0.06, d]} position={[0, h - 0.03, 0]} color={PALETTE.deskTop} />
      <Box rounded size={[0.06, h - 0.06, d - 0.06]} position={[-w / 2 + 0.05, (h - 0.06) / 2, 0]} color={PALETTE.desk} />
      <Box rounded size={[0.06, h - 0.06, d - 0.06]} position={[w / 2 - 0.05, (h - 0.06) / 2, 0]} color={PALETTE.desk} />

      {/* Monitor stand + bezel facing creature side (-Z) */}
      <Box rounded size={[0.08, 0.2, 0.08]} position={[0, h + 0.1, 0.05]} color={PALETTE.monitor} />
      <Box rounded size={[0.7, 0.45, 0.05]} position={[0, h + 0.4, 0.05]} color={PALETTE.monitor} />

      {/* Monitor screen: creature side (-Z) */}
      <group
        position={[0, h + 0.4, 0.05]}
        name={`world-monitor-${ws.deskId}`}
        userData={{
          testId: `world-monitor-${ws.deskId}`,
          screenState: screen.state,
          lit: screen.lit,
          hasLockScreen: Boolean(screen.hasLockScreen),
          lockScreenTheme: screen.lockScreenTheme ?? resolveLockScreenTheme(ws.deskId)
        }}
      >
        <MonitorScreenSurface
          screen={screen}
          zOffset={-0.028}
          flipY
          deskId={ws.deskId}
          agentId={bound?.agent?.id ?? null}
          agentName={agentName}
          socketManager={socketManager}
          timeMode={timeMode}
          timeOfDay={timeOfDay}
        />
        {/* Power LED indicator on lower-right bezel from creature's perspective (-X, -Z) */}
        <mesh position={[-0.28, -0.19, -0.028]}>
          <sphereGeometry args={[0.014, 16, 12]} />
          <ToonMaterial 
            color={screen.ledColor}
            emissive={screen.lit ? screen.ledColor : '#000000'}
            emissiveIntensity={screen.lit ? 0.9 : 0} outline={false} />
        </mesh>
      </group>

      {/* Keyboard & desktop PC tower */}
      <DeskAccessoriesModel accessories={accessories} ws={ws} />
      {/* PC Tower Case on side, facing creature side (-Z) */}
      <group position={[-w / 2 + 0.25, h + 0.2, 0]}>
        <Box rounded size={[0.2, 0.4, 0.4]} position={[0, 0, 0]} color="#adb5bd" />
        {/* Front drive bay & power switch facing creature side (-Z) */}
        <mesh position={[0, 0.12, -0.201]}>
          <planeGeometry args={[0.14, 0.04]} />
          <meshBasicMaterial color="#475569" />
        </mesh>
        <mesh position={[0.05, 0.05, -0.202]}>
          <circleGeometry args={[0.012, 8]} />
          <meshBasicMaterial color="#06b6d4" />
        </mesh>
      </group>

      {/* Occupied workstation desk accessory (warm coffee mug near creature: creature side -Z) */}
      {occupied && (
        <mesh position={[w / 2 - 0.26, h + 0.055, -0.14]} castShadow>
          <cylinderGeometry args={[0.045, 0.04, 0.11, 20]} />
          <ToonMaterial  color="#ffd166" />
        </mesh>
      )}

      {/* Chair at the creature seat (behind the desk, facing +Z) */}
      <group position={[0, 0, -0.9]}>
        <Box rounded size={[0.5, 0.08, 0.5]} position={[0, 0.45, 0]} color={PALETTE.chair} />
        <Box rounded size={[0.5, 0.5, 0.08]} position={[0, 0.74, -0.22]} color={PALETTE.chair} />
        <Box rounded size={[0.08, 0.4, 0.08]} position={[0, 0.2, 0]} color={PALETTE.monitor} />
        <Box rounded size={[0.5, 0.05, 0.05]} position={[0, 0.03, 0]} color={PALETTE.monitor} />
        <Box rounded size={[0.05, 0.05, 0.5]} position={[0, 0.03, 0]} color={PALETTE.monitor} />
      </group>

      <ObjectLabel
        position={[0, h + 0.95, 0]}
        className={occupied ? 'world-desk-occupied' : 'world-desk-vacant'}
        data-testid={`world-label-${ws.deskId}`}
        data-occupied={occupied ? '1' : '0'}
        data-screen-state={screen.state}
      >
        <span>{ws.deskId}</span>
        <small>{agentName ? ` · ${agentName}` : ' · Vacant'}</small>
      </ObjectLabel>
    </RigidBody>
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

const BOOK_COLORS = [
  '#d96b43', // terracotta
  '#2a9d8f', // teal
  '#e9c46a', // warm mustard
  '#6b9080', // sage
  '#4a5759', // slate
  '#bc4749', // crimson
  '#5e548e', // plum
  '#f4f1de' // cream
];
const BOOKCASE_DARK_BACK = '#4a3222';
const BOOKCASE_PLINTH = '#6f4528';

interface ShelfBookSpec {
  z: number;
  w: number; // thickness along Z
  h: number; // height along Y
  d: number; // depth along X
  color: string;
  leanX?: number; // tilt in radians around X (leans along Z)
}

interface ShelfStackSpec {
  z: number;
  books: readonly { w: number; d: number; h: number; color: string; yaw?: number }[];
}

function ShelfBookRow({
  surfaceY,
  books
}: {
  surfaceY: number;
  books: readonly ShelfBookSpec[];
}): React.JSX.Element {
  return (
    <>
      {books.map((b, idx) => (
        <mesh
          key={idx}
          position={[0.02 + (0.24 - b.d) * 0.4, surfaceY + b.h / 2, b.z]}
          rotation={[b.leanX ?? 0, 0, 0]}
          receiveShadow
        >
          <boxGeometry args={[b.d, b.h, b.w]} />
          <ToonMaterial color={b.color} />
        </mesh>
      ))}
    </>
  );
}

function ShelfBookStack({
  surfaceY,
  stack
}: {
  surfaceY: number;
  stack: ShelfStackSpec;
}): React.JSX.Element {
  let yCursor = surfaceY;
  return (
    <>
      {stack.books.map((b, idx) => {
        const yCenter = yCursor + b.h / 2;
        yCursor += b.h;
        return (
          <mesh
            key={idx}
            position={[0.01, yCenter, stack.z]}
            rotation={[0, b.yaw ?? 0, 0]}
            receiveShadow
          >
            <boxGeometry args={[b.d, b.h, b.w]} />
            <ToonMaterial color={b.color} />
          </mesh>
        );
      })}
    </>
  );
}

function MiniSucculent({ position }: { position: [number, number, number] }): React.JSX.Element {
  return (
    <group position={position}>
      <mesh position={[0, 0.045, 0]}>
        <cylinderGeometry args={[0.052, 0.038, 0.09, 10]} />
        <ToonMaterial color="#e07a5f" />
      </mesh>
      <mesh position={[0, 0.105, 0]}>
        <sphereGeometry args={[0.045, 8, 8]} />
        <ToonMaterial color={PALETTE.plantLeaf} />
      </mesh>
      <mesh position={[0.025, 0.095, 0.025]}>
        <sphereGeometry args={[0.028, 8, 8]} />
        <ToonMaterial color="#74c69d" />
      </mesh>
      <mesh position={[-0.022, 0.095, -0.02]}>
        <sphereGeometry args={[0.026, 8, 8]} />
        <ToonMaterial color="#40916c" />
      </mesh>
    </group>
  );
}

function ShelfStorageBin({ position }: { position: [number, number, number] }): React.JSX.Element {
  return (
    <group position={position}>
      <Box rounded size={[0.28, 0.22, 0.36]} position={[0, 0.11, 0]} color="#c9ada7" shadow={false} />
      <Box size={[0.02, 0.03, 0.12]} position={[-0.145, 0.14, 0]} color={BOOKCASE_PLINTH} shadow={false} />
    </group>
  );
}

function ShelfFramedPhoto({ position }: { position: [number, number, number] }): React.JSX.Element {
  return (
    <group position={position} rotation={[0, 0.25, -0.08]}>
      <Box rounded size={[0.025, 0.18, 0.14]} position={[0, 0.09, 0]} color={BOOKCASE_PLINTH} shadow={false} />
      <Box size={[0.01, 0.13, 0.095]} position={[-0.012, 0.09, 0]} color="#f4f1de" shadow={false} />
      <Box size={[0.012, 0.06, 0.06]} position={[-0.014, 0.08, 0]} color="#8ecae6" shadow={false} />
    </group>
  );
}

function ShelfTrophyGlobe({ position }: { position: [number, number, number] }): React.JSX.Element {
  return (
    <group position={position}>
      <mesh position={[0, 0.02, 0]}>
        <cylinderGeometry args={[0.045, 0.055, 0.04, 10]} />
        <ToonMaterial color={BOOKCASE_PLINTH} />
      </mesh>
      <mesh position={[0, 0.055, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.04, 8]} />
        <ToonMaterial color="#e9c46a" />
      </mesh>
      <mesh position={[0, 0.115, 0]}>
        <sphereGeometry args={[0.065, 12, 12]} />
        <ToonMaterial color="#4ea8de" />
      </mesh>
    </group>
  );
}

/** Cozy framed bookshelf flush against the east wall with warm under-shelf lighting and varied clutter. */
export function Bookshelf(): React.JSX.Element {
  const [dx, dy, dz] = BOOKSHELF.size;
  // Shelf center Ys in local coords (dy = 2.0 -> -1.0 is floor, +1.0 is top).
  const baseDeckY = -0.88;
  const shelfYs = [-0.42, 0.04, 0.5];
  const ledYs = [0.945, 0.472, 0.012, -0.448];

  return (
    <RigidBody type="fixed" position={BOOKSHELF.position} colliders={false} name={BOOKSHELF.id}>
      <CuboidCollider args={[dx / 2, dy / 2, dz / 2]} collisionGroups={WORLD_GROUPS} />

      {/* Darker recessed back panel */}
      <Box size={[0.03, dy - 0.06, dz - 0.06]} position={[dx / 2 - 0.015, 0, 0]} color={BOOKCASE_DARK_BACK} />

      {/* Recessed base plinth / kickplate */}
      <Box size={[dx - 0.05, 0.1, dz - 0.06]} position={[0.015, -dy / 2 + 0.05, 0]} color={BOOKCASE_PLINTH} />

      {/* Left, right, and center vertical frame stiles */}
      <Box rounded size={[dx, dy - 0.04, 0.06]} position={[0, 0, -dz / 2 + 0.03]} color={PALETTE.desk} />
      <Box rounded size={[dx, dy - 0.04, 0.06]} position={[0, 0, dz / 2 - 0.03]} color={PALETTE.desk} />
      <Box rounded size={[dx - 0.04, dy - 0.16, 0.045]} position={[0.01, 0.04, 0]} color={PALETTE.desk} />

      {/* Top crown cap */}
      <Box rounded size={[dx + 0.04, 0.06, dz + 0.06]} position={[-0.01, dy / 2 - 0.03, 0]} color={PALETTE.deskTop} />

      {/* Bottom deck + 3 interior shelves */}
      {[baseDeckY, ...shelfYs].map((y) => (
        <Box
          key={y}
          rounded
          size={[dx - 0.02, 0.04, dz - 0.08]}
          position={[-0.005, y, 0]}
          color={PALETTE.deskTop}
        />
      ))}

      {/* Warm under-shelf LED accent strips + subtle warm fill light */}
      {ledYs.map((y) => (
        <React.Fragment key={y}>
          <mesh position={[-dx / 2 + 0.06, y, -dz / 4]}>
            <boxGeometry args={[0.018, 0.01, dz / 2 - 0.12]} />
            <meshStandardMaterial color="#ffe5b4" emissive="#ffc971" emissiveIntensity={1.5} toneMapped={false} />
          </mesh>
          <mesh position={[-dx / 2 + 0.06, y, dz / 4]}>
            <boxGeometry args={[0.018, 0.01, dz / 2 - 0.12]} />
            <meshStandardMaterial color="#ffe5b4" emissive="#ffc971" emissiveIntensity={1.5} toneMapped={false} />
          </mesh>
        </React.Fragment>
      ))}
      <pointLight position={[-0.45, 0.15, 0]} color="#ffd28a" intensity={0.45} distance={2.8} decay={2} />

      {/* Top shelf (y = 0.52 surface): books + leaning book + globe + succulent */}
      <ShelfBookRow
        surfaceY={0.52}
        books={[
          { z: -0.82, w: 0.055, h: 0.31, d: 0.22, color: BOOK_COLORS[0]! },
          { z: -0.75, w: 0.045, h: 0.27, d: 0.2, color: BOOK_COLORS[7]! },
          { z: -0.69, w: 0.06, h: 0.33, d: 0.23, color: BOOK_COLORS[1]! },
          { z: -0.61, w: 0.048, h: 0.26, d: 0.2, color: BOOK_COLORS[2]! },
          { z: -0.51, w: 0.05, h: 0.28, d: 0.21, color: BOOK_COLORS[4]!, leanX: -0.22 },
          { z: 0.56, w: 0.06, h: 0.3, d: 0.22, color: BOOK_COLORS[5]! },
          { z: 0.63, w: 0.045, h: 0.25, d: 0.2, color: BOOK_COLORS[3]! },
          { z: 0.7, w: 0.055, h: 0.32, d: 0.22, color: BOOK_COLORS[6]! }
        ]}
      />
      <MiniSucculent position={[-0.02, 0.52, -0.22]} />
      <ShelfTrophyGlobe position={[0, 0.52, 0.24]} />

      {/* Upper-mid shelf (y = 0.06 surface): horizontal stack + framed photo + books */}
      <ShelfBookStack
        surfaceY={0.06}
        stack={{
          z: -0.68,
          books: [
            { w: 0.24, d: 0.19, h: 0.045, color: BOOK_COLORS[1]!, yaw: 0.04 },
            { w: 0.21, d: 0.17, h: 0.04, color: BOOK_COLORS[7]!, yaw: -0.06 },
            { w: 0.18, d: 0.15, h: 0.038, color: BOOK_COLORS[0]!, yaw: 0.03 }
          ]
        }}
      />
      <ShelfFramedPhoto position={[0.02, 0.06, -0.24]} />
      <ShelfBookRow
        surfaceY={0.06}
        books={[
          { z: 0.18, w: 0.05, h: 0.29, d: 0.22, color: BOOK_COLORS[2]! },
          { z: 0.24, w: 0.06, h: 0.32, d: 0.23, color: BOOK_COLORS[4]! },
          { z: 0.31, w: 0.045, h: 0.24, d: 0.2, color: BOOK_COLORS[5]! },
          { z: 0.38, w: 0.055, h: 0.28, d: 0.21, color: BOOK_COLORS[3]! },
          { z: 0.47, w: 0.045, h: 0.26, d: 0.2, color: BOOK_COLORS[7]!, leanX: -0.24 }
        ]}
      />
      <MiniSucculent position={[-0.02, 0.06, 0.78]} />

      {/* Lower-mid shelf (y = -0.40 surface): dense books + small stack */}
      <ShelfBookRow
        surfaceY={-0.4}
        books={[
          { z: -0.84, w: 0.05, h: 0.3, d: 0.22, color: BOOK_COLORS[6]! },
          { z: -0.78, w: 0.055, h: 0.33, d: 0.23, color: BOOK_COLORS[0]! },
          { z: -0.71, w: 0.045, h: 0.27, d: 0.2, color: BOOK_COLORS[1]! },
          { z: -0.64, w: 0.06, h: 0.31, d: 0.22, color: BOOK_COLORS[7]! },
          { z: -0.57, w: 0.045, h: 0.25, d: 0.2, color: BOOK_COLORS[2]! },
          { z: -0.49, w: 0.05, h: 0.29, d: 0.21, color: BOOK_COLORS[3]!, leanX: -0.18 },
          { z: 0.18, w: 0.055, h: 0.32, d: 0.22, color: BOOK_COLORS[5]! },
          { z: 0.25, w: 0.048, h: 0.28, d: 0.21, color: BOOK_COLORS[4]! },
          { z: 0.32, w: 0.052, h: 0.3, d: 0.22, color: BOOK_COLORS[2]! }
        ]}
      />
      <ShelfBookStack
        surfaceY={-0.4}
        stack={{
          z: 0.68,
          books: [
            { w: 0.25, d: 0.2, h: 0.05, color: BOOK_COLORS[4]!, yaw: -0.04 },
            { w: 0.22, d: 0.18, h: 0.042, color: BOOK_COLORS[2]!, yaw: 0.05 }
          ]
        }}
      />

      {/* Bottom deck (y = -0.86 surface): woven storage bins + oversized art books */}
      <ShelfStorageBin position={[0, -0.86, -0.62]} />
      <ShelfBookRow
        surfaceY={-0.86}
        books={[
          { z: -0.22, w: 0.065, h: 0.34, d: 0.24, color: BOOK_COLORS[0]! },
          { z: -0.14, w: 0.055, h: 0.32, d: 0.23, color: BOOK_COLORS[1]! },
          { z: 0.18, w: 0.06, h: 0.33, d: 0.24, color: BOOK_COLORS[6]! },
          { z: 0.26, w: 0.05, h: 0.29, d: 0.22, color: BOOK_COLORS[7]! }
        ]}
      />
      <ShelfStorageBin position={[0, -0.86, 0.66]} />
    </RigidBody>
  );
}
const DEFAULT_ATMOSPHERE = sampleAtmosphere(0.5);

const DEFAULT_DOOR_MANUAL_MODES: Readonly<Record<RoomDoorId, RoomDoorManualMode>> = {
  'door-conference': 'auto',
  'door-workshop': 'auto',
  'door-breakroom': 'auto',
  'door-patio': 'auto',
  'door-personal': 'auto'
};
const NOOP_DOOR_RESET = () => undefined;
const NOOP_DOOR_OPEN_CHANGE = () => undefined;
const DEFAULT_PERSONAL_OFFICE: PersonalOfficePropsState = {
  moodId: 'warm-study',
  vinylIndex: null,
  lavaLampOn: true,
  floorLampOn: true,
  dndOn: false,
  cradleTrigger: 0,
  duckTrigger: 0,
  holdingBasketball: false,
  basketballThrowTrigger: 0,
  basketballResetTrigger: 0,
  hoopScore: 0,
  hoopStreak: 0,
  onHoopScore: () => undefined,
  activeAgentCount: 0,
  pomodoroLabel: '25:00',
  activeOsTabLabel: 'Command'
};

export interface RoomProps {
  boundWorkstations?: readonly BoundWorkstation[];
  atmosphere?: AtmosphereSample;
  weather?: WeatherMode;
  timeMode?: TimeMode;
  timeOfDay?: number;
  sweepClockSeconds?: boolean;
  agents?: readonly Agent[];
  tasks?: readonly Task[];
  desks?: readonly Desk[];
  systemMetrics?: SystemMetrics | null;
  socketManager?: SocketConnectionManager;
  projectorSlideIndex?: number;
  onCycleProjectorSlide?: () => void;
  caffeinated?: boolean;
  sugarRush?: boolean;
  lastVendingSnack?: VendingSnackItem | null;
  projectorPoweredOn?: boolean;
  cinemaDimmed?: boolean;
  cinemaCurrentVideo?: YoutubeVideoItem | null;
  cinemaSearchQuery?: string;
  cinemaSearchResults?: readonly YoutubeVideoItem[];
  cinemaSearchLoading?: boolean;
  onCinemaSearch?: (query: string) => void;
  onCinemaSelectVideo?: (video: YoutubeVideoItem) => void;
  onCinemaStopVideo?: () => void;
  onCinemaOpenRemote?: () => void;
  onCinemaToggleDimmer?: () => void;
  tvPoweredOn?: boolean;
  tvChannelIndex?: number;
  tvIsStatic?: boolean;
  tvCctvExpanded?: boolean;
  lofiStationLabel?: string;
  rgbLightsOn?: boolean;
  officeSpeakersEnabled?: boolean;
  targetedInteractableId?: string | null;
  doorManualModes?: Readonly<Record<RoomDoorId, RoomDoorManualMode>>;
  onResetDoorManualMode?: (doorId: RoomDoorId) => void;
  onDoorEffectiveOpenChange?: (doorId: RoomDoorId, open: boolean) => void;
  creaturePositions?: readonly Vec3[];
  personalOffice?: PersonalOfficePropsState;
}

export function Room({
  boundWorkstations,
  atmosphere = DEFAULT_ATMOSPHERE,
  weather = 'clear',
  timeMode = 'realtime',
  timeOfDay = 0.45,
  sweepClockSeconds = false,
  agents = [],
  tasks = [],
  desks = [],
  systemMetrics = null,
  socketManager,
  projectorSlideIndex = 0,
  onCycleProjectorSlide,
  caffeinated = false,
  sugarRush = false,
  lastVendingSnack = null,
  projectorPoweredOn = true,
  cinemaDimmed = false,
  cinemaCurrentVideo = null,
  cinemaSearchQuery = '',
  cinemaSearchResults,
  cinemaSearchLoading = false,
  onCinemaSearch,
  onCinemaSelectVideo,
  onCinemaStopVideo,
  onCinemaOpenRemote,
  onCinemaToggleDimmer,
  tvPoweredOn = true,
  tvChannelIndex,
  tvIsStatic,
  tvCctvExpanded,
  lofiStationLabel,
  rgbLightsOn = true,
  officeSpeakersEnabled = true,
  targetedInteractableId = null,
  doorManualModes = DEFAULT_DOOR_MANUAL_MODES,
  onResetDoorManualMode = NOOP_DOOR_RESET,
  onDoorEffectiveOpenChange = NOOP_DOOR_OPEN_CHANGE,
  creaturePositions = [],
  personalOffice = DEFAULT_PERSONAL_OFFICE
}: RoomProps): React.JSX.Element {
  const { depth: D } = ROOM;
  const lofiStreaming = tvChannelIndex === 2 && !tvIsStatic && tvPoweredOn;
  const effectiveBounds = useMemo(
    () => boundWorkstations ?? bindWorkstationsToBackend(WORKSTATIONS),
    [boundWorkstations]
  );
  const colliders = useMemo(() => buildMultiRoomColliders(ROOMS, DOORWAYS), []);

  return (
    <>
      {/* Static colliders: segmented floors, ceilings, walls, and doorway jambs across all rooms. */}
      <RigidBody type="fixed" colliders={false} name="room-shell">
        {colliders.map((c) => (
          <CuboidCollider
            key={c.id}
            args={c.halfExtents}
            position={c.position}
            collisionGroups={WORLD_GROUPS}
          />
        ))}
      </RigidBody>

      {/* Multi-room architectural shells and connecting doorway arches */}
      {ROOMS.map((room) => (
        <RoomShell key={room.id} room={room} />
      ))}
      {DOORWAYS.map((doorway) => (
        <DoorwayArch key={doorway.id} doorway={doorway} />
      ))}
      <RoomDoors
        doorManualModes={doorManualModes}
        onResetManualMode={onResetDoorManualMode}
        onEffectiveOpenChange={onDoorEffectiveOpenChange}
        creaturePositions={creaturePositions}
      />

      {/* Ceiling pendant lights across all rooms that glow at dusk/night */}
      <group
        name="world-ceiling-pendants"
        userData={{
          testId: 'world-ceiling-pendants',
          intensity: atmosphere.ceilingLightIntensity,
          active: atmosphere.ceilingLightIntensity > 0.01
        }}
      >
        {CEILING_PENDANTS.map((pendant) => (
          <CeilingPendantLight
            key={pendant.id}
            def={pendant}
            atmosphere={
              pendant.roomId === 'conference' && cinemaDimmed
                ? { ...atmosphere, ceilingLightIntensity: 0.04 }
                : atmosphere
            }
          />
        ))}
      </group>

      <Sky atmosphere={atmosphere} />
      <WeatherLayer weather={weather} atmosphere={atmosphere} />
      <TaskBoardModel
        tasks={tasks}
        agents={agents}
        atmosphere={atmosphere}
        targeted={targetedInteractableId === `task_board:${TASK_BOARD.id}`}
      />
      <Bookshelf />
      <RgbPerimeterLights enabled={rgbLightsOn} />
      <RgbWallSwitch
        enabled={rgbLightsOn}
        targeted={targetedInteractableId === RGB_LIGHT_SWITCH.id}
      />
      <OfficeCornerSpeakers enabled={officeSpeakersEnabled} streaming={lofiStreaming} />
      <OfficeSpeakerSwitch
        enabled={officeSpeakersEnabled}
        streaming={lofiStreaming}
        targeted={targetedInteractableId === OFFICE_SPEAKER_SWITCH.id}
      />
      <WallClock
        position={[-2, 2.45, -D / 2 + 0.04]}
        timeOfDay={timeOfDay}
        sweepSecondsWhenFixed={sweepClockSeconds}
      />
      <BlobShadow position={[BOOKSHELF.position[0], 0, BOOKSHELF.position[2]]} scale={[0.6, 1.2]} />

      {/* Creature Workshop & Trophy Gallery, Conference Room table + projector, & Breakroom props */}
      <WorkshopRoomProps agents={agents} tasks={tasks} desks={desks} />
      <ConferenceRoomProps
        slideIndex={projectorSlideIndex}
        agents={agents}
        tasks={tasks}
        metrics={systemMetrics}
        onCycleSlide={onCycleProjectorSlide}
        projectorPoweredOn={projectorPoweredOn}
        cinemaDimmed={cinemaDimmed}
        currentVideo={cinemaCurrentVideo}
        searchQuery={cinemaSearchQuery}
        searchResults={cinemaSearchResults}
        searchLoading={cinemaSearchLoading}
        onSearch={onCinemaSearch}
        onSelectVideo={onCinemaSelectVideo}
        onStopVideo={onCinemaStopVideo}
        onOpenRemote={onCinemaOpenRemote}
        onToggleDimmer={onCinemaToggleDimmer}
      />
      <BreakroomProps
        caffeinated={caffeinated}
        sugarRush={sugarRush}
        lastVendingSnack={lastVendingSnack}
        tvPoweredOn={tvPoweredOn}
        tvChannelIndex={tvChannelIndex}
        tvIsStatic={tvIsStatic}
        agents={agents}
        tasks={tasks}
        systemMetrics={systemMetrics}
        weather={weather}
        tvCctvExpanded={tvCctvExpanded}
        lofiStationLabel={lofiStationLabel}
      />
      <PatioProps weather={weather} atmosphere={atmosphere} />
      <PersonalOfficeProps {...personalOffice} />

      {effectiveBounds.map((bound) => (
        <React.Fragment key={bound.ws.deskId}>
          <BlobShadow position={bound.ws.position} scale={[1.1, 0.8]} />
          <WorkstationModel
            ws={bound.ws}
            bound={bound}
            socketManager={socketManager}
            timeMode={timeMode}
            timeOfDay={timeOfDay}
          />
        </React.Fragment>
      ))}
      {PLANTERS.map((p) => (
        <React.Fragment key={p.id}>
          <BlobShadow position={p.position} scale={[p.radius * 1.5, p.radius * 1.5]} />
          <Plant def={p} />
        </React.Fragment>
      ))}

      {/* Dynamic time-of-day lighting: ambient, hemisphere, and directional sun/moon with soft shadows */}
      <ambientLight intensity={atmosphere.ambientIntensity} color={atmosphere.ambientColor} />
      <hemisphereLight
        args={[
          atmosphere.hemisphereSkyColor,
          atmosphere.hemisphereGroundColor,
          atmosphere.hemisphereIntensity
        ]}
      />
      <directionalLight
        name="world-sun-light"
        castShadow
        position={atmosphere.sunPosition}
        intensity={atmosphere.sunIntensity}
        color={atmosphere.sunColor}
        shadow-radius={4}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-20}
        shadow-camera-right={20}
        shadow-camera-top={20}
        shadow-camera-bottom={-20}
        shadow-bias={-0.0005}
      />
    </>
  );
}
