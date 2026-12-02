// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import {
  SocketConnectionManager,
  type SocketLike
} from './socketManager.js';
import { getTerminalStreamStore, TerminalStreamStore } from './terminalStreamStore.js';

function createMockSocket(): {
  socket: SocketLike;
  emitServer: (event: string, payload: unknown) => void;
  clientEmits: Array<{ event: string; args: unknown[] }>;
} {
  const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
  const clientEmits: Array<{ event: string; args: unknown[] }> = [];

  const socket: SocketLike = {
    id: 'mock-socket-1',
    connected: true,
    on(event, listener) {
      let set = listeners.get(event);
      if (!set) {
        set = new Set();
        listeners.set(event, set);
      }
      set.add(listener);
      return this;
    },
    off(event, listener) {
      if (listener) {
        listeners.get(event)?.delete(listener);
      } else {
        listeners.delete(event);
      }
      return this;
    },
    emit(event, ...args) {
      clientEmits.push({ event, args });
      return this;
    },
    connect() {
      return this;
    },
    disconnect() {
      return this;
    }
  };

  return {
    socket,
    emitServer(event, payload) {
      for (const fn of listeners.get(event) ?? []) {
        fn(payload);
      }
    },
    clientEmits
  };
}

describe('TerminalStreamStore', () => {
  it('reference-counts acquire/release and only detaches when last subscriber leaves', () => {
    const mock = createMockSocket();
    const manager = new SocketConnectionManager({
      autoConnect: false,
      socketFactory: () => mock.socket
    });
    manager.connect();

    const store = new TerminalStreamStore(manager);
    const releaseA = store.acquire('agent-1');
    const releaseB = store.acquire('agent-1');

    expect(store.hasSubscribers('agent-1')).toBe(true);
    const attachCalls = mock.clientEmits.filter((e) => e.event === 'terminal:attach');
    expect(attachCalls).toHaveLength(1);

    mock.emitServer('terminal:attached', {
      sessionId: 'sess-1',
      agentId: 'agent-1',
      history: ['hello '],
      cols: 80,
      rows: 24,
      status: 'active',
      seq: 1,
      timestamp: new Date().toISOString()
    });

    releaseA();
    expect(store.hasSubscribers('agent-1')).toBe(true);
    expect(mock.clientEmits.filter((e) => e.event === 'terminal:detach')).toHaveLength(0);

    releaseB();
    expect(store.hasSubscribers('agent-1')).toBe(false);
    expect(mock.clientEmits.filter((e) => e.event === 'terminal:detach')).toHaveLength(1);
    store.dispose();
  });

  it('deduplicates terminal:output by seq and writes into xterm buffer', async () => {
    const mock = createMockSocket();
    const manager = new SocketConnectionManager({
      autoConnect: false,
      socketFactory: () => mock.socket
    });
    manager.connect();

    const store = getTerminalStreamStore(manager);
    const release = store.acquire('agent-2');

    mock.emitServer('terminal:attached', {
      sessionId: 'sess-2',
      agentId: 'agent-2',
      history: ['boot>'],
      cols: 80,
      rows: 24,
      status: 'active',
      seq: 5,
      timestamp: new Date().toISOString()
    });

    // Stale seq <= 5 should be ignored
    mock.emitServer('terminal:output', {
      sessionId: 'sess-2',
      agentId: 'agent-2',
      data: 'STALE',
      seq: 5,
      timestamp: new Date().toISOString()
    });

    mock.emitServer('terminal:output', {
      sessionId: 'sess-2',
      agentId: 'agent-2',
      data: 'ready',
      seq: 6,
      timestamp: new Date().toISOString()
    });

    const entry = store.getEntry('agent-2');
    expect(entry).toBeDefined();

    // Wait one microtask/frame for xterm async write parsing
    await new Promise((r) => setTimeout(r, 20));
    const line0 = entry!.xterm.buffer.active.getLine(0)?.translateToString(true);
    expect(line0).toContain('boot>ready');
    expect(line0).not.toContain('STALE');

    release();
  });

  it('marks entry exited on terminal:exit and avoids detaching on release', () => {
    const mock = createMockSocket();
    const manager = new SocketConnectionManager({
      autoConnect: false,
      socketFactory: () => mock.socket
    });
    manager.connect();

    const store = new TerminalStreamStore(manager);
    const release = store.acquire('agent-3');

    mock.emitServer('terminal:attached', {
      sessionId: 'sess-3',
      agentId: 'agent-3',
      history: [],
      cols: 80,
      rows: 24,
      status: 'active',
      seq: 0,
      timestamp: new Date().toISOString()
    });

    const exitSpy = vi.fn();
    manager.onTerminalExit(exitSpy);
    mock.emitServer('terminal:exit', {
      sessionId: 'sess-3',
      agentId: 'agent-3',
      exitCode: 0,
      timestamp: new Date().toISOString()
    });

    expect(exitSpy).toHaveBeenCalledTimes(1);
    expect(store.getEntry('agent-3')?.exited).toBe(true);

    release();
    expect(mock.clientEmits.filter((e) => e.event === 'terminal:detach')).toHaveLength(0);
  });
});
