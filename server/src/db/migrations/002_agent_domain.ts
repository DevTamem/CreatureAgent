import type Database from 'better-sqlite3';

export const migration002 = {
  version: 2,
  name: 'agent_domain',
  up: (db: Database.Database): void => {
    db.exec(`
      ALTER TABLE agents ADD COLUMN species_id TEXT NOT NULL DEFAULT 'default';
      ALTER TABLE agents ADD COLUMN appearance_id TEXT NOT NULL DEFAULT 'default';
      ALTER TABLE agents ADD COLUMN profile_id TEXT NOT NULL DEFAULT 'mock';
      ALTER TABLE agents ADD COLUMN workspace TEXT NOT NULL DEFAULT './workspaces/default';
      ALTER TABLE agents ADD COLUMN repository_id TEXT REFERENCES repositories(id) ON DELETE SET NULL;
      ALTER TABLE agents ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
      ALTER TABLE agents ADD COLUMN archived_at TEXT;

      CREATE UNIQUE INDEX IF NOT EXISTS idx_agents_desk_unique ON agents(desk_id)
        WHERE desk_id IS NOT NULL AND archived_at IS NULL;
    `);
  }
};

