import { describe, it, expect } from 'vitest';
import {
  redactSensitiveData,
  isSensitiveKey,
  Logger,
  type LogEntry
} from './logger.js';

describe('Logger and Redaction', () => {
  it('identifies sensitive keys accurately', () => {
    expect(isSensitiveKey('authorization')).toBe(true);
    expect(isSensitiveKey('Authorization')).toBe(true);
    expect(isSensitiveKey('token')).toBe(true);
    expect(isSensitiveKey('accessToken')).toBe(true);
    expect(isSensitiveKey('session_token')).toBe(true);
    expect(isSensitiveKey('password')).toBe(true);
    expect(isSensitiveKey('secret')).toBe(true);
    expect(isSensitiveKey('api-key')).toBe(true);
    expect(isSensitiveKey('apiKey')).toBe(true);
    expect(isSensitiveKey('cookie')).toBe(true);

    expect(isSensitiveKey('username')).toBe(false);
    expect(isSensitiveKey('status')).toBe(false);
    expect(isSensitiveKey('requestId')).toBe(false);
  });

  it('redacts sensitive fields in nested objects', () => {
    const input = {
      user: 'alice',
      password: 'super-secret-password',
      headers: {
        authorization: 'Bearer 1234567890abcdef',
        cookie: 'session_id=xyz987',
        'content-type': 'application/json'
      },
      tokens: ['tokenA', 'tokenB'],
      meta: {
        apiKey: 'secret-key-42',
        safeCount: 5
      }
    };

    const redacted = redactSensitiveData(input);

    expect(redacted.user).toBe('alice');
    expect(redacted.password).toBe('[REDACTED]');
    expect(redacted.headers.authorization).toBe('[REDACTED]');
    expect(redacted.headers.cookie).toBe('[REDACTED]');
    expect(redacted.headers['content-type']).toBe('application/json');
    expect(redacted.meta.apiKey).toBe('[REDACTED]');
    expect(redacted.meta.safeCount).toBe(5);
  });

  it('redacts bearer tokens embedded in raw strings', () => {
    const raw = 'Request header was: Bearer eyJhbGciOiJIUzI1NiJ9.test and completed';
    const redacted = redactSensitiveData(raw);
    expect(redacted).toBe('Request header was: Bearer [REDACTED] and completed');
  });

  it('logs server-side errors with stack traces to sink', () => {
    const entries: LogEntry[] = [];
    const testLogger = new Logger({
      level: 'debug',
      sink: (entry) => entries.push(entry)
    });

    const error = new Error('Database connection failed');
    testLogger.error('Operation failed', error, {
      requestId: 'req-42',
      password: 'must-be-redacted'
    });

    expect(entries.length).toBe(1);
    const entry = entries[0];
    expect(entry.level).toBe('error');
    expect(entry.message).toBe('Operation failed');
    expect(entry.stack).toContain('Error: Database connection failed');
    expect(entry.meta?.requestId).toBe('req-42');
    expect(entry.meta?.password).toBe('[REDACTED]');
  });
});

