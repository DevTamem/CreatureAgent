# Feature Specification: Cartoon Office Cat Pet & Cat House

## 1. Overview
This document specifies the implementation of an autonomous, interactive 3D cartoon cat pet and its corner cat house for the **CreatureAgent** office environment (React Three Fiber / Three.js).

The cat must:
1. Match a stylized **cartoon aesthetic** (simple primitives, detached floating limbs, 2-tone cel-shading, and crisp dark outlines).
2. **Roam autonomously** across the office and connected rooms using a waypoint graph.
3. **React to player proximity**: stop, sit down, and look at the player when approached; resume roaming when the player moves away.
4. Support **petting via the `E` key** with visual feedback (squash-and-stretch, happy expression, floating heart particles).
5. Follow the **existing office day/night clock**: navigate to its **Cat House** at **12:00 AM (00:00)**, curl up to sleep like a cartoon cat, and wake up at **7:00 AM (07:00)** to resume roaming.

---

## 2. Visual & Material Style Guide

### 2.1 Shading & Outlines
To achieve the flat, hand-drawn cartoon look:
- **Material**: Use `<meshToonMaterial />` paired with a 2-step `THREE.DataTexture` (`Uint8Array([180, 255])`, `THREE.RedFormat`, `THREE.NearestFilter` for both `minFilter` and `magFilter`) passed to `gradientMap`.
- **Outlines**: Nest `<Outlines thickness={0.025} color="#3a332c" />` (from `@react-three/drei`) inside every major body mesh (head, ears, collar, body, floating paws, tail, and cat house parts). Use warm dark brown/charcoal (`#3a332c`) rather than pure black.
- **Color Palette**:
  - Primary Fur: `#f2c894` (warm cream/ginger)
  - Ear Accent / Stripes: `#d98c4a`
  - Muzzle & Paw Tips: `#fff6e8`
  - Collar: `#e83b5b`
  - Nose & Heart Particles: `#ff8da1`
  - Eyes: `#1a1a1a`

### 2.2 Cat Rig Hierarchy (Detached Primitives)
Because the limbs are detached floating capsules, no skeletal rig or `.glb` animation clips are required. Build the cat as a hierarchical `<group>` so each part can be animated procedurally in `useFrame`:

```text
CatRoot (position, world Y rotation)
├── BodyGroup (squash/stretch scale, breathing Y offset, pitch/tilt)
│   ├── TorsoMesh (capsuleGeometry)
│   ├── CollarMesh (torusGeometry)
│   ├── TailPivot (positioned at rear of torso; rotates on X/Y/Z)
│   │   └── TailMesh (capsuleGeometry)
│   └── HeadGroup (positioned at front/top of torso; independent lookAt yaw/pitch)
│       ├── HeadMesh (sphereGeometry)
│       ├── LeftEarMesh & RightEarMesh (coneGeometry, 4 radial segments)
│       ├── MuzzleMesh (flattened sphereGeometry)
│       ├── NoseMesh (inverted small coneGeometry)
│       ├── OpenEyesGroup (2 spheres; visible when awake)
│       └── ClosedEyesGroup (2 curved/flattened dark arcs or thin boxes; visible when sleeping or being petted)
├── FrontLeftPaw (floating capsule + white sphere tip)
├── FrontRightPaw (floating capsule + white sphere tip)
├── BackLeftPaw (floating capsule + white sphere tip)
└── BackRightPaw (floating capsule + white sphere tip)
```

---

## 3. Cat House Specification

### 3.1 Placement & Anchor
- Place `<CatHouse />` in a designated corner of the main office (away from high-traffic doorways and desks).
- Export a constant `CAT_HOUSE_CONFIG` containing:
  - `housePosition: [number, number, number]`
  - `houseRotationY: number` (facing inward toward the office)
  - `entranceWaypointId: string` (a point ~`0.8` units in front of the house opening)
  - `sleepAnchorPosition: [number, number, number]` (exact interior center of the cushion)
  - `sleepFacingRotationY: number`

### 3.2 Geometry
Construct the cat house using the same toon material + `<Outlines />` style:
- **Cushion / Bed Base**: A pastel mint-green (`#c5f5a4`) flattened cylinder or `<RoundedBox />` sitting on the floor.
- **Roof / Cozy Shell**: Either an open-front wooden/pastel A-frame house (walls + pitched roof + arched doorway cutout) or a cozy hooded pet dome with a wide front opening so the player can clearly see the cat curled up inside.
- **Optional Details**: A small nameplate or paw icon above the entrance, and a tiny food/water bowl placed beside it.
- **Collision**: Add the cat house bounds to the office's static collider list (if applicable) so the player cannot walk through it, while allowing the cat to enter its `sleepAnchorPosition`.

---

## 4. Architecture & Suggested File Structure

Inspect the existing project structure first and match its conventions. A clean modular layout is:

- `src/components/cat/catTypes.ts` — FSM state enums, waypoint types, config constants.
- `src/components/cat/catNavigation.ts` — Office/room waypoint graph, BFS/A* shortest path finder, random destination picker.
- `src/components/cat/useToonGradient.ts` — Memoized 2-tone `DataTexture` hook (shared by cat and cat house).
- `src/components/cat/CatModel.tsx` — Pure visual/procedural animation component driven by `state`, `moveSpeed`, `lookTarget`, and `isPetted`.
- `src/components/cat/CatParticles.tsx` — Lightweight billboarded/mesh particles for pink hearts (when petted) and floating `Zzz` sprites (when sleeping).
- `src/components/cat/CatPet.tsx` — Main controller containing the FSM, time-of-day listener, navigation movement, proximity detection, and `E` key interaction.
- `src/components/cat/CatHouse.tsx` — The corner cat house geometry and sleep anchor.

---

## 5. Finite State Machine (FSM)

Define the cat's behavior using an explicit state machine:

```ts
export type CatState =
  | 'WANDERING'       // Walking along a path to a random room waypoint
  | 'IDLE_PAUSE'      // Brief standing pause (2–5s) at a waypoint before picking the next
  | 'SITTING'         // Player is nearby; cat sits and tracks player with its head
  | 'PETTING'         // Player pressed 'E'; plays happy reaction for ~1.8s
  | 'GOING_TO_SLEEP'  // Clock is between 00:00 and 07:00; walking to Cat House
  | 'SLEEPING';       // Curled up inside the Cat House until 07:00
```

### 5.1 State Transition Rules & Priority
Evaluate transitions in `useFrame` (or a throttled tick) using the following strict priority order:

1. **Sleep Schedule Override (Highest Priority)**
   - Define `isSleepTime(hour: number): boolean` as `hour >= 0 && hour < 7` (i.e., **12:00 AM to 6:59 AM**).
   - If `isSleepTime` is `true` and current state is NOT `GOING_TO_SLEEP` and NOT `SLEEPING`:
     - Immediately compute a path from the nearest waypoint to `entranceWaypointId`, and transition to `GOING_TO_SLEEP`.
   - When in `GOING_TO_SLEEP` and the cat reaches `entranceWaypointId`:
     - Smoothly move into `sleepAnchorPosition`, align to `sleepFacingRotationY`, and transition to `SLEEPING`.
   - When in `SLEEPING` and `isSleepTime` becomes `false` (i.e., **7:00 AM** reached):
     - Smoothly step out to `entranceWaypointId` and transition to `WANDERING`.

2. **Player Proximity (Awake States Only)**
   - Use **hysteresis** (two different thresholds) to prevent rapid flickering between sitting and walking:
     - `SIT_ENTER_RADIUS = 2.6` units
     - `SIT_EXIT_RADIUS = 4.2` units
   - If state is `WANDERING` or `IDLE_PAUSE` and `distanceToPlayer <= SIT_ENTER_RADIUS`:
     - Clear current velocity and transition to `SITTING`.
   - If state is `SITTING` and `distanceToPlayer >= SIT_EXIT_RADIUS`:
     - Transition back to `WANDERING` (resume existing path or pick a new waypoint).

3. **Petting Interaction (`E` Key)**
   - Allowed when state is `SITTING` and `distanceToPlayer <= SIT_ENTER_RADIUS + 0.5`.
   - When the player presses `E`:
     - Transition to `PETTING`, set a timer (`1.8` seconds), and spawn heart particles.
   - When the `1.8`s timer finishes:
     - Return to `SITTING` (if player is still within `SIT_EXIT_RADIUS`) or `WANDERING` (if player walked away).
   - *Sleeping behavior*: While in `SLEEPING`, the cat **does not wake up** when the player approaches. Optionally, if the player is close to the cat house and presses `E`, show a subtle `"Shh... the cat is sleeping"` prompt or emit a single quiet heart without interrupting `SLEEPING`.

4. **Wandering Loop**
   - In `WANDERING`: follow the active waypoint path. Upon reaching the final waypoint, transition to `IDLE_PAUSE` for a random duration (`2.0` to `4.5` seconds).
   - In `IDLE_PAUSE`: when the pause timer expires, pick a new random destination waypoint (preferring a different room than the current one), compute the shortest path, and transition to `WANDERING`.

---

## 6. Multi-Room Navigation System

Because the office has multiple rooms, walls, and furniture, **do not** use naive straight-line movement toward random coordinates.

### 6.1 Waypoint Graph Design
Inspect the existing office floorplan/scene coordinates and define a connected undirected graph of waypoints:

```ts
export interface Waypoint {
  id: string;
  room: string; // e.g., 'main_office', 'hallway', 'break_room', 'meeting_room'
  position: [number, number, number]; // y = floor height (usually 0)
  neighbors: string[]; // IDs of directly reachable waypoints with clear line-of-sight
  isDestination?: boolean; // true for room spots; false for doorway pass-through nodes
}
```

- **Doorway Nodes**: Place a waypoint just inside every doorway/threshold (`isDestination: false`) and connect it to the adjacent room nodes so the cat cleanly walks *through* doors instead of clipping walls.
- **Room Nodes**: Place 2–4 walkable nodes per room (`isDestination: true`) clear of desks, chairs, and walls.
- **Cat House Node**: Include `cat_house_entrance` connected to the nearest main office waypoint.

### 6.2 Pathfinding & Movement
- **Pathfinding**: Implement a simple **Breadth-First Search (BFS)** or **A\*** over the waypoint graph (`findPath(startId, targetId): Waypoint[]`).
- **Finding Start Node**: Whenever the cat starts a new path (e.g., waking up or transitioning to `GOING_TO_SLEEP`), find the closest waypoint to the cat's current XZ position.
- **Steering**:
  - Move at `WALK_SPEED = 1.2` units/sec (slightly brisker `1.5` units/sec during `GOING_TO_SLEEP`).
  - Smoothly interpolate world Y-rotation toward the movement direction using `THREE.MathUtils.lerp` (handling angle wrapping via `atan2(sin(diff), cos(diff))`).
  - Advance to the next waypoint when XZ distance `< 0.2` units.

---

## 7. Procedural Poses & Animations

All pose transitions must use **smooth interpolation** (`THREE.MathUtils.damp` or `lerp` with `delta * 6` to `delta * 8`) so the cat never snaps abruptly between standing, sitting, and sleeping.

### 7.1 `WANDERING` / `GOING_TO_SLEEP` (Walking)
- **Torso**: Horizontal orientation; gentle vertical bobbing (`Math.abs(Math.sin(t * 8)) * 0.03`) and subtle roll (`Math.sin(t * 4) * 0.04`).
- **Floating Paws**: Diagonal gait cycle—FrontLeft & BackRight move together with `sin(t * 8)`, FrontRight & BackLeft move out of phase with `sin(t * 8 + Math.PI)`. Lift paws slightly on the forward swing (`Math.max(0, Math.cos(...)) * 0.06`).
- **Tail**: Upright with a gentle side-to-side sway (`rotation.z = Math.sin(t * 3) * 0.25`).
- **Head**: Facing forward with mild bobbing.

### 7.2 `SITTING` (Player Nearby)
- **Torso**: Tilt backward (`rotation.x ≈ -0.45` rad) and lower slightly toward the floor (`y ≈ 0.22`) to form a classic sitting silhouette.
- **Front Paws**: Positioned neatly forward and upright on the floor in front of the chest.
- **Back Paws**: Tucked slightly forward/outward beside the lower torso.
- **Tail**: Lowered near the floor, gently curling/swaying around the side (`rotation.z = Math.sin(t * 2) * 0.15`).
- **Look-At Player**:
  - Smoothly rotate `CatRoot` Y-rotation toward the player's XZ position.
  - Smoothly rotate `HeadGroup` yaw and pitch toward the player's camera/head position (clamped to realistic limits: yaw `[-0.6, 0.6]` rad, pitch `[-0.4, 0.5]` rad) so the cat actively looks up at the player.

### 7.3 `PETTING` (Triggered by `E`)
- **Eyes**: Swap `OpenEyesGroup` (hidden) -> `ClosedEyesGroup` (visible happy squinted `^ ^` or curved arcs).
- **Squash & Stretch**: Apply an elastic bounce to `BodyGroup.scale`—e.g., `scale.set(1.12, 0.88, 1.12)` oscillating gently with `Math.sin(t * 14) * 0.04` to simulate leaning into pets.
- **Tail**: Faster, happy wag (`sin(t * 10) * 0.35`).
- **Head**: Slight upward tilt toward the player's hand.
- **Particles**: Spawn 3–5 small pink heart meshes/sprites above `HeadGroup` that float upward, drift slightly horizontally, and fade out over `1.2` seconds.

### 7.4 `SLEEPING` (Curled Cartoon Cat Pose)
Position the cat at `sleepAnchorPosition` inside the Cat House and animate into a curled-up loaf/donut pose:
- **Torso**: Lowered onto the cushion (`y ≈ 0.14`), pitched flat/slightly curled (`rotation.x ≈ 0.15`, `rotation.z ≈ 0.25`), and slightly widened (`scale.set(1.12, 0.82, 0.92)`) to look cozy and relaxed.
- **Head**: Lowered down (`y ≈ 0.22`), tucked toward one side (`position.x ≈ 0.1`, `rotation.y ≈ -0.5`, `rotation.z ≈ 0.25`) resting near the front paws.
- **Eyes**: `ClosedEyesGroup` visible (peaceful closed lids).
- **Paws**: All four floating paws tucked close underneath/beside the torso so they barely peek out.
- **Tail**: Swept tightly around the front/side of the body (`rotation.y ≈ 1.1`, lowered to cushion height) like a real curled-up cat.
- **Breathing**: Very slow, gentle scale pulse (`1 + Math.sin(t * 1.4) * 0.035` on torso Y/X).
- **Particles**: Periodically emit a soft floating `"Z"` sprite/text particle every `1.5` seconds that drifts upward and fades out.

---

## 8. Integration with Existing Systems

### 8.1 Office Time System
Inspect how the existing day/night cycle exposes the current in-game hour (e.g., a Zustand store, React Context, or shared ref).
- Read the normalized 24-hour value `currentHour` (`0 <= currentHour < 24`, where `0` is 12:00 AM and `7` is 7:00 AM).
- **Do not** trigger React re-renders every frame for continuous time values; either subscribe selectively to `isSleepTime` (`currentHour >= 0 && currentHour < 7`) or read the time ref inside `useFrame`.
- **Initialization Edge Case**: If the game loads/starts while `currentHour` is already between `0` and `7`, spawn the cat **directly inside the Cat House** in the `SLEEPING` state rather than making it walk there from across the office.

### 8.2 Player Position & `E` Key Interaction
Inspect how the project currently handles:
1. **Player position**: Pass a `playerRef` / read the player's world position (or `camera.position` in first-person mode) inside `useFrame` to compute XZ distance.
2. **Interaction Prompts & `E` Key**:
   - Check if the project already has an interaction manager or HUD prompt (e.g., `setInteractPrompt("[E] Pet Cat")`). Integrate with it so pressing `E` does not conflict with nearby doors or objects.
   - If no global interaction manager exists, attach a `keydown` listener for `KeyE` that only fires when `state === 'SITTING'`, and render a clean `<Html>` (from `@react-three/drei`) or HUD badge showing `[E] Pet Cat` when the player is within interaction range.

---

## 9. Verification & Acceptance Checklist
Before marking this task complete, verify all of the following:
- [ ] Cat renders with crisp `<Outlines />`, 2-tone toon shading, detached floating paws, pointed ears, collar, and tail.
- [ ] Cat walks smoothly between multiple rooms via doorways without clipping through walls or furniture.
- [ ] Approaching within `~2.6` units causes the cat to smoothly sit down and look up at the player.
- [ ] `[E] Pet Cat` prompt appears when close; pressing `E` triggers happy closed eyes, squash-and-stretch animation, faster tail wag, and floating heart particles.
- [ ] Walking beyond `~4.2` units causes the cat to smoothly stand up and resume roaming.
- [ ] Cat House is placed cleanly in an office corner with matching cartoon outlines and cushion.
- [ ] At **12:00 AM**, the cat navigates to the Cat House, enters it, curls up into the sleeping pose with closed eyes, slow breathing, and `Zzz` particles.
- [ ] At **7:00 AM**, the cat wakes up, exits the Cat House, and resumes roaming the office.
- [ ] Loading the scene between 12:00 AM and 7:00 AM spawns the cat already asleep in the Cat House.


---

## 10. Testing & Verification

Follow the project's Vitest + React Testing Library conventions (`vitest run`) and add colocated unit, procedural 3D mount/render, and integration tests covering every subsystem before marking the feature complete.

### 10.1 Required Test Suites

1. **Navigation & Waypoint Graph (`catNavigation.test.ts`)**
   - **Graph Integrity**: Verify every waypoint's `neighbors` list references valid waypoint IDs, connections are symmetric, and every `isDestination !== false` room node plus `cat_house_entrance` is reachable from every other node via `findPath`.
   - **Doorway Routing**: Verify `findPath` between nodes in different rooms traverses intermediate doorway pass-through nodes (`isDestination: false`) rather than skipping across rooms.
   - **Nearest Node & Destination Picker**: Verify nearest-waypoint lookup returns the closest node by XZ distance, and random destination selection only picks valid destination nodes (preferring a different room when available).
   - **Edge Cases**: Verify `findPath(id, id)` returns `[waypoint]` and unknown IDs return `[]` without throwing.

2. **FSM, Sleep Schedule & Proximity Hysteresis (`catFsm.test.ts`)**
   - **Sleep Schedule Helper**: Verify `isSleepTime(hour)` returns `true` for `0 <= hour < 7` (e.g., `0`, `3.5`, `6.99`) and `false` for `hour >= 7` (e.g., `7`, `12`, `23.99`).
   - **Sleep Override Priority**: Verify transitioning from `WANDERING`, `IDLE_PAUSE`, `SITTING`, or `PETTING` into `GOING_TO_SLEEP` as soon as `isSleepTime` becomes `true`; arriving at `entranceWaypointId` transitions to `SLEEPING` at `sleepAnchorPosition` aligned to `sleepFacingRotationY`; reaching `07:00` (`isSleepTime === false`) transitions from `SLEEPING` to `WANDERING` via `entranceWaypointId`.
   - **Midnight Load Edge Case**: Verify mounting/initializing when `isSleepTime` is already `true` spawns the cat directly at `sleepAnchorPosition` in `SLEEPING` state.
   - **Proximity Hysteresis**: Verify `distanceToPlayer <= SIT_ENTER_RADIUS` (`2.6`) transitions `WANDERING`/`IDLE_PAUSE` to `SITTING`, distances between `2.6` and `4.2` preserve `SITTING` without flickering, and `distanceToPlayer >= SIT_EXIT_RADIUS` (`4.2`) returns to `WANDERING`.
   - **Petting (`E` Key) Rules**: Verify pressing `E` while `SITTING` within `SIT_ENTER_RADIUS + 0.5` enters `PETTING` for `~1.8`s and then returns to `SITTING` or `WANDERING` based on player distance; verify pressing `E` while `WANDERING` does not trigger `PETTING`, and approaching or pressing `E` while `SLEEPING` does not wake the cat.

3. **Procedural 3D Models, Materials & Particles (`CatModel.test.tsx`, `CatHouse.test.tsx`)**
   - **Toon Gradient Hook (`useToonGradient`)**: Verify it produces a `THREE.DataTexture` with `Uint8Array([180, 255])`, `THREE.RedFormat`, and `THREE.NearestFilter` for both `minFilter` and `magFilter`, and disposes the texture on unmount.
   - **State-Driven Rendering (`CatModel`)**: Mount `CatModel` across all `CatState` values (`WANDERING`, `IDLE_PAUSE`, `SITTING`, `PETTING`, `GOING_TO_SLEEP`, `SLEEPING`) and assert zero Three.js warnings or unhandled exceptions.
   - **Expression Swapping**: Verify `OpenEyesGroup` is visible when awake (`WANDERING`, `IDLE_PAUSE`, `SITTING`, `GOING_TO_SLEEP`) and hidden during `PETTING` and `SLEEPING`, while `ClosedEyesGroup` is visible during `PETTING` and `SLEEPING`.
   - **Cat House & Config (`CatHouse`)**: Verify `CAT_HOUSE_CONFIG` exports valid `housePosition`, `houseRotationY`, `entranceWaypointId`, `sleepAnchorPosition`, and `sleepFacingRotationY`, and renders the cushion and shell cleanly.
   - **Particles (`CatParticles`)**: Verify heart particles spawn during `PETTING`, `Zzz` particles emit periodically during `SLEEPING`, and expired particles are cleaned up without unbounded growth.

4. **Scene & Interaction Integration (`CatPet.test.tsx`)**
   - Verify the `[E] Pet Cat` prompt appears only when the cat is `SITTING` within interaction range and hides when out of range or `SLEEPING`.
   - Verify the `KeyE` handler triggers petting only when eligible and does not conflict with other scene interactions.

### 10.2 Verification Commands

Run the full workspace verification suite after completing implementation:
- `npm test` (`vitest run`) — all new cat pet unit/component tests and existing tests pass.
- `npm run lint` — zero ESLint errors.
- `npm run typecheck` — `tsc -b` passes with zero TypeScript errors.
- `npm run build` — client production build succeeds cleanly.


---

## 10. Testing & Verification

Follow the project's Vitest + React Testing Library conventions (`vitest run`) and add colocated unit, procedural 3D mount/render, and integration tests covering every subsystem before marking the feature complete.

### 10.1 Required Test Suites

1. **Navigation & Waypoint Graph (`catNavigation.test.ts`)**
   - **Graph Integrity**: Verify every waypoint's `neighbors` list references valid waypoint IDs, connections are symmetric, and every `isDestination !== false` room node plus `cat_house_entrance` is reachable from every other node via `findPath`.
   - **Doorway Routing**: Verify `findPath` between nodes in different rooms traverses intermediate doorway pass-through nodes (`isDestination: false`) rather than skipping across rooms.
   - **Nearest Node & Destination Picker**: Verify nearest-waypoint lookup returns the closest node by XZ distance, and random destination selection only picks valid destination nodes (preferring a different room when available).
   - **Edge Cases**: Verify `findPath(id, id)` returns `[waypoint]` and unknown IDs return `[]` without throwing.

2. **FSM, Sleep Schedule & Proximity Hysteresis (`catFsm.test.ts`)**
   - **Sleep Schedule Helper**: Verify `isSleepTime(hour)` returns `true` for `0 <= hour < 7` (e.g., `0`, `3.5`, `6.99`) and `false` for `hour >= 7` (e.g., `7`, `12`, `23.99`).
   - **Sleep Override Priority**: Verify transitioning from `WANDERING`, `IDLE_PAUSE`, `SITTING`, or `PETTING` into `GOING_TO_SLEEP` as soon as `isSleepTime` becomes `true`; arriving at `entranceWaypointId` transitions to `SLEEPING` at `sleepAnchorPosition` aligned to `sleepFacingRotationY`; reaching `07:00` (`isSleepTime === false`) transitions from `SLEEPING` to `WANDERING` via `entranceWaypointId`.
   - **Midnight Load Edge Case**: Verify mounting/initializing when `isSleepTime` is already `true` spawns the cat directly at `sleepAnchorPosition` in `SLEEPING` state.
   - **Proximity Hysteresis**: Verify `distanceToPlayer <= SIT_ENTER_RADIUS` (`2.6`) transitions `WANDERING`/`IDLE_PAUSE` to `SITTING`, distances between `2.6` and `4.2` preserve `SITTING` without flickering, and `distanceToPlayer >= SIT_EXIT_RADIUS` (`4.2`) returns to `WANDERING`.
   - **Petting (`E` Key) Rules**: Verify pressing `E` while `SITTING` within `SIT_ENTER_RADIUS + 0.5` enters `PETTING` for `~1.8`s and then returns to `SITTING` or `WANDERING` based on player distance; verify pressing `E` while `WANDERING` does not trigger `PETTING`, and approaching or pressing `E` while `SLEEPING` does not wake the cat.

3. **Procedural 3D Models, Materials & Particles (`CatModel.test.tsx`, `CatHouse.test.tsx`)**
   - **Toon Gradient Hook (`useToonGradient`)**: Verify it produces a `THREE.DataTexture` with `Uint8Array([180, 255])`, `THREE.RedFormat`, and `THREE.NearestFilter` for both `minFilter` and `magFilter`, and disposes the texture on unmount.
   - **State-Driven Rendering (`CatModel`)**: Mount `CatModel` across all `CatState` values (`WANDERING`, `IDLE_PAUSE`, `SITTING`, `PETTING`, `GOING_TO_SLEEP`, `SLEEPING`) and assert zero Three.js warnings or unhandled exceptions.
   - **Expression Swapping**: Verify `OpenEyesGroup` is visible when awake (`WANDERING`, `IDLE_PAUSE`, `SITTING`, `GOING_TO_SLEEP`) and hidden during `PETTING` and `SLEEPING`, while `ClosedEyesGroup` is visible during `PETTING` and `SLEEPING`.
   - **Cat House & Config (`CatHouse`)**: Verify `CAT_HOUSE_CONFIG` exports valid `housePosition`, `houseRotationY`, `entranceWaypointId`, `sleepAnchorPosition`, and `sleepFacingRotationY`, and renders the cushion and shell cleanly.
   - **Particles (`CatParticles`)**: Verify heart particles spawn during `PETTING`, `Zzz` particles emit periodically during `SLEEPING`, and expired particles are cleaned up without unbounded growth.

4. **Scene & Interaction Integration (`CatPet.test.tsx`)**
   - Verify the `[E] Pet Cat` prompt appears only when the cat is `SITTING` within interaction range and hides when out of range or `SLEEPING`.
   - Verify the `KeyE` handler triggers petting only when eligible and does not conflict with other scene interactions.

### 10.2 Verification Commands

Run the full workspace verification suite after completing implementation:
- `npm test` (`vitest run`) — all new cat pet unit/component tests and existing tests pass.
- `npm run lint` — zero ESLint errors.
- `npm run typecheck` — `tsc -b` passes with zero TypeScript errors.
- `npm run build` — client production build succeeds cleanly.
