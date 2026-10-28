import { describe, it, expect } from 'vitest';
import {
  advanceFootsteps,
  blinkOpenness,
  detectStatusChimes,
  lookAroundYaw,
  questionPulse,
  seedFromId,
  STEP_STRIDE
} from './feedback.js';
import type { StatusMap } from './feedback.js';

describe('status chimes', () => {
  const m = (o: Record<string, string>): StatusMap =>
    new Map(Object.entries(o)) as unknown as StatusMap;

  it('is silent on the first snapshot (restored persisted state)', () => {
    expect(detectStatusChimes(null, m({ a: 'completed', b: 'error' }))).toEqual([]);
  });

  it('chimes only on real transitions', () => {
    expect(detectStatusChimes(m({ a: 'working' }), m({ a: 'completed' }))).toEqual(['chime-complete']);
    expect(detectStatusChimes(m({ a: 'working' }), m({ a: 'waiting' }))).toEqual(['chime-waiting']);
    expect(detectStatusChimes(m({ a: 'working' }), m({ a: 'error' }))).toEqual(['chime-error']);
    expect(detectStatusChimes(m({ a: 'completed' }), m({ a: 'completed' }))).toEqual([]);
    expect(detectStatusChimes(m({ a: 'working' }), m({ a: 'idle' }))).toEqual([]);
  });

  it('does not chime for newly appearing agents and dedupes kinds', () => {
    expect(detectStatusChimes(m({}), m({ a: 'completed' }))).toEqual([]);
    expect(
      detectStatusChimes(m({ a: 'working', b: 'working' }), m({ a: 'completed', b: 'completed' }))
    ).toEqual(['chime-complete']);
  });
});

describe('footsteps', () => {
  it('emits a step each stride and resets when standing still', () => {
    let acc = 0;
    let steps = 0;
    for (let i = 0; i < 100; i++) {
      const r = advanceFootsteps(acc, 3.2, 0.016);
      acc = r.accumulated;
      if (r.step) steps++;
    }
    expect(steps).toBe(Math.floor((3.2 * 1.6) / STEP_STRIDE));
    expect(advanceFootsteps(0.5, 0, 0.016)).toEqual({ accumulated: 0, step: false });
  });
});

describe('animation curves', () => {
  it('blinks briefly and stays open otherwise, within bounds', () => {
    const seed = seedFromId('agent-1');
    let closedSamples = 0;
    for (let t = 0; t < 20; t += 0.02) {
      const v = blinkOpenness(t, seed);
      expect(v).toBeGreaterThanOrEqual(0.08);
      expect(v).toBeLessThanOrEqual(1);
      if (v < 0.9) closedSamples++;
    }
    expect(closedSamples).toBeGreaterThan(0);
    expect(closedSamples).toBeLessThan(150);
  });

  it('look-around is bounded, mostly neutral, and seeds differ per agent', () => {
    expect(seedFromId('a')).not.toBe(seedFromId('b'));
    expect(seedFromId('a')).toBe(seedFromId('a'));
    let neutral = 0;
    for (let t = 0; t < 30; t += 0.1) {
      const y = lookAroundYaw(t, 0.3);
      expect(Math.abs(y)).toBeLessThanOrEqual(0.45);
      if (y === 0) neutral++;
    }
    expect(neutral).toBeGreaterThan(150);
    expect(questionPulse(0)).toBe(1);
  });
});

