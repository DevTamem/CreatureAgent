import { describe, expect, it } from 'vitest';
import { buildIndoorRgbLayout } from './RgbPerimeterLights.js';
import { ROOMS } from './worldConfig.js';

describe('buildIndoorRgbLayout', () => {
  it('places 4 ceiling-edge LED strips and 4 corner lights in every indoor room (excluding patio)', () => {
    const indoorRooms = ROOMS.filter((r) => r.id !== 'patio');
    const { strips, lights } = buildIndoorRgbLayout(ROOMS);

    expect(strips).toHaveLength(indoorRooms.length * 4);
    expect(lights).toHaveLength(indoorRooms.length * 4);

    for (const room of indoorRooms) {
      const roomStrips = strips.filter((s) => s.id.startsWith(`${room.id}-`));
      const roomLights = lights.filter((l) => l.id.startsWith(`${room.id}-`));
      expect(roomStrips).toHaveLength(4);
      expect(roomLights).toHaveLength(4);

      for (const s of roomStrips) {
        expect(s.position[1]).toBeCloseTo(room.size[2] - 0.08, 4);
      }
    }

    expect(strips.some((s) => s.id.startsWith('patio-'))).toBe(false);
    expect(lights.some((l) => l.id.startsWith('patio-'))).toBe(false);
  });
});
