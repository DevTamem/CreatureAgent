import { describe, expect, it } from 'vitest';
import { computeClockHandAngles } from './WallClock.js';
import {
  DOOR_PROXIMITY_OPEN_RADIUS,
  INTERACTIVE_ROOM_DOOR_IDS,
  getDoorwayCorridorCenter,
  isAnyActorNearDoor,
  resolveDoorEffectiveOpen,
  toggleDoorManualMode
} from './RoomDoors.js';
import { DOORWAYS } from './worldConfig.js';
import {
  buildInteractables,
  buildOccluders,
  interactionPrompt,
  isInteractable,
  resolveInteraction
} from './interaction.js';

describe('WallClock world-time synchronization', () => {
  it('points all hands straight up at midnight (0.0) and noon (0.5)', () => {
    const midnight = computeClockHandAngles(0.0);
    expect(midnight.hourZ).toBeCloseTo(0, 6);
    expect(midnight.minuteZ).toBeCloseTo(0, 6);
    expect(midnight.secondZ).toBeCloseTo(0, 6);

    const noon = computeClockHandAngles(0.5);
    expect(noon.hourZ).toBeCloseTo(0, 6);
    expect(noon.minuteZ).toBeCloseTo(0, 6);
    expect(noon.secondZ).toBeCloseTo(0, 6);
  });

  it('positions hour hand at 3 o clock (quarter turn) at 03:00 (0.125) and 15:00 (0.625)', () => {
    const threeAm = computeClockHandAngles(0.125);
    expect(threeAm.hourZ).toBeCloseTo(-Math.PI / 2, 6);
    expect(threeAm.minuteZ).toBeCloseTo(0, 6);

    const threePm = computeClockHandAngles(0.625);
    expect(threePm.hourZ).toBeCloseTo(-Math.PI / 2, 6);
    expect(threePm.minuteZ).toBeCloseTo(0, 6);
  });

  it('sweeps the second hand smoothly when extraSeconds is supplied in fixed mode', () => {
    const base = computeClockHandAngles(0.5, 0);
    const quarterMin = computeClockHandAngles(0.5, 15);
    expect(base.secondZ).toBeCloseTo(0, 6);
    expect(quarterMin.secondZ).toBeCloseTo(-Math.PI / 2, 6);
  });
});

describe('RoomDoors proximity, manual toggle, and interaction registry', () => {
  it('resolves effective open state for auto, manual open, and manual closed modes', () => {
    expect(resolveDoorEffectiveOpen('auto', false)).toBe(false);
    expect(resolveDoorEffectiveOpen('auto', true)).toBe(true);
    expect(resolveDoorEffectiveOpen('open', false)).toBe(true);
    expect(resolveDoorEffectiveOpen('closed', true)).toBe(false);

    expect(toggleDoorManualMode(false)).toBe('open');
    expect(toggleDoorManualMode(true)).toBe('closed');
  });

  it('detects actor proximity within DOOR_PROXIMITY_OPEN_RADIUS on the XZ plane', () => {
    const patioDoor = DOORWAYS.find((d) => d.id === 'door-patio')!;
    const center = getDoorwayCorridorCenter(patioDoor);
    expect(center).toEqual([0, 0, -6.5]);

    expect(isAnyActorNearDoor(center, [[0, 1.65, -5.0]], DOOR_PROXIMITY_OPEN_RADIUS)).toBe(true);
    expect(isAnyActorNearDoor(center, [[0, 1.65, -2.0]], DOOR_PROXIMITY_OPEN_RADIUS)).toBe(false);
  });

  it('registers Conference, Breakroom, and Patio doors as interactables with dynamic prompts', () => {
    const interactables = buildInteractables(new Map());
    const occluders = buildOccluders();

    for (const doorId of INTERACTIVE_ROOM_DOOR_IDS) {
      const it = interactables.find((item) => item.id === doorId);
      expect(it).toBeDefined();
      expect(it?.type).toBe('room-door');
      expect(resolveInteraction(it!).kind).toBe('room_door_toggle');

      const closedPrompt = interactionPrompt(it!, { roomDoorOpenStates: { [doorId]: false } });
      const openPrompt = interactionPrompt(it!, { roomDoorOpenStates: { [doorId]: true } });
      expect(closedPrompt).toMatch(/^Open /);
      expect(openPrompt).toMatch(/^Close /);
    }

    // Server room door remains managed by its existing PIN keypads, not a room-door interactable
    expect(interactables.find((item) => item.id === 'door-server')).toBeUndefined();

    // Player standing in Main Office facing the Patio glass door can target it
    expect(isInteractable([0, 1.65, -4.8], 'door-patio', interactables, occluders)).toBe(true);
  });
});
