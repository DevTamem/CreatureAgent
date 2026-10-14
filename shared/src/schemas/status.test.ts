import { describe, it, expect } from 'vitest';
import { AgentStatusSchema, ProcessStatusSchema, TaskStatusSchema } from './status.js';

describe('Status Schemas', () => {
  it('accepts valid agent statuses and rejects invalid ones', () => {
    const valid = ['idle', 'running', 'waiting', 'stopped', 'error'] as const;
    for (const status of valid) {
      expect(AgentStatusSchema.parse(status)).toBe(status);
    }
    expect(() => AgentStatusSchema.parse('active')).toThrow();
    expect(() => AgentStatusSchema.parse('')).toThrow();
  });

  it('accepts valid process statuses and rejects invalid ones', () => {
    const valid = ['stopped', 'starting', 'running', 'stopping', 'crashed'] as const;
    for (const status of valid) {
      expect(ProcessStatusSchema.parse(status)).toBe(status);
    }
    expect(() => ProcessStatusSchema.parse('paused')).toThrow();
  });

  it('accepts valid task statuses and rejects invalid ones', () => {
    const valid = ['pending', 'in_progress', 'completed', 'failed', 'cancelled'] as const;
    for (const status of valid) {
      expect(TaskStatusSchema.parse(status)).toBe(status);
    }
    expect(() => TaskStatusSchema.parse('done')).toThrow();
  });
});

