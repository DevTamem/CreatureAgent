# 3D World Conventions

Source of truth in code: `client/src/world/worldConfig.ts`.

## Units and axes
- 1 unit = 1 meter. **Y is up.** Floor top surface is `y = 0`.
- The room is centered on the origin; X is east (+) / west (-), Z is south (+) / north (-).
- Camera looks down -Z at yaw 0.

## Player
- Eye height: **1.65 m**. Capsule: radius 0.35 m, total height 1.8 m.
- Walk speed 3.2 m/s, exponential velocity damping (smoothing ~ 12/s). No jumping.
- Pitch clamped to ±85° (no head flips). Default mouse sensitivity 0.0022 rad/px.
- Spawn anchor: `(0, 0, 4.5)` facing -Z. Respawn if `y < -2` or outside world bounds.

## Room and world bounds
- Interior: 14 m (X) × 12 m (Z), wall height 3.2 m, wall thickness 0.3 m.
- World bounds (respawn trigger): interior half-extents + 1 m margin.

## Workstations
- 4 desks along the north half, stable ids `desk-1` … `desk-4` (matching backend desk seeding).
- Desk top 1.4 × 0.7 m at 0.75 m height. Pivot: floor center of the desk footprint.
- Each workstation defines:
  - `seatAnchor`: creature seat position (behind the desk, y = 0).
  - `interactionAnchor`: player standing point in front of the desk.
  - `interactionRadius`: 1.8 m (used by P11).
- The monitor faces the player side (+Z) so the player sees the screen; the creature sits behind the desk. Debug labels show `deskId`.

## Collision layers (Rapier collision groups)
| Layer | Bit | Members |
|---|---|---|
| WORLD | 0 | floor, walls, desks, planters (fixed) |
| PLAYER | 1 | player capsule |
Player collides with WORLD only. Decorative/non-solid items (windows, chairs, monitors) have no collider; desks and planters have cuboid colliders.

## Asset scale and pivots
- Pivots at floor-center of each object. Primitives only (boxes, cylinders, spheres, cones); no external assets yet.

## Art direction
- Cartoon/low-poly: stylized proportions, chunky shapes, vibrant pastel palette (mint floor, peach walls, sky-blue window backdrop, warm wood desks).
- Untextured `meshStandardMaterial` flat colors with `flatShading` where useful; soft shadows (PCF soft); warm ambient + warm directional sunlight.
- Palette is defined in `worldConfig.ts` (`PALETTE`), shared with the 2D dashboard accent colors.

## Debug
- Collider debug toggle: press `F3` or use the HUD button (renders Rapier debug wireframes).

## Controls
- Click canvas to engage pointer lock; mouse look; WASD move. Esc releases lock (browser behavior) and zeroes input. Opening an overlay releases the lock and does not re-lock automatically.
