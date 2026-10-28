import { describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {
  DESK_DIMENSIONS,
  LAYER,
  NO_KEYS,
  PLAYER,
  PLANTERS,
  ROOM,
  WORKSTATIONS,
  applyMouseLook,
  clampPitch,
  dampVelocity,
  isOutOfBounds,
  keyToMove,
  pointInsideFurniture,
  wishDirection
} from './worldConfig.js';

describe('worldConfig movement logic', () => {
  it('clamps pitch so the head cannot flip', () => {
    expect(clampPitch(10)).toBeCloseTo(PLAYER.maxPitch);
    expect(clampPitch(-10)).toBeCloseTo(-PLAYER.maxPitch);
    const s = applyMouseLook({ yaw: 0, pitch: 0 }, 0, -100000, 0.0022);
    expect(s.pitch).toBeCloseTo(PLAYER.maxPitch);
  });

  it('normalizes diagonal movement', () => {
    const d = wishDirection({ ...NO_KEYS, forward: true, right: true }, 0);
    expect(Math.hypot(d.x, d.z)).toBeCloseTo(1);
    expect(wishDirection(NO_KEYS, 1)).toEqual({ x: 0, z: 0 });
    const opposing = wishDirection({ ...NO_KEYS, forward: true, backward: true }, 0);
    expect(opposing).toEqual({ x: 0, z: 0 });
  });

  it('moves toward -Z at yaw 0 and rotates with yaw', () => {
    const f = wishDirection({ ...NO_KEYS, forward: true }, 0);
    expect(f.z).toBeCloseTo(-1);
    const r = wishDirection({ ...NO_KEYS, right: true }, 0);
    expect(r.x).toBeCloseTo(1);
    const turned = wishDirection({ ...NO_KEYS, forward: true }, Math.PI / 2);
    expect(turned.x).toBeCloseTo(-1);
  });

  it('damps velocity smoothly to rest with no runaway', () => {
    let v = { x: 3.2, z: 0 };
    for (let i = 0; i < 120; i++) v = dampVelocity(v, { x: 0, z: 0 }, 1 / 60);
    expect(Math.abs(v.x)).toBeLessThan(0.001);
    const first = dampVelocity({ x: 0, z: 0 }, { x: 3.2, z: 0 }, 1 / 60);
    expect(first.x).toBeGreaterThan(0);
    expect(first.x).toBeLessThan(3.2);
  });

  it('maps keys and detects out-of-bounds', () => {
    expect(keyToMove('KeyW')).toBe('forward');
    expect(keyToMove('Space')).toBeNull();
    expect(isOutOfBounds({ x: 0, y: 1, z: 0 })).toBe(false);
    expect(isOutOfBounds({ x: 0, y: -5, z: 0 })).toBe(true);
    expect(isOutOfBounds({ x: 50, y: 1, z: 0 })).toBe(true);
    expect(isOutOfBounds({ x: NaN, y: 1, z: 0 })).toBe(true);
  });
});

describe('world layout', () => {
  it('has 3-4 workstations with unique stable desk ids', () => {
    expect(WORKSTATIONS.length).toBeGreaterThanOrEqual(3);
    expect(WORKSTATIONS.length).toBeLessThanOrEqual(4);
    expect(new Set(WORKSTATIONS.map((w) => w.deskId)).size).toBe(WORKSTATIONS.length);
  });

  it('matches backend desk seeding ids and positions', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync(
      new URL('../../../server/src/routes/deskRoutes.ts', import.meta.url),
      'utf8'
    );
    for (const w of WORKSTATIONS) {
      const re = new RegExp(
        `id: '${w.deskId}'[^}]*x: ${w.position[0]}, y: 0, z: ${w.position[2]}`
      );
      expect(src).toMatch(re);
    }
  });

  it('keeps spawn, anchors and furniture inside the room and reachable', () => {
    const hx = ROOM.width / 2;
    const hz = ROOM.depth / 2;
    expect(pointInsideFurniture(PLAYER.spawn[0], PLAYER.spawn[2], PLAYER.radius)).toBe(false);
    for (const w of WORKSTATIONS) {
      const [ax, , az] = w.interactionAnchor;
      expect(Math.abs(ax)).toBeLessThan(hx - PLAYER.radius);
      expect(Math.abs(az)).toBeLessThan(hz - PLAYER.radius);
      expect(pointInsideFurniture(ax, az, PLAYER.radius)).toBe(false);
    }
    for (const p of PLANTERS) {
      expect(Math.abs(p.position[0]) + p.radius).toBeLessThan(hx);
      expect(Math.abs(p.position[2]) + p.radius).toBeLessThan(hz);
    }
  });
});

describe('Rapier collision (headless, mirrors Room/Player collider layout)', () => {
  async function buildWorld() {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: -12, z: 0 });
    const groups = (m: number, f: number) => ((1 << (16 + m)) | (1 << f)) >>> 0;
    const worldG = groups(LAYER.WORLD, LAYER.PLAYER);
    const playerG = groups(LAYER.PLAYER, LAYER.WORLD);
    const W = ROOM.width;
    const D = ROOM.depth;
    const H = ROOM.wallHeight;
    const T = ROOM.wallThickness;
    const fixed = (hx: number, hy: number, hz: number, x: number, y: number, z: number, rotY = 0) => {
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed()
          .setTranslation(x, y, z)
          .setRotation({ x: 0, y: Math.sin(rotY / 2), z: 0, w: Math.cos(rotY / 2) })
      );
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(hx, hy, hz).setCollisionGroups(worldG),
        body
      );
    };
    fixed(W / 2 + 2, 0.5, D / 2 + 2, 0, -0.5, 0);
    fixed(W / 2 + T, H, T / 2, 0, H, -D / 2 - T / 2);
    fixed(W / 2 + T, H, T / 2, 0, H, D / 2 + T / 2);
    fixed(T / 2, H, D / 2 + T, -W / 2 - T / 2, H, 0);
    fixed(T / 2, H, D / 2 + T, W / 2 + T / 2, H, 0);
    for (const ws of WORKSTATIONS) {
      fixed(
        DESK_DIMENSIONS.width / 2,
        DESK_DIMENSIONS.height / 2,
        DESK_DIMENSIONS.depth / 2,
        ws.position[0],
        DESK_DIMENSIONS.height / 2,
        ws.position[2],
        (ws.rotationDeg * Math.PI) / 180
      );
    }
    for (const p of PLANTERS) {
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed().setTranslation(p.position[0], 0, p.position[2])
      );
      world.createCollider(
        RAPIER.ColliderDesc.cylinder((p.height + 0.9) / 2, p.radius)
          .setTranslation(0, (p.height + 0.9) / 2, 0)
          .setCollisionGroups(worldG),
        body
      );
    }
    const player = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(PLAYER.spawn[0], PLAYER.height / 2 + 0.02, PLAYER.spawn[2])
        .lockRotations()
        .setCcdEnabled(true)
    );
    world.createCollider(
      RAPIER.ColliderDesc.capsule((PLAYER.height - 2 * PLAYER.radius) / 2, PLAYER.radius)
        .setFriction(0)
        .setCollisionGroups(playerG),
      player
    );
    return { world, player };
  }

  function drive(
    ctx: { world: RAPIER.World; player: RAPIER.RigidBody },
    dir: { x: number; z: number },
    seconds: number
  ): void {
    let v = { x: 0, z: 0 };
    const dt = 1 / 60;
    ctx.world.timestep = dt;
    for (let i = 0; i < seconds * 60; i++) {
      v = dampVelocity(v, { x: dir.x * PLAYER.walkSpeed, z: dir.z * PLAYER.walkSpeed }, dt);
      const lv = ctx.player.linvel();
      ctx.player.setLinvel({ x: v.x, y: Math.min(lv.y, 0), z: v.z }, true);
      ctx.world.step();
    }
  }

  it('walking into each wall for a long time never leaves the room', async () => {
    const ctx = await buildWorld();
    const hx = ROOM.width / 2;
    const hz = ROOM.depth / 2;
    const dirs = [
      { x: 1, z: 0 },
      { x: -1, z: 0 },
      { x: 0, z: 1 },
      { x: 1, z: 1 },
      { x: -1, z: -1 },
      { x: 0, z: -1 }
    ];
    for (const d of dirs) {
      drive(ctx, d, 12);
      const t = ctx.player.translation();
      expect(Math.abs(t.x)).toBeLessThanOrEqual(hx - PLAYER.radius + 0.05);
      expect(Math.abs(t.z)).toBeLessThanOrEqual(hz - PLAYER.radius + 0.05);
      expect(t.y).toBeGreaterThan(0.5);
      expect(isOutOfBounds(t)).toBe(false);
    }
  });

  it('cannot walk through a desk', async () => {
    const ctx = await buildWorld();
    const ws = WORKSTATIONS[1]!; // desk-2 at (0,-3); player spawns at z=4.5 facing -Z
    ctx.player.setTranslation({ x: ws.position[0], y: 0.92, z: ws.position[2] + 2 }, true);
    drive(ctx, { x: 0, z: -1 }, 5);
    const t = ctx.player.translation();
    const deskFront = ws.position[2] + DESK_DIMENSIONS.depth / 2;
    expect(t.z).toBeGreaterThanOrEqual(deskFront + PLAYER.radius - 0.05);
  });

  it('cannot walk through a planter', async () => {
    const ctx = await buildWorld();
    const p = PLANTERS.find((x) => x.id === 'planter-mid')!;
    ctx.player.setTranslation({ x: p.position[0], y: 0.92, z: p.position[2] + 2 }, true);
    drive(ctx, { x: 0, z: -1 }, 3);
    const t = ctx.player.translation();
    expect(t.z).toBeGreaterThanOrEqual(p.position[2] + p.radius + PLAYER.radius - 0.05);
  });

  it('stands on the floor at rest (no falling, no jump)', async () => {
    const ctx = await buildWorld();
    drive(ctx, { x: 0, z: 0 }, 3);
    const t = ctx.player.translation();
    expect(t.y).toBeGreaterThan(PLAYER.height / 2 - 0.05);
    expect(t.y).toBeLessThan(PLAYER.height / 2 + 0.1);
  });
});


describe('P16 bookshelf', () => {
  it('is solid furniture that clears spawn, task board, door and planters', async () => {
    const { BOOKSHELF, DOOR } = await import('./worldConfig.js');
    expect(pointInsideFurniture(BOOKSHELF.position[0], BOOKSHELF.position[2])).toBe(true);
    expect(pointInsideFurniture(PLAYER.spawn[0], PLAYER.spawn[2], PLAYER.radius)).toBe(false);
    expect(pointInsideFurniture(DOOR.centerX, ROOM.depth / 2 - 1, PLAYER.radius)).toBe(false);
    const z = BOOKSHELF.position[2];
    for (const p of PLANTERS) {
      expect(Math.abs(p.position[2] - z)).toBeGreaterThan(BOOKSHELF.size[2] / 2 + p.radius);
    }
    // Must stay inside the room with the wall behind it.
    expect(BOOKSHELF.position[0] + BOOKSHELF.size[0] / 2).toBeLessThanOrEqual(ROOM.width / 2);
  });
});
