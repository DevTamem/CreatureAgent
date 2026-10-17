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
-   `AgentVisualState`: derived visual state (`working` | `idle` | `waiting` | `completed` | `error`) mapped truthfully from backend `AgentRuntimeState` and task state; displayed via creature posture/animations, name tags, and speech bubbles without fake simulation.
-   `InteractableTarget`: stable target ID, type (`desk` | `creature` | `computer` | `task_board`), world anchor coordinates, interaction radius, contextual prompt (`E — Inspect Computer`, `E — Talk to Agent`).
-   `OverlayState`: modal/overlay mode (`none` | `terminal` | `task_board` | `task_form` | `hire_agent` | `settings`), target agent/desk ID, game input lock flag, pointer lock release state, Escape-to-close handler.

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
terminal output as sensitive and potentially adversarial. Real terminal
output from PTY sessions must be streamed faithfully without synthetic
placeholders once integrated.

### UI & 3D world rules

Maintain consistent cartoon/low-poly game aesthetic across the 2D dashboard,
in-world 3D scene, HUD elements, floating badges, and interaction overlays.
First-person controls (WASD, mouse look, pointer lock, eye-level camera,
collision capsule) must cleanly yield focus when overlays (terminal, task board,
dialogs) open, and restore controls upon Escape or overlay close. Mock data is
permitted strictly during early isolated UI component tests and must remain
clearly separated from authoritative backend integration.

### Tests

-   **Unit:** schemas, transitions, path validation, prompt generation,
    buffers, migrations, profile args, visual state mapping.
-   **Integration:** temporary SQLite + mock adapter for API,
    persistence, lifecycle, terminal, tasks, and state synchronization.
-   **Real CLI:** opt-in only; requires CLI/auth and may use paid quota.
    Use harmless tasks in disposable repo; never make normal tests
    depend on external AI access.
-   **UI & 3D:** loading/error/empty, forms, start/stop, attach/detach,
    reconnect, first playable 3D room milestone (collision boundaries,
    movement, camera height, pointer lock lifecycle, raycast proximity,
    E-key interaction trigger, and Escape dismissal).
-   **E2E:** manually verify actual player → first-person walk to desk →
    crosshair target → E prompt → real PTY terminal session → CLI execution →
    task update loop on target OS.

Keep root commands stable: `npm run lint`, `npm run typecheck`,
`npm test`, `npm run build`. A not-yet-applicable check must be
explicit, not silently pass.
