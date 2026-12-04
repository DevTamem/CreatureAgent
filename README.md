# 🏢 AI Creature Office

<div align="center">

<!-- Tech Stack Badges -->
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-LTS_%3E%3D20-339933?style=for-the-badge&logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-19.3-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![Three.js](https://img.shields.io/badge/Three.js-0.186-000000?style=for-the-badge&logo=three.js&logoColor=white)
![Rapier 3D](https://img.shields.io/badge/Rapier_3D-WASM_Physics-E95420?style=for-the-badge&logo=webassembly&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-WAL_Mode-003B57?style=for-the-badge&logo=sqlite&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8.3-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Express](https://img.shields.io/badge/Express-5.3-000000?style=for-the-badge&logo=express&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4.8-010101?style=for-the-badge&logo=socketdotio&logoColor=white)

<!-- Quality, Build & License Badges -->
[![Build Status](https://img.shields.io/badge/Build-Passing-brightgreen?style=flat-square&logo=github-actions&logoColor=white)](#-verification--quality-gates)
[![Tests Status](https://img.shields.io/badge/Vitest-81%20Test%20Suites-729B1B?style=flat-square&logo=vitest&logoColor=white)](#-verification--quality-gates)
[![Phase Status](https://img.shields.io/badge/Phases%2000--21%20Complete-100%25%20Verified-brightgreen?style=flat-square&logo=target)](#-project-status--future-evolution-notice)
[![Security Hardened](https://img.shields.io/badge/Security-Hardened%20(Localhost%20Only)-blue?style=flat-square&logo=shield)](#-security-boundaries--hardening)
![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square)
[![PRs Welcome](https://img.shields.io/badge/PRs-Welcome-brightgreen.svg?style=flat-square)](#-future-improvements--roadmap)

<br/>

**A local-first, playable full-screen 3D AI office with animated first-person cartoon hands and a unified cel-shaded low-poly aesthetic.**<br/>
*Explore an expanded 5-zone office facility, walk up to AI creatures at their desks, customize their outfits and desk accessories in real time, pet the autonomous cartoon office cat, play Neon Snake & Pixel Breaker on the breakroom arcade machines, grab snacks from the vending machine for a Sugar Rush boost, interact with contextual pointing animations, draw on the interactive conference whiteboard, lounge on the outdoor rooftop garden patio, experience room-aware acoustic zone dampening, brew espresso for speed boosts, control and cycle conference presentations via the speakerphone and ceiling projector, watch multi-channel TV with CCTV surveillance, and watch real-time ConPTY CLI terminal output rendered directly onto 3D workstation monitors.*

<br/>

<!-- Hero Gameplay & UI Preview Placeholder (uncomment once assets/demo-office-gameplay.gif is added)
<p align="center">
  <img src="assets/demo-office-gameplay.gif" alt="AI Creature Office - 3D Gameplay & Live ConPTY Terminal Demonstration" width="780" />
</p>
-->

[🎮 Controls](#-controls-quick-reference) • [🚀 Quickstart](#-quickstart-guide) • [✨ Features](#-features--core-capabilities) • [🏗️ Architecture](#️-architecture--data-flow) • [🔌 API Reference](#-api--socketio-specification) • [🔮 Future Roadmap](#-future-improvements--roadmap)

</div>

---

> [!NOTE]
> ### 🔮 Project Status & Evolution Notice
> **All core MVP and facility/personalization phases (P00 through P21) plus the Autonomous Office Cat Pet are 100% implemented and verified.**
> 
> **Phase 21 (Creature Personalization & Desk Accessories)** adds full 3D creature wearables (headwear, eyewear, neckwear, handhelds) with an interactive 3D turntable Wardrobe, customizable desk plants, toys, mechanical keyboards, wall posters, and 3D sticky notes synced in real time over Socket.IO and SQLite. Recent updates also introduce **Dynamic Workstation Lock Screens** (7 procedural themes with live local clock/date on idle monitors), an **Autonomous Cartoon Office Cat & Cat House** with multi-room roaming, `[E]` petting with heart particles, and a 12:00 AM–7:00 AM sleep schedule, a **Unified Cel-Shaded Cartoon Visual Overhaul** (`toonStyle.tsx` with 2-tone gradient shading, `#3a332c` ink outlines, `SoftBoxGeometry` rounded edges, smooth rounded first-person hands, and an upgraded bookshelf), **2 Playable Breakroom Arcade Machines** (**Neon Snake** & **Pixel Breaker**), a **Breakroom Snack & Drink Vending Machine** (20-second `+15%` Sugar Rush buff) with a glowing `"CAFE"` neon sign, **Conference Room Upgrades** (interactive speakerphone projector power toggle, ceiling-mounted projector with light beam, potted corner plants, and tabletop laptops/notebooks/water tray), **Live CLI Terminal Rendering on 3D Workstation Monitors** (`TerminalStreamStore` + `liveTerminalTexture.ts`), **AI Model & Reasoning Effort Selection**, **Office-Wide RGB Perimeter Lights & Lo-Fi Speakers**, a **PIN-Protected Server Room with NOC Monitor Wall & Cooling Controls**, and **Custom Whiteboard Marker Colors**.
> 
> Check out the [🔮 Future Improvements & Roadmap](#-future-improvements--roadmap) section to see upcoming ideas such as multi-agent team swarms, additional CLI profiles (Claude Code, Codex), and persistent replay scrubbers. Feedback, ideas, and contributions are warmly welcomed!

---

<a id="table-of-contents"></a>
## 📑 Table of Contents

- [🏢 AI Creature Office Overview](#-ai-creature-office)
- [✨ Features & Core Capabilities](#-features--core-capabilities)
  - [1. Playable 3D Cartoon World & Rapier Physics](#1-playable-3d-cartoon-world--rapier-physics)
  - [2. Backend-Bound Workstations & Truthful States](#2-backend-bound-workstations--truthful-states)
  - [3. Cartoon Creature Species & Expressive Animations](#3-cartoon-creature-species--expressive-animations)
  - [4. In-World Workstation Computer Terminals](#4-in-world-workstation-computer-terminals)
  - [5. Desk-Side Hiring, Customization & Safe Reassignment](#5-desk-side-hiring-customization--safe-reassignment)
  - [6. Task Board, Prompt Preview & Confirmation Gate](#6-task-board-prompt-preview--confirmation-gate)
  - [7. Optional GitHub Issues & PR Integration](#7-optional-github-issues--pr-integration)
  - [8. Procedural Web Audio Engine & Accessibility](#8-procedural-web-audio-engine--accessibility)
  - [9. Dual Agent Execution Engines](#9-dual-agent-execution-engines)
  - [10. Local-First Persistence & Self-Healing Startup](#10-local-first-persistence--self-healing-startup)
  - [11. Multi-Room Spatial Architecture & Segmented Colliders](#11-multi-room-spatial-architecture--segmented-colliders)
  - [12. Atmospheric Day/Night Cycle & Dynamic Weather](#12-atmospheric-daynight-cycle--dynamic-weather)
  - [13. Server Room Telemetry & Conference Room Projector](#13-server-room-telemetry--conference-room-projector)
  - [14. Creature Waypoint Navigation & Breakroom Idling](#14-creature-waypoint-navigation--breakroom-idling)
  - [15. Breakroom Multi-Channel TV & CCTV Surveillance](#15-breakroom-multi-channel-tv--cctv-surveillance)
  - [16. Interactive Conference Whiteboard & Canvas Mirroring](#16-interactive-conference-whiteboard--canvas-mirroring)
  - [17. Room-Aware Acoustic Zone Dampening Engine](#17-room-aware-acoustic-zone-dampening-engine)
  - [18. Outdoor Patio & Rooftop Garden Expansion](#18-outdoor-patio--rooftop-garden-expansion)
  - [19. Creature Rooftop Navigation & Break Time](#19-creature-rooftop-navigation--break-time)
  - [20. Creature Wearables & Desk Personalization (Phase 21)](#20-creature-wearables--desk-personalization-phase-21)
  - [21. Dynamic Workstation Lock Screens](#21-dynamic-workstation-lock-screens)
  - [22. Autonomous Cartoon Office Cat & Cat House](#22-autonomous-cartoon-office-cat--cat-house)
  - [23. Playable Breakroom Arcade Machines](#23-playable-breakroom-arcade-machines)
  - [24. Live CLI Terminal Rendering on 3D Monitors](#24-live-cli-terminal-rendering-on-3d-monitors)
  - [25. Model Selection, RGB Lights, Speakers & Server Security](#25-model-selection-rgb-lights-speakers--server-security)
- [🎮 Controls Quick Reference](#-controls-quick-reference)
- [🏗️ Architecture & Data Flow](#️-architecture--data-flow)
- [🛠️ Complete Tech Stack](#️-complete-tech-stack)
- [🚀 Quickstart Guide](#-quickstart-guide)
  - [Zero Local-Only File Requirement](#zero-local-only-file-requirement)
  - [Step-by-Step Local Setup Instructions](#step-by-step-local-setup-instructions)
- [🔌 API & Socket.IO Specification](#-api--socketio-specification)
  - [REST API Reference (`/api/*`)](#rest-api-reference-api)
  - [Socket.IO Real-Time Event Protocol](#socketio-real-time-event-protocol)
- [🦊 Creature Species Catalog](#-creature-species-catalog)
- [🛡️ Security Boundaries & Hardening](#️-security-boundaries--hardening)
- [🔮 Future Improvements & Roadmap](#-future-improvements--roadmap)
- [🧪 Verification & Quality Gates](#-verification--quality-gates)
  - [Test Suite Commands](#test-suite-commands)
  - [Verified 12-Scenario Failure Test Matrix](#verified-12-scenario-failure-test-matrix)
- [📖 Documentation Index](#-documentation-index)

---

<a id="features--core-capabilities"></a>
## ✨ Features & Core Capabilities

AI Creature Office replaces detached web dashboards with an embodied, immersive virtual workspace. Every interaction in the 3D office is strictly anchored to truthful backend processes—no fake animations or fabricated states.

<details open>
<summary><b>1. Playable 3D Cartoon World & Rapier Physics</b> <i>(Click to collapse/expand)</i></summary>
<br/>

| Capability | Technical Details & In-Game Experience |
|---|---|
| **Full-Screen 3D Viewport** | The 3D office canvas takes up the full browser viewport (`100vw`, `100vh`), replacing static split views with an edge-to-edge first-person simulation. |
| **First-Person Animated Hands** | Camera-attached cartoon human hands with sleeves, cuffs, and articulated fingers. Features procedural idle breathing bob, walking sway, and an expressive contextual pointing animation (index finger reaches forward while other fingers curl) whenever pressing `[E]` to talk to creatures or inspect computers. |
| **Toggleable Dashboard Overlay** | The 2D Command Dashboard and Settings open as a sleek slide-over/overlay over the 3D world on `[Tab]` or `[Escape]` (or via the floating HUD toggle button). Opening the overlay cleanly releases pointer lock to interact with UI, and closing it automatically relocks mouse controls. |
| **First-Person Traversal & Physics** | Smooth FPS movement (`WASD` / Arrow keys) with pointer-lock mouse look and pitch/yaw clamping. Full Rapier 3D WebAssembly rigid-body physics simulation using character capsule controller, cuboid colliders for interior walls, wooden furniture, and solid boundary collision. |
| **Charming Cel-Shaded Environment** | Unified 2-tone cel-shaded cartoon pipeline (`toonStyle.tsx`) with `ToonGradientProvider`, `ToonPart`/`ToonMaterial`, `#3a332c` inverted-hull `<Outlines />`, and `SoftBoxGeometry` (`RoundedBoxGeometry`) bevels replacing sharp edges across rooms, furniture, creatures, hands, wearables, and props. Includes wooden floorboards, sunny windows, entrance doorway, potted plants, east-wall bookshelf, wall-mounted task board, and an animated analog wall clock synced to system time. |
| **Lighting & Contact Shadows** | Warm directional sunlight, soft ambient bounce lighting, and procedural contact shadows under desks and chairs. |
| **Developer & Accessibility Tools** | Press `[F3]` to toggle physics wireframes in real time. Automatic headless WebGL fallback (`WorldFallback`) ensures 100% UI functionality even on machines without GPU acceleration. |

</details>

<details open>
<summary><b>2. Backend-Bound Workstations & Truthful States</b> <i>(Click to collapse/expand)</i></summary>
<br/>

| Workstation System | Synchronization Mechanism |
|---|---|
| **Dynamic Layout Restoration** | Workstations are restored directly from SQLite `Desk[]` records (`desk-1` through `desk-6`) on startup. |
| **Occupancy Visualization** | Vacant desks render clean surfaces and dark monitors (`lit: false`). Occupied desks seat their assigned creature facing the workstation screen. |
| **Bidirectional Synchronization** | Moving an agent in the 2D dashboard instantly repositions them in the 3D office, and vice-versa. |

<br/>

#### Five Truthful Visual Postures
> Zero synthetic simulation. The creature's physical posture and screen state strictly reflect the backend process and task state:

| Posture | State | Visual Representation & In-World Behavior |
|:---:|:---:|---|
| 🟢 | **`idle`** | Relaxed posture, dynamic procedural lock screen with live local clock & date, subtle `"Ready"` bubble. |
| 🔵 | **`working`** | Active typing posture, live 3D monitor rendering the real-time ANSI CLI terminal session (`1024×640` `CanvasTexture`) with green status bar and blinking cursor (falling back to animated shimmer when offline), pulsing overhead activity indicator. |
| 🟡 | **`waiting`** | Questioning head tilt, live 3D monitor terminal with amber waiting status indicator, speech bubble displaying exact blocked reason (e.g. prompt confirmation needed). |
| 🌟 | **`completed`** | Cheerful celebration posture, celebratory star indicator, task complete banner on screen. |
| 🔴 | **`error`** | Alerted posture, warning indicator, screen alert stripe, sanitized error speech bubble. |

</details>

<details open>
<summary><b>3. Cartoon Creature Species & Expressive Animations</b> <i>(Click to collapse/expand)</i></summary>
<br/>

#### Seven Hand-Crafted Low-Poly Species
| Species | Key Identifier | Distinctive Anatomy & Character Expression |
|---|---|---|
| 🦊 **Fox** | `species-fox` | Sharp triangular ears, bushy tail, nimble stance. |
| 🦉 **Owl** | `species-owl` | Horned feather tufts, curved wings, curious wide-eyed gaze. |
| 🦦 **Otter** | `species-otter` | Rounded ears, sleek tail, playful builder energy. |
| 🐉 **Dragon** | `species-dragon` | Horns, spined tail, wings, focused intensity. |
| 🦫 **Capybara** | `species-capybara` | Gentle rounded ears, serene posture, signature yellow yuzu fruit perched on head. |
| 🦎 **Axolotl** | `species-axolotl` | External gill frills, finned tail, cheerful pastel aesthetic. |
| 👾 **Sprite** | `default` | Antenna communicator with pulsing emissive orb. |

<br/>

#### Micro-Animations & Color Customization
| Animation System | Implementation Details |
|---|---|
| **Procedural Micro-Animations** | Periodic synchronized eyelid blinking across all states, gentle breathing idle bob, working eye squint and paw typing, conversational speech bubbles, and celebration star bounces. |
| **Color Customization** | Rich vibrant palettes (amber, arctic, golden, coral, crimson, sakura, and more). |

</details>

<details>
<summary><b>4. In-World Workstation Computer Terminals</b> <i>(Click to expand)</i></summary>
<br/>

<!-- Terminal Demo Media Placeholder (uncomment once assets/terminal-session.gif is added)
<p align="center">
  <img src="assets/terminal-session.gif" alt="Interactive In-World ConPTY Terminal Session Demo" width="680" />
</p>
-->

| Terminal Capability | Architecture & Safeguards |
|---|---|
| **Walk-Up Terminal Access** | Walk up to any desk and press `[E]` to slide open an interactive full-fidelity terminal powered by `@xterm/xterm` and `@xterm/addon-fit`. |
| **Keyboard Isolation** | While typing in the terminal, keyboard inputs (`WASD`, hotkeys) are isolated to the terminal session so you never accidentally move your character. |
| **Clean Escape & Pointer Recovery** | Pressing `[Escape]` detaches the terminal viewer without stopping background agent execution and immediately presents a focusable prompt to re-engage pointer lock. |
| **Live ConPTY Streaming** | Connected via Socket.IO with sequence-deduplicated history, monotonic sequence numbers, 4KB chunking, and rate limiting (100 inputs/sec). |
| **Shared 3D Monitor Stream** | Reference-counted `TerminalStreamStore` shares live PTY sessions between the 3D desk monitor (`LiveTerminalMonitorSurface`) and the slide-over `TerminalPanel`, so closing the 2D viewer never detaches the in-world monitor feed. |
| **Process Status Telemetry** | Live process runtime counter, truthful status badges (`running`, `exited`, `crashed`, `stopped`), exit code banners, and auto-reconnect reconciliation. |

</details>

<details>
<summary><b>5. Desk-Side Hiring, Customization & Safe Reassignment</b> <i>(Click to expand)</i></summary>
<br/>

<!-- Hiring Studio Media Placeholder (uncomment once assets/creature-customizer.png is added)
<p align="center">
  <img src="assets/creature-customizer.png" alt="Creature Hiring & Customization Studio Demo" width="680" />
</p>
-->

| Recruitment Feature | Specification & Safety Guardrails |
|---|---|
| **In-World Recruitment** | Press `[E]` on any unoccupied desk to open the Creature Hiring Studio pre-selected to that desk. |
| **Strict Catalog Validation** | Species, color variants, and tool profiles are validated against `CREATURE_SPECIES_CATALOG` (`shared/src/schemas/agent.ts`), rejecting arbitrary file paths or malformed configurations. |
| **Safe Archival & Displacement Guards** | If you reassign or archive an agent currently running a task, the system requires explicit user confirmation, halts running processes cleanly, and reconciles interrupted tasks to prevent orphaned OS processes. |

</details>

<details>
<summary><b>6. Task Board, Prompt Preview & Confirmation Gate</b> <i>(Click to expand)</i></summary>
<br/>

<!-- Task Board Media Placeholder (uncomment once assets/task-board.png is added)
<p align="center">
  <img src="assets/task-board.png" alt="Interactive Task Kanban Board and Prompt Preview Gate" width="680" />
</p>
-->

| Task Management System | Execution Pipeline & Quality Checks |
|---|---|
| **Interactive Kanban Board** | Wall-mounted in 3D (press `[E]` to view) and available as a dedicated tab in the 2D Dashboard. Tasks transition through `backlog` ➔ `ready` ➔ `in_progress` ➔ `review` ➔ `done`. |
| **Prompt Preview** | View rendered agent prompt templates with parameter substitutions before execution. |
| **Safety Confirmation Gate** | Real coding CLI profiles (`agy`) enforce a strict manual confirmation step (`TASK_UNCONFIRMED` error code) before spawning host processes. |
| **Attempt Tracking & History** | Full record of run attempts, timestamps, exit codes, and sanitized failure reasons persisted in SQLite. |

</details>

<details>
<summary><b>7. Optional GitHub Issues & PR Integration</b> <i>(Click to expand)</i></summary>
<br/>

<!-- GitHub Integration Media Placeholder (uncomment once assets/github-integration.png is added)
<p align="center">
  <img src="assets/github-integration.png" alt="GitHub Issues and Pull Requests Workspace Integration" width="680" />
</p>
-->

| GitHub Feature | Security Model & Mechanics |
|---|---|
| **Zero-Setup Optional Mode** | The entire office works 100% offline with manual tasks. GitHub integration is entirely optional. |
| **Safe Repository Linking** | Connect repositories via `owner/repo` or HTTPS URLs. Access tokens are kept strictly server-side and never returned in plaintext to the browser (`hasGithubToken: boolean`). |
| **Issue & PR Browser** | Paginated issue and pull request browsing with TTL caching, manual refresh, and typed error handling (rate-limiting, auth errors, network failures). |
| **Import as Task** | Convert GitHub issues into agent tasks with automatic safety warnings for untrusted external prompt content. |

</details>

<details>
<summary><b>8. Procedural Web Audio Engine & Accessibility</b> <i>(Click to expand)</i></summary>
<br/>

#### 100% Procedural Synthesizer
> Built natively with the browser Web Audio API (`AudioContext`). Zero external MP3/WAV assets or network bandwidth needed:

| Sound Effect | Trigger Event | Audio Synthesis Characteristics |
|:---:|---|---|
| 👟 | **Footstep Clicks** | Soft footstep clicks during player locomotion. |
| 🖱️ | **UI Interaction** | UI pops and hover clicks on interactables. |
| ⌨️ | **Keyboard Typing** | Subtle ambient keyboard typing clicks near working desks. |
| 🔔 | **Chimes & Alerts** | Cheerful musical chimes for task completion, waiting prompts, and error alerts. |

<br/>

#### Controls & Accessibility
| Feature | Implementation |
|---|---|
| **Audio Controls** | Master volume slider and one-click mute in both Settings and the 3D HUD (persisted in `localStorage`). |
| **Accessibility (a11y)** | WCAG high-contrast text and icons on all badges, prominent focus-visible rings for keyboard-only navigation, and respect for `prefers-reduced-motion` and `prefers-contrast`. |

</details>

<details>
<summary><b>9. Dual Agent Execution Engines</b> <i>(Click to expand)</i></summary>
<br/>

| Engine Profile | Operating Mode | Capabilities & Security Guarantees |
|---|:---:|---|
| **1. Deterministic Mock Adapter**<br/>`profileId: "mock"` | Simulated (Offline) | • Works anywhere, offline, with zero installation.<br/>• Interactive terminal simulation: responds to `echo <text>`, `need_input`, `hang`, `exit <code>`, `crash`.<br/>• Deterministic automated task scenarios (`controlled_output`, `needs_input`, `success`, `nonzero_exit`, `crash`). |
| **2. Real ConPTY Google Antigravity Adapter**<br/>`profileId: "antigravity"` | Native OS Process | • Spawns the authentic `agy` CLI (v1.4.0) via `node-pty` using Windows native ConPTY or Unix pseudoterminals.<br/>• Strict workspace boundary confinement (`fs.realpathSync` validation).<br/>• Environment variable sanitization (stripping dangerous host variables).<br/>• Discrete argument vectors (zero shell string concatenation). |

</details>

<details>
<summary><b>10. Local-First Persistence & Self-Healing Startup</b> <i>(Click to expand)</i></summary>
<br/>

| Persistence Architecture | Details & Self-Healing Guarantees |
|---|---|
| **High-Performance SQLite with WAL Mode** | Fast synchronous queries via `better-sqlite3` with Write-Ahead Logging (`PRAGMA journal_mode = WAL`) and foreign key constraints enabled. |
| **Versioned Transactional Migrations** | Numbered migrations (`001_initial_schema.ts` through `005_personalization.ts`) tracked in `schema_migrations`. |
| **Automatic Startup Crash Reconciliation** | If the server is killed or machine reboots while agents are `working` or tasks are `in_progress`, server startup automatically detects stale states, marks interrupted tasks as `interrupted`, transitions agents to `idle`, and ensures zero ghost processes linger. |
| **Dedicated CLI Tools** | Includes `npm run db:migrate` and `npm run db:reset` scripts for clean developer automation. |

</details>

<details>
<summary><b>11. Multi-Room Spatial Architecture & Segmented Colliders</b> <i>(Click to expand)</i></summary>
<br/>

| Expansion Feature | Architecture & Physics Mechanics |
|---|---|
| **Interconnected 5-Zone Layout** | Seamlessly connects 5 dedicated functional zones: **Main Open Office**, **Conference Room**, **Server Room**, **Breakroom & Cafe**, and **Outdoor Patio & Rooftop Garden**. |
| **Physical Doorway Portals** | 4 non-teleporting walk-through doorways (`door-conference`, `door-server`, `door-breakroom`, `door-patio`) with detailed wooden arch trim. |
| **Segmented Rapier Wall Colliders** | Procedural wall segment generator (`buildMultiRoomColliders`) replaces single-room outer box colliders with segmented wall pieces and corridor doorjambs, preventing player clipping or wall trapping. |
| **Multi-Room Occlusion & Bounds** | Composite bounds checking (`isPointInAnyRoom`) and door-aware line-of-sight raycasting (`insideRoom`) ensuring interaction crosshair accurately targets props across thresholds. |

</details>

<details>
<summary><b>12. Atmospheric Day/Night Cycle & Dynamic Weather</b> <i>(Click to expand)</i></summary>
<br/>

| Environment System | Simulation & Rendering Features |
|---|---|
| **Time-of-Day Atmosphere Engine** | Smooth continuous interpolation across 4 keyframe atmospheres: **Neon Night** (`0.0`/`1.0`), **Dawn** (`0.25`), **Noon** (`0.50`), and **Sunset/Twilight** (`0.75`). |
| **Flexible Cycle Modes** | Choose between `realtime` (synced to local system clock), `accelerated` (dynamic 10-minute full day/night loop), or `fixed` (manual time scrubber in HUD). |
| **Ceiling Pendant Light Fixtures** | Low-poly hanging ceiling pendants across all four rooms that automatically activate at dusk/night, casting warm pools of light onto floorboards. |
| **Dynamic Window Weather Shaders** | 250 instanced falling rain streaks outside north windows paired with custom procedural window glass UV-perturbation droplet shaders (`WindowGlassPane`). |
| **Blended Rain Audio** | Smooth logarithmic crossfade between sunny silence and procedural rain ambience (`rain_loop.mp3`). |

</details>

<details>
<summary><b>13. Server Room Telemetry & Conference Room Projector</b> <i>(Click to expand)</i></summary>
<br/>

| Telemetry & Presentation System | Operational Details & Interactivity |
|---|---|
| **Real-Time Host Metrics API** | `GET /api/system/metrics` gathers authoritative host CPU load, process RSS memory, SQLite database disk size, active agent processes, and DB row counts. |
| **42U Server Racks with Blade LEDs** | 3 physical server racks in the Server Room featuring instanced front blade LEDs that animate in real time: 🟢 green for normal activity, 🟡 amber during active agent builds/tasks, and 🔴 red on task failure. |
| **Interactive Retro CRT Console** | Walk up to the server terminal (`server-terminal-1`) and press `[E]` to slide open the live retro green CRT diagnostic dashboard. |
| **Interactive Conference Projector & Speakerphone** | 16:9 west-wall conference presentation display (`projector-screen-1`) rendered via Drei `<Html transform>` and illuminated by a ceiling-mounted projector unit (`conference-ceiling-projector-1`) with a volumetric light cone. Press `[E]` at the screen to cycle live slides (**[PR Dashboard]** ➔ **[Active Swarm Tasks]** ➔ **[Backend Diagnostics]**), or press `[E]` on the tabletop speakerphone puck (`conference-speakerphone-1`) to toggle projector power on/off. |
| **Conference Room Furnishings & Props** | Equipped with 3 tall potted corner plants (`conference-plant-nw`, `conference-plant-ne`, `conference-plant-se`, fiddle-leaf and snake plant variants with Rapier colliders) plus tabletop meeting props (water pitcher & tumblers tray, 3 laptops, and 2 spiral notebooks with pens). |

</details>

<details>
<summary><b>14. Creature Waypoint Navigation & Breakroom Idling</b> <i>(Click to expand)</i></summary>
<br/>

| Navigation & Idling System | Behavioral Mechanics |
|---|---|
| **25-Node A\* Waypoint Graph** | Pure-data waypoint topology (`NAV_NODES` in `navGraph.ts`) linking desks, doorways, conference chairs, breakroom relaxation zones, and outdoor patio waypoints with collision-checked A* pathfinding. |
| **Autonomous State Machine** | Agents smoothly transition between states: `WORKING` at workstations, `TRANSITIONING` walking between rooms (with procedural leg/arm stride and walking wobble), `IDLE_BREAKROOM` lounging in beanbags with coffee mugs, and `MEETING` seated around the conference table. |
| **Breakroom Espresso Bar & Neon Sign** | Fully modeled breakroom featuring an interactable espresso machine (`breakroom-coffee-1`), glowing coffee-cup `"CAFE"` neon wall sign (`breakroom-neon-cafe`), ceramic mugs, water cooler, and comfy beanbags. |
| **Caffeinated Speed Buff** | Press `[E]` at the espresso machine to trigger a procedural coffee brewing sound and gain a 30-second **Caffeinated Speed Buff** (`+20%` walk speed) accompanied by 3D anime speed trails and a HUD status indicator. |
| **Snack & Drink Vending Machine (`Sugar Rush`)** | Retro-teal vending machine (`breakroom-vending-1`) along the Breakroom West wall stocked with 3 shelves of cans and snacks. Press `[E]` to dispense a random item (`Iced Matcha Can`, `Pixel Sea-Salt Chips`, `Sparkling Berry Soda`, or `Dark Choco Bar`) and gain a 20-second **Sugar Rush** walk speed boost (`+15%`, stackable with Caffeinated) with a HUD pill badge. |

</details>

<details>
<summary><b>15. Breakroom Multi-Channel TV & CCTV Surveillance</b> <i>(Click to expand)</i></summary>
<br/>

| Multi-Channel TV System | Technical Architecture & Features |
|---|---|
| **Stylized Retro Television** | Wall-mounted 16:9 retro television (`tv-breakroom-1` at `[5.0, 1.85, 14.85]`) featuring rounded bezel bumpers, angled bunny-ear antennas, rotary channel dials, glowing power indicator LED, and subtle scanline sheen. |
| **Channel 1: Live CCTV Surveillance** | Secondary `THREE.PerspectiveCamera` anchored at `[0, 5.5, -5.5]` in the Main Open Office angled 45° down. Renders into an offscreen `512×288` `WebGLRenderTarget` throttled to authentic ~15 FPS (`66ms`) security camera framerate with monochrome green palette, scanlines, and digital timestamp HUD (`REC ● YYYY-MM-DD HH:MM:SS`). |
| **Enlarged Tactical Monitor** | Holding `[E]` (>240ms) while targeting the TV presents an immersive 70% viewport tactical security monitor overlay directly in front of the player's view with `[RELEASE E TO EXIT]`. |
| **Channel 2: AI Office News Network** | Dynamic offscreen HTML5 2D `<canvas>` rendered to `THREE.CanvasTexture` displaying live parody news headlines derived truthfully from backend state (active agent task completions, SQLite DB file size, weather radar status), glowing `"LIVE"` bug, and animated news anchor. |
| **Channel 3: Lo-Fi Chill Synthwave & Radio** | Procedural color-shifting synthwave visualizer with floating low-poly geometric patterns and audio equalizer bars, integrated with live YouTube Lo-Fi Radio streaming. |
| **3D Spatial Audio & Attenuation** | Procedural Web Audio recipes (`tv_switch`, `tv_static`, `tv_news_jingle`, `tv_lofi_hum`) routed through dedicated `tvGain`. Features realistic 3D distance attenuation (full volume within 2.5m, logarithmic fade to `0.0` at 9m outside breakroom doorway) and automatic standby muting. |

</details>

<details>
<summary><b>16. Interactive Conference Whiteboard & Canvas Mirroring</b> <i>(Click to expand)</i></summary>
<br/>

| Whiteboard System | Technical Architecture & Features |
|---|---|
| **Stylized 3D Model & Placement** | Mounted on Conference Room South wall (`[-13, 1.6, 2.35]`, `2.8m × 1.4m × 0.08m`) facing North toward the conference table with brushed aluminum frame (`#94a3b8`), lower marker tray holding 3 colorful dry-erase pens and felt eraser block, and glossy dry-erase plane (`#f8fafc`). |
| **Interactive Drawing Overlay** | Press `[E]` to slide open the full-screen cartoon HUD drawing interface (`WhiteboardOverlay.tsx` + `WhiteboardToolbar.tsx`). Features 4 preset marker colors (Charcoal `#1e293b`, Blueprint Blue `#2563eb`, Emerald Green `#059669`, Coral Red `#dc2626`) plus a custom color picker, 3 stroke widths (Fine `3px`, Medium `6px`, Bold `12px`), and radius-based felt eraser (`24px`). |
| **Pastel Sticky Notes & Mind-Maps** | Draggable pastel sticky notes (Yellow `#fef08a`, Cyan `#bae6fd`, Pink `#fbcfe8`) with inline editable text for agile planning, sprint tasks, and architectural notes. |
| **Dynamic Three.js Texture Mirroring** | Offscreen `1024×512` HTML5 2D `<canvas>` bound to Three.js `CanvasTexture` with `needsUpdate = true` throttled via `requestAnimationFrame` (capped at 60 FPS), updating the 3D in-game wall texture in real time. |
| **Client-Side Persistence & Undo/Redo** | Serialized into browser `localStorage` (`creature_whiteboard_conference_v1`) with Zod schema validation (`WhiteboardSnapshotSchema`), corruption fallback, full 50-action undo/redo stack (`Ctrl+Z` / `Ctrl+Y`), and clear-board confirmation dialog. |

</details>

<details>
<summary><b>17. Room-Aware Acoustic Zone Dampening Engine</b> <i>(Click to expand)</i></summary>
<br/>

| Acoustic Engine Feature | Web Audio Architecture & Mechanics |
|---|---|
| **Spatial Room Determination** | Spatial acoustic manager (`acousticEngine.ts`) evaluates player position against room bounding boxes across all 5 zones (`main`, `conference`, `server`, `breakroom`, `patio`) with a `0.6m` doorway hysteresis margin preventing seam flutter. |
| **Low-Pass Filter Topology** | Sound pipeline routes through `[Source] ➔ [Distance GainNode] ➔ [BiquadFilterNode (lowpass)] ➔ [Room Attenuation GainNode] ➔ [Master Gain]`. Preserves full `20,000 Hz` frequency in the player's current room while dropping cutoff to `450 Hz`–`600 Hz` across doorway openings. |
| **Smooth Frequency Crossfading** | Crossing doorway arches modulates filter frequency via `exponentialRampToValueAtTime` over `0.35s`, delivering an authentic transition from open-air acoustic clarity to muffled interior reverberation. |
| **Procedural Room Ambience Loops** | Synthesizes continuous room-specific background loops: Server Room (60 Hz transformer drone, fan whirr, random disk seek chirps), Breakroom (refrigerator hum and coffee bubbling), Conference Room (subtle room resonance and projector cooling hum), and Outdoor Patio (open breeze and gentle songbird chitter). |
| **Tab-Visibility & Mute Safeguards** | Sound graphs halt and mute immediately on browser tab blur (`visibilitychange` / `setTabHidden`) and respect global mute settings. |

</details>

<details>
<summary><b>18. Outdoor Patio & Rooftop Garden Expansion</b> <i>(Click to expand)</i></summary>
<br/>

| Patio System | 3D Environment & Atmospheric Mechanics |
|---|---|
| **Open-Air Rooftop Wing** | Located north of the Main Open Office at `center: [0, 0, -11]` (`12m × 8m`), accessible via exterior walk-through doorway arch (`door-patio` at `[0, 0, -6]`). Expands world bounds northward to `Z = -16`. |
| **Stylized Low-Poly Props** | Warm cedar wood deck planking, white / wrought-iron perimeter safety railings (`1.1m` Rapier colliders), 4 corner planter boxes with lush emerald shrubbery and flowering miniature trees, and 2 wooden picnic tables with pastel sun umbrellas (`[-3.5, 0, -11]` and `[3.5, 0, -11]`). |
| **Dynamic Weather Reactivity** | Deck wood planking reacts dynamically to weather state: increases timber surface reflection and specular sheen (`roughness: 0.22`, `metalness: 0.35`), projects animated rain ripple decals, and displays raindrop splashing effects along railings when rain is active. |
| **Open-Ceiling Architecture** | `RoomShell` renders an open sky ceiling over the patio deck, providing unobstructed views of the procedural skybox, sun/moon trajectory, and instanced rain streak shaders. |

</details>

<details>
<summary><b>19. Creature Rooftop Navigation & Break Time</b> <i>(Click to expand)</i></summary>
<br/>

| Navigation & Behavior | In-World Interaction & AI Mechanics |
|---|---|
| **Expanded Outdoor Nav Graph** | 25-node A* navigation graph (`NAV_NODES`) including 5 patio waypoints (`patio-entrance`, `patio-center`, `patio-table-west`, `patio-table-east`, `patio-railing-north`), complete with obstacle collision verification (`>= 0.8m` clearance) and smooth doorway corridor traversal. |
| **Patio Break-Time Companion Slots** | Idle creatures walk out through `door-patio` to take breaks at outdoor companion slots (`patio-table-1`, `patio-table-2`, `patio-railing-1`) with relaxed leaning postures and animated coffee/tea mug accessories. |
| **Contextual Outdoor Speech** | Creatures share situational dialogue bubbles while enjoying the rooftop ("Enjoying the fresh air...", "Nice day for an outdoor sprint review!", "The garden looks thriving today."). |

</details>

<details open>
<summary><b>20. Creature Wearables & Desk Personalization (Phase 21)</b> <i>(Click to collapse/expand)</i></summary>
<br/>

| Personalization System | Catalog Items & Technical Details |
|---|---|
| **Creature Wearables (`WardrobePanel`)** | 4 finite catalog slots rendered with zero-leak procedural R3F geometry (`CreatureWearables.tsx`): **Headwear** (`propeller_cap`, `studio_headphones`, `wizard_hat`, `beanie`, `top_hat`), **Eyewear** (`nerd_glasses`, `cyber_visor`, `sunglasses`, `monocle`), **Neckwear** (`winter_scarf`, `dev_lanyard`, `bowtie`), and **Handheld** (`rubber_duck`, `stylus_pen`, `coffee_mug`). |
| **Species-Aware Rig Sockets** | Wearables attach to `headRef`, `torsoRef`, and `rightArmRef` with automatic tall-ear Y-offsets (`fox_pointed`, `owl_tufts`), capybara yuzu fruit coordination, and breakroom mug handoff to prevent clipping. |
| **3D Turntable Wardrobe & Hiring** | Interactive `AvatarPreviewTurntable` with drag rotation, step buttons, and angle slider (`0°–360°`), accessible from `AgentCard`, `AgentManagementView`, and directly inside `HiringView` before recruiting. |
| **Desk Accessories (`DeskDecoratorPanel`)** | Customize each workstation with **Plants** (`bonsai_tree`, `succulent_pot`, `cactus_terrace`, `terrarium_globe`), **Toys** (`mini_duck`, `newtons_cradle`, `retro_robot`, `lava_lamp`), **Keyboards** (`default_office`, `pastel_mechanical`, `cyber_rgb_split`, `retro_beige_terminal`), **Wall Posters** (`code_or_die`, `git_push`, `pixel_mountains`, `coffee_syntax`), and **3D Sticky Notes** (up to 120 chars, 4 pastel swatches `#fef08a`, `#bae6fd`, `#fbcfe8`, `#bbf7d0`). |
| **Real-Time Sync & Persistence** | Validated via `@creature/shared` Zod catalogs (`personalization.ts`), persisted in SQLite (`005_personalization.ts`), and synced across clients via `PATCH /api/agents/:id/wearables`, `PATCH /api/desks/:id/accessories`, and Socket.IO (`agent:wearables_updated`, `desk:accessories_updated`). |

</details>

<details open>
<summary><b>21. Dynamic Workstation Lock Screens</b> <i>(Click to collapse/expand)</i></summary>
<br/>

| Lock Screen Feature | Rendering & Visual Details |
|---|---|
| **Procedural `512×320` Canvas Textures** | Idle workstation monitors render crisp offscreen HTML5 2D `<canvas>` lock screens bound to `THREE.CanvasTexture` (`lockScreenTexture.ts`). |
| **7 Curated Background Themes** | Each desk receives a themed backdrop (`mountain_sunset`, `cyberpunk_grid`, `aurora_borealis`, `deep_space`, `ocean_twilight`, `matrix_rain`, `minimal_gradient`) via `resolveLockScreenTheme`. |
| **Live Local Clock & Date** | Displays the real local time digital clock, formatted date, and lock screen status indicators on idle monitors. |

</details>

<details open>
<summary><b>22. Autonomous Cartoon Office Cat & Cat House</b> <i>(Click to collapse/expand)</i></summary>
<br/>

| Cat Pet System | Behavior, Visuals & Scheduling |
|---|---|
| **2-Tone Cel-Shaded Cartoon Rig** | Stylized low-poly cat (`CatModel.tsx`, `useToonGradient.ts`, `ToonPart.tsx`) with `<meshToonMaterial />` 2-step gradient map, `<Outlines />` in `#3a332c`, detached floating paws, articulated tail, and `OpenEyesGroup` / `ClosedEyesGroup`. |
| **Corner Cat House & Collider** | Cozy A-frame `CatHouse` in the southwest corner of the main office with pastel mint cushion, nameplate, food/water bowl, and Rapier footprint collider (`CAT_HOUSE_CONFIG`). |
| **28-Node Multi-Room Waypoint Graph** | Symmetric waypoint topology (`catNavigation.ts`) with doorway pass-through nodes and A* pathfinding (`findPath`) so the cat roams smoothly across all 5 office zones without clipping walls or furniture. |
| **Proximity Hysteresis & `[E]` Petting** | Pure FSM (`catFsm.ts`) with `2.6` / `4.2` unit proximity hysteresis: approaching makes the cat sit and track the player's head; pressing `[E]` triggers a `1.8s` `PETTING` reaction with happy closed eyes, squash-and-stretch bounce, faster tail wag, and floating heart particles (`CatParticles.tsx`). |
| **Day/Night Sleep Schedule** | Synced to the office clock (`isSleepTime`): at **12:00 AM (`00:00`)** the cat walks to its Cat House and curls up (`SLEEPING`) with slow breathing and `Zzz` particles until **7:00 AM (`07:00`)** (and spawns asleep if loaded during sleep hours). Pressing `[E]` near a sleeping cat shows `"Shh... the cat is sleeping"` without waking it. |

</details>

<details open>
<summary><b>23. Playable Breakroom Arcade Machines</b> <i>(Click to collapse/expand)</i></summary>
<br/>

| Arcade System | Cabinet & Gameplay Details |
|---|---|
| **2 Retro Arcade Cabinets** | Positioned along the Breakroom's East wall (`BREAKROOM_ARCADE_MACHINES` in `worldConfig.ts`) with cel-shaded `SoftBoxGeometry` housings, illuminated marquees, joysticks, and action buttons (`BreakroomProps.tsx`). |
| **Cabinet 1: `NEON SNAKE`** | Blue/cyan cabinet (`breakroom-arcade-1`) launching a `16×16` grid Snake mini-game (`ArcadeOverlay.tsx`) with `WASD`/Arrow steering, procedural sound effects, and `localStorage` high-score persistence (`creature_arcade_high_snake`). |
| **Cabinet 2: `PIXEL BREAKER`** | Pink/amber cabinet (`breakroom-arcade-2`) launching a classic brick-breaker mini-game with `A`/`D` or Left/Right paddle controls, stage-clear & game-over states, and persistent high scores. |
| **Seamless Modal & Pointer Lock** | Pressing `[E]` opens `ArcadeOverlay` (`arcade_game` interaction panel), cleanly exits pointer lock, and lets you restart with `Space`/`Enter` or exit back to the 3D office with `Escape`. |

</details>

<details open>
<summary><b>24. Live CLI Terminal Rendering on 3D Monitors</b> <i>(Click to collapse/expand)</i></summary>
<br/>

| Live Monitor System | Architecture & Rendering Details |
|---|---|
| **Full ANSI/VT Emulation** | Active workstation monitors (`LiveTerminalMonitorSurface` in `Room.tsx`) display the creature's real `@xterm/xterm` terminal buffer (`80×24`, 1,000-line scrollback) instead of placeholder bars, supporting ANSI 16/256/truecolor RGB, bold text, inverse styling, and a blinking cursor. |
| **Reference-Counted Stream Store** | Shared `TerminalStreamStore` (`client/src/realtime/terminalStreamStore.ts`) coordinates per-agent Socket.IO subscriptions (`acquire`/`release`), sequence deduplication (`lastSeq`), and auto-reconnect re-attachment so opening or closing `TerminalPanel` never interrupts the 3D monitor stream. |
| **High-DPI `1024×640` CanvasTexture** | `createLiveTerminalTexture` (`client/src/world/liveTerminalTexture.ts`) paints contiguous styled text runs onto an offscreen `1024×640` HTML5 `<canvas>` with a compact status header (`agy — <agentName>` with green working / amber waiting / gray exited dot) and `anisotropy = 8` mipmap filtering. |
| **Dirty-Flagged ~15 FPS Throttling** | Repaints and flags `texture.needsUpdate = true` only when terminal output changes or the cursor blinks, throttled to `66ms` (`~15 FPS`) to preserve smooth 3D frame budgets across concurrent running agents. |

</details>

<details open>
<summary><b>25. Model Selection, RGB Lights, Speakers & Server Security</b> <i>(Click to collapse/expand)</i></summary>
<br/>

| Facility & Agent Feature | Implementation Details |
|---|---|
| **AI Model & Reasoning Effort** | Choose from `ANTIGRAVITY_MODEL_PRESETS` (`gemini-4-neon`, `gemini-4-hydrogen`, `claude-sonnet-5.5`, etc.) and `AGENT_EFFORT_OPTIONS` (`low`, `medium`, `high`) directly in `HiringView` and `TerminalPanel`, passed safely to `AgentService` and `agy`. |
| **RGB Perimeter Lights (`rgb-switch`)** | Office-wide RGB LED strip lighting (`RgbPerimeterLights.tsx`) toggled on/off via an interactive wall switch (`[E]`). |
| **Main Office Lo-Fi Speakers (`speaker-switch`)** | Wall-mounted main office speakers (`OfficeSpeakers.tsx`) streaming Lo-Fi radio with `[E]` toggle control. |
| **Server Room PIN, NOC & Cooling** | PIN-protected keypad entrance (`server-door-keypad` with 3-attempt lockout and `localStorage` PIN persistence), interactive NOC monitor wall (`noc-monitor-wall`), and HVAC cooling controls (`server-cooling`) in `ServerRoomModals.tsx`. |
| **Whiteboard Custom Colors & UI** | Modular whiteboard toolbar (`WhiteboardToolbar.tsx`) supporting custom marker colors, draggable sticky notes (`WhiteboardStickyCard.tsx`), and reduced drawing latency. |

</details>

<div align="right"><a href="#table-of-contents">▲ Return to Top</a></div>

---

<a id="controls-quick-reference"></a>
## 🎮 Controls Quick Reference

| Action | Key / Input | Notes |
|---|---|---|
| **Move Around** | `W`, `A`, `S`, `D` / Arrow Keys | Walks with procedural audio footsteps and natural hand bob/sway |
| **Look Around** | Mouse Move | Engages pointer lock |
| **Interact & Point** | `E` or Left Click | Raycasts up to 2.5m at desks, creatures, coffee machine, vending machine, arcade cabinets, server console, projector, speakerphone, TV, or whiteboard; triggers hand pointing |
| **Pet Office Cat** | `E` near the office cat | Pets the cat when awake (hearts & happy bounce) or shows `"Shh... the cat is sleeping"` when asleep in its Cat House |
| **Customize Wardrobe / Desk** | `E` at Desk / `👔 Wardrobe` | Opens Desk Decorator (`🎨 Customize Desk Decor`) or 3D Turntable Wardrobe in Agent Management & Hiring |
| **Draw on Whiteboard** | `E` at Conference Whiteboard | Opens interactive 1024×512 whiteboard drawing overlay with markers, sticky notes, eraser, and undo/redo |
| **Whiteboard Canvas Tools** | Mouse Drag, Click, `Ctrl+Z`/`Ctrl+Y` | Draw architectural sketches, place draggable stickies, undo/redo, and press `Escape` to close and persist |
| **Cycle TV Channel / Power** | `E` at Breakroom TV | Cycles channels (`[CCTV]` ➔ `[News]` ➔ `[Lo-Fi]` ➔ `[Standby]`) with 150ms static burst and tactile switch click |
| **Tactical CCTV Monitor View** | Hold `E` (>240ms) at Breakroom TV | Opens enlarged 70% viewport security camera surveillance overlay |
| **Brew Espresso (Speed Buff)** | `E` at Breakroom Coffee Bar | Triggers brewing sound and grants a 30-second `+20%` walk speed boost with 3D speed trails |
| **Vending Machine (Sugar Rush)** | `E` at Breakroom Vending Machine | Dispenses a random snack or drink and grants a 20-second `+15%` walk speed boost (stacks with espresso) |
| **Play Arcade Machines** | `E` at Breakroom Arcade | Opens Neon Snake or Pixel Breaker in `ArcadeOverlay` (`WASD`/Arrows to play, `Escape` to close) |
| **Inspect Server Telemetry** | `E` at Server Console / NOC / Cooling | Opens retro CRT telemetry, NOC monitor wall, or cooling HVAC modal; unlock door via `E` at Server Keypad |
| **Toggle RGB Lights & Speakers** | `E` at Wall Switches | Toggles office-wide RGB perimeter strip lighting (`rgb-switch`) or Main Office Lo-Fi speakers (`speaker-switch`) |
| **Cycle Projector Slide** | `E` at Conference Projector | Cycles through live PR Dashboard, Active Swarms, and Diagnostics slides |
| **Toggle Projector Power** | `E` at Conference Speakerphone | Toggles the Conference Room projector screen and ceiling light cone on or off |
| **Toggle Dashboard & Settings** | `Tab` or `Escape` | Toggles the 2D command dashboard overlay; automatically releases or resumes pointer lock |
| **Release Mouse / Close UI** | `Escape` | Closes terminal, modal dialog, or dashboard overlay; detaches terminal viewer cleanly |
| **Re-engage Pointer Lock** | Click anywhere or press `Enter`/`Space` | Auto-focuses "Click to look around" prompt |
| **Time & Weather Controls** | HUD Sliders & Buttons | Scrub time of day (0–24h), toggle cycle mode (`realtime`/`accelerated`/`fixed`), and toggle rain |
| **Toggle Physics Wireframe** | `F3` | Displays Rapier 3D colliders in real time |
| **Adjust Audio Volume** | HUD Slider or Settings | Persisted procedural synthesizer volume |
| **Toggle Audio Mute** | HUD Mute Button | Instantly silences all sound effects |
| **Adjust Mouse Sensitivity** | HUD Slider | Customizable look sensitivity |

<div align="right"><a href="#table-of-contents">▲ Return to Top</a></div>

---

<a id="architecture--data-flow"></a>
## 🏗️ Architecture & Data Flow

AI Creature Office is organized as a clean TypeScript npm workspace monorepo:

| Workspace Directory | Primary Role & Included Modules |
|---|---|
| `shared/` | Universal Zod schemas, TypeScript contracts, species catalog, pure state machines |
| `server/` | Express REST API, SQLite database (WAL), Socket.IO server, process adapters |
| `client/` | React 19 + Vite, Three.js / R3F / Rapier 3D world, xterm.js, Web Audio engine |
| `docs/` | Backend reference, 3D conventions, CLI profiles, acceptance tests, demo script |

<br/>

<details open>
<summary><b>View End-to-End System Flow Diagram</b> <i>(Click to collapse/expand)</i></summary>
<br/>

```text
┌──────────────────────────────────────────────────────────────────────────────────┐
│                           FRONTEND (@creature/client)                            │
│  ┌───────────────────────────────────┐    ┌───────────────────────────────────┐  │
│  │    Full-Screen 3D World (R3F)     │    │   Toggleable Dashboard Overlay    │  │
│  │ • 100vw/100vh Immersive Canvas    │    │ • Overview HUD & Office Metrics   │  │
│  │ • 5 Interconnected Office Zones   │    │ • Task Kanban Board & Preview     │  │
│  │ • Outdoor Patio & Rooftop Garden  │    │ • Creature Hiring & Customization │  │
│  │ • Interactive Whiteboard (1024x)  │    │ • GitHub Issues & Pull Requests   │  │
│  │ • Room-Aware Acoustic Audio Engine│    │ • Retro CRT Telemetry View        │  │
│  │ • A* Waypoint Navigation Graph    │    │ • Quick Toggle (Tab / Esc)        │  │
│  │ • Dynamic Day/Night & Weather     │    │ • Automatic Pointer Lock Mgmt     │  │
│  │ • Animated 1st-Person Hands (E)   │    │                                   │  │
│  │ • Rapier 3D Physics Character     │◄──►│                                   │  │
│  │ • Workstation Desks & Creatures   │    │ • Wardrobe & Desk Decorator       │  │
│  │ • Creature Wearables & Desk Decor │    │                                   │  │
│  │ • Dynamic Lock Screens (7 Themes) │    │                                   │  │
│  │ • Live CLI on 3D Monitors (xterm) │    │                                   │  │
│  │ • Autonomous Cat Pet & Cat House  │    │                                   │  │
│  │ • Breakroom Arcade (Snake/Breaker)│    │                                   │  │
│  │ • Unified Cel-Shaded Toon Pipeline│    │                                   │  │
│  │ • Interactive Props, Espresso & TV│    │                                   │  │
│  │ • Vending Machine & Conf. Props   │    │                                   │  │
│  │ • Slide-Over xterm.js Terminal    │    │                                   │  │
│  └─────────────────┬─────────────────┘    └─────────────────┬─────────────────┘  │
│                    └───────────────────────┬────────────────┘                    │
│                                            ▼                                     │
│               CreatureApiClient (REST)  +  SocketConnectionManager (WS)           │
└────────────────────────────────────────────┼─────────────────────────────────────┘
                                             │ HTTP (/api/*) & WebSocket (127.0.0.1:3001)
                                             ▼
┌──────────────────────────────────────────────────────────────────────────────────┐
│                      SHARED CONTRACTS (@creature/shared)                         │
│   Zod Boundary Schemas • Finite State Machines • Species Catalog • System Metrics│
└────────────────────────────────────────────┼─────────────────────────────────────┘
                                             ▼
┌──────────────────────────────────────────────────────────────────────────────────┐
│                           BACKEND (@creature/server)                             │
│  ┌──────────────────┐  ┌──────────────────┐  ┌────────────────────────────────┐  │
│  │   AgentService   │  │   TaskService    │  │   TerminalSessionManager       │  │
│  │ • Desk binding   │  │ • Prompt preview │  │ • BoundedOutputBuffer (256KB)  │  │
│  │ • Lifecycle FSM  │  │ • Confirm gate   │  │ • Multi-viewer attach/detach   │  │
│  │ • Self-healing   │  │ • Attempt store  │  │ • Monotonic sequence streaming │  │
│  ├──────────────────┤  └────────┬─────────┘  ├────────────────────────────────┤  │
│  │  SystemMetrics   │           │            │   SQLite Database (WAL Mode)   │  │
│  │ • Host CPU/RSS   │           │            │ • schema_migrations tracker    │  │
│  │ • DB size/stats  │           ▼            │ • settings, agents, desks,     │  │
│  └────────┬─────────┘  ┌─────────────────┐   │   tasks, attempts, repos       │  │
│           │            │ ProcessManager  │   │ • Stale state reconciliation   │  │
│           └───────────►│ • Max: 4 childs │──►└────────────────────────────────┘  │
│                        │ • Mock / ConPTY │                                       │
│                        └─────────────────┘                                       │
└──────────────────────────────────────────────────────────────────────────────────┘
```

</details>

<div align="right"><a href="#table-of-contents">▲ Return to Top</a></div>

---

<a id="complete-tech-stack"></a>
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
| **Validation** | **Zod** | `^3.24.2` (`shared`) / `^3.25.76` (`server`) | Runtime type safety and schema validation across client, server, and shared |
| **Testing** | **Vitest** | `^5.0.4` | Lightning-fast unit, integration, and UI test execution across monorepo |
| **Code Quality**| **ESLint** | `^9.20.1` | Flat config enforcing strict TypeScript quality across all workspaces |

<div align="right"><a href="#table-of-contents">▲ Return to Top</a></div>

---

<a id="quickstart-guide"></a>
## 🚀 Quickstart Guide

### Zero Local-Only File Requirement
> The project is built to clone and run cleanly from the repository lockfile without requiring pre-existing `.env` files, databases, or manual workspace directory creation.

<details open>
<summary><b>Step-by-Step Local Setup Instructions</b> <i>(Click to collapse/expand)</i></summary>
<br/>

#### 1. Clone & Install
```bash
git clone https://github.com/DevTamem/CreatureAgent.git
cd CreatureAgent
npm ci
```

#### 2. Initialize Database & Workspaces
```bash
# Runs versioned transactional migrations and seeds default desks (desk-1..desk-6)
npm run db:migrate
```
*(Note: Migrations also run automatically and idempotently whenever the backend server starts).*

#### 3. Build & Typecheck
```bash
npm run build
npm run typecheck
```

#### 4. Start the Application
Run server and client concurrently in two terminal windows:

- **Terminal 1 (Backend Server — `http://127.0.0.1:3001`):**
  ```bash
  npm run dev -w @creature/server
  ```
- **Terminal 2 (Frontend Client — `http://127.0.0.1:5173`):**
  ```bash
  npm run dev -w @creature/client
  ```

Open your browser at **`http://localhost:5173`** to enter the full-screen 3D Office directly (press **`[Tab]`** or **`[Escape]`** anytime to toggle the command dashboard)!

</details>

<div align="right"><a href="#table-of-contents">▲ Return to Top</a></div>

---

<a id="api--socketio-specification"></a>
## 🔌 API & Socket.IO Specification

<details>
<summary><b>View Complete REST API Reference (`/api/*`)</b> <i>(Click to expand)</i></summary>
<br/>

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
| `PATCH` | `/api/desks/:id/accessories` | Update desk accessories | Validates plants, toys, keyboards, posters, and sticky notes |
| `GET` | `/api/agents` | List all hired creatures | Includes species, color, desk, and runtime state |
| `POST` | `/api/agents` | Hire a new creature agent | Validates against `CREATURE_SPECIES_CATALOG` |
| `GET` | `/api/agents/:id` | Get agent details by ID | Returns agent model and process state |
| `PATCH` | `/api/agents/:id` | Update creature appearance/desk | Safe reassignment halts active work cleanly |
| `PATCH` | `/api/agents/:id/wearables` | Update creature wearables | Validates headwear, eyewear, neckwear, and handheld slots |
| `POST` | `/api/agents/:id/archive` | Archive creature (alias: `DELETE`) | Reconciles active task; halts running process |
| `POST` | `/api/agents/:id/start` | Launch creature process | Enforces concurrency limit (`max: 4`) |
| `POST` | `/api/agents/:id/stop` | Terminate running process | Sends `SIGTERM` / `SIGKILL` cleanup |
| `POST` | `/api/agents/:id/stdin` | Send raw input to terminal (alias: `/input`) | Max 4096 characters per request |
| `POST` | `/api/agents/:id/resize` | Resize terminal columns/rows | Values bounded between 1 and 500 |
| `GET` | `/api/tasks` | List all tasks | Filterable by status and assigned agent |
| `POST` | `/api/tasks` | Create a new task | Enters `backlog` state |
| `GET` | `/api/tasks/:id` | Get task by ID | Full task lifecycle and attempt records |
| `PUT` / `PATCH` | `/api/tasks/:id` | Update task fields/status | Validates status transitions and fields |
| `DELETE` | `/api/tasks/:id` | Delete a task | Removes task record from SQLite |
| `POST` | `/api/tasks/:id/assign` | Assign task to creature | Associates task with target agent |
| `GET` | `/api/tasks/:id/preview-prompt` | Preview rendered prompt | Shows template substitutions before running |
| `POST` | `/api/tasks/:id/confirm-prompt` | Confirm prompt for execution | Unlocks the execution safety gate |
| `POST` | `/api/tasks/:id/execute` | Start task execution | Requires prior prompt confirmation |
| `POST` | `/api/tasks/:id/cancel` | Cancel active task | Halts child process; sets status `interrupted` |
| `POST` | `/api/tasks/:id/retry` | Retry failed task | Increments retry counter and resets status |
| `GET` | `/api/tasks/:id/attempts` | Get execution history | Persisted timestamps, exit codes, and errors |
| `GET` | `/api/github/repositories` | List linked GitHub repos | Safe metadata; tokens held securely server-side |
| `POST` | `/api/github/repositories` | Link a GitHub repository | Accepts `owner/repo` or HTTPS Git URLs |
| `GET` | `/api/github/repositories/:id` | Get linked repository details | Returns repository metadata by ID |
| `DELETE` | `/api/github/repositories/:id` | Unlink repository | Cleans up linked records |
| `GET` | `/api/github/repositories/:id/issues` | Fetch open GitHub issues | TTL cached with manual refresh support |
| `GET` | `/api/github/repositories/:id/pulls` | Fetch open Pull Requests | TTL cached with pagination |
| `POST` | `/api/github/repositories/:id/issues/:issueNumber/import` | Import issue into task queue | Prepends untrusted content safety prompts |
| `GET` | `/api/system/metrics` | System telemetry & health | Live CPU load, memory RSS, SQLite DB file size, subagent count |

</details>

<details>
<summary><b>View Socket.IO Real-Time Event Protocol</b> <i>(Click to expand)</i></summary>
<br/>

The client and server maintain real-time synchronization over Socket.IO:

| Event Name | Direction | Payload | Description |
|---|---|---|---|
| `ping` / `pong` | Both | `{ timestamp }` | Connection health-check heartbeat |
| `state:snapshot` | Both | `StateSnapshotPayload` | Full synchronized snapshot of agents, runtime states, and tasks |
| `agent:subscribe` | Client ➔ Server | `{ agentId? }` | Subscribes socket to one agent room or `agents:all` |
| `agent:unsubscribe` | Client ➔ Server | `{ agentId? }` | Unsubscribes socket from one agent room or `agents:all` |
| `agent:state` | Server ➔ Client | `{ agentId, runtimeState, timestamp, seq? }` | Pushed immediately when creature posture or process state changes |
| `agent:wearables_updated` | Server ➔ Client | `{ agentId, wearables, timestamp }` | Pushed immediately when a creature's wardrobe outfit changes |
| `desk:accessories_updated` | Server ➔ Client | `{ deskId, accessories, timestamp }` | Pushed immediately when desk plants, toys, keyboards, posters, or sticky notes change |
| `task:state` | Server ➔ Client | `{ taskId, status, agentId?, timestamp }` | Pushed immediately when task advances |
| `terminal:attach` | Client ➔ Server | `{ agentId, cols?, rows? }` | Browser joins viewer room for specified creature |
| `terminal:detach` | Client ➔ Server | `{ sessionId, agentId? }` | Browser leaves viewer room (does NOT stop process) |
| `terminal:attached` | Server ➔ Client | `{ sessionId, agentId, history, cols, rows, status, seq, timestamp }` | Delivers recent scrollback buffer and session metadata on join |
| `terminal:output` | Server ➔ Client | `{ sessionId, agentId, data, seq, timestamp }` | Monotonic 4KB UTF-8 terminal chunk stream |
| `terminal:input` | Client ➔ Server | `{ sessionId, data }` | Key input from xterm.js (rate-limited to 100/sec) |
| `terminal:resize` | Client ➔ Server | `{ sessionId, cols, rows }` | Informs backend PTY adapter of viewport dimensions |
| `terminal:exit` | Server ➔ Client | `{ sessionId, agentId, exitCode, signal?, timestamp }` | Notifies viewers when underlying process exits |
| `operation:error` | Server ➔ Client | `{ code, message, context?, timestamp }` | Emitted when a socket command fails |

</details>

<div align="right"><a href="#table-of-contents">▲ Return to Top</a></div>

---

<a id="creature-species-catalog"></a>
## 🦊 Creature Species Catalog

Every creature in the office belongs to an approved species defined in `CREATURE_SPECIES_CATALOG`:

| Species | Identifier | Distinctive 3D Features | Default Color Palette |
|:---:|---|---|---|
| 🦊 **Kit Fox** | `species-fox` | Sharp triangular ears, bushy tail, alert posture | Amber Coat (`#f97316`) |
| 🦉 **Barn Owl** | `species-owl` | Horned feather tufts, curved wings, wide eyes | Midnight Plum (`#8b5cf6`) |
| 🦦 **River Otter** | `species-otter` | Rounded ears, sleek tail, playful paws | Lagoon Teal (`#06b6d4`) |
| 🐉 **Pocket Dragon** | `species-dragon` | Dual horns, spined back, tail, wings | Emerald Scale (`#10b981`) |
| 🦫 **Zen Capybara** | `species-capybara` | Blunt snout, peaceful stance, signature **Yuzu fruit** on head | Yuzu Citrus (`#d97706`) |
| 🦎 **Pixel Axolotl** | `species-axolotl` | 6 external feathery gill stalks, pastel frills | Sakura Pink (`#ec4899`) |
| 👾 **Office Sprite** | `default` | Emissive communicator antenna with glowing orb | Classic Pixel (`#6366f1`) |

<div align="right"><a href="#table-of-contents">▲ Return to Top</a></div>

---

<a id="security-boundaries--hardening"></a>
## 🛡️ Security Boundaries & Hardening

AI Creature Office is engineered with defense-in-depth safety controls for running agent processes on developer workstations:

<details open>
<summary><b>View System Security Boundary Topology</b> <i>(Click to collapse/expand)</i></summary>
<br/>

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

</details>

<br/>

| Security Domain | Defense Mechanism | Protection Guarantee |
|---|---|---|
| **No Remote Exposure** | `127.0.0.1` Loopback Binding | Server binds exclusively to `127.0.0.1` by default. |
| **Directory Traversal Protection** | `fs.realpathSync` Validation | Every workspace path is resolved through `fs.realpathSync` and verified to reside inside `allowedWorkspaceRoots`. Any attempt to escape via `..` or symlinks fails with `INVALID_WORKSPACE`. |
| **Discrete Argument Vectors** | Direct Array Execution | Real CLI invocations use discrete string arrays (`['run', '--prompt', ...]` passed directly to `node-pty`). No shell interpolation (`sh -c` or `cmd.exe /c`) is ever used. |
| **Environment Scrubbing** | Sanitized Child Environment | Child processes receive an allowlisted set of environment variables; host secrets and sensitive keys are stripped before process spawn. |
| **Redaction of Tokens in UI & Logs** | Pattern Scrubbing | GitHub tokens, Bearer headers, and API keys are automatically redacted from logs and terminal outputs. |
| **Memory Safety** | Bounded Ring Buffer | Terminal output is capped by `BoundedOutputBuffer` (256KB max per session) using UTF-8 multibyte-safe sliding window eviction. |

<div align="right"><a href="#table-of-contents">▲ Return to Top</a></div>

---

<a id="future-improvements--roadmap"></a>
## 🔮 Future Improvements & Roadmap

While all core and expansion phases (P00 through P21) plus the Cartoon Office Cat Pet are complete and verified, the project has an exciting roadmap of potential improvements and changes planned for future iterations.

<details open>
<summary><b>🌟 Planned & Exploratory Future Features</b> <i>(Click to collapse/expand)</i></summary>
<br/>

### 👥 1. Multi-Agent Swarms & Collaborative Workspaces
- **Pair Programming Creatures:** Enable two creatures to sit at adjacent workstations and collaborate on the same repository (e.g. one implementing code while the other runs tests and reviews PRs).
- **Meeting Table & Huddle Mode:** Creatures walk over to a central conference table when a multi-agent task or group code review is triggered.

### 📊 2. Interactive Analytics, Dashboards & Metric Visualizers
- **Automated Sprint Velocity & Burndown:** Real-time visual burndown chart and completed task velocity projected on the conference room projector screen.
- **SQLite Database Visualizer:** In-world terminal viewer displaying interactive SQLite table schemas, row counts, and migration history.

### 🤖 3. Additional Real Coding Agent CLI Profiles
- **Claude Code & Codex CLI Profiles:** Expand beyond Google Antigravity (`agy`) to natively support `claude-code`, OpenAI CLI agents, and custom local LLM tools (e.g. Ollama/Llama.cpp) through standardized profile adapters.
- **Agent Skill & MCP Tool Visualizers:** Physical toolboxes on creature desks representing connected Model Context Protocol (MCP) servers and plugins.

### 📜 4. Persistent SQLite Terminal Replay & Scrubbing
- **Time-Travel Terminal Replay:** Persist full terminal execution chunks in SQLite with an interactive scrubber bar, allowing you to rewind and play back the exact moment an agent wrote code or triggered a bug.
- **Diff & Artifact Inspector:** Visual file diff tree showing exactly which files the creature modified during their work session.

### 🎨 5. Expanded Personalization & Interactive Pet Behaviors
- **Seasonal Themes & Unlockables:** Add seasonal office decorations, extra wearable colorways, and achievement-based desk trophies.
- **Interactive Pet Toys & Sounds:** Add playable cat toys (yarn ball, laser pointer) and procedural purring/meowing audio cues for the office cat.

### 🌐 6. Team Mode & LAN Multiplayer
- **Spectator Presence:** Allow teammates on the same local network to join the 3D office as guest avatars to observe ongoing coding agent tasks and terminal outputs together in real time.

</details>

<div align="right"><a href="#table-of-contents">▲ Return to Top</a></div>

---

<a id="verification--quality-gates"></a>
## 🧪 Verification & Quality Gates

AI Creature Office enforces a comprehensive testing regime across all workspaces:

### Test Suite Commands
```bash
# Run all unit and integration test suites (81 test files)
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

<details open>
<summary><b>View Verified 12-Scenario Failure Test Matrix</b> <i>(Click to collapse/expand)</i></summary>
<br/>

All 12 edge cases and failure modes are automatically verified in `server/src/hardening/deliveryAcceptance.test.ts`:

| # | Verified Failure Scenario | Expected System Response & Protection Guarantee |
|:---:|---|---|
| 1 | ✅ **Missing Agent** | Attempting to start/inspect non-existent agent returns `404 AGENT_NOT_FOUND`. |
| 2 | ✅ **Disallowed Workspace** | Attempting to execute in an unapproved path returns `400 INVALID_WORKSPACE`. |
| 3 | ✅ **Invalid Profile** | Launching an unknown profile returns `400 INVALID_PROFILE`. |
| 4 | ✅ **Process Concurrency Cap** | Exceeding `maxConcurrentProcesses` returns `429 CONCURRENCY_LIMIT_REACHED`. |
| 5 | ✅ **Unconfirmed Prompt Gate** | Executing an unconfirmed task returns `400 TASK_UNCONFIRMED`. |
| 6 | ✅ **Reassigning Busy Agent** | Reassigning a working agent requires confirmation and cleanly halts active processes. |
| 7 | ✅ **Archiving Busy Agent** | Archiving an agent halts processes and transitions tasks to `interrupted`. |
| 8 | ✅ **Terminal Input Rate Limit** | Exceeding 100 inputs/sec returns rate-limit error without crashing the server. |
| 9 | ✅ **Stale Process Reconciliation** | Hard reboot/restart cleans up orphaned `working` states and marks tasks `interrupted`. |
| 10 | ✅ **Invalid GitHub Token** | Rejected GitHub credentials return sanitized `401 GITHUB_AUTH_FAILED`. |
| 11 | ✅ **GitHub Rate Limit** | GitHub API limits return structured `429 GITHUB_RATE_LIMITED` with reset headers. |
| 12 | ✅ **Malformed In-World Input** | Oversized stdin (`> 4096` chars) or out-of-bounds terminal dimensions (`> 500`) return `400 INVALID_INPUT`. |

</details>

<div align="right"><a href="#table-of-contents">▲ Return to Top</a></div>

---

<a id="documentation-index"></a>
## 📖 Documentation Index

| Document Title | File Link | Focus & Contents |
|---|---|---|
| **Master Architecture Plan** | [`PLAN.md`](./PLAN.md) | Master architectural plan, phase boundaries, and quality requirements. |
| **Implementation Status** | [`IMPLEMENTATION_STATUS.md`](./IMPLEMENTATION_STATUS.md) | Checkpoint verification record across all project phases (P00–P21) and Cat Pet. |
| **Acceptance Test Report** | [`docs/acceptance-test.md`](./docs/acceptance-test.md) | Comprehensive Phase 17 clean-checkout and 12-scenario acceptance report. |
| **Live Demo Walkthrough Script** | [`docs/demo-script.md`](./docs/demo-script.md) | Step-by-step 5–7 minute live presentation and walkthrough guide. |
| **Backend Reference Guide** | [`docs/backend.md`](./docs/backend.md) | Deep dive into backend architecture, SQLite WAL operations, and ConPTY mechanics. |
| **3D World Conventions** | [`docs/3d-world-conventions.md`](./docs/3d-world-conventions.md) | 5-zone coordinate systems, Rapier physics collision layers, cel-shaded art direction, and interactables. |
| **Antigravity Profile Specification**| [`docs/profiles/antigravity.md`](./docs/profiles/antigravity.md) | Real Google Antigravity CLI profile configuration and argument specification. |

<div align="right"><a href="#table-of-contents">▲ Return to Top</a></div>

---

<div align="center">

**Built with ❤️ for AI Agent Developers & 3D Enthusiasts.**<br/>
*Contributions, suggestions, and feedback are always welcome!*

</div>
