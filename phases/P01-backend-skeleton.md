# Backend skeleton

> Read `PLAN.md` and `IMPLEMENTATION_STATUS.md` first. This file is for this phase only; do not implement later phases in the same session.

## Phase 1 --- Backend skeleton

### P01.1 Express entry and health

Separate Express app factory from listening entrypoint. Bind
`127.0.0.1`. Validate port/origin config. Add `GET /api/health` and
request IDs. **Accept:** server starts, health test passes, invalid
config fails clearly.

### P01.2 Errors and logs

Normalize errors as `{ code, message, requestId }`; add
not-found/validation handlers; keep stack traces server-side; redact
tokens and authorization headers. **Accept:** malformed JSON and unknown
route return safe consistent errors.

### P01.3 Socket.IO foundation

Attach Socket.IO to same HTTP server. Restrict browser origins. Add
connect/disconnect logging and a small test client. **Accept:** allowed
client connects; invalid browser origin is rejected where applicable;
cleanup is tested.

### P01.4 Graceful shutdown

Handle SIGINT/SIGTERM once, stop accepting requests, close sockets and
HTTP server, and provide cleanup hooks for future DB/process services.
**Accept:** Ctrl+C shuts down cleanly. **Phase exit:** reliable local
server and socket connection.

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
