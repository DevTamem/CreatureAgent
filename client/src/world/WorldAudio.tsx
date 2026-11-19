import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { RAIN_LOOP_TRACK, soundEngine } from '../audio/soundEngine.js';
import type { AudioPreferences } from '../audio/soundEngine.js';
import { advanceFootsteps } from './feedback.js';
import type { BoundWorkstation } from './workstationBinding.js';
import type { WeatherMode } from './environmentConfig.js';
import { stepRainAudioBlend } from './useDayNightCycle.js';

/** Typing ambience is audible only within this distance (m) of an actively working creature. */
export const TYPING_AUDIBLE_RADIUS = 4;
const TYPING_INTERVAL_S = 0.16;
const RAIN_INTERVAL_S = 0.22;

/**
 * Renders no geometry. Syncs audio preferences to the shared engine and plays footsteps (from the
 * camera's measured horizontal speed), positional typing ambience at working workstations, and
 * smoothly fades in `rain_loop.mp3` ambient rain audio when weather is toggled to `rainy`.
 * Allocation-free inside `useFrame`.
 */
export function WorldAudio({
  boundWorkstations,
  audio,
  enabled,
  weather = 'clear'
}: {
  boundWorkstations: readonly BoundWorkstation[];
  audio: AudioPreferences;
  /** False while an overlay is open or the pointer is unlocked: no footsteps/ambience. */
  enabled: boolean;
  weather?: WeatherMode;
}): React.JSX.Element | null {
  const camera = useThree((s) => s.camera);
  const last = useRef({ x: camera.position.x, z: camera.position.z, init: false });
  const acc = useRef(0);
  const typingClock = useRef(0);
  const rainClock = useRef(0);
  const rainBlendRef = useRef(weather === 'rainy' ? 1 : 0);

  useEffect(() => {
    soundEngine.setPreferences(audio);
  }, [audio]);

  useEffect(() => {
    if (weather === 'clear' && rainBlendRef.current === 0) {
      soundEngine.setRainLoopVolume(0, RAIN_LOOP_TRACK);
    }
  }, [weather]);

  const workingSpots = useMemo(
    () =>
      boundWorkstations
        .filter((b) => b.visualStatus === 'working')
        .map((b) => ({ x: b.ws.position[0], z: b.ws.position[2] })),
    [boundWorkstations]
  );
  const spotsRef = useRef(workingSpots);
  spotsRef.current = workingSpots;

  useFrame((_, dt) => {
    // Smoothly fade rain_loop.mp3 volume blend regardless of pointer lock
    const nextRainBlend = stepRainAudioBlend(rainBlendRef.current, weather, dt);
    if (nextRainBlend !== rainBlendRef.current) {
      rainBlendRef.current = nextRainBlend;
      soundEngine.setRainLoopVolume(nextRainBlend, RAIN_LOOP_TRACK);
    }
    if (rainBlendRef.current > 0.05) {
      rainClock.current += dt;
      if (rainClock.current >= RAIN_INTERVAL_S) {
        rainClock.current = 0;
        soundEngine.play('rain');
      }
    }

    const l = last.current;
    const cx = camera.position.x;
    const cz = camera.position.z;
    if (!l.init) {
      l.x = cx;
      l.z = cz;
      l.init = true;
      return;
    }
    const clamped = Math.max(dt, 1e-4);
    const speed = Math.hypot(cx - l.x, cz - l.z) / clamped;
    l.x = cx;
    l.z = cz;
    if (!enabled) {
      acc.current = 0;
      return;
    }
    const stepped = advanceFootsteps(acc.current, Math.min(speed, 8), dt);
    acc.current = stepped.accumulated;
    if (stepped.step) soundEngine.play('footstep');

    typingClock.current += dt;
    if (typingClock.current >= TYPING_INTERVAL_S) {
      typingClock.current = 0;
      const spots = spotsRef.current;
      for (let i = 0; i < spots.length; i++) {
        const s = spots[i]!;
        if (Math.hypot(s.x - cx, s.z - cz) <= TYPING_AUDIBLE_RADIUS) {
          soundEngine.play('typing');
          break;
        }
      }
    }
  });

  return null;
}

