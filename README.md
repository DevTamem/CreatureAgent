# 🏢 AI Creature Office

A local-first, single-player, playable first-person 3D AI office with a vibrant cartoon/low-poly aesthetic.

Instead of managing AI coding agents through ordinary dashboards, **AI Creature Office** puts you directly into an interactive 3D virtual workspace. You can walk around in first person (WASD + mouse look), approach creature employees at their desks, assign tasks, inspect live coding terminals, and monitor truthful, real-time agent execution.

---

## ✨ Features & Concept

- **Playable 3D Office:** First-person exploration with smooth FPS controls, collisions (powered by Rapier), pointer-lock mouse look, crosshair targeting, and proximity-based object interaction (`[E]` key).
- **Interactive Workstations & Task Board:** Approach employee desks to inspect status or launch their terminal sessions. Interact with the cork task board on the wall to view, manage, and assign tasks.
- **Truthful Live Terminal Streams:** Workstation terminals stream real PTY output (`node-pty`) via Socket.IO, with ANSI rendering and interactive input capabilities (`xterm.js`).
- **Real & Mock Coding Agents:**
  - **Mock Adapter:** Deterministic, safe offline development and scenario simulation.
  - **Real CLI:** Integration with allowlisted agent CLIs (e.g. Antigravity CLI `agy`) running bounded, isolated tasks.
- **2D Cartoon Dashboard:** A companion interface for overview metrics, agent hiring and roster management, task board kanban, and settings.
- **Persistence & Architecture:** SQLite with automated migrations, structured repository/service boundaries, strict Zod schema validation across backend and client boundaries.

---

## 🏗️ Architecture & Workspaces

The repository is organized as an npm workspace written in TypeScript:

```
├── shared/     # Shared Zod schemas, TypeScript types, and domain contracts
├── server/     # Express HTTP REST API, SQLite database, Socket.IO realtime server, PTY adapters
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

3. Build packages and type-check:
   ```bash
   npm run build
   npm run typecheck
   ```

### Running the App

To run both backend and frontend concurrently in development mode:

1. Start the server (port 3001):
   ```bash
   npm run dev -w @creature/server
   ```
2. Start the client (Vite dev server on port 5173):
   ```bash
   npm run dev -w @creature/client
   ```
3. Open `http://localhost:5173` in your browser.

---

## 🎮 Controls (3D Mode)

| Action | Control |
|---|---|
| **Look around** | Mouse (click canvas to engage pointer lock) |
| **Walk** | `W`, `A`, `S`, `D` or Arrow keys |
| **Interact** | `E` or Left Click (when aiming at computer, desk, creature, or task board) |
| **Release Mouse / Close UI** | `Escape` |
| **Toggle Physics Wireframes** | `F3` |

---

## 🧪 Verification & Quality Gates

Run all quality checks from the root directory:

- **Run all unit & integration tests:**
  ```bash
  npm test
  ```
- **Lint code:**
  ```bash
  npm run lint
  ```
- **Typecheck all workspaces:**
  ```bash
  npm run typecheck
  ```
- **Build all packages:**
  ```bash
  npm run build
  ```

---

## 📖 Project Documentation & Phased Plan

Development follows an incremental master plan with strict quality checkpoints:
- [`PLAN.md`](./PLAN.md): Master roadmap, architectural guidelines, and security requirements.
- [`IMPLEMENTATION_STATUS.md`](./IMPLEMENTATION_STATUS.md): Current implementation state and acceptance gate checklist.
- [`phases/`](./phases/): Detailed acceptance criteria and specifications for each individual phase.
- [`docs/backend.md`](./docs/backend.md): Backend operations, lifecycle, PTY adapters, and security documentation.
- [`docs/3d-world-conventions.md`](./docs/3d-world-conventions.md): 3D coordinate system, physics collision layers, and art direction rules.
