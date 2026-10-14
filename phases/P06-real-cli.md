# One real coding CLI

> Read `PLAN.md` and `IMPLEMENTATION_STATUS.md` first. This file is for this phase only; do not implement later phases in the same session.

## Phase 6 --- One real coding CLI

### P06.1 Select profile

Choose one installed CLI. Record version, install/auth prerequisites,
official launch flags, interactive behavior, permission controls, prompt
delivery, completion signals, and limitations. Never assume different
CLIs are interchangeable. **Accept:** profile spec is verified against
the chosen version.

### P06.2 Allowlisted profile config

Define profile ID, executable resolution, argument array, environment
allowlist, supported OS, capabilities. Never interpolate user input into
shell strings or accept arbitrary executable paths. **Accept:** unknown
profile and executable are rejected; profile argument tests pass.

### P06.3 `node-pty` adapter

Verify native build on target OS. Launch only approved executable with
explicit args and validated cwd. Set dimensions; normalize
output/exit/errors; support input/resize/graceful and bounded forced
stop; clean listeners. Document Windows ConPTY specifics. **Accept:**
harmless test command can be typed into, resized, interrupted and
stopped.

### P06.4 Disposable real-CLI test

Use a dedicated sample repo and harmless task. Verify output, input,
resize, Ctrl+C, exit codes, long session, missing executable, auth
failure, rejected permission, unexpected exit. Browser disconnect must
not kill process. Never auto-approve destructive actions. **Accept:**
real CLI works through the same session service as mock.

### P06.5 Restart reconciliation

Restore config but mark old sessions stale unless process is verifiably
alive. No automatic restart by default. Define shutdown cleanup and
recovery state. **Accept:** restart never falsely reports dead process
as running. **Phase exit:** one real CLI profile works and is
documented; mock remains the default test path.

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
