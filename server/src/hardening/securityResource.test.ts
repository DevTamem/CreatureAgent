import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createServer, type CreatureServer } from '../server.js';
import { loadConfig } from '../config.js';
import { redactSensitiveData } from '../logger.js';
import {
  ANTIGRAVITY_PROFILE,
  getProfileConfig,
  resolveProfileExecutable,
  filterProfileEnv
} from '../process/profileConfig.js';
import { assertWorkspaceAllowed, InvalidWorkspaceError } from '../utils/workspaceValidation.js';
import { InvalidExecutableError, InvalidProfileError } from '../domain/errors.js';
import type { ApprovedProfileId } from '@creature/shared';

describe('P08.4 Security & Resource Review Tests', () => {
  let server: CreatureServer;

  beforeEach(() => {
    server = createServer({ nodeEnv: 'test', databasePath: ':memory:', port: 0 });
  });

  afterEach(async () => {
    await server.stop();
  });

  it('exposes no arbitrary shell execution endpoint and rejects shell/command injection fields on /start', async () => {
    // 1. Verify no shell/exec endpoints exist
    for (const route of ['/api/exec', '/api/shell', '/api/command', '/api/run']) {
      const res = await request(server.app).post(route).send({ command: 'whoami' });
      expect(res.status).toBe(404);
      expect(res.body.code).toBe('NOT_FOUND');
    }

    // 2. Verify /api/agents/:id/start strictly rejects arbitrary command/shell/executable/env fields
    const agent = await server.agentService.createAgent({
      id: 'sec-agent-1',
      name: 'Security Agent'
    });

    for (const forbiddenPayload of [
      { command: 'rm -rf /' },
      { shell: '/bin/sh' },
      { customExecutablePath: 'C:\\Windows\\System32\\cmd.exe' },
      { extraArgs: ['--flag; rm -rf /'] },
      { env: { LD_PRELOAD: '/tmp/evil.so' } }
    ]) {
      const res = await request(server.app)
        .post(`/api/agents/${agent.id}/start`)
        .send(forbiddenPayload);
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    }

    expect(server.processManager.isRunning(agent.id)).toBe(false);
  });

  it('enforces profile allowlist, safe argument array construction, and environment secret stripping', () => {
    // 1. Unallowlisted profile rejected
    expect(() => getProfileConfig('powershell' as unknown as ApprovedProfileId)).toThrow(
      InvalidProfileError
    );

    // 2. Arbitrary executable path rejected even if file exists
    expect(() =>
      resolveProfileExecutable(ANTIGRAVITY_PROFILE, {
        customExecutablePath: '/bin/bash',
        fileExists: () => true
      })
    ).toThrow(InvalidExecutableError);

    // 3. Argument construction keeps prompt as a discrete array element and rejects shell metacharacters in extraArgs
    const args = ANTIGRAVITY_PROFILE.buildArgs({
      workspacePath: '/safe/workspace',
      prompt: 'Fix bug; $(reboot) && `id` | cat /etc/passwd',
      mode: 'auto'
    });
    expect(args).toEqual([
      '--add-dir',
      '/safe/workspace',
      '--mode',
      'auto',
      '--prompt-interactive',
      'Fix bug; $(reboot) && `id` | cat /etc/passwd'
    ]);

    expect(() =>
      ANTIGRAVITY_PROFILE.buildArgs({
        workspacePath: '/safe/workspace',
        extraArgs: ['--model=foo;rm -rf /']
      })
    ).toThrow(InvalidExecutableError);

    // 4. Environment filtering strips server secrets and internal variables
    const rawEnv: NodeJS.ProcessEnv = {
      PATH: '/usr/bin',
      HOME: '/home/user',
      GEMINI_API_KEY: 'allowed-provider-key',
      GITHUB_TOKEN: 'ghp_super_secret_server_token',
      DATABASE_URL: 'sqlite:///secret/db',
      JWT_SECRET: 'top-secret',
      AWS_SECRET_ACCESS_KEY: 'aws-secret'
    };
    const filtered = filterProfileEnv(ANTIGRAVITY_PROFILE, rawEnv);
    expect(filtered.PATH).toBe('/usr/bin');
    expect(filtered.GEMINI_API_KEY).toBe('allowed-provider-key');
    expect(filtered.GITHUB_TOKEN).toBeUndefined();
    expect(filtered.DATABASE_URL).toBeUndefined();
    expect(filtered.JWT_SECRET).toBeUndefined();
    expect(filtered.AWS_SECRET_ACCESS_KEY).toBeUndefined();
  });

  it('enforces canonical workspace boundary checks against traversal, sibling prefix, and null bytes', async () => {
    const allowedRoots = ['./workspaces'];

    expect(() => assertWorkspaceAllowed('./workspaces/project-a', allowedRoots)).not.toThrow();
    expect(() => assertWorkspaceAllowed('./workspaces/../secret', allowedRoots)).toThrow(
      InvalidWorkspaceError
    );
    expect(() => assertWorkspaceAllowed('./workspaces-evil/project', allowedRoots)).toThrow(
      InvalidWorkspaceError
    );
    expect(() => assertWorkspaceAllowed('./workspaces/proj\0ect', allowedRoots)).toThrow(
      InvalidWorkspaceError
    );
  });

  it('defaults server binding to loopback 127.0.0.1 and redacts secrets from logs and API responses', async () => {
    // 1. Default host is loopback 127.0.0.1
    const defaultCfg = loadConfig({});
    expect(defaultCfg.host).toBe('127.0.0.1');

    // 2. Redaction of sensitive keys and Bearer tokens in logger utility
    const redacted = redactSensitiveData({
      githubToken: 'ghp_123456',
      authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.secret',
      nested: {
        apiKey: 'sk-secret-key',
        password: 'hunter2',
        cookie: 'session=xyz',
        message: 'Header had Bearer secretTokenValue999 in text'
      }
    });

    expect(redacted.githubToken).toBe('[REDACTED]');
    expect(redacted.authorization).toBe('[REDACTED]');
    expect(redacted.nested.apiKey).toBe('[REDACTED]');
    expect(redacted.nested.password).toBe('[REDACTED]');
    expect(redacted.nested.cookie).toBe('[REDACTED]');
    expect(redacted.nested.message).toBe('Header had Bearer [REDACTED] in text');

    // 3. Config API never leaks githubToken in response
    await request(server.app)
      .put('/api/config')
      .send({ githubToken: 'ghp_live_secret_token' })
      .expect(200);

    const getConfigRes = await request(server.app).get('/api/config').expect(200);
    expect(getConfigRes.body.hasGithubToken).toBe(true);
    expect(getConfigRes.body.githubToken).toBeUndefined();
    expect(JSON.stringify(getConfigRes.body)).not.toContain('ghp_live_secret_token');
  });

  it('bounds stdin payload size and stops all processes on shutdown', async () => {
    const agent = await server.agentService.createAgent({
      id: 'bound-agent',
      name: 'Bounded Agent'
    });
    await server.agentService.startAgent(agent.id);

    // Oversized stdin chunk (> 4096 chars) is rejected with 400 VALIDATION_ERROR
    const oversizedInput = await request(server.app)
      .post(`/api/agents/${agent.id}/stdin`)
      .send({ data: 'X'.repeat(5000) });
    expect(oversizedInput.status).toBe(400);
    expect(oversizedInput.body.code).toBe('VALIDATION_ERROR');

    // stopAll / server.stop terminates all active processes
    expect(server.processManager.getActiveCount()).toBe(1);
    await server.processManager.stopAll();
    expect(server.processManager.getActiveCount()).toBe(0);
  });
});

