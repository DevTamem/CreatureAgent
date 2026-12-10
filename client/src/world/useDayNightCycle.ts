/**
 * Phase 18.2: Frame-interpolated day/night time progression hook & R3F ticker.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  ACCELERATED_CYCLE_MS,
  computeTimeOfDay,
  normalizeTimeOfDay,
  sampleAtmosphere,
  type AtmosphereSample,
  type TimeMode,
  type WeatherMode
} from './environmentConfig.js';

export interface DayNightCycleOptions {
  initialMode?: TimeMode;
  initialTimeOfDay?: number;
  initialWeather?: WeatherMode;
  now?: () => number;
  /** Disable internal real-time interval ticking (e.g. when a controlled state overrides this hook). */
  enabled?: boolean;
}

export interface DayNightCycleState {
  mode: TimeMode;
  timeOfDay: number;
  weather: WeatherMode;
  atmosphere: AtmosphereSample;
  setMode: (nextMode: TimeMode) => void;
  setTimeOfDay: (nextTime: number) => void;
  setWeather: (nextWeather: WeatherMode) => void;
  toggleWeather: () => void;
  /** Advances time by dtSeconds according to the active mode. */
  stepFrame: (dtSeconds: number, nowMs?: number) => void;
}

/**
 * Pure frame step helper: advances normalized `timeOfDay` according to `mode`.
 * - `fixed`: holds `currentTimeOfDay` normalized.
 * - `accelerated`: advances 1 full 24h cycle per 10 real minutes (`dtSeconds / 600`).
 * - `realtime`: derives time from local browser clock `nowMs`.
 */
export function stepTimeOfDay(
  currentTimeOfDay: number,
  mode: TimeMode,
  dtSeconds: number,
  nowMs: number = Date.now(),
  acceleratedCycleMs: number = ACCELERATED_CYCLE_MS
): number {
  if (mode === 'fixed') {
    return normalizeTimeOfDay(currentTimeOfDay);
  }
  if (mode === 'realtime') {
    return computeTimeOfDay('realtime', nowMs, currentTimeOfDay, acceleratedCycleMs);
  }
  const safeDtMs = Number.isFinite(dtSeconds) ? Math.max(0, dtSeconds) * 1000 : 0;
  const safeCycle = acceleratedCycleMs > 0 ? acceleratedCycleMs : ACCELERATED_CYCLE_MS;
  return normalizeTimeOfDay(currentTimeOfDay + safeDtMs / safeCycle);
}

/**
 * Smoothly blends rain ambient audio mix (0..1) toward target weather state.
 */
export function stepRainAudioBlend(
  currentBlend: number,
  weather: WeatherMode,
  dtSeconds: number,
  fadeRatePerSecond = 1.2
): number {
  const target = weather === 'rainy' ? 1 : 0;
  const clampedDt = Math.max(0, Math.min(dtSeconds, 0.25));
  const maxDelta = fadeRatePerSecond * clampedDt;
  if (Math.abs(target - currentBlend) <= maxDelta) {
    return target;
  }
  return Number((currentBlend + Math.sign(target - currentBlend) * maxDelta).toFixed(4));
}

const DEFAULT_NOW = (): number => Date.now();

export function useDayNightCycle(options: DayNightCycleOptions = {}): DayNightCycleState {
  const {
    initialMode = 'realtime',
    initialTimeOfDay = 0.5,
    initialWeather = 'clear',
    now = DEFAULT_NOW,
    enabled = true
  } = options;

  const nowRef = useRef(now);
  nowRef.current = now;

  const [mode, setModeState] = useState<TimeMode>(initialMode);
  const [timeOfDay, setTimeOfDayState] = useState<number>(() =>
    initialMode === 'realtime'
      ? computeTimeOfDay('realtime', now(), initialTimeOfDay)
      : normalizeTimeOfDay(initialTimeOfDay)
  );
  const [weather, setWeatherState] = useState<WeatherMode>(initialWeather);

  const modeRef = useRef<TimeMode>(mode);
  modeRef.current = mode;

  // Keep real-time mode synced to the local system clock once per second (and on tab focus),
  // independent of R3F frame ticking so the website stays on live time even if WebGL is paused.
  useEffect(() => {
    if (!enabled || mode !== 'realtime') return;

    const syncNow = () => {
      setTimeOfDayState(computeTimeOfDay('realtime', nowRef.current()));
    };

    syncNow();
    const intervalId = globalThis.setInterval(syncNow, 1000);
    const onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        syncNow();
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }

    return () => {
      globalThis.clearInterval(intervalId);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
    };
  }, [enabled, mode]);

  const setMode = useCallback((nextMode: TimeMode) => {
    setModeState(nextMode);
    if (nextMode === 'realtime') {
      setTimeOfDayState(computeTimeOfDay('realtime', nowRef.current()));
    }
  }, []);

  const setTimeOfDay = useCallback((nextTime: number) => {
    setModeState('fixed');
    setTimeOfDayState(normalizeTimeOfDay(nextTime));
  }, []);

  const setWeather = useCallback((nextWeather: WeatherMode) => {
    setWeatherState(nextWeather);
  }, []);

  const toggleWeather = useCallback(() => {
    setWeatherState((prev) => (prev === 'rainy' ? 'clear' : 'rainy'));
  }, []);

  const stepFrame = useCallback((dtSeconds: number, nowMs?: number) => {
    const activeMode = modeRef.current;
    if (activeMode === 'fixed') return;
    const timestamp = nowMs ?? nowRef.current();
    setTimeOfDayState((prev) => stepTimeOfDay(prev, activeMode, dtSeconds, timestamp));
  }, []);

  const atmosphere = useMemo(() => sampleAtmosphere(timeOfDay), [timeOfDay]);

  return {
    mode,
    timeOfDay: atmosphere.timeOfDay,
    weather,
    atmosphere,
    setMode,
    setTimeOfDay,
    setWeather,
    toggleWeather,
    stepFrame
  };
}

/**
 * R3F Canvas child component that drives smooth 20 Hz frame-interpolated time progression
 * in `accelerated` mode (`realtime` is synced at 1 Hz by `useDayNightCycle` itself).
 */
export function DayNightCycleTicker({
  mode,
  onStepFrame
}: {
  mode: TimeMode;
  onStepFrame: (dtSeconds: number) => void;
}): null {
  const accumRef = useRef(0);
  useFrame((_, dt) => {
    if (mode !== 'accelerated') return;
    accumRef.current += dt;
    // Throttle React state updates to ~20 Hz for smooth interpolation without excessive re-renders
    if (accumRef.current >= 0.05) {
      const elapsed = accumRef.current;
      accumRef.current = 0;
      onStepFrame(elapsed);
    }
  });
  return null;
}
