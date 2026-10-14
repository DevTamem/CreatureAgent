# Cross-Cutting Contracts and Testing Rules

> Consult only when a phase needs additional shared-contract or test detail.

## Contract and testing rules

### Core records

-   `AgentConfig`: stable ID, name, species/appearance IDs, desk,
    approved profile, workspace, optional repository,
    timestamps/version.
-   `AgentRuntimeState`: agent ID, process status, current task/session,
    timestamps, exit/termination details, known waiting reason, safe
    error.
-   `Task`: stable ID, source, title/description, optional
    repository/issue URL/ID, assigned agent, prompt snapshot,
    state/timestamps, attempts, result/error.
-   `DeskConfig`: stable ID, position/rotation, optional agent ID,
    visual IDs, documented coordinate convention.
-   `AppConfig`: schema version, repository metadata without secrets,
    workspace roots, desk layout, process limit, approved profile
    settings, UI preferences.

### API rules

Use `{ code, message, requestId }` errors; validate
IDs/query/body/paths; use proper HTTP status codes; return authoritative
state after mutations; avoid implementing the same mutation through REST
and sockets; add idempotency protection where duplicate starts could
duplicate work.

### Socket rules

Validate every event. Bound and order output chunks. Attach does not
spawn; detach does not stop. Reconnect fetches snapshot and explicitly
reattaches. Clean listeners on detach/disconnect/exit/shutdown. Treat
terminal output as sensitive and potentially adversarial.

### Tests

-   **Unit:** schemas, transitions, path validation, prompt generation,
    buffers, migrations, profile args.
-   **Integration:** temporary SQLite + mock adapter for API,
    persistence, lifecycle, terminal, tasks.
-   **Real CLI:** opt-in only; requires CLI/auth and may use paid quota.
    Use harmless tasks in disposable repo; never make normal tests
    depend on external AI access.
-   **UI:** loading/error/empty, forms, start/stop, attach/detach,
    reconnect.
-   **E2E:** manually verify actual player → desk → PTY → CLI loop on
    target OS.

Keep root commands stable: `npm run lint`, `npm run typecheck`,
`npm test`, `npm run build`. A not-yet-applicable check must be
explicit, not silently pass.
