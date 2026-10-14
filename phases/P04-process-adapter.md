# Process adapter and mock

> Read `PLAN.md` and `IMPLEMENTATION_STATUS.md` first. This file is for this phase only; do not implement later phases in the same session.

## Phase 4 --- Process adapter and mock

### P04.1 Adapter interface

Define typed operations for spawn approved profile, write, resize,
graceful/forced stop, output/exit/error events, and disposal. Do not
leak native PTY handles. **Accept:** mock implementation satisfies
interface.

### P04.2 Deterministic mock

Support welcome output, controlled output, input echo, explicit
needs-input, success, nonzero exit, startup failure, crash,
stop/cleanup. Avoid infinite output and timing-sensitive tests.
**Accept:** all scenarios tested offline.

### P04.3 ProcessManager

Select adapter via validated config. Prevent duplicate starts; enforce
concurrency; keep live handles in memory; normalize events; clean
listeners; mark running only after successful spawn. **Accept:**
start/stop/limit/crash tests pass.

### P04.4 Start/stop API

Add `POST /api/agents/:id/start` and `/stop`. Routes call services,
never spawn directly. Add bounded forced-stop fallback. **Accept:**
repeated start/stop and lifecycle errors behave predictably. **Phase
exit:** mock agents can be started, interacted with, and stopped through
API.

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
