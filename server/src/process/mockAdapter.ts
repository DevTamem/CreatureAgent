import crypto from 'node:crypto';
import type { ApprovedProfileId, WaitingReason } from '@creature/shared';
import type {
  IProcessAdapter,
  IProcessHandle,
  ProcessDimensions,
  ProcessExitPayload,
  ProcessOutputListener,
  ProcessExitListener,
  ProcessErrorListener,
  ProcessSpawnOptions,
  MockScenarioType,
  MockScenarioOptions
} from './interfaces.js';
import { ProcessSpawnError } from '../domain/errors.js';

let nextMockPid = 5000;

export class MockProcessHandle implements IProcessHandle {
  public readonly id: string;
  public readonly agentId: string;
  public readonly pid: number;
  public readonly profileId: ApprovedProfileId;
  private _dimensions: ProcessDimensions;
  private _isAlive = true;
  private _isWaitingForInput = false;
  private _waitingReason: WaitingReason | null = null;
  private _simulateHang = false;

  private readonly outputListeners = new Set<ProcessOutputListener>();
  private readonly exitListeners = new Set<ProcessExitListener>();
  private readonly errorListeners = new Set<ProcessErrorListener>();
  private readonly timers = new Set<NodeJS.Timeout | ReturnType<typeof setImmediate>>();

  constructor(options: ProcessSpawnOptions) {
    this.id = `proc-${crypto.randomUUID().slice(0, 8)}`;
    this.agentId = options.agentId;
    this.pid = nextMockPid++;
    this.profileId = options.profileId;
    this._dimensions = {
      cols: options.cols ?? 80,
      rows: options.rows ?? 24
    };

    const mockOpts: MockScenarioOptions = {
      ...(options.mockOptions ?? {}),
      scenario: options.mockScenario ?? options.mockOptions?.scenario ?? 'default'
    };

    if (mockOpts.simulateHang) {
      this._simulateHang = true;
    }

    // Schedule initial scenario execution asynchronously on next tick
    const timer = setImmediate(() => {
      this.timers.delete(timer);
      if (!this._isAlive) return;
      this.runInitialScenario(mockOpts, options.workspacePath);
    });
    this.timers.add(timer);
  }

  public get dimensions(): ProcessDimensions {
    return { ...this._dimensions };
  }

  public isAlive(): boolean {
    return this._isAlive;
  }

  public isWaitingForInput(): boolean {
    return this._isWaitingForInput;
  }

  public getWaitingReason(): WaitingReason | null {
    return this._waitingReason;
  }

  public onOutput(listener: ProcessOutputListener): () => void {
    this.outputListeners.add(listener);
    return () => {
      this.outputListeners.delete(listener);
    };
  }

  public onExit(listener: ProcessExitListener): () => void {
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

  private emitOutput(data: string): void {
    if (!this._isAlive && !data.includes('stopped')) return;
    for (const listener of Array.from(this.outputListeners)) {
      try {
        listener(data);
      } catch {
        // Suppress listener errors
      }
    }
  }

  private emitExit(payload: ProcessExitPayload): void {
    if (!this._isAlive) return;
    this._isAlive = false;
    for (const listener of Array.from(this.exitListeners)) {
      try {
        listener(payload);
      } catch {
        // Suppress listener errors
      }
    }
    this.cleanupTimers();
  }

  private emitError(err: Error): void {
    for (const listener of Array.from(this.errorListeners)) {
      try {
        listener(err);
      } catch {
        // Suppress listener errors
      }
    }
  }

  private cleanupTimers(): void {
    for (const timer of this.timers) {
      clearImmediate(timer as ReturnType<typeof setImmediate>);
      clearTimeout(timer as NodeJS.Timeout);
    }
    this.timers.clear();
  }

  private runInitialScenario(opts: MockScenarioOptions, workspacePath: string): void {
    const scenario: MockScenarioType = opts.scenario ?? 'default';

    const welcomeMsg =
      opts.welcomeMessage ??
      `[MockAgent] Agent '${this.agentId}' initialized with profile '${this.profileId}' in workspace '${workspacePath}'.\r\n`;

    // 1. Welcome output
    this.emitOutput(welcomeMsg);

    switch (scenario) {
      case 'controlled_output': {
        const chunks = opts.outputChunks ?? [
          '[MockAgent] Step 1: Scanning environment...\r\n',
          '[MockAgent] Step 2: Preparing workspace...\r\n',
          '[MockAgent] Step 3: Ready for interaction.\r\n'
        ];
        for (const chunk of chunks) {
          this.emitOutput(chunk);
        }
        break;
      }

      case 'needs_input': {
        this._isWaitingForInput = true;
        this._waitingReason = opts.waitingReason ?? 'prompt_input';
        const prompt = opts.promptMessage ?? '[MockAgent] Waiting for user confirmation [y/N]: ';
        this.emitOutput(prompt);
        break;
      }

      case 'success': {
        this.emitOutput('[MockAgent] Operation completed successfully.\r\n');
        this.emitExit({ exitCode: 0 });
        break;
      }

      case 'nonzero_exit': {
        const code = opts.exitCode ?? 1;
        this.emitOutput(`[MockAgent] Error: process failed with exit code ${code}.\r\n`);
        this.emitExit({ exitCode: code, signal: opts.signal });
        break;
      }

      case 'crash': {
        const err = new Error('Mock process crashed unexpectedly');
        this.emitError(err);
        this.emitExit({ exitCode: opts.exitCode ?? 1, signal: 'SIGSEGV' });
        break;
      }

      case 'welcome':
      case 'default':
      case 'input_echo':
      default:
        // Stays running, awaits input or commands
        break;
    }
  }

  public write(data: string): void {
    if (!this._isAlive) {
      return;
    }

    // If waiting for input, resolve it and resume
    if (this._isWaitingForInput) {
      this._isWaitingForInput = false;
      this._waitingReason = null;
      this.emitOutput(`[MockAgent] Received input: ${data.trim()}. Resuming...\r\n`);
      return;
    }

    const trimmed = data.trim();

    // Check for interactive test control commands
    if (trimmed === 'crash') {
      this.emitError(new Error('Process crashed via command'));
      this.emitExit({ exitCode: 1, signal: 'SIGSEGV' });
      return;
    }

    if (trimmed.startsWith('exit')) {
      const parts = trimmed.split(' ');
      const code = parts[1] ? parseInt(parts[1], 10) : 0;
      this.emitExit({ exitCode: isNaN(code) ? 0 : code });
      return;
    }

    if (trimmed.startsWith('need_input')) {
      this._isWaitingForInput = true;
      this._waitingReason = 'prompt_input';
      this.emitOutput('[MockAgent] Confirmation needed: Proceed? (y/n): ');
      return;
    }

    if (trimmed === 'hang') {
      this._simulateHang = true;
      this.emitOutput('[MockAgent] Simulating hang on graceful stop.\r\n');
      return;
    }

    if (data.startsWith('echo ')) {
      this.emitOutput(data.slice(5) + (data.endsWith('\n') ? '' : '\r\n'));
      return;
    }

    // Default echo
    this.emitOutput(data.endsWith('\n') ? `[echo] ${data}` : `[echo] ${data}\r\n`);
  }

  public resize(cols: number, rows: number): void {
    this._dimensions = { cols, rows };
    if (this._isAlive) {
      this.emitOutput(`\r\n[MockAgent] Window resized to ${cols}x${rows}\r\n`);
    }
  }

  public async stopGraceful(_timeoutMs?: number): Promise<ProcessExitPayload> {
    if (!this._isAlive) {
      return { exitCode: 0 };
    }

    if (this._simulateHang) {
      // Simulate hung process that does not respond to SIGTERM
      return new Promise<ProcessExitPayload>(() => {
        // Never resolves; caller bounded timeout will force-stop
      });
    }

    const payload: ProcessExitPayload = { exitCode: 0, signal: 'SIGTERM' };
    this.emitOutput('[MockAgent] Gracefully stopping...\r\n');
    this.emitExit(payload);
    return payload;
  }

  public async stopForced(): Promise<ProcessExitPayload> {
    if (!this._isAlive) {
      return { exitCode: 0 };
    }

    const payload: ProcessExitPayload = { exitCode: 1, signal: 'SIGKILL' };
    this.emitOutput('[MockAgent] Process terminated forcefully.\r\n');
    this.emitExit(payload);
    return payload;
  }

  public dispose(): void {
    this._isAlive = false;
    this.cleanupTimers();
    this.outputListeners.clear();
    this.exitListeners.clear();
    this.errorListeners.clear();
  }
}

export class MockProcessAdapter implements IProcessAdapter {
  public readonly name = 'mock';

  public canHandle(profileId: ApprovedProfileId): boolean {
    return profileId === 'mock';
  }

  public async spawn(options: ProcessSpawnOptions): Promise<IProcessHandle> {
    const scenario = options.mockScenario ?? options.mockOptions?.scenario;
    if (scenario === 'startup_failure') {
      throw new ProcessSpawnError(
        options.mockOptions?.startupErrorMessage ?? 'Failed to spawn mock process: startup failure simulated'
      );
    }

    return new MockProcessHandle(options);
  }

  public dispose(): void {
    // No external resources to clean up for mock adapter
  }
}
