import { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { type ServerConfig } from './config.js';
import { logger } from './logger.js';

export function setupSocketServer(
  httpServer: HttpServer,
  config: ServerConfig
): SocketIOServer {
  const isOriginAllowed = (origin: string | undefined): boolean => {
    if (!origin) return true; // non-browser clients may not send origin
    if (config.corsOrigins.includes('*')) return true;
    return config.corsOrigins.includes(origin);
  };

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (isOriginAllowed(origin)) {
          callback(null, true);
        } else {
          callback(new Error('Origin not allowed by CORS'));
        }
      },
      methods: ['GET', 'POST'],
      credentials: true
    },
    allowRequest: (req, callback) => {
      const origin = req.headers.origin;
      if (origin && !isOriginAllowed(origin)) {
        logger.warn(`Socket connection rejected: unauthorized origin "${origin}"`, {
          origin,
          allowedOrigins: config.corsOrigins
        });
        return callback(null, false);
      }
      callback(null, true);
    }
  });

  io.on('connection', (socket: Socket) => {
    logger.info(`Socket client connected: ${socket.id}`, {
      socketId: socket.id,
      transport: socket.conn.transport.name,
      remoteAddress: socket.handshake.address,
      origin: socket.handshake.headers.origin
    });

    socket.on('ping', (ack) => {
      if (typeof ack === 'function') {
        ack({ pong: true, timestamp: Date.now() });
      } else {
        socket.emit('pong', { timestamp: Date.now() });
      }
    });

    socket.on('disconnect', (reason) => {
      logger.info(`Socket client disconnected: ${socket.id}`, {
        socketId: socket.id,
        reason
      });
    });
  });

  return io;
}

