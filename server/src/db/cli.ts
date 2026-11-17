import fs from 'node:fs';
import path from 'node:path';
import { loadConfig } from '../config.js';
import { DatabaseManager } from './connection.js';
import { SqliteConfigRepository } from '../repositories/sqlite/configRepository.js';
import { SqliteDeskRepository } from '../repositories/sqlite/deskRepository.js';
import { ConfigService } from '../services/configService.js';
import { ensureDefaultDesks } from '../routes/deskRoutes.js';
import { logger } from '../logger.js';

export function loadOptionalEnvFile(): void {
  if (process.env.NODE_ENV === 'test') {
    return;
  }
  const candidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), '..', '.env')
  ];
  for (const envPath of candidates) {
    if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
      try {
        process.loadEnvFile(envPath);
      } catch {
        // Ignore optional .env parse errors if already configured via environment
      }
      break;
    }
  }
}

export async function runDatabaseCli(
  action: 'migrate' | 'reset',
  customDbPath?: string
): Promise<{ dbPath: string; currentVersion: number; appliedCount: number }> {
  loadOptionalEnvFile();
  const config = loadConfig();
  const dbPath = customDbPath ?? config.databasePath;

  if (action === 'reset' && dbPath !== ':memory:') {
    const resolvedDb = path.resolve(dbPath);
    for (const suffix of ['', '-wal', '-shm']) {
      const target = `${resolvedDb}${suffix}`;
      if (fs.existsSync(target)) {
        fs.rmSync(target, { force: true });
      }
    }
    logger.info(`Reset SQLite database files at ${dbPath}`);
  }

  const dbManager = new DatabaseManager({ dbPath, autoMigrate: false });
  dbManager.open();

  try {
    const migrationResult = dbManager.migrate();
    const db = dbManager.getDb();

    const configRepo = new SqliteConfigRepository(db);
    const configService = new ConfigService(configRepo);
    const publicConfig = await configService.getPublicConfig();

    const deskRepo = new SqliteDeskRepository(db);
    await ensureDefaultDesks(deskRepo);

    // Ensure default workspace directory exists on disk for out-of-the-box agent runs
    const firstRoot = publicConfig.allowedWorkspaceRoots[0] ?? './workspaces';
    const defaultWorkspaceDir = path.resolve(firstRoot, 'default');
    if (!fs.existsSync(defaultWorkspaceDir)) {
      fs.mkdirSync(defaultWorkspaceDir, { recursive: true });
    }

    return {
      dbPath,
      currentVersion: migrationResult.currentVersion,
      appliedCount: migrationResult.appliedCount
    };
  } finally {
    dbManager.close();
  }
}

if (
  process.argv[1] &&
  (process.argv[1].endsWith('cli.ts') || process.argv[1].endsWith('cli.js'))
) {
  const rawArg = process.argv[2]?.trim().toLowerCase();
  const action: 'migrate' | 'reset' = rawArg === 'reset' ? 'reset' : 'migrate';
  runDatabaseCli(action)
    .then((res) => {
      logger.info(
        `Database ${action} finished for ${res.dbPath} (version: ${res.currentVersion}, applied: ${res.appliedCount})`
      );
    })
    .catch((err) => {
      logger.error(`Database ${action} failed`, err);
      process.exit(1);
    });
}
