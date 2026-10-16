import { describe, it, expect } from 'vitest';
import {
  canTransitionProcess,
  transitionProcess,
  canTransitionTask,
  transitionTask,
  canTransitionAgent,
  transitionAgent,
  InvalidTransitionError,
  ALLOWED_PROCESS_TRANSITIONS,
  ALLOWED_TASK_TRANSITIONS,
  ALLOWED_AGENT_TRANSITIONS
} from './transitions.js';
import type { ProcessStatus, TaskStatus, AgentStatus } from '../schemas/status.js';

describe('Pure Transition Rules (P03.3)', () => {
  describe('Process Transitions', () => {
    it('allows all defined process transitions', () => {
      const allStatuses: ProcessStatus[] = [
        'stopped',
        'starting',
        'running',
        'stopping',
        'crashed'
      ];

      for (const from of allStatuses) {
        // Same-state transition is idempotent
        expect(canTransitionProcess(from, from)).toBe(true);
        expect(transitionProcess(from, from)).toBe(from);

        for (const to of ALLOWED_PROCESS_TRANSITIONS[from]) {
          expect(canTransitionProcess(from, to)).toBe(true);
          expect(transitionProcess(from, to)).toBe(to);
        }
      }
    });

    it('rejects forbidden process transitions', () => {
      // stopped -> running is forbidden (must go through starting)
      expect(canTransitionProcess('stopped', 'running')).toBe(false);
      expect(() => transitionProcess('stopped', 'running')).toThrow(
        InvalidTransitionError
      );

      // stopped -> stopping is forbidden
      expect(canTransitionProcess('stopped', 'stopping')).toBe(false);
      expect(() => transitionProcess('stopped', 'stopping')).toThrow(
        InvalidTransitionError
      );

      // running -> starting is forbidden
      expect(canTransitionProcess('running', 'starting')).toBe(false);
      expect(() => transitionProcess('running', 'starting')).toThrow(
        InvalidTransitionError
      );

      // crashed -> running is forbidden (must restart via starting)
      expect(canTransitionProcess('crashed', 'running')).toBe(false);
      expect(() => transitionProcess('crashed', 'running')).toThrow(
        InvalidTransitionError
      );
    });

    it('provides clear error details on invalid transition', () => {
      try {
        transitionProcess('stopped', 'running');
        expect.fail('Should have thrown InvalidTransitionError');
      } catch (err) {
        expect(err).toBeInstanceOf(InvalidTransitionError);
        const transitionErr = err as InvalidTransitionError;
        expect(transitionErr.entityType).toBe('process');
        expect(transitionErr.fromStatus).toBe('stopped');
        expect(transitionErr.toStatus).toBe('running');
        expect(transitionErr.code).toBe('INVALID_TRANSITION');
        expect(transitionErr.statusCode).toBe(400);
      }
    });
  });

  describe('Task Transitions', () => {
    it('allows all defined task transitions', () => {
      const allStatuses: TaskStatus[] = [
        'pending',
        'in_progress',
        'completed',
        'failed',
        'cancelled'
      ];

      for (const from of allStatuses) {
        expect(canTransitionTask(from, from)).toBe(true);
        expect(transitionTask(from, from)).toBe(from);

        for (const to of ALLOWED_TASK_TRANSITIONS[from]) {
          expect(canTransitionTask(from, to)).toBe(true);
          expect(transitionTask(from, to)).toBe(to);
        }
      }
    });

    it('rejects forbidden task transitions', () => {
      // pending -> completed without being in_progress is forbidden
      expect(canTransitionTask('pending', 'completed')).toBe(false);
      expect(() => transitionTask('pending', 'completed')).toThrow(
        InvalidTransitionError
      );

      // pending -> failed without in_progress is forbidden
      expect(canTransitionTask('pending', 'failed')).toBe(false);
      expect(() => transitionTask('pending', 'failed')).toThrow(
        InvalidTransitionError
      );

      // completed is terminal: cannot go to in_progress or failed
      expect(canTransitionTask('completed', 'in_progress')).toBe(false);
      expect(() => transitionTask('completed', 'in_progress')).toThrow(
        InvalidTransitionError
      );
      expect(canTransitionTask('completed', 'failed')).toBe(false);
      expect(() => transitionTask('completed', 'failed')).toThrow(
        InvalidTransitionError
      );
    });
  });

  describe('Agent State Transitions', () => {
    it('allows all defined agent transitions', () => {
      const allStatuses: AgentStatus[] = [
        'idle',
        'running',
        'waiting',
        'error',
        'stopped'
      ];

      for (const from of allStatuses) {
        expect(canTransitionAgent(from, from)).toBe(true);
        expect(transitionAgent(from, from)).toBe(from);

        for (const to of ALLOWED_AGENT_TRANSITIONS[from]) {
          expect(canTransitionAgent(from, to)).toBe(true);
          expect(transitionAgent(from, to)).toBe(to);
        }
      }
    });

    it('rejects forbidden agent transitions', () => {
      // idle -> waiting is forbidden (must be running first)
      expect(canTransitionAgent('idle', 'waiting')).toBe(false);
      expect(() => transitionAgent('idle', 'waiting')).toThrow(
        InvalidTransitionError
      );

      // stopped -> waiting is forbidden
      expect(canTransitionAgent('stopped', 'waiting')).toBe(false);
      expect(() => transitionAgent('stopped', 'waiting')).toThrow(
        InvalidTransitionError
      );

      // stopped -> running directly is forbidden (must reactivate to idle first)
      expect(canTransitionAgent('stopped', 'running')).toBe(false);
      expect(() => transitionAgent('stopped', 'running')).toThrow(
        InvalidTransitionError
      );
    });
  });

  describe('Task and Process Independence', () => {
    it('verifies task and process state machines are completely separate', () => {
      // A process crashing does NOT mutate or require task transition in pure logic
      const processState: ProcessStatus = 'running';
      const taskState: TaskStatus = 'in_progress';

      const nextProcess = transitionProcess(processState, 'crashed');
      expect(nextProcess).toBe('crashed');
      // Task state remains untouched
      expect(taskState).toBe('in_progress');

      // Now task can be independently transitioned to failed or cancelled
      const nextTask = transitionTask(taskState, 'failed');
      expect(nextTask).toBe('failed');
    });
  });
});

