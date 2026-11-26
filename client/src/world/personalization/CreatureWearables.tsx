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
import { SoftBoxGeometry, ToonMaterial } from '../toon/toonStyle.js';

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
            <ToonMaterial 
              color={WEARABLE_PALETTES.propellerCap.dome} />
          </mesh>
          {/* Visor / Brim sticking forward */}
          <mesh position={[0, -0.01, 0.16]} rotation={[0.12, 0, 0]} castShadow>
            <SoftBoxGeometry args={[0.16, 0.015, 0.09]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.propellerCap.visor} />
          </mesh>
          {/* Mast */}
          <mesh position={[0, 0.245, 0]}>
            <cylinderGeometry args={[0.01, 0.01, 0.05, 20]} />
            <ToonMaterial  color={WEARABLE_PALETTES.propellerCap.mast} outline={false} />
          </mesh>
          {/* Rotating propeller assembly */}
          <group ref={propellerRef} position={[0, 0.27, 0]}>
            <mesh position={[0, 0, 0]}>
              <sphereGeometry args={[0.018, 16, 12]} />
              <ToonMaterial 
                color={WEARABLE_PALETTES.propellerCap.capButton} outline={false} />
            </mesh>
            <mesh position={[0.065, 0, 0]}>
              <SoftBoxGeometry args={[0.12, 0.008, 0.024]} />
              <ToonMaterial 
                color={WEARABLE_PALETTES.propellerCap.blade1} />
            </mesh>
            <mesh position={[-0.065, 0, 0]}>
              <SoftBoxGeometry args={[0.12, 0.008, 0.024]} />
              <ToonMaterial 
                color={WEARABLE_PALETTES.propellerCap.blade2} />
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
            <ToonMaterial 
              color={WEARABLE_PALETTES.headphones.headband} />
          </mesh>
          {/* Left Earcup */}
          <group position={[-0.22, 0.02, 0]} rotation={[0, 0, Math.PI / 2]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.08, 0.08, 0.05, 20]} />
              <ToonMaterial 
                color={WEARABLE_PALETTES.headphones.earcups} />
            </mesh>
            <mesh position={[0, 0.026, 0]}>
              <cylinderGeometry args={[0.07, 0.07, 0.01, 20]} />
              <ToonMaterial 
                color={WEARABLE_PALETTES.headphones.cushion} />
            </mesh>
            <mesh position={[0, -0.024, 0]}>
              <torusGeometry args={[0.075, 0.008, 6, 12]} />
              <ToonMaterial 
                color={WEARABLE_PALETTES.headphones.accentRing}
                emissive={WEARABLE_PALETTES.headphones.accentRing}
                emissiveIntensity={0.4} outline={false} />
            </mesh>
          </group>
          {/* Right Earcup */}
          <group position={[0.22, 0.02, 0]} rotation={[0, 0, -Math.PI / 2]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.08, 0.08, 0.05, 20]} />
              <ToonMaterial 
                color={WEARABLE_PALETTES.headphones.earcups} />
            </mesh>
            <mesh position={[0, 0.026, 0]}>
              <cylinderGeometry args={[0.07, 0.07, 0.01, 20]} />
              <ToonMaterial 
                color={WEARABLE_PALETTES.headphones.cushion} />
            </mesh>
            <mesh position={[0, -0.024, 0]}>
              <torusGeometry args={[0.075, 0.008, 6, 12]} />
              <ToonMaterial 
                color={WEARABLE_PALETTES.headphones.accentRing}
                emissive={WEARABLE_PALETTES.headphones.accentRing}
                emissiveIntensity={0.4} outline={false} />
            </mesh>
          </group>
        </group>
      )}

      {/* Wizard Hat */}
      {headwear === 'wizard_hat' && (
        <group position={[0, -0.08, -0.02]} rotation={[-0.14, 0, 0]}>
          {/* Wide Circular Brim Disc */}
          <mesh position={[0, 0.01, 0]} castShadow>
            <cylinderGeometry args={[0.34, 0.34, 0.02, 20]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.wizardHat.brim} />
          </mesh>
          {/* Tall Conical Hat */}
          <mesh position={[0, 0.22, 0]} castShadow>
            <coneGeometry args={[0.22, 0.45, 20]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.wizardHat.cone} />
          </mesh>
          {/* Hat Ribbon Band */}
          <mesh position={[0, 0.035, 0]}>
            <cylinderGeometry args={[0.225, 0.225, 0.03, 20]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.wizardHat.band} />
          </mesh>
          {/* Star Buckle Emblem */}
          <mesh position={[0, 0.038, 0.226]}>
            <octahedronGeometry args={[0.026, 0]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.wizardHat.star}
              emissive={WEARABLE_PALETTES.wizardHat.star}
              emissiveIntensity={0.6} outline={false} />
          </mesh>
        </group>
      )}

      {/* Beanie */}
      {headwear === 'beanie' && (
        <group position={[0, -0.13, 0]}>
          {/* Snug Cap Dome */}
          <mesh position={[0, 0.06, 0]} castShadow>
            <sphereGeometry args={[0.225, 8, 6, 0, Math.PI * 2, 0, Math.PI / 1.7]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.beanie.dome} />
          </mesh>
          {/* Rolled Cuff Rim */}
          <mesh position={[0, 0.01, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.22, 0.03, 6, 14]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.beanie.cuff} />
          </mesh>
          {/* Top Pom-Pom */}
          <mesh position={[0, 0.23, 0]}>
            <sphereGeometry args={[0.045, 16, 12]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.beanie.pompom} />
          </mesh>
        </group>
      )}

      {/* Top Hat */}
      {headwear === 'top_hat' && (
        <group position={[0, -0.06, 0]}>
          {/* Flat Brim Disc */}
          <mesh position={[0, 0.01, 0]} castShadow>
            <cylinderGeometry args={[0.26, 0.26, 0.015, 20]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.topHat.brim} />
          </mesh>
          {/* Cylindrical Satin Stovepipe Crown */}
          <mesh position={[0, 0.14, 0]} castShadow>
            <cylinderGeometry args={[0.16, 0.16, 0.26, 20]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.topHat.stovepipe} />
          </mesh>
          {/* Colored Ribbon Band */}
          <mesh position={[0, 0.035, 0]}>
            <cylinderGeometry args={[0.165, 0.165, 0.04, 20]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.topHat.ribbon} />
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
            <SoftBoxGeometry args={[0.08, 0.065, 0.015]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.nerdGlasses.frame} />
          </mesh>
          {/* Left Lens */}
          <mesh position={[-0.08, 0, 0.008]}>
            <SoftBoxGeometry args={[0.065, 0.05, 0.005]} />
            <meshBasicMaterial
              color={WEARABLE_PALETTES.nerdGlasses.lens}
              transparent
              opacity={0.45}
            />
          </mesh>
          {/* Right Frame */}
          <mesh position={[0.08, 0, 0]}>
            <SoftBoxGeometry args={[0.08, 0.065, 0.015]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.nerdGlasses.frame} />
          </mesh>
          {/* Right Lens */}
          <mesh position={[0.08, 0, 0.008]}>
            <SoftBoxGeometry args={[0.065, 0.05, 0.005]} />
            <meshBasicMaterial
              color={WEARABLE_PALETTES.nerdGlasses.lens}
              transparent
              opacity={0.45}
            />
          </mesh>
          {/* Center Nose Bridge */}
          <mesh position={[0, 0.01, 0]}>
            <SoftBoxGeometry args={[0.05, 0.012, 0.015]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.nerdGlasses.frame} />
          </mesh>
          {/* Left Temple Bar */}
          <mesh position={[-0.125, 0, -0.06]}>
            <SoftBoxGeometry args={[0.012, 0.012, 0.12]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.nerdGlasses.temples} />
          </mesh>
          {/* Right Temple Bar */}
          <mesh position={[0.125, 0, -0.06]}>
            <SoftBoxGeometry args={[0.012, 0.012, 0.12]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.nerdGlasses.temples} />
          </mesh>
        </group>
      )}

      {/* Cyber Visor */}
      {eyewear === 'cyber_visor' && (
        <group>
          {/* Glowing horizontal visor strip */}
          <mesh position={[0, 0, 0]}>
            <SoftBoxGeometry args={[0.26, 0.045, 0.035]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.cyberVisor.neonVisor}
              emissive={WEARABLE_PALETTES.cyberVisor.emissive}
              emissiveIntensity={0.9} outline={false} />
          </mesh>
          {/* Side mounts */}
          <mesh position={[-0.13, 0, -0.03]}>
            <SoftBoxGeometry args={[0.018, 0.04, 0.07]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.cyberVisor.frame} />
          </mesh>
          <mesh position={[0.13, 0, -0.03]}>
            <SoftBoxGeometry args={[0.018, 0.04, 0.07]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.cyberVisor.frame} />
          </mesh>
        </group>
      )}

      {/* Sunglasses */}
      {eyewear === 'sunglasses' && (
        <group>
          {/* Sleek metallic upper browline bar */}
          <mesh position={[0, 0.018, 0]}>
            <SoftBoxGeometry args={[0.24, 0.015, 0.02]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.sunglasses.browline} />
          </mesh>
          {/* Left Aviator Dark Lens */}
          <mesh position={[-0.075, -0.015, 0.005]}>
            <SoftBoxGeometry args={[0.085, 0.055, 0.014]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.sunglasses.lenses} />
          </mesh>
          {/* Right Aviator Dark Lens */}
          <mesh position={[0.075, -0.015, 0.005]}>
            <SoftBoxGeometry args={[0.085, 0.055, 0.014]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.sunglasses.lenses} />
          </mesh>
        </group>
      )}

      {/* Monocle */}
      {eyewear === 'monocle' && (
        <group position={[0.08, 0, 0]}>
          {/* Brass circular rim over right eye */}
          <mesh rotation={[0, 0, 0]}>
            <torusGeometry args={[0.04, 0.006, 6, 14]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.monocle.rim} />
          </mesh>
          {/* Lens with subtle shine */}
          <mesh position={[0, 0, 0.004]}>
            <cylinderGeometry args={[0.038, 0.038, 0.004, 20]} />
            <meshBasicMaterial
              color={WEARABLE_PALETTES.monocle.lens}
              transparent
              opacity={0.4}
            />
          </mesh>
          {/* Cord draping down */}
          <mesh position={[0.04, -0.07, -0.01]} rotation={[0, 0, -0.15]}>
            <cylinderGeometry args={[0.003, 0.003, 0.14, 4]} />
            <ToonMaterial  color={WEARABLE_PALETTES.monocle.cord} outline={false} />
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
            <ToonMaterial 
              color={WEARABLE_PALETTES.winterScarf.wrap} />
          </mesh>
          {/* Two hanging rectangular scarf tails */}
          <group ref={scarfTailsRef} position={[0, -0.04, 0.2]}>
            <mesh position={[0.05, -0.09, 0]} castShadow>
              <SoftBoxGeometry args={[0.065, 0.18, 0.024]} />
              <ToonMaterial 
                color={WEARABLE_PALETTES.winterScarf.tail} />
            </mesh>
            {/* Scarf white stripe accent */}
            <mesh position={[0.05, -0.06, 0.008]}>
              <SoftBoxGeometry args={[0.068, 0.03, 0.012]} />
              <ToonMaterial 
                color={WEARABLE_PALETTES.winterScarf.stripe} />
            </mesh>
            {/* Shorter side tail */}
            <mesh position={[-0.03, -0.065, -0.01]} castShadow>
              <SoftBoxGeometry args={[0.055, 0.13, 0.022]} />
              <ToonMaterial 
                color={WEARABLE_PALETTES.winterScarf.tail} />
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
            <ToonMaterial 
              color={WEARABLE_PALETTES.devLanyard.strap} />
          </mesh>
          {/* Mini ID pass badge hanging down */}
          <group position={[0, -0.15, 0.2]}>
            {/* Clip */}
            <mesh position={[0, 0.05, 0]}>
              <SoftBoxGeometry args={[0.02, 0.02, 0.01]} />
              <ToonMaterial  color={WEARABLE_PALETTES.devLanyard.clip} />
            </mesh>
            {/* Laminated White Card */}
            <mesh position={[0, 0, 0]} castShadow>
              <SoftBoxGeometry args={[0.065, 0.09, 0.006]} />
              <ToonMaterial 
                color={WEARABLE_PALETTES.devLanyard.card} />
            </mesh>
            {/* Blue Header Stripe */}
            <mesh position={[0, 0.032, 0.004]}>
              <SoftBoxGeometry args={[0.062, 0.018, 0.002]} />
              <ToonMaterial 
                color={WEARABLE_PALETTES.devLanyard.cardHeader} />
            </mesh>
            {/* Photo placeholder */}
            <mesh position={[-0.014, 0.004, 0.004]}>
              <SoftBoxGeometry args={[0.024, 0.024, 0.002]} />
              <ToonMaterial  color="#64748b" />
            </mesh>
          </group>
        </group>
      )}

      {/* Bowtie */}
      {neckwear === 'bowtie' && (
        <group position={[0, 0, 0.2]}>
          {/* Center Knot */}
          <mesh position={[0, 0, 0]}>
            <SoftBoxGeometry args={[0.028, 0.028, 0.024]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.bowtie.knot} />
          </mesh>
          {/* Left Butterfly Wing */}
          <mesh position={[-0.045, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <coneGeometry args={[0.045, 0.07, 3]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.bowtie.satin} />
          </mesh>
          {/* Right Butterfly Wing */}
          <mesh position={[0.045, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
            <coneGeometry args={[0.045, 0.07, 3]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.bowtie.satin} />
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
            <sphereGeometry args={[0.045, 16, 12]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.rubberDuck.body} />
          </mesh>
          {/* Duck head */}
          <mesh position={[0, 0.038, 0.022]} castShadow>
            <sphereGeometry args={[0.032, 16, 12]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.rubberDuck.body} outline={false} />
          </mesh>
          {/* Orange beak */}
          <mesh position={[0, 0.036, 0.054]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.014, 0.025, 4]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.rubberDuck.beak} />
          </mesh>
          {/* Duck eyes */}
          <mesh position={[-0.016, 0.046, 0.045]}>
            <sphereGeometry args={[0.005, 16, 12]} />
            <meshBasicMaterial color={WEARABLE_PALETTES.rubberDuck.eye} />
          </mesh>
          <mesh position={[0.016, 0.046, 0.045]}>
            <sphereGeometry args={[0.005, 16, 12]} />
            <meshBasicMaterial color={WEARABLE_PALETTES.rubberDuck.eye} />
          </mesh>
        </group>
      )}

      {/* Stylus Pen */}
      {handheld === 'stylus_pen' && (
        <group rotation={[-0.6, 0, 0]}>
          {/* Pen Barrel */}
          <mesh castShadow>
            <cylinderGeometry args={[0.008, 0.008, 0.16, 20]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.stylusPen.barrel} outline={false} />
          </mesh>
          {/* Grip ring */}
          <mesh position={[0, -0.04, 0]}>
            <cylinderGeometry args={[0.009, 0.009, 0.035, 20]} />
            <ToonMaterial  color={WEARABLE_PALETTES.stylusPen.grip} outline={false} />
          </mesh>
          {/* Tapered Nib */}
          <mesh position={[0, -0.09, 0]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[0.008, 0.024, 20]} />
            <ToonMaterial  color={WEARABLE_PALETTES.stylusPen.tip} />
          </mesh>
        </group>
      )}

      {/* Customizable Ceramic Coffee Mug */}
      {handheld === 'coffee_mug' && (
        <group rotation={[Math.PI / 2, 0, 0]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.042, 0.036, 0.095, 20]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.coffeeMug.ceramic} />
          </mesh>
          {/* Coffee liquid surface inside */}
          <mesh position={[0, 0.038, 0]}>
            <cylinderGeometry args={[0.038, 0.038, 0.006, 20]} />
            <meshBasicMaterial color={WEARABLE_PALETTES.coffeeMug.coffee} />
          </mesh>
          {/* Handle */}
          <mesh position={[0.044, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
            <torusGeometry args={[0.022, 0.007, 6, 10, Math.PI]} />
            <ToonMaterial 
              color={WEARABLE_PALETTES.coffeeMug.handle} />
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
