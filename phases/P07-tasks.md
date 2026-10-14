# Manual tasks

> Read `PLAN.md` and `IMPLEMENTATION_STATUS.md` first. This file is for this phase only; do not implement later phases in the same session.

## Phase 7 --- Manual tasks

### P07.1 Task schema/repository

Define task and attempt schemas, manual task fields, prompt snapshot,
states/timestamps, result/exit metadata. Add persistence and migrations.
**Accept:** task round-trip and transition tests pass.

### P07.2 Create/assign API

Add task create/list/get and assignment endpoints. Validate agent,
workspace, state, and duplicate assignment. Task text remains data.
**Accept:** valid, busy, missing-agent, duplicate, and invalid-payload
cases pass.

### P07.3 Prompt preview

Generate deterministic prompt with title, description, workspace
context, safety instructions. Save exact prompt snapshot. Expose preview
and require explicit confirmation. **Accept:** special characters stay
data; no execution before confirmation.

### P07.4 Execution coordinator

Validate task, profile, agent, workspace; create attempt record; deliver
context via documented profile mechanism; derive result from actual
exit/capabilities; handle cancel/retry/interruption without silent
duplicate execution; persist before emitting events. **Accept:** mock
end-to-end success/failure/cancel/retry tests pass. **Phase exit:**
manual task can be created, reviewed, assigned, executed and recorded.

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
