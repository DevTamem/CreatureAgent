import { createServer } from './server.js';
import { logger } from './logger.js';

export async function main(): Promise<void> {
  try {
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

