# 🏢 AI Creature Office

A local-first, single-player, playable first-person 3D AI office with a vibrant cartoon/low-poly aesthetic.

Instead of managing AI coding agents through ordinary dashboards, **AI Creature Office** puts you directly into an interactive 3D virtual workspace. Walk around in first person (WASD + mouse look), approach creature employees at their desks, assign tasks, inspect live coding terminals, and monitor truthful, real-time agent execution.

---

## ✨ Features & Concept

### 🎮 Implemented Features (Current Version — Phases 00–12)

- **Playable 3D Cartoon World (Three.js / React Three Fiber / Rapier):**
  - First-person exploration with smooth FPS controls, pointer-lock mouse look, and Rapier 3D physics collisions.
  - Room environment with stylized wooden trim, sunlight windows, entrance door, potted plants, and wall-mounted task board.
  - Toggleable physics collider wireframes (`[F3]`) and automatic WebGL fallback for headless or unsupported environments.
- **Backend-Bound 3D Workstations & Layout:**
  - Workstation layouts dynamically restored from backend SQLite `Desk[]` records with coordinate boundary safety.
  - Vacant workstations render clean desk surfaces, empty chairs, and unlit monitors (`lit: false`).
  - Occupied workstations position assigned creatures at their seats facing their desktop monitors.
  - Bidirectional desk assignment synchronization: reassigning an agent in the 2D dashboard instantly updates the 3D office and vice versa.
- **Recognizable Cartoon Creature Species:**
  - Distinct low-poly 3D models for each species:
    - 🦊 **Fox (`species-fox`):** Pointed ears, bushy tail, energetic posture.
    - 🦉 **Owl (`species-owl`):** Horned feather tufts, wings, beak, observant gaze.
    - 🦦 **Otter (`species-otter`):** Rounded ears, sleek tail, playful builder demeanor.
    - 🐉 **Dragon (`species-dragon`):** Horns, spined tail, wings, focused intensity.
    - 🦫 **Capybara (`species-capybara`):** Small ears, serene posture, signature yuzu citrus fruit head prop.
    - 🦎 **Axolotl (`species-axolotl`):** External gill frills, finned tail, cheerful pastel palette.
    - 👾 **Sprite (`default`):** Antenna communicator with glowing orb indicator.
  - Dynamic appearance color variants per species (amber, arctic, golden, coral, crimson, sakura, and more).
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
- **Authentic Coding Agent Execution:**
  - **Real CLI Integration:** Google Antigravity CLI (`agy`, version 1.4.0) executed via ConPTY (`node-pty`) in isolated, bounded workspaces.
  - **Deterministic Mock Adapter:** Safe offline simulation supporting controlled output streams, interactive prompt approval, crashes, and exit codes.
  - Strict launch boundary checks, path traversal protection, process concurrency limits, and automatic token/secret redaction.
- **Realtime PTY Streaming & Interactive Terminals:**
  - High-performance byte-level ring buffer (`BoundedOutputBuffer`) preventing memory bloat.
  - Full ANSI and UTF-8 terminal streaming via Socket.IO into reusable xterm.js panels (`@xterm/xterm` + `@xterm/addon-fit`).
  - Terminal viewer detachment without killing underlying background processes.
- **2D Cartoon Command Dashboard:**
  - Comprehensive companion interface for office overview metrics, task board Kanban with prompt preview and confirmation gates, agent recruitment/management, and settings.
  - Unified cartoon game theme, top HUD connection indicator, and resilient auto-reconnecting socket manager.
- **Local-First Persistence & Architecture:**
  - SQLite database with versioned transactional migrations (`schema_migrations`), WAL mode, and startup crash reconciliation.
  - Strict Zod schemas validating all domain entities, REST APIs, and Socket.IO events.

---

### 🗺️ Future Roadmap (Upcoming Phases)

- **In-World Workstation Terminals ([Phase 13](./phases/P13-world-terminal.md)):**
  - Walk up to any workstation computer in 3D, press `[E]`, and inspect or interact directly with the live coding session via an in-world xterm overlay.
  - Seamless `[Escape]` key handling that dismisses the terminal overlay and re-engages pointer-lock controls without interrupting background execution.
- **In-World Hiring & Customization ([Phase 14](./phases/P14-hiring-customization.md)):**
  - Direct desk-side hiring flow: walk up to empty desks to recruit, name, and configure creature agents.
  - In-world appearance customizer and transactional desk reassignment with active-work safeguards.
- **Optional GitHub Integration ([Phase 15](./phases/P15-github-optional.md)):**
  - Connect GitHub repositories, browse issues and pull requests, and import issues into the task review queue with preview confirmation gates (completely optional; offline/mock mode remains fully functional).
- **Cartoon Polish, Audio & Accessibility ([Phase 16](./phases/P16-polish-accessibility.md)):**
  - Expressive micro-animations (gentle breathing, typing animations, head tilts, celebratory chimes).
  - Subtle cartoon sound effects (footsteps, keyboard typing, UI pops, task completion chimes) with master volume and mute controls.
  - High-contrast mode, reduced motion support, and 60 FPS performance optimizations.
- **Delivery, Demo & Acceptance ([Phase 17](./phases/P17-delivery.md)):**
  - Reproducible fresh-checkout verification, end-to-end acceptance test suite, and course presentation demo script.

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
| **Look around** | Mouse (click canvas to engage pointer lock) |
| **Walk** | `W`, `A`, `S`, `D` or Arrow keys |
| **Interact** | `E` or Left Click (when aiming at computer, desk, creature, or task board) |
| **Release Mouse / Close UI** | `Escape` |
| **Toggle Physics Wireframes** | `F3` |
| **Adjust Mouse Sensitivity** | Sensitivity slider in bottom-right HUD |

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
