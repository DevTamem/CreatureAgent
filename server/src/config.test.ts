import { describe, it, expect } from 'vitest';
import {
  loadConfig,
  validateConfig,
  parseCorsOrigins,
  ConfigValidationError
} from './config.js';

describe('Server Config', () => {
  it('loads default configuration with loopback host and port 3001', () => {
    const config = validateConfig({});
    expect(config.host).toBe('127.0.0.1');
    expect(config.port).toBe(3001);
    expect(config.corsOrigins).toEqual([
      'http://localhost:5173',
      'http://127.0.0.1:5173'
    ]);
    expect(config.nodeEnv).toBe('development');
  });

  it('accepts valid custom port and host overrides', () => {
    const config = validateConfig({
      host: '127.0.0.1',
      port: 8080,
      corsOrigins: ['http://localhost:3000'],
      nodeEnv: 'test'
    });
    expect(config.host).toBe('127.0.0.1');
    expect(config.port).toBe(8080);
    expect(config.corsOrigins).toEqual(['http://localhost:3000']);
    expect(config.nodeEnv).toBe('test');
  });

  it('accepts port 0 for ephemeral port assignment', () => {
    const config = validateConfig({ port: 0 });
    expect(config.port).toBe(0);
  });

  it('rejects invalid ports clearly', () => {
    expect(() => validateConfig({ port: -1 })).toThrow(ConfigValidationError);
    expect(() => validateConfig({ port: 70000 })).toThrow(ConfigValidationError);
    expect(() => validateConfig({ port: 'not-a-port' })).toThrow(ConfigValidationError);

    try {
      validateConfig({ port: -1 });
    } catch (err) {
      expect(err).toBeInstanceOf(ConfigValidationError);
      expect((err as ConfigValidationError).message).toContain('port: Port must be between 0 and 65535');
    }
  });

  it('rejects empty host clearly', () => {
    expect(() => validateConfig({ host: '   ' })).toThrow(ConfigValidationError);
  });

  it('rejects invalid CORS origins clearly', () => {
    expect(() => validateConfig({ corsOrigins: ['not-a-url'] })).toThrow(ConfigValidationError);
    expect(() => validateConfig({ corsOrigins: ['ftp://localhost:3000'] })).toThrow(ConfigValidationError);
    expect(() => validateConfig({ corsOrigins: [] })).toThrow(ConfigValidationError);
  });

  it('accepts wildcard origin *', () => {
    const config = validateConfig({ corsOrigins: ['*'] });
    expect(config.corsOrigins).toEqual(['*']);
  });

  it('parses comma-separated CORS origins from environment variable format', () => {
    const parsed = parseCorsOrigins('http://localhost:5173, http://127.0.0.1:5173 , https://app.example.com');
    expect(parsed).toEqual([
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      'https://app.example.com'
    ]);

    expect(parseCorsOrigins(undefined)).toBeUndefined();
    expect(parseCorsOrigins('')).toBeUndefined();
  });

  it('loads config with overrides taking precedence over defaults', () => {
    const config = loadConfig({ port: 4000 });
    expect(config.port).toBe(4000);
    expect(config.host).toBe('127.0.0.1');
    expect(config.databasePath).toBe('./data/creature_office.db');
  });

  it('parses DATABASE_URL and DATABASE_PATH including file: prefix', () => {
    const originalUrl = process.env.DATABASE_URL;
    try {
      process.env.DATABASE_URL = 'file:./custom/path.db';
      const config = loadConfig();
      expect(config.databasePath).toBe('./custom/path.db');
    } finally {
      if (originalUrl !== undefined) {
        process.env.DATABASE_URL = originalUrl;
      } else {
        delete process.env.DATABASE_URL;
      }
    }
  });
});

