import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ObjectLabel } from './ObjectLabel.js';
import { SoftBoxGeometry, ToonMaterial } from './toon/toonStyle.js';
import {
  OFFICE_CORNER_SPEAKERS,
  OFFICE_SPEAKER_SWITCH,
  type CornerSpeakerSpec
} from './worldConfig.js';

export interface OfficeCornerSpeakersProps {
  /** True when the office PA/speakers are unmuted via the wall switch. */
  enabled: boolean;
  /** True when the Breakroom TV is actively streaming the Lo-Fi channel. */
  streaming: boolean;
}

function CornerSpeakerUnit({
  spec,
  enabled,
  streaming,
  phaseOffset
}: {
  spec: CornerSpeakerSpec;
  enabled: boolean;
  streaming: boolean;
  phaseOffset: number;
}): React.JSX.Element {
  const wooferRef = useRef<THREE.Mesh>(null);
  const ledMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const clockRef = useRef(phaseOffset);
  const isPlaying = enabled && streaming;

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    clockRef.current += dt;

    const woofer = wooferRef.current;
    if (woofer) {
      if (isPlaying) {
        const beat = 1 + Math.sin(clockRef.current * 11.5) * 0.065;
        woofer.scale.set(beat, beat, 1);
      } else {
        woofer.scale.set(1, 1, 1);
      }
    }

    const ledMat = ledMatRef.current;
    if (ledMat) {
      if (isPlaying) {
        const pulse = 1.2 + Math.sin(clockRef.current * 6.0) * 0.45;
        ledMat.color.set('#c084fc');
        ledMat.emissive.set('#a855f7');
        ledMat.emissiveIntensity = pulse;
      } else if (enabled) {
        ledMat.color.set('#38bdf8');
        ledMat.emissive.set('#0ea5e9');
        ledMat.emissiveIntensity = 0.7;
      } else {
        ledMat.color.set('#475569');
        ledMat.emissive.set('#000000');
        ledMat.emissiveIntensity = 0;
      }
    }
  });

  return (
    <group
      position={spec.position}
      rotation={[0, spec.rotY, 0]}
      name={spec.id}
      userData={{
        testId: `world-${spec.id}`,
        enabled,
        streaming: isPlaying
      }}
    >
      {/* Wall-mount bracket */}
      <mesh position={[0, 0.04, -0.17]}>
        <boxGeometry args={[0.12, 0.14, 0.08]} />
        <ToonMaterial color="#475569" outline={false} />
      </mesh>

      {/* Main speaker enclosure tilted slightly downward toward the room */}
      <group rotation={[0.18, 0, 0]}>
        <mesh castShadow>
          <SoftBoxGeometry args={[0.34, 0.48, 0.28]} />
          <ToonMaterial color="#1e293b" />
        </mesh>

        {/* Front acoustic baffle */}
        <mesh position={[0, 0, 0.138]}>
          <boxGeometry args={[0.28, 0.42, 0.02]} />
          <ToonMaterial color="#334155" outline={false} />
        </mesh>

        {/* Tweeter ring + dome */}
        <mesh position={[0, 0.12, 0.15]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.042, 0.046, 0.014, 16]} />
          <ToonMaterial color="#0f172a" outline={false} />
        </mesh>
        <mesh position={[0, 0.12, 0.156]}>
          <sphereGeometry args={[0.024, 12, 10]} />
          <ToonMaterial color="#64748b" outline={false} />
        </mesh>

        {/* Woofer surround ring */}
        <mesh position={[0, -0.06, 0.15]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.105, 0.112, 0.016, 20]} />
          <ToonMaterial color="#0f172a" outline={false} />
        </mesh>

        {/* Pulsing woofer cone */}
        <mesh ref={wooferRef} position={[0, -0.06, 0.156]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.082, 0.052, 0.018, 20]} />
          <ToonMaterial color={isPlaying ? '#475569' : '#334155'} outline={false} />
        </mesh>

        {/* Dust cap */}
        <mesh position={[0, -0.06, 0.165]}>
          <sphereGeometry args={[0.026, 12, 10]} />
          <ToonMaterial color="#1e293b" outline={false} />
        </mesh>

        {/* Status LED */}
        <mesh position={[0.11, 0.18, 0.152]}>
          <sphereGeometry args={[0.014, 10, 8]} />
          <meshStandardMaterial
            ref={ledMatRef}
            color={isPlaying ? '#c084fc' : enabled ? '#38bdf8' : '#475569'}
            emissive={isPlaying ? '#a855f7' : enabled ? '#0ea5e9' : '#000000'}
            emissiveIntensity={isPlaying ? 1.4 : enabled ? 0.7 : 0}
            toneMapped={false}
          />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Four corner-mounted 3D speakers in the Main Open Office that stream the Breakroom TV's
 * Lo-Fi radio channel when active and unmuted.
 */
export function OfficeCornerSpeakers({
  enabled,
  streaming
}: OfficeCornerSpeakersProps): React.JSX.Element {
  return (
    <group
      name="world-office-speakers"
      userData={{
        testId: 'world-office-speakers',
        enabled,
        streaming: enabled && streaming
      }}
    >
      {OFFICE_CORNER_SPEAKERS.map((spec, idx) => (
        <CornerSpeakerUnit
          key={spec.id}
          spec={spec}
          enabled={enabled}
          streaming={streaming}
          phaseOffset={idx * 0.4}
        />
      ))}
    </group>
  );
}

/**
 * Interactive 3D smart-home touch pad on the shared west-wall panel to mute/unmute the corner speakers.
 */
export function OfficeSpeakerSwitch({
  enabled,
  streaming,
  targeted = false
}: OfficeCornerSpeakersProps & { targeted?: boolean }): React.JSX.Element {
  const isPlaying = enabled && streaming;
  const accentColor = isPlaying ? '#c084fc' : enabled ? '#38bdf8' : '#475569';
  const emissiveColor = isPlaying ? '#a855f7' : enabled ? '#0ea5e9' : '#000000';

  return (
    <group
      position={OFFICE_SPEAKER_SWITCH.position}
      name="world-office-speaker-switch"
      userData={{
        testId: 'world-office-speaker-switch',
        enabled,
        streaming: isPlaying
      }}
    >
      {/* Dark glass touch tile */}
      <mesh position={[0.002, 0, 0]} castShadow>
        <SoftBoxGeometry args={[0.02, 0.21, 0.17]} />
        <meshStandardMaterial color="#0b1120" roughness={0.18} metalness={0.25} />
      </mesh>

      {/* Equalizer / audio wave touch icon */}
      <mesh position={[0.014, 0.02, -0.02]}>
        <boxGeometry args={[0.005, 0.028, 0.008]} />
        <meshStandardMaterial
          color={accentColor}
          emissive={emissiveColor}
          emissiveIntensity={enabled ? 0.9 : 0}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0.014, 0.02, 0]}>
        <boxGeometry args={[0.005, 0.048, 0.008]} />
        <meshStandardMaterial
          color={accentColor}
          emissive={emissiveColor}
          emissiveIntensity={enabled ? 0.9 : 0}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0.014, 0.02, 0.02]}>
        <boxGeometry args={[0.005, 0.034, 0.008]} />
        <meshStandardMaterial
          color={accentColor}
          emissive={emissiveColor}
          emissiveIntensity={enabled ? 0.9 : 0}
          toneMapped={false}
        />
      </mesh>

      {/* Sleek glowing status bar along bottom of touch tile */}
      <mesh position={[0.014, -0.068, 0]}>
        <boxGeometry args={[0.006, 0.012, 0.095]} />
        <meshStandardMaterial
          color={isPlaying ? '#c084fc' : enabled ? '#38bdf8' : '#334155'}
          emissive={emissiveColor}
          emissiveIntensity={isPlaying ? 1.6 : enabled ? 1.1 : 0}
          toneMapped={false}
        />
      </mesh>

      <ObjectLabel position={[0.14, 0.22, 0]} visible={targeted} data-testid="world-label-speaker-switch">
        <span>Office Speakers</span>
        <small> · {enabled ? (streaming ? 'LIVE' : 'ON') : 'MUTED'}</small>
      </ObjectLabel>
    </group>
  );
}
