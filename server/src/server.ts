import http from 'node:http';
import { type AddressInfo } from 'node:net';
import { type Express } from 'express';
import { Server as SocketIOServer } from 'socket.io';
import { loadConfig, type ServerConfig } from './config.js';
import { createApp } from './app.js';
import { setupSocketServer } from './socket.js';
import { GracefulShutdownManager, type CleanupHookFn } from './shutdown.js';
import { logger } from './logger.js';
import { DatabaseManager } from './db/connection.js';
import { SqliteConfigRepository } from './repositories/sqlite/configRepository.js';
import { ConfigService } from './services/configService.js';

export interface ServerDependencies {
  dbManager?: DatabaseManager;
  configService?: ConfigService;
}

export interface CreatureServer {
  app: Express;
  httpServer: http.Server;
  io: SocketIOServer;
  config: ServerConfig;
  dbManager: DatabaseManager;
  configService: ConfigService;
  shutdownManager: GracefulShutdownManager;
  start: () => Promise<{ host: string; port: number }>;
  stop: () => Promise<void>;
  registerCleanupHook: (name: string, fn: CleanupHookFn) => void;
  setupSignalHandlers: () => () => void;
}

export function createServer(
  configOverrides: Partial<ServerConfig> = {},
  dependencies: ServerDependencies = {}
): CreatureServer {
  const config = loadConfig(configOverrides);

  // Initialize DB manager and run migrations
  const resolvedDbPath =
    configOverrides.databasePath ??
    (config.nodeEnv === 'test' ? ':memory:' : config.databasePath);

  const dbManager = dependencies.dbManager ?? new DatabaseManager(resolvedDbPath);
  dbManager.open();

  // Initialize Config Repository and Config Service
  const configRepo = new SqliteConfigRepository(dbManager.getDb());
  const configService = dependencies.configService ?? new ConfigService(configRepo);

  const app = createApp(config, { configService });
  const httpServer = http.createServer(app);
  const io = setupSocketServer(httpServer, config);
  const shutdownManager = new GracefulShutdownManager(httpServer, io);

  // Register database closure in graceful shutdown
  shutdownManager.registerCleanupHook('sqlite-database', async () => {
    dbManager.close();
  });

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
    dbManager,
    configService,
    shutdownManager,
    start,
    stop,
    registerCleanupHook,
    setupSignalHandlers
  };
}
