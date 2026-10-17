import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { PtyProcessAdapter } from './ptyAdapter.js';
import type { CliProfile } from './profileConfig.js';
import { ProcessSpawnError, ProcessNotFoundError } from '../domain/errors.js';

describe('node-pty Process Adapter (P06.3)', () => {
  let tempWorkspace: string;
  let adapter: PtyProcessAdapter;

  beforeEach(() => {
    tempWorkspace = fs.mkdtempSync(path.join(os.tmpdir(), 'creature-pty-test-'));
    adapter = new PtyProcessAdapter();
  });

  afterEach(() => {
    adapter.dispose();
    try {
      fs.rmSync(tempWorkspace, { recursive: true, force: true });
    } catch {
      // ignore
    }
  });

  it('rejects spawn when workspace path does not exist on disk', async () => {
    const nonExistent = path.join(tempWorkspace, 'does-not-exist');
    await expect(
      adapter.spawn({
        agentId: 'agent-fail',
        profileId: 'antigravity',
        workspacePath: nonExistent
      })
    ).rejects.toThrow(ProcessSpawnError);
  });

  it('launches a harmless interactive command, handles input, resize, and graceful stop', async () => {
    // Define a harmless test profile running node interactively
    const nodeExeName = path.basename(process.execPath);
    const testScript = `
      process.stdin.setEncoding('utf8');
      console.log('READY_FOR_INPUT');
      process.stdin.on('data', (d) => {
        const text = d.trim();
        if (text === 'ping') {
          console.log('PONG_RESPONSE');
        } else if (text === 'exit') {
          process.exit(0);
        }
      });
      process.on('SIGINT', () => {
        console.log('INTERRUPTED');
        process.exit(0);
      });
    `;

    const harmlessProfile: CliProfile = {
      id: 'antigravity', // matches adapter
      name: 'Harmless Node Runner',
      version: '1.0.0',
      description: 'Harmless test command runner',
      supportedOs: [process.platform],
      executableNames: [nodeExeName],
      envAllowlist: ['PATH', 'SYSTEMROOT', 'NODE_ENV'],
      capabilities: { interactive: true, supportsPty: true, canResize: true },
      standardPaths: () => [process.execPath],
      buildArgs: () => ['-e', testScript]
    };

    adapter.registerProfile(harmlessProfile);

    const handle = await adapter.spawn({
      agentId: 'agent-interactive-test',
      profileId: 'antigravity',
      workspacePath: tempWorkspace,
      cols: 80,
      rows: 24
    });

    expect(handle.isAlive()).toBe(true);
    expect(handle.pid).toBeGreaterThan(0);
    expect(handle.dimensions).toEqual({ cols: 80, rows: 24 });

    // Wait for READY_FOR_INPUT output
    const outputChunks: string[] = [];
    await new Promise<void>((resolve) => {
      const unsub = handle.onOutput((chunk) => {
        outputChunks.push(chunk);
        if (outputChunks.join('').includes('READY_FOR_INPUT')) {
          unsub();
          resolve();
        }
      });
    });

    // Test terminal resize
    handle.resize(120, 40);
    expect(handle.dimensions).toEqual({ cols: 120, rows: 40 });

    // Send input and verify response
    const pongPromise = new Promise<void>((resolve) => {
      const unsub = handle.onOutput((chunk) => {
        if (chunk.includes('PONG_RESPONSE')) {
          unsub();
          resolve();
        }
      });
    });

    handle.write('ping\r\n');
    await pongPromise;

    // Test graceful stop via Ctrl+C / stopGraceful
    const exitPayload = await handle.stopGraceful(5000);
    expect(exitPayload.exitCode).toBe(0);
    expect(handle.isAlive()).toBe(false);

    // Subsequent write should throw ProcessNotFoundError
    expect(() => handle.write('more data')).toThrow(ProcessNotFoundError);
  });

  it('replays the exit payload to listeners registered after process exit', async () => {
    const nodeExeName = path.basename(process.execPath);

    const exitingProfile: CliProfile = {
      id: 'antigravity',
      name: 'Quick Exit Process',
      version: '1.0.0',
      description: 'Process that exits immediately',
      supportedOs: [process.platform],
      executableNames: [nodeExeName],
      envAllowlist: ['PATH', 'SYSTEMROOT', 'NODE_ENV'],
      capabilities: { interactive: true, supportsPty: true, canResize: true },
      standardPaths: () => [process.execPath],
      buildArgs: () => ['-e', 'process.exit(7)']
    };

    adapter.registerProfile(exitingProfile);

    const handle = await adapter.spawn({
      agentId: 'agent-late-exit-listener',
      profileId: 'antigravity',
      workspacePath: tempWorkspace
    });

    // Wait until the handle has recorded the process exit.
    await new Promise<void>((resolve, reject) => {
      const deadline = setTimeout(() => {
        unsubscribe();
        reject(new Error('Process did not exit within 5 seconds'));
      }, 5000);

      const unsubscribe = handle.onExit(() => {
        clearTimeout(deadline);
        unsubscribe();
        resolve();
      });
    });

    const received: Array<{ exitCode: number; signal?: string }> = [];
    handle.onExit((payload) => received.push(payload));

    expect(handle.isAlive()).toBe(false);
    expect(received).toHaveLength(1);
    expect(received[0].exitCode).toBe(7);
  });
  it('terminates a hanging process immediately with stopForced', async () => {
    const nodeExeName = path.basename(process.execPath);
    // Process that ignores SIGINT to simulate an uncooperative or hanging process
    const hangingScript = `
      process.on('SIGINT', () => { /* ignore */ });
      setInterval(() => {}, 1000);
    `;

    const hangingProfile: CliProfile = {
      id: 'antigravity',
      name: 'Hanging Process',
      version: '1.0.0',
      description: 'Hanging process profile',
      supportedOs: [process.platform],
      executableNames: [nodeExeName],
      envAllowlist: ['PATH', 'SYSTEMROOT', 'NODE_ENV'],
      capabilities: { interactive: true, supportsPty: true, canResize: true },
      standardPaths: () => [process.execPath],
      buildArgs: () => ['-e', hangingScript]
    };

    adapter.registerProfile(hangingProfile);

    const handle = await adapter.spawn({
      agentId: 'agent-hanging-test',
      profileId: 'antigravity',
      workspacePath: tempWorkspace
    });

    expect(handle.isAlive()).toBe(true);

    const forcedResult = await handle.stopForced();
    expect(forcedResult.exitCode).toBe(1);
    expect(handle.isAlive()).toBe(false);
  });
});

