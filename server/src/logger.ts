const SENSITIVE_KEY_PATTERNS = [
  /token/i,
  /authorization/i,
  /cookie/i,
  /secret/i,
  /password/i,
  /api[-_]?key/i,
  /credential/i
];

export function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY_PATTERNS.some((pattern) => pattern.test(key));
}

export function redactSensitiveData<T>(data: T): T {
  if (data === null || data === undefined) {
    return data;
  }

  if (typeof data === 'string') {
    // Redact bearer tokens if present in raw strings
    return data.replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]') as unknown as T;
  }

  if (Array.isArray(data)) {
    return data.map((item) => redactSensitiveData(item)) as unknown as T;
  }

  if (typeof data === 'object') {
    const copy: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
      if (isSensitiveKey(key)) {
        copy[key] = '[REDACTED]';
      } else {
        copy[key] = redactSensitiveData(value);
      }
    }
    return copy as T;
  }

  return data;
}

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEntry {
  level: LogLevel;
  message: string;
  timestamp: string;
  meta?: Record<string, unknown>;
  stack?: string;
}

export type LogSink = (entry: LogEntry) => void;

export class Logger {
  private levelPriority: Record<LogLevel, number> = {
    debug: 0,
    info: 1,
    warn: 2,
    error: 3
  };

  private currentLevel: LogLevel = 'info';
  private sink: LogSink;
  private silent: boolean = false;

  constructor(options: { level?: LogLevel; sink?: LogSink; silent?: boolean } = {}) {
    if (options.level) this.currentLevel = options.level;
    this.silent = options.silent ?? false;
    this.sink =
      options.sink ??
      ((entry: LogEntry) => {
        const metaStr = entry.meta ? ` ${JSON.stringify(entry.meta)}` : '';
        const stackStr = entry.stack ? `\n${entry.stack}` : '';
        const line = `[${entry.timestamp}] [${entry.level.toUpperCase()}] ${entry.message}${metaStr}${stackStr}`;
        if (entry.level === 'error') {
          console.error(line);
        } else if (entry.level === 'warn') {
          console.warn(line);
        } else {
          console.log(line);
        }
      });
  }

  public setSilent(silent: boolean): void {
    this.silent = silent;
  }

  public setLevel(level: LogLevel): void {
    this.currentLevel = level;
  }

  public setSink(sink: LogSink): void {
    this.sink = sink;
  }

  private shouldLog(level: LogLevel): boolean {
    if (this.silent) return false;
    return this.levelPriority[level] >= this.levelPriority[this.currentLevel];
  }

  private write(level: LogLevel, message: string, meta?: Record<string, unknown>, stack?: string): void {
    if (!this.shouldLog(level)) return;

    const entry: LogEntry = {
      level,
      message,
      timestamp: new Date().toISOString(),
      ...(meta !== undefined ? { meta: redactSensitiveData(meta) } : {}),
      ...(stack !== undefined ? { stack } : {})
    };

    this.sink(entry);
  }

  public debug(message: string, meta?: Record<string, unknown>): void {
    this.write('debug', message, meta);
  }

  public info(message: string, meta?: Record<string, unknown>): void {
    this.write('info', message, meta);
  }

  public warn(message: string, meta?: Record<string, unknown>): void {
    this.write('warn', message, meta);
  }

  public error(message: string, errorOrMeta?: unknown, meta?: Record<string, unknown>): void {
    let stack: string | undefined;
    let finalMeta: Record<string, unknown> | undefined = meta;

    if (errorOrMeta instanceof Error) {
      stack = errorOrMeta.stack;
      finalMeta = {
        errorMessage: errorOrMeta.message,
        errorName: errorOrMeta.name,
        ...meta
      };
    } else if (typeof errorOrMeta === 'object' && errorOrMeta !== null) {
      finalMeta = {
        ...(errorOrMeta as Record<string, unknown>),
        ...meta
      };
    } else if (errorOrMeta !== undefined) {
      finalMeta = {
        errorValue: String(errorOrMeta),
        ...meta
      };
    }

    this.write('error', message, finalMeta, stack);
  }
}

export const logger = new Logger({
  silent: (process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST)) && !process.env.DEBUG
});
