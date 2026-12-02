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
 * Interactive 3D smart-home touch panel on the main office west wall to toggle the RGB perimeter lights.
 * Also renders the shared dual-gang dark-glass backing plate centered at z = 2.5.
 */
export function RgbWallSwitch({
  enabled,
  targeted = false
}: {
  enabled: boolean;
  targeted?: boolean;
}): React.JSX.Element {
  const ledMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const ringMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const hueRef = useRef(0);
  const scratchColor = useMemo(() => new THREE.Color(), []);

  useFrame((_, delta) => {
    const barMat = ledMatRef.current;
    const ringMat = ringMatRef.current;
    if (!barMat && !ringMat) return;
    if (enabled) {
      hueRef.current = (hueRef.current + Math.min(delta, 0.1) * RAINBOW_CYCLE_SPEED) % 1;
      scratchColor.setHSL(hueRef.current, 0.95, 0.58);
      if (barMat) {
        barMat.color.copy(scratchColor);
        barMat.emissive.copy(scratchColor);
        barMat.emissiveIntensity = 1.6;
      }
      if (ringMat) {
        ringMat.color.copy(scratchColor);
        ringMat.emissive.copy(scratchColor);
        ringMat.emissiveIntensity = 0.9;
      }
    } else {
      if (barMat) {
        barMat.color.set('#334155');
        barMat.emissive.set('#000000');
        barMat.emissiveIntensity = 0;
      }
      if (ringMat) {
        ringMat.color.set('#475569');
        ringMat.emissive.set('#000000');
        ringMat.emissiveIntensity = 0;
      }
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
      {/* Shared dual-gang brushed dark-aluminum & glass backplate centered at z = 2.5 */}
      <mesh position={[-0.016, 0, 0.12]} castShadow>
        <SoftBoxGeometry args={[0.02, 0.27, 0.46]} />
        <meshStandardMaterial color="#1e293b" roughness={0.35} metalness={0.55} />
      </mesh>

      {/* Subtle center divider line */}
      <mesh position={[-0.004, 0, 0.12]}>
        <boxGeometry args={[0.004, 0.21, 0.008]} />
        <meshStandardMaterial color="#334155" roughness={0.4} metalness={0.5} />
      </mesh>

      {/* Dark glass touch tile */}
      <mesh position={[0.002, 0, 0]} castShadow>
        <SoftBoxGeometry args={[0.02, 0.21, 0.17]} />
        <meshStandardMaterial color="#0b1120" roughness={0.18} metalness={0.25} />
      </mesh>

      {/* Capacitive touch ring icon */}
      <mesh position={[0.014, 0.02, 0]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[0.028, 0.0045, 10, 24]} />
        <meshStandardMaterial
          ref={ringMatRef}
          color={enabled ? '#00f5d4' : '#475569'}
          emissive={enabled ? '#00f5d4' : '#000000'}
          emissiveIntensity={enabled ? 0.9 : 0}
          toneMapped={false}
        />
      </mesh>

      {/* Sleek glowing status bar along bottom of touch tile */}
      <mesh position={[0.014, -0.068, 0]}>
        <boxGeometry args={[0.006, 0.012, 0.095]} />
        <meshStandardMaterial
          ref={ledMatRef}
          color={enabled ? '#00f5d4' : '#334155'}
          emissive={enabled ? '#00f5d4' : '#000000'}
          emissiveIntensity={enabled ? 1.6 : 0}
          toneMapped={false}
        />
      </mesh>

      <ObjectLabel position={[0.14, 0.22, 0]} visible={targeted} data-testid="world-label-rgb-switch">
        <span>RGB Lights</span>
        <small> · {enabled ? 'ON' : 'OFF'}</small>
      </ObjectLabel>
    </group>
  );
}
