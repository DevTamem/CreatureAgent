import { z } from 'zod';
import { AgentIdSchema, TaskIdSchema, DeskIdSchema, IdSchema } from './id.js';
import { AgentStatusSchema, TaskStatusSchema } from './status.js';
import { IsoDateTimeSchema } from './timestamp.js';

export const AgentSchema = z.object({
  id: AgentIdSchema,
  name: z.string().trim().min(1, 'Agent name cannot be empty'),
  role: z.string().trim().min(1, 'Agent role cannot be empty'),
  status: AgentStatusSchema,
  deskId: DeskIdSchema.nullable().optional(),
  metadata: z.record(z.unknown()).optional(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema
});

export type Agent = z.infer<typeof AgentSchema>;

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

export const TaskSchema = z.object({
  id: TaskIdSchema,
  title: z.string().trim().min(1, 'Task title cannot be empty'),
  description: z.string().default(''),
  status: TaskStatusSchema,
  assignedAgentId: AgentIdSchema.nullable().optional(),
  repositoryId: IdSchema.nullable().optional(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema
});

export type Task = z.infer<typeof TaskSchema>;

export const TaskAttemptSchema = z.object({
  id: IdSchema,
  taskId: TaskIdSchema,
  agentId: AgentIdSchema.nullable().optional(),
  status: z.string().min(1),
  startedAt: IsoDateTimeSchema,
  endedAt: IsoDateTimeSchema.nullable().optional(),
  exitCode: z.number().int().nullable().optional(),
  errorMessage: z.string().nullable().optional()
});

export type TaskAttempt = z.infer<typeof TaskAttemptSchema>;

export const WorkspaceRepositorySchema = z.object({
  id: IdSchema,
  name: z.string().trim().min(1, 'Repository name cannot be empty'),
  path: z.string().trim().min(1, 'Repository path cannot be empty'),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema
});

export type WorkspaceRepository = z.infer<typeof WorkspaceRepositorySchema>;

