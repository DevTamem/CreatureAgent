import { describe, it, expect } from 'vitest';
import { calculatePersonalVinylGain } from '../world/WorldAudio.js';
import {
  ACOUSTIC_TRANSITION_DURATION_S,
  ADJACENT_ROOM_ATTENUATION_DB,
  ADJACENT_ROOM_CUTOFF_HZ,
  ALL_ROOM_IDS,
  AcousticEngine,
  DISTANT_ROOM_ATTENUATION_DB,
  DISTANT_ROOM_CUTOFF_HZ,
  DOORWAY_HYSTERESIS_M,
  SAME_ROOM_ATTENUATION_DB,
  SAME_ROOM_CUTOFF_HZ,
  areRoomsAdjacent,
  calculateFilterCutoffHz,
  calculateRoomAttenuationDb,
  calculateRoomAttenuationGain,
  calculateRoomDistanceVolume,
  computeRoomAcousticParameters,
  dbToLinearGain,
  getRoomHopDistance,
  resolveRoomForPosition,
  type AcousticBiquadFilterNodeLike,
  type AcousticGainNodeLike,
  type AcousticZoneNodes,
  type RoomId
} from './acousticEngine.js';

interface RecordedRamp {
  target: number;
  endTime: number;
}

interface RecordedSet {
  value: number;
  time: number;
}

function makeTrackedZoneNodes(room: RoomId): {
  nodes: AcousticZoneNodes;
  filterSets: RecordedSet[];
  filterRamps: RecordedRamp[];
  attenuationSets: RecordedSet[];
  attenuationRamps: RecordedRamp[];
} {
  const filterSets: RecordedSet[] = [];
  const filterRamps: RecordedRamp[] = [];
  const attenuationSets: RecordedSet[] = [];
  const attenuationRamps: RecordedRamp[] = [];

  const makeParam = (initial: number, sets: RecordedSet[], ramps: RecordedRamp[]) => {
    const param = {
      value: initial,
      setValueAtTime: (v: number, t: number) => {
        expect(Number.isNaN(v)).toBe(false);
        expect(Number.isNaN(t)).toBe(false);
        param.value = v;
        sets.push({ value: v, time: t });
      },
      exponentialRampToValueAtTime: (v: number, t: number) => {
        expect(Number.isNaN(v)).toBe(false);
        expect(Number.isNaN(t)).toBe(false);
        expect(v).toBeGreaterThan(0);
        param.value = v;
        ramps.push({ target: v, endTime: t });
      }
    };
    return param;
  };

  const distanceGain: AcousticGainNodeLike = {
    gain: makeParam(1, [], []),
    connect: () => undefined
  };
  const filterNode: AcousticBiquadFilterNodeLike = {
    type: 'lowpass',
    frequency: makeParam(SAME_ROOM_CUTOFF_HZ, filterSets, filterRamps),
    connect: () => undefined
  };
  const attenuationGain: AcousticGainNodeLike = {
    gain: makeParam(1, attenuationSets, attenuationRamps),
    connect: () => undefined
  };

  return {
    nodes: {
      room,
      distanceGain,
      filterNode,
      attenuationGain
    },
    filterSets,
    filterRamps,
    attenuationSets,
    attenuationRamps
  };
}

describe('Phase 20.2: Room-Aware Acoustic Zone Dampening Engine', () => {
  it('resolves player spatial coordinates across all 5 facility room bounding boxes', () => {
    // Server Room center [13, 0, -3] -> 'server'
    expect(resolveRoomForPosition(13, -3)).toBe('server');
    expect(resolveRoomForPosition(13, 0, -3)).toBe('server');
    expect(resolveRoomForPosition([13, 0, -3])).toBe('server');

    // Conference Room center [-13, 0, -2] -> 'conference'
    expect(resolveRoomForPosition(-13, -2)).toBe('conference');
    expect(resolveRoomForPosition(-13, 0, -2)).toBe('conference');
    expect(resolveRoomForPosition([-13, 0, -2])).toBe('conference');

    // Main Open Office center [0, 0, 0] -> 'main'
    expect(resolveRoomForPosition(0, 0)).toBe('main');
    expect(resolveRoomForPosition([0, 0, 0])).toBe('main');

    // Breakroom & Cafe center [5, 0, 11] -> 'breakroom'
    expect(resolveRoomForPosition(5, 11)).toBe('breakroom');
    expect(resolveRoomForPosition([5, 0, 11])).toBe('breakroom');

    // Outdoor Patio & Rooftop Garden center [0, 0, -11] -> 'patio'
    expect(resolveRoomForPosition(0, -11)).toBe('patio');
    expect(resolveRoomForPosition([0, 0, -11])).toBe('patio');
  });

  it('enforces a 0.6m doorway hysteresis margin to prevent rapid fluttering on doorway seams', () => {
    expect(DOORWAY_HYSTERESIS_M).toBe(0.6);

    // Server Room doorway seam is between X = 7 (main maxX) and X = 8 (server minX) at Z = -3.
    // Stepping from 'main' to X = 7.45 (within 7 + 0.6 = 7.6) retains 'main'.
    expect(resolveRoomForPosition(7.45, -3, 'main')).toBe('main');
    // Stepping across X = 7.75 into Server Room transitions to 'server'.
    expect(resolveRoomForPosition(7.75, -3, 'main')).toBe('server');
    // Stepping slightly back to X = 7.5 from 'server' (within 8 - 0.6 = 7.4) retains 'server'.
    expect(resolveRoomForPosition(7.5, -3, 'server')).toBe('server');
    // Stepping past X = 7.2 back toward main transitions to 'main'.
    expect(resolveRoomForPosition(7.2, -3, 'server')).toBe('main');

    // Conference Room doorway seam is between X = -7 (main minX) and X = -8 (conference maxX) at Z = -2.
    expect(resolveRoomForPosition(-7.45, -2, 'main')).toBe('main');
    expect(resolveRoomForPosition(-7.55, -2, 'conference')).toBe('conference');

    // Breakroom doorway seam is between Z = 6 (main maxZ) and Z = 7 (breakroom minZ) at X = 5.
    expect(resolveRoomForPosition(5, 6.45, 'main')).toBe('main');
    expect(resolveRoomForPosition(5, 6.55, 'breakroom')).toBe('breakroom');

    // Patio doorway seam is between Z = -6 (main minZ) and Z = -7 (patio maxZ) at X = 0.
    expect(resolveRoomForPosition(0, -6.45, 'main')).toBe('main');
    expect(resolveRoomForPosition(0, -6.55, 'patio')).toBe('patio');
  });

  it('calculates 20,000 Hz filter cutoff in the same room and drops below 600 Hz (450–600 Hz) in different rooms', () => {
    for (const room of ALL_ROOM_IDS) {
      expect(calculateFilterCutoffHz(room, room)).toBe(20_000);
      expect(calculateFilterCutoffHz(room, room)).toBe(SAME_ROOM_CUTOFF_HZ);
    }

    // Adjacent rooms (1 doorway hop from 'main') drop to 500 Hz (< 600 Hz, within 450–600 Hz)
    for (const neighbor of ['conference', 'server', 'breakroom', 'patio'] as const) {
      expect(areRoomsAdjacent('main', neighbor)).toBe(true);
      const cutoff = calculateFilterCutoffHz('main', neighbor);
      expect(cutoff).toBe(ADJACENT_ROOM_CUTOFF_HZ);
      expect(cutoff).toBeGreaterThanOrEqual(450);
      expect(cutoff).toBeLessThan(600);
    }

    // Multi-room separation (2 doorway hops, e.g. 'conference' <-> 'server') drops to 450 Hz (< 600 Hz)
    expect(getRoomHopDistance('conference', 'server')).toBe(2);
    const multiHopCutoff = calculateFilterCutoffHz('conference', 'server');
    expect(multiHopCutoff).toBe(DISTANT_ROOM_CUTOFF_HZ);
    expect(multiHopCutoff).toBeGreaterThanOrEqual(450);
    expect(multiHopCutoff).toBeLessThan(600);
  });

  it('computes multi-room attenuation curves (0 dB in same room, -9 dB to -14 dB through walls) and distance volume', () => {
    // Same room: 0 dB (linear gain 1.0)
    expect(calculateRoomAttenuationDb('server', 'server')).toBe(SAME_ROOM_ATTENUATION_DB);
    expect(calculateRoomAttenuationDb('server', 'server')).toBe(0);
    expect(calculateRoomAttenuationGain('server', 'server')).toBe(1);

    // Adjacent room (1 wall): -10 dB (within -9 dB to -14 dB)
    const adjDb = calculateRoomAttenuationDb('main', 'server');
    expect(adjDb).toBe(ADJACENT_ROOM_ATTENUATION_DB);
    expect(adjDb).toBeLessThanOrEqual(-9);
    expect(adjDb).toBeGreaterThanOrEqual(-14);
    expect(calculateRoomAttenuationGain('main', 'server')).toBeCloseTo(dbToLinearGain(-10), 5);

    // Multi-room separation (2 walls): -14 dB (within -9 dB to -14 dB)
    const distDb = calculateRoomAttenuationDb('conference', 'server');
    expect(distDb).toBe(DISTANT_ROOM_ATTENUATION_DB);
    expect(distDb).toBeLessThanOrEqual(-9);
    expect(distDb).toBeGreaterThanOrEqual(-14);
    expect(calculateRoomAttenuationGain('conference', 'server')).toBeCloseTo(
      dbToLinearGain(-14),
      5
    );

    // Distance volume is 1.0 inside the room and decays smoothly with distance outside
    expect(calculateRoomDistanceVolume(13, -3, 'server')).toBe(1);
    const mainToServerVol = calculateRoomDistanceVolume(0, 0, 'server');
    expect(mainToServerVol).toBeGreaterThan(0.2);
    expect(mainToServerVol).toBeLessThan(1.0);
    const confToServerVol = calculateRoomDistanceVolume(-13, -2, 'server');
    expect(confToServerVol).toBeLessThan(mainToServerVol);

    const fullParams = computeRoomAcousticParameters(-13, -2, 'server');
    expect(fullParams.playerRoom).toBe('conference');
    expect(fullParams.sourceRoom).toBe('server');
    expect(fullParams.sameRoom).toBe(false);
    expect(fullParams.cutoffHz).toBe(450);
    expect(fullParams.attenuationDb).toBe(-14);
  });

  it('smoothly ramps filter cutoff and attenuation over 0.35s via exponentialRampToValueAtTime when crossing doorways without NaN exceptions', () => {
    const engine = new AcousticEngine();
    const tracked = new Map<RoomId, ReturnType<typeof makeTrackedZoneNodes>>();

    for (const roomId of ALL_ROOM_IDS) {
      const t = makeTrackedZoneNodes(roomId);
      tracked.set(roomId, t);
      engine.registerZoneNodes(roomId, t.nodes, 0);
    }

    // 1. Start in Main Office [0, 0] at t = 1.0s
    const start = engine.updatePlayerPosition(0, 0, 1.0);
    expect(start.room).toBe('main');
    expect(engine.getZoneState('main').cutoffHz).toBe(20_000);
    expect(engine.getZoneState('server').cutoffHz).toBe(500);

    // 2. Step into the doorway threshold [7.4, -3] at t = 1.5s -> hysteresis keeps player in 'main'
    const seam = engine.updatePlayerPosition(7.4, -3, 1.5);
    expect(seam.room).toBe('main');
    expect(seam.roomChanged).toBe(false);

    // 3. Cross through the doorway into Server Room [13, -3] at t = 2.0s
    const enterServer = engine.updatePlayerPosition(13, -3, 2.0);
    expect(enterServer.room).toBe('server');
    expect(enterServer.roomChanged).toBe(true);

    // Server Room filter opens to 20,000 Hz over 0.35s (endTime = 2.35s)
    const serverTracked = tracked.get('server')!;
    const lastServerRamp = serverTracked.filterRamps[serverTracked.filterRamps.length - 1]!;
    expect(lastServerRamp.target).toBe(20_000);
    expect(lastServerRamp.endTime).toBeCloseTo(2.0 + ACOUSTIC_TRANSITION_DURATION_S, 5);
    expect(serverTracked.nodes.filterNode.frequency.value).toBe(20_000);
    expect(serverTracked.nodes.attenuationGain.gain.value).toBeCloseTo(1.0, 5);

    // Main Office filter drops to 500 Hz over 0.35s
    const mainTracked = tracked.get('main')!;
    const lastMainRamp = mainTracked.filterRamps[mainTracked.filterRamps.length - 1]!;
    expect(lastMainRamp.target).toBe(500);
    expect(lastMainRamp.endTime).toBeCloseTo(2.0 + ACOUSTIC_TRANSITION_DURATION_S, 5);
    expect(mainTracked.nodes.filterNode.frequency.value).toBe(500);

    // Conference Room filter drops to 450 Hz (2 room hops from Server Room) over 0.35s
    const confTracked = tracked.get('conference')!;
    const lastConfRamp = confTracked.filterRamps[confTracked.filterRamps.length - 1]!;
    expect(lastConfRamp.target).toBe(450);
    expect(lastConfRamp.endTime).toBeCloseTo(2.0 + ACOUSTIC_TRANSITION_DURATION_S, 5);
    expect(confTracked.nodes.filterNode.frequency.value).toBe(450);

    // 4. Passing NaN or non-finite coordinates never throws or corrupts AudioParams
    expect(() => engine.updatePlayerPosition(Number.NaN, Number.NaN, Number.NaN)).not.toThrow();
    expect(engine.getPlayerRoom()).toBe('server');
    expect(Number.isNaN(serverTracked.nodes.filterNode.frequency.value)).toBe(false);
  });

  it('silences all zone gain nodes immediately when global mute or tab visibility is toggled', () => {
    const engine = new AcousticEngine();
    const tracked = new Map<RoomId, ReturnType<typeof makeTrackedZoneNodes>>();

    for (const roomId of ALL_ROOM_IDS) {
      const t = makeTrackedZoneNodes(roomId);
      tracked.set(roomId, t);
      engine.registerZoneNodes(roomId, t.nodes, 0);
    }

    engine.updatePlayerPosition(13, -3, 1.0);
    expect(tracked.get('server')!.nodes.attenuationGain.gain.value).toBeGreaterThan(0);

    // Global mute silences all room attenuation and distance gain nodes immediately
    engine.setMuted(true, 1.2);
    for (const roomId of ALL_ROOM_IDS) {
      const nodes = tracked.get(roomId)!.nodes;
      expect(nodes.attenuationGain.gain.value).toBe(0);
      expect(nodes.distanceGain.gain.value).toBe(0);
    }

    // Unmute restores room gain nodes
    engine.setMuted(false, 1.5);
    expect(tracked.get('server')!.nodes.attenuationGain.gain.value).toBeCloseTo(1.0, 5);
    expect(tracked.get('server')!.nodes.distanceGain.gain.value).toBeCloseTo(1.0, 5);

    // Switching browser tabs (tabHidden = true) also silences all zone gain nodes immediately
    engine.setTabHidden(true, 2.0);
    for (const roomId of ALL_ROOM_IDS) {
      const nodes = tracked.get(roomId)!.nodes;
      expect(nodes.attenuationGain.gain.value).toBe(0);
      expect(nodes.distanceGain.gain.value).toBe(0);
    }
  });

  it('isolates personal room vinyl music so it is only audible inside the personal room', () => {
    const engine = new AcousticEngine();

    // Inside Personal Office -> audible at full gain
    engine.updatePlayerPosition(-6, 11, 0);
    expect(engine.getPlayerRoom()).toBe('personal');
    expect(
      calculatePersonalVinylGain(true, engine.getPlayerRoom(), engine.getZoneState('personal'))
    ).toBeCloseTo(1, 5);

    // Inactive vinyl -> silent even inside Personal Office
    expect(
      calculatePersonalVinylGain(false, engine.getPlayerRoom(), engine.getZoneState('personal'))
    ).toBe(0);

    // Outside Personal Office (Main Office, Breakroom, Conference, Server, Patio) -> completely silent
    const outsidePositions: readonly [number, number, RoomId][] = [
      [0, 0, 'main'],
      [-4, 5.5, 'main'],
      [5, 11, 'breakroom'],
      [-13, -2, 'conference'],
      [13, -3, 'server'],
      [0, -11, 'patio']
    ];
    for (const [x, z, expectedRoom] of outsidePositions) {
      engine.updatePlayerPosition(x, z, 1);
      expect(engine.getPlayerRoom()).toBe(expectedRoom);
      expect(
        calculatePersonalVinylGain(true, engine.getPlayerRoom(), engine.getZoneState('personal'))
      ).toBe(0);
    }
  });
});
