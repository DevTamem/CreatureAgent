# Repository foundation

> Read `PLAN.md` and `IMPLEMENTATION_STATUS.md` first. This file is for this phase only; do not implement later phases in the same session.

## Phase 0 --- Repository foundation

### P00.1 Inspect and checkpoint

Inspect repo, OS, Node/package manager, Git status, recent commits,
files, and tests. Preserve existing work. Create the status file.
Document pre-existing failures. **Accept:** status file reflects
reality; no unrelated source edits.

### P00.2 Git and ignore rules

Initialize Git only if needed. Ignore `node_modules`, builds, coverage,
`.env*` except `.env.example`, local DBs, logs, terminal captures,
OS/editor files. Add placeholder-only `.env.example`. Verify ignored
files. **Accept:** local secrets and DBs are not trackable; user files
untouched.

### P00.3 Workspace structure

Choose and document Node LTS. Configure npm workspaces for `client`,
`server`, `shared`, minimal manifests and consistent TypeScript/module
settings. Do not install future feature dependencies yet. **Accept:**
clean `npm install`, no circular workspace dependency.

### P00.4 Quality gates

Configure formatter/linter and root `lint`, `typecheck`, `test`, `build`
scripts. Add tiny tests proving runner works. Add developer setup to
README. **Accept:** scripts return correct exit codes and run from root.

### P00.5 Shared schema conventions

Add Zod. Define common ID, timestamp, API error, and status schemas.
Infer TS types from schemas. Test valid and invalid payloads. Keep
shared package free of browser/server side effects. **Accept:**
client/server import the same contracts and tests reject invalid data.
**Phase exit:** clean install, lint, typecheck, test, build; status file
exists.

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
