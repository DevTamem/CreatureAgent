import express, { type Express } from 'express';
import cors from 'cors';
import { type ServerConfig } from './config.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { requestLoggerMiddleware } from './middleware/requestLogger.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';

export function createApp(config: ServerConfig): Express {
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

  // Not found & Error handling
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

