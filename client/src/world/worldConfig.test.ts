import { describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {
  CINEMA_RISERS,
  CINEMA_SEATS,
  DESK_DIMENSIONS,
  DOORWAYS,
  LAYER,
  NO_KEYS,
  PATIO_PICNIC_TABLES,
  PATIO_PLANTERS,
  PATIO_RAILING_HEIGHT,
  PERSONAL_CHAIR,
  PERSONAL_DESK,
  PERSONAL_FIDGET_CRADLE,
  PERSONAL_FIDGET_DUCK,
  PERSONAL_FIDGET_LAVA,
  PERSONAL_MONITOR,
  PLAYER,
  PLANTERS,
  PROJECTOR_SCREEN,
  ROOM,
  ROOMS,
  WORKSTATIONS,
  WORLD_BOUNDS,
  applyMouseLook,
  buildMultiRoomColliders,
  clampPitch,
  dampVelocity,
  getRoomWallDoorwayOpenings,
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

  it('maps keys and detects out-of-bounds across multi-room layout', () => {
    expect(keyToMove('KeyW')).toBe('forward');
    expect(keyToMove('Space')).toBeNull();
    expect(isOutOfBounds({ x: 0, y: 1, z: 0 })).toBe(false);
    // Conference Room
    expect(isOutOfBounds({ x: -13, y: 1, z: -2 })).toBe(false);
    // Server Room
    expect(isOutOfBounds({ x: 13, y: 1, z: -3 })).toBe(false);
    // Breakroom
    expect(isOutOfBounds({ x: 5, y: 1, z: 11 })).toBe(false);
    // Outside any room footprint (even if inside overall min/max X/Z bounding box)
    expect(isOutOfBounds({ x: -13, y: 1, z: 11 })).toBe(true);
    expect(isOutOfBounds({ x: 15, y: 1, z: 12 })).toBe(true);
    expect(isOutOfBounds({ x: 0, y: -5, z: 0 })).toBe(true);
    expect(isOutOfBounds({ x: 50, y: 1, z: 0 })).toBe(true);
    expect(isOutOfBounds({ x: NaN, y: 1, z: 0 })).toBe(true);
  });
});

describe('Phase 18.1 multi-room spatial architecture & doorway alignment', () => {
  it('defines all 6 connected rooms (main, conference, workshop, breakroom, patio, personal)', () => {
    expect(ROOMS.map((r) => r.id)).toEqual([
      'main',
      'conference',
      'workshop',
      'breakroom',
      'patio',
      'personal'
    ]);
  });

  it('matches doorway opening width and height on both connecting wall sides', () => {
    for (const door of DOORWAYS) {
      const fromRoom = ROOMS.find((r) => r.id === door.fromRoom);
      const toRoom = ROOMS.find((r) => r.id === door.toRoom);
      expect(fromRoom).toBeDefined();
      expect(toRoom).toBeDefined();

      const sides = ['north', 'south', 'west', 'east'] as const;
      const fromOpenings = sides.flatMap((s) => getRoomWallDoorwayOpenings(fromRoom!, s, [door]));
      const toOpenings = sides.flatMap((s) => getRoomWallDoorwayOpenings(toRoom!, s, [door]));

      expect(fromOpenings).toHaveLength(1);
      expect(toOpenings).toHaveLength(1);
      expect(fromOpenings[0]!.w).toBe(door.width);
      expect(toOpenings[0]!.w).toBe(door.width);
      expect(fromOpenings[0]!.top - fromOpenings[0]!.bottom).toBe(door.height);
      expect(toOpenings[0]!.top - toOpenings[0]!.bottom).toBe(door.height);

      // Verify world-space opening center matches the doorway position after wall rotation
      const isEastWest = door.rotationDeg === 90 || door.rotationDeg === 270;
      if (isEastWest) {
        // West/East walls are rotated by +PI/2 around Y, so local +X maps to world -Z
        expect(fromRoom!.center[2] - fromOpenings[0]!.cx).toBeCloseTo(door.position[2]);
        expect(toRoom!.center[2] - toOpenings[0]!.cx).toBeCloseTo(door.position[2]);
      } else {
        expect(fromRoom!.center[0] + fromOpenings[0]!.cx).toBeCloseTo(door.position[0]);
        expect(toRoom!.center[0] + toOpenings[0]!.cx).toBeCloseTo(door.position[0]);
      }
    }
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
    for (const c of buildMultiRoomColliders(ROOMS, DOORWAYS)) {
      fixed(
        c.halfExtents[0],
        c.halfExtents[1],
        c.halfExtents[2],
        c.position[0],
        c.position[1],
        c.position[2]
      );
    }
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

  it('walking into each wall for a long time never leaves the multi-room bounds', async () => {
    const ctx = await buildWorld();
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
      expect(t.y).toBeGreaterThan(0.5);
      expect(isOutOfBounds(t)).toBe(false);
    }
  });

  it('walks smoothly through all 3 doorways into Conference Room, Server Room, and Breakroom', async () => {
    const ctx = await buildWorld();

    // 1. Walk West through door-conference ([-7, 0, -2]) into Conference Room
    ctx.player.setTranslation({ x: -5, y: 0.92, z: -2 }, true);
    drive(ctx, { x: -1, z: 0 }, 3);
    const confPos = ctx.player.translation();
    expect(confPos.x).toBeLessThan(-8.5);
    expect(isOutOfBounds(confPos)).toBe(false);

    // 2. Walk East through door-workshop ([7, 0, -3]) into Creature Workshop
    ctx.player.setTranslation({ x: 5, y: 0.92, z: -3 }, true);
    drive(ctx, { x: 1, z: 0 }, 3);
    const workshopPos = ctx.player.translation();
    expect(workshopPos.x).toBeGreaterThan(8.5);
    expect(isOutOfBounds(workshopPos)).toBe(false);

    // 3. Walk South through door-breakroom ([5, 0, 6]) into Breakroom
    ctx.player.setTranslation({ x: 5, y: 0.92, z: 4 }, true);
    drive(ctx, { x: 0, z: 1 }, 3);
    const brkPos = ctx.player.translation();
    expect(brkPos.z).toBeGreaterThan(7.5);
    expect(isOutOfBounds(brkPos)).toBe(false);

    // 4. Walk North through door-patio ([0, 0, -6]) into Outdoor Patio & stop at North safety railing
    ctx.player.setTranslation({ x: 0, y: 0.92, z: -4.8 }, true);
    drive(ctx, { x: 0, z: -1 }, 5);
    const patioPos = ctx.player.translation();
    expect(patioPos.z).toBeLessThan(-8.5);
    expect(patioPos.z).toBeGreaterThan(-15);
    expect(isOutOfBounds(patioPos)).toBe(false);
  });

  it('keeps doorway frame colliders flush with room walls so they never stick out or block movement along walls', async () => {
    const colliders = buildMultiRoomColliders(ROOMS, DOORWAYS);
    const jambs = colliders.filter((c) => c.id.includes('-jamb-'));
    expect(jambs.length).toBe(DOORWAYS.length * 2);

    // Conference doorway jambs must stay strictly between Conference east wall (-8.0) and Main west wall (-7.0)
    for (const c of jambs.filter((j) => j.id.startsWith('door-conference'))) {
      expect(c.position[0] - c.halfExtents[0]).toBeGreaterThanOrEqual(-8.0 - 1e-4);
      expect(c.position[0] + c.halfExtents[0]).toBeLessThanOrEqual(-7.0 + 1e-4);
    }

    // Workshop doorway jambs must stay strictly between Main east wall (7.0) and Workshop west wall (8.0)
    for (const c of jambs.filter((j) => j.id.startsWith('door-workshop'))) {
      expect(c.position[0] - c.halfExtents[0]).toBeGreaterThanOrEqual(7.0 - 1e-4);
      expect(c.position[0] + c.halfExtents[0]).toBeLessThanOrEqual(8.0 + 1e-4);
    }

    // Breakroom doorway jambs must stay strictly between Main south wall (6.0) and Breakroom north wall (7.0)
    for (const c of jambs.filter((j) => j.id.startsWith('door-breakroom'))) {
      expect(c.position[2] - c.halfExtents[2]).toBeGreaterThanOrEqual(6.0 - 1e-4);
      expect(c.position[2] + c.halfExtents[2]).toBeLessThanOrEqual(7.0 + 1e-4);
    }

    // Player walking parallel to the Conference Room east wall right past the doorway is never snagged
    const ctx = await buildWorld();
    ctx.player.setTranslation({ x: -8.45, y: 0.92, z: -4.2 }, true);
    drive(ctx, { x: 0, z: 1 }, 2);
    expect(ctx.player.translation().z).toBeGreaterThan(-0.5);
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

describe('Phase 20.3 — Outdoor Patio & Rooftop Garden Expansion', () => {
  it('contains patio bounds within WORLD_BOUNDS and connects main and patio via door-patio', () => {
    const patio = ROOMS.find((r) => r.id === 'patio');
    expect(patio).toBeDefined();
    expect(patio).toEqual({
      id: 'patio',
      name: 'Outdoor Patio & Rooftop Garden',
      center: [0, 0, -11],
      size: [12, 8, 3.2],
      floorColor: '#b08968',
      floorAccentColor: '#7f5539',
      wallColor: '#e6ccb2'
    });

    const [cx, , cz] = patio!.center;
    const [w, d] = patio!.size;
    expect(cx - w / 2).toBeGreaterThanOrEqual(WORLD_BOUNDS.minX);
    expect(cx + w / 2).toBeLessThanOrEqual(WORLD_BOUNDS.maxX);
    expect(cz - d / 2).toBeGreaterThanOrEqual(WORLD_BOUNDS.minZ);
    expect(cz + d / 2).toBeLessThanOrEqual(WORLD_BOUNDS.maxZ);
    expect(WORLD_BOUNDS.minZ).toBe(-16);

    const doorPatio = DOORWAYS.find((door) => door.id === 'door-patio');
    expect(doorPatio).toEqual({
      id: 'door-patio',
      fromRoom: 'main',
      toRoom: 'patio',
      position: [0, 0, -6],
      width: 2.2,
      height: 2.5,
      rotationDeg: 0
    });

    expect(PATIO_PLANTERS).toHaveLength(4);
    expect(PATIO_PICNIC_TABLES).toHaveLength(2);
    expect(PATIO_PICNIC_TABLES.map((t) => t.position)).toEqual([
      [-3.5, 0, -11],
      [3.5, 0, -11]
    ]);
  });

  it('generates floor and 1.1m perimeter fence colliders for the patio with an open sky ceiling', () => {
    const colliders = buildMultiRoomColliders(ROOMS, DOORWAYS);
    const patioFloor = colliders.find((c) => c.id === 'patio-floor');
    expect(patioFloor).toBeDefined();
    expect(patioFloor?.position).toEqual([0, -0.5, -11]);

    // Patio has an open sky (no solid ceiling collider lid)
    expect(colliders.find((c) => c.id === 'patio-ceiling')).toBeUndefined();

    const fenceColliders = colliders.filter((c) => c.id.startsWith('patio-fence-'));
    expect(fenceColliders.map((c) => c.id)).toEqual([
      'patio-fence-north-0',
      'patio-fence-south-0',
      'patio-fence-south-1',
      'patio-fence-west-0',
      'patio-fence-east-0'
    ]);
    for (const fence of fenceColliders) {
      expect(fence.halfExtents[1]).toBeCloseTo(PATIO_RAILING_HEIGHT / 2, 4);
      expect(fence.position[1]).toBeCloseTo(PATIO_RAILING_HEIGHT / 2, 4);
    }

    // Door-patio jambs stay flush between patio south edge (-7.0) and main north edge (-6.0)
    const patioJambs = colliders.filter((c) => c.id.startsWith('door-patio-jamb-'));
    expect(patioJambs).toHaveLength(2);
    for (const jamb of patioJambs) {
      expect(jamb.position[2] - jamb.halfExtents[2]).toBeGreaterThanOrEqual(-7.0 - 1e-4);
      expect(jamb.position[2] + jamb.halfExtents[2]).toBeLessThanOrEqual(-6.0 + 1e-4);
    }
  });

  it('returns false for isOutOfBounds inside the patio ([0, 1.6, -11]) and true outside the perimeter ([0, 1.6, -17])', () => {
    expect(isOutOfBounds({ x: 0, y: 1.6, z: -11 })).toBe(false);
    expect(isOutOfBounds({ x: -5.5, y: 1.6, z: -14.5 })).toBe(false);
    expect(isOutOfBounds({ x: 0, y: 1.6, z: -6.5 })).toBe(false);
    expect(isOutOfBounds({ x: 0, y: 1.6, z: -17 })).toBe(true);
    expect(isOutOfBounds({ x: -10, y: 1.6, z: -11 })).toBe(true);
    expect(isOutOfBounds({ x: 10, y: 1.6, z: -11 })).toBe(true);
  });
});

describe('Personal Office desk placement', () => {
  it('places the personal desk flush against the west wall with monitor, fidgets, and chair aligned', () => {
    const personal = ROOMS.find((r) => r.id === 'personal')!;
    const westWallX = personal.center[0] - personal.size[0] / 2;
    const deskBackX = PERSONAL_DESK.position[0] - PERSONAL_DESK.size[0] / 2;
    const deskFrontX = PERSONAL_DESK.position[0] + PERSONAL_DESK.size[0] / 2;

    // Back edge of the desk touches the west wall
    expect(deskBackX).toBeCloseTo(westWallX, 5);

    // Monitor and desktop fidgets stay within the desk X span
    for (const item of [
      PERSONAL_MONITOR,
      PERSONAL_FIDGET_CRADLE,
      PERSONAL_FIDGET_LAVA,
      PERSONAL_FIDGET_DUCK
    ]) {
      expect(item.position[0]).toBeGreaterThan(deskBackX);
      expect(item.position[0]).toBeLessThan(deskFrontX);
    }

    // Chair and stand anchor sit cleanly in front of the desk
    expect(PERSONAL_CHAIR.position[0]).toBeGreaterThan(deskFrontX);
    expect(PERSONAL_CHAIR.standPosition[0]).toBeGreaterThan(PERSONAL_CHAIR.position[0]);
    expect(pointInsideFurniture(PERSONAL_CHAIR.standPosition[0], PERSONAL_CHAIR.standPosition[2], PLAYER.radius)).toBe(false);
  });

  it('defines valid camera and stand anchors for all 8 Cinema Room seats', () => {
    const cinema = ROOMS.find((r) => r.id === 'conference')!;
    const minX = cinema.center[0] - cinema.size[0] / 2 + PLAYER.radius;
    const maxX = cinema.center[0] + cinema.size[0] / 2 - PLAYER.radius;
    const minZ = cinema.center[2] - cinema.size[1] / 2 + PLAYER.radius;
    const maxZ = cinema.center[2] + cinema.size[1] / 2 - PLAYER.radius;

    expect(CINEMA_SEATS).toHaveLength(8);
    for (const seat of CINEMA_SEATS) {
      // Camera is seated cleanly inside the Cinema room and elevated for Row 2
      expect(seat.seatCameraPos[0]).toBeGreaterThan(minX);
      expect(seat.seatCameraPos[0]).toBeLessThan(maxX);
      expect(seat.seatCameraPos[1]).toBeCloseTo(seat.row === 1 ? 1.24 : 1.48, 2);

      // Stand spot is on flat floor inside the Cinema room and clear of all seat & riser colliders
      const [sx, sy, sz] = seat.standPosition;
      expect(sy).toBe(0);
      expect(sx).toBeGreaterThan(minX);
      expect(sx).toBeLessThan(maxX);
      expect(sz).toBeGreaterThan(minZ);
      expect(sz).toBeLessThan(maxZ);

      for (const other of CINEMA_SEATS) {
        const dx = Math.abs(sx - other.position[0]);
        const dz = Math.abs(sz - other.position[2]);
        expect(dx < 0.42 + PLAYER.radius && dz < 0.42 + PLAYER.radius).toBe(false);
      }
      for (const riser of CINEMA_RISERS) {
        const dx = Math.abs(sx - riser.position[0]);
        const dz = Math.abs(sz - riser.position[2]);
        expect(
          dx < riser.size[0] / 2 + PLAYER.radius && dz < riser.size[2] / 2 + PLAYER.radius
        ).toBe(false);
      }

      // Initial look vector points toward the Cinema widescreen on the West wall (-X)
      const fx = -Math.sin(seat.seatYaw) * Math.cos(seat.seatPitch);
      const fy = Math.sin(seat.seatPitch);
      const fz = -Math.cos(seat.seatYaw) * Math.cos(seat.seatPitch);
      const toScreenX = PROJECTOR_SCREEN.position[0] - seat.seatCameraPos[0];
      const toScreenY = PROJECTOR_SCREEN.position[1] - seat.seatCameraPos[1];
      const toScreenZ = PROJECTOR_SCREEN.position[2] - seat.seatCameraPos[2];
      const len = Math.hypot(toScreenX, toScreenY, toScreenZ);
      expect(fx).toBeCloseTo(toScreenX / len, 5);
      expect(fy).toBeCloseTo(toScreenY / len, 5);
      expect(fz).toBeCloseTo(toScreenZ / len, 5);
    }
  });
});
