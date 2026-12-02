import { Terminal } from '@xterm/xterm';
import type { SocketConnectionManager } from './socketManager.js';

export interface TerminalStreamEntry {
  readonly agentId: string;
  sessionId: string | null;
  lastSeq: number;
  refCount: number;
  exited: boolean;
  exitCode: number | null;
  readonly xterm: Terminal;
  dirty: boolean;
  markClean: () => void;
}

const DEFAULT_COLS = 80;
const DEFAULT_ROWS = 24;

export class TerminalStreamStore {
  private readonly entries = new Map<string, TerminalStreamEntry>();
  private readonly socketManager: SocketConnectionManager;
  private unsubscribes: Array<() => void> = [];
  private listenersBound = false;

  constructor(socketManager: SocketConnectionManager) {
    this.socketManager = socketManager;
  }

  private ensureListeners(): void {
    if (this.listenersBound) return;
    this.listenersBound = true;

    const unAttached = this.socketManager.onTerminalAttached((payload) => {
      const entry = this.entries.get(payload.agentId);
      if (!entry) return;

      entry.sessionId = payload.sessionId;
      entry.exited = payload.status === 'exited';
      if (payload.cols > 0 && payload.rows > 0) {
        if (entry.xterm.cols !== payload.cols || entry.xterm.rows !== payload.rows) {
          entry.xterm.resize(payload.cols, payload.rows);
        }
      }
      entry.xterm.reset();
      if (Array.isArray(payload.history)) {
        for (const chunk of payload.history) {
          if (chunk) entry.xterm.write(chunk);
        }
      }
      entry.lastSeq = payload.seq;
      entry.dirty = true;
    });

    const unOutput = this.socketManager.onTerminalOutput((payload) => {
      let entry = this.entries.get(payload.agentId);
      if (!entry) {
        for (const candidate of this.entries.values()) {
          if (candidate.sessionId === payload.sessionId) {
            entry = candidate;
            break;
          }
        }
      }
      if (!entry) return;
      if (payload.seq <= entry.lastSeq) return;

      entry.lastSeq = payload.seq;
      entry.xterm.write(payload.data);
      entry.dirty = true;
    });

    const unExit = this.socketManager.onTerminalExit((payload) => {
      const entry = this.entries.get(payload.agentId);
      if (!entry) return;

      entry.exited = true;
      entry.exitCode = payload.exitCode;
      entry.xterm.write(
        `\r\n\x1b[90m[Process exited with code ${payload.exitCode}${
          payload.signal ? ` (${payload.signal})` : ''
        }]\x1b[0m\r\n`
      );
      entry.dirty = true;
    });

    const unReconnect = this.socketManager.onReconnect(() => {
      for (const entry of this.entries.values()) {
        if (entry.refCount > 0) {
          this.socketManager.attachTerminal(
            entry.agentId,
            entry.xterm.cols,
            entry.xterm.rows
          );
        }
      }
    });

    this.unsubscribes = [unAttached, unOutput, unExit, unReconnect];
  }

  private teardownListenersIfIdle(): void {
    if (this.entries.size > 0 || !this.listenersBound) return;
    for (const unsub of this.unsubscribes) {
      unsub();
    }
    this.unsubscribes = [];
    this.listenersBound = false;
  }

  public acquire(
    agentId: string,
    cols = DEFAULT_COLS,
    rows = DEFAULT_ROWS
  ): () => void {
    this.ensureListeners();

    let entry = this.entries.get(agentId);
    if (!entry) {
      const xterm = new Terminal({
        cols,
        rows,
        scrollback: 1000,
        convertEol: false,
        allowProposedApi: true
      });
      const created: TerminalStreamEntry = {
        agentId,
        sessionId: null,
        lastSeq: -1,
        refCount: 0,
        exited: false,
        exitCode: null,
        xterm,
        dirty: true,
        markClean: () => {
          created.dirty = false;
        }
      };
      xterm.onWriteParsed(() => {
        created.dirty = true;
      });
      this.entries.set(agentId, created);
      entry = created;
    }

    entry.refCount += 1;
    if (entry.refCount === 1) {
      this.socketManager.attachTerminal(agentId, entry.xterm.cols, entry.xterm.rows);
    }

    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.release(agentId);
    };
  }

  public release(agentId: string): void {
    const entry = this.entries.get(agentId);
    if (!entry) return;

    entry.refCount = Math.max(0, entry.refCount - 1);
    if (entry.refCount === 0) {
      if (entry.sessionId && !entry.exited) {
        this.socketManager.detachTerminal(entry.sessionId, entry.agentId);
      }
      entry.xterm.dispose();
      this.entries.delete(agentId);
      this.teardownListenersIfIdle();
    }
  }

  public getEntry(agentId: string): TerminalStreamEntry | undefined {
    return this.entries.get(agentId);
  }

  public hasSubscribers(agentId: string): boolean {
    const entry = this.entries.get(agentId);
    return Boolean(entry && entry.refCount > 0);
  }

  public resize(agentId: string, cols: number, rows: number): void {
    const entry = this.entries.get(agentId);
    if (!entry) return;
    const safeCols = Math.max(10, Math.min(500, Math.round(cols)));
    const safeRows = Math.max(2, Math.min(200, Math.round(rows)));
    entry.xterm.resize(safeCols, safeRows);
    entry.dirty = true;
    if (entry.sessionId) {
      this.socketManager.resizeTerminal(entry.sessionId, safeCols, safeRows);
    }
  }

  public dispose(): void {
    for (const agentId of Array.from(this.entries.keys())) {
      const entry = this.entries.get(agentId);
      if (entry) {
        if (entry.sessionId && !entry.exited) {
          this.socketManager.detachTerminal(entry.sessionId, entry.agentId);
        }
        entry.xterm.dispose();
      }
    }
    this.entries.clear();
    this.teardownListenersIfIdle();
  }
}

const storeBySocketManager = new WeakMap<SocketConnectionManager, TerminalStreamStore>();

export function getTerminalStreamStore(
  socketManager: SocketConnectionManager
): TerminalStreamStore {
  let store = storeBySocketManager.get(socketManager);
  if (!store) {
    store = new TerminalStreamStore(socketManager);
    storeBySocketManager.set(socketManager, store);
  }
  return store;
}
