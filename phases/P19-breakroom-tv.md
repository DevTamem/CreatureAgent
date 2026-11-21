# Phase 19: Breakroom Interactive Multi-Channel TV & CCTV System

> **Agent Execution Protocol:**  
> Read this document before beginning work. Implement **one sub-phase at a time** in strict numerical order (Phase 19.1 through Phase 19.4). Do not skip ahead or implement multiple sub-phases in a single session. After completing each sub-phase, run the phase-specific tests, verify all acceptance criteria, and update `IMPLEMENTATION_STATUS.md` before proceeding.

---

## 🗺️ Architectural Overview & Design Vision

Phase 19 transforms the Breakroom into an interactive social hub by introducing a **Wall-Mounted Retro/Cartoon Television** with an interactive **Multi-Channel Broadcast Engine**, **Live CCTV Surveillance**, **Spatial Proximity Audio**, and **Autonomous Creature TV Watching**.

```text
 ┌─────────────────────────────────────────────────────────────┐
 │                    ☕ BREAKROOM & CAFE                      │
 │                                                             │
 │   [North Doorway: X = 5, Z = 6]                             │
 │             │                                               │
 │             ▼                                               │
 │    ┌─────────────────┐             ┌─────────────────┐      │
 │    │  Coffee Bar     │             │  Water Cooler   │      │
 │    │  & Espresso     │             │                 │      │
 │    └─────────────────┘             └─────────────────┘      │
 │                                                             │
 │                  ┌──────────────────────┐                   │
 │                  │  📺 WALL-MOUNTED TV   │                   │
 │                  │  Mounted: [5.0, 1.8, 14.85]              │
 │                  │  Facing: North (0 rad)│                   │
 │                  └──────────▲───────────┘                   │
 │                             │                               │
 │             🛋️ Beanbag 1    │     🛋️ Beanbag 2              │
 │             [4.4, 0, 11.4]  │     [5.6, 0, 11.4]            │
 │             (Creatures face │ TV) (Creatures face TV)       │
 └─────────────────────────────┴───────────────────────────────┘
```

---

## 📋 Phase 19.1: Breakroom TV 3D Model, Screen Geometry & Spatial Placement

### 🎯 Objective
Design a stylized low-poly cartoon TV model, mount it on the Breakroom south wall directly facing the beanbag lounge, and register it as an interactable object in `worldConfig.ts` and `interaction.ts`.

### 📁 Files Impacted
- `client/src/world/BreakroomProps.tsx` — Add `BreakroomTvModel` with stylized frame, screen glass, retro knobs, and antenna.
- `client/src/world/worldConfig.ts` — Register `BREAKROOM_TV` dimensions, position, and interaction radius in `INTERACTABLES`.
- `client/src/world/interaction.ts` — Add `tv-breakroom-1` targeting handler, interaction label (`"Change Channel (E)"`), and outline highlight.
- `client/src/world/interactiveProps.test.tsx` — Add unit and scene mounting tests for TV prop and raycast registration.

### 📐 Technical Specifications
1. **Model Dimensions & Coordinates:**
   - **Position:** `[5.0, 1.85, 14.85]` (centered on Breakroom South wall, 1.85m eye-level elevation).
   - **Rotation:** `[0, 0, 0]` (facing North toward the center of the breakroom and beanbags).
   - **Size:** Width `1.5m`, Height `0.95m`, Depth `0.22m` (16:9 widescreen format with stylized chunky bezel).
2. **Visual Components:**
   - **Casing:** Warm charcoal/dark-walnut bezel (`#2C3E50` or `#34495E`) with rounded corners.
   - **Antenna:** Two angled chrome bunny-ear antenna rods perched on the top bezel.
   - **Control Knobs & LED:** Retro rotary channel dial and glowing power indicator LED (green when ON, dim red in standby).
   - **Screen Glass:** Subtly curved forward display pane with gentle emissive backlight and scanline sheen.
3. **Interaction Registration:**
   - ID: `tv-breakroom-1`
   - Prompt: `"Change TV Channel"` (or `"Turn On TV"` if off).
   - Key: `[E]` activation within `3.0m` radius.

### 🧪 Testing & Verification
- Verify `isInteractable` identifies `tv-breakroom-1` within `3.0m` from beanbags.
- Mount test in `interactiveProps.test.tsx` verifying mesh structure, materials, and collider boundaries.

---

## 📋 Phase 19.2: Multi-Channel Rendering Engine (CCTV, Parody News, Lo-Fi Media)

### 🎯 Objective
Implement a multi-channel TV screen manager supporting live channel surfing across 3 dynamic broadcast channels with authentic static transitions and retro scanlines.

### 📁 Files Impacted
- `client/src/world/tv/TvChannelManager.ts` (New) — Channel state machine, cycling logic, and render texture coordinator.
- `client/src/world/tv/CctvChannel.tsx` (New) — Live Three.js secondary surveillance camera feed rendered to `WebGLRenderTarget`.
- `client/src/world/tv/NewsTickerChannel.tsx` (New) — Dynamic 2D canvas drawing live parody news headline ticker from backend state.
- `client/src/world/tv/MediaStreamChannel.tsx` (New) — Lo-Fi chill cartoon video/animation stream texture.
- `client/src/world/BreakroomProps.tsx` — Bind TV screen material to active channel texture.
- `client/src/world/tv/tvChannels.test.ts` (New) — Unit tests for channel switching, state wrapping, and texture cleanup.

### 📐 Channel Specifications

#### 📹 Channel 1: Live CCTV Surveillance Feed
- **Camera Anchor:** Mounted at `[0, 5.5, -5.5]` in the Main Open Office, angled down at `45°` looking across Workstations 1–4, the Task Board, and the hallway.
- **Render Pipeline:** Secondary `THREE.PerspectiveCamera` rendering at `512×288` resolution into an offscreen `THREE.WebGLRenderTarget`, throttled to an authentic ~15 FPS security camera framerate (`CCTV_THROTTLE_INTERVAL_MS = 66ms`) to prevent GPU draw-call spikes and maintain 60 FPS player movement.
- **Surveillance Styling:** Monochrome green-tinted security camera palette, retro digital timestamp HUD (`REC ● 2026-11-19 17:58:12`), and subtle CRT scanlines.
- **Enlarged Tactical View:** Holding `[E]` on the TV brings up a 70% viewport surveillance monitor overlay directly in front of the player's view with `[RELEASE E TO EXIT]` prompt. Quick tapping `[E]` (<240ms) cycles channels.

#### 📰 Channel 2: AI Office Parody News Network (CNN / Breaking News)
- **Render Pipeline:** Offscreen HTML5 2D `<canvas>` rendered to `THREE.CanvasTexture`.
- **Content:**
  - Lower-third scrolling ticker displaying live, truthful state derived from backend snapshot:
    - *"BREAKING: Capybara Agent completed task prompt in record time."*
    - *"DATABASE WATCH: SQLite file size currently holding at 142 KB."*
    - *"WEATHER RADAR: Rainfall detected outside North Windows."*
  - Animated cartoon news anchor silhouette and glowing "LIVE" broadcast bug.

#### 🎵 Channel 3: Lo-Fi Chill / Cartoon Media Stream
- **Render Pipeline:** Animated procedural color-shifting synthwave visualizer or looping WebM/MP4 video texture via `THREE.VideoTexture` / HTML5 video.
- **Content:** Stylized low-poly floating geometric patterns and cartoon animations with relaxing color transitions.

#### ⚡ Channel Switching & Static Effect
- Pressing `[E]` plays a momentary (150ms) white-noise static burst shader and channel click before switching:
  `[CCTV Feed]` ➔ `[Office News]` ➔ `[Lo-Fi Media]` ➔ `[Standby / Off]` ➔ `[CCTV Feed]`.

### 🧪 Testing & Verification
- Unit test channel transition state machine (`cycleChannel()` wraps 0 ➔ 1 ➔ 2 ➔ 3 ➔ 0).
- Verify `WebGLRenderTarget` and textures are cleanly disposed of on unmount without memory leaks.

---

## 📋 Phase 19.3: Spatial Proximity Audio & TV Sound Synthesis

### 🎯 Objective
Integrate dynamic 3D spatial audio for the television so broadcast sounds, static buzz, and news jingles fade realistically with distance as the player moves around the office.

### 📁 Files Impacted
- `client/src/audio/soundEngine.ts` — Add TV audio recipes: `'tv_switch'`, `'tv_static'`, `'tv_news_jingle'`, and `'tv_lofi_hum'`.
- `client/src/world/WorldAudio.tsx` — Calculate player-to-TV distance vector and modulate volume via Web Audio `GainNode`.
- `client/src/audio/soundEngine.test.tsx` — Test audio volume attenuation curves and mute compliance.

### 📐 Technical Specifications
1. **Spatial Attenuation Equation:**
   ```typescript
   const distance = Math.hypot(playerX - tvX, playerZ - tvZ);
   // Full volume within 2.5m, logarithmic dropoff, completely silent beyond 9m (outside Breakroom doorway)
   const volume = Math.max(0, Math.min(1, 1 - (distance - 2.5) / 6.5));
   ```
2. **Audio Recipes:**
   - **`tv_switch`:** Crisp tactile relay click on channel cycle.
   - **`tv_static`:** Filtered white-noise burst lasting 120ms during channel change.
   - **`tv_news_jingle`:** Upbeat 4-note synthesizer chime on news channel selection.
   - **`tv_lofi_hum`:** Warm, relaxing low-frequency ambient background drone while media channel is active.
3. **Mute & Privacy Safeguards:**
   - Respects HUD master volume slider and one-click mute button.
   - Standby mode (`channel === 'off'`) immediately mutes all TV audio nodes.

### 🧪 Testing & Verification
- Automated tests verifying sound engine calculates `0.0` volume when distance `> 9.0m`.
- Verify audio instantly halts when switching to Standby or toggling global Mute.

---

## 📋 Phase 19.4: Autonomous Creature Breakroom TV Watching & Speech Reactions

### 🎯 Objective
Update creature breakroom navigation and idling state machines so agents lounging in the breakroom beanbags naturally face the TV, tilt their heads toward the screen, and periodically utter contextual speech bubbles commenting on what's on TV.

### 📁 Files Impacted
- `client/src/world/navGraph.ts` — Update `NODE_COMPANION_SLOTS` and `resolveNodeOccupantRestingPose` with TV-directed resting rotations.
- `client/src/world/CreatureModel.tsx` — Add subtle head-tracking orientation towards TV coordinate `[5.0, 1.85, 14.85]` when in `IDLE_BREAKROOM` state.
- `client/src/world/InteractionLayer.tsx` — Add contextual TV-watching speech bubble triggers.
- `client/src/world/navGraph.test.ts` — Verify breakroom node occupant poses point toward the TV.

### 📐 Technical Specifications
1. **Facing Orientations:**
   - Beanbag 1 (`[4.4, 0, 11.4]`): rotation set to `Math.PI` (facing South directly toward the TV).
   - Beanbag 2 (`[5.6, 0, 11.4]`): rotation set to `Math.PI` (facing South directly toward the TV).
   - Water cooler / counter companions: angled at `Math.PI ± 0.3` toward the TV screen.
2. **Contextual Speech Reactions:**
   - When **CCTV** is on: `"Look at the office on the camera!"`, `"Someone's typing at desk 2..."`
   - When **News Network** is on: `"Did you see that headline?"`, `"Breaking news about our build!"`
   - When **Lo-Fi Media** is on: `"Love this breakroom music."`, *"Zzz..."*
3. **Micro-Animations:**
   - Gentle rhythmic head-nodding to lo-fi beats.
   - Synchronized blinking while looking up at the screen.

### 🧪 Testing & Verification
- Automated test in `navGraph.test.ts` asserting all breakroom beanbag resting poses have `rotationRad` directed south within `0.2 rad` of `Math.PI`.
- Verify creatures do not collide with the TV wall or each other while transitioning to watch TV.

---

## 🏁 Phase 19 Acceptance Criteria Checklist

- [x] Low-poly retro cartoon television mounted on Breakroom South wall at `[5.0, 1.85, 14.85]`.
- [x] Interaction raycast identifies TV within `3.0m`, shows contextual pointing animation, and prompts `[E] Change Channel`.
- [x] Channel 1 streams live secondary camera CCTV surveillance of Main Office in real time.
- [x] Channel 2 displays animated 2D canvas parody news ticker fed from real backend data.
- [x] Channel 3 displays relaxing Lo-Fi cartoon media texture.
- [x] Channel switching features tactile audio click and 150ms scanline static transition.
- [x] 3D spatial proximity audio attenuates smoothly and fades to zero outside the Breakroom doorway.
- [x] Idle creatures in beanbags sit facing the TV and occasionally trigger contextual speech bubbles.
- [x] `npm run lint`, `npm run typecheck`, `npm run build`, and all Vitest suites pass with zero regressions.
