import { describe, it, expect } from 'vitest';
import Database from 'better-sqlite3';
import { runMigrations } from './migrations/runner.js';
import type { Migration } from './migrations/index.js';
import { MigrationError } from './errors.js';

describe('SQLite Schema and Migrations (P02.1)', () => {
  it('clean DB migration test passes and initializes all required tables and indexes', () => {
    const db = new Database(':memory:');
    db.pragma('foreign_keys = ON');

    const result = runMigrations(db);

    expect(result.appliedCount).toBe(6);
    expect(result.currentVersion).toBe(6);
    expect(result.appliedVersions).toEqual([1, 2, 3, 4, 5, 6]);

    // Verify schema_migrations table contains version 1, 2, 3, 4, and 5
    const applied = db.prepare('SELECT version, name, applied_at FROM schema_migrations ORDER BY version ASC').all() as Array<{
      version: number;
      name: string;
      applied_at: string;
    }>;
    expect(applied).toHaveLength(6);
    expect(applied[0].version).toBe(1);
    expect(applied[0].name).toBe('initial_schema');
    expect(applied[1].version).toBe(2);
    expect(applied[1].name).toBe('agent_domain');
    expect(applied[2].version).toBe(3);
    expect(applied[2].name).toBe('tasks_and_attempts');
    expect(applied[3].version).toBe(4);
    expect(applied[3].name).toBe('github_integration');
    expect(applied[4].version).toBe(5);
    expect(applied[4].name).toBe('personalization');
    expect(applied[5].version).toBe(6);
    expect(applied[5].name).toBe('creature_variant');

    // Existing agents default safely to the 'pudding' variant
    const agentCols = db.prepare('PRAGMA table_info(agents)').all() as Array<{
      name: string;
      dflt_value: string | null;
    }>;
    expect(agentCols.find((c) => c.name === 'variant')?.dflt_value).toBe("'pudding'");

    // Verify all required tables exist
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name ASC")
      .all() as Array<{ name: string }>;
    const tableNames = tables.map((t) => t.name);

    expect(tableNames).toContain('schema_migrations');
    expect(tableNames).toContain('settings');
    expect(tableNames).toContain('agents');
    expect(tableNames).toContain('desks');
    expect(tableNames).toContain('repositories');
    expect(tableNames).toContain('tasks');
    expect(tableNames).toContain('attempts');

    // Verify indexes exist
    const indexes = db
      .prepare("SELECT name FROM sqlite_master WHERE type='index'")
      .all() as Array<{ name: string }>;
    const indexNames = indexes.map((i) => i.name);

    expect(indexNames).toContain('idx_agents_desk');
    expect(indexNames).toContain('idx_agents_desk_unique');
    expect(indexNames).toContain('idx_tasks_status');
    expect(indexNames).toContain('idx_tasks_agent');
    expect(indexNames).toContain('idx_tasks_repository');
    expect(indexNames).toContain('idx_attempts_task');

    db.close();
  });

  it('running migrations is idempotent and skips already applied migrations', () => {
    const db = new Database(':memory:');
    const firstRun = runMigrations(db);
    expect(firstRun.appliedCount).toBe(6);

    const secondRun = runMigrations(db);
    expect(secondRun.appliedCount).toBe(0);
    expect(secondRun.currentVersion).toBe(6);
    expect(secondRun.appliedVersions).toEqual([]);

    db.close();
  });

  it('fails clearly and rolls back transaction when a migration encounters an error', () => {
    const db = new Database(':memory:');

    const faultyMigrations: Migration[] = [
      {
        version: 1,
        name: 'valid_migration',
        up: (database: Database.Database) => {
          database.exec('CREATE TABLE temp_table (id TEXT PRIMARY KEY);');
        }
      },
      {
        version: 2,
        name: 'broken_migration',
        up: (database: Database.Database) => {
          // Syntax error or invalid SQL statement
          database.exec('INVALID SQL STATEMENT HERE;');
        }
      }
    ];

    expect(() => runMigrations(db, faultyMigrations)).toThrow(MigrationError);

    // Verify version 1 was committed before version 2 failed
    const applied = db
      .prepare('SELECT version FROM schema_migrations')
      .all() as Array<{ version: number }>;
    expect(applied.map((r) => r.version)).toEqual([1]);

    // Verify failed migration version 2 was NOT recorded
    const maxVersionRow = db
      .prepare('SELECT MAX(version) as maxVersion FROM schema_migrations')
      .get() as { maxVersion: number };
    expect(maxVersionRow.maxVersion).toBe(1);

    db.close();
  });
});
