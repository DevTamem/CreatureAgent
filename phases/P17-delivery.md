# Delivery

> Read `PLAN.md` and `IMPLEMENTATION_STATUS.md` first. This file is for this phase only; do not implement later phases in the same session.

## Phase 17 --- Delivery

### P17.1 Clean checkout

Follow README from fresh clone/worktree; install from lockfile; migrate
DB; start app; run all quality commands; verify no local-only file is
required. **Accept:** setup is reproducible.

### P17.2 End-to-end acceptance

Record results for launch → enter office → walk to desk → E → mock agent
→ output/input/resize → close/reopen → stop → manual task →
restart/persistence. Repeat real CLI in disposable workspace if
available. Test GitHub only if implemented. **Accept:** results saved in
`docs/acceptance-test.md`; unavailable external dependency is not marked
passed.

### P17.3 Failure cases

Test backend unavailable, invalid config/migration, invalid workspace,
missing CLI, auth failure, crash/nonzero exit, process limit, socket
reconnect, output cap, invalid GitHub token, unsupported profile,
stop-all/shutdown. **Accept:** understandable errors and no state
corruption.

### P17.4 Final docs/demo

Complete README, architecture/data-flow, API/socket reference, CLI
setup, local security limits, DB backup/reset, known limitations,
acceptance results, and a short course demo script. **Accept:** another
student can reproduce demo from docs. **Phase exit:** clean startup,
end-to-end workflow, documented failures, presentation-ready.

------------------------------------------------------------------------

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
