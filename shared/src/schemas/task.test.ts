import { describe, it, expect } from 'vitest';
import {
  TaskSchema,
  TaskAttemptSchema,
  CreateTaskSchema,
  UpdateTaskSchema,
  AssignTaskSchema,
  ConfirmPromptSchema,
  TaskPromptPreviewResponseSchema,
  ExecuteTaskSchema
} from './task.js';
import { canTransitionTask, transitionTask, InvalidTransitionError } from '../domain/transitions.js';

describe('Task and Attempt Schemas (P07.1)', () => {
  it('validates a complete Task entity with snapshot and timestamps', () => {
    const now = new Date().toISOString();
    const task = TaskSchema.parse({
      id: 'task-100',
      title: 'Implement task coordinator',
      description: 'Coordinate execution, preview and results',
      status: 'pending',
      assignedAgentId: 'agent-1',
      repositoryId: 'repo-creature',
      promptSnapshot: '# Task: Implement task coordinator\n## Objective...',
      previewConfirmedAt: now,
      startedAt: now,
      completedAt: null,
      resultMetadata: { exitCode: 0, stepsCompleted: 5 },
      createdAt: now,
      updatedAt: now
    });

    expect(task.id).toBe('task-100');
    expect(task.status).toBe('pending');
    expect(task.promptSnapshot).toContain('Implement task coordinator');
    expect(task.resultMetadata).toEqual({ exitCode: 0, stepsCompleted: 5 });
  });

  it('rejects empty or whitespace-only task titles', () => {
    const now = new Date().toISOString();
    expect(() =>
      TaskSchema.parse({
        id: 'task-100',
        title: '   ',
        status: 'pending',
        createdAt: now,
        updatedAt: now
      })
    ).toThrow();
  });

  it('validates a complete TaskAttempt entity', () => {
    const now = new Date().toISOString();
    const attempt = TaskAttemptSchema.parse({
      id: 'attempt-1',
      taskId: 'task-100',
      agentId: 'agent-1',
      status: 'completed',
      promptSnapshot: 'prompt text here',
      startedAt: now,
      endedAt: now,
      exitCode: 0,
      errorMessage: null,
      resultMetadata: { durationMs: 1250 }
    });

    expect(attempt.id).toBe('attempt-1');
    expect(attempt.status).toBe('completed');
    expect(attempt.exitCode).toBe(0);
    expect(attempt.resultMetadata).toEqual({ durationMs: 1250 });
  });

  it('validates CreateTaskSchema and trims title', () => {
    const payload = CreateTaskSchema.parse({
      title: '  Fix bug in socket handler  ',
      description: 'Detailed description',
      assignedAgentId: 'agent-bob'
    });

    expect(payload.title).toBe('Fix bug in socket handler');
    expect(payload.description).toBe('Detailed description');
    expect(payload.assignedAgentId).toBe('agent-bob');
  });

  it('validates UpdateTaskSchema with strict keys', () => {
    const update = UpdateTaskSchema.parse({
      title: 'Updated title',
      status: 'in_progress',
      promptSnapshot: 'Snapshot content'
    });
    expect(update.title).toBe('Updated title');
    expect(update.status).toBe('in_progress');

    // Strict mode rejects unknown keys
    expect(() =>
      UpdateTaskSchema.parse({
        title: 'Valid title',
        unknownKey: 'invalid'
      })
    ).toThrow();
  });

  it('validates AssignTaskSchema allowing null unassignment', () => {
    const assign = AssignTaskSchema.parse({ agentId: 'agent-alice' });
    expect(assign.agentId).toBe('agent-alice');

    const unassign = AssignTaskSchema.parse({ agentId: null });
    expect(unassign.agentId).toBeNull();
  });

  it('validates ConfirmPromptSchema and ExecuteTaskSchema', () => {
    const confirm = ConfirmPromptSchema.parse({ promptSnapshot: 'Approved prompt' });
    expect(confirm.promptSnapshot).toBe('Approved prompt');

    const execute = ExecuteTaskSchema.parse({
      mockScenario: 'success',
      mockOptions: { exitCode: 0 }
    });
    expect(execute.mockScenario).toBe('success');
  });

  it('validates TaskPromptPreviewResponseSchema', () => {
    const now = new Date().toISOString();
    const preview = TaskPromptPreviewResponseSchema.parse({
      taskId: 'task-100',
      prompt: '# Task: Title\n...',
      previewGeneratedAt: now
    });
    expect(preview.taskId).toBe('task-100');
    expect(preview.previewGeneratedAt).toBe(now);
  });
});

describe('Task Transitions & Retries (P07.1 / P07.4)', () => {
  it('handles lifecycle: pending -> in_progress -> completed', () => {
    expect(canTransitionTask('pending', 'in_progress')).toBe(true);
    expect(transitionTask('pending', 'in_progress')).toBe('in_progress');

    expect(canTransitionTask('in_progress', 'completed')).toBe(true);
    expect(transitionTask('in_progress', 'completed')).toBe('completed');
  });

  it('handles failure and retry: in_progress -> failed -> pending', () => {
    expect(transitionTask('in_progress', 'failed')).toBe('failed');
    expect(canTransitionTask('failed', 'pending')).toBe(true);
    expect(transitionTask('failed', 'pending')).toBe('pending');
  });

  it('handles cancellation and retry: pending -> cancelled -> pending', () => {
    expect(transitionTask('pending', 'cancelled')).toBe('cancelled');
    expect(canTransitionTask('cancelled', 'pending')).toBe(true);
    expect(transitionTask('cancelled', 'pending')).toBe('pending');
  });

  it('handles cancellation during progress: in_progress -> cancelled', () => {
    expect(transitionTask('in_progress', 'cancelled')).toBe('cancelled');
  });

  it('rejects retrying completed tasks (completed is terminal)', () => {
    expect(canTransitionTask('completed', 'pending')).toBe(false);
    expect(() => transitionTask('completed', 'pending')).toThrow(InvalidTransitionError);
  });

  it('rejects illegal jump: pending -> completed directly', () => {
    expect(canTransitionTask('pending', 'completed')).toBe(false);
    expect(() => transitionTask('pending', 'completed')).toThrow(InvalidTransitionError);
  });
});

