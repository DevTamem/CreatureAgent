import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import type {
  CreatureHeadwear as CreatureHeadwearItem,
  CreatureEyewear as CreatureEyewearItem,
  CreatureNeckwear as CreatureNeckwearItem,
  CreatureHandheld as CreatureHandheldItem,
  CreatureWearables as CreatureWearablesType
} from '@creature/shared';
import type { CreatureEarStyle } from '../workstationBinding.js';
import {
  WEARABLE_ANCHORS,
  WEARABLE_PALETTES,
  resolveHeadwearTransform
} from './wearableGeometries.js';

// ==========================================
// 1. HEADWEAR COMPONENT
// ==========================================

export interface CreatureHeadwearProps {
  headwear?: CreatureHeadwearItem;
  earStyle?: CreatureEarStyle;
  isWalking?: boolean;
  isWorking?: boolean;
}

export function CreatureHeadwearSlot({
  headwear = 'none',
  earStyle = 'otter_round',
  isWalking = false,
  isWorking = false
}: CreatureHeadwearProps): React.JSX.Element | null {
  const propellerRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (propellerRef.current) {
      const t = clock.getElapsedTime();
      const speed = isWalking ? 16 : isWorking ? 12 : 2.5;
      propellerRef.current.rotation.y = t * speed;
    }
  });

  if (headwear === 'none') return null;

  const transform = resolveHeadwearTransform(headwear, earStyle);
  const posY = WEARABLE_ANCHORS.headwear[1] + transform.offsetY;
  const posZ = WEARABLE_ANCHORS.headwear[2] + transform.offsetZ;

  return (
    <group
      name="world-wearable-headwear"
      position={[WEARABLE_ANCHORS.headwear[0], posY, posZ]}
      rotation={[transform.rotationX, 0, 0]}
      scale={transform.scaleScalar}
      userData={{
        testId: 'world-wearable-headwear',
        item: headwear,
        earStyle,
        offsetY: transform.offsetY
      }}
    >
      {/* Propeller Cap */}
      {headwear === 'propeller_cap' && (
        <group position={[0, -0.17, 0]}>
          {/* Cap dome */}
          <mesh castShadow>
            <sphereGeometry args={[0.23, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.propellerCap.dome}
              flatShading
            />
          </mesh>
          {/* Visor / Brim sticking forward */}
          <mesh position={[0, -0.01, 0.16]} rotation={[0.12, 0, 0]} castShadow>
            <boxGeometry args={[0.16, 0.015, 0.09]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.propellerCap.visor}
              flatShading
            />
          </mesh>
          {/* Mast */}
          <mesh position={[0, 0.245, 0]}>
            <cylinderGeometry args={[0.01, 0.01, 0.05, 6]} />
            <meshStandardMaterial color={WEARABLE_PALETTES.propellerCap.mast} />
          </mesh>
          {/* Rotating propeller assembly */}
          <group ref={propellerRef} position={[0, 0.27, 0]}>
            <mesh position={[0, 0, 0]}>
              <sphereGeometry args={[0.018, 6, 5]} />
              <meshStandardMaterial
                color={WEARABLE_PALETTES.propellerCap.capButton}
              />
            </mesh>
            <mesh position={[0.065, 0, 0]}>
              <boxGeometry args={[0.12, 0.008, 0.024]} />
              <meshStandardMaterial
                color={WEARABLE_PALETTES.propellerCap.blade1}
                flatShading
              />
            </mesh>
            <mesh position={[-0.065, 0, 0]}>
              <boxGeometry args={[0.12, 0.008, 0.024]} />
              <meshStandardMaterial
                color={WEARABLE_PALETTES.propellerCap.blade2}
                flatShading
              />
            </mesh>
          </group>
        </group>
      )}

      {/* Studio Headphones */}
      {headwear === 'studio_headphones' && (
        <group position={[0, -0.15, 0]}>
          {/* Overhead Torus Band arching over head */}
          <mesh position={[0, 0.02, 0]} rotation={[0, 0, 0]}>
            <torusGeometry args={[0.22, 0.018, 6, 16, Math.PI]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.headphones.headband}
              flatShading
            />
          </mesh>
          {/* Left Earcup */}
          <group position={[-0.22, 0.02, 0]} rotation={[0, 0, Math.PI / 2]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.08, 0.08, 0.05, 8]} />
              <meshStandardMaterial
                color={WEARABLE_PALETTES.headphones.earcups}
                flatShading
              />
            </mesh>
            <mesh position={[0, 0.026, 0]}>
              <cylinderGeometry args={[0.07, 0.07, 0.01, 8]} />
              <meshStandardMaterial
                color={WEARABLE_PALETTES.headphones.cushion}
                flatShading
              />
            </mesh>
            <mesh position={[0, -0.024, 0]}>
              <torusGeometry args={[0.075, 0.008, 6, 12]} />
              <meshStandardMaterial
                color={WEARABLE_PALETTES.headphones.accentRing}
                emissive={WEARABLE_PALETTES.headphones.accentRing}
                emissiveIntensity={0.4}
              />
            </mesh>
          </group>
          {/* Right Earcup */}
          <group position={[0.22, 0.02, 0]} rotation={[0, 0, -Math.PI / 2]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.08, 0.08, 0.05, 8]} />
              <meshStandardMaterial
                color={WEARABLE_PALETTES.headphones.earcups}
                flatShading
              />
            </mesh>
            <mesh position={[0, 0.026, 0]}>
              <cylinderGeometry args={[0.07, 0.07, 0.01, 8]} />
              <meshStandardMaterial
                color={WEARABLE_PALETTES.headphones.cushion}
                flatShading
              />
            </mesh>
            <mesh position={[0, -0.024, 0]}>
              <torusGeometry args={[0.075, 0.008, 6, 12]} />
              <meshStandardMaterial
                color={WEARABLE_PALETTES.headphones.accentRing}
                emissive={WEARABLE_PALETTES.headphones.accentRing}
                emissiveIntensity={0.4}
              />
            </mesh>
          </group>
        </group>
      )}

      {/* Wizard Hat */}
      {headwear === 'wizard_hat' && (
        <group position={[0, -0.08, -0.02]} rotation={[-0.14, 0, 0]}>
          {/* Wide Circular Brim Disc */}
          <mesh position={[0, 0.01, 0]} castShadow>
            <cylinderGeometry args={[0.34, 0.34, 0.02, 12]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.wizardHat.brim}
              flatShading
            />
          </mesh>
          {/* Tall Conical Hat */}
          <mesh position={[0, 0.22, 0]} castShadow>
            <coneGeometry args={[0.22, 0.45, 8]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.wizardHat.cone}
              flatShading
            />
          </mesh>
          {/* Hat Ribbon Band */}
          <mesh position={[0, 0.035, 0]}>
            <cylinderGeometry args={[0.225, 0.225, 0.03, 8]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.wizardHat.band}
              flatShading
            />
          </mesh>
          {/* Star Buckle Emblem */}
          <mesh position={[0, 0.038, 0.226]}>
            <octahedronGeometry args={[0.026, 0]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.wizardHat.star}
              emissive={WEARABLE_PALETTES.wizardHat.star}
              emissiveIntensity={0.6}
            />
          </mesh>
        </group>
      )}

      {/* Beanie */}
      {headwear === 'beanie' && (
        <group position={[0, -0.13, 0]}>
          {/* Snug Cap Dome */}
          <mesh position={[0, 0.06, 0]} castShadow>
            <sphereGeometry args={[0.225, 8, 6, 0, Math.PI * 2, 0, Math.PI / 1.7]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.beanie.dome}
              flatShading
            />
          </mesh>
          {/* Rolled Cuff Rim */}
          <mesh position={[0, 0.01, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.22, 0.03, 6, 14]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.beanie.cuff}
              flatShading
            />
          </mesh>
          {/* Top Pom-Pom */}
          <mesh position={[0, 0.23, 0]}>
            <sphereGeometry args={[0.045, 6, 5]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.beanie.pompom}
              flatShading
            />
          </mesh>
        </group>
      )}

      {/* Top Hat */}
      {headwear === 'top_hat' && (
        <group position={[0, -0.06, 0]}>
          {/* Flat Brim Disc */}
          <mesh position={[0, 0.01, 0]} castShadow>
            <cylinderGeometry args={[0.26, 0.26, 0.015, 12]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.topHat.brim}
              flatShading
            />
          </mesh>
          {/* Cylindrical Satin Stovepipe Crown */}
          <mesh position={[0, 0.14, 0]} castShadow>
            <cylinderGeometry args={[0.16, 0.16, 0.26, 8]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.topHat.stovepipe}
              flatShading
            />
          </mesh>
          {/* Colored Ribbon Band */}
          <mesh position={[0, 0.035, 0]}>
            <cylinderGeometry args={[0.165, 0.165, 0.04, 8]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.topHat.ribbon}
              flatShading
            />
          </mesh>
        </group>
      )}
    </group>
  );
}

// ==========================================
// 2. EYEWEAR COMPONENT
// ==========================================

export interface CreatureEyewearProps {
  eyewear?: CreatureEyewearItem;
}

export function CreatureEyewearSlot({
  eyewear = 'none'
}: CreatureEyewearProps): React.JSX.Element | null {
  if (eyewear === 'none') return null;

  return (
    <group
      name="world-wearable-eyewear"
      position={WEARABLE_ANCHORS.eyewear}
      userData={{
        testId: 'world-wearable-eyewear',
        item: eyewear
      }}
    >
      {/* Nerd Glasses */}
      {eyewear === 'nerd_glasses' && (
        <group>
          {/* Left Frame */}
          <mesh position={[-0.08, 0, 0]}>
            <boxGeometry args={[0.08, 0.065, 0.015]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.nerdGlasses.frame}
              flatShading
            />
          </mesh>
          {/* Left Lens */}
          <mesh position={[-0.08, 0, 0.008]}>
            <boxGeometry args={[0.065, 0.05, 0.005]} />
            <meshBasicMaterial
              color={WEARABLE_PALETTES.nerdGlasses.lens}
              transparent
              opacity={0.45}
            />
          </mesh>
          {/* Right Frame */}
          <mesh position={[0.08, 0, 0]}>
            <boxGeometry args={[0.08, 0.065, 0.015]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.nerdGlasses.frame}
              flatShading
            />
          </mesh>
          {/* Right Lens */}
          <mesh position={[0.08, 0, 0.008]}>
            <boxGeometry args={[0.065, 0.05, 0.005]} />
            <meshBasicMaterial
              color={WEARABLE_PALETTES.nerdGlasses.lens}
              transparent
              opacity={0.45}
            />
          </mesh>
          {/* Center Nose Bridge */}
          <mesh position={[0, 0.01, 0]}>
            <boxGeometry args={[0.05, 0.012, 0.015]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.nerdGlasses.frame}
              flatShading
            />
          </mesh>
          {/* Left Temple Bar */}
          <mesh position={[-0.125, 0, -0.06]}>
            <boxGeometry args={[0.012, 0.012, 0.12]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.nerdGlasses.temples}
              flatShading
            />
          </mesh>
          {/* Right Temple Bar */}
          <mesh position={[0.125, 0, -0.06]}>
            <boxGeometry args={[0.012, 0.012, 0.12]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.nerdGlasses.temples}
              flatShading
            />
          </mesh>
        </group>
      )}

      {/* Cyber Visor */}
      {eyewear === 'cyber_visor' && (
        <group>
          {/* Glowing horizontal visor strip */}
          <mesh position={[0, 0, 0]}>
            <boxGeometry args={[0.26, 0.045, 0.035]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.cyberVisor.neonVisor}
              emissive={WEARABLE_PALETTES.cyberVisor.emissive}
              emissiveIntensity={0.9}
              roughness={0.2}
              flatShading
            />
          </mesh>
          {/* Side mounts */}
          <mesh position={[-0.13, 0, -0.03]}>
            <boxGeometry args={[0.018, 0.04, 0.07]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.cyberVisor.frame}
              flatShading
            />
          </mesh>
          <mesh position={[0.13, 0, -0.03]}>
            <boxGeometry args={[0.018, 0.04, 0.07]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.cyberVisor.frame}
              flatShading
            />
          </mesh>
        </group>
      )}

      {/* Sunglasses */}
      {eyewear === 'sunglasses' && (
        <group>
          {/* Sleek metallic upper browline bar */}
          <mesh position={[0, 0.018, 0]}>
            <boxGeometry args={[0.24, 0.015, 0.02]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.sunglasses.browline}
              metalness={0.7}
              roughness={0.3}
              flatShading
            />
          </mesh>
          {/* Left Aviator Dark Lens */}
          <mesh position={[-0.075, -0.015, 0.005]}>
            <boxGeometry args={[0.085, 0.055, 0.014]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.sunglasses.lenses}
              roughness={0.1}
              metalness={0.2}
              flatShading
            />
          </mesh>
          {/* Right Aviator Dark Lens */}
          <mesh position={[0.075, -0.015, 0.005]}>
            <boxGeometry args={[0.085, 0.055, 0.014]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.sunglasses.lenses}
              roughness={0.1}
              metalness={0.2}
              flatShading
            />
          </mesh>
        </group>
      )}

      {/* Monocle */}
      {eyewear === 'monocle' && (
        <group position={[0.08, 0, 0]}>
          {/* Brass circular rim over right eye */}
          <mesh rotation={[0, 0, 0]}>
            <torusGeometry args={[0.04, 0.006, 6, 14]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.monocle.rim}
              metalness={0.65}
              roughness={0.3}
              flatShading
            />
          </mesh>
          {/* Lens with subtle shine */}
          <mesh position={[0, 0, 0.004]}>
            <cylinderGeometry args={[0.038, 0.038, 0.004, 10]} />
            <meshBasicMaterial
              color={WEARABLE_PALETTES.monocle.lens}
              transparent
              opacity={0.4}
            />
          </mesh>
          {/* Cord draping down */}
          <mesh position={[0.04, -0.07, -0.01]} rotation={[0, 0, -0.15]}>
            <cylinderGeometry args={[0.003, 0.003, 0.14, 4]} />
            <meshStandardMaterial color={WEARABLE_PALETTES.monocle.cord} />
          </mesh>
        </group>
      )}
    </group>
  );
}

// ==========================================
// 3. NECKWEAR COMPONENT
// ==========================================

export interface CreatureNeckwearProps {
  neckwear?: CreatureNeckwearItem;
  isWalking?: boolean;
}

export function CreatureNeckwearSlot({
  neckwear = 'none',
  isWalking = false
}: CreatureNeckwearProps): React.JSX.Element | null {
  const scarfTailsRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (scarfTailsRef.current) {
      const t = clock.getElapsedTime();
      const sway = isWalking ? Math.sin(t * 8) * 0.14 : Math.sin(t * 2) * 0.035;
      scarfTailsRef.current.rotation.x = sway;
      scarfTailsRef.current.rotation.z = Math.cos(t * 6) * 0.04;
    }
  });

  if (neckwear === 'none') return null;

  return (
    <group
      name="world-wearable-neckwear"
      position={WEARABLE_ANCHORS.neckwear}
      userData={{
        testId: 'world-wearable-neckwear',
        item: neckwear
      }}
    >
      {/* Winter Scarf */}
      {neckwear === 'winter_scarf' && (
        <group>
          {/* Chunky Torus Ring wrapped around collar */}
          <mesh position={[0, 0, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <torusGeometry args={[0.21, 0.05, 6, 14]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.winterScarf.wrap}
              flatShading
            />
          </mesh>
          {/* Two hanging rectangular scarf tails */}
          <group ref={scarfTailsRef} position={[0, -0.04, 0.2]}>
            <mesh position={[0.05, -0.09, 0]} castShadow>
              <boxGeometry args={[0.065, 0.18, 0.024]} />
              <meshStandardMaterial
                color={WEARABLE_PALETTES.winterScarf.tail}
                flatShading
              />
            </mesh>
            {/* Scarf white stripe accent */}
            <mesh position={[0.05, -0.06, 0.008]}>
              <boxGeometry args={[0.068, 0.03, 0.012]} />
              <meshStandardMaterial
                color={WEARABLE_PALETTES.winterScarf.stripe}
                flatShading
              />
            </mesh>
            {/* Shorter side tail */}
            <mesh position={[-0.03, -0.065, -0.01]} castShadow>
              <boxGeometry args={[0.055, 0.13, 0.022]} />
              <meshStandardMaterial
                color={WEARABLE_PALETTES.winterScarf.tail}
                flatShading
              />
            </mesh>
          </group>
        </group>
      )}

      {/* Dev Lanyard */}
      {neckwear === 'dev_lanyard' && (
        <group>
          {/* Thin colored strap around collar */}
          <mesh position={[0, 0, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.19, 0.012, 4, 12]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.devLanyard.strap}
              flatShading
            />
          </mesh>
          {/* Mini ID pass badge hanging down */}
          <group position={[0, -0.15, 0.2]}>
            {/* Clip */}
            <mesh position={[0, 0.05, 0]}>
              <boxGeometry args={[0.02, 0.02, 0.01]} />
              <meshStandardMaterial color={WEARABLE_PALETTES.devLanyard.clip} />
            </mesh>
            {/* Laminated White Card */}
            <mesh position={[0, 0, 0]} castShadow>
              <boxGeometry args={[0.065, 0.09, 0.006]} />
              <meshStandardMaterial
                color={WEARABLE_PALETTES.devLanyard.card}
                flatShading
              />
            </mesh>
            {/* Blue Header Stripe */}
            <mesh position={[0, 0.032, 0.004]}>
              <boxGeometry args={[0.062, 0.018, 0.002]} />
              <meshStandardMaterial
                color={WEARABLE_PALETTES.devLanyard.cardHeader}
              />
            </mesh>
            {/* Photo placeholder */}
            <mesh position={[-0.014, 0.004, 0.004]}>
              <boxGeometry args={[0.024, 0.024, 0.002]} />
              <meshStandardMaterial color="#64748b" />
            </mesh>
          </group>
        </group>
      )}

      {/* Bowtie */}
      {neckwear === 'bowtie' && (
        <group position={[0, 0, 0.2]}>
          {/* Center Knot */}
          <mesh position={[0, 0, 0]}>
            <boxGeometry args={[0.028, 0.028, 0.024]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.bowtie.knot}
              flatShading
            />
          </mesh>
          {/* Left Butterfly Wing */}
          <mesh position={[-0.045, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <coneGeometry args={[0.045, 0.07, 3]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.bowtie.satin}
              flatShading
            />
          </mesh>
          {/* Right Butterfly Wing */}
          <mesh position={[0.045, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
            <coneGeometry args={[0.045, 0.07, 3]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.bowtie.satin}
              flatShading
            />
          </mesh>
        </group>
      )}
    </group>
  );
}

// ==========================================
// 4. HANDHELD COMPONENT
// ==========================================

export interface CreatureHandheldProps {
  handheld?: CreatureHandheldItem;
}

export function CreatureHandheldSlot({
  handheld = 'none'
}: CreatureHandheldProps): React.JSX.Element | null {
  if (handheld === 'none') return null;

  return (
    <group
      name="world-wearable-handheld"
      position={WEARABLE_ANCHORS.handheld}
      userData={{
        testId: 'world-wearable-handheld',
        item: handheld
      }}
    >
      {/* Rubber Duck Mascot */}
      {handheld === 'rubber_duck' && (
        <group position={[0, 0, 0.02]}>
          {/* Duck body */}
          <mesh castShadow>
            <sphereGeometry args={[0.045, 8, 6]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.rubberDuck.body}
              flatShading
            />
          </mesh>
          {/* Duck head */}
          <mesh position={[0, 0.038, 0.022]} castShadow>
            <sphereGeometry args={[0.032, 6, 5]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.rubberDuck.body}
              flatShading
            />
          </mesh>
          {/* Orange beak */}
          <mesh position={[0, 0.036, 0.054]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.014, 0.025, 4]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.rubberDuck.beak}
              flatShading
            />
          </mesh>
          {/* Duck eyes */}
          <mesh position={[-0.016, 0.046, 0.045]}>
            <sphereGeometry args={[0.005, 4, 4]} />
            <meshBasicMaterial color={WEARABLE_PALETTES.rubberDuck.eye} />
          </mesh>
          <mesh position={[0.016, 0.046, 0.045]}>
            <sphereGeometry args={[0.005, 4, 4]} />
            <meshBasicMaterial color={WEARABLE_PALETTES.rubberDuck.eye} />
          </mesh>
        </group>
      )}

      {/* Stylus Pen */}
      {handheld === 'stylus_pen' && (
        <group rotation={[-0.6, 0, 0]}>
          {/* Pen Barrel */}
          <mesh castShadow>
            <cylinderGeometry args={[0.008, 0.008, 0.16, 6]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.stylusPen.barrel}
              flatShading
            />
          </mesh>
          {/* Grip ring */}
          <mesh position={[0, -0.04, 0]}>
            <cylinderGeometry args={[0.009, 0.009, 0.035, 6]} />
            <meshStandardMaterial color={WEARABLE_PALETTES.stylusPen.grip} />
          </mesh>
          {/* Tapered Nib */}
          <mesh position={[0, -0.09, 0]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[0.008, 0.024, 6]} />
            <meshStandardMaterial color={WEARABLE_PALETTES.stylusPen.tip} />
          </mesh>
        </group>
      )}

      {/* Customizable Ceramic Coffee Mug */}
      {handheld === 'coffee_mug' && (
        <group rotation={[Math.PI / 2, 0, 0]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.042, 0.036, 0.095, 8]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.coffeeMug.ceramic}
              flatShading
            />
          </mesh>
          {/* Coffee liquid surface inside */}
          <mesh position={[0, 0.038, 0]}>
            <cylinderGeometry args={[0.038, 0.038, 0.006, 8]} />
            <meshBasicMaterial color={WEARABLE_PALETTES.coffeeMug.coffee} />
          </mesh>
          {/* Handle */}
          <mesh position={[0.044, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
            <torusGeometry args={[0.022, 0.007, 6, 10, Math.PI]} />
            <meshStandardMaterial
              color={WEARABLE_PALETTES.coffeeMug.handle}
              flatShading
            />
          </mesh>
        </group>
      )}
    </group>
  );
}

// ==========================================
// 5. UNIFIED CREATURE WEARABLES COMPONENT
// ==========================================

export interface CreatureWearablesProps {
  wearables?: Partial<CreatureWearablesType> | null;
  earStyle?: CreatureEarStyle;
  isWalking?: boolean;
  isWorking?: boolean;
}

/**
 * Composite preview component rendering all equipped creature wearables.
 * Used directly or for isolated turntable previews.
 */
export function CreatureWearables({
  wearables,
  earStyle = 'otter_round',
  isWalking = false,
  isWorking = false
}: CreatureWearablesProps): React.JSX.Element {
  return (
    <group name="world-creature-wearables">
      <CreatureHeadwearSlot
        headwear={wearables?.headwear}
        earStyle={earStyle}
        isWalking={isWalking}
        isWorking={isWorking}
      />
      <CreatureEyewearSlot eyewear={wearables?.eyewear} />
      <CreatureNeckwearSlot neckwear={wearables?.neckwear} isWalking={isWalking} />
      <CreatureHandheldSlot handheld={wearables?.handheld} />
    </group>
  );
}

// Re-export individual slots for direct mounting into rig refs
export const CreatureHeadwear = CreatureHeadwearSlot;
export const CreatureEyewear = CreatureEyewearSlot;
export const CreatureNeckwear = CreatureNeckwearSlot;
export const CreatureHandheld = CreatureHandheldSlot;
