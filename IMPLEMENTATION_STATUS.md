# Implementation Status

> Keep this checkpoint concise and factual. Update after every coding session. Never mark a phase complete unless its acceptance criteria and required checks actually pass.

## Current state
- **Current phase:** P04 — not started
- **Last completed phase:** P03 — Agent domain model
- **Overall status:** In progress (4/18 phases complete)
- **Last verified commit:** c2757d2 (Phase 03 Completed: Agent domain model, transitions, persistence, and REST API)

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

## Latest session
- **Date:** 2026-10-17
- **Phase attempted:** P03 — Agent domain model
- **Files changed:**
  - `shared/src/schemas/agent.ts`
  - `shared/src/schemas/agent.test.ts`
  - `shared/src/schemas/entities.ts`
  - `shared/src/domain/transitions.ts`
  - `shared/src/domain/transitions.test.ts`
  - `shared/src/index.ts`
  - `server/src/db/migrations/002_agent_domain.ts`
  - `server/src/db/migrations/index.ts`
  - `server/src/db/migrations.test.ts`
  - `server/src/repositories/interfaces.ts`
  - `server/src/repositories/sqlite/agentRepository.ts`
  - `server/src/domain/errors.ts`
  - `server/src/domain/events.ts`
  - `server/src/utils/workspaceValidation.ts`
  - `server/src/utils/workspaceValidation.test.ts`
  - `server/src/services/agentService.ts`
  - `server/src/services/agentService.test.ts`
  - `server/src/routes/agentRoutes.ts`
  - `server/src/routes/agent.test.ts`
  - `server/src/app.ts`
  - `server/src/server.ts`
  - `server/src/index.ts`
  - `IMPLEMENTATION_STATUS.md`
- **Commands/tests run:**
  - `npm test`: Vitest ran 22 test files (119 tests), 100% passed.
  - `npm run lint`: ESLint checked all workspaces, 0 errors, 0 warnings.
  - `npm run typecheck`: TypeScript composite project build check (`tsc -b`) passed across shared, server, client packages with 0 errors.
  - `npm run build`: `tsc -b` compiled all packages cleanly.
- **Actual results:** All acceptance criteria for Phase 03 met and verified.

## Blockers / known issues
- None recorded.

## Exact next action
1. Read `phases/P04-process-adapter.md` only.
2. Implement Phase 04: Mock process adapter and lifecycle.
3. Run relevant tests, verify exit codes, and update `IMPLEMENTATION_STATUS.md`.
