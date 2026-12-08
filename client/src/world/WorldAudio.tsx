import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  AMBIENT_SOUND_KINDS,
  AMBIENT_SOUND_ROOM,
  RAIN_LOOP_TRACK,
  calculateOfficeSpeakerSpatialVolume,
  calculateTvSpatialVolume,
  soundEngine
} from '../audio/soundEngine.js';
import type { AudioPreferences } from '../audio/soundEngine.js';
import { acousticEngine, type AcousticZoneState, type RoomId } from '../audio/acousticEngine.js';
import {
  initYouTubeAudio,
  playYouTubeAudio,
  pauseYouTubeAudio,
  setYouTubeAudioVolume,
  DEFAULT_LOFI_VIDEO_ID
} from '../audio/youtubeAudio.js';
import { advanceFootsteps } from './feedback.js';
import type { BoundWorkstation } from './workstationBinding.js';
import type { WeatherMode } from './environmentConfig.js';
import { stepRainAudioBlend } from './useDayNightCycle.js';

/** Typing ambience is audible only within this distance (m) of an actively working creature. */
export const TYPING_AUDIBLE_RADIUS = 4;
const TYPING_INTERVAL_S = 0.16;
const RAIN_INTERVAL_S = 0.22;
export const TV_LOFI_INTERVAL_S = 0.35;
export const AMBIENT_ROOM_LOOP_INTERVAL_S = 0.42;

/**
 * Computes the audible gain for the Personal Office vinyl turntable.
 * Music played inside the Personal Office is isolated to that room and
 * completely silent outside of it.
 */
export function calculatePersonalVinylGain(
  personalVinylActive: boolean,
  playerRoom: RoomId,
  personalZone: Pick<AcousticZoneState, 'attenuationGain' | 'distanceVolume'>
): number {
  if (!personalVinylActive || playerRoom !== 'personal') {
    return 0;
  }
  return personalZone.attenuationGain * personalZone.distanceVolume;
}

/**
 * Renders no geometry. Syncs audio preferences to the shared engine and plays footsteps (from the
 * camera's measured horizontal speed), positional typing ambience at working workstations,
 * smoothly fades in `rain_loop.mp3` ambient rain audio when weather is toggled to `rainy`,
 * modulates Breakroom TV 3D spatial proximity audio across broadcast channels (P19.3), and
 * feeds player spatial coordinates into `acousticEngine` / `soundEngine` for room-aware
 * low-pass filter dampening and zone ambient loops (P20.2).
 * Allocation-free inside `useFrame`.
 */
export function WorldAudio({
  boundWorkstations,
  audio,
  enabled,
  weather = 'clear',
  tvChannelIndex = 0,
  tvIsStatic = false,
  tvPoweredOn = true,
  officeSpeakersEnabled = true,
  lofiVideoId = DEFAULT_LOFI_VIDEO_ID,
  personalVinylActive = false
}: {
  boundWorkstations: readonly BoundWorkstation[];
  audio: AudioPreferences;
  /** False while an overlay is open or the pointer is unlocked: no footsteps/ambience. */
  enabled: boolean;
  weather?: WeatherMode;
  tvChannelIndex?: number;
  tvIsStatic?: boolean;
  tvPoweredOn?: boolean;
  officeSpeakersEnabled?: boolean;
  lofiVideoId?: string;
  personalVinylActive?: boolean;
}): React.JSX.Element | null {
  const camera = useThree((s) => s.camera);
  const last = useRef({ x: camera.position.x, z: camera.position.z, init: false });
  const acc = useRef(0);
  const typingClock = useRef(0);
  const rainClock = useRef(0);
  const ambientClock = useRef(0);
  const rainBlendRef = useRef(weather === 'rainy' ? 1 : 0);

  useEffect(() => {
    soundEngine.setPreferences(audio);
    acousticEngine.setMuted(!audio.soundEnabled || audio.soundVolume <= 0);
  }, [audio]);

  useEffect(() => {
    initYouTubeAudio('lofi-yt-player', DEFAULT_LOFI_VIDEO_ID);
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibilityChange = () => {
      const hidden = Boolean(document.hidden);
      soundEngine.setTabHidden(hidden);
      acousticEngine.setTabHidden(hidden);
      if (hidden) {
        setYouTubeAudioVolume(0);
        pauseYouTubeAudio();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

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

    // Feed player coordinates into the room-aware acoustic dampening engine (P20.2)
    acousticEngine.updatePlayerPosition(cx, cz);
    soundEngine.updatePlayerPosition(cx, cz);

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
          soundEngine.play('typing', 1, 'main');
          break;
        }
      }
    }

    // Trigger continuous room-specific ambient background loops routed through BiquadFilterNodes (P20.2)
    if (audio.soundEnabled && !soundEngine.isTabHidden()) {
      ambientClock.current += dt;
      if (ambientClock.current >= AMBIENT_ROOM_LOOP_INTERVAL_S) {
        ambientClock.current = 0;
        for (let i = 0; i < AMBIENT_SOUND_KINDS.length; i++) {
          const kind = AMBIENT_SOUND_KINDS[i]!;
          const originRoom = AMBIENT_SOUND_ROOM[kind];
          const zone = acousticEngine.getZoneState(originRoom);
          if (zone.distanceVolume > 0.05) {
            soundEngine.play(kind, 1, originRoom);
          }
        }
      }
    }

    // Modulate Breakroom TV spatial proximity audio based on player distance
    const tvSpatialVol = calculateTvSpatialVolume(cx, cz);
    soundEngine.setTvSpatialVolume(tvSpatialVol);
    soundEngine.setTvChannel(tvChannelIndex, tvPoweredOn);

    // Sync real YouTube Lo-Fi Radio stream with Breakroom TV + Office Corner Speakers + Personal Vinyl Turntable
    const isTvLofiActive = tvChannelIndex === 2 && !tvIsStatic && tvPoweredOn;
    const isLofiActive = isTvLofiActive || personalVinylActive;
    const breakroomAttenuation = acousticEngine.getZoneState('breakroom').attenuationGain;
    const tvContribution = isTvLofiActive ? tvSpatialVol * breakroomAttenuation : 0;
    const speakerSpatialVol =
      isTvLofiActive && officeSpeakersEnabled
        ? calculateOfficeSpeakerSpatialVolume(cx, cz)
        : 0;
    const mainAttenuation = acousticEngine.getZoneState('main').attenuationGain;
    const speakerContribution = speakerSpatialVol * mainAttenuation;
    const personalZone = acousticEngine.getZoneState('personal');
    const vinylContribution = calculatePersonalVinylGain(
      personalVinylActive,
      acousticEngine.getPlayerRoom(),
      personalZone
    );
    const combinedLofiGain = Math.max(tvContribution, speakerContribution, vinylContribution);

    if (isLofiActive && audio.soundEnabled && !soundEngine.isTabHidden() && combinedLofiGain > 0.001) {
      const targetVolume = Math.round(combinedLofiGain * audio.soundVolume * 100);
      setYouTubeAudioVolume(targetVolume);
      playYouTubeAudio(lofiVideoId);
    } else {
      setYouTubeAudioVolume(0);
      if (!isLofiActive || !audio.soundEnabled || soundEngine.isTabHidden()) {
        pauseYouTubeAudio();
      }
    }
  });

  return null;
}
