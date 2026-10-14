# Minimal 2D UI

> Read `PLAN.md` and `IMPLEMENTATION_STATUS.md` first. This file is for this phase only; do not implement later phases in the same session.

## Phase 9 --- Minimal 2D UI

### P09.1 App shell/API client

Create typed API client, loading/error/empty/disconnected states, one
Socket.IO connection manager, initial state snapshot and reconnect
reconciliation. **Accept:** backend-down and reconnect states are clear.

### P09.2 Agent list/details

Show config separately from runtime status; add
create/edit/archive/start/stop actions, task and safe error details. Use
server-confirmed state. **Accept:** CRUD and lifecycle work from UI.

### P09.3 xterm panel

Reuse xterm.js; fit/resize; attach existing session only; support input,
ANSI/UTF-8, exit state, detach vs stop; clean listeners; prevent global
shortcuts from intercepting terminal typing. **Accept:** mock and real
CLI work; reopening does not duplicate output or process.

### P09.4 Manual task UI

Form, agent/workspace selection, prompt preview, explicit confirmation,
task state/results, duplicate-submit prevention. **Accept:** full task
flow works from UI to backend.

### P09.5 Settings/notifications

Display and edit safe settings; validate workspace roots and process
limit server-side; notify completion/failure/crash/config errors;
deduplicate notifications. **Accept:** settings persist and errors are
actionable. **Phase exit:** core system works without 3D and has a
reliable dashboard fallback.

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
