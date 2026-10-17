import type { ApprovedProfileId, WaitingReason } from '@creature/shared';

export interface ProcessDimensions {
  cols: number;
  rows: number;
}

export interface ProcessExitPayload {
  exitCode: number;
  signal?: string;
}

export type ProcessOutputListener = (data: string) => void;
export type ProcessExitListener = (payload: ProcessExitPayload) => void;
export type ProcessErrorListener = (err: Error) => void;

export type MockScenarioType =
  | 'default'
  | 'welcome'
  | 'controlled_output'
  | 'input_echo'
  | 'needs_input'
  | 'success'
  | 'nonzero_exit'
  | 'startup_failure'
  | 'crash';

export interface MockScenarioOptions {
  scenario?: MockScenarioType;
  welcomeMessage?: string;
  outputChunks?: string[];
  exitCode?: number;
  signal?: string;
  startupErrorMessage?: string;
  promptMessage?: string;
  waitingReason?: WaitingReason;
  simulateHang?: boolean;
  autoExit?: boolean;
}

export interface ProcessSpawnOptions {
  agentId: string;
  profileId: ApprovedProfileId;
  workspacePath: string;
  cols?: number;
  rows?: number;
  env?: Record<string, string>;
  prompt?: string;
  mode?: 'auto' | 'plan' | 'accept-edits';
  model?: string;
  effort?: 'low' | 'medium' | 'high' | 'xhigh' | 'max';
  customExecutablePath?: string;
  extraArgs?: string[];
  mockScenario?: MockScenarioType;
  mockOptions?: MockScenarioOptions;
}

export interface IProcessHandle {
  readonly id: string;
  readonly agentId: string;
  readonly pid: number;
  readonly profileId: ApprovedProfileId;
  readonly dimensions: ProcessDimensions;
  isAlive(): boolean;
  write(data: string): void;
  resize(cols: number, rows: number): void;
  stopGraceful(timeoutMs?: number): Promise<ProcessExitPayload>;
  stopForced(): Promise<ProcessExitPayload>;
  dispose(): void;
  onOutput(listener: ProcessOutputListener): () => void;
  onExit(listener: ProcessExitListener): () => void;
  onError(listener: ProcessErrorListener): () => void;
}

export interface IProcessAdapter {
  readonly name: string;
  canHandle(profileId: ApprovedProfileId): boolean;
  spawn(options: ProcessSpawnOptions): Promise<IProcessHandle>;
  dispose?(): Promise<void> | void;
}

