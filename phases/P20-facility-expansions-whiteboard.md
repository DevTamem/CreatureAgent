# Phase 20: Facility Expansions, Interactive Whiteboard & Acoustic Zones

> **Agent Execution Protocol:**  
> Read this document before beginning work. Implement **one sub-phase at a time** in strict numerical order (Phase 20.1 through Phase 20.4). Do not skip ahead or implement multiple sub-phases in a single session. After completing each sub-phase, run the phase-specific tests, verify all acceptance criteria, and update `IMPLEMENTATION_STATUS.md` before proceeding.

---

## 🗺️ Architectural Overview & Design Vision

Phase 20 advances the office facility into a vibrant, living studio by delivering three interconnected environmental systems:
1. **Interactive Conference Whiteboard:** An interactive collaborative drawing canvas mounted on the Conference Room East wall, supporting freehand architectural sketch tools, sticky notes, mind-map nodes, real-time 3D wall texture mirroring, and browser `localStorage` persistence.
2. **Room-Aware Acoustic Zone Dampening:** A Web Audio API acoustic propagation engine that detects player room transitions, applies dynamic low-pass frequency filtering (`BiquadFilterNode` ~500 Hz cutoff) through doorways, and synthesizes authentic room-specific ambient loops (Server Room hum, Breakroom murmur, Conference reverb, and Patio breeze).
3. **Outdoor Patio & Rooftop Garden Expansion:** A new open-air outdoor garden wing connected via an exterior glass stairwell/doorway from the Main Office, featuring cedar wood decking, low-poly railings, planters, outdoor picnic tables, weather reactivity, and autonomous creature break-time lounging.

```text
                                   [☁️ OPEN SKY & WEATHER SYSTEM]
                             ┌──────────────────────────────────────────┐
                             │    🌿 OUTDOOR PATIO & ROOFTOP GARDEN     │
                             │  Size: 12m (W) × 8m (D), Center: [0, 0, -11]
                             │  Props: Picnic Tables, Planters, Railing │
                             │  Companion Slots: Coffee Lounge, Railing │
                             └──────────────────▲───────────────────────┘
                                                │ Stair / Door: [0, 0, -6]
┌─────────────────────────────────┐   ┌─────────┴───────────────────────┐   ┌─────────────────────────────────┐
│     📊 CONFERENCE ROOM          │   │      🏢 MAIN OPEN OFFICE        │   │       🖥️ SERVER ROOM            │
│  Center: [-13, 0, -2]           │   │  Center: [0, 0, 0]              │   │  Center: [13, 0, -3]            │
│                                 │   │  Props: Desks 1–4, Task Board   │   │  Props: Server Racks, CRT, LEDs │
│  ┌───────────────────────────┐  │   │                                 │   │                                 │
│  │ 🖍️ INTERACTIVE WHITEBOARD  │  │   │                                 │   │  🔊 Ambient: Low server fan     │
│  │ Mounted: [-8.15, 1.6, 0.8]│  │   │                                 │   │              drone + HDD chirps │
│  │ Facing: West (270 deg)    │  │   │                                 │   └────────────────┬────────────────┘
│  └───────────────────────────┘  │   │                                 │                    │
│                                 │   │                                 │                    │ Doorway (X=7, Z=-3)
│  🔊 Ambient: Subtle room tone   ├───┴─────────────────────────────────┴────────────────────┘
│              & projector hum    │ Doorway (X = -7, Z = -2)
└─────────────────────────────────┘
                                           │ Doorway (X = 5, Z = 6)
                          ┌────────────────┴────────────────┐
                          │      ☕ BREAKROOM & CAFE        │
                          │  Center: [5, 0, 11]             │
                          │  Props: Coffee Maker, TV, Sofa  │
                          │  🔊 Ambient: Refrigerator hum   │
                          │              & coffee bubbling  │
                          └─────────────────────────────────┘
```

---

## 📋 Phase 20.1: Interactive Conference Whiteboard & Canvas Mirroring

### 🎯 Objective
Construct a stylized 3D whiteboard on the Conference Room East wall (`[-8.15, 1.6, 0.8]`), bind its surface to a dynamic Three.js `CanvasTexture`, and provide a full-screen/modal 2D drawing overlay upon pressing `[E]` equipped with markers, eraser, sticky notes, clear board, undo/redo, and client-side `localStorage` persistence.

### 📁 Files Impacted
- `client/src/world/whiteboard/whiteboardTypes.ts` (New) — Data models for strokes, colors, sticky notes, mind-map nodes, and serialized canvas snapshots.
- `client/src/world/whiteboard/whiteboardStorage.ts` (New) — `localStorage` persistence manager (`creature_whiteboard_conference_v1`) with Zod schema validation and recovery fallback.
- `client/src/world/whiteboard/WhiteboardCanvas.ts` (New) — Headless offscreen 2D canvas drawing engine (`1024×512`) producing texture updates for Three.js.
- `client/src/world/whiteboard/WhiteboardOverlay.tsx` (New) — Full-screen cartoon HUD drawing interface with marker palettes, sticky note placer, eraser, and pointer unlock.
- `client/src/world/ConferenceProps.tsx` — Add `ConferenceWhiteboardModel` with aluminum frame, marker tray, dry-erase board mesh, and dynamic texture material.
- `client/src/world/worldConfig.ts` — Register `CONFERENCE_WHITEBOARD` in `INTERACTABLES`.
- `client/src/world/interaction.ts` — Add `whiteboard-conference-1` targeting handler, prompt `"Draw on Whiteboard (E)"`, and outline highlight.
- `client/src/world/whiteboard/whiteboardStorage.test.ts` (New) — Unit tests for serialization, stroke restoration, and sticky note CRUD.
- `client/src/world/whiteboard/WhiteboardOverlay.test.tsx` (New) — Component tests for marker selection, drawing events, sticky placement, and modal escape.

### 📐 Technical Specifications
1. **3D Mesh Placement & Dimensions:**
   - **Position:** `[-8.15, 1.6, 0.8]` (centered vertically on Conference Room East wall between doorway `Z = -1.1` and South corner `Z = 2.5`).
   - **Rotation:** `[0, -Math.PI / 2, 0]` (facing West toward the conference table and projector).
   - **Dimensions:** Width `2.8m`, Height `1.4m`, Depth `0.08m` (2:1 widescreen dry-erase proportion).
   - **Structure:**
     - Brushed silver aluminum frame (`#94a3b8`) with rounded cartoon corners.
     - Lower aluminum marker tray (`#64748b`) holding 3 colorful dry-erase marker pens (blue, green, red) and a felt block eraser.
     - Glossy white writing plane (`#f8fafc`) with subtle specular sheen and dry-erase board reflections.
2. **Drawing Engine & Toolset:**
   - **Resolution:** `1024×512` offscreen HTML5 2D `<canvas>`.
   - **Tools:**
     - **Freehand Markers:** 4 vibrant markers:
       - Charcoal / Black (`#1e293b`)
       - Blueprint Blue (`#2563eb`)
       - Emerald Green (`#059669`)
       - Coral Red (`#dc2626`)
     - **Stroke Widths:** Fine (`3px`), Medium (`6px`), Bold (`12px`).
     - **Felt Eraser:** Radius-based stroke segment remover or clear-stroke eraser (`24px`).
     - **Sticky Notes:** Draggable pastel sticky notes (Yellow `#fef08a`, Cyan `#bae6fd`, Pink `#fbcfe8`) with editable single-line or multi-line text.
     - **Undo / Redo Buffer:** Maximum 50 stroke actions; supports `Ctrl+Z` and `Ctrl+Y`.
     - **Clear Board:** One-click clear with confirmation modal.
3. **Texture Mirroring & Synchronization:**
   - While drawing in `WhiteboardOverlay`, mutations commit immediately to the offscreen canvas.
   - The Three.js `CanvasTexture` triggers `needsUpdate = true` throttled via `requestAnimationFrame` (capped at 60 FPS), ensuring anyone viewing the wall sees the drawing instantly.
4. **Client Persistence (`localStorage`):**
   - Key: `creature_whiteboard_conference_v1`.
   - Stored payload:
     ```typescript
     export interface WhiteboardSnapshot {
       version: 1;
       updatedAt: number;
       strokes: readonly WhiteboardStroke[];
       stickies: readonly WhiteboardSticky[];
     }
     ```
   - On component mount, the snapshot is restored and drawn to the offscreen canvas. If storage is corrupted or empty, initializes with a clean blank canvas.

### 🧪 Testing & Verification
- Test `whiteboardStorage.ts` round-trip serialization and deserialization with empty, partial, and max-stroke payloads.
- Test `WhiteboardCanvas.ts` stroke rendering, color changes, and undo/redo operations.
- Test `WhiteboardOverlay.test.tsx` verifies clicking markers switches active tool, pressing `[Escape]` closes modal, and typing text inside stickies updates state.
- Mount test in `interactiveProps.test.tsx` verifying mesh placement, dimensions, and interactable registration for `whiteboard-conference-1`.

---

## 📋 Phase 20.2: Room-Aware Acoustic Zone Dampening Engine

### 🎯 Objective
Develop a dynamic audio propagation engine using Web Audio API nodes that monitors player spatial position across room boundaries, applies room-aware low-pass muffling (`BiquadFilterNode` ~500 Hz) to sound sources in neighboring rooms, and synthesizes continuous ambient background loops for all facility zones.

### 📁 Files Impacted
- `client/src/audio/acousticEngine.ts` (New) — Spatial acoustic manager, room determination, low-pass filter graph coordinator, and transition cross-fader.
- `client/src/audio/soundEngine.ts` — Register ambient room loops and integrate `BiquadFilterNode` into procedural sound generation.
- `client/src/world/WorldAudio.tsx` — Feed player coordinates from useFrame loop into `acousticEngine`.
- `client/src/audio/acousticEngine.test.ts` (New) — Unit tests for player room detection, filter cutoff frequency calculations, and multi-room attenuation curves.
- `client/src/audio/soundEngine.test.tsx` — Test ambient loop creation, audio routing through filter nodes, and global mute compliance.

### 📐 Technical Specifications
1. **Room Determination Logic:**
   - Pure function `resolveRoomForPosition(x, z): RoomId` evaluating bounding boxes in `ROOMS`:
     - `main`: `X: [-7, 7], Z: [-6, 6]`
     - `conference`: `X: [-18, -8], Z: [-6.5, 2.5]`
     - `server`: `X: [8, 18], Z: [-7, 1]`
     - `breakroom`: `X: [-0.5, 10.5], Z: [7, 15]`
     - `patio`: `X: [-6, 6], Z: [-15, -7]`
   - Doorway thresholds: A `0.6m` hysteresis margin prevents rapid fluttering when standing directly on doorway seams.
2. **Acoustic Filter Node Topology:**
   ```text
   [Audio Source Buffer / Synth]
                │
                ▼
      [GainNode: Distance Volume]
                │
                ▼
   [BiquadFilterNode: Low-Pass Filter]
    (Cutoff: 20kHz if in same room;
     Drops to 450Hz - 600Hz if in different room)
                │
                ▼
      [GainNode: Room Attenuation]
    (0dB in same room; -9dB to -14dB through walls)
                │
                ▼
     [Master Gain & Compressor] ──► [AudioContext.destination]
   ```
3. **Smooth Audio Transitions:**
   - Filter frequency changes modulate via `exponentialRampToValueAtTime` over `0.35s` as the player steps through doorway arches, creating a natural acoustic transition from open air to muffled interior.
4. **Room-Specific Ambient Loops:**
   - **Server Room (`ambient_server`):** Deep 60 Hz electrical transformer hum, high-RPM cooling fan whirr, and occasional soft random drive-seek chirps.
   - **Breakroom (`ambient_breakroom`):** Warm refrigerator compressor drone, distant water cooler gurgle, and coffee drip bubbling.
   - **Conference Room (`ambient_conference`):** Quiet acoustic room air resonance and low projector cooling fan whirr.
   - **Outdoor Patio (`ambient_patio`):** Subtle rushing open-air breeze and gentle cartoon songbird chitter.
5. **Mute & Privacy Invariants:**
   - AudioContext halts and mutes instantly when the user clicks the top HUD mute button or switches browser tabs.

### 🧪 Testing & Verification
- Unit test in `acousticEngine.test.ts` verifying player at `[13, 0, -3]` resolves to `'server'` and player at `[-13, 0, -2]` resolves to `'conference'`.
- Verify filter cutoff frequency equals `20,000 Hz` when player room matches sound origin room, and drops below `600 Hz` when standing in a different room.
- Test that crossing doorways smoothly ramps filter cutoff without popping, clicks, or NaN audio parameter exceptions.
- Verify global mute silences all ambient loop gain nodes instantly.

---

## 📋 Phase 20.3: Outdoor Patio & Rooftop Garden Expansion

### 🎯 Objective
Expand the 3D facility with an open-air Outdoor Patio & Rooftop Garden situated north of the Main Open Office (`center: [0, 0, -11]`), accessible via an exterior doorway/stairwell arch (`door-patio`), complete with cedar wood decking, perimeter safety railings, lush planters, picnic tables, and dynamic weather reactivity.

### 📁 Files Impacted
- `client/src/world/worldConfig.ts` — Add `patio` to `ROOMS`, add `door-patio` to `DOORWAYS`, expand `WORLD_BOUNDS`, and add outdoor prop definitions.
- `client/src/world/PatioProps.tsx` (New) — Stylized low-poly outdoor assets: cedar deck floor, perimeter railings, planter boxes with miniature trees, and picnic tables with umbrellas.
- `client/src/world/Room.tsx` — Render patio floor, open ceiling lid, exterior doorway frame, and outdoor railing perimeter.
- `client/src/world/Skybox.tsx` / `OutdoorWeather.tsx` — React to weather state (sunlight vs raindrops splashing on deck railings).
- `client/src/world/worldConfig.test.ts` — Validate patio room boundaries, doorway alignment, non-clipping colliders, and `isOutOfBounds`.
- `client/src/world/sceneRender.test.tsx` — Test scene mount, geometry generation, and collider tree integrity.

### 📐 Technical Specifications
1. **Room & Doorway Definition (`worldConfig.ts`):**
   ```typescript
   // RoomDef
   {
     id: 'patio',
     name: 'Outdoor Patio & Rooftop Garden',
     center: [0, 0, -11],
     size: [12, 8, 3.2],
     floorColor: '#b08968', // Warm cedar wood planking
     floorAccentColor: '#7f5539',
     wallColor: '#e6ccb2'
   }
   
   // DoorwayDef
   {
     id: 'door-patio',
     fromRoom: 'main',
     toRoom: 'patio',
     position: [0, 0, -6],
     width: 2.2,
     height: 2.5,
     rotationDeg: 0
   }
   ```
2. **Updated `WORLD_BOUNDS`:**
   - Expand `minZ` from `-8` to `-16` to fully accommodate the new patio wing while keeping boundary clamp enforcement robust.
3. **Architectural & Prop Details:**
   - **Decking:** Wide cedar timber planks with alternating tone grooves.
   - **Ceiling:** Open to the sky (no solid ceiling collider lid, allowing full view of cartoon sky and clouds).
   - **Perimeter Railing:** 1.1m high stylized wrought-iron / white wooden safety fence along West, North, and East edges with Rapier box colliders to prevent falling off.
   - **Planters:** 4 corner and edge planter boxes containing vibrant emerald green shrubbery and miniature flowering trees.
   - **Picnic Tables:** 2 wooden outdoor tables with attached benches and pastel canvas sun umbrellas (`[ -3.5, 0, -11 ]` and `[ 3.5, 0, -11 ]`).
4. **Weather System Reactivity:**
   - When the office weather system triggers rain, the patio deck material increases roughness/specular reflection (simulating a wet timber sheen) and activates subtle rain ripple decals on the deck surface.

### 🧪 Testing & Verification
- Unit test `worldConfig.test.ts` asserts `patio` bounds are fully contained within `WORLD_BOUNDS` and that doorway `door-patio` connects `main` and `patio` cleanly.
- Verify `buildMultiRoomColliders()` generates perimeter fence colliders and floor colliders for the patio.
- Test `isOutOfBounds` returns `false` inside the patio (`[0, 1.6, -11]`) and `true` outside the perimeter (`[0, 1.6, -17]`).
- Render test in `sceneRender.test.tsx` verifying deck meshes and railings render without Three.js shader compilation errors.

---

## 📋 Phase 20.4: Creature Rooftop Navigation, Idling & Break Time

### 🎯 Objective
Extend the pathfinding navigation graph (`navGraph.ts`) to connect the Main Office to the Outdoor Patio through doorway `door-patio`, establish dedicated patio companion idling slots (picnic table relaxation, railing lookout), and introduce contextual creature speech bubbles for outdoor breaks.

### 📁 Files Impacted
- `client/src/world/navGraph.ts` — Add patio waypoints, connect corridor edges to main office, and add companion slots `patio-table-1`, `patio-table-2`, and `patio-railing-1`.
- `client/src/world/InteractionLayer.tsx` — Add outdoor-themed speech bubble dialogue when creatures take patio breaks between tasks.
- `client/src/world/CreatureModel.tsx` — Add coffee cup / tea mug hand accessory and relaxed leaning pose when occupying patio slots.
- `client/src/world/navGraph.test.ts` — Verify pathfinding route between any desk and patio companion slots, edge traversability, and occupant resting poses.

### 📐 Technical Specifications
1. **NavGraph Waypoint Nodes & Edges:**
   - Add nodes:
     - `patio-entrance`: `[0, 0, -6.8]`
     - `patio-center`: `[0, 0, -10.5]`
     - `patio-table-west`: `[-3.2, 0, -11.0]`
     - `patio-table-east`: `[3.2, 0, -11.0]`
     - `patio-railing-north`: `[0, 0, -14.2]`
   - Add bi-directional edges connecting `office-center` ➔ `patio-entrance` ➔ `patio-center` ➔ tables/railing.
2. **Companion Resting Slots (`NODE_COMPANION_SLOTS`):**
   - **`patio-table-west`:** Resting angle facing Southeast (`0.8 rad`), creature seated with a coffee mug on the table.
   - **`patio-table-east`:** Resting angle facing Southwest (`-0.8 rad`), creature chatting across the table.
   - **`patio-railing-north`:** Resting angle facing North (`0 rad`), leaning against the railing looking out at the sky/city horizon.
3. **Contextual Outdoor Dialogue:**
   - When lounging on the patio, idle creatures periodically display speech bubbles:
     - *"The fresh air really clears my memory cache."*
     - *"Taking a quick breather before the next sprint!"*
     - *"Nice view from the rooftop garden today."*
     - *"Can we do our daily standup out here?"*
     - *"Basking in the low-poly sunshine."*
4. **Collision & Clearance Safeguards:**
   - Ensure waypoint positions have at least `0.8m` clearance from tables, railings, and planters to prevent creature model clipping during walking animations.

### 🧪 Testing & Verification
- Unit test in `navGraph.test.ts` calculating path from `desk-1` to `patio-railing-north` succeeds with positive distance and valid waypoints.
- Test that all patio resting poses have valid rotation angles and do not overlap obstacle colliders.
- Verify speech bubble generator selects outdoor dialogue strings when creature is assigned to a patio node.

---

## 🏁 Phase 20 Acceptance Criteria Checklist

- [ ] Conference Room East wall features 3D dry-erase whiteboard model at `[-8.15, 1.6, 0.8]` with aluminum frame and marker tray.
- [ ] Whiteboard raycast interaction prompts `[E] Draw on Whiteboard` within `2.5m` radius.
- [ ] Pressing `[E]` opens full-screen 2D drawing overlay with markers (black, blue, green, red), eraser, sticky notes, undo/redo, and clear board.
- [ ] Whiteboard edits immediately mirror to the 3D wall mesh via offscreen `CanvasTexture`.
- [ ] Whiteboard strokes and sticky notes persist in browser `localStorage` across page reloads.
- [ ] Web Audio acoustic propagation engine tracks player room coordinates across `ROOMS` bounding boxes.
- [ ] Sounds originating in other rooms pass through a `BiquadFilterNode` (~500 Hz low-pass cutoff) and volume attenuation, opening to 20kHz when entering the room.
- [ ] Procedural ambient loops implemented for Server Room (fan drone/HDD), Breakroom (fridge/coffee), Conference Room (room resonance/projector), and Patio (breeze/birds).
- [ ] Outdoor Patio & Rooftop Garden wing added at `[0, 0, -11]` with cedar wood deck, perimeter railings, planters, and picnic tables.
- [ ] Exterior doorway `door-patio` seamlessly connects Main Office to Outdoor Patio without teleports or loading screens.
- [ ] Patio deck reacts to weather (wet reflection sheen during rain).
- [ ] Navigation graph connects Main Office to patio waypoints with companion slots at picnic tables and railing lookout.
- [ ] Idle creatures walk to patio companion slots, sit or lean, and trigger outdoor speech bubbles.
- [ ] `npm run lint`, `npm run typecheck`, `npm run build`, and all Vitest test suites pass with zero regressions.
