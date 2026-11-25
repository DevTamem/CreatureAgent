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
import { SqliteAgentRepository } from './repositories/sqlite/agentRepository.js';
import { SqliteDeskRepository } from './repositories/sqlite/deskRepository.js';
import { SqliteTaskRepository } from './repositories/sqlite/taskRepository.js';
import { SqliteAttemptRepository } from './repositories/sqlite/attemptRepository.js';
import { SqliteWorkspaceRepositoryRepository } from './repositories/sqlite/workspaceRepository.js';
import { ConfigService } from './services/configService.js';
import { AgentService } from './services/agentService.js';
import { TaskService } from './services/taskService.js';
import { GithubService } from './services/githubService.js';
import { SystemMetricsService } from './services/systemMetricsService.js';
import { ProcessManager } from './process/processManager.js';
import { TerminalSessionManager } from './terminal/index.js';
import { AgentEventEmitter, type IAgentEventEmitter } from './domain/events.js';
import { ensureDefaultDesks } from './routes/deskRoutes.js';

export interface ServerDependencies {
  dbManager?: DatabaseManager;
  configService?: ConfigService;
  agentService?: AgentService;
  taskService?: TaskService;
  githubService?: GithubService;
  systemMetricsService?: SystemMetricsService;
  processManager?: ProcessManager;
  sessionManager?: TerminalSessionManager;
  events?: IAgentEventEmitter;
}

export interface CreatureServer {
  app: Express;
  httpServer: http.Server;
  io: SocketIOServer;
  config: ServerConfig;
  dbManager: DatabaseManager;
  configService: ConfigService;
  agentService: AgentService;
  taskService: TaskService;
  githubService: GithubService;
  systemMetricsService: SystemMetricsService;
  processManager: ProcessManager;
  sessionManager: TerminalSessionManager;
  events: IAgentEventEmitter;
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

  // Initialize Events emitter
  const events =
    dependencies.events ??
    (dependencies.agentService?.events ?? new AgentEventEmitter());

  // Initialize ProcessManager
  const processManager =
    dependencies.processManager ??
    new ProcessManager(configService, events);

  // Initialize Agent Repository, Desk Repository, and Agent Service
  const agentRepo = new SqliteAgentRepository(dbManager.getDb());
  const deskRepo = new SqliteDeskRepository(dbManager.getDb());
  const agentService =
    dependencies.agentService ??
    new AgentService(agentRepo, deskRepo, configService, events, processManager);

  // Initialize Task Repositories and Task Service (P07)
  const taskRepo = new SqliteTaskRepository(dbManager.getDb());
  const attemptRepo = new SqliteAttemptRepository(dbManager.getDb());
  const workspaceRepo = new SqliteWorkspaceRepositoryRepository(dbManager.getDb());
  const taskService =
    dependencies.taskService ??
    new TaskService(
      taskRepo,
      attemptRepo,
      agentRepo,
      workspaceRepo,
      agentService,
      configService,
      events
    );

  // Reconcile stale agent and task states on server startup (P06.5 & P08.3) and ensure default office desks
  const startupReconciliation = Promise.all([
    ensureDefaultDesks(deskRepo),
    agentService.reconcileStaleStates(),
    taskService.reconcileStaleTasks()
  ]).catch((err) => {
    logger.warn('Failed to reconcile stale states on server startup:', err);
  });

  // Initialize TerminalSessionManager
  const sessionManager =
    dependencies.sessionManager ??
    new TerminalSessionManager(processManager, events);

  // Initialize Optional GitHub Service (P15)
  const githubService =
    dependencies.githubService ??
    new GithubService(workspaceRepo, configService, taskService, agentRepo);

  // Initialize System Metrics Service (P18.3)
  const systemMetricsService =
    dependencies.systemMetricsService ??
    new SystemMetricsService({
      dbManager,
      processManager,
      agentService
    });

  const app = createApp(config, {
    configService,
    agentService,
    taskService,
    githubService,
    systemMetricsService,
    deskRepo,
    events
  });
  const httpServer = http.createServer(app);
  const io = setupSocketServer(httpServer, config, {
    agentService,
    taskService,
    processManager,
    sessionManager,
    events
  });
  const shutdownManager = new GracefulShutdownManager(httpServer, io);

  // Register terminal session manager cleanup in graceful shutdown
  shutdownManager.registerCleanupHook('terminal-sessions', async () => {
    sessionManager.dispose();
  });

  // Register process manager cleanup in graceful shutdown
  shutdownManager.registerCleanupHook('process-manager', async () => {
    await processManager.dispose();
  });

  // Register database closure in graceful shutdown
  shutdownManager.registerCleanupHook('sqlite-database', async () => {
    dbManager.close();
  });

  const start = async (): Promise<{ host: string; port: number }> => {
    await startupReconciliation;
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
    agentService,
    taskService,
    githubService,
    systemMetricsService,
    processManager,
    sessionManager,
    events,
    shutdownManager,
    start,
    stop,
    registerCleanupHook,
    setupSignalHandlers
  };
}
