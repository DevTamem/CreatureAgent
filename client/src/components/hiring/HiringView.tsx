import React, { useEffect, useRef, useState } from 'react';
import {
  APPROVED_PROFILE_IDS,
  type Agent,
  type ApprovedProfileId,
  type CreateAgentDto,
  type Desk,
  type PublicAppConfig,
  type CreatureWearables,
  type CreatureVariantId
} from '@creature/shared';
import {
  CREATURE_VARIANT_LIST,
  DEFAULT_CREATURE_VARIANT,
  getCreatureVariantSpec
} from '../../config/creatureVariants.js';
import {
  AGENT_EFFORT_OPTIONS,
  ANTIGRAVITY_MODEL_PRESETS,
  CREATURE_SPECIES_CATALOG,
  getSpeciesMeta,
  PROFILE_DISPLAY_INFO,
  resolveCreatureAppearance,
  ROLE_PRESETS
} from '../../domain/creatures.js';
import { DEFAULT_CREATURE_WEARABLES } from '../../world/workstationBinding.js';
import { WardrobePanel } from '../personalization/WardrobePanel.js';
import type { StartAgentRequestDto } from '../../api/apiClient.js';
import {
  handleFormBlurCapture,
  handleFormInput,
  syncFormRequiredFieldsOnSubmit
} from '../primitives/formValidation.js';

export interface HiringViewProps {
  agents: readonly Agent[];
  desks: readonly Desk[];
  config: PublicAppConfig | null;
  onHireAgent: (input: CreateAgentDto) => Promise<Agent>;
  onNavigateAgents: () => void;
  initialDeskId?: string | null;
  onHired?: (agent: Agent) => void;
  onStartAgent?: (id: string, options?: StartAgentRequestDto) => Promise<void>;
  onOpenTerminal?: (agent: Agent) => void;
  onUpdateWearables?: (id: string, wearables: CreatureWearables) => Promise<Agent>;
}

export function HiringView({
  agents,
  desks,
  config,
  onHireAgent,
  onNavigateAgents,
  initialDeskId = null,
  onHired,
  onStartAgent,
  onOpenTerminal,
  onUpdateWearables
}: HiringViewProps): React.ReactElement {
  const allowedRoots = config?.allowedWorkspaceRoots?.length
    ? config.allowedWorkspaceRoots
    : ['./workspaces'];

  const [selectedSpeciesId, setSelectedSpeciesId] = useState<string>('default');
  const [selectedAppearanceId, setSelectedAppearanceId] = useState<string>('default');
  const [variant, setVariant] = useState<CreatureVariantId>(DEFAULT_CREATURE_VARIANT);
  const [name, setName] = useState<string>('');
  const [role, setRole] = useState<string>('Full-Stack Builder');
  const [personalityNote, setPersonalityNote] = useState<string>(
    'Curious, thorough with tests, and writes clean commits.'
  );
  const [profileId, setProfileId] = useState<ApprovedProfileId>('mock');
  const [aiModel, setAiModel] = useState<string>('');
  const [aiEffort, setAiEffort] = useState<string>('');
  const [selectedRoot, setSelectedRoot] = useState<string>(allowedRoots[0]);
  const [subFolder, setSubFolder] = useState<string>('default');
  const [deskId, setDeskId] = useState<string>(initialDeskId ?? '');
  const [wearables, setWearables] = useState<CreatureWearables>(DEFAULT_CREATURE_WEARABLES);
  const [showWardrobe, setShowWardrobe] = useState(false);

  useEffect(() => {
    if (initialDeskId !== undefined && initialDeskId !== null) {
      setDeskId(initialDeskId);
    }
  }, [initialDeskId]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastHired, setLastHired] = useState<Agent | null>(null);
  const [confirmingRealStart, setConfirmingRealStart] = useState(false);
  const [isStartingHired, setIsStartingHired] = useState(false);
  const [hiredProcessStarted, setHiredProcessStarted] = useState(false);

  const resolvedAppearance = resolveCreatureAppearance(selectedSpeciesId, selectedAppearanceId);
  const speciesMeta = resolvedAppearance.species;
  const variantSpec = getCreatureVariantSpec(variant);
  const currentAppearance = resolvedAppearance.appearance;

  const handleSelectSpecies = (speciesId: string) => {
    setSelectedSpeciesId(speciesId);
    const meta = getSpeciesMeta(speciesId);
    setSelectedAppearanceId(meta.appearances[0]?.id ?? 'default');
    setRole(meta.defaultRole);
  };

  const resolvedWorkspace = (() => {
    const cleanRoot = selectedRoot.trim().replace(/\/+$/, '');
    const cleanSub = subFolder.trim().replace(/^\/+/, '');
    return cleanSub ? `${cleanRoot}/${cleanSub}` : cleanRoot;
  })();

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitLockRef.current || isSubmitting) return;
    if (!syncFormRequiredFieldsOnSubmit(e.currentTarget)) return;

    submitLockRef.current = true;
    setIsSubmitting(true);
    setErrorMsg(null);
    setLastHired(null);
    setConfirmingRealStart(false);
    setHiredProcessStarted(false);

    try {
      const hired = await onHireAgent({
        name: name.trim(),
        role: role.trim() || speciesMeta.defaultRole,
        speciesId: speciesMeta.id,
        appearanceId: currentAppearance.id,
        variant,
        deskId: deskId ? deskId : null,
        profileId,
        workspace: resolvedWorkspace,
        metadata: {
          personality: personalityNote.trim(),
          ...(profileId !== 'mock' && aiModel.trim() ? { model: aiModel.trim() } : {}),
          ...(profileId !== 'mock' && aiEffort ? { effort: aiEffort } : {})
        }
      });
      if (
        onUpdateWearables &&
        (wearables.headwear !== 'none' ||
          wearables.eyewear !== 'none' ||
          wearables.neckwear !== 'none' ||
          wearables.handheld !== 'none')
      ) {
        try {
          await onUpdateWearables(hired.id, wearables);
        } catch {
          /* non-blocking */
        }
      }
      setLastHired(hired);
      setName('');
      onHired?.(hired);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to hire creature agent');
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleRequestStartHired = async () => {
    if (!lastHired || !onStartAgent || isStartingHired) return;
    if (lastHired.profileId !== 'mock' && !confirmingRealStart) {
      setConfirmingRealStart(true);
      return;
    }
    setIsStartingHired(true);
    setErrorMsg(null);
    try {
      const options: StartAgentRequestDto =
        lastHired.profileId === 'mock' ? { mockScenario: 'input_echo' } : {};
      await onStartAgent(lastHired.id, options);
      setConfirmingRealStart(false);
      setHiredProcessStarted(true);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to start process');
    } finally {
      setIsStartingHired(false);
    }
  };

  return (
    <section className="dashboard-view" data-testid="hiring-view">
      <header className="view-header">
        <div>
          <span className="game-pill game-pill-accent">RECRUITMENT STUDIO</span>
          <h2 className="view-title">Hire a New Coding Creature</h2>
          <p className="view-subtitle">
            Choose species, appearance, personality, workstation desk, and allowlisted CLI profile.
          </p>
        </div>
        <div className="view-header-actions">
          <button
            type="button"
            className="game-btn game-btn-secondary"
            onClick={onNavigateAgents}
            data-testid="hiring-goto-agents-btn"
          >
            View Roster ({agents.filter((a) => !a.archivedAt).length})
          </button>
        </div>
      </header>

      {lastHired && (
        <div
          className="hiring-success-banner"
          role="status"
          data-testid="hiring-success-banner"
        >
          <div>
            🎉 <strong>{lastHired.name}</strong> ({lastHired.role}) has joined the office at{' '}
            <code>{lastHired.workspace}</code>
            {lastHired.deskId ? ` (Assigned to ${lastHired.deskId})` : ''}!
            {hiredProcessStarted && (
              <span data-testid="hiring-process-started-badge"> • ⚡ Process Running</span>
            )}
          </div>
          <div className="hiring-success-actions">
            {onStartAgent && !hiredProcessStarted && !confirmingRealStart && (
              <button
                type="button"
                className="game-btn game-btn-xs game-btn-success"
                onClick={() => void handleRequestStartHired()}
                disabled={isStartingHired}
                data-testid="hiring-start-agent-btn"
              >
                ▶ Start Agent Process
              </button>
            )}
            {onOpenTerminal && (
              <button
                type="button"
                className="game-btn game-btn-xs game-btn-secondary"
                onClick={() => onOpenTerminal(lastHired)}
                data-testid="hiring-open-terminal-btn"
              >
                💻 Open Terminal
              </button>
            )}
            <button
              type="button"
              className="game-btn game-btn-xs game-btn-primary"
              onClick={onNavigateAgents}
              data-testid="hiring-inspect-agent-btn"
            >
              Inspect in Roster →
            </button>
          </div>
          {confirmingRealStart && (
            <div
              className="real-process-confirm-box"
              role="alert"
              data-testid="hiring-confirm-real-process"
            >
              <div>
                <strong>⚠️ Confirm Real CLI Launch:</strong> Start allowlisted CLI{' '}
                <code>{lastHired.profileId}</code> in workspace <code>{lastHired.workspace}</code>?
              </div>
              <div className="real-process-confirm-actions">
                <button
                  type="button"
                  className="game-btn game-btn-xs game-btn-success"
                  onClick={() => void handleRequestStartHired()}
                  disabled={isStartingHired}
                  data-testid="hiring-confirm-real-start-btn"
                >
                  {isStartingHired ? 'Starting...' : '✅ Confirm & Launch Real CLI'}
                </button>
                <button
                  type="button"
                  className="game-btn game-btn-xs game-btn-secondary"
                  onClick={() => setConfirmingRealStart(false)}
                  disabled={isStartingHired}
                  data-testid="hiring-cancel-real-start-btn"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="form-alert-error" role="alert" data-testid="hiring-error-banner">
          <span aria-hidden="true">❌</span> {errorMsg}
        </div>
      )}

      <div className="hiring-studio-grid">
        {/* Left: Species & Appearance Picker */}
        <div className="game-card hiring-species-panel">
          <h3>1. Choose Your Bean Gremlin</h3>
          <div
            className="variant-picker-grid"
            role="radiogroup"
            aria-label="Creature variant"
            data-testid="variant-picker-grid"
          >
            {CREATURE_VARIANT_LIST.map((v) => {
              const isActive = v.id === variant;
              return (
                <button
                  key={v.id}
                  type="button"
                  role="radio"
                  aria-checked={isActive}
                  className={`variant-card-btn ${isActive ? 'variant-card-selected' : ''}`}
                  onClick={() => setVariant(v.id)}
                  data-testid={`select-variant-${v.id}`}
                >
                  {isActive && (
                    <span className="variant-card-check" aria-hidden="true">
                      ✓
                    </span>
                  )}
                  <span
                    className="variant-card-swatch"
                    style={{ backgroundColor: v.palette.primary }}
                    aria-hidden="true"
                  >
                    {v.emoji}
                  </span>
                  <strong>{v.label}</strong>
                  <small>{v.tagline}</small>
                </button>
              );
            })}
          </div>

          <h4 className="subsection-heading">Species Role &amp; Coat</h4>
          <p className="field-hint" style={{ marginTop: 0 }}>
            Office Sprite keeps the variant&apos;s signature colors; other species recolor the bean.
          </p>
          <div className="species-picker-grid" data-testid="species-picker-grid">
            {CREATURE_SPECIES_CATALOG.map((sp) => {
              const isSelected = sp.id === selectedSpeciesId;
              return (
                <button
                  key={sp.id}
                  type="button"
                  className={`species-card-btn ${isSelected ? 'species-card-selected' : ''}`}
                  onClick={() => handleSelectSpecies(sp.id)}
                  data-testid={`select-species-${sp.id}`}
                >
                  <span className="species-card-emoji" aria-hidden="true">
                    {sp.emoji}
                  </span>
                  <div className="species-card-info">
                    <strong>{sp.name}</strong>
                    <small>{sp.tagline}</small>
                  </div>
                </button>
              );
            })}
          </div>

          <h4 className="subsection-heading">Color & Coat Appearance</h4>
          <div className="appearance-swatch-row" data-testid="appearance-swatch-row">
            {speciesMeta.appearances.map((ap) => (
              <button
                key={ap.id}
                type="button"
                className={`appearance-chip ${
                  ap.id === selectedAppearanceId ? 'appearance-chip-selected' : ''
                }`}
                onClick={() => setSelectedAppearanceId(ap.id)}
                data-testid={`select-appearance-${ap.id}`}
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

          {/* Live Creature Preview Card */}
          <div className="creature-preview-stage" data-testid="hiring-preview-card">
            <div
              className="creature-preview-badge"
              style={{
                backgroundColor: speciesMeta.surfaceColor,
                borderColor: currentAppearance?.colorHex ?? speciesMeta.primaryColor
              }}
            >
              <span>{variantSpec.emoji}</span>
            </div>
            <div>
              <h4>{name.trim() || `New ${speciesMeta.name}`}</h4>
              <p>
                {variantSpec.label} • {role} • {currentAppearance?.label} • Profile:{' '}
                <code>{profileId}</code>
              </p>
            </div>
          </div>

          {/* Wardrobe Customization Section (P21.4) */}
          <div className="hiring-wardrobe-toggle-box" style={{ marginTop: '16px' }}>
            <button
              type="button"
              className="game-btn game-btn-sm game-btn-secondary"
              onClick={() => setShowWardrobe(!showWardrobe)}
              data-testid="hiring-wardrobe-toggle"
            >
              {showWardrobe ? '▲ Hide Wardrobe Studio' : '👔 Dress Creature (Wardrobe & Accessories) ▼'}
            </button>
            {showWardrobe && (
              <div className="hiring-wardrobe-container" data-testid="hiring-wardrobe-container" style={{ marginTop: '12px' }}>
                <WardrobePanel
                  speciesId={selectedSpeciesId}
                  appearanceId={selectedAppearanceId}
                  variant={variant}
                  initialWearables={wearables}
                  onChange={(w) => setWearables(w)}
                />
              </div>
            )}
          </div>
        </div>

        {/* Right: Identity, Profile, Workspace & Desk Form */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          onBlurCapture={handleFormBlurCapture}
          onInput={handleFormInput}
          noValidate
          className="game-card game-form hiring-details-form"
          data-testid="hiring-form"
        >
          <h3>2. Identity, Workspace & CLI Profile</h3>

          <div className="form-field">
            <label htmlFor="hire-name-input">Creature Name *</label>
            <input
              id="hire-name-input"
              type="text"
              className="game-input"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Sprout, Nimbus, Barnaby..."
              aria-errormessage="hire-name-error"
              data-testid="hire-name-input"
            />
            <div id="hire-name-error" className="field-error-msg">
              <span aria-hidden="true">❌</span> Please enter a creature name.
            </div>
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label htmlFor="hire-role-input">Role / Specialty *</label>
              <input
                id="hire-role-input"
                type="text"
                className="game-input"
                required
                list="hire-role-presets"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                data-testid="hire-role-input"
              />
              <datalist id="hire-role-presets">
                {ROLE_PRESETS.map((preset) => (
                  <option key={preset} value={preset} />
                ))}
              </datalist>
            </div>

            <div className="form-field">
              <label htmlFor="hire-desk-select">Workstation Desk</label>
              <select
                id="hire-desk-select"
                className="game-select"
                value={deskId}
                onChange={(e) => setDeskId(e.target.value)}
                data-testid="hire-desk-select"
              >
                <option value="">Unassigned (Assign Later)</option>
                {desks.map((desk) => {
                  const occupant = agents.find(
                    (a) => a.deskId === desk.id && !a.archivedAt
                  );
                  return (
                    <option key={desk.id} value={desk.id} disabled={Boolean(occupant)}>
                      {desk.name} {occupant ? `(Occupied by ${occupant.name})` : '(Available)'}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="hire-personality-input">Personality & Work Style Notes</label>
            <input
              id="hire-personality-input"
              type="text"
              className="game-input"
              value={personalityNote}
              onChange={(e) => setPersonalityNote(e.target.value)}
              data-testid="hire-personality-input"
            />
          </div>

          <div className="form-field">
            <label htmlFor="hire-profile-select">Approved Coding CLI Profile</label>
            <select
              id="hire-profile-select"
              className="game-select"
              value={profileId}
              onChange={(e) => setProfileId(e.target.value as ApprovedProfileId)}
              data-testid="hire-profile-select"
            >
              {APPROVED_PROFILE_IDS.map((pid) => {
                const info = PROFILE_DISPLAY_INFO[pid];
                return (
                  <option key={pid} value={pid}>
                    {info.label} [{info.badge}]
                  </option>
                );
              })}
            </select>
            <small className="field-hint">
              {PROFILE_DISPLAY_INFO[profileId]?.description}
            </small>
            {profileId !== 'mock' && (
              <>
                <div className="form-row-2" style={{ marginTop: '10px' }}>
                  <div className="form-field">
                    <label htmlFor="hire-model-input">AI Model (Optional)</label>
                    <input
                      id="hire-model-input"
                      type="text"
                      className="game-input"
                      list="hire-model-presets"
                      value={aiModel}
                      onChange={(e) => setAiModel(e.target.value)}
                      placeholder="CLI default (or type model ID)"
                      data-testid="hire-model-input"
                    />
                    <datalist id="hire-model-presets">
                      {ANTIGRAVITY_MODEL_PRESETS.map((preset) => (
                        <option key={preset} value={preset} />
                      ))}
                    </datalist>
                  </div>

                  <div className="form-field">
                    <label htmlFor="hire-effort-select">Reasoning Effort</label>
                    <select
                      id="hire-effort-select"
                      className="game-select"
                      value={aiEffort}
                      onChange={(e) => setAiEffort(e.target.value)}
                      data-testid="hire-effort-select"
                    >
                      {AGENT_EFFORT_OPTIONS.map((opt) => (
                        <option key={opt.value || 'default'} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div
                  className="real-cli-profile-notice"
                  data-testid="hire-real-cli-notice"
                >
                  🔒 <strong>Real CLI Profile:</strong> Hiring saves the agent in <code>idle</code> /{' '}
                  <code>stopped</code> state. Starting a real CLI process requires explicit
                  confirmation.
                </div>
              </>
            )}
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label htmlFor="hire-root-select">Allowed Workspace Root</label>
              <select
                id="hire-root-select"
                className="game-select"
                value={selectedRoot}
                onChange={(e) => setSelectedRoot(e.target.value)}
                data-testid="hire-root-select"
              >
                {allowedRoots.map((root) => (
                  <option key={root} value={root}>
                    {root}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="hire-subfolder-input">Workspace Subfolder</label>
              <input
                id="hire-subfolder-input"
                type="text"
                className="game-input"
                value={subFolder}
                onChange={(e) => setSubFolder(e.target.value)}
                placeholder="default"
                data-testid="hire-subfolder-input"
              />
            </div>
          </div>

          <div className="resolved-workspace-box" data-testid="hire-resolved-workspace">
            <span>📁 Resolved Workspace Path:</span> <code>{resolvedWorkspace}</code>
          </div>

          <div className="form-actions">
            <button
              type="submit"
              className="game-btn game-btn-primary"
              disabled={isSubmitting}
              data-testid="hire-submit-btn"
            >
              {isSubmitting ? 'Hiring Creature...' : '🎉 Hire Creature Agent'}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}

