# 🏢 AI Creature Office

<div align="center">

![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue?logo=typescript)
![Node.js](https://img.shields.io/badge/Node.js-LTS%20%3E%3D20-green?logo=node.js)
![React](https://img.shields.io/badge/React-19.3-61dafb?logo=react)
![Three.js](https://img.shields.io/badge/Three.js-0.186-black?logo=three.js)
![Rapier 3D](https://img.shields.io/badge/Rapier_3D-Wasm%20Physics-orange)
![SQLite](https://img.shields.io/badge/SQLite-WAL%20Mode-003B57?logo=sqlite)
![Vitest](https://img.shields.io/badge/Vitest-42%20Suites%20%2F%20298%20Passed-729B1B?logo=vitest)
![Status](https://img.shields.io/badge/Phases%2000--17-100%25%20Completed-brightgreen)

**A local-first, playable first-person 3D AI office with a vibrant low-poly cartoon aesthetic.**<br/>
*Walk up to AI creatures at their desks, assign coding tasks, inspect live ConPTY terminals, and monitor truthful agent execution in real time.*

[🎮 Controls](#-controls-quick-reference) • [🚀 Quickstart](#-quickstart-guide) • [✨ Features](#-features--core-capabilities) • [🏗️ Architecture](#️-architecture--data-flow) • [🔌 API Reference](#-api--socketio-specification) • [🔮 Future Roadmap](#-future-improvements--roadmap)

</div>

---

> [!NOTE]
> ### 🔮 Project Status & Future Evolution Notice
> **All 18 core planned phases (P00 through P17) are 100% implemented, tested, and verified.**
> 
> However, **AI Creature Office** is an active, living project! As modern AI agent capabilities, browser 3D graphics, and local developer workflows rapidly evolve, **there will be ongoing improvements, features, visual enhancements, and architectural expansions in the future.**
> 
> Check out the [🔮 Future Improvements & Roadmap](#-future-improvements--roadmap) section to see upcoming ideas such as multi-agent team swarms, multi-room office expansions, additional CLI profiles (Claude Code, Codex), persistent replay scrubbers, and customized creature accessories. Feedback, ideas, and contributions are warmly welcomed!

---

## 📑 Table of Contents

- [🏢 AI Creature Office Overview](#-ai-creature-office)
- [✨ Features & Core Capabilities](#-features--core-capabilities)
  - [1. Playable 3D Cartoon World & Physics](#1-playable-3d-cartoon-world--rapier-physics)
  - [2. Backend-Bound Workstations & Visual States](#2-backend-bound-workstations--truthful-states)
  - [3. Cartoon Creature Species & Expressions](#3-cartoon-creature-species--expressive-animations)
  - [4. In-World Workstation Computer Terminals](#4-in-world-workstation-computer-terminals)
  - [5. Desk-Side Hiring & Customization Studio](#5-desk-side-hiring-customization--safe-reassignment)
  - [6. Task Board, Prompt Preview & Confirmation Gate](#6-task-board-prompt-preview--confirmation-gate)
  - [7. Optional GitHub Integration](#7-optional-github-issues--pr-integration)
  - [8. Procedural Web Audio Engine & Accessibility](#8-procedural-web-audio-engine--accessibility)
  - [9. Dual Agent Execution Engines](#9-dual-agent-execution-engines)
  - [10. Local-First Persistence & Self-Healing Startup](#10-local-first-persistence--self-healing-startup)
- [🎮 Controls Quick Reference](#-controls-quick-reference)
- [🏗️ Architecture & Data Flow](#️-architecture--data-flow)
- [🛠️ Complete Tech Stack](#️-complete-tech-stack)
- [🚀 Quickstart Guide](#-quickstart-guide)
- [🔌 API & Socket.IO Specification](#-api--socketio-specification)
- [🦊 Creature Species Catalog](#-creature-species-catalog)
- [🛡️ Security Boundaries & Hardening](#️-security-boundaries--hardening)
- [🔮 Future Improvements & Roadmap](#-future-improvements--roadmap)
- [🧪 Verification & Quality Gates](#-verification--quality-gates)
- [📖 Documentation Index](#-documentation-index)

---

## ✨ Features & Core Capabilities

AI Creature Office replaces detached web dashboards with an embodied, immersive virtual workspace. Every interaction in the 3D office is strictly anchored to truthful backend processes—no fake animations or fabricated states.

<details open>
<summary><b>1. Playable 3D Cartoon World & Rapier Physics</b> <i>(Click to collapse/expand)</i></summary>

- **First-Person Exploration:** Smooth FPS traversal (`WASD` / Arrow keys) with pointer-lock mouse look and pitch/yaw clamping.
- **Rapier 3D WebAssembly Physics:** Full rigid-body physics simulation using character capsule controller, cuboid colliders for interior walls, wooden furniture, and solid boundary collision.
- **Charming Stylized Environment:** Wooden floorboards and baseboards, sunny windows, entrance doorway, potted plants, a solid east-wall bookshelf, wall-mounted task board, and a real-time animated analog wall clock synced to system time.
- **Lighting & Contact Shadows:** Warm directional sunlight, soft ambient bounce lighting, and procedural contact shadows under desks and chairs.
- **Developer & Accessibility Tools:** Press `[F3]` to toggle physics wireframes in real time. Automatic headless WebGL fallback (`WorldFallback`) ensures 100% UI functionality even on machines without GPU acceleration.
</details>

<details open>
<summary><b>2. Backend-Bound Workstations & Truthful States</b> <i>(Click to collapse/expand)</i></summary>

- **Dynamic Layout Restoration:** Workstations are restored directly from SQLite `Desk[]` records (`desk-1` through `desk-6`) on startup.
- **Occupancy Visualization:** Vacant desks render clean surfaces and dark monitors (`lit: false`). Occupied desks seat their assigned creature facing the workstation screen.
- **Five Truthful Visual Postures:** Zero synthetic simulation. The creature's physical posture and screen state strictly reflect the backend process and task state:
  - 🟢 **`idle`:** Relaxed posture, playful screen wallpaper, subtle `"Ready"` bubble.
  - 🔵 **`working`:** Active typing posture, illuminated screen with animated scrolling code shimmer, pulsing overhead activity indicator.
  - 🟡 **`waiting`:** Questioning head tilt, waiting prompt cursor, speech bubble displaying exact blocked reason (e.g. prompt confirmation needed).
  - 🌟 **`completed`:** Cheerful celebration posture, celebratory star indicator, task complete banner on screen.
  - 🔴 **`error`:** Alerted posture, warning indicator, screen alert stripe, sanitized error speech bubble.
- **Bidirectional Synchronization:** Moving an agent in the 2D dashboard instantly repositions them in the 3D office, and vice-versa.
</details>

<details open>
<summary><b>3. Cartoon Creature Species & Expressive Animations</b> <i>(Click to collapse/expand)</i></summary>

- **Seven Hand-Crafted Low-Poly Species:**
  - 🦊 **Fox (`species-fox`):** Sharp triangular ears, bushy tail, nimble stance.
  - 🦉 **Owl (`species-owl`):** Horned feather tufts, curved wings, curious wide-eyed gaze.
  - 🦦 **Otter (`species-otter`):** Rounded ears, sleek tail, playful builder energy.
  - 🐉 **Dragon (`species-dragon`):** Horns, spined tail, wings, focused intensity.
  - 🦫 **Capybara (`species-capybara`):** Gentle rounded ears, serene posture, signature yellow yuzu fruit perched on head.
  - 🦎 **Axolotl (`species-axolotl`):** External gill frills, finned tail, cheerful pastel aesthetic.
  - 👾 **Sprite (`default`):** Antenna communicator with pulsing emissive orb.
- **Procedural Micro-Animations:** Periodic synchronized eyelid blinking across all states, gentle breathing idle bob, working eye squint and paw typing, conversational speech bubbles, and celebration star bounces.
- **Color Customization:** Rich vibrant palettes (amber, arctic, golden, coral, crimson, sakura, and more).
</details>

<details>
<summary><b>4. In-World Workstation Computer Terminals</b> <i>(Click to expand)</i></summary>

- **Walk-Up Terminal Access:** Walk up to any desk and press `[E]` to slide open an interactive full-fidelity terminal powered by `@xterm/xterm` and `@xterm/addon-fit`.
- **Keyboard Isolation:** While typing in the terminal, keyboard inputs (`WASD`, hotkeys) are isolated to the terminal session so you never accidentally move your character.
- **Clean Escape & Pointer Recovery:** Pressing `[Escape]` detaches the terminal viewer without stopping background agent execution and immediately presents a focusable prompt to re-engage pointer lock.
- **Live ConPTY Streaming:** Connected via Socket.IO with sequence-deduplicated history, monotonic sequence numbers, 4KB chunking, and rate limiting (100 inputs/sec).
- **Process Status Telemetry:** Live process runtime counter, truthful status badges (`running`, `exited`, `crashed`, `stopped`), exit code banners, and auto-reconnect reconciliation.
</details>

<details>
<summary><b>5. Desk-Side Hiring, Customization & Safe Reassignment</b> <i>(Click to expand)</i></summary>

- **In-World Recruitment:** Press `[E]` on any unoccupied desk to open the Creature Hiring Studio pre-selected to that desk.
- **Strict Catalog Validation:** Species, color variants, and tool profiles are validated against `CREATURE_SPECIES_CATALOG` (`shared/src/creatures/species.ts`), rejecting arbitrary file paths or malformed configurations.
- **Safe Archival & Displacement Guards:** If you reassign or archive an agent currently running a task, the system requires explicit user confirmation, halts running processes cleanly, and reconciles interrupted tasks to prevent orphaned OS processes.
</details>

<details>
<summary><b>6. Task Board, Prompt Preview & Confirmation Gate</b> <i>(Click to expand)</i></summary>

- **Interactive Kanban Board:** Wall-mounted in 3D (press `[E]` to view) and available as a dedicated tab in the 2D Dashboard. Tasks transition through `backlog` ➔ `ready` ➔ `in_progress` ➔ `review` ➔ `done`.
- **Prompt Preview:** View rendered agent prompt templates with parameter substitutions before execution.
- **Safety Confirmation Gate:** Real coding CLI profiles (`agy`) enforce a strict manual confirmation step (`TASK_UNCONFIRMED` error code) before spawning host processes.
- **Attempt Tracking & History:** Full record of run attempts, timestamps, exit codes, and sanitized failure reasons persisted in SQLite.
</details>

<details>
<summary><b>7. Optional GitHub Issues & PR Integration</b> <i>(Click to expand)</i></summary>

- **Zero-Setup Optional Mode:** The entire office works 100% offline with manual tasks. GitHub integration is entirely optional.
- **Safe Repository Linking:** Connect repositories via `owner/repo` or HTTPS URLs. Access tokens are kept strictly server-side and never returned in plaintext to the browser (`hasGithubToken: boolean`).
- **Issue & PR Browser:** Paginated issue and pull request browsing with TTL caching, manual refresh, and typed error handling (rate-limiting, auth errors, network failures).
- **Import as Task:** Convert GitHub issues into agent tasks with automatic safety warnings for untrusted external prompt content.
</details>

<details>
<summary><b>8. Procedural Web Audio Engine & Accessibility</b> <i>(Click to expand)</i></summary>

- **100% Procedural Synthesizer:** Built natively with the browser Web Audio API (`AudioContext`). Zero external MP3/WAV assets or network bandwidth needed:
  - 👟 Soft footstep clicks during player locomotion.
  - 🖱️ UI pops and hover clicks on interactables.
  - ⌨️ Subtle ambient keyboard typing clicks near working desks.
  - 🔔 Cheerful musical chimes for task completion, waiting prompts, and error alerts.
- **Audio Controls:** Master volume slider and one-click mute in both Settings and the 3D HUD (persisted in `localStorage`).
- **Accessibility (a11y):** WCAG high-contrast text and icons on all badges, prominent focus-visible rings for keyboard-only navigation, and respect for `prefers-reduced-motion` and `prefers-contrast`.
</details>

<details>
<summary><b>9. Dual Agent Execution Engines</b> <i>(Click to expand)</i></summary>

- **1. Deterministic Mock Adapter (`profileId: "mock"`):**
  - Works anywhere, offline, with zero installation.
  - Interactive terminal simulation: responds to `echo <text>`, `need_input`, `hang`, `exit <code>`, `crash`.
  - Deterministic automated task scenarios (`controlled_output`, `needs_input`, `success`, `nonzero_exit`, `crash`).
- **2. Real ConPTY Google Antigravity Adapter (`profileId: "antigravity"`):**
  - Spawns the authentic `agy` CLI (v1.4.0) via `node-pty` using Windows native ConPTY or Unix pseudoterminals.
  - Strict workspace boundary confinement (`fs.realpathSync` validation).
  - Environment variable sanitization (stripping dangerous host variables).
  - Discrete argument vectors (zero shell string concatenation).
</details>

<details>
<summary><b>10. Local-First Persistence & Self-Healing Startup</b> <i>(Click to expand)</i></summary>

- **High-Performance SQLite with WAL Mode:** Fast synchronous queries via `better-sqlite3` with Write-Ahead Logging (`PRAGMA journal_mode = WAL`) and foreign key constraints enabled.
- **Versioned Transactional Migrations:** Numbered migrations (`001_initial_schema.ts` through `004_github_integration.ts`) tracked in `schema_migrations`.
- **Automatic Startup Crash Reconciliation:** If the server is killed or machine reboots while agents are `working` or tasks are `in_progress`, server startup automatically detects stale states, marks interrupted tasks as `interrupted`, transitions agents to `idle`, and ensures zero ghost processes linger.
- **Dedicated CLI Tools:** Includes `npm run db:migrate` and `npm run db:reset` scripts for clean developer automation.
</details>

---

## 🎮 Controls Quick Reference

| Action | Key / Input | Notes |
|---|---|---|
| **Move Around** | `W`, `A`, `S`, `D` / Arrow Keys | Walks with procedural audio footsteps |
| **Look Around** | Mouse Move | Engages pointer lock |
| **Interact / Open** | `E` or Left Click | Raycasts up to 2.5m at desks, computers, creatures, or task board |
| **Release Mouse / Close UI** | `Escape` | Closes terminal or modal dialog; detaches terminal viewer cleanly |
| **Re-engage Pointer Lock** | Click anywhere or press `Enter`/`Space` | Auto-focuses "Click to look around" prompt |
| **Toggle Physics Wireframe** | `F3` | Displays Rapier 3D colliders in real time |
| **Adjust Audio Volume** | HUD Slider or Settings | Persisted procedural synthesizer volume |
| **Toggle Audio Mute** | HUD Mute Button | Instantly silences all sound effects |
| **Adjust Mouse Sensitivity** | HUD Slider | Customizable look sensitivity |

---

## 🏗️ Architecture & Data Flow

AI Creature Office is organized as a clean TypeScript npm workspace monorepo:

```text
├── shared/     # Universal Zod schemas, TypeScript contracts, species catalog, pure state machines
├── server/     # Express REST API, SQLite database (WAL), Socket.IO server, process adapters
├── client/     # React 19 + Vite, Three.js / R3F / Rapier 3D world, xterm.js, Web Audio engine
├── docs/       # Backend reference, 3D conventions, CLI profiles, acceptance tests, demo script
└── phases/     # Comprehensive specifications for Phases 00 through 17
```

### End-to-End System Flow

```text
┌──────────────────────────────────────────────────────────────────────────────────┐
│                           FRONTEND (@creature/client)                            │
│  ┌───────────────────────────────────┐    ┌───────────────────────────────────┐  │
│  │    3D Low-Poly Office (R3F)       │    │    2D Cartoon Command Dashboard   │  │
│  │ • Rapier 3D Physics Character     │    │ • Overview HUD & Office Metrics   │  │
│  │ • Workstation Desks & Creatures   │◄──►│ • Task Kanban Board & Preview     │  │
│  │ • Proximity Raycast Targeting     │    │ • Creature Hiring & Customization │  │
│  │ • Slide-Over xterm.js Terminal    │    │ • GitHub Issues & Pull Requests   │  │
│  └─────────────────┬─────────────────┘    └─────────────────┬─────────────────┘  │
│                    └───────────────────────┬────────────────┘                    │
│                                            ▼                                     │
│               CreatureApiClient (REST)  +  SocketConnectionManager (WS)           │
└────────────────────────────────────────────┼─────────────────────────────────────┘
                                             │ HTTP (/api/*) & WebSocket (127.0.0.1:3001)
                                             ▼
┌──────────────────────────────────────────────────────────────────────────────────┐
│                      SHARED CONTRACTS (@creature/shared)                         │
│         Zod Boundary Schemas • Finite State Machines • Species Catalog           │
└────────────────────────────────────────────┼─────────────────────────────────────┘
                                             ▼
┌──────────────────────────────────────────────────────────────────────────────────┐
│                           BACKEND (@creature/server)                             │
│  ┌──────────────────┐  ┌──────────────────┐  ┌────────────────────────────────┐  │
│  │   AgentService   │  │   TaskService    │  │   TerminalSessionManager       │  │
│  │ • Desk binding   │  │ • Prompt preview │  │ • BoundedOutputBuffer (256KB)  │  │
│  │ • Lifecycle FSM  │  │ • Confirm gate   │  │ • Multi-viewer attach/detach   │  │
│  │ • Self-healing   │  │ • Attempt store  │  │ • Monotonic sequence streaming │  │
│  └────────┬─────────┘  └────────┬─────────┘  └───────────────┬────────────────┘  │
│           └─────────────────────┼────────────────────────────┘                   │
│                                 ▼                                                │
│  ┌─────────────────────────────────────────┐   ┌──────────────────────────────┐  │
│  │             ProcessManager              │   │   SQLite Database (WAL Mode) │  │
│  │ • Concurrency limiter (max: 4)          │   │ • schema_migrations tracker  │  │
│  │ • Workspace realpath traversal guard    │   │ • settings, agents, desks,   │  │
│  │ • MockProcessAdapter (deterministic)    │   │   tasks, attempts, repos     │  │
│  │ • PtyProcessAdapter (node-pty / agy)    │   │ • Stale state reconciliation │  │
│  └─────────────────────────────────────────┘   └──────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────────────────┘
```

---

## 🛠️ Complete Tech Stack

| Layer | Technology | Version | Purpose in Project |
|---|---|---|---|
| **Frontend UI** | **React** | `^19.3.1` | Component UI for 2D dashboard, slide-over terminals, modal sheets |
| **3D Rendering** | **Three.js** | `^0.186.1` | WebGL rendering, stylized cartoon materials, low-poly procedural geometries |
| **R3F Ecosystem** | **React Three Fiber** | `^9.8.2` | Declarative scene graph composition inside React component tree |
| **R3F Helpers** | **@react-three/drei** | `^10.7.9` | Billboard speech bubbles, name tags, camera abstractions |
| **Physics** | **Rapier 3D** | `^2.2.0` | Real-time WebAssembly physics (character controller, colliders, raycasting) |
| **Terminal** | **@xterm/xterm** | `^6.0.0` | Full ANSI/UTF-8 terminal emulator canvas in browser |
| **Terminal Fit** | **@xterm/addon-fit** | `^0.11.0` | Dynamic terminal canvas resize handling on container changes |
| **Audio** | **Web Audio API** | Native Browser | 100% procedural sound synthesis (footsteps, typing, chimes, UI clicks) |
| **WebSockets** | **Socket.IO Client** | `^4.8.4` | Low-latency bidirectional terminal streaming and reactive office snapshots |
| **Bundler** | **Vite** | `^8.3.4` | Fast development server and production bundler with manual vendor chunking |
| **Server** | **Node.js LTS** | `>=20.0.0` | Modern ESM runtime (`"type": "module"`) |
| **REST API** | **Express** | `^5.3.0` | REST API routes for agents, desks, tasks, config, and GitHub |
| **PTY Bridge** | **node-pty** | `^1.1.0` | Real OS pseudoterminal spawning with native Windows ConPTY support |
| **Database** | **better-sqlite3** | `^13.0.3` | High-performance synchronous SQLite with WAL mode & migrations |
| **Validation** | **Zod** | `^3.24.2` | Runtime type safety and schema validation across client, server, and shared |
| **Testing** | **Vitest** | `^5.0.4` | Lightning-fast unit, integration, and UI test execution across monorepo |
| **Code Quality**| **ESLint** | `^9.20.1` | Flat config enforcing strict TypeScript quality across all workspaces |

---

## 🚀 Quickstart Guide

### Zero Local-Only File Requirement
The project is built to clone and run cleanly from the repository lockfile without requiring pre-existing `.env` files, databases, or manual workspace directory creation.

### 1. Clone & Install
```bash
git clone https://github.com/your-username/creature-agent.git
cd creature-agent
npm ci
```

### 2. Initialize Database & Workspaces
```bash
# Runs versioned transactional migrations and seeds default desks (desk-1..desk-6)
npm run db:migrate
```
*(Note: Migrations also run automatically and idempotently whenever the backend server starts).*

### 3. Build & Typecheck
```bash
npm run build
npm run typecheck
```

### 4. Start the Application
Run server and client concurrently in two terminal windows:

- **Terminal 1 (Backend Server — `http://127.0.0.1:3001`):**
  ```bash
  npm run dev -w @creature/server
  ```
- **Terminal 2 (Frontend Client — `http://127.0.0.1:5173`):**
  ```bash
  npm run dev -w @creature/client
  ```

Open your browser at **`http://localhost:5173`** and click **🎮 3D Office** to enter!

---

## 🔌 API & Socket.IO Specification

<details>
<summary><b>View Complete REST API Reference (`/api/*`)</b> <i>(Click to expand)</i></summary>

All endpoints return JSON. Failed requests return a normalized error shape (`ApiErrorSchema`):
```json
{
  "code": "TASK_UNCONFIRMED",
  "message": "Task prompt has not been confirmed for execution.",
  "requestId": "req_1719283910_abc123"
}
```

| Method | Path | Description | Safety / Details |
|---|---|---|---|
| `GET` | `/api/health` | Health check endpoint | Returns `{ status: "ok", timestamp }` |
| `GET` | `/api/config` | Read runtime settings | Returns `{ port, allowedWorkspaceRoots, hasGithubToken, ... }` |
| `PUT` | `/api/config` | Update settings & GitHub token | Token is write-only, never returned in plaintext |
| `GET` | `/api/desks` | List all office desks | Returns 6 seeded desks with occupancy info |
| `POST` | `/api/desks` | Create / register a desk | Coordinates bounded to room limits |
| `GET` | `/api/agents` | List all hired creatures | Includes species, color, desk, and runtime state |
| `POST` | `/api/agents` | Hire a new creature agent | Validates against `CREATURE_SPECIES_CATALOG` |
| `GET` | `/api/agents/:id` | Get agent details by ID | Returns agent model and process state |
| `PATCH` | `/api/agents/:id` | Update creature appearance/desk | Safe reassignment halts active work cleanly |
| `POST` | `/api/agents/:id/archive` | Archive creature (alias: `DELETE`) | Reconciles active task; halts running process |
| `POST` | `/api/agents/:id/start` | Launch creature process | Enforces concurrency limit (`max: 4`) |
| `POST` | `/api/agents/:id/stop` | Terminate running process | Sends `SIGTERM` / `SIGKILL` cleanup |
| `POST` | `/api/agents/:id/stdin` | Send raw input to terminal | Max 4096 characters per request |
| `POST` | `/api/agents/:id/resize` | Resize terminal columns/rows | Values bounded between 1 and 500 |
| `GET` | `/api/tasks` | List all tasks | Filterable by status and assigned agent |
| `POST` | `/api/tasks` | Create a new task | Enters `backlog` state |
| `GET` | `/api/tasks/:id` | Get task by ID | Full task lifecycle and attempt records |
| `POST` | `/api/tasks/:id/assign` | Assign task to creature | Associates task with target agent |
| `GET` | `/api/tasks/:id/preview-prompt` | Preview rendered prompt | Shows template substitutions before running |
| `POST` | `/api/tasks/:id/confirm-prompt` | Confirm prompt for execution | Unlocks the execution safety gate |
| `POST` | `/api/tasks/:id/execute` | Start task execution | Requires prior prompt confirmation |
| `POST` | `/api/tasks/:id/cancel` | Cancel active task | Halts child process; sets status `interrupted` |
| `POST` | `/api/tasks/:id/retry` | Retry failed task | Increments retry counter and resets status |
| `GET` | `/api/tasks/:id/attempts` | Get execution history | Persisted timestamps, exit codes, and errors |
| `GET` | `/api/github/repositories` | List linked GitHub repos | Safe metadata; tokens held securely server-side |
| `POST` | `/api/github/repositories` | Link a GitHub repository | Accepts `owner/repo` or HTTPS Git URLs |
| `DELETE` | `/api/github/repositories/:id` | Unlink repository | Cleans up linked records |
| `GET` | `/api/github/repositories/:id/issues` | Fetch open GitHub issues | TTL cached with manual refresh support |
| `GET` | `/api/github/repositories/:id/pulls` | Fetch open Pull Requests | TTL cached with pagination |
| `POST` | `/api/github/repositories/:id/issues/:issueNumber/import` | Import issue into task queue | Prepends untrusted content safety prompts |
</details>

<details>
<summary><b>View Socket.IO Real-Time Event Protocol</b> <i>(Click to expand)</i></summary>

The client and server maintain real-time synchronization over Socket.IO:

| Event Name | Direction | Payload | Description |
|---|---|---|---|
| `state:snapshot` | Both | `OfficeStateSnapshot` | Full synchronized snapshot of all agents, desks, and tasks |
| `agent:state` | Server ➔ Client | `{ agentId, state, processState }` | Pushed immediately when creature posture changes |
| `task:state` | Server ➔ Client | `{ taskId, status, agentId }` | Pushed immediately when task advances |
| `terminal:attach` | Client ➔ Server | `{ agentId }` | Browser joins viewer room for specified creature |
| `terminal:detach` | Client ➔ Server | `{ agentId }` | Browser leaves viewer room (does NOT stop process) |
| `terminal:attached` | Server ➔ Client | `{ agentId, history, processState }` | Delivers recent scrollback buffer on join |
| `terminal:output` | Server ➔ Client | `{ agentId, data, seq }` | Monotonic 4KB UTF-8 terminal chunk stream |
| `terminal:input` | Client ➔ Server | `{ agentId, data }` | Key input from xterm.js (rate-limited to 100/sec) |
| `terminal:resize` | Client ➔ Server | `{ agentId, cols, rows }` | Informs backend PTY adapter of viewport dimensions |
| `terminal:exit` | Server ➔ Client | `{ agentId, exitCode, signal }` | Notifies viewers when underlying process exits |
| `operation:error` | Server ➔ Client | `ApiError` | Emitted when a socket command fails |
</details>

---

## 🦊 Creature Species Catalog

Every creature in the office belongs to an approved species defined in `CREATURE_SPECIES_CATALOG`:

| Species | Identifier | Distinctive 3D Features | Default Color Palette |
|---|---|---|---|
| 🦊 **Fox** | `species-fox` | Sharp triangular ears, bushy tail, alert posture | Warm Amber (`#E67E22`) |
| 🦉 **Owl** | `species-owl` | Horned feather tufts, curved wings, wide eyes | Midnight Navy (`#2C3E50`) |
| 🦦 **Otter** | `species-otter` | Rounded ears, sleek tail, playful paws | River Mocha (`#8E44AD`) |
| 🐉 **Dragon** | `species-dragon` | Dual horns, spined back, tail, wings | Forest Emerald (`#27AE60`) |
| 🦫 **Capybara** | `species-capybara` | Blunt snout, peaceful stance, signature **Yuzu fruit** on head | Sandy Warm Brown (`#D35400`) |
| 🦎 **Axolotl** | `species-axolotl` | 6 external feathery gill stalks, pastel frills | Soft Coral Pink (`#FF6B81`) |
| 👾 **Sprite** | `default` | Emissive communicator antenna with glowing orb | Electric Cyan (`#00D2D3`) |

---

## 🛡️ Security Boundaries & Hardening

AI Creature Office is engineered with defense-in-depth safety controls for running agent processes on developer workstations:

```text
[ Developer Machine ]
  ├── 🔒 127.0.0.1 Loopback Binding Only
  ├── 🛡️ Workspace Path Boundary Checks (fs.realpathSync resolves symlinks)
  ├── ⛔ Zero Arbitrary Shell Execution Endpoints (discrete argument vectors)
  ├── 🧹 Environment Variable Scrubbing (sensitive host keys stripped)
  ├── 🛑 Mandatory Prompt Confirmation Gate (TASK_UNCONFIRMED)
  ├── 🔐 Server-Side GitHub Token Storage (never sent to client)
  ├── 🚦 Concurrency Limits (max 4 concurrent child processes)
  └── 📦 Bounded Ring Buffers (256KB output buffer prevents memory bloat)
```

- **No Remote Exposure:** Server binds exclusively to `127.0.0.1` by default.
- **Directory Traversal Protection:** Every workspace path is resolved through `fs.realpathSync` and verified to reside inside `allowedWorkspaceRoots`. Any attempt to escape via `..` or symlinks fails with `INVALID_WORKSPACE`.
- **Discrete Argument Vectors:** Real CLI invocations use discrete string arrays (`['run', '--prompt', ...]` passed directly to `node-pty`). No shell interpolation (`sh -c` or `cmd.exe /c`) is ever used.
- **Environment Scrubbing:** Child processes receive an allowlisted set of environment variables; host secrets and sensitive keys are stripped before process spawn.
- **Redaction of Tokens in UI & Logs:** GitHub tokens, Bearer headers, and API keys are automatically redacted from logs and terminal outputs.
- **Memory Safety:** Terminal output is capped by `BoundedOutputBuffer` (256KB max per session) using UTF-8 multibyte-safe sliding window eviction.

---

## 🔮 Future Improvements & Roadmap

While all initial 18 phases (P00 through P17) are 100% complete and fully verified, the project has an exciting roadmap of potential improvements and changes planned for future iterations.

<details open>
<summary><b>🌟 Planned & Exploratory Future Features</b> <i>(Click to collapse/expand)</i></summary>

### 👥 1. Multi-Agent Swarms & Collaborative Workspaces
- **Pair Programming Creatures:** Enable two creatures to sit at adjacent workstations and collaborate on the same repository (e.g. one implementing code while the other runs tests and reviews PRs).
- **Meeting Table & Huddle Mode:** Creatures walk over to a central conference table when a multi-agent task or group code review is triggered.

### 🏢 2. Multi-Room Office Expansion
- **Expanded Floorplans:** Seamless portals or doorways leading to:
  - ☕ **Breakroom & Cafe:** Idle creatures walk to the coffee machine or lounge on beanbags when waiting for tasks.
  - 🖥️ **Server Room:** Physical rack servers displaying real-time Docker/backend metrics, CPU load, and SQLite database size.
  - 📊 **Conference Room:** Interactive presentation projector screen showing real-time GitHub PR dashboards and task summaries.
- **Day/Night Cycle & Dynamic Weather:** Dynamic skybox transitioning between sunny daytime, twilight, and rainy neon night with matching window shaders.

### 🤖 3. Additional Real Coding Agent CLI Profiles
- **Claude Code & Codex CLI Profiles:** Expand beyond Google Antigravity (`agy`) to natively support `claude-code`, OpenAI CLI agents, and custom local LLM tools (e.g. Ollama/Llama.cpp) through standardized profile adapters.
- **Agent Skill & MCP Tool Visualizers:** Physical toolboxes on creature desks representing connected Model Context Protocol (MCP) servers and plugins.

### 📜 4. Persistent SQLite Terminal Replay & Scrubbing
- **Time-Travel Terminal Replay:** Persist full terminal execution chunks in SQLite with an interactive scrubber bar, allowing you to rewind and play back the exact moment an agent wrote code or triggered a bug.
- **Diff & Artifact Inspector:** Visual file diff tree showing exactly which files the creature modified during their work session.

### 🎨 5. Creature Personalization & Desk Accessories
- **Custom Wearables:** Unlockable hats, glasses, scarves, and accessories for creature employees (e.g. coffee mugs, miniature rubber ducks, mechanical keyboards).
- **Custom Desk Plants & Posters:** Allow users to place customizable posters, sticky notes, and desk toys around the office.

### 🌐 6. Team Mode & LAN Multiplayer
- **Spectator Presence:** Allow teammates on the same local network to join the 3D office as guest avatars to observe ongoing coding agent tasks and terminal outputs together in real time.

</details>

---

## 🧪 Verification & Quality Gates

AI Creature Office enforces a comprehensive testing regime across all workspaces:

```bash
# Run all unit and integration test suites (42 test files, 298 tests)
npm test

# Run client tests (including 3D scene, character, and Web Audio synthesizer tests)
npx vitest run client

# Run backend delivery acceptance test suite (verifies clean setup & 12 failure modes)
npx vitest run server/src/hardening/deliveryAcceptance.test.ts

# Run strict TypeScript typecheck across all workspaces
npm run typecheck

# Run unified ESLint check across all workspaces
npm run lint

# Build production bundles
npm run build
```

<details>
<summary><b>View Verified 12-Scenario Failure Test Matrix</b> <i>(Click to expand)</i></summary>

All 12 edge cases and failure modes are automatically verified in `server/src/hardening/deliveryAcceptance.test.ts`:

1. ✅ **Missing Agent:** Attempting to start/inspect non-existent agent returns `404 AGENT_NOT_FOUND`.
2. ✅ **Disallowed Workspace:** Attempting to execute in an unapproved path returns `400 INVALID_WORKSPACE`.
3. ✅ **Invalid Profile:** Launching an unknown profile returns `400 INVALID_PROFILE`.
4. ✅ **Process Concurrency Cap:** Exceeding `maxConcurrentProcesses` returns `429 CONCURRENCY_LIMIT_REACHED`.
5. ✅ **Unconfirmed Prompt Gate:** Executing an unconfirmed task returns `400 TASK_UNCONFIRMED`.
6. ✅ **Reassigning Busy Agent:** Reassigning a working agent requires confirmation and cleanly halts active processes.
7. ✅ **Archiving Busy Agent:** Archiving an agent halts processes and transitions tasks to `interrupted`.
8. ✅ **Terminal Input Rate Limit:** Exceeding 100 inputs/sec returns rate-limit error without crashing the server.
9. ✅ **Stale Process Reconciliation:** Hard reboot/restart cleans up orphaned `working` states and marks tasks `interrupted`.
10. ✅ **Invalid GitHub Token:** Rejected GitHub credentials return sanitized `401 GITHUB_AUTH_FAILED`.
11. ✅ **GitHub Rate Limit:** GitHub API limits return structured `429 GITHUB_RATE_LIMITED` with reset headers.
12. ✅ **Malformed In-World Input:** Oversized stdin (`> 4096` chars) or out-of-bounds terminal dimensions (`> 500`) return `400 INVALID_INPUT`.

</details>

---

## 📖 Documentation Index

- [`PLAN.md`](./PLAN.md) — Master architectural plan, phase boundaries, and quality requirements.
- [`IMPLEMENTATION_STATUS.md`](./IMPLEMENTATION_STATUS.md) — Checkpoint verification record across all 18 completed phases.
- [`docs/acceptance-test.md`](./docs/acceptance-test.md) — Comprehensive Phase 17 clean-checkout and 12-scenario acceptance report.
- [`docs/demo-script.md`](./docs/demo-script.md) — Step-by-step 5–7 minute live presentation and walkthrough guide.
- [`docs/backend.md`](./docs/backend.md) — Deep dive into backend architecture, SQLite WAL operations, and ConPTY mechanics.
- [`docs/3d-world-conventions.md`](./docs/3d-world-conventions.md) — Coordinate systems, Rapier physics collision layers, and 3D art direction rules.
- [`docs/profiles/antigravity.md`](./docs/profiles/antigravity.md) — Real Google Antigravity CLI profile configuration and argument specification.
- [`phases/`](./phases/) — Granular phase specifications and checklists from P00 to P17.

---

<div align="center">

**Built with ❤️ for AI Agent Developers & 3D Enthusiasts.**<br/>
*Contributions, suggestions, and feedback are always welcome!*

</div>
