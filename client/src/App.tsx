import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  Agent,
  AgentRuntimeState,
  CreateAgentDto,
  CreateGithubRepositoryDto,
  CreateTaskDto,
  Desk,
  ExecuteTaskDto,
  ImportGithubIssueDto,
  ImportGithubIssueResponse,
  PublicAppConfig,
  SystemMetrics,
  Task,
  UpdateAgentDto,
  UpdateAppConfig,
  WorkspaceRepository,
  CreatureWearables,
  DeskAccessories
} from '@creature/shared';
import {
  CreatureApiClient,
  CreatureApiError,
  type StartAgentRequestDto
} from './api/apiClient.js';
import {
  SocketConnectionManager,
  type ConnectionStateSnapshot
} from './realtime/socketManager.js';
import { OverviewView } from './components/overview/OverviewView.js';
import { TaskBoardView } from './components/tasks/TaskBoardView.js';
import { AgentManagementView } from './components/agents/AgentManagementView.js';
import { AgentCard } from './components/agents/AgentCard.js';
import type { InteractionRequest } from './world/interaction.js';
import { resolveWorkstationComputerInspection } from './world/workstationBinding.js';
import { HiringView } from './components/hiring/HiringView.js';
import {
  loadLocalUiPreferences,
  saveLocalUiPreferences,
  SettingsView,
  type LocalUiPreferences
} from './components/settings/SettingsView.js';
import { SlideOverPanel } from './components/primitives/SlideOverPanel.js';
import { TerminalPanel } from './components/terminal/TerminalPanel.js';
import { NotificationCenter } from './components/primitives/NotificationCenter.js';
import { DeskDecoratorPanel } from './components/personalization/DeskDecoratorPanel.js';
import { WardrobePanel } from './components/personalization/WardrobePanel.js';
import {
  upsertDeduplicatedNotification,
  type AddNotificationInput,
  type GameNotification
} from './components/primitives/notificationStore.js';

import { OfficeWorld } from './world/OfficeWorld.js';
import { useDayNightCycle } from './world/useDayNightCycle.js';

export type DashboardTabId = 'overview' | 'world' | 'tasks' | 'agents' | 'hiring' | 'settings';

export interface AppProps {
  apiClient?: CreatureApiClient;
  socketManager?: SocketConnectionManager;
  initialTab?: DashboardTabId;
}

function mergeAgentWithRuntime(agent: Agent, runtime: AgentRuntimeState): Agent {
  return {
    ...agent,
    status: runtime.status,
    processStatus: runtime.processStatus,
    currentTaskId: runtime.currentTaskId ?? null,
    currentSessionId: runtime.currentSessionId ?? null,
    startedAt: runtime.startedAt ?? null,
    stoppedAt: runtime.stoppedAt ?? null,
    exitCode: runtime.exitCode ?? null,
    terminationSignal: runtime.terminationSignal ?? null,
    waitingReason: runtime.waitingReason ?? null,
    lastError: runtime.lastError ?? null,
    updatedAt: runtime.updatedAt
  };
}

export function App({
  apiClient: injectedApi,
  socketManager: injectedSocket,
  initialTab
}: AppProps = {}): React.ReactElement {
  const api = useMemo(() => injectedApi ?? new CreatureApiClient(), [injectedApi]);
  const ownsSocketRef = useRef(!injectedSocket);
  const socketManager = useMemo(
    () => injectedSocket ?? new SocketConnectionManager({ autoConnect: true }),
    [injectedSocket]
  );

  const [activeTab, setActiveTab] = useState<DashboardTabId>(
    initialTab && initialTab !== 'world' ? initialTab : 'overview'
  );
  const [isDashboardOpen, setIsDashboardOpen] = useState<boolean>(
    Boolean(initialTab && initialTab !== 'world')
  );

  const navigateToTab = useCallback((tab: DashboardTabId) => {
    if (tab === 'world') {
      setIsDashboardOpen(false);
      return;
    }
    setActiveTab(tab);
    setIsDashboardOpen(true);
  }, []);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [desks, setDesks] = useState<Desk[]>([]);
  const [repositories, setRepositories] = useState<WorkspaceRepository[]>([]);
  const [config, setConfig] = useState<PublicAppConfig | null>(null);
  const [systemMetrics, setSystemMetrics] = useState<SystemMetrics | null>(null);
  const [includeArchived, setIncludeArchived] = useState<boolean>(false);

  const [isLoadingInitial, setIsLoadingInitial] = useState<boolean>(true);
  const [backendError, setBackendError] = useState<string | null>(null);
  const [connectionState, setConnectionState] = useState<ConnectionStateSnapshot>(() =>
    socketManager.getState()
  );

  const [terminalAgentId, setTerminalAgentId] = useState<string | null>(null);
  const [worldPanel, setWorldPanel] = useState<InteractionRequest | null>(null);
  const [decoratingDeskId, setDecoratingDeskId] = useState<string | null>(null);
  const [workshopWardrobeAgentId, setWorkshopWardrobeAgentId] = useState<string | null>(null);
  const decoratingDesk = useMemo(
    () => (decoratingDeskId ? desks.find((d) => d.id === decoratingDeskId) ?? null : null),
    [decoratingDeskId, desks]
  );
  const activeAgentsList = useMemo(() => agents.filter((a) => !a.archivedAt), [agents]);
  const workshopWardrobeAgent = useMemo(
    () =>
      (workshopWardrobeAgentId
        ? activeAgentsList.find((a) => a.id === workshopWardrobeAgentId)
        : null) ??
      activeAgentsList[0] ??
      null,
    [activeAgentsList, workshopWardrobeAgentId]
  );
  const [initialEditAgentId, setInitialEditAgentId] = useState<string | null>(null);
  const [pendingDeskAssignAgentId, setPendingDeskAssignAgentId] = useState<string | null>(null);
  const [deskAssignError, setDeskAssignError] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<GameNotification[]>([]);
  const [uiPreferences, setUiPreferences] = useState<LocalUiPreferences>(() =>
    loadLocalUiPreferences()
  );
  const dayNightCycle = useDayNightCycle({
    initialMode: 'realtime',
    initialWeather: 'clear'
  });

  const pushNotification = useCallback((input: AddNotificationInput) => {
    setNotifications((prev) => upsertDeduplicatedNotification(prev, input));
  }, []);

  const dismissNotification = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearNotifications = useCallback(() => {
    setNotifications([]);
  }, []);

  const refreshSystemMetrics = useCallback(async () => {
    try {
      if (typeof api.getSystemMetrics !== 'function') return;
      const m = await api.getSystemMetrics();
      setSystemMetrics(m);
    } catch {
      /* telemetry is non-blocking */
    }
  }, [api]);

  const fetchAllData = useCallback(
    async (archivedFlag = includeArchived) => {
      try {
        const [fetchedConfig, fetchedAgents, fetchedTasks, fetchedDesks, fetchedMetrics] =
          await Promise.all([
            api.getConfig(),
            api.listAgents({ includeArchived: archivedFlag }),
            api.listTasks(),
            api.listDesks().catch(() => [] as Desk[]),
            typeof api.getSystemMetrics === 'function'
              ? api.getSystemMetrics().catch(() => null)
              : Promise.resolve(null)
          ]);
        setConfig(fetchedConfig);
        setAgents(fetchedAgents);
        setTasks(fetchedTasks);
        setDesks(fetchedDesks);
        if (fetchedMetrics) {
          setSystemMetrics(fetchedMetrics);
        }
        setBackendError(null);
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : 'Unable to reach Creature Office backend';
        setBackendError(msg);
        if (err instanceof CreatureApiError && err.isNetworkError) {
          socketManager.markBackendDown(msg);
        }
        pushNotification({
          dedupeKey: 'backend-fetch-error',
          type: 'error',
          title: 'Backend Unreachable',
          message: msg,
          action: {
            label: 'Retry Sync',
            onClick: () => {
              socketManager.reconnectNow();
              void fetchAllData(archivedFlag);
            }
          }
        });
      } finally {
        setIsLoadingInitial(false);
      }
    },
    [api, includeArchived, pushNotification, socketManager]
  );

  // Initial HTTP fetch
  useEffect(() => {
    void fetchAllData(includeArchived);
  }, [fetchAllData, includeArchived]);

  // Socket.IO subscriptions & reconnect reconciliation
  useEffect(() => {
    const unsubConn = socketManager.onConnectionState((state) => {
      setConnectionState(state);
      if (state.status === 'connected') {
        setBackendError(null);
      }
    });

    const unsubReconnect = socketManager.onReconnect(() => {
      void fetchAllData(includeArchived);
      pushNotification({
        dedupeKey: 'socket-reconnected',
        type: 'info',
        title: 'Realtime Link Restored',
        message: 'Reconciled state snapshot with Creature Office backend.'
      });
    });

    const unsubSnapshot = socketManager.onStateSnapshot((snapshot) => {
      setBackendError(null);
      setIsLoadingInitial(false);
      setAgents((prev) => {
        const archivedFromPrev = includeArchived
          ? prev.filter(
              (a) => a.archivedAt && !snapshot.agents.some((sa) => sa.id === a.id)
            )
          : [];
        const mergedActive = snapshot.agents.map((agent) => {
          const rt = snapshot.runtimeStates[agent.id];
          return rt ? mergeAgentWithRuntime(agent, rt) : agent;
        });
        return [...mergedActive, ...archivedFromPrev];
      });
      setDesks((prevDesks) =>
        prevDesks.map((desk) => {
          const assigned = snapshot.agents.find(
            (a) => !a.archivedAt && a.deskId === desk.id
          );
          return {
            ...desk,
            assignedAgentId: assigned ? assigned.id : null
          };
        })
      );
      if (snapshot.tasks) {
        setTasks(snapshot.tasks);
      }
    });

    const unsubAgentState = socketManager.onAgentState((payload) => {
      setAgents((prev) => {
        const exists = prev.some((a) => a.id === payload.agentId);
        if (!exists) {
          void api
            .getAgent(payload.agentId)
            .then((fetched) => {
              setAgents((curr) =>
                curr.some((x) => x.id === fetched.id) ? curr : [...curr, fetched]
              );
            })
            .catch(() => undefined);
          return prev;
        }
        return prev.map((agent) =>
          agent.id === payload.agentId
            ? mergeAgentWithRuntime(agent, payload.runtimeState)
            : agent
        );
      });
    });

    const unsubTaskState = socketManager.onTaskState((payload) => {
      const taskFromPayload = payload.payload?.task as Task | undefined;
      if (taskFromPayload && taskFromPayload.id === payload.taskId) {
        setTasks((prev) => {
          const exists = prev.some((t) => t.id === taskFromPayload.id);
          if (!exists) return [taskFromPayload, ...prev];
          return prev.map((t) => (t.id === taskFromPayload.id ? taskFromPayload : t));
        });
      } else {
        setTasks((prev) =>
          prev.map((t) =>
            t.id === payload.taskId
              ? {
                  ...t,
                  status: payload.status as Task['status'],
                  assignedAgentId: payload.agentId ?? t.assignedAgentId,
                  updatedAt: payload.timestamp
                }
              : t
          )
        );
        void api
          .getTask(payload.taskId)
          .then((freshTask) => {
            setTasks((curr) =>
              curr.some((t) => t.id === freshTask.id)
                ? curr.map((t) => (t.id === freshTask.id ? freshTask : t))
                : [freshTask, ...curr]
            );
          })
          .catch(() => undefined);
      }
    });

    const unsubOpError = socketManager.onOperationError((errPayload) => {
      // Probing a stopped workstation for an exited session buffer returns PROCESS_NOT_FOUND;
      // TerminalPanel presents the clean stopped-state banner directly without a global error toast.
      if (
        errPayload.context === 'terminal:attach' &&
        errPayload.code === 'PROCESS_NOT_FOUND'
      ) {
        return;
      }
      pushNotification({
        dedupeKey: `op-err:${errPayload.code}:${errPayload.message}`,
        type: 'error',
        title: `Operation Error (${errPayload.code})`,
        message: errPayload.message,
        timestamp: errPayload.timestamp
      });
    });

    const unsubNotif = socketManager.onNotification((notifPayload) => {
      pushNotification({
        id: notifPayload.id,
        dedupeKey: `srv-notif:${notifPayload.type}:${notifPayload.title}:${notifPayload.message}`,
        type: notifPayload.type,
        title: notifPayload.title,
        message: notifPayload.message,
        timestamp: notifPayload.timestamp
      });
    });

    const unsubWearables = socketManager.onAgentWearablesUpdated((payload) => {
      setAgents((prev) =>
        prev.map((a) => (a.id === payload.agentId ? { ...a, wearables: payload.wearables } : a))
      );
    });

    const unsubAccessories = socketManager.onDeskAccessoriesUpdated((payload) => {
      setDesks((prev) =>
        prev.map((d) => (d.id === payload.deskId ? { ...d, accessories: payload.accessories } : d))
      );
    });

    const unsubAgentDeleted = socketManager.onAgentDeleted?.((payload) => {
      setAgents((prev) => prev.filter((a) => a.id !== payload.agentId));
      setDesks((prev) =>
        prev.map((d) =>
          d.assignedAgentId === payload.agentId ? { ...d, assignedAgentId: null } : d
        )
      );
    });

    const unsubTaskDeleted = socketManager.onTaskDeleted?.((payload) => {
      setTasks((prev) => prev.filter((t) => t.id !== payload.taskId));
    });

    return () => {
      unsubConn();
      unsubReconnect();
      unsubSnapshot();
      unsubAgentState();
      unsubTaskState();
      unsubOpError();
      unsubNotif();
      unsubWearables();
      unsubAccessories();
      unsubAgentDeleted?.();
      unsubTaskDeleted?.();
    };
  }, [api, fetchAllData, includeArchived, pushNotification, socketManager]);

  const disposeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (disposeTimerRef.current !== null) {
      clearTimeout(disposeTimerRef.current);
      disposeTimerRef.current = null;
    }
    if (ownsSocketRef.current && socketManager.getState().status === 'disconnected') {
      socketManager.connect();
    }
    return () => {
      if (ownsSocketRef.current) {
        disposeTimerRef.current = setTimeout(() => {
          disposeTimerRef.current = null;
          socketManager.dispose();
        }, 50);
      }
    };
  }, [socketManager]);

  // --- Domain Action Handlers ---
  const handleCreateAgent = async (input: CreateAgentDto): Promise<Agent> => {
    const created = await api.createAgent(input);
    setAgents((prev) =>
      prev.some((a) => a.id === created.id)
        ? prev.map((a) => (a.id === created.id ? created : a))
        : [...prev, created]
    );
    const updatedDesks = await api.listDesks().catch(() => desks);
    setDesks(updatedDesks);
    pushNotification({
      dedupeKey: `agent-created:${created.id}`,
      type: 'success',
      title: 'Creature Agent Recruited',
      message: `${created.name} (${created.role}) joined the office!`,
      action: {
        label: 'View Agents',
        onClick: () => navigateToTab('agents')
      }
    });
    return created;
  };

  const handleUpdateAgent = async (id: string, updates: UpdateAgentDto): Promise<Agent> => {
    const updated = await api.updateAgent(id, updates);
    if (updates.displaceOccupant || updates.deskId !== undefined || updates.confirmStop) {
      const [freshAgents, updatedDesks, freshTasks] = await Promise.all([
        api.listAgents({ includeArchived }).catch(() => null),
        api.listDesks().catch(() => desks),
        updates.confirmStop ? api.listTasks().catch(() => null) : Promise.resolve(null)
      ]);
      if (freshAgents) {
        setAgents(freshAgents.map((a) => (a.id === id ? updated : a)));
      } else {
        setAgents((prev) => prev.map((a) => (a.id === id ? updated : a)));
      }
      setDesks(updatedDesks);
      if (freshTasks) {
        setTasks(freshTasks);
      }
    } else {
      setAgents((prev) => prev.map((a) => (a.id === id ? updated : a)));
      const updatedDesks = await api.listDesks().catch(() => desks);
      setDesks(updatedDesks);
    }
    pushNotification({
      dedupeKey: `agent-updated:${id}`,
      type: 'info',
      title: 'Agent Updated',
      message: `${updated.name} configuration saved (v${updated.version}).`
    });
    return updated;
  };

  const handleUpdateAgentWearables = async (
    id: string,
    wearables: CreatureWearables
  ): Promise<Agent> => {
    const updated = await api.updateAgentWearables(id, wearables);
    setAgents((prev) => prev.map((a) => (a.id === id ? { ...a, wearables: updated.wearables } : a)));
    pushNotification({
      dedupeKey: `wearables-updated:${id}`,
      type: 'success',
      title: 'Outfit Saved',
      message: `${updated.name}'s wardrobe has been updated!`
    });
    return updated;
  };

  const handleApplyDeskAccessories = async (accessories: DeskAccessories): Promise<void> => {
    if (!decoratingDesk) return;
    const updated = await api.updateDeskAccessories(decoratingDesk.id, accessories);
    setDesks((prev) =>
      prev.map((d) => (d.id === decoratingDesk.id ? { ...d, accessories: updated.accessories } : d))
    );
    setDecoratingDeskId(null);
    pushNotification({
      dedupeKey: `desk-decor-updated:${decoratingDesk.id}`,
      type: 'success',
      title: 'Desk Decor Updated',
      message: `${decoratingDesk.name} accessories have been applied!`
    });
  };

  const handleFireAgent = async (
    id: string,
    options?: { confirmStop?: boolean }
  ): Promise<void> => {
    const targetName = agents.find((a) => a.id === id)?.name ?? 'Agent';
    await api.deleteAgent(id, options);
    setAgents((prev) => prev.filter((a) => a.id !== id));
    const [updatedDesks, freshTasks] = await Promise.all([
      api.listDesks().catch(() => desks),
      options?.confirmStop ? api.listTasks().catch(() => null) : Promise.resolve(null)
    ]);
    setDesks(updatedDesks);
    if (freshTasks) {
      setTasks(freshTasks);
    }
    pushNotification({
      dedupeKey: `agent-fired:${id}`,
      type: 'info',
      title: 'Agent Fired',
      message: `${targetName} was fired and removed from the office.`
    });
  };

  const handleStartAgent = async (
    id: string,
    options?: StartAgentRequestDto
  ): Promise<void> => {
    try {
      const started = await api.startAgent(id, options);
      setAgents((prev) => prev.map((a) => (a.id === id ? started : a)));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to start agent';
      pushNotification({
        dedupeKey: `start-err:${id}:${msg}`,
        type: 'error',
        title: 'Start Process Failed',
        message: msg
      });
      throw err;
    }
  };

  const handleStopAgent = async (id: string): Promise<void> => {
    try {
      const stopped = await api.stopAgent(id);
      setAgents((prev) => prev.map((a) => (a.id === id ? stopped : a)));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to stop agent';
      pushNotification({
        dedupeKey: `stop-err:${id}:${msg}`,
        type: 'error',
        title: 'Stop Process Failed',
        message: msg
      });
      throw err;
    }
  };

  const handleCreateTask = async (input: CreateTaskDto): Promise<Task> => {
    const created = await api.createTask(input);
    setTasks((prev) =>
      prev.some((t) => t.id === created.id)
        ? prev.map((t) => (t.id === created.id ? created : t))
        : [created, ...prev]
    );
    pushNotification({
      dedupeKey: `task-created:${created.id}`,
      type: 'success',
      title: 'Quest Created',
      message: `"${created.title}" added to the task board.`
    });
    return created;
  };

  const handleAssignTask = async (taskId: string, agentId: string | null): Promise<Task> => {
    const updated = await api.assignTask(taskId, agentId);
    setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
    return updated;
  };

  const handlePreviewPrompt = async (taskId: string) => {
    return api.previewTaskPrompt(taskId);
  };

  const handleConfirmPrompt = async (taskId: string, promptSnapshot?: string): Promise<Task> => {
    const confirmed = await api.confirmTaskPrompt(taskId, promptSnapshot);
    setTasks((prev) => prev.map((t) => (t.id === taskId ? confirmed : t)));
    return confirmed;
  };

  const handleExecuteTask = async (
    taskId: string,
    options?: ExecuteTaskDto
  ): Promise<Task> => {
    const executed = await api.executeTask(taskId, options);
    setTasks((prev) => prev.map((t) => (t.id === taskId ? executed : t)));
    if (executed.assignedAgentId) {
      const refreshedAgent = await api.getAgent(executed.assignedAgentId).catch(() => null);
      if (refreshedAgent) {
        setAgents((prev) =>
          prev.map((a) => (a.id === refreshedAgent.id ? refreshedAgent : a))
        );
      }
    }
    pushNotification({
      dedupeKey: `task-exec:${taskId}`,
      type: 'info',
      title: 'Task Execution Started',
      message: `"${executed.title}" is now running.`,
      action: executed.assignedAgentId
        ? {
            label: 'Watch Terminal',
            onClick: () => setTerminalAgentId(executed.assignedAgentId ?? null)
          }
        : undefined
    });
    return executed;
  };

  const handleCancelTask = async (taskId: string): Promise<Task> => {
    const cancelled = await api.cancelTask(taskId);
    setTasks((prev) => prev.map((t) => (t.id === taskId ? cancelled : t)));
    return cancelled;
  };

  const handleDeleteTask = async (taskId: string): Promise<void> => {
    const targetTitle = tasks.find((t) => t.id === taskId)?.title ?? 'Task';
    await api.deleteTask(taskId);
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    pushNotification({
      dedupeKey: `task-deleted:${taskId}`,
      type: 'info',
      title: 'Task Deleted',
      message: `"${targetTitle}" was permanently deleted.`
    });
  };

  const handleRetryTask = async (taskId: string): Promise<Task> => {
    const retried = await api.retryTask(taskId);
    setTasks((prev) => prev.map((t) => (t.id === taskId ? retried : t)));
    return retried;
  };

  const handleListGithubRepositories = useCallback(async (): Promise<WorkspaceRepository[]> => {
    const list = await api.listGithubRepositories().catch(() => [] as WorkspaceRepository[]);
    setRepositories(list);
    return list;
  }, [api]);

  const handleConnectGithubRepository = async (
    input: CreateGithubRepositoryDto
  ): Promise<WorkspaceRepository> => {
    const created = await api.connectGithubRepository(input);
    setRepositories((prev) =>
      prev.some((r) => r.id === created.id)
        ? prev.map((r) => (r.id === created.id ? created : r))
        : [...prev, created]
    );
    pushNotification({
      dedupeKey: `github-repo-connected:${created.id}`,
      type: 'success',
      title: 'GitHub Repository Connected',
      message: `Connected ${created.fullName ?? created.name} (${created.providerMode ?? 'mock'}).`
    });
    return created;
  };

  const handleDeleteGithubRepository = async (id: string): Promise<void> => {
    await api.deleteGithubRepository(id);
    setRepositories((prev) => prev.filter((r) => r.id !== id));
  };

  const handleImportGithubIssue = async (
    repositoryId: string,
    issueNumber: number,
    options?: ImportGithubIssueDto
  ): Promise<ImportGithubIssueResponse> => {
    const imported = await api.importGithubIssue(repositoryId, issueNumber, options);
    setTasks((prev) =>
      prev.some((t) => t.id === imported.task.id)
        ? prev.map((t) => (t.id === imported.task.id ? imported.task : t))
        : [imported.task, ...prev]
    );
    pushNotification({
      dedupeKey: `github-issue-imported:${imported.task.id}`,
      type: 'info',
      title: 'Issue Imported for Review',
      message: `Issue #${issueNumber} imported as pending task "${imported.task.title}". Confirm prompt to execute.`
    });
    return imported;
  };

  const handleUpdateConfig = async (updates: UpdateAppConfig): Promise<PublicAppConfig> => {
    const updated = await api.updateConfig(updates);
    setConfig(updated);
    pushNotification({
      dedupeKey: 'config-saved',
      type: 'success',
      title: 'Settings Saved',
      message: `Office configuration updated for "${updated.officeName}".`
    });
    return updated;
  };

  const handleUpdateUiPreferences = (prefs: LocalUiPreferences) => {
    setUiPreferences(prefs);
    saveLocalUiPreferences(prefs);
  };

  const handleReconnectAndSync = () => {
    socketManager.reconnectNow();
    void fetchAllData(includeArchived);
  };

  const activeTerminalAgent = agents.find((a) => a.id === terminalAgentId) ?? null;

  const worldPanelAgent = useMemo(() => {
    if (!worldPanel) return null;
    if (worldPanel.kind === 'desk_info' && worldPanel.deskId) {
      return (
        agents.find((a) => !a.archivedAt && a.deskId === worldPanel.deskId) ??
        (worldPanel.agentId
          ? (agents.find((a) => a.id === worldPanel.agentId && !a.archivedAt) ?? null)
          : null)
      );
    }
    return worldPanel.agentId
      ? (agents.find((a) => a.id === worldPanel.agentId && !a.archivedAt) ?? null)
      : null;
  }, [agents, worldPanel]);

  const worldPanelDesk = worldPanel?.deskId
    ? (desks.find((d) => d.id === worldPanel.deskId) ?? null)
    : null;

  const worldPanelVisible =
    worldPanel !== null &&
    worldPanel.kind !== 'tv_channel' &&
    worldPanel.kind !== 'projector_cycle' &&
    worldPanel.kind !== 'coffee_brew' &&
    worldPanel.kind !== 'vending_dispense' &&
    worldPanel.kind !== 'conference_whiteboard' &&
    worldPanel.kind !== 'speakerphone_toggle' &&
    worldPanel.kind !== 'cinema_dimmer_toggle' &&
    worldPanel.kind !== 'cinema_sit_toggle' &&
    worldPanel.kind !== 'arcade_game' &&
    worldPanel.kind !== 'rgb_toggle' &&
    worldPanel.kind !== 'speaker_toggle' &&
    worldPanel.kind !== 'workshop_trophy_case' &&
    worldPanel.kind !== 'room_door_toggle' &&
    !worldPanel.kind.startsWith('personal_') &&
    (worldPanel.kind !== 'agent_details' || worldPanelAgent !== null);

  // Never leave the world in an "overlay open" state with no visible panel (would trap the player).
  useEffect(() => {
    if (worldPanel && !worldPanelVisible) setWorldPanel(null);
  }, [worldPanel, worldPanelVisible]);

  const closeWorldPanel = useCallback(() => {
    setWorldPanel(null);
    setPendingDeskAssignAgentId(null);
    setDeskAssignError(null);
  }, []);

  const handleWorldInteract = useCallback(
    (request: InteractionRequest) => {
      if (
        request.kind === 'projector_cycle' ||
        request.kind === 'coffee_brew' ||
        request.kind === 'vending_dispense' ||
        request.kind === 'tv_channel' ||
        request.kind === 'conference_whiteboard' ||
        request.kind === 'speakerphone_toggle' ||
        request.kind === 'cinema_dimmer_toggle' ||
        request.kind === 'cinema_sit_toggle' ||
        request.kind === 'arcade_game' ||
        request.kind === 'rgb_toggle' ||
        request.kind === 'speaker_toggle' ||
        request.kind === 'workshop_trophy_case' ||
        request.kind === 'room_door_toggle' ||
        request.kind.startsWith('personal_')
      ) {
        // In-world toggles/modals (projector, breakroom, whiteboard, arcade, switches,
        // workshop trophy gallery, room doors, and personal office props/OS) happen directly in-world.
        return;
      }
      setPendingDeskAssignAgentId(null);
      setDeskAssignError(null);
      if (request.kind === 'workshop_hiring_board') {
        navigateToTab('hiring');
        return;
      }
      if (request.kind === 'workshop_wardrobe') {
        const firstActive = agents.find((a) => !a.archivedAt) ?? null;
        setWorkshopWardrobeAgentId(firstActive?.id ?? null);
        setWorldPanel(request);
        return;
      }
      if (request.kind === 'workshop_craft_bench') {
        const firstDesk = desks[0] ?? null;
        if (firstDesk) {
          setDecoratingDeskId(firstDesk.id);
        }
        return;
      }
      if (request.kind === 'desk_decorator') {
        if (request.deskId) {
          setDecoratingDeskId(request.deskId);
        }
        return;
      }
      if (
        request.deskId &&
        (request.kind === 'terminal' || request.interactableId.startsWith('computer:'))
      ) {
        const inspection = resolveWorkstationComputerInspection(
          request.deskId,
          agents,
          desks
        );
        if (inspection.agentId) {
          setWorldPanel(null);
          setTerminalAgentId(inspection.agentId);
          return;
        }
        setWorldPanel({
          ...request,
          kind: 'desk_info',
          agentId: null
        });
        return;
      }
      if (request.kind === 'terminal' && request.agentId) {
        setWorldPanel(null);
        setTerminalAgentId(request.agentId);
        return;
      }
      setWorldPanel(request);
    },
    [agents, desks, navigateToTab]
  );

  const agentHasActiveWork = useCallback(
    (agent: Agent | null | undefined): boolean => {
      if (!agent) return false;
      const isRunning =
        agent.processStatus === 'running' || agent.processStatus === 'starting';
      const hasActiveTask =
        Boolean(agent.currentTaskId) ||
        tasks.some((t) => t.assignedAgentId === agent.id && t.status === 'in_progress');
      return isRunning || hasActiveTask;
    },
    [tasks]
  );

  const executeWorldDeskAssignment = async (
    newAgentId: string,
    confirmStop: boolean
  ): Promise<void> => {
    const targetDeskId = worldPanel?.deskId;
    if (!targetDeskId) return;
    setDeskAssignError(null);

    try {
      // If unassigning the current occupant
      if (!newAgentId) {
        if (worldPanelAgent) {
          await handleUpdateAgent(worldPanelAgent.id, {
            deskId: null,
            ...(confirmStop ? { confirmStop: true } : {})
          });
        }
        setPendingDeskAssignAgentId(null);
        return;
      }

      // If another agent currently occupies this desk and we are assigning a different agent:
      // use transactional displaceOccupant if confirmStop is true, or free occupant then assign
      if (worldPanelAgent && worldPanelAgent.id !== newAgentId) {
        if (confirmStop) {
          await handleUpdateAgent(newAgentId, {
            deskId: targetDeskId,
            confirmStop: true,
            displaceOccupant: true
          });
          setPendingDeskAssignAgentId(null);
          return;
        }
        await handleUpdateAgent(worldPanelAgent.id, { deskId: null });
      }
      await handleUpdateAgent(newAgentId, {
        deskId: targetDeskId,
        ...(confirmStop ? { confirmStop: true, displaceOccupant: true } : {})
      });
      setPendingDeskAssignAgentId(null);
    } catch (err: unknown) {
      setDeskAssignError(err instanceof Error ? err.message : 'Failed to reassign desk');
    }
  };

  const handleWorldDeskAssignChange = async (newAgentId: string) => {
    const targetDeskId = worldPanel?.deskId;
    if (!targetDeskId) return;
    setDeskAssignError(null);

    const targetAgent = newAgentId ? agents.find((a) => a.id === newAgentId) : null;
    const occupantChanging = (worldPanelAgent?.id ?? '') !== newAgentId;
    if (!occupantChanging) {
      setPendingDeskAssignAgentId(null);
      return;
    }

    const occupantActive = agentHasActiveWork(worldPanelAgent);
    const targetActive =
      Boolean(targetAgent) &&
      targetAgent?.deskId !== targetDeskId &&
      agentHasActiveWork(targetAgent);

    if (occupantActive || targetActive) {
      setPendingDeskAssignAgentId(newAgentId);
      return;
    }

    await executeWorldDeskAssignment(newAgentId, false);
  };

  const isReconnecting = connectionState.status === 'reconnecting';
  const isBackendDown =
    !isReconnecting &&
    (connectionState.status === 'backend_down' || Boolean(backendError));

  // Toggle Dashboard & Settings overlay via Tab or Escape key
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.defaultPrevented) return;
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) ||
          Boolean(target.closest('.terminal-panel')))
      ) {
        return;
      }

      if (e.key === 'Tab' || e.code === 'Tab') {
        e.preventDefault();
        setIsDashboardOpen((prev) => !prev);
        return;
      }

      if (e.key === 'Escape' || e.code === 'Escape') {
        if (
          Boolean(activeTerminalAgent) ||
          worldPanelVisible ||
          Boolean(decoratingDesk) ||
          Boolean(
            document.querySelector(
              'dialog[open], .slide-over-backdrop, .whiteboard-overlay-backdrop, .pos-backdrop, [data-testid="arcade-overlay"]'
            )
          )
        ) {
          return;
        }
        e.preventDefault();
        setIsDashboardOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTerminalAgent, worldPanelVisible, decoratingDesk]);

  const navItems: { id: DashboardTabId; label: string; icon: string; badge?: number }[] = [
    { id: 'overview', label: 'Overview', icon: '🏢' },
    { id: 'world', label: '3D Office', icon: '🎮' },
    {
      id: 'tasks',
      label: 'Task Board',
      icon: '📋',
      badge: tasks.filter((t) => t.status === 'pending' || t.status === 'in_progress').length
    },
    {
      id: 'agents',
      label: 'Agent Management',
      icon: '🦊',
      badge: agents.filter((a) => !a.archivedAt).length
    },
    { id: 'hiring', label: 'Hiring', icon: '✨' },
    { id: 'settings', label: 'Settings', icon: '⚙️' }
  ];

  const anyOverlayOpen =
    isDashboardOpen ||
    Boolean(activeTerminalAgent) ||
    worldPanelVisible ||
    Boolean(decoratingDesk);

  return (
    <div
      className={`creature-app-shell theme-${uiPreferences.themeMode}`}
      data-testid="creature-app-shell"
      data-theme={uiPreferences.themeMode}
    >
      {/* Full-Screen 3D Office Canvas (100vw, 100vh) */}
      <div className="world-fullscreen-stage" data-testid="world-fullscreen-stage">
        <OfficeWorld
          overlayOpen={anyOverlayOpen}
          onOpenDashboard={() => setIsDashboardOpen(true)}
          desks={desks}
          agents={agents}
          tasks={tasks}
          systemMetrics={systemMetrics}
          socketManager={socketManager}
          onInteract={handleWorldInteract}
          audio={{
            soundEnabled: uiPreferences.soundEnabled,
            soundVolume: uiPreferences.soundVolume
          }}
          onAudioChange={(a) => handleUpdateUiPreferences({ ...uiPreferences, ...a })}
          dayNightCycle={dayNightCycle}
        />
      </div>

      {/* Floating 3D HUD Toggle Button for the Dashboard Overlay */}
      {!isDashboardOpen && (
        <button
          type="button"
          className="game-btn game-btn-primary hud-dashboard-toggle-btn"
          onClick={() => setIsDashboardOpen(true)}
          data-testid="hud-dashboard-toggle-btn"
          aria-expanded={isDashboardOpen}
        >
          🏰 Dashboard & Settings <kbd>Tab</kbd>
        </button>
      )}

      {/* Toggleable Dashboard & Settings Overlay on top of the 3D Canvas */}
      <div
        className={`dashboard-overlay ${
          isDashboardOpen ? 'dashboard-overlay-open' : 'dashboard-overlay-closed'
        }`}
        data-testid="dashboard-overlay"
        data-open={isDashboardOpen ? 'true' : 'false'}
        aria-hidden={!isDashboardOpen}
      >
        <div
          className="dashboard-overlay-backdrop"
          onClick={() => setIsDashboardOpen(false)}
          aria-hidden="true"
        />
        <div className="dashboard-overlay-shell">
          {/* Top Game HUD Header */}
          <header className="app-hud-topbar">
            <div className="hud-brand">
              <span className="hud-brand-logo" aria-hidden="true">
                🏰
              </span>
              <div>
                <h1 className="hud-office-title" data-testid="hud-office-title">
                  {config?.officeName ?? 'AI Creature Office'}
                </h1>
                <span className="hud-office-subtitle">2D Cartoon Command Dashboard</span>
              </div>
            </div>

            {/* Realtime Connection & Backend Status Indicator */}
            <div className="hud-status-bar">
              <div
                className={`connection-status-pill conn-${
                  isBackendDown ? 'backend_down' : connectionState.status
                }`}
                data-testid="connection-status-badge"
                data-connection-status={isBackendDown ? 'backend_down' : connectionState.status}
              >
                {isBackendDown && '🔴 Backend Down'}
                {!isBackendDown && connectionState.status === 'connected' && '🟢 Active & Synced'}
                {!isBackendDown &&
                  connectionState.status === 'reconnecting' &&
                  `🟡 Reconnecting (#${Math.max(1, connectionState.reconnectAttempt)})`}
                {!isBackendDown && connectionState.status === 'connecting' && '🟡 Connecting...'}
                {!isBackendDown && connectionState.status === 'disconnected' && '⚪ Disconnected'}
              </div>

              {(isBackendDown || isReconnecting || connectionState.status === 'disconnected') && (
                <button
                  type="button"
                  className="game-btn game-btn-xs game-btn-primary"
                  onClick={handleReconnectAndSync}
                  data-testid="hud-reconnect-btn"
                >
                  🔄 Reconnect
                </button>
              )}

              <button
                type="button"
                className="game-btn game-btn-xs game-btn-secondary"
                onClick={() => setIsDashboardOpen(false)}
                data-testid="dashboard-overlay-close-btn"
              >
                🎮 Resume 3D (Tab / Esc)
              </button>
            </div>
          </header>

          {/* Backend Down / Reconnect Banner */}
          {isBackendDown && (
            <div
              className="connection-alert-banner banner-backend-down"
              role="alert"
              data-testid="backend-down-banner"
            >
              <div>
                <strong>⚠️ Backend Connection Lost:</strong>{' '}
                <span>
                  {backendError ||
                    connectionState.lastError ||
                    'The local Creature Office server is unreachable.'}
                </span>
              </div>
              <button
                type="button"
                className="game-btn game-btn-xs game-btn-primary"
                onClick={handleReconnectAndSync}
                data-testid="banner-retry-btn"
              >
                Retry Connection
              </button>
            </div>
          )}

          {!isBackendDown && isReconnecting && (
            <div
              className="connection-alert-banner banner-reconnecting"
              role="status"
              data-testid="reconnecting-banner"
            >
              <div>
                <strong>🔄 Reconnecting to Office Server...</strong>{' '}
                <span>
                  Attempt #{Math.max(1, connectionState.reconnectAttempt)} — live terminal and task
                  streams will automatically reconcile on connect.
                </span>
              </div>
              <button
                type="button"
                className="game-btn game-btn-xs game-btn-secondary"
                onClick={handleReconnectAndSync}
              >
                Reconnect Now
              </button>
            </div>
          )}

          {/* Overlay Body: Sidebar Navigation + Active View */}
          <div className="app-body-layout">
            <nav className="app-side-nav" aria-label="Main navigation" data-testid="main-navigation">
              <ul className="nav-list">
                {navItems.map((item) => {
                  const isActive =
                    item.id === 'world' ? !isDashboardOpen : isDashboardOpen && activeTab === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={`nav-tab-btn ${isActive ? 'nav-tab-active' : ''}`}
                        onClick={() => navigateToTab(item.id)}
                        aria-current={isActive ? 'page' : undefined}
                        data-testid={`nav-tab-${item.id}`}
                      >
                        <span className="nav-tab-icon" aria-hidden="true">
                          {item.icon}
                        </span>
                        <span className="nav-tab-label">{item.label}</span>
                        {item.badge !== undefined && (
                          <span className="game-pill game-pill-counter">{item.badge}</span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <main className="app-main-content">
              <NotificationCenter
                notifications={notifications}
                onDismiss={dismissNotification}
                onClearAll={clearNotifications}
              />

              {isLoadingInitial ? (
                <div className="game-loading-state" data-testid="initial-loading-state">
                  <div className="loading-spinner" aria-hidden="true">
                    🌀
                  </div>
                  <p>Loading Creature Office state from backend...</p>
                </div>
              ) : (
                <>
                  {activeTab === 'overview' && (
                    <OverviewView
                      agents={agents}
                      desks={desks}
                      tasks={tasks}
                      config={config}
                      systemMetrics={systemMetrics}
                      onRefreshMetrics={() => void refreshSystemMetrics()}
                      onStartAgent={handleStartAgent}
                      onStopAgent={handleStopAgent}
                      onOpenTerminal={(agent) => setTerminalAgentId(agent.id)}
                      onNavigateTab={navigateToTab}
                    />
                  )}

                  {activeTab === 'tasks' && (
                    <TaskBoardView
                      tasks={tasks}
                      agents={agents}
                      repositories={repositories}
                      onCreateTask={handleCreateTask}
                      onAssignTask={handleAssignTask}
                      onPreviewPrompt={handlePreviewPrompt}
                      onConfirmPrompt={handleConfirmPrompt}
                      onExecuteTask={handleExecuteTask}
                      onCancelTask={handleCancelTask}
                      onDeleteTask={handleDeleteTask}
                      onRetryTask={handleRetryTask}
                      onListAttempts={(taskId) => api.listTaskAttempts(taskId)}
                      onOpenTerminal={(agent) => setTerminalAgentId(agent.id)}
                      onListRepositories={handleListGithubRepositories}
                      onConnectRepository={handleConnectGithubRepository}
                      onDeleteRepository={handleDeleteGithubRepository}
                      onListIssues={(repoId, opts) => api.listGithubIssues(repoId, opts)}
                      onListPullRequests={(repoId, opts) => api.listGithubPullRequests(repoId, opts)}
                      onImportIssue={handleImportGithubIssue}
                    />
                  )}

                  {activeTab === 'agents' && (
                    <AgentManagementView
                      agents={agents}
                      desks={desks}
                      tasks={tasks}
                      config={config}
                      includeArchived={includeArchived}
                      onToggleIncludeArchived={setIncludeArchived}
                      onCreateAgent={handleCreateAgent}
                      onUpdateAgent={handleUpdateAgent}
                      onUpdateWearables={handleUpdateAgentWearables}
                      onFireAgent={handleFireAgent}
                      onStartAgent={handleStartAgent}
                      onStopAgent={handleStopAgent}
                      onOpenTerminal={(agent) => setTerminalAgentId(agent.id)}
                      onNavigateHiring={() => navigateToTab('hiring')}
                      initialEditAgentId={initialEditAgentId}
                      onClearInitialEditAgent={() => setInitialEditAgentId(null)}
                    />
                  )}

                  {activeTab === 'hiring' && (
                    <HiringView
                      agents={agents}
                      desks={desks}
                      config={config}
                      onHireAgent={handleCreateAgent}
                      onUpdateWearables={handleUpdateAgentWearables}
                      onStartAgent={handleStartAgent}
                      onOpenTerminal={(agent) => setTerminalAgentId(agent.id)}
                      onNavigateAgents={() => navigateToTab('agents')}
                    />
                  )}

                  {activeTab === 'settings' && (
                    <SettingsView
                      config={config}
                      uiPreferences={uiPreferences}
                      onUpdateConfig={handleUpdateConfig}
                      onUpdateUiPreferences={handleUpdateUiPreferences}
                      timeMode={dayNightCycle.mode}
                      timeOfDay={dayNightCycle.timeOfDay}
                      onTimeModeChange={dayNightCycle.setMode}
                      onTimeOfDayChange={dayNightCycle.setTimeOfDay}
                    />
                  )}
                </>
              )}
            </main>
          </div>
        </div>
      </div>

      {/* Reusable Slide-Over Terminal Inspector (shared with future 3D workstation overlay) */}
      <SlideOverPanel
        isOpen={Boolean(activeTerminalAgent)}
        onClose={() => setTerminalAgentId(null)}
        title={
          activeTerminalAgent
            ? `Workstation Terminal — ${activeTerminalAgent.name}`
            : 'Workstation Terminal'
        }
        subtitle={
          activeTerminalAgent
            ? `Profile: ${activeTerminalAgent.profileId} • Workspace: ${activeTerminalAgent.workspace}`
            : undefined
        }
        badgeText="LIVE PTY STREAM"
        width="xl"
        testId="terminal-slide-over"
      >
        {activeTerminalAgent && (
          <TerminalPanel
            agent={activeTerminalAgent}
            socketManager={socketManager}
            onStartProcess={handleStartAgent}
            onStopProcess={handleStopAgent}
            onClose={() => setTerminalAgentId(null)}
            variant="overlay"
          />
        )}
      </SlideOverPanel>

      {/* 3D office interaction panels: thin hosts around the shared dashboard components. */}
      <SlideOverPanel
        isOpen={worldPanel?.kind === 'agent_details' && Boolean(worldPanelAgent)}
        onClose={closeWorldPanel}
        title={worldPanelAgent ? `Creature — ${worldPanelAgent.name}` : 'Creature'}
        subtitle={worldPanelAgent?.role}
        badgeText="CREATURE DETAILS"
        width="lg"
        testId="world-agent-panel"
      >
        {worldPanelAgent && (
          <AgentCard
            agent={worldPanelAgent}
            desks={desks}
            tasks={tasks}
            onStart={handleStartAgent}
            onStop={handleStopAgent}
            onEdit={(agent) => {
              setInitialEditAgentId(agent.id);
              closeWorldPanel();
              navigateToTab('agents');
            }}
            onFire={handleFireAgent}
            onOpenTerminal={(agent) => {
              setWorldPanel(null);
              setTerminalAgentId(agent.id);
            }}
          />
        )}
      </SlideOverPanel>

      <SlideOverPanel
        isOpen={worldPanel?.kind === 'task_board'}
        onClose={closeWorldPanel}
        title="Task Board"
        subtitle="Create, assign and run tasks"
        badgeText="OFFICE TASK BOARD"
        width="xl"
        testId="world-task-board-panel"
      >
        <TaskBoardView
          tasks={tasks}
          agents={agents}
          repositories={repositories}
          onCreateTask={handleCreateTask}
          onAssignTask={handleAssignTask}
          onPreviewPrompt={handlePreviewPrompt}
          onConfirmPrompt={handleConfirmPrompt}
          onExecuteTask={handleExecuteTask}
          onCancelTask={handleCancelTask}
          onDeleteTask={handleDeleteTask}
          onRetryTask={handleRetryTask}
          onListAttempts={(taskId) => api.listTaskAttempts(taskId)}
          onOpenTerminal={(agent) => {
            setWorldPanel(null);
            setTerminalAgentId(agent.id);
          }}
          onListRepositories={handleListGithubRepositories}
          onConnectRepository={handleConnectGithubRepository}
          onDeleteRepository={handleDeleteGithubRepository}
          onListIssues={(repoId, opts) => api.listGithubIssues(repoId, opts)}
          onListPullRequests={(repoId, opts) => api.listGithubPullRequests(repoId, opts)}
          onImportIssue={handleImportGithubIssue}
        />
      </SlideOverPanel>

      <SlideOverPanel
        isOpen={worldPanel?.kind === 'desk_info'}
        onClose={closeWorldPanel}
        title={
          worldPanelDesk
            ? worldPanelDesk.name
            : worldPanel?.deskId
              ? `Workstation ${worldPanel.deskId}`
              : 'Workstation'
        }
        subtitle={
          worldPanelAgent
            ? 'Occupied Workstation'
            : 'Vacant Workstation — Assign or Hire a Creature'
        }
        badgeText={worldPanelAgent ? 'OCCUPIED DESK' : 'VACANT WORKSTATION'}
        width={worldPanelAgent ? 'md' : 'xl'}
        testId="world-desk-panel"
      >
        <div className="world-desk-info" data-testid="world-desk-info">
          {worldPanelAgent ? (
            <p>
              Seat of <strong>{worldPanelAgent.name}</strong> ({worldPanelAgent.role}) • Status:{' '}
              <strong>{worldPanelAgent.status.toUpperCase()}</strong> ({worldPanelAgent.processStatus}).
            </p>
          ) : (
            <p data-testid="world-empty-workstation-message">
              No creature is assigned to this desk, so there is no active terminal session. Assign an
              existing creature or recruit a new one below.
            </p>
          )}

          {worldPanel?.deskId && (
            <div className="form-field">
              <label htmlFor="world-desk-assign-select">Assigned Creature</label>
              <select
                id="world-desk-assign-select"
                className="game-select"
                value={
                  pendingDeskAssignAgentId !== null
                    ? pendingDeskAssignAgentId
                    : (worldPanelAgent?.id ?? '')
                }
                onChange={(e) => void handleWorldDeskAssignChange(e.target.value)}
                data-testid="world-desk-assign-select"
              >
                <option value="">Vacant (Unassigned)</option>
                {agents
                  .filter((a) => !a.archivedAt)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.role}){a.deskId && a.deskId !== worldPanel.deskId ? ` — currently at ${a.deskId}` : ''}
                    </option>
                  ))}
              </select>
            </div>
          )}

          {deskAssignError && (
            <div
              className="form-error-banner"
              role="alert"
              data-testid="world-desk-assign-error"
            >
              ⚠️ {deskAssignError}
            </div>
          )}

          {pendingDeskAssignAgentId !== null && (
            <div
              className="real-process-confirm-box"
              role="alert"
              data-testid="world-desk-reassign-confirm"
            >
              <p className="text-xs">
                ⚠️ Reassigning this workstation affects an agent with an active process or running
                task. Confirm to cleanly stop active work and update the desk assignment.
              </p>
              <div className="real-process-confirm-actions">
                <button
                  type="button"
                  className="game-btn game-btn-xs game-btn-danger"
                  onClick={() =>
                    void executeWorldDeskAssignment(pendingDeskAssignAgentId, true)
                  }
                  data-testid="world-desk-confirm-reassign-btn"
                >
                  ⏹ Stop Active Work & Reassign
                </button>
                <button
                  type="button"
                  className="game-btn game-btn-xs game-btn-ghost"
                  onClick={() => {
                    setPendingDeskAssignAgentId(null);
                    setDeskAssignError(null);
                  }}
                  data-testid="world-desk-cancel-reassign-btn"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div className="world-desk-actions">
            {worldPanelAgent ? (
              <button
                type="button"
                className="game-btn game-btn-primary"
                onClick={() => {
                  const id = worldPanelAgent.id;
                  closeWorldPanel();
                  setTerminalAgentId(id);
                }}
                data-testid="world-desk-open-terminal-btn"
              >
                🖥️ Open Workstation Terminal
              </button>
            ) : (
              <button
                type="button"
                className="game-btn game-btn-secondary"
                onClick={() => {
                  closeWorldPanel();
                  navigateToTab('hiring');
                }}
                data-testid="world-desk-switch-hiring-tab-btn"
              >
                ✨ Open Full 2D Hiring Tab
              </button>
            )}

            {worldPanel?.deskId && (
              <button
                type="button"
                className="game-btn game-btn-secondary"
                onClick={() => {
                  setDecoratingDeskId(worldPanel.deskId);
                }}
                data-testid="world-desk-customize-decor-btn"
              >
                🎨 Customize Desk Decor
              </button>
            )}
          </div>

          {!worldPanelAgent && (
            <div
              className="world-hiring-modal-section"
              data-testid="world-hiring-modal"
            >
              <HiringView
                agents={agents}
                desks={desks}
                config={config}
                initialDeskId={worldPanel?.deskId ?? null}
                onHireAgent={handleCreateAgent}
                onUpdateWearables={handleUpdateAgentWearables}
                onStartAgent={handleStartAgent}
                onOpenTerminal={(agent) => {
                  closeWorldPanel();
                  setTerminalAgentId(agent.id);
                }}
                onNavigateAgents={() => {
                  closeWorldPanel();
                  navigateToTab('agents');
                }}
              />
            </div>
          )}
        </div>
      </SlideOverPanel>

      {/* Creature Workshop 3D Wardrobe Station Slide-Over Panel */}
      <SlideOverPanel
        isOpen={worldPanel?.kind === 'workshop_wardrobe'}
        onClose={closeWorldPanel}
        title="Creature Wardrobe Station"
        subtitle="Try on hats, eyewear, neckwear, and handheld accessories live in the Workshop"
        badgeText="WORKSHOP WARDROBE"
        width="lg"
        testId="world-workshop-wardrobe-panel"
      >
        {activeAgentsList.length > 0 && workshopWardrobeAgent ? (
          <div className="workshop-picker-stack">
            <div className="workshop-picker-bar" role="tablist" aria-label="Choose creature to dress">
              {activeAgentsList.map((ag) => (
                <button
                  key={ag.id}
                  type="button"
                  role="tab"
                  aria-selected={ag.id === workshopWardrobeAgent.id}
                  className={`game-btn game-btn-xs ${
                    ag.id === workshopWardrobeAgent.id ? 'game-btn-primary' : 'game-btn-secondary'
                  }`}
                  onClick={() => setWorkshopWardrobeAgentId(ag.id)}
                  data-testid={`workshop-wardrobe-agent-${ag.id}`}
                >
                  {ag.name}
                </button>
              ))}
            </div>
            <WardrobePanel
              key={workshopWardrobeAgent.id}
              agent={workshopWardrobeAgent}
              onSave={async (wearables) => {
                await handleUpdateAgentWearables(workshopWardrobeAgent.id, wearables);
              }}
              onClose={closeWorldPanel}
            />
          </div>
        ) : (
          <div className="empty-state-box">
            <p>No active creatures yet! Recruit a creature first to customize their outfit.</p>
            <button
              type="button"
              className="game-btn game-btn-primary"
              onClick={() => {
                closeWorldPanel();
                navigateToTab('hiring');
              }}
            >
              ✨ Go to Hiring Board
            </button>
          </div>
        )}
      </SlideOverPanel>

      {/* Workstation Desk Decorator Slide-Over Panel (P21.4) */}
      <SlideOverPanel
        isOpen={Boolean(decoratingDesk)}
        onClose={() => setDecoratingDeskId(null)}
        title={decoratingDesk ? `Desk Decorator — ${decoratingDesk.name}` : 'Desk Decorator'}
        subtitle="Personalize desk plants, toys, mechanical keyboards, posters, and 3D sticky notes"
        badgeText="DESK DECORATOR"
        width="lg"
        testId="desk-decorator-slide-over"
      >
        {decoratingDesk && (
          <div className="workshop-picker-stack">
            {desks.length > 1 && (
              <div className="workshop-picker-bar" role="tablist" aria-label="Choose workstation desk">
                {desks.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    role="tab"
                    aria-selected={d.id === decoratingDesk.id}
                    className={`game-btn game-btn-xs ${
                      d.id === decoratingDesk.id ? 'game-btn-primary' : 'game-btn-secondary'
                    }`}
                    onClick={() => setDecoratingDeskId(d.id)}
                    data-testid={`workshop-decor-desk-${d.id}`}
                  >
                    {d.name}
                  </button>
                ))}
              </div>
            )}
            <DeskDecoratorPanel
              key={decoratingDesk.id}
              desk={decoratingDesk}
              onApply={handleApplyDeskAccessories}
              onClose={() => setDecoratingDeskId(null)}
            />
          </div>
        )}
      </SlideOverPanel>
    </div>
  );
}
