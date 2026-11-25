# Phase 21: Creature Personalization & Desk Accessories

> **Agent Execution Protocol:**  
> Read this document before beginning work. Implement **one sub-phase at a time** in strict numerical order (Phase 21.1 through Phase 21.4). Do not skip ahead or implement multiple sub-phases in a single session. After completing each sub-phase, run the phase-specific tests, verify all acceptance criteria, and update `IMPLEMENTATION_STATUS.md` before proceeding.

---

## 🗺️ Architectural Overview & Design Vision

Phase 21 delivers complete visual individuality and environmental customization to the office through two synchronized personalization systems:
1. **Creature Wearables & Accessories:** Modular, low-poly procedural accessories attached directly to creature character rigs—including headwear (hats, beanies, headphones), eyewear (glasses, visors), neckwear (scarves, lanyards, bowties), and handheld items (rubber ducks, mugs)—moving naturally with head turns, typing animations, walking wobbles, and breakroom lounging.
2. **Workstation Decor, Keyboards & 3D Sticky Notes:** Customizable desk slots featuring low-poly desk plants (bonsai, succulents), desktop toys (Newton's cradle, miniature rubber duck mascot), custom mechanical keyboards (pastel, RGB split, retro beige), wall-mounted curated developer posters, and 3D sticky notes with editable user-typed text.
3. **Instant Sandbox Access & Real-Time Sync:** Full unlocked catalog availability in sandbox mode, persisted in SQLite, broadcasted across clients via Socket.IO, and editable via dedicated in-game Wardrobe and Desk Decorator UI drawers.

```text
       ┌──────────────────────────────────────────────────────────────┐
       │                 CREATURE CHARACTER RIG SOCKETS               │
       │                                                              │
       │                    [🧢 Headwear Socket]                      │
       │                    (Mounted to headRef)                      │
       │                              │                               │
       │                     [👓 Eyewear Socket]                      │
       │                     (Mounted to headRef)                     │
       │                              │                               │
       │                     [🧣 Neckwear Socket]                     │
       │                    (Mounted to torsoRef)                     │
       │                              │                               │
       │    [☕ Left Handheld]               [🦆 Right Handheld]       │
       │   (Mounted to leftArmRef)         (Mounted to rightArmRef)   │
       └──────────────────────────────┬───────────────────────────────┘
                                      │
                                      ▼
       ┌──────────────────────────────────────────────────────────────┐
       │                WORKSTATION SURFACE ANCHOR SLOTS              │
       │                                                              │
       │  [🖼️ Wall Poster Slot]             [📝 3D Sticky Note Slot]   │
       │  (Mounted to back partition)       (Custom text via Canvas)  │
       │                                                              │
       │  [🪴 Plant Slot]                   [🧸 Desk Toy Slot]        │
       │  (Left-rear corner: Bonsai/Cactus) (Right-rear: Rubber Duck) │
       │                                                              │
       │             [⌨️ Custom Keyboard Slot]                        │
       │             (Front-center: Retro / Pastel / RGB Split)       │
       └──────────────────────────────────────────────────────────────┘
```

---

## 📋 Phase 21.1: Shared Schemas, Finite Catalogs & Backend Persistence

### 🎯 Objective
Define finite, strongly typed catalogs and Zod schemas for creature wearables and desk accessories in `shared`, extend `Agent` and `Desk` data models, create database migrations in SQLite, and implement REST API endpoints with Socket.IO real-time broadcasts.

### 📁 Files Impacted
- `shared/src/schemas/personalization.ts` (New) — Zod schemas for wearable slots, desk accessory slots, poster catalogs, and sticky note payloads.
- `shared/src/schemas/agent.ts` — Extend `AgentConfigSchema` and `AgentSchema` with optional `wearables`.
- `shared/src/schemas/entities.ts` — Extend `DeskSchema` with optional `accessories`.
- `shared/src/schemas/socketEvents.ts` — Add `agent:wearables_updated` and `desk:accessories_updated` event definitions.
- `shared/src/schemas/personalization.test.ts` (New) — Schema validation and finite catalog safety unit tests.
- `server/src/db/migrations.ts` (or migration runner) — Add `wearables` JSON column to `agents` table and `accessories` JSON column to `desks` table.
- `server/src/repositories/interfaces.ts` — Update repository signatures for agent wearables and desk accessories.
- `server/src/repositories/sqlite/agentRepository.ts` — Persist and retrieve `wearables` payload safely.
- `server/src/repositories/sqlite/deskRepository.ts` — Persist and retrieve `accessories` payload safely.
- `server/src/routes/agentRoutes.ts` — Add `PATCH /api/agents/:id/wearables` route.
- `server/src/routes/deskRoutes.ts` — Add `PATCH /api/desks/:id/accessories` route.
- `server/src/socket.ts` — Broadcast update events on accessory mutation.
- `server/src/repositories/repositories.test.ts` — Database persistence and query verification tests.

### 📐 Technical Specifications
1. **Finite Catalogs (`shared/src/schemas/personalization.ts`):**
   - **`CREATURE_HEADWEAR_CATALOG`**:
     - `'none'`: No headwear.
     - `'propeller_cap'`: Multi-color cartoon cap with spinning top propeller.
     - `'studio_headphones'`: Chunky over-ear headphones with colored earcups.
     - `'wizard_hat'`: Pointed star-patterned developer sorcerer hat.
     - `'beanie'`: Rolled brim ribbed knit beanie.
     - `'top_hat'`: Dapper Victorian formal top hat with ribbon band.
   - **`CREATURE_EYEWEAR_CATALOG`**:
     - `'none'`: No eyewear.
     - `'nerd_glasses'`: Classic thick black-rimmed square frames with bridge.
     - `'cyber_visor'`: Sleek glowing neon cyberpunk visor strip.
     - `'sunglasses'`: Cool dark aviator shades with golden rims.
     - `'monocle'`: Elegant brass-rimmed single eye lens with hanging cord.
   - **`CREATURE_NECKWEAR_CATALOG`**:
     - `'none'`: No neckwear.
     - `'winter_scarf'`: Striped woolen winter scarf wrapped around the collar.
     - `'dev_lanyard'`: Conference badge lanyard with miniature ID pass.
     - `'bowtie'`: Polished satin formal bowtie.
   - **`CREATURE_HANDHELD_CATALOG`**:
     - `'none'`: Natural hands.
     - `'rubber_duck'`: Classic yellow debugging duck held in hand.
     - `'stylus_pen'`: Digital drawing stylus.
     - `'coffee_mug'`: Customizable ceramic coffee mug.
   - **`DESK_PLANTS_CATALOG`**:
     - `'none'`, `'bonsai_tree'`, `'succulent_pot'`, `'cactus_terrace'`, `'terrarium_globe'`.
   - **`DESK_TOYS_CATALOG`**:
     - `'none'`, `'mini_duck'`, `'newtons_cradle'`, `'retro_robot'`, `'lava_lamp'`.
   - **`DESK_KEYBOARDS_CATALOG`**:
     - `'default_office'`, `'pastel_mechanical'`, `'cyber_rgb_split'`, `'retro_beige_terminal'`.
   - **`DESK_POSTERS_CATALOG`**:
     - `'none'`, `'code_or_die'`, `'git_push'`, `'pixel_mountains'`, `'coffee_syntax'`.
   - **`DESK_STICKY_NOTE_SCHEMA`**:
     - `text`: String trimmed, min 0, max 120 characters.
     - `color`: Hex color string enum (`'#fef08a'` Yellow, `'#bae6fd'` Cyan, `'#fbcfe8'` Pink, `'#bbf7d0'` Green).
2. **Schema Integration:**
   ```typescript
   export const CreatureWearablesSchema = z.object({
     headwear: z.enum(['none', 'propeller_cap', 'studio_headphones', 'wizard_hat', 'beanie', 'top_hat']).default('none'),
     eyewear: z.enum(['none', 'nerd_glasses', 'cyber_visor', 'sunglasses', 'monocle']).default('none'),
     neckwear: z.enum(['none', 'winter_scarf', 'dev_lanyard', 'bowtie']).default('none'),
     handheld: z.enum(['none', 'rubber_duck', 'stylus_pen', 'coffee_mug']).default('none')
   });
   
   export const DeskAccessoriesSchema = z.object({
     plant: z.enum(['none', 'bonsai_tree', 'succulent_pot', 'cactus_terrace', 'terrarium_globe']).default('none'),
     toy: z.enum(['none', 'mini_duck', 'newtons_cradle', 'retro_robot', 'lava_lamp']).default('none'),
     keyboard: z.enum(['default_office', 'pastel_mechanical', 'cyber_rgb_split', 'retro_beige_terminal']).default('default_office'),
     poster: z.enum(['none', 'code_or_die', 'git_push', 'pixel_mountains', 'coffee_syntax']).default('none'),
     stickyNote: z.object({
       text: z.string().max(120).default(''),
       color: z.enum(['#fef08a', '#bae6fd', '#fbcfe8', '#bbf7d0']).default('#fef08a')
     }).optional()
   });
   ```
3. **Safety Guarantee:**
   - Catalog validation strictly blocks arbitrary file/mesh paths, preserving the safety invariants from `SafeAgentMetadataSchema`.

### 🧪 Testing & Verification
- Unit test `personalization.test.ts` validates catalog schema parsing, defaults, and rejection of unknown identifiers.
- Test `agentRepository.ts` and `deskRepository.ts` save and restore customization objects accurately from SQLite.
- Test API route endpoints reject malformed payloads with 400 Bad Request and accept valid customization updates.

---

## 📋 Phase 21.2: Procedural 3D Creature Wearables & Character Rig Sockets

### 🎯 Objective
Create stylized low-poly Three.js procedural meshes for all wearable catalog items, implement zero-leak declarative components, and mount them directly into the joint hierarchy of `CreatureModel.tsx` (`headRef`, `torsoRef`, `leftArmRef`, `rightArmRef`).

### 📁 Files Impacted
- `client/src/world/personalization/CreatureWearables.tsx` (New) — R3F procedural components for hats, glasses, scarves, and handheld props.
- `client/src/world/personalization/wearableGeometries.ts` (New) — Shared low-poly geometry primitives and color palettes for accessories.
- `client/src/world/CreatureModel.tsx` — Integrate `<CreatureWearables />` child groups bound to creature transform refs.
- `client/src/world/workstationBinding.ts` — Pass resolved agent wearables into creature rendering specs.
- `client/src/world/personalization/creatureWearables.test.tsx` (New) — Scene mount, transform anchoring, and render tests.

### 📐 Technical Specifications
1. **Procedural Geometry Specifications:**
   - **Headwear (`mounted under headRef at [0, 0.22, 0]`):**
     - **Propeller Cap:** Hemispherical cap dome (`sphereGeometry args={[0.23, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2]}`) with a small rotating propeller mast on top that gently spins during walk or working state.
     - **Studio Headphones:** Curved headband torus arching over the head with two padded cylindrical earcups (`cylinderGeometry args={[0.08, 0.08, 0.05, 8]}`) positioned at `X = ±0.24`.
     - **Wizard Hat:** Tall conical hat (`coneGeometry args={[0.22, 0.45, 8]}`) tilted backward with a wide circular brim disc.
     - **Beanie:** Snug ribbed cap with rolled cuff and small top pom-pom.
     - **Top Hat:** Cylindrical satin stovepipe hat (`cylinderGeometry args={[0.16, 0.16, 0.26, 8]}`) with a flat brim disc and colored ribbon band.
   - **Eyewear (`mounted under headRef at [0, 0.04, 0.21]`):**
     - **Nerd Glasses:** Two rectangular wireframes with nose bridge and side temples hugging the snout.
     - **Cyber Visor:** Curved glowing horizontal visor strip with emissive neon material (`#06b6d4` or `#a855f7`).
     - **Sunglasses:** Tinted dark lenses with sleek metallic upper browline bar.
     - **Monocle:** Single circular brass rim with subtle glass shine over the right eye and delicate cord draping down.
   - **Neckwear (`mounted under torsoRef at [0, 0.42, 0]`):**
     - **Winter Scarf:** Chunky torus ring around the neck with two hanging rectangular scarf tails that sway with walking bobbing.
     - **Dev Lanyard:** Thin colored strap resting around the collar with a miniature rectangular laminated badge.
     - **Bowtie:** Symmetrical butterfly bow polygon centered at the collar.
   - **Handheld Props (`mounted under arm refs`):**
     - **Rubber Duck Mascot:** Miniature yellow duck (`#fbbf24`) with orange beak held in hand or sitting nearby.
     - **Stylus Pen:** Sleek digitizer pen held at typing/pointing angle.
2. **Animation & Rigging Integration:**
   - Items parented under `headRef` automatically follow the creature's head pitch, yaw, looking around patio views, and breakroom TV watching angles.
   - Items parented under `torsoRef` inherit torso tilt and breathing oscillations without separate matrix recalculations.

### 🧪 Testing & Verification
- Test that mounting `CreatureModel` with various wearable combinations does not throw Three.js warnings or unhandled exceptions.
- Verify `headwear` properly hides or offsets when paired with creature species containing tall ears (e.g. Fox pointed ears vs Owl tufts).
- Snapshot and DOM test in `creatureWearables.test.tsx` verifying mesh testIds (`world-wearable-headwear`, `world-wearable-eyewear`, etc.).

---

## 📋 Phase 21.3: Desk Accessories, Custom Keyboards, Posters & 3D Sticky Notes

### 🎯 Objective
Render customizable workstation accessories on desk surfaces in `Room.tsx`, including desktop plants, toys, mechanical keyboards, wall-mounted developer posters, and 3D sticky notes displaying live user-typed text.

### 📁 Files Impacted
- `client/src/world/personalization/DeskAccessories.tsx` (New) — R3F procedural components for desk plants, desk toys, keyboards, posters, and sticky notes.
- `client/src/world/personalization/StickyNoteTexture.ts` (New) — Dynamic HTML5 2D canvas generator rendering user-typed text onto a `CanvasTexture`.
- `client/src/world/Room.tsx` — Integrate `<DeskAccessoriesModel />` inside `WorkstationModel`.
- `client/src/world/worldConfig.ts` — Define standard local mount positions for desk surface anchors.
- `client/src/world/personalization/deskAccessories.test.tsx` (New) — Unit and scene mount tests for desk customization props.

### 📐 Technical Specifications
1. **Desk Surface Anchor Coordinates (Local to Workstation):**
   ```typescript
   export const DESK_ANCHORS = {
     plant: [-0.6, 0.75, -0.25],       // Top-left corner
     toy: [0.6, 0.75, -0.25],          // Top-right corner
     keyboard: [0, 0.75, 0.18],         // Front-center typing area
     poster: [0, 1.45, -0.42],          // Back partition wall
     stickyNote: [0.45, 1.25, -0.41]    // Back partition right section
   } as const;
   ```
2. **Desk Prop Models:**
   - **Desk Plants:**
     - **Bonsai Tree:** Low-poly ceramic planter pot with gnarled trunk and three clusters of dark green foliage spheres.
     - **Succulent Pot:** Hexagonal ceramic saucer holding a fleshy rosette succulent.
     - **Cactus Terrace:** Miniature terracotta pot with ribbed green column cactus and pink top flower.
   - **Desk Toys:**
     - **Mini Rubber Duck:** Miniature bright yellow mascot resting on the desk corner.
     - **Newton's Cradle:** Chrome support frame holding suspended metallic ball bearings.
     - **Retro Robot:** Stylized tin-toy robot figurine with antenna.
   - **Custom Keyboards:**
     - **Pastel Mechanical:** Soft lavender base with mint and cream keycap rows.
     - **Cyber RGB Split:** Two angled ergonomic keyboard halves with glowing underglow perimeter.
     - **Retro Beige Terminal:** Thick 1980s mechanical keyboard with chunky keys and numpad.
   - **Wall Posters (Curated Art):**
     - Dimensions: `0.5m × 0.7m` framed board on partition wall.
     - Textures generated procedurally or using lightweight SVG/Canvas patterns:
       - *Code or Die*: High-contrast pixel skull and terminal prompt.
       - *Keep Calm & Git Push*: Classic minimalist typographic poster.
       - *Pixel Mountains*: Atmospheric low-poly sunset over mountain peaks.
   - **3D Editable Sticky Note:**
     - Dimensions: `0.18m × 0.18m` paper square mounted to the wall with a slight tilt (`0.05 rad`).
     - Text rendered using an offscreen `256×256` 2D canvas with automatic line wrapping (up to 4 lines of readable cartoon typography), updating `CanvasTexture` whenever user edits the note.

### 🧪 Testing & Verification
- Unit test `StickyNoteTexture.ts` validates text truncation, word-wrapping, and canvas disposal.
- Mount test in `deskAccessories.test.tsx` verifies that all desk accessories render cleanly at their anchor positions without clipping into the computer monitor or keyboard tray.
- Verify changing desk accessories dynamically updates the 3D scene without recreating the workstation collider tree.

---

## 📋 Phase 21.4: In-Game Customization UI & Real-Time Sync (Wardrobe & Desk Decorator)

### 🎯 Objective
Build user-facing customization panels: a "Wardrobe" tab in Agent Management / Hiring view with an interactive 3D turntable preview, an in-world "Desk Decorator" panel in `SlideOverPanel`, and Socket.IO real-time event handlers to broadcast outfit and desk changes across all connected clients.

### 📁 Files Impacted
- `client/src/components/personalization/WardrobePanel.tsx` (New) — Wardrobe customization UI with category tabs (Hats, Eyewear, Neckwear, Handheld) and color pickers.
- `client/src/components/personalization/DeskDecoratorPanel.tsx` (New) — Desk customization UI with slot pickers and editable sticky note textarea.
- `client/src/components/personalization/AvatarPreviewTurntable.tsx` (New) — Compact isolated 3D canvas previewing the creature with selected wardrobe items.
- `client/src/components/agents/AgentManagementView.tsx` — Add "Wardrobe" sub-view / modal.
- `client/src/components/hiring/HiringView.tsx` — Allow dressing new creatures during the hiring workflow.
- `client/src/world/InteractionLayer.tsx` — Add "Customize Desk" action trigger when clicking or inspecting a workstation.
- `client/src/api/apiClient.ts` — Add `updateAgentWearables` and `updateDeskAccessories` methods.
- `client/src/realtime/socketManager.ts` — Handle `agent:wearables_updated` and `desk:accessories_updated`.
- `client/src/components/personalization/personalizationUI.test.tsx` (New) — Component test for wardrobe selection, desk customization, and form submission.

### 📐 Technical Specifications
1. **Wardrobe UI Layout:**
   - Category navigation tabs: `[🎩 Headwear]`, `[👓 Eyewear]`, `[🧣 Neckwear]`, `[🦆 Handheld]`.
   - Grid cards for each item in the catalog featuring item preview icon, name, and "Equip / Remove" toggle button.
   - Interactive 3D Turntable: Mini R3F canvas allowing the user to rotate the creature 360° horizontally to view wearables from every angle.
   - Action buttons: `"Save Outfit"` (calls `PATCH /api/agents/:id/wearables`) and `"Reset"`.
2. **Desk Decorator UI Layout:**
   - Dropdown / card pickers for:
     - Desk Plant
     - Desk Toy
     - Keyboard Theme
     - Wall Poster
   - Sticky Note Editor: Textarea with character count (`0 / 120`), and 4 pastel color swatches.
   - One-click `"Apply to Desk"` button (calls `PATCH /api/desks/:id/accessories`).
3. **Socket.IO Real-Time Synchronization:**
   - When any user updates an agent's wardrobe or a desk's decor, the server emits `agent:wearables_updated` and `desk:accessories_updated`.
   - The client store updates immediately, dynamically reflecting the new 3D props across all clients in real time without refreshing.

### 🧪 Testing & Verification
- Component tests in `personalizationUI.test.tsx` verify selecting items updates active state, typing in sticky note updates character count, and saving triggers API call.
- Socket event test verifies store updates when receiving remote socket events.
- Full end-to-end flow test: customize agent wardrobe ➔ save ➔ verify creature model renders with equip props.

---

## 🏁 Phase 21 Acceptance Criteria Checklist

- [x] `shared/src/schemas/personalization.ts` defines finite, safe catalogs for headwear, eyewear, neckwear, handhelds, plants, toys, keyboards, posters, and sticky notes.
- [x] Zod schemas strictly validate catalog IDs and reject arbitrary paths or URLs.
- [x] SQLite database stores `wearables` JSON on `agents` table and `accessories` JSON on `desks` table with backward compatibility for existing records.
- [x] Backend routes `PATCH /api/agents/:id/wearables` and `PATCH /api/desks/:id/accessories` update persistence and broadcast Socket.IO events.
- [x] Procedural low-poly 3D models created for all catalog headwear (propeller cap, headphones, wizard hat, beanie, top hat) and eyewear (nerd glasses, visor, sunglasses, monocle).
- [x] Procedural low-poly 3D models created for neckwear (scarf, lanyard, bowtie) and handheld accessories (rubber duck, stylus).
- [x] Wearables correctly mount to `headRef`, `torsoRef`, and arm refs in `CreatureModel.tsx`, following walking wobble, typing bobs, and TV-watching head rotations.
- [x] Procedural desk accessories created for plants (bonsai, succulent, cactus), desk toys (mini duck, Newton's cradle, robot), and custom keyboards (pastel, cyber RGB, retro beige).
- [x] Back partition wall renders framed curated posters and 3D sticky notes displaying editable user-typed text.
- [x] Interactive Wardrobe UI allows equipping and removing accessories with live 3D avatar turntable preview.
- [x] Desk Decorator panel allows customizing desk plants, toys, keyboards, posters, and sticky note text.
- [x] Socket.IO broadcasts update other clients in real time when wardrobe or desk decor changes.
- [x] `npm run lint`, `npm run typecheck`, `npm run build`, and all test suites pass with zero regressions.
