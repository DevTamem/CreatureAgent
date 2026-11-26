// @vitest-environment jsdom
import React, { Suspense } from 'react';
import { describe, it, expect } from 'vitest';
import { createRoot, extend, act, advance } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import * as THREE from 'three';
import {
  DESK_PLANTS_CATALOG,
  DESK_TOYS_CATALOG,
  DESK_KEYBOARDS_CATALOG,
  DESK_POSTERS_CATALOG,
  type DeskAccessories as DeskAccessoriesType,
  type Desk
} from '@creature/shared';
import { DESK_ANCHORS, WORKSTATIONS } from '../worldConfig.js';
import {
  bindWorkstationsToBackend,
  resolveDeskAccessories,
  DEFAULT_DESK_ACCESSORIES
} from '../workstationBinding.js';
import {
  DeskAccessories,
  DeskAccessoriesModel,
  DeskPlantSlot,
  DeskToySlot,
  DeskKeyboardSlot,
  DeskPosterSlot,
  DeskStickyNoteSlot
} from './DeskAccessories.js';
import { WorkstationModel } from '../Room.js';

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

describe('Phase 21.3: Desk Accessories, Custom Keyboards, Posters & 3D Sticky Notes', () => {
  describe('Anchor Coordinates & Safety Defaults', () => {
    it('defines standard local mount positions for desk surface anchors', () => {
      expect(DESK_ANCHORS.plant).toEqual([-0.6, 0.75, 0.25]);
      expect(DESK_ANCHORS.toy).toEqual([0.6, 0.75, 0.25]);
      expect(DESK_ANCHORS.keyboard).toEqual([0, 0.75, -0.18]);
      expect(DESK_ANCHORS.poster).toEqual([0, 1.45, 0.42]);
      expect(DESK_ANCHORS.stickyNote).toEqual([-0.45, 1.25, 0.41]);
    });

    it('resolves default desk accessories with complete backward compatibility', () => {
      const resolved = resolveDeskAccessories(null);
      expect(resolved).toEqual(DEFAULT_DESK_ACCESSORIES);
      expect(resolved.plant).toBe('none');
      expect(resolved.toy).toBe('none');
      expect(resolved.keyboard).toBe('default_office');
      expect(resolved.poster).toBe('none');
      expect(resolved.stickyNote).toBeUndefined();
    });

    it('preserves valid custom desk accessories and sticky notes', () => {
      const input: Partial<DeskAccessoriesType> = {
        plant: 'bonsai_tree',
        toy: 'mini_duck',
        keyboard: 'cyber_rgb_split',
        poster: 'code_or_die',
        stickyNote: {
          text: 'Ship P21.3 today!',
          color: '#bae6fd'
        }
      };
      const resolved = resolveDeskAccessories(input);
      expect(resolved.plant).toBe('bonsai_tree');
      expect(resolved.toy).toBe('mini_duck');
      expect(resolved.keyboard).toBe('cyber_rgb_split');
      expect(resolved.poster).toBe('code_or_die');
      expect(resolved.stickyNote?.text).toBe('Ship P21.3 today!');
      expect(resolved.stickyNote?.color).toBe('#bae6fd');
    });

    it('binds workstation desk accessories from backend desk records', () => {
      const desks: Desk[] = [
        {
          id: 'desk-1',
          name: 'Desk 1 Custom',
          position: { x: -4, y: 0, z: -3 },
          rotation: 0,
          assignedAgentId: null,
          accessories: {
            plant: 'succulent_pot',
            toy: 'retro_robot',
            keyboard: 'pastel_mechanical',
            poster: 'git_push',
            stickyNote: {
              text: 'Remember to test',
              color: '#fbcfe8'
            }
          },
          createdAt: '2026-11-25T00:00:00.000Z',
          updatedAt: '2026-11-25T00:00:00.000Z'
        }
      ];

      const bound = bindWorkstationsToBackend(WORKSTATIONS, [], [], desks);
      const desk1 = bound.find((b) => b.ws.deskId === 'desk-1');
      expect(desk1).toBeDefined();
      expect(desk1?.accessories.plant).toBe('succulent_pot');
      expect(desk1?.accessories.toy).toBe('retro_robot');
      expect(desk1?.accessories.keyboard).toBe('pastel_mechanical');
      expect(desk1?.accessories.poster).toBe('git_push');
      expect(desk1?.accessories.stickyNote?.text).toBe('Remember to test');
    });
  });

  describe('Procedural R3F Props Mount & Scene Rendering', () => {
    it('mounts all catalog plant items at the plant anchor position', async () => {
      const canvas = document.createElement('canvas');
      const root = createRoot(canvas);
      const scene = new THREE.Scene();
      await root.configure({
        gl: makeMockRenderer(canvas),
        scene,
        size: { width: 400, height: 400, top: 0, left: 0 },
        frameloop: 'never'
      });

      for (const plant of DESK_PLANTS_CATALOG) {
        await act(async () => {
          root.render(<DeskPlantSlot plant={plant} />);
        });
        advance(1);

        if (plant === 'none') {
          const found = scene.getObjectByName('world-desk-plant');
          expect(found).toBeUndefined();
        } else {
          const found = scene.getObjectByName('world-desk-plant');
          expect(found).toBeDefined();
          expect(found?.userData.testId).toBe('world-desk-plant');
          expect(found?.userData.plant).toBe(plant);
          expect(found?.position.x).toBe(DESK_ANCHORS.plant[0]);
          expect(found?.position.y).toBe(DESK_ANCHORS.plant[1]);
          expect(found?.position.z).toBe(DESK_ANCHORS.plant[2]);
        }
      }

      root.unmount();
    });

    it('mounts all catalog toy items at the toy anchor position', async () => {
      const canvas = document.createElement('canvas');
      const root = createRoot(canvas);
      const scene = new THREE.Scene();
      await root.configure({
        gl: makeMockRenderer(canvas),
        scene,
        size: { width: 400, height: 400, top: 0, left: 0 },
        frameloop: 'never'
      });

      for (const toy of DESK_TOYS_CATALOG) {
        await act(async () => {
          root.render(<DeskToySlot toy={toy} />);
        });
        advance(1);

        if (toy === 'none') {
          const found = scene.getObjectByName('world-desk-toy');
          expect(found).toBeUndefined();
        } else {
          const found = scene.getObjectByName('world-desk-toy');
          expect(found).toBeDefined();
          expect(found?.userData.testId).toBe('world-desk-toy');
          expect(found?.userData.toy).toBe(toy);
          expect(found?.position.x).toBe(DESK_ANCHORS.toy[0]);
          expect(found?.position.y).toBe(DESK_ANCHORS.toy[1]);
          expect(found?.position.z).toBe(DESK_ANCHORS.toy[2]);
        }
      }

      root.unmount();
    });

    it('mounts all catalog keyboard themes at the keyboard anchor position', async () => {
      const canvas = document.createElement('canvas');
      const root = createRoot(canvas);
      const scene = new THREE.Scene();
      await root.configure({
        gl: makeMockRenderer(canvas),
        scene,
        size: { width: 400, height: 400, top: 0, left: 0 },
        frameloop: 'never'
      });

      for (const keyboard of DESK_KEYBOARDS_CATALOG) {
        await act(async () => {
          root.render(<DeskKeyboardSlot keyboard={keyboard} />);
        });
        advance(1);

        const found = scene.getObjectByName('world-desk-keyboard');
        expect(found).toBeDefined();
        expect(found?.userData.testId).toBe('world-desk-keyboard');
        expect(found?.userData.keyboard).toBe(keyboard);
        expect(found?.position.x).toBe(DESK_ANCHORS.keyboard[0]);
        expect(found?.position.y).toBe(DESK_ANCHORS.keyboard[1]);
        expect(found?.position.z).toBe(DESK_ANCHORS.keyboard[2]);
      }

      root.unmount();
    });

    it('mounts all catalog wall poster artwork at the poster anchor position', async () => {
      const canvas = document.createElement('canvas');
      const root = createRoot(canvas);
      const scene = new THREE.Scene();
      await root.configure({
        gl: makeMockRenderer(canvas),
        scene,
        size: { width: 400, height: 400, top: 0, left: 0 },
        frameloop: 'never'
      });

      for (const poster of DESK_POSTERS_CATALOG) {
        await act(async () => {
          root.render(<DeskPosterSlot poster={poster} />);
        });
        advance(1);

        if (poster === 'none') {
          const found = scene.getObjectByName('world-desk-poster');
          expect(found).toBeUndefined();
        } else {
          const found = scene.getObjectByName('world-desk-poster');
          expect(found).toBeDefined();
          expect(found?.userData.testId).toBe('world-desk-poster');
          expect(found?.userData.poster).toBe(poster);
          expect(found?.position.x).toBe(DESK_ANCHORS.poster[0]);
          expect(found?.position.y).toBe(DESK_ANCHORS.poster[1]);
          expect(found?.position.z).toBe(DESK_ANCHORS.poster[2]);
        }
      }

      root.unmount();
    });

    it('mounts 3D sticky notes with custom text and tilt angle', async () => {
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
          <DeskStickyNoteSlot
            stickyNote={{
              text: 'Meeting at 3PM',
              color: '#bbf7d0'
            }}
          />
        );
      });
      advance(1);

      const found = scene.getObjectByName('world-desk-sticky-note');
      expect(found).toBeDefined();
      expect(found?.userData.testId).toBe('world-desk-sticky-note');
      expect(found?.userData.text).toBe('Meeting at 3PM');
      expect(found?.userData.color).toBe('#bbf7d0');
      expect(found?.position.x).toBe(DESK_ANCHORS.stickyNote[0]);
      expect(found?.position.y).toBe(DESK_ANCHORS.stickyNote[1]);
      expect(found?.position.z).toBe(DESK_ANCHORS.stickyNote[2]);
      expect(found?.rotation.z).toBeCloseTo(0.05);

      root.unmount();
    });

    it('mounts composite DeskAccessories component and alias DeskAccessoriesModel', async () => {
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
          <DeskAccessories
            accessories={{
              plant: 'bonsai_tree',
              toy: 'lava_lamp',
              keyboard: 'retro_beige_terminal',
              poster: 'pixel_mountains',
              stickyNote: {
                text: 'Release v1.0',
                color: '#fef08a'
              }
            }}
          />
        );
      });
      advance(1);

      expect(scene.getObjectByName('world-desk-accessories')).toBeDefined();
      expect(scene.getObjectByName('world-desk-plant')).toBeDefined();
      expect(scene.getObjectByName('world-desk-toy')).toBeDefined();
      expect(scene.getObjectByName('world-desk-keyboard')).toBeDefined();
      expect(scene.getObjectByName('world-desk-poster')).toBeDefined();
      expect(scene.getObjectByName('world-desk-sticky-note')).toBeDefined();

      // Test alias DeskAccessoriesModel matches DeskAccessories
      expect(DeskAccessoriesModel).toBe(DeskAccessories);

      root.unmount();
    });

    it('integrates inside WorkstationModel and dynamically updates props without recreating collider', async () => {
      const canvas = document.createElement('canvas');
      const root = createRoot(canvas);
      const scene = new THREE.Scene();
      await root.configure({
        gl: makeMockRenderer(canvas),
        scene,
        size: { width: 400, height: 400, top: 0, left: 0 },
        frameloop: 'never'
      });

      const ws = WORKSTATIONS[0]!;
      const bound1 = bindWorkstationsToBackend([ws], [], [], [
        {
          id: ws.deskId,
          name: ws.name ?? 'Desk 1',
          position: { x: ws.position[0], y: ws.position[1], z: ws.position[2] },
          rotation: ws.rotationDeg,
          assignedAgentId: null,
          accessories: {
            plant: 'none',
            toy: 'none',
            keyboard: 'default_office',
            poster: 'none'
          },
          createdAt: '2026-11-25T00:00:00.000Z',
          updatedAt: '2026-11-25T00:00:00.000Z'
        }
      ])[0]!;

      // 1. Initial render with default office accessories
      await act(async () => {
        root.render(
          <Physics>
            <Suspense fallback={null}>
              <WorkstationModel ws={ws} bound={bound1} />
            </Suspense>
          </Physics>
        );
      });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 250));
      });
      advance(performance.now());

      const monitorNode = scene.getObjectByName(`world-monitor-${ws.deskId}`);
      expect(monitorNode).toBeDefined();

      const initialKeyboard = scene.getObjectByName('world-desk-keyboard');
      expect(initialKeyboard?.userData.keyboard).toBe('default_office');
      expect(scene.getObjectByName('world-desk-plant')).toBeUndefined();
      expect(scene.getObjectByName('world-desk-toy')).toBeUndefined();

      // 2. Dynamic update with custom plant, toy, and cyber RGB keyboard
      const bound2 = {
        ...bound1,
        accessories: {
          plant: 'cactus_terrace' as const,
          toy: 'mini_duck' as const,
          keyboard: 'cyber_rgb_split' as const,
          poster: 'coffee_syntax' as const,
          stickyNote: {
            text: 'Drink more water',
            color: '#bae6fd' as const
          }
        }
      };

      await act(async () => {
        root.render(
          <Physics>
            <Suspense fallback={null}>
              <WorkstationModel ws={ws} bound={bound2} />
            </Suspense>
          </Physics>
        );
      });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 50));
      });
      advance(performance.now());

      // Verify props updated dynamically in scene
      const updatedKeyboard = scene.getObjectByName('world-desk-keyboard');
      expect(updatedKeyboard?.userData.keyboard).toBe('cyber_rgb_split');
      expect(scene.getObjectByName('world-desk-plant')?.userData.plant).toBe('cactus_terrace');
      expect(scene.getObjectByName('world-desk-toy')?.userData.toy).toBe('mini_duck');
      expect(scene.getObjectByName('world-desk-poster')?.userData.poster).toBe('coffee_syntax');
      expect(scene.getObjectByName('world-desk-sticky-note')?.userData.text).toBe('Drink more water');

      // The workstation parent group and monitor remain intact
      expect(scene.getObjectByName(`world-monitor-${ws.deskId}`)).toBe(monitorNode);

      root.unmount();
    });
  });
});
