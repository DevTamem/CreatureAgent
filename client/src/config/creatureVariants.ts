/**
 * Registry of the 5 "squishy bean gremlin" creature variants.
 *
 * Pure data (no React / Three.js imports) so it is unit-testable in Node. Every variant owns
 * its own procedural silhouette (body lobes), googly-eye layout, arm proportions, default
 * palette, motion personality and accessory anchors.
 *
 * Coordinate frame ("body space"): origin at the bottom-centre of the bean, +Y up, +Z forward
 * (towards the desk). The face group is mounted at `face.origin`; wearables are authored for a
 * ~0.22-radius head, so every anchor is expressed as an *offset / scale applied to the legacy
 * wearable socket* (`position` is added to the socket, `scale` multiplies it).
 */
import {
  CREATURE_VARIANT_IDS,
  DEFAULT_CREATURE_VARIANT,
  resolveCreatureVariantId,
  type CreatureVariantId
} from '@creature/shared';

export { CREATURE_VARIANT_IDS, DEFAULT_CREATURE_VARIANT, resolveCreatureVariantId };
export type { CreatureVariantId };

export type VariantVec3 = readonly [number, number, number];

export interface BodyLobe {
  shape: 'sphere' | 'capsule' | 'cone';
  position: VariantVec3;
  /** Sphere/capsule/cone base radius. */
  radius: number;
  /** Capsule body length / cone height (ignored for spheres). */
  length?: number;
  scale: VariantVec3;
}

export interface GooglyEyeSpec {
  position: VariantVec3;
  /** Radius of the white of the eye. */
  radius: number;
}

export interface AccessoryAnchor {
  /** Offset added to the legacy wearable socket position. */
  position: VariantVec3;
  /** Non-uniform scale applied to the whole wearable. */
  scale: VariantVec3;
}

export interface VariantPalette {
  primary: string;
  surface: string;
  accent: string;
}

export interface VariantMotion {
  /** Multiplier on all squash-and-stretch amplitudes. */
  squash: number;
  /** Multiplier on rapid bobbing while working. */
  bob: number;
  /** Multiplier on side-to-side wobble (thinking / idle). */
  wobble: number;
  /** Extra forward torso lean (radians) while typing. */
  leanTyping: number;
  /** Forward X-rotation (radians) of the error face-plant. */
  facePlant: number;
  /** Celebration hop height multiplier. */
  hop: number;
}

export interface CreatureVariantSpec {
  id: CreatureVariantId;
  label: string;
  tagline: string;
  emoji: string;
  palette: VariantPalette;
  /** Total silhouette height (used for squash pivots and indicator placement). */
  height: number;
  /** Lowers the whole creature at the seat (Chonk sits low). */
  seatDrop: number;
  /** Y of the overhead status indicator. */
  indicatorY: number;
  lobes: readonly BodyLobe[];
  belly: { position: VariantVec3; radius: number; scale: VariantVec3 } | null;
  face: {
    /** Pivot of the face/head group in body space. */
    origin: VariantVec3;
    eyes: readonly GooglyEyeSpec[];
    mouth: { position: VariantVec3; radius: number };
  };
  arms: {
    shoulderX: number;
    shoulderY: number;
    shoulderZ: number;
    /** 1 = legacy length; <1 = stubby; >1 = lanky. */
    lengthScale: number;
    thickness: number;
  };
  legs: { x: number; width: number };
  motion: VariantMotion;
  anchors: {
    headAnchor: AccessoryAnchor;
    faceAnchor: AccessoryAnchor;
    bodyAnchor: AccessoryAnchor;
  };
  /** Floppy ear/antenna nubs (Sprout only). */
  nubs?: { x: number; y: number; length: number; radius: number };
}

/** Pupil-to-eye ratio used by every googly eye. */
export const GOOGLY_PUPIL_RATIO = 0.52;

const PUDDING_EYE = 0.075;

export const CREATURE_VARIANTS: Readonly<Record<CreatureVariantId, CreatureVariantSpec>> = {
  pudding: {
    id: 'pudding',
    label: 'Pudding',
    tagline: 'Plump pear bean with two mismatched googly eyes',
    emoji: '🍮',
    palette: { primary: '#f6b26b', surface: '#fff1d6', accent: '#e07a5f' },
    height: 0.72,
    seatDrop: 0,
    indicatorY: 1.5,
    lobes: [
      { shape: 'sphere', position: [0, 0.2, 0], radius: 0.29, scale: [1.05, 0.9, 1.0] },
      { shape: 'sphere', position: [0, 0.5, 0.02], radius: 0.21, scale: [0.95, 1, 0.95] }
    ],
    belly: { position: [0, 0.2, 0.25], radius: 0.17, scale: [1, 1, 0.45] },
    face: {
      origin: [0, 0.52, 0.03],
      // Left ~1.0x, right ~0.82x: deliberately mismatched.
      eyes: [
        { position: [-0.088, 0.035, 0.152], radius: PUDDING_EYE },
        { position: [0.09, 0.03, 0.152], radius: PUDDING_EYE * 0.82 }
      ],
      mouth: { position: [0, -0.075, 0.188], radius: 0.04 }
    },
    arms: { shoulderX: 0.27, shoulderY: 0.3, shoulderZ: 0.08, lengthScale: 1, thickness: 1 },
    legs: { x: 0.12, width: 0.11 },
    motion: { squash: 1, bob: 1, wobble: 1, leanTyping: 0.05, facePlant: 0.9, hop: 1 },
    anchors: {
      headAnchor: { position: [0, -0.03, 0], scale: [0.95, 0.95, 0.95] },
      faceAnchor: { position: [0, 0, 0.07], scale: [1.2, 1.2, 1.2] },
      bodyAnchor: { position: [0, -0.04, 0.04], scale: [1.1, 1, 1.1] }
    }
  },

  stretch: {
    id: 'stretch',
    label: 'Stretch',
    tagline: 'Tall, lanky jellybean that leans into every keystroke',
    emoji: '🫘',
    palette: { primary: '#7ac7c4', surface: '#e3fbf6', accent: '#2a9d8f' },
    height: 1.02,
    seatDrop: 0,
    indicatorY: 1.7,
    lobes: [{ shape: 'capsule', position: [0, 0.5, 0], radius: 0.2, length: 0.62, scale: [0.95, 1, 0.9] }],
    belly: { position: [0, 0.38, 0.14], radius: 0.13, scale: [1, 1.3, 0.4] },
    face: {
      origin: [0, 0.82, 0.02],
      eyes: [
        { position: [-0.075, 0.05, 0.128], radius: 0.06 },
        { position: [0.075, 0.05, 0.128], radius: 0.06 }
      ],
      mouth: { position: [0, -0.06, 0.168], radius: 0.034 }
    },
    arms: { shoulderX: 0.2, shoulderY: 0.62, shoulderZ: 0.05, lengthScale: 1.3, thickness: 0.85 },
    legs: { x: 0.1, width: 0.1 },
    motion: { squash: 0.8, bob: 0.9, wobble: 1.6, leanTyping: 0.3, facePlant: 0.8, hop: 1.15 },
    anchors: {
      headAnchor: { position: [0, -0.04, 0], scale: [0.92, 0.92, 0.92] },
      faceAnchor: { position: [0, 0.01, 0.05], scale: [1, 1, 1] },
      bodyAnchor: { position: [0, 0.22, 0.0], scale: [0.95, 1, 0.92] }
    }
  },

  chonk: {
    id: 'chonk',
    label: 'Chonk',
    tagline: 'Squished dumpling that sits low with tiny stubby arms',
    emoji: '🥟',
    palette: { primary: '#f28b9b', surface: '#ffe3e8', accent: '#d6546b' },
    height: 0.54,
    seatDrop: -0.06,
    indicatorY: 1.3,
    lobes: [{ shape: 'sphere', position: [0, 0.27, 0], radius: 0.34, scale: [1.4, 0.78, 1.15] }],
    belly: { position: [0, 0.2, 0.33], radius: 0.2, scale: [1.4, 0.85, 0.35] },
    face: {
      origin: [0, 0.32, 0.15],
      eyes: [
        { position: [-0.15, 0.03, 0.19], radius: 0.08 },
        { position: [0.15, 0.03, 0.19], radius: 0.08 }
      ],
      mouth: { position: [0, -0.07, 0.235], radius: 0.05 }
    },
    arms: { shoulderX: 0.4, shoulderY: 0.28, shoulderZ: 0.18, lengthScale: 0.5, thickness: 1.35 },
    legs: { x: 0.2, width: 0.14 },
    motion: { squash: 1.35, bob: 0.7, wobble: 0.6, leanTyping: 0, facePlant: 1.0, hop: 0.7 },
    anchors: {
      headAnchor: { position: [0, -0.02, -0.1], scale: [1.25, 1.1, 1.25] },
      faceAnchor: { position: [0, -0.005, 0.1], scale: [1.55, 1.4, 1.4] },
      bodyAnchor: { position: [0, -0.2, 0], scale: [2.2, 1, 1.85] }
    }
  },

  bloop: {
    id: 'bloop',
    label: 'Bloop',
    tagline: 'Teardrop bean with ONE enormous googly eye',
    emoji: '💧',
    palette: { primary: '#8fb8ff', surface: '#e8f1ff', accent: '#4f7cff' },
    height: 0.93,
    seatDrop: 0,
    indicatorY: 1.58,
    lobes: [
      { shape: 'sphere', position: [0, 0.3, 0], radius: 0.3, scale: [1, 1, 0.95] },
      { shape: 'cone', position: [0, 0.62, 0], radius: 0.26, length: 0.5, scale: [1, 1, 0.95] },
      { shape: 'sphere', position: [0, 0.875, 0], radius: 0.045, scale: [1, 1, 1] }
    ],
    belly: null,
    face: {
      origin: [0, 0.38, 0],
      eyes: [{ position: [0, 0.0, 0.2], radius: 0.17 }],
      mouth: { position: [0, -0.21, 0.222], radius: 0.05 }
    },
    arms: { shoulderX: 0.29, shoulderY: 0.3, shoulderZ: 0.06, lengthScale: 0.95, thickness: 1 },
    legs: { x: 0.12, width: 0.11 },
    motion: { squash: 1.2, bob: 1, wobble: 1.1, leanTyping: 0.08, facePlant: 0.85, hop: 1.2 },
    anchors: {
      headAnchor: { position: [0, 0.3, 0], scale: [0.85, 0.85, 0.85] },
      faceAnchor: { position: [0, 0, 0.2], scale: [1.7, 1.55, 1.5] },
      bodyAnchor: { position: [0, 0.07, 0.05], scale: [1.1, 1, 1.1] }
    }
  },

  sprout: {
    id: 'sprout',
    label: 'Sprout',
    tagline: 'Round bean with floppy ear nubs that bounce and droop',
    emoji: '🌱',
    palette: { primary: '#9bd77c', surface: '#f1ffd9', accent: '#f4a259' },
    height: 0.64,
    seatDrop: 0,
    indicatorY: 1.55,
    lobes: [{ shape: 'sphere', position: [0, 0.32, 0], radius: 0.3, scale: [1, 1.08, 1] }],
    belly: { position: [0, 0.25, 0.24], radius: 0.17, scale: [1, 1, 0.4] },
    face: {
      origin: [0, 0.38, 0.02],
      eyes: [
        { position: [-0.1, 0.03, 0.2], radius: 0.065 },
        { position: [0.1, 0.03, 0.2], radius: 0.065 }
      ],
      mouth: { position: [0, -0.08, 0.255], radius: 0.04 }
    },
    arms: { shoulderX: 0.29, shoulderY: 0.3, shoulderZ: 0.06, lengthScale: 1, thickness: 1 },
    legs: { x: 0.12, width: 0.11 },
    motion: { squash: 1, bob: 1.1, wobble: 1, leanTyping: 0.06, facePlant: 0.9, hop: 1 },
    anchors: {
      headAnchor: { position: [0, 0.16, -0.02], scale: [1.1, 1.1, 1.1] },
      faceAnchor: { position: [0, 0, 0.12], scale: [1.25, 1.2, 1.2] },
      bodyAnchor: { position: [0, -0.18, 0.02], scale: [1.35, 1, 1.3] }
    },
    nubs: { x: 0.12, y: 0.6, length: 0.1, radius: 0.035 }
  }
};

export const CREATURE_VARIANT_LIST: readonly CreatureVariantSpec[] = CREATURE_VARIANT_IDS.map(
  (id) => CREATURE_VARIANTS[id]
);

/** Resolves any (possibly missing/unknown) value to a concrete variant spec; falls back to 'pudding'. */
export function getCreatureVariantSpec(value: unknown): CreatureVariantSpec {
  return CREATURE_VARIANTS[resolveCreatureVariantId(value)];
}
