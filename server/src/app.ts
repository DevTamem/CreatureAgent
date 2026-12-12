import express, { type Express } from 'express';
import cors from 'cors';
import { type ServerConfig } from './config.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { requestLoggerMiddleware } from './middleware/requestLogger.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';
import { createConfigRouter } from './routes/configRoutes.js';
import { createAgentRouter } from './routes/agentRoutes.js';
import { createTaskRouter } from './routes/taskRoutes.js';
import { createDeskRouter } from './routes/deskRoutes.js';
import { createGithubRouter } from './routes/githubRoutes.js';
import { createSystemRouter } from './routes/systemRoutes.js';
import { createYoutubeRouter } from './routes/youtubeRoutes.js';
import type { ConfigService } from './services/configService.js';
import type { AgentService } from './services/agentService.js';
import type { TaskService } from './services/taskService.js';
import type { GithubService } from './services/githubService.js';
import type { SystemMetricsService } from './services/systemMetricsService.js';
import type { IDeskRepository } from './repositories/interfaces.js';
import type { IAgentEventEmitter } from './domain/events.js';

export interface AppServices {
  configService?: ConfigService;
  agentService?: AgentService;
  taskService?: TaskService;
  githubService?: GithubService;
  systemMetricsService?: SystemMetricsService;
  deskRepo?: IDeskRepository;
  events?: IAgentEventEmitter;
}

export function createApp(config: ServerConfig, services?: AppServices): Express {
  const app = express();

  app.disable('x-powered-by');

  const isOriginAllowed = (origin: string | undefined): boolean => {
    if (!origin) return true;
    if (config.corsOrigins.includes('*')) return true;
    return config.corsOrigins.includes(origin);
  };

  app.use(
    cors({
      origin: (origin, callback) => {
        if (isOriginAllowed(origin)) {
          callback(null, true);
        } else {
          callback(new Error(`Origin ${origin} not allowed by CORS`));
        }
      },
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
      exposedHeaders: ['X-Request-Id'],
      credentials: true
    })
  );

  app.use(requestIdMiddleware);
  app.use(requestLoggerMiddleware);
  app.use(express.json({ limit: '1mb' }));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime()
    });
  });

  // Config endpoints
  if (services?.configService) {
    app.use('/api/config', createConfigRouter(services.configService));
  }

  // Agent endpoints
  if (services?.agentService) {
    app.use('/api/agents', createAgentRouter(services.agentService));
  }

  // Task endpoints
  if (services?.taskService) {
    app.use('/api/tasks', createTaskRouter(services.taskService));
  }

  // Desk endpoints
  if (services?.deskRepo) {
    app.use('/api/desks', createDeskRouter(services.deskRepo, services.events));
  }

  // Optional GitHub integration endpoints (P15)
  if (services?.githubService) {
    app.use('/api/github', createGithubRouter(services.githubService));
  }

  // System telemetry endpoints (P18.3)
  if (services?.systemMetricsService) {
    app.use('/api/system', createSystemRouter(services.systemMetricsService));
  }

  // Cinema YouTube search endpoint
  app.use('/api/youtube', createYoutubeRouter());

  // Developer terminal harness (dev only, P05.5)
  if (config.nodeEnv !== 'production') {
    const serveHarness = async (_req: express.Request, res: express.Response) => {
      const { DEV_TERMINAL_HARNESS_HTML } = await import('./dev/terminalHarnessHtml.js');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(DEV_TERMINAL_HARNESS_HTML);
    };
    app.get('/dev-terminal', serveHarness);
    app.get('/dev/terminal', serveHarness);
  }

  // Not found & Error handling
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}


