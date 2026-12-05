import { z } from 'zod';
import { AgentIdSchema, DeskIdSchema, TaskIdSchema } from './id.js';
import { IsoDateTimeSchema } from './timestamp.js';
import { AgentSchema, AgentRuntimeStateSchema } from './agent.js';
import { TaskSchema } from './entities.js';
import {
  CreatureWearablesSchema,
  DeskAccessoriesSchema
} from './personalization.js';

// --- Client Events ---

export const TerminalAttachPayloadSchema = z.object({
  agentId: AgentIdSchema,
  cols: z.number().int().min(10).max(500).optional().default(80),
  rows: z.number().int().min(2).max(200).optional().default(24)
});
export type TerminalAttachPayload = z.infer<typeof TerminalAttachPayloadSchema>;

export const TerminalDetachPayloadSchema = z.object({
  sessionId: z.string().trim().min(1),
  agentId: AgentIdSchema.optional()
});
export type TerminalDetachPayload = z.infer<typeof TerminalDetachPayloadSchema>;

export const TerminalInputPayloadSchema = z.object({
  sessionId: z.string().trim().min(1),
  data: z.string().max(65536) // max 64KB per input chunk
});
export type TerminalInputPayload = z.infer<typeof TerminalInputPayloadSchema>;

export const TerminalResizePayloadSchema = z.object({
  sessionId: z.string().trim().min(1),
  cols: z.number().int().min(10).max(500),
  rows: z.number().int().min(2).max(200)
});
export type TerminalResizePayload = z.infer<typeof TerminalResizePayloadSchema>;

export const AgentSubscribePayloadSchema = z.object({
  agentId: AgentIdSchema.optional()
});
export type AgentSubscribePayload = z.infer<typeof AgentSubscribePayloadSchema>;

export const AgentUnsubscribePayloadSchema = z.object({
  agentId: AgentIdSchema.optional()
});
export type AgentUnsubscribePayload = z.infer<typeof AgentUnsubscribePayloadSchema>;

// --- Server Events ---

export const StateSnapshotPayloadSchema = z.object({
  agents: z.array(AgentSchema),
  runtimeStates: z.record(z.string(), AgentRuntimeStateSchema),
  tasks: z.array(TaskSchema).optional().default([]),
  timestamp: IsoDateTimeSchema,
  seq: z.number().int().nonnegative()
});
export type StateSnapshotPayload = z.infer<typeof StateSnapshotPayloadSchema>;

export const AgentStatePayloadSchema = z.object({
  agentId: AgentIdSchema,
  runtimeState: AgentRuntimeStateSchema,
  timestamp: IsoDateTimeSchema,
  seq: z.number().int().nonnegative().optional()
});
export type AgentStatePayload = z.infer<typeof AgentStatePayloadSchema>;

export const TaskStatePayloadSchema = z.object({
  taskId: TaskIdSchema,
  agentId: AgentIdSchema.nullable().optional(),
  status: z.string().min(1),
  timestamp: IsoDateTimeSchema,
  payload: z.record(z.string(), z.unknown()).optional(),
  seq: z.number().int().nonnegative().optional()
});
export type TaskStatePayload = z.infer<typeof TaskStatePayloadSchema>;

export const TerminalAttachedPayloadSchema = z.object({
  sessionId: z.string().trim().min(1),
  agentId: AgentIdSchema,
  history: z.array(z.string()),
  cols: z.number().int().positive(),
  rows: z.number().int().positive(),
  status: z.enum(['active', 'exited']),
  seq: z.number().int().nonnegative(),
  timestamp: IsoDateTimeSchema
});
export type TerminalAttachedPayload = z.infer<typeof TerminalAttachedPayloadSchema>;

export const TerminalOutputPayloadSchema = z.object({
  sessionId: z.string().trim().min(1),
  agentId: AgentIdSchema,
  data: z.string(),
  seq: z.number().int().nonnegative(),
  timestamp: IsoDateTimeSchema
});
export type TerminalOutputPayload = z.infer<typeof TerminalOutputPayloadSchema>;

export const TerminalExitPayloadSchema = z.object({
  sessionId: z.string().trim().min(1),
  agentId: AgentIdSchema,
  exitCode: z.number().int(),
  signal: z.string().optional(),
  timestamp: IsoDateTimeSchema
});
export type TerminalExitPayload = z.infer<typeof TerminalExitPayloadSchema>;

export const OperationErrorPayloadSchema = z.object({
  code: z.string().trim().min(1),
  message: z.string().trim().min(1),
  context: z.string().optional(),
  timestamp: IsoDateTimeSchema
});
export type OperationErrorPayload = z.infer<typeof OperationErrorPayloadSchema>;

export const NotificationCreatedPayloadSchema = z.object({
  id: z.string().trim().min(1),
  type: z.enum(['info', 'warning', 'error', 'success']),
  title: z.string().trim().min(1),
  message: z.string().trim().min(1),
  timestamp: IsoDateTimeSchema
});
export type NotificationCreatedPayload = z.infer<typeof NotificationCreatedPayloadSchema>;

export const AgentWearablesUpdatedPayloadSchema = z.object({
  agentId: AgentIdSchema,
  wearables: CreatureWearablesSchema,
  timestamp: IsoDateTimeSchema
});
export type AgentWearablesUpdatedPayload = z.infer<typeof AgentWearablesUpdatedPayloadSchema>;

export const DeskAccessoriesUpdatedPayloadSchema = z.object({
  deskId: DeskIdSchema,
  accessories: DeskAccessoriesSchema,
  timestamp: IsoDateTimeSchema
});
export type DeskAccessoriesUpdatedPayload = z.infer<typeof DeskAccessoriesUpdatedPayloadSchema>;

export const AgentDeletedPayloadSchema = z.object({
  agentId: AgentIdSchema,
  timestamp: IsoDateTimeSchema
});
export type AgentDeletedPayload = z.infer<typeof AgentDeletedPayloadSchema>;

export const TaskDeletedPayloadSchema = z.object({
  taskId: TaskIdSchema,
  timestamp: IsoDateTimeSchema
});
export type TaskDeletedPayload = z.infer<typeof TaskDeletedPayloadSchema>;


