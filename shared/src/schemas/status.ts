import { z } from 'zod';

export const AgentStatusSchema = z.enum([
  'idle',
  'running',
  'waiting',
  'stopped',
  'error'
]);

export const ProcessStatusSchema = z.enum([
  'stopped',
  'starting',
  'running',
  'stopping',
  'crashed'
]);

export const TaskStatusSchema = z.enum([
  'pending',
  'in_progress',
  'completed',
  'failed',
  'cancelled'
]);

export type AgentStatus = z.infer<typeof AgentStatusSchema>;
export type ProcessStatus = z.infer<typeof ProcessStatusSchema>;
export type TaskStatus = z.infer<typeof TaskStatusSchema>;

