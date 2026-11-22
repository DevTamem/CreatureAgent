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
  DEFAULT_SOUND_VOLUME,
  calculateTvSpatialVolume,
  BREAKROOM_TV_COORDS,
  isTvSound,
  AMBIENT_SOUND_KINDS,
  AMBIENT_SOUND_ROOM,
  isAmbientSound
} from './soundEngine.js';
import type { AudioContextFactory } from './soundEngine.js';
import {
  loadLocalUiPreferences,
  saveLocalUiPreferences,
  SettingsView,
  UI_PREFS_STORAGE_KEY
} from '../components/settings/SettingsView.js';
import { WorldFallback } from '../world/OfficeWorld.js';

function fakeFactory(log: { oscillators: number; filters?: number; suspended?: number }): AudioContextFactory {
  return () => {
    const param = (initial = 0) => {
      const p = {
        value: initial,
        setValueAtTime: (v: number) => {
          p.value = v;
        },
        exponentialRampToValueAtTime: (v: number) => {
          p.value = v;
        }
      };
      return p;
    };
    const ctx = {
      currentTime: 0,
      state: 'running',
      destination: {},
      suspend: async () => {
        ctx.state = 'suspended';
        if (log.suspended !== undefined) log.suspended += 1;
      },
      resume: async () => {
        ctx.state = 'running';
      },
      createOscillator: () => {
        log.oscillators += 1;
        return {
          type: 'sine',
          frequency: param(440),
          connect: () => undefined,
          start: () => undefined,
          stop: () => undefined
        };
      },
      createGain: () => ({ gain: param(0), connect: () => undefined }),
      createBiquadFilter: () => {
        if (log.filters !== undefined) log.filters += 1;
        return {
          type: 'lowpass',
          frequency: param(20_000),
          Q: param(0.707),
          connect: () => undefined
        };
      }
    };
    return ctx;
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

describe('Phase 19.3: Breakroom TV Spatial Proximity Audio & TV Sound Synthesis', () => {
  it('calculates spatial attenuation curve: 1.0 within 2.5m, logarithmic dropoff, 0.0 at or beyond 9.0m', () => {
    // Within 2.5m: full volume 1.0
    expect(calculateTvSpatialVolume(0)).toBe(1);
    expect(calculateTvSpatialVolume(1.5)).toBe(1);
    expect(calculateTvSpatialVolume(2.5)).toBe(1);

    // Mid-distance: linear/logarithmic attenuation
    expect(calculateTvSpatialVolume(5.75)).toBeCloseTo(0.5, 4);

    // At 9.0m boundary: exactly 0.0
    expect(calculateTvSpatialVolume(9.0)).toBe(0);

    // Beyond 9.0m: clamped to 0.0
    expect(calculateTvSpatialVolume(9.1)).toBe(0);
    expect(calculateTvSpatialVolume(12.0)).toBe(0);
    expect(calculateTvSpatialVolume(25.0)).toBe(0);
  });

  it('calculates spatial volume from 2D coordinates relative to Breakroom TV [5.0, 14.85]', () => {
    const { x: tvX, z: tvZ } = BREAKROOM_TV_COORDS;
    expect(tvX).toBe(5.0);
    expect(tvZ).toBe(14.85);

    // Player right in front of the TV at [5.0, 13.0] (dist = 1.85m <= 2.5m)
    expect(calculateTvSpatialVolume(5.0, 13.0)).toBe(1);

    // Player sitting in Breakroom beanbag at [5.0, 11.4] (dist = 3.45m)
    const beanbagVol = calculateTvSpatialVolume(5.0, 11.4);
    expect(beanbagVol).toBeGreaterThan(0.8);
    expect(beanbagVol).toBeLessThan(1.0);

    // Player at Breakroom North doorway [5.0, 6.0] (dist = 8.85m < 9.0m)
    const doorwayVol = calculateTvSpatialVolume(5.0, 6.0);
    expect(doorwayVol).toBeGreaterThan(0.0);
    expect(doorwayVol).toBeLessThan(0.1);

    // Player outside doorway in hallway [5.0, 5.0] (dist = 9.85m > 9.0m)
    expect(calculateTvSpatialVolume(5.0, 5.0)).toBe(0);

    // Player at Workstation 1 in Main Office [0, 0] (dist = 15.67m > 9.0m)
    expect(calculateTvSpatialVolume(0, 0)).toBe(0);
  });

  it('defines TV audio recipes with specified tones and durations', () => {
    expect(isTvSound('tv_switch')).toBe(true);
    expect(isTvSound('tv_static')).toBe(true);
    expect(isTvSound('tv_news_jingle')).toBe(true);
    expect(isTvSound('tv_lofi_hum')).toBe(true);
    expect(isTvSound('footstep')).toBe(false);

    // tv_switch has tactile relay click tones
    expect(SOUND_RECIPES['tv_switch'].length).toBeGreaterThanOrEqual(1);

    // tv_static lasts 120ms (0.12s)
    const staticMaxDuration = Math.max(
      ...SOUND_RECIPES['tv_static'].map((t) => t.start + t.duration)
    );
    expect(staticMaxDuration).toBeCloseTo(0.12, 2);

    // tv_news_jingle has upbeat 4-note synthesizer chime
    expect(SOUND_RECIPES['tv_news_jingle']).toHaveLength(4);

    // tv_lofi_hum has warm low-frequency drone (all frequencies <= 200 Hz)
    expect(SOUND_RECIPES['tv_lofi_hum'].length).toBeGreaterThanOrEqual(2);
    for (const tone of SOUND_RECIPES['tv_lofi_hum']) {
      expect(tone.freq).toBeLessThanOrEqual(200);
    }
  });

  it('routes TV sounds through dedicated tvGain node and modulates volume via Web Audio GainNode', () => {
    const log = { oscillators: 0 };
    const engine = new SoundEngine(fakeFactory(log));
    const tvGainNode = engine.getTvGainNode();
    expect(tvGainNode).not.toBeNull();

    // Default: TV on, spatial volume 1.0 -> gain is 1.0
    engine.setTvChannel('cctv', true);
    engine.setTvSpatialVolume(1.0);
    expect(tvGainNode!.gain.value).toBe(1.0);

    // Moving away attenuates tvGain.gain.value
    engine.setTvSpatialVolume(0.5);
    expect(tvGainNode!.gain.value).toBe(0.5);

    // Beyond 9m (distance > 9.0m) sets tvGain to 0.0 and halts scheduling
    engine.setTvSpatialVolume(0.0);
    expect(tvGainNode!.gain.value).toBe(0.0);
    expect(engine.play('tv_switch')).toBe(false);
    expect(engine.play('tv_lofi_hum')).toBe(false);
  });

  it('instantly halts and mutes TV audio when switching to Standby (channel === "off")', () => {
    const log = { oscillators: 0 };
    let t = 1000;
    const engine = new SoundEngine(fakeFactory(log), () => t);
    const tvGainNode = engine.getTvGainNode();

    engine.setTvChannel('lofi', true);
    engine.setTvSpatialVolume(1.0);
    expect(tvGainNode!.gain.value).toBe(1.0);
    expect(engine.play('tv_lofi_hum')).toBe(true);

    // Switch to Standby
    t += 500;
    engine.setTvChannel('off', false);
    expect(engine.isTvPoweredOn()).toBe(false);
    expect(tvGainNode!.gain.value).toBe(0.0);

    // TV audio cannot be scheduled while in standby
    expect(engine.play('tv_lofi_hum')).toBe(false);
    expect(engine.play('tv_news_jingle')).toBe(false);

    // Restoring active channel restores tvGain to spatial volume
    t += 500;
    engine.setTvChannel('news', true);
    expect(engine.isTvPoweredOn()).toBe(true);
    expect(tvGainNode!.gain.value).toBe(1.0);
    expect(engine.play('tv_news_jingle')).toBe(true);
  });

  it('mutes TV audio immediately when global mute is toggled', () => {
    const log = { oscillators: 0 };
    let t = 1000;
    const engine = new SoundEngine(fakeFactory(log), () => t);
    const tvGainNode = engine.getTvGainNode();

    engine.setTvChannel('cctv', true);
    engine.setTvSpatialVolume(1.0);
    expect(tvGainNode!.gain.value).toBe(1.0);

    // Toggle global mute
    engine.setPreferences({ soundEnabled: false, soundVolume: 1.0 });
    expect(tvGainNode!.gain.value).toBe(0.0);
    expect(engine.play('tv_switch')).toBe(false);
    expect(engine.play('tv_static')).toBe(false);

    // Unmute restores gain
    t += 500;
    engine.setPreferences({ soundEnabled: true, soundVolume: 0.8 });
    expect(tvGainNode!.gain.value).toBe(1.0);
    expect(engine.play('tv_switch')).toBe(true);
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

describe('Phase 20.2: Room-Specific Ambient Loops, BiquadFilterNode Routing & Global Mute Compliance', () => {
  it('defines procedural recipes for all 4 room-specific ambient loops', () => {
    expect(AMBIENT_SOUND_KINDS).toEqual([
      'ambient_server',
      'ambient_breakroom',
      'ambient_conference',
      'ambient_patio'
    ]);
    for (const kind of AMBIENT_SOUND_KINDS) {
      expect(isAmbientSound(kind)).toBe(true);
      expect(SOUND_RECIPES[kind].length).toBeGreaterThanOrEqual(2);
    }
    expect(isAmbientSound('footstep')).toBe(false);
    expect(AMBIENT_SOUND_ROOM.ambient_server).toBe('server');
    expect(AMBIENT_SOUND_ROOM.ambient_breakroom).toBe('breakroom');
    expect(AMBIENT_SOUND_ROOM.ambient_conference).toBe('conference');
    expect(AMBIENT_SOUND_ROOM.ambient_patio).toBe('patio');

    // Server Room includes deep 60 Hz transformer hum
    expect(SOUND_RECIPES.ambient_server.some((t) => t.freq === 60)).toBe(true);
  });

  it('creates BiquadFilterNode low-pass chains for each room and modulates cutoff across room boundaries', () => {
    const log = { oscillators: 0, filters: 0, suspended: 0 };
    const t = 1000;
    const engine = new SoundEngine(fakeFactory(log), () => t);

    // Trigger node creation and start in Main Office [0, 0]
    expect(engine.updatePlayerPosition(0, 0)).toBe('main');
    const serverFilter = engine.getRoomFilterNode('server');
    const mainFilter = engine.getRoomFilterNode('main');
    expect(serverFilter).not.toBeNull();
    expect(mainFilter).not.toBeNull();
    expect(log.filters).toBe(5);

    // While player is in Main Office: main filter is 20,000 Hz, server filter is < 600 Hz (500 Hz)
    expect(mainFilter!.frequency.value).toBe(20_000);
    expect(serverFilter!.frequency.value).toBe(500);
    expect(serverFilter!.frequency.value).toBeLessThan(600);

    // Move player into Server Room [13, 0, -3]: server filter opens to 20,000 Hz, main drops to 500 Hz
    expect(engine.updatePlayerPosition(13, 0, -3)).toBe('server');
    expect(serverFilter!.frequency.value).toBe(20_000);
    expect(mainFilter!.frequency.value).toBe(500);
    expect(engine.getRoomAttenuationDb('server')).toBe(0);
    expect(engine.getRoomAttenuationDb('main')).toBe(-10);
    expect(engine.getRoomAttenuationDb('conference')).toBe(-14);
  });

  it('starts ambient loops and silences all ambient loop and room gain nodes instantly on global mute or tab hide', () => {
    const log = { oscillators: 0, filters: 0, suspended: 0 };
    let t = 1000;
    const engine = new SoundEngine(fakeFactory(log), () => t);

    expect(engine.startAmbientLoops()).toBe(true);
    expect(engine.isAmbientLoopsActive()).toBe(true);
    expect(log.oscillators).toBeGreaterThan(0);

    for (const kind of AMBIENT_SOUND_KINDS) {
      const loopGain = engine.getAmbientLoopGainNode(kind);
      expect(loopGain).not.toBeNull();
      expect(loopGain!.gain.value).toBe(1);
    }

    // Global mute silences all ambient loop gain nodes and room attenuation gain nodes immediately
    engine.setPreferences({ soundEnabled: false, soundVolume: 0.8 });
    expect(engine.isAmbientLoopsActive()).toBe(false);
    for (const kind of AMBIENT_SOUND_KINDS) {
      const loopGain = engine.getAmbientLoopGainNode(kind);
      expect(loopGain!.gain.value).toBe(0);
    }
    const serverNodes = engine.getRoomAcousticNodes('server');
    expect(serverNodes!.attenuationGain.gain.value).toBe(0);
    expect(serverNodes!.distanceGain.gain.value).toBe(0);

    // Unmute restores ambient loop gains
    t += 500;
    engine.setPreferences({ soundEnabled: true, soundVolume: 0.8 });
    for (const kind of AMBIENT_SOUND_KINDS) {
      const loopGain = engine.getAmbientLoopGainNode(kind);
      expect(loopGain!.gain.value).toBe(1);
    }

    // Switching browser tabs (tabHidden = true) halts and mutes immediately
    engine.setTabHidden(true);
    expect(engine.isTabHidden()).toBe(true);
    for (const kind of AMBIENT_SOUND_KINDS) {
      const loopGain = engine.getAmbientLoopGainNode(kind);
      expect(loopGain!.gain.value).toBe(0);
    }
    expect( engine.play('ambient_server') ).toBe(false);

    // Returning to tab restores playback
    t += 500;
    engine.setTabHidden(false);
    expect(engine.play('ambient_server')).toBe(true);
  });
});


