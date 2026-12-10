// @vitest-environment jsdom
import React, { Suspense } from 'react';
import { describe, it, expect } from 'vitest';
import { createRoot, extend, act } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import * as THREE from 'three';
import {
  ACCELERATED_CYCLE_MS,
  CEILING_PENDANTS,
  computeTimeOfDay,
  dateFromTimeOfDay,
  formatTimeOfDayClock,
  lerpHexColor,
  normalizeTimeOfDay,
  parseClockTimeToTimeOfDay,
  parseHexColor,
  sampleAtmosphere
} from './environmentConfig.js';
import { stepRainAudioBlend, stepTimeOfDay, useDayNightCycle } from './useDayNightCycle.js';
import { render, fireEvent, cleanup } from '@testing-library/react';
import {
  RAIN_STREAK_COUNT,
  WINDOW_RAIN_FRAGMENT_SHADER,
  WINDOW_RAIN_VERTEX_SHADER,
  buildRainStreakSeeds,
  computeRainStreakY
} from './WeatherLayer.js';
import { RAIN_LOOP_TRACK, SoundEngine } from '../audio/soundEngine.js';
import { Room } from './Room.js';

extend(THREE as unknown as Parameters<typeof extend>[0]);

function makeMockRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
  return {
    domElement: canvas,
    shadowMap: { enabled: false, type: THREE.PCFSoftShadowMap },
    setSize: () => {},
    setPixelRatio: () => {},
    getDrawingBufferSize: (target: { set: (x: number, y: number) => unknown }) => target.set(800, 600),
    setClearAlpha: () => {},
    render: () => {},
    dispose: () => {},
    xr: {
      enabled: false,
      isPresenting: false,
      addEventListener: () => {},
      removeEventListener: () => {}
    }
  } as unknown as THREE.WebGLRenderer;
}

describe('Phase 18.2 — Day/Night Cycle & Dynamic Weather Shaders', () => {
  it('sampleAtmosphere(0.5) returns exact daytime sun intensity and off ceiling lights', () => {
    const noon = sampleAtmosphere(0.5);
    expect(noon.timeOfDay).toBe(0.5);
    expect(noon.phaseLabel).toBe('noon');
    expect(noon.skyColor).toBe('#8ecae6');
    expect(noon.sunColor).toBe('#ffe2b0');
    expect(noon.sunIntensity).toBe(1.9);
    expect(noon.ambientColor).toBe('#fff1d6');
    expect(noon.ambientIntensity).toBe(0.75);
    expect(noon.ceilingLightIntensity).toBe(0.0);
  });

  it('sampleAtmosphere(0.75) returns sunset/twilight sun angle (15°) and warm ceiling glow (0.6)', () => {
    const sunset = sampleAtmosphere(0.75);
    expect(sunset.timeOfDay).toBe(0.75);
    expect(sunset.phaseLabel).toBe('sunset');
    expect(sunset.skyColor).toBe('#4a2840');
    expect(sunset.horizonColor).toBe('#f77f00');
    expect(sunset.sunColor).toBe('#ff7b00');
    expect(sunset.sunElevationDeg).toBe(15);
    expect(sunset.sunIntensity).toBe(1.4);
    expect(sunset.ceilingLightIntensity).toBe(0.6);
  });

  it('sampleAtmosphere(0.0) returns night moon parameters and ceiling lights active', () => {
    const night = sampleAtmosphere(0.0);
    expect(night.timeOfDay).toBe(0.0);
    expect(night.phaseLabel).toBe('night');
    expect(night.skyColor).toBe('#0b091a');
    expect(night.sunColor).toBe('#3a506b');
    expect(night.sunIntensity).toBe(0.35);
    expect(night.ceilingLightColor).toBe('#ffd166');
    expect(night.ceilingLightIntensity).toBe(1.4);
  });

  it('wraps seamlessly when timeOfDay crosses 1.0 -> 0.0 without numerical discontinuous jumps', () => {
    const atOne = sampleAtmosphere(1.0);
    const atZero = sampleAtmosphere(0.0);
    expect(atOne).toEqual(atZero);

    const beforeWrap = sampleAtmosphere(0.999);
    const afterWrap = sampleAtmosphere(0.001);

    expect(Math.abs(beforeWrap.sunIntensity - afterWrap.sunIntensity)).toBeLessThan(0.02);
    expect(Math.abs(beforeWrap.ambientIntensity - afterWrap.ambientIntensity)).toBeLessThan(0.01);
    expect(
      Math.abs(beforeWrap.ceilingLightIntensity - afterWrap.ceilingLightIntensity)
    ).toBeLessThan(0.02);

    // 3D sun/moon position must also wrap continuously across 1.0 -> 0.0
    const dist = Math.hypot(
      beforeWrap.sunPosition[0] - afterWrap.sunPosition[0],
      beforeWrap.sunPosition[1] - afterWrap.sunPosition[1],
      beforeWrap.sunPosition[2] - afterWrap.sunPosition[2]
    );
    expect(dist).toBeLessThan(0.25);

    // Sky RGB channels should differ by at most 2/255 across the midnight boundary
    const rgbBefore = parseHexColor(beforeWrap.skyColor);
    const rgbAfter = parseHexColor(afterWrap.skyColor);
    expect(Math.abs(rgbBefore[0] - rgbAfter[0])).toBeLessThanOrEqual(2);
    expect(Math.abs(rgbBefore[1] - rgbAfter[1])).toBeLessThanOrEqual(2);
    expect(Math.abs(rgbBefore[2] - rgbAfter[2])).toBeLessThanOrEqual(2);
  });

  it('normalizes time values, formats 24h clock, and interpolates hex colors accurately', () => {
    expect(normalizeTimeOfDay(-0.25)).toBeCloseTo(0.75, 5);
    expect(normalizeTimeOfDay(1.25)).toBeCloseTo(0.25, 5);
    expect(normalizeTimeOfDay(Number.NaN)).toBe(0.5);

    expect(formatTimeOfDayClock(0.0)).toBe('00:00');
    expect(formatTimeOfDayClock(0.5)).toBe('12:00');
    expect(formatTimeOfDayClock(0.75)).toBe('18:00');

    expect(lerpHexColor('#000000', '#ffffff', 0.5)).toBe('#808080');
  });

  it('computes and steps timeOfDay across fixed, accelerated (10m cycle), and realtime modes', () => {
    expect(computeTimeOfDay('fixed', 123456, 0.75)).toBe(0.75);
    expect(computeTimeOfDay('accelerated', ACCELERATED_CYCLE_MS * 0.5)).toBeCloseTo(0.5, 5);

    // 150 seconds is 1/4 of a 10-minute (600s) accelerated cycle
    const stepped = stepTimeOfDay(0.5, 'accelerated', 150);
    expect(stepped).toBeCloseTo(0.75, 5);

    // Realtime mode maps local midnight + 6 hours to 0.25
    const localMorning = new Date(2026, 10, 18, 6, 0, 0, 0).getTime();
    expect(computeTimeOfDay('realtime', localMorning)).toBeCloseTo(0.25, 5);

    // Parsing HH:MM strings and converting normalized timeOfDay to Date
    expect(parseClockTimeToTimeOfDay('00:00')).toBeCloseTo(0, 6);
    expect(parseClockTimeToTimeOfDay('06:00')).toBeCloseTo(0.25, 6);
    expect(parseClockTimeToTimeOfDay('12:00')).toBeCloseTo(0.5, 6);
    expect(parseClockTimeToTimeOfDay('18:30')).toBeCloseTo((18 * 60 + 30) / (24 * 60), 6);
    expect(parseClockTimeToTimeOfDay('25:00')).toBeNull();
    expect(parseClockTimeToTimeOfDay('12:60')).toBeNull();
    expect(parseClockTimeToTimeOfDay('not-a-time')).toBeNull();

    const baseDate = new Date(2026, 11, 10, 0, 0, 0, 0);
    const derived = dateFromTimeOfDay(0.75, baseDate);
    expect(derived.getFullYear()).toBe(2026);
    expect(derived.getMonth()).toBe(11);
    expect(derived.getDate()).toBe(10);
    expect(derived.getHours()).toBe(18);
    expect(derived.getMinutes()).toBe(0);

    // Every HH:MM minute of the day round-trips accurately without floating-point off-by-one
    for (let m = 0; m < 24 * 60; m++) {
      const hh = Math.floor(m / 60).toString().padStart(2, '0');
      const mm = (m % 60).toString().padStart(2, '0');
      const label = `${hh}:${mm}`;
      const parsed = parseClockTimeToTimeOfDay(label);
      expect(parsed).not.toBeNull();
      expect(formatTimeOfDayClock(parsed!)).toBe(label);
    }
  });

  it('useDayNightCycle defaults to realtime local clock and allows switching to custom time and back', () => {
    let fakeNowMs = new Date(2026, 11, 10, 9, 0, 0, 0).getTime();

    function CycleHarness(): React.JSX.Element {
      const cycle = useDayNightCycle({ now: () => fakeNowMs });
      return React.createElement(
        'div',
        null,
        React.createElement('span', { 'data-testid': 'mode' }, cycle.mode),
        React.createElement('span', { 'data-testid': 'clock' }, formatTimeOfDayClock(cycle.timeOfDay)),
        React.createElement(
          'button',
          { type: 'button', 'data-testid': 'set-sunset', onClick: () => cycle.setTimeOfDay(0.75) },
          'Sunset'
        ),
        React.createElement(
          'button',
          { type: 'button', 'data-testid': 'set-realtime', onClick: () => cycle.setMode('realtime') },
          'Realtime'
        )
      );
    }

    const { getByTestId } = render(React.createElement(CycleHarness));
    expect(getByTestId('mode').textContent).toBe('realtime');
    expect(getByTestId('clock').textContent).toBe('09:00');

    // User changes the time -> switches to fixed mode at 18:00
    fireEvent.click(getByTestId('set-sunset'));
    expect(getByTestId('mode').textContent).toBe('fixed');
    expect(getByTestId('clock').textContent).toBe('18:00');

    // Advance real clock and switch back to realtime -> snaps to live time
    fakeNowMs = new Date(2026, 11, 10, 21, 30, 0, 0).getTime();
    fireEvent.click(getByTestId('set-realtime'));
    expect(getByTestId('mode').textContent).toBe('realtime');
    expect(getByTestId('clock').textContent).toBe('21:30');

    cleanup();
  });

  it('generates 250 rain streaks, updates falling positions, and fades rain_loop.mp3 audio blend', () => {
    const seeds = buildRainStreakSeeds();
    expect(seeds).toHaveLength(RAIN_STREAK_COUNT);
    expect(RAIN_STREAK_COUNT).toBe(250);

    const first = seeds[0]!;
    const y0 = computeRainStreakY(first, 0);
    const y1 = computeRainStreakY(first, 0.1);
    expect(y0).toBeGreaterThanOrEqual(0.2);
    expect(y0).toBeLessThanOrEqual(5.4);
    expect(y1).not.toBe(y0);

    expect(WINDOW_RAIN_VERTEX_SHADER).toContain('varying vec2 vUv');
    expect(WINDOW_RAIN_FRAGMENT_SHADER).toContain('uRainIntensity');

    let blend = 0;
    for (let i = 0; i < 10; i++) {
      blend = stepRainAudioBlend(blend, 'rainy', 0.2);
    }
    expect(blend).toBe(1);

    const engine = new SoundEngine(() => null);
    engine.setRainLoopVolume(blend, RAIN_LOOP_TRACK);
    expect(engine.getRainLoopVolume()).toBe(1);
    expect(engine.getRainLoopTrack()).toBe('rain_loop.mp3');

    for (let i = 0; i < 10; i++) {
      blend = stepRainAudioBlend(blend, 'clear', 0.2);
    }
    expect(blend).toBe(0);
  });

  it('mounts ceiling pendant lights and WeatherLayer in the R3F scene across day/night and clear/rainy states', async () => {
    const canvas = document.createElement('canvas');
    const root = createRoot(canvas);
    const scene = new THREE.Scene();

    await root.configure({
      gl: makeMockRenderer(canvas),
      scene,
      size: { width: 800, height: 600, top: 0, left: 0 },
      frameloop: 'never'
    });

    // 1. Render at Noon (0.5) with Clear weather
    const noonAtmosphere = sampleAtmosphere(0.5);
    await act(async () => {
      root.render(
        React.createElement(
          Suspense,
          { fallback: null },
          React.createElement(Physics, {
            gravity: [0, -12, 0],
            debug: false,
            timeStep: 'vary',
            children: React.createElement(Room, { atmosphere: noonAtmosphere, weather: 'clear' })
          })
        )
      );
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 220));
    });

    const pendantsAtNoon = scene.getObjectByName('world-ceiling-pendants');
    expect(pendantsAtNoon?.userData).toMatchObject({
      intensity: 0,
      active: false
    });
    const weatherAtNoon = scene.getObjectByName('world-weather-layer');
    expect(weatherAtNoon?.userData).toMatchObject({
      weather: 'clear',
      rainStreakCount: 250,
      active: false
    });

    // 2. Scrub to Neon Night (0.0) and toggle weather to Rainy
    const nightAtmosphere = sampleAtmosphere(0.0);
    await act(async () => {
      root.render(
        React.createElement(
          Suspense,
          { fallback: null },
          React.createElement(Physics, {
            gravity: [0, -12, 0],
            debug: false,
            timeStep: 'vary',
            children: React.createElement(Room, { atmosphere: nightAtmosphere, weather: 'rainy' })
          })
        )
      );
    });

    const pendantsAtNight = scene.getObjectByName('world-ceiling-pendants');
    expect(pendantsAtNight?.userData).toMatchObject({
      intensity: 1.4,
      active: true
    });
    for (const pendant of CEILING_PENDANTS) {
      const node = scene.getObjectByName(`world-pendant-${pendant.id}`);
      expect(node?.userData).toMatchObject({
        pendantId: pendant.id,
        active: true,
        intensity: 1.4
      });
    }

    const weatherAtNight = scene.getObjectByName('world-weather-layer');
    expect(weatherAtNight?.userData).toMatchObject({
      weather: 'rainy',
      rainStreakCount: 250,
      active: true
    });
    const rainMesh = scene.getObjectByName('world-rain-instanced-mesh');
    expect(rainMesh?.userData).toMatchObject({
      count: 250,
      visible: true
    });

    root.unmount();
  });
});
