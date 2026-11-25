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

  it('updates desk accessories via PATCH /api/desks/:id/accessories (P21.1)', async () => {
    // Seed default desks
    await request(server.app).get('/api/desks');

    const res = await request(server.app)
      .patch('/api/desks/desk-1/accessories')
      .send({
        plant: 'bonsai_tree',
        toy: 'mini_duck',
        keyboard: 'pastel_mechanical',
        poster: 'pixel_mountains',
        stickyNote: {
          text: 'Ship phase 21!',
          color: '#bae6fd'
        }
      });

    expect(res.status).toBe(200);
    expect(res.body.accessories).toEqual({
      plant: 'bonsai_tree',
      toy: 'mini_duck',
      keyboard: 'pastel_mechanical',
      poster: 'pixel_mountains',
      stickyNote: {
        text: 'Ship phase 21!',
        color: '#bae6fd'
      }
    });

    // Check GET returns persisted accessories
    const getRes = await request(server.app).get('/api/desks');
    const desk1 = (getRes.body as Desk[]).find((d) => d.id === 'desk-1');
    expect(desk1?.accessories?.plant).toBe('bonsai_tree');
    expect(desk1?.accessories?.keyboard).toBe('pastel_mechanical');
  });

  it('rejects invalid desk accessories with 400 Bad Request', async () => {
    await request(server.app).get('/api/desks');

    const res = await request(server.app)
      .patch('/api/desks/desk-1/accessories')
      .send({
        plant: 'invalid_plant_id'
      });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 404 when desk does not exist', async () => {
    const res = await request(server.app)
      .patch('/api/desks/desk-nonexistent/accessories')
      .send({
        plant: 'bonsai_tree'
      });

    expect(res.status).toBe(404);
    expect(res.body.code).toBe('DESK_NOT_FOUND');
  });
});

