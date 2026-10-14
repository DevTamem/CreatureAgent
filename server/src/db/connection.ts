import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { runMigrations, type MigrationResult } from './migrations/runner.js';
import { logger } from '../logger.js';
import { DatabaseError } from './errors.js';

export interface DatabaseManagerOptions {
  dbPath: string;
  autoMigrate?: boolean;
}

export class DatabaseManager {
  private db: Database.Database | null = null;
  public readonly dbPath: string;
  private readonly autoMigrate: boolean;

  constructor(options: DatabaseManagerOptions | string) {
    if (typeof options === 'string') {
      this.dbPath = options;
      this.autoMigrate = true;
    } else {
      this.dbPath = options.dbPath;
      this.autoMigrate = options.autoMigrate ?? true;
    }
  }

  public open(): Database.Database {
    if (this.db && this.db.open) {
      return this.db;
    }

    try {
      if (this.dbPath !== ':memory:') {
        const dir = path.dirname(this.dbPath);
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true });
        }
      }

      this.db = new Database(this.dbPath);

      // Enforce relational integrity and configure performance pragmas
      this.db.pragma('foreign_keys = ON');
      this.db.pragma('busy_timeout = 5000');

      if (this.dbPath !== ':memory:') {
        this.db.pragma('journal_mode = WAL');
        this.db.pragma('synchronous = NORMAL');
      }

      logger.info(`Opened SQLite database at ${this.dbPath}`);

      if (this.autoMigrate) {
        this.migrate();
      }

      return this.db;
    } catch (err: unknown) {
      if (this.db && this.db.open) {
        try {
          this.db.close();
        } catch {
          // ignore
        }
        this.db = null;
      }
      const message = err instanceof Error ? err.message : String(err);
      logger.error(`Failed to initialize SQLite database at ${this.dbPath}: ${message}`, err);
      throw err instanceof DatabaseError ? err : new DatabaseError(`Failed to open database: ${message}`, err);
    }
  }

  public migrate(): MigrationResult {
    const db = this.getDb();
    const result = runMigrations(db);
    logger.info(
      `Database migrations completed: ${result.appliedCount} applied, current version: ${result.currentVersion}`
    );
    return result;
  }

  public getDb(): Database.Database {
    if (!this.db || !this.db.open) {
      throw new DatabaseError('Database is not open. Call open() first.');
    }
    return this.db;
  }

  public get isOpen(): boolean {
    return Boolean(this.db && this.db.open);
  }

  public close(): void {
    if (this.db && this.db.open) {
      try {
        this.db.close();
        logger.info(`Closed SQLite database at ${this.dbPath}`);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        logger.error(`Error closing SQLite database: ${message}`, err);
        throw new DatabaseError(`Error closing database: ${message}`, err);
      } finally {
        this.db = null;
      }
    }
  }
}

