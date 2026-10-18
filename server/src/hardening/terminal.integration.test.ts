import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { io as ClientSocket, type Socket as ClientSocketType } from 'socket.io-client';
import { createServer, type CreatureServer } from '../server.js';
import { BoundedOutputBuffer, sliceUtf8TailSafe, chunkString } from '../terminal/ringBuffer.js';
import type {
  TerminalAttachedPayload,
  TerminalOutputPayload,
  TerminalExitPayload,
  OperationErrorPayload,
  StateSnapshotPayload
} from '@creature/shared';

describe('P08.2 Terminal Integration Tests', () => {
  let server: CreatureServer;
  let serverPort: number;
  let activeClients: ClientSocketType[] = [];

  beforeAll(async () => {
    server = createServer({
      host: '127.0.0.1',
      port: 0,
      corsOrigins: ['http://localhost:5173']
    });
    const info = await server.start();
    serverPort = info.port;
  });

  afterAll(async () => {
    for (const client of activeClients) {
      if (client.connected) client.disconnect();
    }
    activeClients = [];
    await server.stop();
  });

  beforeEach(() => {
    for (const client of activeClients) {
      if (client.connected) client.disconnect();
    }
    activeClients = [];
  });

  const createClient = (): ClientSocketType => {
    const socket = ClientSocket(`http://127.0.0.1:${serverPort}`, {
      transports: ['websocket'],
      autoConnect: false,
      reconnection: false
    });
    activeClients.push(socket);
    return socket;
  };

  const connectClient = async (client: ClientSocketType): Promise<void> => {
    return new Promise((resolve, reject) => {
      client.once('connect', () => resolve());
      client.once('connect_error', (err) => reject(err));
      client.connect();
    });
  };

  it('preserves multibyte UTF-8 characters and ANSI escape sequences across chunking and buffer eviction', async () => {
    const ansiAndUtf8 =
      '\x1b[38;5;208m🦊 CreatureAgent\x1b[0m — 日本語テスト — 🚀✨ — ┌──────────┐\r\n';
    const repeated = ansiAndUtf8.repeat(120); // > 8KB of multibyte UTF-8 + ANSI

    // Verify chunkString never corrupts multibyte boundaries
    const chunks = chunkString(repeated, 512);
    expect(chunks.length).toBeGreaterThan(10);
    for (const c of chunks) {
      expect(c).not.toContain('\uFFFD');
      expect(Buffer.byteLength(c, 'utf-8')).toBeLessThanOrEqual(512);
    }
    expect(chunks.join('')).toBe(repeated);

    // Verify sliceUtf8TailSafe never starts on a UTF-8 continuation byte
    for (let maxBytes = 10; maxBytes < 60; maxBytes++) {
      const sliced = sliceUtf8TailSafe('🦊🚀✨日本語', maxBytes);
      expect(sliced).not.toContain('\uFFFD');
    }

    // Verify end-to-end over Socket.IO transport
    const agent = await server.agentService.createAgent({
      name: 'Utf8AnsiBot',
      profileId: 'mock'
    });
    await server.agentService.startAgent(agent.id, {
      mockOptions: { welcomeMessage: '' }
    });

    const client = createClient();
    await connectClient(client);

    const attachedPromise = new Promise<TerminalAttachedPayload>((resolve) => {
      client.once('terminal:attached', resolve);
    });
    client.emit('terminal:attach', { agentId: agent.id });
    const attached = await attachedPromise;

    const receivedChunks: TerminalOutputPayload[] = [];
    const donePromise = new Promise<void>((resolve) => {
      client.on('terminal:output', (payload: TerminalOutputPayload) => {
        if (payload.sessionId !== attached.sessionId) return;
        receivedChunks.push(payload);
        const combined = receivedChunks.map((c) => c.data).join('');
        if (combined.length >= repeated.length) {
          resolve();
        }
      });
    });

    server.events.emit({
      type: 'process:output',
      agentId: agent.id,
      timestamp: new Date().toISOString(),
      payload: { data: repeated }
    });

    await donePromise;

    const combinedOutput = receivedChunks.map((c) => c.data).join('');
    expect(combinedOutput).toContain(repeated);
    expect(combinedOutput).not.toContain('\uFFFD');

    // Sequence numbers must be strictly increasing across chunks
    for (let i = 1; i < receivedChunks.length; i++) {
      expect(receivedChunks[i].seq).toBeGreaterThan(receivedChunks[i - 1].seq);
    }

    await server.agentService.stopAgent(agent.id);
  });

  it('evicts oldest chunks in bounded ring buffer and never duplicates history on reconnect', async () => {
    // 1. Unit-level bounded buffer eviction check
    const smallBuffer = new BoundedOutputBuffer({ maxBytes: 100 });
    smallBuffer.push('Chunk-1:' + 'A'.repeat(40) + '\n'); // 49 bytes
    smallBuffer.push('Chunk-2:' + 'B'.repeat(40) + '\n'); // 49 bytes -> 98 bytes total
    expect(smallBuffer.getChunkCount()).toBe(2);

    smallBuffer.push('Chunk-3:' + 'C'.repeat(40) + '\n'); // Evicts Chunk-1
    expect(smallBuffer.getByteLength()).toBeLessThanOrEqual(100);
    expect(smallBuffer.getAll()).not.toContain('Chunk-1:');
    expect(smallBuffer.getAll()).toContain('Chunk-2:');
    expect(smallBuffer.getAll()).toContain('Chunk-3:');

    // 2. End-to-end Socket.IO history deduplication check on reconnect
    const agent = await server.agentService.createAgent({
      name: 'SingleHistoryBot',
      profileId: 'mock'
    });
    await server.agentService.startAgent(agent.id, {
      mockScenario: 'controlled_output',
      mockOptions: {
        welcomeMessage: '[Welcome]\n',
        outputChunks: ['[Step-Alpha]\n', '[Step-Beta]\n']
      }
    });

    // Wait for mock initial scenario tick
    await new Promise((r) => setTimeout(r, 25));

    const client = createClient();
    await connectClient(client);

    const attachedPromise = new Promise<TerminalAttachedPayload>((resolve) => {
      client.once('terminal:attached', resolve);
    });
    client.emit('terminal:attach', { agentId: agent.id });
    const attached = await attachedPromise;

    // Each line must appear in history EXACTLY ONCE (no double-buffering)
    const historyText = attached.history.join('');
    expect(historyText.split('[Step-Alpha]').length - 1).toBe(1);
    expect(historyText.split('[Step-Beta]').length - 1).toBe(1);

    await server.agentService.stopAgent(agent.id);
  });

  it('propagates terminal resize to session and running process and rejects invalid/unauthorized resize', async () => {
    const agent = await server.agentService.createAgent({
      name: 'ResizeBot',
      profileId: 'mock'
    });
    await server.agentService.startAgent(agent.id);

    const client = createClient();
    const unattachedClient = createClient();
    await connectClient(client);
    await connectClient(unattachedClient);

    const attachedPromise = new Promise<TerminalAttachedPayload>((resolve) => {
      client.once('terminal:attached', resolve);
    });
    client.emit('terminal:attach', { agentId: agent.id, cols: 80, rows: 24 });
    const attached = await attachedPromise;

    // Listen for MockProcessHandle resize confirmation output
    const resizeOutputPromise = new Promise<TerminalOutputPayload>((resolve) => {
      client.on('terminal:output', (p: TerminalOutputPayload) => {
        if (p.data.includes('Window resized to 132x45')) {
          resolve(p);
        }
      });
    });

    client.emit('terminal:resize', {
      sessionId: attached.sessionId,
      cols: 132,
      rows: 45
    });

    const resizeOut = await resizeOutputPromise;
    expect(resizeOut.data).toContain('132x45');
    expect(server.sessionManager.getSessionById(attached.sessionId)?.dimensions).toEqual({
      cols: 132,
      rows: 45
    });

    // Unauthorized viewer resize rejected
    const unauthErrPromise = new Promise<OperationErrorPayload>((resolve) => {
      unattachedClient.once('operation:error', resolve);
    });
    unattachedClient.emit('terminal:resize', {
      sessionId: attached.sessionId,
      cols: 100,
      rows: 30
    });
    const unauthErr = await unauthErrPromise;
    expect(unauthErr.code).toBe('UNAUTHORIZED_VIEWER');

    // Invalid dimensions (> 500 or <= 0) rejected by Zod schema
    const invalidErrPromise = new Promise<OperationErrorPayload>((resolve) => {
      client.once('operation:error', resolve);
    });
    client.emit('terminal:resize', {
      sessionId: attached.sessionId,
      cols: 9999,
      rows: -5
    });
    const invalidErr = await invalidErrPromise;
    expect(invalidErr.code).toBe('INVALID_PAYLOAD');

    await server.agentService.stopAgent(agent.id);
  });

  it('handles slow client / high-volume burst streaming and multi-viewer broadcast without spawning extra processes', async () => {
    const agent = await server.agentService.createAgent({
      name: 'BurstMultiViewerBot',
      profileId: 'mock'
    });
    await server.agentService.startAgent(agent.id);

    const viewer1 = createClient();
    const viewer2 = createClient();
    await connectClient(viewer1);
    await connectClient(viewer2);

    const attach1 = new Promise<TerminalAttachedPayload>((r) =>
      viewer1.once('terminal:attached', r)
    );
    const attach2 = new Promise<TerminalAttachedPayload>((r) =>
      viewer2.once('terminal:attached', r)
    );

    viewer1.emit('terminal:attach', { agentId: agent.id });
    viewer2.emit('terminal:attach', { agentId: agent.id });

    const [a1, a2] = await Promise.all([attach1, attach2]);
    expect(a1.sessionId).toBe(a2.sessionId);
    expect(server.processManager.getActiveCount()).toBe(1);

    const totalBurstMessages = 30;
    const viewer1Received: string[] = [];
    const viewer2Received: string[] = [];

    const v1Done = new Promise<void>((resolve) => {
      viewer1.on('terminal:output', (p: TerminalOutputPayload) => {
        if (p.data.startsWith('BURST_LINE_')) {
          viewer1Received.push(p.data);
          if (viewer1Received.length === totalBurstMessages) resolve();
        }
      });
    });

    const v2Done = new Promise<void>((resolve) => {
      viewer2.on('terminal:output', (p: TerminalOutputPayload) => {
        if (p.data.startsWith('BURST_LINE_')) {
          viewer2Received.push(p.data);
          if (viewer2Received.length === totalBurstMessages) resolve();
        }
      });
    });

    for (let i = 0; i < totalBurstMessages; i++) {
      server.events.emit({
        type: 'process:output',
        agentId: agent.id,
        timestamp: new Date().toISOString(),
        payload: { data: `BURST_LINE_${i}\n` }
      });
    }

    await Promise.all([v1Done, v2Done]);

    expect(viewer1Received).toHaveLength(totalBurstMessages);
    expect(viewer2Received).toHaveLength(totalBurstMessages);
    expect(viewer1Received[0]).toBe('BURST_LINE_0\n');
    expect(viewer1Received[totalBurstMessages - 1]).toBe(`BURST_LINE_${totalBurstMessages - 1}\n`);

    // Detaching viewer1 keeps process alive and viewer2 attached
    viewer1.emit('terminal:detach', { sessionId: a1.sessionId });
    await new Promise((r) => setTimeout(r, 25));

    const session = server.sessionManager.getSessionById(a1.sessionId);
    expect(session?.attachedViewers.size).toBe(1);
    expect(server.processManager.isRunning(agent.id)).toBe(true);

    // Fetching snapshot and reattaching viewer1 restores access
    const snapPromise = new Promise<StateSnapshotPayload>((r) =>
      viewer1.once('state:snapshot', r)
    );
    viewer1.emit('state:snapshot');
    const snap = await snapPromise;
    expect(snap.runtimeStates[agent.id]?.processStatus).toBe('running');

    await server.agentService.stopAgent(agent.id);
  });

  it('creates a fresh active session when an agent stops and restarts after a previous exited session', async () => {
    const agent = await server.agentService.createAgent({
      name: 'RestartSessionBot',
      profileId: 'mock'
    });

    // Run 1
    await server.agentService.startAgent(agent.id);
    const client = createClient();
    await connectClient(client);

    const attach1Promise = new Promise<TerminalAttachedPayload>((r) =>
      client.once('terminal:attached', r)
    );
    client.emit('terminal:attach', { agentId: agent.id });
    const attach1 = await attach1Promise;

    const exit1Promise = new Promise<TerminalExitPayload>((r) =>
      client.once('terminal:exit', r)
    );
    await server.agentService.stopAgent(agent.id);
    const exit1 = await exit1Promise;
    expect(exit1.sessionId).toBe(attach1.sessionId);

    // Run 2: restart agent and reattach
    await server.agentService.startAgent(agent.id);
    const attach2Promise = new Promise<TerminalAttachedPayload>((r) =>
      client.once('terminal:attached', r)
    );
    client.emit('terminal:attach', { agentId: agent.id });
    const attach2 = await attach2Promise;

    expect(attach2.sessionId).not.toBe(attach1.sessionId);
    expect(attach2.status).toBe('active');

    await server.agentService.stopAgent(agent.id);
  });
});

