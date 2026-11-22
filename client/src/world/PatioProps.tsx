/**
 * Phase 20.3: Outdoor Patio & Rooftop Garden Props.
 *
 * Renders the stylized low-poly outdoor patio expansion situated north of the Main Open Office
 * (`center: [0, 0, -11]`, `size: [12, 8, 3.2]`):
 * - Wide cedar timber deck planks with alternating tone grooves and wet-weather specular sheen.
 * - 1.1m high wrought-iron / white wooden perimeter safety railings along West, North, East,
 *   and South doorway-flanking edges.
 * - 4 corner/edge planter boxes containing emerald green shrubbery and miniature flowering trees.
 * - 2 wooden outdoor picnic tables with attached benches and pastel canvas sun umbrellas.
 * - Weather reactivity via `OutdoorWeather` (wet timber sheen, rain ripple decals, and railing splashes).
 */
import React, { useMemo } from 'react';
import { CuboidCollider, RigidBody, interactionGroups } from '@react-three/rapier';
import type { AtmosphereSample, WeatherMode } from './environmentConfig.js';
import {
  DOORWAYS,
  LAYER,
  PATIO_PICNIC_TABLES,
  PATIO_PLANTERS,
  PATIO_RAILING_HEIGHT,
  ROOM,
  ROOMS,
  type PatioPicnicTableDef,
  type PatioPlanterBoxDef
} from './worldConfig.js';
import { OutdoorWeather, resolvePatioWeatherMaterialSpec } from './OutdoorWeather.js';

const WORLD_GROUPS = interactionGroups(LAYER.WORLD, [LAYER.PLAYER]);

export const PATIO_DECK_PLANK_COUNT = 16;

/**
 * Wide cedar timber deck floor with alternating tone grooves and weather-reactive wet timber sheen.
 */
export function PatioDeckFloor({
  weather = 'clear'
}: {
  weather?: WeatherMode;
}): React.JSX.Element {
  const patioRoom = useMemo(
    () => ROOMS.find((r) => r.id === 'patio') ?? { center: [0, 0, -11], size: [12, 8, 3.2] },
    []
  );
  const [cx, , cz] = patioRoom.center;
  const [W, D] = patioRoom.size;
  const spec = useMemo(() => resolvePatioWeatherMaterialSpec(weather), [weather]);

  const planks = useMemo(() => {
    const list: Array<{ z: number; depth: number; color: string; idx: number }> = [];
    const stride = D / PATIO_DECK_PLANK_COUNT;
    for (let i = 0; i < PATIO_DECK_PLANK_COUNT; i++) {
      const z = -D / 2 + stride * (i + 0.5);
      const isAlt = i % 2 === 1;
      list.push({
        idx: i,
        z,
        depth: stride - 0.04,
        color: isAlt ? spec.deckGrooveColor : spec.deckBaseColor
      });
    }
    return list;
  }, [D, spec.deckBaseColor, spec.deckGrooveColor]);

  return (
    <group
      position={[cx, 0, cz]}
      name="world-patio-deck"
      userData={{
        testId: 'world-patio-deck',
        weather,
        wetSheen: spec.wetSheen,
        roughness: spec.roughness,
        metalness: spec.metalness,
        plankCount: PATIO_DECK_PLANK_COUNT
      }}
    >
      {/* Sub-deck dark timber joist bed (creates visible alternating grooves between planks) */}
      <mesh position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial
          color="#4a2c18"
          roughness={spec.roughness}
          metalness={spec.metalness}
        />
      </mesh>

      {/* Cedar timber planks running East-West with alternating tone grooves */}
      {planks.map((plank) => (
        <mesh
          key={`patio-plank-${plank.idx}`}
          position={[0, 0.014, plank.z]}
          receiveShadow
          name={`world-patio-plank-${plank.idx}`}
        >
          <boxGeometry args={[W - 0.16, 0.018, plank.depth]} />
          <meshStandardMaterial
            color={plank.color}
            roughness={spec.roughness}
            metalness={spec.metalness}
            flatShading
          />
        </mesh>
      ))}
    </group>
  );
}

/**
 * 1.1m high stylized wrought-iron and white wooden safety fence along West, North, East,
 * and South doorway-flanking edges of the Outdoor Patio.
 */
export function PatioPerimeterRailings(): React.JSX.Element {
  const patioRoom = useMemo(
    () => ROOMS.find((r) => r.id === 'patio') ?? { center: [0, 0, -11], size: [12, 8, 3.2] },
    []
  );
  const patioDoor = useMemo(
    () => DOORWAYS.find((d) => d.id === 'door-patio') ?? { width: 2.2 },
    []
  );

  const [cx, , cz] = patioRoom.center;
  const [W, D] = patioRoom.size;
  const H = PATIO_RAILING_HEIGHT;
  const T = 0.12;
  const halfW = W / 2;
  const halfD = D / 2;
  const doorHalfW = patioDoor.width / 2;
  const southSpanW = halfW - doorHalfW;

  const northBalusters = useMemo(() => {
    const xs: number[] = [];
    for (let x = -halfW + 0.5; x <= halfW - 0.5; x += 0.6) {
      xs.push(Number(x.toFixed(2)));
    }
    return xs;
  }, [halfW]);

  const sideBalusters = useMemo(() => {
    const zs: number[] = [];
    for (let z = -halfD + 0.5; z <= halfD - 0.5; z += 0.6) {
      zs.push(Number(z.toFixed(2)));
    }
    return zs;
  }, [halfD]);

  return (
    <group
      position={[cx, 0, cz]}
      name="world-patio-railings"
      userData={{
        testId: 'world-patio-railings',
        height: H,
        edges: ['north', 'west', 'east', 'south']
      }}
    >
      {/* Corner & doorway white wooden safety posts */}
      {[
        [-halfW, -halfD],
        [0, -halfD],
        [halfW, -halfD],
        [-halfW, halfD],
        [halfW, halfD],
        [-doorHalfW, halfD],
        [doorHalfW, halfD]
      ].map(([px, pz], idx) => (
        <group key={`post-${idx}`} position={[px!, 0, pz!]}>
          <mesh position={[0, H / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.16, H + 0.06, 0.16]} />
            <meshStandardMaterial color="#f8fafc" flatShading />
          </mesh>
          <mesh position={[0, H + 0.06, 0]} castShadow>
            <sphereGeometry args={[0.09, 8, 6]} />
            <meshStandardMaterial color="#e2e8f0" flatShading />
          </mesh>
        </group>
      ))}

      {/* North Railing (Z = -D/2) */}
      <group position={[0, 0, -halfD]} name="world-patio-railing-north">
        {/* Top white wooden handrail & lower wrought-iron bar */}
        <mesh position={[0, H - 0.04, 0]} castShadow receiveShadow>
          <boxGeometry args={[W, 0.08, T]} />
          <meshStandardMaterial color="#f8fafc" flatShading />
        </mesh>
        <mesh position={[0, 0.16, 0]} castShadow>
          <boxGeometry args={[W, 0.06, 0.07]} />
          <meshStandardMaterial color="#334155" flatShading />
        </mesh>
        {northBalusters.map((bx) => (
          <mesh key={`nb-${bx}`} position={[bx, H / 2, 0]} castShadow>
            <boxGeometry args={[0.04, H - 0.16, 0.04]} />
            <meshStandardMaterial color="#334155" flatShading />
          </mesh>
        ))}
      </group>

      {/* West Railing (X = -W/2) */}
      <group position={[-halfW, 0, 0]} name="world-patio-railing-west">
        <mesh position={[0, H - 0.04, 0]} castShadow receiveShadow>
          <boxGeometry args={[T, 0.08, D]} />
          <meshStandardMaterial color="#f8fafc" flatShading />
        </mesh>
        <mesh position={[0, 0.16, 0]} castShadow>
          <boxGeometry args={[0.07, 0.06, D]} />
          <meshStandardMaterial color="#334155" flatShading />
        </mesh>
        {sideBalusters.map((bz) => (
          <mesh key={`wb-${bz}`} position={[0, H / 2, bz]} castShadow>
            <boxGeometry args={[0.04, H - 0.16, 0.04]} />
            <meshStandardMaterial color="#334155" flatShading />
          </mesh>
        ))}
      </group>

      {/* East Railing (X = +W/2) */}
      <group position={[halfW, 0, 0]} name="world-patio-railing-east">
        <mesh position={[0, H - 0.04, 0]} castShadow receiveShadow>
          <boxGeometry args={[T, 0.08, D]} />
          <meshStandardMaterial color="#f8fafc" flatShading />
        </mesh>
        <mesh position={[0, 0.16, 0]} castShadow>
          <boxGeometry args={[0.07, 0.06, D]} />
          <meshStandardMaterial color="#334155" flatShading />
        </mesh>
        {sideBalusters.map((bz) => (
          <mesh key={`eb-${bz}`} position={[0, H / 2, bz]} castShadow>
            <boxGeometry args={[0.04, H - 0.16, 0.04]} />
            <meshStandardMaterial color="#334155" flatShading />
          </mesh>
        ))}
      </group>

      {/* South Railing segments flanking door-patio (Z = +D/2) */}
      <group position={[0, 0, halfD]} name="world-patio-railing-south">
        <mesh position={[-(doorHalfW + southSpanW / 2), H - 0.04, 0]} castShadow receiveShadow>
          <boxGeometry args={[southSpanW, 0.08, T]} />
          <meshStandardMaterial color="#f8fafc" flatShading />
        </mesh>
        <mesh position={[doorHalfW + southSpanW / 2, H - 0.04, 0]} castShadow receiveShadow>
          <boxGeometry args={[southSpanW, 0.08, T]} />
          <meshStandardMaterial color="#f8fafc" flatShading />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Corner / edge planter box containing vibrant emerald green shrubbery and a miniature flowering tree.
 */
export function PatioPlanterBox({ def }: { def: PatioPlanterBoxDef }): React.JSX.Element {
  const [w, h, d] = def.size;
  return (
    <RigidBody
      type="fixed"
      position={def.position}
      colliders={false}
      name={def.id}
      userData={{
        testId: `world-${def.id}`,
        planterId: def.id,
        foliageColor: def.foliageColor,
        blossomColor: def.blossomColor
      }}
    >
      <CuboidCollider
        args={[w / 2, (h + 0.9) / 2, d / 2]}
        position={[0, (h + 0.9) / 2, 0]}
        collisionGroups={WORLD_GROUPS}
      />
      {/* Cedar planter box casing */}
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color="#8d5b4c" flatShading />
      </mesh>
      {/* Top planter rim & rich garden soil */}
      <mesh position={[0, h + 0.02, 0]} castShadow>
        <boxGeometry args={[w + 0.08, 0.05, d + 0.08]} />
        <meshStandardMaterial color="#5c3a21" flatShading />
      </mesh>
      {/* Emerald green shrubbery clusters */}
      <mesh position={[-0.22, h + 0.28, 0.16]} castShadow>
        <icosahedronGeometry args={[0.34, 0]} />
        <meshStandardMaterial color={def.foliageColor} flatShading />
      </mesh>
      <mesh position={[0.24, h + 0.25, -0.18]} castShadow>
        <icosahedronGeometry args={[0.3, 0]} />
        <meshStandardMaterial color="#34d399" flatShading />
      </mesh>
      {/* Miniature tree trunk */}
      <mesh position={[0, h + 0.45, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.1, 0.85, 7]} />
        <meshStandardMaterial color="#6c462b" flatShading />
      </mesh>
      {/* Miniature flowering tree canopy */}
      <mesh position={[0, h + 1.0, 0]} castShadow>
        <icosahedronGeometry args={[0.48, 0]} />
        <meshStandardMaterial color={def.foliageColor} flatShading />
      </mesh>
      <mesh position={[0.16, h + 1.24, 0.1]} castShadow>
        <icosahedronGeometry args={[0.28, 0]} />
        <meshStandardMaterial color={def.blossomColor} flatShading />
      </mesh>
    </RigidBody>
  );
}

/**
 * Wooden outdoor picnic table with attached benches and pastel canvas sun umbrella.
 */
export function PatioPicnicTable({ def }: { def: PatioPicnicTableDef }): React.JSX.Element {
  const [w, h, d] = def.size;
  const rotY = (def.rotationDeg * Math.PI) / 180;
  const tableTopW = 0.86;
  const benchH = 0.44;
  const umbrellaH = 2.25;

  return (
    <RigidBody
      type="fixed"
      position={def.position}
      rotation={[0, rotY, 0]}
      colliders={false}
      name={def.id}
      userData={{
        testId: `world-${def.id}`,
        tableId: def.id,
        position: def.position,
        umbrellaColor: def.umbrellaColor
      }}
    >
      <CuboidCollider
        args={[w / 2, h / 2, d / 2]}
        position={[0, h / 2, 0]}
        collisionGroups={WORLD_GROUPS}
      />

      {/* Tabletop wooden planks */}
      <mesh position={[0, h, 0]} castShadow receiveShadow>
        <boxGeometry args={[tableTopW, 0.06, d]} />
        <meshStandardMaterial color="#d4a373" flatShading />
      </mesh>

      {/* Attached West and East wooden benches */}
      <mesh position={[-0.62, benchH, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.32, 0.05, d - 0.1]} />
        <meshStandardMaterial color="#c68b59" flatShading />
      </mesh>
      <mesh position={[0.62, benchH, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.32, 0.05, d - 0.1]} />
        <meshStandardMaterial color="#c68b59" flatShading />
      </mesh>

      {/* Cross support beams & A-frame legs */}
      <mesh position={[0, benchH - 0.04, -d / 2 + 0.25]} castShadow>
        <boxGeometry args={[w - 0.1, 0.06, 0.08]} />
        <meshStandardMaterial color="#8d5b4c" flatShading />
      </mesh>
      <mesh position={[0, benchH - 0.04, d / 2 - 0.25]} castShadow>
        <boxGeometry args={[w - 0.1, 0.06, 0.08]} />
        <meshStandardMaterial color="#8d5b4c" flatShading />
      </mesh>
      {[
        [-0.36, -d / 2 + 0.25],
        [0.36, -d / 2 + 0.25],
        [-0.36, d / 2 - 0.25],
        [0.36, d / 2 - 0.25]
      ].map(([lx, lz], idx) => (
        <mesh key={`leg-${idx}`} position={[lx!, h / 2, lz!]} castShadow>
          <boxGeometry args={[0.08, h, 0.08]} />
          <meshStandardMaterial color="#8d5b4c" flatShading />
        </mesh>
      ))}

      {/* Sun Umbrella Pole & Pastel Canvas Canopy */}
      <group name={`world-${def.id}-umbrella`}>
        <mesh position={[0, umbrellaH / 2, 0]} castShadow>
          <cylinderGeometry args={[0.035, 0.04, umbrellaH, 8]} />
          <meshStandardMaterial color="#f8fafc" flatShading />
        </mesh>
        <mesh position={[0, umbrellaH + 0.12, 0]} castShadow receiveShadow>
          <coneGeometry args={[1.25, 0.48, 8]} />
          <meshStandardMaterial color={def.umbrellaColor} flatShading />
        </mesh>
        <mesh position={[0, umbrellaH + 0.38, 0]}>
          <sphereGeometry args={[0.06, 8, 6]} />
          <meshStandardMaterial color={def.umbrellaAccentColor} flatShading />
        </mesh>
      </group>
    </RigidBody>
  );
}

export interface PatioPropsComponentProps {
  weather?: WeatherMode;
  atmosphere?: AtmosphereSample;
}

export function PatioProps({
  weather = 'clear',
  atmosphere
}: PatioPropsComponentProps): React.JSX.Element {
  return (
    <group
      name="world-patio-props"
      userData={{
        testId: 'world-patio-props',
        weather,
        planterCount: PATIO_PLANTERS.length,
        tableCount: PATIO_PICNIC_TABLES.length,
        railingHeight: PATIO_RAILING_HEIGHT,
        wallThickness: ROOM.wallThickness
      }}
    >
      <PatioDeckFloor weather={weather} />
      <PatioPerimeterRailings />
      {PATIO_PLANTERS.map((planter) => (
        <PatioPlanterBox key={planter.id} def={planter} />
      ))}
      {PATIO_PICNIC_TABLES.map((table) => (
        <PatioPicnicTable key={table.id} def={table} />
      ))}
      <OutdoorWeather weather={weather} atmosphere={atmosphere} />
    </group>
  );
}
