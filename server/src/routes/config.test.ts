import { describe, it, expect, afterEach } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createServer } from '../server.js';
import { ApiErrorSchema } from '@creature/shared';

describe('Versioned Config API (P02.4)', () => {
  let tempDir: string | null = null;

  afterEach(() => {
    if (tempDir && fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
      tempDir = null;
    }
  });

  it('first-run returns safe defaults on GET /api/config and never exports secrets', async () => {
    const server = createServer({ databasePath: ':memory:', port: 0 });

    const res = await request(server.app).get('/api/config').expect(200);

    expect(res.body.schemaVersion).toBe(1);
    expect(res.body.officeName).toBe('AI Creature Office');
    expect(res.body.allowedWorkspaceRoots).toEqual(['./workspaces']);
    expect(res.body.maxConcurrentProcesses).toBe(4);
    expect(res.body.terminalBufferMaxLines).toBe(1000);
    expect(res.body.defaultAgentModel).toBe('mock');
    expect(res.body.hasGithubToken).toBe(false);
    expect(res.body.githubToken).toBeUndefined();

    await server.stop();
  });

  it('round-trip test: updates config via PUT /api/config and reflects on subsequent GET', async () => {
    const server = createServer({ databasePath: ':memory:', port: 0 });

    const updatePayload = {
      officeName: 'New Frontier HQ',
      maxConcurrentProcesses: 6,
      terminalBufferMaxLines: 2000
    };

    const putRes = await request(server.app)
      .put('/api/config')
      .send(updatePayload)
      .expect(200);

    expect(putRes.body.officeName).toBe('New Frontier HQ');
    expect(putRes.body.maxConcurrentProcesses).toBe(6);
    expect(putRes.body.terminalBufferMaxLines).toBe(2000);

    const getRes = await request(server.app).get('/api/config').expect(200);

    expect(getRes.body.officeName).toBe('New Frontier HQ');
    expect(getRes.body.maxConcurrentProcesses).toBe(6);
    expect(getRes.body.terminalBufferMaxLines).toBe(2000);

    await server.stop();
  });

  it('never exports secrets in plaintext and preserves stored secrets during partial updates', async () => {
    const server = createServer({ databasePath: ':memory:', port: 0 });

    // Store a token
    const putRes = await request(server.app)
      .put('/api/config')
      .send({ githubToken: 'ghp_secret_token_123456789' })
      .expect(200);

    expect(putRes.body.hasGithubToken).toBe(true);
    expect(putRes.body.githubToken).toBeUndefined();

    // GET config
    const getRes = await request(server.app).get('/api/config').expect(200);
    expect(getRes.body.hasGithubToken).toBe(true);
    expect(getRes.body.githubToken).toBeUndefined();

    // Raw config in DB has the token, but never public API
    const rawConfig = await server.configService.getRawConfig();
    expect(rawConfig.githubToken).toBe('ghp_secret_token_123456789');

    // Partial update to another field preserves token in DB
    await request(server.app)
      .put('/api/config')
      .send({ officeName: 'Secret Agents HQ' })
      .expect(200);

    const getRes2 = await request(server.app).get('/api/config').expect(200);
    expect(getRes2.body.officeName).toBe('Secret Agents HQ');
    expect(getRes2.body.hasGithubToken).toBe(true);

    const rawConfig2 = await server.configService.getRawConfig();
    expect(rawConfig2.githubToken).toBe('ghp_secret_token_123456789');

    await server.stop();
  });

  it('preserves last valid config after invalid PUT save attempt', async () => {
    const server = createServer({ databasePath: ':memory:', port: 0 });

    // Set initial valid config
    await request(server.app)
      .put('/api/config')
      .send({ officeName: 'Original Valid Name' })
      .expect(200);

    // Attempt invalid update: out of range process count
    const badRes = await request(server.app)
      .put('/api/config')
      .send({ maxConcurrentProcesses: 9999 })
      .expect(400);

    expect(badRes.body.code).toBe('VALIDATION_ERROR');
    expect(ApiErrorSchema.safeParse(badRes.body).success).toBe(true);

    // Attempt invalid update: unrecognized field (strict schema)
    const badRes2 = await request(server.app)
      .put('/api/config')
      .send({ unrecognizedProp: 'malicious' })
      .expect(400);

    expect(badRes2.body.code).toBe('VALIDATION_ERROR');

    // Verify config in DB was not modified
    const getRes = await request(server.app).get('/api/config').expect(200);
    expect(getRes.body.officeName).toBe('Original Valid Name');
    expect(getRes.body.maxConcurrentProcesses).toBe(4);

    await server.stop();
  });

  it('phase exit: migrations and versioned config survive server restart', async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'creature-restart-test-'));
    const dbPath = path.join(tempDir, 'creature_office.db');

    // First server run: configure and update
    const server1 = createServer({ databasePath: dbPath, port: 0 });
    try {
      await request(server1.app)
        .put('/api/config')
        .send({
          officeName: 'Persistent Creature Office',
          maxConcurrentProcesses: 7
        })
        .expect(200);
    } finally {
      // Shut down server 1
      await server1.stop();
    }

    // Second server run on same database path
    const server2 = createServer({ databasePath: dbPath, port: 0 });
    try {
      const getRes = await request(server2.app).get('/api/config').expect(200);

      expect(getRes.body.officeName).toBe('Persistent Creature Office');
      expect(getRes.body.maxConcurrentProcesses).toBe(7);

      // Verify schema migrations still present and intact
      const db = server2.dbManager.getDb();
      const migrations = db.prepare('SELECT version FROM schema_migrations').all();
      expect(migrations.length).toBeGreaterThanOrEqual(1);
    } finally {
      await server2.stop();
    }
  });
});

