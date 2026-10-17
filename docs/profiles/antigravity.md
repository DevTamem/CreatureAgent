# Real CLI Profile Specification: Antigravity CLI (`agy`)

## Overview
- **Profile ID:** `antigravity` (alias: `gemini-cli`)
- **CLI Executable Name:** `agy.exe` (Windows) / `agy` (macOS / Linux)
- **Verified Version:** `1.4.0`
- **Vendor:** Google DeepMind / Google Antigravity Team
- **Transport / Emulation:** PTY (via `node-pty`, ConPTY on Windows)

## Prerequisites & Authentication
- **Installation:**
  - Windows: Installed in `%LOCALAPPDATA%\agy\bin\agy.exe` or available globally on PATH.
  - Linux / macOS: Installed in `~/.local/bin/agy` or `/usr/local/bin/agy`.
- **Authentication:**
  - Authenticated via Google Account or environment credentials (`ANTIGRAVITY_API_KEY`, `GEMINI_API_KEY`, `GOOGLE_API_KEY`).
  - Standard user configuration files are stored in `~/.gemini/antigravity` and `%LOCALAPPDATA%\agy`.

## Launch Arguments & Profile Construction
Arguments are constructed strictly as an immutable array of discrete strings without shell string interpolation:
- Working directory / workspace: `--add-dir <workspacePath>` and spawned with `cwd: <workspacePath>`.
- Mode: `--mode auto` (or `plan`, `accept-edits`).
- Interactive continuation: `--prompt-interactive <initialPrompt>` (when an initial prompt is assigned).
- Model selection: `--model <modelId>` (optional override).
- Reasoning effort: `--effort <low|medium|high|xhigh|max>` (optional).

## Interactive Behavior & Permissions
- **TTY Interface:** Full interactive pseudo-terminal interface with VT100 / ANSI escape sequences, color support, and interactive text-based prompts.
- **Permission Controls:**
  - By default, `agy` interactively prompts the user in the terminal for file edits, shell commands, and tool calls.
  - The `--dangerously-skip-permissions` flag bypasses prompts, but is **never** auto-granted without explicit user action or sandbox configuration.
- **Prompt Delivery:** Delivered initially via `--prompt-interactive` or typed directly into the running PTY stdin session.
- **Completion Signals:**
  - Exit code `0`: Clean exit or graceful shutdown.
  - Non-zero exit code: Runtime failure, unhandled exception, or crash.
  - Signal (e.g. `SIGINT` / Ctrl+C / `\x03`): User cancellation.

## Windows ConPTY Considerations
- `node-pty` leverages Windows Pseudo Console (ConPTY) APIs (`useConpty: true`).
- Input cancellation: Sending `\x03` (ASCII 3 / Ctrl+C) into stdin interrupts active agent turns.
- Terminal dimensions: ConPTY manages word wrapping based on dynamically assigned `cols` and `rows`; window resize events must be propagated via `handle.resize(cols, rows)`.
- Process tree cleanup: Child tool processes spawned by `agy` are safely managed through process group / tree termination during forced stop.

## Allowlisted Environment Variables
Only safe, necessary environment variables are forwarded to the child process:
- System runtime: `PATH`, `PATHEXT`, `SYSTEMROOT`, `APPDATA`, `LOCALAPPDATA`, `USERPROFILE`, `HOME`, `HOMEPATH`, `HOMEDRIVE`, `TEMP`, `TMP`, `SHELL`, `TERM`, `COLORTERM`, `LANG`, `LC_ALL`, `NODE_ENV`.
- Auth credentials: `GEMINI_API_KEY`, `GOOGLE_API_KEY`, `ANTIGRAVITY_API_KEY`.
All other environment variables (such as server tokens, database connection paths, and internal secrets) are explicitly stripped.

