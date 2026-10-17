import { describe, it, expect } from 'vitest';
import {
  AgentSchema,
  AgentConfigSchema,
  AgentRuntimeStateSchema,
  CreateAgentSchema,
  UpdateAgentSchema,
  APPROVED_PROFILE_IDS,
  ProcessStdinSchema,
  ProcessResizeSchema,
  StopAgentProcessSchema
} from './agent.js';

describe('Agent Schemas (P03.1)', () => {
  const validTimestamp = new Date().toISOString();

  const validAgentData = {
    id: 'agent-alice-01',
    name: 'Alice',
    role: 'Principal Engineer',
    speciesId: 'species-cat',
    appearanceId: 'appearance-orange',
    deskId: 'desk-01',
    profileId: 'mock' as const,
    workspace: './workspaces/alice',
    repositoryId: 'repo-core',
    metadata: { key: 'value' },
    version: 1,
    status: 'idle' as const,
    processStatus: 'stopped' as const,
    currentTaskId: null,
    currentSessionId: null,
    waitingReason: null,
    lastError: null,
    exitCode: null,
    terminationSignal: null,
    startedAt: null,
    stoppedAt: null,
    archivedAt: null,
    createdAt: validTimestamp,
    updatedAt: validTimestamp
  };

  describe('AgentSchema and AgentConfigSchema', () => {
    it('parses valid agent schema with all fields', () => {
      const parsed = AgentSchema.parse(validAgentData);
      expect(parsed.id).toBe('agent-alice-01');
      expect(parsed.profileId).toBe('mock');
      expect(parsed.speciesId).toBe('species-cat');
      expect(parsed.appearanceId).toBe('appearance-orange');
      expect(parsed.version).toBe(1);

      const parsedConfig = AgentConfigSchema.parse(validAgentData);
      expect(parsedConfig.id).toBe('agent-alice-01');
      expect(parsedConfig.profileId).toBe('mock');
    });

    it('applies defaults for speciesId, appearanceId, profileId, workspace, version, and status', () => {
      const minimal = {
        id: 'agent-bob',
        name: 'Bob',
        createdAt: validTimestamp,
        updatedAt: validTimestamp
      };
      const parsed = AgentSchema.parse(minimal);
      expect(parsed.speciesId).toBe('default');
      expect(parsed.appearanceId).toBe('default');
      expect(parsed.profileId).toBe('mock');
      expect(parsed.workspace).toBe('./workspaces/default');
      expect(parsed.version).toBe(1);
      expect(parsed.status).toBe('idle');
      expect(parsed.processStatus).toBe('stopped');
    });

    it('rejects invalid agent IDs (spaces, special characters, empty)', () => {
      expect(() =>
        AgentSchema.parse({ ...validAgentData, id: '' })
      ).toThrow();

      expect(() =>
        AgentSchema.parse({ ...validAgentData, id: 'agent with spaces' })
      ).toThrow();

      expect(() =>
        AgentSchema.parse({ ...validAgentData, id: 'agent$bad#id' })
      ).toThrow();

      expect(() =>
        AgentSchema.parse({
          ...validAgentData,
          id: 'a'.repeat(65) // exceeds 64 characters
        })
      ).toThrow();
    });

    it('rejects unapproved profile IDs', () => {
      for (const validProfile of APPROVED_PROFILE_IDS) {
        expect(() =>
          AgentSchema.parse({ ...validAgentData, profileId: validProfile })
        ).not.toThrow();
      }

      expect(() =>
        AgentSchema.parse({ ...validAgentData, profileId: 'unapproved-cli' })
      ).toThrow(/Profile must be one of/);

      expect(() =>
        AgentSchema.parse({ ...validAgentData, profileId: '' })
      ).toThrow();
    });

    it('rejects invalid agent statuses', () => {
      expect(() =>
        AgentSchema.parse({ ...validAgentData, status: 'sleeping' })
      ).toThrow();

      expect(() =>
        AgentSchema.parse({ ...validAgentData, status: 'flying' })
      ).toThrow();
    });

    it('rejects invalid process statuses', () => {
      expect(() =>
        AgentSchema.parse({ ...validAgentData, processStatus: 'paused' })
      ).toThrow();
    });

    it('rejects empty or whitespace-only names', () => {
      expect(() =>
        AgentSchema.parse({ ...validAgentData, name: '' })
      ).toThrow(/Agent name cannot be empty/);

      expect(() =>
        AgentSchema.parse({ ...validAgentData, name: '   ' })
      ).toThrow(/Agent name cannot be empty/);
    });

    it('rejects names exceeding 100 characters', () => {
      expect(() =>
        AgentSchema.parse({ ...validAgentData, name: 'x'.repeat(101) })
      ).toThrow(/cannot exceed 100 characters/);
    });

    it('rejects invalid timestamps', () => {
      expect(() =>
        AgentSchema.parse({ ...validAgentData, createdAt: 'invalid-date' })
      ).toThrow();
    });
  });

  describe('AgentRuntimeStateSchema', () => {
    it('parses valid runtime snapshot', () => {
      const runtime = AgentRuntimeStateSchema.parse({
        agentId: 'agent-123',
        status: 'running',
        processStatus: 'running',
        currentTaskId: 'task-01',
        currentSessionId: 'sess-01',
        startedAt: validTimestamp,
        updatedAt: validTimestamp
      });

      expect(runtime.agentId).toBe('agent-123');
      expect(runtime.status).toBe('running');
      expect(runtime.processStatus).toBe('running');
      expect(runtime.currentTaskId).toBe('task-01');
    });

    it('validates waiting reasons', () => {
      const validReasons = [
        'prompt_input',
        'permission_approval',
        'resource_wait',
        'network_wait',
        'other'
      ] as const;

      for (const reason of validReasons) {
        expect(() =>
          AgentRuntimeStateSchema.parse({
            agentId: 'agent-123',
            status: 'waiting',
            processStatus: 'running',
            waitingReason: reason,
            updatedAt: validTimestamp
          })
        ).not.toThrow();
      }

      expect(() =>
        AgentRuntimeStateSchema.parse({
          agentId: 'agent-123',
          status: 'waiting',
          waitingReason: 'invalid_reason_string',
          updatedAt: validTimestamp
        })
      ).toThrow();
    });
  });

  describe('CreateAgentSchema and UpdateAgentSchema', () => {
    it('validates valid creation payload with defaults', () => {
      const input = {
        name: 'Charlie',
        deskId: 'desk-charlie'
      };
      const parsed = CreateAgentSchema.parse(input);
      expect(parsed.name).toBe('Charlie');
      expect(parsed.role).toBe('Engineer');
      expect(parsed.profileId).toBe('mock');
      expect(parsed.workspace).toBe('./workspaces/default');
    });

    it('rejects invalid profileId on creation', () => {
      expect(() =>
        CreateAgentSchema.parse({
          name: 'Charlie',
          profileId: 'evil-shell'
        })
      ).toThrow();
    });

    it('rejects unknown fields on UpdateAgentSchema (strict)', () => {
      expect(() =>
        UpdateAgentSchema.parse({
          name: 'Charlie Updated',
          unknownField: 'malicious'
        })
      ).toThrow();
    });
  });

  describe('Process I/O and Control Schemas', () => {
    it('validates ProcessStdinSchema', () => {
      expect(ProcessStdinSchema.parse({ data: 'hello' }).data).toBe('hello');
      expect(() => ProcessStdinSchema.parse({})).toThrow();
      expect(() => ProcessStdinSchema.parse({ data: 123 })).toThrow();
    });

    it('validates ProcessResizeSchema with defaults and boundaries', () => {
      const defaultResize = ProcessResizeSchema.parse({});
      expect(defaultResize.cols).toBe(80);
      expect(defaultResize.rows).toBe(24);

      const customResize = ProcessResizeSchema.parse({ cols: 120, rows: 40 });
      expect(customResize.cols).toBe(120);
      expect(customResize.rows).toBe(40);

      expect(() => ProcessResizeSchema.parse({ cols: 0, rows: 24 })).toThrow();
      expect(() => ProcessResizeSchema.parse({ cols: 80, rows: -5 })).toThrow();
    });

    it('validates StopAgentProcessSchema', () => {
      const stopped = StopAgentProcessSchema.parse({
        exitCode: 0,
        signal: 'SIGTERM',
        force: false,
        timeoutMs: 3000
      });
      expect(stopped.exitCode).toBe(0);
      expect(stopped.signal).toBe('SIGTERM');
      expect(stopped.force).toBe(false);
      expect(stopped.timeoutMs).toBe(3000);

      expect(() => StopAgentProcessSchema.parse({ timeoutMs: -10 })).toThrow();
    });
  });
});

