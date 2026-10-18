import type Database from 'better-sqlite3';

export const migration003 = {
  version: 3,
  name: 'tasks_and_attempts',
  up: (db: Database.Database): void => {
    db.exec(`
      ALTER TABLE tasks ADD COLUMN prompt_snapshot TEXT;
      ALTER TABLE tasks ADD COLUMN preview_confirmed_at TEXT;
      ALTER TABLE tasks ADD COLUMN started_at TEXT;
      ALTER TABLE tasks ADD COLUMN completed_at TEXT;
      ALTER TABLE tasks ADD COLUMN result_metadata TEXT;

      ALTER TABLE attempts ADD COLUMN prompt_snapshot TEXT;
      ALTER TABLE attempts ADD COLUMN result_metadata TEXT;
    `);
  }
};

