import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { clampVolume, type AudioPreferences } from '../audio/soundEngine.js';
import {
  formatTimeOfDayClock,
  parseClockTimeToTimeOfDay,
  resolveDayPhaseLabel,
  type TimeMode,
  type WeatherMode
} from './environmentConfig.js';
import type { PlayerBuffSnapshot } from './navGraph.js';

export interface WorldControlsHudProps {
  sensitivity: number;
  onSensitivityChange: (value: number) => void;
  audio: AudioPreferences;
  onAudioChange?: (audio: AudioPreferences) => void;
  debug: boolean;
  onToggleDebug: () => void;
  timeMode: TimeMode;
  onTimeModeChange: (mode: TimeMode) => void;
  timeOfDay: number;
  onTimeOfDayChange: (value: number) => void;
  weather: WeatherMode;
  onToggleWeather: () => void;
  buffState: PlayerBuffSnapshot;
  /** Automatically dismiss the popover when pointer lock engages or another overlay opens. */
  shouldDismiss?: boolean;
}

function hasNativePopoverSupport(): boolean {
  return (
    typeof HTMLElement !== 'undefined' &&
    Object.hasOwn(HTMLElement.prototype, 'popover')
  );
}

/**
 * Compact bottom-right world HUD pill with an on-demand popover flyout for
 * audio, atmosphere/time, mouse sensitivity, and F3 collider debug controls.
 * Active gameplay buff pills remain visible outside the popover.
 */
export function WorldControlsHud({
  sensitivity,
  onSensitivityChange,
  audio,
  onAudioChange,
  debug,
  onToggleDebug,
  timeMode,
  onTimeModeChange,
  timeOfDay,
  onTimeOfDayChange,
  weather,
  onToggleWeather,
  buffState,
  shouldDismiss = false
}: WorldControlsHudProps): React.ReactElement {
  const reactId = useId();
  const popoverId = `world-controls-popover-${reactId.replace(/:/g, '')}`;
  const anchorName = `--world-controls-trigger-${reactId.replace(/:/g, '')}`;

  const dockRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const nativePopover = hasNativePopoverSupport();

  const closePopover = useCallback(() => {
    const el = popoverRef.current as (HTMLDivElement & { hidePopover?: () => void }) | null;
    if (nativePopover && el && typeof el.hidePopover === 'function') {
      try {
        if (el.matches(':popover-open')) {
          el.hidePopover();
        }
      } catch {
        // Ignore if already hidden
      }
    }
    setIsOpen(false);
  }, [nativePopover]);

  // Dismiss automatically when pointer lock engages or a full overlay opens.
  useEffect(() => {
    if (shouldDismiss && isOpen) {
      closePopover();
    }
  }, [shouldDismiss, isOpen, closePopover]);

  // Lightweight fallback light-dismiss (Escape + outside click) when native Popover API is unavailable.
  useEffect(() => {
    if (nativePopover || !isOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('mousedown', onPointerDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('mousedown', onPointerDown, true);
    };
  }, [nativePopover, isOpen]);

  const handleToggleTriggerClick = () => {
    if (!nativePopover) {
      setIsOpen((prev) => !prev);
    }
  };

  const handleNativeToggle = (e: React.SyntheticEvent<HTMLDivElement>) => {
    const toggleEvent = e.nativeEvent as Event & { newState?: string };
    if (toggleEvent.newState === 'open' || toggleEvent.newState === 'closed') {
      setIsOpen(toggleEvent.newState === 'open');
    }
  };

  const volumePercent = Math.round(audio.soundVolume * 100);
  const sensitivityPercent = Math.round(((sensitivity - 0.0008) / (0.006 - 0.0008)) * 100);
  const clockLabel = formatTimeOfDayClock(timeOfDay);
  const dayPhase = resolveDayPhaseLabel(timeOfDay);
  const skyStatusIcon =
    weather === 'rainy'
      ? '🌧️'
      : dayPhase === 'night'
        ? '🌙'
        : dayPhase === 'dawn'
          ? '🌅'
          : dayPhase === 'sunset'
            ? '🌇'
            : '☀️';

  return (
    <div className="world-hud-dock" ref={dockRef} data-testid="world-hud-dock">
      {/* Active gameplay buffs stay visible directly on the HUD */}
      {(buffState.caffeinated || buffState.sugarRush) && (
        <div className="world-hud-buffs" aria-live="polite">
          {buffState.caffeinated && (
            <span
              className="game-pill world-buff-pill world-buff-caffeinated"
              data-testid="world-caffeinated-badge"
            >
              ☕ Caffeinated +20% ({Math.max(1, Math.ceil(buffState.remainingMs / 1000))}s)
            </span>
          )}
          {buffState.sugarRush && (
            <span
              className="game-pill world-buff-pill world-buff-sugar"
              data-testid="world-sugar-rush-badge"
            >
              {buffState.lastSnack?.emoji ?? '🍬'} {buffState.lastSnack?.label ?? 'Sugar Rush'} +15% (
              {Math.max(1, Math.ceil(buffState.sugarRushRemainingMs / 1000))}s)
            </span>
          )}
        </div>
      )}

      {/* Compact bottom-right corner pill */}
      <div className="world-hud-pill-bar">
        <button
          type="button"
          className={`world-hud-icon-btn ${!audio.soundEnabled ? 'is-muted' : ''}`}
          aria-pressed={!audio.soundEnabled}
          aria-label={audio.soundEnabled ? 'Mute sound' : 'Unmute sound'}
          title={audio.soundEnabled ? 'Mute sound' : 'Unmute sound'}
          onClick={() => onAudioChange?.({ ...audio, soundEnabled: !audio.soundEnabled })}
          data-testid="world-quick-mute"
        >
          {audio.soundEnabled ? '🔊' : '🔇'}
        </button>

        <button
          type="button"
          className={`world-hud-trigger-btn ${isOpen ? 'is-open' : ''}`}
          style={{ anchorName } as React.CSSProperties}
          {...(nativePopover ? { popoverTarget: popoverId } : {})}
          aria-expanded={isOpen}
          aria-controls={popoverId}
          onClick={handleToggleTriggerClick}
          data-testid="world-controls-trigger"
        >
          <span className="world-hud-trigger-status" aria-hidden="true">
            {skyStatusIcon} {clockLabel}
          </span>
          {debug && (
            <span className="world-hud-trigger-tag" title="Physics colliders visible">
              F3
            </span>
          )}
          <span className="world-hud-trigger-label">⚙️</span>
          <span className="sr-only">World controls</span>
        </button>
      </div>

      {/* On-demand World Controls flyout popover */}
      <div
        ref={popoverRef}
        id={popoverId}
        role="region"
        aria-label="World controls"
        className={`world-controls-popover ${!nativePopover && isOpen ? 'is-fallback-open' : ''}`}
        style={{ positionAnchor: anchorName } as React.CSSProperties}
        {...(nativePopover ? { popover: 'auto' as const } : {})}
        onToggle={handleNativeToggle}
        data-testid="world-controls-popover"
        hidden={!nativePopover && !isOpen}
      >
        <div className="world-controls-header">
          <span className="world-controls-title">🎛️ World Controls</span>
          <button
            type="button"
            className="world-controls-close"
            onClick={closePopover}
            aria-label="Close world controls"
            data-testid="world-controls-close"
          >
            ✕
          </button>
        </div>

        {/* Audio Section */}
        <section className="world-controls-section" aria-label="Audio settings">
          <div className="world-controls-section-head">
            <span className="world-controls-section-label">Audio</span>
            <button
              type="button"
              className="game-btn game-btn-xs game-btn-secondary"
              aria-pressed={!audio.soundEnabled}
              onClick={() => onAudioChange?.({ ...audio, soundEnabled: !audio.soundEnabled })}
              data-testid="world-mute-toggle"
            >
              {audio.soundEnabled ? '🔊 Mute' : '🔇 Unmute'}
            </button>
          </div>
          <label className="world-controls-slider-row">
            <span className="world-controls-field-header">
              <span>Volume</span>
              <span className="world-controls-readout">
                {audio.soundEnabled ? `${volumePercent}%` : 'Muted'}
              </span>
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={volumePercent}
              disabled={!audio.soundEnabled}
              onChange={(e) =>
                onAudioChange?.({ ...audio, soundVolume: clampVolume(Number(e.target.value) / 100) })
              }
              aria-label="Sound volume"
              data-testid="world-volume-slider"
            />
          </label>
        </section>

        {/* Atmosphere & Time Section */}
        <section className="world-controls-section" aria-label="Atmosphere and time settings">
          <div className="world-controls-section-head">
            <span className="world-controls-section-label">Atmosphere</span>
            <button
              type="button"
              className="game-btn game-btn-xs game-btn-secondary"
              aria-pressed={weather === 'rainy'}
              onClick={onToggleWeather}
              data-testid="world-weather-toggle"
            >
              {weather === 'rainy' ? '🌧️ Rainy' : '☀️ Clear'}
            </button>
          </div>

          <label className="world-controls-select-row">
            <span>Cycle</span>
            <select
              value={timeMode}
              onChange={(e) => onTimeModeChange(e.target.value as TimeMode)}
              aria-label="Day/night cycle mode"
              data-testid="world-time-mode-select"
            >
              <option value="realtime">Real-time (Live)</option>
              <option value="fixed">Custom / Fixed</option>
              <option value="accelerated">Accelerated (10m)</option>
            </select>
          </label>

          <div className="world-controls-slider-row">
            <span className="world-controls-field-header">
              <span>Time of Day</span>
              <input
                type="time"
                className="world-controls-time-input"
                value={clockLabel}
                onChange={(e) => {
                  const parsed = parseClockTimeToTimeOfDay(e.target.value);
                  if (parsed !== null) {
                    onTimeOfDayChange(parsed);
                  }
                }}
                aria-label="Set exact time of day"
                data-testid="world-time-input"
              />
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={timeOfDay}
              onChange={(e) => onTimeOfDayChange(Number(e.target.value))}
              aria-label="Time of day"
              data-testid="world-time-slider"
            />
          </div>

          {timeMode !== 'realtime' && (
            <button
              type="button"
              className="game-btn game-btn-xs game-btn-secondary world-controls-reset-time-btn"
              onClick={() => onTimeModeChange('realtime')}
              data-testid="world-time-reset-realtime"
            >
              ⏱ Reset to Real-time
            </button>
          )}
        </section>

        {/* Controls & Debug Section */}
        <section className="world-controls-section" aria-label="Controls and debug">
          <div className="world-controls-section-head">
            <span className="world-controls-section-label">Camera &amp; Debug</span>
            <button
              type="button"
              className="game-btn game-btn-xs game-btn-secondary"
              aria-pressed={debug}
              onClick={onToggleDebug}
              data-testid="world-debug-toggle"
            >
              {debug ? '🧱 Colliders: On' : '🧱 Colliders (F3)'}
            </button>
          </div>
          <label className="world-controls-slider-row">
            <span className="world-controls-field-header">
              <span>Mouse Sensitivity</span>
              <span className="world-controls-readout">{sensitivityPercent}%</span>
            </span>
            <input
              type="range"
              min={0.0008}
              max={0.006}
              step={0.0002}
              value={sensitivity}
              onChange={(e) => onSensitivityChange(Number(e.target.value))}
              aria-label="Mouse sensitivity"
            />
          </label>
        </section>
      </div>
    </div>
  );
}
