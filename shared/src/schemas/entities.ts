import { z } from 'zod';
import { AgentIdSchema, DeskIdSchema, IdSchema } from './id.js';
import { IsoDateTimeSchema } from './timestamp.js';
import { GithubProviderModeSchema } from './github.js';
import { DeskAccessoriesSchema } from './personalization.js';

export * from './agent.js';

export const DeskPositionSchema = z.object({
  x: z.number(),
  y: z.number(),
  z: z.number()
});

export type DeskPosition = z.infer<typeof DeskPositionSchema>;

export const DeskSchema = z.object({
  id: DeskIdSchema,
  name: z.string().trim().min(1, 'Desk name cannot be empty'),
  position: DeskPositionSchema,
  rotation: z.number().default(0),
  assignedAgentId: AgentIdSchema.nullable().optional(),
  accessories: DeskAccessoriesSchema.optional(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema
});

export type Desk = z.infer<typeof DeskSchema>;

export * from './task.js';

export const WorkspaceRepositorySchema = z.object({
  id: IdSchema,
  name: z.string().trim().min(1, 'Repository name cannot be empty'),
  path: z.string().trim().min(1, 'Repository path cannot be empty'),
  owner: z.string().trim().min(1).nullable().optional(),
  repoName: z.string().trim().min(1).nullable().optional(),
  fullName: z.string().trim().min(1).nullable().optional(),
  htmlUrl: z.string().url().nullable().optional(),
  description: z.string().nullable().optional(),
  defaultBranch: z.string().trim().min(1).nullable().optional(),
  isPrivate: z.boolean().optional(),
  providerMode: GithubProviderModeSchema.optional(),
  verifiedAt: IsoDateTimeSchema.nullable().optional(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema
});

export type WorkspaceRepository = z.infer<typeof WorkspaceRepositorySchema>;
