/**
 * Phase 21.3: Procedural 3D Workstation Desk Accessories
 * Renders low-poly procedural desk plants, toys, mechanical keyboards,
 * framed curated developer posters, and 3D editable sticky notes.
 */
import React, { useEffect, useMemo } from 'react';
import type {
  DeskAccessories as DeskAccessoriesType,
  DeskKeyboard,
  DeskPlant,
  DeskPoster,
  DeskStickyNote,
  DeskToy
} from '@creature/shared';
import { DESK_ANCHORS, type Workstation } from '../worldConfig.js';
import { resolveDeskAccessories } from '../workstationBinding.js';
import { getPosterTexture } from './posterTextures.js';
import { createStickyNoteTexture } from './StickyNoteTexture.js';

/* -------------------------------------------------------------------------- */
/*                                Desk Plants                                 */
/* -------------------------------------------------------------------------- */

export function DeskPlantSlot({ plant }: { plant: DeskPlant }): React.JSX.Element | null {
  if (plant === 'none') return null;

  return (
    <group
      position={DESK_ANCHORS.plant}
      name="world-desk-plant"
      userData={{ testId: 'world-desk-plant', plant }}
    >
      {plant === 'bonsai_tree' && (
        <group>
          {/* Ceramic shallow planter pot */}
          <mesh position={[0, 0.035, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.13, 0.1, 0.07, 8]} />
            <meshStandardMaterial color="#1e293b" flatShading roughness={0.6} />
          </mesh>
          {/* Soil surface */}
          <mesh position={[0, 0.068, 0]}>
            <cylinderGeometry args={[0.12, 0.12, 0.008, 8]} />
            <meshStandardMaterial color="#451a03" flatShading />
          </mesh>
          {/* Gnarled trunk */}
          <mesh position={[0, 0.12, 0]} rotation={[0.08, 0.2, 0.12]} castShadow>
            <cylinderGeometry args={[0.024, 0.036, 0.11, 6]} />
            <meshStandardMaterial color="#78350f" flatShading roughness={0.8} />
          </mesh>
          <mesh position={[0.03, 0.18, 0]} rotation={[-0.15, -0.3, -0.22]} castShadow>
            <cylinderGeometry args={[0.018, 0.024, 0.08, 6]} />
            <meshStandardMaterial color="#78350f" flatShading roughness={0.8} />
          </mesh>
          {/* Foliage clusters */}
          <mesh position={[-0.03, 0.22, 0.02]} castShadow>
            <icosahedronGeometry args={[0.075, 0]} />
            <meshStandardMaterial color="#15803d" flatShading />
          </mesh>
          <mesh position={[0.07, 0.21, -0.02]} castShadow>
            <icosahedronGeometry args={[0.06, 0]} />
            <meshStandardMaterial color="#166534" flatShading />
          </mesh>
          <mesh position={[0.01, 0.27, 0]} castShadow>
            <icosahedronGeometry args={[0.055, 0]} />
            <meshStandardMaterial color="#22c55e" flatShading />
          </mesh>
        </group>
      )}

      {plant === 'succulent_pot' && (
        <group>
          {/* Hexagonal ceramic saucer */}
          <mesh position={[0, 0.025, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.11, 0.08, 0.05, 6]} />
            <meshStandardMaterial color="#f8fafc" flatShading roughness={0.4} />
          </mesh>
          {/* Soil */}
          <mesh position={[0, 0.048, 0]}>
            <cylinderGeometry args={[0.095, 0.095, 0.006, 6]} />
            <meshStandardMaterial color="#573012" flatShading />
          </mesh>
          {/* Rosette fleshy leaves */}
          {[0, 60, 120, 180, 240, 300].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            return (
              <mesh
                key={deg}
                position={[Math.cos(rad) * 0.045, 0.065, Math.sin(rad) * 0.045]}
                rotation={[0.35 * Math.sin(rad), -rad, 0.35 * Math.cos(rad)]}
                castShadow
              >
                <coneGeometry args={[0.028, 0.06, 5]} />
                <meshStandardMaterial color="#14b8a6" flatShading />
              </mesh>
            );
          })}
          {/* Center heart rosette */}
          <mesh position={[0, 0.075, 0]} castShadow>
            <dodecahedronGeometry args={[0.035, 0]} />
            <meshStandardMaterial color="#86efac" flatShading />
          </mesh>
        </group>
      )}

      {plant === 'cactus_terrace' && (
        <group>
          {/* Miniature terracotta pot */}
          <mesh position={[0, 0.045, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.09, 0.065, 0.09, 8]} />
            <meshStandardMaterial color="#ea580c" flatShading roughness={0.7} />
          </mesh>
          {/* Column cactus main body */}
          <mesh position={[0, 0.15, 0]} castShadow>
            <cylinderGeometry args={[0.05, 0.05, 0.15, 8]} />
            <meshStandardMaterial color="#16a34a" flatShading />
          </mesh>
          {/* Side arm left */}
          <mesh position={[-0.05, 0.16, 0]} rotation={[0, 0, 0.6]} castShadow>
            <cylinderGeometry args={[0.022, 0.022, 0.06, 6]} />
            <meshStandardMaterial color="#15803d" flatShading />
          </mesh>
          {/* Side arm right */}
          <mesh position={[0.05, 0.18, 0]} rotation={[0, 0, -0.6]} castShadow>
            <cylinderGeometry args={[0.02, 0.02, 0.05, 6]} />
            <meshStandardMaterial color="#15803d" flatShading />
          </mesh>
          {/* Bright pink desert flower on top */}
          <mesh position={[0, 0.235, 0]}>
            <dodecahedronGeometry args={[0.028, 0]} />
            <meshStandardMaterial color="#ec4899" flatShading />
          </mesh>
        </group>
      )}

      {plant === 'terrarium_globe' && (
        <group>
          {/* Stone base disc */}
          <mesh position={[0, 0.015, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.09, 0.1, 0.03, 8]} />
            <meshStandardMaterial color="#475569" flatShading roughness={0.8} />
          </mesh>
          {/* Moss mound inside */}
          <mesh position={[0, 0.045, 0]}>
            <sphereGeometry args={[0.065, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color="#65a30d" flatShading />
          </mesh>
          {/* Tiny quartz crystal */}
          <mesh position={[0.02, 0.06, 0.01]} rotation={[0.1, 0.3, 0.15]}>
            <coneGeometry args={[0.016, 0.045, 5]} />
            <meshStandardMaterial color="#c084fc" emissive="#c084fc" emissiveIntensity={0.3} />
          </mesh>
          {/* Transparent glass sphere dome */}
          <mesh position={[0, 0.11, 0]}>
            <sphereGeometry args={[0.11, 14, 10]} />
            <meshStandardMaterial
              color="#e0f2fe"
              transparent
              opacity={0.35}
              roughness={0.1}
              metalness={0.1}
            />
          </mesh>
        </group>
      )}
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/*                                 Desk Toys                                  */
/* -------------------------------------------------------------------------- */

export function DeskToySlot({ toy }: { toy: DeskToy }): React.JSX.Element | null {
  if (toy === 'none') return null;

  return (
    <group
      position={DESK_ANCHORS.toy}
      name="world-desk-toy"
      userData={{ testId: 'world-desk-toy', toy }}
    >
      {toy === 'mini_duck' && (
        <group>
          {/* Yellow duck body */}
          <mesh position={[0, 0.055, 0]} castShadow>
            <sphereGeometry args={[0.065, 8, 6]} />
            <meshStandardMaterial color="#fbbf24" roughness={0.3} />
          </mesh>
          {/* Head */}
          <mesh position={[0, 0.11, 0.03]} castShadow>
            <sphereGeometry args={[0.042, 8, 6]} />
            <meshStandardMaterial color="#fbbf24" roughness={0.3} />
          </mesh>
          {/* Orange beak */}
          <mesh position={[0, 0.105, 0.075]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.018, 0.035, 6]} />
            <meshStandardMaterial color="#f97316" />
          </mesh>
          {/* Tiny black bead eyes */}
          <mesh position={[-0.024, 0.12, 0.055]}>
            <sphereGeometry args={[0.007, 4, 4]} />
            <meshBasicMaterial color="#0f172a" />
          </mesh>
          <mesh position={[0.024, 0.12, 0.055]}>
            <sphereGeometry args={[0.007, 4, 4]} />
            <meshBasicMaterial color="#0f172a" />
          </mesh>
        </group>
      )}

      {toy === 'newtons_cradle' && (
        <group>
          {/* Base plate */}
          <mesh position={[0, 0.01, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.18, 0.016, 0.11]} />
            <meshStandardMaterial color="#1e293b" roughness={0.5} />
          </mesh>
          {/* 2 Chrome frame arch posts */}
          <mesh position={[-0.075, 0.08, 0]}>
            <boxGeometry args={[0.008, 0.13, 0.09]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.2} />
          </mesh>
          <mesh position={[0.075, 0.08, 0]}>
            <boxGeometry args={[0.008, 0.13, 0.09]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.2} />
          </mesh>
          {/* 5 Suspended metallic ball bearings */}
          {[-0.048, -0.024, 0, 0.024, 0.048].map((x, idx) => (
            <group key={idx}>
              {/* String */}
              <mesh position={[x, 0.08, 0]}>
                <cylinderGeometry args={[0.001, 0.001, 0.07, 4]} />
                <meshBasicMaterial color="#cbd5e1" />
              </mesh>
              {/* Chrome ball */}
              <mesh position={[x, 0.045, 0]} castShadow>
                <sphereGeometry args={[0.014, 8, 6]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.1} />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {toy === 'retro_robot' && (
        <group>
          {/* Boxy torso */}
          <mesh position={[0, 0.075, 0]} castShadow>
            <boxGeometry args={[0.085, 0.09, 0.06]} />
            <meshStandardMaterial color="#0284c7" flatShading roughness={0.4} />
          </mesh>
          {/* Head */}
          <mesh position={[0, 0.15, 0]} castShadow>
            <boxGeometry args={[0.065, 0.055, 0.055]} />
            <meshStandardMaterial color="#0284c7" flatShading roughness={0.4} />
          </mesh>
          {/* Eyes */}
          <mesh position={[-0.018, 0.155, 0.03]}>
            <sphereGeometry args={[0.008, 6, 4]} />
            <meshStandardMaterial color="#facc15" emissive="#facc15" emissiveIntensity={0.6} />
          </mesh>
          <mesh position={[0.018, 0.155, 0.03]}>
            <sphereGeometry args={[0.008, 6, 4]} />
            <meshStandardMaterial color="#facc15" emissive="#facc15" emissiveIntensity={0.6} />
          </mesh>
          {/* Antenna */}
          <mesh position={[0, 0.19, 0]}>
            <cylinderGeometry args={[0.004, 0.004, 0.03, 6]} />
            <meshStandardMaterial color="#94a3b8" />
          </mesh>
          <mesh position={[0, 0.21, 0]}>
            <sphereGeometry args={[0.01, 6, 6]} />
            <meshStandardMaterial color="#ef4444" />
          </mesh>
          {/* Arms & Legs */}
          <mesh position={[-0.052, 0.075, 0]}>
            <boxGeometry args={[0.018, 0.07, 0.02]} />
            <meshStandardMaterial color="#64748b" />
          </mesh>
          <mesh position={[0.052, 0.075, 0]}>
            <boxGeometry args={[0.018, 0.07, 0.02]} />
            <meshStandardMaterial color="#64748b" />
          </mesh>
          <mesh position={[-0.024, 0.018, 0]}>
            <boxGeometry args={[0.025, 0.035, 0.035]} />
            <meshStandardMaterial color="#334155" />
          </mesh>
          <mesh position={[0.024, 0.018, 0]}>
            <boxGeometry args={[0.025, 0.035, 0.035]} />
            <meshStandardMaterial color="#334155" />
          </mesh>
        </group>
      )}

      {toy === 'lava_lamp' && (
        <group>
          {/* Tapered metallic base */}
          <mesh position={[0, 0.03, 0]} castShadow>
            <cylinderGeometry args={[0.045, 0.06, 0.06, 8]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.7} roughness={0.3} />
          </mesh>
          {/* Translucent glass cylinder bottle */}
          <mesh position={[0, 0.13, 0]}>
            <cylinderGeometry args={[0.036, 0.044, 0.15, 8]} />
            <meshStandardMaterial
              color="#f43f5e"
              transparent
              opacity={0.45}
              roughness={0.1}
            />
          </mesh>
          {/* Glowing wax blobs */}
          <mesh position={[0, 0.09, 0]}>
            <sphereGeometry args={[0.022, 8, 6]} />
            <meshStandardMaterial color="#fb7185" emissive="#fb7185" emissiveIntensity={0.8} />
          </mesh>
          <mesh position={[0.008, 0.14, 0]}>
            <sphereGeometry args={[0.016, 8, 6]} />
            <meshStandardMaterial color="#fb7185" emissive="#fb7185" emissiveIntensity={0.9} />
          </mesh>
          {/* Top metal cone cap */}
          <mesh position={[0, 0.22, 0]} castShadow>
            <coneGeometry args={[0.038, 0.04, 8]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.7} roughness={0.3} />
          </mesh>
        </group>
      )}
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/*                              Custom Keyboards                              */
/* -------------------------------------------------------------------------- */

export function DeskKeyboardSlot({
  keyboard
}: {
  keyboard: DeskKeyboard;
}): React.JSX.Element {
  return (
    <group
      position={DESK_ANCHORS.keyboard}
      rotation={[0, Math.PI, 0]}
      name="world-desk-keyboard"
      userData={{ testId: 'world-desk-keyboard', keyboard }}
    >
      {keyboard === 'default_office' && (
        <group>
          {/* Slim dark keyboard base */}
          <mesh position={[0, 0.012, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.45, 0.024, 0.15]} />
            <meshStandardMaterial color="#1e293b" roughness={0.6} />
          </mesh>
          {/* Matte keycap block */}
          <mesh position={[0, 0.025, 0]}>
            <boxGeometry args={[0.43, 0.008, 0.13]} />
            <meshStandardMaterial color="#334155" roughness={0.5} />
          </mesh>
        </group>
      )}

      {keyboard === 'pastel_mechanical' && (
        <group>
          {/* Soft lavender case */}
          <mesh position={[0, 0.015, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.46, 0.03, 0.16]} />
            <meshStandardMaterial color="#c084fc" roughness={0.4} />
          </mesh>
          {/* Mint green alphanumeric rows */}
          <mesh position={[0, 0.032, 0.015]}>
            <boxGeometry args={[0.42, 0.012, 0.08]} />
            <meshStandardMaterial color="#a7f3d0" roughness={0.5} />
          </mesh>
          {/* Cream function & modifier rows */}
          <mesh position={[0, 0.032, -0.045]}>
            <boxGeometry args={[0.42, 0.012, 0.03]} />
            <meshStandardMaterial color="#fef3c7" roughness={0.5} />
          </mesh>
          {/* Lavender spacebar accent */}
          <mesh position={[0, 0.038, 0.055]}>
            <boxGeometry args={[0.16, 0.01, 0.02]} />
            <meshStandardMaterial color="#d8b4fe" roughness={0.4} />
          </mesh>
        </group>
      )}

      {keyboard === 'cyber_rgb_split' && (
        <group>
          {/* Left angled half */}
          <group position={[-0.13, 0, 0]} rotation={[0, 0.18, 0]}>
            {/* Glowing cyan RGB underglow base */}
            <mesh position={[0, 0.005, 0]}>
              <boxGeometry args={[0.205, 0.01, 0.155]} />
              <meshStandardMaterial
                color="#06b6d4"
                emissive="#06b6d4"
                emissiveIntensity={0.85}
              />
            </mesh>
            {/* Carbon chassis */}
            <mesh position={[0, 0.016, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.195, 0.022, 0.145]} />
              <meshStandardMaterial color="#0f172a" roughness={0.3} />
            </mesh>
            {/* Keycaps */}
            <mesh position={[0, 0.03, 0]}>
              <boxGeometry args={[0.175, 0.01, 0.125]} />
              <meshStandardMaterial color="#1e293b" roughness={0.5} />
            </mesh>
          </group>

          {/* Right angled half */}
          <group position={[0.13, 0, 0]} rotation={[0, -0.18, 0]}>
            {/* Glowing magenta RGB underglow base */}
            <mesh position={[0, 0.005, 0]}>
              <boxGeometry args={[0.205, 0.01, 0.155]} />
              <meshStandardMaterial
                color="#d946ef"
                emissive="#d946ef"
                emissiveIntensity={0.85}
              />
            </mesh>
            {/* Carbon chassis */}
            <mesh position={[0, 0.016, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.195, 0.022, 0.145]} />
              <meshStandardMaterial color="#0f172a" roughness={0.3} />
            </mesh>
            {/* Keycaps */}
            <mesh position={[0, 0.03, 0]}>
              <boxGeometry args={[0.175, 0.01, 0.125]} />
              <meshStandardMaterial color="#1e293b" roughness={0.5} />
            </mesh>
          </group>
        </group>
      )}

      {keyboard === 'retro_beige_terminal' && (
        <group>
          {/* Thick 1980s mechanical beige chassis */}
          <mesh position={[0, 0.022, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.48, 0.044, 0.19]} />
            <meshStandardMaterial color="#d6c7b2" roughness={0.7} />
          </mesh>
          {/* Light beige alphanumeric keyblock */}
          <mesh position={[-0.065, 0.046, 0]}>
            <boxGeometry args={[0.31, 0.012, 0.15]} />
            <meshStandardMaterial color="#f5f0eb" roughness={0.6} />
          </mesh>
          {/* Slate grey numpad block */}
          <mesh position={[0.155, 0.046, 0]}>
            <boxGeometry args={[0.11, 0.012, 0.15]} />
            <meshStandardMaterial color="#78716c" roughness={0.6} />
          </mesh>
          {/* Vintage red badge logo */}
          <mesh position={[-0.2, 0.045, -0.07]}>
            <boxGeometry args={[0.022, 0.005, 0.016]} />
            <meshStandardMaterial color="#dc2626" />
          </mesh>
        </group>
      )}
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/*                                Wall Posters                                */
/* -------------------------------------------------------------------------- */

/**
 * Calculates world-space position and rotation to pin workstation posters cleanly
 * against the office walls instead of floating in front of workstations.
 */
export function getWorkstationPosterWallTransform(ws: Workstation): {
  position: [number, number, number];
  rotation: [number, number, number];
} {
  switch (ws.deskId) {
    case 'desk-1':
      // Solid north wall section behind desk-1 (west of window at X = -4)
      return { position: [-5.8, 1.85, -5.96], rotation: [0, 0, 0] };
    case 'desk-2':
      // Solid north wall section east of patio doorway (between doorway and east window)
      return { position: [2.05, 1.85, -5.96], rotation: [0, 0, 0] };
    case 'desk-3':
      // Solid north wall section east of window at X = 4
      return { position: [5.8, 1.85, -5.96], rotation: [0, 0, 0] };
    case 'desk-4':
      // South wall section directly behind desk-4 (facing into office -Z)
      return { position: [-4.0, 1.85, 5.96], rotation: [0, Math.PI, 0] };
    default: {
      const [x, , z] = ws.position;
      const dNorth = Math.abs(z - (-6));
      const dSouth = Math.abs(z - 6);
      const dWest = Math.abs(x - (-7));
      const dEast = Math.abs(x - 7);
      const minD = Math.min(dNorth, dSouth, dWest, dEast);

      if (minD === dNorth) {
        return { position: [Math.max(-6.2, Math.min(6.2, x)), 1.85, -5.96], rotation: [0, 0, 0] };
      } else if (minD === dSouth) {
        return { position: [Math.max(-6.2, Math.min(6.2, x)), 1.85, 5.96], rotation: [0, Math.PI, 0] };
      } else if (minD === dWest) {
        return { position: [-6.96, 1.85, Math.max(-5.2, Math.min(5.2, z))], rotation: [0, Math.PI / 2, 0] };
      } else {
        return { position: [6.96, 1.85, Math.max(-5.2, Math.min(5.2, z))], rotation: [0, -Math.PI / 2, 0] };
      }
    }
  }
}

/**
 * Resolves local transform within the workstation group so the poster sits pinned
 * on the office wall in world space. Falls back to default anchor when workstation is omitted.
 */
export function resolvePosterLocalTransform(ws?: Workstation): {
  position: readonly [number, number, number];
  rotation: readonly [number, number, number];
} {
  if (!ws) {
    return {
      position: DESK_ANCHORS.poster,
      rotation: [0, Math.PI, 0]
    };
  }

  const wall = getWorkstationPosterWallTransform(ws);
  const [wx, wy, wz] = wall.position;
  const [, wrot] = wall.rotation;
  const [px, , pz] = ws.position;
  const rot = (ws.rotationDeg * Math.PI) / 180;
  const dx = wx - px;
  const dz = wz - pz;
  const lx = dx * Math.cos(rot) - dz * Math.sin(rot);
  const lz = dx * Math.sin(rot) + dz * Math.cos(rot);

  return {
    position: [lx, wy, lz],
    rotation: [0, wrot - rot, 0]
  };
}

export function DeskPosterSlot({
  poster,
  position = DESK_ANCHORS.poster,
  rotation = [0, Math.PI, 0]
}: {
  poster: DeskPoster;
  position?: readonly [number, number, number];
  rotation?: readonly [number, number, number];
}): React.JSX.Element | null {
  if (poster === 'none') return null;

  const texture = useMemo(() => getPosterTexture(poster), [poster]);

  return (
    <group
      position={position}
      rotation={rotation}
      name="world-desk-poster"
      userData={{ testId: 'world-desk-poster', poster }}
    >
      {/* Outer frame */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[0.54, 0.74, 0.02]} />
        <meshStandardMaterial
          color={
            poster === 'pixel_mountains'
              ? '#78350f'
              : poster === 'git_push'
                ? '#f8fafc'
                : '#0f172a'
          }
          roughness={0.5}
        />
      </mesh>
      {/* Poster artwork canvas surface (facing outward from wall) */}
      <mesh position={[0, 0, 0.011]}>
        <planeGeometry args={[0.5, 0.7]} />
        {texture ? (
          <meshBasicMaterial map={texture} />
        ) : (
          <meshStandardMaterial color="#334155" />
        )}
      </mesh>
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/*                            3D Sticky Note Slot                             */
/* -------------------------------------------------------------------------- */

export function DeskStickyNoteSlot({
  stickyNote
}: {
  stickyNote?: DeskStickyNote;
}): React.JSX.Element | null {
  if (!stickyNote) return null;

  const text = stickyNote.text ?? '';
  const color = stickyNote.color ?? '#fef08a';

  const manager = useMemo(() => createStickyNoteTexture(text, color), []);

  useEffect(() => {
    manager.update(text, color);
  }, [manager, text, color]);

  useEffect(() => {
    return () => {
      manager.dispose();
    };
  }, [manager]);

  return (
    <group
      position={DESK_ANCHORS.stickyNote}
      rotation={[0, Math.PI, 0.05]}
      name="world-desk-sticky-note"
      userData={{
        testId: 'world-desk-sticky-note',
        text,
        color
      }}
    >
      {/* Paper note square: 0.18m x 0.18m (facing creature -Z) */}
      <mesh position={[0, 0, 0.002]} castShadow receiveShadow>
        <planeGeometry args={[0.18, 0.18]} />
        <meshBasicMaterial map={manager.texture} />
      </mesh>
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/*                       Composite Desk Accessories                           */
/* -------------------------------------------------------------------------- */

export interface DeskAccessoriesProps {
  accessories?: Partial<DeskAccessoriesType> | null;
  ws?: Workstation;
}

export function DeskAccessories({
  accessories,
  ws
}: DeskAccessoriesProps): React.JSX.Element {
  const resolved = useMemo(
    () => resolveDeskAccessories(accessories),
    [accessories]
  );
  const posterTransform = useMemo(() => resolvePosterLocalTransform(ws), [ws]);

  return (
    <group
      name="world-desk-accessories"
      userData={{ testId: 'world-desk-accessories' }}
    >
      <DeskPlantSlot plant={resolved.plant} />
      <DeskToySlot toy={resolved.toy} />
      <DeskKeyboardSlot keyboard={resolved.keyboard} />
      <DeskPosterSlot
        poster={resolved.poster}
        position={posterTransform.position}
        rotation={posterTransform.rotation}
      />
      {resolved.stickyNote && (
        <DeskStickyNoteSlot stickyNote={resolved.stickyNote} />
      )}
    </group>
  );
}

export const DeskAccessoriesModel = DeskAccessories;
