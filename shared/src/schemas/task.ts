import { z } from 'zod';
import { AgentIdSchema, IdSchema, TaskIdSchema } from './id.js';
import { TaskStatusSchema, type TaskStatus } from './status.js';
import { IsoDateTimeSchema } from './timestamp.js';

export const TaskAttemptStatusSchema = z.enum([
  'running',
  'completed',
  'failed',
  'cancelled',
  'interrupted'
]);

export type TaskAttemptStatus = z.infer<typeof TaskAttemptStatusSchema>;

export const TaskSchema = z.object({
  id: TaskIdSchema,
  title: z.string().trim().min(1, 'Task title cannot be empty').max(200, 'Task title cannot exceed 200 characters'),
  description: z.string().default(''),
  status: TaskStatusSchema.default('pending'),
  assignedAgentId: AgentIdSchema.nullable().optional(),
  repositoryId: IdSchema.nullable().optional(),
  externalIssueId: z.string().trim().min(1).nullable().optional(),
  issueNumber: z.number().int().positive().nullable().optional(),
  issueUrl: z.string().url().nullable().optional(),
  promptSnapshot: z.string().nullable().optional(),
  previewConfirmedAt: IsoDateTimeSchema.nullable().optional(),
  startedAt: IsoDateTimeSchema.nullable().optional(),
  completedAt: IsoDateTimeSchema.nullable().optional(),
  resultMetadata: z.record(z.string(), z.unknown()).nullable().optional(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema
});

export type Task = z.infer<typeof TaskSchema>;

export const TaskAttemptSchema = z.object({
  id: IdSchema,
  taskId: TaskIdSchema,
  agentId: AgentIdSchema.nullable().optional(),
  status: z.string().min(1),
  promptSnapshot: z.string().nullable().optional(),
  startedAt: IsoDateTimeSchema,
  endedAt: IsoDateTimeSchema.nullable().optional(),
  exitCode: z.number().int().nullable().optional(),
  errorMessage: z.string().nullable().optional(),
  resultMetadata: z.record(z.string(), z.unknown()).nullable().optional()
});

export type TaskAttempt = z.infer<typeof TaskAttemptSchema>;

export const CreateTaskSchema = z.object({
  id: TaskIdSchema.optional(),
  title: z.string().trim().min(1, 'Task title cannot be empty').max(200, 'Task title cannot exceed 200 characters'),
  description: z.string().optional().default(''),
  assignedAgentId: AgentIdSchema.nullable().optional(),
  repositoryId: IdSchema.nullable().optional(),
  externalIssueId: z.string().trim().min(1).nullable().optional(),
  issueNumber: z.number().int().positive().nullable().optional(),
  issueUrl: z.string().url().nullable().optional()
});

export type CreateTaskDto = z.input<typeof CreateTaskSchema>;
export type CreateTaskPayload = z.output<typeof CreateTaskSchema>;

export const UpdateTaskSchema = z
  .object({
    title: z.string().trim().min(1, 'Task title cannot be empty').max(200, 'Task title cannot exceed 200 characters').optional(),
    description: z.string().optional(),
    status: TaskStatusSchema.optional(),
    assignedAgentId: AgentIdSchema.nullable().optional(),
    repositoryId: IdSchema.nullable().optional(),
    externalIssueId: z.string().trim().min(1).nullable().optional(),
    issueNumber: z.number().int().positive().nullable().optional(),
    issueUrl: z.string().url().nullable().optional(),
    promptSnapshot: z.string().nullable().optional(),
    previewConfirmedAt: IsoDateTimeSchema.nullable().optional(),
    startedAt: IsoDateTimeSchema.nullable().optional(),
    completedAt: IsoDateTimeSchema.nullable().optional(),
    resultMetadata: z.record(z.string(), z.unknown()).nullable().optional()
  })
  .strict();

export type UpdateTaskDto = z.infer<typeof UpdateTaskSchema>;

export const AssignTaskSchema = z.object({
  agentId: AgentIdSchema.nullable()
});

export type AssignTaskDto = z.infer<typeof AssignTaskSchema>;

export const ConfirmPromptSchema = z.object({
  promptSnapshot: z.string().optional()
});

export type ConfirmPromptDto = z.infer<typeof ConfirmPromptSchema>;

export const TaskPromptPreviewResponseSchema = z.object({
  taskId: TaskIdSchema,
  prompt: z.string(),
  previewGeneratedAt: IsoDateTimeSchema
});

export type TaskPromptPreviewResponse = z.infer<typeof TaskPromptPreviewResponseSchema>;

export const ExecuteTaskSchema = z.object({
  mockScenario: z.enum([
    'default',
    'welcome',
    'controlled_output',
    'input_echo',
    'needs_input',
    'success',
    'nonzero_exit',
    'startup_failure',
    'crash'
  ]).optional(),
  mockOptions: z.record(z.string(), z.unknown()).optional()
});

export type ExecuteTaskDto = z.infer<typeof ExecuteTaskSchema>;

export interface TaskFilter {
  status?: TaskStatus;
  assignedAgentId?: string;
  repositoryId?: string;
}


