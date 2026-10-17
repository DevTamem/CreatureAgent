import { z } from 'zod';
import { AgentIdSchema, DeskIdSchema, IdSchema, SessionIdSchema, TaskIdSchema } from './id.js';
import { AgentStatusSchema, ProcessStatusSchema } from './status.js';
import { IsoDateTimeSchema } from './timestamp.js';

export const APPROVED_PROFILE_IDS = [
  'mock',
  'antigravity',
  'gemini-cli',
  'claude-code',
  'aider',
  'codex'
] as const;

export const ApprovedProfileIdSchema = z
  .enum(['mock', 'antigravity', 'gemini-cli', 'claude-code', 'aider', 'codex'], {
    errorMap: () => ({
      message: `Profile must be one of: ${APPROVED_PROFILE_IDS.join(', ')}`
    })
  })
  .describe('Approved coding agent profile identifier');

export type ApprovedProfileId = z.infer<typeof ApprovedProfileIdSchema>;

export const WaitingReasonSchema = z.enum([
  'prompt_input',
  'permission_approval',
  'resource_wait',
  'network_wait',
  'other'
]);

export type WaitingReason = z.infer<typeof WaitingReasonSchema>;

export const AgentConfigSchema = z.object({
  id: AgentIdSchema,
  name: z.string().trim().min(1, 'Agent name cannot be empty').max(100, 'Agent name cannot exceed 100 characters'),
  role: z.string().trim().min(1, 'Agent role cannot be empty').default('Engineer'),
  speciesId: IdSchema.default('default'),
  appearanceId: IdSchema.default('default'),
  deskId: DeskIdSchema.nullable().optional(),
  profileId: ApprovedProfileIdSchema.default('mock'),
  workspace: z.string().trim().min(1, 'Workspace path cannot be empty').default('./workspaces/default'),
  repositoryId: IdSchema.nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  version: z.number().int().min(1).default(1),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
  archivedAt: IsoDateTimeSchema.nullable().optional()
});

export type AgentConfig = z.infer<typeof AgentConfigSchema>;

export const AgentRuntimeStateSchema = z.object({
  agentId: AgentIdSchema,
  status: AgentStatusSchema.default('idle'),
  processStatus: ProcessStatusSchema.default('stopped'),
  currentTaskId: TaskIdSchema.nullable().optional(),
  currentSessionId: SessionIdSchema.nullable().optional(),
  startedAt: IsoDateTimeSchema.nullable().optional(),
  stoppedAt: IsoDateTimeSchema.nullable().optional(),
  exitCode: z.number().int().nullable().optional(),
  terminationSignal: z.string().nullable().optional(),
  waitingReason: WaitingReasonSchema.nullable().optional(),
  lastError: z.string().nullable().optional(),
  updatedAt: IsoDateTimeSchema
});

export type AgentRuntimeState = z.infer<typeof AgentRuntimeStateSchema>;

export const AgentSchema = z.object({
  id: AgentIdSchema,
  name: z.string().trim().min(1, 'Agent name cannot be empty').max(100, 'Agent name cannot exceed 100 characters'),
  role: z.string().trim().min(1, 'Agent role cannot be empty').default('Engineer'),
  speciesId: IdSchema.default('default'),
  appearanceId: IdSchema.default('default'),
  deskId: DeskIdSchema.nullable().optional(),
  profileId: ApprovedProfileIdSchema.default('mock'),
  workspace: z.string().trim().min(1, 'Workspace path cannot be empty').default('./workspaces/default'),
  repositoryId: IdSchema.nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  version: z.number().int().min(1).default(1),
  status: AgentStatusSchema.default('idle'),
  processStatus: ProcessStatusSchema.default('stopped'),
  currentTaskId: TaskIdSchema.nullable().optional(),
  currentSessionId: SessionIdSchema.nullable().optional(),
  startedAt: IsoDateTimeSchema.nullable().optional(),
  stoppedAt: IsoDateTimeSchema.nullable().optional(),
  exitCode: z.number().int().nullable().optional(),
  terminationSignal: z.string().nullable().optional(),
  waitingReason: WaitingReasonSchema.nullable().optional(),
  lastError: z.string().nullable().optional(),
  archivedAt: IsoDateTimeSchema.nullable().optional(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema
});

export type Agent = z.infer<typeof AgentSchema>;

export const CreateAgentSchema = z.object({
  id: AgentIdSchema.optional(),
  name: z.string().trim().min(1, 'Agent name cannot be empty').max(100, 'Agent name cannot exceed 100 characters'),
  role: z.string().trim().min(1, 'Agent role cannot be empty').default('Engineer'),
  speciesId: IdSchema.default('default'),
  appearanceId: IdSchema.default('default'),
  deskId: DeskIdSchema.nullable().optional(),
  profileId: ApprovedProfileIdSchema.default('mock'),
  workspace: z.string().trim().min(1, 'Workspace path cannot be empty').default('./workspaces/default'),
  repositoryId: IdSchema.nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).optional()
});

export type CreateAgentDto = z.input<typeof CreateAgentSchema>;
export type CreateAgentPayload = z.output<typeof CreateAgentSchema>;

export const UpdateAgentSchema = z
  .object({
    name: z.string().trim().min(1, 'Agent name cannot be empty').max(100, 'Agent name cannot exceed 100 characters').optional(),
    role: z.string().trim().min(1, 'Agent role cannot be empty').optional(),
    speciesId: IdSchema.optional(),
    appearanceId: IdSchema.optional(),
    deskId: DeskIdSchema.nullable().optional(),
    profileId: ApprovedProfileIdSchema.optional(),
    workspace: z.string().trim().min(1, 'Workspace path cannot be empty').optional(),
    repositoryId: IdSchema.nullable().optional(),
    metadata: z.record(z.string(), z.unknown()).optional()
  })
  .strict();

export type UpdateAgentDto = z.input<typeof UpdateAgentSchema>;

export const ProcessStdinSchema = z.object({
  data: z.string({ required_error: 'data is required and must be a string' })
});

export type ProcessStdinDto = z.infer<typeof ProcessStdinSchema>;

export const ProcessResizeSchema = z.object({
  cols: z.number().int().min(1, 'cols must be at least 1').max(500, 'cols cannot exceed 500').default(80),
  rows: z.number().int().min(1, 'rows must be at least 1').max(500, 'rows cannot exceed 500').default(24)
});

export type ProcessResizeDto = z.infer<typeof ProcessResizeSchema>;

export const StopAgentProcessSchema = z.object({
  exitCode: z.number().int().optional(),
  signal: z.string().trim().optional(),
  force: z.boolean().optional(),
  timeoutMs: z.number().int().min(1).max(60000).optional()
});

export type StopAgentProcessDto = z.infer<typeof StopAgentProcessSchema>;

