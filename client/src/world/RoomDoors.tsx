import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody, interactionGroups } from '@react-three/rapier';
import * as THREE from 'three';
import { DOORWAYS, LAYER, type DoorwayDef, type Vec3 } from './worldConfig.js';
import { SoftBoxGeometry, ToonMaterial } from './toon/toonStyle.js';
import { soundEngine } from '../audio/soundEngine.js';

const WORLD_GROUPS = interactionGroups(LAYER.WORLD, [LAYER.PLAYER]);

export type RoomDoorId =
  | 'door-conference'
  | 'door-workshop'
  | 'door-breakroom'
  | 'door-patio'
  | 'door-personal';
export type RoomDoorManualMode = 'auto' | 'open' | 'closed';
export type RoomDoorTheme = 'conference' | 'workshop' | 'breakroom' | 'patio' | 'personal';

export const INTERACTIVE_ROOM_DOOR_IDS: readonly RoomDoorId[] = [
  'door-conference',
  'door-workshop',
  'door-breakroom',
  'door-patio',
  'door-personal'
];

export const ROOM_DOOR_LABELS: Readonly<Record<RoomDoorId, string>> = {
  'door-conference': 'Conference Room Door',
  'door-workshop': 'Creature Workshop Door',
  'door-breakroom': 'Breakroom Door',
  'door-patio': 'Patio Glass Door',
  'door-personal': 'Personal Office Door'
};

export const ROOM_DOOR_THEMES: Readonly<Record<RoomDoorId, RoomDoorTheme>> = {
  'door-conference': 'conference',
  'door-workshop': 'workshop',
  'door-breakroom': 'breakroom',
  'door-patio': 'patio',
  'door-personal': 'personal'
};

/** Distance (m, XZ) at which approaching player/creatures auto-open a door. */
export const DOOR_PROXIMITY_OPEN_RADIUS = 2.4;
/** Distance (m, XZ) past which a manually closed door resets back to automatic mode. */
export const DOOR_MANUAL_RESET_RADIUS = 3.2;

export function isInteractiveRoomDoorId(id: string): id is RoomDoorId {
  return (INTERACTIVE_ROOM_DOOR_IDS as readonly string[]).includes(id);
}

/** Computes the exact corridor center of a doorway (matching DoorwayArch in Room.tsx). */
export function getDoorwayCorridorCenter(doorway: DoorwayDef): Vec3 {
  const [dx, , dz] = doorway.position;
  const isEastWest = doorway.rotationDeg === 90 || doorway.rotationDeg === 270;
  const offsetX = isEastWest ? (dx < 0 ? -0.5 : 0.5) : 0;
  const offsetZ = !isEastWest ? (dz < 0 ? -0.5 : 0.5) : 0;
  return [dx + offsetX, 0, dz + offsetZ];
}

/** Resolves whether a door should be open given its manual override and proximity state. */
export function resolveDoorEffectiveOpen(
  manualMode: RoomDoorManualMode,
  proximityActive: boolean
): boolean {
  if (manualMode === 'open') return true;
  if (manualMode === 'closed') return false;
  return proximityActive;
}

/** Computes the next manual mode when the player presses [E] on a door. */
export function toggleDoorManualMode(currentlyOpen: boolean): RoomDoorManualMode {
  return currentlyOpen ? 'closed' : 'open';
}

/** Checks if any position in `actors` is within `radius` (XZ) of `center`. */
export function isAnyActorNearDoor(
  center: Vec3,
  actors: readonly Vec3[],
  radius: number
): boolean {
  const r2 = radius * radius;
  for (const pos of actors) {
    const dx = pos[0] - center[0];
    const dz = pos[2] - center[2];
    if (dx * dx + dz * dz <= r2) return true;
  }
  return false;
}

interface DoorLeafGeometryProps {
  width: number;
  height: number;
  side: 'left' | 'right';
}

/** Frosted-glass executive office door leaf (Conference Room). */
function ConferenceDoorLeaf({ width, height, side }: DoorLeafGeometryProps): React.JSX.Element {
  const t = 0.055;
  const frameColor = '#334155';
  const stileW = 0.08;
  const topRailH = 0.1;
  const bottomRailH = 0.18;
  const glassW = Math.max(0.2, width - stileW * 2);
  const glassH = Math.max(0.4, height - topRailH - bottomRailH);
  const glassCenterY = bottomRailH + glassH / 2;
  const handleX = side === 'left' ? width / 2 - 0.11 : -width / 2 + 0.11;

  return (
    <group>
      {/* Left & right vertical aluminum stiles */}
      <mesh position={[-width / 2 + stileW / 2, height / 2, 0]} castShadow receiveShadow>
        <SoftBoxGeometry args={[stileW, height, t]} />
        <ToonMaterial color={frameColor} />
      </mesh>
      <mesh position={[width / 2 - stileW / 2, height / 2, 0]} castShadow receiveShadow>
        <SoftBoxGeometry args={[stileW, height, t]} />
        <ToonMaterial color={frameColor} />
      </mesh>
      {/* Top & bottom rails */}
      <mesh position={[0, height - topRailH / 2, 0]} castShadow receiveShadow>
        <SoftBoxGeometry args={[glassW, topRailH, t]} />
        <ToonMaterial color={frameColor} />
      </mesh>
      <mesh position={[0, bottomRailH / 2, 0]} castShadow receiveShadow>
        <SoftBoxGeometry args={[glassW, bottomRailH, t]} />
        <ToonMaterial color={frameColor} />
      </mesh>
      {/* Frosted glass pane */}
      <mesh position={[0, glassCenterY, 0]}>
        <boxGeometry args={[glassW, glassH, 0.018]} />
        <meshBasicMaterial color="#e2e8f0" transparent opacity={0.56} depthWrite={false} />
      </mesh>
      {/* Horizontal frosted privacy band */}
      <mesh position={[0, height * 0.52, 0]}>
        <boxGeometry args={[glassW - 0.02, 0.42, 0.024]} />
        <meshBasicMaterial color="#f8fafc" transparent opacity={0.78} depthWrite={false} />
      </mesh>
      {/* Brushed steel vertical pull handles (both faces) */}
      <mesh position={[handleX, 1.12, t / 2 + 0.028]}>
        <cylinderGeometry args={[0.014, 0.014, 0.46, 10]} />
        <ToonMaterial color="#cbd5e1" outline={false} />
      </mesh>
      <mesh position={[handleX, 1.12, -t / 2 - 0.028]}>
        <cylinderGeometry args={[0.014, 0.014, 0.46, 10]} />
        <ToonMaterial color="#cbd5e1" outline={false} />
      </mesh>
    </group>
  );
}

/** Warm wood-and-window cafe door leaf (Breakroom & Cafe). */
function BreakroomDoorLeaf({ width, height, side }: DoorLeafGeometryProps): React.JSX.Element {
  const t = 0.06;
  const woodColor = '#c4824d';
  const panelColor = '#9c6644';
  const brassColor = '#d4a038';
  const stileW = 0.1;
  const midRailY = 1.08;
  const midRailH = 0.12;
  const topRailH = 0.14;
  const winW = Math.max(0.2, width - stileW * 2);
  const winH = Math.max(0.3, height - topRailH - (midRailY + midRailH / 2));
  const winCenterY = midRailY + midRailH / 2 + winH / 2;
  const handleX = side === 'left' ? width / 2 - 0.12 : -width / 2 + 0.12;

  return (
    <group>
      {/* Lower solid wood section */}
      <mesh position={[0, midRailY / 2, 0]} castShadow receiveShadow>
        <SoftBoxGeometry args={[width, midRailY, t]} />
        <ToonMaterial color={woodColor} />
      </mesh>
      {/* Recessed decorative lower wood panel */}
      <mesh position={[0, midRailY * 0.52, t / 2 + 0.004]}>
        <boxGeometry args={[width - 0.22, midRailY * 0.62, 0.01]} />
        <ToonMaterial color={panelColor} outline={false} />
      </mesh>
      <mesh position={[0, midRailY * 0.52, -t / 2 - 0.004]}>
        <boxGeometry args={[width - 0.22, midRailY * 0.62, 0.01]} />
        <ToonMaterial color={panelColor} outline={false} />
      </mesh>
      {/* Brass kickplate at bottom */}
      <mesh position={[0, 0.09, 0]}>
        <boxGeometry args={[width - 0.04, 0.14, t + 0.008]} />
        <ToonMaterial color={brassColor} outline={false} />
      </mesh>
      {/* Upper window frame stiles & top/mid rails */}
      <mesh position={[-width / 2 + stileW / 2, winCenterY, 0]} castShadow>
        <SoftBoxGeometry args={[stileW, winH + midRailH, t]} />
        <ToonMaterial color={woodColor} />
      </mesh>
      <mesh position={[width / 2 - stileW / 2, winCenterY, 0]} castShadow>
        <SoftBoxGeometry args={[stileW, winH + midRailH, t]} />
        <ToonMaterial color={woodColor} />
      </mesh>
      <mesh position={[0, midRailY, 0]} castShadow>
        <SoftBoxGeometry args={[width, midRailH, t]} />
        <ToonMaterial color={woodColor} />
      </mesh>
      <mesh position={[0, height - topRailH / 2, 0]} castShadow>
        <SoftBoxGeometry args={[width, topRailH, t]} />
        <ToonMaterial color={woodColor} />
      </mesh>
      {/* Warm cafe glass window + muntin crossbars */}
      <mesh position={[0, winCenterY, 0]}>
        <boxGeometry args={[winW, winH, 0.016]} />
        <meshBasicMaterial color="#fffbeb" transparent opacity={0.36} depthWrite={false} />
      </mesh>
      <mesh position={[0, winCenterY, 0]}>
        <boxGeometry args={[0.025, winH, 0.026]} />
        <ToonMaterial color={panelColor} outline={false} />
      </mesh>
      <mesh position={[0, winCenterY, 0]}>
        <boxGeometry args={[winW, 0.025, 0.026]} />
        <ToonMaterial color={panelColor} outline={false} />
      </mesh>
      {/* Warm brass knob/bar handles (both sides) */}
      <mesh position={[handleX, 1.04, t / 2 + 0.032]}>
        <sphereGeometry args={[0.034, 12, 12]} />
        <ToonMaterial color={brassColor} outline={false} />
      </mesh>
      <mesh position={[handleX, 1.04, -t / 2 - 0.032]}>
        <sphereGeometry args={[0.034, 12, 12]} />
        <ToonMaterial color={brassColor} outline={false} />
      </mesh>
    </group>
  );
}

/** Clear sliding glass patio door panel (Outdoor Patio). */
function PatioSlidingLeaf({ width, height, side }: DoorLeafGeometryProps): React.JSX.Element {
  const t = 0.05;
  const frameColor = '#3b2f2f';
  const stileW = 0.075;
  const railH = 0.095;
  const glassW = Math.max(0.2, width - stileW * 2);
  const glassH = Math.max(0.4, height - railH * 2);
  const handleX = side === 'left' ? width / 2 - 0.11 : -width / 2 + 0.11;

  return (
    <group>
      <mesh position={[-width / 2 + stileW / 2, height / 2, 0]} castShadow receiveShadow>
        <SoftBoxGeometry args={[stileW, height, t]} />
        <ToonMaterial color={frameColor} />
      </mesh>
      <mesh position={[width / 2 - stileW / 2, height / 2, 0]} castShadow receiveShadow>
        <SoftBoxGeometry args={[stileW, height, t]} />
        <ToonMaterial color={frameColor} />
      </mesh>
      <mesh position={[0, height - railH / 2, 0]} castShadow>
        <SoftBoxGeometry args={[glassW, railH, t]} />
        <ToonMaterial color={frameColor} />
      </mesh>
      <mesh position={[0, railH / 2, 0]} castShadow>
        <SoftBoxGeometry args={[glassW, railH, t]} />
        <ToonMaterial color={frameColor} />
      </mesh>
      {/* Clear sky-tinted patio glass */}
      <mesh position={[0, height / 2, 0]}>
        <boxGeometry args={[glassW, glassH, 0.016]} />
        <meshBasicMaterial color="#bae6fd" transparent opacity={0.28} depthWrite={false} />
      </mesh>
      {/* Vertical matte-charcoal pull handle */}
      <mesh position={[handleX, 1.15, t / 2 + 0.025]}>
        <boxGeometry args={[0.026, 0.42, 0.03]} />
        <ToonMaterial color="#1e293b" outline={false} />
      </mesh>
      <mesh position={[handleX, 1.15, -t / 2 - 0.025]}>
        <boxGeometry args={[0.026, 0.42, 0.03]} />
        <ToonMaterial color="#1e293b" outline={false} />
      </mesh>
    </group>
  );
}

/** Warm honey-oak studio workshop door leaf with gridded craft glass window. */
function WorkshopDoorLeaf({ width, height, side }: DoorLeafGeometryProps): React.JSX.Element {
  const t = 0.058;
  const oakColor = '#c58b52';
  const trimColor = '#8f5b2d';
  const brassColor = '#f4b942';
  const stileW = 0.095;
  const midRailY = 1.12;
  const topRailH = 0.13;
  const winW = Math.max(0.2, width - stileW * 2);
  const winH = Math.max(0.3, height - topRailH - midRailY - 0.05);
  const winCenterY = midRailY + 0.05 + winH / 2;
  const handleX = side === 'left' ? width / 2 - 0.11 : -width / 2 + 0.11;

  return (
    <group>
      {/* Lower solid oak craft panel */}
      <mesh position={[0, midRailY / 2, 0]} castShadow receiveShadow>
        <SoftBoxGeometry args={[width, midRailY, t]} />
        <ToonMaterial color={oakColor} />
      </mesh>
      <mesh position={[0, midRailY / 2, 0]}>
        <boxGeometry args={[width - 0.2, midRailY - 0.22, t + 0.01]} />
        <ToonMaterial color={trimColor} outline={false} />
      </mesh>
      {/* Upper stiles & top rail */}
      <mesh position={[-width / 2 + stileW / 2, midRailY + (height - midRailY) / 2, 0]} castShadow>
        <SoftBoxGeometry args={[stileW, height - midRailY, t]} />
        <ToonMaterial color={oakColor} />
      </mesh>
      <mesh position={[width / 2 - stileW / 2, midRailY + (height - midRailY) / 2, 0]} castShadow>
        <SoftBoxGeometry args={[stileW, height - midRailY, t]} />
        <ToonMaterial color={oakColor} />
      </mesh>
      <mesh position={[0, height - topRailH / 2, 0]} castShadow>
        <SoftBoxGeometry args={[winW, topRailH, t]} />
        <ToonMaterial color={oakColor} />
      </mesh>
      {/* Warm sunlit craft glass pane + horizontal mullion */}
      <mesh position={[0, winCenterY, 0]}>
        <boxGeometry args={[winW, winH, 0.016]} />
        <meshBasicMaterial color="#fef3c7" transparent opacity={0.35} depthWrite={false} />
      </mesh>
      <mesh position={[0, winCenterY, 0]}>
        <boxGeometry args={[winW, 0.032, t * 0.72]} />
        <ToonMaterial color={trimColor} outline={false} />
      </mesh>
      {/* Brass workshop pull handles on both sides */}
      <mesh position={[handleX, 1.08, t / 2 + 0.025]}>
        <boxGeometry args={[0.028, 0.26, 0.028]} />
        <ToonMaterial color={brassColor} outline={false} />
      </mesh>
      <mesh position={[handleX, 1.08, -t / 2 - 0.025]}>
        <boxGeometry args={[0.028, 0.26, 0.028]} />
        <ToonMaterial color={brassColor} outline={false} />
      </mesh>
    </group>
  );
}

/** Executive dark-walnut & smoked-glass door leaf (Personal Office). */
function PersonalDoorLeaf({ width, height, side }: DoorLeafGeometryProps): React.JSX.Element {
  const t = 0.06;
  const walnutColor = '#4a3123';
  const trimColor = '#2b1d15';
  const brassColor = '#d4a64a';
  const stileW = 0.1;
  const midRailY = 1.25;
  const topRailH = 0.14;
  const winW = Math.max(0.2, width - stileW * 2);
  const winH = Math.max(0.3, height - topRailH - midRailY - 0.06);
  const winCenterY = midRailY + 0.06 + winH / 2;
  const handleX = side === 'left' ? width / 2 - 0.12 : -width / 2 + 0.12;

  return (
    <group>
      {/* Lower solid walnut panel */}
      <mesh position={[0, midRailY / 2, 0]} castShadow receiveShadow>
        <SoftBoxGeometry args={[width, midRailY, t]} />
        <ToonMaterial color={walnutColor} />
      </mesh>
      {/* Recessed dark trim inset */}
      <mesh position={[0, midRailY / 2, 0]}>
        <boxGeometry args={[width - 0.22, midRailY - 0.24, t + 0.012]} />
        <ToonMaterial color={trimColor} outline={false} />
      </mesh>
      {/* Upper stiles & top rail */}
      <mesh position={[-width / 2 + stileW / 2, midRailY + (height - midRailY) / 2, 0]} castShadow>
        <SoftBoxGeometry args={[stileW, height - midRailY, t]} />
        <ToonMaterial color={walnutColor} />
      </mesh>
      <mesh position={[width / 2 - stileW / 2, midRailY + (height - midRailY) / 2, 0]} castShadow>
        <SoftBoxGeometry args={[stileW, height - midRailY, t]} />
        <ToonMaterial color={walnutColor} />
      </mesh>
      <mesh position={[0, height - topRailH / 2, 0]} castShadow>
        <SoftBoxGeometry args={[winW, topRailH, t]} />
        <ToonMaterial color={walnutColor} />
      </mesh>
      {/* Smoked privacy glass pane */}
      <mesh position={[0, winCenterY, 0]}>
        <boxGeometry args={[winW, winH, 0.016]} />
        <meshBasicMaterial color="#1e1b2e" transparent opacity={0.45} depthWrite={false} />
      </mesh>
      {/* Brushed brass pull handles */}
      <mesh position={[handleX, 1.06, t / 2 + 0.028]}>
        <cylinderGeometry args={[0.014, 0.014, 0.34, 10]} />
        <ToonMaterial color={brassColor} outline={false} />
      </mesh>
      <mesh position={[handleX, 1.06, -t / 2 - 0.028]}>
        <cylinderGeometry args={[0.014, 0.014, 0.34, 10]} />
        <ToonMaterial color={brassColor} outline={false} />
      </mesh>
    </group>
  );
}

interface SingleRoomDoorProps {
  doorway: DoorwayDef;
  doorId: RoomDoorId;
  manualMode: RoomDoorManualMode;
  onResetManualMode: (doorId: RoomDoorId) => void;
  onEffectiveOpenChange: (doorId: RoomDoorId, open: boolean) => void;
  creaturePositions: readonly Vec3[];
}

function SingleRoomDoor({
  doorway,
  doorId,
  manualMode,
  onResetManualMode,
  onEffectiveOpenChange,
  creaturePositions
}: SingleRoomDoorProps): React.JSX.Element {
  const center = useMemo(() => getDoorwayCorridorCenter(doorway), [doorway]);
  const rotY = (doorway.rotationDeg * Math.PI) / 180;
  const theme = ROOM_DOOR_THEMES[doorId];
  const isSliding = theme === 'patio';

  const leftLeafRef = useRef<THREE.Group>(null);
  const rightLeafRef = useRef<THREE.Group>(null);
  const progressRef = useRef(0);
  const [proximityOpen, setProximityOpen] = useState(false);
  const proximityRef = useRef(false);
  const lastEffectiveOpenRef = useRef(false);

  const effectiveOpen = resolveDoorEffectiveOpen(manualMode, proximityOpen);

  useEffect(() => {
    if (lastEffectiveOpenRef.current !== effectiveOpen) {
      lastEffectiveOpenRef.current = effectiveOpen;
      onEffectiveOpenChange(doorId, effectiveOpen);
      if (manualMode === 'auto') {
        soundEngine.play('hover');
      }
    }
  }, [doorId, effectiveOpen, manualMode, onEffectiveOpenChange]);

  useFrame(({ camera }, dt) => {
    const camPos: Vec3 = [camera.position.x, camera.position.y, camera.position.z];
    const nearPlayer = isAnyActorNearDoor(center, [camPos], DOOR_PROXIMITY_OPEN_RADIUS);
    const nearCreature = isAnyActorNearDoor(center, creaturePositions, DOOR_PROXIMITY_OPEN_RADIUS);
    const nextProximity = nearPlayer || nearCreature;

    if (nextProximity !== proximityRef.current) {
      proximityRef.current = nextProximity;
      setProximityOpen(nextProximity);
    }

    // If manually closed, automatically return to auto mode once the player steps away.
    if (manualMode === 'closed') {
      const stillCloseToPlayer = isAnyActorNearDoor(center, [camPos], DOOR_MANUAL_RESET_RADIUS);
      if (!stillCloseToPlayer) {
        onResetManualMode(doorId);
      }
    }

    const target = resolveDoorEffectiveOpen(manualMode, proximityRef.current) ? 1 : 0;
    progressRef.current += (target - progressRef.current) * Math.min(1, dt * 8);

    if (isSliding) {
      const slideDist = (doorway.width * 0.44) * progressRef.current;
      if (leftLeafRef.current) {
        leftLeafRef.current.position.x = -doorway.width / 4 - slideDist;
      }
      if (rightLeafRef.current) {
        rightLeafRef.current.position.x = doorway.width / 4 + slideDist;
      }
    } else {
      const swingAngle = 1.48 * progressRef.current;
      if (leftLeafRef.current) {
        leftLeafRef.current.rotation.y = swingAngle;
      }
      if (rightLeafRef.current) {
        rightLeafRef.current.rotation.y = -swingAngle;
      }
    }
  });

  const leafWidth = doorway.width / 2 - 0.03;
  const leafHeight = doorway.height - 0.04;

  return (
    <group
      position={center}
      rotation={[0, rotY, 0]}
      name={`world-room-door-${doorId}`}
      userData={{
        testId: `world-room-door-${doorId}`,
        doorId,
        theme,
        isOpen: effectiveOpen
      }}
    >
      {/* Solid physics collider while door is closed */}
      {!effectiveOpen && (
        <RigidBody type="fixed" colliders={false} name={`room-door-collider-${doorId}`}>
          <CuboidCollider
            args={[doorway.width / 2, doorway.height / 2, 0.07]}
            position={[0, doorway.height / 2, 0]}
            collisionGroups={WORLD_GROUPS}
          />
        </RigidBody>
      )}

      {isSliding ? (
        <>
          {/* Top & bottom aluminum sliding tracks */}
          <mesh position={[0, doorway.height - 0.025, 0]}>
            <boxGeometry args={[doorway.width + 0.04, 0.05, 0.14]} />
            <ToonMaterial color="#475569" outline={false} />
          </mesh>
          <mesh position={[0, 0.015, 0]}>
            <boxGeometry args={[doorway.width + 0.04, 0.03, 0.14]} />
            <ToonMaterial color="#475569" outline={false} />
          </mesh>
          <group ref={leftLeafRef} position={[-doorway.width / 4, 0.02, 0.02]}>
            <PatioSlidingLeaf width={leafWidth + 0.02} height={leafHeight - 0.02} side="left" />
          </group>
          <group ref={rightLeafRef} position={[doorway.width / 4, 0.02, -0.02]}>
            <PatioSlidingLeaf width={leafWidth + 0.02} height={leafHeight - 0.02} side="right" />
          </group>
        </>
      ) : (
        <>
          {/* Left hinged leaf (pivots around left jamb) */}
          <group ref={leftLeafRef} position={[-doorway.width / 2 + 0.03, 0, 0]}>
            <group position={[leafWidth / 2, 0, 0]}>
              {theme === 'conference' ? (
                <ConferenceDoorLeaf width={leafWidth} height={leafHeight} side="left" />
              ) : theme === 'workshop' ? (
                <WorkshopDoorLeaf width={leafWidth} height={leafHeight} side="left" />
              ) : theme === 'personal' ? (
                <PersonalDoorLeaf width={leafWidth} height={leafHeight} side="left" />
              ) : (
                <BreakroomDoorLeaf width={leafWidth} height={leafHeight} side="left" />
              )}
            </group>
          </group>
          {/* Right hinged leaf (pivots around right jamb) */}
          <group ref={rightLeafRef} position={[doorway.width / 2 - 0.03, 0, 0]}>
            <group position={[-leafWidth / 2, 0, 0]}>
              {theme === 'conference' ? (
                <ConferenceDoorLeaf width={leafWidth} height={leafHeight} side="right" />
              ) : theme === 'workshop' ? (
                <WorkshopDoorLeaf width={leafWidth} height={leafHeight} side="right" />
              ) : theme === 'personal' ? (
                <PersonalDoorLeaf width={leafWidth} height={leafHeight} side="right" />
              ) : (
                <BreakroomDoorLeaf width={leafWidth} height={leafHeight} side="right" />
              )}
            </group>
          </group>
        </>
      )}
    </group>
  );
}

export interface RoomDoorsProps {
  doorManualModes: Readonly<Record<RoomDoorId, RoomDoorManualMode>>;
  onResetManualMode: (doorId: RoomDoorId) => void;
  onEffectiveOpenChange: (doorId: RoomDoorId, open: boolean) => void;
  creaturePositions?: readonly Vec3[];
}

/**
 * Renders room-themed interactive doors for Conference Room, Creature Workshop,
 * Breakroom & Cafe, Personal Office, and Outdoor Patio.
 */
export function RoomDoors({
  doorManualModes,
  onResetManualMode,
  onEffectiveOpenChange,
  creaturePositions = []
}: RoomDoorsProps): React.JSX.Element {
  const roomDoorways = useMemo(
    () =>
      DOORWAYS.filter((d): d is DoorwayDef & { id: RoomDoorId } =>
        isInteractiveRoomDoorId(d.id)
      ),
    []
  );

  return (
    <group name="world-room-doors">
      {roomDoorways.map((doorway) => (
        <SingleRoomDoor
          key={doorway.id}
          doorway={doorway}
          doorId={doorway.id}
          manualMode={doorManualModes[doorway.id]}
          onResetManualMode={onResetManualMode}
          onEffectiveOpenChange={onEffectiveOpenChange}
          creaturePositions={creaturePositions}
        />
      ))}
    </group>
  );
}
