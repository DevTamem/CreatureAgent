# Minimal 2D UI

> Read `PLAN.md` and `IMPLEMENTATION_STATUS.md` first. This file is for this phase only; do not implement later phases in the same session.

## Phase 9 --- Cartoon-Game 2D Dashboard

### P09.1 App shell, navigation & API client

Build React + Vite + TypeScript frontend shell featuring a cohesive
cartoon-game visual design (vibrant palette, rounded cards, playful game-style
badges, clean typography). Implement top/side navigation between Overview,
Task Board, Agent Management, Hiring, and Settings. Create typed API client,
loading/error/empty/disconnected states, unified Socket.IO connection manager,
initial state snapshot, and reconnect reconciliation. Mock data is permitted
only for isolated UI component tests and storybook-style previews; the integrated
dashboard must consume authoritative backend API and socket events.
**Accept:** backend-down, active, and reconnect states render clearly with
game-styled visual feedback.

### P09.2 Agent management & status

Display creature agent cards with visual identity (species icon/avatar, name,
desk assignment). Distinguish static configuration from live runtime status.
Support create, edit, archive, start, and stop actions. Show server-confirmed
visual status badges (`working`, `idle`, `waiting`, `completed`, `error`),
associated task, and sanitized error messages. **Accept:** CRUD and agent
lifecycle actions operate reliably from UI against backend endpoints.

### P09.3 Reusable xterm terminal panel

Build reusable xterm.js terminal panel component usable both in the 2D
dashboard and later as an in-world 3D overlay. Support fit/resize, attaching
to existing backend sessions, ANSI/UTF-8 streaming, exit state rendering,
and explicit detach vs stop controls. Prevent global hotkeys from capturing
input while typing. Integrate with backend Socket.IO terminal transport
streaming real PTY output. **Accept:** mock and real CLI output stream
reliably; reopening panel does not duplicate output or processes.

### P09.4 Task board & manual task UI

Implement interactive task board (pending, running, completed, failed) with
task creation modal, agent/workspace selector, prompt preview, explicit
execution confirmation, and duplicate-submit prevention. Synchronize task
updates in real-time. **Accept:** full task assignment and lifecycle flow
works smoothly from UI to backend.

### P09.5 Hiring, settings & reusable interaction panels

Build dedicated creature hiring interface (species selection, personality/role,
workspace root, approved profile) and settings panel (workspace directories,
process limits, theme/sound toggles). Create standardized, reusable modal and
slide-over panel primitives that will be reused directly in the 3D office
HUD/interactions. **Accept:** hiring creates validated agents on the backend;
settings persist across reloads; notifications are actionable and deduplicated.
**Phase exit:** full core system operates via cartoon-game 2D dashboard as both
a standalone interface and the UI foundation for the 3D office.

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
