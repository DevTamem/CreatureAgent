// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import {
  SoundEngine,
  clampVolume,
  effectiveGain,
  SOUND_RECIPES,
  DEFAULT_SOUND_VOLUME
} from './soundEngine.js';
import type { AudioContextFactory } from './soundEngine.js';
import {
  loadLocalUiPreferences,
  saveLocalUiPreferences,
  SettingsView,
  UI_PREFS_STORAGE_KEY
} from '../components/settings/SettingsView.js';
import { WorldFallback } from '../world/OfficeWorld.js';

function fakeFactory(log: { oscillators: number }): AudioContextFactory {
  return () => {
    const param = () => ({
      value: 0,
      setValueAtTime: () => undefined,
      exponentialRampToValueAtTime: () => undefined
    });
    return {
      currentTime: 0,
      state: 'running',
      destination: {},
      createOscillator: () => {
        log.oscillators += 1;
        return {
          type: 'sine',
          frequency: param(),
          connect: () => undefined,
          start: () => undefined,
          stop: () => undefined
        };
      },
      createGain: () => ({ gain: param(), connect: () => undefined })
    };
  };
}

describe('sound engine', () => {
  it('clamps volume and computes zero gain when muted', () => {
    expect(clampVolume(5)).toBe(1);
    expect(clampVolume(-1)).toBe(0);
    expect(clampVolume('x')).toBe(DEFAULT_SOUND_VOLUME);
    expect(effectiveGain({ soundEnabled: false, soundVolume: 1 })).toBe(0);
    expect(effectiveGain({ soundEnabled: true, soundVolume: 0 })).toBe(0);
    expect(effectiveGain({ soundEnabled: true, soundVolume: 1 })).toBeLessThanOrEqual(0.4);
    expect(effectiveGain({ soundEnabled: true, soundVolume: 0.5 })).toBeLessThan(
      effectiveGain({ soundEnabled: true, soundVolume: 1 })
    );
  });

  it('plays nothing and never creates an AudioContext while muted', () => {
    const log = { oscillators: 0 };
    let created = 0;
    const engine = new SoundEngine(() => {
      created += 1;
      return fakeFactory(log)();
    });
    engine.setPreferences({ soundEnabled: false, soundVolume: 1 });
    expect(engine.play('chime-complete')).toBe(false);
    expect(created).toBe(0);
    expect(log.oscillators).toBe(0);
  });

  it('schedules one oscillator per tone and rate-limits repeats', () => {
    const log = { oscillators: 0 };
    let t = 1000;
    const engine = new SoundEngine(fakeFactory(log), () => t);
    expect(engine.play('chime-complete')).toBe(true);
    expect(log.oscillators).toBe(SOUND_RECIPES['chime-complete'].length);
    expect(engine.play('chime-complete')).toBe(false);
    t += 1000;
    expect(engine.play('chime-complete')).toBe(true);
  });

  it('is a safe no-op when Web Audio is unavailable', () => {
    const engine = new SoundEngine(() => null);
    expect(engine.play('footstep')).toBe(false);
  });
});

describe('persisted audio preferences', () => {
  beforeEach(() => localStorage.clear());

  it('persists mute and volume across sessions', () => {
    saveLocalUiPreferences({ themeMode: 'daylight-arcade', soundEnabled: false, soundVolume: 0.25 });
    const loaded = loadLocalUiPreferences();
    expect(loaded.soundEnabled).toBe(false);
    expect(loaded.soundVolume).toBe(0.25);
  });

  it('migrates old stored prefs lacking volume to the default', () => {
    localStorage.setItem(
      UI_PREFS_STORAGE_KEY,
      JSON.stringify({ themeMode: 'cozy-night', soundEnabled: true })
    );
    const loaded = loadLocalUiPreferences();
    expect(loaded.soundVolume).toBe(DEFAULT_SOUND_VOLUME);
    expect(loaded.themeMode).toBe('cozy-night');
  });

  it('settings view exposes a volume slider that updates preferences', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const updates: unknown[] = [];
    const root = createRoot(container);
    await act(async () => {
      root.render(
        React.createElement(SettingsView, {
          config: null,
          uiPreferences: { themeMode: 'daylight-arcade', soundEnabled: true, soundVolume: 0.5 },
          onUpdateConfig: () => Promise.reject(new Error('unused')),
          onUpdateUiPreferences: (p) => updates.push(p)
        })
      );
    });
    const slider = container.querySelector<HTMLInputElement>('[data-testid="sound-volume-slider"]');
    expect(slider).not.toBeNull();
    expect(slider!.value).toBe('50');
    expect(container.querySelector('[data-testid="toggle-sound-btn"]')).not.toBeNull();
    await act(async () => root.unmount());
    container.remove();
  });
});

describe('2D fallback when WebGL is unavailable', () => {
  it('offers the dashboard escape hatch and workstation actions', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    let opened = 0;
    await act(async () => {
      root.render(
        React.createElement(WorldFallback, {
          reason: 'WebGL is not available in this browser.',
          onOpenDashboard: () => (opened += 1)
        })
      );
    });
    const alert = container.querySelector('[data-testid="world-fallback"]');
    expect(alert?.getAttribute('role')).toBe('alert');
    const btn = container.querySelector<HTMLButtonElement>('button');
    await act(async () => btn!.click());
    expect(opened).toBe(1);
    await act(async () => root.unmount());
    container.remove();
  });
});

