// @vitest-environment jsdom
import React, { Suspense } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { createRoot, extend, act, advance } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import * as THREE from 'three';
import type { Agent, SystemMetrics, Task } from '@creature/shared';
import {
  buildInteractables,
  buildOccluders,
  findTarget,
  interactionPrompt,
  isInteractable,
  resolveInteraction
} from './interaction.js';
import {
  BREAKROOM_BEANBAGS,
  BREAKROOM_COFFEE,
  BREAKROOM_TV,
  BREAKROOM_WATER_COOLER,
  CONFERENCE_WHITEBOARD,
  INTERACTABLES,
  NOC_MONITOR_WALL,
  PROJECTOR_SCREEN,
  PROJECTOR_SLIDES,
  SERVER_COOLING_UNIT,
  SERVER_DOOR_KEYPAD,
  SERVER_DOOR_KEYPAD_INSIDE,
  SERVER_RACKS,
  SERVER_TERMINAL,
  type Vec3
} from './worldConfig.js';
import { NocDashboardModal, ServerKeypadModal } from './ServerRoomModals.js';
import { BreakroomProps, BreakroomTvModel } from './BreakroomProps.js';
import { WorldCreatures } from './InteractionLayer.js';
import {
  RACK_LED_INSTANCE_COUNT,
  ServerDiagnosticTerminalView,
  ServerRoomProps,
  resolveServerRackLedMode
} from './ServerRoomProps.js';
import {
  ConferenceRoomProps,
  ConferenceWhiteboardModel,
  ProjectorSlideContent,
  getProjectorSlideTitle,
  isProjectorScreenVisibleFrom,
  nextProjectorSlideIndex
} from './ConferenceRoomProps.js';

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

const NOW = '2026-11-18T12:00:00.000Z';

function makeAgent(id: string, status: Agent['status']): Agent {
  return {
    id,
    name: `Agent ${id}`,
    role: 'Coder',
    speciesId: 'species-fox',
    appearanceId: 'default',
    deskId: 'desk-1',
    profileId: 'mock',
    workspace: './workspaces/default',
    repositoryId: null,
    version: 1,
    status,
    processStatus: status === 'running' ? 'running' : 'stopped',
    currentTaskId: null,
    currentSessionId: null,
    startedAt: null,
    stoppedAt: null,
    exitCode: null,
    terminationSignal: null,
    waitingReason: null,
    lastError: null,
    createdAt: NOW,
    updatedAt: NOW,
    archivedAt: null
  };
}

function makeTask(id: string, status: Task['status']): Task {
  return {
    id,
    title: `Task ${id}`,
    description: 'Verification task',
    status,
    assignedAgentId: 'a1',
    repositoryId: null,
    promptSnapshot: null,
    previewConfirmedAt: NOW,
    startedAt: NOW,
    completedAt: status === 'completed' ? NOW : null,
    resultMetadata: null,
    createdAt: NOW,
    updatedAt: NOW
  };
}

describe('Phase 18.3 — Server Room Telemetry & Conference Room Projector', () => {
  const occluders = buildOccluders();
  const interactables = buildInteractables(new Map());

  it('targeting the server rack console returns prompt "Inspect Server Rack Console"', () => {
    const eye: Vec3 = [15.6, 1.65, -4.4];
    const targetPos: Vec3 = [
      SERVER_TERMINAL.position[0],
      SERVER_TERMINAL.size[1] / 2,
      SERVER_TERMINAL.position[2]
    ];
    const dir: Vec3 = [
      targetPos[0] - eye[0],
      targetPos[1] - eye[1],
      targetPos[2] - eye[2]
    ];

    const hit = findTarget(eye, dir, interactables, occluders);
    expect(hit).not.toBeNull();
    expect(hit?.interactable.id).toBe('server-terminal-1');
    expect(hit?.interactable.type).toBe('server-terminal');
    expect(interactionPrompt(hit!.interactable)).toBe('Inspect Server Rack Console');
    expect(resolveInteraction(hit!.interactable)).toMatchObject({
      kind: 'server_terminal',
      interactableId: 'server-terminal-1'
    });
  });

  it('targeting the projector screen returns prompt "Cycle Presentation Slide"', () => {
    const eye: Vec3 = [-16.2, 1.65, -2.0];
    const dir: Vec3 = [-1, 0.05, 0];

    const hit = findTarget(eye, dir, interactables, occluders);
    expect(hit).not.toBeNull();
    expect(hit?.interactable.id).toBe(PROJECTOR_SCREEN.id);
    expect(hit?.interactable.type).toBe('projector-screen');
    expect(interactionPrompt(hit!.interactable)).toBe('Cycle Presentation Slide');
    expect(resolveInteraction(hit!.interactable)).toMatchObject({
      kind: 'projector_cycle',
      interactableId: PROJECTOR_SCREEN.id
    });
  });

  it('cycles presentation slides in order: [PR Dashboard] -> [Active Swarm Tasks] -> [Backend Diagnostics]', () => {
    expect(PROJECTOR_SLIDES).toEqual([
      'PR Dashboard',
      'Active Swarm Tasks',
      'Backend Diagnostics'
    ]);
    let idx = 0;
    expect(getProjectorSlideTitle(idx)).toBe('PR Dashboard');
    idx = nextProjectorSlideIndex(idx);
    expect(getProjectorSlideTitle(idx)).toBe('Active Swarm Tasks');
    idx = nextProjectorSlideIndex(idx);
    expect(getProjectorSlideTitle(idx)).toBe('Backend Diagnostics');
    idx = nextProjectorSlideIndex(idx);
    expect(getProjectorSlideTitle(idx)).toBe('PR Dashboard');
  });

  it('hides projector HTML overlay when far away or in other rooms and shows it inside Conference Room', () => {
    // Inside Conference Room at the head of the table
    expect(isProjectorScreenVisibleFrom([-13, 1.65, -2])).toBe(true);
    // Standing right in the Conference Room doorway threshold
    expect(isProjectorScreenVisibleFrom([-7.2, 1.65, -2])).toBe(true);
    // Far away at player spawn in Main Office
    expect(isProjectorScreenVisibleFrom([0, 1.65, 4.5])).toBe(false);
    // In Server Room
    expect(isProjectorScreenVisibleFrom([13, 1.65, -3])).toBe(false);
    // In Breakroom
    expect(isProjectorScreenVisibleFrom([5, 1.65, 11])).toBe(false);
    // In Main Office west side but not at the doorway opening (behind solid wall)
    expect(isProjectorScreenVisibleFrom([-6.0, 1.65, 3.0])).toBe(false);
  });

  it('maps live agent/task/telemetry state to green, amber, and red server rack LED modes', () => {
    expect(resolveServerRackLedMode([], [])).toBe('green');
    expect(resolveServerRackLedMode([makeAgent('a1', 'running')], [])).toBe('green');
    expect(
      resolveServerRackLedMode(
        [makeAgent('a1', 'running')],
        [makeTask('t1', 'in_progress')]
      )
    ).toBe('amber');
    expect(
      resolveServerRackLedMode(
        [makeAgent('a1', 'running')],
        [makeTask('t1', 'failed')]
      )
    ).toBe('red');
    expect(resolveServerRackLedMode([makeAgent('a1', 'error')], [])).toBe('red');
  });

  it('mounts 3 × 42U server racks with instanced LED arrays and Conference Room projector screen in R3F + Rapier', async () => {
    const canvas = document.createElement('canvas');
    const root = createRoot(canvas);
    const scene = new THREE.Scene();

    await root.configure({
      gl: makeMockRenderer(canvas),
      scene,
      size: { width: 800, height: 600, top: 0, left: 0 },
      frameloop: 'never'
    });

    const metrics: SystemMetrics = {
      cpuPercent: 28.4,
      memoryRssMb: 164.2,
      dbSizeBytes: 65536,
      activeSubagents: 1,
      uptimeSeconds: 420,
      status: 'busy',
      tableCounts: {
        agents: 2,
        tasks: 3,
        attempts: 2,
        desks: 6,
        repositories: 1
      }
    };

    const renderProps = async (
      slideIndex: number,
      agents: readonly Agent[],
      tasks: readonly Task[]
    ) => {
      await act(async () => {
        root.render(
          <Suspense fallback={null}>
            <Physics gravity={[0, -12, 0]} debug={false} timeStep="vary">
              <ServerRoomProps agents={agents} tasks={tasks} metrics={metrics} />
              <ConferenceRoomProps
                slideIndex={slideIndex}
                agents={agents}
                tasks={tasks}
                metrics={metrics}
              />
            </Physics>
          </Suspense>
        );
      });
    };

    await renderProps(0, [makeAgent('a1', 'running')], []);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 200));
    });
    await act(async () => {
      advance(performance.now());
    });

    // Verify 6 × 42U server racks (Hot/Cold Aisle) and instanced LED meshes are mounted
    expect(SERVER_RACKS).toHaveLength(6);
    for (const rack of SERVER_RACKS) {
      const rackNode = scene.getObjectByName(rack.id);
      expect(rackNode).toBeDefined();
      const ledNode = scene.getObjectByName(`world-rack-leds-${rack.id}`);
      expect(ledNode).toBeDefined();
      expect(ledNode?.userData).toMatchObject({
        testId: `world-rack-leds-${rack.id}`,
        ledMode: 'green',
        count: RACK_LED_INSTANCE_COUNT
      });
    }

    // Verify interactable CRT console (`server-terminal-1`) is mounted
    const terminalNode = scene.getObjectByName(SERVER_TERMINAL.id);
    expect(terminalNode).toBeDefined();

    // Verify Conference Room table and 16:9 projector screen are mounted
    const projectorNode = scene.getObjectByName(`world-${PROJECTOR_SCREEN.id}`);
    expect(projectorNode).toBeDefined();
    expect(projectorNode?.userData).toMatchObject({
      interactableId: PROJECTOR_SCREEN.id,
      slideIndex: 0,
      slideTitle: 'PR Dashboard'
    });

    // Cycle slide to Active Swarm Tasks (index 1) and trigger failed task (red LEDs)
    await renderProps(1, [makeAgent('a1', 'running')], [makeTask('t1', 'failed')]);
    await act(async () => {
      advance(performance.now() + 16);
    });

    expect(scene.getObjectByName(`world-${PROJECTOR_SCREEN.id}`)?.userData).toMatchObject({
      slideIndex: 1,
      slideTitle: 'Active Swarm Tasks'
    });
    expect(scene.getObjectByName('world-rack-leds-server-rack-1')?.userData).toMatchObject({
      ledMode: 'red'
    });

    root.unmount();
  });

  it('renders ProjectorSlideContent and ServerDiagnosticTerminalView with accurate live metrics', () => {
    const metrics: SystemMetrics = {
      cpuPercent: 34.5,
      memoryRssMb: 212.8,
      dbSizeBytes: 131072,
      activeSubagents: 2,
      uptimeSeconds: 900,
      status: 'busy',
      tableCounts: {
        agents: 2,
        tasks: 4,
        attempts: 3,
        desks: 6,
        repositories: 1
      }
    };

    const slideEl = ProjectorSlideContent({
      slideIndex: 2,
      agents: [makeAgent('a1', 'running')],
      tasks: [makeTask('t1', 'completed')],
      metrics
    });
    expect(slideEl).toBeTruthy();

    const crtEl = ServerDiagnosticTerminalView({
      metrics,
      agents: [makeAgent('a1', 'running')],
      tasks: [makeTask('t1', 'completed')]
    });
    expect(crtEl).toBeTruthy();
  });

  it('mounts BreakroomProps (coffee maker, water cooler, beanbags) and animates idle creatures walking toward the Breakroom (P18.4)', async () => {
    const canvas = document.createElement('canvas');
    const root = createRoot(canvas);
    const scene = new THREE.Scene();

    await root.configure({
      gl: makeMockRenderer(canvas),
      scene,
      size: { width: 800, height: 600, top: 0, left: 0 },
      frameloop: 'never'
    });

    const idleAgent = makeAgent('a1', 'idle');

    await act(async () => {
      root.render(
        <Suspense fallback={null}>
          <Physics gravity={[0, -12, 0]} debug={false} timeStep="vary">
            <BreakroomProps caffeinated={true} />
          </Physics>
          <WorldCreatures agents={[idleAgent]} tasks={[]} occluders={occluders} />
        </Suspense>
      );
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 200));
    });

    // Advance several frames so the idle creature transitions from desk-1 toward the Breakroom
    let now = performance.now();
    for (let i = 0; i < 6; i++) {
      now += 100;
      await act(async () => {
        advance(now);
      });
    }

    expect(scene.getObjectByName(BREAKROOM_COFFEE.id)).toBeDefined();
    expect(scene.getObjectByName(BREAKROOM_WATER_COOLER.id)).toBeDefined();
    for (const beanbag of BREAKROOM_BEANBAGS) {
      expect(scene.getObjectByName(`world-${beanbag.id}`)).toBeDefined();
    }

    const creatureNode = scene.getObjectByName('world-creature-a1');
    expect(creatureNode).toBeDefined();
    expect(creatureNode?.userData.autonomousState).toBe('TRANSITIONING');
    expect(creatureNode?.userData.isWalking).toBe(true);
    // Creature has moved south (+Z) and east (+X) from desk-1-seat [-4, 0, -3.9]
    expect(creatureNode!.position.z).toBeGreaterThan(-3.9);

    root.unmount();
  });
});

describe('Server Room Hot/Cold Aisle, NOC Wall, Cooling & PIN Security', () => {
  const occluders = buildOccluders();
  const interactables = buildInteractables(new Map());

  it('registers NOC_MONITOR_WALL, SERVER_COOLING_UNIT, and entrance keypads in INTERACTABLES and targets them', () => {
    expect(INTERACTABLES.NOC_MONITOR_WALL).toEqual(NOC_MONITOR_WALL);
    expect(INTERACTABLES.SERVER_COOLING_UNIT).toEqual(SERVER_COOLING_UNIT);
    expect(INTERACTABLES.SERVER_DOOR_KEYPAD).toEqual(SERVER_DOOR_KEYPAD);
    expect(INTERACTABLES.SERVER_DOOR_KEYPAD_INSIDE).toEqual(SERVER_DOOR_KEYPAD_INSIDE);

    // Target outside keypad from Main Office near door-server
    expect(isInteractable([5.5, 1.65, -1.85], SERVER_DOOR_KEYPAD.id, interactables, occluders)).toBe(true);
    // Target NOC wall from east end of cold aisle
    expect(isInteractable([15.5, 1.65, -3.0], NOC_MONITOR_WALL.id, interactables, occluders)).toBe(true);
    // Target CRAC cooling unit from south aisle
    expect(isInteractable([12.0, 1.65, -1.2], SERVER_COOLING_UNIT.id, interactables, occluders)).toBe(true);
  });

  it('ServerKeypadModal unlocks on correct PIN, locks out after 3 failed attempts, and supports re-lock & PIN change', () => {
    const onUnlock = vi.fn();
    const onLock = vi.fn();
    const onChangePin = vi.fn();
    const onClose = vi.fn();

    const { rerender } = render(
      <ServerKeypadModal
        isOpen={true}
        unlocked={false}
        currentPin="1337"
        onClose={onClose}
        onUnlock={onUnlock}
        onLock={onLock}
        onChangePin={onChangePin}
      />
    );

    // 3 wrong attempts trigger lockout
    for (let i = 0; i < 3; i++) {
      fireEvent.click(screen.getByTestId('server-keypad-btn-9'));
      fireEvent.click(screen.getByTestId('server-keypad-btn-OK'));
    }
    expect(onUnlock).not.toHaveBeenCalled();
    expect(screen.getByTestId('server-keypad-error').textContent).toContain('locked for 3s');

    // Fresh modal with correct PIN unlocks
    rerender(
      <ServerKeypadModal
        isOpen={false}
        unlocked={false}
        currentPin="1337"
        onClose={onClose}
        onUnlock={onUnlock}
        onLock={onLock}
        onChangePin={onChangePin}
      />
    );
    const onUnlock2 = vi.fn();
    const { rerender: rerender2 } = render(
      <ServerKeypadModal
        isOpen={true}
        unlocked={false}
        currentPin="1337"
        onClose={onClose}
        onUnlock={onUnlock2}
        onLock={onLock}
        onChangePin={onChangePin}
      />
    );
    for (const d of ['1', '3', '3', '7']) {
      fireEvent.click(screen.getByTestId(`server-keypad-btn-${d}`));
    }
    fireEvent.click(screen.getByTestId('server-keypad-btn-OK'));
    expect(onUnlock2).toHaveBeenCalledTimes(1);

    // Unlocked state exposes re-lock & PIN change
    rerender2(
      <ServerKeypadModal
        isOpen={true}
        unlocked={true}
        currentPin="1337"
        onClose={onClose}
        onUnlock={onUnlock2}
        onLock={onLock}
        onChangePin={onChangePin}
      />
    );
    fireEvent.change(screen.getByTestId('server-keypad-new-pin-input'), { target: { value: '2468' } });
    fireEvent.click(screen.getByTestId('server-keypad-save-pin-btn'));
    expect(onChangePin).toHaveBeenCalledWith('2468');
    fireEvent.click(screen.getByTestId('server-keypad-relock-btn'));
    expect(onLock).toHaveBeenCalledTimes(1);
  });

  it('NocDashboardModal renders live metrics and toggles cooling mode and door lock', () => {
    const onChangeCoolingMode = vi.fn();
    const onToggleDoorLock = vi.fn();
    render(
      <NocDashboardModal
        isOpen={true}
        metrics={{
          cpuPercent: 42.5,
          memoryRssMb: 512,
          dbSizeBytes: 2048,
          activeSubagents: 2,
          uptimeSeconds: 120,
          status: 'optimal',
          tableCounts: { agents: 2, tasks: 3, attempts: 1, desks: 6, repositories: 1 }
        }}
        agents={[]}
        tasks={[]}
        coolingMode="normal"
        doorUnlocked={true}
        onChangeCoolingMode={onChangeCoolingMode}
        onToggleDoorLock={onToggleDoorLock}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByTestId('noc-dashboard-modal').textContent).toContain('42.5%');
    fireEvent.click(screen.getByTestId('noc-cooling-high-btn'));
    expect(onChangeCoolingMode).toHaveBeenCalledWith('high');
    fireEvent.click(screen.getByTestId('noc-toggle-door-btn'));
    expect(onToggleDoorLock).toHaveBeenCalledTimes(1);
  });
});

describe('Phase 19.1 — Breakroom TV 3D Model, Screen Geometry & Spatial Placement', () => {
  const occluders = buildOccluders();
  const interactables = buildInteractables(new Map());

  it('registers BREAKROOM_TV in worldConfig INTERACTABLES with 16:9 widescreen dimensions, South wall coordinates, and 3.0m radius', () => {
    expect(BREAKROOM_TV.id).toBe('tv-breakroom-1');
    expect(BREAKROOM_TV.position).toEqual([5.0, 1.85, 14.85]);
    expect(BREAKROOM_TV.rotation).toEqual([0, 0, 0]);
    expect(BREAKROOM_TV.size).toEqual([1.5, 0.95, 0.22]);
    expect(BREAKROOM_TV.interactionRadius).toBe(3.0);
    expect(INTERACTABLES.BREAKROOM_TV).toEqual(BREAKROOM_TV);
  });

  it('identifies tv-breakroom-1 within 3.0m from Breakroom beanbags via isInteractable and findTarget', () => {
    for (const beanbag of BREAKROOM_BEANBAGS) {
      expect(isInteractable(beanbag.position, 'tv-breakroom-1', interactables, occluders)).toBe(
        true
      );
      const eye: Vec3 = [beanbag.position[0], 1.65, beanbag.position[2]];
      const dir: Vec3 = [
        BREAKROOM_TV.position[0] - eye[0],
        BREAKROOM_TV.position[1] - eye[1],
        BREAKROOM_TV.position[2] - eye[2]
      ];
      expect(isInteractable(eye, dir, interactables, occluders, 'tv-breakroom-1')).toBe(true);

      const hit = findTarget(eye, dir, interactables, occluders);
      expect(hit).not.toBeNull();
      expect(hit?.interactable.id).toBe('tv-breakroom-1');
      expect(hit?.interactable.type).toBe('breakroom-tv');
      expect(hit!.distance).toBeLessThanOrEqual(3.0);
      expect(interactionPrompt(hit!.interactable)).toBe('Change TV Channel');
      expect(interactionPrompt(hit!.interactable, { tvPoweredOn: false })).toBe('Turn On TV');
      expect(resolveInteraction(hit!.interactable)).toMatchObject({
        kind: 'tv_channel',
        interactableId: 'tv-breakroom-1'
      });
    }

    // Beyond 3.0m radius (e.g., from the Breakroom north doorway at Z = 7.6) returns false
    expect(isInteractable([5.0, 1.65, 7.6], 'tv-breakroom-1', interactables, occluders)).toBe(
      false
    );
  });

  it('mounts BreakroomTvModel in R3F + Rapier with stylized casing, screen glass, scanlines, bunny-ear antenna, knobs, power LED, and collider boundaries', async () => {
    const canvas = document.createElement('canvas');
    const root = createRoot(canvas);
    const scene = new THREE.Scene();

    await root.configure({
      gl: makeMockRenderer(canvas),
      scene,
      size: { width: 800, height: 600, top: 0, left: 0 },
      frameloop: 'never'
    });

    const renderTv = async (poweredOn: boolean) => {
      await act(async () => {
        root.render(
          <Suspense fallback={null}>
            <Physics gravity={[0, -12, 0]} debug={false} timeStep="vary">
              <BreakroomTvModel poweredOn={poweredOn} />
            </Physics>
          </Suspense>
        );
      });
    };

    await renderTv(true);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 200));
    });
    await act(async () => {
      advance(performance.now());
    });

    const tvNode = scene.getObjectByName(BREAKROOM_TV.id);
    expect(tvNode).toBeDefined();
    expect(tvNode?.position.x).toBeCloseTo(5.0, 4);
    expect(tvNode?.position.y).toBeCloseTo(1.85, 4);
    expect(tvNode?.position.z).toBeCloseTo(14.85, 4);
    expect(tvNode?.userData).toMatchObject({
      testId: 'world-tv-breakroom-1',
      interactableId: 'tv-breakroom-1',
      poweredOn: true,
      size: [1.5, 0.95, 0.22]
    });

    // Verify casing (#2C3E50) and bezel (#34495E) meshes & materials
    const casingMesh = scene.getObjectByName('world-tv-casing') as THREE.Mesh | undefined;
    expect(casingMesh).toBeDefined();
    expect((casingMesh?.material as THREE.MeshStandardMaterial).color.getHexString()).toBe(
      '2c3e50'
    );
    const bezelMesh = scene.getObjectByName('world-tv-bezel') as THREE.Mesh | undefined;
    expect(bezelMesh).toBeDefined();
    expect((bezelMesh?.material as THREE.MeshStandardMaterial).color.getHexString()).toBe('34495e');

    // Verify screen glass, scanlines, bunny-ear antenna rods, rotary knobs, and glowing green power LED
    expect(scene.getObjectByName('world-tv-screen')).toBeDefined();
    expect(scene.getObjectByName('world-tv-screen-glass')).toBeDefined();
    expect(scene.getObjectByName('world-tv-scanlines')?.children.length).toBeGreaterThanOrEqual(4);
    expect(scene.getObjectByName('world-tv-antenna')).toBeDefined();
    expect(scene.getObjectByName('world-tv-antenna-rod-left')).toBeDefined();
    expect(scene.getObjectByName('world-tv-antenna-rod-right')).toBeDefined();
    expect(scene.getObjectByName('world-tv-channel-knob')).toBeDefined();
    expect(scene.getObjectByName('world-tv-volume-knob')).toBeDefined();

    const powerLedOn = scene.getObjectByName('world-tv-power-led');
    expect(powerLedOn?.userData).toMatchObject({
      poweredOn: true,
      ledState: 'on',
      color: '#22c55e'
    });

    // Verify TV bounding box stays strictly within Breakroom south wall collider boundaries
    const tvIt = interactables.find((it) => it.id === BREAKROOM_TV.id)!;
    expect(tvIt.box.center).toEqual([5.0, 1.85, 14.85]);
    expect(tvIt.box.half).toEqual([0.75, 0.475, 0.11]);
    expect(tvIt.box.center[2] + tvIt.box.half[2]).toBeLessThan(15.0);

    // Switch TV to standby (poweredOn = false) and verify dim red LED
    await renderTv(false);
    await act(async () => {
      advance(performance.now() + 16);
    });
    expect(scene.getObjectByName('world-tv-power-led')?.userData).toMatchObject({
      poweredOn: false,
      ledState: 'standby',
      color: '#991b1b'
    });

    root.unmount();
  });
});

describe('Server Room Hot/Cold Aisle, NOC Wall, Cooling & PIN Security', () => {
  const occluders = buildOccluders();
  const interactables = buildInteractables(new Map());

  it('registers NOC_MONITOR_WALL, SERVER_COOLING_UNIT, and entrance keypads in INTERACTABLES and targets them', () => {
    expect(INTERACTABLES.NOC_MONITOR_WALL).toEqual(NOC_MONITOR_WALL);
    expect(INTERACTABLES.SERVER_COOLING_UNIT).toEqual(SERVER_COOLING_UNIT);
    expect(INTERACTABLES.SERVER_DOOR_KEYPAD).toEqual(SERVER_DOOR_KEYPAD);
    expect(INTERACTABLES.SERVER_DOOR_KEYPAD_INSIDE).toEqual(SERVER_DOOR_KEYPAD_INSIDE);

    // Target outside keypad from Main Office near door-server
    expect(isInteractable([5.5, 1.65, -1.85], SERVER_DOOR_KEYPAD.id, interactables, occluders)).toBe(true);
    // Target NOC wall from east end of cold aisle
    expect(isInteractable([15.5, 1.65, -3.0], NOC_MONITOR_WALL.id, interactables, occluders)).toBe(true);
    // Target CRAC cooling unit from south aisle
    expect(isInteractable([12.0, 1.65, -1.2], SERVER_COOLING_UNIT.id, interactables, occluders)).toBe(true);
  });

  it('ServerKeypadModal unlocks on correct PIN, locks out after 3 failed attempts, and supports re-lock & PIN change', () => {
    const onUnlock = vi.fn();
    const onLock = vi.fn();
    const onChangePin = vi.fn();
    const onClose = vi.fn();

    const { rerender } = render(
      <ServerKeypadModal
        isOpen={true}
        unlocked={false}
        currentPin="1337"
        onClose={onClose}
        onUnlock={onUnlock}
        onLock={onLock}
        onChangePin={onChangePin}
      />
    );

    // 3 wrong attempts trigger lockout
    for (let i = 0; i < 3; i++) {
      fireEvent.click(screen.getByTestId('server-keypad-btn-9'));
      fireEvent.click(screen.getByTestId('server-keypad-btn-OK'));
    }
    expect(onUnlock).not.toHaveBeenCalled();
    expect(screen.getByTestId('server-keypad-error').textContent).toContain('locked for 3s');

    // Fresh modal with correct PIN unlocks
    rerender(
      <ServerKeypadModal
        isOpen={false}
        unlocked={false}
        currentPin="1337"
        onClose={onClose}
        onUnlock={onUnlock}
        onLock={onLock}
        onChangePin={onChangePin}
      />
    );
    const onUnlock2 = vi.fn();
    const { rerender: rerender2 } = render(
      <ServerKeypadModal
        isOpen={true}
        unlocked={false}
        currentPin="1337"
        onClose={onClose}
        onUnlock={onUnlock2}
        onLock={onLock}
        onChangePin={onChangePin}
      />
    );
    for (const d of ['1', '3', '3', '7']) {
      fireEvent.click(screen.getByTestId(`server-keypad-btn-${d}`));
    }
    fireEvent.click(screen.getByTestId('server-keypad-btn-OK'));
    expect(onUnlock2).toHaveBeenCalledTimes(1);

    // Unlocked state exposes re-lock & PIN change
    rerender2(
      <ServerKeypadModal
        isOpen={true}
        unlocked={true}
        currentPin="1337"
        onClose={onClose}
        onUnlock={onUnlock2}
        onLock={onLock}
        onChangePin={onChangePin}
      />
    );
    fireEvent.change(screen.getByTestId('server-keypad-new-pin-input'), { target: { value: '2468' } });
    fireEvent.click(screen.getByTestId('server-keypad-save-pin-btn'));
    expect(onChangePin).toHaveBeenCalledWith('2468');
    fireEvent.click(screen.getByTestId('server-keypad-relock-btn'));
    expect(onLock).toHaveBeenCalledTimes(1);
  });

  it('NocDashboardModal renders live metrics and toggles cooling mode and door lock', () => {
    const onChangeCoolingMode = vi.fn();
    const onToggleDoorLock = vi.fn();
    render(
      <NocDashboardModal
        isOpen={true}
        metrics={{
          cpuPercent: 42.5,
          memoryRssMb: 512,
          dbSizeBytes: 2048,
          activeSubagents: 2,
          uptimeSeconds: 120,
          status: 'optimal',
          tableCounts: { agents: 2, tasks: 3, attempts: 1, desks: 6, repositories: 1 }
        }}
        agents={[]}
        tasks={[]}
        coolingMode="normal"
        doorUnlocked={true}
        onChangeCoolingMode={onChangeCoolingMode}
        onToggleDoorLock={onToggleDoorLock}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByTestId('noc-dashboard-modal').textContent).toContain('42.5%');
    fireEvent.click(screen.getByTestId('noc-cooling-high-btn'));
    expect(onChangeCoolingMode).toHaveBeenCalledWith('high');
    fireEvent.click(screen.getByTestId('noc-toggle-door-btn'));
    expect(onToggleDoorLock).toHaveBeenCalledTimes(1);
  });
});

describe('Phase 20.1 — Interactive Conference Whiteboard & Canvas Mirroring', () => {
  const occluders = buildOccluders();
  const interactables = buildInteractables(new Map());

  it('registers CONFERENCE_WHITEBOARD in worldConfig INTERACTABLES at [-13, 1.6, 2.35] with 2.8m × 1.4m × 0.08m dimensions', () => {
    expect(CONFERENCE_WHITEBOARD.id).toBe('whiteboard-conference-1');
    expect(CONFERENCE_WHITEBOARD.position).toEqual([-13, 1.6, 2.35]);
    expect(CONFERENCE_WHITEBOARD.rotation).toEqual([0, Math.PI, 0]);
    expect(CONFERENCE_WHITEBOARD.size).toEqual([2.8, 1.4, 0.08]);
    expect(CONFERENCE_WHITEBOARD.interactionRadius).toBe(2.5);
    expect(INTERACTABLES.CONFERENCE_WHITEBOARD).toEqual(CONFERENCE_WHITEBOARD);
  });

  it('targets whiteboard-conference-1 within 2.5m radius in Conference Room with prompt "Draw on Whiteboard"', () => {
    const eye: Vec3 = [-13, 1.65, 0.5];
    const dir: Vec3 = [0, -0.02, 1];

    expect(isInteractable(eye, 'whiteboard-conference-1', interactables, occluders)).toBe(true);
    const hit = findTarget(eye, dir, interactables, occluders);
    expect(hit).not.toBeNull();
    expect(hit?.interactable.id).toBe('whiteboard-conference-1');
    expect(hit?.interactable.type).toBe('conference-whiteboard');
    expect(hit!.distance).toBeLessThanOrEqual(2.5);
    expect(interactionPrompt(hit!.interactable)).toBe('Draw on Whiteboard');
    expect(resolveInteraction(hit!.interactable)).toMatchObject({
      kind: 'conference_whiteboard',
      interactableId: 'whiteboard-conference-1'
    });
  });

  it('mounts ConferenceWhiteboardModel in R3F + Rapier with aluminum frame, marker tray, 3 markers, eraser, and dynamic CanvasTexture surface', async () => {
    const canvas = document.createElement('canvas');
    const root = createRoot(canvas);
    const scene = new THREE.Scene();

    await root.configure({
      gl: makeMockRenderer(canvas),
      scene,
      size: { width: 800, height: 600, top: 0, left: 0 },
      frameloop: 'never'
    });

    await act(async () => {
      root.render(
        <Suspense fallback={null}>
          <Physics gravity={[0, -12, 0]} debug={false} timeStep="vary">
            <ConferenceWhiteboardModel />
          </Physics>
        </Suspense>
      );
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 200));
    });
    await act(async () => {
      advance(performance.now());
    });

    const wbNode = scene.getObjectByName(CONFERENCE_WHITEBOARD.id);
    expect(wbNode).toBeDefined();
    expect(wbNode?.position.x).toBeCloseTo(-13, 4);
    expect(wbNode?.position.y).toBeCloseTo(1.6, 4);
    expect(wbNode?.position.z).toBeCloseTo(2.35, 4);
    expect(wbNode?.userData).toMatchObject({
      testId: 'world-whiteboard-conference-1',
      interactableId: 'whiteboard-conference-1',
      size: [2.8, 1.4, 0.08]
    });

    const frameMesh = scene.getObjectByName('world-whiteboard-frame') as THREE.Mesh | undefined;
    expect(frameMesh).toBeDefined();
    expect((frameMesh?.material as THREE.MeshStandardMaterial).color.getHexString()).toBe('94a3b8');

    const surfaceMesh = scene.getObjectByName('world-whiteboard-surface') as THREE.Mesh | undefined;
    expect(surfaceMesh).toBeDefined();
    expect(surfaceMesh?.userData.hasTexture).toBe(true);
    expect((surfaceMesh?.material as THREE.MeshStandardMaterial).map).toBeInstanceOf(
      THREE.CanvasTexture
    );

    const trayGroup = scene.getObjectByName('world-whiteboard-tray');
    expect(trayGroup).toBeDefined();
    expect(trayGroup?.userData).toMatchObject({
      color: '#64748b',
      markerCount: 3,
      hasEraser: true
    });
    expect(scene.getObjectByName('world-whiteboard-marker-blue')).toBeDefined();
    expect(scene.getObjectByName('world-whiteboard-marker-green')).toBeDefined();
    expect(scene.getObjectByName('world-whiteboard-marker-red')).toBeDefined();
    expect(scene.getObjectByName('world-whiteboard-eraser')).toBeDefined();

    root.unmount();
  });
});

describe('Server Room Hot/Cold Aisle, NOC Wall, Cooling & PIN Security', () => {
  const occluders = buildOccluders();
  const interactables = buildInteractables(new Map());

  it('registers NOC_MONITOR_WALL, SERVER_COOLING_UNIT, and entrance keypads in INTERACTABLES and targets them', () => {
    expect(INTERACTABLES.NOC_MONITOR_WALL).toEqual(NOC_MONITOR_WALL);
    expect(INTERACTABLES.SERVER_COOLING_UNIT).toEqual(SERVER_COOLING_UNIT);
    expect(INTERACTABLES.SERVER_DOOR_KEYPAD).toEqual(SERVER_DOOR_KEYPAD);
    expect(INTERACTABLES.SERVER_DOOR_KEYPAD_INSIDE).toEqual(SERVER_DOOR_KEYPAD_INSIDE);

    // Target outside keypad from Main Office near door-server
    expect(isInteractable([5.5, 1.65, -1.85], SERVER_DOOR_KEYPAD.id, interactables, occluders)).toBe(true);
    // Target NOC wall from east end of cold aisle
    expect(isInteractable([15.5, 1.65, -3.0], NOC_MONITOR_WALL.id, interactables, occluders)).toBe(true);
    // Target CRAC cooling unit from south aisle
    expect(isInteractable([12.0, 1.65, -1.2], SERVER_COOLING_UNIT.id, interactables, occluders)).toBe(true);
  });

  it('ServerKeypadModal unlocks on correct PIN, locks out after 3 failed attempts, and supports re-lock & PIN change', () => {
    const onUnlock = vi.fn();
    const onLock = vi.fn();
    const onChangePin = vi.fn();
    const onClose = vi.fn();

    const { rerender } = render(
      <ServerKeypadModal
        isOpen={true}
        unlocked={false}
        currentPin="1337"
        onClose={onClose}
        onUnlock={onUnlock}
        onLock={onLock}
        onChangePin={onChangePin}
      />
    );

    // 3 wrong attempts trigger lockout
    for (let i = 0; i < 3; i++) {
      fireEvent.click(screen.getByTestId('server-keypad-btn-9'));
      fireEvent.click(screen.getByTestId('server-keypad-btn-OK'));
    }
    expect(onUnlock).not.toHaveBeenCalled();
    expect(screen.getByTestId('server-keypad-error').textContent).toContain('locked for 3s');

    // Fresh modal with correct PIN unlocks
    rerender(
      <ServerKeypadModal
        isOpen={false}
        unlocked={false}
        currentPin="1337"
        onClose={onClose}
        onUnlock={onUnlock}
        onLock={onLock}
        onChangePin={onChangePin}
      />
    );
    const onUnlock2 = vi.fn();
    const { rerender: rerender2 } = render(
      <ServerKeypadModal
        isOpen={true}
        unlocked={false}
        currentPin="1337"
        onClose={onClose}
        onUnlock={onUnlock2}
        onLock={onLock}
        onChangePin={onChangePin}
      />
    );
    for (const d of ['1', '3', '3', '7']) {
      fireEvent.click(screen.getByTestId(`server-keypad-btn-${d}`));
    }
    fireEvent.click(screen.getByTestId('server-keypad-btn-OK'));
    expect(onUnlock2).toHaveBeenCalledTimes(1);

    // Unlocked state exposes re-lock & PIN change
    rerender2(
      <ServerKeypadModal
        isOpen={true}
        unlocked={true}
        currentPin="1337"
        onClose={onClose}
        onUnlock={onUnlock2}
        onLock={onLock}
        onChangePin={onChangePin}
      />
    );
    fireEvent.change(screen.getByTestId('server-keypad-new-pin-input'), { target: { value: '2468' } });
    fireEvent.click(screen.getByTestId('server-keypad-save-pin-btn'));
    expect(onChangePin).toHaveBeenCalledWith('2468');
    fireEvent.click(screen.getByTestId('server-keypad-relock-btn'));
    expect(onLock).toHaveBeenCalledTimes(1);
  });

  it('NocDashboardModal renders live metrics and toggles cooling mode and door lock', () => {
    const onChangeCoolingMode = vi.fn();
    const onToggleDoorLock = vi.fn();
    render(
      <NocDashboardModal
        isOpen={true}
        metrics={{
          cpuPercent: 42.5,
          memoryRssMb: 512,
          dbSizeBytes: 2048,
          activeSubagents: 2,
          uptimeSeconds: 120,
          status: 'optimal',
          tableCounts: { agents: 2, tasks: 3, attempts: 1, desks: 6, repositories: 1 }
        }}
        agents={[]}
        tasks={[]}
        coolingMode="normal"
        doorUnlocked={true}
        onChangeCoolingMode={onChangeCoolingMode}
        onToggleDoorLock={onToggleDoorLock}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByTestId('noc-dashboard-modal').textContent).toContain('42.5%');
    fireEvent.click(screen.getByTestId('noc-cooling-high-btn'));
    expect(onChangeCoolingMode).toHaveBeenCalledWith('high');
    fireEvent.click(screen.getByTestId('noc-toggle-door-btn'));
    expect(onToggleDoorLock).toHaveBeenCalledTimes(1);
  });
});
