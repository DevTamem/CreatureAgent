import type { Request, Response, NextFunction } from 'express';
import { logger, redactSensitiveData } from '../logger.js';

export function requestLoggerMiddleware(req: Request, res: Response, next: NextFunction): void {
  const startTime = Date.now();
  const requestId = req.requestId;

  // Redacted headers for safe logging
  const safeHeaders: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(req.headers)) {
    safeHeaders[key] = val;
  }

  logger.debug(`Incoming request: ${req.method} ${req.originalUrl || req.url}`, {
    requestId,
    method: req.method,
    path: req.originalUrl || req.url,
    headers: redactSensitiveData(safeHeaders),
    query: redactSensitiveData(req.query)
  });

  res.on('finish', () => {
    const durationMs = Date.now() - startTime;
    logger.info(`Request completed: ${req.method} ${req.originalUrl || req.url} ${res.statusCode} (${durationMs}ms)`, {
      requestId,
      method: req.method,
      path: req.originalUrl || req.url,
      statusCode: res.statusCode,
      durationMs
    });
  });

  next();
}

