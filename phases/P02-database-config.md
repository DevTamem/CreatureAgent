# SQLite and config

> Read `PLAN.md` and `IMPLEMENTATION_STATUS.md` first. This file is for this phase only; do not implement later phases in the same session.

## Phase 2 --- SQLite and config

### P02.1 Schema and migrations

Select a compatible SQLite library and migration tool. Add schema
versioning and initial tables for settings, agents, desks, repositories,
tasks, attempts as needed. Use parameterized queries. **Accept:** clean
DB migration test passes.

### P02.2 DB lifecycle

Open DB on startup, enable integrity/foreign-key settings, close on
shutdown, handle first run, fail clearly on migration failure.
**Accept:** lifecycle and migration failure tests pass.

### P02.3 Repository interfaces

Define persistence interfaces for config, agents, desks, tasks,
repositories. Keep SQL in persistence modules; return domain objects.
Test using isolated temp DBs. **Accept:** domain services do not import
SQLite driver.

### P02.4 Versioned config API

Define safe defaults, validate load/save, migrate schema versions,
preserve last valid config after invalid save. Add `GET /api/config` and
`PUT /api/config`. Never export secrets. **Accept:** first-run and
round-trip tests pass. **Phase exit:** DB migrations and versioned
config survive restart.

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
