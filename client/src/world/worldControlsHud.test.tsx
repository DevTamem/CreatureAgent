// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { WorldControlsHud, type WorldControlsHudProps } from './WorldControlsHud.js';

function createProps(overrides: Partial<WorldControlsHudProps> = {}): WorldControlsHudProps {
  return {
    sensitivity: 0.0022,
    onSensitivityChange: vi.fn(),
    audio: { soundEnabled: true, soundVolume: 0.6 },
    onAudioChange: vi.fn(),
    debug: false,
    onToggleDebug: vi.fn(),
    timeMode: 'fixed',
    onTimeModeChange: vi.fn(),
    timeOfDay: 0.45,
    onTimeOfDayChange: vi.fn(),
    weather: 'clear',
    onToggleWeather: vi.fn(),
    buffState: {
      caffeinated: false,
      caffeinatedUntilMs: 0,
      remainingMs: 0,
      sugarRush: false,
      sugarRushUntilMs: 0,
      sugarRushRemainingMs: 0,
      lastSnack: null,
      vendingCount: 0,
      speedMultiplier: 1,
      effectiveWalkSpeed: 4.5,
      brewCount: 0
    },
    shouldDismiss: false,
    ...overrides
  };
}

describe('WorldControlsHud', () => {
  afterEach(() => {
    cleanup();
  });

  it('starts collapsed behind the compact corner trigger and opens on click', () => {
    const props = createProps();
    render(<WorldControlsHud {...props} />);

    const trigger = screen.getByTestId('world-controls-trigger');
    const popover = screen.getByTestId('world-controls-popover');

    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(popover.hidden).toBe(true);

    fireEvent.click(trigger);

    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(popover.hidden).toBe(false);

    // Close button collapses the popover
    fireEvent.click(screen.getByTestId('world-controls-close'));
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(popover.hidden).toBe(true);
  });

  it('wires audio, weather, time, sensitivity, and collider controls inside the popover', () => {
    const props = createProps();
    render(<WorldControlsHud {...props} />);

    // Quick mute works without even opening the popover
    fireEvent.click(screen.getByTestId('world-quick-mute'));
    expect(props.onAudioChange).toHaveBeenCalledWith({ soundEnabled: false, soundVolume: 0.6 });

    // Open the popover and interact with controls
    fireEvent.click(screen.getByTestId('world-controls-trigger'));

    fireEvent.click(screen.getByTestId('world-weather-toggle'));
    expect(props.onToggleWeather).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('world-debug-toggle'));
    expect(props.onToggleDebug).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByTestId('world-time-mode-select'), {
      target: { value: 'accelerated' }
    });
    expect(props.onTimeModeChange).toHaveBeenCalledWith('accelerated');

    fireEvent.change(screen.getByTestId('world-volume-slider'), { target: { value: '80' } });
    expect(props.onAudioChange).toHaveBeenCalledWith({ soundEnabled: true, soundVolume: 0.8 });

    fireEvent.change(screen.getByTestId('world-time-slider'), { target: { value: '0.75' } });
    expect(props.onTimeOfDayChange).toHaveBeenCalledWith(0.75);

    fireEvent.change(screen.getByTestId('world-time-input'), { target: { value: '06:00' } });
    expect(props.onTimeOfDayChange).toHaveBeenCalledWith(0.25);

    fireEvent.click(screen.getByTestId('world-time-reset-realtime'));
    expect(props.onTimeModeChange).toHaveBeenCalledWith('realtime');
  });

  it('hides the reset-to-realtime button while already in realtime mode', () => {
    const props = createProps({ timeMode: 'realtime' });
    render(<WorldControlsHud {...props} />);

    fireEvent.click(screen.getByTestId('world-controls-trigger'));
    expect(screen.queryByTestId('world-time-reset-realtime')).toBeNull();
  });

  it('keeps active buff badges visible even while the popover is collapsed', () => {
    const props = createProps({
      buffState: {
        caffeinated: true,
        caffeinatedUntilMs: 12000,
        remainingMs: 12000,
        sugarRush: true,
        sugarRushUntilMs: 8000,
        sugarRushRemainingMs: 8000,
        lastSnack: { id: 'donut', emoji: '🍩', label: 'Glazed Donut', color: '#f472b6' },
        vendingCount: 1,
        speedMultiplier: 1.35,
        effectiveWalkSpeed: 6.075,
        brewCount: 1
      }
    });
    render(<WorldControlsHud {...props} />);

    expect(screen.getByTestId('world-controls-trigger').getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByTestId('world-caffeinated-badge').textContent).toContain('Caffeinated');
    expect(screen.getByTestId('world-sugar-rush-badge').textContent).toContain('Glazed Donut');
  });

  it('auto-dismisses when shouldDismiss becomes true', () => {
    const props = createProps();
    const { rerender } = render(<WorldControlsHud {...props} />);

    fireEvent.click(screen.getByTestId('world-controls-trigger'));
    expect(screen.getByTestId('world-controls-trigger').getAttribute('aria-expanded')).toBe('true');

    rerender(<WorldControlsHud {...props} shouldDismiss={true} />);
    expect(screen.getByTestId('world-controls-trigger').getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByTestId('world-controls-popover').hidden).toBe(true);
  });
});
