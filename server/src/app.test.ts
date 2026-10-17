import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from './app.js';
import { validateConfig } from './config.js';
import { ApiErrorSchema } from '@creature/shared';

describe('Express App and HTTP API', () => {
  const config = validateConfig({
    host: '127.0.0.1',
    port: 3001,
    corsOrigins: ['http://localhost:5173']
  });

  const app = createApp(config);

  it('GET /api/health returns 200 with ok status, timestamp, and X-Request-Id', async () => {
    const res = await request(app)
      .get('/api/health')
      .expect(200);

    expect(res.body.status).toBe('ok');
    expect(typeof res.body.timestamp).toBe('string');
    expect(new Date(res.body.timestamp).toString()).not.toBe('Invalid Date');
    expect(res.headers['x-request-id']).toBeDefined();
    expect(typeof res.headers['x-request-id']).toBe('string');
  });

  it('preserves incoming X-Request-Id in response headers and handlers', async () => {
    const customRequestId = 'test-req-custom-12345';
    const res = await request(app)
      .get('/api/health')
      .set('X-Request-Id', customRequestId)
      .expect(200);

    expect(res.headers['x-request-id']).toBe(customRequestId);
  });

  it('unknown route returns 404 with normalized ApiError and no stack trace', async () => {
    const customRequestId = 'unknown-req-404';
    const res = await request(app)
      .get('/api/does-not-exist')
      .set('X-Request-Id', customRequestId)
      .expect(404);

    expect(res.body).toEqual({
      code: 'NOT_FOUND',
      message: 'Route not found: GET /api/does-not-exist',
      requestId: customRequestId
    });

    const parsed = ApiErrorSchema.safeParse(res.body);
    expect(parsed.success).toBe(true);

    // Verify stack traces are kept server-side and never leaked
    expect((res.body as Record<string, unknown>).stack).toBeUndefined();
  });

  it('malformed JSON payload returns 400 with normalized ApiError and no stack trace', async () => {
    const res = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{ "invalidJson": broken')
      .expect(400);

    expect(res.body.code).toBe('BAD_REQUEST');
    expect(res.body.message).toBe('Malformed JSON payload');
    expect(res.body.requestId).toBeDefined();

    const parsed = ApiErrorSchema.safeParse(res.body);
    expect(parsed.success).toBe(true);

    // Verify stack traces are kept server-side and never leaked
    expect((res.body as Record<string, unknown>).stack).toBeUndefined();
  });

  it('allows requests from configured CORS origin', async () => {
    const res = await request(app)
      .get('/api/health')
      .set('Origin', 'http://localhost:5173')
      .expect(200);

    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  it('rejects CORS requests from unauthorized origins', async () => {
    const res = await request(app)
      .get('/api/health')
      .set('Origin', 'http://malicious-site.example.com');

    // CORS middleware triggers an error callback for disallowed origin
    expect(res.status).toBe(500);
    expect(res.body.code).toBe('INTERNAL_ERROR');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('serves dev-only terminal harness HTML page on GET /dev-terminal', async () => {
    const res = await request(app)
      .get('/dev-terminal')
      .expect(200);

    expect(res.headers['content-type']).toContain('text/html');
    expect(res.text).toContain('[DEV ONLY]');
    expect(res.text).toContain('Terminal Transport Harness');
    expect(res.text).toContain('terminal:attach');
  });
});

