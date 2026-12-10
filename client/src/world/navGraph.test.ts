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
  BREAKROOM_TV_SPEECH_REACTIONS,
  CREATURE_WALK_SPEED,
  NAV_GRAPH,
  NAV_NODES,
  NODE_COMPANION_SLOTS,
  PATIO_IDLE_NODES,
  PATIO_OUTDOOR_DIALOGUE,
  PlayerBuffStore,
  computeBreakroomTvHeadOrientation,
  computeCreatureWalkWobble,
  createInitialCreatureNavState,
  distanceVec3,
  findNodePath,
  findPath,
  hasPatioWaypointClearance,
  isPatioNodeId,
  isSegmentWallAndFurnitureFree,
  resolveBreakroomTvSpeechBubble,
  resolveCreatureAutonomousGoal,
  resolveNodeOccupantRestingPose,
  resolvePatioOutdoorSpeechBubble,
  selectPatioNodeForAgent,
  stepCreatureNavState,
  triggerCoffeeMachineInteraction
} from './navGraph.js';
import {
  BREAKROOM_COFFEE,
  BREAKROOM_TV,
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
  it('defines a 25-node pure-data waypoint graph with all required room and patio nodes and symmetric valid edges', () => {
    expect(NAV_NODES).toHaveLength(25);
    const requiredIds = [
      'desk-1-seat',
      'desk-2-seat',
      'desk-3-seat',
      'desk-4-seat',
      'office-center-north',
      'office-center-south',
      'doorway-breakroom-in',
      'doorway-breakroom-out',
      'doorway-workshop-in',
      'doorway-conference-in',
      'breakroom-coffee-station',
      'breakroom-beanbag-1',
      'breakroom-beanbag-2',
      'conference-chair-1',
      'conference-chair-2',
      'conference-chair-3',
      'conference-chair-4',
      'patio-entrance',
      'patio-center',
      'patio-table-west',
      'patio-table-east',
      'patio-railing-north'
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
    // 1. Intermediate node `office-center-south` is momentarily occluded -> reroutes via east corridor (`doorway-workshop-in`)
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

describe('Phase 19.4 — Autonomous Creature Breakroom TV Watching & Speech Reactions', () => {
  it('directs all breakroom beanbag resting poses south within 0.2 rad of Math.PI toward the TV and angles water cooler/counter companions at Math.PI ± 0.3', () => {
    for (const beanbagNodeId of ['breakroom-beanbag-1', 'breakroom-beanbag-2'] as const) {
      const slotCount = (NODE_COMPANION_SLOTS[beanbagNodeId]?.length ?? 0) + 1;
      for (let slot = 0; slot < slotCount; slot++) {
        const pose = resolveNodeOccupantRestingPose(beanbagNodeId, slot);
        expect(Math.abs(pose.rotationRad - Math.PI)).toBeLessThanOrEqual(0.2);
      }
    }

    // Companion Slot 1 specifically matches Beanbag 1 ([4.4, 0, 11.4]) and Beanbag 2 ([5.6, 0, 11.4]) facing Math.PI
    const beanbag1Companion = resolveNodeOccupantRestingPose('breakroom-beanbag-1', 1);
    expect(beanbag1Companion.position).toEqual([4.4, 0, 11.4]);
    expect(beanbag1Companion.rotationRad).toBeCloseTo(Math.PI, 4);

    const beanbag2Companion = resolveNodeOccupantRestingPose('breakroom-beanbag-2', 1);
    expect(beanbag2Companion.position).toEqual([5.6, 0, 11.4]);
    expect(beanbag2Companion.rotationRad).toBeCloseTo(Math.PI, 4);

    // Water cooler and coffee counter companions are angled at Math.PI ± 0.3 toward the TV screen
    for (const stationNodeId of ['breakroom-coffee-station', 'breakroom-water-cooler'] as const) {
      const slotCount = NODE_COMPANION_SLOTS[stationNodeId]?.length ?? 0;
      for (let slot = 1; slot <= slotCount; slot++) {
        const pose = resolveNodeOccupantRestingPose(stationNodeId, slot);
        expect(Math.abs(Math.abs(pose.rotationRad - Math.PI) - 0.3)).toBeLessThanOrEqual(0.05);
      }
    }
  });

  it('computes head-tracking orientation towards Breakroom TV coordinate [5.0, 1.85, 14.85] and resolves contextual TV speech reactions', () => {
    // Creature sitting on beanbag-1 left of TV center X = 5.0 turns head slightly left (+X in world when facing South) and tilts head up
    const head1 = computeBreakroomTvHeadOrientation([3.2, 0, 12.6], Math.PI, BREAKROOM_TV.position);
    expect(head1.yawRad).toBeGreaterThan(0);
    expect(head1.pitchRad).toBeLessThan(0);

    // Creature sitting on beanbag-2 right of TV center X = 5.0 turns head slightly right
    const head2 = computeBreakroomTvHeadOrientation([6.8, 0, 12.6], Math.PI, BREAKROOM_TV.position);
    expect(head2.yawRad).toBeLessThan(0);
    expect(head2.pitchRad).toBeLessThan(0);

    // Contextual speech reactions per channel
    expect(BREAKROOM_TV_SPEECH_REACTIONS.cctv).toEqual([
      'Look at the office on the camera!',
      "Someone's typing at desk 2..."
    ]);
    expect(BREAKROOM_TV_SPEECH_REACTIONS.news).toEqual([
      'Did you see that headline?',
      'Breaking news about our build!'
    ]);
    expect(BREAKROOM_TV_SPEECH_REACTIONS.lofi).toEqual(['Love this breakroom music.', 'Zzz...']);

    expect(resolveBreakroomTvSpeechBubble('cctv', 0)).toBe('Look at the office on the camera!');
    expect(resolveBreakroomTvSpeechBubble('cctv', 1)).toBe("Someone's typing at desk 2...");
    expect(resolveBreakroomTvSpeechBubble(1, 0)).toBe('Did you see that headline?');
    expect(resolveBreakroomTvSpeechBubble(1, 1)).toBe('Breaking news about our build!');
    expect(resolveBreakroomTvSpeechBubble('lofi', 0)).toBe('Love this breakroom music.');
    expect(resolveBreakroomTvSpeechBubble('lofi', 1)).toBe('Zzz...');
    expect(resolveBreakroomTvSpeechBubble('off', 0)).toBe(BREAKROOM_SPEECH_BUBBLE);
  });

  it('verifies creatures do not collide with the TV wall or each other while transitioning to watch TV', () => {
    const sixAgents = [
      makeAgent('a1', 'desk-1', 'idle'),
      makeAgent('a2', 'desk-2', 'idle'),
      makeAgent('a3', 'desk-3', 'idle'),
      makeAgent('a4', 'desk-4', 'idle'),
      makeAgent('a5', 'desk-5', 'idle'),
      makeAgent('a6', 'desk-6', 'idle')
    ];
    const seatPositions: Record<string, Vec3> = {
      'desk-1': NAV_GRAPH.get('desk-1-seat')!.position,
      'desk-2': NAV_GRAPH.get('desk-2-seat')!.position,
      'desk-3': NAV_GRAPH.get('desk-3-seat')!.position,
      'desk-4': NAV_GRAPH.get('desk-4-seat')!.position,
      'desk-5': [0, 0, 2.9],
      'desk-6': [4, 0, 2.9]
    };
    const navStates = sixAgents.map((a) =>
      createInitialCreatureNavState(a.id, a.deskId!, seatPositions[a.deskId!]!, 0)
    );

    const tvWallZ = BREAKROOM_TV.position[2] - BREAKROOM_TV.size[2] / 2;

    for (let step = 0; step < 80; step++) {
      const nodeCounts = new Map<string, number>();
      sixAgents.forEach((a, idx) => {
        const startPos = seatPositions[a.deskId!]!;
        const goal = resolveCreatureAutonomousGoal(
          a,
          'idle',
          a.deskId!,
          sixAgents,
          [],
          idx,
          startPos
        );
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
        // Never collide with the TV or South Breakroom wall (Z = 14.85)
        expect(navStates[idx]!.position[2]).toBeLessThan(tvWallZ - 0.5);
        expect(
          isSegmentWallAndFurnitureFree(navStates[idx]!.position, navStates[idx]!.position, false)
        ).toBe(true);
      });
    }

    for (let i = 0; i < navStates.length; i++) {
      expect(navStates[i]!.state).toBe('IDLE_BREAKROOM');
      expect(
        isSegmentWallAndFurnitureFree(navStates[i]!.position, navStates[i]!.position, true)
      ).toBe(true);
      for (let j = i + 1; j < navStates.length; j++) {
        const dist = distanceVec3(navStates[i]!.position, navStates[j]!.position);
        expect(dist).toBeGreaterThan(0.9);
      }
    }
  });
});

describe('Phase 20.4 — Creature Rooftop Navigation, Idling & Break Time', () => {
  it('calculates valid path from desk-1 to patio-railing-north and all patio companion slots with positive distance and valid waypoints', () => {
    // Verify exact patio waypoint coordinates from Phase 20.4 spec
    expect(NAV_GRAPH.get('patio-entrance')?.position).toEqual([0, 0, -6.8]);
    expect(NAV_GRAPH.get('patio-center')?.position).toEqual([0, 0, -10.5]);
    expect(NAV_GRAPH.get('patio-table-west')?.position).toEqual([-3.2, 0, -11.0]);
    expect(NAV_GRAPH.get('patio-table-east')?.position).toEqual([3.2, 0, -11.0]);
    expect(NAV_GRAPH.get('patio-railing-north')?.position).toEqual([0, 0, -14.2]);

    // Calculate path from desk-1 (and desk-1-seat) to patio-railing-north
    const nodePath = findNodePath('desk-1', 'patio-railing-north');
    const vecPath = findPath('desk-1', 'patio-railing-north');
    expect(nodePath[0]).toBe('desk-1-seat');
    expect(nodePath).toContain('patio-entrance');
    expect(nodePath).toContain('patio-center');
    expect(nodePath[nodePath.length - 1]).toBe('patio-railing-north');
    expect(vecPath.length).toBeGreaterThanOrEqual(4);

    let totalDist = 0;
    for (let i = 0; i < vecPath.length - 1; i++) {
      totalDist += distanceVec3(vecPath[i]!, vecPath[i + 1]!);
      expect(isSegmentWallAndFurnitureFree(vecPath[i]!, vecPath[i + 1]!, true)).toBe(true);
    }
    expect(totalDist).toBeGreaterThan(10);

    // Verify routes from every desk to every patio node and companion slot alias
    for (const deskId of ['desk-1-seat', 'desk-2-seat', 'desk-3-seat', 'desk-4-seat']) {
      for (const patioTarget of [
        ...PATIO_IDLE_NODES,
        'patio-table-1',
        'patio-table-2',
        'patio-railing-1'
      ]) {
        const path = findPath(deskId, patioTarget);
        expect(path.length).toBeGreaterThanOrEqual(3);
        for (let i = 0; i < path.length - 1; i++) {
          expect(isSegmentWallAndFurnitureFree(path[i]!, path[i + 1]!, true)).toBe(true);
        }
      }
    }
  });

  it('verifies all patio resting poses have valid rotation angles, >= 0.8m clearance from obstacles, and do not overlap colliders', () => {
    // 1. Primary resting angles match Phase 20.4 specification:
    // patio-table-west: Southeast (0.8 rad)
    // patio-table-east: Southwest (-0.8 rad)
    // patio-railing-north: North (0 rad)
    const westPose = resolveNodeOccupantRestingPose('patio-table-west', 0);
    expect(westPose.rotationRad).toBeCloseTo(0.8, 4);
    expect(westPose.postureOverride).toBe('holding_coffee');

    const eastPose = resolveNodeOccupantRestingPose('patio-table-east', 0);
    expect(eastPose.rotationRad).toBeCloseTo(-0.8, 4);
    expect(eastPose.postureOverride).toBe('holding_coffee');

    const northPose = resolveNodeOccupantRestingPose('patio-railing-north', 0);
    expect(northPose.rotationRad).toBeCloseTo(0, 4);
    expect(northPose.postureOverride).toBe('leaning');

    // Companion slot aliases patio-table-1, patio-table-2, patio-railing-1 resolve identically
    expect(NODE_COMPANION_SLOTS['patio-table-1']).toBeDefined();
    expect(NODE_COMPANION_SLOTS['patio-table-2']).toBeDefined();
    expect(NODE_COMPANION_SLOTS['patio-railing-1']).toBeDefined();
    expect(resolveNodeOccupantRestingPose('patio-table-1', 1).rotationRad).toBeCloseTo(0.8, 4);
    expect(resolveNodeOccupantRestingPose('patio-table-2', 1).rotationRad).toBeCloseTo(-0.8, 4);
    expect(resolveNodeOccupantRestingPose('patio-railing-1', 1).rotationRad).toBeCloseTo(0, 4);

    // 2. All patio waypoints maintain >= 0.8m clearance from planters, railings, and tabletops
    for (const patioNodeId of [
      'patio-entrance',
      'patio-center',
      'patio-table-west',
      'patio-table-east',
      'patio-railing-north'
    ] as const) {
      const node = NAV_GRAPH.get(patioNodeId)!;
      expect(hasPatioWaypointClearance(node.position, 0.8)).toBe(true);
      expect(isSegmentWallAndFurnitureFree(node.position, node.position, true)).toBe(true);

      const companionCount = NODE_COMPANION_SLOTS[patioNodeId]?.length ?? 0;
      for (let slot = 0; slot <= companionCount; slot++) {
        const pose = resolveNodeOccupantRestingPose(patioNodeId, slot);
        expect(Number.isFinite(pose.rotationRad)).toBe(true);
        expect(hasPatioWaypointClearance(pose.position, 0.8)).toBe(true);
        expect(isSegmentWallAndFurnitureFree(pose.position, pose.position, true)).toBe(true);
      }
    }
  });

  it('selects outdoor dialogue strings and transitions creatures cleanly to patio companion slots', () => {
    expect(PATIO_OUTDOOR_DIALOGUE).toEqual([
      'The fresh air really clears my memory cache.',
      'Taking a quick breather before the next sprint!',
      'Nice view from the rooftop garden today.',
      'Can we do our daily standup out here?',
      'Basking in the low-poly sunshine.'
    ]);

    expect(isPatioNodeId('patio-table-west')).toBe(true);
    expect(isPatioNodeId('patio-table-1')).toBe(true);
    expect(isPatioNodeId('patio-railing-north')).toBe(true);
    expect(isPatioNodeId('breakroom-beanbag-1')).toBe(false);

    for (let i = 0; i < PATIO_OUTDOOR_DIALOGUE.length; i++) {
      const bubble = resolvePatioOutdoorSpeechBubble('patio-table-west', i);
      expect(PATIO_OUTDOOR_DIALOGUE).toContain(bubble);
    }

    // Verify creature walking from desk-1 to a patio companion slot and resting in leaning/holding_coffee pose
    const startPos = NAV_GRAPH.get('desk-1-seat')!.position;
    let nav = createInitialCreatureNavState('a1', 'desk-1', startPos, 0);
    const patioSelection = selectPatioNodeForAgent('desk-3', 2);
    expect(patioSelection).toEqual({
      nodeId: 'patio-railing-north',
      posture: 'leaning'
    });

    const patioGoal = {
      targetState: 'IDLE_BREAKROOM' as const,
      targetNodeId: patioSelection.nodeId,
      breakroomPosture: patioSelection.posture
    };

    for (let step = 0; step < 60; step++) {
      nav = stepCreatureNavState(nav, patioGoal, 0.25, startPos, 0);
    }

    expect(nav.state).toBe('IDLE_BREAKROOM');
    expect(nav.currentNodeId).toBe('patio-railing-north');
    expect(nav.breakroomPosture).toBe('leaning');
    expect(nav.position).toEqual([0, 0, -14.2]);
    expect(nav.rotationRad).toBeCloseTo(0, 4);
  });
});
