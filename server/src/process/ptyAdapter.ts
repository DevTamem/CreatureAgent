import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import * as nodePty from 'node-pty';
import type { IPty } from 'node-pty';
import type { ApprovedProfileId } from '@creature/shared';
import type {
  IProcessAdapter,
  IProcessHandle,
  ProcessDimensions,
  ProcessExitListener,
  ProcessExitPayload,
  ProcessOutputListener,
  ProcessErrorListener,
  ProcessSpawnOptions
} from './interfaces.js';
import {
  type CliProfile,
  getProfileConfig,
  resolveProfileExecutable,
  filterProfileEnv
} from './profileConfig.js';
import { ProcessNotFoundError, ProcessSpawnError } from '../domain/errors.js';
import { logger } from '../logger.js';

const execAsync = promisify(exec);

// Node-pty export normalization across ESM/CJS
type SpawnPtyFn = typeof nodePty.spawn;
const spawnPty: SpawnPtyFn =
  (nodePty as unknown as { spawn?: SpawnPtyFn }).spawn ??
  (nodePty as unknown as { default?: { spawn?: SpawnPtyFn } }).default?.spawn ??
  nodePty.spawn;

/**
 * Windows ConPTY Notes:
 * - On Windows 10 build 17763 and newer, Microsoft provides the Pseudo Console (ConPTY) infrastructure.
 * - node-pty uses ConPTY when `useConpty: true` is passed (default on Windows).
 * - ConPTY translates Windows Console API calls into VT100/ANSI terminal sequences and vice-versa.
 * - Cancellation / Interrupt: Writing ASCII `\x03` (Ctrl+C) to PTY stdin sends the interrupt signal.
 * - Resizing: ConPTY dynamically redraws output wrapping to the requested `cols` and `rows`.
 * - Forced termination: When killing child processes on Windows, process trees can linger if not killed
 *   hierarchically (`taskkill /F /T /PID`). We provide tree kill fallback for Windows.
 */
export class PtyProcessHandle implements IProcessHandle {
  public readonly id: string;
  public readonly agentId: string;
  public readonly pid: number;
  public readonly profileId: ApprovedProfileId;
  public dimensions: ProcessDimensions;

  private alive = true;
  private readonly outputListeners = new Set<ProcessOutputListener>();
  private readonly exitListeners = new Set<ProcessExitListener>();
  private readonly errorListeners = new Set<ProcessErrorListener>();
  private exitPayload: ProcessExitPayload | null = null;
  private readonly ptyProcess: IPty;
  private ptyDisposables: Array<{ dispose: () => void }> = [];

  constructor(
    agentId: string,
    profileId: ApprovedProfileId,
    ptyProcess: IPty,
    initialDimensions: ProcessDimensions
  ) {
    this.id = `pty-${crypto.randomUUID().slice(0, 8)}`;
    this.agentId = agentId;
    this.pid = ptyProcess.pid;
    this.profileId = profileId;
    this.dimensions = { ...initialDimensions };
    this.ptyProcess = ptyProcess;

    const dataSub = this.ptyProcess.onData((data: string) => {
      for (const listener of this.outputListeners) {
        try {
          listener(data);
        } catch (err) {
          logger.error(`Error in pty onOutput listener for agent ${this.agentId}:`, err);
        }
      }
    });
    this.ptyDisposables.push(dataSub);

    const exitSub = this.ptyProcess.onExit(({ exitCode, signal }) => {
      this.alive = false;
      const normalizedExit: ProcessExitPayload = {
        exitCode: typeof exitCode === 'number' ? exitCode : 0,
        signal: signal !== undefined ? String(signal) : undefined
      };
      this.exitPayload = normalizedExit;

      for (const listener of this.exitListeners) {
        try {
          listener(normalizedExit);
        } catch (err) {
          logger.error(`Error in pty onExit listener for agent ${this.agentId}:`, err);
        }
      }
      this.disposePtyListeners();
    });
    this.ptyDisposables.push(exitSub);
  }

  public isAlive(): boolean {
    return this.alive;
  }

  public write(data: string): void {
    if (!this.alive) {
      throw new ProcessNotFoundError(this.agentId);
    }
    this.ptyProcess.write(data);
  }

  public resize(cols: number, rows: number): void {
    if (!this.alive) {
      return;
    }
    const safeCols = Math.max(1, Math.min(500, cols));
    const safeRows = Math.max(1, Math.min(500, rows));
    this.dimensions = { cols: safeCols, rows: safeRows };
    try {
      this.ptyProcess.resize(safeCols, safeRows);
    } catch (err) {
      logger.warn(`Failed to resize PTY for agent ${this.agentId}`, { error: String(err) });
    }
  }

  public stopGraceful(timeoutMs: number = 3000): Promise<ProcessExitPayload> {
    if (!this.alive) {
      return Promise.resolve(this.exitPayload ?? { exitCode: 0 });
    }

    return new Promise<ProcessExitPayload>((resolve, reject) => {
      let timer: NodeJS.Timeout | null = null;

      const onExit = (payload: ProcessExitPayload) => {
        if (timer) clearTimeout(timer);
        resolve(payload);
      };

      this.exitListeners.add(onExit);

      timer = setTimeout(() => {
        this.exitListeners.delete(onExit);
        reject(new Error(`Graceful stop timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      try {
        // Send Ctrl+C (ASCII 3) into PTY to signal cancellation
        this.ptyProcess.write('\x03');
        // Only pass signal on non-Windows; WindowsTerminal does not support signals
        if (process.platform !== 'win32') {
          this.ptyProcess.kill('SIGINT');
        }
      } catch (err) {
        if (timer) clearTimeout(timer);
        this.exitListeners.delete(onExit);
        reject(err);
      }
    });
  }

  public async stopForced(): Promise<ProcessExitPayload> {
    if (!this.alive) {
      return this.exitPayload ?? { exitCode: 1, signal: 'SIGKILL' };
    }

    this.alive = false;

    try {
      if (process.platform === 'win32') {
        this.ptyProcess.kill();
      } else {
        this.ptyProcess.kill('SIGKILL');
      }
    } catch {
      try {
        this.ptyProcess.kill();
      } catch {
        // ignore
      }
    }

    if (this.pid > 0) {
      try {
        process.kill(this.pid, 'SIGKILL');
      } catch {
        // Process may have already exited
      }
    }

    // On Windows, ensure the entire process tree is terminated if pid is valid
    if (process.platform === 'win32' && this.pid > 0) {
      try {
        await execAsync(`taskkill /F /T /PID ${this.pid}`, {
          timeout: 1500,
          windowsHide: true
        });
      } catch {
        // Process may have already exited
      }
    }

    const payload: ProcessExitPayload = { exitCode: 1, signal: 'SIGKILL' };
    this.exitPayload = payload;

    for (const listener of this.exitListeners) {
      try {
        listener(payload);
      } catch {
        // ignore
      }
    }

    this.disposePtyListeners();
    return payload;
  }

  public dispose(): void {
    this.outputListeners.clear();
    this.exitListeners.clear();
    this.errorListeners.clear();
    this.disposePtyListeners();
    if (this.alive) {
      void this.stopForced().catch(() => {});
    }
  }

  public onOutput(listener: ProcessOutputListener): () => void {
    this.outputListeners.add(listener);
    return () => {
      this.outputListeners.delete(listener);
    };
  }

  public onExit(listener: ProcessExitListener): () => void {
    if (this.exitPayload !== null) {
      try {
        listener(this.exitPayload);
      } catch (err) {
        logger.error(`Error in late pty onExit listener for agent ${this.agentId}:`, err);
      }

      return () => {
        this.exitListeners.delete(listener);
      };
    }

    this.exitListeners.add(listener);
    return () => {
      this.exitListeners.delete(listener);
    };
  }

  public onError(listener: ProcessErrorListener): () => void {
    this.errorListeners.add(listener);
    return () => {
      this.errorListeners.delete(listener);
    };
  }

  private disposePtyListeners(): void {
    for (const d of this.ptyDisposables) {
      try {
        d.dispose();
      } catch {
        // ignore
      }
    }
    this.ptyDisposables = [];
  }
}

export class PtyProcessAdapter implements IProcessAdapter {
  public readonly name = 'node-pty-adapter';
  private readonly customProfiles = new Map<string, CliProfile>();

  public registerProfile(profile: CliProfile): void {
    this.customProfiles.set(profile.id, profile);
  }

  public canHandle(profileId: ApprovedProfileId): boolean {
    if (this.customProfiles.has(profileId)) {
      return true;
    }
    return profileId === 'antigravity' || profileId === 'gemini-cli';
  }

  public async spawn(options: ProcessSpawnOptions): Promise<IProcessHandle> {
    const profile =
      this.customProfiles.get(options.profileId) ??
      getProfileConfig(options.profileId);

    // Validate workspace path
    const resolvedWorkspace = path.resolve(options.workspacePath);
    if (!fs.existsSync(resolvedWorkspace)) {
      throw new ProcessSpawnError(`Workspace path '${options.workspacePath}' does not exist on disk`);
    }

    // Resolve executable safely
    const executable = resolveProfileExecutable(profile, {
      customExecutablePath: options.customExecutablePath
    });

    // Build discrete argument array
    const args = profile.buildArgs({
      workspacePath: resolvedWorkspace,
      prompt: options.prompt,
      mode: options.mode,
      model: options.model,
      effort: options.effort,
      extraArgs: options.extraArgs
    });

    // Filter environment to allowlisted keys
    const filteredEnv = filterProfileEnv(profile, options.env ?? process.env);

    const cols = options.cols ?? 80;
    const rows = options.rows ?? 24;

    try {
      const ptyProcess = spawnPty(executable, args, {
        name: 'xterm-256color',
        cols,
        rows,
        cwd: resolvedWorkspace,
        env: filteredEnv,
        useConpty: process.platform === 'win32'
      });

      return new PtyProcessHandle(
        options.agentId,
        options.profileId,
        ptyProcess,
        { cols, rows }
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new ProcessSpawnError(`Failed to spawn PTY process '${executable}': ${message}`);
    }
  }

  public dispose(): void {
    this.customProfiles.clear();
  }
}
