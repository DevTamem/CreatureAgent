# Polish and accessibility

> Read `PLAN.md` and `IMPLEMENTATION_STATUS.md` first. This file is for this phase only; do not implement later phases in the same session.

## Phase 16 --- Cartoon Polish, Sound, Performance & Accessibility

### P16.1 Cartoon character & environment assets

Refine the low-poly/cartoon art assets:
- Distinct low-poly creature species (colorful textures/materials, expressive eyes, cute proportions).
- Polished office environment elements (stylized wooden desks, low-poly desktop computers with glowing screens, potted plants, wall clocks, bookshelves, cozy windows).
- Preserve lightweight geometry and simple Rapier primitive colliders (capsules, boxes).
- Ensure all external model assets have documented permissive licenses.
**Accept:** visual aesthetic matches the colorful cartoon game reference without degrading collision fidelity.

### P16.2 Expressive creature animations & visual feedback

Implement expressive cartoon animations driven by backend agent state:
- `idle`: gentle breathing, periodic blinking, occasional looking around.
- `working`: animated typing, monitor screen animation, focused posture.
- `waiting`: questioning head tilt, pulsing question mark in speech bubble.
- `completed`: celebratory bounce or thumbs up, chime sparkle.
- `error`: confused wobble or alerted posture with warning icon.
Drive all animation triggers strictly from backend state changes. **Accept:** animations
are smooth, expressive, truthful, and non-blocking.

### P16.3 Audio & sound design (with controls)

Introduce subtle cartoon sound effects to enhance game immersion:
- Soft footsteps when walking in first person.
- UI interaction pops/clicks when hovering and pressing E.
- Subtle keyboard tapping ambient sound at active workstations.
- Cheerful chime on task completion; soft chime/boop on waiting or error alerts.
- Add sound volume slider and one-click mute in Settings / HUD.
**Accept:** audio enhances gameplay feel without being intrusive; mute persists across sessions.

### P16.4 Lighting & rendering performance

Tune lighting for a vibrant, cheerful atmosphere (warm directional sunlight, soft
ambient bounce, subtle contact shadows). Profile performance using standard laptop
hardware targets:
- Enforce stable 60 FPS across both 3D traversal and terminal streaming.
- Reuse geometries and materials; minimize draw calls and avoid allocations in R3F `useFrame`.
- Ensure memory remains bounded during prolonged terminal output.
**Accept:** smooth 60 FPS, no memory leaks, terminal remains snappy.

### P16.5 Usability, accessibility & 2D fallback

Guarantee complete feature parity between the 3D office and 2D dashboard:
- Any task creation, agent monitoring, hiring, or terminal interaction can be executed equally well in 2D.
- High-contrast visual indicators accompany all color-coded status badges.
- Keyboard navigation and reliable pointer-lock recovery on Escape or focus loss.
**Accept:** core workflow is 100% accessible and usable even if WebGL is disabled.
**Phase exit:** delightful, responsive, cartoon 3D office game fully integrated with reliable AI coding agents.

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
