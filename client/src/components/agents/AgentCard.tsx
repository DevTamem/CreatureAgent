import React, { useState } from 'react';
import type { Agent, Desk, Task } from '@creature/shared';
import {
  deriveVisualAgentStatus,
  getVisualStatusMeta,
  PROFILE_DISPLAY_INFO,
  resolveCreatureAppearance,
  sanitizeErrorMessage
} from '../../domain/creatures.js';
import type { StartAgentRequestDto } from '../../api/apiClient.js';
import { getCreatureVariantSpec } from '../../config/creatureVariants.js';

export interface AgentCardProps {
  agent: Agent;
  desks: readonly Desk[];
  tasks: readonly Task[];
  onStart: (agentId: string, options?: StartAgentRequestDto) => Promise<void>;
  onStop: (agentId: string) => Promise<void>;
  onEdit: (agent: Agent) => void;
  onFire: (agentId: string, options?: { confirmStop?: boolean }) => Promise<void>;
  onOpenTerminal: (agent: Agent) => void;
  onOpenWardrobe?: (agent: Agent) => void;
}

export function AgentCard({
  agent,
  desks,
  tasks,
  onStart,
  onStop,
  onEdit,
  onFire,
  onOpenTerminal,
  onOpenWardrobe
}: AgentCardProps): React.ReactElement {
  const [isBusy, setIsBusy] = useState(false);
  const [confirmingRealStart, setConfirmingRealStart] = useState(false);
  const [confirmingFireStop, setConfirmingFireStop] = useState(false);
  const [selectedMockScenario, setSelectedMockScenario] =
    useState<NonNullable<StartAgentRequestDto['mockScenario']>>('input_echo');

  const resolvedAppearance = resolveCreatureAppearance(agent.speciesId, agent.appearanceId);
  const species = resolvedAppearance.species;
  const appearance = resolvedAppearance.appearance;
  const visualStatus = deriveVisualAgentStatus(agent, tasks);
  const statusMeta = getVisualStatusMeta(visualStatus);

  const assignedDesk = desks.find((d) => d.id === agent.deskId);
  const associatedTask =
    tasks.find((t) => t.id === agent.currentTaskId) ??
    tasks.find((t) => t.assignedAgentId === agent.id && t.status === 'in_progress') ??
    tasks.find((t) => t.assignedAgentId === agent.id);

  const sanitizedError = sanitizeErrorMessage(agent.lastError);
  const isRunning = agent.processStatus === 'running' || agent.processStatus === 'starting';
  const hasActiveTask =
    Boolean(agent.currentTaskId) ||
    tasks.some((t) => t.assignedAgentId === agent.id && t.status === 'in_progress');
  const hasActiveWork = isRunning || hasActiveTask;
  const isArchived = Boolean(agent.archivedAt);
  const profileInfo = PROFILE_DISPLAY_INFO[agent.profileId] ?? PROFILE_DISPLAY_INFO.mock;

  const handleStart = async (confirmedReal = false) => {
    if (isBusy) return;
    if (agent.profileId !== 'mock' && !confirmedReal) {
      setConfirmingRealStart(true);
      return;
    }
    setIsBusy(true);
    try {
      const options: StartAgentRequestDto =
        agent.profileId === 'mock' ? { mockScenario: selectedMockScenario } : {};
      await onStart(agent.id, options);
      setConfirmingRealStart(false);
    } finally {
      setIsBusy(false);
    }
  };

  const handleStop = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      await onStop(agent.id);
      setConfirmingFireStop(false);
    } finally {
      setIsBusy(false);
    }
  };

  const handleFire = async (confirmStop = false) => {
    if (isBusy) return;
    if (hasActiveWork && !confirmStop) {
      setConfirmingFireStop(true);
      return;
    }
    setIsBusy(true);
    try {
      if (confirmStop) {
        await onFire(agent.id, { confirmStop: true });
      } else {
        await onFire(agent.id);
      }
      setConfirmingFireStop(false);
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <article
      className={`game-card agent-card agent-card-${visualStatus} ${
        isArchived ? 'agent-card-archived' : ''
      }`}
      data-testid={`agent-card-${agent.id}`}
    >
      {/* Top Identity Header */}
      <header className="agent-card-header">
        <div
          className="creature-avatar"
          style={{
            backgroundColor: species.surfaceColor,
            borderColor: appearance?.colorHex ?? species.primaryColor
          }}
          aria-hidden="true"
        >
          <span className="creature-emoji">{species.emoji}</span>
        </div>

        <div className="agent-identity-main">
          <div className="agent-title-row">
            <h3 className="agent-name" data-testid={`agent-name-${agent.id}`}>
              {agent.name}
            </h3>
            <span
              className={`game-status-badge ${statusMeta.badgeClass}`}
              data-testid={`agent-visual-status-${agent.id}`}
              data-status={visualStatus}
            >
              <span aria-hidden="true">{statusMeta.icon}</span> {statusMeta.label}
            </span>
          </div>
          <div className="agent-subtitle-row">
            <span className="agent-role-tag">{agent.role}</span>
            <span className="agent-species-tag">
              {species.name} • {appearance?.label ?? agent.appearanceId}
              {' • '}
              {getCreatureVariantSpec(agent.variant).label}
            </span>
          </div>
        </div>
      </header>

      {/* Two-Column Split: Static Config vs Live Runtime Status */}
      <div className="agent-sections-grid">
        <section
          className="agent-section-box agent-static-config"
          aria-label="Static configuration"
          data-testid={`agent-config-section-${agent.id}`}
        >
          <h4 className="agent-section-title">⚙️ Static Config (v{agent.version})</h4>
          <dl className="agent-kv-list">
            <div>
              <dt>Desk</dt>
              <dd data-testid={`agent-desk-${agent.id}`}>
                {assignedDesk
                  ? `🪑 ${assignedDesk.name}`
                  : agent.deskId
                    ? `🪑 ${agent.deskId}`
                    : 'Unassigned'}
              </dd>
            </div>
            <div>
              <dt>CLI Profile</dt>
              <dd>
                <span className="game-pill game-pill-outline">{agent.profileId}</span>{' '}
                <small>{profileInfo.badge}</small>
              </dd>
            </div>
            <div>
              <dt>Workspace</dt>
              <dd className="mono-truncate" title={agent.workspace}>
                📁 {agent.workspace}
              </dd>
            </div>
          </dl>
        </section>

        <section
          className="agent-section-box agent-runtime-status"
          aria-label="Live runtime status"
          data-testid={`agent-runtime-section-${agent.id}`}
        >
          <h4 className="agent-section-title">📡 Live Runtime State</h4>
          <dl className="agent-kv-list">
            <div>
              <dt>Backend / Process</dt>
              <dd data-testid={`agent-process-state-${agent.id}`}>
                <code>{agent.status}</code> / <code>{agent.processStatus}</code>
              </dd>
            </div>
            <div>
              <dt>Active Task</dt>
              <dd data-testid={`agent-task-${agent.id}`}>
                {associatedTask ? (
                  <span className="associated-task-chip">
                    📋 {associatedTask.title} ({associatedTask.status})
                  </span>
                ) : (
                  <span className="muted-text">No active task</span>
                )}
              </dd>
            </div>
            <div>
              <dt>Exit / Signal</dt>
              <dd>
                {agent.exitCode !== null && agent.exitCode !== undefined
                  ? `Code ${agent.exitCode}${
                      agent.terminationSignal ? ` (${agent.terminationSignal})` : ''
                    }`
                  : agent.waitingReason
                    ? `Waiting: ${agent.waitingReason}`
                    : '—'}
              </dd>
            </div>
          </dl>
        </section>
      </div>

      {/* Sanitized Error Display */}
      {sanitizedError && (
        <div
          className="agent-error-banner"
          role="alert"
          data-testid={`agent-error-${agent.id}`}
        >
          <span aria-hidden="true">⚠️</span>
          <span>{sanitizedError}</span>
        </div>
      )}

      {/* Real CLI Launch Confirmation */}
      {confirmingRealStart && !isRunning && (
        <div
          className="real-process-confirm-box"
          role="alert"
          data-testid={`agent-confirm-real-start-${agent.id}`}
        >
          <div>
            <strong>⚠️ Confirm Real CLI Launch:</strong> Start allowlisted CLI{' '}
            <code>{agent.profileId}</code> in workspace <code>{agent.workspace}</code>?
          </div>
          <div className="real-process-confirm-actions">
            <button
              type="button"
              className="game-btn game-btn-xs game-btn-success"
              onClick={() => void handleStart(true)}
              disabled={isBusy}
              data-testid={`agent-confirm-real-start-btn-${agent.id}`}
            >
              ✅ Confirm & Start Real Process
            </button>
            <button
              type="button"
              className="game-btn game-btn-xs game-btn-secondary"
              onClick={() => setConfirmingRealStart(false)}
              disabled={isBusy}
              data-testid={`agent-cancel-real-start-btn-${agent.id}`}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Safe Fire Confirmation when Active Work Exists */}
      {confirmingFireStop && (
        <div
          className="real-process-confirm-box"
          role="alert"
          data-testid={`agent-fire-confirm-${agent.id}`}
        >
          <div>
            <strong>⚠️ Active Work in Progress:</strong> {agent.name} has a running process or
            active task. Stop active work and permanently fire {agent.name}?
          </div>
          <div className="real-process-confirm-actions">
            <button
              type="button"
              className="game-btn game-btn-xs game-btn-danger"
              onClick={() => void handleFire(true)}
              disabled={isBusy}
              data-testid={`agent-confirm-stop-fire-btn-${agent.id}`}
            >
              ⏹ Stop Active Work & Fire
            </button>
            <button
              type="button"
              className="game-btn game-btn-xs game-btn-secondary"
              onClick={() => setConfirmingFireStop(false)}
              disabled={isBusy}
              data-testid={`agent-cancel-fire-btn-${agent.id}`}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Card Actions Footer */}
      {!isArchived ? (
        <footer className="agent-card-footer">
          <div className="agent-lifecycle-controls">
            {!isRunning ? (
              <>
                {agent.profileId === 'mock' && (
                  <select
                    className="game-select game-select-xs"
                    aria-label={`Mock scenario for ${agent.name}`}
                    value={selectedMockScenario}
                    onChange={(e) =>
                      setSelectedMockScenario(
                        e.target.value as NonNullable<StartAgentRequestDto['mockScenario']>
                      )
                    }
                    data-testid={`agent-scenario-select-${agent.id}`}
                  >
                    <option value="input_echo">Mock: Interactive Echo</option>
                    <option value="needs_input">Mock: Waiting for Input</option>
                    <option value="success">Mock: Quick Success (0)</option>
                    <option value="crash">Mock: Crash (!=0)</option>
                  </select>
                )}
                <button
                  type="button"
                  className="game-btn game-btn-sm game-btn-success"
                  onClick={() => void handleStart(false)}
                  disabled={isBusy}
                  data-testid={`agent-start-btn-${agent.id}`}
                >
                  ▶ Start
                </button>
              </>
            ) : (
              <button
                type="button"
                className="game-btn game-btn-sm game-btn-danger"
                onClick={() => void handleStop()}
                disabled={isBusy}
                data-testid={`agent-stop-btn-${agent.id}`}
              >
                ⏹ Stop
              </button>
            )}

            <button
              type="button"
              className="game-btn game-btn-sm game-btn-primary"
              onClick={() => onOpenTerminal(agent)}
              data-testid={`agent-terminal-btn-${agent.id}`}
            >
              💻 Terminal
            </button>
          </div>

          <div className="agent-crud-controls">
            {onOpenWardrobe && (
              <button
                type="button"
                className="game-btn game-btn-sm game-btn-secondary"
                onClick={() => onOpenWardrobe(agent)}
                disabled={isBusy}
                data-testid={`agent-wardrobe-btn-${agent.id}`}
              >
                👔 Wardrobe
              </button>
            )}
            <button
              type="button"
              className="game-btn game-btn-sm game-btn-secondary"
              onClick={() => onEdit(agent)}
              disabled={isBusy}
              data-testid={`agent-edit-btn-${agent.id}`}
            >
              ✏️ Edit
            </button>
            <button
              type="button"
              className="game-btn game-btn-sm game-btn-danger"
              onClick={() => void handleFire(false)}
              disabled={isBusy}
              title={
                hasActiveWork
                  ? 'Confirm stopping active work before firing this creature'
                  : 'Permanently fire and remove creature agent'
              }
              data-testid={`agent-fire-btn-${agent.id}`}
            >
              🔥 Fire
            </button>
          </div>
        </footer>
      ) : (
        <footer className="agent-card-footer">
          <span className="game-pill game-pill-muted">
            Archived on {new Date(agent.archivedAt!).toLocaleDateString()}
          </span>
          <button
            type="button"
            className="game-btn game-btn-sm game-btn-danger"
            onClick={() => void handleFire(false)}
            disabled={isBusy}
            title="Permanently fire and remove archived creature agent"
            data-testid={`agent-fire-btn-${agent.id}`}
          >
            🔥 Fire
          </button>
        </footer>
      )}
    </article>
  );
}

