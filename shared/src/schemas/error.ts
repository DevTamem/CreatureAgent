import { z } from 'zod';

export const ApiErrorCodeSchema = z.enum([
  'BAD_REQUEST',
  'NOT_FOUND',
  'VALIDATION_ERROR',
  'CONFLICT',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'INTERNAL_ERROR',
  'PROCESS_ERROR',
  'TIMEOUT'
]);

export const ApiErrorSchema = z.object({
  code: z.string().min(1, 'Error code must not be empty'),
  message: z.string().min(1, 'Error message must not be empty'),
  requestId: z.string().optional(),
  details: z.unknown().optional()
});

export type ApiErrorCode = z.infer<typeof ApiErrorCodeSchema>;
export type ApiError = z.infer<typeof ApiErrorSchema>;

export function createApiError(
  code: ApiErrorCode | string,
  message: string,
  requestId?: string,
  details?: unknown
): ApiError {
  return {
    code,
    message,
    ...(requestId !== undefined ? { requestId } : {}),
    ...(details !== undefined ? { details } : {})
  };
}

