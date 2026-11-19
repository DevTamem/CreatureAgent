# Implementation Status

> Keep this checkpoint concise and factual. Update after every coding session. Never mark a phase complete unless its acceptance criteria and required checks actually pass.

## Current state
- **Current phase:** Complete — `P00`–`P18` (all MVP and P18 Multi-Room Office Expansion phases complete)
- **Last completed phase:** P18.4 — Creature Waypoint Navigation & Breakroom Idling (`phases/P18-multi-room-expansion.md`) (2026-11-18)
- **Overall status:** MVP (`P00`–`P17`) and P18 Multi-Room Office Expansion (`P18.1`–`P18.4`) complete (4/4 sub-phases complete)
- **Last verified commit:** P18.4 creature waypoint navigation, autonomous state machine, breakroom props, and caffeinated speed buff verified via `npm run lint`, `npm run typecheck`, `npm run build`, and Vitest suites on 2026-11-18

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
- **P14 — Hiring, customization & workspace assignment:**
  - Implemented end-to-end hiring at empty desks (`HiringView` in both 2D tab and 3D `world-hiring-modal`) with server-side validation of `workspace` against `allowedWorkspaceRoots` (`assertWorkspaceAllowed` in `createAgent` and `updateAgent`) and approved CLI profile (`ApprovedProfileIdSchema`), transactional desk assignment in SQLite, appearance after server confirmation, and explicit confirmation gates (`hiring-confirm-real-process`, `agent-confirm-real-start-*`, `terminal-confirm-real-start`) before launching any real CLI process (`profileId !== 'mock'`) (P14.1).
  - Centralized the finite creature species and appearance catalog (`CREATURE_SPECIES_CATALOG`, `isSafeCatalogId`, `resolveCreatureAppearance`, and `SafeAgentMetadataSchema`) in `@creature/shared`, rejecting arbitrary model/mesh paths (`modelPath`, `modelUrl`, `meshPath`, `meshUrl`, `gltfPath`, `glbPath`, or path-like IDs), rendering identical species and coat colors across 2D (`HiringView`, `AgentCard`, `AgentManagementView` edit modal with live preview and appearance swatches) and 3D (`getCreatureSpeciesVisualSpec`, `bindWorkstationsToBackend`, `CreatureModel`), and falling back safely to `'default'` when unknown or corrupted DB values are encountered (P14.2).
  - Implemented safe archive and desk/workspace/profile reassignment protection (`hasActiveWork`, `stopActiveWorkForAgent`, `confirmStop`, `displaceOccupant`) across `AgentService`, `SqliteAgentRepository`, `TaskService`, `AgentCard`, `AgentManagementView`, and `App` (`world-desk-panel`), requiring explicit confirmation when an agent (or displaced desk occupant) has a running process or `in_progress` task, stopping active processes cleanly without leaving orphans, reconciling interrupted tasks to `failed` while preserving full task and attempt history, and updating `agents.desk_id` and `desks.assigned_agent_id` atomically inside SQLite transactions (P14.3).
- **P15 — Optional GitHub integration:**
  - Implemented GitHub repository validation and configuration (`parseGithubRepoInput`, `CreateGithubRepositorySchema`, `GithubService.connectRepository`) accepting `owner/name` or `https://github.com/owner/name` URLs, rejecting non-GitHub hosts, credentials in URLs, traversal, and disallowed workspace paths, verifying access via offline mock fixtures or live GitHub REST API while keeping `githubToken` strictly server-side, and persisting safe repository metadata in SQLite via migration `004_github_integration.ts` (P15.1).
  - Built open issue fetching (`GithubService.listIssues`, `normalizeGithubIssue`, `GET /api/github/repositories/:id/issues`) with pagination (`page`, `perPage`, `hasNextPage`), automatic exclusion of pull requests (`pull_request` items filtered out), strict normalization (`id`, `number`, `title`, `body`, `labels`, `author`, `url`, `state`, `createdAt`, `updatedAt`) stripping raw provider objects, TTL caching, explicit refresh (`?refresh=true`), and typed rate-limit (`GithubRateLimitError`), auth (`GithubAuthError`), and network error (`GithubNetworkError`) handling (P15.2).
  - Built independent pull request fetching (`GithubService.listPullRequests`, `normalizeGithubPullRequest`, `GET /api/github/repositories/:id/pulls`) with its own pagination, cache, refresh controls, strict metadata normalization (`headRef`, `baseRef`, `draft`, `state`, `labels`, `author`, `url`), and an independent PR tab in `TaskBoardView` (P15.3).
  - Implemented reviewed issue-to-task import (`GithubService.importIssueAsTask`, `POST /api/github/repositories/:id/issues/:issueNumber/import`, and `TaskBoardView` review/import flow) treating all issue text as untrusted plain-text data, retaining `externalIssueId`, `issueNumber`, and `issueUrl` on the task and Task Board card, embedding an explicit untrusted-issue safety rule in `generateTaskPrompt`, presenting target agent/workspace and prompt previews, and requiring explicit confirmation before execution while keeping GitHub optional and manual/mock workflows working offline (P15.4).
- **P16 — Cartoon polish, sound, performance & accessibility:**
  - Refined cartoon character & environment assets: added east-wall `Bookshelf` with solid Rapier `CuboidCollider` (`BOOKSHELF` in `worldConfig.ts`, registered in `pointInsideFurniture`), real-time animated `WallClock`, and shared-geometry blob contact shadows under desks, plants, and bookshelf without adding unvetted external dependencies or licensing overhead (P16.1).
  - Built expressive creature animations & visual feedback: periodic blinking across all states, idle look-around head tilts, working eye squint and active typing, pulsing question-mark speech bubble when waiting, and cheerful celebration bounce/star effects when completed, driven purely and truthlessly by backend agent status (`client/src/world/feedback.ts`) with `prefers-reduced-motion` compliance (P16.2).
  - Designed procedural Web Audio engine (`soundEngine.ts`) with zero external sound files: soft walking footsteps, UI interaction pops/clicks on hover and E activation, subtle ambient typing taps near working workstations (`WorldAudio.tsx`), and cheerful status-transition chimes for completion, waiting, and error alerts. Added volume slider and one-click mute controls in both Settings and the 3D HUD, persisted across sessions in `localStorage` (P16.3).
  - Tuned warm directional sunlight, ambient bounce, and soft shadows while preserving lightweight geometry, zero `useFrame` allocations, and bounded terminal memory (`scrollback: 2000`) for steady 60 FPS performance (P16.4).
  - Guaranteed usability, accessibility, and 2D fallback: focusable "Click to look around" prompt button for reliable pointer-lock recovery on Escape or focus loss, high-contrast visual indicators accompanying all color-coded status badges, `:focus-visible` styling, and full 2D dashboard fallback (`WorldFallback`) with complete feature parity (P16.5).
  - Verified by automated unit and component test suites (`soundEngine.test.tsx`, `feedback.test.ts`, `worldConfig.test.ts`, `sceneRender.test.tsx`, etc.) and verified by user manual testing in a real browser (60 FPS traversal, visual look, audio feel/mute persistence, Esc recovery, and 2D fallback) on 2026-10-28.
- **P17 — Delivery:**
  - Verified reproducible clean-checkout setup without requiring any untracked local-only `.env`, database, or workspace directories; added `server/src/db/cli.ts` (`npm run db:migrate` and `npm run db:reset`), optional `.env` loading, automatic `./workspaces/default` directory initialization, and full workspace + Vite client production build on root `npm run build` (P17.1).
  - Executed and recorded end-to-end acceptance workflow (launch → enter office → walk to desk → `[E]` → hire/start mock agent → terminal output/input/resize → `[Escape]` close & reopen without duplication → stop → manual task prompt preview/confirm/execute → server restart & SQLite persistence; plus `PtyProcessAdapter` ConPTY verification in disposable workspace and offline GitHub integration; external `agy` binary and live GitHub PAT honestly recorded as `NOT AVAILABLE` in clean environment) in `docs/acceptance-test.md` and `server/src/hardening/deliveryAcceptance.test.ts` (P17.2).
  - Verified all 12 failure cases (backend unavailable, invalid config/migration rollback, invalid workspace & canonical `fs.realpathSync` check, missing CLI, auth failure, crash/nonzero exit, process concurrency limit, socket reconnect & unauthorized viewer rejection, `BoundedOutputBuffer` output cap, invalid GitHub token redaction, unsupported profile, and stop-all/graceful shutdown including bounded `taskkill` timeout in `PtyProcessHandle.stopForced`) with understandable errors and zero state corruption (P17.3).
  - Completed final documentation in `README.md`, `docs/backend.md`, `docs/acceptance-test.md`, and the reproducible 5–7 minute course presentation walkthrough in `docs/demo-script.md` (P17.4).

- **P18.1 — Multi-Room Spatial Architecture & Colliders:**
  - Expanded single-room schema in `client/src/world/worldConfig.ts` with `RoomDef`, `DoorwayDef`, `ROOMS` (`main`, `conference`, `server`, `breakroom`), `DOORWAYS` (`door-conference`, `door-server`, `door-breakroom`), updated `WORLD_BOUNDS` (`minX: -19, maxX: 19, minZ: -8, maxZ: 16`), multi-room `isPointInAnyRoom` / `isOutOfBounds`, and segmented wall collider generator (`computeWallSegments`, `getRoomWallDoorwayOpenings`, `buildMultiRoomColliders`).
  - Modularized `client/src/world/Room.tsx` into `RoomShell` and `DoorwayArch`, rendering all 4 interconnected rooms and 3 physical doorways with non-clipping segmented Rapier colliders.
  - Updated `insideRoom` in `client/src/world/interaction.ts` to support multi-room line-of-sight checks across all rooms and doorways.
  - Verified with unit, headless Rapier doorway-traversal, and R3F+Rapier scene rendering tests (`worldConfig.test.ts`, `interaction.test.ts`, `sceneRender.test.tsx`).
- **P18.2 — Day/Night Cycle & Dynamic Weather Shaders:**
  - Built atmospheric time-of-day interpolation engine (`client/src/world/environmentConfig.ts`) supporting normalized `timeOfDay` (`0.0`–`1.0`), `realtime`, `accelerated` (10-minute full cycle), and `fixed` modes, and keyframe interpolation across Neon Night (`0.0`/`1.0`), Dawn (`0.25`), Noon (`0.50`), and Sunset/Twilight (`0.75`) with seamless boundary wrapping.
  - Created `useDayNightCycle` hook and R3F `DayNightCycleTicker` (`client/src/world/useDayNightCycle.ts`) plus HUD controls in `client/src/world/OfficeWorld.tsx` for cycle mode selection, manual `timeOfDay` scrubbing, and weather toggling.
  - Added ceiling pendant light fixtures (`CEILING_PENDANTS`, `CeilingPendantLight` in `client/src/world/Room.tsx`) across all 4 rooms that turn on at dusk/night and cast warm floor pools.
  - Implemented `WeatherLayer` (`client/src/world/WeatherLayer.tsx`) with 250 instanced falling rain streaks outside the north windows, procedural window glass UV-perturbation droplet shaders, and smooth `rain_loop.mp3` / procedural rain ambient sound blending in `client/src/world/WorldAudio.tsx` and `client/src/audio/soundEngine.ts`.
  - Verified with unit and R3F scene tests in `client/src/world/environment.test.ts`.
- **P18.3 — Server Room Telemetry & Conference Room Projector:**
  - Defined `SystemMetricsSchema` (`cpuPercent`, `memoryRssMb`, `dbSizeBytes`, `activeSubagents`, `uptimeSeconds`, `status`, `tableCounts`) in `@creature/shared` (`shared/src/schemas/system.ts`).
  - Implemented `SystemMetricsService` (`server/src/services/systemMetricsService.ts`) and `GET /api/system/metrics` (`server/src/routes/systemRoutes.ts`), collecting CPU load via `os.loadavg()` / `process.cpuUsage()`, memory RSS via `process.memoryUsage()`, SQLite file size via `fs.statSync(dbPath)` / page pragmas, active subagent count, and table row counts.
  - Built 3 × 42U server rack models with instanced front blade LED arrays (`green` for normal activity, `amber` during active builds/tasks, `red` on task failure/error) and interactable retro CRT diagnostic console (`server-terminal-1`, `ServerDiagnosticTerminalView`) in `client/src/world/ServerRoomProps.tsx`.
  - Built Conference Room oval table, chairs, and 16:9 west-wall projector screen (`projector-screen-1`) with interactive Drei `<Html transform>` presentation surface (`ProjectorSlideContent`) cycling `[PR Dashboard] -> [Active Swarm Tasks] -> [Backend Diagnostics]` on `[E]` press in `client/src/world/ConferenceRoomProps.tsx`.
  - Registered `server-terminal` (`"Inspect Server Rack Console"`) and `projector-screen` (`"Cycle Presentation Slide"`) interactables and rack/table occluders in `client/src/world/interaction.ts` and `client/src/world/worldConfig.ts`, and wired telemetry and slide cycling through `Room.tsx`, `OfficeWorld.tsx`, `apiClient.ts`, and `App.tsx`.
  - Verified with automated backend and 3D interaction tests in `server/src/routes/systemRoutes.test.ts` and `client/src/world/interactiveProps.test.tsx`.
- **P18.4 — Creature Waypoint Navigation & Breakroom Idling:**
  - Built 20-node pure-data waypoint graph (`NAV_NODES`, `NAV_GRAPH`) and A* pathfinder (`findPath`, `findNodePath`) in `client/src/world/navGraph.ts` with wall/furniture collision verification, identical start/end handling, and occlusion rerouting/fallback.
  - Implemented creature autonomous state machine (`WORKING`, `TRANSITIONING` at `1.8 m/s` with `Math.sin(t * 10)` foot/body wobble, `IDLE_BREAKROOM` with `lounge` and `holding_coffee` postures and `"Grabbing an espresso..."` speech bubble, and `MEETING` at Conference Room chairs during multi-agent collaborative tasks) across `client/src/world/navGraph.ts`, `client/src/world/CreatureModel.tsx`, and `client/src/world/InteractionLayer.tsx`.
  - Created `client/src/world/BreakroomProps.tsx` rendering the interactable espresso bar (`breakroom-coffee-1`), ceramic coffee mugs, water cooler (`breakroom-water-cooler-1`), and beanbags (`breakroom-beanbag-1`, `breakroom-beanbag-2`).
  - Added `'brew'` procedural audio recipe in `client/src/audio/soundEngine.ts` and `PlayerBuffStore` / `triggerCoffeeMachineInteraction` in `client/src/world/navGraph.ts`, applying a 30-second `caffeinated` buff (`+20%` walk speed: `PLAYER.walkSpeed * 1.2`) with 3D speed trails in `client/src/world/Player.tsx` and HUD status pill in `client/src/world/OfficeWorld.tsx`.
  - Verified with automated pathfinding, autonomous state machine, coffee machine buff, and R3F+Rapier scene tests in `client/src/world/navGraph.test.ts` and `client/src/world/interactiveProps.test.tsx`.

## P15 Implementation Session (2026-10-28)
- **Phase attempted:** P15 — Optional GitHub Integration
- **Files changed:**
  - New: `shared/src/schemas/github.ts`, `shared/src/schemas/github.test.ts`, `server/src/db/migrations/004_github_integration.ts`, `server/src/services/githubService.ts`, `server/src/services/githubService.test.ts`, `server/src/routes/githubRoutes.ts`, `client/src/components/tasks/githubIntegration.test.tsx`
  - Edited: `shared/src/index.ts`, `shared/src/schemas/entities.ts`, `shared/src/schemas/task.ts`, `server/src/db/migrations/index.ts`, `server/src/db/migrations.test.ts`, `server/src/domain/errors.ts`, `server/src/repositories/interfaces.ts`, `server/src/repositories/sqlite/workspaceRepository.ts`, `server/src/repositories/sqlite/taskRepository.ts`, `server/src/services/promptGenerator.ts`, `server/src/services/taskService.ts`, `server/src/app.ts`, `server/src/server.ts`, `client/src/api/apiClient.ts`, `client/src/components/tasks/TaskBoardView.tsx`, `client/src/App.tsx`, `client/src/styles/cartoonGame.css`
- **Commands/tests run:**
  - `npm run typecheck`: passed (`tsc -b`, 0 errors).
  - `npm run lint`: passed (`eslint .`, 0 errors, 0 warnings).
  - `npx vitest run client shared`: passed (21 test files, 153 tests passed, including `github.test.ts` and `githubIntegration.test.tsx`).
  - `npx vitest run shared server/src/db server/src/repositories server/src/services client/src/components/tasks/githubIntegration.test.tsx`: passed (19 test files, 132 tests passed, including `githubService.test.ts`).
  - `npm run build -w @creature/client`: passed (`tsc -b && vite build`, production bundle built cleanly).

## P16 Implementation Session (2026-10-28) — Complete
- **Implemented:**
  - P16.1: east-wall `Bookshelf` (solid `CuboidCollider`, `BOOKSHELF` in `worldConfig.ts`, included in `pointInsideFurniture`), real-time `WallClock`, shared-geometry blob contact shadows under desks/plants/bookshelf. No external assets were added (licensing N/A). Existing creature species models unchanged apart from animation.
  - P16.2: creature blinking (all states), idle look-around, working eye squint, pulsing question-mark / celebration-star indicators, pulsing waiting bubble (CSS, disabled under `prefers-reduced-motion`). Existing state-driven postures/typing/bounce/wobble retained. Curves are pure functions in `client/src/world/feedback.ts`, driven only by backend-derived status.
  - P16.3: procedural Web Audio engine (`client/src/audio/soundEngine.ts`, no audio files): footsteps, hover/activate pops, typing ambience near working creatures (`WorldAudio.tsx`), complete/waiting/error chimes only on status *transitions* (silent on first snapshot/reconnect). Mute + volume slider in Settings and in the 3D HUD; both persist in `localStorage` (`soundVolume` added to `LocalUiPreferences`, old stored prefs migrate to default).
  - P16.4: warmer sun/ambient/hemisphere lighting, shadow softness; explicit xterm `scrollback: 2000` to bound terminal memory. `useFrame` code added is allocation-free.
  - P16.5: "Click to look around" prompt is now a focusable `<button>` that re-requests pointer lock (keyboard/click recovery after Esc or focus loss); global `:focus-visible` outline, `prefers-contrast` styles; status badges already pair color with icon + text label. `WorldFallback` (no WebGL) offers dashboard + per-desk terminal access.
- **Files changed:** New: `client/src/audio/soundEngine.ts`, `client/src/audio/soundEngine.test.tsx`, `client/src/world/feedback.ts`, `client/src/world/feedback.test.ts`, `client/src/world/WorldAudio.tsx`. Edited: `client/src/App.tsx`, `client/src/components/settings/SettingsView.tsx`, `client/src/components/terminal/TerminalPanel.tsx`, `client/src/styles/cartoonGame.css`, `client/src/world/{CreatureModel,OfficeWorld,Room}.tsx`, `client/src/world/worldConfig.ts`, `client/src/world/worldConfig.test.ts`.
- **Commands/tests run:**
  - `npm run typecheck`: passed. `npm run lint`: passed.
  - `npx vitest run client shared`: passed (23 files, 167 tests; includes new audio/feedback/preferences/fallback tests and existing R3F+Rapier `sceneRender.test.tsx` mounting the new bookshelf/clock).
  - `npx vitest run server`: passed when run standalone (exit 0). Full-suite sandboxed runs fail only on network port binding due to sandbox restrictions.
  - `npm run build -w @creature/client`: passed (`tsc -b && vite build`).
- **Manual verification (passed by user 2026-10-28):**
  - Stable 60 FPS walking in first person and while terminal stream is running.
  - Expressive character animations (blinking, typing, celebration, waiting bubble).
  - Procedural sound effects (footsteps, hover/click pops, typing ambience, chimes) audible with working mute & volume slider persisting in `localStorage`.
  - Esc to exit terminal / blur and pointer-lock recovery button working properly.
  - Full feature parity and accessibility in 2D fallback mode.

## P17 Implementation Session (2026-11-17) — Complete
- **Phase attempted:** P17 — Delivery (`phases/P17-delivery.md`)
- **Implemented:**
  - P17.1: Added `server/src/db/cli.ts` supporting `npm run db:migrate` and `npm run db:reset`, optional `.env` loading (`loadOptionalEnvFile`), and automatic `./workspaces/default` creation in `main.ts` and `cli.ts`. Updated root `package.json` `build` script (`tsc -b && npm run build -w @creature/client`) and added `db:migrate`, `db:reset`, and `start` scripts. Added `workspaces/` to `.gitignore`.
  - P17.2 & P17.3: Added `server/src/hardening/deliveryAcceptance.test.ts` testing clean DB migration/reset, full end-to-end office lifecycle + SQLite restart persistence + optional GitHub issue import, and all 12 required failure scenarios. Added canonical `fs.realpathSync` symlink boundary validation in `server/src/utils/workspaceValidation.ts`, bounded `taskkill` timeout + `process.kill(pid, 'SIGKILL')` in `server/src/process/ptyAdapter.ts`, and `try/finally` server cleanup in `server/src/routes/config.test.ts`. Recorded full acceptance & failure matrix in `docs/acceptance-test.md` (marking unavailable external `agy` binary and live GitHub PAT as `NOT AVAILABLE` rather than passed).
  - P17.4: Created reproducible course presentation & demo walkthrough in `docs/demo-script.md`, updated `docs/backend.md` with `/api/desks`, `/api/github/*`, and DB reset/migrate CLI docs, and completed `README.md` with architecture data-flow diagram, API/socket reference, security limits, DB backup/reset, and documentation links.
- **Files changed:**
  - New: `server/src/db/cli.ts`, `server/src/hardening/deliveryAcceptance.test.ts`, `docs/acceptance-test.md`, `docs/demo-script.md`
  - Edited: `.gitignore`, `package.json`, `server/package.json`, `server/src/main.ts`, `server/src/process/ptyAdapter.ts`, `server/src/routes/config.test.ts`, `server/src/utils/workspaceValidation.ts`, `README.md`, `docs/backend.md`, `IMPLEMENTATION_STATUS.md`
- **Commands/tests run:**
  - `npm run db:migrate`: passed (`Database migrations completed: 0 applied, current version: 4`).
  - `npm run lint`: passed (`eslint .`, 0 errors, 0 warnings).
  - `npm run typecheck`: passed (`tsc -b`, 0 errors).
  - `npm run build`: passed (`tsc -b && npm run build -w @creature/client`, built server/shared `dist/` and client `build/`).
  - `npx vitest run client shared server/src/db server/src/repositories server/src/services server/src/process server/src/terminal server/src/utils server/src/hardening/deliveryAcceptance.test.ts server/src/config.test.ts server/src/logger.test.ts server/src/index.test.ts`: passed (42 test files, 298 tests passed, including `ptyAdapter.test.ts` and `deliveryAcceptance.test.ts`).

## P18.1 Implementation Session (2026-11-18) — Complete
- **Phase attempted:** Phase 18.1 — Multi-Room Spatial Architecture & Colliders (`phases/P18-multi-room-expansion.md`)
- **Implemented:**
  - Defined `RoomDef`, `DoorwayDef`, `ROOMS` (Main Open Office, Conference Room, Server Room, Breakroom & Cafe), `DOORWAYS` (`door-conference` at `[-7, 0, -2]`, `door-server` at `[7, 0, -3]`, `door-breakroom` at `[5, 0, 6]`), composite `WORLD_BOUNDS`, and multi-room `isOutOfBounds` in `client/src/world/worldConfig.ts`.
  - Replaced monolithic outer perimeter wall colliders with segmented wall & doorway corridor jamb colliders (`buildMultiRoomColliders`, `computeWallSegments`, `getRoomWallDoorwayOpenings`).
  - Modularized `client/src/world/Room.tsx` into `RoomShell` and `DoorwayArch` components and updated `insideRoom` in `client/src/world/interaction.ts`.
  - Added automated boundary, doorway alignment, headless Rapier doorway walkthrough, and 3D scene rendering tests in `client/src/world/worldConfig.test.ts`, `client/src/world/interaction.test.ts`, and `client/src/world/sceneRender.test.tsx`.
- **Files changed:**
  - Edited: `client/src/world/worldConfig.ts`, `client/src/world/Room.tsx`, `client/src/world/interaction.ts`, `client/src/world/worldConfig.test.ts`, `client/src/world/interaction.test.ts`, `client/src/world/sceneRender.test.tsx`, `IMPLEMENTATION_STATUS.md`
- **Commands/tests run:**
  - `npm run typecheck`: passed (`tsc -b`, 0 errors).
  - `npm run lint`: passed (`eslint .`, 0 errors, 0 warnings).
  - `npx vitest run client/src/world/worldConfig.test.ts client/src/world/sceneRender.test.tsx client/src/world/interaction.test.ts`: passed (3 test files, 38 tests passed).

## P18.2 Implementation Session (2026-11-18) — Complete
- **Phase attempted:** Phase 18.2 — Day/Night Cycle & Dynamic Weather Shaders (`phases/P18-multi-room-expansion.md`)
- **Implemented:**
  - Created `client/src/world/environmentConfig.ts` with `sampleAtmosphere`, `computeTimeOfDay`, `normalizeTimeOfDay`, `lerpHexColor`, `CEILING_PENDANTS`, and keyframe table for Neon Night (`0.0`/`1.0`), Dawn (`0.25`), Noon (`0.50`), and Sunset/Twilight (`0.75`).
  - Created `client/src/world/useDayNightCycle.ts` with `useDayNightCycle`, `DayNightCycleTicker`, `stepTimeOfDay`, and `stepRainAudioBlend`.
  - Created `client/src/world/WeatherLayer.tsx` with 250-instance rain streak mesh (`RAIN_STREAK_COUNT = 250`) and procedural window glass UV-perturbation droplet shader (`WindowGlassPane`).
  - Updated `client/src/world/Room.tsx`, `client/src/world/OfficeWorld.tsx`, `client/src/world/WorldAudio.tsx`, and `client/src/audio/soundEngine.ts` to connect dynamic sky/sun/ambient lighting, ceiling pendant lights, HUD time/weather controls, and ambient rain audio blending (`rain_loop.mp3`).
  - Added automated test suite in `client/src/world/environment.test.ts`.
- **Files changed:**
  - New: `client/src/world/environmentConfig.ts`, `client/src/world/useDayNightCycle.ts`, `client/src/world/WeatherLayer.tsx`, `client/src/world/environment.test.ts`
  - Edited: `client/src/world/Room.tsx`, `client/src/world/OfficeWorld.tsx`, `client/src/world/WorldAudio.tsx`, `client/src/audio/soundEngine.ts`, `IMPLEMENTATION_STATUS.md`
- **Commands/tests run:**
  - `npm run typecheck`: passed (`tsc -b`, 0 errors).
  - `npm run lint`: passed (`eslint .`, 0 errors, 0 warnings).
  - `npx vitest run client/src/world/environment.test.ts client/src/world/sceneRender.test.tsx client/src/audio/soundEngine.test.tsx`: passed (3 test files, 17 tests passed).

## P18.3 Implementation Session (2026-11-18) — Complete
- **Phase attempted:** Phase 18.3 — Server Room Telemetry & Conference Room Projector (`phases/P18-multi-room-expansion.md`)
- **Implemented:**
  - Added `SystemMetricsSchema` (`shared/src/schemas/system.ts`), `SystemMetricsService` (`server/src/services/systemMetricsService.ts`), and `GET /api/system/metrics` (`server/src/routes/systemRoutes.ts`) returning live CPU load, memory RSS, SQLite file size, active subagent count, uptime, status, and table row counts.
  - Created `client/src/world/ServerRoomProps.tsx` rendering 3 × 42U server rack enclosures with instanced front blade LED arrays (`green`, `amber`, `red`), interactable retro CRT diagnostic console (`server-terminal-1`), and `ServerDiagnosticTerminalView`.
  - Created `client/src/world/ConferenceRoomProps.tsx` rendering the oval conference table, 6 conference chairs, and 16:9 west-wall projector screen (`projector-screen-1`) with Drei `<Html transform>` presentation slides cycling `[PR Dashboard] -> [Active Swarm Tasks] -> [Backend Diagnostics]` on `[E]` press.
  - Registered `server-terminal` (`"Inspect Server Rack Console"`) and `projector-screen` (`"Cycle Presentation Slide"`) interactables and occluders in `client/src/world/interaction.ts` and `client/src/world/worldConfig.ts`, and wired telemetry and slide cycling across `Room.tsx`, `OfficeWorld.tsx`, `apiClient.ts`, and `App.tsx`.
  - Added automated test suites in `server/src/routes/systemRoutes.test.ts` and `client/src/world/interactiveProps.test.tsx`.
- **Files changed:**
  - New: `shared/src/schemas/system.ts`, `server/src/services/systemMetricsService.ts`, `server/src/routes/systemRoutes.ts`, `server/src/routes/systemRoutes.test.ts`, `client/src/world/ServerRoomProps.tsx`, `client/src/world/ConferenceRoomProps.tsx`, `client/src/world/interactiveProps.test.tsx`
  - Edited: `shared/src/index.ts`, `server/src/app.ts`, `server/src/server.ts`, `client/src/api/apiClient.ts`, `client/src/world/worldConfig.ts`, `client/src/world/interaction.ts`, `client/src/world/Room.tsx`, `client/src/world/OfficeWorld.tsx`, `client/src/App.tsx`, `IMPLEMENTATION_STATUS.md`
- **Commands/tests run:**
  - `npm run typecheck`: passed (`tsc -b`, 0 errors).
  - `npm run lint`: passed (`eslint .`, 0 errors, 0 warnings).
  - `npx vitest run client shared server/src/routes/systemRoutes.test.ts`: passed (26 test files, 187 tests passed).

## P18.4 Implementation Session (2026-11-18) — Complete
- **Phase attempted:** Phase 18.4 — Creature Waypoint Navigation & Breakroom Idling (`phases/P18-multi-room-expansion.md`)
- **Implemented:**
  - Created `client/src/world/navGraph.ts` with 20 named waypoint nodes (`desk-1-seat`..`desk-4-seat`, `office-center-north`, `office-center-south`, `doorway-breakroom-in`, `doorway-breakroom-out`, `doorway-server-in`, `doorway-server-out`, `doorway-conference-in`, `doorway-conference-out`, `breakroom-coffee-station`, `breakroom-water-cooler`, `breakroom-beanbag-1`, `breakroom-beanbag-2`, `conference-chair-1`..`conference-chair-4`), A* pathfinder (`findPath`, `findNodePath`), creature autonomous state machine (`WORKING`, `TRANSITIONING` at `1.8 m/s`, `IDLE_BREAKROOM`, `MEETING`), and `PlayerBuffStore` / `triggerCoffeeMachineInteraction`.
  - Created `client/src/world/BreakroomProps.tsx` rendering the interactable coffee maker & espresso counter (`breakroom-coffee-1`), mugs, water cooler (`breakroom-water-cooler-1`), and beanbags (`breakroom-beanbag-1`, `breakroom-beanbag-2`).
  - Updated `client/src/world/CreatureModel.tsx` and `client/src/world/InteractionLayer.tsx` with walking leg/arm stride, `Math.sin(t * 10)` wobble, waypoint facing rotation, `lounge` and `holding_coffee` breakroom postures, held espresso mug mesh, and `"Grabbing an espresso..."` speech bubble.
  - Added `'brew'` sound effect in `client/src/audio/soundEngine.ts` and wired `breakroom-coffee-1` interaction and the 30-second `+20%` walk speed buff (`PLAYER.walkSpeed * 1.2`) with speed trails across `worldConfig.ts`, `interaction.ts`, `Room.tsx`, `Player.tsx`, `OfficeWorld.tsx`, and `App.tsx`.
  - Added automated test suite in `client/src/world/navGraph.test.ts` and expanded `client/src/world/interactiveProps.test.tsx`.
- **Files changed:**
  - New: `client/src/world/navGraph.ts`, `client/src/world/navGraph.test.ts`, `client/src/world/BreakroomProps.tsx`
  - Edited: `client/src/audio/soundEngine.ts`, `client/src/world/worldConfig.ts`, `client/src/world/interaction.ts`, `client/src/world/CreatureModel.tsx`, `client/src/world/InteractionLayer.tsx`, `client/src/world/Room.tsx`, `client/src/world/Player.tsx`, `client/src/world/OfficeWorld.tsx`, `client/src/App.tsx`, `client/src/world/interactiveProps.test.tsx`, `IMPLEMENTATION_STATUS.md`
- **Commands/tests run:**
  - `npm run typecheck`: passed (`tsc -b`, 0 errors).
  - `npm run lint`: passed (`eslint .`, 0 errors, 0 warnings).
  - `npx vitest run client shared server/src/routes/systemRoutes.test.ts`: passed (27 test files, 198 tests passed).
  - `npm run build -w @creature/client`: passed (`tsc -b && vite build`).

## Blockers / known issues
- Pointer lock after Escape may require a canvas click in some browsers due to browser user-gesture security policies; the HUD provides a focusable "Click to look around" button.
- External `agy` CLI binary and live GitHub Personal Access Token are not installed/configured in the clean test environment and are documented as optional / `NOT AVAILABLE` in `docs/acceptance-test.md`; offline mock mode and `node-pty` ConPTY adapter tests pass 100%.

## Exact next action
1. All phases (`P00`–`P18.4`) are complete. Optional manual walkthrough in a live browser (`npm run build && npm start -w @creature/server`) to preview Breakroom idling, Conference Room meetings, and the Espresso Bar speed buff.
