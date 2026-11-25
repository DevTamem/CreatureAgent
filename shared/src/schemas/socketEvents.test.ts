import { describe, it, expect } from 'vitest';
import {
  TerminalAttachPayloadSchema,
  TerminalDetachPayloadSchema,
  TerminalInputPayloadSchema,
  TerminalResizePayloadSchema,
  AgentSubscribePayloadSchema,
  AgentUnsubscribePayloadSchema,
  StateSnapshotPayloadSchema,
  AgentStatePayloadSchema,
  TaskStatePayloadSchema,
  TerminalAttachedPayloadSchema,
  TerminalOutputPayloadSchema,
  TerminalExitPayloadSchema,
  OperationErrorPayloadSchema,
  NotificationCreatedPayloadSchema,
  AgentWearablesUpdatedPayloadSchema,
  DeskAccessoriesUpdatedPayloadSchema
} from './socketEvents.js';

describe('Socket Event Schemas (P05.3)', () => {
  describe('Client event schemas', () => {
    it('validates TerminalAttachPayloadSchema with defaults and overrides', () => {
      const parsedDefault = TerminalAttachPayloadSchema.parse({
        agentId: 'agent-1'
      });
      expect(parsedDefault.agentId).toBe('agent-1');
      expect(parsedDefault.cols).toBe(80);
      expect(parsedDefault.rows).toBe(24);

      const parsedCustom = TerminalAttachPayloadSchema.parse({
        agentId: 'agent-2',
        cols: 120,
        rows: 40
      });
      expect(parsedCustom.cols).toBe(120);
      expect(parsedCustom.rows).toBe(40);

      // Rejects invalid dimensions or missing agentId
      expect(() => TerminalAttachPayloadSchema.parse({ agentId: '' })).toThrow();
      expect(() => TerminalAttachPayloadSchema.parse({ agentId: 'a', cols: 5 })).toThrow();
      expect(() => TerminalAttachPayloadSchema.parse({ agentId: 'a', rows: 1 })).toThrow();
    });

    it('validates TerminalDetachPayloadSchema', () => {
      const valid = TerminalDetachPayloadSchema.parse({
        sessionId: 'term_123',
        agentId: 'agent-1'
      });
      expect(valid.sessionId).toBe('term_123');
      expect(valid.agentId).toBe('agent-1');

      expect(() => TerminalDetachPayloadSchema.parse({ sessionId: '' })).toThrow();
    });

    it('validates TerminalInputPayloadSchema with bound limit', () => {
      const valid = TerminalInputPayloadSchema.parse({
        sessionId: 'term_123',
        data: 'ls -la\n'
      });
      expect(valid.data).toBe('ls -la\n');

      expect(() => TerminalInputPayloadSchema.parse({ sessionId: '' })).toThrow();
      // Exceeding 64KB limit
      const oversized = 'x'.repeat(65537);
      expect(() => TerminalInputPayloadSchema.parse({ sessionId: 'term_123', data: oversized })).toThrow();
    });

    it('validates TerminalResizePayloadSchema', () => {
      const valid = TerminalResizePayloadSchema.parse({
        sessionId: 'term_123',
        cols: 100,
        rows: 30
      });
      expect(valid.cols).toBe(100);
      expect(valid.rows).toBe(30);

      expect(() => TerminalResizePayloadSchema.parse({ sessionId: 'term_123', cols: 0, rows: 24 })).toThrow();
    });

    it('validates AgentSubscribePayloadSchema and Unsubscribe', () => {
      expect(AgentSubscribePayloadSchema.parse({})).toEqual({});
      expect(AgentSubscribePayloadSchema.parse({ agentId: 'agent-1' }).agentId).toBe('agent-1');
      expect(AgentUnsubscribePayloadSchema.parse({ agentId: 'agent-1' }).agentId).toBe('agent-1');
    });
  });

  describe('Server event schemas', () => {
    const now = new Date().toISOString();

    it('validates StateSnapshotPayloadSchema', () => {
      const snapshot = StateSnapshotPayloadSchema.parse({
        agents: [
          {
            id: 'agent-1',
            name: 'Creature Dev',
            speciesId: 'fox',
            appearance: { colorHex: '#ff5500', accessories: [] },
            profileId: 'mock',
            workspace: 'c:/valid/path',
            createdAt: now,
            updatedAt: now,
            version: 1
          }
        ],
        runtimeStates: {
          'agent-1': {
            agentId: 'agent-1',
            processStatus: 'running',
            updatedAt: now
          }
        },
        timestamp: now,
        seq: 1
      });
      expect(snapshot.agents).toHaveLength(1);
      expect(snapshot.seq).toBe(1);
    });

    it('validates AgentStatePayloadSchema', () => {
      const payload = AgentStatePayloadSchema.parse({
        agentId: 'agent-1',
        runtimeState: {
          agentId: 'agent-1',
          processStatus: 'stopped',
          updatedAt: now
        },
        timestamp: now,
        seq: 2
      });
      expect(payload.runtimeState.processStatus).toBe('stopped');
      expect(payload.seq).toBe(2);
    });

    it('validates TaskStatePayloadSchema', () => {
      const payload = TaskStatePayloadSchema.parse({
        taskId: 'task-1',
        agentId: 'agent-1',
        status: 'in_progress',
        timestamp: now,
        payload: { progress: 50 },
        seq: 3
      });
      expect(payload.status).toBe('in_progress');
      expect(payload.taskId).toBe('task-1');
    });

    it('validates TerminalAttachedPayloadSchema', () => {
      const payload = TerminalAttachedPayloadSchema.parse({
        sessionId: 'term_1',
        agentId: 'agent-1',
        history: ['line 1\n', 'line 2\n'],
        cols: 80,
        rows: 24,
        status: 'active',
        seq: 5,
        timestamp: now
      });
      expect(payload.history).toHaveLength(2);
      expect(payload.status).toBe('active');
    });

    it('validates TerminalOutputPayloadSchema', () => {
      const payload = TerminalOutputPayloadSchema.parse({
        sessionId: 'term_1',
        agentId: 'agent-1',
        data: 'output data',
        seq: 6,
        timestamp: now
      });
      expect(payload.data).toBe('output data');
      expect(payload.seq).toBe(6);
    });

    it('validates TerminalExitPayloadSchema', () => {
      const payload = TerminalExitPayloadSchema.parse({
        sessionId: 'term_1',
        agentId: 'agent-1',
        exitCode: 0,
        signal: 'SIGTERM',
        timestamp: now
      });
      expect(payload.exitCode).toBe(0);
      expect(payload.signal).toBe('SIGTERM');
    });

    it('validates OperationErrorPayloadSchema', () => {
      const payload = OperationErrorPayloadSchema.parse({
        code: 'ERR_SESSION_NOT_FOUND',
        message: 'Terminal session was not found',
        context: 'terminal:input',
        timestamp: now
      });
      expect(payload.code).toBe('ERR_SESSION_NOT_FOUND');
    });

    it('validates NotificationCreatedPayloadSchema', () => {
      const payload = NotificationCreatedPayloadSchema.parse({
        id: 'notif-1',
        type: 'info',
        title: 'Agent started',
        message: 'Agent agent-1 started running',
        timestamp: now
      });
      expect(payload.type).toBe('info');
    });

    it('validates AgentWearablesUpdatedPayloadSchema (P21.1)', () => {
      const payload = AgentWearablesUpdatedPayloadSchema.parse({
        agentId: 'agent-1',
        wearables: {
          headwear: 'propeller_cap',
          eyewear: 'sunglasses',
          neckwear: 'dev_lanyard',
          handheld: 'rubber_duck'
        },
        timestamp: now
      });
      expect(payload.agentId).toBe('agent-1');
      expect(payload.wearables.headwear).toBe('propeller_cap');
    });

    it('validates DeskAccessoriesUpdatedPayloadSchema (P21.1)', () => {
      const payload = DeskAccessoriesUpdatedPayloadSchema.parse({
        deskId: 'desk-1',
        accessories: {
          plant: 'cactus_terrace',
          toy: 'retro_robot',
          keyboard: 'retro_beige_terminal',
          poster: 'coffee_syntax',
          stickyNote: {
            text: 'Refactor router',
            color: '#bbf7d0'
          }
        },
        timestamp: now
      });
      expect(payload.deskId).toBe('desk-1');
      expect(payload.accessories.poster).toBe('coffee_syntax');
      expect(payload.accessories.stickyNote?.color).toBe('#bbf7d0');
    });
  });
});
