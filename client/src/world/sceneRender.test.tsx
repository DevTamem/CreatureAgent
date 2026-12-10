// @vitest-environment jsdom
import React, { Suspense } from 'react';
import { describe, it, expect } from 'vitest';
import { createRoot, extend, act, advance } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import * as THREE from 'three';
import type { Agent, Desk, Task } from '@creature/shared';
import { Room } from './Room.js';
import { Player } from './Player.js';
import { WorldCreatures, TargetHighlight, TargetingSystem } from './InteractionLayer.js';
import { bindWorkstationsToBackend, type BoundWorkstation } from './workstationBinding.js';
import { buildInteractables, buildOccluders } from './interaction.js';
import { resolveWorkstations } from './worldConfig.js';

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

const NOW = '2026-10-25T12:00:00.000Z';

function makeAgent(
  id: string,
  deskId: string | null,
  speciesId: string,
  status: Agent['status'],
  overrides: Partial<Agent> = {}
): Agent {
  return {
    id,
    name: `Agent ${id}`,
    role: 'Coder',
    speciesId,
    appearanceId: 'default',
    deskId,
    profileId: 'mock',
    workspace: './workspaces/default',
    repositoryId: null,
    version: 1,
    status,
    processStatus: status === 'idle' || status === 'stopped' ? 'stopped' : 'running',
    currentTaskId: null,
    currentSessionId: null,
    startedAt: null,
    stoppedAt: null,
    exitCode: null,
    terminationSignal: null,
    waitingReason: status === 'waiting' ? 'permission_approval' : null,
    lastError: status === 'error' ? 'Process exited unexpectedly' : null,
    createdAt: NOW,
    updatedAt: NOW,
    archivedAt: null,
    ...overrides
  };
}

describe('P12 3D Scene R3F + Rapier Mount & Backend Synchronization', () => {
  it('mounts Room, Physics, Player, and WorldCreatures and updates live across all 5 visual states without throwing', async () => {
    const canvas = document.createElement('canvas');
    const root = createRoot(canvas);
    const scene = new THREE.Scene();

    await root.configure({
      gl: makeMockRenderer(canvas),
      scene,
      size: { width: 800, height: 600, top: 0, left: 0 },
      frameloop: 'never'
    });

    const errors: unknown[] = [];
    class SceneErrorCatcher extends React.Component<{ children: React.ReactNode }> {
      componentDidCatch(err: unknown): void {
        errors.push(err);
      }
      render(): React.ReactNode {
        return this.props.children;
      }
    }

    const renderScene = async (boundWorkstations: readonly BoundWorkstation[]) => {
      const workstations = boundWorkstations.map((b) => b.ws);
      const occluders = buildOccluders(workstations);
      const byDesk = new Map<string, string>();
      for (const b of boundWorkstations) {
        if (b.agent) byDesk.set(b.ws.deskId, b.agent.id);
      }
      const interactables = buildInteractables(byDesk, workstations);

      await act(async () => {
        root.render(
          <SceneErrorCatcher>
            <Suspense fallback={null}>
              <Physics gravity={[0, -12, 0]} debug={false} timeStep="vary">
                <Room boundWorkstations={boundWorkstations} />
                <Player sensitivity={0.002} overlayOpen={false} onLockChange={() => {}} />
              </Physics>
              <WorldCreatures boundWorkstations={boundWorkstations} occluders={occluders} />
              <TargetingSystem
                enabled={true}
                interactables={interactables}
                occluders={occluders}
                onTargetChange={() => {}}
              />
              <TargetHighlight target={interactables[0] ?? null} />
            </Suspense>
          </SceneErrorCatcher>
        );
      });
    };

    // 1. Initial mount with default workstations (before backend desks load)
    const initialWorkstations = resolveWorkstations([]);
    const initialBound = bindWorkstationsToBackend(initialWorkstations, [], []);
    await renderScene(initialBound);

    // Wait for Rapier async WASM initialization inside Suspense
    await act(async () => {
      await new Promise((r) => setTimeout(r, 250));
    });
    await act(async () => {
      advance(performance.now());
    });

    expect(errors).toEqual([]);
    // Verify all 5 multi-room shells and 4 doorways are mounted in the 3D scene (P18.1 + P20.3)
    for (const roomId of ['main', 'conference', 'workshop', 'breakroom', 'patio']) {
      const roomNode = scene.getObjectByName(`world-room-${roomId}`);
      expect(roomNode).toBeDefined();
      expect(roomNode?.userData).toMatchObject({
        testId: `world-room-${roomId}`,
        roomId
      });
    }
    for (const doorwayId of ['door-conference', 'door-workshop', 'door-breakroom', 'door-patio']) {
      const doorNode = scene.getObjectByName(`world-doorway-${doorwayId}`);
      expect(doorNode).toBeDefined();
      expect(doorNode?.userData).toMatchObject({
        testId: `world-doorway-${doorwayId}`,
        doorwayId
      });
    }

    // Verify Outdoor Patio & Rooftop Garden deck, open ceiling, railings, planters, and picnic tables (P20.3)
    expect(scene.getObjectByName('world-room-patio')?.userData).toMatchObject({
      roomId: 'patio',
      openCeiling: true
    });
    expect(scene.getObjectByName('world-room-open-ceiling')?.userData).toMatchObject({
      roomId: 'patio',
      openSky: true
    });
    expect(scene.getObjectByName('world-patio-deck')?.userData).toMatchObject({
      weather: 'clear',
      wetSheen: false,
      roughness: 0.78,
      plankCount: 16
    });
    expect(scene.getObjectByName('world-patio-railings')?.userData).toMatchObject({
      height: 1.1,
      edges: ['north', 'west', 'east', 'south']
    });
    for (const planterId of [
      'patio-planter-nw',
      'patio-planter-ne',
      'patio-planter-sw',
      'patio-planter-se'
    ]) {
      expect(scene.getObjectByName(planterId)).toBeDefined();
    }
    expect(scene.getObjectByName('patio-table-1')).toBeDefined();
    expect(scene.getObjectByName('patio-table-2')).toBeDefined();
    expect(scene.getObjectByName('world-outdoor-weather')?.userData).toMatchObject({
      weather: 'clear',
      wetSheen: false
    });

    const monitor1Vacant = scene.getObjectByName('world-monitor-desk-1');
    expect(monitor1Vacant).toBeDefined();
    expect(monitor1Vacant?.userData).toMatchObject({
      testId: 'world-monitor-desk-1',
      screenState: 'vacant',
      lit: false
    });

    // 2. Hydrate with 6 backend desks and 5 agents across all 5 visual statuses
    const desks: Desk[] = [
      { id: 'desk-1', name: 'Desk 1', position: { x: -4, y: 0, z: -3 }, rotation: 0, assignedAgentId: 'a1', createdAt: NOW, updatedAt: NOW },
      { id: 'desk-2', name: 'Desk 2', position: { x: 0, y: 0, z: -3 }, rotation: 0, assignedAgentId: 'a2', createdAt: NOW, updatedAt: NOW },
      { id: 'desk-3', name: 'Desk 3', position: { x: 4, y: 0, z: -3 }, rotation: 0, assignedAgentId: 'a3', createdAt: NOW, updatedAt: NOW },
      { id: 'desk-4', name: 'Desk 4', position: { x: -4, y: 0, z: 2 }, rotation: 180, assignedAgentId: 'a4', createdAt: NOW, updatedAt: NOW },
      { id: 'desk-5', name: 'Desk 5', position: { x: 0, y: 0, z: 2 }, rotation: 180, assignedAgentId: 'a5', createdAt: NOW, updatedAt: NOW },
      { id: 'desk-6', name: 'Desk 6', position: { x: 4, y: 0, z: 2 }, rotation: 180, assignedAgentId: null, createdAt: NOW, updatedAt: NOW }
    ];
    const tasks: Task[] = [
      {
        id: 't-done',
        title: 'Ship P12',
        description: 'Done task',
        status: 'completed',
        assignedAgentId: 'a4',
        repositoryId: null,
        promptSnapshot: null,
        previewConfirmedAt: NOW,
        startedAt: NOW,
        completedAt: NOW,
        resultMetadata: null,
        createdAt: NOW,
        updatedAt: NOW
      }
    ];
    const agents: Agent[] = [
      makeAgent('a1', 'desk-1', 'species-fox', 'idle'),
      makeAgent('a2', 'desk-2', 'species-owl', 'running'),
      makeAgent('a3', 'desk-3', 'species-axolotl', 'waiting'),
      makeAgent('a4', 'desk-4', 'species-capybara', 'stopped', { currentTaskId: 't-done', exitCode: 0 }),
      makeAgent('a5', 'desk-5', 'species-dragon', 'error', { processStatus: 'crashed', exitCode: 1 })
    ];

    const hydratedWorkstations = resolveWorkstations(desks);
    const hydratedBound = bindWorkstationsToBackend(hydratedWorkstations, agents, tasks, desks);
    await renderScene(hydratedBound);

    await act(async () => {
      advance(performance.now() + 16);
      advance(performance.now() + 32);
    });

    expect(errors).toEqual([]);

    // Verify monitors reflect occupied states & vacant desk-6
    expect(scene.getObjectByName('world-monitor-desk-1')?.userData).toMatchObject({
      screenState: 'idle',
      lit: true
    });
    expect(scene.getObjectByName('world-monitor-desk-2')?.userData).toMatchObject({
      screenState: 'working',
      lit: true
    });
    expect(scene.getObjectByName('world-monitor-desk-3')?.userData).toMatchObject({
      screenState: 'waiting',
      lit: true
    });
    expect(scene.getObjectByName('world-monitor-desk-4')?.userData).toMatchObject({
      screenState: 'completed',
      lit: true
    });
    expect(scene.getObjectByName('world-monitor-desk-5')?.userData).toMatchObject({
      screenState: 'error',
      lit: true
    });
    expect(scene.getObjectByName('world-monitor-desk-6')?.userData).toMatchObject({
      screenState: 'vacant',
      lit: false
    });

    // Verify creatures and overhead indicators are mounted in the 3D scene
    expect(scene.getObjectByName('world-creature-a1')?.userData).toMatchObject({
      species: 'species-fox',
      posture: 'relaxed',
      visualStatus: 'idle'
    });
    expect(scene.getObjectByName('world-creature-a2')?.userData).toMatchObject({
      species: 'species-owl',
      posture: 'active',
      visualStatus: 'working'
    });
    expect(scene.getObjectByName('world-creature-indicator-a2')?.userData).toMatchObject({
      indicator: 'working_pulse'
    });
    expect(scene.getObjectByName('world-creature-indicator-a3')?.userData).toMatchObject({
      indicator: 'question_mark'
    });
    expect(scene.getObjectByName('world-creature-indicator-a4')?.userData).toMatchObject({
      indicator: 'celebration_star'
    });
    expect(scene.getObjectByName('world-creature-indicator-a5')?.userData).toMatchObject({
      indicator: 'warning_bang'
    });

    // 3. Verify Outdoor Patio weather reactivity (rainy wet timber sheen + rain ripple decals + railing splashes)
    await act(async () => {
      root.render(
        <SceneErrorCatcher>
          <Suspense fallback={null}>
            <Physics gravity={[0, -12, 0]} debug={false} timeStep="vary">
              <Room boundWorkstations={hydratedBound} weather="rainy" />
            </Physics>
          </Suspense>
        </SceneErrorCatcher>
      );
    });
    await act(async () => {
      advance(performance.now() + 48);
    });
    expect(errors).toEqual([]);
    expect(scene.getObjectByName('world-patio-deck')?.userData).toMatchObject({
      weather: 'rainy',
      wetSheen: true,
      roughness: 0.22,
      metalness: 0.35
    });
    expect(scene.getObjectByName('world-patio-rain-ripples')?.userData).toMatchObject({
      active: true
    });
    expect(scene.getObjectByName('world-patio-railing-splashes')?.userData).toMatchObject({
      active: true
    });

    root.unmount();
  }, 30000);
});
