# Agent domain model

> Read `PLAN.md` and `IMPLEMENTATION_STATUS.md` first. This file is for this phase only; do not implement later phases in the same session.

## Phase 3 --- Agent domain model

### P03.1 Agent schemas

Config fields: ID, name, species/appearance IDs, desk ID, approved
profile ID, workspace, optional repo ID, timestamps/version. Runtime:
status, current task/session IDs, timestamps, exit/termination data,
known waiting reason, sanitized error. **Accept:** Zod tests reject
invalid IDs, profile IDs, statuses, names and malformed fields.

### P03.2 Agent repository/API

Implement create/list/get/update/archive and REST CRUD. Validate desk
uniqueness and profile IDs. Validate workspace at launch boundary. Do
not silently kill a process on archive. **Accept:** CRUD and
invalid-payload tests pass.

### P03.3 Pure transition rules

Document and implement process/task transition tables as pure functions.
Test all allowed and representative forbidden transitions. No spawning
yet. **Accept:** task/process states are independent and invalid
transitions fail.

### P03.4 AgentService

Coordinate config, runtime snapshots, transitions, and repository. Add
concurrency-limit policy and domain event interface, not direct
Socket.IO coupling. **Accept:** service tests pass; routes remain thin.
**Phase exit:** agent config and lifecycle rules work without real
processes.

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
