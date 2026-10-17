# 3D graybox office

> Read `PLAN.md` and `IMPLEMENTATION_STATUS.md` first. This file is for this phase only; do not implement later phases in the same session.

## Phase 10 --- Playable 3D Office Foundation (First Playable Room Milestone)

### P10.1 World conventions & art direction

Document units (1 unit = 1 meter), player eye height (~1.65m), coordinates/up
axis (Y-up), desk anchors, asset scale/pivots, interaction radii, collision
layers, and world bounds in `docs/3d-world-conventions.md`. Establish the
initial cartoon/low-poly art direction (stylized proportions, vibrant/pastel
palette, soft shadows, untextured or simple gradient materials). **Accept:**
conventions and style guide documented before placing room elements.

### P10.2 First playable room scene & geometry

Using React Three Fiber, Drei, and `@react-three/rapier`, construct the first
enclosed office room featuring cartoon/low-poly geometry: floor, walls with
trim, window openings with stylized light/sky backdrop, office doors, decorative
indoor plants, warm ambient + directional sunlight, player spawn anchor, and
collider debug toggle. Provide graceful loading and WebGL error fallback states.
**Accept:** scene renders cleanly at stable 60 FPS without console errors.

### P10.3 First-person camera & controls

Require explicit player click to engage pointer lock. Implement mouse look with
configurable sensitivity and pitch clamping (preventing inverted head flips).
Implement normalized WASD movement, eye-level camera height, and smooth damping.
Stop movement and release pointer lock cleanly when an overlay or modal opens;
restore only upon explicit player return. Handle Escape key, lost pointer lock,
and out-of-bounds respawn. **Accept:** no stuck keys, runaway movement, or
locked-out recovery; feels like a responsive first-person game.

### P10.4 Rapier physics & collision boundaries

Configure physics world using Rapier (`@react-three/rapier`). Add player capsule
collider, solid floor collider, bounding wall colliders, and furniture colliders
(desks, planters). Prevent walking through walls or desks, clipping through corners,
or falling outside the room. Disable jumping for the initial office traversal.
**Accept:** player cannot penetrate walls, desks, or room boundaries; navigation
around furniture is smooth and snag-free.

### P10.5 Cartoon workstations (desks & computers)

Place 3–4 recognizable office workstations. Each workstation includes a cartoon/low-poly
desk, desktop computer (monitor, tower/keyboard), office chair, stable `deskId`,
designated creature seat anchor, interaction anchor/radius, and visual debug label.
**Formal Milestone Gate — First Playable 3D Room:** The player can enter the room,
walk smoothly in first person with WASD and mouse look, collide properly with all
surfaces, and approach distinct workstations. Environment must pass acceptance
here before expanding the office or binding live backend processes.

## Session protocol
1. Inspect the repository, Git status and existing tests before editing.
2. Check for partially completed work and preserve correct work.
3. Implement only this phase and its acceptance criteria.
4. Add/update tests for changed behavior.
5. Run relevant tests and applicable lint, typecheck and build checks.
6. Review the diff for secrets, unrelated changes, unsafe behavior and accidental deletions.
7. Update `IMPLEMENTATION_STATUS.md` with files changed, commands/results, blockers and exact next action.
8. Mark complete only when criteria pass. Commit verified work if appropriate, then stop.

## Completion gate
Do not claim success based on inspection alone. Report checks actually run and their results. If blocked, leave the phase incomplete and record the smallest concrete next action.
