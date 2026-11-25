import React, { useEffect, useState } from 'react';
import {
  APPROVED_PROFILE_IDS,
  type Agent,
  type ApprovedProfileId,
  type CreateAgentDto,
  type Desk,
  type PublicAppConfig,
  type Task,
  type UpdateAgentDto,
  type CreatureWearables
} from '@creature/shared';
import {
  CREATURE_SPECIES_CATALOG,
  getSpeciesMeta,
  resolveCreatureAppearance,
  ROLE_PRESETS
} from '../../domain/creatures.js';
import type { StartAgentRequestDto } from '../../api/apiClient.js';
import { GameModal } from '../primitives/GameModal.js';
import {
  handleFormBlurCapture,
  handleFormInput,
  syncFormRequiredFieldsOnSubmit
} from '../primitives/formValidation.js';
import { AgentCard } from './AgentCard.js';
import { WardrobePanel } from '../personalization/WardrobePanel.js';

export interface AgentManagementViewProps {
  agents: readonly Agent[];
  desks: readonly Desk[];
  tasks: readonly Task[];
  config: PublicAppConfig | null;
  includeArchived: boolean;
  onToggleIncludeArchived: (next: boolean) => void;
  onCreateAgent: (input: CreateAgentDto) => Promise<Agent>;
  onUpdateAgent: (id: string, updates: UpdateAgentDto) => Promise<Agent>;
  onUpdateWearables?: (id: string, wearables: CreatureWearables) => Promise<Agent>;
  onArchiveAgent: (id: string, options?: { confirmStop?: boolean }) => Promise<void>;
  onStartAgent: (id: string, options?: StartAgentRequestDto) => Promise<void>;
  onStopAgent: (id: string) => Promise<void>;
  onOpenTerminal: (agent: Agent) => void;
  onNavigateHiring: () => void;
  initialEditAgentId?: string | null;
  onClearInitialEditAgent?: () => void;
}

function agentHasActiveWork(agent: Agent | undefined | null, tasks: readonly Task[]): boolean {
  if (!agent) return false;
  const isRunning = agent.processStatus === 'running' || agent.processStatus === 'starting';
  const hasActiveTask =
    Boolean(agent.currentTaskId) ||
    tasks.some((t) => t.assignedAgentId === agent.id && t.status === 'in_progress');
  return isRunning || hasActiveTask;
}

export function AgentManagementView({
  agents,
  desks,
  tasks,
  config,
  includeArchived,
  onToggleIncludeArchived,
  onCreateAgent,
  onUpdateAgent,
  onUpdateWearables,
  onArchiveAgent,
  onStartAgent,
  onStopAgent,
  onOpenTerminal,
  onNavigateHiring,
  initialEditAgentId = null,
  onClearInitialEditAgent
}: AgentManagementViewProps): React.ReactElement {
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingAgent, setEditingAgent] = useState<Agent | null>(null);
  const [wardrobeAgent, setWardrobeAgent] = useState<Agent | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmingEditStop, setConfirmingEditStop] = useState(false);

  const defaultRoot = config?.allowedWorkspaceRoots[0] ?? './workspaces/default';

  // Form state shared by Create / Edit modals
  const [name, setName] = useState('');
  const [role, setRole] = useState('Full-Stack Builder');
  const [speciesId, setSpeciesId] = useState('species-fox');
  const [appearanceId, setAppearanceId] = useState('appearance-amber');
  const [deskId, setDeskId] = useState<string>('');
  const [profileId, setProfileId] = useState<ApprovedProfileId>('mock');
  const [workspace, setWorkspace] = useState(defaultRoot);

  const openCreateModal = () => {
    setFormError(null);
    setConfirmingEditStop(false);
    setName('');
    setRole('Full-Stack Builder');
    setSpeciesId('species-fox');
    setAppearanceId('appearance-amber');
    setDeskId('');
    setProfileId('mock');
    setWorkspace(defaultRoot);
    setIsCreateOpen(true);
  };

  const openEditModal = (agent: Agent) => {
    setFormError(null);
    setConfirmingEditStop(false);
    const resolved = resolveCreatureAppearance(agent.speciesId, agent.appearanceId);
    setName(agent.name);
    setRole(agent.role);
    setSpeciesId(resolved.speciesId);
    setAppearanceId(resolved.appearanceId);
    setDeskId(agent.deskId ?? '');
    setProfileId(agent.profileId);
    setWorkspace(agent.workspace);
    setEditingAgent(agent);
  };

  useEffect(() => {
    if (!initialEditAgentId) return;
    const target = agents.find((a) => a.id === initialEditAgentId && !a.archivedAt);
    if (target) {
      openEditModal(target);
      onClearInitialEditAgent?.();
    }
  }, [agents, initialEditAgentId, onClearInitialEditAgent]);

  const handleSpeciesChange = (nextSpeciesId: string) => {
    setSpeciesId(nextSpeciesId);
    const meta = getSpeciesMeta(nextSpeciesId);
    setAppearanceId(meta.appearances[0]?.id ?? 'default');
  };

  const handleCreateSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!syncFormRequiredFieldsOnSubmit(e.currentTarget)) return;

    setIsSubmitting(true);
    setFormError(null);
    try {
      await onCreateAgent({
        name: name.trim(),
        role: role.trim() || 'Engineer',
        speciesId,
        appearanceId,
        deskId: deskId ? deskId : null,
        profileId,
        workspace: workspace.trim() || defaultRoot
      });
      setIsCreateOpen(false);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Failed to create agent');
    } finally {
      setIsSubmitting(false);
    }
  };

  const executeEditSave = async (confirmStopFlag: boolean) => {
    if (!editingAgent || isSubmitting) return;
    const nextDeskId = deskId ? deskId : null;
    const occupying = nextDeskId
      ? agents.find((a) => a.deskId === nextDeskId && a.id !== editingAgent.id && !a.archivedAt)
      : undefined;

    const isReassigningDesk = nextDeskId !== (editingAgent.deskId ?? null);
    const nextWorkspace = workspace.trim() || defaultRoot;
    const isChangingEnv =
      nextWorkspace !== editingAgent.workspace || profileId !== editingAgent.profileId;

    const needsActiveStopConfirmation =
      ((isReassigningDesk || isChangingEnv) && agentHasActiveWork(editingAgent, tasks)) ||
      (Boolean(occupying) && agentHasActiveWork(occupying, tasks));

    if (needsActiveStopConfirmation && !confirmStopFlag) {
      setConfirmingEditStop(true);
      return;
    }

    setIsSubmitting(true);
    setFormError(null);
    try {
      await onUpdateAgent(editingAgent.id, {
        name: name.trim(),
        role: role.trim() || 'Engineer',
        speciesId,
        appearanceId,
        deskId: nextDeskId,
        profileId,
        workspace: nextWorkspace,
        ...(occupying ? { displaceOccupant: true } : {}),
        ...(confirmStopFlag ? { confirmStop: true } : {})
      });
      setConfirmingEditStop(false);
      setEditingAgent(null);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Failed to update agent');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingAgent || isSubmitting) return;
    if (!syncFormRequiredFieldsOnSubmit(e.currentTarget)) return;
    await executeEditSave(false);
  };

  const currentAppearanceResolved = resolveCreatureAppearance(speciesId, appearanceId);
  const currentSpeciesMeta = currentAppearanceResolved.species;
  const currentAppearanceMeta = currentAppearanceResolved.appearance;

  return (
    <section className="dashboard-view" data-testid="agent-management-view">
      <header className="view-header">
        <div>
          <span className="game-pill game-pill-accent">CREATURE ROSTER</span>
          <h2 className="view-title">Agent Management & Live Status</h2>
          <p className="view-subtitle">
            Inspect static configuration vs. authoritative backend process and task statuses.
          </p>
        </div>

        <div className="view-header-actions">
          <label className="game-checkbox-label">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => onToggleIncludeArchived(e.target.checked)}
              data-testid="toggle-include-archived"
            />
            <span>Show Archived</span>
          </label>
          <button
            type="button"
            className="game-btn game-btn-secondary"
            onClick={onNavigateHiring}
            data-testid="agent-goto-hiring-btn"
          >
            ✨ Full Hiring Studio
          </button>
          <button
            type="button"
            className="game-btn game-btn-primary"
            onClick={openCreateModal}
            data-testid="open-create-agent-modal-btn"
          >
            + Quick Create Agent
          </button>
        </div>
      </header>

      {agents.length === 0 ? (
        <div className="game-empty-state" data-testid="agents-empty-state">
          <div className="empty-state-icon">🦊</div>
          <h3>No Creature Agents on the Floor Yet</h3>
          <p>
            Hire your first coding creature to assign workstations, attach real terminals, and run tasks.
          </p>
          <div className="empty-state-actions">
            <button
              type="button"
              className="game-btn game-btn-primary"
              onClick={openCreateModal}
              data-testid="empty-create-agent-btn"
            >
              + Create First Agent
            </button>
            <button
              type="button"
              className="game-btn game-btn-secondary"
              onClick={onNavigateHiring}
            >
              Visit Hiring Studio
            </button>
          </div>
        </div>
      ) : (
        <div className="agent-cards-grid" data-testid="agent-cards-grid">
          {agents.map((agent) => (
            <AgentCard
              key={agent.id}
              agent={agent}
              desks={desks}
              tasks={tasks}
              onStart={onStartAgent}
              onStop={onStopAgent}
              onEdit={openEditModal}
              onArchive={onArchiveAgent}
              onOpenTerminal={onOpenTerminal}
              onOpenWardrobe={setWardrobeAgent}
            />
          ))}
        </div>
      )}

      {/* Create Agent Modal */}
      <GameModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Create Creature Agent"
        subtitle="Configure identity, workstation desk, and allowlisted CLI profile."
        badgeText="NEW RECRUIT"
        testId="create-agent-modal"
      >
        <form
          onSubmit={(e) => void handleCreateSubmit(e)}
          onBlurCapture={handleFormBlurCapture}
          onInput={handleFormInput}
          noValidate
          className="game-form"
          data-testid="create-agent-form"
        >
          {formError && (
            <div className="form-alert-error" role="alert" data-testid="agent-form-error">
              <span aria-hidden="true">❌</span> {formError}
            </div>
          )}

          <div className="form-field">
            <label htmlFor="create-agent-name">Creature Name *</label>
            <input
              id="create-agent-name"
              type="text"
              className="game-input"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Pixel the Fox"
              aria-errormessage="create-agent-name-err"
              data-testid="agent-name-input"
            />
            <div id="create-agent-name-err" className="field-error-msg">
              <span aria-hidden="true">❌</span> Creature name is required.
            </div>
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label htmlFor="create-agent-species">Species</label>
              <select
                id="create-agent-species"
                className="game-select"
                value={speciesId}
                onChange={(e) => handleSpeciesChange(e.target.value)}
                data-testid="agent-species-select"
              >
                {CREATURE_SPECIES_CATALOG.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.emoji} {sp.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="create-agent-appearance">Appearance Variant</label>
              <select
                id="create-agent-appearance"
                className="game-select"
                value={appearanceId}
                onChange={(e) => setAppearanceId(e.target.value)}
                data-testid="agent-appearance-select"
              >
                {currentSpeciesMeta.appearances.map((ap) => (
                  <option key={ap.id} value={ap.id}>
                    {ap.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label htmlFor="create-agent-role">Role / Specialty *</label>
              <input
                id="create-agent-role"
                type="text"
                className="game-input"
                required
                list="role-presets-list"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                data-testid="agent-role-input"
              />
              <datalist id="role-presets-list">
                {ROLE_PRESETS.map((r) => (
                  <option key={r} value={r} />
                ))}
              </datalist>
            </div>

            <div className="form-field">
              <label htmlFor="create-agent-desk">Desk Assignment</label>
              <select
                id="create-agent-desk"
                className="game-select"
                value={deskId}
                onChange={(e) => setDeskId(e.target.value)}
                data-testid="agent-desk-select"
              >
                <option value="">Unassigned (Roaming)</option>
                {desks.map((d) => {
                  const occupant = agents.find((a) => a.deskId === d.id && !a.archivedAt);
                  return (
                    <option key={d.id} value={d.id} disabled={Boolean(occupant)}>
                      {d.name} {occupant ? `(Occupied by ${occupant.name})` : '(Available)'}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label htmlFor="create-agent-profile">Approved CLI Profile</label>
              <select
                id="create-agent-profile"
                className="game-select"
                value={profileId}
                onChange={(e) => setProfileId(e.target.value as ApprovedProfileId)}
                data-testid="agent-profile-select"
              >
                {APPROVED_PROFILE_IDS.map((pid) => (
                  <option key={pid} value={pid}>
                    {pid}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="create-agent-workspace">Workspace Path *</label>
              <input
                id="create-agent-workspace"
                type="text"
                className="game-input"
                required
                value={workspace}
                onChange={(e) => setWorkspace(e.target.value)}
                data-testid="agent-workspace-input"
              />
            </div>
          </div>

          <div className="form-actions">
            <button
              type="button"
              className="game-btn game-btn-secondary"
              onClick={() => setIsCreateOpen(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="game-btn game-btn-primary"
              disabled={isSubmitting}
              data-testid="submit-create-agent-btn"
            >
              {isSubmitting ? 'Creating...' : 'Create Agent'}
            </button>
          </div>
        </form>
      </GameModal>

      {/* Edit Agent Modal */}
      <GameModal
        isOpen={Boolean(editingAgent)}
        onClose={() => setEditingAgent(null)}
        title={`Edit ${editingAgent?.name ?? 'Agent'}`}
        subtitle="Update static configuration and desk assignment."
        badgeText="EDIT CONFIG"
        testId="edit-agent-modal"
      >
        <form
          onSubmit={(e) => void handleEditSubmit(e)}
          onBlurCapture={handleFormBlurCapture}
          onInput={handleFormInput}
          noValidate
          className="game-form"
          data-testid="edit-agent-form"
        >
          {formError && (
            <div className="form-alert-error" role="alert" data-testid="edit-agent-form-error">
              <span aria-hidden="true">❌</span> {formError}
            </div>
          )}

          <div className="form-field">
            <label htmlFor="edit-agent-name">Creature Name *</label>
            <input
              id="edit-agent-name"
              type="text"
              className="game-input"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              data-testid="edit-agent-name-input"
            />
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label htmlFor="edit-agent-species">Species</label>
              <select
                id="edit-agent-species"
                className="game-select"
                value={speciesId}
                onChange={(e) => handleSpeciesChange(e.target.value)}
                data-testid="edit-agent-species-select"
              >
                {CREATURE_SPECIES_CATALOG.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.emoji} {sp.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="edit-agent-appearance">Appearance Variant</label>
              <select
                id="edit-agent-appearance"
                className="game-select"
                value={appearanceId}
                onChange={(e) => setAppearanceId(e.target.value)}
                data-testid="edit-agent-appearance-select"
              >
                {currentSpeciesMeta.appearances.map((ap) => (
                  <option key={ap.id} value={ap.id}>
                    {ap.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="appearance-swatch-row" data-testid="edit-appearance-swatch-row">
            {currentSpeciesMeta.appearances.map((ap) => (
              <button
                key={ap.id}
                type="button"
                className={`appearance-chip ${
                  ap.id === currentAppearanceMeta.id ? 'appearance-chip-selected' : ''
                }`}
                onClick={() => setAppearanceId(ap.id)}
                data-testid={`edit-select-appearance-${ap.id}`}
              >
                <span
                  className="appearance-dot"
                  style={{ backgroundColor: ap.colorHex }}
                  aria-hidden="true"
                />
                <span>{ap.label}</span>
              </button>
            ))}
          </div>

          <div className="creature-preview-stage" data-testid="edit-agent-preview-card">
            <div
              className="creature-preview-badge"
              style={{
                backgroundColor: currentSpeciesMeta.surfaceColor,
                borderColor: currentAppearanceMeta.colorHex
              }}
            >
              <span>{currentSpeciesMeta.emoji}</span>
            </div>
            <div>
              <h4>{name.trim() || editingAgent?.name || `New ${currentSpeciesMeta.name}`}</h4>
              <p>
                {role} • {currentAppearanceMeta.label} • Profile: <code>{profileId}</code>
              </p>
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="edit-agent-desk">Desk Assignment</label>
            <select
              id="edit-agent-desk"
              className="game-select"
              value={deskId}
              onChange={(e) => {
                setDeskId(e.target.value);
                setConfirmingEditStop(false);
              }}
              data-testid="edit-agent-desk-select"
            >
              <option value="">Unassigned (Roaming)</option>
              {desks.map((d) => {
                const occupant = agents.find(
                  (a) => a.deskId === d.id && a.id !== editingAgent?.id && !a.archivedAt
                );
                return (
                  <option key={d.id} value={d.id}>
                    {d.name}{' '}
                    {occupant ? `(Occupied by ${occupant.name} — Reassign)` : '(Available)'}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label htmlFor="edit-agent-role">Role *</label>
              <input
                id="edit-agent-role"
                type="text"
                className="game-input"
                required
                value={role}
                onChange={(e) => setRole(e.target.value)}
                data-testid="edit-agent-role-input"
              />
            </div>

            <div className="form-field">
              <label htmlFor="edit-agent-profile">Approved CLI Profile</label>
              <select
                id="edit-agent-profile"
                className="game-select"
                value={profileId}
                onChange={(e) => {
                  setProfileId(e.target.value as ApprovedProfileId);
                  setConfirmingEditStop(false);
                }}
                data-testid="edit-agent-profile-select"
              >
                {APPROVED_PROFILE_IDS.map((pid) => (
                  <option key={pid} value={pid}>
                    {pid}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="edit-agent-workspace">Workspace Path *</label>
            <input
              id="edit-agent-workspace"
              type="text"
              className="game-input"
              required
              value={workspace}
              onChange={(e) => {
                setWorkspace(e.target.value);
                setConfirmingEditStop(false);
              }}
              data-testid="edit-agent-workspace-input"
            />
          </div>

          {confirmingEditStop && (
            <div
              className="real-process-confirm-box"
              role="alert"
              data-testid="edit-agent-active-work-confirm"
            >
              <div>
                <strong>⚠️ Active Work in Progress:</strong> Reassigning this desk or changing the
                workspace/CLI profile while a process or task is running requires stopping active
                work (task history will be preserved).
              </div>
              <div className="real-process-confirm-actions">
                <button
                  type="button"
                  className="game-btn game-btn-xs game-btn-danger"
                  onClick={() => void executeEditSave(true)}
                  disabled={isSubmitting}
                  data-testid="edit-agent-confirm-stop-btn"
                >
                  ⏹ Stop Active Work & Save
                </button>
                <button
                  type="button"
                  className="game-btn game-btn-xs game-btn-secondary"
                  onClick={() => setConfirmingEditStop(false)}
                  disabled={isSubmitting}
                  data-testid="edit-agent-cancel-stop-btn"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div className="form-actions">
            <button
              type="button"
              className="game-btn game-btn-secondary"
              onClick={() => {
                setConfirmingEditStop(false);
                setEditingAgent(null);
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="game-btn game-btn-primary"
              disabled={isSubmitting}
              data-testid="submit-edit-agent-btn"
            >
              {isSubmitting ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </GameModal>

      {/* Wardrobe Customization Modal */}
      <GameModal
        isOpen={Boolean(wardrobeAgent)}
        onClose={() => setWardrobeAgent(null)}
        title={wardrobeAgent ? `Wardrobe — ${wardrobeAgent.name}` : 'Wardrobe'}
        testId="agent-wardrobe-modal"
      >
        {wardrobeAgent && (
          <WardrobePanel
            agent={wardrobeAgent}
            onSave={async (wearables) => {
              if (onUpdateWearables) {
                const updated = await onUpdateWearables(wardrobeAgent.id, wearables);
                setWardrobeAgent(updated);
              }
            }}
            onClose={() => setWardrobeAgent(null)}
          />
        )}
      </GameModal>
    </section>
  );
}

