import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { io as ClientSocket } from 'socket.io-client';
import { createServer } from './server.js';

describe('CreatureServer and Graceful Shutdown', () => {
  it('starts on loopback 127.0.0.1, serves health requests, and shuts down cleanly', async () => {
    const server = createServer({
      host: '127.0.0.1',
      port: 0 // allocate dynamic port
    });

    const cleanupOrder: string[] = [];
    server.registerCleanupHook('db-disconnect', async () => {
      cleanupOrder.push('db-disconnect');
    });
    server.registerCleanupHook('process-cleanup', async () => {
      cleanupOrder.push('process-cleanup');
    });

    const { host, port } = await server.start();
    expect(host).toBe('127.0.0.1');
    expect(port).toBeGreaterThan(0);

    // Verify HTTP is reachable
    const res = await request(server.app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');

    // Verify Socket.IO is reachable
    const client = ClientSocket(`http://127.0.0.1:${port}`, {
      transports: ['websocket'],
      autoConnect: false,
      reconnection: false
    });

    await new Promise<void>((resolve, reject) => {
      client.on('connect', () => resolve());
      client.on('connect_error', (err) => reject(err));
      client.connect();
    });

    expect(client.connected).toBe(true);

    // Perform graceful shutdown
    await server.stop();

    // Verify cleanup hooks executed in order
    expect(cleanupOrder).toEqual(['db-disconnect', 'process-cleanup']);

    // Verify socket connection got disconnected by server shutdown
    expect(client.connected).toBe(false);

    // Verify server.stop() is idempotent
    await expect(server.stop()).resolves.toBeUndefined();
  });

  it('registers and removes signal handlers without leaking listeners', () => {
    const server = createServer({ port: 0 });
    const initialSigintCount = process.listenerCount('SIGINT');
    const initialSigtermCount = process.listenerCount('SIGTERM');

    const removeSignalHandlers = server.setupSignalHandlers();

    expect(process.listenerCount('SIGINT')).toBe(initialSigintCount + 1);
    expect(process.listenerCount('SIGTERM')).toBe(initialSigtermCount + 1);

    removeSignalHandlers();

    expect(process.listenerCount('SIGINT')).toBe(initialSigintCount);
    expect(process.listenerCount('SIGTERM')).toBe(initialSigtermCount);
  });
});

