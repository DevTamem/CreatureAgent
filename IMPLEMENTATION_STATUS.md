# Implementation Status

> Keep this checkpoint concise and factual. Update after every coding session. Never mark a phase complete unless its acceptance criteria and required checks actually pass.

## Current state
- **Current phase:** P05 — not started
- **Last completed phase:** P04 — Mock process adapter and lifecycle
- **Overall status:** In progress (5/18 phases complete)
- **Last verified commit:** 6e54be2 (Phase 04 Completed: Process adapter, deterministic mock, and ProcessManager lifecycle)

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
- Integrate one real coding-agent CLI first.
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

## Latest session
- **Date:** 2026-10-17
- **Phase attempted:** P04 — Mock process adapter and lifecycle
- **Files changed:**
  - `shared/src/schemas/agent.ts`
  - `shared/src/schemas/agent.test.ts`
  - `server/src/domain/errors.ts`
  - `server/src/domain/events.ts`
  - `server/src/process/interfaces.ts`
  - `server/src/process/mockAdapter.ts`
  - `server/src/process/mockAdapter.test.ts`
  - `server/src/process/processManager.ts`
  - `server/src/process/processManager.test.ts`
  - `server/src/process/index.ts`
  - `server/src/services/agentService.ts`
  - `server/src/routes/agentRoutes.ts`
  - `server/src/routes/agent.test.ts`
  - `server/src/server.ts`
  - `server/src/index.ts`
  - `IMPLEMENTATION_STATUS.md`
- **Commands/tests run:**
  - `npm test`: Vitest ran 24 test files (144 tests), 100% passed.
  - `npm run lint`: ESLint checked all workspaces, 0 errors, 0 warnings.
  - `npm run typecheck`: TypeScript composite project build check (`tsc -b`) passed with 0 errors.
  - `npm run build`: `tsc -b` compiled all packages cleanly with 0 errors.
- **Actual results:** All acceptance criteria for Phase 04 met and verified.

## Blockers / known issues
- None recorded.

## Exact next action
1. Read `phases/P05-terminal-sessions.md` only.
2. Implement Phase 05: Bounded terminal output and socket transport.
3. Run relevant tests, verify exit codes, and update `IMPLEMENTATION_STATUS.md`.
