# AI Creature Office — Backend Architecture & Operations Guide

This document covers the architecture, startup/shutdown lifecycle, mock vs. real CLI execution modes, REST API and Socket.IO protocols, SQLite database persistence and backups, security controls, and known limitations for the backend (`server` and `shared` workspaces).

---

## 1. Startup & Shutdown Lifecycle

### Startup Sequence
1. **Configuration Loading (`server/src/config.ts`)**:
   - Validates environment variables via `ServerConfigSchema`.
   - Binds to loopback (`127.0.0.1`) on port `3001` by default (`SERVER_HOST`, `SERVER_PORT`).
   - Restricts browser CORS origins to configured local origins (`CORS_ORIGINS`, default `http://localhost:5173,http://127.0.0.1:5173`).
2. **Database Initialization & Migrations (`server/src/db/connection.ts`)**:
   - Creates parent directory if missing and opens the SQLite database (`DATABASE_PATH`, default `./data/creature_office.db`; `:memory:` in tests).
   - Configures `PRAGMA foreign_keys = ON`, `PRAGMA busy_timeout = 5000`, and `PRAGMA journal_mode = WAL` (for disk-backed databases).
   - Executes pending schema migrations transactionally and records applied versions in `schema_migrations`.
3. **Startup Stale-State Reconciliation**:
   - `AgentService.reconcileStaleStates()` inspects all persisted agents in `running` or `waiting` states that have no live process in `ProcessManager`, transitioning them to `stopped` (`processStatus: 'stopped'`) with `lastError: "Server restarted; previous session was terminated"` and clearing stale `currentTaskId`, `currentSessionId`, and `waitingReason`.
   - `TaskService.reconcileStaleTasks()` inspects all persisted tasks in `in_progress` status whose assigned agent is not actively running, transitioning those tasks and their `running` attempts to `failed` with `reconciledOnStartup: true` so they can be inspected and retried cleanly.
4. **HTTP & Socket.IO Binding**:
   - Mounts Express middleware (request ID, structured request logger, 1MB JSON body limit, CORS) and routes (`/api/health`, `/api/config`, `/api/agents`, `/api/tasks`, plus `/dev-terminal` in non-production).
   - Attaches Socket.IO server with origin validation and terminal/state room subscriptions.

### Running the Backend
```bash
# Development mode (from repository root or server workspace)
npm --workspace=server run dev

# Build and start compiled server
npm run build
npm --workspace=server start
```

### Graceful Shutdown Sequence (`server/src/shutdown.ts`)
Triggered on `SIGINT`, `SIGTERM`, or programmatic `server.stop()`:
1. Disconnects active Socket.IO clients and closes the Socket.IO server.
2. Stops accepting new HTTP requests and closes the HTTP server.
3. Disposes `TerminalSessionManager` (unbinding domain listeners and clearing session buffers).
4. Disposes `ProcessManager` (`stopAll()` attempts graceful stop with a bounded 1.5s timeout per process before falling back to forced termination).
5. Closes the SQLite database connection cleanly.
6. If a second termination signal arrives while shutdown is already in progress, forces immediate exit (`process.exit(1)`).

---

## 2. Mock Mode vs. Real CLI Setup

### Mock Mode (Default, Offline & Deterministic)
Agents created with `profileId: "mock"` (the default) use `MockProcessAdapter` (`server/src/process/mockAdapter.ts`). Mock mode requires no external AI credentials, network access, or installed CLI tools.

Supported `mockScenario` values on `POST /api/agents/:id/start` and `POST /api/tasks/:id/execute`:
- `default` / `welcome` / `input_echo`: Emits a welcome banner, stays running, and echoes stdin lines (`[echo] ...`).
- `controlled_output`: Emits deterministic `mockOptions.outputChunks` lines and remains running.
- `needs_input`: Transitions handle to waiting for user input (`prompt_input`) and resumes once input is written.
- `success`: Emits completion output and exits with code `0`.
- `nonzero_exit`: Emits failure output and exits with `mockOptions.exitCode` (default `1`).
- `startup_failure`: Rejects during `spawn()` with `ProcessSpawnError` before the agent is ever marked running.
- `crash`: Emits an unhandled error (`agent:error`) followed by `SIGSEGV` exit (`exitCode: 1`).

Interactive stdin control commands when running in `mock` mode:
- `echo <text>`: Outputs `<text>` directly.
- `need_input`: Prompts for confirmation and enters waiting state.
- `hang`: Simulates an unresponsive process that ignores graceful stop (testing forced-stop timeout fallback).
- `exit <code>`: Terminates with the specified exit code (e.g. `exit 0` or `exit 2`).
- `crash`: Triggers an immediate crash (`SIGSEGV`).

### Developer Terminal Harness (No Production UI Required)
The backend core can be operated and diagnosed independently of the frontend UI:
- **Browser Harness**: Start the server in development mode and open `http://127.0.0.1:3001/dev-terminal` (or `/dev/terminal`) to start/stop mock scenarios, attach/detach terminal sessions, resize dimensions, and send live stdin.
- **CLI Harness**: Run `npx tsx scripts/dev-terminal-harness.ts` for automated or interactive CLI verification.

### Real CLI Setup (`antigravity` / `agy`)
Agents configured with `profileId: "antigravity"` (or alias `"gemini-cli"`) use `PtyProcessAdapter` (`server/src/process/ptyAdapter.ts`) via `node-pty` (ConPTY on Windows).
- **Executable Resolution**: Checks `%LOCALAPPDATA%\agy\bin\agy.exe` and `%APPDATA%\npm\agy.cmd` on Windows (`~/.local/bin/agy`, `/usr/local/bin/agy`, `/opt/homebrew/bin/agy` on macOS/Linux) before searching `PATH`.
- **Authentication**: Requires prior local `agy` login or environment variable (`ANTIGRAVITY_API_KEY`, `GEMINI_API_KEY`, or `GOOGLE_API_KEY`).
- **Opt-in Real CLI Tests**: Normal `npm test` runs strictly in mock/offline mode. To run opt-in real CLI smoke tests in a disposable workspace:
  ```bash
  RUN_REAL_CLI_TESTS=1 npm test -- server/src/process/realCli.test.ts
  ```
- See [`docs/profiles/antigravity.md`](./profiles/antigravity.md) for full profile details.

---

## 3. REST API Protocol

All error responses follow the normalized `ApiErrorSchema` contract:
```json
{
  "code": "ERROR_CODE",
  "message": "Human-readable description",
  "requestId": "uuid-v4"
}
```
Every request/response includes the `X-Request-Id` header.

### Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/health` | Returns `{ status: "ok", timestamp, uptime }`. |
| `GET` | `/api/config` | Returns public configuration (`hasGithubToken` boolean; `githubToken` is never returned in plaintext). |
| `PUT` | `/api/config` | Validates and updates configuration (`officeName`, `allowedWorkspaceRoots`, `maxConcurrentProcesses`, `terminalBufferMaxLines`, `defaultAgentModel`, `githubToken`). |
| `GET` | `/api/agents` | Lists agents (`?includeArchived=true` to include archived agents). |
| `POST` | `/api/agents` | Creates a new agent (`name`, `role`, `speciesId`, `appearanceId`, `deskId`, `profileId`, `workspace`, `repositoryId`, optional `metadata.model` / `metadata.effort`). |
| `GET` | `/api/agents/:id` | Returns authoritative agent state merged with live runtime state. |
| `PATCH` | `/api/agents/:id` | Updates agent configuration and desk assignment. |
| `PATCH` | `/api/agents/:id/wearables` | Updates creature wearable slots (`headwear`, `eyewear`, `neckwear`, `handheld`) and broadcasts `agent:wearables_updated`. |
| `POST` | `/api/agents/:id/archive` | Archives a stopped agent and frees its desk (rejects `409` if process is running). |
| `DELETE` | `/api/agents/:id` | Alias for archiving a stopped agent. |
| `POST` | `/api/agents/:id/start` | Validates workspace boundaries, concurrency limits, and profile allowlist, then spawns the agent process. |
| `POST` | `/api/agents/:id/stop` | Stops a running agent (`graceful` with bounded forced fallback, or `{ force: true }`). |
| `POST` | `/api/agents/:id/stdin` | Writes a validated string chunk (`<= 4096` chars) to the running agent's stdin (alias: `/api/agents/:id/input`). |
| `POST` | `/api/agents/:id/resize` | Resizes the running agent's PTY (`cols` and `rows`, `1..500`). |
| `GET` | `/api/tasks` | Lists tasks with optional `?status=`, `?assignedAgentId=`, `?repositoryId=` filters. |
| `POST` | `/api/tasks` | Creates a new manual task in `pending` status. |
| `GET` | `/api/tasks/:id` | Retrieves a task by ID. |
| `PUT`/`PATCH` | `/api/tasks/:id` | Updates task fields and validates status transitions. |
| `DELETE` | `/api/tasks/:id` | Cancels the task (stopping any active process). |
| `POST` | `/api/tasks/:id/assign` | Assigns (`{ agentId: "..." }`) or unassigns (`{ agentId: null }`) an agent. |
| `GET` | `/api/tasks/:id/preview-prompt` | Generates a deterministic task prompt preview without mutating state. |
| `POST` | `/api/tasks/:id/confirm-prompt` | Confirms and snapshots `promptSnapshot` and `previewConfirmedAt` (required before execution). |
| `POST` | `/api/tasks/:id/execute` | Creates a `TaskAttempt`, transitions task to `in_progress`, and starts the assigned agent with `promptSnapshot`. |
| `POST` | `/api/tasks/:id/cancel` | Cancels a `pending` or `in_progress` task and stops any active agent process. |
| `POST` | `/api/tasks/:id/retry` | Resets a `failed` or `cancelled` task back to `pending` while preserving historical attempts. |
| `GET` | `/api/tasks/:id/attempts` | Lists all `TaskAttempt` records for the task. |
| `GET` | `/api/desks` | Lists all office workstation desks (`desk-1`..`desk-6` seeded on startup). |
| `POST` | `/api/desks` | Creates or updates an office desk (`id`, `name`, `position`, `rotation`, `assignedAgentId`). |
| `PATCH` | `/api/desks/:id/accessories` | Updates desk accessories (`plant`, `toy`, `keyboard`, `poster`, `stickyNote`) and broadcasts `desk:accessories_updated`. |
| `GET` | `/api/system/metrics` | Returns live host CPU %, memory RSS, SQLite DB size, active subagent count, uptime, and table row counts. |
| `GET` | `/api/github/repositories` | Lists connected GitHub repositories. |
| `POST` | `/api/github/repositories` | Validates and connects a GitHub repository (`owner/name` or HTTPS URL) in `mock` or `github` API mode. |
| `DELETE` | `/api/github/repositories/:id` | Removes a connected GitHub repository and evicts its issue/PR cache. |
| `GET` | `/api/github/repositories/:id/issues` | Fetches open issues (excluding PRs) with pagination (`?page=`, `?perPage=`) and optional `?refresh=true`. |
| `GET` | `/api/github/repositories/:id/pulls` | Fetches pull requests independently with pagination and optional `?refresh=true`. |
| `POST` | `/api/github/repositories/:id/issues/:issueNumber/import` | Imports a GitHub issue as a reviewed task with untrusted-issue prompt safety instructions and returns a prompt preview. |

---

## 4. Socket.IO Protocol

### Client-to-Server Events
- `ping`: Keepalive check; responds via acknowledgement callback or `pong` event.
- `state:snapshot`: Requests a full `StateSnapshotPayload` (`{ agents, runtimeStates, tasks, timestamp, seq }`).
- `agent:subscribe`: `{ agentId?: string }` — joins `agent:<agentId>` or `agents:all` room for live `agent:state` updates.
- `agent:unsubscribe`: `{ agentId?: string }` — leaves the corresponding agent room.
- `terminal:attach`: `{ agentId: string, cols?: number, rows?: number }` — attaches viewer to the agent's terminal session. **Invariant:** Attach never spawns a process (`PROCESS_NOT_FOUND` if not running).
- `terminal:detach`: `{ sessionId: string }` — detaches viewer from the session. **Invariant:** Detach never stops a running process.
- `terminal:input`: `{ sessionId: string, data: string }` — writes input (`<= 4096` bytes) to an attached active session. Rate-limited to `100` inputs/second per socket (`RATE_LIMIT_EXCEEDED`).
- `terminal:resize`: `{ sessionId: string, cols: number, rows: number }` — resizes an attached active session (`1..500`).

### Server-to-Client Events
- `state:snapshot`: Authoritative snapshot of all agents, runtime states, and tasks.
- `agent:state`: `{ agentId, runtimeState, timestamp }` emitted on agent lifecycle transitions.
- `task:state`: `{ taskId, agentId, status, timestamp, payload }` emitted on task status transitions.
- `terminal:attached`: `{ sessionId, agentId, history, cols, rows, status, seq, timestamp }` emitted upon attaching, delivering buffered history from `BoundedOutputBuffer`.
- `terminal:output`: `{ sessionId, agentId, data, seq, timestamp }` streamed in UTF-8 safe chunks (`<= 4096` bytes) with strictly increasing `seq` numbers.
- `terminal:exit`: `{ sessionId, agentId, exitCode, signal, timestamp }` emitted when the underlying process exits.
- `agent:wearables_updated`: `{ agentId, wearables, timestamp }` emitted when an agent's 3D wearables change.
- `desk:accessories_updated`: `{ deskId, accessories, timestamp }` emitted when a desk's accessories change.
- `operation:error`: `{ code, message, context, timestamp }` emitted when a socket operation fails validation, authorization, or rate limits.

### Reconnect Flow
When a client socket disconnects, the server automatically removes the socket from all attached terminal sessions without interrupting running agent processes. On reconnect, the client should:
1. Emit `state:snapshot` to synchronize authoritative agent and task state.
2. Emit `terminal:attach` for any active terminal panel to receive buffered history and resume live streaming.

---

## 5. Database Location, WAL Mode & Backups

- **Default Path**: `./data/creature_office.db` (configured via `DATABASE_PATH` in `.env`).
- **WAL Mode**: Disk databases run with SQLite Write-Ahead Logging (`journal_mode = WAL`), creating companion `.db-wal` and `.db-shm` files alongside `.db`. All `.db`, `.db-wal`, and `.db-shm` files are gitignored.
- **Backup Procedure**:
  - **Cold Backup (Recommended)**: Stop the backend server cleanly (`SIGINT`/`SIGTERM`), which checkpoints and closes the SQLite connection, then copy `creature_office.db`.
  - **Hot Backup**: Use `sqlite3 data/creature_office.db ".backup 'data/creature_office_backup.db'"` to safely snapshot the database while WAL mode is active.
- **Restore Procedure**:
  - Stop the backend server, remove any stale `.db-wal` and `.db-shm` files, replace `creature_office.db` with the backup file, and start the server. Startup reconciliation will automatically clean up any `running`/`in_progress` records that were active when a hot backup was taken.
- **Explicit Migration & Database Reset CLI**:
  - `npm run db:migrate`: Applies all pending migrations (`001`–`005`), seeds default office desks (`desk-1`..`desk-6`), and ensures `./workspaces/default` exists.
  - `npm run db:reset`: Removes `./data/creature_office.db` (plus `.db-wal` and `.db-shm`) while the server is stopped and re-initializes a fresh database at schema version 5.

---

## 6. Security Controls & Known Limitations

### Enforced Security Controls
- **Loopback Binding**: Server binds to `127.0.0.1` by default and is not exposed to LAN/WAN unless explicitly reconfigured.
- **No Arbitrary Shell Endpoints**: No endpoint accepts raw shell commands. `POST /api/agents/:id/start` validates payloads with a strict Zod schema that rejects `command`, `shell`, `customExecutablePath`, `extraArgs`, and `env`.
- **Allowlisted Profiles & Discrete Argument Arrays**: Only `mock`, `antigravity`, and `gemini-cli` profiles are accepted. CLI arguments are passed as discrete `string[]` elements to `node-pty` without shell interpolation.
- **Canonical Workspace Boundary Validation**: `assertWorkspaceAllowed()` resolves paths canonically (`fs.realpathSync` on existing paths) and verifies they reside inside configured `allowedWorkspaceRoots` before any process is spawned.
- **Environment Variable Allowlisting**: `filterProfileEnv()` strips server secrets (`GITHUB_TOKEN`, database paths, internal keys) and forwards only safe system runtime variables and provider API keys to child PTY processes.
- **Explicit Prompt Confirmation Gate**: `TaskService.executeTask()` requires `previewConfirmedAt` and `promptSnapshot` to be set via `confirmPrompt()` before launching an agent (`TASK_UNCONFIRMED`).
- **Secret Redaction**: `ConfigService.getPublicConfig()` strips `githubToken` (exposing only `hasGithubToken: boolean`), and `redactSensitiveData()` recursively scrubs tokens, passwords, cookies, authorization headers, API keys, and `Bearer` strings from structured logs.
- **Bounded Resources**: Enforces `maxConcurrentProcesses` (default `4`), `BoundedOutputBuffer` ring buffer capacity (`256 KB` per session with multibyte-safe UTF-8 tail slicing), `4096`-byte socket output/input chunk limits, `100` inputs/sec per-socket rate limiting, and `1 MB` HTTP JSON body limit.

### Known Limitations
- **Single-Node Local MVP**: Designed for single-user local execution on a trusted workstation; there is no multi-user authentication/RBAC layer in the MVP.
- **Windows `node-pty` Console Helper**: When running `node-pty` tests under headless runners on Windows, `conpty_console_list_agent.js` may print a non-fatal `AttachConsole failed` message to stderr during forced process termination; process cleanup remains covered by `taskkill /F /T /PID` fallback.
- **In-Memory Terminal History**: Terminal output history is held in memory inside `BoundedOutputBuffer` (with a 5-minute TTL after process exit) and is not persisted to SQLite; task metadata, prompt snapshots, and attempt exit statuses are persisted in SQLite.

