// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react';
import type {
  Agent,
  Desk,
  PublicAppConfig,
  Task,
  TaskPromptPreviewResponse
} from '@creature/shared';
import {
  App,
  CreatureApiClient,
  CreatureApiError,
  SocketConnectionManager,
  TerminalPanel,
  deriveVisualAgentStatus,
  sanitizeErrorMessage,
  upsertDeduplicatedNotification,
  type SocketLike
} from './index.js';

class MockSocket implements SocketLike {
  public id = 'socket-mock-1';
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

const NOW = '2026-10-18T10:00:00.000Z';

function makeConfig(overrides: Partial<PublicAppConfig> = {}): PublicAppConfig {
  return {
    schemaVersion: 1,
    officeName: 'Starlight Creature Studio',
    allowedWorkspaceRoots: ['./workspaces', './workspaces/sandbox'],
    maxConcurrentProcesses: 4,
    terminalBufferMaxLines: 1000,
    defaultAgentModel: 'mock',
    hasGithubToken: false,
    updatedAt: NOW,
    ...overrides
  };
}

function makeDesks(): Desk[] {
  return [
    {
      id: 'desk-1',
      name: 'Desk 1 — Sunlight Window',
      position: { x: -4, y: 0, z: -3 },
      rotation: 0,
      assignedAgentId: 'agent-fox',
      createdAt: NOW,
      updatedAt: NOW
    },
    {
      id: 'desk-2',
      name: 'Desk 2 — North Corner',
      position: { x: 0, y: 0, z: -3 },
      rotation: 0,
      assignedAgentId: null,
      createdAt: NOW,
      updatedAt: NOW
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
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides
  };
}

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-1',
    title: 'Fix authentication flow',
    description: 'Ensure tokens are redacted and validated.',
    status: 'pending',
    assignedAgentId: 'agent-fox',
    repositoryId: null,
    promptSnapshot: null,
    previewConfirmedAt: null,
    startedAt: null,
    completedAt: null,
    resultMetadata: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides
  };
}

describe('Phase 09 — Cartoon-Game 2D Dashboard Unit & UI Suite', () => {
  beforeEach(() => {
    globalThis.localStorage?.clear();
  });

  afterEach(() => {
    cleanup();
  });

  describe('P09.1 App shell, navigation, API client & connection states', () => {
    it('normalizes HTTP and network errors in CreatureApiClient', async () => {
      const failingFetch = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));
      const offlineClient = new CreatureApiClient({ fetchImpl: failingFetch });

      await expect(offlineClient.getConfig()).rejects.toMatchObject({
        name: 'CreatureApiError',
        code: 'BACKEND_UNREACHABLE',
        isNetworkError: true
      });

      const apiErrorFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            code: 'VALIDATION_ERROR',
            message: 'Name cannot be empty',
            requestId: 'req-123'
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        )
      );
      const client400 = new CreatureApiClient({ fetchImpl: apiErrorFetch });
      await expect(client400.createAgent({ name: '' })).rejects.toEqual(
        expect.objectContaining({
          code: 'VALIDATION_ERROR',
          message: 'Name cannot be empty',
          status: 400,
          requestId: 'req-123'
        })
      );
    });

    it('renders backend-down, reconnecting, and active states clearly and navigates all 5 views', async () => {
      const mockSocket = new MockSocket();
      const socketManager = new SocketConnectionManager({
        autoConnect: false,
        socketFactory: () => mockSocket
      });

      let shouldFailFetch = true;
      const api = new CreatureApiClient();
      vi.spyOn(api, 'getConfig').mockImplementation(async () => {
        if (shouldFailFetch) {
          throw new CreatureApiError({
            code: 'BACKEND_UNREACHABLE',
            message: 'Connection refused',
            status: 0,
            isNetworkError: true
          });
        }
        return makeConfig();
      });
      vi.spyOn(api, 'listAgents').mockResolvedValue([makeAgent()]);
      vi.spyOn(api, 'listTasks').mockResolvedValue([makeTask()]);
      vi.spyOn(api, 'listDesks').mockResolvedValue(makeDesks());

      render(<App apiClient={api} socketManager={socketManager} />);

      // 1. Verify Backend-Down state renders clearly
      await waitFor(() => {
        expect(screen.getByTestId('backend-down-banner')).toBeTruthy();
      });
      expect(
        screen.getByTestId('connection-status-badge').getAttribute('data-connection-status')
      ).toBe('backend_down');

      // 2. Simulate Reconnecting state
      shouldFailFetch = false;
      act(() => {
        socketManager.connect();
        mockSocket.connected = false;
        mockSocket.triggerServerEvent('disconnect', 'transport close');
        mockSocket.triggerIoEvent('reconnect_attempt', 2);
      });

      await waitFor(() => {
        expect(screen.getByTestId('reconnecting-banner')).toBeTruthy();
      });

      // 3. Simulate Active / Reconnected state + snapshot reconciliation
      act(() => {
        mockSocket.connect();
        mockSocket.triggerServerEvent('state:snapshot', {
          agents: [makeAgent({ name: 'Synced Kit' })],
          runtimeStates: {},
          tasks: [makeTask()],
          timestamp: NOW,
          seq: 1
        });
      });

      await waitFor(() => {
        expect(
          screen.getByTestId('connection-status-badge').getAttribute('data-connection-status')
        ).toBe('connected');
      });

      // 4. Navigate across all 5 views
      expect(screen.getByTestId('overview-view')).toBeTruthy();

      fireEvent.click(screen.getByTestId('nav-tab-tasks'));
      expect(screen.getByTestId('task-board-view')).toBeTruthy();

      fireEvent.click(screen.getByTestId('nav-tab-agents'));
      expect(screen.getByTestId('agent-management-view')).toBeTruthy();
      expect(screen.getByTestId('agent-name-agent-fox').textContent).toBe('Synced Kit');

      fireEvent.click(screen.getByTestId('nav-tab-hiring'));
      expect(screen.getByTestId('hiring-view')).toBeTruthy();

      fireEvent.click(screen.getByTestId('nav-tab-settings'));
      expect(screen.getByTestId('settings-view')).toBeTruthy();
    });
  });

  describe('P09.2 Agent management & visual status badges', () => {
    it('derives all 5 server-confirmed visual status badges (working, idle, waiting, completed, error) and sanitizes errors', () => {
      expect(deriveVisualAgentStatus(makeAgent({ status: 'idle', processStatus: 'stopped' }))).toBe(
        'idle'
      );
      expect(
        deriveVisualAgentStatus(makeAgent({ status: 'running', processStatus: 'running' }))
      ).toBe('working');
      expect(
        deriveVisualAgentStatus(makeAgent({ status: 'waiting', processStatus: 'running' }))
      ).toBe('waiting');
      expect(
        deriveVisualAgentStatus(
          makeAgent({ status: 'stopped', processStatus: 'stopped', exitCode: 0 })
        )
      ).toBe('completed');
      expect(
        deriveVisualAgentStatus(
          makeAgent({ status: 'error', processStatus: 'crashed', exitCode: 1 })
        )
      ).toBe('error');

      // Sanitize error strips stack traces and redacts secret tokens
      const rawErr = 'Auth failed with Bearer secret.jwt.token and ghp_123456789\n    at Object.<anonymous> (/server/index.ts:12:4)';
      const clean = sanitizeErrorMessage(rawErr);
      expect(clean).toContain('[REDACTED]');
      expect(clean).not.toContain('secret.jwt.token');
      expect(clean).not.toContain('ghp_123456789');
      expect(clean).not.toContain('at Object');
    });

    it('supports create, edit, start, stop, and archive actions from AgentManagementView', async () => {
      const mockSocket = new MockSocket();
      const socketManager = new SocketConnectionManager({
        autoConnect: true,
        socketFactory: () => mockSocket
      });

      const currentAgents: Agent[] = [
        makeAgent({
          id: 'agent-1',
          name: 'Hoot the Owl',
          speciesId: 'species-owl',
          status: 'idle',
          processStatus: 'stopped',
          lastError: 'Crash with Bearer supersecret123\nStack line 2'
        })
      ];

      const api = new CreatureApiClient();
      vi.spyOn(api, 'getConfig').mockResolvedValue(makeConfig());
      vi.spyOn(api, 'listAgents').mockImplementation(async () => [...currentAgents]);
      vi.spyOn(api, 'listTasks').mockResolvedValue([
        makeTask({ id: 'task-99', title: 'Write unit tests', assignedAgentId: 'agent-1' })
      ]);
      vi.spyOn(api, 'listDesks').mockResolvedValue(makeDesks());

      const startSpy = vi.spyOn(api, 'startAgent').mockImplementation(async (id) => {
        const updated = makeAgent({
          id,
          name: 'Hoot the Owl',
          speciesId: 'species-owl',
          status: 'running',
          processStatus: 'running'
        });
        currentAgents[0] = updated;
        return updated;
      });

      const stopSpy = vi.spyOn(api, 'stopAgent').mockImplementation(async (id) => {
        const updated = makeAgent({
          id,
          name: 'Hoot the Owl',
          speciesId: 'species-owl',
          status: 'stopped',
          processStatus: 'stopped',
          exitCode: 0
        });
        currentAgents[0] = updated;
        return updated;
      });

      const updateSpy = vi.spyOn(api, 'updateAgent').mockImplementation(async (id, patch) => {
        const updated = {
          ...currentAgents[0],
          ...patch,
          id,
          version: 2
        };
        currentAgents[0] = updated;
        return updated;
      });

      const deleteSpy = vi.spyOn(api, 'deleteAgent').mockImplementation(async (id) => {
        currentAgents.splice(0, 1);
        return { deleted: true, id };
      });

      render(<App apiClient={api} socketManager={socketManager} initialTab="agents" />);

      await waitFor(() => {
        expect(screen.getByTestId('agent-card-agent-1')).toBeTruthy();
      });

      // Verify static config vs runtime status and sanitized error
      expect(screen.getByTestId('agent-config-section-agent-1')).toBeTruthy();
      expect(screen.getByTestId('agent-runtime-section-agent-1')).toBeTruthy();
      expect(screen.getByTestId('agent-task-agent-1').textContent).toContain('Write unit tests');
      expect(screen.getByTestId('agent-error-agent-1').textContent).toContain('[REDACTED]');
      expect(screen.getByTestId('agent-error-agent-1').textContent).not.toContain('supersecret123');

      // Start Agent -> transitions badge to working
      fireEvent.click(screen.getByTestId('agent-start-btn-agent-1'));
      await waitFor(() => {
        expect(startSpy).toHaveBeenCalledWith('agent-1', { mockScenario: 'input_echo' });
        expect(
          screen.getByTestId('agent-visual-status-agent-1').getAttribute('data-status')
        ).toBe('working');
      });

      // Stop Agent -> transitions badge to completed (exitCode 0)
      fireEvent.click(screen.getByTestId('agent-stop-btn-agent-1'));
      await waitFor(() => {
        expect(stopSpy).toHaveBeenCalledWith('agent-1');
        expect(
          screen.getByTestId('agent-visual-status-agent-1').getAttribute('data-status')
        ).toBe('completed');
      });

      // Edit Agent
      fireEvent.click(screen.getByTestId('agent-edit-btn-agent-1'));
      const editNameInput = screen.getByTestId('edit-agent-name-input') as HTMLInputElement;
      fireEvent.change(editNameInput, { target: { value: 'Archmage Hoot' } });
      fireEvent.click(screen.getByTestId('submit-edit-agent-btn'));

      await waitFor(() => {
        expect(updateSpy).toHaveBeenCalled();
        expect(screen.getByTestId('agent-name-agent-1').textContent).toBe('Archmage Hoot');
      });

      // Fire Agent
      fireEvent.click(screen.getByTestId('agent-fire-btn-agent-1'));
      await waitFor(() => {
        expect(deleteSpy).toHaveBeenCalledWith('agent-1', undefined);
        expect(screen.getByTestId('agents-empty-state')).toBeTruthy();
      });
    });

    it('deletes a task from TaskBoardView instead of archiving it', async () => {
      const mockSocket = new MockSocket();
      const socketManager = new SocketConnectionManager({
        autoConnect: true,
        socketFactory: () => mockSocket
      });
      const api = new CreatureApiClient({ baseUrl: 'http://localhost:3001' });

      const currentTasks: Task[] = [
        makeTask({ id: 'task-del-1', title: 'Obsolete Quest', status: 'pending' })
      ];

      vi.spyOn(api, 'getConfig').mockResolvedValue(makeConfig());
      vi.spyOn(api, 'listAgents').mockResolvedValue([]);
      vi.spyOn(api, 'listDesks').mockResolvedValue([]);
      vi.spyOn(api, 'listTasks').mockImplementation(async () => [...currentTasks]);
      const deleteTaskSpy = vi.spyOn(api, 'deleteTask').mockImplementation(async (id) => {
        const idx = currentTasks.findIndex((t) => t.id === id);
        if (idx >= 0) currentTasks.splice(idx, 1);
        return { deleted: true, id };
      });

      render(<App apiClient={api} socketManager={socketManager} initialTab="tasks" />);

      await waitFor(() => {
        expect(screen.getByTestId('task-card-task-del-1')).toBeTruthy();
      });

      fireEvent.click(screen.getByTestId('task-delete-btn-task-del-1'));

      await waitFor(() => {
        expect(deleteTaskSpy).toHaveBeenCalledWith('task-del-1');
        expect(screen.queryByTestId('task-card-task-del-1')).toBeNull();
      });
    });
  });

  describe('P09.3 Reusable xterm terminal panel', () => {
    it('streams ANSI/UTF-8 output, supports explicit detach vs stop, prevents global hotkeys, and does not duplicate output on reopen', async () => {
      const mockSocket = new MockSocket();
      const socketManager = new SocketConnectionManager({
        autoConnect: true,
        socketFactory: () => mockSocket
      });

      const agent = makeAgent({
        id: 'agent-term',
        processStatus: 'running',
        status: 'running',
        currentSessionId: 'session-term-1'
      });

      const onStop = vi.fn().mockResolvedValue(undefined);
      const globalKeySpy = vi.fn();
      window.addEventListener('keydown', globalKeySpy);

      try {
        const { unmount } = render(
          <TerminalPanel
            agent={agent}
            socketManager={socketManager}
            onStopProcess={onStop}
          />
        );

        // Verify attach emitted on mount
        expect(
          mockSocket.emitted.some(
            (e) =>
              e.event === 'terminal:attach' &&
              (e.args[0] as { agentId: string }).agentId === 'agent-term'
          )
        ).toBe(true);

        // Server responds with terminal:attached + initial history
        act(() => {
          mockSocket.triggerServerEvent('terminal:attached', {
            sessionId: 'session-term-1',
            agentId: 'agent-term',
            history: ['\x1b[32mWelcome to Creature PTY\x1b[0m\r\n'],
            cols: 80,
            rows: 24,
            status: 'active',
            seq: 1,
            timestamp: NOW
          });
        });

        await waitFor(() => {
          expect(screen.getByTestId('terminal-transcript').textContent).toContain(
            'Welcome to Creature PTY'
          );
        });

        // Stream live output chunk (seq 2)
        act(() => {
          mockSocket.triggerServerEvent('terminal:output', {
            sessionId: 'session-term-1',
            agentId: 'agent-term',
            data: 'Running build step 🚀...\r\n',
            seq: 2,
            timestamp: NOW
          });
        });

        await waitFor(() => {
          expect(screen.getByTestId('terminal-transcript').textContent).toContain(
            'Running build step 🚀...'
          );
        });

        // Duplicate sequence number (seq 2 again) is ignored and not duplicated
        act(() => {
          mockSocket.triggerServerEvent('terminal:output', {
            sessionId: 'session-term-1',
            agentId: 'agent-term',
            data: 'Running build step 🚀...\r\n',
            seq: 2,
            timestamp: NOW
          });
        });

        const textAfterDup = screen.getByTestId('terminal-transcript').textContent ?? '';
        expect(textAfterDup.split('Running build step 🚀...').length - 1).toBe(1);

        // Typing inside terminal input prevents global WASD/E hotkeys from firing on window
        const cmdInput = screen.getByTestId('terminal-command-input');
        fireEvent.keyDown(cmdInput, { key: 'w' });
        fireEvent.keyDown(cmdInput, { key: 'e' });
        expect(globalKeySpy).not.toHaveBeenCalled();

        // Explicit Detach Viewer detaches socket viewer WITHOUT calling onStopProcess
        fireEvent.click(screen.getByTestId('terminal-detach-btn'));
        expect(
          mockSocket.emitted.some(
            (e) =>
              e.event === 'terminal:detach' &&
              (e.args[0] as { sessionId: string }).sessionId === 'session-term-1'
          )
        ).toBe(true);
        expect(onStop).not.toHaveBeenCalled();

        // Explicit Stop Process calls onStopProcess
        fireEvent.click(screen.getByTestId('terminal-stop-btn'));
        await waitFor(() => {
          expect(onStop).toHaveBeenCalledWith('agent-term');
        });

        // Unmount and reopen panel: verify history is replaced cleanly without duplication
        unmount();

        render(
          <TerminalPanel
            agent={agent}
            socketManager={socketManager}
            onStopProcess={onStop}
          />
        );

        act(() => {
          mockSocket.triggerServerEvent('terminal:attached', {
            sessionId: 'session-term-1',
            agentId: 'agent-term',
            history: [
              '\x1b[32mWelcome to Creature PTY\x1b[0m\r\n',
              'Running build step 🚀...\r\n'
            ],
            cols: 80,
            rows: 24,
            status: 'active',
            seq: 2,
            timestamp: NOW
          });
        });

        await waitFor(() => {
          const reopenedText = screen.getByTestId('terminal-transcript').textContent ?? '';
          expect(reopenedText.split('Welcome to Creature PTY').length - 1).toBe(1);
          expect(reopenedText.split('Running build step 🚀...').length - 1).toBe(1);
        });
      } finally {
        window.removeEventListener('keydown', globalKeySpy);
      }
    });
  });

  describe('P09.4 Task board & manual task UI', () => {
    it('completes task creation, prompt preview, explicit confirmation, execution, and real-time status updates', async () => {
      const mockSocket = new MockSocket();
      const socketManager = new SocketConnectionManager({
        autoConnect: true,
        socketFactory: () => mockSocket
      });

      const tasksStore: Task[] = [
        makeTask({
          id: 'task-alpha',
          title: 'Refactor SQLite repo',
          status: 'pending',
          assignedAgentId: 'agent-fox',
          previewConfirmedAt: null
        })
      ];

      const api = new CreatureApiClient();
      vi.spyOn(api, 'getConfig').mockResolvedValue(makeConfig());
      vi.spyOn(api, 'listAgents').mockResolvedValue([makeAgent()]);
      vi.spyOn(api, 'listDesks').mockResolvedValue(makeDesks());
      vi.spyOn(api, 'listTasks').mockImplementation(async () => [...tasksStore]);

      const previewSpy = vi
        .spyOn(api, 'previewTaskPrompt')
        .mockResolvedValue({
          taskId: 'task-alpha',
          prompt: '# Task Objective: Refactor SQLite repo\nWorkspace: ./workspaces/default',
          previewGeneratedAt: NOW
        } satisfies TaskPromptPreviewResponse);

      const confirmSpy = vi
        .spyOn(api, 'confirmTaskPrompt')
        .mockImplementation(async (taskId, snapshot) => {
          const updated: Task = {
            ...tasksStore[0],
            id: taskId,
            promptSnapshot: snapshot ?? null,
            previewConfirmedAt: NOW
          };
          tasksStore[0] = updated;
          return updated;
        });

      const executeSpy = vi.spyOn(api, 'executeTask').mockImplementation(async (taskId) => {
        const updated: Task = {
          ...tasksStore[0],
          id: taskId,
          status: 'in_progress',
          startedAt: NOW
        };
        tasksStore[0] = updated;
        return updated;
      });

      render(<App apiClient={api} socketManager={socketManager} initialTab="tasks" />);

      await waitFor(() => {
        expect(screen.getByTestId('task-card-task-alpha')).toBeTruthy();
      });

      // Execute button is disabled before prompt confirmation
      const executeBtnOnCard = screen.getByTestId(
        'task-execute-btn-task-alpha'
      ) as HTMLButtonElement;
      expect(executeBtnOnCard.disabled).toBe(true);

      // Click Preview & Confirm
      fireEvent.click(screen.getByTestId('task-preview-btn-task-alpha'));
      await waitFor(() => {
        expect(previewSpy).toHaveBeenCalledWith('task-alpha');
        expect(screen.getByTestId('prompt-preview-modal')).toBeTruthy();
      });

      const textarea = screen.getByTestId('prompt-snapshot-textarea') as HTMLTextAreaElement;
      expect(textarea.value).toContain('Refactor SQLite repo');

      // Check confirmation box and click Confirm & Execute Now
      fireEvent.click(screen.getByTestId('prompt-confirm-checkbox'));
      fireEvent.click(screen.getByTestId('confirm-and-execute-btn'));

      await waitFor(() => {
        expect(confirmSpy).toHaveBeenCalled();
        expect(executeSpy).toHaveBeenCalledWith('task-alpha', undefined);
        expect(screen.getByTestId('task-status-task-alpha').textContent).toBe('running');
      });

      // Simulate real-time Socket.IO task:state completion event
      act(() => {
        mockSocket.triggerServerEvent('task:state', {
          taskId: 'task-alpha',
          agentId: 'agent-fox',
          status: 'completed',
          timestamp: NOW,
          payload: {
            task: {
              ...tasksStore[0],
              status: 'completed',
              completedAt: NOW
            }
          }
        });
      });

      await waitFor(() => {
        expect(screen.getByTestId('task-status-task-alpha').textContent).toBe('completed');
      });
    });
  });

  describe('P09.5 Hiring, settings, reusable panels & deduplicated notifications', () => {
    it('deduplicates repeated notifications and increments occurrence count', () => {
      let list = upsertDeduplicatedNotification([], {
        type: 'error',
        title: 'Spawn Error',
        message: 'Max concurrent processes reached'
      });
      expect(list).toHaveLength(1);
      expect(list[0].occurrences).toBe(1);

      list = upsertDeduplicatedNotification(list, {
        type: 'error',
        title: 'Spawn Error',
        message: 'Max concurrent processes reached'
      });
      expect(list).toHaveLength(1);
      expect(list[0].occurrences).toBe(2);
    });

    it('hires new creature agents and persists settings across reloads', async () => {
      const mockSocket = new MockSocket();
      const socketManager = new SocketConnectionManager({
        autoConnect: true,
        socketFactory: () => mockSocket
      });

      const api = new CreatureApiClient();
      vi.spyOn(api, 'getConfig').mockResolvedValue(makeConfig());
      vi.spyOn(api, 'listAgents').mockResolvedValue([]);
      vi.spyOn(api, 'listTasks').mockResolvedValue([]);
      vi.spyOn(api, 'listDesks').mockResolvedValue(makeDesks());

      const createAgentSpy = vi
        .spyOn(api, 'createAgent')
        .mockImplementation(async (input) =>
          makeAgent({
            id: 'agent-dragon-1',
            name: input.name,
            role: input.role ?? 'Performance & Build Specialist',
            speciesId: input.speciesId ?? 'species-dragon',
            appearanceId: input.appearanceId ?? 'appearance-emerald',
            profileId: input.profileId ?? 'antigravity',
            workspace: input.workspace ?? './workspaces/dragon-den'
          })
        );

      const updateConfigSpy = vi
        .spyOn(api, 'updateConfig')
        .mockImplementation(async (patch) =>
          makeConfig({
            officeName: patch.officeName ?? 'Starlight Creature Studio',
            maxConcurrentProcesses: patch.maxConcurrentProcesses ?? 4
          })
        );

      render(<App apiClient={api} socketManager={socketManager} initialTab="hiring" />);

      await waitFor(() => {
        expect(screen.getByTestId('hiring-view')).toBeTruthy();
      });

      // Select Dragon species, fill name, select antigravity profile, and hire
      fireEvent.click(screen.getByTestId('select-species-species-dragon'));
      fireEvent.change(screen.getByTestId('hire-name-input'), {
        target: { value: 'Ignis the Dragon' }
      });
      fireEvent.change(screen.getByTestId('hire-profile-select'), {
        target: { value: 'antigravity' }
      });
      fireEvent.change(screen.getByTestId('hire-subfolder-input'), {
        target: { value: 'dragon-den' }
      });
      fireEvent.click(screen.getByTestId('hire-submit-btn'));

      await waitFor(() => {
        expect(createAgentSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            name: 'Ignis the Dragon',
            speciesId: 'species-dragon',
            profileId: 'antigravity',
            workspace: './workspaces/dragon-den'
          })
        );
        expect(screen.getByTestId('hiring-success-banner')).toBeTruthy();
      });

      // Switch to Settings tab and update backend config + local UI theme preference
      fireEvent.click(screen.getByTestId('nav-tab-settings'));
      await waitFor(() => {
        expect(screen.getByTestId('settings-view')).toBeTruthy();
      });

      fireEvent.change(screen.getByTestId('settings-office-name-input'), {
        target: { value: 'Dragon Forge HQ' }
      });
      fireEvent.click(screen.getByTestId('settings-save-btn'));

      await waitFor(() => {
        expect(updateConfigSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            officeName: 'Dragon Forge HQ'
          })
        );
        expect(screen.getByTestId('hud-office-title').textContent).toBe('Dragon Forge HQ');
      });

      // Toggle Cozy Night theme and verify persistence in localStorage
      fireEvent.click(screen.getByTestId('theme-night-btn'));
      expect(screen.getByTestId('creature-app-shell').getAttribute('data-theme')).toBe(
        'cozy-night'
      );
      expect(globalThis.localStorage.getItem('creature_office_ui_prefs_v1')).toContain(
        'cozy-night'
      );

      // World time defaults to real-time, allows picking a custom time, and resets back to real-time
      const timeModeSelect = screen.getByTestId('settings-time-mode-select') as HTMLSelectElement;
      expect(timeModeSelect.value).toBe('realtime');
      expect(screen.queryByTestId('settings-time-reset-realtime')).toBeNull();

      fireEvent.change(screen.getByTestId('settings-time-input'), {
        target: { value: '06:30' }
      });
      expect(timeModeSelect.value).toBe('fixed');
      expect((screen.getByTestId('settings-time-input') as HTMLInputElement).value).toBe('06:30');

      fireEvent.click(screen.getByTestId('settings-time-reset-realtime'));
      expect(timeModeSelect.value).toBe('realtime');
      expect(screen.queryByTestId('settings-time-reset-realtime')).toBeNull();
    });
  });
});
