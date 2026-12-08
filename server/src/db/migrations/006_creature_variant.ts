import type Database from 'better-sqlite3';

export const migration006 = {
  version: 6,
  name: 'creature_variant',
  up: (db: Database.Database): void => {
    // Existing agents safely default to the classic 'pudding' bean.
    db.exec(`
      ALTER TABLE agents ADD COLUMN variant TEXT NOT NULL DEFAULT 'pudding';
    `);
  }
};

