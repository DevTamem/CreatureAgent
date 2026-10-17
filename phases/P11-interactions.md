# Interaction/input ownership

> Read `PLAN.md` and `IMPLEMENTATION_STATUS.md` first. This file is for this phase only; do not implement later phases in the same session.

## Phase 11 --- First-Person Interactions & Input Ownership

### P11.1 Crosshair, raycasting & object highlighting

Render an in-game HUD crosshair at the center of the screen that dynamically
reacts (scales or shifts color) when hovering over interactables. Combine camera
center raycasting with spherical proximity detection to target the nearest
interactable within range (e.g., 2.5 meters). Prevent raycasting through walls.
Apply a distinct cartoon highlight effect (subtle emissive tint, outline, or
hover glow) to the targeted interactable object (creature, computer, task board).
**Accept:** targeted object highlights only when in line of sight and within radius.

### P11.2 Contextual E-key prompt & Escape-to-close

Display an interactive floating badge on the HUD when a target is focused
(e.g., `[E] Inspect Computer`, `[E] Talk to [Name]`, `[E] Open Task Board`).
Pressing `E` (or click fallback) activates the contextual interaction panel.
Prevent key-repeat duplicate invocations. Pressing `Escape` immediately closes
active overlays, yields UI focus, and restores first-person movement and pointer
lock cleanly. **Accept:** pressing E triggers interaction once; Escape dismisses
cleanly and restores gameplay controls.

### P11.3 Floating names & cartoon speech bubbles

Implement in-world billboard UI elements above creature agents and workstations:
- Floating name tags showing creature name and assigned role.
- Cartoon speech bubbles rendering concise status snippets, waiting notifications
  (e.g. "Needs input: run tests?"), or status emotes.
Ensure billboarding faces the camera smoothly and respects distance occlusion.
**Accept:** name tags and speech bubbles are legible in 3D and update reactively.

### P11.4 Interaction registry & UI panel delegation

Implement a centralized interaction registry managing interactable types
(`computer`, `creature`, `task_board`, `desk`). When triggered, the registry
delegates to the shared reusable interaction panels (from Phase 09) rather than
managing business logic or processes directly. Interaction dismounts cleanly
without memory leaks. **Accept:** approaching a computer opens the terminal
panel; approaching an agent opens the agent details panel; approaching the task
board opens the task board panel.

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
