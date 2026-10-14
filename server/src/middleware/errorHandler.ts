import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { createApiError, type ApiError } from '@creature/shared';
import { logger } from '../logger.js';

export function notFoundHandler(req: Request, res: Response): void {
  const message = `Route not found: ${req.method} ${req.originalUrl || req.path}`;
  const errorResponse: ApiError = createApiError('NOT_FOUND', message, req.requestId);
  res.status(404).json(errorResponse);
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (res.headersSent) {
    return next(err);
  }

  const requestId = req.requestId;

  // Log error with server-side stack trace
  logger.error('Server error encountered', err, {
    requestId,
    path: req.originalUrl || req.path,
    method: req.method
  });

  // Check for body-parser malformed JSON syntax error
  if (
    err instanceof SyntaxError &&
    ('status' in err || 'statusCode' in err) &&
    ((err as { status?: number }).status === 400 || (err as { statusCode?: number }).statusCode === 400) &&
    'body' in err
  ) {
    const errorResponse: ApiError = createApiError(
      'BAD_REQUEST',
      'Malformed JSON payload',
      requestId
    );
    res.status(400).json(errorResponse);
    return;
  }

  // Check for Zod validation error
  if (err instanceof ZodError) {
    const message = err.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`).join('; ');
    const errorResponse: ApiError = createApiError(
      'VALIDATION_ERROR',
      message || 'Validation failed',
      requestId,
      err.flatten()
    );
    res.status(400).json(errorResponse);
    return;
  }

  // Explicit status on custom errors
  if (err && typeof err === 'object') {
    const errorObj = err as Record<string, unknown>;
    const statusCode =
      typeof errorObj.statusCode === 'number'
        ? errorObj.statusCode
        : typeof errorObj.status === 'number'
          ? errorObj.status
          : undefined;

    if (statusCode && statusCode >= 400 && statusCode < 600) {
      const code = typeof errorObj.code === 'string' ? errorObj.code : 'REQUEST_ERROR';
      const message =
        typeof errorObj.message === 'string' && errorObj.message.trim().length > 0
          ? errorObj.message
          : 'Request failed';
      const errorResponse: ApiError = createApiError(code, message, requestId);
      res.status(statusCode).json(errorResponse);
      return;
    }
  }

  // Generic internal server error (never leak stack or raw internals)
  const errorResponse: ApiError = createApiError(
    'INTERNAL_ERROR',
    'Internal server error',
    requestId
  );
  res.status(500).json(errorResponse);
}

