# AI Creature Office — Master Plan & Architecture

## Goal
A local-first, single-player, playable first-person 3D AI office with a cel-shaded cartoon/low-poly aesthetic. The player navigates a 5-zone office environment in first person (WASD + mouse look), approaches creature employees at their workstations, inspects real coding-agent terminals, assigns tasks at workstations or a task board, customizes creature wearables and desk decor, and observes truthful real-time agent status. Multiplayer and cloud infrastructure are out of scope for the local MVP.

## Architecture
- **Monorepo:** npm workspaces with TypeScript throughout (`client`, `server`, `shared`).
- **Frontend:** React + Vite, Three.js via React Three Fiber (R3F) and Drei, Rapier 3D physics/collision (`@react-three/rapier`), and xterm.js terminal rendering.
- **Visual Style:** Unified 2-tone cel-shaded cartoon/low-poly art direction (`toonStyle.tsx`, `#3a332c` ink outlines, `SoftBoxGeometry`) across the 3D environment, HUD, 2D dashboard, and overlay panels.
- **Backend:** Node.js + Express + Socket.IO; backend owns authoritative agent, task, desk, and process state.
- **Persistence:** SQLite (`better-sqlite3`, WAL mode) with versioned transactional migrations and repository/service boundaries.
- **Process Execution:** Deterministic mock process adapter for offline testing, plus allowlisted real coding-agent CLI (`antigravity` / `agy`) via `node-pty` (ConPTY on Windows).
- **Validation & Testing:** Zod validation at all REST/Socket/config boundaries; Vitest unit/integration/3D scene tests plus `lint`, `typecheck`, and `build` quality gates.
- **Truthful Visualization:** The 3D world visualizes authoritative backend state and receives real terminal streams; it never acts as a second source of truth or fabricates simulated progress.

## Phase Roadmap (Completed)
All planned phases (`P00`–`P21`) and post-P21 facility/UX enhancements are implemented. See [`IMPLEMENTATION_STATUS.md`](./IMPLEMENTATION_STATUS.md) for the verified milestone log.

| Phase | Scope | Status |
|---|---|---|
| **P00** | Repo inspection, npm workspaces, TypeScript/ESLint/Vitest foundation | Complete |
| **P01** | Express app/server split, errors/logging, Socket.IO, graceful shutdown | Complete |
| **P02** | SQLite WAL database, migrations, repositories, versioned config | Complete |
| **P03** | Agent domain model, state transitions, workspace validation, `/api/agents` | Complete |
| **P04** | Process adapter interface, deterministic `MockProcessAdapter`, `ProcessManager` | Complete |
| **P05** | Bounded terminal ring buffer, `TerminalSessionManager`, Socket.IO streaming | Complete |
| **P06** | Allowlisted real CLI (`antigravity` / `agy`) via `node-pty`, startup reconciliation | Complete |
| **P07** | Manual tasks, deterministic prompt preview & confirmation gate, execution | Complete |
| **P08** | Backend hardening, security/resource tests, `docs/backend.md` | Complete |
| **P09** | Cartoon-game 2D dashboard, xterm.js terminal panel, Task Board, Hiring, Settings | Complete |
| **P10** | First Playable 3D Room (R3F/Rapier, FPS camera, WASD, pointer lock, collisions) | Complete |
| **P11** | First-person interactions (raycast crosshair, `[E]` prompts, highlights, Esc flow) | Complete |
| **P12** | Bind 3D office to backend (desks, creature models, 5 truthful visual states) | Complete |
| **P13** | In-world workstations & safe terminal connection (attach/detach, reconnect) | Complete |
| **P14** | Hiring, species/appearance catalog, safe reassignment & archiving | Complete |
| **P15** | Optional GitHub integration (repos, issues, PRs, reviewed issue-to-task import) | Complete |
| **P16** | Cartoon polish, procedural Web Audio engine, lighting, accessibility, 2D fallback | Complete |
| **P17** | Clean checkout, DB CLI, 12-scenario failure matrix, acceptance & demo docs | Complete |
| **P18** | Multi-room expansion (4 indoor rooms, day/night cycle, server telemetry, A* nav) | Complete |
| **P19** | Breakroom TV (CCTV, news, Lo-Fi media), spatial audio, creature TV reactions | Complete |
| **P20** | Conference whiteboard, room-aware acoustic dampening, outdoor rooftop patio | Complete |
| **P21** | Creature wearables (`WardrobePanel`) & desk accessories (`DeskDecoratorPanel`) | Complete |
| **Post-P21** | Autonomous Cat Pet, Breakroom Arcades, Live 3D Monitor Terminals, Model/Effort Selection, RGB Lights, Office Lo-Fi Speakers, Server Room PIN/NOC/Cooling | Complete |

## Security and Reliability Rules
- Bind to loopback (`127.0.0.1`) by default; do not expose to LAN/internet by default.
- Never execute arbitrary shell commands derived from tasks, issues, model output, or UI input.
- Use allowlisted executable profiles and validated `string[]` argument construction; never concatenate untrusted strings into shell commands.
- Ensure resolved workspace paths remain inside configured `allowedWorkspaceRoots` (`fs.realpathSync` canonical check).
- Do not disable provider approval/safety controls or silently grant broad permissions.
- Bound process count, output buffers (`BoundedOutputBuffer`), payload sizes, input rates, timeouts, and retained history.
- Keep credentials out of source control; redact secrets from logs and public config responses.
- Tests default to mock mode; real-provider tests (`RUN_REAL_CLI_TESTS=1`) require an explicit disposable workspace.

## Cross-Cutting Contracts & Quality Gates
- **Core Records (`@creature/shared`):** `AgentConfig`, `AgentRuntimeState`, `Task`, `TaskAttempt`, `Desk`, `AppConfig`, `SystemMetrics`, `CreatureWearables`, `DeskAccessories`.
- **Visual & Interaction Abstractions:** `VisualAgentStatus` (`working` | `idle` | `waiting` | `completed` | `error`), `InteractableTarget`, `OverlayState` (`Escape` releases pointer lock and restores world controls on close).
- **API & Socket Invariants:** Use `{ code, message, requestId }` error payloads; `terminal:attach` never spawns; `terminal:detach` never stops; reconnect fetches `state:snapshot` and re-attaches cleanly.
- **Root Commands:** `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run db:migrate`, `npm run db:reset`.
