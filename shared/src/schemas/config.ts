import { z } from 'zod';
import { IsoDateTimeSchema } from './timestamp.js';

export const AppConfigSchema = z.object({
  schemaVersion: z.number().int().min(1).default(1),
  officeName: z.string().trim().min(1, 'Office name cannot be empty').default('AI Creature Office'),
  allowedWorkspaceRoots: z
    .array(z.string().trim().min(1))
    .min(1, 'At least one workspace root must be specified')
    .default(['./workspaces']),
  maxConcurrentProcesses: z.number().int().min(1).max(32).default(4),
  terminalBufferMaxLines: z.number().int().min(100).max(10000).default(1000),
  defaultAgentModel: z.string().trim().min(1).default('mock'),
  githubToken: z.string().trim().min(1).optional(),
  updatedAt: IsoDateTimeSchema.optional()
});

export type AppConfig = z.infer<typeof AppConfigSchema>;

export const PublicAppConfigSchema = z.object({
  schemaVersion: z.number().int().min(1),
  officeName: z.string().trim().min(1),
  allowedWorkspaceRoots: z.array(z.string().trim().min(1)),
  maxConcurrentProcesses: z.number().int().min(1).max(32),
  terminalBufferMaxLines: z.number().int().min(100).max(10000),
  defaultAgentModel: z.string().trim().min(1),
  hasGithubToken: z.boolean(),
  updatedAt: IsoDateTimeSchema
});

export type PublicAppConfig = z.infer<typeof PublicAppConfigSchema>;

export const UpdateAppConfigSchema = z
  .object({
    officeName: z.string().trim().min(1, 'Office name cannot be empty').optional(),
    allowedWorkspaceRoots: z
      .array(z.string().trim().min(1))
      .min(1, 'At least one workspace root must be specified')
      .optional(),
    maxConcurrentProcesses: z.number().int().min(1).max(32).optional(),
    terminalBufferMaxLines: z.number().int().min(100).max(10000).optional(),
    defaultAgentModel: z.string().trim().min(1).optional(),
    githubToken: z.string().trim().optional()
  })
  .strict();

export type UpdateAppConfig = z.infer<typeof UpdateAppConfigSchema>;

export function sanitizeConfig(config: AppConfig): PublicAppConfig {
  return {
    schemaVersion: config.schemaVersion,
    officeName: config.officeName,
    allowedWorkspaceRoots: config.allowedWorkspaceRoots,
    maxConcurrentProcesses: config.maxConcurrentProcesses,
    terminalBufferMaxLines: config.terminalBufferMaxLines,
    defaultAgentModel: config.defaultAgentModel,
    hasGithubToken: Boolean(config.githubToken && config.githubToken.length > 0),
    updatedAt: config.updatedAt ?? new Date().toISOString()
  };
}

