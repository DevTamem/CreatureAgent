import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { DatabaseManager } from '../db/connection.js';
import { SqliteAgentRepository } from './sqlite/index.js';
import { CreateAgentSchema } from '@creature/shared';

describe('Agent creature variant persistence', () => {
  let dbManager: DatabaseManager;

  beforeEach(() => {
    dbManager = new DatabaseManager(':memory:');
    dbManager.open();
  });

  afterEach(() => {
    dbManager.close();
  });

  it('persists the chosen variant and defaults legacy agents to pudding', async () => {
    const repo = new SqliteAgentRepository(dbManager.getDb());

    const bloop = await repo.create({ id: 'a-bloop', name: 'Bloopy', variant: 'bloop' });
    expect(bloop.variant).toBe('bloop');
    expect((await repo.findById('a-bloop'))?.variant).toBe('bloop');

    // Created without a variant -> safe default
    const legacy = await repo.create({ id: 'a-legacy', name: 'Legacy' });
    expect(legacy.variant).toBe('pudding');

    // Simulate a pre-migration row with a corrupt/unknown value
    dbManager.getDb().prepare("UPDATE agents SET variant = 'banana' WHERE id = 'a-legacy'").run();
    expect((await repo.findById('a-legacy'))?.variant).toBe('pudding');

    const updated = await repo.update('a-legacy', { variant: 'sprout' });
    expect(updated?.variant).toBe('sprout');
  });

  it('validates variant on hire payloads (defaults to pudding, rejects unknown)', () => {
    expect(CreateAgentSchema.parse({ name: 'X' }).variant).toBe('pudding');
    expect(CreateAgentSchema.parse({ name: 'X', variant: 'chonk' }).variant).toBe('chonk');
    expect(CreateAgentSchema.safeParse({ name: 'X', variant: 'dragon' }).success).toBe(false);
  });
});
