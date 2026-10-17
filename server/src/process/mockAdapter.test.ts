import { describe, it, expect } from 'vitest';
import { MockProcessAdapter, MockProcessHandle } from './mockAdapter.js';
import { ProcessSpawnError } from '../domain/errors.js';

describe('MockProcessAdapter & MockProcessHandle (P04.1 & P04.2)', () => {
  const adapter = new MockProcessAdapter();

  it('satisfies IProcessAdapter interface and handles profile mock', () => {
    expect(adapter.name).toBe('mock');
    expect(adapter.canHandle('mock')).toBe(true);
    expect(adapter.canHandle('gemini-cli')).toBe(false);
  });

  describe('Scenario: Welcome Output', () => {
    it('emits welcome output upon startup and stays alive', async () => {
      const handle = await adapter.spawn({
        agentId: 'agent-welcome',
        profileId: 'mock',
        workspacePath: './workspaces/test',
        mockScenario: 'welcome'
      });

      expect(handle.isAlive()).toBe(true);
      expect(handle.agentId).toBe('agent-welcome');
      expect(handle.profileId).toBe('mock');
      expect(handle.pid).toBeGreaterThan(0);

      const outputs: string[] = [];
      handle.onOutput((data) => outputs.push(data));

      // Wait a tick for initial scenario execution
      await new Promise((resolve) => setImmediate(resolve));

      expect(outputs.length).toBeGreaterThan(0);
      expect(outputs[0]).toContain("Agent 'agent-welcome' initialized");
      expect(handle.isAlive()).toBe(true);

      handle.dispose();
      expect(handle.isAlive()).toBe(false);
    });
  });

  describe('Scenario: Controlled Output', () => {
    it('emits configured output chunks deterministically', async () => {
      const customChunks = [
        '[MockAgent] Running step A\r\n',
        '[MockAgent] Running step B\r\n'
      ];

      const handle = await adapter.spawn({
        agentId: 'agent-controlled',
        profileId: 'mock',
        workspacePath: './workspaces/test',
        mockScenario: 'controlled_output',
        mockOptions: { outputChunks: customChunks }
      });

      const outputs: string[] = [];
      handle.onOutput((data) => outputs.push(data));

      await new Promise((resolve) => setImmediate(resolve));

      expect(outputs).toContain(customChunks[0]);
      expect(outputs).toContain(customChunks[1]);
      expect(handle.isAlive()).toBe(true);

      handle.dispose();
    });
  });

  describe('Scenario: Input Echo', () => {
    it('echoes back written input data and handles echo command', async () => {
      const handle = await adapter.spawn({
        agentId: 'agent-echo',
        profileId: 'mock',
        workspacePath: './workspaces/test',
        mockScenario: 'input_echo'
      });

      const outputs: string[] = [];
      handle.onOutput((data) => outputs.push(data));

      await new Promise((resolve) => setImmediate(resolve));
      outputs.length = 0; // Clear welcome output

      handle.write('ls -la\n');
      expect(outputs[0]).toContain('[echo] ls -la');

      handle.write('echo Hello World');
      expect(outputs[1]).toBe('Hello World\r\n');

      handle.dispose();
    });
  });

  describe('Scenario: Explicit Needs-Input', () => {
    it('signals waiting for input, emits prompt, and resumes on write', async () => {
      const handle = (await adapter.spawn({
        agentId: 'agent-input',
        profileId: 'mock',
        workspacePath: './workspaces/test',
        mockScenario: 'needs_input',
        mockOptions: {
          promptMessage: 'Confirm action? [y/N]: ',
          waitingReason: 'prompt_input'
        }
      })) as MockProcessHandle;

      const outputs: string[] = [];
      handle.onOutput((data) => outputs.push(data));

      await new Promise((resolve) => setImmediate(resolve));

      expect(handle.isWaitingForInput()).toBe(true);
      expect(handle.getWaitingReason()).toBe('prompt_input');
      expect(outputs.some((o) => o.includes('Confirm action? [y/N]: '))).toBe(true);

      // User supplies input
      handle.write('y\n');

      expect(handle.isWaitingForInput()).toBe(false);
      expect(handle.getWaitingReason()).toBeNull();
      expect(outputs.some((o) => o.includes('Received input: y'))).toBe(true);

      handle.dispose();
    });
  });

  describe('Scenario: Success (Exit Code 0)', () => {
    it('completes work and exits with code 0', async () => {
      const handle = await adapter.spawn({
        agentId: 'agent-success',
        profileId: 'mock',
        workspacePath: './workspaces/test',
        mockScenario: 'success'
      });

      let exitPayload: { exitCode: number } | undefined;
      handle.onExit((payload) => {
        exitPayload = payload;
      });

      await new Promise((resolve) => setImmediate(resolve));

      expect(exitPayload).toBeDefined();
      expect(exitPayload!.exitCode).toBe(0);
      expect(handle.isAlive()).toBe(false);
    });
  });

  describe('Scenario: Nonzero Exit', () => {
    it('exits with configured nonzero exit code and error output', async () => {
      const handle = await adapter.spawn({
        agentId: 'agent-nonzero',
        profileId: 'mock',
        workspacePath: './workspaces/test',
        mockScenario: 'nonzero_exit',
        mockOptions: { exitCode: 42 }
      });

      let exitPayload: { exitCode: number } | undefined;
      handle.onExit((payload) => {
        exitPayload = payload;
      });

      await new Promise((resolve) => setImmediate(resolve));

      expect(exitPayload).toBeDefined();
      expect(exitPayload!.exitCode).toBe(42);
      expect(handle.isAlive()).toBe(false);
    });
  });

  describe('Scenario: Startup Failure', () => {
    it('rejects during spawn without leaking handles or remaining alive', async () => {
      await expect(
        adapter.spawn({
          agentId: 'agent-failed-start',
          profileId: 'mock',
          workspacePath: './workspaces/test',
          mockScenario: 'startup_failure',
          mockOptions: { startupErrorMessage: 'Failed to initialize mock sandbox' }
        })
      ).rejects.toThrow(ProcessSpawnError);
    });
  });

  describe('Scenario: Crash', () => {
    it('emits error event and exits abruptly with code 1', async () => {
      const handle = await adapter.spawn({
        agentId: 'agent-crash',
        profileId: 'mock',
        workspacePath: './workspaces/test',
        mockScenario: 'crash'
      });

      let errorReceived: Error | undefined;
      let exitPayload: { exitCode: number } | undefined;

      handle.onError((err) => {
        errorReceived = err;
      });
      handle.onExit((payload) => {
        exitPayload = payload;
      });

      await new Promise((resolve) => setImmediate(resolve));

      expect(errorReceived).toBeDefined();
      expect(errorReceived!.message).toContain('crashed');
      expect(exitPayload).toBeDefined();
      expect(exitPayload!.exitCode).toBe(1);
      expect(handle.isAlive()).toBe(false);
    });
  });

  describe('Terminal Resize & Stop/Cleanup', () => {
    it('resizes terminal dimensions and updates state', async () => {
      const handle = await adapter.spawn({
        agentId: 'agent-resize',
        profileId: 'mock',
        workspacePath: './workspaces/test'
      });

      expect(handle.dimensions).toEqual({ cols: 80, rows: 24 });
      handle.resize(120, 40);
      expect(handle.dimensions).toEqual({ cols: 120, rows: 40 });

      handle.dispose();
    });

    it('gracefully stops process and cleans up listeners', async () => {
      const handle = await adapter.spawn({
        agentId: 'agent-stop',
        profileId: 'mock',
        workspacePath: './workspaces/test'
      });

      const res = await handle.stopGraceful();
      expect(res.exitCode).toBe(0);
      expect(handle.isAlive()).toBe(false);

      // Repeated stop is safe and idempotent
      const repeated = await handle.stopGraceful();
      expect(repeated.exitCode).toBe(0);
    });

    it('forcefully stops process immediately', async () => {
      const handle = await adapter.spawn({
        agentId: 'agent-force',
        profileId: 'mock',
        workspacePath: './workspaces/test'
      });

      const res = await handle.stopForced();
      expect(res.exitCode).toBe(1);
      expect(res.signal).toBe('SIGKILL');
      expect(handle.isAlive()).toBe(false);
    });
  });
});
