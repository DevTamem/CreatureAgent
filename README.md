# 🏢 AI Creature Office

A local-first, single-player, playable first-person 3D AI office with a vibrant cartoon/low-poly aesthetic.

Instead of managing AI coding agents through ordinary dashboards, **AI Creature Office** puts you directly into an interactive 3D virtual workspace. Walk around in first person (WASD + mouse look), approach creature employees at their desks, assign tasks, inspect live coding terminals, and monitor truthful, real-time agent execution.

---

## ✨ Features & Concept

### 🎮 Implemented Features (Phases 00–16)

- **Playable 3D Cartoon World (Three.js / React Three Fiber / Rapier):**
  - First-person exploration with smooth FPS controls, pointer-lock mouse look, and Rapier 3D physics collisions.
  - Low-poly office environment with stylized wooden trim, sunlight windows, entrance door, potted plants, east-wall bookshelf with solid collider, wall-mounted task board, and real-time animated wall clock.
  - Tuned warm directional sunlight, ambient bounce lighting, and soft blob contact shadows under furniture.
  - Toggleable physics collider wireframes (`[F3]`) and automatic WebGL fallback for headless or unsupported environments.
- **Backend-Bound 3D Workstations & Layout:**
  - Workstation layouts dynamically restored from backend SQLite `Desk[]` records with coordinate boundary safety.
  - Vacant workstations render clean desk surfaces, empty chairs, and unlit monitors (`lit: false`).
  - Occupied workstations position assigned creatures at their seats facing their desktop monitors.
  - Bidirectional desk assignment synchronization: reassigning an agent in the 2D dashboard instantly updates the 3D office and vice versa.
- **Recognizable Cartoon Creature Species & Expressive Animations:**
  - Distinct low-poly 3D models for each species:
    - 🦊 **Fox (`species-fox`):** Pointed ears, bushy tail, energetic posture.
    - 🦉 **Owl (`species-owl`):** Horned feather tufts, wings, beak, observant gaze.
    - 🦦 **Otter (`species-otter`):** Rounded ears, sleek tail, playful builder demeanor.
    - 🐉 **Dragon (`species-dragon`):** Horns, spined tail, wings, focused intensity.
    - 🦫 **Capybara (`species-capybara`):** Small ears, serene posture, signature yuzu citrus fruit head prop.
    - 🦎 **Axolotl (`species-axolotl`):** External gill frills, finned tail, cheerful pastel palette.
    - 👾 **Sprite (`default`):** Antenna communicator with glowing orb indicator.
  - Dynamic appearance color variants per species (amber, arctic, golden, coral, crimson, sakura, and more).
  - Expressive procedural micro-animations: periodic blinking across all states, idle look-around head tilts, working eye squint and active typing, pulsing question-mark speech bubble, and celebration bounce/star effects.
- **Truthful Visual States & Articulated Postures:**
  - Direct 1-to-1 mapping from backend agent runtime and task state to 5 distinct visual postures:
    - 🟢 **`idle`:** Relaxed posture, monitor displays cheerful cartoon wallpaper, subtle `"Ready"` speech bubble.
    - 🔵 **`working`:** Active typing posture, illuminated monitor with animated scrolling code text shimmer, overhead pulse indicator.
    - 🟡 **`waiting`:** Questioning head tilt, waiting prompt cursor on screen, speech bubble displaying exact waiting reason (e.g. prompt approval).
    - 🌟 **`completed`:** Cheerful celebration posture, celebratory star indicator, completion banner on monitor screen.
    - 🔴 **`error`:** Alerted posture, warning indicator, screen alert stripe, sanitized/redacted error speech bubble.
  - Zero fake simulation — visual states strictly reflect authentic backend state.
- **Proximity Targeting & Interaction System:**
  - Analytic ray targeting (~2.5m range) occluded by furniture and room walls.
  - Dynamic crosshair state transitions and yellow outline hover highlight on interactables.
  - `[E]` key or click activation opening contextual panels (terminal inspection, creature agent card, task board view, desk info).
  - Floating billboard name tags, role descriptions, status badges, and contextual speech bubbles.
  - Focusable "Click to look around" prompt button for seamless pointer-lock recovery after `[Escape]` or window focus loss.
- **In-World Workstation Computer Terminals & Safe Connections (P13):**
  - Walk up to any computer in 3D and press `[E]` to open an interactive slide-over terminal overlay.
  - Direct Socket.IO streaming (`terminal:attach`, `terminal:output`, `terminal:input`, `terminal:resize`) with sequence-deduplicated history.
  - Complete keyboard isolation: terminal keystrokes do not trigger WASD/E movement or world hotkeys while typing.
  - Clean `[Escape]` key handling: detaches the socket viewer cleanly without stopping background agent execution; immediately restores pointer lock.
  - Truthful process status badges (`running`, `exited`, `crashed`, `stopped`, `reconnecting`), process duration timer, crash banners, and auto-reconnect reconciliation.
  - Inspecting an empty desk's computer seamlessly brings up the hiring modal pre-selected to that desk.
- **In-World Hiring, Customization & Safe Reassignment (P14):**
  - Desk-side hiring flow: walk up to empty desks or open hiring view in 2D to recruit, name, and configure creature agents.
  - Centralized species and appearance catalog (`CREATURE_SPECIES_CATALOG`) with strict rejection of arbitrary mesh paths or unapproved profiles.
  - Safe archive and reassignment safeguards: requires explicit user confirmation if an agent or displaced desk occupant has active work, cleanly stopping running processes and reconciling interrupted tasks to prevent orphaned processes.
  - Explicit confirmation gates before starting any real CLI process (`profileId !== 'mock'`).
- **Optional GitHub Integration (P15):**
  - Connect GitHub repositories with safe URL parsing and validation (`owner/name` or HTTPS URLs).
  - Persisted repository metadata in SQLite via migration `004_github_integration.ts`; tokens kept strictly server-side.
  - Fetch open issues and pull requests with pagination, TTL caching, refresh controls, and typed error handling (rate-limit, auth, network).
  - Review & import issues directly into the task queue with untrusted issue safety prompt rules and preview-confirmation gates.
  - Completely optional: manual tasks and offline mock workflows remain 100% functional without GitHub.
- **Procedural Web Audio Engine & Accessibility (P16):**
  - Procedural sound effects synthesized entirely via native Web Audio API (zero external audio files or licensing overhead):
    - Soft walking footsteps during first-person traversal.
    - UI interaction pops/clicks on hover and `[E]` activation.
    - Subtle ambient keyboard typing taps near active workstations.
    - Cheerful status-transition chimes for completion, waiting, and error alerts.
  - Audio controls: master volume slider and one-click mute in both Settings and the 3D HUD, persisted in `localStorage`.
  - Comprehensive accessibility: WCAG-compliant high-contrast badges pairing color with text and icons, global `:focus-visible` styling, `@media (prefers-reduced-motion)` and `@media (prefers-contrast)` support.
  - 2D dashboard fallback (`WorldFallback`) providing 100% feature parity when WebGL is unavailable or disabled.
- **Authentic Coding Agent Execution:**
  - **Real CLI Integration:** Google Antigravity CLI (`agy`, version 1.4.0) executed via ConPTY (`node-pty`) in isolated, bounded workspaces.
  - **Deterministic Mock Adapter:** Safe offline simulation supporting controlled output streams, interactive prompt approval, crashes, and exit codes.
  - Strict launch boundary checks, path traversal protection, process concurrency limits, and automatic token/secret redaction.
- **Realtime PTY Streaming & Interactive Terminals:**
  - High-performance byte-level ring buffer (`BoundedOutputBuffer`) preventing memory bloat with FIFO eviction and multibyte-safe UTF-8 slicing.
  - Full ANSI and UTF-8 terminal streaming via Socket.IO into reusable xterm.js panels (`@xterm/xterm` + `@xterm/addon-fit`) with bounded `scrollback: 2000`.
  - Multi-viewer terminal attachment and detachment without killing underlying background processes.
- **2D Cartoon Command Dashboard:**
  - Comprehensive companion interface for office overview metrics, task board Kanban with prompt preview and confirmation gates, PR review tab, creature hiring studio, agent management, and settings.
  - Unified cartoon game theme, top HUD connection indicator, and resilient auto-reconnecting socket manager.
- **Local-First Persistence & Architecture:**
  - SQLite database with versioned transactional migrations (`schema_migrations`), WAL mode, and startup crash reconciliation (`reconcileStaleStates()`, `reconcileStaleTasks()`).
  - Strict Zod schemas validating all domain entities, REST APIs, and Socket.IO events.

---

### 🗺️ Future Roadmap (Upcoming Phases)

- **Delivery, Acceptance & Final Demo ([Phase 17](./phases/P17-delivery.md)):**
  - Reproducible fresh-checkout verification from lockfile.
  - End-to-end acceptance test run across launch, 3D traversal, desk interaction, mock/real agent tasks, and crash recovery (`docs/acceptance-test.md`).
  - Comprehensive failure cases verification (backend unavailable, invalid configs, process limits, token rejection, socket reconnects).
  - Final documentation, architecture data-flow references, and course presentation demo script.

---

## 🛠️ Tech Stack & Technologies Used

Every technology and library in the codebase has been vetted and used for specific architectural needs:

### Frontend (`client/`)
| Technology | Version / Tool | Purpose in Project |
|---|---|---|
| **React** | `^19.3.1` | Component-based UI for 2D dashboard panels, modal dialogs, and 3D overlays |
| **Three.js** | `^0.186.1` | WebGL 3D graphics, procedural geometries, cartoon lighting, materials, and scene graph |
| **React Three Fiber (R3F)** | `^9.8.2` | Declarative Three.js scene composition within React |
| **Drei** | `^10.7.9` | R3F helpers: billboarding name tags/bubbles, HTML overlays, and camera abstractions |
| **Rapier 3D** | `^2.2.0` / `@dimforge/rapier3d-compat` | Real-time WebAssembly physics engine: capsule character controller, cuboid colliders, raycasting |
| **xterm.js** | `^6.0.0` | Browser terminal emulator for interactive agent PTY sessions |
| **xterm-addon-fit** | `^0.11.0` | Automatic terminal canvas resizing to fit container elements |
| **Web Audio API** | Native Browser API | Custom procedural audio synthesizer (`AudioContext`): footsteps, UI pops, typing ambience, chimes |
| **Socket.IO Client** | `^4.8.4` | Real-time bidirectional client socket connecting to backend terminal streams and state events |
| **Vite** | `^8.3.4` | Modern ESM build tool and dev server with manual vendor chunk splitting (`three`, `rapier`, `xterm`) |
| **Testing Library** | `^16.3.3` (`@testing-library/react`) | DOM and component integration testing |
| **JSDOM** | `^29.1.1` | Headless browser DOM environment for UI vitest suites |

### Backend (`server/`)
| Technology | Version / Tool | Purpose in Project |
|---|---|---|
| **Node.js** | `>=20.0.0` (LTS) | ESM runtime environment (`"type": "module"`) |
| **Express** | `^5.3.0` | REST API framework for configuration, agents, desks, tasks, and GitHub routes |
| **Socket.IO** | `^4.8.4` | WebSocket server with bounded chunking (4KB), rate limiting (100 inputs/sec), and multi-viewer streaming |
| **better-sqlite3** | `^13.0.3` | High-performance synchronous SQLite database with WAL mode and foreign key constraints |
| **node-pty** | `^1.1.0` | Fork pseudoterminal processes on host OS with native Windows ConPTY support |
| **CORS** | `^2.8.6` | Restrict HTTP/WebSocket access to trusted local browser origins |
| **Supertest** | `^7.3.1` | HTTP integration test harness for REST endpoints |

### Shared Contracts & Utilities (`shared/`)
| Technology | Version / Tool | Purpose in Project |
|---|---|---|
| **Zod** | `^3.24.2` / `^3.25.76` | Universal runtime schema validation for API errors, IDs, timestamps, domain entities, and socket events |
| **Pure State Machines** | TypeScript | Finite state machine tables and pure transition functions for agent, process, and task lifecycles |
| **Species Catalog** | TypeScript | Centralized immutable catalog (`CREATURE_SPECIES_CATALOG`) and appearance validation |

### Agent CLIs & Integrations
| Tool / Service | Integration Details | Purpose in Project |
|---|---|---|
| **Google Antigravity CLI (`agy`)** | v1.4.0 (`C:\Users\h\AppData\Local\agy\bin\agy.exe`) | Real coding agent CLI executed in isolated workspaces via ConPTY |
| **Mock Process Adapter** | Custom TypeScript implementation | Deterministic offline agent emulator with controlled stdout, interactive stdin, and exit states |
| **GitHub REST API** | `@creature/server` GitHub Service | Optional repository inspection, issue browsing, PR listing, and reviewed task importing |

### Monorepo & Tooling
| Tool | Configuration | Purpose in Project |
|---|---|---|
| **npm Workspaces** | Root `package.json` | Monorepo package management (`client`, `server`, `shared`) |
| **TypeScript** | `^5.7.3` (`tsc -b`) | Strict type checking and composite project references |
| **Vitest** | `^5.0.4` | Lightning-fast test runner for unit, integration, and UI test suites across all workspaces |
| **ESLint** | `^9.20.1` | Flat config (`eslint.config.js`) enforcing unified code quality across client, server, and shared |

---

## 🏗️ Architecture & Workspaces

The repository is structured as a clean npm workspace written in TypeScript:

```
├── shared/     # Shared Zod schemas, TypeScript contracts, domain types, and transitions
├── server/     # Express REST API, SQLite database (WAL mode), Socket.IO server, PTY adapters
└── client/     # React + Vite frontend, Three.js / React Three Fiber / Rapier 3D world, xterm.js
```

---

## 🚀 Getting Started

### Prerequisites
- **Node.js**: LTS (`>= 20.0.0`)
- **npm**: (`>= 10.0.0`)
- Windows, macOS, or Linux

### Installation

1. Clone the repository and install dependencies:
   ```bash
   npm install
   ```

2. Configure environment:
   ```bash
   cp .env.example .env
   ```

3. Build all workspace packages and verify types:
   ```bash
   npm run build
   npm run typecheck
   ```

### Running the App

To run both backend and frontend concurrently in development mode:

1. **Start the backend server** (port 3001):
   ```bash
   npm run dev -w @creature/server
   ```
2. **Start the client dev server** (Vite on port 5173):
   ```bash
   npm run dev -w @creature/client
   ```
3. Open `http://localhost:5173` in your browser.
4. Click the **3D Office** tab in the sidebar navigation to enter the virtual office.

---

## 🎮 Controls (3D Mode)

| Action | Control |
|---|---|
| **Look around** | Mouse (click canvas or press focusable prompt button to engage pointer lock) |
| **Walk** | `W`, `A`, `S`, `D` or Arrow keys |
| **Interact** | `E` or Left Click (when aiming at computer, desk, creature, or task board) |
| **Release Mouse / Close UI** | `Escape` (or click Close button on modals/slide-overs) |
| **Re-acquire Pointer Lock** | Click canvas or press `Enter`/`Space` on the focused "Click to look around" prompt |
| **Toggle Physics Wireframes** | `F3` |
| **Audio Volume & Mute** | Volume slider & Mute button in bottom-right 3D HUD or Settings panel |
| **Adjust Mouse Sensitivity** | Sensitivity slider in bottom-right 3D HUD |

---

## 🧪 Verification & Quality Gates

Run all quality checks from the project root:

- **Run all unit & integration tests:**
  ```bash
  npm test
  ```
- **Run client tests (including 3D scene & physics tests):**
  ```bash
  npx vitest run client
  ```
- **Lint all workspaces:**
  ```bash
  npm run lint
  ```
- **Typecheck all workspaces:**
  ```bash
  npm run typecheck
  ```
- **Build production bundles:**
  ```bash
  npm run build
  ```

---

## 📖 Project Documentation & Phased Plan

Development follows an incremental master plan with strict quality checkpoints:
- [`PLAN.md`](./PLAN.md): Master roadmap, architectural guidelines, security boundaries, and phase specifications.
- [`IMPLEMENTATION_STATUS.md`](./IMPLEMENTATION_STATUS.md): Current implementation state, verified commits, and phase checkpoints.
- [`phases/`](./phases/): Detailed specifications and acceptance criteria for all 18 individual phases (P00–P17).
- [`docs/backend.md`](./docs/backend.md): Backend operations, lifecycle, PTY adapters, Socket.IO protocols, SQLite WAL backup/restore, and security documentation.
- [`docs/3d-world-conventions.md`](./docs/3d-world-conventions.md): 3D coordinate conventions, Rapier physics collision layers, and low-poly art direction rules.
