/**
 * Pure helpers for P16 feedback: state-driven chimes, footstep cadence, and idle animation curves.
 * Everything here derives from backend-confirmed visual status; nothing is simulated.
 */
import type { Agent, Task } from '@creature/shared';
import { deriveVisualAgentStatus } from '../domain/creatures.js';
import type { VisualAgentStatus } from '../domain/creatures.js';
import type { SoundKind } from '../audio/soundEngine.js';

export type StatusMap = ReadonlyMap<string, VisualAgentStatus>;

export function buildStatusMap(agents: readonly Agent[], tasks: readonly Task[]): StatusMap {
  const map = new Map<string, VisualAgentStatus>();
  for (const a of agents) {
    if (a.archivedAt) continue;
    map.set(a.id, deriveVisualAgentStatus(a, tasks));
  }
  return map;
}

/**
 * Chimes for status *transitions* only. `prev === null` means the first snapshot (page load or
 * reconnect), which never chimes so that restoring persisted state is silent.
 */
export function detectStatusChimes(prev: StatusMap | null, next: StatusMap): SoundKind[] {
  if (!prev) return [];
  const sounds = new Set<SoundKind>();
  for (const [id, status] of next) {
    const before = prev.get(id);
    if (before === undefined || before === status) continue;
    if (status === 'completed') sounds.add('chime-complete');
    else if (status === 'waiting') sounds.add('chime-waiting');
    else if (status === 'error') sounds.add('chime-error');
  }
  return [...sounds];
}

/** Distance (m) walked between footstep sounds. */
export const STEP_STRIDE = 0.85;

/** Accumulates walked distance; returns new accumulator value and how many steps to emit (0/1). */
export function advanceFootsteps(
  accumulated: number,
  speed: number,
  dt: number,
  stride = STEP_STRIDE
): { accumulated: number; step: boolean } {
  if (speed < 0.3) return { accumulated: 0, step: false };
  const next = accumulated + speed * dt;
  if (next >= stride) return { accumulated: next - stride, step: true };
  return { accumulated: next, step: false };
}

/** Stable pseudo-random phase in [0, 1) per agent so creatures never animate in lockstep. */
export function seedFromId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

/** Eye openness 1 (open) .. 0.08 (closed); a quick blink roughly every 3.4–4.6 seconds. */
export function blinkOpenness(t: number, seed: number): number {
  const period = 3.4 + seed * 1.2;
  const phase = (t + seed * period) % period;
  const blinkLen = 0.14;
  if (phase > blinkLen) return 1;
  const x = phase / blinkLen; // 0..1
  const closed = Math.sin(x * Math.PI); // 0 -> 1 -> 0
  return Math.max(0.08, 1 - closed);
}

/** Occasional glance left/right while idle: mostly 0 with a smooth swing every ~7s. */
export function lookAroundYaw(t: number, seed: number): number {
  const period = 7 + seed * 3;
  const phase = ((t + seed * period) % period) / period; // 0..1
  if (phase > 0.3) return 0;
  const x = phase / 0.3;
  const dir = Math.floor((t + seed * period) / period) % 2 === 0 ? 1 : -1;
  return Math.sin(x * Math.PI) * 0.45 * dir;
}

/** Pulse scale for the question mark in waiting bubbles. */
export function questionPulse(t: number): number {
  return 1 + Math.sin(t * 5) * 0.12;
}

