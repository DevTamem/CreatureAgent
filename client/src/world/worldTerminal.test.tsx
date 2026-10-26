// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react';
import type { Agent, Desk, PublicAppConfig, Task } from '@creature/shared';
import {
  App,
  CreatureApiClient,
  SocketConnectionManager,
  TerminalPanel,
  formatProcessDuration,
  resolveWorkstationComputerInspection,
  type SocketLike
} from '../index.js';

class MockSocket implements SocketLike {
  public id = 'socket-p13-1';
  public connected = false;
  public emitted: { event: string; args: unknown[] }[] = [];
  private listeners = new Map<string, Set<(...args: unknown[]) => void>>();
  private ioListeners = new Map<string, Set<(...args: unknown[]) => void>>();

  public io = {
    on: (event: string, listener: (...args: unknown[]) => void) => {
      if (!this.ioListeners.has(event)) {
        this.ioListeners.set(event, new Set());
      }
      this.ioListeners.get(event)!.add(listener);
    },
    off: (event: string, listener?: (...args: unknown[]) => void) => {
      if (!listener) {
        this.ioListeners.delete(event);
      } else {
        this.ioListeners.get(event)?.delete(listener);
      }
    }
  };

  public on(event: string, listener: (...args: unknown[]) => void): this {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(listener);
    return this;
  }

  public off(event: string, listener?: (...args: unknown[]) => void): this {
    if (!listener) {
      this.listeners.delete(event);
    } else {
      this.listeners.get(event)?.delete(listener);
    }
    return this;
  }

  public emit(event: string, ...args: unknown[]): this {
    this.emitted.push({ event, args });
    return this;
  }

  public connect(): this {
    this.connected = true;
    this.triggerServerEvent('connect');
    return this;
  }

  public disconnect(): this {
    this.connected = false;
    this.triggerServerEvent('disconnect', 'io client disconnect');
    return this;
  }

  public triggerServerEvent(event: string, ...args: unknown[]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      fn(...args);
    }
  }

  public triggerIoEvent(event: string, ...args: unknown[]): void {
    const set = this.ioListeners.get(event);
    if (!set) return;
    for (const fn of set) {
      fn(...args);
    }
  }
}

const T0 = '2026-10-26T18:00:00.000Z';
const T1 = '2026-10-26T18:00:14.000Z';

function makeConfig(): PublicAppConfig {
  return {
    schemaVersion: 1,
    officeName: 'Creature Studio 3D',
    allowedWorkspaceRoots: ['./workspaces'],
    maxConcurrentProcesses: 4,
    terminalBufferMaxLines: 1000,
    defaultAgentModel: 'mock',
    hasGithubToken: false,
    updatedAt: T0
  };
}

function makeDesks(): Desk[] {
  return [
    {
      id: 'desk-1',
      name: 'Desk 1 — Window Bay',
      position: { x: -4, y: 0, z: -3 },
      rotation: 0,
      assignedAgentId: 'agent-fox',
      createdAt: T0,
      updatedAt: T0
    },
    {
      id: 'desk-2',
      name: 'Desk 2 — Empty Bay',
      position: { x: 0, y: 0, z: -3 },
      rotation: 0,
      assignedAgentId: null,
      createdAt: T0,
      updatedAt: T0
    },
    {
      id: 'desk-3',
      name: 'Desk 3 — Active Bay',
      position: { x: 4, y: 0, z: -3 },
      rotation: 0,
      assignedAgentId: 'agent-owl',
      createdAt: T0,
      updatedAt: T0
    }
  ];
}

function makeAgent(overrides: Partial<Agent> = {}): Agent {
  return {
    id: 'agent-fox',
    name: 'Kit the Fox',
    role: 'Full-Stack Builder',
    speciesId: 'species-fox',
    appearanceId: 'appearance-amber',
    deskId: 'desk-1',
    profileId: 'mock',
    workspace: './workspaces/default',
    repositoryId: null,
    version: 1,
    status: 'idle',
    processStatus: 'stopped',
    currentTaskId: null,
    currentSessionId: null,
    startedAt: null,
    stoppedAt: null,
    exitCode: null,
    terminationSignal: null,
    waitingReason: null,
    lastError: null,
    archivedAt: null,
    createdAt: T0,
    updatedAt: T0,
    ...overrides
  };
}

describe('Phase 13 — In-World Workstations & Safe Terminal Connection', () => {
  beforeEach(() => {
    globalThis.localStorage?.clear();
  });

  afterEach(() => {
    cleanup();
  });

  describe('P13.1 Workstation computer interaction & desk->agent->session mapping', () => {
    it('maps desk ID -> assigned agent ID -> active terminal session and never auto-starts processes', () => {
      const desks = makeDesks();
      const stoppedFox = makeAgent({
        id: 'agent-fox',
        deskId: 'desk-1',
        status: 'idle',
        processStatus: 'stopped',
        currentSessionId: null
      });
      const runningOwl = makeAgent({
        id: 'agent-owl',
        name: 'Archimedes the Owl',
        speciesId: 'species-owl',
        deskId: 'desk-3',
        status: 'running',
        processStatus: 'running',
        currentSessionId: 'term_agent-owl_101'
      });

      // 1. Empty desk -> empty_desk + shouldPresentHiringModal
      const emptyInspection = resolveWorkstationComputerInspection(
        'desk-2',
        [stoppedFox, runningOwl],
        desks
      );
      expect(emptyInspection).toMatchObject({
        state: 'empty_desk',
        deskId: 'desk-2',
        agentId: null,
        sessionId: null,
        shouldPresentHiringModal: true,
        autoStartProcess: false
      });

      // 2. Stopped agent -> stopped_agent + no auto-start
      const stoppedInspection = resolveWorkstationComputerInspection(
        'desk-1',
        [stoppedFox, runningOwl],
        desks
      );
      expect(stoppedInspection).toMatchObject({
        state: 'stopped_agent',
        deskId: 'desk-1',
        agentId: 'agent-fox',
        sessionId: null,
        processStatus: 'stopped',
        shouldPresentHiringModal: false,
        autoStartProcess: false
      });

      // 3. Running agent -> active_terminal + active session ID
      const activeInspection = resolveWorkstationComputerInspection(
        'desk-3',
        [stoppedFox, runningOwl],
        desks
      );
      expect(activeInspection).toMatchObject({
        state: 'active_terminal',
        deskId: 'desk-3',
        agentId: 'agent-owl',
        sessionId: 'term_agent-owl_101',
        processStatus: 'running',
        shouldPresentHiringModal: false,
        autoStartProcess: false
      });
    });

    it('presents the stopped agent status and explicit Start action without auto-starting or auto-stopping', async () => {
      const mockSocket = new MockSocket();
      const socketManager = new SocketConnectionManager({
        autoConnect: true,
        socketFactory: () => mockSocket
      });

      const stoppedAgent = makeAgent({
        id: 'agent-fox',
        status: 'idle',
        processStatus: 'stopped',
        currentSessionId: null
      });

      const onStart = vi.fn().mockResolvedValue(undefined);
      const onStop = vi.fn().mockResolvedValue(undefined);

      render(
        <TerminalPanel
          agent={stoppedAgent}
          socketManager={socketManager}
          onStartProcess={onStart}
          onStopProcess={onStop}
          variant="overlay"
        />
      );

      // Opening the workstation computer overlay never auto-starts or auto-stops a process
      expect(onStart).not.toHaveBeenCalled();
      expect(onStop).not.toHaveBeenCalled();

      // Simulate backend returning PROCESS_NOT_FOUND on attach probe for stopped agent
      act(() => {
        mockSocket.triggerServerEvent('operation:error', {
          code: 'PROCESS_NOT_FOUND',
          message: "Active process for agent 'agent-fox' not found",
          context: 'terminal:attach',
          timestamp: T0
        });
      });

      // Shows honest stopped status badge and stopped banner with explicit Start action
      expect(
        screen.getByTestId('terminal-process-status').getAttribute('data-process-status')
      ).toBe('stopped');
      expect(screen.getByTestId('terminal-stopped-banner').textContent).toContain(
        'Workstation Agent Stopped — Status: IDLE'
      );
      expect(screen.queryByTestId('terminal-error-banner')).toBeNull();

      // Clicking explicit Start Process button triggers onStartProcess
      fireEvent.click(screen.getByTestId('terminal-stopped-start-btn'));
      await waitFor(() => {
        expect(onStart).toHaveBeenCalledWith('agent-fox', { mockScenario: 'input_echo' });
      });
    });

    it('presents the in-world hiring modal when inspecting an empty workstation computer and opens terminal when occupied', async () => {
      const mockSocket = new MockSocket();
      const socketManager = new SocketConnectionManager({
        autoConnect: true,
        socketFactory: () => mockSocket
      });

      const agentsStore: Agent[] = [
        makeAgent({
          id: 'agent-fox',
          deskId: 'desk-1',
          status: 'idle',
          processStatus: 'stopped'
        })
      ];
      const desksStore: Desk[] = makeDesks();

      const api = new CreatureApiClient();
      vi.spyOn(api, 'getConfig').mockResolvedValue(makeConfig());
      vi.spyOn(api, 'listAgents').mockImplementation(async () => [...agentsStore]);
      vi.spyOn(api, 'listTasks').mockResolvedValue([] as Task[]);
      vi.spyOn(api, 'listDesks').mockImplementation(async () => [...desksStore]);
      const startSpy = vi.spyOn(api, 'startAgent').mockResolvedValue(agentsStore[0]);
      const stopSpy = vi.spyOn(api, 'stopAgent').mockResolvedValue(agentsStore[0]);

      render(<App apiClient={api} socketManager={socketManager} initialTab="world" />);

      await waitFor(
        () => {
          expect(screen.getByTestId('world-fallback')).toBeTruthy();
        },
        { timeout: 10000 }
      );

      // 1. Inspect empty workstation computer (desk-2) -> presents hiring interaction modal pre-selected to desk-2
      fireEvent.click(screen.getByTestId('world-computer-interact-desk-2'));

      await waitFor(() => {
        expect(screen.getByTestId('world-desk-panel')).toBeTruthy();
        expect(screen.getByTestId('world-hiring-modal')).toBeTruthy();
      });
      const hireDeskSelect = screen.getByTestId('hire-desk-select') as HTMLSelectElement;
      expect(hireDeskSelect.value).toBe('desk-2');

      // Dismiss empty workstation modal with Escape
      fireEvent.keyDown(screen.getByTestId('world-desk-panel'), {
        key: 'Escape',
        code: 'Escape'
      });
      await waitFor(() => {
        expect(screen.queryByTestId('world-desk-panel')).toBeNull();
      });

      // 2. Inspect occupied workstation computer (desk-1) -> opens workstation terminal overlay
      fireEvent.click(screen.getByTestId('world-computer-interact-desk-1'));

      await waitFor(() => {
        expect(screen.getByTestId('terminal-slide-over')).toBeTruthy();
        expect(screen.getByTestId('terminal-stopped-banner')).toBeTruthy();
      });

      // Opening terminal for stopped agent-fox never auto-starts or auto-stops
      expect(startSpy).not.toHaveBeenCalled();
      expect(stopSpy).not.toHaveBeenCalled();
    });
  });

  describe('P13.2 Safe connection to real backend terminal, raw input, hotkey isolation & resize', () => {
    it('streams authentic output, sends raw keystrokes and commands, blocks WASD/E hotkeys, and syncs resize', async () => {
      const mockSocket = new MockSocket();
      const socketManager = new SocketConnectionManager({
        autoConnect: true,
        socketFactory: () => mockSocket
      });

      const runningAgent = makeAgent({
        id: 'agent-owl',
        name: 'Archimedes',
        deskId: 'desk-3',
        status: 'running',
        processStatus: 'running',
        currentSessionId: 'session-owl-1',
        startedAt: T0
      });

      const docKeySpy = vi.fn();
      window.addEventListener('keydown', docKeySpy);

      try {
        render(
          <TerminalPanel
            agent={runningAgent}
            socketManager={socketManager}
            variant="overlay"
          />
        );

        // Attach emitted on mount
        expect(
          mockSocket.emitted.some(
            (e) =>
              e.event === 'terminal:attach' &&
              (e.args[0] as { agentId: string }).agentId === 'agent-owl'
          )
        ).toBe(true);

        // Backend attaches session and sends initial history
        act(() => {
          mockSocket.triggerServerEvent('terminal:attached', {
            sessionId: 'session-owl-1',
            agentId: 'agent-owl',
            history: ['agy> Ready in ./workspaces/default\r\n'],
            cols: 100,
            rows: 30,
            status: 'active',
            seq: 1,
            timestamp: T0
          });
        });

        await waitFor(() => {
          expect(screen.getByTestId('terminal-viewer-state').textContent).toContain('Attached');
          expect(
            screen.getByTestId('terminal-process-status').getAttribute('data-process-status')
          ).toBe('running');
          expect(screen.getByTestId('terminal-transcript').textContent).toContain(
            'agy> Ready in ./workspaces/default'
          );
        });

        // Stream authentic chunk (seq 2)
        act(() => {
          mockSocket.triggerServerEvent('terminal:output', {
            sessionId: 'session-owl-1',
            agentId: 'agent-owl',
            data: 'Executing test suite...\r\n',
            seq: 2,
            timestamp: T0
          });
        });

        await waitFor(() => {
          expect(screen.getByTestId('terminal-transcript').textContent).toContain(
            'Executing test suite...'
          );
        });

        // Raw keystrokes inside terminal host send terminal:input and NEVER trigger global WASD/E hotkeys
        const xtermHost = screen.getByTestId('terminal-xterm-host');
        fireEvent.keyDown(xtermHost, { key: 'w', code: 'KeyW' });
        fireEvent.keyDown(xtermHost, { key: 'a', code: 'KeyA' });
        fireEvent.keyDown(xtermHost, { key: 's', code: 'KeyS' });
        fireEvent.keyDown(xtermHost, { key: 'd', code: 'KeyD' });
        fireEvent.keyDown(xtermHost, { key: 'e', code: 'KeyE' });
        fireEvent.keyDown(xtermHost, { key: 'Enter', code: 'Enter' });

        expect(docKeySpy).not.toHaveBeenCalled();

        const sentInputs = mockSocket.emitted
          .filter((e) => e.event === 'terminal:input')
          .map((e) => (e.args[0] as { data: string }).data);
        expect(sentInputs).toEqual(['w', 'a', 's', 'd', 'e', '\n']);

        // Resize synchronization: mock host dimensions and click Fit / trigger window resize
        Object.defineProperty(xtermHost, 'clientWidth', { value: 960, configurable: true });
        Object.defineProperty(xtermHost, 'clientHeight', { value: 540, configurable: true });

        fireEvent.click(screen.getByTestId('terminal-fit-btn'));

        expect(
          mockSocket.emitted.some(
            (e) =>
              e.event === 'terminal:resize' &&
              (e.args[0] as { sessionId: string; cols: number; rows: number }).sessionId ===
                'session-owl-1' &&
              (e.args[0] as { cols: number }).cols === 120 &&
              (e.args[0] as { rows: number }).rows === 30
          )
        ).toBe(true);
        expect(screen.getByTestId('terminal-dimensions').textContent).toBe('120×30');
      } finally {
        window.removeEventListener('keydown', docKeySpy);
      }
    });
  });

  describe('P13.3 Escape-to-close & session detach without interrupting process', () => {
    it('dismisses workstation terminal overlay on Escape (including from inside terminal), detaches safely, and re-opens without buffer duplication', async () => {
      const mockSocket = new MockSocket();
      const socketManager = new SocketConnectionManager({
        autoConnect: true,
        socketFactory: () => mockSocket
      });

      const runningAgent = makeAgent({
        id: 'agent-fox',
        name: 'Kit the Fox',
        deskId: 'desk-1',
        status: 'running',
        processStatus: 'running',
        currentSessionId: 'session-fox-99',
        startedAt: T0
      });

      const api = new CreatureApiClient();
      vi.spyOn(api, 'getConfig').mockResolvedValue(makeConfig());
      vi.spyOn(api, 'listAgents').mockResolvedValue([runningAgent]);
      vi.spyOn(api, 'listTasks').mockResolvedValue([] as Task[]);
      vi.spyOn(api, 'listDesks').mockResolvedValue(makeDesks());
      const stopSpy = vi.spyOn(api, 'stopAgent').mockResolvedValue(runningAgent);

      render(<App apiClient={api} socketManager={socketManager} initialTab="agents" />);

      await waitFor(() => {
        expect(screen.getByTestId('agent-management-view')).toBeTruthy();
      });

      // 1. Open workstation terminal overlay
      fireEvent.click(screen.getByTestId('agent-terminal-btn-agent-fox'));

      await waitFor(() => {
        expect(screen.getByTestId('terminal-slide-over')).toBeTruthy();
      });

      act(() => {
        mockSocket.triggerServerEvent('terminal:attached', {
          sessionId: 'session-fox-99',
          agentId: 'agent-fox',
          history: ['Line 1: compiling\r\n', 'Line 2: linking\r\n'],
          cols: 80,
          rows: 24,
          status: 'active',
          seq: 2,
          timestamp: T0
        });
      });

      await waitFor(() => {
        expect(screen.getByTestId('terminal-transcript').textContent).toContain('Line 1: compiling');
      });

      // 2. Press Escape while focused inside the terminal command input -> immediately closes overlay
      const cmdInput = screen.getByTestId('terminal-command-input');
      fireEvent.keyDown(cmdInput, { key: 'Escape', code: 'Escape' });

      await waitFor(() => {
        expect(screen.queryByTestId('terminal-slide-over')).toBeNull();
      });

      // Verify socket detached cleanly and background process was NOT stopped
      expect(
        mockSocket.emitted.some(
          (e) =>
            e.event === 'terminal:detach' &&
            (e.args[0] as { sessionId: string }).sessionId === 'session-fox-99'
        )
      ).toBe(true);
      expect(stopSpy).not.toHaveBeenCalled();

      // 3. Re-inspect the workstation computer -> re-attaches and fetches bounded history without duplication
      fireEvent.click(screen.getByTestId('agent-terminal-btn-agent-fox'));

      await waitFor(() => {
        expect(screen.getByTestId('terminal-slide-over')).toBeTruthy();
      });

      act(() => {
        mockSocket.triggerServerEvent('terminal:attached', {
          sessionId: 'session-fox-99',
          agentId: 'agent-fox',
          history: ['Line 1: compiling\r\n', 'Line 2: linking\r\n', 'Line 3: done\r\n'],
          cols: 80,
          rows: 24,
          status: 'active',
          seq: 3,
          timestamp: T1
        });
      });

      await waitFor(() => {
        const transcript = screen.getByTestId('terminal-transcript').textContent ?? '';
        expect(transcript.split('Line 1: compiling').length - 1).toBe(1);
        expect(transcript.split('Line 2: linking').length - 1).toBe(1);
        expect(transcript.split('Line 3: done').length - 1).toBe(1);
      });
    });
  });

  describe('P13.4 Reconnect, exit (with exit code & duration), and crash handling', () => {
    it('formats process duration accurately across sub-second, second, and multi-minute runs', () => {
      expect(formatProcessDuration(T0, T0)).toBe('0s');
      expect(formatProcessDuration(T0, '2026-10-26T18:00:00.400Z')).toBe('0.4s');
      expect(formatProcessDuration(T0, T1)).toBe('14s');
      expect(formatProcessDuration(T0, '2026-10-26T18:02:05.000Z')).toBe('2m 5s');
      expect(formatProcessDuration(null, T1)).toBe('< 1s');
    });

    it('displays truthful badges for reconnecting, running, exited (with code & duration), and crashed, and reconciles on recovery', async () => {
      const mockSocket = new MockSocket();
      const socketManager = new SocketConnectionManager({
        autoConnect: true,
        socketFactory: () => mockSocket
      });

      const initialAgent = makeAgent({
        id: 'agent-fox',
        status: 'running',
        processStatus: 'running',
        currentSessionId: 'session-fox-1',
        startedAt: T0
      });

      const { rerender } = render(
        <TerminalPanel
          agent={initialAgent}
          socketManager={socketManager}
          variant="overlay"
        />
      );

      // 1. Running state
      act(() => {
        mockSocket.triggerServerEvent('terminal:attached', {
          sessionId: 'session-fox-1',
          agentId: 'agent-fox',
          history: ['Starting task...\r\n'],
          cols: 80,
          rows: 24,
          status: 'active',
          seq: 1,
          timestamp: T0
        });
      });

      await waitFor(() => {
        expect(
          screen.getByTestId('terminal-process-status').getAttribute('data-process-status')
        ).toBe('running');
        expect(screen.getByTestId('terminal-process-status').textContent).toContain(
          'Process Running'
        );
      });

      // 2. Connection drops -> Reconnecting badge and banner appear
      act(() => {
        mockSocket.connected = false;
        mockSocket.triggerServerEvent('disconnect', 'transport close');
      });

      await waitFor(() => {
        expect(
          screen.getByTestId('terminal-process-status').getAttribute('data-process-status')
        ).toBe('reconnecting');
        expect(screen.getByTestId('terminal-reconnect-banner')).toBeTruthy();
      });

      // 3. Network recovers -> Re-attaches and reconciles with backend
      const attachCountBeforeReconnect = mockSocket.emitted.filter(
        (e) => e.event === 'terminal:attach'
      ).length;

      act(() => {
        mockSocket.connect();
        mockSocket.triggerServerEvent('terminal:attached', {
          sessionId: 'session-fox-1',
          agentId: 'agent-fox',
          history: ['Starting task...\r\n', 'Reconnected stream...\r\n'],
          cols: 80,
          rows: 24,
          status: 'active',
          seq: 2,
          timestamp: T0
        });
      });

      const attachCountAfterReconnect = mockSocket.emitted.filter(
        (e) => e.event === 'terminal:attach'
      ).length;
      expect(attachCountAfterReconnect).toBeGreaterThan(attachCountBeforeReconnect);

      await waitFor(() => {
        expect(screen.queryByTestId('terminal-reconnect-banner')).toBeNull();
        expect(
          screen.getByTestId('terminal-process-status').getAttribute('data-process-status')
        ).toBe('running');
      });

      // 4. Process exits cleanly (code 0) AND agent runtime state updates currentSessionId to null
      act(() => {
        mockSocket.triggerServerEvent('terminal:exit', {
          sessionId: 'session-fox-1',
          agentId: 'agent-fox',
          exitCode: 0,
          timestamp: T1
        });
      });

      const exitedAgent = makeAgent({
        id: 'agent-fox',
        status: 'stopped',
        processStatus: 'stopped',
        currentSessionId: null,
        startedAt: T0,
        stoppedAt: T1,
        exitCode: 0
      });

      rerender(
        <TerminalPanel
          agent={exitedAgent}
          socketManager={socketManager}
          variant="overlay"
        />
      );

      await waitFor(() => {
        expect(
          screen.getByTestId('terminal-process-status').getAttribute('data-process-status')
        ).toBe('exited');
        expect(screen.getByTestId('terminal-process-status').textContent).toContain(
          'Code 0 • 14s'
        );
        expect(screen.getByTestId('terminal-exit-banner').textContent).toContain(
          'Process Exited (Code 0)'
        );
        expect(screen.getByTestId('terminal-exit-duration').textContent).toBe('Duration: 14s');
      });

      // 5. Process crashes (non-zero exit / crash status with secret token in error)
      const crashedAgent = makeAgent({
        id: 'agent-fox',
        status: 'error',
        processStatus: 'crashed',
        currentSessionId: null,
        startedAt: T0,
        stoppedAt: T1,
        exitCode: 137,
        terminationSignal: 'SIGKILL',
        lastError: 'Fatal crash with Bearer secret_jwt_token\n    at ChildProcess.emit (node:events:519:28)'
      });

      act(() => {
        mockSocket.triggerServerEvent('terminal:exit', {
          sessionId: 'session-fox-1',
          agentId: 'agent-fox',
          exitCode: 137,
          signal: 'SIGKILL',
          timestamp: T1
        });
      });

      rerender(
        <TerminalPanel
          agent={crashedAgent}
          socketManager={socketManager}
          variant="overlay"
        />
      );

      await waitFor(() => {
        expect(
          screen.getByTestId('terminal-process-status').getAttribute('data-process-status')
        ).toBe('crashed');
        expect(screen.getByTestId('terminal-process-status').textContent).toContain(
          'Process Crashed (Code 137 • 14s)'
        );
        expect(screen.getByTestId('terminal-exit-banner').textContent).toContain(
          'Process Crashed (Code 137, Signal: SIGKILL)'
        );
        expect(screen.getByTestId('terminal-crash-error').textContent).toContain('[REDACTED]');
        expect(screen.getByTestId('terminal-crash-error').textContent).not.toContain(
          'secret_jwt_token'
        );
      });
    });
  });
});

