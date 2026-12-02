import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ObjectLabel } from './ObjectLabel.js';
import { SoftBoxGeometry, ToonMaterial } from './toon/toonStyle.js';
import { RGB_LIGHT_SWITCH, ROOMS, type RoomDef, type Vec3 } from './worldConfig.js';

interface StripSegmentSpec {
  id: string;
  position: Vec3;
  size: Vec3;
  haloSize: Vec3;
  channelPosition: Vec3;
  channelSize: Vec3;
  phase: number;
}

interface CornerLightSpec {
  id: string;
  position: Vec3;
  phase: number;
}

const OFF_STRIP_COLOR = new THREE.Color('#2b303a');
const OFF_EMISSIVE_COLOR = new THREE.Color('#000000');
const RAINBOW_CYCLE_SPEED = 0.14;
const STRIP_THICKNESS = 0.042;
const WALL_INSET = 0.04;
const CEILING_DROP = 0.08;
const POINT_LIGHT_INSET = 0.85;
const POINT_LIGHT_DROP = 0.25;

/** Builds top-wall/ceiling perimeter LED strips and corner point lights for all indoor rooms. */
export function buildIndoorRgbLayout(rooms: readonly RoomDef[] = ROOMS): {
  strips: StripSegmentSpec[];
  lights: CornerLightSpec[];
} {
  const strips: StripSegmentSpec[] = [];
  const lights: CornerLightSpec[] = [];

  const indoorRooms = rooms.filter((room) => room.id !== 'patio');
  indoorRooms.forEach((room, roomIdx) => {
    const [cx, , cz] = room.center;
    const [W, D, H] = room.size;
    const y = H - CEILING_DROP;
    const halfW = W / 2 - WALL_INSET;
    const halfD = D / 2 - WALL_INSET;
    const lenX = Math.max(0.5, W - WALL_INSET * 2);
    const lenZ = Math.max(0.5, D - WALL_INSET * 2);
    const roomPhase = roomIdx * 0.15;

    strips.push(
      {
        id: `${room.id}-north`,
        position: [cx, y, cz - halfD],
        size: [lenX, STRIP_THICKNESS, STRIP_THICKNESS],
        haloSize: [lenX, STRIP_THICKNESS * 2.8, STRIP_THICKNESS * 2.8],
        channelPosition: [cx, y + 0.025, cz - halfD],
        channelSize: [lenX, 0.024, STRIP_THICKNESS + 0.016],
        phase: (roomPhase + 0.0) % 1
      },
      {
        id: `${room.id}-east`,
        position: [cx + halfW, y, cz],
        size: [STRIP_THICKNESS, STRIP_THICKNESS, lenZ],
        haloSize: [STRIP_THICKNESS * 2.8, STRIP_THICKNESS * 2.8, lenZ],
        channelPosition: [cx + halfW, y + 0.025, cz],
        channelSize: [STRIP_THICKNESS + 0.016, 0.024, lenZ],
        phase: (roomPhase + 0.25) % 1
      },
      {
        id: `${room.id}-south`,
        position: [cx, y, cz + halfD],
        size: [lenX, STRIP_THICKNESS, STRIP_THICKNESS],
        haloSize: [lenX, STRIP_THICKNESS * 2.8, STRIP_THICKNESS * 2.8],
        channelPosition: [cx, y + 0.025, cz + halfD],
        channelSize: [lenX, 0.024, STRIP_THICKNESS + 0.016],
        phase: (roomPhase + 0.5) % 1
      },
      {
        id: `${room.id}-west`,
        position: [cx - halfW, y, cz],
        size: [STRIP_THICKNESS, STRIP_THICKNESS, lenZ],
        haloSize: [STRIP_THICKNESS * 2.8, STRIP_THICKNESS * 2.8, lenZ],
        channelPosition: [cx - halfW, y + 0.025, cz],
        channelSize: [STRIP_THICKNESS + 0.016, 0.024, lenZ],
        phase: (roomPhase + 0.75) % 1
      }
    );

    const ly = H - POINT_LIGHT_DROP;
    const lx = Math.max(0.5, W / 2 - POINT_LIGHT_INSET);
    const lz = Math.max(0.5, D / 2 - POINT_LIGHT_INSET);

    lights.push(
      { id: `${room.id}-nw`, position: [cx - lx, ly, cz - lz], phase: (roomPhase + 0.875) % 1 },
      { id: `${room.id}-ne`, position: [cx + lx, ly, cz - lz], phase: (roomPhase + 0.125) % 1 },
      { id: `${room.id}-se`, position: [cx + lx, ly, cz + lz], phase: (roomPhase + 0.375) % 1 },
      { id: `${room.id}-sw`, position: [cx - lx, ly, cz + lz], phase: (roomPhase + 0.625) % 1 }
    );
  });

  return { strips, lights };
}

/**
 * Ceiling/top-wall perimeter RGB LED strips with additive glow halos and real colored
 * point lights across all indoor rooms, smoothly cycling through a rainbow wave.
 */
export function RgbPerimeterLights({ enabled }: { enabled: boolean }): React.JSX.Element {
  const { strips, lights } = useMemo(() => buildIndoorRgbLayout(ROOMS), []);
  const coreMatRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const haloMatRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([]);
  const pointLightRefs = useRef<Array<THREE.PointLight | null>>([]);
  const hueRef = useRef(0);
  const scratchColor = useMemo(() => new THREE.Color(), []);

  useFrame((_, delta) => {
    if (enabled) {
      hueRef.current = (hueRef.current + Math.min(delta, 0.1) * RAINBOW_CYCLE_SPEED) % 1;
    }

    for (let i = 0; i < strips.length; i++) {
      const spec = strips[i]!;
      const coreMat = coreMatRefs.current[i];
      const haloMat = haloMatRefs.current[i];

      if (enabled) {
        scratchColor.setHSL((hueRef.current + spec.phase) % 1, 0.95, 0.56);
        if (coreMat) {
          coreMat.color.copy(scratchColor);
          coreMat.emissive.copy(scratchColor);
          coreMat.emissiveIntensity = 2.4;
        }
        if (haloMat) {
          haloMat.color.copy(scratchColor);
          haloMat.visible = true;
        }
      } else {
        if (coreMat) {
          coreMat.color.copy(OFF_STRIP_COLOR);
          coreMat.emissive.copy(OFF_EMISSIVE_COLOR);
          coreMat.emissiveIntensity = 0;
        }
        if (haloMat) {
          haloMat.visible = false;
        }
      }
    }

    for (let i = 0; i < lights.length; i++) {
      const spec = lights[i]!;
      const light = pointLightRefs.current[i];
      if (!light) continue;
      if (enabled) {
        scratchColor.setHSL((hueRef.current + spec.phase) % 1, 0.95, 0.58);
        light.color.copy(scratchColor);
        light.intensity = 2.2;
      } else {
        light.intensity = 0;
      }
    }
  });

  return (
    <group
      name="world-rgb-perimeter-lights"
      userData={{
        testId: 'world-rgb-perimeter-lights',
        enabled,
        stripCount: strips.length,
        lightCount: lights.length
      }}
    >
      {strips.map((spec, idx) => (
        <group key={spec.id} name={`world-rgb-strip-${spec.id}`}>
          {/* Dark mounting channel */}
          <mesh position={spec.channelPosition}>
            <boxGeometry args={spec.channelSize} />
            <meshStandardMaterial color="#1e293b" roughness={0.6} metalness={0.3} />
          </mesh>

          {/* Emissive LED core */}
          <mesh position={spec.position}>
            <boxGeometry args={spec.size} />
            <meshStandardMaterial
              ref={(mat) => {
                coreMatRefs.current[idx] = mat;
              }}
              color={enabled ? '#00f5d4' : '#2b303a'}
              emissive={enabled ? '#00f5d4' : '#000000'}
              emissiveIntensity={enabled ? 2.4 : 0}
              roughness={0.2}
              metalness={0.1}
              toneMapped={false}
            />
          </mesh>

          {/* Additive volumetric glow aura */}
          <mesh position={spec.position} renderOrder={4}>
            <boxGeometry args={spec.haloSize} />
            <meshBasicMaterial
              ref={(mat) => {
                haloMatRefs.current[idx] = mat;
              }}
              color="#00f5d4"
              transparent
              opacity={0.3}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
              visible={enabled}
            />
          </mesh>
        </group>
      ))}

      {lights.map((spec, idx) => (
        <pointLight
          key={spec.id}
          ref={(light) => {
            pointLightRefs.current[idx] = light;
          }}
          position={spec.position}
          color="#00f5d4"
          intensity={enabled ? 2.2 : 0}
          distance={7.5}
          decay={1.8}
          castShadow={false}
        />
      ))}
    </group>
  );
}

/**
 * Interactive 3D wall switch on the main office west wall to toggle the RGB perimeter lights.
 */
export function RgbWallSwitch({ enabled }: { enabled: boolean }): React.JSX.Element {
  const ledMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const hueRef = useRef(0);
  const scratchColor = useMemo(() => new THREE.Color(), []);

  useFrame((_, delta) => {
    const mat = ledMatRef.current;
    if (!mat) return;
    if (enabled) {
      hueRef.current = (hueRef.current + Math.min(delta, 0.1) * RAINBOW_CYCLE_SPEED) % 1;
      scratchColor.setHSL(hueRef.current, 0.95, 0.58);
      mat.color.copy(scratchColor);
      mat.emissive.copy(scratchColor);
      mat.emissiveIntensity = 1.6;
    } else {
      mat.color.set('#64748b');
      mat.emissive.set('#000000');
      mat.emissiveIntensity = 0;
    }
  });

  return (
    <group
      position={RGB_LIGHT_SWITCH.position}
      name="world-rgb-switch"
      userData={{
        testId: 'world-rgb-switch',
        enabled
      }}
    >
      {/* Wall switch plate */}
      <mesh position={[0, 0, 0]} castShadow>
        <SoftBoxGeometry args={[0.03, 0.22, 0.14]} />
        <ToonMaterial color="#f1f5f9" />
      </mesh>

      {/* Recessed inner bezel */}
      <mesh position={[0.014, 0, 0]}>
        <boxGeometry args={[0.012, 0.14, 0.08]} />
        <ToonMaterial color="#334155" outline={false} />
      </mesh>

      {/* Tilting rocker paddle */}
      <mesh position={[0.024, 0, 0]} rotation={[0, 0, enabled ? -0.32 : 0.32]} castShadow>
        <SoftBoxGeometry args={[0.025, 0.09, 0.055]} />
        <ToonMaterial color={enabled ? '#ffffff' : '#cbd5e1'} outline={false} />
      </mesh>

      {/* RGB status indicator LED */}
      <mesh position={[0.02, 0.078, 0]}>
        <sphereGeometry args={[0.012, 12, 10]} />
        <meshStandardMaterial
          ref={ledMatRef}
          color={enabled ? '#00f5d4' : '#64748b'}
          emissive={enabled ? '#00f5d4' : '#000000'}
          emissiveIntensity={enabled ? 1.6 : 0}
          toneMapped={false}
        />
      </mesh>

      <ObjectLabel position={[0.16, 0.24, 0]} data-testid="world-label-rgb-switch">
        <span>RGB Lights</span>
        <small> · {enabled ? 'ON' : 'OFF'}</small>
      </ObjectLabel>
    </group>
  );
}
