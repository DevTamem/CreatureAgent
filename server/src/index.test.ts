import { describe, it, expect } from 'vitest';
import { handleServerError, ServerAgentSession } from './index.js';
import { ApiErrorSchema, AgentStatusSchema } from '@creature/shared';

describe('Server workspace contracts integration', () => {
  it('imports and uses shared contracts correctly', () => {
    const session: ServerAgentSession = {
      agentId: 'agent-007',
      status: 'idle'
    };
    expect(AgentStatusSchema.parse(session.status)).toBe('idle');

    const err = handleServerError('DB disconnected', 'req-1');
    expect(ApiErrorSchema.parse(err)).toEqual(err);
  });
});

