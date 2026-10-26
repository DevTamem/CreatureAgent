# Implementation Status

> Keep this checkpoint concise and factual. Update after every coding session. Never mark a phase complete unless its acceptance criteria and required checks actually pass.

## Current state
- **Current phase:** P14 — not started
- **Last completed phase:** P13 — In-World Workstations & Safe Terminal Connection (2026-10-26)
- **Overall status:** In progress (14/18 phases complete)
- **Last verified commit:** `d646ecd` (Updated the IMPLEMENTATION_STATUS file); P13 verified in automated unit, UI, and integration tests on 2026-10-26

## Fixed decisions
- Local-first, single-player MVP; no multiplayer/cloud.
- Target aesthetic & experience: Playable first-person game in a colorful cartoon/low-poly 3D office (WASD, mouse look, pointer lock, collisions, E-key interaction with creatures and computers, floating names, speech bubbles, Esc-to-close).
- Visual consistency: Unified cartoon-game visual design shared between 2D dashboard panels and 3D in-game overlays.
- First Playable 3D Room: Formal acceptance milestone (P10) verifying room geometry, FPS navigation, and collisions before scene expansion or backend binding.
- Truthful state visualization: Real-time agent visual states (`working`, `idle`, `waiting`, `completed`, `error`) derived directly from backend status without fake simulation.
- Real terminal streams: Workstation terminals connect directly to backend PTY/Socket.IO sessions, providing authentic command output and input isolation.
- Mock data boundary: Mock data is restricted strictly to isolated UI prototyping; integrated views reflect authoritative backend state.
- TypeScript workspace; React/Vite/R3F frontend; Express/Socket.IO backend.
- SQLite persistence; mock adapter before real CLI integration.
- Integrate one real coding-agent CLI first: Antigravity CLI (`agy`, version 1.4.0) via `node-pty`.
- GitHub integration is optional and cannot block the MVP.

## Completed phases
- **P00 — Repository foundation:**
  - Configured Git ignore rules protecting secrets, logs, captures, and SQLite databases.
  - Added placeholder-only `.env.example`.
  - Configured npm workspaces (`client`, `server`, `shared`) with Node LTS engine constraints (`>=20.0.0`).
  - Set up unified TypeScript configuration (`tsc -b`), ESLint flat config, and Vitest test runner.
  - Implemented `@creature/shared` with Zod schemas for IDs, timestamps, API errors, and statuses, with zero browser/server side effects.
  - Verified client and server workspaces import and use shared contracts.
  - Validated root scripts `lint`, `typecheck`, `test`, and `build`.
- **P01 — Backend skeleton:**
  - Separated Express app factory (`createApp`) from server factory (`createServer`) and listening entrypoint (`main.ts`).
  - Implemented Zod-validated server configuration (`ServerConfigSchema`) defaulting to loopback `127.0.0.1`, port 3001, and allowed CORS origins.
  - Added request ID tracking middleware (`X-Request-Id`) and `GET /api/health` returning status, uptime, and timestamp.
  - Implemented normalized error handling returning `{ code, message, requestId }` conforming to `ApiErrorSchema`, with safe 404, Zod validation, and malformed JSON handlers; stack traces kept strictly server-side.
  - Created structured logger with recursive redaction for tokens, passwords, cookies, and authorization headers.
  - Attached Socket.IO to the HTTP server with browser origin restrictions, connection/disconnection lifecycle logging, and ping/pong handling.
  - Built `GracefulShutdownManager` handling SIGINT/SIGTERM once, closing sockets and HTTP connections cleanly, and running registered cleanup hooks.
- **P02 — Database and configuration:**
  - Integrated `better-sqlite3` with transactional migration engine tracking executed versions in `schema_migrations`.
  - Created initial schema (001) defining tables for `settings`, `agents`, `desks`, `repositories`, `tasks`, and `attempts` with foreign keys and performance indexes.
  - Implemented `DatabaseManager` managing startup, parent directory creation, `foreign_keys = ON`, `busy_timeout = 5000`, `WAL` mode on disk, and registered shutdown cleanup.
  - Defined persistence interfaces in `server/src/repositories/interfaces.ts` for config, agents, desks, tasks, workspace repositories, and attempts.
  - Implemented SQLite repositories using strictly parameterized queries and mapping rows to domain models.
  - Ensured domain services (`ConfigService`) depend only on repository interfaces and do not import SQLite driver.
  - Built versioned configuration service and Express router (`GET /api/config` and `PUT /api/config`) with safe defaults, strict schema validation preserving last valid config on error, and token redaction (`githubToken` never leaked in plaintext).
  - Verified migrations and versioned config survive database and server restart across independent runs.
- **P03 — Agent domain model:**
  - Designed comprehensive Zod schemas (`AgentConfigSchema`, `AgentRuntimeStateSchema`, `AgentSchema`, `CreateAgentSchema`, `UpdateAgentSchema`, `ApprovedProfileIdSchema`, `WaitingReasonSchema`) rejecting invalid IDs, unapproved profiles, invalid statuses, empty names, and malformed fields.
  - Added migration `002_agent_domain.ts` expanding `agents` table with species, appearance, profile, workspace, repository, version, and archived fields, along with unique index on assigned desks (`idx_agents_desk_unique`).
  - Updated `SqliteAgentRepository` with version incrementing, `findByDeskId`, `findAll` with archive filtering, and safe archive operations.
  - Implemented pure transition functions and state machine tables (`transitions.ts`) for process, task, and high-level agent lifecycles, ensuring independent state machines and raising typed `InvalidTransitionError` upon invalid transitions.
  - Created workspace path validator (`workspaceValidation.ts`) enforcing canonical root boundary checks and protecting against path traversal attacks at the launch boundary.
  - Built `AgentService` coordinating persistence, in-memory runtime snapshots, state transitions, desk uniqueness enforcement, approved profile validation, launch boundary checks, concurrency-limit policy (`maxConcurrentProcesses`), and decoupled domain events (`AgentEventEmitter`).
  - Implemented safe archive policy ensuring active running processes cannot be silently killed on archive.
  - Mounted REST API router (`/api/agents`) supporting list, get, create, update, archive, start, and stop with normalized API error payloads.
- **P04 — Process adapter and mock:**
  - Designed typed process interfaces in `server/src/process/interfaces.ts` (`IProcessHandle`, `IProcessAdapter`, `ProcessSpawnOptions`, `ProcessExitPayload`, `ProcessDimensions`) without leaking native PTY handles.
  - Implemented deterministic `MockProcessHandle` and `MockProcessAdapter` in `server/src/process/mockAdapter.ts` supporting welcome banner, controlled output chunks, input echo, explicit needs-input state and prompt, success exit (0), non-zero exit, startup failure, abrupt crash, interactive test control commands, graceful stop, and forced stop.
  - Built `ProcessManager` in `server/src/process/processManager.ts` enforcing profile-based adapter selection, concurrency limit enforcement (`maxConcurrentProcesses`), duplicate start prevention, live in-memory handle retention, normalized event dispatching (`process:output`, `process:exit`, `agent:error`), automatic listener cleanup, and bounded forced-stop fallback when graceful stop hangs.
  - Integrated `ProcessManager` into `AgentService` and server shutdown sequence, ensuring running only marked after successful spawn, and synchronizing runtime state and DB on process exit/crash.
  - Enhanced REST API router (`/api/agents`) with `POST /:id/start`, `POST /:id/stop`, `POST /:id/stdin` (and alias `POST /:id/input`), and `POST /:id/resize` with input validation, graceful/forced stop fallback, and predictable repeated lifecycle handling.
  - Added unit test suite in `server/src/process/mockAdapter.test.ts` and `server/src/process/processManager.test.ts` verifying all scenarios offline with zero timing-sensitive race conditions.
- **P05 — Terminal sessions and sockets:**
  - Built `BoundedOutputBuffer` ring buffer in `server/src/terminal/ringBuffer.ts` enforcing strict byte-level capacity limit with FIFO chunk eviction and multibyte-safe UTF-8 character boundary alignment (`sliceUtf8TailSafe`).
  - Implemented `TerminalSessionManager` in `server/src/terminal/terminalSessionManager.ts` mapping agent to stable session IDs, supporting multi-viewer attach/detach, bounded history, input routing, resizing, sequence numbers, and TTL-based exited session cleanup. Enforced strict invariants: attach never spawns a process, detach never terminates a process, and input to dead/missing sessions or unauthorized viewers is rejected.
  - Defined validated Zod event schemas in `@creature/shared` (`TerminalAttachPayloadSchema`, `TerminalDetachPayloadSchema`, `TerminalInputPayloadSchema`, `TerminalResizePayloadSchema`, `AgentSubscribePayloadSchema`, `AgentUnsubscribePayloadSchema`, `StateSnapshotPayloadSchema`, `AgentStatePayloadSchema`, `TaskStatePayloadSchema`, `TerminalAttachedPayloadSchema`, `TerminalOutputPayloadSchema`, `TerminalExitPayloadSchema`, `OperationErrorPayloadSchema`, `NotificationCreatedPayloadSchema`).
  - Enhanced Socket.IO transport in `server/src/socket.ts` with domain event broadcasting (`agent:state`, `operation:error`), bounded output chunking (max 4KB chunks), rate limiting (100 inputs/sec per socket), slow-consumer protection, repeated attach and reconnect handling with snapshot request and explicit reattach, and clean disconnect listener eviction.
  - Created interactive developer terminal harness web page served at `GET /dev-terminal` (and `GET /dev/terminal`) and CLI harness script `scripts/dev-terminal-harness.ts` allowing humans to independently test mock terminals, resize, detach, reattach, and mock lifecycle failure/success.
  - Verified with comprehensive unit and integration test suites in `server/src/terminal/ringBuffer.test.ts`, `server/src/terminal/terminalSessionManager.test.ts`, `shared/src/schemas/socketEvents.test.ts`, `server/src/socket.test.ts`, and `server/src/app.test.ts`.
- **P06 — One real coding CLI:**
  - Selected and verified real CLI profile for Google Antigravity CLI (`agy`, version 1.4.0) at `C:\Users\h\AppData\Local\agy\bin\agy.exe`. Documented complete profile specification in `docs/profiles/antigravity.md`.
  - Added `antigravity` profile ID to `shared/src/schemas/agent.ts` with backward compatibility for `gemini-cli`.
  - Designed allowlisted profile config (`server/src/process/profileConfig.ts`) with safe executable resolution, standard install paths, system PATH lookup, and strict rejection of unallowlisted/arbitrary executables.
  - Enforced safe argument array construction (`string[]`) preventing shell injection and shell string interpolation, along with strict environment allowlist filtering that strips server secrets and tokens.
  - Implemented `PtyProcessAdapter` and `PtyProcessHandle` (`server/src/process/ptyAdapter.ts`) using `node-pty` with native ConPTY support on Windows (`useConpty: true`), handling dynamic resizing, stream normalization, input routing, graceful stop via Ctrl+C (`\x03`), and bounded forced stop fallback.
  - Verified browser disconnect invariant: disconnecting or detaching viewers from `TerminalSessionManager` does not terminate or kill the underlying running PTY process.
  - Built restart reconciliation (`reconcileStaleStates()`) in `AgentService` ensuring server restarts safely reconcile previously running agents in DB and in-memory snapshots to stopped/error states with clear explanatory error messages, never falsely reporting dead processes as running.
  - Verified test suites across `profileConfig.test.ts`, `ptyAdapter.test.ts`, `realCli.test.ts`, and existing integration tests.
- **P07 — Manual tasks:**
  - Expanded `@creature/shared` with complete schemas (`TaskSchema`, `TaskAttemptSchema`, `CreateTaskSchema`, `UpdateTaskSchema`, `AssignTaskSchema`, `ConfirmPromptSchema`, `TaskPromptPreviewResponseSchema`, `ExecuteTaskSchema`, `TaskFilter`).
  - Added SQLite migration `003_tasks_and_attempts.ts` expanding `tasks` and `attempts` tables with `prompt_snapshot`, `preview_confirmed_at`, `started_at`, `completed_at`, and `result_metadata` (JSON).
  - Updated `SqliteTaskRepository` and `SqliteAttemptRepository` supporting full round-trip persistence of prompt snapshots, execution timestamps, and structured JSON result metadata.
  - Implemented deterministic prompt generator (`promptGenerator.ts`) incorporating task objective, workspace root, repository context, and explicit safety instructions; verified special characters (quotes, backticks, shell tokens, unicode) remain strictly data.
  - Built `TaskService` handling task creation, list/get filtering, state machine enforcement (`transitionTask`), agent/workspace boundary validation, prompt preview, explicit confirmation enforcement, duplicate assignment rejection, and execution coordination.
  - Built process execution coordination: creates attempt records, transitions task to `in_progress`, persists state in DB before emitting events, launches agent process with task context, tracks live executions, maps process exit codes to completed (0) or failed (!=0) statuses, stops lingering processes on cancel, and supports retrying failed/cancelled tasks back to pending.
  - Mounted complete REST API router (`/api/tasks`) with endpoints for CRUD, assignment, prompt preview, prompt confirmation, execution, cancellation, retry, and attempt history.
  - Integrated `TaskService` into Socket.IO transport: populates tasks in initial state snapshot (`state:snapshot`) and emits live task state transitions (`task:state`).
  - Added unit, integration, and REST test suites (`task.test.ts`, `taskService.test.ts`, `promptGenerator.test.ts`, `task.test.ts` in shared, `repositories.test.ts`).
- **P08 — Backend hardening:**
  - Hardened process, agent, task, and terminal lifecycles: eliminated double-buffering between `TerminalSessionManager` and `socket.ts` by unifying chunked output streaming (`chunkString` in `ringBuffer.ts` + `sessionManager.onOutput`/`onExit`), ensured `ProcessManager` preserves exit listeners during crash error emission and detaches listeners prior to `stopAll()` on server shutdown, allowed clean `stopAgent()` transitions from `crashed` state, and prevented `handleProcessExit` from racing with explicit `stopAgent()` calls.
  - Implemented `TaskService.reconcileStaleTasks()` alongside `AgentService.reconcileStaleStates()` during server startup so interrupted `in_progress` tasks and `running` attempts are reconciled to `failed` (`reconciledOnStartup: true`) and can be retried cleanly after server restart.
  - Hardened HTTP and path boundaries: added strict `.strict()` Zod schemas for `POST /api/agents/:id/start`, `POST /api/agents/:id/stop`, `POST /api/agents/:id/stdin` (`<= 4096` chars), `POST /api/agents/:id/resize` (`1..500`), and `GET /api/tasks` status query filtering; added null-byte injection rejection in `validateWorkspacePath`.
  - Added integration and security test suites in `server/src/hardening/`: `lifecycle.integration.test.ts` (P08.1), `terminal.integration.test.ts` (P08.2), `taskPersistence.integration.test.ts` (P08.3), and `securityResource.test.ts` (P08.4).
  - Documented backend operations, startup/shutdown lifecycle, mock mode and developer terminal harness, real CLI setup, REST/Socket.IO protocols, SQLite WAL backup/restore, security controls, and known limitations in `docs/backend.md` (linked from `README.md`) (P08.5).
- **P09 — Cartoon-game 2D dashboard:**
  - Built React + Vite + TypeScript frontend shell (`client/src/App.tsx`, `client/src/main.tsx`, `client/src/styles/cartoonGame.css`) with a cohesive cartoon-game visual aesthetic, top HUD connection status bar, and navigation across Overview, Task Board, Agent Management, Hiring, and Settings (P09.1).
  - Implemented typed `CreatureApiClient` (`client/src/api/apiClient.ts`) and unified `SocketConnectionManager` (`client/src/realtime/socketManager.ts`) supporting initial `state:snapshot`, real-time `agent:state` / `task:state` synchronization, backend-down / reconnecting / active visual states, and automatic reconnect reconciliation (P09.1).
  - Added `/api/desks` REST endpoint and default office desk seeding (`server/src/routes/deskRoutes.ts`) so workstation desk assignments validate cleanly against the backend.
  - Built Creature Agent Management (`client/src/components/agents/AgentCard.tsx`, `client/src/components/agents/AgentManagementView.tsx`, `client/src/domain/creatures.ts`) displaying species avatars, static configuration vs live runtime status, server-confirmed visual status badges (`working`, `idle`, `waiting`, `completed`, `error`), associated task, sanitized/redacted error banners, and CRUD + start/stop/archive lifecycle controls (P09.2).
  - Built reusable xterm.js terminal panel (`client/src/components/terminal/TerminalPanel.tsx`) with `@xterm/xterm` and `@xterm/addon-fit`, ANSI/UTF-8 streaming, sequence-based history deduplication on reopen, exit banner rendering, explicit Detach Viewer vs Stop Process controls, and hotkey event isolation while typing (P09.3).
  - Built interactive Task Board (`client/src/components/tasks/TaskBoardView.tsx`) with pending/running/completed/failed columns, task creation modal, agent/workspace selector, prompt preview modal, explicit confirmation gate before execution, duplicate-submit locks, attempt history viewer, and real-time updates (P09.4).
  - Built Creature Hiring Studio (`client/src/components/hiring/HiringView.tsx`), Settings View (`client/src/components/settings/SettingsView.tsx`), standardized reusable `<dialog closedby="any">` `GameModal` and `SlideOverPanel` primitives, `:user-invalid` + `aria-invalid` form validation (`formValidation.ts`), and actionable deduplicated `NotificationCenter` (`notificationStore.ts`) (P09.5).
- **P10 — 3D graybox office:** Documented conventions (`docs/3d-world-conventions.md`); built R3F/Rapier first playable room (`client/src/world/{worldConfig,Room,Player,OfficeWorld}.tsx|ts`) with walls/windows/door, plants, 4 workstations (`desk-1..desk-4`), pointer-lock FPS controls, collisions, F3 collider debug, WebGL/error fallback. Automated: typecheck/lint/tests/build pass; headless Rapier collision tests. Manual browser gate (FPS, console, feel) reported passed by the user on 2026-10-18 (not independently verified by the agent).
- **P11 — First-person interactions:** Implemented analytic ray targeting (range ~2.5m, occluded by furniture/walls), crosshair state, `[E]` activation prompt, yellow outline/glow highlight, and panel registry mapping computer -> terminal, creature -> agent card, task board -> task board view, and unassigned desk -> desk info. Created billboard name tags and speech bubbles derived strictly from backend-confirmed agent status with sanitized errors/tokens. Verified manual browser gate: crosshair/highlighting, single-activation E key, Esc flow with pointer-lock reacquisition, and absence of console errors (verified by user, 2026-10-25).
- **P12 — Bind 3D office to backend & synchronize states:**
  - Restored persisted workstation layout (`resolveWorkstations` in `client/src/world/worldConfig.ts`) from backend `Desk[]` records (`GET /api/desks`), clamping out-of-bounds positions inside the room while maintaining designated workstation locations (`desk-1..desk-4`) and rendering vacant workstations with unlit screens (`lit: false`, `emissiveIntensity: 0`, `screenState: 'vacant'`), clean desk surfaces, and empty chairs (P12.1).
  - Implemented authoritative desk-to-agent binding (`bindWorkstationsToBackend` in `client/src/world/workstationBinding.ts`) positioning assigned creatures at their workstation seat anchors facing their desktop monitors, safely ignoring missing or archived agent references without crashing, and synchronizing desk reassignments instantaneously between the 2D dashboard and the 3D office (including bidirectional in-world desk assignment controls in `world-desk-panel` and socket `state:snapshot` reconciliation) (P12.2).
  - Built recognizable low-poly cartoon creature character models (`client/src/world/CreatureModel.tsx` + `getCreatureSpeciesVisualSpec`) for every species (`species-fox`, `species-owl`, `species-otter`, `species-dragon`, `species-capybara`, `species-axolotl`, `default`) with species-distinct ears/horns/gills/antenna, tails, wings, beaks, head props, and appearance color palettes, using declarative R3F primitives, `name`/`userData` Three.js metadata (avoiding R3F hyphenated `data-*` property-piercing crashes on 3D `<group>`/`<mesh>` nodes), and ref-only frame transforms with zero geometry/material allocation leaks (P12.3).
  - Mapped authoritative backend `AgentRuntimeState` and `Task` state to 5 distinct creature postures (`relaxed`, `active`, `questioning`, `cheerful`, `alerted`), overhead 3D status indicators, monitor screen visual modes (`idle` cartoon wallpaper, `working` illuminated scrolling text shimmer, `waiting` prompt cursor, `completed` celebration banner, `error` alert stripe), and truthful billboard status badges and speech bubbles (including `"Ready"` when `idle`, active task when `working`, exact waiting reason when `waiting`, completion message when `completed`, and sanitized/redacted error message when `error`). Verified via automated R3F+Rapier scene mount test (`sceneRender.test.tsx`) and manual browser verification by the user (2026-10-25) (P12.4).
- **P13 — In-world workstations & safe terminal connection:**
  - Implemented workstation computer inspection resolver (`resolveWorkstationComputerInspection` in `client/src/world/workstationBinding.ts`) mapping `deskId` → `assignedAgentId` → active terminal session (`active_terminal`, `stopped_agent`, or `empty_desk`), presenting the in-world hiring interaction modal (`world-hiring-modal` with `HiringView` pre-selected to the target `deskId`) when the desk is empty, and displaying stopped agent status (`terminal-stopped-banner`) with an explicit `▶ Start Process` action when the agent is stopped, without ever auto-starting or auto-stopping a background process on open (P13.1).
  - Connected the in-world workstation terminal overlay (`TerminalPanel` inside `terminal-slide-over`) directly to the real backend Socket.IO terminal session (`terminal:attach`, `terminal:output`, `terminal:input`, `terminal:resize`), forwarding both native xterm.js `onData` and headless/fallback host keystrokes (`terminal-xterm-host`), synchronizing dimensions via `ResizeObserver` and window resize events, and strictly isolating WASD/E/F3 movement and world hotkeys across `TerminalPanel`, `OfficeWorld`, and `Player` while typing (P13.2).
  - Enabled immediate `Escape`-to-close from anywhere inside the workstation terminal overlay (`SlideOverPanel` and `TerminalPanel`), cleanly detaching the socket viewer (`terminal:detach`) without interrupting running background processes, restoring first-person controls and pointer lock on close, and re-attaching on re-inspection with sequence-deduplicated bounded history (P13.3).
  - Added truthful process and connection status badges (`terminal-process-status` with states `reconnecting`, `running`, `exited`, `crashed`, `stopped`), process duration calculation (`formatProcessDuration` and `terminal-exit-duration`), sanitized crash error display (`terminal-crash-error`), reconnection status banner (`terminal-reconnect-banner`), and automatic session re-attachment and state reconciliation upon network recovery or backend restart (P13.4).

## P13 Implementation Session (2026-10-26)
- **Phase attempted:** P13 — In-World Workstations & Safe Terminal Connection
- **Files changed:**
  - New: `client/src/world/worldTerminal.test.tsx` (7 tests covering P13.1–P13.4 workstation computer inspection, empty-desk hiring modal, stopped-agent state, authentic PTY streaming, raw keystroke forwarding, WASD/E hotkey isolation, resize sync, Escape-to-close detach/re-open, and reconnecting/running/exited/crashed status badges with duration)
  - Edited: `client/src/world/workstationBinding.ts` (`resolveWorkstationComputerInspection`), `client/src/components/terminal/TerminalPanel.tsx` (`formatProcessDuration`, `TerminalProcessBadgeState`, `terminal-process-status`, `terminal-stopped-banner`, `terminal-reconnect-banner`, `terminal-exit-duration`, `terminal-crash-error`, raw keystroke forwarding on `terminal-xterm-host`, Escape-to-close forwarding, and reconnect/restart reconciliation), `client/src/components/primitives/SlideOverPanel.tsx` (allow `Escape` inside `.terminal-panel` to dismiss overlay), `client/src/components/hiring/HiringView.tsx` (`initialDeskId` and `onHired` support for in-world empty-desk hiring), `client/src/world/OfficeWorld.tsx` (`isEditableOrOverlayTarget` hotkey isolation and `WorldFallback` workstation computer actions), `client/src/world/Player.tsx` (overlay/input target hotkey guard), `client/src/App.tsx` (`handleWorldInteract` using `resolveWorkstationComputerInspection`, in-world `world-hiring-modal`, suppression of false-alarm `PROCESS_NOT_FOUND` global error toasts on stopped workstation attach probes), `client/src/styles/cartoonGame.css` (P13 badge, banner, and modal styles)
- **Commands/tests run:**
  - `npm run typecheck`: passed (`tsc -b`, 0 errors).
  - `npm run lint`: passed (`eslint .`, 0 errors, 0 warnings).
  - `npx vitest run client`: passed (8 test files, 71 client tests passed, including 7 new P13 tests in `worldTerminal.test.tsx`).
  - `npm run build -w @creature/client`: passed (`tsc -b && vite build`, production bundle built cleanly).

## Blockers / known issues
- None blocking progression to Phase 14.
- Pointer lock after Escape may require a canvas click in some browsers due to browser user-gesture security policies; the HUD provides an intuitive "Click to look around" prompt.
- 3D bundle: `client/vite.config.ts` splits `vendor-three`, `vendor-xterm`, `vendor-rapier` and lazy `OfficeWorld` chunk (`33.14 kB`).

## Exact next action
1. Start the next session with the standard prompt for **P14** (`phases/P14-hiring-customization.md`).
2. Read only `phases/P14-hiring-customization.md` and inspect existing code before making changes.
3. Implement Phase 14: in-world & dashboard hiring, appearance customization, and workspace assignment.
4. Run relevant tests, typecheck, lint, update `IMPLEMENTATION_STATUS.md`, and stop.
