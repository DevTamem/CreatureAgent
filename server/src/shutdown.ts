import { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { logger } from './logger.js';

export type CleanupHookFn = () => Promise<void> | void;

export interface CleanupHook {
  name: string;
  fn: CleanupHookFn;
}

export class GracefulShutdownManager {
  private isShuttingDown = false;
  private shutdownPromise: Promise<void> | null = null;
  private hooks: CleanupHook[] = [];
  private signalListeners: Array<{ signal: NodeJS.Signals; handler: () => void }> = [];

  constructor(
    private httpServer: HttpServer,
    private io?: SocketIOServer
  ) {}

  public setSocketServer(io: SocketIOServer): void {
    this.io = io;
  }

  public registerCleanupHook(name: string, fn: CleanupHookFn): void {
    this.hooks.push({ name, fn });
  }

  public getIsShuttingDown(): boolean {
    return this.isShuttingDown;
  }

  public async shutdown(signal?: string): Promise<void> {
    if (this.shutdownPromise) {
      return this.shutdownPromise;
    }

    this.isShuttingDown = true;
    logger.info(`Initiating graceful shutdown${signal ? ` (signal: ${signal})` : ''}...`);

    this.shutdownPromise = (async () => {
      // 1. Disconnect and close Socket.IO server if active
      if (this.io) {
        try {
          logger.debug('Closing Socket.IO connections...');
          this.io.disconnectSockets(true);
          await new Promise<void>((resolve) => {
            this.io?.close(() => resolve());
          });
          logger.debug('Socket.IO closed cleanly.');
        } catch (err) {
          logger.error('Error closing Socket.IO', err);
        }
      }

      // 2. Stop accepting HTTP requests and close HTTP server
      if (this.httpServer.listening) {
        try {
          logger.debug('Stopping HTTP server from accepting new requests...');
          await new Promise<void>((resolve, reject) => {
            this.httpServer.close((err) => {
              if (err && (err as NodeJS.ErrnoException).code !== 'ERR_SERVER_NOT_RUNNING') {
                return reject(err);
              }
              resolve();
            });
          });
          logger.debug('HTTP server closed cleanly.');
        } catch (err) {
          logger.error('Error closing HTTP server', err);
        }
      }

      // 3. Execute registered cleanup hooks (DB, process adapters, etc.)
      for (const hook of this.hooks) {
        try {
          logger.debug(`Executing cleanup hook: ${hook.name}`);
          await hook.fn();
          logger.debug(`Cleanup hook finished: ${hook.name}`);
        } catch (err) {
          logger.error(`Error executing cleanup hook ${hook.name}`, err);
        }
      }

      logger.info('Graceful shutdown completed.');
    })();

    return this.shutdownPromise;
  }

  public setupSignalHandlers(): () => void {
    const handleSignal = (signal: NodeJS.Signals) => {
      if (this.isShuttingDown) {
        logger.warn(`Received second ${signal}, forcing immediate exit.`);
        process.exit(1);
      }

      this.shutdown(signal)
        .then(() => {
          if (process.env.NODE_ENV !== 'test') {
            process.exit(0);
          }
        })
        .catch((err) => {
          logger.error(`Shutdown failure on ${signal}`, err);
          if (process.env.NODE_ENV !== 'test') {
            process.exit(1);
          }
        });
    };

    const sigintHandler = () => handleSignal('SIGINT');
    const sigtermHandler = () => handleSignal('SIGTERM');

    process.on('SIGINT', sigintHandler);
    process.on('SIGTERM', sigtermHandler);

    this.signalListeners.push(
      { signal: 'SIGINT', handler: sigintHandler },
      { signal: 'SIGTERM', handler: sigtermHandler }
    );

    return () => this.removeSignalHandlers();
  }

  public removeSignalHandlers(): void {
    for (const { signal, handler } of this.signalListeners) {
      process.removeListener(signal, handler);
    }
    this.signalListeners = [];
  }
}

