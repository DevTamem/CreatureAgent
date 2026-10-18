import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createServer, type CreatureServer } from '../server.js';
import type { Desk } from '@creature/shared';

describe('Desk REST API & Default Office Desks (P09)', () => {
  let server: CreatureServer;

  beforeEach(() => {
    server = createServer({ nodeEnv: 'test', databasePath: ':memory:' });
  });

  afterEach(async () => {
    await server.stop();
  });

  it('returns seeded default office desks on GET /api/desks and supports agent desk assignment', async () => {
    const res = await request(server.app).get('/api/desks');
    expect(res.status).toBe(200);
    const desks = res.body as Desk[];
    expect(desks.length).toBeGreaterThanOrEqual(6);
    expect(desks.some((d) => d.id === 'desk-1')).toBe(true);

    // Assigning an agent to desk-1 via POST /api/agents succeeds and marks desk-1 occupied
    const agentRes = await request(server.app)
      .post('/api/agents')
      .send({
        name: 'Desk Fox',
        role: 'Engineer',
        speciesId: 'species-fox',
        deskId: 'desk-1',
        profileId: 'mock',
        workspace: './workspaces/default'
      });

    expect(agentRes.status).toBe(201);
    expect(agentRes.body.deskId).toBe('desk-1');

    const desksAfter = await request(server.app).get('/api/desks');
    const desk1 = (desksAfter.body as Desk[]).find((d) => d.id === 'desk-1');
    expect(desk1?.assignedAgentId).toBe(agentRes.body.id);
  });

  it('creates a custom desk via POST /api/desks', async () => {
    const res = await request(server.app)
      .post('/api/desks')
      .send({
        id: 'desk-custom-7',
        name: 'Desk 7 — Rooftop Garden',
        position: { x: 8, y: 0, z: 4 },
        rotation: 90
      });

    expect(res.status).toBe(201);
    expect(res.body.id).toBe('desk-custom-7');
    expect(res.body.name).toBe('Desk 7 — Rooftop Garden');
  });
});

