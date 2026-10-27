// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import type {
  Agent,
  CreateAgentDto,
  Desk,
  PublicAppConfig,
  Task,
  UpdateAgentDto
} from '@creature/shared';
import {
  App,
  CreatureApiClient,
  SocketConnectionManager,
  bindWorkstationsToBackend,
  getCreatureSpeciesVisualSpec,
  resolveCreatureAppearance,
  resolveWorkstations,
  type SocketLike
} from '../index.js';

class MockSocket implements SocketLike {
  public id = 'socket-p14-1';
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
}

const T0 = '2026-10-27T10:00:00.000Z';

function makeConfig(): PublicAppConfig {
  return {
    schemaVersion: 1,
    officeName: 'Creature Studio P14',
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
      position: { x: -3.4, y: 0, z: -2.2 },
      rotation: 0,
      assignedAgentId: 'agent-fox',
      createdAt: T0,
      updatedAt: T0
    },
    {
      id: 'desk-2',
      name: 'Desk 2 — Empty Bay',
      position: { x: 3.4, y: 0, z: -2.2 },
      rotation: 0,
      assignedAgentId: null,
      createdAt: T0,
      updatedAt: T0
    },
    {
      id: 'desk-3',
      name: 'Desk 3 — Active Bay',
      position: { x: -3.4, y: 0, z: 2.2 },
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

describe('Phase 14 — Hiring, Customization & Workspace Assignment', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('P14.1 hires a creature at an empty desk after server confirmation, persists across reload, and requires explicit confirmation before starting a real CLI process', async () => {
    const desksState = makeDesks();
    const agentsState: Agent[] = [
      makeAgent({
        id: 'agent-fox',
        name: 'Kit the Fox',
        deskId: 'desk-1',
        profileId: 'mock'
      }),
      makeAgent({
        id: 'agent-owl',
        name: 'Hoot the Owl',
        speciesId: 'owl-sage',
        appearanceId: 'midnight-indigo',
        deskId: 'desk-3',
        profileId: 'antigravity'
      })
    ];
    const tasksState: Task[] = [];

    let resolveCreateAgent!: (agent: Agent) => void;
    const createAgentSpy = vi.fn(
      (input: CreateAgentDto) =>
        new Promise<Agent>((resolve) => {
          resolveCreateAgent = (created) => {
            agentsState.push(created);
            if (created.deskId) {
              const desk = desksState.find((d) => d.id === created.deskId);
              if (desk) desk.assignedAgentId = created.id;
            }
            resolve(created);
          };
          void input;
        })
    );

    const startAgentSpy = vi.fn(async (id: string) => {
      const idx = agentsState.findIndex((a) => a.id === id);
      const updated: Agent = {
        ...agentsState[idx],
        status: 'running',
        processStatus: 'running',
        startedAt: T0
      };
      agentsState[idx] = updated;
      return updated;
    });

    const api = {
      getConfig: vi.fn(async () => makeConfig()),
      listAgents: vi.fn(async () => [...agentsState]),
      listTasks: vi.fn(async () => [...tasksState]),
      listDesks: vi.fn(async () => desksState.map((d) => ({ ...d }))),
      createAgent: createAgentSpy,
      startAgent: startAgentSpy,
      stopAgent: vi.fn(),
      updateAgent: vi.fn(),
      archiveAgent: vi.fn()
    } as unknown as CreatureApiClient;

    const mockSocket = new MockSocket();
    const socketManager = new SocketConnectionManager({
      autoConnect: false,
      socketFactory: () => mockSocket
    });

    const { unmount } = render(
      <App apiClient={api} socketManager={socketManager} initialTab="hiring" />
    );

    await waitFor(() => {
      expect(screen.getByTestId('hiring-view')).toBeTruthy();
    });

    // Select name, species, appearance, real CLI profile ('antigravity'), workspace, and empty desk-2
    fireEvent.change(screen.getByTestId('hire-name-input'), {
      target: { value: 'Ignis the Dragon' }
    });
    fireEvent.click(screen.getByTestId('select-species-species-dragon'));
    fireEvent.click(screen.getByTestId('select-appearance-appearance-cobalt'));
    fireEvent.change(screen.getByTestId('hire-profile-select'), {
      target: { value: 'antigravity' }
    });

    // Real CLI notice is displayed when selecting a real CLI profile
    expect(screen.getByTestId('hire-real-cli-notice')).toBeTruthy();

    fireEvent.change(screen.getByTestId('hire-subfolder-input'), {
      target: { value: 'dragon-forge' }
    });
    fireEvent.change(screen.getByTestId('hire-desk-select'), {
      target: { value: 'desk-2' }
    });

    // Submit hire form
    fireEvent.click(screen.getByTestId('hire-submit-btn'));

    expect(createAgentSpy).toHaveBeenCalledTimes(1);
    const submittedPayload = createAgentSpy.mock.calls[0][0];
    expect(submittedPayload).toMatchObject({
      name: 'Ignis the Dragon',
      speciesId: 'species-dragon',
      appearanceId: 'appearance-cobalt',
      profileId: 'antigravity',
      workspace: './workspaces/dragon-forge',
      deskId: 'desk-2'
    });

    // Before server confirmation resolves, success banner is NOT shown and agent count is still 2
    expect(screen.queryByTestId('hiring-success-banner')).toBeNull();
    expect(agentsState).toHaveLength(2);

    // Server confirms and persists the new agent
    const confirmedAgent = makeAgent({
      id: 'agent-dragon',
      name: 'Ignis the Dragon',
      role: submittedPayload.role,
      speciesId: 'species-dragon',
      appearanceId: 'appearance-cobalt',
      profileId: 'antigravity',
      workspace: './workspaces/dragon-forge',
      deskId: 'desk-2'
    });
    resolveCreateAgent(confirmedAgent);

    await waitFor(() => {
      expect(screen.getByTestId('hiring-success-banner')).toBeTruthy();
    });

    // Clicking Start Process on a real CLI profile requires explicit confirmation before spawning
    fireEvent.click(screen.getByTestId('hiring-start-agent-btn'));
    expect(startAgentSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId('hiring-confirm-real-process')).toBeTruthy();

    fireEvent.click(screen.getByTestId('hiring-confirm-real-start-btn'));
    await waitFor(() => {
      expect(startAgentSpy).toHaveBeenCalledWith('agent-dragon', {});
    });

    // Simulate reload: unmount and remount App, verify hired creature persists at desk-2
    unmount();
    render(<App apiClient={api} socketManager={socketManager} initialTab="agents" />);

    await waitFor(() => {
      expect(screen.getByTestId('agent-card-agent-dragon')).toBeTruthy();
    });
    expect(screen.getByTestId('agent-card-agent-dragon').textContent).toContain(
      'Ignis the Dragon'
    );
    expect(screen.getByTestId('agent-card-agent-dragon').textContent).toContain(
      'Desk 2 — Empty Bay'
    );
  });

  it('P14.2 persists appearance customization, renders identical colors in 2D and 3D, and safely falls back for invalid species/appearance IDs', async () => {
    const desksState = makeDesks();
    const agentsState: Agent[] = [
      makeAgent({
        id: 'agent-fox',
        name: 'Kit the Fox',
        speciesId: 'fox-ember',
        appearanceId: 'amber-glow',
        deskId: 'desk-1'
      })
    ];

    const updateAgentSpy = vi.fn(async (id: string, updates: UpdateAgentDto) => {
      const idx = agentsState.findIndex((a) => a.id === id);
      const updated: Agent = {
        ...agentsState[idx],
        ...updates,
        version: agentsState[idx].version + 1
      };
      agentsState[idx] = updated;
      return updated;
    });

    const api = {
      getConfig: vi.fn(async () => makeConfig()),
      listAgents: vi.fn(async () => [...agentsState]),
      listTasks: vi.fn(async () => []),
      listDesks: vi.fn(async () => desksState.map((d) => ({ ...d }))),
      updateAgent: updateAgentSpy,
      createAgent: vi.fn(),
      startAgent: vi.fn(),
      stopAgent: vi.fn(),
      archiveAgent: vi.fn()
    } as unknown as CreatureApiClient;

    const mockSocket = new MockSocket();
    const socketManager = new SocketConnectionManager({
      autoConnect: false,
      socketFactory: () => mockSocket
    });

    const { unmount } = render(
      <App apiClient={api} socketManager={socketManager} initialTab="agents" />
    );

    await waitFor(() => {
      expect(screen.getByTestId('agent-card-agent-fox')).toBeTruthy();
    });

    // Open Edit Agent Modal and customize species + appearance
    fireEvent.click(screen.getByTestId('agent-edit-btn-agent-fox'));
    await waitFor(() => {
      expect(screen.getByTestId('edit-agent-modal')).toBeTruthy();
    });

    fireEvent.change(screen.getByTestId('edit-agent-species-select'), {
      target: { value: 'species-axolotl' }
    });
    fireEvent.click(screen.getByTestId('edit-select-appearance-appearance-sunbeam'));

    // Preview card reflects updated species & appearance
    expect(screen.getByTestId('edit-agent-preview-card').textContent).toContain(
      'Sunbeam Gold'
    );

    fireEvent.click(screen.getByTestId('submit-edit-agent-btn'));

    await waitFor(() => {
      expect(updateAgentSpy).toHaveBeenCalledWith(
        'agent-fox',
        expect.objectContaining({
          speciesId: 'species-axolotl',
          appearanceId: 'appearance-sunbeam'
        })
      );
    });

    // Verify 2D and 3D appearance resolution produce the exact same colors & species
    const resolved2D = resolveCreatureAppearance('species-axolotl', 'appearance-sunbeam');
    const spec3D = getCreatureSpeciesVisualSpec('species-axolotl', 'appearance-sunbeam');
    expect(resolved2D.primaryColor).toBe('#f59e0b');
    expect(spec3D.primaryColor).toBe(resolved2D.primaryColor);
    expect(spec3D.surfaceColor).toBe(resolved2D.surfaceColor);
    expect(spec3D.earStyle).toBe('axolotl_gills');

    // Verify 3D workstation binding preserves speciesId and appearanceId
    const workstations = resolveWorkstations(desksState);
    const bindings = bindWorkstationsToBackend(workstations, agentsState, [], desksState);
    const desk1Binding = bindings.find((b) => b.ws.deskId === 'desk-1');
    expect(desk1Binding?.speciesVisuals?.speciesId).toBe('species-axolotl');
    expect(desk1Binding?.speciesVisuals?.appearanceId).toBe('appearance-sunbeam');
    expect(desk1Binding?.speciesVisuals?.primaryColor).toBe('#f59e0b');

    // Verify survival across reload
    unmount();
    render(<App apiClient={api} socketManager={socketManager} initialTab="agents" />);
    await waitFor(() => {
      expect(screen.getByTestId('agent-card-agent-fox')).toBeTruthy();
    });
    expect(screen.getByTestId('agent-card-agent-fox').textContent).toContain(
      'Pixel Axolotl'
    );

    // Invalid or path-like species/appearance values fall back safely in both 2D and 3D
    const fallback2D = resolveCreatureAppearance('../models/evil.glb', 'unknown-swatch');
    const fallback3D = getCreatureSpeciesVisualSpec('../models/evil.glb', 'unknown-swatch');
    expect(fallback2D.isFallbackSpecies).toBe(true);
    expect(fallback2D.isFallbackAppearance).toBe(true);
    expect(fallback2D.species.id).toBe('default');
    expect(fallback3D.speciesId).toBe('default');
    expect(fallback3D.primaryColor).toBe(fallback2D.primaryColor);
  });

  it('P14.3 requires explicit confirmation before archiving or reassigning an agent with active work', async () => {
    const desksState = makeDesks();
    const agentsState: Agent[] = [
      makeAgent({
        id: 'agent-fox',
        name: 'Kit the Fox',
        deskId: 'desk-1',
        status: 'running',
        processStatus: 'running',
        currentTaskId: 'task-1'
      }),
      makeAgent({
        id: 'agent-owl',
        name: 'Hoot the Owl',
        speciesId: 'owl-sage',
        appearanceId: 'midnight-indigo',
        deskId: 'desk-3',
        status: 'idle',
        processStatus: 'stopped'
      })
    ];
    const tasksState: Task[] = [
      {
        id: 'task-1',
        title: 'Refactor Database Layer',
        description: 'Ensure atomic desk updates',
        status: 'in_progress',
        assignedAgentId: 'agent-fox',
        repositoryId: null,
        promptSnapshot: 'Refactor DB',
        previewConfirmedAt: T0,
        startedAt: T0,
        completedAt: null,
        resultMetadata: null,
        createdAt: T0,
        updatedAt: T0
      }
    ];

    const updateAgentSpy = vi.fn(async (id: string, updates: UpdateAgentDto) => {
      const idx = agentsState.findIndex((a) => a.id === id);
      const updated: Agent = {
        ...agentsState[idx],
        ...updates,
        status: updates.confirmStop ? 'stopped' : agentsState[idx].status,
        processStatus: updates.confirmStop ? 'stopped' : agentsState[idx].processStatus,
        currentTaskId: updates.confirmStop ? null : agentsState[idx].currentTaskId,
        version: agentsState[idx].version + 1
      };
      agentsState[idx] = updated;
      return updated;
    });

    const archiveAgentSpy = vi.fn(
      async (id: string, options?: { confirmStop?: boolean }) => {
        const idx = agentsState.findIndex((a) => a.id === id);
        const archived: Agent = {
          ...agentsState[idx],
          deskId: null,
          status: 'stopped',
          processStatus: 'stopped',
          currentTaskId: null,
          archivedAt: T0
        };
        agentsState[idx] = archived;
        void options;
        return archived;
      }
    );

    const api = {
      getConfig: vi.fn(async () => makeConfig()),
      listAgents: vi.fn(async () => [...agentsState]),
      listTasks: vi.fn(async () => [...tasksState]),
      listDesks: vi.fn(async () => desksState.map((d) => ({ ...d }))),
      updateAgent: updateAgentSpy,
      archiveAgent: archiveAgentSpy,
      createAgent: vi.fn(),
      startAgent: vi.fn(),
      stopAgent: vi.fn()
    } as unknown as CreatureApiClient;

    const mockSocket = new MockSocket();
    const socketManager = new SocketConnectionManager({
      autoConnect: false,
      socketFactory: () => mockSocket
    });

    render(
      <App apiClient={api} socketManager={socketManager} initialTab="agents" />
    );

    await waitFor(() => {
      expect(screen.getByTestId('agent-card-agent-fox')).toBeTruthy();
    });

    // 1. Reassigning desk in Edit Agent Modal while agent-fox has active work requires confirmation
    fireEvent.click(screen.getByTestId('agent-edit-btn-agent-fox'));
    await waitFor(() => {
      expect(screen.getByTestId('edit-agent-modal')).toBeTruthy();
    });

    fireEvent.change(screen.getByTestId('edit-agent-desk-select'), {
      target: { value: 'desk-3' }
    });
    fireEvent.click(screen.getByTestId('submit-edit-agent-btn'));

    // Does NOT call updateAgent immediately; shows confirmation box
    expect(updateAgentSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId('edit-agent-active-work-confirm')).toBeTruthy();

    fireEvent.click(screen.getByTestId('edit-agent-confirm-stop-btn'));
    await waitFor(() => {
      expect(updateAgentSpy).toHaveBeenCalledWith(
        'agent-fox',
        expect.objectContaining({
          deskId: 'desk-3',
          confirmStop: true,
          displaceOccupant: true
        })
      );
    });

    // 2. Put agent-fox back into running state and test safe archive confirmation on AgentCard
    agentsState[0] = {
      ...agentsState[0],
      status: 'running',
      processStatus: 'running',
      currentTaskId: 'task-1'
    };
    mockSocket.triggerServerEvent('agent:state', {
      agentId: 'agent-fox',
      runtimeState: {
        agentId: 'agent-fox',
        status: 'running',
        processStatus: 'running',
        currentTaskId: 'task-1',
        currentSessionId: 'session-1',
        startedAt: T0,
        stoppedAt: null,
        exitCode: null,
        terminationSignal: null,
        waitingReason: null,
        lastError: null,
        updatedAt: T0
      },
      timestamp: T0
    });

    await waitFor(() => {
      expect(screen.getByTestId('agent-archive-btn-agent-fox')).toBeTruthy();
    });

    fireEvent.click(screen.getByTestId('agent-archive-btn-agent-fox'));
    expect(archiveAgentSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId('agent-archive-confirm-agent-fox')).toBeTruthy();

    fireEvent.click(screen.getByTestId('agent-confirm-stop-archive-btn-agent-fox'));
    await waitFor(() => {
      expect(archiveAgentSpy).toHaveBeenCalledWith('agent-fox', {
        confirmStop: true
      });
    });
  });
});
