import React from 'react';
import type { Agent, Desk, PublicAppConfig, SystemMetrics, Task } from '@creature/shared';
import {
  deriveVisualAgentStatus,
  getSpeciesMeta,
  getVisualStatusMeta
} from '../../domain/creatures.js';
import type { StartAgentRequestDto } from '../../api/apiClient.js';
import { formatBytesHuman, formatUptimeHuman } from '../../utils/formatMetrics.js';

export interface OverviewViewProps {
  agents: readonly Agent[];
  desks: readonly Desk[];
  tasks: readonly Task[];
  config: PublicAppConfig | null;
  systemMetrics?: SystemMetrics | null;
  onRefreshMetrics?: () => void;
  onStartAgent: (id: string, options?: StartAgentRequestDto) => Promise<void>;
  onStopAgent: (id: string) => Promise<void>;
  onOpenTerminal: (agent: Agent) => void;
  onNavigateTab: (tab: 'overview' | 'tasks' | 'agents' | 'hiring' | 'settings') => void;
}

export function OverviewView({
  agents,
  desks,
  tasks,
  config,
  systemMetrics = null,
  onRefreshMetrics,
  onStartAgent,
  onStopAgent,
  onOpenTerminal,
  onNavigateTab
}: OverviewViewProps): React.ReactElement {
  const activeAgents = agents.filter((a) => !a.archivedAt);
  const runningProcesses = activeAgents.filter(
    (a) => a.processStatus === 'running' || a.processStatus === 'starting'
  ).length;
  const maxProcesses = config?.maxConcurrentProcesses ?? 4;

  const pendingTasks = tasks.filter((t) => t.status === 'pending');
  const runningTasks = tasks.filter((t) => t.status === 'in_progress');
  const completedTasks = tasks.filter((t) => t.status === 'completed');

  return (
    <section className="dashboard-view" data-testid="overview-view">
      <header className="view-header">
        <div>
          <span className="game-pill game-pill-accent">2D COMMAND FLOOR</span>
          <h2 className="view-title">
            {config?.officeName ?? 'AI Creature Office'} — Floor Overview
          </h2>
          <p className="view-subtitle">
            Real-time overview of creature workstations, active processes, and task queues.
          </p>
        </div>

        <div className="view-header-actions">
          <button
            type="button"
            className="game-btn game-btn-secondary"
            onClick={() => onNavigateTab('hiring')}
            data-testid="overview-hire-btn"
          >
            🦊 Hire Creature
          </button>
          <button
            type="button"
            className="game-btn game-btn-primary"
            onClick={() => onNavigateTab('tasks')}
            data-testid="overview-tasks-btn"
          >
            📋 Open Task Board
          </button>
        </div>
      </header>

      {/* Top KPI Summary Cards */}
      <div className="overview-kpi-grid" data-testid="overview-kpi-grid">
        <div className="game-card kpi-card">
          <span className="kpi-label">Active Creatures</span>
          <strong className="kpi-value" data-testid="kpi-active-agents">
            {activeAgents.length}
          </strong>
          <small className="kpi-sub">
            {desks.filter((d) => Boolean(d.assignedAgentId)).length} / {desks.length || 6} Desks
            Occupied
          </small>
        </div>

        <div className="game-card kpi-card">
          <span className="kpi-label">Running Processes</span>
          <strong className="kpi-value" data-testid="kpi-running-processes">
            {runningProcesses} / {maxProcesses}
          </strong>
          <small className="kpi-sub">Concurrency Cap Enforced</small>
        </div>

        <div className="game-card kpi-card">
          <span className="kpi-label">Tasks in Progress</span>
          <strong className="kpi-value" data-testid="kpi-running-tasks">
            {runningTasks.length}
          </strong>
          <small className="kpi-sub">{pendingTasks.length} Pending in Queue</small>
        </div>

        <div className="game-card kpi-card">
          <span className="kpi-label">Completed Quests</span>
          <strong className="kpi-value" data-testid="kpi-completed-tasks">
            {completedTasks.length}
          </strong>
          <small className="kpi-sub">Persisted in SQLite</small>
        </div>
      </div>

      {/* Live System Health & Telemetry Card */}
      <div className="game-card overview-telemetry-card" data-testid="overview-system-telemetry">
        <div className="panel-title-bar">
          <h3>🩺 System Telemetry</h3>
          <div className="overview-telemetry-actions">
            <span
              className={`game-pill ${
                systemMetrics?.status === 'warning'
                  ? 'game-pill-danger'
                  : systemMetrics?.status === 'busy'
                    ? 'game-pill-accent'
                    : 'game-pill-success'
              }`}
              data-testid="overview-telemetry-status"
            >
              {systemMetrics ? systemMetrics.status.toUpperCase() : 'SYNCING'}
            </span>
            {onRefreshMetrics && (
              <button
                type="button"
                className="game-btn game-btn-xs game-btn-ghost"
                onClick={onRefreshMetrics}
                data-testid="overview-telemetry-refresh-btn"
              >
                🔄 Refresh
              </button>
            )}
          </div>
        </div>
        {systemMetrics ? (
          <div className="telemetry-stat-grid">
            <div className="telemetry-stat">
              <span className="telemetry-stat-label">CPU Load</span>
              <strong data-testid="overview-telemetry-cpu">
                {systemMetrics.cpuPercent.toFixed(1)}%
              </strong>
            </div>
            <div className="telemetry-stat">
              <span className="telemetry-stat-label">Memory RSS</span>
              <strong data-testid="overview-telemetry-memory">
                {systemMetrics.memoryRssMb.toFixed(1)} MB
              </strong>
            </div>
            <div className="telemetry-stat">
              <span className="telemetry-stat-label">SQLite DB</span>
              <strong data-testid="overview-telemetry-db">
                {formatBytesHuman(systemMetrics.dbSizeBytes)}
              </strong>
            </div>
            <div className="telemetry-stat">
              <span className="telemetry-stat-label">Uptime</span>
              <strong data-testid="overview-telemetry-uptime">
                {formatUptimeHuman(systemMetrics.uptimeSeconds)}
              </strong>
            </div>
          </div>
        ) : (
          <p className="muted-text">Waiting for live backend telemetry...</p>
        )}
      </div>

      {/* Office Workstations & Creature Floor Grid */}
      <div className="overview-columns">
        <div className="game-card overview-floor-panel">
          <div className="panel-title-bar">
            <h3>🪑 Creature Workstations</h3>
            <button
              type="button"
              className="game-btn game-btn-xs game-btn-ghost"
              onClick={() => onNavigateTab('agents')}
            >
              Manage All →
            </button>
          </div>

          {activeAgents.length === 0 ? (
            <div className="game-empty-state" data-testid="overview-empty-agents">
              <p>No creatures hired yet. Visit the Hiring Studio to recruit your first agent!</p>
              <button
                type="button"
                className="game-btn game-btn-primary"
                onClick={() => onNavigateTab('hiring')}
              >
                Recruit First Creature
              </button>
            </div>
          ) : (
            <div className="workstation-mini-grid">
              {activeAgents.map((agent) => {
                const sp = getSpeciesMeta(agent.speciesId);
                const visual = deriveVisualAgentStatus(agent, tasks);
                const meta = getVisualStatusMeta(visual);
                const isRunning =
                  agent.processStatus === 'running' || agent.processStatus === 'starting';

                return (
                  <div
                    key={agent.id}
                    className={`workstation-mini-card workstation-${visual}`}
                    data-testid={`overview-agent-${agent.id}`}
                  >
                    <div className="workstation-mini-top">
                      <span className="workstation-emoji" aria-hidden="true">
                        {sp.emoji}
                      </span>
                      <div>
                        <strong>{agent.name}</strong>
                        <div className="muted-text">{agent.role}</div>
                      </div>
                      <span className={`game-status-badge ${meta.badgeClass}`}>
                        {meta.icon} {meta.label}
                      </span>
                    </div>

                    <div className="workstation-mini-actions">
                      {!isRunning ? (
                        <button
                          type="button"
                          className="game-btn game-btn-xs game-btn-success"
                          onClick={() =>
                            void onStartAgent(
                              agent.id,
                              agent.profileId === 'mock'
                                ? { mockScenario: 'input_echo' }
                                : {}
                            )
                          }
                        >
                          ▶ Start
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="game-btn game-btn-xs game-btn-danger"
                          onClick={() => void onStopAgent(agent.id)}
                        >
                          ⏹ Stop
                        </button>
                      )}
                      <button
                        type="button"
                        className="game-btn game-btn-xs game-btn-primary"
                        onClick={() => onOpenTerminal(agent)}
                      >
                        💻 Terminal
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Active & Pending Tasks Feed */}
        <div className="game-card overview-tasks-panel">
          <div className="panel-title-bar">
            <h3>📋 Active Quest Queue</h3>
            <button
              type="button"
              className="game-btn game-btn-xs game-btn-ghost"
              onClick={() => onNavigateTab('tasks')}
            >
              Full Board →
            </button>
          </div>

          {tasks.length === 0 ? (
            <p className="muted-text">No tasks created yet.</p>
          ) : (
            <ul className="overview-task-list">
              {tasks.slice(0, 6).map((task) => {
                const assignee = agents.find((a) => a.id === task.assignedAgentId);
                return (
                  <li key={task.id} className="overview-task-item">
                    <div>
                      <strong>{task.title}</strong>
                      <div className="muted-text">
                        {assignee ? `Assigned to ${assignee.name}` : 'Unassigned'}
                      </div>
                    </div>
                    <span className={`game-pill task-status-pill-${task.status}`}>
                      {task.status === 'in_progress' ? 'running' : task.status}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

