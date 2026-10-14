import { describe, it, expect } from 'vitest';
import { IdSchema, AgentIdSchema, TaskIdSchema, DeskIdSchema } from './id.js';

describe('ID Schemas', () => {
  it('accepts valid alphanumeric, hyphenated, and underscored IDs', () => {
    const validIds = ['agent-1', 'task_99', 'desk-A', 'abc123', 'root'];
    for (const id of validIds) {
      expect(IdSchema.parse(id)).toBe(id);
      expect(AgentIdSchema.parse(id)).toBe(id);
      expect(TaskIdSchema.parse(id)).toBe(id);
      expect(DeskIdSchema.parse(id)).toBe(id);
    }
  });

  it('rejects empty, whitespace-only, or overly long IDs', () => {
    expect(() => IdSchema.parse('')).toThrow();
    expect(() => IdSchema.parse('   ')).toThrow();
    expect(() => IdSchema.parse('a'.repeat(65))).toThrow();
  });

  it('rejects IDs with forbidden characters', () => {
    const invalidIds = ['agent 1', 'id@domain', 'task/1', 'desk$2', '../path'];
    for (const id of invalidIds) {
      expect(() => IdSchema.parse(id)).toThrow();
    }
  });

  it('trims leading and trailing whitespace on valid inner IDs', () => {
    expect(IdSchema.parse('  agent-1  ')).toBe('agent-1');
  });
});

