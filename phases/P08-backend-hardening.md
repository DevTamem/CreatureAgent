# Backend hardening

> Read `PLAN.md` and `IMPLEMENTATION_STATUS.md` first. This file is for this phase only; do not implement later phases in the same session.

## Phase 8 --- Backend hardening

### P08.1 Lifecycle integration tests

Cover start/duplicate start/stop, spawn failure, nonzero exit, crash,
input to exited process, process limit, shutdown, restart
reconciliation.

### P08.2 Terminal integration tests

Cover UTF-8/ANSI, large chunks, buffer eviction, resize,
attach/detach/reconnect, multiple viewers, slow client, invalid input,
listener cleanup, no duplicate process.

### P08.3 Task/persistence tests

Cover task transitions, assignment errors, prompt snapshot,
cancellation/retry, migration, invalid config, stale session metadata,
restoration.

### P08.4 Security/resource review

Verify no arbitrary shell endpoint; profile allowlist; workspace
boundary checks; local-only binding; socket validation; secret
redaction; bounded queues; process limits; explicit execution approval;
stop-all/shutdown.

### P08.5 Backend documentation

Document startup/shutdown, mock mode, real CLI setup, API/socket
protocol, DB location/backup, security limitations, and known issues.
**Phase exit:** backend core works without production UI; critical
failures are reproducible.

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
