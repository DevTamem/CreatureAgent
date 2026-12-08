// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PersonalMonitorOs, type PersonalMonitorOsProps } from './PersonalMonitorOs.js';
import { WALLPAPER_STORAGE_KEY, resolveWallpaperId } from './personalOsWallpapers.js';

function makeProps(overrides: Partial<PersonalMonitorOsProps> = {}): PersonalMonitorOsProps {
  return {
    open: true,
    onClose: vi.fn(),
    activeTab: 'command',
    onTabChange: vi.fn(),
    agents: [],
    tasks: [],
    pomodoro: {
      mode: 'focus',
      secondsLeft: 25 * 60,
      running: false,
      completedSessions: 2
    },
    onPomodoroToggle: vi.fn(),
    onPomodoroReset: vi.fn(),
    onPomodoroModeChange: vi.fn(),
    moodId: 'warm-study',
    onMoodChange: vi.fn(),
    vinylIndex: null,
    onVinylSelect: vi.fn(),
    weatherMode: 'clear',
    onWeatherModeChange: vi.fn(),
    timeMode: 'realtime',
    onTimeModeChange: vi.fn(),
    fixedTime: 0.5,
    onFixedTimeChange: vi.fn(),
    lavaLampOn: true,
    onToggleLavaLamp: vi.fn(),
    floorLampOn: true,
    onToggleFloorLamp: vi.fn(),
    dndOn: false,
    onToggleDnd: vi.fn(),
    hoopScore: 5,
    hoopStreak: 2,
    ...overrides
  };
}

describe('PersonalMonitorOs macOS glass desktop', () => {
  beforeEach(() => {
    window.localStorage.removeItem(WALLPAPER_STORAGE_KEY);
  });

  it('resolves auto wallpapers from room mood presets', () => {
    expect(resolveWallpaperId('auto', 'warm-study')).toBe('mountain-sunset');
    expect(resolveWallpaperId('auto', 'midnight-rain')).toBe('rainy-skyline');
    expect(resolveWallpaperId('auto', 'neon-cyber')).toBe('aurora-mesh');
    expect(resolveWallpaperId('auto', 'sunset-lofi')).toBe('golden-lofi');
    expect(resolveWallpaperId('aurora-mesh', 'warm-study')).toBe('aurora-mesh');
  });

  it('renders scenic wallpaper, menu bar, desktop icons, widgets, and dock', () => {
    render(<PersonalMonitorOs {...makeProps()} />);

    expect(screen.getByTestId('personal-monitor-os')).toBeTruthy();
    expect(screen.getByTestId('personal-os-wallpaper').getAttribute('data-wallpaper')).toBe(
      'mountain-sunset'
    );
    expect(screen.getByTestId('personal-os-menubar')).toBeTruthy();
    expect(screen.getByTestId('personal-os-desktop-icons')).toBeTruthy();
    expect(screen.getByTestId('personal-os-widgets')).toBeTruthy();
    expect(screen.getByTestId('personal-os-dock')).toBeTruthy();
    expect(screen.getByTestId('os-window-command')).toBeTruthy();
  });

  it('supports opening multiple windows, minimizing, restoring, and switching wallpapers', () => {
    const props = makeProps();
    render(<PersonalMonitorOs {...props} />);

    // Open Focus Studio alongside Command Hub
    fireEvent.click(screen.getByTestId('desktop-icon-focus'));
    expect(screen.getByTestId('os-window-command')).toBeTruthy();
    expect(screen.getByTestId('os-window-focus')).toBeTruthy();
    expect(props.onTabChange).toHaveBeenCalledWith('focus');

    // Minimize Focus Studio via traffic-light minimize button
    fireEvent.click(screen.getByLabelText('Minimize Focus & Ambience Studio'));
    expect(screen.queryByTestId('os-window-focus')).toBeNull();

    // Restore Focus Studio from the Dock
    fireEvent.click(screen.getByTestId('dock-icon-focus'));
    expect(screen.getByTestId('os-window-focus')).toBeTruthy();

    // Open Wallpapers app and switch to Midnight Rain City
    fireEvent.click(screen.getByTestId('dock-icon-wallpapers'));
    expect(screen.getByTestId('os-window-wallpapers')).toBeTruthy();
    fireEvent.click(screen.getByTestId('wallpaper-option-rainy-skyline'));
    expect(screen.getByTestId('personal-os-wallpaper').getAttribute('data-wallpaper')).toBe(
      'rainy-skyline'
    );

    // Show Desktop minimizes all open windows
    fireEvent.click(screen.getByLabelText('Show Desktop'));
    expect(screen.queryByTestId('os-window-command')).toBeNull();
    expect(screen.queryByTestId('os-window-focus')).toBeNull();
    expect(screen.queryByTestId('os-window-wallpapers')).toBeNull();
  });

  it('allows triggering Pomodoro and Vinyl controls directly from floating desktop widgets', () => {
    const props = makeProps();
    render(<PersonalMonitorOs {...props} />);

    fireEvent.click(screen.getByText('Start'));
    expect(props.onPomodoroToggle).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('Play Lo-Fi'));
    expect(props.onVinylSelect).toHaveBeenCalledWith(0);
  });

  it('renders a live CCTV canvas viewport and switches between all 5 room cameras', () => {
    const onSelectCctvCam = vi.fn();
    const cctvCanvasRef = React.createRef<HTMLCanvasElement>();
    const props = makeProps({ onSelectCctvCam, cctvCanvasRef });
    render(<PersonalMonitorOs {...props} />);

    const canvas = screen.getByTestId('personal-os-cctv-canvas') as HTMLCanvasElement;
    expect(canvas.tagName).toBe('CANVAS');
    expect(cctvCanvasRef.current).toBe(canvas);
    expect(canvas.getAttribute('data-camera')).toBe('cam-main');

    fireEvent.click(screen.getByTestId('cctv-cam-btn-cam-conf'));
    expect(onSelectCctvCam).toHaveBeenCalledWith('cam-conf');
    expect(canvas.getAttribute('data-camera')).toBe('cam-conf');

    fireEvent.click(screen.getByTestId('cctv-cam-btn-cam-server'));
    expect(onSelectCctvCam).toHaveBeenCalledWith('cam-server');
    expect(canvas.getAttribute('data-camera')).toBe('cam-server');

    fireEvent.click(screen.getByTestId('cctv-cam-btn-cam-break'));
    expect(onSelectCctvCam).toHaveBeenCalledWith('cam-break');
    expect(canvas.getAttribute('data-camera')).toBe('cam-break');

    fireEvent.click(screen.getByTestId('cctv-cam-btn-cam-patio'));
    expect(onSelectCctvCam).toHaveBeenCalledWith('cam-patio');
    expect(canvas.getAttribute('data-camera')).toBe('cam-patio');
  });
});
