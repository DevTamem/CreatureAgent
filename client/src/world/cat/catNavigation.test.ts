import { describe, expect, it } from 'vitest';
import {
  CAT_WAYPOINTS,
  findNearestWaypoint,
  findPath,
  getDestinationWaypoints,
  getWaypoint,
  pickRandomDestination
} from './catNavigation.js';
import { CAT_HOUSE_CONFIG } from './catTypes.js';
import { isPointInAnyRoom, pointInsideFurniture } from '../worldConfig.js';

const ids = new Set(CAT_WAYPOINTS.map((w) => w.id));

describe('cat waypoint graph integrity', () => {
  it('has unique ids and every neighbor references a valid waypoint', () => {
    expect(ids.size).toBe(CAT_WAYPOINTS.length);
    for (const w of CAT_WAYPOINTS) {
      expect(w.neighbors.length).toBeGreaterThan(0);
      for (const n of w.neighbors) expect(ids.has(n)).toBe(true);
    }
  });

  it('has symmetric connections', () => {
    for (const w of CAT_WAYPOINTS) {
      for (const n of w.neighbors) {
        expect(getWaypoint(n)!.neighbors).toContain(w.id);
      }
    }
  });

  it('keeps nodes inside rooms and clear of furniture, and edges clear of furniture', () => {
    for (const w of CAT_WAYPOINTS) {
      expect(isPointInAnyRoom(w.position[0], w.position[2])).toBe(true);
      if (w.id !== CAT_HOUSE_CONFIG.entranceWaypointId) {
        expect(pointInsideFurniture(w.position[0], w.position[2], 0.3)).toBe(false);
      }
      for (const nid of w.neighbors) {
        const n = getWaypoint(nid)!;
        for (let i = 0; i <= 20; i += 1) {
          const t = i / 20;
          const x = w.position[0] + (n.position[0] - w.position[0]) * t;
          const z = w.position[2] + (n.position[2] - w.position[2]) * t;
          expect(pointInsideFurniture(x, z, 0.2), `${w.id}->${nid} @${t}`).toBe(false);
        }
      }
    }
  });

  it('connects every destination node and the cat house entrance to every other node', () => {
    const required = [
      ...getDestinationWaypoints(),
      getWaypoint(CAT_HOUSE_CONFIG.entranceWaypointId)!
    ];
    for (const a of required) {
      for (const b of required) {
        const path = findPath(a.id, b.id);
        expect(path.length, `${a.id}->${b.id}`).toBeGreaterThan(0);
        expect(path[0]!.id).toBe(a.id);
        expect(path[path.length - 1]!.id).toBe(b.id);
      }
    }
  });

  it('places a cat house entrance in the main office near the house', () => {
    const entrance = getWaypoint(CAT_HOUSE_CONFIG.entranceWaypointId)!;
    expect(entrance.room).toBe('main');
    const d = Math.hypot(
      entrance.position[0] - CAT_HOUSE_CONFIG.housePosition[0],
      entrance.position[2] - CAT_HOUSE_CONFIG.housePosition[2]
    );
    expect(d).toBeGreaterThan(1.0);
    expect(d).toBeLessThan(1.6);
  });
});

describe('cat doorway routing', () => {
  it('routes between rooms through doorway pass-through nodes', () => {
    const pairs: Array<[string, string]> = [
      ['main_center', 'conf_south'],
      ['main_center', 'workshop_east'],
      ['main_center', 'break_south'],
      ['main_center', 'patio_north'],
      ['conf_north', 'break_west']
    ];
    for (const [a, b] of pairs) {
      const path = findPath(a, b);
      const doors = path.filter((w) => w.isDestination === false && w.id.startsWith('door_'));
      expect(doors.length, `${a}->${b}`).toBeGreaterThanOrEqual(2);
      // consecutive nodes must always be graph neighbors (no room-skipping jumps)
      for (let i = 1; i < path.length; i += 1) {
        expect(path[i - 1]!.neighbors).toContain(path[i]!.id);
      }
    }
  });
});

describe('nearest node & destination picker', () => {
  it('returns the closest waypoint by XZ distance', () => {
    for (const w of CAT_WAYPOINTS) {
      expect(findNearestWaypoint(w.position[0] + 0.05, w.position[2] - 0.05).id).toBe(w.id);
    }
    expect(findNearestWaypoint(12.9, -2.4).id).toBe('workshop_center');
  });

  it('only picks destination nodes and prefers a different room', () => {
    const valid = new Set(getDestinationWaypoints().map((w) => w.id));
    for (let i = 0; i < 200; i += 1) {
      const dest = pickRandomDestination('main_center', Math.random)!;
      expect(valid.has(dest.id)).toBe(true);
      expect(dest.id).not.toBe('main_center');
      expect(dest.room).not.toBe('main');
    }
  });

  it('falls back to the same room only when no other room exists', () => {
    const dest = pickRandomDestination('door_patio_main', () => 0)!;
    expect(dest.isDestination).not.toBe(false);
  });
});

describe('findPath edge cases', () => {
  it('returns [waypoint] for identical ids', () => {
    const path = findPath('main_center', 'main_center');
    expect(path).toHaveLength(1);
    expect(path[0]!.id).toBe('main_center');
  });

  it('returns [] for unknown ids without throwing', () => {
    expect(findPath('nope', 'main_center')).toEqual([]);
    expect(findPath('main_center', 'nope')).toEqual([]);
    expect(findPath('nope', 'nope2')).toEqual([]);
  });
});
