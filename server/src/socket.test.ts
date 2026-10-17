import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { io as ClientSocket, type Socket as ClientSocketType } from 'socket.io-client';
import { createServer, type CreatureServer } from './server.js';
import type {
  TerminalAttachedPayload,
  TerminalOutputPayload,
  TerminalExitPayload,
  OperationErrorPayload,
  StateSnapshotPayload
} from '@creature/shared';

describe('Socket.IO Terminal Sessions & Transport (P05.4)', () => {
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
      if (client.connected) {
        client.disconnect();
      }
    }
    activeClients = [];
    await server.stop();
  });

  beforeEach(() => {
    for (const client of activeClients) {
      if (client.connected) {
        client.disconnect();
      }
    }
    activeClients = [];
  });

  const createClient = (extraHeaders?: Record<string, string>): ClientSocketType => {
    const socket = ClientSocket(`http://127.0.0.1:${serverPort}`, {
      transports: ['websocket', 'polling'],
      autoConnect: false,
      reconnection: false,
      extraHeaders
    });
    activeClients.push(socket);
    return socket;
  };

  const connectClient = async (client: ClientSocketType): Promise<void> => {
    return new Promise((resolve, reject) => {
      client.on('connect', () => resolve());
      client.on('connect_error', (err) => reject(err));
      client.connect();
    });
  };

  it('allows connection from authorized browser origin and ping-pongs', async () => {
    const client = createClient({ Origin: 'http://localhost:5173' });
    await connectClient(client);
    expect(client.connected).toBe(true);

    const pong = await new Promise<{ pong: boolean }>((resolve) => {
      client.emit('ping', (res: { pong: boolean }) => resolve(res));
    });
    expect(pong.pong).toBe(true);
  });

  it('rejects connection from unauthorized browser origin', async () => {
    const client = createClient({ Origin: 'http://unauthorized-domain.com' });
    const errPromise = new Promise<Error>((resolve) => {
      client.on('connect_error', (err) => resolve(err));
    });
    client.connect();
    const err = await errPromise;
    expect(err).toBeDefined();
    expect(client.connected).toBe(false);
  });

  it('handles repeated attach and multiple viewers without spawning multiple processes', async () => {
    // 1. Create an agent
    const agent = await server.agentService.createAgent({
      name: 'MultiViewerAgent',
      speciesId: 'fox',
      appearanceId: 'default',
      profileId: 'mock'
    });

    // 2. Start agent process
    await server.agentService.startAgent(agent.id, {
      mockScenario: 'controlled_output',
      mockOptions: { outputChunks: ['[MOCK] Agent online\n'] }
    });

    const client1 = createClient();
    const client2 = createClient();
    await connectClient(client1);
    await connectClient(client2);

    // 3. Client 1 attaches
    const attached1Promise = new Promise<TerminalAttachedPayload>((resolve) => {
      client1.once('terminal:attached', (payload) => resolve(payload));
    });
    client1.emit('terminal:attach', { agentId: agent.id });
    const attached1 = await attached1Promise;

    expect(attached1.agentId).toBe(agent.id);
    expect(attached1.status).toBe('active');
    expect(attached1.history.length).toBeGreaterThanOrEqual(1);

    // 4. Client 2 attaches to the same running agent
    const attached2Promise = new Promise<TerminalAttachedPayload>((resolve) => {
      client2.once('terminal:attached', (payload) => resolve(payload));
    });
    client2.emit('terminal:attach', { agentId: agent.id });
    const attached2 = await attached2Promise;

    // Both share the exact same session ID
    expect(attached2.sessionId).toBe(attached1.sessionId);
    // Concurrency limit/active count remains 1!
    expect(server.processManager.getActiveCount()).toBe(1);

    // 5. Client 1 repeats attach to the same agent (idempotent attach)
    const repeatedPromise = new Promise<TerminalAttachedPayload>((resolve) => {
      client1.once('terminal:attached', (payload) => resolve(payload));
    });
    client1.emit('terminal:attach', { agentId: agent.id });
    const repeated = await repeatedPromise;
    expect(repeated.sessionId).toBe(attached1.sessionId);
    expect(server.processManager.getActiveCount()).toBe(1);

    await server.agentService.stopAgent(agent.id);
  });

  it('supports disconnect, fresh snapshot request, and explicit reattach on reconnect', async () => {
    // 1. Create and start agent
    const agent = await server.agentService.createAgent({
      name: 'ReconnectAgent',
      speciesId: 'cat',
      appearanceId: 'default',
      profileId: 'mock'
    });
    await server.agentService.startAgent(agent.id, {
      mockScenario: 'controlled_output',
      mockOptions: { outputChunks: ['Line 1\n', 'Line 2\n'] }
    });

    // 2. Client attaches and receives output
    let client = createClient();
    await connectClient(client);

    const attachedPromise = new Promise<TerminalAttachedPayload>((resolve) => {
      client.once('terminal:attached', (p) => resolve(p));
    });
    client.emit('terminal:attach', { agentId: agent.id });
    const attached = await attachedPromise;
    expect(attached.sessionId).toBeDefined();

    // 3. Client disconnects (simulating network drop)
    client.disconnect();

    // 4. Reconnect with a new client connection
    client = createClient();
    await connectClient(client);

    // Client requests fresh snapshot
    const snapshotPromise = new Promise<StateSnapshotPayload>((resolve) => {
      client.once('state:snapshot', (s) => resolve(s));
    });
    client.emit('state:snapshot');
    const snapshot = await snapshotPromise;
    expect(snapshot.agents.some((a) => a.id === agent.id)).toBe(true);
    expect(snapshot.runtimeStates[agent.id]?.processStatus).toBe('running');

    // Client explicitly reattaches
    const reattachPromise = new Promise<TerminalAttachedPayload>((resolve) => {
      client.once('terminal:attached', (p) => resolve(p));
    });
    client.emit('terminal:attach', { agentId: agent.id });
    const reattached = await reattachPromise;

    // Session ID is preserved across reconnect!
    expect(reattached.sessionId).toBe(attached.sessionId);
    expect(reattached.history.join('')).toContain('Line 1\n');

    await server.agentService.stopAgent(agent.id);
  });

  it('rejects unauthorized input if client never attached to the session', async () => {
    const agent = await server.agentService.createAgent({
      name: 'AuthAgent',
      speciesId: 'owl',
      appearanceId: 'default',
      profileId: 'mock'
    });
    await server.agentService.startAgent(agent.id);

    const client = createClient();
    await connectClient(client);

    // Client sends input to a session it is NOT attached to
    const errorPromise = new Promise<OperationErrorPayload>((resolve) => {
      client.once('operation:error', (err) => resolve(err));
    });

    client.emit('terminal:input', {
      sessionId: 'unauthorized-session-id',
      data: 'malicious input\n'
    });

    const error = await errorPromise;
    expect(error.code).toBe('UNAUTHORIZED_VIEWER');
    expect(error.context).toBe('terminal:input');

    await server.agentService.stopAgent(agent.id);
  });

  it('notifies attached clients on process exit and rejects input to exited session', async () => {
    const agent = await server.agentService.createAgent({
      name: 'ExitAgent',
      speciesId: 'fox',
      appearanceId: 'default',
      profileId: 'mock'
    });
    await server.agentService.startAgent(agent.id);

    const client = createClient();
    await connectClient(client);

    const attachedPromise = new Promise<TerminalAttachedPayload>((resolve) => {
      client.once('terminal:attached', (p) => resolve(p));
    });
    client.emit('terminal:attach', { agentId: agent.id });
    const attached = await attachedPromise;

    // Prepare to receive terminal:exit
    const exitPromise = new Promise<TerminalExitPayload>((resolve) => {
      client.once('terminal:exit', (exitPayload) => resolve(exitPayload));
    });

    // Stop the agent
    await server.agentService.stopAgent(agent.id);

    const exitEvent = await exitPromise;
    expect(exitEvent.sessionId).toBe(attached.sessionId);
    expect(exitEvent.agentId).toBe(agent.id);

    // Attempting input to now-exited session should yield an error
    const inputErrorPromise = new Promise<OperationErrorPayload>((resolve) => {
      client.once('operation:error', (err) => resolve(err));
    });
    client.emit('terminal:input', {
      sessionId: attached.sessionId,
      data: 'echo after exit\n'
    });
    const inputErr = await inputErrorPromise;
    expect(inputErr.code).toBe('SESSION_CLOSED');
  });

  it('chunks large output payloads and preserves order and sequence numbers', async () => {
    const agent = await server.agentService.createAgent({
      name: 'LargeOutputAgent',
      speciesId: 'cat',
      appearanceId: 'default',
      profileId: 'mock'
    });

    const client = createClient();
    await connectClient(client);

    await server.agentService.startAgent(agent.id);

    const attachedPromise = new Promise<TerminalAttachedPayload>((resolve) => {
      client.once('terminal:attached', (p) => resolve(p));
    });
    client.emit('terminal:attach', { agentId: agent.id });
    const attached = await attachedPromise;

    // Generate large output chunk (> 10KB)
    const largeChunk = 'A'.repeat(10000);
    const outputChunksReceived: TerminalOutputPayload[] = [];

    const receivedPromise = new Promise<void>((resolve) => {
      client.on('terminal:output', (payload: TerminalOutputPayload) => {
        outputChunksReceived.push(payload);
        const totalLen = outputChunksReceived.reduce((sum, c) => sum + c.data.length, 0);
        if (totalLen >= 10000) {
          resolve();
        }
      });
    });

    // Process emits large chunk
    server.events.emit({
      type: 'process:output',
      agentId: agent.id,
      timestamp: new Date().toISOString(),
      payload: { data: largeChunk }
    });

    await receivedPromise;

    // Verify chunking: chunks should have been split into <= 4096 bytes
    expect(outputChunksReceived.length).toBeGreaterThan(1);
    for (const chunk of outputChunksReceived) {
      expect(Buffer.byteLength(chunk.data, 'utf-8')).toBeLessThanOrEqual(4096);
      expect(chunk.sessionId).toBe(attached.sessionId);
    }

    // Verify entire payload reassembled matches original
    const reassembled = outputChunksReceived.map((c) => c.data).join('');
    expect(reassembled).toBe(largeChunk);

    await server.agentService.stopAgent(agent.id);
  });

  it('cleans up viewer listeners on disconnect without leaking attached sessions', async () => {
    const agent = await server.agentService.createAgent({
      name: 'CleanupAgent',
      speciesId: 'fox',
      appearanceId: 'default',
      profileId: 'mock'
    });
    await server.agentService.startAgent(agent.id);

    const client = createClient();
    await connectClient(client);

    const attachedPromise = new Promise<TerminalAttachedPayload>((resolve) => {
      client.once('terminal:attached', (p) => resolve(p));
    });
    client.emit('terminal:attach', { agentId: agent.id });
    const attached = await attachedPromise;

    const session = server.sessionManager.getSessionById(attached.sessionId);
    expect(session?.attachedViewers.size).toBe(1);

    // Disconnect client
    client.disconnect();

    // Give small grace time for disconnect event to fire on server
    await new Promise((r) => setTimeout(r, 50));

    // Viewer should be detached from session!
    expect(session?.attachedViewers.size).toBe(0);

    await server.agentService.stopAgent(agent.id);
  });

  it('rate limits excessive terminal input flooding', async () => {
    const agent = await server.agentService.createAgent({
      name: 'RateLimitAgent',
      speciesId: 'owl',
      appearanceId: 'default',
      profileId: 'mock'
    });
    await server.agentService.startAgent(agent.id);

    const client = createClient();
    await connectClient(client);

    const attachedPromise = new Promise<TerminalAttachedPayload>((resolve) => {
      client.once('terminal:attached', (p) => resolve(p));
    });
    client.emit('terminal:attach', { agentId: agent.id });
    const attached = await attachedPromise;

    const rateLimitErrorPromise = new Promise<OperationErrorPayload>((resolve) => {
      client.on('operation:error', (err) => {
        if (err.code === 'RATE_LIMIT_EXCEEDED') {
          resolve(err);
        }
      });
    });

    // Rapidly send > 100 inputs to exceed rate limit
    for (let i = 0; i < 110; i++) {
      client.emit('terminal:input', {
        sessionId: attached.sessionId,
        data: `k\n`
      });
    }

    const rateLimitErr = await rateLimitErrorPromise;
    expect(rateLimitErr.code).toBe('RATE_LIMIT_EXCEEDED');

    await server.agentService.stopAgent(agent.id);
  });
});
