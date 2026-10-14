import { z } from 'zod';

export const ServerConfigSchema = z.object({
  host: z
    .string()
    .trim()
    .min(1, 'Host cannot be empty')
    .default('127.0.0.1'),
  port: z.coerce
    .number()
    .int('Port must be an integer')
    .min(0, 'Port must be between 0 and 65535')
    .max(65535, 'Port must be between 0 and 65535')
    .default(3001),
  databasePath: z
    .string()
    .trim()
    .min(1, 'Database path cannot be empty')
    .default('./data/creature_office.db'),
  corsOrigins: z
    .array(
      z.string().refine(
        (val) => {
          if (val === '*') return true;
          try {
            const url = new URL(val);
            return url.protocol === 'http:' || url.protocol === 'https:';
          } catch {
            return false;
          }
        },
        { message: 'CORS origin must be a valid http/https URL or "*"' }
      )
    )
    .min(1, 'At least one CORS origin must be provided')
    .default(['http://localhost:5173', 'http://127.0.0.1:5173']),
  nodeEnv: z
    .enum(['development', 'production', 'test'])
    .default('development')
});

export type ServerConfig = z.infer<typeof ServerConfigSchema>;

export class ConfigValidationError extends Error {
  public readonly issues: z.ZodIssue[];

  constructor(issues: z.ZodIssue[]) {
    const formatted = issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(', ');
    super(`Invalid server configuration: ${formatted}`);
    this.name = 'ConfigValidationError';
    this.issues = issues;
  }
}

export function validateConfig(raw: unknown): ServerConfig {
  const result = ServerConfigSchema.safeParse(raw);
  if (!result.success) {
    throw new ConfigValidationError(result.error.issues);
  }
  return result.data;
}

export function parseCorsOrigins(rawEnv?: string): string[] | undefined {
  if (!rawEnv) return undefined;
  return rawEnv
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function loadConfig(overrides: Partial<ServerConfig> = {}): ServerConfig {
  const envConfig: Record<string, unknown> = {};

  if (process.env.HOST !== undefined) {
    envConfig.host = process.env.HOST;
  }
  if (process.env.PORT !== undefined) {
    envConfig.port = process.env.PORT;
  }
  const rawDbUrl = process.env.DATABASE_PATH ?? process.env.DATABASE_URL;
  if (rawDbUrl !== undefined) {
    envConfig.databasePath = rawDbUrl.startsWith('file:') ? rawDbUrl.slice(5) : rawDbUrl;
  }
  if (process.env.CORS_ORIGINS !== undefined) {
    envConfig.corsOrigins = parseCorsOrigins(process.env.CORS_ORIGINS);
  }
  if (process.env.NODE_ENV !== undefined) {
    envConfig.nodeEnv = process.env.NODE_ENV;
  }

  const merged = {
    ...envConfig,
    ...overrides
  };

  return validateConfig(merged);
}
