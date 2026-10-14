import type Database from 'better-sqlite3';
import { MigrationError } from '../errors.js';
import { migrations as defaultMigrations, type Migration } from './index.js';

export interface MigrationResult {
  appliedCount: number;
  appliedVersions: number[];
  currentVersion: number;
}

export function runMigrations(
  db: Database.Database,
  migrationList: Migration[] = defaultMigrations
): MigrationResult {
  // Ensure schema_migrations table exists
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  // Get already applied versions using parameterized query
  const getAppliedStmt = db.prepare('SELECT version FROM schema_migrations ORDER BY version ASC');
  const appliedRows = getAppliedStmt.all() as Array<{ version: number }>;
  const appliedVersionsSet = new Set(appliedRows.map((r) => r.version));

  // Sort migrations by version ascending
  const sortedMigrations = [...migrationList].sort((a, b) => a.version - b.version);

  const insertMigrationStmt = db.prepare(
    'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)'
  );

  const appliedVersions: number[] = [];

  for (const migration of sortedMigrations) {
    if (appliedVersionsSet.has(migration.version)) {
      continue;
    }

    // Execute migration and record in schema_migrations within a transaction
    try {
      const executeMigrationTx = db.transaction(() => {
        migration.up(db);
        insertMigrationStmt.run(
          migration.version,
          migration.name,
          new Date().toISOString()
        );
      });

      executeMigrationTx();
      appliedVersions.push(migration.version);
      appliedVersionsSet.add(migration.version);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      throw new MigrationError(migration.version, migration.name, message, err);
    }
  }

  const maxVersionRow = db
    .prepare('SELECT MAX(version) as maxVersion FROM schema_migrations')
    .get() as { maxVersion: number | null } | undefined;

  const currentVersion = maxVersionRow?.maxVersion ?? 0;

  return {
    appliedCount: appliedVersions.length,
    appliedVersions,
    currentVersion
  };
}

