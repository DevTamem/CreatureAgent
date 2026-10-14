# AI Creature Office — Master Plan

Read this file and `IMPLEMENTATION_STATUS.md` every session, then read **only the first incomplete phase file** in `phases/`. The plan is split to avoid loading all detailed instructions into the coding agent's context each time.

## Goal
A local-first, single-player, first-person 3D office where the player walks between creature employees, inspects coding-agent terminals, assigns tasks, and sees accurate status. Multiplayer and cloud infrastructure are out of scope for the MVP.

## Session workflow
1. Read `PLAN.md` and `IMPLEMENTATION_STATUS.md`.
2. Inspect the repo, Git status, existing code, scripts and tests.
3. Read only the first incomplete phase document.
4. Implement only that phase and its acceptance criteria.
5. Run relevant tests and fix regressions; report only checks actually run.
6. Review the diff for secrets, accidental deletions and unrelated changes.
7. Update `IMPLEMENTATION_STATUS.md` with results, blockers and the exact next action.
8. Commit verified changes if appropriate, report, and stop.

If status and repository disagree, the repository is the source of truth. Preserve correct partial work and do not silently change scope or architecture.

## Architecture
- npm workspaces; TypeScript throughout.
- Frontend: React + Vite, Three.js via React Three Fiber and Drei, Rapier collision/physics, xterm.js terminal rendering.
- Backend: Node.js + Express + Socket.IO; backend owns agent/task/process state and persistence.
- SQLite with migrations and repository/service boundaries.
- Deterministic mock process adapter first, then one allowlisted coding-agent CLI via `node-pty`.
- Zod validation at boundaries; unit/integration tests plus lint/typecheck/build scripts.
- Keep domain logic independent of 3D. The office visualizes backend state, never acts as a second source of truth.

## Required order
| Phase | File | Goal |
|---|---|---|
| P00 | `phases/P00-foundation.md` | Repo inspection, workspace foundation, quality gates |
| P01 | `phases/P01-backend-skeleton.md` | HTTP API, errors/logging, Socket.IO, shutdown |
| P02 | `phases/P02-database-config.md` | SQLite, migrations, repositories, config |
| P03 | `phases/P03-agent-domain.md` | Agent model, transitions, service/API |
| P04 | `phases/P04-process-adapter.md` | Mock process adapter and lifecycle |
| P05 | `phases/P05-terminal-sessions.md` | Bounded terminal output and socket transport |
| P06 | `phases/P06-real-cli.md` | One allowlisted real CLI and safe process handling |
| P07 | `phases/P07-tasks.md` | Task creation, prompt preview, execution coordination |
| P08 | `phases/P08-backend-hardening.md` | Security/resource tests and backend docs |
| P09 | `phases/P09-2d-dashboard.md` | Functional 2D dashboard and terminal/task UI |
| P10 | `phases/P10-3d-graybox.md` | First-person office, controls, collision |
| P11 | `phases/P11-interactions.md` | Proximity, input ownership, interaction registry |
| P12 | `phases/P12-world-backend.md` | Persisted desks, agent mapping, visible status |
| P13 | `phases/P13-world-terminal.md` | Correct in-world terminal open/reconnect/close |
| P14 | `phases/P14-hiring-customization.md` | Hire, customize, archive, reassign |
| P15 | `phases/P15-github-optional.md` | Optional GitHub issues/PR integration |
| P16 | `phases/P16-polish-accessibility.md` | Polish, accessibility, feedback, performance |
| P17 | `phases/P17-delivery.md` | Clean checkout, acceptance, documentation |

Do not skip ahead to 3D. A usable 2D dashboard is an essential fallback and helps diagnose backend behavior. P15 is optional and must not block the MVP.

## Security and reliability
- Bind to loopback by default; do not expose to LAN/internet by default.
- Never execute arbitrary shell commands derived from tasks, issues, model output or UI input.
- Use allowlisted executable profiles and validated argument construction; never concatenate untrusted strings into shell commands.
- Ensure resolved workspace paths remain inside configured allowed roots.
- Do not disable provider approval/safety controls or silently grant broad permissions.
- Bound process count, output buffers, payload sizes, timeouts and retained history.
- Handle spawn errors, crashes, shutdown, reconnects and stale processes.
- Keep credentials out of source control; do not log secrets or sensitive prompts.
- Tests default to mock mode; real-provider tests require an explicit disposable workspace.
- Never run destructive Git commands or overwrite user data without explicit permission.

## Shared contracts
Validate API/socket payloads at boundaries; centralize agent/task transitions; let the backend own persisted state; stream terminal output in bounded chunks with reconnect support; reflect backend-confirmed status only; preserve a 2D path for essential actions.

## MVP complete when
A fresh checkout can install, configure, test and run locally using documented commands. The player can walk around the office, interact with desks/creatures, create and assign a task, start/stop an agent, inspect live terminal output, reconnect, and see persisted status after restart. Mock mode needs no provider credentials. Security and acceptance checks pass. GitHub integration is optional.

## Standard coding-agent prompt
> Read `PLAN.md` and `IMPLEMENTATION_STATUS.md`. Identify the first incomplete phase and read **only** its matching file in `phases/`. Inspect existing code before editing. Implement only that phase and its acceptance criteria. Run relevant tests, fix regressions, and update `IMPLEMENTATION_STATUS.md` with actual results and the exact next action. Do not read future phase files unless a necessary interface decision requires it. Do not implement future phases. Commit verified changes if appropriate, report what was done, and stop.

## Token-saving rule
Do not automatically load every phase file into context. Keep the root plan and status concise; load one detailed phase at a time.
