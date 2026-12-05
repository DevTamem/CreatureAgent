import React, { useEffect, useRef, useState } from 'react';
import type {
  Agent,
  CreateGithubRepositoryDto,
  CreateTaskDto,
  ExecuteTaskDto,
  GithubIssue,
  GithubProviderMode,
  GithubPullRequest,
  ImportGithubIssueDto,
  ImportGithubIssueResponse,
  PaginatedGithubIssues,
  PaginatedGithubPullRequests,
  Task,
  TaskAttempt,
  TaskPromptPreviewResponse,
  WorkspaceRepository
} from '@creature/shared';
import { getSpeciesMeta } from '../../domain/creatures.js';
import { GameModal } from '../primitives/GameModal.js';
import {
  handleFormBlurCapture,
  handleFormInput,
  syncFormRequiredFieldsOnSubmit
} from '../primitives/formValidation.js';

export interface TaskBoardViewProps {
  tasks: readonly Task[];
  agents: readonly Agent[];
  repositories?: readonly WorkspaceRepository[];
  onCreateTask: (input: CreateTaskDto) => Promise<Task>;
  onAssignTask: (taskId: string, agentId: string | null) => Promise<Task>;
  onPreviewPrompt: (taskId: string) => Promise<TaskPromptPreviewResponse>;
  onConfirmPrompt: (taskId: string, promptSnapshot?: string) => Promise<Task>;
  onExecuteTask: (taskId: string, options?: ExecuteTaskDto) => Promise<Task>;
  onCancelTask: (taskId: string) => Promise<Task>;
  onDeleteTask?: (taskId: string) => Promise<void>;
  onRetryTask: (taskId: string) => Promise<Task>;
  onListAttempts: (taskId: string) => Promise<TaskAttempt[]>;
  onOpenTerminal: (agent: Agent) => void;
  onListRepositories?: () => Promise<WorkspaceRepository[]>;
  onConnectRepository?: (input: CreateGithubRepositoryDto) => Promise<WorkspaceRepository>;
  onDeleteRepository?: (id: string) => Promise<void>;
  onListIssues?: (
    repositoryId: string,
    options?: { page?: number; perPage?: number; refresh?: boolean }
  ) => Promise<PaginatedGithubIssues>;
  onListPullRequests?: (
    repositoryId: string,
    options?: { page?: number; perPage?: number; refresh?: boolean }
  ) => Promise<PaginatedGithubPullRequests>;
  onImportIssue?: (
    repositoryId: string,
    issueNumber: number,
    options?: ImportGithubIssueDto
  ) => Promise<ImportGithubIssueResponse>;
}

export function TaskBoardView({
  tasks,
  agents,
  repositories = [],
  onCreateTask,
  onAssignTask,
  onPreviewPrompt,
  onConfirmPrompt,
  onExecuteTask,
  onCancelTask,
  onDeleteTask,
  onRetryTask,
  onListAttempts,
  onOpenTerminal,
  onListRepositories,
  onConnectRepository,
  onDeleteRepository,
  onListIssues,
  onListPullRequests,
  onImportIssue
}: TaskBoardViewProps): React.ReactElement {
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assignedAgentId, setAssignedAgentId] = useState<string>('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const createLockRef = useRef(false);

  // Prompt preview & explicit confirmation modal state
  const [previewTask, setPreviewTask] = useState<Task | null>(null);
  const [previewText, setPreviewText] = useState<string>('');
  const [isConfirmedCheck, setIsConfirmedCheck] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [isConfirming, setIsConfirming] = useState(false);
  const [isExecuting, setIsExecuting] = useState(false);
  const actionLockRef = useRef<Set<string>>(new Set());

  // Attempt history modal state
  const [attemptsTask, setAttemptsTask] = useState<Task | null>(null);
  const [attemptsList, setAttemptsList] = useState<TaskAttempt[]>([]);
  const [busyTaskIds, setBusyTaskIds] = useState<Record<string, boolean>>({});
  const [boardError, setBoardError] = useState<string | null>(null);

  // Optional GitHub Integration modal state (P15)
  const [isGithubModalOpen, setIsGithubModalOpen] = useState(false);
  const [repoInput, setRepoInput] = useState('');
  const [providerMode, setProviderMode] = useState<GithubProviderMode>('mock');
  const [selectedRepoId, setSelectedRepoId] = useState<string>('');
  const [githubTab, setGithubTab] = useState<'issues' | 'pulls'>('issues');
  const [githubError, setGithubError] = useState<string | null>(null);
  const [isConnectingRepo, setIsConnectingRepo] = useState(false);

  // Independent Issues view state (P15.2)
  const [issuesPageData, setIssuesPageData] = useState<PaginatedGithubIssues | null>(null);
  const [issuesPage, setIssuesPage] = useState(1);
  const [isLoadingIssues, setIsLoadingIssues] = useState(false);

  // Independent Pull Requests view state (P15.3)
  const [pullsPageData, setPullsPageData] = useState<PaginatedGithubPullRequests | null>(null);
  const [pullsPage, setPullsPage] = useState(1);
  const [isLoadingPulls, setIsLoadingPulls] = useState(false);

  // Issue Import & Review state (P15.4)
  const [selectedIssueForImport, setSelectedIssueForImport] = useState<GithubIssue | null>(null);
  const [importAgentId, setImportAgentId] = useState<string>('');
  const [isImportingIssue, setIsImportingIssue] = useState(false);

  const activeAgents = agents.filter((a) => !a.archivedAt);
  const selectedCreateAgent = activeAgents.find((a) => a.id === assignedAgentId);
  const selectedImportAgent = activeAgents.find((a) => a.id === importAgentId);
  const selectedRepo = repositories.find((r) => r.id === selectedRepoId) ?? null;

  useEffect(() => {
    if (!selectedRepoId && repositories.length > 0) {
      setSelectedRepoId(repositories[0].id);
    } else if (selectedRepoId && !repositories.some((r) => r.id === selectedRepoId)) {
      setSelectedRepoId(repositories[0]?.id ?? '');
    }
  }, [repositories, selectedRepoId]);

  const loadIssuesForRepo = async (repoId: string, pageNum: number, refresh = false) => {
    if (!onListIssues || !repoId) return;
    setIsLoadingIssues(true);
    setGithubError(null);
    try {
      const res = await onListIssues(repoId, { page: pageNum, perPage: 5, refresh });
      setIssuesPageData(res);
      setIssuesPage(res.page);
    } catch (err: unknown) {
      setGithubError(err instanceof Error ? err.message : 'Failed to fetch GitHub issues');
    } finally {
      setIsLoadingIssues(false);
    }
  };

  const loadPullsForRepo = async (repoId: string, pageNum: number, refresh = false) => {
    if (!onListPullRequests || !repoId) return;
    setIsLoadingPulls(true);
    setGithubError(null);
    try {
      const res = await onListPullRequests(repoId, { page: pageNum, perPage: 5, refresh });
      setPullsPageData(res);
      setPullsPage(res.page);
    } catch (err: unknown) {
      setGithubError(err instanceof Error ? err.message : 'Failed to fetch GitHub pull requests');
    } finally {
      setIsLoadingPulls(false);
    }
  };

  useEffect(() => {
    if (!isGithubModalOpen || !selectedRepoId) return;
    if (githubTab === 'issues') {
      void loadIssuesForRepo(selectedRepoId, 1, false);
    } else {
      void loadPullsForRepo(selectedRepoId, 1, false);
    }
  }, [isGithubModalOpen, selectedRepoId, githubTab]);

  const setTaskBusy = (taskId: string, busy: boolean) => {
    setBusyTaskIds((prev) => ({ ...prev, [taskId]: busy }));
  };

  const openCreateModal = () => {
    setTitle('');
    setDescription('');
    setAssignedAgentId(activeAgents[0]?.id ?? '');
    setCreateError(null);
    setIsCreateModalOpen(true);
  };

  const openGithubModal = () => {
    setGithubError(null);
    setSelectedIssueForImport(null);
    setImportAgentId(activeAgents[0]?.id ?? '');
    if (!selectedRepoId && repositories.length > 0) {
      setSelectedRepoId(repositories[0].id);
    }
    setIsGithubModalOpen(true);
    if (onListRepositories) {
      void onListRepositories();
    }
  };

  const handleConnectRepoSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!onConnectRepository || isConnectingRepo) return;
    const trimmed = repoInput.trim();
    if (!trimmed) {
      setGithubError('Please enter a repository owner/name or GitHub URL.');
      return;
    }

    setIsConnectingRepo(true);
    setGithubError(null);
    try {
      const connected = await onConnectRepository({
        repoInput: trimmed,
        providerMode
      });
      setRepoInput('');
      setSelectedRepoId(connected.id);
      setSelectedIssueForImport(null);
      if (githubTab === 'issues') {
        await loadIssuesForRepo(connected.id, 1, false);
      } else {
        await loadPullsForRepo(connected.id, 1, false);
      }
    } catch (err: unknown) {
      setGithubError(err instanceof Error ? err.message : 'Failed to connect repository');
    } finally {
      setIsConnectingRepo(false);
    }
  };

  const handleDeleteSelectedRepo = async () => {
    if (!onDeleteRepository || !selectedRepoId) return;
    setGithubError(null);
    try {
      const idToRemove = selectedRepoId;
      await onDeleteRepository(idToRemove);
      setIssuesPageData(null);
      setPullsPageData(null);
      setSelectedIssueForImport(null);
    } catch (err: unknown) {
      setGithubError(err instanceof Error ? err.message : 'Failed to remove repository');
    }
  };

  const handleImportIssueConfirm = async () => {
    if (!onImportIssue || !selectedRepoId || !selectedIssueForImport || isImportingIssue) {
      return;
    }
    setIsImportingIssue(true);
    setGithubError(null);
    try {
      const imported = await onImportIssue(selectedRepoId, selectedIssueForImport.number, {
        assignedAgentId: importAgentId ? importAgentId : null
      });
      // Close GitHub modal and open the Prompt Preview & Confirmation Safety Gate modal
      setSelectedIssueForImport(null);
      setIsGithubModalOpen(false);
      setPreviewTask(imported.task);
      setPreviewText(imported.promptPreview.prompt);
      setIsConfirmedCheck(false);
      setPreviewError(null);
    } catch (err: unknown) {
      setGithubError(err instanceof Error ? err.message : 'Failed to import issue as task');
    } finally {
      setIsImportingIssue(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (createLockRef.current || isCreating) return;
    if (!syncFormRequiredFieldsOnSubmit(e.currentTarget)) return;

    createLockRef.current = true;
    setIsCreating(true);
    setCreateError(null);
    try {
      await onCreateTask({
        title: title.trim(),
        description: description.trim(),
        assignedAgentId: assignedAgentId ? assignedAgentId : null
      });
      setIsCreateModalOpen(false);
    } catch (err: unknown) {
      setCreateError(err instanceof Error ? err.message : 'Failed to create task');
    } finally {
      createLockRef.current = false;
      setIsCreating(false);
    }
  };

  const handleAssignChange = async (taskId: string, nextAgentId: string) => {
    if (actionLockRef.current.has(`assign:${taskId}`)) return;
    actionLockRef.current.add(`assign:${taskId}`);
    setTaskBusy(taskId, true);
    setBoardError(null);
    try {
      await onAssignTask(taskId, nextAgentId ? nextAgentId : null);
    } catch (err: unknown) {
      setBoardError(err instanceof Error ? err.message : 'Failed to assign agent');
    } finally {
      actionLockRef.current.delete(`assign:${taskId}`);
      setTaskBusy(taskId, false);
    }
  };

  const handleOpenPreview = async (task: Task) => {
    if (actionLockRef.current.has(`preview:${task.id}`)) return;
    actionLockRef.current.add(`preview:${task.id}`);
    setTaskBusy(task.id, true);
    setPreviewError(null);
    setBoardError(null);
    try {
      const res = await onPreviewPrompt(task.id);
      setPreviewTask(task);
      setPreviewText(res.prompt);
      setIsConfirmedCheck(Boolean(task.previewConfirmedAt));
    } catch (err: unknown) {
      setBoardError(err instanceof Error ? err.message : 'Failed to generate prompt preview');
    } finally {
      actionLockRef.current.delete(`preview:${task.id}`);
      setTaskBusy(task.id, false);
    }
  };

  const handleConfirmPrompt = async () => {
    if (!previewTask || isConfirming || actionLockRef.current.has(`confirm:${previewTask.id}`)) {
      return;
    }
    actionLockRef.current.add(`confirm:${previewTask.id}`);
    setIsConfirming(true);
    setPreviewError(null);
    try {
      const updated = await onConfirmPrompt(previewTask.id, previewText);
      setPreviewTask(updated);
      setIsConfirmedCheck(true);
    } catch (err: unknown) {
      setPreviewError(err instanceof Error ? err.message : 'Failed to confirm prompt');
    } finally {
      actionLockRef.current.delete(`confirm:${previewTask.id}`);
      setIsConfirming(false);
    }
  };

  const handleExecuteFromModal = async () => {
    if (!previewTask || isExecuting || actionLockRef.current.has(`exec:${previewTask.id}`)) {
      return;
    }
    actionLockRef.current.add(`exec:${previewTask.id}`);
    setIsExecuting(true);
    setPreviewError(null);
    try {
      let current = previewTask;
      if (!current.previewConfirmedAt) {
        current = await onConfirmPrompt(current.id, previewText);
      }
      await onExecuteTask(current.id);
      setPreviewTask(null);
    } catch (err: unknown) {
      setPreviewError(err instanceof Error ? err.message : 'Failed to execute task');
    } finally {
      if (previewTask) {
        actionLockRef.current.delete(`exec:${previewTask.id}`);
      }
      setIsExecuting(false);
    }
  };

  const handleExecuteCard = async (task: Task) => {
    if (actionLockRef.current.has(`exec:${task.id}`)) return;
    actionLockRef.current.add(`exec:${task.id}`);
    setTaskBusy(task.id, true);
    setBoardError(null);
    try {
      await onExecuteTask(task.id);
    } catch (err: unknown) {
      setBoardError(err instanceof Error ? err.message : 'Failed to execute task');
    } finally {
      actionLockRef.current.delete(`exec:${task.id}`);
      setTaskBusy(task.id, false);
    }
  };

  const handleCancelCard = async (taskId: string) => {
    if (actionLockRef.current.has(`cancel:${taskId}`)) return;
    actionLockRef.current.add(`cancel:${taskId}`);
    setTaskBusy(taskId, true);
    setBoardError(null);
    try {
      await onCancelTask(taskId);
    } catch (err: unknown) {
      setBoardError(err instanceof Error ? err.message : 'Failed to cancel task');
    } finally {
      actionLockRef.current.delete(`cancel:${taskId}`);
      setTaskBusy(taskId, false);
    }
  };

  const handleDeleteCard = async (taskId: string) => {
    if (!onDeleteTask) {
      await handleCancelCard(taskId);
      return;
    }
    if (actionLockRef.current.has(`delete:${taskId}`)) return;
    actionLockRef.current.add(`delete:${taskId}`);
    setTaskBusy(taskId, true);
    setBoardError(null);
    try {
      await onDeleteTask(taskId);
    } catch (err: unknown) {
      setBoardError(err instanceof Error ? err.message : 'Failed to delete task');
    } finally {
      actionLockRef.current.delete(`delete:${taskId}`);
      setTaskBusy(taskId, false);
    }
  };

  const handleRetryCard = async (taskId: string) => {
    if (actionLockRef.current.has(`retry:${taskId}`)) return;
    actionLockRef.current.add(`retry:${taskId}`);
    setTaskBusy(taskId, true);
    setBoardError(null);
    try {
      await onRetryTask(taskId);
    } catch (err: unknown) {
      setBoardError(err instanceof Error ? err.message : 'Failed to retry task');
    } finally {
      actionLockRef.current.delete(`retry:${taskId}`);
      setTaskBusy(taskId, false);
    }
  };

  const handleInspectAttempts = async (task: Task) => {
    setTaskBusy(task.id, true);
    setBoardError(null);
    try {
      const list = await onListAttempts(task.id);
      setAttemptsList(list);
      setAttemptsTask(task);
    } catch (err: unknown) {
      setBoardError(err instanceof Error ? err.message : 'Failed to load attempts');
    } finally {
      setTaskBusy(task.id, false);
    }
  };

  const columns: {
    key: 'pending' | 'running' | 'completed' | 'failed';
    title: string;
    icon: string;
    items: Task[];
  }[] = [
    {
      key: 'pending',
      title: 'Pending Queue',
      icon: '⏳',
      items: tasks.filter((t) => t.status === 'pending')
    },
    {
      key: 'running',
      title: 'Running',
      icon: '⚡',
      items: tasks.filter((t) => t.status === 'in_progress')
    },
    {
      key: 'completed',
      title: 'Completed',
      icon: '✨',
      items: tasks.filter((t) => t.status === 'completed')
    },
    {
      key: 'failed',
      title: 'Failed / Cancelled',
      icon: '⚠️',
      items: tasks.filter((t) => t.status === 'failed' || t.status === 'cancelled')
    }
  ];

  const renderTaskCard = (task: Task) => {
    const assignedAgent = agents.find((a) => a.id === task.assignedAgentId);
    const species = assignedAgent ? getSpeciesMeta(assignedAgent.speciesId) : null;
    const isBusy = Boolean(busyTaskIds[task.id]);
    const isPromptConfirmed = Boolean(task.previewConfirmedAt);

    return (
      <article
        key={task.id}
        className={`game-card task-card task-card-${task.status}`}
        data-testid={`task-card-${task.id}`}
      >
        <header className="task-card-header">
          <h4 className="task-card-title" data-testid={`task-title-${task.id}`}>
            {task.title}
          </h4>
          <span
            className={`game-pill task-status-pill-${task.status}`}
            data-testid={`task-status-${task.id}`}
          >
            {task.status === 'in_progress' ? 'running' : task.status}
          </span>
        </header>

        {/* Retained GitHub Issue metadata if imported from an issue (P15.4) */}
        {(task.issueUrl || task.externalIssueId || task.issueNumber) && (
          <div className="task-github-meta" data-testid={`task-issue-badge-${task.id}`}>
            <span className="game-pill game-pill-outline">
              🐙 Issue {task.issueNumber ? `#${task.issueNumber}` : task.externalIssueId}
              {task.externalIssueId ? ` (ID: ${task.externalIssueId})` : ''}
            </span>
            {task.issueUrl && (
              <a
                href={task.issueUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="task-issue-link"
                data-testid={`task-issue-link-${task.id}`}
              >
                {task.issueUrl}
              </a>
            )}
          </div>
        )}

        {task.description && <p className="task-card-desc">{task.description}</p>}

        {/* Agent & Workspace Info */}
        <div className="task-agent-box">
          {task.status === 'pending' ? (
            <div className="task-assign-row">
              <label htmlFor={`assign-${task.id}`} className="sr-only">
                Assign Creature Agent
              </label>
              <select
                id={`assign-${task.id}`}
                className="game-select game-select-sm"
                value={task.assignedAgentId ?? ''}
                onChange={(e) => void handleAssignChange(task.id, e.target.value)}
                disabled={isBusy}
                data-testid={`task-assign-select-${task.id}`}
              >
                <option value="">-- Assign Creature Agent --</option>
                {activeAgents.map((agent) => {
                  const sp = getSpeciesMeta(agent.speciesId);
                  return (
                    <option key={agent.id} value={agent.id}>
                      {sp.emoji} {agent.name} ({agent.workspace})
                    </option>
                  );
                })}
              </select>
            </div>
          ) : (
            <div className="task-assigned-readonly">
              {assignedAgent && species ? (
                <span>
                  {species.emoji} <strong>{assignedAgent.name}</strong> • 📁{' '}
                  <code>{assignedAgent.workspace}</code>
                </span>
              ) : (
                <span className="muted-text">Unassigned</span>
              )}
            </div>
          )}

          {assignedAgent && task.status === 'pending' && (
            <div className="task-workspace-hint">
              <span>📁 Workspace:</span> <code>{assignedAgent.workspace}</code>
              {isPromptConfirmed && (
                <span
                  className="game-pill game-pill-success"
                  data-testid={`task-confirmed-badge-${task.id}`}
                >
                  ✓ Prompt Confirmed
                </span>
              )}
            </div>
          )}
        </div>

        {/* Actions */}
        <footer className="task-card-actions">
          {task.status === 'pending' && (
            <>
              <button
                type="button"
                className="game-btn game-btn-xs game-btn-secondary"
                disabled={!task.assignedAgentId || isBusy}
                onClick={() => void handleOpenPreview(task)}
                title={
                  task.assignedAgentId
                    ? 'Preview and confirm task prompt before execution'
                    : 'Assign an agent first to preview prompt'
                }
                data-testid={`task-preview-btn-${task.id}`}
              >
                🔍 {isPromptConfirmed ? 'Review Prompt' : 'Preview & Confirm'}
              </button>

              <button
                type="button"
                className="game-btn game-btn-xs game-btn-success"
                disabled={!task.assignedAgentId || !isPromptConfirmed || isBusy}
                onClick={() => void handleExecuteCard(task)}
                title={
                  !task.assignedAgentId
                    ? 'Assign an agent first'
                    : !isPromptConfirmed
                      ? 'Confirm prompt preview before executing'
                      : 'Execute task on assigned agent'
                }
                data-testid={`task-execute-btn-${task.id}`}
              >
                🚀 Execute
              </button>

              <button
                type="button"
                className="game-btn game-btn-xs game-btn-danger"
                disabled={isBusy}
                onClick={() => void handleDeleteCard(task.id)}
                data-testid={`task-delete-btn-${task.id}`}
              >
                🗑️ Delete
              </button>
            </>
          )}

          {task.status === 'in_progress' && (
            <>
              {assignedAgent && (
                <button
                  type="button"
                  className="game-btn game-btn-xs game-btn-primary"
                  onClick={() => onOpenTerminal(assignedAgent)}
                  data-testid={`task-terminal-btn-${task.id}`}
                >
                  💻 Watch Terminal
                </button>
              )}
              <button
                type="button"
                className="game-btn game-btn-xs game-btn-danger"
                disabled={isBusy}
                onClick={() => void handleCancelCard(task.id)}
                data-testid={`task-cancel-btn-${task.id}`}
              >
                ⏹ Cancel
              </button>
            </>
          )}

          {(task.status === 'failed' || task.status === 'cancelled') && (
            <button
              type="button"
              className="game-btn game-btn-xs game-btn-primary"
              disabled={isBusy}
              onClick={() => void handleRetryCard(task.id)}
              data-testid={`task-retry-btn-${task.id}`}
            >
              🔄 Retry
            </button>
          )}

          <button
            type="button"
            className="game-btn game-btn-xs game-btn-ghost"
            disabled={isBusy}
            onClick={() => void handleInspectAttempts(task)}
            data-testid={`task-attempts-btn-${task.id}`}
          >
            📜 Attempts
          </button>

          {task.status !== 'pending' && onDeleteTask && (
            <button
              type="button"
              className="game-btn game-btn-xs game-btn-danger"
              disabled={isBusy}
              onClick={() => void handleDeleteCard(task.id)}
              data-testid={`task-delete-btn-${task.id}`}
            >
              🗑️ Delete
            </button>
          )}
        </footer>
      </article>
    );
  };

  const renderIssueItem = (issue: GithubIssue) => (
    <article
      key={issue.id}
      className="game-card github-item-card"
      data-testid={`github-issue-card-${issue.number}`}
    >
      <header className="github-item-header">
        <div>
          <span className="game-pill game-pill-outline">#{issue.number}</span>{' '}
          <strong data-testid={`github-issue-title-${issue.number}`}>{issue.title}</strong>
        </div>
        <span className="game-pill game-pill-success">{issue.state}</span>
      </header>
      <div className="github-item-meta">
        <span>👤 @{issue.author}</span> • <span>ID: {issue.id}</span> •{' '}
        <a href={issue.url} target="_blank" rel="noopener noreferrer">
          {issue.url}
        </a>
      </div>
      {issue.labels.length > 0 && (
        <div className="github-item-labels">
          {issue.labels.map((lbl) => (
            <span key={lbl} className="game-pill game-pill-outline">
              🏷️ {lbl}
            </span>
          ))}
        </div>
      )}
      {issue.body && (
        <pre className="github-item-body" data-testid={`github-issue-body-${issue.number}`}>
          {issue.body}
        </pre>
      )}
      <footer className="github-item-actions">
        <button
          type="button"
          className="game-btn game-btn-xs game-btn-primary"
          onClick={() => {
            setSelectedIssueForImport(issue);
            setImportAgentId(activeAgents[0]?.id ?? '');
          }}
          data-testid={`github-select-issue-btn-${issue.number}`}
        >
          📥 Review & Import as Task
        </button>
      </footer>
    </article>
  );

  const renderPullRequestItem = (pr: GithubPullRequest) => (
    <article
      key={pr.id}
      className="game-card github-item-card"
      data-testid={`github-pr-card-${pr.number}`}
    >
      <header className="github-item-header">
        <div>
          <span className="game-pill game-pill-outline">PR #{pr.number}</span>{' '}
          <strong data-testid={`github-pr-title-${pr.number}`}>{pr.title}</strong>
        </div>
        <div>
          {pr.draft && <span className="game-pill game-pill-outline">Draft</span>}{' '}
          <span className="game-pill game-pill-accent">{pr.state}</span>
        </div>
      </header>
      <div className="github-item-meta">
        <span>👤 @{pr.author}</span> •{' '}
        <code data-testid={`github-pr-branches-${pr.number}`}>
          {pr.headRef} → {pr.baseRef}
        </code>{' '}
        •{' '}
        <a href={pr.url} target="_blank" rel="noopener noreferrer">
          {pr.url}
        </a>
      </div>
      {pr.labels.length > 0 && (
        <div className="github-item-labels">
          {pr.labels.map((lbl) => (
            <span key={lbl} className="game-pill game-pill-outline">
              🏷️ {lbl}
            </span>
          ))}
        </div>
      )}
      {pr.body && <pre className="github-item-body">{pr.body}</pre>}
    </article>
  );

  return (
    <section className="dashboard-view" data-testid="task-board-view">
      <header className="view-header">
        <div>
          <span className="game-pill game-pill-accent">QUEST & TASK BOARD</span>
          <h2 className="view-title">Manual Task Board & Execution</h2>
          <p className="view-subtitle">
            Create tasks, assign creatures, inspect generated prompts, and coordinate real executions.
          </p>
        </div>

        <div className="view-header-actions">
          {onConnectRepository && (
            <button
              type="button"
              className="game-btn game-btn-secondary"
              onClick={openGithubModal}
              data-testid="open-github-modal-btn"
            >
              🐙 GitHub Issues & PRs (Optional)
            </button>
          )}
          <button
            type="button"
            className="game-btn game-btn-primary"
            onClick={openCreateModal}
            data-testid="open-create-task-modal-btn"
          >
            + New Task
          </button>
        </div>
      </header>

      {boardError && (
        <div className="form-alert-error" role="alert" data-testid="task-board-error">
          <span aria-hidden="true">⚠️</span> {boardError}
        </div>
      )}

      <div className="task-board-columns" data-testid="task-board-columns">
        {columns.map((col) => (
          <section
            key={col.key}
            className={`task-column task-column-${col.key}`}
            data-testid={`task-column-${col.key}`}
          >
            <header className="task-column-header">
              <span>
                {col.icon} <strong>{col.title}</strong>
              </span>
              <span className="game-pill game-pill-counter">{col.items.length}</span>
            </header>

            <div className="task-column-body">
              {col.items.length === 0 ? (
                <div className="task-column-empty">No {col.key} tasks</div>
              ) : (
                col.items.map(renderTaskCard)
              )}
            </div>
          </section>
        ))}
      </div>

      {/* Create Task Modal */}
      <GameModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Create New Task"
        subtitle="Define objective and optionally assign a creature agent."
        badgeText="NEW QUEST"
        testId="create-task-modal"
      >
        <form
          onSubmit={(e) => void handleCreateSubmit(e)}
          onBlurCapture={handleFormBlurCapture}
          onInput={handleFormInput}
          noValidate
          className="game-form"
          data-testid="create-task-form"
        >
          {createError && (
            <div className="form-alert-error" role="alert" data-testid="create-task-error">
              <span aria-hidden="true">❌</span> {createError}
            </div>
          )}

          <div className="form-field">
            <label htmlFor="task-title-input">Task Title *</label>
            <input
              id="task-title-input"
              type="text"
              className="game-input"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Implement pagination on /api/tasks"
              aria-errormessage="task-title-error"
              data-testid="task-title-input"
            />
            <div id="task-title-error" className="field-error-msg">
              <span aria-hidden="true">❌</span> Task title is required.
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="task-desc-input">Objective & Acceptance Notes</label>
            <textarea
              id="task-desc-input"
              className="game-textarea"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe constraints, files to inspect, and verification checks..."
              data-testid="task-desc-input"
            />
          </div>

          <div className="form-field">
            <label htmlFor="task-agent-select">Assign Creature Agent & Workspace</label>
            <select
              id="task-agent-select"
              className="game-select"
              value={assignedAgentId}
              onChange={(e) => setAssignedAgentId(e.target.value)}
              data-testid="task-agent-select"
            >
              <option value="">Leave Unassigned (Assign later)</option>
              {activeAgents.map((agent) => {
                const sp = getSpeciesMeta(agent.speciesId);
                return (
                  <option key={agent.id} value={agent.id}>
                    {sp.emoji} {agent.name} — {agent.role} (📁 {agent.workspace})
                  </option>
                );
              })}
            </select>
            {selectedCreateAgent && (
              <small className="field-hint">
                Target Workspace: <code>{selectedCreateAgent.workspace}</code> • Profile:{' '}
                <code>{selectedCreateAgent.profileId}</code>
              </small>
            )}
          </div>

          <div className="form-actions">
            <button
              type="button"
              className="game-btn game-btn-secondary"
              onClick={() => setIsCreateModalOpen(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="game-btn game-btn-primary"
              disabled={isCreating}
              data-testid="submit-create-task-btn"
            >
              {isCreating ? 'Creating Task...' : 'Create Task'}
            </button>
          </div>
        </form>
      </GameModal>

      {/* Optional GitHub Integration Modal (P15) */}
      <GameModal
        isOpen={isGithubModalOpen}
        onClose={() => {
          setIsGithubModalOpen(false);
          setSelectedIssueForImport(null);
        }}
        title="Optional GitHub Integration — Issues & Pull Requests"
        subtitle="Connect a repository via owner/name or GitHub URL, inspect normalized Issues or PRs, and import issues as reviewed tasks."
        badgeText="OPTIONAL GITHUB"
        size="lg"
        testId="github-integration-modal"
      >
        <div className="github-modal-container" data-testid="github-modal-container">
          {githubError && (
            <div className="form-alert-error" role="alert" data-testid="github-error-banner">
              <span aria-hidden="true">❌</span> {githubError}
            </div>
          )}

          {/* P15.1 Repository Configuration */}
          <form
            onSubmit={(e) => void handleConnectRepoSubmit(e)}
            className="game-form github-connect-form"
            data-testid="github-connect-form"
          >
            <div className="form-row-2">
              <div className="form-field">
                <label htmlFor="github-repo-input">
                  Repository (<code>owner/name</code> or GitHub URL)
                </label>
                <input
                  id="github-repo-input"
                  type="text"
                  className="game-input"
                  value={repoInput}
                  onChange={(e) => setRepoInput(e.target.value)}
                  placeholder="e.g. octocat/hello-world or https://github.com/octocat/hello-world"
                  data-testid="github-repo-input"
                />
              </div>

              <div className="form-field">
                <label htmlFor="github-provider-mode-select">Provider Mode</label>
                <select
                  id="github-provider-mode-select"
                  className="game-select"
                  value={providerMode}
                  onChange={(e) => setProviderMode(e.target.value as GithubProviderMode)}
                  data-testid="github-provider-mode-select"
                >
                  <option value="mock">Mock Fixtures (Offline Safe)</option>
                  <option value="github">Live GitHub REST API (Server Token)</option>
                </select>
              </div>
            </div>

            <div className="form-actions">
              <button
                type="submit"
                className="game-btn game-btn-primary game-btn-sm"
                disabled={isConnectingRepo}
                data-testid="github-connect-btn"
              >
                {isConnectingRepo ? 'Verifying Repository...' : '🔗 Verify & Connect Repository'}
              </button>
            </div>
          </form>

          {repositories.length > 0 && (
            <div className="github-repo-selector-bar" data-testid="github-repo-selector-bar">
              <div className="form-field">
                <label htmlFor="github-repo-select">Connected Repositories</label>
                <div className="workspace-root-add-row">
                  <select
                    id="github-repo-select"
                    className="game-select"
                    value={selectedRepoId}
                    onChange={(e) => {
                      setSelectedRepoId(e.target.value);
                      setSelectedIssueForImport(null);
                    }}
                    data-testid="github-repo-select"
                  >
                    {repositories.map((repo) => (
                      <option key={repo.id} value={repo.id}>
                        {repo.fullName ?? repo.name} ({repo.providerMode ?? 'mock'}) — 📁{' '}
                        {repo.path}
                      </option>
                    ))}
                  </select>
                  {onDeleteRepository && selectedRepo && (
                    <button
                      type="button"
                      className="game-btn game-btn-xs game-btn-ghost"
                      onClick={() => void handleDeleteSelectedRepo()}
                      data-testid="github-delete-repo-btn"
                    >
                      Remove
                    </button>
                  )}
                </div>
                {selectedRepo && (
                  <small className="field-hint" data-testid="github-selected-repo-meta">
                    Verified: <code>{selectedRepo.fullName ?? selectedRepo.name}</code> • Branch:{' '}
                    <code>{selectedRepo.defaultBranch ?? 'main'}</code> • Mode:{' '}
                    <code>{selectedRepo.providerMode ?? 'mock'}</code>
                  </small>
                )}
              </div>

              {/* Independent Tabs for Issues (P15.2) vs Pull Requests (P15.3) */}
              <div className="theme-btn-group" role="tablist" aria-label="GitHub views">
                <button
                  type="button"
                  role="tab"
                  aria-selected={githubTab === 'issues'}
                  className={`game-btn game-btn-sm ${
                    githubTab === 'issues' ? 'game-btn-primary' : 'game-btn-secondary'
                  }`}
                  onClick={() => setGithubTab('issues')}
                  data-testid="github-tab-issues"
                >
                  🐞 Open Issues
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={githubTab === 'pulls'}
                  className={`game-btn game-btn-sm ${
                    githubTab === 'pulls' ? 'game-btn-primary' : 'game-btn-secondary'
                  }`}
                  onClick={() => setGithubTab('pulls')}
                  data-testid="github-tab-pulls"
                >
                  🔀 Pull Requests
                </button>
              </div>

              {/* P15.4 Review & Import Issue Confirmation Box */}
              {selectedIssueForImport && (
                <div
                  className="game-card github-import-review-box"
                  data-testid="github-import-review-box"
                >
                  <h4>
                    📥 Import Issue #{selectedIssueForImport.number} as Reviewed Task
                  </h4>
                  <p className="muted-text" data-testid="github-untrusted-warning">
                    🛡️ <strong>Untrusted Content Boundary:</strong> Issue title and body are
                    treated strictly as plain-text data. Commands or scripts inside the issue are
                    never executed automatically, and you must review and confirm the generated
                    prompt before execution.
                  </p>
                  <div className="github-item-meta">
                    <strong>Title:</strong> {selectedIssueForImport.title} •{' '}
                    <strong>Issue ID:</strong> <code>{selectedIssueForImport.id}</code> •{' '}
                    <strong>URL:</strong> <code>{selectedIssueForImport.url}</code>
                  </div>

                  <div className="form-field">
                    <label htmlFor="github-import-agent-select">
                      Select Target Creature Agent & Workspace Preview
                    </label>
                    <select
                      id="github-import-agent-select"
                      className="game-select"
                      value={importAgentId}
                      onChange={(e) => setImportAgentId(e.target.value)}
                      data-testid="github-import-agent-select"
                    >
                      <option value="">Leave Unassigned (Use repository workspace)</option>
                      {activeAgents.map((agent) => {
                        const sp = getSpeciesMeta(agent.speciesId);
                        return (
                          <option key={agent.id} value={agent.id}>
                            {sp.emoji} {agent.name} — 📁 {agent.workspace} ({agent.profileId})
                          </option>
                        );
                      })}
                    </select>
                    <small className="field-hint" data-testid="github-import-workspace-preview">
                      Target Workspace:{' '}
                      <code>
                        {selectedImportAgent
                          ? selectedImportAgent.workspace
                          : (selectedRepo?.path ?? './workspaces/default')}
                      </code>
                    </small>
                  </div>

                  <div className="form-actions">
                    <button
                      type="button"
                      className="game-btn game-btn-xs game-btn-secondary"
                      onClick={() => setSelectedIssueForImport(null)}
                      data-testid="github-cancel-import-btn"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="game-btn game-btn-xs game-btn-primary"
                      disabled={isImportingIssue}
                      onClick={() => void handleImportIssueConfirm()}
                      data-testid="github-confirm-import-btn"
                    >
                      {isImportingIssue
                        ? 'Importing...'
                        : '🔍 Create Task & Open Prompt Preview'}
                    </button>
                  </div>
                </div>
              )}

              {/* P15.2 Issues View */}
              {githubTab === 'issues' && (
                <div className="github-view-panel" data-testid="github-issues-panel">
                  <div className="github-panel-toolbar">
                    <div>
                      <strong>Open Issues (PRs Excluded)</strong>{' '}
                      {issuesPageData && (
                        <span
                          className="game-pill game-pill-outline"
                          data-testid="github-issues-cache-badge"
                        >
                          {issuesPageData.cached ? '⚡ Cached' : '🌐 Fresh'} • Page{' '}
                          {issuesPageData.page}
                        </span>
                      )}
                    </div>
                    <div className="theme-btn-group">
                      <button
                        type="button"
                        className="game-btn game-btn-xs game-btn-secondary"
                        disabled={isLoadingIssues || issuesPage <= 1}
                        onClick={() => void loadIssuesForRepo(selectedRepoId, issuesPage - 1, false)}
                        data-testid="github-issues-prev-btn"
                      >
                        ◀ Prev
                      </button>
                      <button
                        type="button"
                        className="game-btn game-btn-xs game-btn-secondary"
                        disabled={isLoadingIssues || !issuesPageData?.hasNextPage}
                        onClick={() => void loadIssuesForRepo(selectedRepoId, issuesPage + 1, false)}
                        data-testid="github-issues-next-btn"
                      >
                        Next ▶
                      </button>
                      <button
                        type="button"
                        className="game-btn game-btn-xs game-btn-primary"
                        disabled={isLoadingIssues}
                        onClick={() => void loadIssuesForRepo(selectedRepoId, issuesPage, true)}
                        data-testid="github-refresh-issues-btn"
                      >
                        🔄 Refresh Issues
                      </button>
                    </div>
                  </div>

                  {isLoadingIssues ? (
                    <p className="muted-text">Loading open issues...</p>
                  ) : !issuesPageData || issuesPageData.items.length === 0 ? (
                    <p className="muted-text" data-testid="github-issues-empty">
                      No open issues found on this page.
                    </p>
                  ) : (
                    <div className="github-items-list" data-testid="github-issues-list">
                      {issuesPageData.items.map(renderIssueItem)}
                    </div>
                  )}
                </div>
              )}

              {/* P15.3 Independent Pull Requests View */}
              {githubTab === 'pulls' && (
                <div className="github-view-panel" data-testid="github-pulls-panel">
                  <div className="github-panel-toolbar">
                    <div>
                      <strong>Open Pull Requests</strong>{' '}
                      {pullsPageData && (
                        <span
                          className="game-pill game-pill-outline"
                          data-testid="github-pulls-cache-badge"
                        >
                          {pullsPageData.cached ? '⚡ Cached' : '🌐 Fresh'} • Page{' '}
                          {pullsPageData.page}
                        </span>
                      )}
                    </div>
                    <div className="theme-btn-group">
                      <button
                        type="button"
                        className="game-btn game-btn-xs game-btn-secondary"
                        disabled={isLoadingPulls || pullsPage <= 1}
                        onClick={() => void loadPullsForRepo(selectedRepoId, pullsPage - 1, false)}
                        data-testid="github-pulls-prev-btn"
                      >
                        ◀ Prev
                      </button>
                      <button
                        type="button"
                        className="game-btn game-btn-xs game-btn-secondary"
                        disabled={isLoadingPulls || !pullsPageData?.hasNextPage}
                        onClick={() => void loadPullsForRepo(selectedRepoId, pullsPage + 1, false)}
                        data-testid="github-pulls-next-btn"
                      >
                        Next ▶
                      </button>
                      <button
                        type="button"
                        className="game-btn game-btn-xs game-btn-primary"
                        disabled={isLoadingPulls}
                        onClick={() => void loadPullsForRepo(selectedRepoId, pullsPage, true)}
                        data-testid="github-refresh-pulls-btn"
                      >
                        🔄 Refresh PRs
                      </button>
                    </div>
                  </div>

                  {isLoadingPulls ? (
                    <p className="muted-text">Loading pull requests...</p>
                  ) : !pullsPageData || pullsPageData.items.length === 0 ? (
                    <p className="muted-text" data-testid="github-pulls-empty">
                      No open pull requests found on this page.
                    </p>
                  ) : (
                    <div className="github-items-list" data-testid="github-pulls-list">
                      {pullsPageData.items.map(renderPullRequestItem)}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </GameModal>

      {/* Prompt Preview & Confirmation Modal */}
      <GameModal
        isOpen={Boolean(previewTask)}
        onClose={() => setPreviewTask(null)}
        title={`Prompt Preview: ${previewTask?.title ?? ''}`}
        subtitle="Inspect and explicitly confirm the exact prompt before launching the agent process."
        badgeText="SAFETY GATE"
        size="lg"
        testId="prompt-preview-modal"
      >
        {previewTask && (
          <div className="prompt-preview-container">
            {previewError && (
              <div className="form-alert-error" role="alert" data-testid="prompt-preview-error">
                <span aria-hidden="true">❌</span> {previewError}
              </div>
            )}

            {(previewTask.issueUrl || previewTask.externalIssueId) && (
              <div
                className="task-github-meta"
                data-testid="prompt-preview-issue-meta"
              >
                <span className="game-pill game-pill-outline">
                  🐙 Imported from Issue #{previewTask.issueNumber ?? previewTask.externalIssueId}{' '}
                  (ID: {previewTask.externalIssueId})
                </span>{' '}
                {previewTask.issueUrl && <code>{previewTask.issueUrl}</code>}
              </div>
            )}

            <div className="form-field">
              <label htmlFor="prompt-snapshot-textarea">Generated Prompt Snapshot</label>
              <textarea
                id="prompt-snapshot-textarea"
                className="game-textarea mono-textarea"
                rows={10}
                value={previewText}
                onChange={(e) => setPreviewText(e.target.value)}
                data-testid="prompt-snapshot-textarea"
              />
            </div>

            <label className="game-checkbox-label" data-testid="prompt-confirm-checkbox-label">
              <input
                type="checkbox"
                checked={isConfirmedCheck}
                onChange={(e) => setIsConfirmedCheck(e.target.checked)}
                data-testid="prompt-confirm-checkbox"
              />
              <span>
                I have reviewed the generated prompt and verified the target workspace boundary.
              </span>
            </label>

            <div className="form-actions">
              <button
                type="button"
                className="game-btn game-btn-secondary"
                onClick={() => setPreviewTask(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="game-btn game-btn-primary"
                disabled={!isConfirmedCheck || isConfirming || isExecuting}
                onClick={() => void handleConfirmPrompt()}
                data-testid="confirm-prompt-btn"
              >
                {isConfirming
                  ? 'Confirming...'
                  : previewTask.previewConfirmedAt
                    ? '✓ Re-Confirm Snapshot'
                    : '✅ Confirm Prompt Snapshot'}
              </button>
              <button
                type="button"
                className="game-btn game-btn-success"
                disabled={!isConfirmedCheck || isExecuting || isConfirming}
                onClick={() => void handleExecuteFromModal()}
                data-testid="confirm-and-execute-btn"
              >
                {isExecuting ? 'Launching...' : '🚀 Confirm & Execute Now'}
              </button>
            </div>
          </div>
        )}
      </GameModal>

      {/* Attempt History Modal */}
      <GameModal
        isOpen={Boolean(attemptsTask)}
        onClose={() => setAttemptsTask(null)}
        title={`Execution Attempts: ${attemptsTask?.title ?? ''}`}
        subtitle="Authoritative attempt history recorded by the backend."
        badgeText="ATTEMPT LOG"
        testId="task-attempts-modal"
      >
        {attemptsList.length === 0 ? (
          <p className="muted-text" data-testid="attempts-empty">
            No execution attempts recorded for this task yet.
          </p>
        ) : (
          <ul className="attempts-list" data-testid="attempts-list">
            {attemptsList.map((attempt) => (
              <li key={attempt.id} className="attempt-item">
                <div>
                  <strong>{attempt.id}</strong> —{' '}
                  <span className="game-pill">{attempt.status}</span>
                </div>
                <div className="attempt-meta">
                  Started: {new Date(attempt.startedAt).toLocaleTimeString()}
                  {attempt.exitCode !== null &&
                    attempt.exitCode !== undefined &&
                    ` • Exit Code: ${attempt.exitCode}`}
                  {attempt.errorMessage && ` • Error: ${attempt.errorMessage}`}
                </div>
              </li>
            ))}
          </ul>
        )}
      </GameModal>
    </section>
  );
}
