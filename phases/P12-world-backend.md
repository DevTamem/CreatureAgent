# Bind office to backend

> Read `PLAN.md` and `IMPLEMENTATION_STATUS.md` first. This file is for this phase only; do not implement later phases in the same session.

## Phase 12 --- Bind office to backend

### P12.1 Load saved layout

Fetch desk configuration; use validated safe defaults on first run;
preserve layout after reload; do not create local agent state.
**Accept:** saved layout restores.

### P12.2 Desk-to-agent mapping

Resolve desk `agentId` from authoritative state; render empty desks;
handle missing/archived references; prevent duplicate assignments unless
supported; update on changes. **Accept:** correct agent appears at
correct desk without crashes.

### P12.3 Placeholder creatures

Use primitives or licensed lightweight model; face monitor; isolate
model/animation from state logic; animation is optional and never blocks
interaction. **Accept:** occupied desks show creatures.

### P12.4 Status visualization

Map backend states to labels and consistent color+icon/text. Resync
after reconnect. Show waiting/error only when known. No fake progress.
**Accept:** mock state changes update world without refresh. **Phase
exit:** 3D world reflects backend truth.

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
