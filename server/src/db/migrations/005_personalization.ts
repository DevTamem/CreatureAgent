import type Database from 'better-sqlite3';

export const migration005 = {
  version: 5,
  name: 'personalization',
  up: (db: Database.Database): void => {
    db.exec(`
      ALTER TABLE agents ADD COLUMN wearables TEXT;
      ALTER TABLE desks ADD COLUMN accessories TEXT;
    `);
  }
};
