import { z } from 'zod';

export const IdSchema = z
  .string()
  .trim()
  .min(1, 'ID must not be empty')
  .max(64, 'ID must not exceed 64 characters')
  .regex(/^[a-zA-Z0-9_-]+$/, 'ID may only contain alphanumeric characters, underscores, and hyphens');

export const AgentIdSchema = IdSchema.describe('Agent identifier');
export const TaskIdSchema = IdSchema.describe('Task identifier');
export const DeskIdSchema = IdSchema.describe('Desk identifier');
export const SessionIdSchema = IdSchema.describe('Session identifier');
export const RequestIdSchema = IdSchema.describe('Request identifier');

export type Id = z.infer<typeof IdSchema>;
export type AgentId = z.infer<typeof AgentIdSchema>;
export type TaskId = z.infer<typeof TaskIdSchema>;
export type DeskId = z.infer<typeof DeskIdSchema>;
export type SessionId = z.infer<typeof SessionIdSchema>;
export type RequestId = z.infer<typeof RequestIdSchema>;

