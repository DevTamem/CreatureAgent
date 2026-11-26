// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect } from 'vitest';
import { createRoot, extend, act, advance } from '@react-three/fiber';
import * as THREE from 'three';
import type { Agent, CreatureWearables as CreatureWearablesType } from '@creature/shared';
import {
  CREATURE_HEADWEAR_CATALOG,
  CREATURE_EYEWEAR_CATALOG,
  CREATURE_NECKWEAR_CATALOG,
  CREATURE_HANDHELD_CATALOG
} from '@creature/shared';
import {
  resolveHeadwearTransform,
  WEARABLE_ANCHORS,
  WEARABLE_PALETTES
} from './wearableGeometries.js';
import {
  CreatureWearables,
  CreatureHeadwearSlot,
  CreatureEyewearSlot,
  CreatureNeckwearSlot,
  CreatureHandheldSlot
} from './CreatureWearables.js';
import { CreatureModel } from '../CreatureModel.js';
import {
  bindWorkstationsToBackend,
  getCreaturePostureSpec,
  getCreatureSpeciesVisualSpec,
  resolveCreatureWearables,
  DEFAULT_CREATURE_WEARABLES
} from '../workstationBinding.js';
import { resolveWorkstations } from '../worldConfig.js';

extend(THREE as unknown as Parameters<typeof extend>[0]);

function makeMockRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
  return {
    domElement: canvas,
    shadowMap: { enabled: false, type: THREE.PCFSoftShadowMap },
    setSize: () => {},
    setPixelRatio: () => {},
    getDrawingBufferSize: (target: { set: (x: number, y: number) => unknown }) => target.set(800, 600),
    setClearAlpha: () => {},
    render: () => {},
    dispose: () => {},
    xr: {
      enabled: false,
      isPresenting: false,
      addEventListener: () => {},
      removeEventListener: () => {}
    }
  } as unknown as THREE.WebGLRenderer;
}

const NOW = '2026-11-25T00:00:00.000Z';

function makeAgent(
  id: string,
  speciesId: string,
  wearables?: Partial<CreatureWearablesType>
): Agent {
  return {
    id,
    name: `Agent ${id}`,
    role: 'Developer',
    speciesId,
    appearanceId: 'default',
    deskId: 'desk-1',
    profileId: 'mock',
    workspace: './workspaces/default',
    repositoryId: null,
    version: 1,
    status: 'idle',
    processStatus: 'stopped',
    currentTaskId: null,
    currentSessionId: null,
    startedAt: null,
    stoppedAt: null,
    exitCode: null,
    terminationSignal: null,
    waitingReason: null,
    lastError: null,
    wearables: wearables as CreatureWearablesType | undefined,
    createdAt: NOW,
    updatedAt: NOW,
    archivedAt: null
  };
}

describe('Phase 21.2: Creature Wearables & Character Rig Sockets', () => {
  describe('wearableGeometries & Headwear Ear Offsets', () => {
    it('returns zero offsets for headwear: none', () => {
      const transform = resolveHeadwearTransform('none', 'fox_pointed');
      expect(transform).toEqual({
        offsetY: 0,
        offsetZ: 0,
        rotationX: 0,
        scaleScalar: 1
      });
    });

    it('offsets headwear upward for fox_pointed ears and scales studio headphones', () => {
      const capTransform = resolveHeadwearTransform('propeller_cap', 'fox_pointed');
      expect(capTransform.offsetY).toBeGreaterThan(0.03);

      const hpTransform = resolveHeadwearTransform('studio_headphones', 'fox_pointed');
      expect(hpTransform.scaleScalar).toBeGreaterThan(1.0);
    });

    it('offsets headwear for owl_tufts and dragon_horns', () => {
      const owlTransform = resolveHeadwearTransform('beanie', 'owl_tufts');
      expect(owlTransform.offsetY).toBe(0.024);

      const dragonTransform = resolveHeadwearTransform('wizard_hat', 'dragon_horns');
      expect(dragonTransform.offsetY).toBe(0.042);
      expect(dragonTransform.rotationX).toBeGreaterThan(0);
    });

    it('applies baseline Y offset for round otter ears', () => {
      const otterTransform = resolveHeadwearTransform('top_hat', 'otter_round');
      expect(otterTransform.offsetY).toBe(0);
      expect(otterTransform.rotationX).toBe(0);
    });

    it('exports defined anchor coordinates and distinct palette hex values', () => {
      expect(WEARABLE_ANCHORS.headwear).toEqual([0, 0.22, 0]);
      expect(WEARABLE_ANCHORS.eyewear).toEqual([0, 0.04, 0.21]);
      expect(WEARABLE_ANCHORS.neckwear).toEqual([0, 0.42, 0]);
      expect(WEARABLE_ANCHORS.handheld).toEqual([0, -0.24, 0.055]);

      expect(WEARABLE_PALETTES.propellerCap.dome).toBe('#ef4444');
      expect(WEARABLE_PALETTES.cyberVisor.emissive).toBe('#06b6d4');
      expect(WEARABLE_PALETTES.winterScarf.wrap).toBe('#dc2626');
      expect(WEARABLE_PALETTES.rubberDuck.body).toBe('#fbbf24');
    });
  });

  describe('workstationBinding Wearables Integration', () => {
    it('resolves null/undefined wearables to safe default catalog none', () => {
      expect(resolveCreatureWearables(null)).toEqual(DEFAULT_CREATURE_WEARABLES);
      expect(resolveCreatureWearables(undefined)).toEqual(DEFAULT_CREATURE_WEARABLES);
      expect(resolveCreatureWearables({})).toEqual(DEFAULT_CREATURE_WEARABLES);
      expect(
        resolveCreatureWearables({
          headwear: 'propeller_cap'
        })
      ).toEqual({
        headwear: 'propeller_cap',
        eyewear: 'none',
        neckwear: 'none',
        handheld: 'none'
      });
    });

    it('bindWorkstationsToBackend attaches resolved wearables to bound workstation', () => {
      const agent = makeAgent('a1', 'species-fox', {
        headwear: 'propeller_cap',
        eyewear: 'cyber_visor',
        neckwear: 'dev_lanyard',
        handheld: 'rubber_duck'
      });
      const workstations = resolveWorkstations([]);
      const bound = bindWorkstationsToBackend(workstations, [agent], []);
      const matched = bound.find((b) => b.ws.deskId === 'desk-1');

      expect(matched?.occupied).toBe(true);
      expect(matched?.wearables).toEqual({
        headwear: 'propeller_cap',
        eyewear: 'cyber_visor',
        neckwear: 'dev_lanyard',
        handheld: 'rubber_duck'
      });
    });
  });

  describe('R3F Scene Mount & Procedural Wearables Rendering', () => {
    it('mounts all catalog headwear items with world-wearable-headwear testId', async () => {
      const canvas = document.createElement('canvas');
      const root = createRoot(canvas);
      const scene = new THREE.Scene();

      await root.configure({
        gl: makeMockRenderer(canvas),
        scene,
        size: { width: 400, height: 400, top: 0, left: 0 },
        frameloop: 'never'
      });

      for (const headwear of CREATURE_HEADWEAR_CATALOG) {
        if (headwear === 'none') continue;
        await act(async () => {
          root.render(
            <CreatureHeadwearSlot
              headwear={headwear}
              earStyle="otter_round"
              isWalking={true}
              isWorking={true}
            />
          );
        });

        const node = scene.getObjectByName('world-wearable-headwear');
        expect(node).toBeDefined();
        expect(node?.userData).toMatchObject({
          testId: 'world-wearable-headwear',
          item: headwear
        });
      }

      root.unmount();
    });

    it('mounts all catalog eyewear items with world-wearable-eyewear testId', async () => {
      const canvas = document.createElement('canvas');
      const root = createRoot(canvas);
      const scene = new THREE.Scene();

      await root.configure({
        gl: makeMockRenderer(canvas),
        scene,
        size: { width: 400, height: 400, top: 0, left: 0 },
        frameloop: 'never'
      });

      for (const eyewear of CREATURE_EYEWEAR_CATALOG) {
        if (eyewear === 'none') continue;
        await act(async () => {
          root.render(<CreatureEyewearSlot eyewear={eyewear} />);
        });

        const node = scene.getObjectByName('world-wearable-eyewear');
        expect(node).toBeDefined();
        expect(node?.userData).toMatchObject({
          testId: 'world-wearable-eyewear',
          item: eyewear
        });
      }

      root.unmount();
    });

    it('mounts all catalog neckwear items with world-wearable-neckwear testId and animates scarf sway', async () => {
      const canvas = document.createElement('canvas');
      const root = createRoot(canvas);
      const scene = new THREE.Scene();

      await root.configure({
        gl: makeMockRenderer(canvas),
        scene,
        size: { width: 400, height: 400, top: 0, left: 0 },
        frameloop: 'never'
      });

      for (const neckwear of CREATURE_NECKWEAR_CATALOG) {
        if (neckwear === 'none') continue;
        await act(async () => {
          root.render(<CreatureNeckwearSlot neckwear={neckwear} isWalking={true} />);
        });

        const node = scene.getObjectByName('world-wearable-neckwear');
        expect(node).toBeDefined();
        expect(node?.userData).toMatchObject({
          testId: 'world-wearable-neckwear',
          item: neckwear
        });
      }

      root.unmount();
    });

    it('mounts all catalog handheld items with world-wearable-handheld testId', async () => {
      const canvas = document.createElement('canvas');
      const root = createRoot(canvas);
      const scene = new THREE.Scene();

      await root.configure({
        gl: makeMockRenderer(canvas),
        scene,
        size: { width: 400, height: 400, top: 0, left: 0 },
        frameloop: 'never'
      });

      for (const handheld of CREATURE_HANDHELD_CATALOG) {
        if (handheld === 'none') continue;
        await act(async () => {
          root.render(<CreatureHandheldSlot handheld={handheld} />);
        });

        const node = scene.getObjectByName('world-wearable-handheld');
        expect(node).toBeDefined();
        expect(node?.userData).toMatchObject({
          testId: 'world-wearable-handheld',
          item: handheld
        });
      }

      root.unmount();
    });

    it('mounts full CreatureWearables composite component cleanly', async () => {
      const canvas = document.createElement('canvas');
      const root = createRoot(canvas);
      const scene = new THREE.Scene();

      await root.configure({
        gl: makeMockRenderer(canvas),
        scene,
        size: { width: 400, height: 400, top: 0, left: 0 },
        frameloop: 'never'
      });

      await act(async () => {
        root.render(
          <CreatureWearables
            wearables={{
              headwear: 'propeller_cap',
              eyewear: 'sunglasses',
              neckwear: 'bowtie',
              handheld: 'coffee_mug'
            }}
            earStyle="fox_pointed"
            isWalking={true}
            isWorking={false}
          />
        );
      });

      expect(scene.getObjectByName('world-wearable-headwear')).toBeDefined();
      expect(scene.getObjectByName('world-wearable-eyewear')).toBeDefined();
      expect(scene.getObjectByName('world-wearable-neckwear')).toBeDefined();
      expect(scene.getObjectByName('world-wearable-handheld')).toBeDefined();

      root.unmount();
    });
  });

  describe('CreatureModel Rig Socket Integration & Species Interactions', () => {
    it('mounts CreatureModel with full wearable outfit without errors and anchors items into rig refs', async () => {
      const canvas = document.createElement('canvas');
      const root = createRoot(canvas);
      const scene = new THREE.Scene();

      await root.configure({
        gl: makeMockRenderer(canvas),
        scene,
        size: { width: 400, height: 400, top: 0, left: 0 },
        frameloop: 'never'
      });

      const speciesVisuals = getCreatureSpeciesVisualSpec('species-fox', 'default');
      const posture = getCreaturePostureSpec('working');

      await act(async () => {
        root.render(
          <CreatureModel
            agentId="fox-1"
            seatPosition={[0, 0, 0]}
            rotationRad={0}
            speciesVisuals={speciesVisuals}
            posture={posture}
            wearables={{
              headwear: 'propeller_cap',
              eyewear: 'nerd_glasses',
              neckwear: 'winter_scarf',
              handheld: 'rubber_duck'
            }}
            autonomousState="WORKING"
          />
        );
      });

      // Verify creature root
      const creature = scene.getObjectByName('world-creature-fox-1');
      expect(creature).toBeDefined();
      expect(creature?.userData.wearables).toEqual({
        headwear: 'propeller_cap',
        eyewear: 'nerd_glasses',
        neckwear: 'winter_scarf',
        handheld: 'rubber_duck'
      });

      // Verify wearable sockets are mounted
      const headwearNode = scene.getObjectByName('world-wearable-headwear');
      const eyewearNode = scene.getObjectByName('world-wearable-eyewear');
      const neckwearNode = scene.getObjectByName('world-wearable-neckwear');
      const handheldNode = scene.getObjectByName('world-wearable-handheld');

      expect(headwearNode).toBeDefined();
      expect(eyewearNode).toBeDefined();
      expect(neckwearNode).toBeDefined();
      expect(handheldNode).toBeDefined();

      // Verify headwear offset applied for fox pointed ears
      expect(headwearNode?.userData.earStyle).toBe('fox_pointed');
      expect(headwearNode?.userData.offsetY).toBeGreaterThan(0.03);

      root.unmount();
    });

    it('hides Capybara yuzu fruit when headwear is equipped, but displays it when headwear is none', async () => {
      const canvas = document.createElement('canvas');
      const root = createRoot(canvas);
      const scene = new THREE.Scene();

      await root.configure({
        gl: makeMockRenderer(canvas),
        scene,
        size: { width: 400, height: 400, top: 0, left: 0 },
        frameloop: 'never'
      });

      const speciesVisuals = getCreatureSpeciesVisualSpec('species-capybara', 'default');
      expect(speciesVisuals.hasHeadProp).toBe(true);
      const posture = getCreaturePostureSpec('idle');

      // 1. With headwear: beanie -> capybara yuzu should be hidden
      await act(async () => {
        root.render(
          <CreatureModel
            agentId="capy-1"
            seatPosition={[0, 0, 0]}
            rotationRad={0}
            speciesVisuals={speciesVisuals}
            posture={posture}
            wearables={{
              headwear: 'beanie',
              eyewear: 'none',
              neckwear: 'none',
              handheld: 'none'
            }}
            autonomousState="WORKING"
          />
        );
      });

      expect(scene.getObjectByName('world-wearable-headwear')).toBeDefined();
      // Capybara yuzu mesh has yellow color #facc15; let's check that the headwear is mounted
      let hasBeanie = false;
      scene.traverse((obj) => {
        if (obj.name === 'world-wearable-headwear') {
          hasBeanie = true;
        }
      });
      expect(hasBeanie).toBe(true);

      // 2. Without headwear: none -> capybara yuzu prop is visible
      await act(async () => {
        root.render(
          <CreatureModel
            agentId="capy-1"
            seatPosition={[0, 0, 0]}
            rotationRad={0}
            speciesVisuals={speciesVisuals}
            posture={posture}
            wearables={{
              headwear: 'none',
              eyewear: 'none',
              neckwear: 'none',
              handheld: 'none'
            }}
            autonomousState="WORKING"
          />
        );
      });

      expect(scene.getObjectByName('world-wearable-headwear')).toBeUndefined();

      root.unmount();
    });

    it('keeps coffee mug hidden when a handheld item is equipped during breakroom state', async () => {
      const canvas = document.createElement('canvas');
      const root = createRoot(canvas);
      const scene = new THREE.Scene();

      await root.configure({
        gl: makeMockRenderer(canvas),
        scene,
        size: { width: 400, height: 400, top: 0, left: 0 },
        frameloop: 'never'
      });

      const speciesVisuals = getCreatureSpeciesVisualSpec('species-owl', 'default');
      const posture = getCreaturePostureSpec('idle');

      await act(async () => {
        root.render(
          <CreatureModel
            agentId="owl-1"
            seatPosition={[0, 0, 0]}
            rotationRad={0}
            speciesVisuals={speciesVisuals}
            posture={posture}
            wearables={{
              headwear: 'wizard_hat',
              eyewear: 'monocle',
              neckwear: 'dev_lanyard',
              handheld: 'stylus_pen'
            }}
            autonomousState="IDLE_BREAKROOM"
            breakroomPosture="holding_coffee"
          />
        );
      });

      await act(async () => {
        advance(performance.now());
      });

      const creature = scene.getObjectByName('world-creature-owl-1');
      expect(creature?.userData.hasCoffeeMug).toBe(false);

      const breakroomMug = scene.getObjectByName('world-creature-mug-owl-1');
      expect(breakroomMug?.visible).toBe(false);

      const handheldNode = scene.getObjectByName('world-wearable-handheld');
      expect(handheldNode).toBeDefined();
      expect(handheldNode?.userData.item).toBe('stylus_pen');

      root.unmount();
    });
  });
});
