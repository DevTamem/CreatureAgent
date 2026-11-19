import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody, interactionGroups } from '@react-three/rapier';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { Agent, SystemMetrics, Task } from '@creature/shared';
import type { WeatherMode } from './environmentConfig.js';
import {
  BREAKROOM_BEANBAGS,
  BREAKROOM_COFFEE,
  BREAKROOM_TV,
  BREAKROOM_WATER_COOLER,
  LAYER,
  PALETTE,
  type BreakroomBeanbagDef
} from './worldConfig.js';
import {
  STATIC_TRANSITION_DURATION_MS,
  TvChannelManager,
  getTvChannelSpec,
  updateStaticNoiseTexture,
  type TvChannelId
} from './tv/TvChannelManager.js';
import { CctvChannel } from './tv/CctvChannel.js';
import { NewsTickerChannel } from './tv/NewsTickerChannel.js';
import { MediaStreamChannel } from './tv/MediaStreamChannel.js';

export {
  PlayerBuffStore,
  playerBuffStore,
  triggerCoffeeMachineInteraction,
  type PlayerBuffSnapshot
} from './navGraph.js';

const WORLD_GROUPS = interactionGroups(LAYER.WORLD, [LAYER.PLAYER]);

const MUG_COLORS = ['#ff8fab', '#ffd166', '#7bdff2', '#95d5b2'] as const;

/**
 * Interactable Breakroom Coffee Maker & Espresso Bar (`breakroom-coffee-1`).
 * Pressing `E` plays the `brew` chime and activates a 30-second `+20%` walk speed buff.
 */
function CoffeeStationModel({ caffeinated = false }: { caffeinated?: boolean }): React.JSX.Element {
  const [w, h, d] = BREAKROOM_COFFEE.size;
  const counterH = 0.82;

  return (
    <RigidBody
      type="fixed"
      position={BREAKROOM_COFFEE.position}
      colliders={false}
      name={BREAKROOM_COFFEE.id}
      userData={{
        testId: `world-${BREAKROOM_COFFEE.id}`,
        interactableId: BREAKROOM_COFFEE.id,
        caffeinated
      }}
    >
      <CuboidCollider
        args={[w / 2, h / 2, d / 2]}
        position={[0, h / 2, 0]}
        collisionGroups={WORLD_GROUPS}
      />
      {/* Wooden cafe counter cabinet */}
      <mesh position={[0, counterH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, counterH, d]} />
        <meshStandardMaterial color={PALETTE.desk} flatShading />
      </mesh>
      {/* Warm countertop slab */}
      <mesh position={[0, counterH + 0.025, 0]} castShadow receiveShadow>
        <boxGeometry args={[w + 0.06, 0.05, d + 0.06]} />
        <meshStandardMaterial color={PALETTE.deskTop} flatShading />
      </mesh>

      {/* Cartoon Espresso Machine Chassis */}
      <group position={[-0.24, counterH + 0.05, -0.04]} name="world-coffee-machine-unit">
        {/* Main body */}
        <mesh position={[0, 0.22, 0]} castShadow>
          <boxGeometry args={[0.48, 0.44, 0.36]} />
          <meshStandardMaterial color="#e63946" flatShading />
        </mesh>
        {/* Upper brushed-metal warmer tray */}
        <mesh position={[0, 0.46, 0]} castShadow>
          <boxGeometry args={[0.5, 0.04, 0.38]} />
          <meshStandardMaterial color="#e5e7eb" flatShading />
        </mesh>
        {/* Grouphead & portafilter spout */}
        <mesh position={[0, 0.25, 0.19]}>
          <cylinderGeometry args={[0.065, 0.055, 0.08, 10]} />
          <meshStandardMaterial color="#374151" flatShading />
        </mesh>
        {/* Drip tray */}
        <mesh position={[0, 0.02, 0.16]}>
          <boxGeometry args={[0.42, 0.04, 0.14]} />
          <meshStandardMaterial color="#4b5563" flatShading />
        </mesh>
        {/* Glowing brew status LED */}
        <mesh position={[0.16, 0.34, 0.185]}>
          <sphereGeometry args={[0.022, 8, 6]} />
          <meshStandardMaterial
            color={caffeinated ? '#34d399' : '#fbbf24'}
            emissive={caffeinated ? '#10b981' : '#f59e0b'}
            emissiveIntensity={0.9}
          />
        </mesh>
        {/* Mug currently brewing under portafilter */}
        <mesh position={[0, 0.095, 0.17]} castShadow>
          <cylinderGeometry args={[0.045, 0.038, 0.11, 10]} />
          <meshStandardMaterial color="#fff4e0" flatShading />
        </mesh>
      </group>

      {/* Ceramic Coffee Mugs arranged on counter */}
      {MUG_COLORS.map((color, idx) => (
        <group
          key={color}
          position={[0.2 + (idx % 2) * 0.18, counterH + 0.105, -0.08 + Math.floor(idx / 2) * 0.18]}
        >
          <mesh castShadow>
            <cylinderGeometry args={[0.045, 0.04, 0.11, 10]} />
            <meshStandardMaterial color={color} flatShading />
          </mesh>
          <mesh position={[0, 0.048, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.038, 10]} />
            <meshBasicMaterial color="#3c1518" />
          </mesh>
        </group>
      ))}

      <Html position={[0, h + 0.35, 0]} center distanceFactor={6} zIndexRange={[10, 0]}>
        <div
          className="world-desk-label"
          data-testid="world-label-breakroom-coffee"
          data-caffeinated={caffeinated ? '1' : '0'}
        >
          <span>☕ Espresso Bar</span>
          <small>{caffeinated ? ' · ⚡ +20% Speed Active' : ' · Press [E] to Brew'}</small>
        </div>
      </Html>
    </RigidBody>
  );
}

/** Cartoon Water Cooler Dispenser (`breakroom-water-cooler-1`). */
function WaterCoolerModel(): React.JSX.Element {
  const [w, h, d] = BREAKROOM_WATER_COOLER.size;
  const standH = 0.86;

  return (
    <RigidBody
      type="fixed"
      position={BREAKROOM_WATER_COOLER.position}
      colliders={false}
      name={BREAKROOM_WATER_COOLER.id}
      userData={{
        testId: `world-${BREAKROOM_WATER_COOLER.id}`,
        propId: BREAKROOM_WATER_COOLER.id
      }}
    >
      <CuboidCollider
        args={[w / 2, h / 2, d / 2]}
        position={[0, h / 2, 0]}
        collisionGroups={WORLD_GROUPS}
      />
      {/* White dispenser cabinet */}
      <mesh position={[0, standH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w * 0.85, standH, d * 0.85]} />
        <meshStandardMaterial color="#f8fafc" flatShading />
      </mesh>
      {/* Recessed tap bay */}
      <mesh position={[0, standH * 0.68, d * 0.43]}>
        <boxGeometry args={[0.24, 0.18, 0.02]} />
        <meshStandardMaterial color="#cbd5e1" flatShading />
      </mesh>
      {/* Cold (blue) and Hot (red) spigots */}
      <mesh position={[-0.06, standH * 0.72, d * 0.45]}>
        <boxGeometry args={[0.035, 0.05, 0.035]} />
        <meshStandardMaterial color="#38bdf8" flatShading />
      </mesh>
      <mesh position={[0.06, standH * 0.72, d * 0.45]}>
        <boxGeometry args={[0.035, 0.05, 0.035]} />
        <meshStandardMaterial color="#ef4444" flatShading />
      </mesh>
      {/* Translucent blue water jug on top */}
      <mesh position={[0, standH + 0.24, 0]} castShadow>
        <cylinderGeometry args={[0.19, 0.17, 0.44, 12]} />
        <meshStandardMaterial
          color="#7dd3fc"
          transparent
          opacity={0.78}
          emissive="#38bdf8"
          emissiveIntensity={0.2}
          flatShading
        />
      </mesh>
    </RigidBody>
  );
}

/** Cozy low-poly beanbag chair where idle creatures lounge (`breakroom-beanbag-1`, `breakroom-beanbag-2`). */
function BeanbagModel({ def }: { def: BreakroomBeanbagDef }): React.JSX.Element {
  const rotY = (def.rotationDeg * Math.PI) / 180;
  return (
    <group
      position={def.position}
      rotation={[0, rotY, 0]}
      name={`world-${def.id}`}
      userData={{
        testId: `world-${def.id}`,
        beanbagId: def.id
      }}
    >
      {/* Squashy beanbag base cushion */}
      <mesh position={[0, def.height * 0.38, 0]} scale={[1, 0.55, 1.05]} castShadow receiveShadow>
        <icosahedronGeometry args={[def.radius, 1]} />
        <meshStandardMaterial color={def.color} flatShading />
      </mesh>
      {/* Seated center dimple cushion */}
      <mesh position={[0, def.height * 0.62, 0.05]} scale={[0.7, 0.28, 0.72]} receiveShadow>
        <sphereGeometry args={[def.radius, 10, 8]} />
        <meshStandardMaterial color={def.accentColor} flatShading />
      </mesh>
      {/* Supportive backrest puff */}
      <mesh position={[0, def.height * 0.85, -def.radius * 0.38]} scale={[0.72, 0.62, 0.55]} castShadow>
        <icosahedronGeometry args={[def.radius * 0.78, 1]} />
        <meshStandardMaterial color={def.color} flatShading />
      </mesh>
    </group>
  );
}

const TV_SCANLINE_OFFSETS = [-0.28, -0.17, -0.06, 0.05, 0.16, 0.27] as const;

export interface BreakroomTvModelProps {
  poweredOn?: boolean;
  channelIndex?: number;
  isStatic?: boolean;
  manager?: TvChannelManager;
  agents?: readonly Agent[];
  tasks?: readonly Task[];
  systemMetrics?: SystemMetrics | null;
  weather?: WeatherMode;
  tvCctvExpanded?: boolean;
}

/**
 * Wall-mounted retro/cartoon television on the Breakroom South wall (`tv-breakroom-1`)
 * at `[5.0, 1.85, 14.85]` facing North (`[0, 0, 0]`) toward the beanbag lounge (P19.1 & P19.2).
 */
export function BreakroomTvModel({
  poweredOn,
  channelIndex,
  isStatic,
  manager: externalManager,
  agents = [],
  tasks = [],
  systemMetrics = null,
  weather = 'clear',
  tvCctvExpanded = false
}: BreakroomTvModelProps): React.JSX.Element {
  const [w, h, d] = BREAKROOM_TV.size;
  const screenW = 1.14;
  const screenH = 0.72;
  const screenCenterX = -0.11;
  const controlPanelX = 0.56;
  const frontZ = -d / 2;
  const cornerRadius = 0.045;

  const internalManagerRef = useRef<TvChannelManager | null>(null);
  if (!internalManagerRef.current || internalManagerRef.current.isDisposed()) {
    internalManagerRef.current = new TvChannelManager(0);
  }
  const manager = externalManager ?? internalManagerRef.current;

  useEffect(() => {
    return () => {
      if (!externalManager && internalManagerRef.current && !internalManagerRef.current.isDisposed()) {
        internalManagerRef.current.dispose();
      }
    };
  }, [externalManager]);

  const resolvedChannelIndex = useMemo(() => {
    if (channelIndex !== undefined) {
      return getTvChannelSpec(channelIndex).index;
    }
    if (poweredOn === false) {
      return 3;
    }
    if (poweredOn === true) {
      return 0;
    }
    return manager.getChannelIndex();
  }, [channelIndex, manager, poweredOn]);

  const channelSpec = getTvChannelSpec(resolvedChannelIndex);
  const effectivePoweredOn = poweredOn !== undefined && channelIndex === undefined
    ? poweredOn
    : channelSpec.poweredOn;

  const [texturesReadyVersion, setTexturesReadyVersion] = useState(0);

  useEffect(() => {
    if (manager.getChannelIndex() !== resolvedChannelIndex) {
      manager.setChannelIndex(resolvedChannelIndex, performance.now(), false);
    }
  }, [manager, resolvedChannelIndex]);

  const staticActive = isStatic ?? manager.isStaticActive();
  const staticNoiseTexture = useMemo(() => manager.getStaticNoiseTexture(), [manager]);
  const staticShaderMaterial = useMemo(() => manager.getStaticShaderMaterial(), [manager]);

  useFrame(({ clock }) => {
    if (!staticActive) return;
    const t = clock.getElapsedTime();
    updateStaticNoiseTexture(staticNoiseTexture, t * 1000);
    if (staticShaderMaterial.uniforms.uTime) {
      staticShaderMaterial.uniforms.uTime.value = t;
    }
  });

  const activeChannelTexture: THREE.Texture | null = useMemo(() => {
    void texturesReadyVersion;
    if (!effectivePoweredOn) return null;
    if (staticActive) return staticNoiseTexture;
    return manager.getChannelTexture(channelSpec.id as TvChannelId);
  }, [
    channelSpec.id,
    effectivePoweredOn,
    manager,
    staticActive,
    staticNoiseTexture,
    texturesReadyVersion
  ]);

  const bumpTexturesReady = useMemo(
    () => () => setTexturesReadyVersion((v) => v + 1),
    []
  );

  return (
    <RigidBody
      type="fixed"
      position={BREAKROOM_TV.position}
      rotation={BREAKROOM_TV.rotation}
      colliders={false}
      name={BREAKROOM_TV.id}
      userData={{
        testId: `world-${BREAKROOM_TV.id}`,
        interactableId: BREAKROOM_TV.id,
        poweredOn: effectivePoweredOn,
        channelIndex: channelSpec.index,
        channelId: channelSpec.id,
        channelLabel: channelSpec.label,
        isStatic: staticActive,
        staticTransitionDurationMs: STATIC_TRANSITION_DURATION_MS,
        size: BREAKROOM_TV.size
      }}
    >
      <CuboidCollider
        args={[w / 2, h / 2, d / 2]}
        position={[0, 0, 0]}
        collisionGroups={WORLD_GROUPS}
      />

      {/* Wall-mounting bracket behind the TV chassis */}
      <mesh position={[0, 0, d / 2 + 0.015]} castShadow>
        <boxGeometry args={[w * 0.55, h * 0.45, 0.04]} />
        <meshStandardMaterial color="#1e293b" flatShading />
      </mesh>

      {/* Main chunky retro charcoal/dark-walnut casing (#2C3E50) */}
      <mesh
        position={[0, 0, 0]}
        castShadow
        receiveShadow
        name="world-tv-casing"
        userData={{ testId: 'world-tv-casing', color: '#2C3E50' }}
      >
        <boxGeometry args={[w - cornerRadius, h - cornerRadius, d]} />
        <meshStandardMaterial color="#2C3E50" flatShading />
      </mesh>

      {/* Inner beveled bezel frame (#34495E) */}
      <mesh
        position={[0, 0, frontZ - 0.004]}
        castShadow
        name="world-tv-bezel"
        userData={{ testId: 'world-tv-bezel', color: '#34495E' }}
      >
        <boxGeometry args={[w - 0.06, h - 0.06, 0.024]} />
        <meshStandardMaterial color="#34495E" flatShading />
      </mesh>

      {/* Rounded corner bumpers along the four vertical edges */}
      {(
        [
          [-w / 2 + cornerRadius / 2, -d / 2 + cornerRadius / 2],
          [w / 2 - cornerRadius / 2, -d / 2 + cornerRadius / 2],
          [-w / 2 + cornerRadius / 2, d / 2 - cornerRadius / 2],
          [w / 2 - cornerRadius / 2, d / 2 - cornerRadius / 2]
        ] as const
      ).map(([cx, cz], idx) => (
        <mesh
          key={`corner-${idx}`}
          position={[cx, 0, cz]}
          name={`world-tv-corner-${idx}`}
          castShadow
        >
          <cylinderGeometry args={[cornerRadius, cornerRadius, h - cornerRadius, 10]} />
          <meshStandardMaterial color="#2C3E50" flatShading />
        </mesh>
      ))}

      {/* Subtly curved forward display screen glass with active channel rendering & scanlines */}
      <group
        position={[screenCenterX, 0, frontZ - 0.018]}
        name="world-tv-screen-group"
        userData={{
          testId: 'world-tv-screen-group',
          poweredOn: effectivePoweredOn,
          channelIndex: channelSpec.index,
          channelId: channelSpec.id,
          isStatic: staticActive
        }}
      >
        {/* Display pane facing North (-Z) bound to active channel texture */}
        <mesh
          rotation={[0, Math.PI, 0]}
          name="world-tv-screen"
          userData={{
            testId: 'world-tv-screen',
            poweredOn: effectivePoweredOn,
            channelIndex: channelSpec.index,
            channelId: channelSpec.id,
            channelLabel: channelSpec.label,
            isStatic: staticActive,
            hasTexture: activeChannelTexture !== null,
            emissive: effectivePoweredOn ? channelSpec.emissiveColor : '#0f172a'
          }}
        >
          <planeGeometry args={[screenW, screenH]} />
          <meshStandardMaterial
            key={`${channelSpec.id}-${staticActive ? 'static' : 'live'}-${activeChannelTexture ? 'tex' : 'notex'}`}
            map={activeChannelTexture}
            emissiveMap={activeChannelTexture}
            color={
              effectivePoweredOn
                ? activeChannelTexture
                  ? '#ffffff'
                  : channelSpec.baseColor
                : '#090d16'
            }
            emissive={effectivePoweredOn ? channelSpec.emissiveColor : '#0f172a'}
            emissiveIntensity={effectivePoweredOn ? (staticActive ? 0.85 : 0.55) : 0.08}
            roughness={0.2}
            metalness={0.1}
          />
        </mesh>

        {/* Channel 1: Live CCTV Surveillance Feed (`512x288` WebGLRenderTarget + green HUD) */}
        <CctvChannel
          active={(effectivePoweredOn && !staticActive && channelSpec.id === 'cctv') || Boolean(tvCctvExpanded)}
          manager={manager}
          screenWidth={screenW}
          screenHeight={screenH}
          trackedCount={Math.max(4, agents.length + tasks.length)}
          onPipelineReady={bumpTexturesReady}
          expanded={tvCctvExpanded}
        />

        {/* Channel 2: AI Office Parody News Network (`512x288` 2D CanvasTexture ticker) */}
        <NewsTickerChannel
          active={effectivePoweredOn && !staticActive && channelSpec.id === 'news'}
          manager={manager}
          screenWidth={screenW}
          screenHeight={screenH}
          agents={agents}
          tasks={tasks}
          systemMetrics={systemMetrics}
          weather={weather}
          onPipelineReady={bumpTexturesReady}
        />

        {/* Channel 3: Lo-Fi Chill / Cartoon Media Stream (`512x288` synthwave visualizer) */}
        <MediaStreamChannel
          active={effectivePoweredOn && !staticActive && channelSpec.id === 'lofi'}
          manager={manager}
          screenWidth={screenW}
          screenHeight={screenH}
          onPipelineReady={bumpTexturesReady}
        />

        {/* 150ms White-Noise Static Burst Shader Plane during channel switching */}
        {staticActive && (
          <mesh
            rotation={[0, Math.PI, 0]}
            position={[0, 0, -0.004]}
            name="world-tv-static-burst"
            material={staticShaderMaterial}
            userData={{
              testId: 'world-tv-static-burst',
              isStatic: true,
              durationMs: STATIC_TRANSITION_DURATION_MS
            }}
          >
            <planeGeometry args={[screenW, screenH]} />
          </mesh>
        )}

        {/* Subtly curved forward glass bulge overlay */}
        <mesh
          position={[0, 0, -0.006]}
          scale={[screenW * 0.5, screenH * 0.5, 0.022]}
          name="world-tv-screen-glass"
          userData={{ testId: 'world-tv-screen-glass' }}
        >
          <sphereGeometry args={[1, 16, 12]} />
          <meshStandardMaterial
            color={effectivePoweredOn ? '#bae6fd' : '#334155'}
            emissive={effectivePoweredOn ? '#7dd3fc' : '#000000'}
            emissiveIntensity={effectivePoweredOn ? 0.22 : 0}
            transparent
            opacity={0.26}
            roughness={0.12}
          />
        </mesh>

        {/* Horizontal CRT scanline sheen bars across the screen */}
        <group position={[0, 0, -0.014]} name="world-tv-scanlines">
          {TV_SCANLINE_OFFSETS.map((yOff, idx) => (
            <mesh key={idx} position={[0, yOff, 0]} rotation={[0, Math.PI, 0]}>
              <planeGeometry args={[screenW - 0.06, 0.016]} />
              <meshBasicMaterial
                color={effectivePoweredOn ? '#e0f2fe' : '#1e293b'}
                transparent
                opacity={effectivePoweredOn ? 0.24 : 0.08}
              />
            </mesh>
          ))}
        </group>
      </group>

      {/* Retro Control Panel: rotary channel/volume dials, speaker grille, and power indicator LED */}
      <group
        position={[controlPanelX, 0, frontZ - 0.018]}
        name="world-tv-controls"
        userData={{
          testId: 'world-tv-controls',
          poweredOn: effectivePoweredOn,
          channelIndex: channelSpec.index
        }}
      >
        {/* Control panel recessed backing plate */}
        <mesh position={[0, 0, 0.003]}>
          <boxGeometry args={[0.2, screenH, 0.01]} />
          <meshStandardMaterial color="#1e293b" flatShading />
        </mesh>

        {/* Upper rotary channel dial knob */}
        <mesh
          position={[0, 0.21, -0.018]}
          rotation={[Math.PI / 2, channelSpec.index * (Math.PI / 2), 0]}
          name="world-tv-channel-knob"
          userData={{
            testId: 'world-tv-channel-knob',
            channelIndex: channelSpec.index
          }}
          castShadow
        >
          <cylinderGeometry args={[0.052, 0.058, 0.036, 14]} />
          <meshStandardMaterial color="#d9a066" flatShading />
        </mesh>
        {/* Channel dial pointer notch */}
        <mesh position={[0, 0.23, -0.038]}>
          <boxGeometry args={[0.014, 0.038, 0.01]} />
          <meshBasicMaterial color="#fff4e0" />
        </mesh>

        {/* Lower rotary volume tuner knob */}
        <mesh
          position={[0, 0.05, -0.016]}
          rotation={[Math.PI / 2, 0, 0]}
          name="world-tv-volume-knob"
          userData={{ testId: 'world-tv-volume-knob' }}
          castShadow
        >
          <cylinderGeometry args={[0.042, 0.048, 0.032, 12]} />
          <meshStandardMaterial color="#cbd5e1" flatShading />
        </mesh>

        {/* Retro horizontal speaker grille slots */}
        {[-0.08, -0.13, -0.18].map((gy, idx) => (
          <mesh key={idx} position={[0, gy, -0.004]}>
            <boxGeometry args={[0.14, 0.018, 0.008]} />
            <meshStandardMaterial color="#0f172a" flatShading />
          </mesh>
        ))}

        {/* Glowing power indicator LED (green when ON, dim red in standby) */}
        <mesh
          position={[0, -0.28, -0.012]}
          name="world-tv-power-led"
          userData={{
            testId: 'world-tv-power-led',
            poweredOn: effectivePoweredOn,
            ledState: effectivePoweredOn ? 'on' : 'standby',
            color: effectivePoweredOn ? '#22c55e' : '#991b1b'
          }}
        >
          <sphereGeometry args={[0.022, 10, 8]} />
          <meshStandardMaterial
            color={effectivePoweredOn ? '#22c55e' : '#991b1b'}
            emissive={effectivePoweredOn ? '#16a34a' : '#7f1d1d'}
            emissiveIntensity={effectivePoweredOn ? 0.95 : 0.35}
          />
        </mesh>
      </group>

      {/* Two angled chrome bunny-ear antenna rods perched on the top bezel */}
      <group
        position={[0, h / 2, 0]}
        name="world-tv-antenna"
        userData={{ testId: 'world-tv-antenna', rodCount: 2 }}
      >
        {/* Chrome swivel base dome */}
        <mesh position={[0, 0.02, 0]} castShadow>
          <cylinderGeometry args={[0.07, 0.09, 0.05, 12]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.7} roughness={0.25} flatShading />
        </mesh>
        {/* Left angled chrome antenna rod */}
        <group position={[-0.03, 0.04, 0]} rotation={[0, 0, 0.46]} name="world-tv-antenna-rod-left">
          <mesh position={[0, 0.24, 0]} castShadow>
            <cylinderGeometry args={[0.01, 0.014, 0.48, 8]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.85} roughness={0.18} />
          </mesh>
          <mesh position={[0, 0.49, 0]}>
            <sphereGeometry args={[0.022, 8, 6]} />
            <meshStandardMaterial color="#f8fafc" metalness={0.9} roughness={0.15} />
          </mesh>
        </group>
        {/* Right angled chrome antenna rod */}
        <group position={[0.03, 0.04, 0]} rotation={[0, 0, -0.46]} name="world-tv-antenna-rod-right">
          <mesh position={[0, 0.24, 0]} castShadow>
            <cylinderGeometry args={[0.01, 0.014, 0.48, 8]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.85} roughness={0.18} />
          </mesh>
          <mesh position={[0, 0.49, 0]}>
            <sphereGeometry args={[0.022, 8, 6]} />
            <meshStandardMaterial color="#f8fafc" metalness={0.9} roughness={0.15} />
          </mesh>
        </group>
      </group>

      <Html position={[0, h / 2 + 0.56, 0]} center distanceFactor={6} zIndexRange={[10, 0]}>
        <div
          className="world-desk-label"
          data-testid="world-label-breakroom-tv"
          data-powered-on={effectivePoweredOn ? '1' : '0'}
          data-channel-id={channelSpec.id}
          data-channel-index={String(channelSpec.index)}
        >
          <span>📺 Breakroom TV</span>
          <small>
            {effectivePoweredOn
              ? ` · ${channelSpec.label} · Change Channel (E)`
              : ' · Turn On TV (E)'}
          </small>
        </div>
      </Html>
    </RigidBody>
  );
}

export interface BreakroomPropsProps {
  caffeinated?: boolean;
  tvPoweredOn?: boolean;
  tvChannelIndex?: number;
  tvIsStatic?: boolean;
  agents?: readonly Agent[];
  tasks?: readonly Task[];
  systemMetrics?: SystemMetrics | null;
  weather?: WeatherMode;
  tvCctvExpanded?: boolean;
}

export function BreakroomProps({
  caffeinated = false,
  tvPoweredOn = true,
  tvChannelIndex,
  tvIsStatic,
  agents = [],
  tasks = [],
  systemMetrics = null,
  weather = 'clear',
  tvCctvExpanded = false
}: BreakroomPropsProps): React.JSX.Element {
  return (
    <group
      name="world-breakroom-props"
      userData={{
        testId: 'world-breakroom-props',
        beanbagCount: BREAKROOM_BEANBAGS.length,
        caffeinated,
        tvPoweredOn,
        tvChannelIndex: tvChannelIndex ?? (tvPoweredOn ? 0 : 3),
        tvCctvExpanded
      }}
    >
      <CoffeeStationModel caffeinated={caffeinated} />
      <WaterCoolerModel />
      <BreakroomTvModel
        poweredOn={tvPoweredOn}
        channelIndex={tvChannelIndex}
        isStatic={tvIsStatic}
        agents={agents}
        tasks={tasks}
        systemMetrics={systemMetrics}
        weather={weather}
        tvCctvExpanded={tvCctvExpanded}
      />
      {BREAKROOM_BEANBAGS.map((beanbag) => (
        <BeanbagModel key={beanbag.id} def={beanbag} />
      ))}
    </group>
  );
}
