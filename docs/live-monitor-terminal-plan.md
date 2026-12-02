# Live CLI Terminal Rendering on 3D Workstation Monitors

This document describes how to render real-time CLI terminal output (such as `agy`, `gemini-cli`, or mock PTY sessions) directly onto the 3D workstation monitors inside **AI Creature Office**, so each desk monitor displays the agent's actual live terminal session instead of placeholder bars.

---

## 1. Current Architecture & Gap

1. **Idle Monitors Already Use `THREE.CanvasTexture`:**
   * [`LockScreenMonitorSurface`](../client/src/world/Room.tsx#L406-L436) creates a `512×320` offscreen `<canvas>` via [`createLockScreenTexture`](../client/src/world/lockScreenTexture.ts), paints it in 2D, and maps it onto `<planeGeometry args={[0.62, 0.37]} />` with `map={manager.texture}` and `emissiveMap={manager.texture}`.
2. **Working Monitors Render Placeholder Geometry:**
   * [`MonitorScreenSurface`](../client/src/world/Room.tsx#L438-L511) checks `screen.hasScrollingText` and renders 4 animated colored planes (`CODE_LINE_WIDTHS`) instead of real terminal output.
3. **Live Terminal Streaming Exists on the Backend & 2D Client:**
   * [`PtyProcessAdapter`](../server/src/process/ptyAdapter.ts) streams Windows ConPTY / PTY output through [`TerminalSessionManager`](../server/src/terminal/terminalSessionManager.ts) and [`socket.ts`](../server/src/socket.ts#L325-L378) using `terminal:attach`, `terminal:attached` (including `history`), `terminal:output`, `terminal:resize`, `terminal:detach`, and `terminal:exit`.
   * [`socketManager.ts`](../client/src/realtime/socketManager.ts#L253-L339) already parses and exposes all of these events, and `@xterm/xterm` (`^6.0.0`) is already installed in [`client/package.json`](../client/package.json#L18).

---

## 2. Key Design Constraints

1. **Full ANSI/VT Emulation (Not Plain Text Splitting):**
   * `agy` is an interactive TUI that uses ANSI escape sequences for cursor movement, colors, spinners, partial line overwrites, and alternate screen buffers. Splitting `terminal:output` on `\n` will produce garbled output.
   * Each active agent monitor must be backed by a real VT terminal buffer (e.g. `@xterm/headless` or an offscreen `@xterm/xterm` `Terminal` instance) that parses raw chunks and exposes the rendered cell grid (`term.buffer.active`).
2. **Shared Socket Subscription Per `agentId`:**
   * In [`server/src/socket.ts`](../server/src/socket.ts#L348-L380), `terminal:attach` and `terminal:detach` operate per `socket.id` on room `session:${session.id}`.
   * Because [`TerminalPanel.tsx`](../client/src/components/terminal/TerminalPanel.tsx) and the 3D monitor share the same `socketManager` socket, having both call `attachTerminal` / `detachTerminal` independently would cause one closing to detach the other, or cause conflicting `cols × rows` resizes.
   * A client-side reference-counted **Terminal Stream Store** keyed by `agentId` solves this cleanly.
3. **Performance & Frame Budget:**
   * Up to `maxConcurrentProcesses` (default 4, max 32) agents may run simultaneously.
   * Only repaint a monitor's `<canvas>` and set `texture.needsUpdate = true` when new terminal data arrives (dirty flag), throttled to ~10–15 FPS inside `useFrame`.

---

## 3. Target Architecture

```text
  Socket.IO (socketManager)
     │  terminal:attached (history, cols, rows, seq)
     │  terminal:output   (sessionId, agentId, data, seq)
     │  terminal:exit     (sessionId, agentId, exitCode)
     ▼
  TerminalStreamStore (client/src/realtime/terminalStreamStore.ts)
     │  - Reference-counts subscribers per agentId
     │  - Emits terminal:attach once; terminal:detach only when refCount === 0
     │  - Deduplicates chunks by seq (same logic as TerminalPanel)
     │  - Feeds chunks into an xterm buffer per active agentId
     ▼
  ┌─────────────────────────────────┬──────────────────────────────────┐
  │ 3D Monitor (Room.tsx)           │ 2D Overlay (TerminalPanel.tsx)   │
  │ LiveTerminalMonitorSurface      │ Interactive xterm.js + input     │
  │ - Reads term.buffer.active      │ - Owns resizeTerminal() while    │
  │ - Paints 1024×640 CanvasTexture │   open                           │
  │ - Updates at ≤15 FPS when dirty │ - Sends terminal:input           │
  └─────────────────────────────────┴──────────────────────────────────┘
```

---

## 4. Step-by-Step Implementation Plan

### Step 1: Add `@xterm/headless` (or Reuse `@xterm/xterm`)
* **Recommended:** Install `@xterm/headless` in `client/` so the 3D texture manager has zero DOM requirements and works cleanly in Vitest/jsdom tests.
* **Alternative (zero new dependencies):** Instantiate `@xterm/xterm`'s `Terminal` attached to a hidden offscreen container (`position: fixed; left: -9999px; visibility: hidden`), or use `@xterm/headless` if DOM-free execution is preferred.

### Step 2: Create `TerminalStreamStore` (`client/src/realtime/terminalStreamStore.ts`)
Create a lightweight store bound to `SocketConnectionManager`:
* **State per `agentId`:**
  * `sessionId: string | null`
  * `lastSeq: number` (`-1` initially)
  * `refCount: number`
  * `isAttached: boolean`
  * `exited: boolean`
  * `xterm: Terminal` (configured with `cols: 80, rows: 24, scrollback: 1000, allowProposedApi: true`)
  * `dirty: boolean` (set to `true` inside `xterm.onWriteParsed`)
  * `listeners: Set<() => void>`
* **Lifecycle:**
  * `acquire(agentId, cols = 80, rows = 24)`: increments `refCount`. If `refCount === 1`, calls `socketManager.attachTerminal(agentId, cols, rows)`.
  * `release(agentId)`: decrements `refCount`. Only when `refCount === 0` does it call `socketManager.detachTerminal(sessionId, agentId)` and dispose the `xterm` instance.
  * On `terminal:attached`: resets/clears `xterm` if `history` is replayed on reconnect, writes `payload.history`, updates `lastSeq = payload.seq`, and marks `dirty = true`.
  * On `terminal:output`: ignores chunks where `payload.seq <= entry.lastSeq`, updates `entry.lastSeq`, and calls `entry.xterm.write(payload.data)`.
  * On `terminal:exit`: writes a clean `[Process exited with code X]` status line into `xterm` and sets `exited = true`.
  * `resize(agentId, cols, rows)`: calls `entry.xterm.resize(cols, rows)` and `socketManager.resizeTerminal(sessionId, cols, rows)` (called only by `TerminalPanel` when open so the 3D monitor never fights the 2D panel's dimensions).

### Step 3: Create `liveTerminalTexture.ts` (`client/src/world/liveTerminalTexture.ts`)
Model this after [`lockScreenTexture.ts`](../client/src/world/lockScreenTexture.ts):
* **Canvas Dimensions:** `1024 × 640` (matches the `0.62 × 0.37` monitor plane aspect ratio of ~1.675:1, and gives sharp, readable monospace text when walking up to the desk in first-person).
* **Texture Configuration:**
  * `const texture = new THREE.CanvasTexture(canvas)`
  * `texture.colorSpace = THREE.SRGBColorSpace`
  * `texture.minFilter = THREE.LinearMipmapLinearFilter`
  * `texture.magFilter = THREE.LinearFilter`
  * `texture.anisotropy = 8` (clamped to renderer max anisotropy if needed)
* **Rendering Function (`renderTerminalBufferToCanvas`):**
  * Fill background with a dark terminal theme (e.g. `#0f172a`) and optional subtle top title bar showing `agy — <agentName>` and status dot.
  * Read `const buffer = xterm.buffer.active`.
  * Compute cell width/height from `cols` (`buffer.viewportY` + `rows`) and canvas padding.
  * For each visible row `0 .. xterm.rows - 1`:
    * Read `line = buffer.getLine(buffer.viewportY + r)`.
    * Walk cells (or group contiguous runs with matching foreground/background colors for speed) to draw background rects and monospace text (`13px "Cascadia Code", "Fira Code", Consolas, monospace`).
    * Map xterm's 16/256/RGB cell colors (`cell.getFgColorMode()`, `cell.getFgColor()`, `cell.getBgColorMode()`, `cell.getBgColor()`) to CSS hex/rgb strings so `agy` syntax highlighting, diffs, and status badges render in full color.
  * Draw a blinking block/bar cursor at `(buffer.cursorX, buffer.cursorY)` when the process is running.
* **Throttled `tick(nowMs)`:**
  * Only redraw and set `texture.needsUpdate = true` if `dirty === true` (or cursor blink state toggled) AND `nowMs - lastDrawMs >= 66` (~15 FPS cap).

### Step 4: Wire `LiveTerminalMonitorSurface` into `Room.tsx`
1. **Pass `agentId` into `MonitorScreenSurface`:**
   * In [`WorkstationModel`](../client/src/world/Room.tsx#L554-L602), `bound?.agent?.id` is already available. Pass `agentId={bound?.agent?.id}` and `agentStatus={bound?.agent?.status}` to `<MonitorScreenSurface />`.
2. **Add `<LiveTerminalMonitorSurface agentId={agentId} />`:**
   * Uses `useEffect` to call `terminalStreamStore.acquire(agentId)` on mount and `terminalStreamStore.release(agentId)` on unmount.
   * Creates the `liveTerminalTexture` manager via `useMemo` and disposes it on unmount.
   * Calls `manager.tick()` inside `useFrame`.
   * Renders the same `<planeGeometry args={[0.62, 0.37]} />` with `<ToonMaterial map={manager.texture} emissiveMap={manager.texture} emissive="#ffffff" emissiveIntensity={0.75} outline={false} />`.
3. **Update `MonitorScreenSurface` State Switching:**
   * When `agentId` is present and the agent is actively running (`screen.state === 'working'` or `screen.state === 'waiting'`): render `<LiveTerminalMonitorSurface agentId={agentId} />` instead of the `CODE_LINE_WIDTHS` shimmer bars.
   * Optionally keep a small overlay badge/border for `waiting` (e.g. amber corner indicator) so the visual posture cue remains immediately recognizable from across the room.
   * When `screen.state === 'idle'` (or vacant): keep `<LockScreenMonitorSurface />`.
   * When `screen.state === 'completed'` or `'error'`: either keep the completion/error banner or freeze the final terminal frame with a translucent banner overlay.

### Step 5: Optional Polish & Enhancements
* **Distance / Frustum Culling:** Skip canvas repaints in `tick()` when the player camera is >12m away from the desk, and force a single repaint when the player walks back into range.
* **Update `TerminalPanel.tsx` to Use `TerminalStreamStore`:** Refactor [`TerminalPanel.tsx`](../client/src/components/terminal/TerminalPanel.tsx) to attach its interactive `@xterm/xterm` view through the same `TerminalStreamStore` (or keep `TerminalPanel` as the owner of `resizeTerminal` and `sendTerminalInput`) so 2D and 3D views stay 100% synchronized with zero duplicate socket traffic.
* **Tests:**
  * Unit test `renderTerminalBufferToCanvas` with a mocked/headless xterm buffer (verifying ANSI colors, cursor rendering, and jsdom canvas safety, matching [`lockScreenTexture.test.ts`](../client/src/world/lockScreenTexture.test.ts)).
  * Unit test `TerminalStreamStore` reference counting (`acquire` / `release` / `seq` deduplication).
  * Update [`sceneRender.test.tsx`](../client/src/world/sceneRender.test.tsx) to verify `MonitorScreenSurface` mounts `LiveTerminalMonitorSurface` when an agent is `working`.
