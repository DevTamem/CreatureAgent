import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody, interactionGroups } from '@react-three/rapier';
import * as THREE from 'three';
import { ObjectLabel } from './ObjectLabel.js';
import type { Agent, SystemMetrics, Task } from '@creature/shared';
import type { WeatherMode } from './environmentConfig.js';
import {
  BREAKROOM_ARCADE_MACHINES,
  BREAKROOM_BEANBAGS,
  BREAKROOM_COFFEE,
  BREAKROOM_NEON_SIGN,
  BREAKROOM_TV,
  BREAKROOM_VENDING_MACHINE,
  BREAKROOM_WATER_COOLER,
  LAYER,
  PALETTE,
  type BreakroomArcadeMachineDef,
  type BreakroomBeanbagDef,
  type VendingSnackItem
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
import { OUTLINE_THICKNESS, SoftBoxGeometry, ToonMaterial, ToonPart } from './toon/toonStyle.js';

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
        <SoftBoxGeometry args={[w, counterH, d]} />
        <ToonMaterial  color={PALETTE.desk} />
      </mesh>
      {/* Warm countertop slab */}
      <mesh position={[0, counterH + 0.025, 0]} castShadow receiveShadow>
        <SoftBoxGeometry args={[w + 0.06, 0.05, d + 0.06]} />
        <ToonMaterial  color={PALETTE.deskTop} />
      </mesh>

      {/* Cartoon Espresso Machine Chassis */}
      <group position={[-0.24, counterH + 0.05, -0.04]} name="world-coffee-machine-unit">
        {/* Main body */}
        <mesh position={[0, 0.22, 0]} castShadow>
          <SoftBoxGeometry args={[0.48, 0.44, 0.36]} />
          <ToonMaterial  color="#e63946" />
        </mesh>
        {/* Upper brushed-metal warmer tray */}
        <mesh position={[0, 0.46, 0]} castShadow>
          <SoftBoxGeometry args={[0.5, 0.04, 0.38]} />
          <ToonMaterial  color="#e5e7eb" />
        </mesh>
        {/* Grouphead & portafilter spout */}
        <mesh position={[0, 0.25, 0.19]}>
          <cylinderGeometry args={[0.065, 0.055, 0.08, 20]} />
          <ToonMaterial  color="#374151" />
        </mesh>
        {/* Drip tray */}
        <mesh position={[0, 0.02, 0.16]}>
          <SoftBoxGeometry args={[0.42, 0.04, 0.14]} />
          <ToonMaterial  color="#4b5563" />
        </mesh>
        {/* Glowing brew status LED */}
        <mesh position={[0.16, 0.34, 0.185]}>
          <sphereGeometry args={[0.022, 16, 12]} />
          <ToonMaterial 
            color={caffeinated ? '#34d399' : '#fbbf24'}
            emissive={caffeinated ? '#10b981' : '#f59e0b'}
            emissiveIntensity={0.9} outline={false} />
        </mesh>
        {/* Mug currently brewing under portafilter */}
        <mesh position={[0, 0.095, 0.17]} castShadow>
          <cylinderGeometry args={[0.045, 0.038, 0.11, 20]} />
          <ToonMaterial  color="#fff4e0" />
        </mesh>
      </group>

      {/* Ceramic Coffee Mugs arranged on counter */}
      {MUG_COLORS.map((color, idx) => (
        <group
          key={color}
          position={[0.2 + (idx % 2) * 0.18, counterH + 0.105, -0.08 + Math.floor(idx / 2) * 0.18]}
        >
          <mesh castShadow>
            <cylinderGeometry args={[0.045, 0.04, 0.11, 20]} />
            <ToonMaterial  color={color} />
          </mesh>
          <mesh position={[0, 0.048, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.038, 10]} />
            <meshBasicMaterial color="#3c1518" />
          </mesh>
        </group>
      ))}

      <ObjectLabel
        position={[0, h + 0.35, 0]}
        data-testid="world-label-breakroom-coffee"
        data-caffeinated={caffeinated ? '1' : '0'}
      >
        <span>☕ Espresso Bar</span>
        <small>{caffeinated ? ' · ⚡ +20% Speed Active' : ' · Press [E] to Brew'}</small>
      </ObjectLabel>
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
        <SoftBoxGeometry args={[w * 0.85, standH, d * 0.85]} />
        <ToonMaterial  color="#f8fafc" />
      </mesh>
      {/* Recessed tap bay */}
      <mesh position={[0, standH * 0.68, d * 0.43]}>
        <SoftBoxGeometry args={[0.24, 0.18, 0.02]} />
        <ToonMaterial  color="#cbd5e1" />
      </mesh>
      {/* Cold (blue) and Hot (red) spigots */}
      <mesh position={[-0.06, standH * 0.72, d * 0.45]}>
        <SoftBoxGeometry args={[0.035, 0.05, 0.035]} />
        <ToonMaterial  color="#38bdf8" />
      </mesh>
      <mesh position={[0.06, standH * 0.72, d * 0.45]}>
        <SoftBoxGeometry args={[0.035, 0.05, 0.035]} />
        <ToonMaterial  color="#ef4444" />
      </mesh>
      {/* Translucent blue water jug on top */}
      <mesh position={[0, standH + 0.24, 0]} castShadow>
        <cylinderGeometry args={[0.19, 0.17, 0.44, 20]} />
        <ToonMaterial 
          color="#7dd3fc"
          transparent
          opacity={0.78}
          emissive="#38bdf8"
          emissiveIntensity={0.2} outline={false} />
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
        <ToonMaterial  color={def.color} />
      </mesh>
      {/* Seated center dimple cushion */}
      <mesh position={[0, def.height * 0.62, 0.05]} scale={[0.7, 0.28, 0.72]} receiveShadow>
        <sphereGeometry args={[def.radius, 16, 12]} />
        <ToonMaterial  color={def.accentColor} />
      </mesh>
      {/* Supportive backrest puff */}
      <mesh position={[0, def.height * 0.85, -def.radius * 0.38]} scale={[0.72, 0.62, 0.55]} castShadow>
        <icosahedronGeometry args={[def.radius * 0.78, 1]} />
        <ToonMaterial  color={def.color} />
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
  lofiStationLabel?: string;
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
  tvCctvExpanded = false,
  lofiStationLabel = 'LOFI GIRL'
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
        <SoftBoxGeometry args={[w * 0.55, h * 0.45, 0.04]} />
        <ToonMaterial  color="#1e293b" />
      </mesh>

      {/* Main chunky retro charcoal/dark-walnut casing (#2C3E50) */}
      <mesh
        position={[0, 0, 0]}
        castShadow
        receiveShadow
        name="world-tv-casing"
        userData={{ testId: 'world-tv-casing', color: '#2C3E50' }}
      >
        <SoftBoxGeometry args={[w - cornerRadius, h - cornerRadius, d]} />
        <ToonMaterial  color="#2C3E50" />
      </mesh>

      {/* Inner beveled bezel frame (#34495E) */}
      <mesh
        position={[0, 0, frontZ - 0.004]}
        castShadow
        name="world-tv-bezel"
        userData={{ testId: 'world-tv-bezel', color: '#34495E' }}
      >
        <SoftBoxGeometry args={[w - 0.06, h - 0.06, 0.024]} />
        <ToonMaterial  color="#34495E" />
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
          <cylinderGeometry args={[cornerRadius, cornerRadius, h - cornerRadius, 20]} />
          <ToonMaterial  color="#2C3E50" />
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
          <ToonMaterial 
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
            emissiveIntensity={effectivePoweredOn ? (staticActive ? 0.85 : 0.55) : 0.08} outline={false} />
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

        {/* Channel 3: Cozy Lounge / Lo-Fi Media Stream (`512x288` fireplace lounge) */}
        <MediaStreamChannel
          active={effectivePoweredOn && !staticActive && channelSpec.id === 'lofi'}
          manager={manager}
          screenWidth={screenW}
          screenHeight={screenH}
          stationLabel={lofiStationLabel}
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
          <ToonMaterial 
            color={effectivePoweredOn ? '#bae6fd' : '#334155'}
            emissive={effectivePoweredOn ? '#7dd3fc' : '#000000'}
            emissiveIntensity={effectivePoweredOn ? 0.22 : 0}
            transparent
            opacity={0.26} outline={false} />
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
          <SoftBoxGeometry args={[0.2, screenH, 0.01]} />
          <ToonMaterial  color="#1e293b" />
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
          <cylinderGeometry args={[0.052, 0.058, 0.036, 20]} />
          <ToonMaterial  color="#d9a066" />
        </mesh>
        {/* Channel dial pointer notch */}
        <mesh position={[0, 0.23, -0.038]}>
          <SoftBoxGeometry args={[0.014, 0.038, 0.01]} />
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
          <cylinderGeometry args={[0.042, 0.048, 0.032, 20]} />
          <ToonMaterial  color="#cbd5e1" />
        </mesh>

        {/* Retro horizontal speaker grille slots */}
        {[-0.08, -0.13, -0.18].map((gy, idx) => (
          <mesh key={idx} position={[0, gy, -0.004]}>
            <SoftBoxGeometry args={[0.14, 0.018, 0.008]} />
            <ToonMaterial  color="#0f172a" />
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
          <sphereGeometry args={[0.022, 16, 12]} />
          <ToonMaterial 
            color={effectivePoweredOn ? '#22c55e' : '#991b1b'}
            emissive={effectivePoweredOn ? '#16a34a' : '#7f1d1d'}
            emissiveIntensity={effectivePoweredOn ? 0.95 : 0.35} outline={false} />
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
          <cylinderGeometry args={[0.07, 0.09, 0.05, 20]} />
          <ToonMaterial  color="#94a3b8" />
        </mesh>
        {/* Left angled chrome antenna rod */}
        <group position={[-0.03, 0.04, 0]} rotation={[0, 0, 0.46]} name="world-tv-antenna-rod-left">
          <mesh position={[0, 0.24, 0]} castShadow>
            <cylinderGeometry args={[0.01, 0.014, 0.48, 20]} />
            <ToonMaterial  color="#e2e8f0" outline={false} />
          </mesh>
          <mesh position={[0, 0.49, 0]}>
            <sphereGeometry args={[0.022, 16, 12]} />
            <ToonMaterial  color="#f8fafc" outline={false} />
          </mesh>
        </group>
        {/* Right angled chrome antenna rod */}
        <group position={[0.03, 0.04, 0]} rotation={[0, 0, -0.46]} name="world-tv-antenna-rod-right">
          <mesh position={[0, 0.24, 0]} castShadow>
            <cylinderGeometry args={[0.01, 0.014, 0.48, 20]} />
            <ToonMaterial  color="#e2e8f0" outline={false} />
          </mesh>
          <mesh position={[0, 0.49, 0]}>
            <sphereGeometry args={[0.022, 16, 12]} />
            <ToonMaterial  color="#f8fafc" outline={false} />
          </mesh>
        </group>
      </group>

      <ObjectLabel
        position={[0, h / 2 + 0.56, 0]}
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
      </ObjectLabel>
    </RigidBody>
  );
}

/**
 * Cartoon toon-shaded retro Arcade Cabinet (`breakroom-arcade-1` / `breakroom-arcade-2`).
 * Pressing `E` opens the playable mini-game overlay (Neon Snake / Pixel Breaker).
 */
function ArcadeMachineModel({ def }: { def: BreakroomArcadeMachineDef }): React.JSX.Element {
  const [w, h, d] = def.size;
  const spriteRef = useRef<THREE.Mesh>(null);
  const pulseRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (spriteRef.current) {
      if (def.game === 'snake') {
        spriteRef.current.position.x = Math.sin(t * 2.1) * 0.14;
        spriteRef.current.position.y = 1.32 + Math.cos(t * 3.0) * 0.08;
      } else {
        spriteRef.current.position.x = Math.sin(t * 2.6) * 0.14;
        spriteRef.current.position.y = 1.24 + Math.abs(Math.sin(t * 3.4)) * 0.14;
      }
    }
    if (pulseRef.current) {
      const s = 1 + Math.sin(t * 4) * 0.08;
      pulseRef.current.scale.set(s, s, 1);
    }
  });

  return (
    <RigidBody
      type="fixed"
      position={def.position}
      rotation={[0, def.rotationY, 0]}
      colliders={false}
      name={def.id}
      userData={{
        testId: `world-${def.id}`,
        interactableId: def.id,
        arcadeGame: def.game
      }}
    >
      <CuboidCollider
        args={[w / 2, h / 2, d / 2]}
        position={[0, h / 2, 0]}
        collisionGroups={WORLD_GROUPS}
      />

      {/* Lower cabinet pedestal */}
      <ToonPart
        color={def.cabinetColor}
        outlineThickness={OUTLINE_THICKNESS.prop}
        position={[0, 0.48, -0.02]}
        receiveShadow
      >
        <SoftBoxGeometry args={[w, 0.96, d - 0.06]} />
      </ToonPart>

      {/* Recessed coin door */}
      <ToonPart
        color="#1e293b"
        outlineThickness={OUTLINE_THICKNESS.prop}
        position={[0, 0.42, d / 2 - 0.03]}
      >
        <SoftBoxGeometry args={[0.32, 0.38, 0.04]} />
      </ToonPart>
      {/* Glowing coin return slots */}
      {[-0.07, 0.07].map((cx) => (
        <mesh key={cx} position={[cx, 0.46, d / 2 - 0.005]}>
          <boxGeometry args={[0.05, 0.08, 0.01]} />
          <ToonMaterial
            color="#f59e0b"
            emissive="#f59e0b"
            emissiveIntensity={0.7}
            outline={false}
          />
        </mesh>
      ))}

      {/* Angled control deck */}
      <ToonPart
        color="#1e293b"
        outlineThickness={OUTLINE_THICKNESS.prop}
        position={[0, 0.98, 0.12]}
        rotation={[0.14, 0, 0]}
      >
        <SoftBoxGeometry args={[w + 0.04, 0.1, 0.36]} />
      </ToonPart>

      {/* Arcade Joystick (left) + 3 Colorful Buttons (right) */}
      <group position={[-0.18, 1.05, 0.15]} rotation={[0.14, 0, 0]}>
        <ToonPart color="#94a3b8" outline={false} position={[0, 0.04, 0]}>
          <cylinderGeometry args={[0.012, 0.012, 0.08, 12]} />
        </ToonPart>
        <ToonPart color={def.accentColor} outlineThickness={0.012} position={[0, 0.09, 0]}>
          <sphereGeometry args={[0.028, 14, 12]} />
        </ToonPart>
      </group>
      {[
        { x: 0.08, z: 0.16, color: '#ef4444' },
        { x: 0.16, z: 0.13, color: '#22c55e' },
        { x: 0.24, z: 0.16, color: '#eab308' }
      ].map((btn) => (
        <mesh key={btn.x} position={[btn.x, 1.04, btn.z]} rotation={[0.14, 0, 0]}>
          <cylinderGeometry args={[0.024, 0.026, 0.025, 14]} />
          <ToonMaterial color={btn.color} outline={false} />
        </mesh>
      ))}

      {/* Upper monitor housing */}
      <ToonPart
        color={def.cabinetColor}
        outlineThickness={OUTLINE_THICKNESS.prop}
        position={[0, 1.38, -0.06]}
      >
        <SoftBoxGeometry args={[w, 0.72, d - 0.14]} />
      </ToonPart>

      {/* Monitor bezel */}
      <ToonPart
        color="#0f172a"
        outlineThickness={OUTLINE_THICKNESS.prop}
        position={[0, 1.34, d / 2 - 0.12]}
        rotation={[-0.14, 0, 0]}
      >
        <SoftBoxGeometry args={[w - 0.1, 0.52, 0.06]} />
      </ToonPart>

      {/* Glowing CRT Screen */}
      <mesh position={[0, 1.34, d / 2 - 0.085]} rotation={[-0.14, 0, 0]}>
        <planeGeometry args={[w - 0.2, 0.4]} />
        <ToonMaterial
          color="#020617"
          emissive={def.accentColor}
          emissiveIntensity={0.22}
          outline={false}
        />
      </mesh>

      {/* Animated attract-mode sprite on the CRT */}
      <mesh ref={spriteRef} position={[0, 1.32, d / 2 - 0.078]} rotation={[-0.14, 0, 0]}>
        <boxGeometry args={[0.09, 0.06, 0.01]} />
        <ToonMaterial
          color={def.accentColor}
          emissive={def.accentColor}
          emissiveIntensity={1.1}
          outline={false}
        />
      </mesh>
      <mesh ref={pulseRef} position={[0, 1.21, d / 2 - 0.078]} rotation={[-0.14, 0, 0]}>
        <boxGeometry args={[0.2, 0.03, 0.01]} />
        <ToonMaterial
          color={def.marqueeColor}
          emissive={def.marqueeColor}
          emissiveIntensity={0.9}
          outline={false}
        />
      </mesh>

      {/* Top Marquee Canopy & Glowing Sign */}
      <ToonPart
        color={def.cabinetColor}
        outlineThickness={OUTLINE_THICKNESS.prop}
        position={[0, 1.78, 0.02]}
      >
        <SoftBoxGeometry args={[w + 0.02, 0.2, d - 0.02]} />
      </ToonPart>
      <mesh position={[0, 1.78, d / 2 + 0.015]} rotation={[0.1, 0, 0]}>
        <planeGeometry args={[w - 0.08, 0.13]} />
        <ToonMaterial
          color={def.marqueeColor}
          emissive={def.marqueeColor}
          emissiveIntensity={1.0}
          outline={false}
        />
      </mesh>
    </RigidBody>
  );
}

const SNACK_SHELF_COLORS = [
  ['#34d399', '#fbbf24', '#f472b6', '#60a5fa'],
  ['#fb7185', '#a78bfa', '#38bdf8', '#facc15'],
  ['#4ade80', '#f97316', '#e879f9', '#2dd4bf']
] as const;

/**
 * Interactable Snack & Drink Vending Machine (`breakroom-vending-1`) along the Breakroom West wall.
 * Pressing `[E]` dispenses a random snack/drink and grants a 20-second `+15%` Sugar Rush walk boost.
 */
function VendingMachineModel({
  sugarRush = false,
  lastSnack = null
}: {
  sugarRush?: boolean;
  lastSnack?: VendingSnackItem | null;
}): React.JSX.Element {
  const [d, h, w] = BREAKROOM_VENDING_MACHINE.size;

  return (
    <RigidBody
      type="fixed"
      position={BREAKROOM_VENDING_MACHINE.position}
      colliders={false}
      name={BREAKROOM_VENDING_MACHINE.id}
      userData={{
        testId: `world-${BREAKROOM_VENDING_MACHINE.id}`,
        interactableId: BREAKROOM_VENDING_MACHINE.id,
        sugarRush
      }}
    >
      <CuboidCollider
        args={[d / 2, h / 2, w / 2]}
        position={[0, h / 2, 0]}
        collisionGroups={WORLD_GROUPS}
      />
      {/* Main retro-teal chassis */}
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <SoftBoxGeometry args={[d, h, w]} />
        <ToonMaterial color="#0f766e" />
      </mesh>
      {/* Top accent header */}
      <mesh position={[0.02, h - 0.11, 0]} castShadow>
        <SoftBoxGeometry args={[d + 0.02, 0.2, w + 0.02]} />
        <ToonMaterial color="#fbbf24" />
      </mesh>
      {/* Recessed dark display bay */}
      <mesh position={[d / 2 - 0.06, 1.18, -0.1]}>
        <SoftBoxGeometry args={[0.12, 0.96, 0.68]} />
        <ToonMaterial color="#0f172a" />
      </mesh>
      {/* 3 shelves of colorful cans and snack packs */}
      {SNACK_SHELF_COLORS.map((row, rowIdx) => (
        <group key={rowIdx} position={[d / 2 - 0.03, 1.48 - rowIdx * 0.28, -0.1]}>
          {/* Shelf lip */}
          <mesh position={[0.01, -0.07, 0]}>
            <SoftBoxGeometry args={[0.08, 0.02, 0.64]} />
            <ToonMaterial color="#cbd5e1" outline={false} />
          </mesh>
          {row.map((color, colIdx) => (
            <mesh key={colIdx} position={[0.01, 0.01, -0.22 + colIdx * 0.145]} castShadow>
              {rowIdx === 0 ? (
                <cylinderGeometry args={[0.036, 0.036, 0.11, 14]} />
              ) : (
                <SoftBoxGeometry args={[0.055, 0.12, 0.095]} />
              )}
              <ToonMaterial color={color} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Warm interior glow strip */}
      <mesh position={[d / 2 - 0.005, 1.65, -0.1]}>
        <SoftBoxGeometry args={[0.015, 0.03, 0.64]} />
        <ToonMaterial color="#fef08a" emissive="#fde047" emissiveIntensity={1.1} outline={false} />
      </mesh>
      {/* Translucent glass front pane */}
      <mesh position={[d / 2 + 0.005, 1.18, -0.1]}>
        <SoftBoxGeometry args={[0.015, 0.96, 0.68]} />
        <ToonMaterial color="#bae6fd" transparent opacity={0.22} outline={false} />
      </mesh>
      {/* Keypad & glowing selection panel on the right */}
      <mesh position={[d / 2 + 0.01, 1.18, 0.36]}>
        <SoftBoxGeometry args={[0.03, 0.56, 0.16]} />
        <ToonMaterial color="#1e293b" />
      </mesh>
      <mesh position={[d / 2 + 0.028, 1.32, 0.36]}>
        <SoftBoxGeometry args={[0.01, 0.1, 0.11]} />
        <ToonMaterial
          color={sugarRush ? '#34d399' : '#38bdf8'}
          emissive={sugarRush ? '#10b981' : '#0ea5e9'}
          emissiveIntensity={0.9}
          outline={false}
        />
      </mesh>
      {/* Bottom dispenser bay & drop flap */}
      <mesh position={[d / 2 - 0.03, 0.38, -0.02]}>
        <SoftBoxGeometry args={[0.1, 0.28, 0.72]} />
        <ToonMaterial color="#1e293b" />
      </mesh>
      {lastSnack && (
        <mesh position={[d / 2 + 0.01, 0.34, -0.02]} castShadow>
          <SoftBoxGeometry args={[0.08, 0.09, 0.12]} />
          <ToonMaterial color={lastSnack.color} emissive={lastSnack.color} emissiveIntensity={0.25} />
        </mesh>
      )}

      <ObjectLabel
        position={[0, h + 0.32, 0]}
        data-testid="world-label-breakroom-vending"
        data-sugar-rush={sugarRush ? '1' : '0'}
      >
        <span>🥤 Snack &amp; Drink Machine</span>
        <small>
          {lastSnack && sugarRush
            ? ` · ${lastSnack.emoji} ${lastSnack.label} (+15% Boost!)`
            : ' · Press [E] for Snack'}
        </small>
      </ObjectLabel>
    </RigidBody>
  );
}

/** Warm coffee-cup icon + "CAFE" neon sign mounted on the Breakroom West wall. */
function NeonCafeSignModel(): React.JSX.Element {
  const neonTexture = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#18181b';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Outer rounded neon border
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 8;
      ctx.shadowColor = '#f43f5e';
      ctx.shadowBlur = 18;
      ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36);

      // Cute glowing coffee cup icon on the left
      ctx.strokeStyle = '#fde047';
      ctx.shadowColor = '#f59e0b';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.roundRect(64, 102, 74, 68, [4, 4, 24, 24]);
      ctx.stroke();
      // Cup handle
      ctx.beginPath();
      ctx.arc(140, 132, 18, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
      // Steam lines
      ctx.beginPath();
      ctx.moveTo(86, 86);
      ctx.quadraticCurveTo(78, 70, 90, 56);
      ctx.moveTo(114, 86);
      ctx.quadraticCurveTo(106, 70, 118, 56);
      ctx.stroke();

      // "CAFE" neon lettering
      ctx.fillStyle = '#fffbeb';
      ctx.shadowColor = '#fb923c';
      ctx.shadowBlur = 22;
      ctx.font = 'bold 92px sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText('CAFE', 194, 134);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);

  useEffect(() => {
    return () => {
      neonTexture?.dispose();
    };
  }, [neonTexture]);

  const [d, h, w] = BREAKROOM_NEON_SIGN.size;

  return (
    <group
      position={BREAKROOM_NEON_SIGN.position}
      rotation={[0, BREAKROOM_NEON_SIGN.rotationY, 0]}
      name={BREAKROOM_NEON_SIGN.id}
      userData={{ testId: `world-${BREAKROOM_NEON_SIGN.id}` }}
    >
      {/* Dark acrylic backing board */}
      <mesh castShadow>
        <SoftBoxGeometry args={[w, h, d]} />
        <ToonMaterial color="#18181b" />
      </mesh>
      {/* Glowing neon face */}
      <mesh position={[0, 0, d / 2 + 0.004]}>
        <planeGeometry args={[w - 0.06, h - 0.06]} />
        {neonTexture ? (
          <meshStandardMaterial
            map={neonTexture}
            emissiveMap={neonTexture}
            emissive="#ffffff"
            emissiveIntensity={0.85}
            roughness={0.4}
          />
        ) : (
          <ToonMaterial color="#fb7185" emissive="#f43f5e" emissiveIntensity={0.8} outline={false} />
        )}
      </mesh>
    </group>
  );
}

export interface BreakroomPropsProps {
  caffeinated?: boolean;
  sugarRush?: boolean;
  lastVendingSnack?: VendingSnackItem | null;
  tvPoweredOn?: boolean;
  tvChannelIndex?: number;
  tvIsStatic?: boolean;
  agents?: readonly Agent[];
  tasks?: readonly Task[];
  systemMetrics?: SystemMetrics | null;
  weather?: WeatherMode;
  tvCctvExpanded?: boolean;
  lofiStationLabel?: string;
}

export function BreakroomProps({
  caffeinated = false,
  sugarRush = false,
  lastVendingSnack = null,
  tvPoweredOn = true,
  tvChannelIndex,
  tvIsStatic,
  agents = [],
  tasks = [],
  systemMetrics = null,
  weather = 'clear',
  tvCctvExpanded = false,
  lofiStationLabel = 'LOFI GIRL'
}: BreakroomPropsProps): React.JSX.Element {
  return (
    <group
      name="world-breakroom-props"
      userData={{
        testId: 'world-breakroom-props',
        beanbagCount: BREAKROOM_BEANBAGS.length,
        caffeinated,
        sugarRush,
        tvPoweredOn,
        tvChannelIndex: tvChannelIndex ?? (tvPoweredOn ? 0 : 3),
        tvCctvExpanded
      }}
    >
      <CoffeeStationModel caffeinated={caffeinated} />
      <VendingMachineModel sugarRush={sugarRush} lastSnack={lastVendingSnack} />
      <NeonCafeSignModel />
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
        lofiStationLabel={lofiStationLabel}
      />
      {BREAKROOM_BEANBAGS.map((beanbag) => (
        <BeanbagModel key={beanbag.id} def={beanbag} />
      ))}
      {BREAKROOM_ARCADE_MACHINES.map((machine) => (
        <ArcadeMachineModel key={machine.id} def={machine} />
      ))}
    </group>
  );
}
