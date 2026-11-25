import type { CreatureHeadwear } from '@creature/shared';
import type { CreatureEarStyle } from '../workstationBinding.js';

export const WEARABLE_ANCHORS = {
  headwear: [0, 0.22, 0] as const,
  eyewear: [0, 0.04, 0.21] as const,
  neckwear: [0, 0.42, 0] as const,
  handheld: [0, -0.24, 0.055] as const
};

export const WEARABLE_PALETTES = {
  propellerCap: {
    dome: '#ef4444',
    visor: '#3b82f6',
    mast: '#94a3b8',
    blade1: '#eab308',
    blade2: '#22c55e',
    capButton: '#f8fafc'
  },
  headphones: {
    headband: '#1e293b',
    earcups: '#0f172a',
    cushion: '#334155',
    accentRing: '#06b6d4'
  },
  wizardHat: {
    cone: '#4338ca',
    brim: '#3730a3',
    band: '#fbbf24',
    star: '#fde047'
  },
  beanie: {
    dome: '#d97706',
    cuff: '#b45309',
    pompom: '#fef3c7'
  },
  topHat: {
    stovepipe: '#18181b',
    brim: '#09090b',
    ribbon: '#dc2626'
  },
  nerdGlasses: {
    frame: '#1e293b',
    temples: '#1e293b',
    lens: '#e0f2fe'
  },
  cyberVisor: {
    frame: '#0f172a',
    neonVisor: '#06b6d4',
    emissive: '#06b6d4'
  },
  sunglasses: {
    browline: '#f59e0b',
    lenses: '#09090b'
  },
  monocle: {
    rim: '#d97706',
    lens: '#e0f2fe',
    cord: '#78350f'
  },
  winterScarf: {
    wrap: '#dc2626',
    tail: '#dc2626',
    stripe: '#f8fafc',
    fringe: '#b91c1c'
  },
  devLanyard: {
    strap: '#2563eb',
    clip: '#94a3b8',
    card: '#f8fafc',
    cardHeader: '#1d4ed8'
  },
  bowtie: {
    satin: '#e11d48',
    knot: '#be123c'
  },
  rubberDuck: {
    body: '#fbbf24',
    beak: '#f97316',
    eye: '#1e1b4b'
  },
  stylusPen: {
    barrel: '#334155',
    grip: '#94a3b8',
    tip: '#cbd5e1'
  },
  coffeeMug: {
    ceramic: '#ffd166',
    handle: '#f4a261',
    coffee: '#451a03'
  }
} as const;

export interface HeadwearTransformSpec {
  offsetY: number;
  offsetZ: number;
  rotationX: number;
  scaleScalar: number;
}

/**
 * Calculates Y and Z offsets, scale, and tilt to ensure headwear sits cleanly
 * across different creature ear geometries (fox pointed ears, owl tufts, dragon horns, sprite antenna)
 * without clipping into ear bases.
 */
export function resolveHeadwearTransform(
  headwear: CreatureHeadwear,
  earStyle: CreatureEarStyle = 'otter_round'
): HeadwearTransformSpec {
  if (headwear === 'none') {
    return { offsetY: 0, offsetZ: 0, rotationX: 0, scaleScalar: 1 };
  }

  let offsetY = 0;
  let offsetZ = 0;
  let rotationX = 0;
  let scaleScalar = 1;

  switch (earStyle) {
    case 'fox_pointed':
      // Pointed cone ears mounted at Y = 0.22, X = ±0.13. Offset headwear upward so brim/dome sits comfortably.
      offsetY = 0.038;
      if (headwear === 'studio_headphones') {
        scaleScalar = 1.08;
      }
      break;

    case 'owl_tufts':
      // Owl ear tufts mounted at Y = 0.20, X = ±0.14.
      offsetY = 0.024;
      break;

    case 'dragon_horns':
      // Backwards-pointing horns mounted at Y = 0.23, Z = -0.02.
      offsetY = 0.042;
      offsetZ = 0.012;
      rotationX = 0.06;
      break;

    case 'sprite_antenna':
      // Center antenna at Y = 0.23.
      offsetY = 0.032;
      break;

    case 'capybara_small':
    case 'axolotl_gills':
    case 'otter_round':
    default:
      offsetY = 0;
      offsetZ = 0;
      rotationX = 0;
      scaleScalar = 1;
      break;
  }

  return { offsetY, offsetZ, rotationX, scaleScalar };
}
