import React, { useEffect, useState } from 'react';
import {
  APPROVED_PROFILE_IDS,
  type PublicAppConfig,
  type UpdateAppConfig
} from '@creature/shared';
import { clampVolume, DEFAULT_SOUND_VOLUME, soundEngine } from '../../audio/soundEngine.js';
import {
  formatTimeOfDayClock,
  parseClockTimeToTimeOfDay,
  type TimeMode
} from '../../world/environmentConfig.js';
import {
  handleFormBlurCapture,
  handleFormInput,
  syncFormRequiredFieldsOnSubmit
} from '../primitives/formValidation.js';

export type GameThemeMode = 'daylight-arcade' | 'cozy-night';

export interface LocalUiPreferences {
  themeMode: GameThemeMode;
  soundEnabled: boolean;
  /** 0..1 master volume for procedural game sound effects. */
  soundVolume: number;
}

export const UI_PREFS_STORAGE_KEY = 'creature_office_ui_prefs_v1';

export function loadLocalUiPreferences(): LocalUiPreferences {
  try {
    const raw = globalThis.localStorage?.getItem(UI_PREFS_STORAGE_KEY);
    if (!raw) {
      return { themeMode: 'daylight-arcade', soundEnabled: true, soundVolume: DEFAULT_SOUND_VOLUME };
    }
    const parsed = JSON.parse(raw) as Partial<LocalUiPreferences>;
    return {
      themeMode: parsed.themeMode === 'cozy-night' ? 'cozy-night' : 'daylight-arcade',
      soundEnabled: parsed.soundEnabled !== false,
      soundVolume: clampVolume(parsed.soundVolume)
    };
  } catch {
    return { themeMode: 'daylight-arcade', soundEnabled: true, soundVolume: DEFAULT_SOUND_VOLUME };
  }
}

export function saveLocalUiPreferences(prefs: LocalUiPreferences): void {
  try {
    globalThis.localStorage?.setItem(UI_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export interface SettingsViewProps {
  config: PublicAppConfig | null;
  uiPreferences: LocalUiPreferences;
  onUpdateConfig: (updates: UpdateAppConfig) => Promise<PublicAppConfig>;
  onUpdateUiPreferences: (prefs: LocalUiPreferences) => void;
  timeMode?: TimeMode;
  timeOfDay?: number;
  onTimeModeChange?: (mode: TimeMode) => void;
  onTimeOfDayChange?: (timeOfDay: number) => void;
}

export function SettingsView({
  config,
  uiPreferences,
  onUpdateConfig,
  onUpdateUiPreferences,
  timeMode = 'realtime',
  timeOfDay = 0.5,
  onTimeModeChange,
  onTimeOfDayChange
}: SettingsViewProps): React.ReactElement {
  const [officeName, setOfficeName] = useState(config?.officeName ?? 'AI Creature Office');
  const [workspaceRoots, setWorkspaceRoots] = useState<string[]>(
    config?.allowedWorkspaceRoots ?? ['./workspaces']
  );
  const [newRootInput, setNewRootInput] = useState('');
  const [maxConcurrentProcesses, setMaxConcurrentProcesses] = useState<number>(
    config?.maxConcurrentProcesses ?? 4
  );
  const [terminalBufferMaxLines, setTerminalBufferMaxLines] = useState<number>(
    config?.terminalBufferMaxLines ?? 1000
  );
  const [defaultAgentModel, setDefaultAgentModel] = useState<string>(
    config?.defaultAgentModel ?? 'mock'
  );
  const [githubTokenInput, setGithubTokenInput] = useState<string>('');

  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!config) return;
    setOfficeName(config.officeName);
    setWorkspaceRoots(config.allowedWorkspaceRoots);
    setMaxConcurrentProcesses(config.maxConcurrentProcesses);
    setTerminalBufferMaxLines(config.terminalBufferMaxLines);
    setDefaultAgentModel(config.defaultAgentModel);
  }, [config]);

  const handleAddWorkspaceRoot = () => {
    const trimmed = newRootInput.trim();
    if (!trimmed) return;
    if (!workspaceRoots.includes(trimmed)) {
      setWorkspaceRoots((prev) => [...prev, trimmed]);
    }
    setNewRootInput('');
  };

  const handleRemoveWorkspaceRoot = (rootToRemove: string) => {
    if (workspaceRoots.length <= 1) {
      setSaveError('At least one allowed workspace root must remain configured.');
      return;
    }
    setWorkspaceRoots((prev) => prev.filter((r) => r !== rootToRemove));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSaving) return;
    if (!syncFormRequiredFieldsOnSubmit(e.currentTarget)) return;

    setIsSaving(true);
    setSaveError(null);
    setSaveSuccess(null);

    try {
      const updates: UpdateAppConfig = {
        officeName: officeName.trim(),
        allowedWorkspaceRoots: workspaceRoots,
        maxConcurrentProcesses: Number(maxConcurrentProcesses),
        terminalBufferMaxLines: Number(terminalBufferMaxLines),
        defaultAgentModel: defaultAgentModel.trim() || 'mock'
      };
      if (githubTokenInput.trim().length > 0) {
        updates.githubToken = githubTokenInput.trim();
      }
      await onUpdateConfig(updates);
      setGithubTokenInput('');
      setSaveSuccess('Office settings saved to SQLite database.');
    } catch (err: unknown) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save configuration');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="dashboard-view" data-testid="settings-view">
      <header className="view-header">
        <div>
          <span className="game-pill game-pill-accent">SYSTEM & GAME SETTINGS</span>
          <h2 className="view-title">Office Configuration & Preferences</h2>
          <p className="view-subtitle">
            Manage allowed workspace roots, process concurrency limits, and visual/audio toggles.
          </p>
        </div>
      </header>

      <div className="settings-grid">
        {/* Backend Persisted Config Form */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          onBlurCapture={handleFormBlurCapture}
          onInput={handleFormInput}
          noValidate
          className="game-card game-form"
          data-testid="settings-config-form"
        >
          <h3>🔒 Authoritative Backend Settings (SQLite)</h3>

          {saveError && (
            <div className="form-alert-error" role="alert" data-testid="settings-error-banner">
              <span aria-hidden="true">❌</span> {saveError}
            </div>
          )}

          {saveSuccess && (
            <div
              className="form-alert-success"
              role="status"
              data-testid="settings-success-banner"
            >
              ✅ {saveSuccess}
            </div>
          )}

          <div className="form-field">
            <label htmlFor="settings-office-name">Office Name *</label>
            <input
              id="settings-office-name"
              type="text"
              className="game-input"
              required
              value={officeName}
              onChange={(e) => setOfficeName(e.target.value)}
              aria-errormessage="settings-office-name-err"
              data-testid="settings-office-name-input"
            />
            <div id="settings-office-name-err" className="field-error-msg">
              <span aria-hidden="true">❌</span> Office name cannot be empty.
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="settings-new-root">Allowed Workspace Directories</label>
            <ul className="workspace-roots-list" data-testid="settings-workspace-roots-list">
              {workspaceRoots.map((root) => (
                <li key={root} className="workspace-root-item">
                  <code>📁 {root}</code>
                  <button
                    type="button"
                    className="game-btn game-btn-xs game-btn-ghost"
                    onClick={() => handleRemoveWorkspaceRoot(root)}
                    disabled={workspaceRoots.length <= 1}
                    data-testid={`remove-workspace-root-${root}`}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
            <div className="workspace-root-add-row">
              <input
                id="settings-new-root"
                type="text"
                className="game-input"
                value={newRootInput}
                onChange={(e) => setNewRootInput(e.target.value)}
                placeholder="Add workspace root (e.g. ./workspaces/sandbox)"
                data-testid="settings-new-root-input"
              />
              <button
                type="button"
                className="game-btn game-btn-secondary"
                onClick={handleAddWorkspaceRoot}
                data-testid="settings-add-root-btn"
              >
                + Add Root
              </button>
            </div>
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label htmlFor="settings-max-processes">
                Max Concurrent Processes (1–32) *
              </label>
              <input
                id="settings-max-processes"
                type="number"
                min={1}
                max={32}
                required
                className="game-input"
                value={maxConcurrentProcesses}
                onChange={(e) => setMaxConcurrentProcesses(Number(e.target.value))}
                data-testid="settings-max-processes-input"
              />
            </div>

            <div className="form-field">
              <label htmlFor="settings-buffer-lines">
                Terminal Buffer Max Lines (100–10000) *
              </label>
              <input
                id="settings-buffer-lines"
                type="number"
                min={100}
                max={10000}
                required
                className="game-input"
                value={terminalBufferMaxLines}
                onChange={(e) => setTerminalBufferMaxLines(Number(e.target.value))}
                data-testid="settings-buffer-lines-input"
              />
            </div>
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label htmlFor="settings-default-model">Default Agent Profile / Model</label>
              <select
                id="settings-default-model"
                className="game-select"
                value={defaultAgentModel}
                onChange={(e) => setDefaultAgentModel(e.target.value)}
                data-testid="settings-default-model-select"
              >
                {APPROVED_PROFILE_IDS.map((pid) => (
                  <option key={pid} value={pid}>
                    {pid}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="settings-github-token">
                GitHub Token (Optional){' '}
                <span className="game-pill game-pill-outline" data-testid="settings-token-status">
                  {config?.hasGithubToken ? '🔒 Configured' : 'Not Set'}
                </span>
              </label>
              <input
                id="settings-github-token"
                type="password"
                className="game-input"
                value={githubTokenInput}
                onChange={(e) => setGithubTokenInput(e.target.value)}
                placeholder={
                  config?.hasGithubToken
                    ? '•••••••••••••••• (Enter new token to replace)'
                    : 'Paste token (never returned in plaintext)'
                }
                autoComplete="off"
                data-testid="settings-github-token-input"
              />
            </div>
          </div>

          <div className="form-actions">
            <button
              type="submit"
              className="game-btn game-btn-primary"
              disabled={isSaving}
              data-testid="settings-save-btn"
            >
              {isSaving ? 'Saving Settings...' : '💾 Save Office Configuration'}
            </button>
          </div>
        </form>

        {/* Local Game Theme & Sound FX Preferences */}
        <div className="game-card settings-local-card" data-testid="settings-local-preferences">
          <h3>🎨 Game Theme & Audio Preferences</h3>
          <p className="muted-text">
            Shared between the 2D Command Dashboard and the 3D Playable Office.
          </p>

          <div className="preference-toggle-group">
            <div className="preference-row">
              <div>
                <strong>Visual Theme Palette</strong>
                <p className="muted-text">
                  Switch between bright Cartoon Daylight and Cozy Night Owl palette.
                </p>
              </div>
              <div className="theme-btn-group">
                <button
                  type="button"
                  className={`game-btn game-btn-sm ${
                    uiPreferences.themeMode === 'daylight-arcade'
                      ? 'game-btn-primary'
                      : 'game-btn-secondary'
                  }`}
                  onClick={() =>
                    onUpdateUiPreferences({
                      ...uiPreferences,
                      themeMode: 'daylight-arcade'
                    })
                  }
                  data-testid="theme-daylight-btn"
                >
                  ☀️ Daylight Arcade
                </button>
                <button
                  type="button"
                  className={`game-btn game-btn-sm ${
                    uiPreferences.themeMode === 'cozy-night'
                      ? 'game-btn-primary'
                      : 'game-btn-secondary'
                  }`}
                  onClick={() =>
                    onUpdateUiPreferences({
                      ...uiPreferences,
                      themeMode: 'cozy-night'
                    })
                  }
                  data-testid="theme-night-btn"
                >
                  🌙 Cozy Night
                </button>
              </div>
            </div>

            {onTimeModeChange && onTimeOfDayChange && (
              <div className="preference-row" data-testid="settings-world-time-row">
                <div>
                  <strong>World Clock &amp; Time of Day</strong>
                  <p className="muted-text">
                    Syncs to your real local time by default. Pick a custom time or cycle mode to
                    preview lighting at any hour.
                  </p>
                </div>
                <div className="world-time-settings-controls">
                  <select
                    className="game-select"
                    value={timeMode}
                    onChange={(e) => onTimeModeChange(e.target.value as TimeMode)}
                    aria-label="World time mode"
                    data-testid="settings-time-mode-select"
                  >
                    <option value="realtime">Real-time (Live)</option>
                    <option value="fixed">Custom / Fixed</option>
                    <option value="accelerated">Accelerated (10m)</option>
                  </select>
                  <input
                    type="time"
                    className="game-input world-time-input"
                    value={formatTimeOfDayClock(timeOfDay)}
                    onChange={(e) => {
                      const parsed = parseClockTimeToTimeOfDay(e.target.value);
                      if (parsed !== null) {
                        onTimeOfDayChange(parsed);
                      }
                    }}
                    aria-label="Custom world time"
                    data-testid="settings-time-input"
                  />
                  {timeMode !== 'realtime' && (
                    <button
                      type="button"
                      className="game-btn game-btn-xs game-btn-secondary"
                      onClick={() => onTimeModeChange('realtime')}
                      data-testid="settings-time-reset-realtime"
                    >
                      ⏱ Reset to Real-time
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="preference-row">
              <div>
                <strong>Game UI Sound Effects</strong>
                <p className="muted-text">
                  Play playful audio cues on task completion and creature interaction.
                </p>
              </div>
              <button
                type="button"
                className={`game-btn game-btn-sm ${
                  uiPreferences.soundEnabled ? 'game-btn-success' : 'game-btn-secondary'
                }`}
                onClick={() =>
                  onUpdateUiPreferences({
                    ...uiPreferences,
                    soundEnabled: !uiPreferences.soundEnabled
                  })
                }
                aria-pressed={uiPreferences.soundEnabled}
                data-testid="toggle-sound-btn"
              >
                {uiPreferences.soundEnabled ? '🔊 Sound FX: ON' : '🔇 Sound FX: OFF'}
              </button>
            </div>

            <div className="preference-row">
              <div>
                <strong>Sound Volume</strong>
                <p className="muted-text">
                  Footsteps, interaction pops, typing ambience and status chimes. Saved on this device.
                </p>
              </div>
              <label className="volume-control">
                <span className="sr-only">Sound volume</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(uiPreferences.soundVolume * 100)}
                  disabled={!uiPreferences.soundEnabled}
                  onChange={(e) =>
                    onUpdateUiPreferences({
                      ...uiPreferences,
                      soundVolume: clampVolume(Number(e.target.value) / 100)
                    })
                  }
                  onPointerUp={() => {
                    soundEngine.setPreferences(uiPreferences);
                    soundEngine.play('activate');
                  }}
                  aria-label="Sound volume"
                  data-testid="sound-volume-slider"
                />
                <output data-testid="sound-volume-value">
                  {Math.round(uiPreferences.soundVolume * 100)}%
                </output>
              </label>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

