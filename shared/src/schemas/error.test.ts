import { describe, it, expect } from 'vitest';
import { ApiErrorSchema, ApiErrorCodeSchema, createApiError } from './error.js';

describe('API Error Schemas', () => {
  it('accepts valid API error objects', () => {
    const error = {
      code: 'NOT_FOUND',
      message: 'Agent not found',
      requestId: 'req-123',
      details: { agentId: 'agent-1' }
    };
    expect(ApiErrorSchema.parse(error)).toEqual(error);
  });

  it('accepts API error without optional requestId and details', () => {
    const minimal = {
      code: 'BAD_REQUEST',
      message: 'Invalid input'
    };
    expect(ApiErrorSchema.parse(minimal)).toEqual(minimal);
  });

  it('rejects invalid error objects', () => {
    expect(() => ApiErrorSchema.parse({})).toThrow();
    expect(() => ApiErrorSchema.parse({ code: '' })).toThrow();
    expect(() => ApiErrorSchema.parse({ code: 'ERR', message: '' })).toThrow();
    expect(() => ApiErrorSchema.parse({ code: 123, message: 'fail' })).toThrow();
  });

  it('validates recognized error codes with ApiErrorCodeSchema', () => {
    expect(ApiErrorCodeSchema.parse('NOT_FOUND')).toBe('NOT_FOUND');
    expect(ApiErrorCodeSchema.parse('VALIDATION_ERROR')).toBe('VALIDATION_ERROR');
    expect(() => ApiErrorCodeSchema.parse('UNKNOWN_CODE')).toThrow();
  });

  it('creates well-formed error objects via createApiError helper', () => {
    const err = createApiError('INTERNAL_ERROR', 'Something broke', 'req-99', { traceId: 't-1' });
    expect(err).toEqual({
      code: 'INTERNAL_ERROR',
      message: 'Something broke',
      requestId: 'req-99',
      details: { traceId: 't-1' }
    });
    expect(ApiErrorSchema.parse(err)).toEqual(err);
  });
});

