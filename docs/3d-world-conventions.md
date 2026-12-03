# 3D World Conventions

Source of truth in code: [`client/src/world/worldConfig.ts`](../client/src/world/worldConfig.ts).

## Units and Axes
- 1 unit = 1 meter. **Y is up.** Floor top surface is `y = 0`.
- The Main Open Office is centered at `(0, 0, 0)`; X is east (`+`) / west (`-`), Z is south (`+`) / north (`-`).
- Camera looks down `-Z` at yaw `0`.

## Player
- **Eye height:** `1.65 m`. **Capsule:** radius `0.35 m`, total height `1.8 m`.
- **Movement:** Walk speed `3.2 m/s` (`3.84 m/s` with the 30-second Breakroom Espresso `+20%` buff), exponential velocity damping (`12/s`). No jumping.
- **Camera:** Pitch clamped to `±85°`. Default mouse sensitivity `0.0022 rad/px` (adjustable via HUD slider).
- **Spawn:** `(0, 0, 4.5)` facing `-Z`. Respawns if `y < -2` or outside `WORLD_BOUNDS`.

## 5-Zone Multi-Room Layout & World Bounds
- **`WORLD_BOUNDS`:** `X: [-19, 19]`, `Z: [-16, 16]`, `Y: [-2, 10]`.
- **Rooms (`ROOMS`):**
  - `main` (`Main Open Office`): center `[0, 0, 0]`, size `[14, 12, 3.2]`
  - `conference` (`Conference Room`): center `[-13, 0, -2]`, size `[10, 9, 3.2]`
  - `server` (`Server Room`): center `[13, 0, -3]`, size `[10, 8, 3.2]` (PIN-protected entrance)
  - `breakroom` (`Breakroom & Cafe`): center `[5, 0, 11]`, size `[11, 8, 3.2]`
  - `patio` (`Outdoor Patio & Rooftop Garden`): center `[0, 0, -11]`, size `[12, 8, 3.2]` (open sky, `1.1 m` perimeter safety railings)
- **Doorways (`DOORWAYS`):** `door-conference` (`[-7, 0, -2]`), `door-server` (`[7, 0, -3]`), `door-breakroom` (`[5, 0, 6]`), `door-patio` (`[0, 0, -6]`). Segmented Rapier wall colliders are generated automatically around doorway openings.

## Workstations & Personalization Anchors
- **In-World Desks:** 4 workstations in the Main Open Office (`desk-1`..`desk-4`) restored from backend `Desk[]` records (`desk-1`..`desk-6` seeded in SQLite).
- **Desk Geometry:** `1.4 m × 0.7 m` desk top at `0.75 m` height, pivot at floor-center. Each workstation defines `seatAnchor` (creature seat), `interactionAnchor` (player standing spot), and `interactionRadius`.
- **Monitor Orientation:** Faces the player side (`+Z` in desk-local space); the assigned creature sits behind the desk facing `-Z`.
- **Personalization Anchors (`DESK_ANCHORS`):** Local coordinates for `plant` (`[-0.6, 0.75, -0.25]`), `toy` (`[0.6, 0.75, -0.25]`), `keyboard` (`[0, 0.75, 0.18]`), `poster` (`[0, 1.45, -0.42]`), and `stickyNote` (`[0.45, 1.25, -0.41]`).

## Collision Layers (Rapier Collision Groups)
| Layer | Bit | Members |
|---|---|---|
| `WORLD` | 0 | Floors, segmented walls, patio railings, desks, bookshelves, planters, server racks, cat house (fixed) |
| `PLAYER` | 1 | Player capsule |

Player collides with `WORLD` only. Decorative/non-solid items (windows, chairs, monitors, ceiling pendants) have no collider.

## Art Direction & Shaders
- **Unified Cel-Shaded Cartoon Pipeline (`toonStyle.tsx`):** 2-tone `DataTexture` gradient map (`<meshToonMaterial />`), `#3a332c` inverted-hull `<Outlines />`, and `SoftBoxGeometry` (`RoundedBoxGeometry`) bevels across rooms, furniture, creatures, first-person hands, wearables, and the office cat.
- **Dynamic `CanvasTexture` Surfaces:** Live `1024×640` ANSI CLI terminals and `512×320` dynamic lock screens on workstation monitors; `1024×512` Conference Whiteboard; Breakroom TV channels (`CCTV` offscreen `WebGLRenderTarget`, `Office News`, `Lo-Fi Media`, `150ms` static shader); curated posters & 3D sticky notes.
- **Lighting & Atmosphere:** Day/night cycle (`realtime`, `accelerated`, `fixed`), ceiling pendant lights, RGB perimeter lights (`RgbPerimeterLights.tsx`), and instanced rain/window-droplet shaders (`WeatherLayer.tsx`).

## Interactables & Controls
- **Interactables (`interaction.ts`):** `computer`, `desk`, `creature`, `task_board`, `server-terminal`, `noc-monitor-wall`, `server-cooling`, `server-door-keypad`, `projector-screen`, `breakroom-coffee`, `breakroom-tv`, `conference-whiteboard`, `breakroom-arcade`, `rgb-switch`, `speaker-switch`, plus proximity `[E]` petting for the autonomous office cat.
- **Controls:** Click canvas for pointer lock; `WASD`/Arrows to move; `E` or Left Click to interact; `Tab` to toggle the 2D Command Dashboard; `F3` to toggle Rapier collider wireframes; `Escape` to close overlays or release pointer lock.
