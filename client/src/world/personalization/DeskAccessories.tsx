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
import { SoftBoxGeometry, ToonMaterial } from '../toon/toonStyle.js';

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
            <cylinderGeometry args={[0.13, 0.1, 0.07, 20]} />
            <ToonMaterial  color="#1e293b" />
          </mesh>
          {/* Soil surface */}
          <mesh position={[0, 0.068, 0]}>
            <cylinderGeometry args={[0.12, 0.12, 0.008, 20]} />
            <ToonMaterial  color="#451a03" />
          </mesh>
          {/* Gnarled trunk */}
          <mesh position={[0, 0.12, 0]} rotation={[0.08, 0.2, 0.12]} castShadow>
            <cylinderGeometry args={[0.024, 0.036, 0.11, 20]} />
            <ToonMaterial  color="#78350f" />
          </mesh>
          <mesh position={[0.03, 0.18, 0]} rotation={[-0.15, -0.3, -0.22]} castShadow>
            <cylinderGeometry args={[0.018, 0.024, 0.08, 20]} />
            <ToonMaterial  color="#78350f" outline={false} />
          </mesh>
          {/* Foliage clusters */}
          <mesh position={[-0.03, 0.22, 0.02]} castShadow>
            <icosahedronGeometry args={[0.075, 2]} />
            <ToonMaterial  color="#15803d" />
          </mesh>
          <mesh position={[0.07, 0.21, -0.02]} castShadow>
            <icosahedronGeometry args={[0.06, 2]} />
            <ToonMaterial  color="#166534" />
          </mesh>
          <mesh position={[0.01, 0.27, 0]} castShadow>
            <icosahedronGeometry args={[0.055, 2]} />
            <ToonMaterial  color="#22c55e" />
          </mesh>
        </group>
      )}

      {plant === 'succulent_pot' && (
        <group>
          {/* Hexagonal ceramic saucer */}
          <mesh position={[0, 0.025, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.11, 0.08, 0.05, 20]} />
            <ToonMaterial  color="#f8fafc" />
          </mesh>
          {/* Soil */}
          <mesh position={[0, 0.048, 0]}>
            <cylinderGeometry args={[0.095, 0.095, 0.006, 20]} />
            <ToonMaterial  color="#573012" />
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
                <coneGeometry args={[0.028, 0.06, 20]} />
                <ToonMaterial  color="#14b8a6" />
              </mesh>
            );
          })}
          {/* Center heart rosette */}
          <mesh position={[0, 0.075, 0]} castShadow>
            <dodecahedronGeometry args={[0.035, 0]} />
            <ToonMaterial  color="#86efac" />
          </mesh>
        </group>
      )}

      {plant === 'cactus_terrace' && (
        <group>
          {/* Miniature terracotta pot */}
          <mesh position={[0, 0.045, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.09, 0.065, 0.09, 20]} />
            <ToonMaterial  color="#ea580c" />
          </mesh>
          {/* Column cactus main body */}
          <mesh position={[0, 0.15, 0]} castShadow>
            <cylinderGeometry args={[0.05, 0.05, 0.15, 20]} />
            <ToonMaterial  color="#16a34a" />
          </mesh>
          {/* Side arm left */}
          <mesh position={[-0.05, 0.16, 0]} rotation={[0, 0, 0.6]} castShadow>
            <cylinderGeometry args={[0.022, 0.022, 0.06, 20]} />
            <ToonMaterial  color="#15803d" outline={false} />
          </mesh>
          {/* Side arm right */}
          <mesh position={[0.05, 0.18, 0]} rotation={[0, 0, -0.6]} castShadow>
            <cylinderGeometry args={[0.02, 0.02, 0.05, 20]} />
            <ToonMaterial  color="#15803d" outline={false} />
          </mesh>
          {/* Bright pink desert flower on top */}
          <mesh position={[0, 0.235, 0]}>
            <dodecahedronGeometry args={[0.028, 0]} />
            <ToonMaterial  color="#ec4899" />
          </mesh>
        </group>
      )}

      {plant === 'terrarium_globe' && (
        <group>
          {/* Stone base disc */}
          <mesh position={[0, 0.015, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.09, 0.1, 0.03, 20]} />
            <ToonMaterial  color="#475569" />
          </mesh>
          {/* Moss mound inside */}
          <mesh position={[0, 0.045, 0]}>
            <sphereGeometry args={[0.065, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <ToonMaterial  color="#65a30d" />
          </mesh>
          {/* Tiny quartz crystal */}
          <mesh position={[0.02, 0.06, 0.01]} rotation={[0.1, 0.3, 0.15]}>
            <coneGeometry args={[0.016, 0.045, 20]} />
            <ToonMaterial  color="#c084fc" emissive="#c084fc" emissiveIntensity={0.3} outline={false} />
          </mesh>
          {/* Transparent glass sphere dome */}
          <mesh position={[0, 0.11, 0]}>
            <sphereGeometry args={[0.11, 16, 12]} />
            <ToonMaterial 
              color="#e0f2fe"
              transparent
              opacity={0.35} outline={false} />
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
            <sphereGeometry args={[0.065, 16, 12]} />
            <ToonMaterial  color="#fbbf24" />
          </mesh>
          {/* Head */}
          <mesh position={[0, 0.11, 0.03]} castShadow>
            <sphereGeometry args={[0.042, 16, 12]} />
            <ToonMaterial  color="#fbbf24" />
          </mesh>
          {/* Orange beak */}
          <mesh position={[0, 0.105, 0.075]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.018, 0.035, 20]} />
            <ToonMaterial  color="#f97316" />
          </mesh>
          {/* Tiny black bead eyes */}
          <mesh position={[-0.024, 0.12, 0.055]}>
            <sphereGeometry args={[0.007, 16, 12]} />
            <meshBasicMaterial color="#0f172a" />
          </mesh>
          <mesh position={[0.024, 0.12, 0.055]}>
            <sphereGeometry args={[0.007, 16, 12]} />
            <meshBasicMaterial color="#0f172a" />
          </mesh>
        </group>
      )}

      {toy === 'newtons_cradle' && (
        <group>
          {/* Base plate */}
          <mesh position={[0, 0.01, 0]} castShadow receiveShadow>
            <SoftBoxGeometry args={[0.18, 0.016, 0.11]} />
            <ToonMaterial  color="#1e293b" />
          </mesh>
          {/* 2 Chrome frame arch posts */}
          <mesh position={[-0.075, 0.08, 0]}>
            <SoftBoxGeometry args={[0.008, 0.13, 0.09]} />
            <ToonMaterial  color="#94a3b8" />
          </mesh>
          <mesh position={[0.075, 0.08, 0]}>
            <SoftBoxGeometry args={[0.008, 0.13, 0.09]} />
            <ToonMaterial  color="#94a3b8" />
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
                <sphereGeometry args={[0.014, 16, 12]} />
                <ToonMaterial  color="#cbd5e1" outline={false} />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {toy === 'retro_robot' && (
        <group>
          {/* Boxy torso */}
          <mesh position={[0, 0.075, 0]} castShadow>
            <SoftBoxGeometry args={[0.085, 0.09, 0.06]} />
            <ToonMaterial  color="#0284c7" />
          </mesh>
          {/* Head */}
          <mesh position={[0, 0.15, 0]} castShadow>
            <SoftBoxGeometry args={[0.065, 0.055, 0.055]} />
            <ToonMaterial  color="#0284c7" />
          </mesh>
          {/* Eyes */}
          <mesh position={[-0.018, 0.155, 0.03]}>
            <sphereGeometry args={[0.008, 16, 12]} />
            <ToonMaterial  color="#facc15" emissive="#facc15" emissiveIntensity={0.6} outline={false} />
          </mesh>
          <mesh position={[0.018, 0.155, 0.03]}>
            <sphereGeometry args={[0.008, 16, 12]} />
            <ToonMaterial  color="#facc15" emissive="#facc15" emissiveIntensity={0.6} outline={false} />
          </mesh>
          {/* Antenna */}
          <mesh position={[0, 0.19, 0]}>
            <cylinderGeometry args={[0.004, 0.004, 0.03, 20]} />
            <ToonMaterial  color="#94a3b8" outline={false} />
          </mesh>
          <mesh position={[0, 0.21, 0]}>
            <sphereGeometry args={[0.01, 16, 12]} />
            <ToonMaterial  color="#ef4444" outline={false} />
          </mesh>
          {/* Arms & Legs */}
          <mesh position={[-0.052, 0.075, 0]}>
            <SoftBoxGeometry args={[0.018, 0.07, 0.02]} />
            <ToonMaterial  color="#64748b" />
          </mesh>
          <mesh position={[0.052, 0.075, 0]}>
            <SoftBoxGeometry args={[0.018, 0.07, 0.02]} />
            <ToonMaterial  color="#64748b" />
          </mesh>
          <mesh position={[-0.024, 0.018, 0]}>
            <SoftBoxGeometry args={[0.025, 0.035, 0.035]} />
            <ToonMaterial  color="#334155" />
          </mesh>
          <mesh position={[0.024, 0.018, 0]}>
            <SoftBoxGeometry args={[0.025, 0.035, 0.035]} />
            <ToonMaterial  color="#334155" />
          </mesh>
        </group>
      )}

      {toy === 'lava_lamp' && (
        <group>
          {/* Tapered metallic base */}
          <mesh position={[0, 0.03, 0]} castShadow>
            <cylinderGeometry args={[0.045, 0.06, 0.06, 20]} />
            <ToonMaterial  color="#94a3b8" />
          </mesh>
          {/* Translucent glass cylinder bottle */}
          <mesh position={[0, 0.13, 0]}>
            <cylinderGeometry args={[0.036, 0.044, 0.15, 20]} />
            <ToonMaterial 
              color="#f43f5e"
              transparent
              opacity={0.45} outline={false} />
          </mesh>
          {/* Glowing wax blobs */}
          <mesh position={[0, 0.09, 0]}>
            <sphereGeometry args={[0.022, 16, 12]} />
            <ToonMaterial  color="#fb7185" emissive="#fb7185" emissiveIntensity={0.8} outline={false} />
          </mesh>
          <mesh position={[0.008, 0.14, 0]}>
            <sphereGeometry args={[0.016, 16, 12]} />
            <ToonMaterial  color="#fb7185" emissive="#fb7185" emissiveIntensity={0.9} outline={false} />
          </mesh>
          {/* Top metal cone cap */}
          <mesh position={[0, 0.22, 0]} castShadow>
            <coneGeometry args={[0.038, 0.04, 20]} />
            <ToonMaterial  color="#94a3b8" />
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
            <SoftBoxGeometry args={[0.45, 0.024, 0.15]} />
            <ToonMaterial  color="#1e293b" />
          </mesh>
          {/* Matte keycap block */}
          <mesh position={[0, 0.025, 0]}>
            <SoftBoxGeometry args={[0.43, 0.008, 0.13]} />
            <ToonMaterial  color="#334155" />
          </mesh>
        </group>
      )}

      {keyboard === 'pastel_mechanical' && (
        <group>
          {/* Soft lavender case */}
          <mesh position={[0, 0.015, 0]} castShadow receiveShadow>
            <SoftBoxGeometry args={[0.46, 0.03, 0.16]} />
            <ToonMaterial  color="#c084fc" />
          </mesh>
          {/* Mint green alphanumeric rows */}
          <mesh position={[0, 0.032, 0.015]}>
            <SoftBoxGeometry args={[0.42, 0.012, 0.08]} />
            <ToonMaterial  color="#a7f3d0" />
          </mesh>
          {/* Cream function & modifier rows */}
          <mesh position={[0, 0.032, -0.045]}>
            <SoftBoxGeometry args={[0.42, 0.012, 0.03]} />
            <ToonMaterial  color="#fef3c7" />
          </mesh>
          {/* Lavender spacebar accent */}
          <mesh position={[0, 0.038, 0.055]}>
            <SoftBoxGeometry args={[0.16, 0.01, 0.02]} />
            <ToonMaterial  color="#d8b4fe" />
          </mesh>
        </group>
      )}

      {keyboard === 'cyber_rgb_split' && (
        <group>
          {/* Left angled half */}
          <group position={[-0.13, 0, 0]} rotation={[0, 0.18, 0]}>
            {/* Glowing cyan RGB underglow base */}
            <mesh position={[0, 0.005, 0]}>
              <SoftBoxGeometry args={[0.205, 0.01, 0.155]} />
              <ToonMaterial 
                color="#06b6d4"
                emissive="#06b6d4"
                emissiveIntensity={0.85} outline={false} />
            </mesh>
            {/* Carbon chassis */}
            <mesh position={[0, 0.016, 0]} castShadow receiveShadow>
              <SoftBoxGeometry args={[0.195, 0.022, 0.145]} />
              <ToonMaterial  color="#0f172a" />
            </mesh>
            {/* Keycaps */}
            <mesh position={[0, 0.03, 0]}>
              <SoftBoxGeometry args={[0.175, 0.01, 0.125]} />
              <ToonMaterial  color="#1e293b" />
            </mesh>
          </group>

          {/* Right angled half */}
          <group position={[0.13, 0, 0]} rotation={[0, -0.18, 0]}>
            {/* Glowing magenta RGB underglow base */}
            <mesh position={[0, 0.005, 0]}>
              <SoftBoxGeometry args={[0.205, 0.01, 0.155]} />
              <ToonMaterial 
                color="#d946ef"
                emissive="#d946ef"
                emissiveIntensity={0.85} outline={false} />
            </mesh>
            {/* Carbon chassis */}
            <mesh position={[0, 0.016, 0]} castShadow receiveShadow>
              <SoftBoxGeometry args={[0.195, 0.022, 0.145]} />
              <ToonMaterial  color="#0f172a" />
            </mesh>
            {/* Keycaps */}
            <mesh position={[0, 0.03, 0]}>
              <SoftBoxGeometry args={[0.175, 0.01, 0.125]} />
              <ToonMaterial  color="#1e293b" />
            </mesh>
          </group>
        </group>
      )}

      {keyboard === 'retro_beige_terminal' && (
        <group>
          {/* Thick 1980s mechanical beige chassis */}
          <mesh position={[0, 0.022, 0]} castShadow receiveShadow>
            <SoftBoxGeometry args={[0.48, 0.044, 0.19]} />
            <ToonMaterial  color="#d6c7b2" />
          </mesh>
          {/* Light beige alphanumeric keyblock */}
          <mesh position={[-0.065, 0.046, 0]}>
            <SoftBoxGeometry args={[0.31, 0.012, 0.15]} />
            <ToonMaterial  color="#f5f0eb" />
          </mesh>
          {/* Slate grey numpad block */}
          <mesh position={[0.155, 0.046, 0]}>
            <SoftBoxGeometry args={[0.11, 0.012, 0.15]} />
            <ToonMaterial  color="#78716c" />
          </mesh>
          {/* Vintage red badge logo */}
          <mesh position={[-0.2, 0.045, -0.07]}>
            <SoftBoxGeometry args={[0.022, 0.005, 0.016]} />
            <ToonMaterial  color="#dc2626" />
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
        <SoftBoxGeometry args={[0.54, 0.74, 0.02]} />
        <ToonMaterial 
          color={
            poster === 'pixel_mountains'
              ? '#78350f'
              : poster === 'git_push'
                ? '#f8fafc'
                : '#0f172a'
          } />
      </mesh>
      {/* Poster artwork canvas surface (facing outward from wall) */}
      <mesh position={[0, 0, 0.011]}>
        <planeGeometry args={[0.5, 0.7]} />
        {texture ? (
          <meshBasicMaterial map={texture} />
        ) : (
          <ToonMaterial  color="#334155" outline={false} />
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
