/**
 * Pure (Three.js-free) slapstick animation maths for the squishy bean gremlins.
 * Everything here is deterministic given its inputs (except darting pupils, which use
 * Math.random on purpose) so it can be unit-tested in Node.
 */
import { lookAroundYaw } from './feedback.js';
import type { CreaturePostureSpec } from './workstationBinding.js';
import type { VariantMotion } from '../config/creatureVariants.js';

export type PoseKind = 'idle' | 'working' | 'thinking' | 'error' | 'done' | 'away';

export const POSE_KINDS: readonly PoseKind[] = [
  'idle',
  'working',
  'thinking',
  'error',
  'done',
  'away'
];

export interface Pose {
  /** Body vertical offset (m) from the seated baseline. */
  y: number;
  /** Torso forward lean (rad, +forward). */
  lean: number;
  /** Torso side roll (rad). */
  roll: number;
  /** Squash(-)/stretch(+) factor; scaleY = 1 + sq, scaleXZ = 1/sqrt(1+sq). */
  sq: number;
  headX: number;
  headY: number;
  headZ: number;
  armLX: number;
  armRX: number;
  armLZ: number;
  armRZ: number;
  /** Mouth curve: +1 smile, 0 flat, -1 frown. */
  mouth: number;
}

export const POSE_FIELDS: readonly (keyof Pose)[] = [
  'y',
  'lean',
  'roll',
  'sq',
  'headX',
  'headY',
  'headZ',
  'armLX',
  'armRX',
  'armLZ',
  'armRZ',
  'mouth'
];

export function createPose(): Pose {
  return {
    y: 0,
    lean: 0,
    roll: 0,
    sq: 0,
    headX: 0,
    headY: 0,
    headZ: 0,
    armLX: 0,
    armRX: 0,
    armLZ: 0,
    armRZ: 0,
    mouth: 1
  };
}

/** Maps authoritative visual status to the pose kind. `waiting` is the "thinking" pose. */
export function statusToPoseKind(status: CreaturePostureSpec['status']): Exclude<PoseKind, 'away'> {
  switch (status) {
    case 'working':
      return 'working';
    case 'waiting':
      return 'thinking';
    case 'error':
      return 'error';
    case 'completed':
      return 'done';
    case 'idle':
    default:
      return 'idle';
  }
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function easeInOut(u: number): number {
  const x = clamp(u, 0, 1);
  return x * x * (3 - 2 * x);
}

/**
 * Arm X-rotation that keeps the arm's *net* world pitch constant regardless of how far the
 * torso leans beyond the legacy posture tilt (so a leaning Stretch still reaches the keyboard).
 */
function armRot(netPitch: number, lean: number, posture: CreaturePostureSpec): number {
  return -netPitch - (lean - posture.torsoTiltX);
}

export interface StatePoseContext {
  t: number;
  seed: number;
  posture: CreaturePostureSpec;
  motion: VariantMotion;
  /** Seconds since the error state began (large when not in error). */
  errorAge: number;
}

/** Fills `out` with the pose for a status-driven (seated) state at time `t`. */
export function fillStatePose(
  out: Pose,
  kind: Exclude<PoseKind, 'away'>,
  ctx: StatePoseContext
): Pose {
  const { t, seed, posture, motion } = ctx;
  const phase = seed * 6.28;
  out.armLZ = posture.armSpreadZ;
  out.armRZ = -posture.armSpreadZ;
  out.headZ = posture.headTiltZ;
  out.headX = posture.headTiltX;
  out.headY = posture.headYawY;

  switch (kind) {
    case 'working': {
      // Rapid-fire bobbing + stubby arms slapping the keys in alternation.
      const fast = Math.sin(t * 13 + phase);
      const lean = posture.torsoTiltX + motion.leanTyping + Math.sin(t * 9) * 0.05 * motion.bob;
      out.y = fast * 0.012 * motion.bob;
      out.lean = lean;
      out.roll = Math.sin(t * 4 + phase) * 0.03 * motion.wobble;
      out.sq = -0.015 + fast * 0.045 * motion.squash;
      out.headX = posture.headTiltX + Math.sin(t * 13 + 1.1 + phase) * 0.07 * motion.bob;
      out.headY = Math.sin(t * 3.2 + phase) * 0.06;
      const slap = Math.sin(t * 15 + phase) * 0.55;
      out.armLX = armRot(posture.leftArmPitchX, lean, posture) + slap;
      out.armRX = armRot(posture.rightArmPitchX, lean, posture) - slap;
      out.mouth = 0.25;
      break;
    }
    case 'thinking': {
      // Slight backward lean, slow side-to-side wobble.
      const lean = -0.14 + Math.sin(t * 0.8 + phase) * 0.02;
      out.y = posture.torsoOffsetY;
      out.lean = lean;
      out.roll = Math.sin(t * 0.9 + phase) * 0.11 * motion.wobble;
      out.sq = Math.sin(t * 1.4 + phase) * 0.03 * motion.squash;
      out.headX = posture.headTiltX;
      out.headY = posture.headYawY * 0.5 + Math.sin(t * 0.5 + phase) * 0.14;
      out.headZ = posture.headTiltZ * 0.6 + Math.sin(t * 0.9 + 1 + phase) * 0.08;
      out.armLX = armRot(posture.leftArmPitchX, lean, posture) + Math.sin(t * 1.3) * 0.05;
      out.armRX = armRot(posture.rightArmPitchX, lean, posture) + Math.sin(t * 1.1 + 1) * 0.07;
      out.mouth = 0;
      break;
    }
    case 'error': {
      // Slapstick face-plant onto the desk: sharp forward rotation + vertical squash + jelly wobble.
      const age = Math.max(0, ctx.errorAge);
      const impact = Math.sin(age * 16) * Math.exp(-age * 4);
      const lean = motion.facePlant;
      out.y = -0.05;
      out.lean = lean;
      out.roll = 0;
      out.sq = -0.2 - 0.12 * impact * motion.squash;
      out.headX = 0.3;
      out.headY = 0;
      out.headZ = -0.1;
      // Arms flop forward flat on the desk, twitching slightly.
      const twitch = Math.sin(t * 22 + phase) * 0.04;
      out.armLX = -(1.45 + lean) + twitch;
      out.armRX = -(1.45 + lean) - twitch;
      out.armLZ = 0.35;
      out.armRZ = -0.35;
      out.mouth = -1;
      break;
    }
    case 'done': {
      const lean = posture.torsoTiltX;
      out.y = posture.torsoOffsetY * 0.4;
      out.lean = lean;
      out.roll = Math.sin(t * 5 + phase) * 0.04;
      out.sq = Math.sin(t * 8 + phase) * 0.05 * motion.squash;
      out.headX = posture.headTiltX;
      out.headY = Math.sin(t * 3 + phase) * 0.1;
      out.armLX = armRot(posture.leftArmPitchX, lean, posture) + Math.sin(t * 9) * 0.22;
      out.armRX = armRot(posture.rightArmPitchX, lean, posture) - Math.sin(t * 9) * 0.22;
      out.mouth = 1.3;
      break;
    }
    case 'idle':
    default: {
      // Rhythmic squash-and-stretch breathing.
      const lean = posture.torsoTiltX + Math.sin(t * 0.9 + phase) * 0.02;
      out.y = Math.sin(t * 1.8 + phase) * 0.008;
      out.lean = lean;
      out.roll = Math.sin(t * 0.7 + phase) * 0.02 * motion.wobble;
      out.sq = Math.sin(t * 2.2 + phase) * 0.045 * motion.squash;
      out.headX = posture.headTiltX;
      out.headY = posture.headYawY + lookAroundYaw(t, seed);
      out.armLX = armRot(posture.leftArmPitchX, lean, posture) + Math.sin(t * 2.2) * 0.05;
      out.armRX = armRot(posture.rightArmPitchX, lean, posture) + Math.sin(t * 2.2 + 0.6) * 0.05;
      out.mouth = 0.8;
      break;
    }
  }
  return out;
}

// ───────────────────────── Celebration (done) timeline ─────────────────────────

export const DONE_CYCLE = 4.6;
export const DONE_ANTICIPATION = 0.3;
export const DONE_HOP = 0.7;
export const DONE_LANDING = 0.28;
export const DONE_HOP_HEIGHT = 0.34;

export interface DoneFxState {
  cycleStart: number | null;
  lastHopCycle: number | null;
  hopStart: number | null;
}

export interface FxOutput {
  hopY: number;
  /** Y-axis spin in radians (0..2π; 2π ≡ 0 so the loop is seamless). */
  spin: number;
  sq: number;
  lean: number;
}

export function createDoneFxState(): DoneFxState {
  return { cycleStart: null, lastHopCycle: null, hopStart: null };
}

export function createFxOutput(): FxOutput {
  return { hopY: 0, spin: 0, sq: 0, lean: 0 };
}

/**
 * Quick squash anticipation -> celebratory hop with a full 360° Y spin -> landing squash.
 * The hop always finishes even if the status changes mid-air (no snapping).
 */
export function stepDoneFx(
  state: DoneFxState,
  t: number,
  isDone: boolean,
  hopScale: number,
  out: FxOutput
): FxOutput {
  out.hopY = 0;
  out.spin = 0;
  out.sq = 0;
  out.lean = 0;

  if (isDone) {
    if (state.cycleStart === null) {
      state.cycleStart = t;
    } else {
      while (t - state.cycleStart >= DONE_CYCLE) state.cycleStart += DONE_CYCLE;
    }
    const c = t - state.cycleStart;
    if (c >= DONE_ANTICIPATION && state.lastHopCycle !== state.cycleStart) {
      state.lastHopCycle = state.cycleStart;
      state.hopStart = state.cycleStart + DONE_ANTICIPATION;
    }
    if (c < DONE_ANTICIPATION) {
      const u = c / DONE_ANTICIPATION;
      out.sq = -0.28 * easeInOut(u);
      out.lean = 0.1 * u;
    }
  } else {
    state.cycleStart = null;
  }

  if (state.hopStart !== null) {
    const h = t - state.hopStart;
    if (h < DONE_HOP) {
      const u = Math.max(0, h) / DONE_HOP;
      out.hopY = 4 * u * (1 - u) * DONE_HOP_HEIGHT * hopScale;
      out.spin = easeInOut(u) * Math.PI * 2;
      out.sq = -0.28 * (1 - easeInOut(Math.min(1, u * 4))) + 0.22 * Math.sin(Math.PI * u);
    } else if (h < DONE_HOP + DONE_LANDING) {
      const u = (h - DONE_HOP) / DONE_LANDING;
      out.sq = -0.3 * Math.sin(Math.PI * u);
    } else {
      state.hopStart = null;
    }
  }
  return out;
}

// ───────────────────────── Googly pupils (spring + inertia) ─────────────────────────

export type GazeMode = 'idle' | 'working' | 'thinking' | 'error' | 'done';

export interface PupilState {
  /** Normalised gaze position inside the eye (unit disc). */
  x: number;
  y: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  nextDart: number;
}

export function createPupilState(): PupilState {
  return { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, nextDart: 0 };
}

export function gazeModeForPose(kind: PoseKind): GazeMode {
  switch (kind) {
    case 'working':
    case 'thinking':
    case 'error':
    case 'done':
      return kind;
    default:
      return 'idle';
  }
}

/**
 * Advances one googly pupil: picks a gaze target for the mode, then integrates an under-damped
 * spring (so it jiggles) plus body-inertia kicks. The pupil bounces off the rim of the eye.
 */
export function stepPupil(
  p: PupilState,
  dt: number,
  t: number,
  mode: GazeMode,
  index: number,
  kickX: number,
  kickY: number
): PupilState {
  switch (mode) {
    case 'working':
      // Darting left-to-right as if reading code.
      p.tx = Math.sin(t * 5.2 + index * 0.6) > 0 ? 0.85 : -0.85;
      p.ty = Math.sin(t * 2.1 + index) * 0.15;
      break;
    case 'thinking':
      // Each pupil drifts on its own slow orbit.
      p.tx = Math.sin(t * (0.55 + index * 0.23) + index * 2.1) * 0.75;
      p.ty = 0.35 + Math.cos(t * (0.4 + index * 0.19) + index) * 0.35;
      break;
    case 'error':
      // Vibrating / rattling.
      p.tx = Math.sin(t * 58 + index * 2.3) * 0.7;
      p.ty = Math.cos(t * 49 + index * 1.7) * 0.7;
      break;
    case 'done':
      if (t >= p.nextDart) {
        p.tx = (Math.random() * 2 - 1) * 0.6;
        p.ty = 0.3 + Math.random() * 0.5;
        p.nextDart = t + 0.35 + Math.random() * 0.5;
      }
      break;
    case 'idle':
    default:
      if (t >= p.nextDart) {
        if (Math.random() < 0.35) {
          p.tx = 0;
          p.ty = 0;
        } else {
          const a = Math.random() * Math.PI * 2;
          const r = 0.45 + Math.random() * 0.45;
          p.tx = Math.cos(a) * r;
          p.ty = Math.sin(a) * r;
        }
        p.nextDart = t + 0.9 + Math.random() * 2.8;
      }
      break;
  }

  const stiff = mode === 'error' ? 420 : 95;
  const damping = mode === 'error' ? 16 : 6.5;
  p.vx += clamp(kickX, -6, 6);
  p.vy += clamp(kickY, -6, 6);

  const steps = Math.max(1, Math.ceil(dt / 0.008));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    const ax = -stiff * (p.x - p.tx) - damping * p.vx;
    const ay = -stiff * (p.y - p.ty) - damping * p.vy - 5; // a touch of gravity droop
    p.vx += ax * h;
    p.vy += ay * h;
    p.x += p.vx * h;
    p.y += p.vy * h;
    const len = Math.hypot(p.x, p.y);
    if (len > 1) {
      const nx = p.x / len;
      const ny = p.y / len;
      p.x = nx;
      p.y = ny;
      const dot = p.vx * nx + p.vy * ny;
      if (dot > 0) {
        p.vx -= 1.5 * dot * nx;
        p.vy -= 1.5 * dot * ny;
      }
    }
  }
  return p;
}

// ───────────────────────── Floppy nubs (Sprout) ─────────────────────────

export interface NubState {
  angle: number;
  velocity: number;
}

export function createNubState(rest = 0.5): NubState {
  return { angle: rest, velocity: 0 };
}

/** Resting outward angle (rad from vertical) for a nub in a pose kind. */
export function nubRestAngle(kind: PoseKind, side: 0 | 1): number {
  switch (kind) {
    case 'error':
      return 1.55; // droop
    case 'done':
      return 0.15; // perky
    case 'thinking':
      return side === 0 ? 0.8 : 0.25;
    case 'working':
      return 0.4;
    default:
      return 0.5;
  }
}

/** Spring integrate: nubs lag behind (bounce with) body motion via `kick`. */
export function stepNub(n: NubState, dt: number, rest: number, kick: number): NubState {
  n.velocity += clamp(kick, -8, 8);
  const steps = Math.max(1, Math.ceil(dt / 0.008));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    const acc = -70 * (n.angle - rest) - 5.5 * n.velocity;
    n.velocity += acc * h;
    n.angle += n.velocity * h;
  }
  n.angle = clamp(n.angle, -0.3, 1.8);
  return n;
}
