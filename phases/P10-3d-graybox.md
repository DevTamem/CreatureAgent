# 3D graybox office

> Read `PLAN.md` and `IMPLEMENTATION_STATUS.md` first. This file is for this phase only; do not implement later phases in the same session.

## Phase 10 --- 3D graybox office

### P10.1 World conventions

Document units, player height, coordinates/up axis, desk anchors, asset
scale/pivots, interaction radius, collision layers, world bounds in
`docs/3d-world-conventions.md`. **Accept:** conventions documented
before adding assets.

### P10.2 Minimal scene

Create R3F Canvas, camera, lighting, floor, walls, opening/door, spawn
point, loading/error fallback, collider debug toggle. Use primitive
geometry. **Accept:** scene renders with no console errors.

### P10.3 First-person controls

Require user action before pointer lock. Implement mouse look,
normalized WASD, speed, sensitivity, camera height/FOV. Stop movement
when overlay owns input. Release pointer lock on UI; restore only after
explicit return. Handle Escape and lost pointer lock; add respawn.
**Accept:** no stuck keys, runaway movement, or locked-out recovery.

### P10.4 Collision

Add player capsule, floor/wall/furniture colliders, boundaries,
collision groups. Disable jumping initially. Prefer simple colliders
over complex GLB collision meshes. **Accept:** cannot walk through
walls/desks or leave world; corners and narrow paths are usable.

### P10.5 Desk graybox

Add 3--4 desks, monitors/chairs, stable `deskId`, interaction
anchors/radii, and debug labels. **Accept:** desks are reachable and
uniquely identifiable. **Phase exit:** playable office with stable desk
identity, no backend binding yet.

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
