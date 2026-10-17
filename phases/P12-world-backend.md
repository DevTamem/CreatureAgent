# Bind office to backend

> Read `PLAN.md` and `IMPLEMENTATION_STATUS.md` first. This file is for this phase only; do not implement later phases in the same session.

## Phase 12 --- Bind 3D Office to Backend & Synchronize States

### P12.1 Workstation layout & persistence

Fetch desk configuration from backend database. Maintain designated workstation
locations in the 3D office. Preserve desk positions and assignments across reloads.
Empty desks render clear vacant status (clean desk, unlit screen, empty chair)
ready for agent assignment or hiring. **Accept:** saved workstation layout
restores reliably from backend configuration.

### P12.2 Desk-to-agent mapping & synchronization

Resolve desk `agentId` from authoritative backend state. Position the assigned
creature character at the corresponding workstation facing their desktop monitor.
Handle missing or archived agent references safely without crashing. Ensure any
reassignment made in the 2D dashboard immediately updates the in-world desk, and
vice versa. **Accept:** correct agent appears at correct desk; unassigned desks
remain vacant; state synchronization between 2D and 3D is instantaneous.

### P12.3 Cartoon creature characters

Render recognizable cartoon/low-poly creature characters at occupied workstations.
Model assets adhere to the colorful cartoon art style. Isolate visual rendering
from backend domain logic so rendering performance never degrades process or
socket performance. **Accept:** occupied workstations render distinct cartoon
creatures with stable transforms and zero animation/render leaks.

### P12.4 Truthful visual states (`working`, `idle`, `waiting`, `completed`, `error`)

Map authoritative backend `AgentRuntimeState` and task state directly to 5 distinct
visual states:
- `idle`: relaxed posture, screen displays idle cartoon wallpaper, subtle speech bubble ("Ready").
- `working`: active posture, monitor illuminated with scrolling text shimmer, status badge active.
- `waiting`: questioning posture, speech bubble displaying exact waiting reason (e.g. prompt approval).
- `completed`: cheerful posture, celebratory status indicator, completion alert.
- `error`: alerted posture, warning status badge, safe error indicator.
Never fake or simulate progress; visual states must synchronize strictly with real
backend events. Resync instantly after socket reconnect. **Accept:** mock and real
agent state changes immediately update in-world visual states; truth matches backend.
**Phase exit:** 3D office accurately and dynamically visualizes authoritative backend reality.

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
