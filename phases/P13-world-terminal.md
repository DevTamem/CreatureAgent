# In-world terminal

> Read `PLAN.md` and `IMPLEMENTATION_STATUS.md` first. This file is for this phase only; do not implement later phases in the same session.

## Phase 13 --- In-world terminal

### P13.1 Open correct agent

Map desk ID → agent ID → session. E opens the correct overlay. Empty
desk shows hiring action; stopped agent shows status/start action.
Opening panel never starts process. **Accept:** correct terminal or
honest empty/stopped state.

### P13.2 Reuse xterm overlay

Reuse tested terminal component. Separate close/detach from stop.
Disable movement/mouselook while overlay active; restore only after
explicit close/return. Resize terminal with overlay. **Accept:**
terminal typing does not move player; close does not stop process.

### P13.3 Reconnect/exit handling

Show reconnecting state, refresh snapshot after reconnect, reattach
explicitly, display exit code/status and bounded recent output.
**Accept:** socket loss, process exit, and backend restart are truthful.
**Phase exit:** player walks to desk, presses E, inspects/controls
actual terminal.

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
