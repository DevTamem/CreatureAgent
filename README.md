# AI Creature Office — Resumable Implementation Plan

Start each session with `PLAN.md` and `IMPLEMENTATION_STATUS.md`, then read only the first incomplete phase file.

- `PLAN.md`: concise master plan, architecture, order, security rules and session prompt.
- `IMPLEMENTATION_STATUS.md`: checkpoint updated after each session.
- `phases/`: detailed phase-specific steps and acceptance criteria.
- `CONTRACTS_AND_TESTING.md`: cross-cutting contract and test guidance; consult only when relevant.
- `docs/backend.md`: backend operations guide (startup/shutdown, mock mode, real CLI setup, REST/Socket.IO protocols, SQLite backup, security boundaries).

**Token-saving note:** Do not automatically load every phase file into context. Keep future phase details unloaded until needed.

## Developer Setup

### Prerequisites
- Node.js LTS (`>= 20.0.0`)
- npm (`>= 10.0.0`)

### Workspace Structure
- `shared`: common Zod schemas, data contracts, and TypeScript types.
- `server`: Node.js, Express, Socket.IO backend service.
- `client`: React, Vite, 3D/2D office interface.

### Getting Started
1. Install dependencies:
   ```bash
   npm install
   ```

2. Configure environment:
   ```bash
   cp .env.example .env
   ```

3. Run verification scripts from repo root:
   - Run tests: `npm test`
   - Run linter: `npm run lint`
   - Run typecheck: `npm run typecheck`
   - Build packages: `npm run build`
