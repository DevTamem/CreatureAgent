# Multi-Room Office Expansion & Dynamic Environment

> **Agent Execution Protocol:**  
> Read this document before beginning work. Implement **one phase at a time** in strict numerical order (Phase 18.1 through Phase 18.4). Do not skip ahead or implement multiple phases in a single session. After completing each phase, run the phase-specific tests and verify the acceptance criteria before updating `IMPLEMENTATION_STATUS.md` and proceeding.

---

## 🗺️ Architectural Overview & Layout

The expansion enlarges the single 14m × 12m office into a contiguous four-zone interconnected facility with seamless physical doorways (no teleports, loading screens, or canvas unmounting):

```
                                [North Windows: X = -4, 0, 4, Z = -6]
┌─────────────────────────────────┐   │   ┌─────────────────────────────────┐
│     📊 CONFERENCE ROOM          │   │   │       🖥️ SERVER ROOM            │
│  Size: 10m (W) × 9m (D)         ├───┴───┤  Size: 10m (W) × 8m (D)         │
│  Center: [-13, 0, -2]           │       │  Center: [13, 0, -3]            │
│  Props: Projector, Oval Table   │       │  Props: Server Racks, CRT, LEDs │
└──────────────┬──────────────────┘       └───────────────┬─────────────────┘
               │ Doorway (X = -7, Z = -2)                 │ Doorway (X = 7, Z = -3)
┌──────────────┴──────────────────────────────────────────┴─────────────────┐
│                           🏢 MAIN OPEN OFFICE                             │
│  Size: 14m (W) × 12m (D), Center: [0, 0, 0]                               │
│  Props: Desks 1–4, Planters, Bookshelf, Task Board                        │
└─────────────────────────────────────────┬─────────────────────────────────┘
                                          │ Doorway (X = 5, Z = 6)
                                          │
                         ┌────────────────┴────────────────┐
                         │      ☕ BREAKROOM & CAFE        │
                         │  Size: 11m (W) × 8m (D)         │
                         │  Center: [5, 0, 11]             │
                         │  Props: Coffee Maker, Beanbags  │
                         └─────────────────────────────────┘
```

---

## 📋 Phase 18.1: Multi-Room Spatial Architecture & Colliders

### 🎯 Objective
Expand the single-room schema in `worldConfig.ts` into a multi-room interconnected floorplan with dynamic doorway openings in `WallVisual` and non-clipping Rapier physics colliders.

### 📁 Files Impacted
- `client/src/world/worldConfig.ts` — Define `ROOMS`, `DOORWAYS`, composite `WORLD_BOUNDS`, and multi-room `isOutOfBounds`.
- `client/src/world/Room.tsx` — Modularize into `RoomShell`, `DoorwayArch`, and render connected room wings.
- `client/src/world/worldConfig.test.ts` — Unit tests for room boundaries, doorway alignment, and coordinate validation.
- `client/src/world/sceneRender.test.tsx` — Rendering tests for multi-room shells.

### 📐 Technical Specifications
1. **Room Layout Definitions (`worldConfig.ts`):**
   ```typescript
   export interface RoomDef {
     id: 'main' | 'server' | 'breakroom' | 'conference';
     name: string;
     center: [number, number, number];
     size: [width: number, depth: number, height: number];
     floorColor: string;
     floorAccentColor?: string;
     wallColor: string;
   }

   export interface DoorwayDef {
     id: string;
     fromRoom: string;
     toRoom: string;
     position: [number, number, number];
     width: number;
     height: number;
     rotationDeg: number;
   }
   ```
2. **Doorways:**
   - `door-conference`: connects Main Office West wall `[-7, 0, -2]` to Conference Room East wall.
   - `door-server`: connects Main Office East wall `[7, 0, -3]` to Server Room West wall.
   - `door-breakroom`: replaces South static door at `[5, 0, 6]` leading into Breakroom North wall.
3. **Collision Strategy:**
   - Remove outer perimeter wall colliders that block doorway thresholds.
   - Replace single monolithic cuboid colliders with segmented wall colliders around doorway openings.
   - Update `WORLD_BOUNDS` and `isOutOfBounds` so the player can freely traverse all 4 room bounding boxes (`minX: -19`, `maxX: 19`, `minZ: -8`, `maxZ: 16`).

### 🧪 Testing & Verification
- **Automated Tests:**
  - `worldConfig.test.ts`: Test that `isOutOfBounds({ x: -13, y: 1, z: -2 })` (Conference Room) returns `false`.
  - `worldConfig.test.ts`: Test that `isOutOfBounds({ x: 5, y: 1, z: 11 })` (Breakroom) returns `false`.
  - `worldConfig.test.ts`: Test that coordinates outside any room footprint return `true`.
  - Verify all doorway openings match in width and height on both connecting wall sides.
- **Manual Verification:**
  - Launch client (`npm run build && npm start -w @creature/server`).
  - Press `F3` to visualize Rapier wireframe colliders.
  - Walk the player through all 3 doorways into each room; ensure smooth passage with zero physics snagging, camera clipping, or jitter.

---

## 📋 Phase 18.2: Day/Night Cycle & Dynamic Weather Shaders

### 🎯 Objective
Create a dynamic atmospheric engine with time-of-day progression (dawn, noon, sunset, neon night), dynamic sun/moon positioning with soft shadows, interior light response, and window rain shaders.

### 📁 Files Impacted
- `client/src/world/environmentConfig.ts` (New) — Light colors, sun angles, sky palette curves.
- `client/src/world/useDayNightCycle.ts` (New) — Frame-interpolated time progression hook.
- `client/src/world/WeatherLayer.tsx` (New) — Instanced rain streaks and window glass ripple shader.
- `client/src/world/OfficeWorld.tsx` — Connect dynamic lighting uniforms to Canvas.
- `client/src/world/Room.tsx` — Add ceiling pendant lights that turn on at dusk.
- `client/src/world/environment.test.ts` (New) — Color lerp and time normalization tests.

### 📐 Technical Specifications
1. **Time Engine:**
   - Normalized `timeOfDay` from `0.0` (00:00 midnight) to `1.0` (24:00).
   - Modes:
     - `realtime`: Derived from local browser `Date.now()`.
     - `accelerated`: 1 full 24-hour cycle per 10 real minutes (ideal for preview and testing).
     - `fixed`: Manual slider in HUD debug panel.
2. **Atmosphere Interpolation Table:**
   - **Noon (0.50):** Sky `#8ecae6`, Directional Sun `#ffe2b0` (intensity 1.9), Ambient `#fff1d6` (0.75), Ceiling lights OFF (0.0).
   - **Sunset / Twilight (0.75):** Sky `#4a2840` to `#f77f00`, Sun `#ff7b00` (angle 15° above horizon, intensity 1.4), Ceiling lights warm glow (0.6).
   - **Neon Night (0.00 / 1.00):** Sky `#0b091a`, Moon `#3a506b` (intensity 0.35), Ceiling lights FULL `#ffd166` (intensity 1.4, casting cozy floor pools).
3. **Rain & Dynamic Weather:**
   - Instanced mesh of 250 semi-transparent vertical rain lines falling outside north windows.
   - Procedural window shader: UV perturbation simulating running water droplets on the glass panes.
   - Ambient sound blend: Fades in `rain_loop.mp3` in `WorldAudio.tsx` when weather is toggled to `rainy`.

### 🧪 Testing & Verification
- **Automated Tests:**
  - `environment.test.ts`: Verify `sampleAtmosphere(0.5)` returns exact daytime sun intensity and off ceiling lights.
  - `environment.test.ts`: Verify `sampleAtmosphere(0.0)` returns night moon parameters and ceiling lights active.
  - `environment.test.ts`: Verify seamless wrapping when `timeOfDay` crosses 1.0 -> 0.0 without numerical discontinuous jumps.
- **Manual Verification:**
  - Open the HUD debug slider and scrub `timeOfDay` from 0.0 to 1.0.
  - Confirm shadow direction rotates realistically across desk surfaces.
  - Toggle weather to `rainy`: verify visual droplets outside windows and ambient audio loop volume smoothly increases.

---

## 📋 Phase 18.3: Server Room Telemetry & Conference Room Projector

### 🎯 Objective
Bring the Server Room and Conference Room to life with live backend telemetry (CPU, memory, SQLite size) on physical server racks, and an interactive presentation projector screen in the Conference Room.

### 📁 Files Impacted
- `server/src/routes/systemRoutes.ts` (New) — `GET /api/system/metrics` endpoint.
- `server/src/services/systemMetricsService.ts` (New) — Collects CPU load, memory RSS, and SQLite file stats.
- `client/src/world/ServerRoomProps.tsx` (New) — 3D server rack models with pulsing LED array.
- `client/src/world/ConferenceRoomProps.tsx` (New) — Conference table, chairs, and interactive projector screen.
- `client/src/world/interaction.ts` — Register `server-terminal` and `projector-screen` interactables.
- `server/src/routes/systemRoutes.test.ts` (New) — Tests for telemetry accuracy.
- `client/src/world/interactiveProps.test.tsx` (New) — Tests for projector screen rendering and target interaction.

### 📐 Technical Specifications
1. **Backend Telemetry Contract (`@creature/shared`):**
   ```typescript
   export interface SystemMetrics {
     cpuPercent: number;
     memoryRssMb: number;
     dbSizeBytes: number;
     activeSubagents: number;
     uptimeSeconds: number;
     status: 'optimal' | 'busy' | 'warning';
   }
   ```
   - Computed via `os.loadavg()`, `process.memoryUsage()`, and `fs.statSync(dbPath)`.
2. **Server Rack Models:**
   - 3 × 42U rack enclosures placed against the server room north wall.
   - Front blade panels with instanced LED squares:
     - Blinking green LEDs for normal subagent activity.
     - Blinking amber LEDs during code builds/tests.
     - Blinking red LEDs when a task fails.
   - Interactable Console (`server-terminal-1`): Pressing `E` opens a full-screen retro CRT diagnostic terminal showing real-time disk I/O, database table counts, and server health.
3. **Conference Room Projector Screen:**
   - 16:9 wall projector screen mounted on the Conference Room west wall.
   - Interactive Drei `<Html transform>` surface displaying:
     - Aggregated GitHub PR stats and CI status.
     - Swarm task overview: which agent is writing code vs. reviewing.
   - Pressing `E` cycles projector slides: `[PR Dashboard] -> [Active Swarm Tasks] -> [Backend Diagnostics]`.

### 🧪 Testing & Verification
- **Automated Tests:**
  - `systemRoutes.test.ts`: Verify `GET /api/system/metrics` returns 200 with non-negative numbers and valid file size.
  - `interactiveProps.test.tsx`: Verify targeting the server rack returns prompt `"Inspect Server Rack Console"`.
  - `interactiveProps.test.tsx`: Verify targeting the projector returns `"Cycle Presentation Slide"`.
- **Manual Verification:**
  - Walk into the Server Room: observe LED blade flickers; press `E` on console to inspect live SQLite size and CPU usage.
  - Walk into the Conference Room: verify projector screen text is readable from the head of the conference table; press `E` to cycle slides.

---

## 📋 Phase 18.4: Creature Waypoint Navigation & Breakroom Idling

### 🎯 Objective
Enable creatures to dynamically leave their desk chairs when idle, pathfind through the doorway into the Breakroom to lounge on beanbags or drink coffee, and walk to the Conference Room for multi-agent meetings.

### 📁 Files Impacted
- `client/src/world/navGraph.ts` (New) — 2D waypoint graph, node connectivity, and A* pathfinder.
- `client/src/world/navGraph.test.ts` (New) — Pathfinding test suite (direct routes, corner rounding, obstacle avoidance).
- `client/src/world/BreakroomProps.tsx` (New) — Coffee maker, mugs, water cooler, and beanbags.
- `client/src/world/CreatureModel.tsx` — Add walking state, bobbing translation animation, and facing rotation.
- `client/src/world/InteractionLayer.tsx` — Connect creature position to pathfinder state machine.
- `client/src/audio/soundEngine.ts` — Add coffee brewing audio effect (`brew`).

### 📐 Technical Specifications
1. **Waypoint NavGraph (`navGraph.ts`):**
   - Pure-data graph of 20 named nodes:
     - `desk-1-seat` through `desk-4-seat`.
     - `office-center-north`, `office-center-south`.
     - `doorway-breakroom-in`, `doorway-breakroom-out`.
     - `doorway-server-in`, `doorway-conference-in`.
     - `breakroom-coffee-station`, `breakroom-beanbag-1`, `breakroom-beanbag-2`.
     - `conference-chair-1` through `conference-chair-4`.
   - `findPath(startNodeId: string, endNodeId: string): Vec3[]` using A* distance search.
2. **Creature Autonomous State Machine:**
   - **`WORKING`:** Anchored at desk chair with typing posture.
   - **`TRANSITIONING`:** Standing up, turning to face waypoint, moving along path vectors at 1.8 m/s with cartoon foot/body wobble (`Math.sin(t * 10)`).
   - **`IDLE_BREAKROOM`:** Reached beanbag or coffee counter; posture transitions to `lounge` or `holding_coffee` with relaxed speech bubble ("Grabbing an espresso...").
   - **`MEETING`:** Triggered when a collaborative multi-agent task starts; pathfinds to Conference Room table.
3. **Interactive Coffee Machine:**
   - Interactable `breakroom-coffee-1`:
     - Pressing `E` plays `brew` chime.
     - Applies temporary 30-second `caffeinated` buff to player: +20% walk speed (`PLAYER.walkSpeed * 1.2`) with subtle speed trails.

### 🧪 Testing & Verification
- **Automated Tests:**
  - `navGraph.test.ts`: Verify `findPath('desk-1-seat', 'breakroom-beanbag-1')` returns path with no straight-line wall clipping.
  - `navGraph.test.ts`: Verify pathfinder handles identical start/end nodes gracefully without looping.
  - `navGraph.test.ts`: Verify fallback behavior if a path is momentarily occluded.
  - Test coffee machine interaction triggers audio and activates speed buff state in store.
- **Manual Verification:**
  - Change an agent's task to `COMPLETED` on the dashboard: observe creature stand up from desk, walk through the south doorway into the Breakroom, and sit on a beanbag.
  - Assign a new task: observe creature stand up, walk back through the doorway, sit at desk, and resume typing posture.
  - Walk up to coffee machine, press `E`, and verify audio chime and increased player walk speed.

---

## 🏁 Phase Completion Gate Checklist

To declare each phase complete before moving to the next:
1. `npm run typecheck` passes across all workspaces (`shared`, `server`, `client`) with 0 errors.
2. `npm test` runs and all unit/integration tests pass.
3. `npm run lint` passes with 0 lint violations.
4. Scene maintains stable 60 FPS in Chrome DevTools performance monitor.
5. Record changes, test output, and verification results in `IMPLEMENTATION_STATUS.md`.
