import { describe, expect, it } from 'vitest';
import {
  OBJECT_LABEL_MAX_DISTANCE,
  findRoomForPoint,
  isObjectLabelVisibleFrom
} from './objectLabelVisibility.js';
import {
  BREAKROOM_COFFEE,
  BREAKROOM_TV,
  CONFERENCE_WHITEBOARD,
  TASK_BOARD,
  WORKSHOP_WARDROBE_STAGE,
  WORKSTATIONS
} from './worldConfig.js';

describe('objectLabelVisibility', () => {
  it('identifies the containing room for office objects', () => {
    expect(findRoomForPoint(WORKSTATIONS[0].position)?.id).toBe('main');
    expect(findRoomForPoint(TASK_BOARD.position)?.id).toBe('main');
    expect(findRoomForPoint(CONFERENCE_WHITEBOARD.position)?.id).toBe('conference');
    expect(findRoomForPoint(WORKSHOP_WARDROBE_STAGE.position)?.id).toBe('workshop');
    expect(findRoomForPoint(BREAKROOM_COFFEE.position)?.id).toBe('breakroom');
    expect(findRoomForPoint(BREAKROOM_TV.position)?.id).toBe('breakroom');
  });

  it('shows object labels when camera is nearby in the same room', () => {
    const deskLabelPos = [
      WORKSTATIONS[0].position[0],
      1.7,
      WORKSTATIONS[0].position[2]
    ] as const;
    expect(
      isObjectLabelVisibleFrom(
        [WORKSTATIONS[0].position[0], 1.65, WORKSTATIONS[0].position[2] + 2.5],
        deskLabelPos
      )
    ).toBe(true);

    expect(
      isObjectLabelVisibleFrom(
        [BREAKROOM_COFFEE.position[0], 1.65, BREAKROOM_COFFEE.position[2] + 2],
        [BREAKROOM_COFFEE.position[0], 1.7, BREAKROOM_COFFEE.position[2]]
      )
    ).toBe(true);
  });

  it('hides object labels when camera moves beyond OBJECT_LABEL_MAX_DISTANCE', () => {
    const deskLabelPos = [0, 1.7, -2.7] as const;
    // Farther than OBJECT_LABEL_MAX_DISTANCE even inside the same room
    expect(
      isObjectLabelVisibleFrom([0, 1.65, -2.7 + OBJECT_LABEL_MAX_DISTANCE + 0.5], deskLabelPos)
    ).toBe(false);

    // Workshop wardrobe stage from far away in another room
    expect(
      isObjectLabelVisibleFrom(
        [0, 1.65, 4.5],
        [WORKSHOP_WARDROBE_STAGE.position[0], 1.6, WORKSHOP_WARDROBE_STAGE.position[2]]
      )
    ).toBe(false);
  });

  it('hides object labels across walls in adjacent rooms even when within max distance', () => {
    // Conference whiteboard is ~3.15m from the west side of Main Office, separated by the wall at x = -7
    const whiteboardPos = CONFERENCE_WHITEBOARD.position;
    expect(isObjectLabelVisibleFrom([-5.0, 1.65, 0.8], whiteboardPos)).toBe(false);

    // Breakroom coffee maker is ~2.7m from the south side of Main Office, separated by the wall at z = 6
    const coffeePos = [BREAKROOM_COFFEE.position[0], 1.7, BREAKROOM_COFFEE.position[2]] as const;
    expect(isObjectLabelVisibleFrom([1.6, 1.65, 5.5], coffeePos)).toBe(false);

    // Task board is ~1.6m from the east side of Conference Room, separated by the wall at x = -7
    expect(isObjectLabelVisibleFrom([-8.5, 1.65, 0.3], TASK_BOARD.position)).toBe(false);
  });

  it('allows visibility from a connected doorway threshold when within max distance', () => {
    // Standing in the breakroom doorway [5, 1.65, 6] looking at the nearby coffee bar [1.6, 1.7, 8.2] (~4.0m)
    const coffeePos = [BREAKROOM_COFFEE.position[0], 1.7, BREAKROOM_COFFEE.position[2]] as const;
    expect(isObjectLabelVisibleFrom([5, 1.65, 6], coffeePos)).toBe(true);
  });
});
