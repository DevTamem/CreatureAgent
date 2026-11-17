# AI Creature Office — Course Presentation & Live Demo Script

**Estimated Duration:** 5–7 minutes  
**Mode:** Works 100% offline in deterministic Mock Mode (no paid API keys or external accounts required).

---

## 0. Pre-Demo Preparation (1 Minute Before Presenting)

From a fresh clone of the repository, run these commands in a terminal to ensure a clean, reproducible state:

```bash
# 1. Install dependencies from lockfile
npm ci

# 2. Reset & migrate the SQLite database to a clean state (seeds Desks 1–6)
npm run db:reset

# 3. Terminal 1 — Start the backend server (http://127.0.0.1:3001)
npm run dev -w @creature/server

# 4. Terminal 2 — Start the frontend Vite server (http://127.0.0.1:5173)
npm run dev -w @creature/client
```

Open `http://localhost:5173` in Chrome or Edge. Verify the top HUD pill shows **🟢 Live**.

---

## 1. Introduction & Entering the 3D Office (1 Minute)

1. **Show the 2D Command Overview:**
   - Point out the unified cartoon-game aesthetic, live Socket.IO connection indicator, and the 4 vacant workstation desks in the office summary.
2. **Enter the 3D Office:**
   - Click the **🎮 3D Office** tab in the top navigation bar.
   - Click the **"Click to look around"** prompt button (or click the canvas) to engage pointer lock.
3. **Tour the Room:**
   - Walk around with `W`, `A`, `S`, `D` and look around with the mouse.
   - Point out the sunlit windows, potted plants, east-wall bookshelf, real-time animated wall clock, wall-mounted **Task Board**, and the 4 workstation desks (`desk-1`..`desk-4`) with unlit monitors (`vacant`).
   - Press `F3` briefly to toggle Rapier physics collider wireframes (showing the player capsule and solid furniture/wall colliders), then press `F3` again to hide them.
   - Point out the soft procedural walking footsteps synthesized via Web Audio API and the HUD volume/mute controls in the bottom-right corner.

---

## 2. Desk-Side Hiring at an Empty Workstation (1 Minute)

1. **Inspect Vacant Desk 1:**
   - Walk up to **Desk 1** (`desk-1`, front-left window bay) until the crosshair turns yellow and shows **`[E] Inspect Computer`**.
   - Press `E`. Because Desk 1 is vacant, the **In-World Recruitment Studio** modal opens automatically with **Desk 1 — Window Bay** pre-selected.
2. **Customize & Hire a Creature Employee:**
   - Select **🦊 Fox (`species-fox`)** and coat color **Amber (`appearance-amber`)** (or **🦫 Capybara** with its signature yuzu citrus head prop).
   - Enter Name: `Kit`
   - Keep Profile: **Mock Coding Agent (`mock`)** and Workspace: `./workspaces/default`.
   - Click **🎉 Hire Creature Agent**, then press `Escape` to return to the 3D office.
3. **Observe Truthful 3D Binding:**
   - Point out that **Kit** is now seated at Desk 1 facing the monitor in a relaxed **`idle`** posture, with a floating billboard name tag, `"Ready"` speech bubble, and cartoon desktop wallpaper on the monitor.

---

## 3. Live Workstation Terminal & Process Lifecycle (1.5 Minutes)

1. **Open the Workstation Terminal:**
   - Aim at **Kit's** desktop computer at Desk 1 and press `E`.
   - The slide-over terminal panel opens (`Workstation Agent Stopped — Status: IDLE`). Notice that merely inspecting a computer **never** auto-starts a process.
2. **Start the Agent & Interact with the Terminal:**
   - Click **▶ Start Process** inside the terminal panel.
   - Watch the status pill change to **🟢 Process Running** and the xterm.js terminal stream the welcome banner.
   - Click inside the terminal (or command bar) and type:
     ```text
     Building authentication module...
     ```
     Press `Enter`. Show the live `[echo]` response and point out that typing `w`, `a`, `s`, `d`, or `e` inside the terminal is completely isolated from 3D player movement.
   - Type `need_input` and press `Enter`.
3. **Observe Waiting State in 3D:**
   - Press `Escape` to close the terminal overlay.
   - Look at **Kit** at Desk 1:
     - Notice the background process kept running when we detached the terminal viewer!
     - Kit now has a questioning head tilt, a pulsing `?` indicator overhead, and a speech bubble showing **Waiting: Prompt Input**.
4. **Resume & Reopen Without Duplication:**
   - Press `E` on Desk 1's computer to re-attach to the live session (verify history is not duplicated).
   - Type `y` and press `Enter` to satisfy the prompt — Kit resumes **`working`** state (active typing animation + ambient keyboard taps).
   - Click **⏹ Stop Process** to cleanly stop the process (`Code 0` exit banner with duration), then press `Escape`.

---

## 4. Wall Task Board, Prompt Preview & Execution (1.5 Minutes)

1. **Open the In-World Task Board:**
   - Walk over to the **Task Board** mounted on the north/west wall and press `E` when **`[E] Open Task Board`** appears.
2. **Create & Assign a Task:**
   - Click **+ New Task**.
   - Title: `Refactor SQLite WAL backup helper`
   - Description: `Add verification check for WAL checkpoint before copying database file.`
   - Assign to: **Kit (`desk-1`)**.
   - Click **Create Task**.
3. **Prompt Preview & Explicit Confirmation Gate:**
   - On the task card, click **👁️ Preview & Confirm Prompt**.
   - Highlight the deterministic prompt preview showing the task objective, resolved workspace (`./workspaces/default`), and explicit safety rules.
   - Click **✅ Confirm Prompt Snapshot**, then click **🚀 Execute Task**.
   - Close the Task Board (`Escape`) and look at Desk 1:
     - In `mock` default mode or when the task finishes (`mockScenario: 'success'`), watch Kit transition to the **`completed`** celebration posture with a spinning gold star overhead, celebration monitor banner, and completion chime!

---

## 5. Failure Handling & Persistence Across Restart (1 Minute)

1. **Demonstrate Crash / Error Sanitization:**
   - Press `E` on Desk 1's computer, click **▶ Start Process**, type `crash` + `Enter`, and press `Escape`.
   - Point out the **`error`** visual state in 3D: red alert stripe on the monitor, `!` overhead indicator, and sanitized error speech bubble.
2. **Demonstrate Persistence Across Server Restart:**
   - In **Terminal 1** (where `@creature/server` is running), press `Ctrl+C` to trigger graceful shutdown:
     - Point out the frontend HUD immediately switching to **🟠 Reconnecting / Backend Unavailable**.
   - Start `@creature/server` again (`npm run dev -w @creature/server`):
     - Watch the frontend automatically reconnect, fetch a fresh `state:snapshot`, and restore **Kit** at Desk 1, all completed tasks, and attempt histories from SQLite!
3. **Show Optional GitHub Issue Import (30 Seconds):**
   - Open the **Task Board** → switch to the **🐙 GitHub Issues / PRs** tab → connect `acme/creature-office` in Mock Fixture mode → browse open issues & PRs → click **Review & Import** on Issue `#101` to show how untrusted issue text is wrapped with explicit prompt safety instructions before confirmation.
