# Optional GitHub integration

> Read `PLAN.md` and `IMPLEMENTATION_STATUS.md` first. This file is for this phase only; do not implement later phases in the same session.

## Phase 15 --- Optional GitHub integration

### P15.1 Repository configuration

Accept validated owner/name or GitHub URL; verify access; keep
credentials server-side; mock fixtures; persist safe metadata.
**Accept:** valid/invalid repo cases tested.

### P15.2 Issues

Fetch open issues with pagination; exclude PRs; normalize
ID/title/body/labels/author/URL/state/timestamp; handle rate
limits/network errors/cache; explicit refresh. **Accept:** issue
normalization and failure tests pass.

### P15.3 Pull requests

Fetch separately with pagination; normalize metadata; don't expose raw
provider objects. **Accept:** PR view is independent of issue view.

### P15.4 Import issue as reviewed task

Create task from issue; treat content as untrusted; show
prompt/workspace/agent preview; require explicit confirmation; retain
issue URL/ID; never run commands extracted from issue. **Accept:** issue
can be selected, reviewed, confirmed, and tracked. **Phase exit:**
GitHub remains optional; manual/mock mode works offline.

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
