# AI Creature Office (`CreatureAgent`)

<div align="center">

![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22.12-339933?style=flat-square&logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)
![Three.js](https://img.shields.io/badge/Three.js-R3F-000000?style=flat-square&logo=three.js&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-WAL-003B57?style=flat-square&logo=sqlite&logoColor=white)
![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square)

**A local-first, playable 3D AI agent office built with React Three Fiber, Rapier 3D physics, and real-time ConPTY terminal streaming.**

<br/>

<img src="assets/office-preview.jpg" alt="AI Creature Office 3D Preview" width="780" />

<br/>

[Features](#-features) • [Quickstart](#-quickstart) • [Controls](#-controls) • [Configuration](#%EF%B8%8F-environment-configuration) • [Architecture](#%EF%B8%8F-project-structure) • [Credits](#-credits--inspiration)

</div>

---

## Overview

**AI Creature Office** replaces static agent dashboards with an interactive, first-person 3D workspace. Hire cartoon AI creatures at desks, assign tasks from a Kanban board, and watch live CLI coding agent sessions (or deterministic offline mock runs) stream directly onto 3D workstation monitors and slide-over terminals.

Every creature posture and monitor state reflects actual backend process state—no fake progress bars or simulated activity.

---

## ✨ Features

- **6-Zone Cel-Shaded 3D World & Physics**: Explore the Main Open Office, **Cinema & Screening Room**, **Creature Workshop & Trophy Gallery**, Breakroom & Cafe, Outdoor Rooftop Patio, and **Personal Office** with Rapier 3D collision physics, interactive proximity-aware room doors, a real-time local-clock-synced day/night cycle (with custom time & 10-minute accelerated cycle controls in the World Controls HUD, Settings, and Personal OS), a world-time-synced analog wall clock, window rain shaders, and animated first-person hands.
- **Personal Office & Sit-Down Monitor OS**: Step into a private study with a sit-down 3D workstation monitor running a windowed desktop OS—featuring a **Command & CCTV Hub** (live 3D multi-camera CCTV feeds, quick terminal launch, and live host CPU/RAM/SQLite telemetry), **Focus & Ambience Studio** (Pomodoro timer, lighting mood presets, weather, time & vinyl controls), **Desktop Mini-Games** (2048, Minesweeper, Typing), custom wallpapers, and an optional **4-digit PIN lock screen** with avatar presets. Also includes a playable basketball hoop, room-isolated vinyl record player, floor & lava lamps, Do-Not-Disturb sign, and desk fidget toys.
- **Live CLI Terminal Streaming (`node-pty`)**: **Google Antigravity CLI (`agy`)** is currently the only supported real coding CLI, running over Windows ConPTY / Unix PTY (with a built-in offline `mock` adapter for testing without a CLI installed). Live ANSI output renders directly onto 3D desk monitors and `@xterm/xterm` panels.
- **5 Squishy Bean Variants, 7 Species & Personalization**: Pair 7 creature species (Fox, Owl, Otter, Dragon, Capybara, Axolotl, Sprite) with 5 procedural **squishy bean body variants** (**Pudding**, **Stretch**, **Chonk**, **Bloop**, and **Sprout**) featuring googly eyes and slapstick squash-and-stretch animations (typing leans, error face-plants, celebration hops). Customize outfits (headwear, eyewear, neckwear, handhelds) on a 3D turntable and decorate desks with plants, toys, keyboards, wall posters, and sticky notes.
- **3D Task Board, Telemetry & Optional GitHub Integration**: Manage tasks (`backlog` → `ready` → `in_progress` → `review` → `done`) from both the 2D dashboard (which also includes live host CPU/RAM/SQLite system telemetry on the Overview tab) and a live, push-pinned 3D wall Kanban board with prompt previews, an explicit confirmation gate before spawning real processes, permanent deletion for archived agents and tasks, and optional GitHub issue import.
- **Interactive Office Props**:
  - **Autonomous Office Pets**: Both an **Office Cat** and **Office Puppy** roam across rooms, react to `[E]` petting, and sleep in their Cat House / Dog Bed from 12:00 AM–7:00 AM.
  - **Creature Workshop & Trophy Gallery**: 3D **Wardrobe & Fitting Stage** with a rotating turntable and vanity mirror, **Trophy & Milestone Gallery** tracking 6 unlockable studio achievements, **Desk Craft Workbench** for customizing workstation decor, and a **Hiring Bulletin Board**.
  - **Breakroom**: Playable **Neon Snake** and **Pixel Breaker** arcade cabinets, espresso bar & vending machine speed buffs, and a multi-channel TV (live CCTV, office news, and multiple Lo-Fi radio stations).
  - **Cinema & Screening Room**: Sit down in any of the 8 tiered plush crimson recliner seats to watch YouTube videos on a 16:9 widescreen with a YouTube Cinema Remote, Movie Mode wall dimmer switch, and ceiling projector.
  - **Main Office Whiteboard**: Interactive `1024×512` dry-erase whiteboard on the Main Open Office south wall with sticky notes and undo/redo.
- **Procedural & Spatial Web Audio**: Zero-asset Web Audio synthesizer for footsteps, typing, chimes, room-isolated vinyl playback, and room-aware acoustic low-pass dampening across doorways.
- **Local-First Persistence & Security**: SQLite (WAL mode) with automatic startup crash reconciliation, `127.0.0.1` loopback binding, `fs.realpathSync` workspace confinement, discrete CLI argument vectors (no shell interpolation), environment scrubbing, and secret redaction.

---

## 🚀 Quickstart

### Prerequisites
- **Node.js** `>= 22.12.0` (LTS)
- **npm** (workspaces enabled)
- **Google Antigravity CLI (`agy`)** *(optional — required only for running real coding agents; currently the only supported real CLI. You can run everything else offline using the built-in `mock` profile.)*

### 1. Clone & Install
```bash
git clone https://github.com/DevTamem/CreatureAgent.git
cd CreatureAgent
npm ci
```

### 2. Configure Environment (Optional)
The app runs out of the box with zero required `.env` files. To customize ports, CORS origins, or optional CLI API keys, copy `.env.example`:
```bash
cp .env.example .env
```

### 3. Migrate Database & Build
```bash
npm run db:migrate
npm run build
```

### 4. Start Server & Client
Run the backend and frontend in two terminals:

```bash
# Terminal 1 — Backend (http://127.0.0.1:3001)
npm run dev -w @creature/server
```
```bash
# Terminal 2 — Frontend (http://127.0.0.1:5173)
npm run dev -w @creature/client
```

Open **`http://localhost:5173`** in your browser to enter the 3D office.

---

## ⚙️ Environment Configuration

All variables are optional and default to safe local-only values (see [`.env.example`](./.env.example)):

| Variable | Default | Description |
|---|---|---|
| `HOST` | `127.0.0.1` | Server bind address (loopback by default) |
| `PORT` | `3001` | Backend HTTP & Socket.IO port |
| `NODE_ENV` | `development` | `development`, `production`, or `test` |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Allowed browser origins |
| `DATABASE_URL` | `file:./data/creature_office.db` | SQLite database path |
| `ALLOWED_WORKSPACE_ROOTS` | `./workspaces` | Comma-separated roots allowed for agent execution |
| `MAX_CONCURRENT_PROCESSES` | `4` | Max simultaneous agent child processes |
| `TERMINAL_BUFFER_MAX_LINES` | `1000` | Scrollback line limit per terminal session |
| `GEMINI_API_KEY` / `GOOGLE_API_KEY` / `ANTIGRAVITY_API_KEY` | *(unset)* | Optional keys forwarded only to allowlisted CLI profiles |

---

## 🎮 Controls

| Input | Action |
|---|---|
| `W` `A` `S` `D` / Arrow Keys | Move around the office |
| Mouse | Look around (pointer lock) |
| `E` / Left Click | Interact with desks, creatures, terminals, room doors, Workshop stations, Personal Office chair/monitor/props, Cinema seats/screen/dimmer, whiteboard, arcade, TV, espresso, or office pets |
| `Space` or `Q` | Stand up while seated at the Personal Office desk or in a Cinema Room seat |
| Hold `E` (at Breakroom TV) | Enlarge tactical CCTV monitor view |
| `Tab` or `Escape` | Toggle the 2D Command Dashboard / close active modal or terminal |
| `F3` | Toggle Rapier 3D physics wireframes |

---

## 🏗️ Project Structure

```text
CreatureAgent/
├── client/   # React 19, Vite, Three.js / R3F, Rapier 3D, xterm.js, Web Audio
├── server/   # Express 5 REST API, Socket.IO, SQLite (WAL), node-pty process manager
├── shared/   # Shared Zod schemas, TypeScript contracts, state machines, species catalog
└── docs/     # Architecture, backend reference, 3D conventions, CLI profiles
```

---

## 🧪 Development & Testing

```bash
npm test          # Run all unit & integration tests (Vitest)
npm run typecheck # TypeScript check across all workspaces
npm run lint      # ESLint across all workspaces
npm run build     # Build shared, server, and client bundles
```

---

## 📖 Documentation

- [`docs/backend.md`](./docs/backend.md) — Backend API, SQLite WAL, and ConPTY details
- [`docs/3d-world-conventions.md`](./docs/3d-world-conventions.md) — Multi-zone coordinates, physics layers, and interactables
- [`docs/profiles/antigravity.md`](./docs/profiles/antigravity.md) — Antigravity CLI profile specification

---

## 🙏 Credits & Inspiration

`CreatureAgent` (AI Creature Office) was originally inspired by [AgentSystemLabs/agent-office](https://github.com/AgentSystemLabs/agent-office). Thank you to the authors for pioneering the interactive 3D AI agent office concept.

---

## 📄 License

Distributed under the MIT License. See [`LICENSE`](./LICENSE) for details.
