import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createServer, type CreatureServer } from '../server.js';
import type { Agent } from '@creature/shared';

describe('Agent REST API (P03.2 & P03.4)', () => {
  let server: CreatureServer;

  beforeEach(() => {
    server = createServer({ nodeEnv: 'test', databasePath: ':memory:' });
  });

  afterEach(async () => {
    await server.stop();
  });

  describe('GET /api/agents', () => {
    it('returns empty array when no agents exist', async () => {
      const res = await request(server.app).get('/api/agents');
      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });

    it('returns list of active agents', async () => {
      await server.agentService.createAgent({
        id: 'agent-1',
        name: 'Agent 1'
      });
      await server.agentService.createAgent({
        id: 'agent-2',
        name: 'Agent 2'
      });

      const res = await request(server.app).get('/api/agents');
      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(2);
      expect(res.body[0].name).toBe('Agent 1');
      expect(res.body[1].name).toBe('Agent 2');
    });

    it('filters out archived agents by default unless includeArchived=true', async () => {
      const a1 = await server.agentService.createAgent({ id: 'agent-1', name: 'Agent 1' });
      await server.agentService.createAgent({ id: 'agent-2', name: 'Agent 2' });
      await server.agentService.archiveAgent(a1.id);

      const activeRes = await request(server.app).get('/api/agents');
      expect(activeRes.status).toBe(200);
      expect(activeRes.body).toHaveLength(1);
      expect(activeRes.body[0].id).toBe('agent-2');

      const allRes = await request(server.app).get('/api/agents?includeArchived=true');
      expect(allRes.status).toBe(200);
      expect(allRes.body).toHaveLength(2);
    });
  });

  describe('POST /api/agents', () => {
    it('creates agent and returns 201 with authoritative representation', async () => {
      const res = await request(server.app)
        .post('/api/agents')
        .send({
          id: 'agent-dev',
          name: 'Developer Agent',
          role: 'Backend Engineer',
          speciesId: 'species-cat',
          appearanceId: 'appearance-tabby',
          profileId: 'mock'
        });

      expect(res.status).toBe(201);
      const agent = res.body as Agent;
      expect(agent.id).toBe('agent-dev');
      expect(agent.name).toBe('Developer Agent');
      expect(agent.role).toBe('Backend Engineer');
      expect(agent.profileId).toBe('mock');
      expect(agent.status).toBe('idle');
      expect(agent.processStatus).toBe('stopped');
      expect(agent.createdAt).toBeDefined();
    });

    it('returns 400 VALIDATION_ERROR for empty name', async () => {
      const res = await request(server.app)
        .post('/api/agents')
        .send({
          name: '   '
        });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(res.body.requestId).toBeDefined();
    });

    it('returns 400 when unapproved profile ID is submitted', async () => {
      const res = await request(server.app)
        .post('/api/agents')
        .send({
          name: 'Invalid Profile Agent',
          profileId: 'unauthorized-shell-profile'
        });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(res.body.message).toMatch(/Profile must be one of/);
    });
  });

  describe('GET /api/agents/:id', () => {
    it('returns agent by ID with 200', async () => {
      await server.agentService.createAgent({
        id: 'agent-lookup',
        name: 'Lookup Agent'
      });

      const res = await request(server.app).get('/api/agents/agent-lookup');
      expect(res.status).toBe(200);
      expect(res.body.id).toBe('agent-lookup');
      expect(res.body.name).toBe('Lookup Agent');
    });

    it('returns 404 AGENT_NOT_FOUND when agent does not exist', async () => {
      const res = await request(server.app).get('/api/agents/non-existent');
      expect(res.status).toBe(404);
      expect(res.body.code).toBe('AGENT_NOT_FOUND');
      expect(res.body.requestId).toBeDefined();
    });
  });

  describe('PATCH /api/agents/:id', () => {
    it('updates allowed agent fields', async () => {
      await server.agentService.createAgent({
        id: 'agent-patch',
        name: 'Original Name'
      });

      const res = await request(server.app)
        .patch('/api/agents/agent-patch')
        .send({
          name: 'Updated Name',
          role: 'Architect'
        });

      expect(res.status).toBe(200);
      expect(res.body.name).toBe('Updated Name');
      expect(res.body.role).toBe('Architect');
      expect(res.body.version).toBe(2);
    });

    it('rejects unrecognized fields with 400', async () => {
      await server.agentService.createAgent({
        id: 'agent-patch-strict',
        name: 'Strict Test'
      });

      const res = await request(server.app)
        .patch('/api/agents/agent-patch-strict')
        .send({
          unknownProp: 'malicious'
        });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('POST /api/agents/:id/start and stop', () => {
    it('starts and stops agent via REST API', async () => {
      await server.agentService.createAgent({
        id: 'agent-lifecycle',
        name: 'Lifecycle Agent'
      });

      const startRes = await request(server.app)
        .post('/api/agents/agent-lifecycle/start')
        .send({ taskId: 'task-1' });

      expect(startRes.status).toBe(200);
      expect(startRes.body.status).toBe('running');
      expect(startRes.body.processStatus).toBe('running');
      expect(startRes.body.currentTaskId).toBe('task-1');

      const stopRes = await request(server.app)
        .post('/api/agents/agent-lifecycle/stop')
        .send({ exitCode: 0 });

      expect(stopRes.status).toBe(200);
      expect(stopRes.body.status).toBe('stopped');
      expect(stopRes.body.processStatus).toBe('stopped');
    });

    it('handles repeated start/stop predictably (duplicate start rejects 409, repeated stop is idempotent 200)', async () => {
      await server.agentService.createAgent({
        id: 'agent-idempotent',
        name: 'Idempotent Agent'
      });

      // First start
      const start1 = await request(server.app).post('/api/agents/agent-idempotent/start');
      expect(start1.status).toBe(200);

      // Repeated start while running must reject with 409
      const start2 = await request(server.app).post('/api/agents/agent-idempotent/start');
      expect(start2.status).toBe(409);
      expect(start2.body.code).toBe('AGENT_CONFLICT');

      // First stop
      const stop1 = await request(server.app).post('/api/agents/agent-idempotent/stop');
      expect(stop1.status).toBe(200);
      expect(stop1.body.processStatus).toBe('stopped');

      // Repeated stop must succeed idempotently with 200
      const stop2 = await request(server.app).post('/api/agents/agent-idempotent/stop');
      expect(stop2.status).toBe(200);
      expect(stop2.body.processStatus).toBe('stopped');
    });

    it('interacts with running process via /stdin and /resize endpoints', async () => {
      await server.agentService.createAgent({
        id: 'agent-interactive',
        name: 'Interactive Agent'
      });

      // Stdin on stopped agent must fail with 404
      const failStdin = await request(server.app)
        .post('/api/agents/agent-interactive/stdin')
        .send({ data: 'hello' });
      expect(failStdin.status).toBe(404);
      expect(failStdin.body.code).toBe('PROCESS_NOT_FOUND');

      // Start agent
      await request(server.app).post('/api/agents/agent-interactive/start');

      // Send input via /stdin
      const stdinRes = await request(server.app)
        .post('/api/agents/agent-interactive/stdin')
        .send({ data: 'echo test-input' });
      expect(stdinRes.status).toBe(200);
      expect(stdinRes.body.success).toBe(true);

      // Send input via /input alias
      const inputAliasRes = await request(server.app)
        .post('/api/agents/agent-interactive/input')
        .send({ data: 'another-test' });
      expect(inputAliasRes.status).toBe(200);
      expect(inputAliasRes.body.success).toBe(true);

      // Malformed stdin payload
      const badStdin = await request(server.app)
        .post('/api/agents/agent-interactive/stdin')
        .send({ data: 12345 });
      expect(badStdin.status).toBe(400);

      // Resize terminal
      const resizeRes = await request(server.app)
        .post('/api/agents/agent-interactive/resize')
        .send({ cols: 120, rows: 40 });
      expect(resizeRes.status).toBe(200);
      expect(resizeRes.body.cols).toBe(120);
      expect(resizeRes.body.rows).toBe(40);

      // Malformed resize payload
      const badResize = await request(server.app)
        .post('/api/agents/agent-interactive/resize')
        .send({ cols: -10, rows: 0 });
      expect(badResize.status).toBe(400);

      // Stop with force option
      const forceStopRes = await request(server.app)
        .post('/api/agents/agent-interactive/stop')
        .send({ force: true });
      expect(forceStopRes.status).toBe(200);
      expect(forceStopRes.body.processStatus).toBe('stopped');
    });

    it('rejects start with 409 when concurrency limit reached', async () => {
      await server.configService.updateConfig({ maxConcurrentProcesses: 1 });

      await server.agentService.createAgent({ id: 'agent-first', name: 'First' });
      await server.agentService.createAgent({ id: 'agent-second', name: 'Second' });

      await request(server.app).post('/api/agents/agent-first/start');

      const secondRes = await request(server.app).post(
        '/api/agents/agent-second/start'
      );
      expect(secondRes.status).toBe(409);
      expect(secondRes.body.code).toBe('CONCURRENCY_LIMIT_EXCEEDED');
    });
  });

  describe('POST /api/agents/:id/archive and DELETE /api/agents/:id', () => {
    it('rejects archiving when agent process is running (safety)', async () => {
      await server.agentService.createAgent({
        id: 'agent-running-arch',
        name: 'Running Arch'
      });
      await server.agentService.startAgent('agent-running-arch');

      const res = await request(server.app).post(
        '/api/agents/agent-running-arch/archive'
      );
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('AGENT_CONFLICT');
      expect(res.body.message).toMatch(/while its process is running/);
    });

    it('archives stopped agent via POST /archive and permanently deletes via DELETE', async () => {
      await server.agentService.createAgent({
        id: 'agent-archivable',
        name: 'Archivable'
      });

      const archiveRes = await request(server.app).post('/api/agents/agent-archivable/archive');
      expect(archiveRes.status).toBe(200);
      expect(archiveRes.body.archivedAt).not.toBeNull();

      await server.agentService.createAgent({
        id: 'agent-fireable',
        name: 'Fireable'
      });

      const deleteRes = await request(server.app).delete('/api/agents/agent-fireable');
      expect(deleteRes.status).toBe(200);
      expect(deleteRes.body.deleted).toBe(true);

      const getRes = await request(server.app).get('/api/agents/agent-fireable');
      expect(getRes.status).toBe(404);
    });
  });

  describe('PATCH /api/agents/:id/wearables (P21.1)', () => {
    it('updates wearables and returns authoritative agent representation', async () => {
      await server.agentService.createAgent({
        id: 'agent-wardrobe-1',
        name: 'Wardrobe Agent'
      });

      const res = await request(server.app)
        .patch('/api/agents/agent-wardrobe-1/wearables')
        .send({
          headwear: 'wizard_hat',
          eyewear: 'cyber_visor',
          neckwear: 'bowtie',
          handheld: 'coffee_mug'
        });

      expect(res.status).toBe(200);
      expect(res.body.wearables).toEqual({
        headwear: 'wizard_hat',
        eyewear: 'cyber_visor',
        neckwear: 'bowtie',
        handheld: 'coffee_mug'
      });

      // Verify persistence via GET
      const getRes = await request(server.app).get('/api/agents/agent-wardrobe-1');
      expect(getRes.status).toBe(200);
      expect(getRes.body.wearables).toEqual({
        headwear: 'wizard_hat',
        eyewear: 'cyber_visor',
        neckwear: 'bowtie',
        handheld: 'coffee_mug'
      });
    });

    it('rejects invalid or arbitrary wearable paths with 400 Bad Request', async () => {
      await server.agentService.createAgent({
        id: 'agent-wardrobe-2',
        name: 'Wardrobe Agent 2'
      });

      const res = await request(server.app)
        .patch('/api/agents/agent-wardrobe-2/wearables')
        .send({
          headwear: '../../hacked_hat.glb'
        });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    });

    it('returns 404 Not Found when agent does not exist', async () => {
      const res = await request(server.app)
        .patch('/api/agents/non-existent-agent/wearables')
        .send({
          headwear: 'beanie'
        });

      expect(res.status).toBe(404);
      expect(res.body.code).toBe('AGENT_NOT_FOUND');
    });
  });
});

