import type Database from 'better-sqlite3';

export const migration004 = {
  version: 4,
  name: 'github_integration',
  up: (db: Database.Database): void => {
    db.exec(`
      ALTER TABLE repositories ADD COLUMN owner TEXT;
      ALTER TABLE repositories ADD COLUMN repo_name TEXT;
      ALTER TABLE repositories ADD COLUMN full_name TEXT;
      ALTER TABLE repositories ADD COLUMN html_url TEXT;
      ALTER TABLE repositories ADD COLUMN description TEXT;
      ALTER TABLE repositories ADD COLUMN default_branch TEXT;
      ALTER TABLE repositories ADD COLUMN is_private INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE repositories ADD COLUMN provider_mode TEXT NOT NULL DEFAULT 'mock';
      ALTER TABLE repositories ADD COLUMN verified_at TEXT;

      ALTER TABLE tasks ADD COLUMN external_issue_id TEXT;
      ALTER TABLE tasks ADD COLUMN issue_number INTEGER;
      ALTER TABLE tasks ADD COLUMN issue_url TEXT;

      CREATE INDEX IF NOT EXISTS idx_repositories_full_name ON repositories(full_name);
      CREATE INDEX IF NOT EXISTS idx_tasks_external_issue ON tasks(external_issue_id);
    `);
  }
};

