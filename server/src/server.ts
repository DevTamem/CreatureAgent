import http from 'node:http';
import { type AddressInfo } from 'node:net';
import { type Express } from 'express';
import { Server as SocketIOServer } from 'socket.io';
import { loadConfig, type ServerConfig } from './config.js';
import { createApp } from './app.js';
import { setupSocketServer } from './socket.js';
import { GracefulShutdownManager, type CleanupHookFn } from './shutdown.js';
import { logger } from './logger.js';

export interface CreatureServer {
  app: Express;
  httpServer: http.Server;
  io: SocketIOServer;
  config: ServerConfig;
  shutdownManager: GracefulShutdownManager;
  start: () => Promise<{ host: string; port: number }>;
  stop: () => Promise<void>;
  registerCleanupHook: (name: string, fn: CleanupHookFn) => void;
  setupSignalHandlers: () => () => void;
}

export function createServer(configOverrides: Partial<ServerConfig> = {}): CreatureServer {
  const config = loadConfig(configOverrides);
  const app = createApp(config);
  const httpServer = http.createServer(app);
  const io = setupSocketServer(httpServer, config);
  const shutdownManager = new GracefulShutdownManager(httpServer, io);

  const start = (): Promise<{ host: string; port: number }> => {
    return new Promise((resolve, reject) => {
      httpServer.once('error', (err) => {
        logger.error('Failed to bind server port/host', err);
        reject(err);
      });

      httpServer.listen(config.port, config.host, () => {
        const address = httpServer.address() as AddressInfo;
        const actualPort = address ? address.port : config.port;
        logger.info(`Server listening on ${config.host}:${actualPort}`);
        resolve({
          host: config.host,
          port: actualPort
        });
      });
    });
  };

  const stop = (): Promise<void> => {
    return shutdownManager.shutdown();
  };

  const registerCleanupHook = (name: string, fn: CleanupHookFn): void => {
    shutdownManager.registerCleanupHook(name, fn);
  };

  const setupSignalHandlers = (): (() => void) => {
    return shutdownManager.setupSignalHandlers();
  };

  return {
    app,
    httpServer,
    io,
    config,
    shutdownManager,
    start,
    stop,
    registerCleanupHook,
    setupSignalHandlers
  };
}

