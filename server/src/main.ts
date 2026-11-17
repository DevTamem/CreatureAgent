import fs from 'node:fs';
import path from 'node:path';
import { createServer } from './server.js';
import { loadOptionalEnvFile } from './db/cli.js';
import { logger } from './logger.js';

export async function main(): Promise<void> {
  try {
    loadOptionalEnvFile();
    const defaultWorkspace = path.resolve('./workspaces/default');
    if (!fs.existsSync(defaultWorkspace)) {
      fs.mkdirSync(defaultWorkspace, { recursive: true });
    }

    const server = createServer();
    server.setupSignalHandlers();

    const { host, port } = await server.start();
    logger.info(`AI Creature Office backend running at http://${host}:${port}`);
  } catch (err) {
    logger.error('Fatal startup error in Creature Office backend', err);
    process.exit(1);
  }
}

// Automatically start if executed as the main module
if (process.argv[1] && (process.argv[1].endsWith('main.ts') || process.argv[1].endsWith('main.js'))) {
  main();
}

