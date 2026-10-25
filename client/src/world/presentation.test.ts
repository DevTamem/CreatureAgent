import { describe, expect, it } from 'vitest';
import type { Agent, Task } from '@creature/shared';
import { describeAgent, truncate } from './presentation.js';

function agent(over: Partial<Agent>): Agent {
  return {
    id: 'a1',
    name: 'Fox',
    role: 'Engineer',
    status: 'idle',
    processStatus: 'stopped',
    currentTaskId: null,
    exitCode: null,
    lastError: null,
    waitingReason: null,
    ...over
  } as unknown as Agent;
}

function task(over: Partial<Task>): Task {
  return {
    id: 't1',
    title: 'Fix the login bug',
    status: 'in_progress',
    assignedAgentId: 'a1',
    updatedAt: '2026-10-18T10:00:00.000Z',
    ...over
  } as unknown as Task;
}

describe('describeAgent', () => {
  it('shows name, role, and statusMeta', () => {
    const p = describeAgent(agent({}), []);
    expect(p.name).toBe('Fox');
    expect(p.role).toBe('Engineer');
    expect(p.statusMeta.label).toBe('Idle');
  });

  it('shows subtle "Ready" speech bubble when idle (P12.4)', () => {
    const p = describeAgent(agent({}), []);
    expect(p.status).toBe('idle');
    expect(p.bubble).toEqual({ tone: 'idle', text: 'Ready' });
  });

  it('shows the active task while working', () => {
    const p = describeAgent(
      agent({ status: 'running', processStatus: 'running', currentTaskId: 't1' }),
      [task({})]
    );
    expect(p.status).toBe('working');
    expect(p.bubble.text).toBe('Working: Fix the login bug');
  });

  it('describes why an agent is waiting', () => {
    const p = describeAgent(
      agent({ status: 'waiting', processStatus: 'running', waitingReason: 'prompt_input' }),
      []
    );
    expect(p.status).toBe('waiting');
    expect(p.bubble.text).toMatch(/^Needs input/);
    const approval = describeAgent(
      agent({ status: 'waiting', processStatus: 'running', waitingReason: 'permission_approval' }),
      []
    );
    expect(approval.bubble.text).toMatch(/^Needs your approval/);
  });

  it('shows a sanitized, bounded error message', () => {
    const p = describeAgent(
      agent({ status: 'error', lastError: `Boom with token ghp_abcdef123\nstack line` }),
      []
    );
    expect(p.status).toBe('error');
    expect(p.bubble.text).not.toContain('ghp_abcdef123');
    expect(p.bubble.text).not.toContain('stack line');
    const long = describeAgent(agent({ status: 'error', lastError: 'x'.repeat(500) }), []);
    expect(long.bubble.text.length).toBeLessThanOrEqual(80);
  });

  it('shows completion after a clean exit', () => {
    const p = describeAgent(agent({ status: 'stopped', exitCode: 0 }), []);
    expect(p.status).toBe('completed');
    expect(p.bubble.tone).toBe('completed');
  });

  it('truncates with an ellipsis', () => {
    expect(truncate('abcdef', 4)).toBe('abc…');
    expect(truncate('abc', 4)).toBe('abc');
  });
});
