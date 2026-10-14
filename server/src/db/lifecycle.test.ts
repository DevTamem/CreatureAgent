import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { DatabaseManager } from './connection.js';
import { DatabaseError } from './errors.js';

describe('Database Lifecycle and Foreign Keys (P02.2)', () => {
  let tempDir: string | null = null;

  afterEach(() => {
    if (tempDir && fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
      tempDir = null;
    }
  });

  it('handles first run by creating directories and initializing database and migrations', () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'creature-db-test-'));
    const dbPath = path.join(tempDir, 'subfolder', 'test_office.db');

    const dbManager = new DatabaseManager(dbPath);
    expect(dbManager.isOpen).toBe(false);

    const db = dbManager.open();
    expect(dbManager.isOpen).toBe(true);
    expect(fs.existsSync(dbPath)).toBe(true);

    // Verify foreign keys pragma is ON
    const fkPragma = db.pragma('foreign_keys', { simple: true });
    expect(fkPragma).toBe(1);

    // Verify WAL journal mode on disk
    const journalMode = db.pragma('journal_mode', { simple: true });
    expect(journalMode).toBe('wal');

    dbManager.close();
    expect(dbManager.isOpen).toBe(false);
  });

  it('enforces relational integrity via foreign key constraints', () => {
    const dbManager = new DatabaseManager(':memory:');
    const db = dbManager.open();

    // Verify inserting an attempt for a non-existent task fails due to foreign key constraint
    expect(() => {
      db.prepare(`
        INSERT INTO attempts (id, task_id, status, started_at)
        VALUES ('attempt-1', 'non-existent-task-id', 'starting', '2026-10-14T19:00:00.000Z')
      `).run();
    }).toThrow(/FOREIGN KEY/i);

    // Create a real task and then an attempt succeeds
    db.prepare(`
      INSERT INTO tasks (id, title, status, created_at, updated_at)
      VALUES ('task-1', 'Test task', 'pending', '2026-10-14T19:00:00.000Z', '2026-10-14T19:00:00.000Z')
    `).run();

    expect(() => {
      db.prepare(`
        INSERT INTO attempts (id, task_id, status, started_at)
        VALUES ('attempt-1', 'task-1', 'starting', '2026-10-14T19:00:00.000Z')
      `).run();
    }).not.toThrow();

    dbManager.close();
  });

  it('preserves data across restart/re-open', () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'creature-persist-test-'));
    const dbPath = path.join(tempDir, 'persist.db');

    // First session: open and insert
    const manager1 = new DatabaseManager(dbPath);
    const db1 = manager1.open();
    db1.prepare(`
      INSERT INTO tasks (id, title, status, created_at, updated_at)
      VALUES ('task-persist-1', 'Persisted Task', 'pending', '2026-10-14T19:00:00.000Z', '2026-10-14T19:00:00.000Z')
    `).run();
    manager1.close();

    // Second session: re-open and verify data exists
    const manager2 = new DatabaseManager(dbPath);
    const db2 = manager2.open();
    const row = db2.prepare('SELECT title FROM tasks WHERE id = ?').get('task-persist-1') as {
      title: string;
    };
    expect(row).toBeDefined();
    expect(row.title).toBe('Persisted Task');
    manager2.close();
  });

  it('fails clearly when attempting to getDb before open()', () => {
    const dbManager = new DatabaseManager(':memory:');
    expect(() => dbManager.getDb()).toThrow(DatabaseError);
  });
});
