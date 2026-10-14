import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import { type AddressInfo } from 'node:net';
import { io as ClientSocket, type Socket as ClientSocketType } from 'socket.io-client';
import { createApp } from './app.js';
import { validateConfig } from './config.js';
import { setupSocketServer } from './socket.js';
import { Server as SocketIOServer } from 'socket.io';

describe('Socket.IO Foundation and Origin Restrictions', () => {
  let httpServer: http.Server;
  let ioServer: SocketIOServer;
  let serverPort: number;
  let activeClients: ClientSocketType[] = [];

  beforeAll(async () => {
    const config = validateConfig({
      host: '127.0.0.1',
      port: 0,
      corsOrigins: ['http://localhost:5173']
    });

    const app = createApp(config);
    httpServer = http.createServer(app);
    ioServer = setupSocketServer(httpServer, config);

    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => {
        const address = httpServer.address() as AddressInfo;
        serverPort = address.port;
        resolve();
      });
    });
  });

  afterAll(async () => {
    for (const client of activeClients) {
      if (client.connected) {
        client.disconnect();
      }
    }
    activeClients = [];

    await new Promise<void>((resolve) => {
      ioServer.close(() => resolve());
    });

    await new Promise<void>((resolve) => {
      httpServer.close(() => resolve());
    });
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

  it('allows connection from authorized browser origin', async () => {
    const client = createClient({
      Origin: 'http://localhost:5173'
    });

    await new Promise<void>((resolve, reject) => {
      client.on('connect', () => resolve());
      client.on('connect_error', (err) => reject(err));
      client.connect();
    });

    expect(client.connected).toBe(true);

    // Verify ping-pong acknowledgement
    const pongResponse = await new Promise<{ pong: boolean }>((resolve) => {
      client.emit('ping', (res: { pong: boolean }) => resolve(res));
    });

    expect(pongResponse.pong).toBe(true);

    // Verify clean client disconnect
    client.disconnect();
    expect(client.connected).toBe(false);
  });

  it('rejects connection from unauthorized browser origin', async () => {
    const client = createClient({
      Origin: 'http://unauthorized-domain.com'
    });

    const errorPromise = new Promise<Error>((resolve) => {
      client.on('connect_error', (err) => resolve(err));
    });

    client.connect();
    const err = await errorPromise;

    expect(err).toBeDefined();
    expect(client.connected).toBe(false);
  });

  it('allows non-browser direct clients (without Origin header)', async () => {
    const client = createClient();

    await new Promise<void>((resolve, reject) => {
      client.on('connect', () => resolve());
      client.on('connect_error', (err) => reject(err));
      client.connect();
    });

    expect(client.connected).toBe(true);
    client.disconnect();
  });
});

