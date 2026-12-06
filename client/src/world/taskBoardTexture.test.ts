// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import type { Agent, Task } from '@creature/shared';
import {
  buildTaskBoardLayout,
  createTaskBoardTexture,
  TASK_BOARD_CANVAS_HEIGHT,
  TASK_BOARD_CANVAS_WIDTH,
  TASK_BOARD_MAX_CARDS_PER_COL
} from './taskBoardTexture.js';

function makeTask(overrides: Partial<Task> & { id: string; title: string }): Task {
  return {
    description: '',
    status: 'pending',
    assignedAgentId: null,
    repositoryId: null,
    externalIssueId: null,
    issueNumber: null,
    issueUrl: null,
    promptSnapshot: null,
    previewConfirmedAt: null,
    startedAt: null,
    completedAt: null,
    resultMetadata: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides
  };
}

function makeAgent(id: string, name: string): Agent {
  return {
    id,
    name,
    role: 'engineer',
    speciesId: 'fox',
    appearanceId: 'fox-default',
    profileId: 'mock',
    workspace: './workspaces/default',
    status: 'idle',
    deskId: 'desk-1',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z'
  } as unknown as Agent;
}

describe('Task Board Texture Engine', () => {
  it('renders inviting placeholder cards and 3 synced pins when no tasks exist', () => {
    const layout = buildTaskBoardLayout([], []);
    expect(layout.isPlaceholder).toBe(true);
    expect(layout.totalActive).toBe(0);
    expect(layout.completionPercent).toBe(0);
    expect(layout.columns.todo.cards).toHaveLength(1);
    expect(layout.columns.in_progress.cards).toHaveLength(1);
    expect(layout.columns.done.cards).toHaveLength(1);
    expect(layout.pins).toHaveLength(3);
    for (const pin of layout.pins) {
      expect(pin.u).toBeGreaterThan(0);
      expect(pin.u).toBeLessThan(1);
      expect(pin.v).toBeGreaterThan(0);
      expect(pin.v).toBeLessThan(1);
    }
  });

  it('groups live tasks into Kanban columns, resolves assignee names, and computes sprint progress', () => {
    const agents = [makeAgent('agent-1', 'Foxy'), makeAgent('agent-2', 'Owly')];
    const tasks: Task[] = [
      makeTask({ id: 't1', title: 'Refactor auth', status: 'pending', issueNumber: 12 }),
      makeTask({ id: 't2', title: 'Build UI', status: 'in_progress', assignedAgentId: 'agent-1' }),
      makeTask({ id: 't3', title: 'Fix crash', status: 'failed', assignedAgentId: 'agent-2' }),
      makeTask({ id: 't4', title: 'Write docs', status: 'completed', assignedAgentId: 'agent-1' }),
      makeTask({ id: 't5', title: 'Cancelled work', status: 'cancelled' })
    ];

    const layout = buildTaskBoardLayout(tasks, agents);
    expect(layout.isPlaceholder).toBe(false);
    expect(layout.totalActive).toBe(4);
    expect(layout.completedCount).toBe(1);
    expect(layout.failedCount).toBe(1);
    expect(layout.completionPercent).toBe(25);

    expect(layout.columns.todo.cards).toHaveLength(1);
    expect(layout.columns.todo.cards[0]?.issueNumber).toBe(12);
    expect(layout.columns.in_progress.cards).toHaveLength(2);
    expect(layout.columns.in_progress.cards[0]?.assigneeName).toBe('Foxy');
    expect(layout.columns.in_progress.cards[1]?.variant).toBe('failed');
    expect(layout.columns.done.cards).toHaveLength(1);
    expect(layout.pins).toHaveLength(4);
  });

  it('caps visible cards per column and tracks overflow count', () => {
    const tasks = Array.from({ length: TASK_BOARD_MAX_CARDS_PER_COL + 2 }, (_, idx) =>
      makeTask({ id: `t-${idx}`, title: `Task ${idx + 1}`, status: 'pending' })
    );

    const layout = buildTaskBoardLayout(tasks, []);
    expect(layout.columns.todo.cards).toHaveLength(TASK_BOARD_MAX_CARDS_PER_COL);
    expect(layout.columns.todo.overflow).toBe(2);
    expect(layout.columns.todo.total).toBe(TASK_BOARD_MAX_CARDS_PER_COL + 2);
    expect(layout.pins).toHaveLength(TASK_BOARD_MAX_CARDS_PER_COL);
  });

  it('creates, updates, and disposes a THREE.CanvasTexture cleanly', () => {
    const manager = createTaskBoardTexture([], []);
    expect(manager.canvas.width).toBe(TASK_BOARD_CANVAS_WIDTH);
    expect(manager.canvas.height).toBe(TASK_BOARD_CANVAS_HEIGHT);
    expect(manager.texture).toBeInstanceOf(THREE.CanvasTexture);
    expect(manager.isDisposed()).toBe(false);

    const summary = manager.update(
      [makeTask({ id: 't1', title: 'Ship new board', status: 'completed' })],
      []
    );
    expect(summary.completionPercent).toBe(100);

    manager.dispose();
    expect(manager.isDisposed()).toBe(true);
  });
});
