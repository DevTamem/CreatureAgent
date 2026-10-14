# Polish and accessibility

> Read `PLAN.md` and `IMPLEMENTATION_STATUS.md` first. This file is for this phase only; do not implement later phases in the same session.

## Phase 16 --- Polish and accessibility

### P16.1 Improve visible assets

Replace graybox assets selectively; keep simple colliders; record asset
licenses; avoid heavy assets. **Accept:** visuals improve without
breaking collision or performance.

### P16.2 Creature feedback

Add simple idle/working animations, status lights/icons, subtle alerts;
drive all feedback from backend; avoid implying unconfirmed progress.
**Accept:** visuals are truthful and non-blocking.

### P16.3 Performance

Profile scene and terminal separately; avoid unnecessary React work in
render loop; reuse geometry/materials; bound updates; test target laptop
and max agent count; add quality settings only if needed. **Accept:** no
runaway memory growth; terminal and interaction stay responsive.

### P16.4 Accessibility/fallback

Keep core actions in 2D UI; add labels/focus states/keyboard access;
don't rely on color alone; make errors readable; ensure pointer-lock
recovery. **Accept:** core workflow remains usable if 3D fails. **Phase
exit:** polished enough for course demo without sacrificing core
behavior.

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
