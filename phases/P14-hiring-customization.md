# Hiring and customization

> Read `PLAN.md` and `IMPLEMENTATION_STATUS.md` first. This file is for this phase only; do not implement later phases in the same session.

## Phase 14 --- Hiring and customization

### P14.1 Hire at empty desk

Choose name/species/profile/workspace, validate on server, confirm
before starting real process, save and assign to desk. **Accept:** new
agent appears after server confirmation and persists.

### P14.2 Appearance persistence

Finite species/colors catalog; save IDs/values, not arbitrary model
paths; validate and render same appearance in 2D/3D. **Accept:**
appearance survives reload; invalid values fall back safely.

### P14.3 Archive/reassign safely

Define behavior for running process/task; require stop or explicit
confirmation; update desk association transactionally; preserve task
history; avoid orphan process. **Accept:** no silent abandonment of
active work.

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
