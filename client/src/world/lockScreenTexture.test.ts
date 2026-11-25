// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import {
  formatLockScreenDateTime,
  resolveLockScreenTheme,
  drawLockScreenBackground,
  renderLockScreenHud,
  renderLockScreenToContext,
  createLockScreenTexture,
  getSafeLockScreenContext,
  LOCK_SCREEN_THEMES,
  LOCK_SCREEN_CANVAS_WIDTH,
  LOCK_SCREEN_CANVAS_HEIGHT,
  type LockScreenBackgroundTheme
} from './lockScreenTexture.js';

describe('Lock Screen Texture Engine', () => {
  describe('formatLockScreenDateTime', () => {
    it('correctly pads single-digit hours, minutes, and seconds', () => {
      // 09:05:07 AM
      const d = new Date(2026, 10, 26, 9, 5, 7);
      const res = formatLockScreenDateTime(d);

      expect(res.timeStr).toBe('09:05');
      expect(res.hours).toBe(9);
      expect(res.minutes).toBe(5);
      expect(res.seconds).toBe(7);
      expect(res.period).toBe('AM');
      expect(typeof res.dateStr).toBe('string');
      expect(res.dateStr.length).toBeGreaterThan(0);
    });

    it('correctly handles afternoon/evening hours and PM period', () => {
      // 18:42:30 PM
      const d = new Date(2026, 10, 26, 18, 42, 30);
      const res = formatLockScreenDateTime(d);

      expect(res.timeStr).toBe('18:42');
      expect(res.hours).toBe(18);
      expect(res.minutes).toBe(42);
      expect(res.seconds).toBe(30);
      expect(res.period).toBe('PM');
    });

    it('defaults to current date when called without arguments', () => {
      const now = new Date();
      const res = formatLockScreenDateTime();

      expect(res.hours).toBe(now.getHours());
      expect(res.minutes).toBe(now.getMinutes());
      expect(res.timeStr).toMatch(/^\d{2}:\d{2}$/);
    });
  });

  describe('resolveLockScreenTheme', () => {
    it('deterministically distributes different themes across numbered desks', () => {
      const theme1 = resolveLockScreenTheme('desk-1');
      const theme2 = resolveLockScreenTheme('desk-2');
      const theme3 = resolveLockScreenTheme('desk-3');
      const theme4 = resolveLockScreenTheme('desk-4');
      const theme5 = resolveLockScreenTheme('desk-5');
      const theme6 = resolveLockScreenTheme('desk-6');
      const theme7 = resolveLockScreenTheme('desk-7');

      expect(theme1).toBe('mountain_sunset');
      expect(theme2).toBe('cyberpunk_grid');
      expect(theme3).toBe('aurora_borealis');
      expect(theme4).toBe('deep_space');
      expect(theme5).toBe('ocean_twilight');
      expect(theme6).toBe('matrix_rain');
      expect(theme7).toBe('minimal_gradient');

      // Verify they are distinct
      const set = new Set([theme1, theme2, theme3, theme4, theme5, theme6, theme7]);
      expect(set.size).toBe(7);
    });

    it('wraps around modulo for higher desk numbers', () => {
      expect(resolveLockScreenTheme('desk-8')).toBe('mountain_sunset');
      expect(resolveLockScreenTheme('desk-9')).toBe('cyberpunk_grid');
    });

    it('respects valid theme override', () => {
      expect(resolveLockScreenTheme('desk-1', 'aurora_borealis')).toBe('aurora_borealis');
      expect(resolveLockScreenTheme('desk-2', 'matrix_rain')).toBe('matrix_rain');
    });

    it('falls back to mountain_sunset for empty or null deskId without override', () => {
      expect(resolveLockScreenTheme(null)).toBe('mountain_sunset');
      expect(resolveLockScreenTheme(undefined)).toBe('mountain_sunset');
    });

    it('hashes non-numeric desk IDs consistently', () => {
      const themeA = resolveLockScreenTheme('custom-front-desk');
      const themeB = resolveLockScreenTheme('custom-front-desk');
      expect(themeA).toBe(themeB);
      expect((LOCK_SCREEN_THEMES as readonly string[]).includes(themeA)).toBe(true);
    });
  });

  describe('Background Painters & HUD Rendering', () => {
    it('successfully draws every procedural theme onto a canvas context without throwing', () => {
      const canvas = document.createElement('canvas');
      canvas.width = LOCK_SCREEN_CANVAS_WIDTH;
      canvas.height = LOCK_SCREEN_CANVAS_HEIGHT;
      const ctx = getSafeLockScreenContext(canvas);

      for (const theme of LOCK_SCREEN_THEMES) {
        expect(() => {
          drawLockScreenBackground(ctx, theme, LOCK_SCREEN_CANVAS_WIDTH, LOCK_SCREEN_CANVAS_HEIGHT);
        }).not.toThrow();
      }
    });

    it('renders the lock screen HUD (padlock, digital time, date, status) without throwing', () => {
      const canvas = document.createElement('canvas');
      canvas.width = LOCK_SCREEN_CANVAS_WIDTH;
      canvas.height = LOCK_SCREEN_CANVAS_HEIGHT;
      const ctx = getSafeLockScreenContext(canvas);

      const testDate = new Date(2026, 10, 26, 14, 30, 0);
      const res = renderLockScreenHud(ctx, testDate, LOCK_SCREEN_CANVAS_WIDTH, LOCK_SCREEN_CANVAS_HEIGHT);

      expect(res.timeStr).toBe('14:30');
      expect(res.period).toBe('PM');
    });

    it('renders the full lock screen composite to context and returns formatted time', () => {
      const canvas = document.createElement('canvas');
      canvas.width = LOCK_SCREEN_CANVAS_WIDTH;
      canvas.height = LOCK_SCREEN_CANVAS_HEIGHT;
      const ctx = getSafeLockScreenContext(canvas);

      const testDate = new Date(2026, 10, 26, 8, 15, 45);
      const res = renderLockScreenToContext(
        ctx,
        'cyberpunk_grid',
        testDate,
        LOCK_SCREEN_CANVAS_WIDTH,
        LOCK_SCREEN_CANVAS_HEIGHT
      );

      expect(res.timeStr).toBe('08:15');
      expect(res.period).toBe('AM');
    });
  });

  describe('LockScreenTextureManager', () => {
    it('creates an offscreen canvas and THREE.CanvasTexture on instantiation', () => {
      const manager = createLockScreenTexture('aurora_borealis');

      expect(manager.canvas.width).toBe(LOCK_SCREEN_CANVAS_WIDTH);
      expect(manager.canvas.height).toBe(LOCK_SCREEN_CANVAS_HEIGHT);
      expect(manager.texture).toBeInstanceOf(THREE.CanvasTexture);
      expect(manager.getTheme()).toBe('aurora_borealis');
      expect(manager.isDisposed()).toBe(false);

      manager.dispose();
      expect(manager.isDisposed()).toBe(true);
    });

    it('ticks and updates the texture on time advance', () => {
      const manager = createLockScreenTexture('mountain_sunset');
      const d1 = new Date(2026, 10, 26, 10, 0, 0);
      const d2 = new Date(2026, 10, 26, 10, 0, 1);

      // Same time does not force redraw
      manager.tick(d1);
      const updatedSame = manager.tick(d1);
      expect(updatedSame).toBe(false);

      // Advanced second triggers redraw
      const updatedNew = manager.tick(d2);
      expect(updatedNew).toBe(true);

      manager.dispose();
    });

    it('switches themes and forces redraw', () => {
      const manager = createLockScreenTexture('mountain_sunset');
      expect(manager.getTheme()).toBe('mountain_sunset');

      manager.setTheme('deep_space');
      expect(manager.getTheme()).toBe('deep_space');

      // Setting same theme is a no-op
      manager.setTheme('deep_space');
      expect(manager.getTheme()).toBe('deep_space');

      manager.dispose();
    });

    it('prevents updates after being disposed', () => {
      const manager = createLockScreenTexture('matrix_rain');
      manager.dispose();

      expect(manager.isDisposed()).toBe(true);
      const updated = manager.tick();
      expect(updated).toBe(false);
    });
  });
});
