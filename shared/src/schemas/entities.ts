import { z } from 'zod';
import { AgentIdSchema, DeskIdSchema, IdSchema } from './id.js';
import { IsoDateTimeSchema } from './timestamp.js';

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
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema
});

export type Desk = z.infer<typeof DeskSchema>;

export * from './task.js';

export const WorkspaceRepositorySchema = z.object({
  id: IdSchema,
  name: z.string().trim().min(1, 'Repository name cannot be empty'),
  path: z.string().trim().min(1, 'Repository path cannot be empty'),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema
});

export type WorkspaceRepository = z.infer<typeof WorkspaceRepositorySchema>;

