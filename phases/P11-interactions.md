# Interaction/input ownership

> Read `PLAN.md` and `IMPLEMENTATION_STATUS.md` first. This file is for this phase only; do not implement later phases in the same session.

## Phase 11 --- Interaction/input ownership

### P11.1 Proximity targeting

Use camera raycast plus distance check to find the nearest valid
interactable in front of player; avoid interactions through walls where
practical; expose one current target. **Accept:** correct nearby desk is
selected.

### P11.2 Prompt and E key

Show `E — Inspect computer`. Ignore game input while terminal/text
inputs own focus. Prevent key-repeat duplicate actions. Escape closes
overlays and safely handles pointer lock. Provide fallback button.
**Accept:** interaction fires once; terminal typing never triggers game
action.

### P11.3 Interaction registry

Use stable interactable IDs/types (`desk`, later `task_board`).
Interaction requests UI actions; it never spawns processes or owns
lifecycle. Clean up registrations on unmount. **Accept:** desk can
request "open panel for this desk" independently of backend.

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
