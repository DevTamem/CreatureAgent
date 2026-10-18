import React, { useState } from 'react';
import type { Agent, Desk, Task } from '@creature/shared';
import {
  deriveVisualAgentStatus,
  getSpeciesMeta,
  getVisualStatusMeta,
  PROFILE_DISPLAY_INFO,
  sanitizeErrorMessage
} from '../../domain/creatures.js';
import type { StartAgentRequestDto } from '../../api/apiClient.js';

export interface AgentCardProps {
  agent: Agent;
  desks: readonly Desk[];
  tasks: readonly Task[];
  onStart: (agentId: string, options?: StartAgentRequestDto) => Promise<void>;
  onStop: (agentId: string) => Promise<void>;
  onEdit: (agent: Agent) => void;
  onArchive: (agentId: string) => Promise<void>;
  onOpenTerminal: (agent: Agent) => void;
}

export function AgentCard({
  agent,
  desks,
  tasks,
  onStart,
  onStop,
  onEdit,
  onArchive,
  onOpenTerminal
}: AgentCardProps): React.ReactElement {
  const [isBusy, setIsBusy] = useState(false);
  const [selectedMockScenario, setSelectedMockScenario] =
    useState<NonNullable<StartAgentRequestDto['mockScenario']>>('input_echo');

  const species = getSpeciesMeta(agent.speciesId);
  const appearance =
    species.appearances.find((a) => a.id === agent.appearanceId) ?? species.appearances[0];
  const visualStatus = deriveVisualAgentStatus(agent, tasks);
  const statusMeta = getVisualStatusMeta(visualStatus);

  const assignedDesk = desks.find((d) => d.id === agent.deskId);
  const associatedTask =
    tasks.find((t) => t.id === agent.currentTaskId) ??
    tasks.find((t) => t.assignedAgentId === agent.id && t.status === 'in_progress') ??
    tasks.find((t) => t.assignedAgentId === agent.id);

  const sanitizedError = sanitizeErrorMessage(agent.lastError);
  const isRunning = agent.processStatus === 'running' || agent.processStatus === 'starting';
  const isArchived = Boolean(agent.archivedAt);
  const profileInfo = PROFILE_DISPLAY_INFO[agent.profileId] ?? PROFILE_DISPLAY_INFO.mock;

  const handleStart = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const options: StartAgentRequestDto =
        agent.profileId === 'mock' ? { mockScenario: selectedMockScenario } : {};
      await onStart(agent.id, options);
    } finally {
      setIsBusy(false);
    }
  };

  const handleStop = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      await onStop(agent.id);
    } finally {
      setIsBusy(false);
    }
  };

  const handleArchive = async () => {
    if (isBusy || isRunning) return;
    setIsBusy(true);
    try {
      await onArchive(agent.id);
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
                  onClick={() => void handleStart()}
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
              className="game-btn game-btn-sm game-btn-ghost"
              onClick={() => void handleArchive()}
              disabled={isBusy || isRunning}
              title={
                isRunning
                  ? 'Stop the running process before archiving this creature'
                  : 'Archive creature agent'
              }
              data-testid={`agent-archive-btn-${agent.id}`}
            >
              🗄️ Archive
            </button>
          </div>
        </footer>
      ) : (
        <footer className="agent-card-footer">
          <span className="game-pill game-pill-muted">
            Archived on {new Date(agent.archivedAt!).toLocaleDateString()}
          </span>
        </footer>
      )}
    </article>
  );
}

