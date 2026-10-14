import type Database from 'better-sqlite3';
import { AppConfigSchema, type AppConfig } from '@creature/shared';
import type { IConfigRepository } from '../interfaces.js';
import { DatabaseError } from '../../db/errors.js';

export const CURRENT_CONFIG_SCHEMA_VERSION = 1;

export function migrateConfigData(raw: Record<string, unknown>): AppConfig {
  const version = typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 0;

  const currentData = { ...raw };

  // Future migration hooks can modify currentData when versions advance
  if (version < 1) {
    currentData.schemaVersion = 1;
  }

  return AppConfigSchema.parse(currentData);
}

export class SqliteConfigRepository implements IConfigRepository {
  private static readonly CONFIG_KEY = 'app_config';

  constructor(private readonly db: Database.Database) {}

  public async getConfig(): Promise<AppConfig> {
    try {
      const stmt = this.db.prepare(
        'SELECT value, version, updated_at FROM settings WHERE key = ?'
      );
      const row = stmt.get(SqliteConfigRepository.CONFIG_KEY) as
        | { value: string; version: number; updated_at: string }
        | undefined;

      if (!row) {
        // First run: initialize with safe defaults
        const defaultConfig = AppConfigSchema.parse({
          schemaVersion: CURRENT_CONFIG_SCHEMA_VERSION,
          updatedAt: new Date().toISOString()
        });
        await this.saveConfig(defaultConfig);
        return defaultConfig;
      }

      let parsedJson: Record<string, unknown>;
      try {
        parsedJson = JSON.parse(row.value) as Record<string, unknown>;
      } catch (err) {
        throw new DatabaseError('Failed to parse config JSON from settings table', err);
      }

      const migrated = migrateConfigData(parsedJson);

      // If version was upgraded during migration, persist the updated config
      if (row.version < CURRENT_CONFIG_SCHEMA_VERSION) {
        await this.saveConfig(migrated);
      }

      return migrated;
    } catch (err: unknown) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError(
        `Failed to retrieve configuration: ${err instanceof Error ? err.message : String(err)}`,
        err
      );
    }
  }

  public async saveConfig(config: AppConfig): Promise<AppConfig> {
    try {
      const validated = AppConfigSchema.parse({
        ...config,
        schemaVersion: CURRENT_CONFIG_SCHEMA_VERSION,
        updatedAt: config.updatedAt ?? new Date().toISOString()
      });

      const jsonStr = JSON.stringify(validated);
      const stmt = this.db.prepare(`
        INSERT INTO settings (key, value, version, updated_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET
          value = excluded.value,
          version = excluded.version,
          updated_at = excluded.updated_at
      `);

      stmt.run(
        SqliteConfigRepository.CONFIG_KEY,
        jsonStr,
        validated.schemaVersion,
        validated.updatedAt
      );

      return validated;
    } catch (err: unknown) {
      throw new DatabaseError(
        `Failed to persist configuration: ${err instanceof Error ? err.message : String(err)}`,
        err
      );
    }
  }
}
