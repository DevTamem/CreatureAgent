import { describe, it, expect } from 'vitest';
import {
  AgentSchema,
  DeskSchema,
  TaskSchema,
  TaskAttemptSchema,
  WorkspaceRepositorySchema
} from './entities.js';

describe('Shared domain entity schemas', () => {
  it('validates a complete Agent entity', () => {
    const valid = AgentSchema.safeParse({
      id: 'agent-alice-1',
      name: 'Alice',
      role: 'Frontend Developer',
      status: 'idle',
      deskId: 'desk-1',
      metadata: { color: 'blue' },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
    expect(valid.success).toBe(true);
  });

  it('validates a Desk entity with position coordinates', () => {
    const valid = DeskSchema.safeParse({
      id: 'desk-main-1',
      name: 'Main Desk A',
      position: { x: 1.5, y: 0.0, z: -3.2 },
      rotation: 90,
      assignedAgentId: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
    expect(valid.success).toBe(true);
  });

  it('validates Task, TaskAttempt, and WorkspaceRepository entities', () => {
    const task = TaskSchema.safeParse({
      id: 'task-100',
      title: 'Fix issue with terminal',
      status: 'pending',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
    expect(task.success).toBe(true);

    const attempt = TaskAttemptSchema.safeParse({
      id: 'attempt-1',
      taskId: 'task-100',
      status: 'starting',
      startedAt: new Date().toISOString()
    });
    expect(attempt.success).toBe(true);

    const repo = WorkspaceRepositorySchema.safeParse({
      id: 'repo-creature',
      name: 'creature-office',
      path: './workspaces/creature-office',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
    expect(repo.success).toBe(true);
  });
});

