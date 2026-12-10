// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PersonalMonitorOs, type PersonalMonitorOsProps } from './PersonalMonitorOs.js';
import { WALLPAPER_STORAGE_KEY, resolveWallpaperId } from './personalOsWallpapers.js';
import {
  PERSONAL_OS_AVATAR_STORAGE_KEY,
  PERSONAL_OS_PIN_STORAGE_KEY
} from './personalOsLock.js';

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
    window.localStorage.removeItem(PERSONAL_OS_PIN_STORAGE_KEY);
    window.localStorage.removeItem(PERSONAL_OS_AVATAR_STORAGE_KEY);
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

    fireEvent.click(screen.getByTestId('cctv-cam-btn-cam-workshop'));
    expect(onSelectCctvCam).toHaveBeenCalledWith('cam-workshop');
    expect(canvas.getAttribute('data-camera')).toBe('cam-workshop');

    fireEvent.click(screen.getByTestId('cctv-cam-btn-cam-break'));
    expect(onSelectCctvCam).toHaveBeenCalledWith('cam-break');
    expect(canvas.getAttribute('data-camera')).toBe('cam-break');

    fireEvent.click(screen.getByTestId('cctv-cam-btn-cam-patio'));
    expect(onSelectCctvCam).toHaveBeenCalledWith('cam-patio');
    expect(canvas.getAttribute('data-camera')).toBe('cam-patio');
  });

  it('supports first-time PIN setup on the Lock Screen, unlocking, re-locking, and updating PIN & avatar in settings', () => {
    const onLockChange = vi.fn();
    const onLockAvatarChange = vi.fn();

    function LockedHarness(): React.JSX.Element {
      const [locked, setLocked] = React.useState(true);
      const [avatarId, setAvatarId] = React.useState<'capybara' | 'cat' | 'fox' | 'owl' | 'penguin' | 'panda'>('capybara');
      return (
        <PersonalMonitorOs
          {...makeProps({
            locked,
            onLockChange: (next) => {
              onLockChange(next);
              setLocked(next);
            },
            lockAvatarId: avatarId,
            onLockAvatarChange: (next) => {
              onLockAvatarChange(next);
              setAvatarId(next);
            }
          })}
        />
      );
    }

    render(<LockedHarness />);

    // First time with no saved PIN: prompts to create a 4-digit PIN and shows circular avatar
    expect(screen.getByTestId('personal-os-lock-screen')).toBeTruthy();
    expect(screen.getByTestId('personal-os-lock-avatar')).toBeTruthy();
    expect(screen.getByTestId('personal-os-lock-prompt').textContent).toBe('Create your 4-digit PIN');

    // Enter 2580 -> prompts to confirm
    for (const d of ['2', '5', '8', '0']) {
      fireEvent.click(screen.getByTestId(`lock-key-${d}`));
    }
    expect(screen.getByTestId('personal-os-lock-prompt').textContent).toBe('Confirm your 4-digit PIN');

    // Enter wrong confirmation 1111 -> error & resets to create step
    for (const d of ['1', '1', '1', '1']) {
      fireEvent.click(screen.getByTestId(`lock-key-${d}`));
    }
    expect(screen.getByTestId('personal-os-lock-prompt').textContent).toBe(
      'PINs did not match — try again'
    );

    // Enter matching 2580 twice -> saves PIN & unlocks desktop
    for (const d of ['2', '5', '8', '0', '2', '5', '8', '0']) {
      fireEvent.click(screen.getByTestId(`lock-key-${d}`));
    }
    expect(onLockChange).toHaveBeenCalledWith(false);
    expect(window.localStorage.getItem(PERSONAL_OS_PIN_STORAGE_KEY)).toBe('2580');
    expect(screen.queryByTestId('personal-os-lock-screen')).toBeNull();
    expect(screen.getByTestId('personal-os-menubar')).toBeTruthy();

    // Open Wallpapers & Lock Screen settings, change avatar to fox and PIN to 4321
    fireEvent.click(screen.getByTestId('dock-icon-wallpapers'));
    fireEvent.click(screen.getByTestId('lock-avatar-option-fox'));
    expect(onLockAvatarChange).toHaveBeenCalledWith('fox');
    expect(window.localStorage.getItem(PERSONAL_OS_AVATAR_STORAGE_KEY)).toBe('fox');

    fireEvent.change(screen.getByTestId('settings-new-pin-input'), { target: { value: '4321' } });
    fireEvent.change(screen.getByTestId('settings-confirm-pin-input'), { target: { value: '4321' } });
    fireEvent.click(screen.getByTestId('settings-save-pin-btn'));
    expect(screen.getByTestId('settings-pin-feedback').textContent).toBe('PIN updated!');
    expect(window.localStorage.getItem(PERSONAL_OS_PIN_STORAGE_KEY)).toBe('4321');

    // Click Lock in the menu bar -> returns to Lock Screen requiring the new PIN
    fireEvent.click(screen.getByTestId('personal-os-lock-btn'));
    expect(screen.getByTestId('personal-os-lock-screen')).toBeTruthy();
    expect(screen.getByTestId('personal-os-lock-prompt').textContent).toBe('Enter your 4-digit PIN');

    // Old PIN 2580 fails
    for (const d of ['2', '5', '8', '0']) {
      fireEvent.click(screen.getByTestId(`lock-key-${d}`));
    }
    expect(screen.getByTestId('personal-os-lock-prompt').textContent).toBe('Incorrect PIN');

    // New PIN 4321 unlocks
    for (const d of ['4', '3', '2', '1']) {
      fireEvent.click(screen.getByTestId(`lock-key-${d}`));
    }
    expect(screen.queryByTestId('personal-os-lock-screen')).toBeNull();
  });

  it('closes on Escape and prevents bubbling to a pre-registered window keydown handler (Dashboard toggle)', () => {
    const dashboardEscapeSpy = vi.fn();
    window.addEventListener('keydown', dashboardEscapeSpy);
    try {
      const onClose = vi.fn();
      render(<PersonalMonitorOs {...makeProps({ onClose })} />);

      fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(dashboardEscapeSpy).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('keydown', dashboardEscapeSpy);
    }
  });
});
