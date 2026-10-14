# Terminal sessions and sockets

> Read `PLAN.md` and `IMPLEMENTATION_STATUS.md` first. This file is for this phase only; do not implement later phases in the same session.

## Phase 5 --- Terminal sessions and sockets

### P05.1 Bounded output buffer

Implement ordered ring buffer with explicit byte limit, eviction,
multibyte-safe accounting, and tests. **Accept:** memory is bounded and
output ordering correct.

### P05.2 TerminalSessionManager

Map agent → session ID. Support attach/detach/history/input/resize.
Attach never spawns; detach never stops. Reject input to dead/missing
sessions. Define cleanup for exited sessions. **Accept:** multiple
viewers do not spawn multiple processes; reconnect reuses session.

### P05.3 Event schemas

Define Zod schemas for client events `terminal:attach`,
`terminal:detach`, `terminal:input`, `terminal:resize`,
`agent:subscribe`, `agent:unsubscribe`; server events `state:snapshot`,
`agent:state`, `task:state`, `terminal:attached`, `terminal:output`,
`terminal:exit`, `operation:error`, `notification:created`. Add sequence
numbers where useful. **Accept:** client/server share validated event
contracts.

### P05.4 Socket transport

Validate/authorize each event. Attach listeners once. Send bounded
history before live output with consistent ordering. Chunk output.
Reconnect requires fresh snapshot and explicit reattach. Bound input,
history, rates, and slow-consumer queues. Clean up on every exit path.
**Accept:** tests cover repeated attach, reconnect, unauthorized input,
exited session, large output, and listener cleanup.

### P05.5 Developer terminal harness

Create small script/page showing state/output and allowing input,
resize, detach, reattach, and mock failure/success. Clearly label as
dev-only. **Accept:** human can verify mock terminal without final UI.
**Phase exit:** terminal transport is independently testable.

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
