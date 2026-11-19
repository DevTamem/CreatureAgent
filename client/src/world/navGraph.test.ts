import { describe, expect, it } from 'vitest';
import type { Agent, Task } from '@creature/shared';
import { SoundEngine, SOUND_RECIPES } from '../audio/soundEngine.js';
import {
  buildInteractables,
  buildOccluders,
  findTarget,
  interactionPrompt,
  resolveInteraction
} from './interaction.js';
import {
  BREAKROOM_SPEECH_BUBBLE,
  CREATURE_WALK_SPEED,
  NAV_GRAPH,
  NAV_NODES,
  PlayerBuffStore,
  computeCreatureWalkWobble,
  createInitialCreatureNavState,
  distanceVec3,
  findNodePath,
  findPath,
  isSegmentWallAndFurnitureFree,
  resolveCreatureAutonomousGoal,
  stepCreatureNavState,
  triggerCoffeeMachineInteraction
} from './navGraph.js';
import {
  BREAKROOM_COFFEE,
  CAFFEINATED_BUFF_DURATION_MS,
  CAFFEINATED_SPEED_MULTIPLIER,
  PLAYER,
  type Vec3
} from './worldConfig.js';

const NOW = '2026-11-18T12:00:00.000Z';

function makeAgent(id: string, deskId: string, status: Agent['status']): Agent {
  return {
    id,
    name: `Agent ${id}`,
    role: 'Coder',
    speciesId: 'species-fox',
    appearanceId: 'default',
    deskId,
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
    exitCode: status === 'stopped' ? 0 : null,
    terminationSignal: null,
    waitingReason: null,
    lastError: null,
    createdAt: NOW,
    updatedAt: NOW,
    archivedAt: null
  };
}

function makeTask(
  id: string,
  assignedAgentId: string,
  status: Task['status'],
  title = 'Implement feature'
): Task {
  return {
    id,
    title,
    description: title,
    status,
    assignedAgentId,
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

describe('Phase 18.4 — Waypoint NavGraph & A* Pathfinder', () => {
  it('defines a 20-node pure-data waypoint graph with all required room nodes and symmetric valid edges', () => {
    expect(NAV_NODES).toHaveLength(20);
    const requiredIds = [
      'desk-1-seat',
      'desk-2-seat',
      'desk-3-seat',
      'desk-4-seat',
      'office-center-north',
      'office-center-south',
      'doorway-breakroom-in',
      'doorway-breakroom-out',
      'doorway-server-in',
      'doorway-conference-in',
      'breakroom-coffee-station',
      'breakroom-beanbag-1',
      'breakroom-beanbag-2',
      'conference-chair-1',
      'conference-chair-2',
      'conference-chair-3',
      'conference-chair-4'
    ];
    for (const id of requiredIds) {
      expect(NAV_GRAPH.has(id)).toBe(true);
    }

    // Every edge in the graph must be inside room/doorway bounds and avoid all solid furniture
    for (const node of NAV_NODES) {
      for (const neighborId of node.neighbors) {
        const neighbor = NAV_GRAPH.get(neighborId);
        expect(neighbor).toBeDefined();
        expect(
          isSegmentWallAndFurnitureFree(node.position, neighbor!.position, true)
        ).toBe(true);
      }
    }
  });

  it("findPath('desk-1-seat', 'breakroom-beanbag-1') returns a doorway route with no straight-line wall clipping", () => {
    const nodeIds = findNodePath('desk-1-seat', 'breakroom-beanbag-1');
    const path = findPath('desk-1-seat', 'breakroom-beanbag-1');

    expect(nodeIds[0]).toBe('desk-1-seat');
    expect(nodeIds[nodeIds.length - 1]).toBe('breakroom-beanbag-1');
    expect(nodeIds).toContain('doorway-breakroom-in');
    expect(nodeIds).toContain('doorway-breakroom-out');
    expect(path.length).toBeGreaterThanOrEqual(5);

    for (let i = 0; i < path.length - 1; i++) {
      expect(isSegmentWallAndFurnitureFree(path[i]!, path[i + 1]!, true)).toBe(true);
    }
  });

  it('handles identical start/end nodes gracefully without looping', () => {
    const path = findPath('desk-1-seat', 'desk-1-seat');
    expect(path).toHaveLength(1);
    expect(path[0]).toEqual(NAV_GRAPH.get('desk-1-seat')!.position);

    const unknown = findPath('non-existent-node', 'non-existent-node');
    expect(unknown).toEqual([]);
  });

  it('routes around a momentarily occluded intermediate node or falls back safely if destination is completely occluded', () => {
    // 1. Intermediate node `office-center-south` is momentarily occluded -> reroutes via east corridor (`doorway-server-in`)
    const alternateNodeIds = findNodePath('desk-1-seat', 'breakroom-beanbag-1', {
      blockedNodeIds: ['office-center-south']
    });
    expect(alternateNodeIds).not.toContain('office-center-south');
    expect(alternateNodeIds[0]).toBe('desk-1-seat');
    expect(alternateNodeIds[alternateNodeIds.length - 1]).toBe('breakroom-beanbag-1');

    // 2. Choke-point doorway `doorway-breakroom-out` is momentarily occluded -> falls back safely to start position without looping
    const fallbackPath = findPath('desk-1-seat', 'breakroom-beanbag-1', {
      blockedNodeIds: ['doorway-breakroom-out']
    });
    expect(fallbackPath).toEqual([NAV_GRAPH.get('desk-1-seat')!.position]);

    // 3. Custom segment occlusion predicate blocks direct edge -> falls back or reroutes cleanly
    const segmentBlockedPath = findPath('desk-4-seat', 'breakroom-beanbag-1', {
      isSegmentOccluded: () => true
    });
    expect(segmentBlockedPath).toEqual([NAV_GRAPH.get('desk-4-seat')!.position]);
  });

  it('finds valid corner-rounding routes from any desk to Conference Room chairs without clipping the conference table', () => {
    for (const deskNodeId of ['desk-1-seat', 'desk-2-seat', 'desk-3-seat', 'desk-4-seat']) {
      for (const chairNodeId of [
        'conference-chair-1',
        'conference-chair-2',
        'conference-chair-3',
        'conference-chair-4'
      ]) {
        const path = findPath(deskNodeId, chairNodeId);
        expect(path.length).toBeGreaterThan(2);
        for (let i = 0; i < path.length - 1; i++) {
          expect(isSegmentWallAndFurnitureFree(path[i]!, path[i + 1]!, true)).toBe(true);
        }
      }
    }
  });
});

describe('Phase 18.4 — Creature Autonomous State Machine', () => {
  it('walks an idle/completed creature from its desk through the doorway to the Breakroom at 1.8 m/s and back when assigned a new task', () => {
    const startPos = NAV_GRAPH.get('desk-1-seat')!.position;
    let nav = createInitialCreatureNavState('a1', 'desk-1', startPos, 0);
    expect(nav.state).toBe('WORKING');

    // 1. Task completes -> target goal transitions to IDLE_BREAKROOM at breakroom-beanbag-1
    const agentCompleted = makeAgent('a1', 'desk-1', 'stopped');
    const doneTask = makeTask('t1', 'a1', 'completed');
    const breakroomGoal = resolveCreatureAutonomousGoal(
      agentCompleted,
      'completed',
      'desk-1',
      [agentCompleted],
      [doneTask],
      0,
      startPos
    );
    expect(breakroomGoal).toEqual({
      targetState: 'IDLE_BREAKROOM',
      targetNodeId: 'breakroom-beanbag-1',
      breakroomPosture: 'lounge'
    });

    // Step 0.5s: creature stands up and enters TRANSITIONING at 1.8 m/s
    nav = stepCreatureNavState(nav, breakroomGoal, 0.5, startPos, 0);
    expect(nav.state).toBe('TRANSITIONING');
    expect(distanceVec3(startPos, nav.position)).toBeCloseTo(CREATURE_WALK_SPEED * 0.5, 2);
    expect(Math.abs(computeCreatureWalkWobble(nav.walkTime))).toBeLessThanOrEqual(1);

    // Step until creature arrives at breakroom-beanbag-1
    for (let i = 0; i < 60; i++) {
      nav = stepCreatureNavState(nav, breakroomGoal, 0.25, startPos, 0);
    }
    expect(nav.state).toBe('IDLE_BREAKROOM');
    expect(nav.currentNodeId).toBe('breakroom-beanbag-1');
    expect(nav.breakroomPosture).toBe('lounge');
    expect(nav.position).toEqual(NAV_GRAPH.get('breakroom-beanbag-1')!.position);
    expect(BREAKROOM_SPEECH_BUBBLE).toBe('Grabbing an espresso...');

    // 2. Assign a new task -> creature walks back through the doorway to desk-1-seat and resumes WORKING
    const newTask = makeTask('t2', 'a1', 'in_progress', 'Build NavGraph');
    const agentWorking = { ...makeAgent('a1', 'desk-1', 'running'), currentTaskId: 't2' };
    const workGoal = resolveCreatureAutonomousGoal(
      agentWorking,
      'working',
      'desk-1',
      [agentWorking],
      [newTask],
      0,
      startPos
    );
    expect(workGoal).toEqual({
      targetState: 'WORKING',
      targetNodeId: 'desk-1-seat',
      breakroomPosture: null
    });

    nav = stepCreatureNavState(nav, workGoal, 0.5, startPos, 0);
    expect(nav.state).toBe('TRANSITIONING');

    for (let i = 0; i < 60; i++) {
      nav = stepCreatureNavState(nav, workGoal, 0.25, startPos, 0);
    }
    expect(nav.state).toBe('WORKING');
    expect(nav.currentNodeId).toBe('desk-1-seat');
    expect(nav.position).toEqual(startPos);
  });

  it('routes creatures to the coffee station with holding_coffee posture or to Conference Room for multi-agent meetings', () => {
    const a2 = makeAgent('a2', 'desk-2', 'idle');
    const coffeeGoal = resolveCreatureAutonomousGoal(a2, 'idle', 'desk-2', [a2], [], 1);
    expect(coffeeGoal).toEqual({
      targetState: 'IDLE_BREAKROOM',
      targetNodeId: 'breakroom-coffee-station',
      breakroomPosture: 'holding_coffee'
    });

    // Multi-agent meeting when 2 agents work concurrently
    const m1 = { ...makeAgent('a1', 'desk-1', 'running'), currentTaskId: 'tm1' };
    const m2 = { ...makeAgent('a2', 'desk-2', 'running'), currentTaskId: 'tm2' };
    const tm1 = makeTask('tm1', 'a1', 'in_progress', 'Swarm architecture sync');
    const tm2 = makeTask('tm2', 'a2', 'in_progress', 'Swarm frontend sync');

    const meetingGoal1 = resolveCreatureAutonomousGoal(
      m1,
      'working',
      'desk-1',
      [m1, m2],
      [tm1, tm2],
      0
    );
    const meetingGoal2 = resolveCreatureAutonomousGoal(
      m2,
      'working',
      'desk-2',
      [m1, m2],
      [tm1, tm2],
      1
    );

    expect(meetingGoal1.targetState).toBe('MEETING');
    expect(meetingGoal1.targetNodeId).toBe('conference-chair-1');
    expect(meetingGoal2.targetState).toBe('MEETING');
    expect(meetingGoal2.targetNodeId).toBe('conference-chair-2');
  });

  it('prevents 2 or more idle agents from overlapping at the Espresso machine or Breakroom stations', () => {
    // 1. Two agents assigned to center desks (desk-2 and desk-5, or desk-2 and desk-6) get distinct Breakroom stations
    const centerAgents = [
      makeAgent('a-desk-2', 'desk-2', 'idle'),
      makeAgent('a-desk-5', 'desk-5', 'idle')
    ];
    const g1 = resolveCreatureAutonomousGoal(centerAgents[0]!, 'idle', 'desk-2', centerAgents, [], 0);
    const g2 = resolveCreatureAutonomousGoal(centerAgents[1]!, 'idle', 'desk-5', centerAgents, [], 1);
    expect(g1.targetNodeId).toBe('breakroom-coffee-station');
    expect(g2.targetNodeId).not.toBe(g1.targetNodeId);

    // 2. All 6 desks occupied by idle agents: after walking to the Breakroom, every creature rests at a non-overlapping position
    const sixAgents = [
      makeAgent('a1', 'desk-1', 'idle'),
      makeAgent('a2', 'desk-2', 'idle'),
      makeAgent('a3', 'desk-3', 'idle'),
      makeAgent('a4', 'desk-4', 'idle'),
      makeAgent('a5', 'desk-5', 'idle'),
      makeAgent('a6', 'desk-6', 'idle')
    ];
    const startPos = NAV_GRAPH.get('desk-1-seat')!.position;
    const navStates = sixAgents.map((a) =>
      createInitialCreatureNavState(a.id, a.deskId!, startPos, 0)
    );

    for (let step = 0; step < 80; step++) {
      const nodeCounts = new Map<string, number>();
      sixAgents.forEach((a, idx) => {
        const goal = resolveCreatureAutonomousGoal(a, 'idle', a.deskId!, sixAgents, [], idx, startPos);
        const slot = nodeCounts.get(goal.targetNodeId) ?? 0;
        nodeCounts.set(goal.targetNodeId, slot + 1);
        navStates[idx] = stepCreatureNavState(
          navStates[idx]!,
          goal,
          0.25,
          startPos,
          0,
          undefined,
          slot
        );
      });
    }

    for (let i = 0; i < navStates.length; i++) {
      expect(navStates[i]!.state).toBe('IDLE_BREAKROOM');
      for (let j = i + 1; j < navStates.length; j++) {
        const dist = distanceVec3(navStates[i]!.position, navStates[j]!.position);
        expect(dist).toBeGreaterThan(0.9);
      }
    }
  });
});

describe('Phase 18.4 — Interactive Coffee Machine & Caffeinated Speed Buff', () => {
  it('targets breakroom-coffee-1 in the Breakroom and resolves to coffee_brew interaction', () => {
    const occluders = buildOccluders();
    const interactables = buildInteractables(new Map());
    const eye: Vec3 = [1.6, 1.5, 9.6];
    const dir: Vec3 = [0, -0.35, -1];

    const hit = findTarget(eye, dir, interactables, occluders);
    expect(hit).not.toBeNull();
    expect(hit?.interactable.id).toBe(BREAKROOM_COFFEE.id);
    expect(hit?.interactable.type).toBe('breakroom-coffee');
    expect(interactionPrompt(hit!.interactable)).toBe('Brew Espresso (+20% Speed Buff)');
    expect(resolveInteraction(hit!.interactable)).toMatchObject({
      kind: 'coffee_brew',
      interactableId: 'breakroom-coffee-1'
    });
  });

  it('triggers brew audio chime and activates the 30-second +20% walk speed buff in PlayerBuffStore', () => {
    let nowMs = 10_000;
    let oscillatorsStarted = 0;
    const engine = new SoundEngine(
      () => ({
        currentTime: 0,
        state: 'running',
        destination: {},
        createOscillator: () => {
          oscillatorsStarted += 1;
          return {
            type: 'sine',
            frequency: {
              setValueAtTime: () => undefined,
              exponentialRampToValueAtTime: () => undefined
            },
            connect: () => undefined,
            start: () => undefined,
            stop: () => undefined
          };
        },
        createGain: () => ({
          gain: {
            value: 0,
            setValueAtTime: () => undefined,
            exponentialRampToValueAtTime: () => undefined
          },
          connect: () => undefined
        })
      }),
      () => nowMs
    );
    const store = new PlayerBuffStore(() => nowMs);

    expect(store.getState().caffeinated).toBe(false);
    expect(store.getState().effectiveWalkSpeed).toBeCloseTo(PLAYER.walkSpeed);

    const { audioPlayed, buff } = triggerCoffeeMachineInteraction(engine, store, nowMs);
    expect(audioPlayed).toBe(true);
    expect(oscillatorsStarted).toBe(SOUND_RECIPES.brew.length);
    expect(buff.caffeinated).toBe(true);
    expect(buff.remainingMs).toBe(CAFFEINATED_BUFF_DURATION_MS);
    expect(buff.speedMultiplier).toBe(CAFFEINATED_SPEED_MULTIPLIER);
    expect(buff.effectiveWalkSpeed).toBeCloseTo(PLAYER.walkSpeed * 1.2);
    expect(buff.brewCount).toBe(1);

    // 15 seconds later: still active
    nowMs += 15_000;
    expect(store.getState().caffeinated).toBe(true);
    expect(store.getState().remainingMs).toBe(15_000);

    // After 30 seconds total: buff expires back to baseline speed
    nowMs += 15_001;
    expect(store.getState().caffeinated).toBe(false);
    expect(store.getState().remainingMs).toBe(0);
    expect(store.getState().effectiveWalkSpeed).toBeCloseTo(PLAYER.walkSpeed);
  });
});
