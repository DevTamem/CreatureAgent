import { describe, it, expect } from 'vitest';
import { formatAgentStatus, ClientAgentViewModel } from './index.js';
import { AgentIdSchema, TaskStatusSchema } from '@creature/shared';

describe('Client workspace contracts integration', () => {
  it('imports and formats shared contracts correctly', () => {
    const vm: ClientAgentViewModel = {
      id: 'agent-42',
      status: 'running'
    };
    expect(AgentIdSchema.parse(vm.id)).toBe('agent-42');
    expect(formatAgentStatus(vm.status)).toBe('RUNNING');
    expect(TaskStatusSchema.parse('pending')).toBe('pending');
  });
});

