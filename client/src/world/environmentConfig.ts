/**
 * Phase 18.2: Day/Night Cycle & Dynamic Weather configuration and atmosphere interpolation.
 * Pure TypeScript math/color module with zero WebGL/DOM side effects so it is unit-testable in Node.
 */
import type { RoomDef, Vec3 } from './worldConfig.js';
import { ROOMS } from './worldConfig.js';

export type TimeMode = 'realtime' | 'accelerated' | 'fixed';
export type WeatherMode = 'clear' | 'rainy';
export type DayPhaseLabel = 'night' | 'dawn' | 'noon' | 'sunset';

export interface AtmosphereKeyframe {
  /** Normalized time in [0.0, 1.0], where 0.0 and 1.0 are midnight (00:00), 0.5 is noon (12:00). */
  time: number;
  skyColor: string;
  horizonColor: string;
  sunColor: string;
  sunIntensity: number;
  /** Elevation angle above horizon in degrees. */
  sunElevationDeg: number;
  ambientColor: string;
  ambientIntensity: number;
  hemisphereSkyColor: string;
  hemisphereGroundColor: string;
  hemisphereIntensity: number;
  ceilingLightColor: string;
  ceilingLightIntensity: number;
}

export interface AtmosphereSample {
  /** Normalized time of day in [0.0, 1.0). */
  timeOfDay: number;
  phaseLabel: DayPhaseLabel;
  skyColor: string;
  horizonColor: string;
  sunColor: string;
  sunIntensity: number;
  sunPosition: [number, number, number];
  sunElevationDeg: number;
  ambientColor: string;
  ambientIntensity: number;
  hemisphereSkyColor: string;
  hemisphereGroundColor: string;
  hemisphereIntensity: number;
  ceilingLightColor: string;
  ceilingLightIntensity: number;
  windowEmissiveIntensity: number;
}

export interface CeilingPendantDef {
  id: string;
  roomId: RoomDef['id'];
  position: Vec3;
}

/**
 * Duration of one full 24-hour cycle in `accelerated` mode: 10 real minutes (600,000 ms).
 */
export const ACCELERATED_CYCLE_MS = 10 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const SUN_ORBIT_RADIUS = 14;

/**
 * Keyframes matching the Phase 18.2 Atmosphere Interpolation Table:
 * - Neon Night (0.00 / 1.00): Sky #0b091a, Moon #3a506b (0.35), Ceiling lights FULL #ffd166 (1.4)
 * - Dawn (0.25): Warm morning transition
 * - Noon (0.50): Sky #8ecae6, Directional Sun #ffe2b0 (1.9), Ambient #fff1d6 (0.75), Ceiling lights OFF (0.0)
 * - Sunset / Twilight (0.75): Sky #4a2840, Horizon #f77f00, Sun #ff7b00 (15° angle, 1.4), Ceiling lights warm glow (0.6)
 */
export const ATMOSPHERE_KEYFRAMES: readonly AtmosphereKeyframe[] = [
  {
    time: 0.0,
    skyColor: '#0b091a',
    horizonColor: '#161233',
    sunColor: '#3a506b',
    sunIntensity: 0.35,
    sunElevationDeg: 35,
    ambientColor: '#1b263b',
    ambientIntensity: 0.3,
    hemisphereSkyColor: '#1d2d44',
    hemisphereGroundColor: '#2b213a',
    hemisphereIntensity: 0.3,
    ceilingLightColor: '#ffd166',
    ceilingLightIntensity: 1.4
  },
  {
    time: 0.25,
    skyColor: '#ffafcc',
    horizonColor: '#ff9e00',
    sunColor: '#ffb703',
    sunIntensity: 1.25,
    sunElevationDeg: 18,
    ambientColor: '#ffe5d9',
    ambientIntensity: 0.55,
    hemisphereSkyColor: '#ffd6a5',
    hemisphereGroundColor: '#f4a261',
    hemisphereIntensity: 0.5,
    ceilingLightColor: '#ffd166',
    ceilingLightIntensity: 0.5
  },
  {
    time: 0.5,
    skyColor: '#8ecae6',
    horizonColor: '#bde0fe',
    sunColor: '#ffe2b0',
    sunIntensity: 1.9,
    sunElevationDeg: 62,
    ambientColor: '#fff1d6',
    ambientIntensity: 0.75,
    hemisphereSkyColor: '#bde0fe',
    hemisphereGroundColor: '#ffd9b8',
    hemisphereIntensity: 0.65,
    ceilingLightColor: '#ffd166',
    ceilingLightIntensity: 0.0
  },
  {
    time: 0.75,
    skyColor: '#4a2840',
    horizonColor: '#f77f00',
    sunColor: '#ff7b00',
    sunIntensity: 1.4,
    sunElevationDeg: 15,
    ambientColor: '#f4a261',
    ambientIntensity: 0.5,
    hemisphereSkyColor: '#9d4edd',
    hemisphereGroundColor: '#f77f00',
    hemisphereIntensity: 0.45,
    ceilingLightColor: '#ffd166',
    ceilingLightIntensity: 0.6
  },
  {
    time: 1.0,
    skyColor: '#0b091a',
    horizonColor: '#161233',
    sunColor: '#3a506b',
    sunIntensity: 0.35,
    sunElevationDeg: 35,
    ambientColor: '#1b263b',
    ambientIntensity: 0.3,
    hemisphereSkyColor: '#1d2d44',
    hemisphereGroundColor: '#2b213a',
    hemisphereIntensity: 0.3,
    ceilingLightColor: '#ffd166',
    ceilingLightIntensity: 1.4
  }
];

/** Ceiling pendant light fixtures distributed across all 4 rooms. */
export const CEILING_PENDANTS: readonly CeilingPendantDef[] = [
  { id: 'pendant-main-west', roomId: 'main', position: [-4, 3.05, -0.5] },
  { id: 'pendant-main-center', roomId: 'main', position: [0, 3.05, -0.5] },
  { id: 'pendant-main-east', roomId: 'main', position: [4, 3.05, -0.5] },
  { id: 'pendant-conference', roomId: 'conference', position: [ROOMS[1]!.center[0], 3.05, ROOMS[1]!.center[2]] },
  { id: 'pendant-workshop', roomId: 'workshop', position: [ROOMS[2]!.center[0], 3.05, ROOMS[2]!.center[2]] },
  { id: 'pendant-breakroom', roomId: 'breakroom', position: [ROOMS[3]!.center[0], 3.05, ROOMS[3]!.center[2]] },
  { id: 'pendant-personal', roomId: 'personal', position: [-6, 3.05, 11] }
];

/**
 * Wraps any numeric time value into the normalized [0.0, 1.0) range without discontinuity.
 */
export function normalizeTimeOfDay(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  const wrapped = ((value % 1) + 1) % 1;
  // Guard against floating-point -0 or 0.9999999999999999 rounding to 1
  return wrapped >= 1 ? 0 : wrapped;
}

/**
 * Computes normalized timeOfDay in [0.0, 1.0) for the active TimeMode.
 */
export function computeTimeOfDay(
  mode: TimeMode,
  nowMs: number,
  fixedTime = 0.5,
  acceleratedCycleMs = ACCELERATED_CYCLE_MS
): number {
  if (mode === 'fixed') {
    return normalizeTimeOfDay(fixedTime);
  }
  if (mode === 'accelerated') {
    const safeCycle = acceleratedCycleMs > 0 ? acceleratedCycleMs : ACCELERATED_CYCLE_MS;
    return normalizeTimeOfDay(nowMs / safeCycle);
  }
  // realtime: local browser clock time
  const date = new Date(nowMs);
  const msSinceMidnight =
    ((date.getHours() * 60 + date.getMinutes()) * 60 + date.getSeconds()) * 1000 +
    date.getMilliseconds();
  return normalizeTimeOfDay(msSinceMidnight / DAY_MS);
}

export function lerpNumber(a: number, b: number, t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return a + (b - a) * clamped;
}

export function parseHexColor(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, '');
  if (clean.length !== 6) return [0, 0, 0];
  const num = Number.parseInt(clean, 16);
  if (Number.isNaN(num)) return [0, 0, 0];
  return [(num >> 16) & 0xff, (num >> 8) & 0xff, num & 0xff];
}

export function formatHexColor(rgb: readonly [number, number, number]): string {
  const toHex = (c: number) =>
    Math.max(0, Math.min(255, Math.round(c)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(rgb[0])}${toHex(rgb[1])}${toHex(rgb[2])}`;
}

export function lerpHexColor(colorA: string, colorB: string, t: number): string {
  const [r1, g1, b1] = parseHexColor(colorA);
  const [r2, g2, b2] = parseHexColor(colorB);
  return formatHexColor([lerpNumber(r1, r2, t), lerpNumber(g1, g2, t), lerpNumber(b1, b2, t)]);
}

export function resolveDayPhaseLabel(timeOfDay: number): DayPhaseLabel {
  const t = normalizeTimeOfDay(timeOfDay);
  if (t >= 0.15 && t < 0.35) return 'dawn';
  if (t >= 0.35 && t < 0.65) return 'noon';
  if (t >= 0.65 && t < 0.85) return 'sunset';
  return 'night';
}

/**
 * Computes a continuous 3D sun/moon directional light position along a periodic orbital arc.
 * Seamless across t = 1.0 -> 0.0 because azimuth uses periodic sin/cos(2 * PI * t).
 */
export function computeSunPosition(
  timeOfDay: number,
  elevationDeg: number
): [number, number, number] {
  const t = normalizeTimeOfDay(timeOfDay);
  const elevationRad = (elevationDeg * Math.PI) / 180;
  // Shift phase so noon (0.5) matches [-6, 9, 8] general direction while wrapping cleanly at 0/1
  const azimuthRad = t * Math.PI * 2;
  const horizontalRadius = SUN_ORBIT_RADIUS * Math.cos(elevationRad);
  const x = -Math.sin(azimuthRad + 0.65) * horizontalRadius;
  const y = Math.max(2.0, SUN_ORBIT_RADIUS * Math.sin(elevationRad));
  const z = -Math.cos(azimuthRad + 0.65) * horizontalRadius;
  return [Number(x.toFixed(4)), Number(y.toFixed(4)), Number(z.toFixed(4))];
}

/**
 * Samples the interpolated atmospheric lighting and sky state for any normalized timeOfDay.
 */
export function sampleAtmosphere(timeOfDay: number): AtmosphereSample {
  const t = normalizeTimeOfDay(timeOfDay);

  let lower = ATMOSPHERE_KEYFRAMES[0]!;
  let upper = ATMOSPHERE_KEYFRAMES[ATMOSPHERE_KEYFRAMES.length - 1]!;

  for (let i = 0; i < ATMOSPHERE_KEYFRAMES.length - 1; i++) {
    const cur = ATMOSPHERE_KEYFRAMES[i]!;
    const next = ATMOSPHERE_KEYFRAMES[i + 1]!;
    if (t >= cur.time && t <= next.time) {
      lower = cur;
      upper = next;
      break;
    }
  }

  const span = upper.time - lower.time;
  const alpha = span > 1e-6 ? (t - lower.time) / span : 0;

  const skyColor = lerpHexColor(lower.skyColor, upper.skyColor, alpha);
  const horizonColor = lerpHexColor(lower.horizonColor, upper.horizonColor, alpha);
  const sunColor = lerpHexColor(lower.sunColor, upper.sunColor, alpha);
  const sunIntensity = Number(lerpNumber(lower.sunIntensity, upper.sunIntensity, alpha).toFixed(4));
  const sunElevationDeg = Number(
    lerpNumber(lower.sunElevationDeg, upper.sunElevationDeg, alpha).toFixed(4)
  );
  const ambientColor = lerpHexColor(lower.ambientColor, upper.ambientColor, alpha);
  const ambientIntensity = Number(
    lerpNumber(lower.ambientIntensity, upper.ambientIntensity, alpha).toFixed(4)
  );
  const hemisphereSkyColor = lerpHexColor(
    lower.hemisphereSkyColor,
    upper.hemisphereSkyColor,
    alpha
  );
  const hemisphereGroundColor = lerpHexColor(
    lower.hemisphereGroundColor,
    upper.hemisphereGroundColor,
    alpha
  );
  const hemisphereIntensity = Number(
    lerpNumber(lower.hemisphereIntensity, upper.hemisphereIntensity, alpha).toFixed(4)
  );
  const ceilingLightColor = lerpHexColor(lower.ceilingLightColor, upper.ceilingLightColor, alpha);
  const ceilingLightIntensity = Number(
    lerpNumber(lower.ceilingLightIntensity, upper.ceilingLightIntensity, alpha).toFixed(4)
  );
  const sunPosition = computeSunPosition(t, sunElevationDeg);
  const windowEmissiveIntensity = Number(
    Math.max(0.08, Math.min(0.45, sunIntensity * 0.12)).toFixed(4)
  );

  return {
    timeOfDay: t,
    phaseLabel: resolveDayPhaseLabel(t),
    skyColor,
    horizonColor,
    sunColor,
    sunIntensity,
    sunPosition,
    sunElevationDeg,
    ambientColor,
    ambientIntensity,
    hemisphereSkyColor,
    hemisphereGroundColor,
    hemisphereIntensity,
    ceilingLightColor,
    ceilingLightIntensity,
    windowEmissiveIntensity
  };
}

/**
 * Formats normalized timeOfDay [0, 1) as a 24-hour HH:MM clock label (e.g. 0.5 -> "12:00").
 */
export function formatTimeOfDayClock(timeOfDay: number): string {
  const t = normalizeTimeOfDay(timeOfDay);
  const totalMinutes = Math.floor(t * 24 * 60 + 1e-9) % (24 * 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
}

/**
 * Parses a 24-hour "HH:MM" clock string (e.g. from <input type="time">) into a
 * normalized timeOfDay in [0, 1). Returns null for invalid strings.
 */
export function parseClockTimeToTimeOfDay(clockStr: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(clockStr.trim());
  if (!match) return null;
  const hours = Number.parseInt(match[1]!, 10);
  const minutes = Number.parseInt(match[2]!, 10);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return normalizeTimeOfDay((hours * 60 + minutes) / (24 * 60));
}

/**
 * Builds a Date on the same calendar day as `baseDate` with hours/minutes/seconds
 * derived from normalized `timeOfDay` in [0, 1).
 */
export function dateFromTimeOfDay(timeOfDay: number, baseDate: Date = new Date()): Date {
  const t = normalizeTimeOfDay(timeOfDay);
  const totalSeconds = Math.floor(t * 24 * 60 * 60 + 1e-6) % (24 * 60 * 60);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate(),
    hours,
    minutes,
    seconds,
    0
  );
}
