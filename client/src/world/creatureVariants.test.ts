import { describe, it, expect } from 'vitest';
import {
  CREATURE_VARIANT_IDS,
  CREATURE_VARIANTS,
  CREATURE_VARIANT_LIST,
  getCreatureVariantSpec
} from '../config/creatureVariants.js';
import {
  createDoneFxState,
  createFxOutput,
  createPose,
  createPupilState,
  fillStatePose,
  stepDoneFx,
  stepPupil,
  DONE_ANTICIPATION,
  DONE_HOP
} from './creatureAnimation.js';
import { getCreaturePostureSpec } from './workstationBinding.js';

describe('creature variant registry', () => {
  it('defines exactly the 5 variants with distinct silhouettes and anchors', () => {
    expect([...CREATURE_VARIANT_IDS]).toEqual(['pudding', 'stretch', 'chonk', 'bloop', 'sprout']);
    expect(CREATURE_VARIANT_LIST).toHaveLength(5);
    const sigs = new Set(CREATURE_VARIANT_LIST.map((v) => JSON.stringify(v.lobes)));
    expect(sigs.size).toBe(5);
    const palettes = new Set(CREATURE_VARIANT_LIST.map((v) => v.palette.primary));
    expect(palettes.size).toBe(5);
    for (const v of CREATURE_VARIANT_LIST) {
      expect(v.anchors.headAnchor).toBeDefined();
      expect(v.anchors.faceAnchor).toBeDefined();
      expect(v.anchors.bodyAnchor).toBeDefined();
    }
  });

  it('pudding has mismatched eyes (right ~0.82x), bloop has one eye, sprout has nubs', () => {
    const [l, r] = CREATURE_VARIANTS.pudding.face.eyes;
    expect(r.radius / l.radius).toBeCloseTo(0.82, 2);
    expect(CREATURE_VARIANTS.bloop.face.eyes).toHaveLength(1);
    expect(CREATURE_VARIANTS.bloop.face.eyes[0].position[0]).toBe(0);
    expect(CREATURE_VARIANTS.sprout.nubs).toBeDefined();
    expect(CREATURE_VARIANTS.chonk.arms.lengthScale).toBeLessThan(0.7);
    expect(CREATURE_VARIANTS.stretch.height).toBeGreaterThan(CREATURE_VARIANTS.chonk.height * 1.5);
  });

  it('falls back to pudding for unknown/missing variants', () => {
    expect(getCreatureVariantSpec(undefined).id).toBe('pudding');
    expect(getCreatureVariantSpec('../evil').id).toBe('pudding');
    expect(getCreatureVariantSpec('bloop').id).toBe('bloop');
  });
});

describe('creature slapstick animation maths', () => {
  const ctx = (status: 'idle' | 'working' | 'waiting' | 'error' | 'completed', t: number) => ({
    t,
    seed: 0.3,
    posture: getCreaturePostureSpec(status),
    motion: CREATURE_VARIANTS.pudding.motion,
    errorAge: 1
  });

  it('error face-plants forward with vertical squash; thinking leans back', () => {
    const err = fillStatePose(createPose(), 'error', ctx('error', 1));
    expect(err.lean).toBeGreaterThan(0.7);
    expect(err.sq).toBeLessThan(-0.1);
    expect(err.mouth).toBeLessThan(0);
    const think = fillStatePose(createPose(), 'thinking', ctx('waiting', 1));
    expect(think.lean).toBeLessThan(0);
  });

  it('working leans forward more for Stretch than Chonk', () => {
    const p = getCreaturePostureSpec('working');
    const stretch = fillStatePose(createPose(), 'working', {
      ...ctx('working', 0.2),
      posture: p,
      motion: CREATURE_VARIANTS.stretch.motion
    });
    const chonk = fillStatePose(createPose(), 'working', {
      ...ctx('working', 0.2),
      posture: p,
      motion: CREATURE_VARIANTS.chonk.motion
    });
    expect(stretch.lean).toBeGreaterThan(chonk.lean + 0.15);
  });

  it('done: squash anticipation, then hop with a full 360° spin that always completes', () => {
    const st = createDoneFxState();
    const out = createFxOutput();
    stepDoneFx(st, 10, true, 1, out);
    stepDoneFx(st, 10 + DONE_ANTICIPATION * 0.9, true, 1, out);
    expect(out.sq).toBeLessThan(-0.15);
    expect(out.hopY).toBe(0);

    let maxHop = 0;
    let maxSpin = 0;
    for (let h = 0; h <= DONE_HOP + 0.01; h += 0.01) {
      stepDoneFx(st, 10 + DONE_ANTICIPATION + h, true, 1, out);
      maxHop = Math.max(maxHop, out.hopY);
      maxSpin = Math.max(maxSpin, out.spin);
    }
    expect(maxHop).toBeGreaterThan(0.25);
    expect(maxSpin).toBeGreaterThan(Math.PI * 1.9);
    // status leaving "done" mid-hop never snaps: hop stays active
    const st2 = createDoneFxState();
    stepDoneFx(st2, 0, true, 1, out);
    stepDoneFx(st2, DONE_ANTICIPATION + 0.2, true, 1, out);
    stepDoneFx(st2, DONE_ANTICIPATION + 0.25, false, 1, out);
    expect(out.hopY).toBeGreaterThan(0);
  });

  it('pupils stay inside the eye, dart in idle and rattle in error', () => {
    const p = createPupilState();
    let maxLen = 0;
    for (let i = 0; i < 600; i++) {
      stepPupil(p, 1 / 60, i / 60, 'idle', 0, 0, 0);
      maxLen = Math.max(maxLen, Math.hypot(p.x, p.y));
    }
    expect(maxLen).toBeLessThanOrEqual(1.0001);

    const e = createPupilState();
    let minX = 9;
    let maxX = -9;
    for (let i = 0; i < 120; i++) {
      stepPupil(e, 1 / 60, i / 60, 'error', 0, 0, 0);
      minX = Math.min(minX, e.x);
      maxX = Math.max(maxX, e.x);
    }
    expect(maxX - minX).toBeGreaterThan(0.3);
  });
});
