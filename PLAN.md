# AI Creature Office — Master Plan

Read this file and `IMPLEMENTATION_STATUS.md` every session, then read **only the first incomplete phase file** in `phases/`. The plan is split to avoid loading all detailed instructions into the coding agent's context each time.

## Goal
A local-first, single-player, playable first-person 3D AI office with a colorful cartoon/low-poly aesthetic. The player navigates an office environment in first person (WASD + mouse look), approaches creature employees at their workstations, inspects real coding-agent terminals, assigns tasks at workstations or a task board, and observes truthful real-time agent status. This is designed to feel like an interactive game world rather than a standard dashboard with an embedded 3D viewer. Multiplayer and cloud infrastructure are out of scope for the MVP.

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
- npm workspaces; TypeScript throughout (`client`, `server`, `shared`).
- Frontend: React + Vite, Three.js via React Three Fiber (R3F) and Drei, Rapier physics/collision (`@react-three/rapier`), and xterm.js terminal rendering.
- Visual style: Consistent vibrant cartoon/low-poly game art direction across the 2D dashboard, 3D environment, HUD, and overlay panels.
- Backend: Node.js + Express + Socket.IO; backend owns agent/task/process state and persistence.
- SQLite with migrations and repository/service boundaries.
- Deterministic mock process adapter first, then one allowlisted coding-agent CLI via `node-pty`.
- Zod validation at boundaries; unit/integration tests plus lint/typecheck/build scripts.
- Domain logic independence: The 3D world visualizes authoritative backend state and receives real terminal streams; it never acts as a second source of truth.
- Data fidelity: Mock data is restricted strictly to early UI component prototyping; all integrated views reflect real backend state.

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
| P09 | `phases/P09-2d-dashboard.md` | Cartoon-game 2D dashboard (navigation, agent management, task board, hiring, settings, reusable interaction panels) |
| P10 | `phases/P10-3d-graybox.md` | First Playable 3D Room milestone (R3F/Rapier, FPS camera, WASD, mouse look, pointer lock, collisions, cartoon/low-poly room geometry: walls, windows, plants, desks, lighting) |
| P11 | `phases/P11-interactions.md` | First-person interactions (crosshair, proximity, object highlighting, E-key prompts, creature/computer interaction, floating names, speech bubbles, Esc-to-close) |
| P12 | `phases/P12-world-backend.md` | Bind 3D office to backend (agent workstations, creature models, visual states: working/idle/waiting/completed/error) |
| P13 | `phases/P13-world-terminal.md` | Workstations & terminals (safe connection to real backend PTY/socket, truthful output/input, honest reconnect/error handling) |
| P14 | `phases/P14-hiring-customization.md` | In-world & dashboard hiring, appearance customization, workspace assignment |
| P15 | `phases/P15-github-optional.md` | Optional GitHub issues/PR integration |
| P16 | `phases/P16-polish-accessibility.md` | Polish (cartoon creature assets, animations, sound FX, lighting, rendering performance, usability & 2D fallback) |
| P17 | `phases/P17-delivery.md` | Clean checkout, acceptance testing across 2D and 3D game loops, documentation |
| P18 | `phases/P18-multi-room-expansion.md` | Multi-Room Office Expansion (4 interconnected rooms, day/night cycle, server telemetry, waypoint nav) |
| P19 | `phases/P19-breakroom-tv.md` | Breakroom TV & CCTV (multi-channel broadcast, live surveillance, spatial audio, creature reactions) |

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
