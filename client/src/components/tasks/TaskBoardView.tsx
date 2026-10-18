import React, { useRef, useState } from 'react';
import type {
  Agent,
  CreateTaskDto,
  ExecuteTaskDto,
  Task,
  TaskAttempt,
  TaskPromptPreviewResponse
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
  onCreateTask: (input: CreateTaskDto) => Promise<Task>;
  onAssignTask: (taskId: string, agentId: string | null) => Promise<Task>;
  onPreviewPrompt: (taskId: string) => Promise<TaskPromptPreviewResponse>;
  onConfirmPrompt: (taskId: string, promptSnapshot?: string) => Promise<Task>;
  onExecuteTask: (taskId: string, options?: ExecuteTaskDto) => Promise<Task>;
  onCancelTask: (taskId: string) => Promise<Task>;
  onRetryTask: (taskId: string) => Promise<Task>;
  onListAttempts: (taskId: string) => Promise<TaskAttempt[]>;
  onOpenTerminal: (agent: Agent) => void;
}

export function TaskBoardView({
  tasks,
  agents,
  onCreateTask,
  onAssignTask,
  onPreviewPrompt,
  onConfirmPrompt,
  onExecuteTask,
  onCancelTask,
  onRetryTask,
  onListAttempts,
  onOpenTerminal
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

  const activeAgents = agents.filter((a) => !a.archivedAt);
  const selectedCreateAgent = activeAgents.find((a) => a.id === assignedAgentId);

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
                className="game-btn game-btn-xs game-btn-ghost"
                disabled={isBusy}
                onClick={() => void handleCancelCard(task.id)}
                data-testid={`task-cancel-btn-${task.id}`}
              >
                Cancel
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
        </footer>
      </article>
    );
  };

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

