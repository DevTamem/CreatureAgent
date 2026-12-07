import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  BallCollider,
  CuboidCollider,
  RigidBody,
  interactionGroups,
  type RapierRigidBody
} from '@react-three/rapier';
import * as THREE from 'three';
import {
  LAYER,
  PERSONAL_BASKETBALL,
  PERSONAL_BASKETBALL_HOOP,
  PERSONAL_BOOKSHELF,
  PERSONAL_CHAIR,
  PERSONAL_DESK,
  PERSONAL_DND_SIGN,
  PERSONAL_FIDGET_CRADLE,
  PERSONAL_FIDGET_DUCK,
  PERSONAL_FIDGET_LAVA,
  PERSONAL_FLOOR_LAMP,
  PERSONAL_LOUNGE_CHAIR,
  PERSONAL_MONITOR,
  PERSONAL_VINYL_CONSOLE,
  PERSONAL_VIP_PET_BED,
  type Vec3
} from './worldConfig.js';
import { SoftBoxGeometry, ToonMaterial } from './toon/toonStyle.js';
import { ObjectLabel } from './ObjectLabel.js';
import { soundEngine } from '../audio/soundEngine.js';

const WORLD_GROUPS = interactionGroups(LAYER.WORLD, [LAYER.PLAYER]);

export type PersonalMoodId = 'warm-study' | 'neon-cyber' | 'midnight-rain' | 'sunset-lofi';

export interface PersonalMoodPreset {
  readonly id: PersonalMoodId;
  readonly label: string;
  readonly biasColor: string;
  readonly lampColor: string;
  readonly screenAccent: string;
  readonly lavaColor: string;
}

export const PERSONAL_MOOD_PRESETS: readonly PersonalMoodPreset[] = [
  {
    id: 'warm-study',
    label: 'Warm Study',
    biasColor: '#ffb74d',
    lampColor: '#ffd180',
    screenAccent: '#fbbf24',
    lavaColor: '#ff7043'
  },
  {
    id: 'neon-cyber',
    label: 'Neon Cyber',
    biasColor: '#22d3ee',
    lampColor: '#c084fc',
    screenAccent: '#38bdf8',
    lavaColor: '#e879f9'
  },
  {
    id: 'midnight-rain',
    label: 'Midnight Rain',
    biasColor: '#6366f1',
    lampColor: '#93c5fd',
    screenAccent: '#818cf8',
    lavaColor: '#60a5fa'
  },
  {
    id: 'sunset-lofi',
    label: 'Sunset Lo-Fi',
    biasColor: '#fb7185',
    lampColor: '#fdba74',
    screenAccent: '#f472b6',
    lavaColor: '#fb923c'
  }
] as const;

export interface VinylTrackSpec {
  readonly id: string;
  readonly title: string;
  readonly artist: string;
  readonly labelColor: string;
  /** Index into LOFI_STATIONS in youtubeAudio.ts */
  readonly stationIndex: number;
}

export const VINYL_TRACKS: readonly VinylTrackSpec[] = [
  {
    id: 'vinyl-lofi',
    title: 'Midnight Study Grooves',
    artist: 'Lo-Fi Beats',
    labelColor: '#f59e0b',
    stationIndex: 0
  },
  {
    id: 'vinyl-synth',
    title: 'Neon Horizon',
    artist: 'Synthwave Radio',
    labelColor: '#ec4899',
    stationIndex: 1
  },
  {
    id: 'vinyl-jazz',
    title: 'Rainy Cafe Piano',
    artist: 'Cozy Jazz',
    labelColor: '#38bdf8',
    stationIndex: 2
  }
] as const;

export const RUBBER_DUCK_WISDOM: readonly string[] = [
  'Quack! Have you checked if it is a missing await?',
  'Quack! Explain the bug to me line by line — you already know the fix.',
  'Quack! Take a sip of water and unclench your jaw.',
  'Quack! A small PR today beats a giant refactor tomorrow.',
  'Quack! Check the logs before guessing the root cause.',
  'Quack! Delete the dead code. You have git history.',
  'Quack! Ship it, test it, celebrate it!'
] as const;

export function getMoodPreset(id: PersonalMoodId): PersonalMoodPreset {
  return PERSONAL_MOOD_PRESETS.find((p) => p.id === id) ?? PERSONAL_MOOD_PRESETS[0]!;
}

export interface PersonalOfficePropsState {
  moodId: PersonalMoodId;
  vinylIndex: number | null; // null = stopped
  lavaLampOn: boolean;
  floorLampOn: boolean;
  dndOn: boolean;
  cradleTrigger: number;
  duckTrigger: number;
  holdingBasketball: boolean;
  basketballThrowTrigger: number;
  basketballResetTrigger: number;
  onBasketballPosChange?: (pos: Vec3) => void;
  hoopScore: number;
  hoopStreak: number;
  onHoopScore: () => void;
  activeAgentCount: number;
  pomodoroLabel: string;
  activeOsTabLabel: string;
}

/** Creates a crisp live 512x256 CanvasTexture for the 3D Ultrawide Personal Monitor. */
function usePersonalMonitorTexture(
  mood: PersonalMoodPreset,
  vinylTitle: string | null,
  activeAgentCount: number,
  pomodoroLabel: string,
  activeOsTabLabel: string
): THREE.CanvasTexture | null {
  const texture = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);

  useEffect(() => {
    if (!texture) return;
    const canvas = texture.image as HTMLCanvasElement;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 512, 256);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.55, '#1e1b4b');
    grad.addColorStop(1, '#111827');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // Subtle accent glow bar at top
    ctx.fillStyle = mood.screenAccent;
    ctx.fillRect(0, 0, 512, 6);

    // Header
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('PERSONAL OS', 24, 38);

    ctx.fillStyle = mood.screenAccent;
    ctx.font = 'bold 14px monospace';
    ctx.fillText(`[${activeOsTabLabel.toUpperCase()}]`, 176, 37);

    // Status cards
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(24, 58, 222, 130);
    ctx.fillRect(266, 58, 222, 130);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('OFFICE COMMAND', 38, 82);
    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 28px monospace';
    ctx.fillText(`${activeAgentCount} AGENTS`, 38, 122);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText('Press [E] to open desktop', 38, 152);
    ctx.fillText('CCTV • Focus • Mini-Games', 38, 172);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('FOCUS & VINYL', 280, 82);
    ctx.fillStyle = mood.screenAccent;
    ctx.font = 'bold 28px monospace';
    ctx.fillText(pomodoroLabel, 280, 122);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(vinylTitle ? `♪ ${vinylTitle}` : '♪ Vinyl Standby', 280, 152);
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(`Mood: ${mood.label}`, 280, 172);

    // Taskbar at bottom
    ctx.fillStyle = 'rgba(15,23,42,0.92)';
    ctx.fillRect(0, 212, 512, 44);
    ctx.fillStyle = mood.screenAccent;
    ctx.fillRect(24, 224, 110, 20);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('COMMAND HUB', 36, 238);

    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(146, 224, 110, 20);
    ctx.fillRect(268, 224, 110, 20);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('FOCUS STUDIO', 158, 238);
    ctx.fillText('MINI-GAMES', 286, 238);

    texture.needsUpdate = true;
  }, [texture, mood, vinylTitle, activeAgentCount, pomodoroLabel, activeOsTabLabel]);

  useEffect(() => {
    return () => {
      texture?.dispose();
    };
  }, [texture]);

  return texture;
}

/** Dynamic LED scoreboard texture for the mini basketball hoop. */
function useHoopScoreTexture(score: number, streak: number): THREE.CanvasTexture | null {
  const texture = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);

  useEffect(() => {
    if (!texture) return;
    const canvas = texture.image as HTMLCanvasElement;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 120);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('HOOP SCORE', 20, 34);
    ctx.fillStyle = '#fb923c';
    ctx.font = 'bold 48px monospace';
    ctx.fillText(String(score).padStart(2, '0'), 24, 92);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(`STREAK ${streak}`, 128, 86);
    texture.needsUpdate = true;
  }, [texture, score, streak]);

  useEffect(() => {
    return () => {
      texture?.dispose();
    };
  }, [texture]);

  return texture;
}

/** Cel-shaded orange basketball with classic black seam ribs. */
function BasketballMesh(): React.JSX.Element {
  const r = PERSONAL_BASKETBALL.radius;
  return (
    <group>
      <mesh castShadow receiveShadow>
        <sphereGeometry args={[r, 20, 16]} />
        <ToonMaterial color="#ea580c" />
      </mesh>
      {/* Equatorial & meridian black seam rings */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[r * 0.995, 0.0045, 6, 28]} />
        <meshBasicMaterial color="#1f2937" />
      </mesh>
      <mesh>
        <torusGeometry args={[r * 0.995, 0.0045, 6, 28]} />
        <meshBasicMaterial color="#1f2937" />
      </mesh>
      <mesh rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[r * 0.995, 0.0045, 6, 28]} />
        <meshBasicMaterial color="#1f2937" />
      </mesh>
    </group>
  );
}

/** Pickable & throwable basketball with first-person hold pose, Rapier physics, and swish detection. */
function InteractiveBasketball({
  holding,
  throwTrigger,
  resetTrigger,
  onPosChange,
  onScore
}: {
  holding: boolean;
  throwTrigger: number;
  resetTrigger: number;
  onPosChange?: (pos: Vec3) => void;
  onScore: () => void;
}): React.JSX.Element {
  const camera = useThree((s) => s.camera);
  const heldGroupRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<RapierRigidBody>(null);
  const [ballKey, setBallKey] = useState(0);
  const [launchSpec, setLaunchSpec] = useState<{ pos: [number, number, number]; vel: [number, number, number] }>({
    pos: [
      PERSONAL_BASKETBALL.spawnPosition[0],
      PERSONAL_BASKETBALL.spawnPosition[1],
      PERSONAL_BASKETBALL.spawnPosition[2]
    ],
    vel: [0, 0, 0]
  });

  const prevThrowRef = useRef(throwTrigger);
  const prevResetRef = useRef(resetTrigger);
  const prevYRef = useRef(PERSONAL_BASKETBALL.spawnPosition[1]);
  const lastScoreTimeRef = useRef(0);
  const lastReportedPosRef = useRef<Vec3>(PERSONAL_BASKETBALL.spawnPosition);
  const forwardVec = useMemo(() => new THREE.Vector3(), []);
  const rightVec = useMemo(() => new THREE.Vector3(), []);
  const upVec = useMemo(() => new THREE.Vector3(), []);

  // Launch basketball from camera aim direction when thrown
  useEffect(() => {
    if (throwTrigger !== prevThrowRef.current) {
      prevThrowRef.current = throwTrigger;
      camera.getWorldDirection(forwardVec);
      forwardVec.normalize();
      const ox = camera.position.x + forwardVec.x * 0.55;
      const oy = camera.position.y + forwardVec.y * 0.55 - 0.05;
      const oz = camera.position.z + forwardVec.z * 0.55;
      const vx = forwardVec.x * 6.4;
      const vy = forwardVec.y * 6.4 + 2.65;
      const vz = forwardVec.z * 6.4;
      prevYRef.current = oy;
      setLaunchSpec({ pos: [ox, oy, oz], vel: [vx, vy, vz] });
      setBallKey((k) => k + 1);
    }
  }, [throwTrigger, camera, forwardVec]);

  // Reset basketball to spawn spot on court
  useEffect(() => {
    if (resetTrigger !== prevResetRef.current) {
      prevResetRef.current = resetTrigger;
      const sp = PERSONAL_BASKETBALL.spawnPosition;
      prevYRef.current = sp[1];
      setLaunchSpec({ pos: [sp[0], sp[1], sp[2]], vel: [0, 0, 0] });
      setBallKey((k) => k + 1);
      lastReportedPosRef.current = sp;
      onPosChange?.(sp);
    }
  }, [resetTrigger, onPosChange]);

  useFrame(({ clock }) => {
    if (holding) {
      const grp = heldGroupRef.current;
      if (grp) {
        camera.getWorldDirection(forwardVec);
        rightVec.crossVectors(forwardVec, camera.up).normalize();
        upVec.crossVectors(rightVec, forwardVec).normalize();
        const bob = Math.sin(clock.getElapsedTime() * 3.2) * 0.012;
        grp.position.set(
          camera.position.x + forwardVec.x * 0.56 + rightVec.x * 0.22 - upVec.x * (0.2 + bob),
          camera.position.y + forwardVec.y * 0.56 + rightVec.y * 0.22 - upVec.y * (0.2 + bob),
          camera.position.z + forwardVec.z * 0.56 + rightVec.z * 0.22 - upVec.z * (0.2 + bob)
        );
        grp.rotation.y = clock.getElapsedTime() * 0.9;
      }
      return;
    }

    const rb = bodyRef.current;
    if (!rb) return;
    const pos = rb.translation();

    // Auto-rescue if ball somehow escapes below floor
    if (pos.y < -1) {
      const sp = PERSONAL_BASKETBALL.spawnPosition;
      rb.setTranslation({ x: sp[0], y: sp[1] + 0.2, z: sp[2] }, true);
      rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
      return;
    }

    // Swish detection through the wall hoop rim
    const [rx, ry, rz] = PERSONAL_BASKETBALL_HOOP.rimPosition;
    const horizDist = Math.hypot(pos.x - rx, pos.z - rz);
    const now = performance.now();
    if (
      prevYRef.current >= ry - 0.02 &&
      pos.y < ry - 0.02 &&
      horizDist < 0.24 &&
      now - lastScoreTimeRef.current > 1100
    ) {
      lastScoreTimeRef.current = now;
      soundEngine.play('chime-complete');
      onScore();
    }
    prevYRef.current = pos.y;

    // Report floor position to interaction registry when moved meaningfully
    const last = lastReportedPosRef.current;
    if (Math.hypot(pos.x - last[0], pos.y - last[1], pos.z - last[2]) > 0.08) {
      const nextPos: Vec3 = [pos.x, pos.y, pos.z];
      lastReportedPosRef.current = nextPos;
      onPosChange?.(nextPos);
    }
  });

  if (holding) {
    return (
      <group ref={heldGroupRef} name="personal-basketball-held">
        <BasketballMesh />
      </group>
    );
  }

  return (
    <RigidBody
      key={ballKey}
      ref={bodyRef}
      name="personal-basketball-body"
      type="dynamic"
      position={launchSpec.pos}
      linearVelocity={launchSpec.vel}
      restitution={0.72}
      friction={0.55}
      linearDamping={0.35}
      angularDamping={0.45}
      colliders={false}
      ccd
    >
      <BallCollider args={[PERSONAL_BASKETBALL.radius]} />
      <BasketballMesh />
    </RigidBody>
  );
}

/** Main-Office-inspired study bookshelf flush against the Personal Office north wall (facing +Z). */
function PersonalBookshelf(): React.JSX.Element {
  const dx = 0.4;
  const dy = 2.0;
  const dz = 2.0;
  const baseDeckY = -0.88;
  const shelfYs = [-0.42, 0.04, 0.5];
  const ledYs = [0.945, 0.472, 0.012, -0.448];
  const frameColor = '#6b4226';
  const shelfColor = '#7c4d2e';
  const darkBack = '#2b1d15';
  const plinthColor = '#3d281a';
  const palette = ['#e07a5f', '#3d405b', '#81b29a', '#f2cc8f', '#6366f1', '#ec4899', '#14b8a6', '#f4a261'];

  const renderBooks = (
    surfaceY: number,
    specs: readonly { z: number; w: number; h: number; d: number; color: string; lean?: number }[]
  ) =>
    specs.map((b, i) => (
      <mesh
        key={`${surfaceY}-${i}`}
        position={[-0.02, surfaceY + b.h / 2, b.z]}
        rotation={[b.lean ?? 0, 0, 0]}
        castShadow
      >
        <boxGeometry args={[b.d, b.h, b.w]} />
        <ToonMaterial color={b.color} outline={false} />
      </mesh>
    ));

  return (
    <group
      position={PERSONAL_BOOKSHELF.position}
      rotation={[0, Math.PI / 2, 0]}
      name="personal-bookshelf"
    >
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[dx / 2, dy / 2, dz / 2]} collisionGroups={WORLD_GROUPS} />
      </RigidBody>

      {/* Darker recessed back panel */}
      <mesh position={[dx / 2 - 0.015, 0, 0]} receiveShadow>
        <boxGeometry args={[0.03, dy - 0.06, dz - 0.06]} />
        <ToonMaterial color={darkBack} outline={false} />
      </mesh>
      {/* Recessed base plinth */}
      <mesh position={[0.015, -dy / 2 + 0.05, 0]}>
        <boxGeometry args={[dx - 0.05, 0.1, dz - 0.06]} />
        <ToonMaterial color={plinthColor} outline={false} />
      </mesh>
      {/* Left, right, and center vertical frame stiles */}
      <mesh position={[0, 0, -dz / 2 + 0.03]} castShadow receiveShadow>
        <SoftBoxGeometry args={[dx, dy - 0.04, 0.06]} />
        <ToonMaterial color={frameColor} />
      </mesh>
      <mesh position={[0, 0, dz / 2 - 0.03]} castShadow receiveShadow>
        <SoftBoxGeometry args={[dx, dy - 0.04, 0.06]} />
        <ToonMaterial color={frameColor} />
      </mesh>
      <mesh position={[0.01, 0.04, 0]} castShadow>
        <SoftBoxGeometry args={[dx - 0.04, dy - 0.16, 0.045]} />
        <ToonMaterial color={frameColor} />
      </mesh>
      {/* Top crown cap */}
      <mesh position={[-0.01, dy / 2 - 0.03, 0]} castShadow receiveShadow>
        <SoftBoxGeometry args={[dx + 0.04, 0.06, dz + 0.06]} />
        <ToonMaterial color={shelfColor} />
      </mesh>
      {/* Bottom deck + 3 interior shelves */}
      {[baseDeckY, ...shelfYs].map((y) => (
        <mesh key={y} position={[-0.005, y, 0]} castShadow receiveShadow>
          <SoftBoxGeometry args={[dx - 0.02, 0.04, dz - 0.08]} />
          <ToonMaterial color={shelfColor} />
        </mesh>
      ))}
      {/* Warm under-shelf LED accent strips + warm fill */}
      {ledYs.map((y) => (
        <React.Fragment key={y}>
          <mesh position={[-dx / 2 + 0.06, y, -dz / 4]}>
            <boxGeometry args={[0.018, 0.01, dz / 2 - 0.12]} />
            <meshBasicMaterial color="#ffd180" />
          </mesh>
          <mesh position={[-dx / 2 + 0.06, y, dz / 4]}>
            <boxGeometry args={[0.018, 0.01, dz / 2 - 0.12]} />
            <meshBasicMaterial color="#ffd180" />
          </mesh>
        </React.Fragment>
      ))}
      <pointLight position={[-0.45, 0.15, 0]} color="#ffd28a" intensity={0.45} distance={3.2} decay={2} />

      {/* Top shelf (y = 0.52): books, succulent, trophy globe */}
      {renderBooks(0.52, [
        { z: -0.82, w: 0.055, h: 0.31, d: 0.22, color: palette[0]! },
        { z: -0.75, w: 0.045, h: 0.27, d: 0.2, color: palette[7]! },
        { z: -0.69, w: 0.06, h: 0.33, d: 0.23, color: palette[1]! },
        { z: -0.61, w: 0.048, h: 0.26, d: 0.2, color: palette[2]! },
        { z: -0.51, w: 0.05, h: 0.28, d: 0.21, color: palette[4]!, lean: -0.22 },
        { z: 0.58, w: 0.06, h: 0.3, d: 0.22, color: palette[5]! },
        { z: 0.65, w: 0.045, h: 0.25, d: 0.2, color: palette[3]! },
        { z: 0.72, w: 0.055, h: 0.32, d: 0.22, color: palette[6]! }
      ])}
      {/* Mini succulent */}
      <group position={[-0.02, 0.52, -0.22]}>
        <mesh position={[0, 0.045, 0]}>
          <cylinderGeometry args={[0.048, 0.036, 0.09, 10]} />
          <ToonMaterial color="#d4a373" />
        </mesh>
        <mesh position={[0, 0.11, 0]}>
          <dodecahedronGeometry args={[0.058, 0]} />
          <ToonMaterial color="#52b788" />
        </mesh>
      </group>
      {/* Trophy globe */}
      <group position={[0, 0.52, 0.24]}>
        <mesh position={[0, 0.02, 0]}>
          <cylinderGeometry args={[0.045, 0.055, 0.04, 10]} />
          <ToonMaterial color={plinthColor} />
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

      {/* Upper-mid shelf (y = 0.06): horizontal book stack, framed photo, books */}
      <group position={[-0.02, 0.06, -0.68]}>
        <mesh position={[0, 0.022, 0]} rotation={[0, 0.04, 0]}>
          <boxGeometry args={[0.24, 0.045, 0.19]} />
          <ToonMaterial color={palette[1]!} outline={false} />
        </mesh>
        <mesh position={[0, 0.064, 0]} rotation={[0, -0.06, 0]}>
          <boxGeometry args={[0.21, 0.04, 0.17]} />
          <ToonMaterial color={palette[7]!} outline={false} />
        </mesh>
        <mesh position={[0, 0.102, 0]} rotation={[0, 0.03, 0]}>
          <boxGeometry args={[0.18, 0.038, 0.15]} />
          <ToonMaterial color={palette[0]!} outline={false} />
        </mesh>
      </group>
      {/* Framed photo */}
      <group position={[0.02, 0.06, -0.24]} rotation={[0, 0.25, -0.08]}>
        <mesh position={[0, 0.09, 0]}>
          <SoftBoxGeometry args={[0.025, 0.18, 0.14]} />
          <ToonMaterial color={plinthColor} />
        </mesh>
        <mesh position={[-0.014, 0.09, 0]}>
          <boxGeometry args={[0.01, 0.13, 0.095]} />
          <ToonMaterial color="#f4f1de" outline={false} />
        </mesh>
      </group>
      {renderBooks(0.06, [
        { z: 0.18, w: 0.05, h: 0.29, d: 0.22, color: palette[2]! },
        { z: 0.24, w: 0.06, h: 0.32, d: 0.23, color: palette[4]! },
        { z: 0.31, w: 0.045, h: 0.24, d: 0.2, color: palette[5]! },
        { z: 0.38, w: 0.055, h: 0.28, d: 0.21, color: palette[3]! },
        { z: 0.47, w: 0.045, h: 0.26, d: 0.2, color: palette[7]!, lean: -0.24 }
      ])}

      {/* Lower-mid shelf (y = -0.40): dense book row */}
      {renderBooks(-0.4, [
        { z: -0.84, w: 0.05, h: 0.3, d: 0.22, color: palette[6]! },
        { z: -0.78, w: 0.055, h: 0.33, d: 0.23, color: palette[0]! },
        { z: -0.71, w: 0.045, h: 0.27, d: 0.2, color: palette[1]! },
        { z: -0.64, w: 0.06, h: 0.31, d: 0.22, color: palette[7]! },
        { z: -0.57, w: 0.045, h: 0.25, d: 0.2, color: palette[2]! },
        { z: -0.49, w: 0.05, h: 0.29, d: 0.21, color: palette[3]!, lean: -0.18 },
        { z: 0.18, w: 0.055, h: 0.32, d: 0.22, color: palette[5]! },
        { z: 0.25, w: 0.048, h: 0.28, d: 0.21, color: palette[4]! },
        { z: 0.32, w: 0.052, h: 0.3, d: 0.22, color: palette[2]! }
      ])}

      {/* Bottom deck (y = -0.86): woven storage bins + oversized art books */}
      {[-0.62, 0.66].map((zOff) => (
        <group key={`bin-${zOff}`} position={[0, -0.86, zOff]}>
          <mesh position={[0, 0.11, 0]}>
            <SoftBoxGeometry args={[0.28, 0.22, 0.36]} />
            <ToonMaterial color="#c9ada7" />
          </mesh>
          <mesh position={[-0.145, 0.14, 0]}>
            <boxGeometry args={[0.02, 0.03, 0.12]} />
            <ToonMaterial color={plinthColor} outline={false} />
          </mesh>
        </group>
      ))}
      {renderBooks(-0.86, [
        { z: -0.22, w: 0.065, h: 0.34, d: 0.24, color: palette[0]! },
        { z: -0.14, w: 0.055, h: 0.32, d: 0.23, color: palette[1]! },
        { z: 0.18, w: 0.06, h: 0.33, d: 0.24, color: palette[6]! },
        { z: 0.26, w: 0.05, h: 0.29, d: 0.22, color: palette[7]! }
      ])}
    </group>
  );
}

/**
 * 3D props & interactive toys for the Personal Office ("Cozy Executive Study × Creator Den").
 */
export function PersonalOfficeProps({
  moodId,
  vinylIndex,
  lavaLampOn,
  floorLampOn,
  dndOn,
  cradleTrigger,
  duckTrigger,
  holdingBasketball,
  basketballThrowTrigger,
  basketballResetTrigger,
  onBasketballPosChange,
  hoopScore,
  hoopStreak,
  onHoopScore,
  activeAgentCount,
  pomodoroLabel,
  activeOsTabLabel
}: PersonalOfficePropsState): React.JSX.Element {
  const mood = useMemo(() => getMoodPreset(moodId), [moodId]);
  const activeVinyl = vinylIndex !== null ? VINYL_TRACKS[vinylIndex % VINYL_TRACKS.length]! : null;

  const monitorTexture = usePersonalMonitorTexture(
    mood,
    activeVinyl?.title ?? null,
    activeAgentCount,
    pomodoroLabel,
    activeOsTabLabel
  );
  const hoopScoreTexture = useHoopScoreTexture(hoopScore, hoopStreak);

  // Animation refs for interactive toys
  const vinylPlatterRef = useRef<THREE.Group>(null);
  const tonearmRef = useRef<THREE.Group>(null);
  const cradleLeftRef = useRef<THREE.Group>(null);
  const cradleRightRef = useRef<THREE.Group>(null);
  const cradleEnergyRef = useRef(0);
  const cradlePhaseRef = useRef(0);
  const prevCradleRef = useRef(cradleTrigger);

  const duckRef = useRef<THREE.Group>(null);
  const duckSquishRef = useRef(0);
  const prevDuckRef = useRef(duckTrigger);

  const lavaBlob1Ref = useRef<THREE.Mesh>(null);
  const lavaBlob2Ref = useRef<THREE.Mesh>(null);
  const lavaBlob3Ref = useRef<THREE.Mesh>(null);

  useEffect(() => {
    if (cradleTrigger !== prevCradleRef.current) {
      prevCradleRef.current = cradleTrigger;
      cradleEnergyRef.current = 1;
      cradlePhaseRef.current = 0;
    }
  }, [cradleTrigger]);

  useEffect(() => {
    if (duckTrigger !== prevDuckRef.current) {
      prevDuckRef.current = duckTrigger;
      duckSquishRef.current = 1;
    }
  }, [duckTrigger]);

  useFrame(({ clock }, dt) => {
    const safeDt = Math.min(dt, 0.08);
    const t = clock.getElapsedTime();

    // Spinning vinyl turntable platter & tonearm
    if (vinylPlatterRef.current && activeVinyl) {
      vinylPlatterRef.current.rotation.y -= safeDt * 2.2;
    }
    if (tonearmRef.current) {
      const targetAngle = activeVinyl ? 0.34 : 0.04;
      tonearmRef.current.rotation.y += (targetAngle - tonearmRef.current.rotation.y) * Math.min(1, safeDt * 6);
    }

    // Newton's Cradle damped pendulum clacking
    if (cradleEnergyRef.current > 0.005) {
      cradlePhaseRef.current += safeDt * 8.5;
      cradleEnergyRef.current *= Math.exp(-safeDt * 0.85);
      const s = Math.sin(cradlePhaseRef.current);
      const amp = cradleEnergyRef.current * 0.55;
      if (cradleLeftRef.current) {
        cradleLeftRef.current.rotation.x = s > 0 ? s * amp : 0;
      }
      if (cradleRightRef.current) {
        cradleRightRef.current.rotation.x = s < 0 ? s * amp : 0;
      }
    } else {
      if (cradleLeftRef.current) cradleLeftRef.current.rotation.x = 0;
      if (cradleRightRef.current) cradleRightRef.current.rotation.x = 0;
    }

    // Rubber duck squash-and-stretch
    if (duckRef.current) {
      if (duckSquishRef.current > 0.005) {
        duckSquishRef.current = Math.max(0, duckSquishRef.current - safeDt * 3.2);
        const sq = Math.sin(duckSquishRef.current * Math.PI);
        duckRef.current.scale.set(1 + sq * 0.25, 1 - sq * 0.32, 1 + sq * 0.25);
      } else {
        duckRef.current.scale.set(1, 1, 1);
      }
    }

    // Lava lamp floating wax blobs
    if (lavaLampOn) {
      if (lavaBlob1Ref.current) {
        lavaBlob1Ref.current.position.y = 0.16 + Math.sin(t * 0.9) * 0.08;
      }
      if (lavaBlob2Ref.current) {
        lavaBlob2Ref.current.position.y = 0.22 + Math.cos(t * 0.65 + 1.2) * 0.07;
      }
      if (lavaBlob3Ref.current) {
        lavaBlob3Ref.current.position.y = 0.19 + Math.sin(t * 1.15 + 2.4) * 0.06;
      }
    }
  });

  return (
    <group name="personal-office-props" userData={{ testId: 'personal-office-props' }}>
      {/* ==================== WEST ACCENT WALL: ACOUSTIC PANELS & RGB BIAS GLOW ==================== */}
      <group position={[-10.44, 1.55, 11.2]} name="personal-acoustic-wall">
        {/* Matte acoustic wood-slat & charcoal foam grid */}
        {[-1.3, -0.78, -0.26, 0.26, 0.78, 1.3].map((zOff, idx) => (
          <mesh key={`slat-${idx}`} position={[0.02, 0, zOff]} receiveShadow>
            <boxGeometry args={[0.04, 1.7, 0.38]} />
            <ToonMaterial color={idx % 2 === 0 ? '#231f2e' : '#5c3d2e'} outline={false} />
          </mesh>
        ))}
        {/* RGB bias LED light bar behind the ultrawide monitor */}
        <mesh position={[0.05, -0.35, 0]}>
          <boxGeometry args={[0.03, 0.06, 1.85]} />
          <meshBasicMaterial color={mood.biasColor} />
        </mesh>
        <pointLight
          position={[0.35, -0.25, 0]}
          color={mood.biasColor}
          intensity={1.6}
          distance={4.5}
          decay={2}
        />
      </group>

      {/* ==================== EXECUTIVE CREATOR DESK ==================== */}
      <group position={PERSONAL_DESK.position} name="personal-desk">
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider
            args={[PERSONAL_DESK.size[0] / 2, PERSONAL_DESK.size[1] / 2, PERSONAL_DESK.size[2] / 2]}
            position={[0, PERSONAL_DESK.size[1] / 2, 0]}
            collisionGroups={WORLD_GROUPS}
          />
        </RigidBody>
        {/* Walnut executive desktop */}
        <mesh position={[0, 0.73, 0]} castShadow receiveShadow>
          <SoftBoxGeometry args={[PERSONAL_DESK.size[0], 0.06, PERSONAL_DESK.size[2]]} />
          <ToonMaterial color="#6b4226" />
        </mesh>
        {/* Matte-black steel A-frame side legs & modesty panel */}
        <mesh position={[0, 0.36, -0.98]} castShadow>
          <SoftBoxGeometry args={[0.82, 0.72, 0.08]} />
          <ToonMaterial color="#1f2937" />
        </mesh>
        <mesh position={[0, 0.36, 0.98]} castShadow>
          <SoftBoxGeometry args={[0.82, 0.72, 0.08]} />
          <ToonMaterial color="#1f2937" />
        </mesh>
        <mesh position={[-0.36, 0.44, 0]} castShadow>
          <boxGeometry args={[0.04, 0.46, 1.9]} />
          <ToonMaterial color="#1f2937" outline={false} />
        </mesh>
        {/* Extended dark felt desk mat */}
        <mesh position={[0.14, 0.764, 0]}>
          <boxGeometry args={[0.42, 0.008, 1.15]} />
          <ToonMaterial color="#1e1b2e" outline={false} />
        </mesh>
        {/* Mechanical keyboard with subtle RGB glow strip */}
        <mesh position={[0.16, 0.78, -0.06]} castShadow>
          <SoftBoxGeometry args={[0.15, 0.026, 0.44]} />
          <ToonMaterial color="#334155" />
        </mesh>
        <mesh position={[0.16, 0.794, -0.06]}>
          <boxGeometry args={[0.11, 0.004, 0.38]} />
          <meshBasicMaterial color={mood.biasColor} />
        </mesh>
        {/* Wireless ergonomic mouse */}
        <mesh position={[0.16, 0.778, 0.28]} castShadow>
          <SoftBoxGeometry args={[0.11, 0.028, 0.07]} />
          <ToonMaterial color="#475569" />
        </mesh>
        {/* Cozy ceramic mug */}
        <mesh position={[0.12, 0.815, -0.46]} castShadow>
          <cylinderGeometry args={[0.042, 0.038, 0.1, 14]} />
          <ToonMaterial color="#f5ebe0" />
        </mesh>
      </group>

      {/* ==================== ULTRAWIDE CURVED MONITOR ==================== */}
      <group position={PERSONAL_MONITOR.position} name="personal-monitor">
        {/* Stand base & neck */}
        <mesh position={[0.04, -0.39, 0]} castShadow>
          <SoftBoxGeometry args={[0.24, 0.024, 0.34]} />
          <ToonMaterial color="#1f2937" />
        </mesh>
        <mesh position={[-0.02, -0.2, 0]} castShadow>
          <SoftBoxGeometry args={[0.06, 0.38, 0.1]} />
          <ToonMaterial color="#1f2937" />
        </mesh>
        {/* Main ultrawide chassis */}
        <mesh position={[0, 0, 0]} castShadow>
          <SoftBoxGeometry args={[0.06, 0.48, 1.18]} />
          <ToonMaterial color="#111827" />
        </mesh>
        {/* Live OS preview screen facing +X (toward seated player) */}
        <mesh position={[0.034, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[1.12, 0.43]} />
          {monitorTexture ? (
            <meshBasicMaterial map={monitorTexture} />
          ) : (
            <meshBasicMaterial color="#1e1b4b" />
          )}
        </mesh>
        <ObjectLabel position={[0.08, 0.36, 0]}>Personal Monitor OS</ObjectLabel>
      </group>

      {/* ==================== ERGONOMIC HIGH-BACK CHAIR ==================== */}
      <group position={PERSONAL_CHAIR.position} name="personal-chair">
        {/* 5-star wheel base & pneumatic stem */}
        <mesh position={[0, 0.05, 0]}>
          <cylinderGeometry args={[0.3, 0.32, 0.06, 12]} />
          <ToonMaterial color="#1f2937" />
        </mesh>
        <mesh position={[0, 0.24, 0]}>
          <cylinderGeometry args={[0.04, 0.04, 0.36, 10]} />
          <ToonMaterial color="#334155" />
        </mesh>
        {/* Seat cushion */}
        <mesh position={[0, 0.46, 0]} castShadow>
          <SoftBoxGeometry args={[0.56, 0.09, 0.56]} />
          <ToonMaterial color="#2c2a3a" />
        </mesh>
        {/* High contoured backrest (on +X side so you sit facing -X) */}
        <mesh position={[0.24, 0.86, 0]} castShadow>
          <SoftBoxGeometry args={[0.09, 0.76, 0.52]} />
          <ToonMaterial color="#2c2a3a" />
        </mesh>
        {/* Accent headrest strip */}
        <mesh position={[0.21, 1.14, 0]}>
          <SoftBoxGeometry args={[0.08, 0.14, 0.32]} />
          <ToonMaterial color={mood.biasColor} />
        </mesh>
        {/* Armrests */}
        <mesh position={[0.02, 0.64, -0.28]} castShadow>
          <SoftBoxGeometry args={[0.38, 0.05, 0.07]} />
          <ToonMaterial color="#1f2937" />
        </mesh>
        <mesh position={[0.02, 0.64, 0.28]} castShadow>
          <SoftBoxGeometry args={[0.38, 0.05, 0.07]} />
          <ToonMaterial color="#1f2937" />
        </mesh>
      </group>

      {/* ==================== DESK FIDGETS: NEWTON'S CRADLE, LAVA LAMP, RUBBER DUCK ==================== */}
      {/* 1. Newton's Cradle */}
      <group position={PERSONAL_FIDGET_CRADLE.position} name="personal-fidget-cradle">
        <mesh position={[0, 0.015, 0]} castShadow>
          <SoftBoxGeometry args={[0.16, 0.03, 0.24]} />
          <ToonMaterial color="#3b2618" />
        </mesh>
        {/* Chrome frame arches */}
        <mesh position={[-0.06, 0.11, -0.09]}>
          <cylinderGeometry args={[0.006, 0.006, 0.18, 8]} />
          <ToonMaterial color="#cbd5e1" outline={false} />
        </mesh>
        <mesh position={[-0.06, 0.11, 0.09]}>
          <cylinderGeometry args={[0.006, 0.006, 0.18, 8]} />
          <ToonMaterial color="#cbd5e1" outline={false} />
        </mesh>
        <mesh position={[0.06, 0.11, -0.09]}>
          <cylinderGeometry args={[0.006, 0.006, 0.18, 8]} />
          <ToonMaterial color="#cbd5e1" outline={false} />
        </mesh>
        <mesh position={[0.06, 0.11, 0.09]}>
          <cylinderGeometry args={[0.006, 0.006, 0.18, 8]} />
          <ToonMaterial color="#cbd5e1" outline={false} />
        </mesh>
        <mesh position={[-0.06, 0.2, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.006, 0.006, 0.18, 8]} />
          <ToonMaterial color="#cbd5e1" outline={false} />
        </mesh>
        <mesh position={[0.06, 0.2, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.006, 0.006, 0.18, 8]} />
          <ToonMaterial color="#cbd5e1" outline={false} />
        </mesh>
        {/* Outer left swinging ball */}
        <group ref={cradleLeftRef} position={[0, 0.2, -0.056]}>
          <mesh position={[0, -0.11, 0]}>
            <sphereGeometry args={[0.014, 12, 12]} />
            <ToonMaterial color="#e2e8f0" />
          </mesh>
        </group>
        {/* 3 center static balls */}
        {[-0.028, 0, 0.028].map((zOff, i) => (
          <mesh key={`mid-ball-${i}`} position={[0, 0.09, zOff]}>
            <sphereGeometry args={[0.014, 12, 12]} />
            <ToonMaterial color="#e2e8f0" />
          </mesh>
        ))}
        {/* Outer right swinging ball */}
        <group ref={cradleRightRef} position={[0, 0.2, 0.056]}>
          <mesh position={[0, -0.11, 0]}>
            <sphereGeometry args={[0.014, 12, 12]} />
            <ToonMaterial color="#e2e8f0" />
          </mesh>
        </group>
      </group>

      {/* 2. Lava Lamp */}
      <group position={PERSONAL_FIDGET_LAVA.position} name="personal-fidget-lava">
        <mesh position={[0, 0.04, 0]} castShadow>
          <cylinderGeometry args={[0.045, 0.065, 0.08, 14]} />
          <ToonMaterial color="#d4a64a" />
        </mesh>
        <mesh position={[0, 0.36, 0]}>
          <cylinderGeometry args={[0.028, 0.042, 0.06, 14]} />
          <ToonMaterial color="#d4a64a" />
        </mesh>
        {/* Glass vessel */}
        <mesh position={[0, 0.21, 0]}>
          <cylinderGeometry args={[0.042, 0.052, 0.26, 14]} />
          <meshBasicMaterial
            color={lavaLampOn ? mood.lavaColor : '#334155'}
            transparent
            opacity={lavaLampOn ? 0.38 : 0.25}
            depthWrite={false}
          />
        </mesh>
        {/* Floating glowing wax spheres */}
        <mesh ref={lavaBlob1Ref} position={[0.008, 0.16, 0.006]}>
          <sphereGeometry args={[0.026, 12, 12]} />
          <meshBasicMaterial color={lavaLampOn ? mood.lavaColor : '#475569'} />
        </mesh>
        <mesh ref={lavaBlob2Ref} position={[-0.01, 0.23, -0.008]}>
          <sphereGeometry args={[0.02, 12, 12]} />
          <meshBasicMaterial color={lavaLampOn ? mood.biasColor : '#475569'} />
        </mesh>
        <mesh ref={lavaBlob3Ref} position={[0.004, 0.19, -0.01]}>
          <sphereGeometry args={[0.016, 12, 12]} />
          <meshBasicMaterial color={lavaLampOn ? '#fde047' : '#475569'} />
        </mesh>
        {lavaLampOn && (
          <pointLight
            position={[0, 0.22, 0]}
            color={mood.lavaColor}
            intensity={0.75}
            distance={2.4}
            decay={2}
          />
        )}
      </group>

      {/* 3. Squeaky Rubber Duck */}
      <group
        ref={duckRef}
        position={PERSONAL_FIDGET_DUCK.position}
        rotation={[0, Math.PI / 2, 0]}
        name="personal-fidget-duck"
      >
        <mesh position={[0, 0.042, 0]} scale={[1.15, 0.85, 0.95]} castShadow>
          <sphereGeometry args={[0.046, 14, 12]} />
          <ToonMaterial color="#facc15" />
        </mesh>
        <mesh position={[0, 0.095, 0.025]} castShadow>
          <sphereGeometry args={[0.032, 14, 12]} />
          <ToonMaterial color="#facc15" />
        </mesh>
        {/* Orange beak */}
        <mesh position={[0, 0.09, 0.058]}>
          <boxGeometry args={[0.024, 0.012, 0.022]} />
          <ToonMaterial color="#f97316" />
        </mesh>
        {/* Eyes */}
        <mesh position={[-0.015, 0.104, 0.048]}>
          <sphereGeometry args={[0.005, 8, 8]} />
          <meshBasicMaterial color="#111827" />
        </mesh>
        <mesh position={[0.015, 0.104, 0.048]}>
          <sphereGeometry args={[0.005, 8, 8]} />
          <meshBasicMaterial color="#111827" />
        </mesh>
      </group>

      {/* ==================== STUDY BOOKSHELF (NORTH WALL, MAIN-OFFICE STYLE) ==================== */}
      <PersonalBookshelf />

      {/* ==================== VINYL TURNTABLE & HI-FI CONSOLE (NORTH-EAST) ==================== */}
      <group position={PERSONAL_VINYL_CONSOLE.position} name="personal-vinyl-console">
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider
            args={[
              PERSONAL_VINYL_CONSOLE.size[0] / 2,
              PERSONAL_VINYL_CONSOLE.size[1] / 2,
              PERSONAL_VINYL_CONSOLE.size[2] / 2
            ]}
            position={[0, PERSONAL_VINYL_CONSOLE.size[1] / 2, 0]}
            collisionGroups={WORLD_GROUPS}
          />
        </RigidBody>
        {/* Mid-century walnut credenza */}
        <mesh position={[0, 0.46, 0]} castShadow receiveShadow>
          <SoftBoxGeometry args={[1.26, 0.52, 0.58]} />
          <ToonMaterial color="#7c4d2e" />
        </mesh>
        {/* Tapered credenza legs */}
        {[
          [-0.52, 0.1, -0.22],
          [0.52, 0.1, -0.22],
          [-0.52, 0.1, 0.22],
          [0.52, 0.1, 0.22]
        ].map((pos, idx) => (
          <mesh key={`cleg-${idx}`} position={pos as [number, number, number]}>
            <cylinderGeometry args={[0.025, 0.018, 0.22, 8]} />
            <ToonMaterial color="#2b1d15" />
          </mesh>
        ))}
        {/* Turntable plinth */}
        <mesh position={[0, 0.76, 0]} castShadow>
          <SoftBoxGeometry args={[0.52, 0.07, 0.42]} />
          <ToonMaterial color="#1f2937" />
        </mesh>
        {/* Spinning Vinyl Platter */}
        <group ref={vinylPlatterRef} position={[-0.04, 0.805, 0]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.165, 0.165, 0.014, 24]} />
            <ToonMaterial color="#0f172a" />
          </mesh>
          <mesh position={[0, 0.008, 0]}>
            <cylinderGeometry args={[0.055, 0.055, 0.004, 16]} />
            <ToonMaterial color={activeVinyl?.labelColor ?? '#64748b'} outline={false} />
          </mesh>
          {/* Groove marker line so spin is visibly crisp */}
          <mesh position={[0.09, 0.009, 0]}>
            <boxGeometry args={[0.06, 0.003, 0.012]} />
            <meshBasicMaterial color="#334155" />
          </mesh>
        </group>
        {/* Animated Tonearm */}
        <group ref={tonearmRef} position={[0.19, 0.815, -0.12]}>
          <mesh position={[0, 0, 0.11]}>
            <boxGeometry args={[0.012, 0.012, 0.22]} />
            <ToonMaterial color="#e2e8f0" outline={false} />
          </mesh>
        </group>
        {/* Matching Hi-Fi Bookshelf Speakers */}
        {[-0.46, 0.46].map((xOff, i) => (
          <group key={`spk-${i}`} position={[xOff, 0.86, -0.04]}>
            <mesh castShadow>
              <SoftBoxGeometry args={[0.2, 0.28, 0.22]} />
              <ToonMaterial color="#3b2618" />
            </mesh>
            <mesh position={[0, -0.04, 0.112]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.058, 0.058, 0.01, 14]} />
              <ToonMaterial color="#111827" outline={false} />
            </mesh>
            <mesh position={[0, 0.07, 0.112]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.026, 0.026, 0.01, 12]} />
              <ToonMaterial color={activeVinyl ? mood.biasColor : '#475569'} outline={false} />
            </mesh>
          </group>
        ))}
        <ObjectLabel position={[0, 1.24, 0]}>
          {activeVinyl ? `♪ ${activeVinyl.title}` : 'Vinyl Turntable'}
        </ObjectLabel>
      </group>

      {/* ==================== WALL-MOUNTED BASKETBALL HOOP & PICKABLE BASKETBALL ==================== */}
      <group position={PERSONAL_BASKETBALL_HOOP.position} name="personal-hoop">
        {/* Backboard + 4 rim bumper colliders so bricks bounce and swishes drop cleanly through */}
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider
            args={[0.04, 0.34, 0.46]}
            position={[0, 0.06, 0]}
            collisionGroups={WORLD_GROUPS}
          />
          <CuboidCollider args={[0.02, 0.02, 0.22]} position={[-0.52, -0.17, 0]} collisionGroups={WORLD_GROUPS} />
          <CuboidCollider args={[0.22, 0.02, 0.02]} position={[-0.3, -0.17, -0.24]} collisionGroups={WORLD_GROUPS} />
          <CuboidCollider args={[0.22, 0.02, 0.02]} position={[-0.3, -0.17, 0.24]} collisionGroups={WORLD_GROUPS} />
        </RigidBody>
        <mesh position={[0, 0.06, 0]} castShadow>
          <SoftBoxGeometry args={[0.04, 0.64, 0.88]} />
          <ToonMaterial color="#f8fafc" />
        </mesh>
        {/* Red shooter's square */}
        <mesh position={[-0.024, 0.02, 0]}>
          <boxGeometry args={[0.01, 0.24, 0.32]} />
          <meshBasicMaterial color="#ef4444" />
        </mesh>
        <mesh position={[-0.028, 0.02, 0]}>
          <boxGeometry args={[0.01, 0.18, 0.26]} />
          <meshBasicMaterial color="#f8fafc" />
        </mesh>
        {/* Orange rim (sized generously for the basketball) */}
        <mesh position={[-0.3, -0.17, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[0.24, 0.02, 10, 24]} />
          <ToonMaterial color="#f97316" />
        </mesh>
        {/* Stylized white net cone */}
        <mesh position={[-0.3, -0.37, 0]}>
          <cylinderGeometry args={[0.23, 0.15, 0.38, 12, 1, true]} />
          <meshBasicMaterial color="#e2e8f0" wireframe />
        </mesh>
        {/* Mini LED Scoreboard mounted just north of the backboard */}
        <mesh position={[-0.02, 0.08, -0.82]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[0.56, 0.28]} />
          {hoopScoreTexture ? (
            <meshBasicMaterial map={hoopScoreTexture} />
          ) : (
            <meshBasicMaterial color="#111827" />
          )}
        </mesh>
        <ObjectLabel position={[-0.25, 0.56, 0]}>{`Wall Hoop (Score: ${hoopScore})`}</ObjectLabel>
      </group>

      {/* Pickable & throwable basketball */}
      <InteractiveBasketball
        holding={holdingBasketball}
        throwTrigger={basketballThrowTrigger}
        resetTrigger={basketballResetTrigger}
        onPosChange={onBasketballPosChange}
        onScore={onHoopScore}
      />

      {/* ==================== COZY LOUNGE CORNER & VIP PET CUSHION ==================== */}
      {/* Plush Reading Armchair */}
      <group
        position={PERSONAL_LOUNGE_CHAIR.position}
        rotation={[0, -Math.PI * 0.75, 0]}
        name="personal-lounge-chair"
      >
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider
            args={[0.52, 0.48, 0.52]}
            position={[0, 0.48, 0]}
            collisionGroups={WORLD_GROUPS}
          />
        </RigidBody>
        {/* Seat & legs */}
        <mesh position={[0, 0.34, 0]} castShadow receiveShadow>
          <SoftBoxGeometry args={[0.92, 0.28, 0.88]} />
          <ToonMaterial color="#5b4b6e" />
        </mesh>
        {/* Plush backrest */}
        <mesh position={[0, 0.68, -0.34]} castShadow>
          <SoftBoxGeometry args={[0.92, 0.56, 0.22]} />
          <ToonMaterial color="#5b4b6e" />
        </mesh>
        {/* Rolled armrests */}
        <mesh position={[-0.4, 0.52, 0.04]} castShadow>
          <SoftBoxGeometry args={[0.16, 0.32, 0.8]} />
          <ToonMaterial color="#4b3d5c" />
        </mesh>
        <mesh position={[0.4, 0.52, 0.04]} castShadow>
          <SoftBoxGeometry args={[0.16, 0.32, 0.8]} />
          <ToonMaterial color="#4b3d5c" />
        </mesh>
        {/* Accent throw pillow */}
        <mesh position={[0.16, 0.58, -0.18]} rotation={[0.18, -0.25, 0.12]} castShadow>
          <SoftBoxGeometry args={[0.32, 0.28, 0.12]} />
          <ToonMaterial color="#f4a261" />
        </mesh>
      </group>

      {/* Warm Brass Floor Lamp */}
      <group position={PERSONAL_FLOOR_LAMP.position} name="personal-floor-lamp">
        <mesh position={[0, 0.03, 0]} castShadow>
          <cylinderGeometry args={[0.2, 0.22, 0.06, 16]} />
          <ToonMaterial color="#b48a3e" />
        </mesh>
        <mesh position={[0, 0.88, 0]} castShadow>
          <cylinderGeometry args={[0.022, 0.026, 1.7, 10]} />
          <ToonMaterial color="#d4a64a" />
        </mesh>
        {/* Fabric shade */}
        <mesh position={[0, 1.66, 0]} castShadow>
          <cylinderGeometry args={[0.16, 0.26, 0.32, 16]} />
          <ToonMaterial
            color={floorLampOn ? '#fff3d6' : '#64748b'}
            emissive={floorLampOn ? mood.lampColor : '#000000'}
            emissiveIntensity={floorLampOn ? 0.55 : 0}
          />
        </mesh>
        {floorLampOn && (
          <pointLight
            position={[0, 1.55, 0]}
            color={mood.lampColor}
            intensity={1.5}
            distance={6}
            decay={2}
          />
        )}
      </group>

      {/* VIP Pet Cushion (Cat & Dog visit waypoint!) */}
      <group position={PERSONAL_VIP_PET_BED.position} name="personal-vip-pet-bed">
        <mesh position={[0, 0.07, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.46, 0.5, 0.14, 18]} />
          <ToonMaterial color="#c87d55" />
        </mesh>
        <mesh position={[0, 0.13, 0]}>
          <cylinderGeometry args={[0.36, 0.38, 0.06, 16]} />
          <ToonMaterial color="#fde8d7" outline={false} />
        </mesh>
        <ObjectLabel position={[0, 0.42, 0]}>VIP Pet Cushion</ObjectLabel>
      </group>

      {/* ==================== HALLWAY "DO NOT DISTURB" DOOR SIGN ==================== */}
      <group position={PERSONAL_DND_SIGN.position} name="personal-dnd-sign">
        <mesh castShadow>
          <SoftBoxGeometry args={[0.34, 0.18, 0.04]} />
          <ToonMaterial color="#1f2937" />
        </mesh>
        <mesh position={[0, 0, -0.024]}>
          <planeGeometry args={[0.28, 0.12]} />
          <meshBasicMaterial color={dndOn ? '#ef4444' : '#10b981'} />
        </mesh>
        <ObjectLabel position={[0, 0.22, -0.05]}>
          {dndOn ? 'DO NOT DISTURB' : 'Personal Office (Open)'}
        </ObjectLabel>
      </group>
    </group>
  );
}
