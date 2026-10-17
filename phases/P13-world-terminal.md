# In-world terminal

> Read `PLAN.md` and `IMPLEMENTATION_STATUS.md` first. This file is for this phase only; do not implement later phases in the same session.

## Phase 13 --- In-World Workstations & Safe Terminal Connection

### P13.1 Workstation computer interaction

Approach a workstation computer and press `E` to trigger terminal inspection.
Map desk ID → assigned agent ID → active terminal session. If desk is empty,
present the hiring interaction modal. If agent is stopped, show agent status
and explicit Start action. Opening the workstation computer overlay never starts
or stops a background process automatically. **Accept:** correct terminal or
honest empty/stopped workstation state is presented.

### P13.2 Safe connection to real backend terminal & xterm overlay

Mount the reusable xterm.js terminal overlay bound directly to the existing
backend Socket.IO terminal session (from P05/P06). Stream authentic output from
the active process (mock adapter or real allowlisted CLI) with zero fake or
canned responses. Send raw input keystrokes securely over the socket.
Ensure keystrokes inside the terminal cannot trigger game movement hotkeys.
Support terminal resize events synchronized with overlay dimensions.
**Accept:** terminal streams authentic output and accepts input; typing does
not trigger WASD movements.

### P13.3 Escape-to-close & session detach

Provide clear close button and support `Escape` key to immediately dismiss the
workstation terminal overlay. Closing or pressing Escape detaches the socket
listener safely without stopping or killing the background process. Upon closing,
first-person controls and pointer lock are cleanly restored. Re-inspecting the
computer re-attaches to the ongoing session and fetches recent bounded output
without duplication. **Accept:** closing does not interrupt running tasks;
re-opening restores buffer cleanly; Escape dismisses smoothly to gameplay.

### P13.4 Reconnect, exit & crash handling

Display truthful status badges inside the terminal overlay for reconnecting,
process running, process exited (with exit code and duration), or crashed.
Reconcile with authoritative backend state upon network recovery. **Accept:**
connection drop, process completion, and backend restart reflect truth without
state corruption. **Phase exit:** player walks in 3D to a workstation, presses E,
and directly interacts with real coding-agent terminal output.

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
