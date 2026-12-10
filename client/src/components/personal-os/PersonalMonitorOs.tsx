import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Agent, SystemMetrics, Task } from '@creature/shared';
import { formatBytesHuman, formatUptimeHuman } from '../../utils/formatMetrics.js';
import {
  dateFromTimeOfDay,
  formatTimeOfDayClock,
  parseClockTimeToTimeOfDay,
  type TimeMode,
  type WeatherMode
} from '../../world/environmentConfig.js';
import {
  PERSONAL_MOOD_PRESETS,
  VINYL_TRACKS,
  getMoodPreset,
  type PersonalMoodId
} from '../../world/PersonalOfficeProps.js';
import { MiniGamesApp } from './MiniGamesApp.js';
import {
  DesktopWallpaper,
  WALLPAPER_SPECS,
  loadSavedWallpaper,
  resolveWallpaperId,
  saveWallpaper,
  type WallpaperId
} from './personalOsWallpapers.js';
import {
  LOCK_AVATAR_PRESETS,
  PERSONAL_OS_PIN_LENGTH,
  getLockAvatarSpec,
  isValidPin,
  loadSavedAvatarId,
  loadSavedPin,
  saveAvatarId,
  savePin,
  type LockAvatarId
} from './personalOsLock.js';
import {
  CCTV_RESOLUTION,
  DESKTOP_CCTV_CAMERAS,
  getDesktopCctvCamera,
  type DesktopCctvCameraId
} from '../../world/tv/CctvChannel.js';
import './personalOs.css';

export type PersonalOsTabId = 'command' | 'focus' | 'games';
export type PersonalOsAppId = PersonalOsTabId | 'wallpapers';

export interface PomodoroState {
  mode: 'focus' | 'short' | 'long';
  secondsLeft: number;
  running: boolean;
  completedSessions: number;
}

export interface PersonalMonitorOsProps {
  open: boolean;
  onClose: () => void;
  activeTab: PersonalOsTabId;
  onTabChange: (tab: PersonalOsTabId) => void;
  agents: readonly Agent[];
  tasks: readonly Task[];
  systemMetrics?: SystemMetrics | null;
  onOpenAgentTerminal?: (agentId: string) => void;
  onOpenTaskBoard?: () => void;
  // Focus & Ambience state
  pomodoro: PomodoroState;
  onPomodoroToggle: () => void;
  onPomodoroReset: () => void;
  onPomodoroModeChange: (mode: 'focus' | 'short' | 'long') => void;
  moodId: PersonalMoodId;
  onMoodChange: (mood: PersonalMoodId) => void;
  wallpaperId?: WallpaperId;
  onWallpaperChange?: (id: WallpaperId) => void;
  vinylIndex: number | null;
  onVinylSelect: (index: number | null) => void;
  weatherMode: WeatherMode;
  onWeatherModeChange: (mode: WeatherMode) => void;
  timeMode: TimeMode;
  onTimeModeChange: (mode: TimeMode) => void;
  fixedTime: number;
  onFixedTimeChange: (t: number) => void;
  lavaLampOn: boolean;
  onToggleLavaLamp: () => void;
  floorLampOn: boolean;
  onToggleFloorLamp: () => void;
  dndOn: boolean;
  onToggleDnd: () => void;
  hoopScore: number;
  hoopStreak: number;
  selectedCctvCam?: DesktopCctvCameraId;
  onSelectCctvCam?: (camId: DesktopCctvCameraId) => void;
  cctvCanvasRef?: React.RefObject<HTMLCanvasElement | null>;
  locked?: boolean;
  onLockChange?: (locked: boolean) => void;
  lockAvatarId?: LockAvatarId;
  onLockAvatarChange?: (id: LockAvatarId) => void;
}

interface AppMeta {
  readonly id: PersonalOsAppId;
  readonly title: string;
  readonly shortLabel: string;
  readonly icon: string;
  readonly iconBg: string;
  readonly defaultRect: { x: number; y: number; width: number; height: number };
}

const APP_META: Readonly<Record<PersonalOsAppId, AppMeta>> = {
  command: {
    id: 'command',
    title: 'Command & CCTV Hub',
    shortLabel: 'Command',
    icon: '🖥️',
    iconBg: 'linear-gradient(145deg, #38bdf8, #2563eb)',
    defaultRect: { x: 118, y: 24, width: 760, height: 540 }
  },
  focus: {
    id: 'focus',
    title: 'Focus & Ambience Studio',
    shortLabel: 'Focus Studio',
    icon: '🎧',
    iconBg: 'linear-gradient(145deg, #f59e0b, #ea580c)',
    defaultRect: { x: 152, y: 38, width: 740, height: 545 }
  },
  games: {
    id: 'games',
    title: 'Desktop Mini-Games',
    shortLabel: 'Mini-Games',
    icon: '🎮',
    iconBg: 'linear-gradient(145deg, #ec4899, #8b5cf6)',
    defaultRect: { x: 176, y: 32, width: 720, height: 550 }
  },
  wallpapers: {
    id: 'wallpapers',
    title: 'Wallpapers & Appearance',
    shortLabel: 'Wallpapers',
    icon: '🖼️',
    iconBg: 'linear-gradient(145deg, #10b981, #0d9488)',
    defaultRect: { x: 210, y: 56, width: 620, height: 470 }
  }
};

const APP_IDS: readonly PersonalOsAppId[] = ['command', 'focus', 'games', 'wallpapers'];

interface WindowState {
  id: PersonalOsAppId;
  open: boolean;
  minimized: boolean;
  maximized: boolean;
  zIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

function createInitialWindows(initialApp: PersonalOsAppId): Record<PersonalOsAppId, WindowState> {
  return {
    command: {
      id: 'command',
      open: initialApp === 'command',
      minimized: false,
      maximized: false,
      zIndex: initialApp === 'command' ? 20 : 10,
      ...APP_META.command.defaultRect
    },
    focus: {
      id: 'focus',
      open: initialApp === 'focus',
      minimized: false,
      maximized: false,
      zIndex: initialApp === 'focus' ? 20 : 10,
      ...APP_META.focus.defaultRect
    },
    games: {
      id: 'games',
      open: initialApp === 'games',
      minimized: false,
      maximized: false,
      zIndex: initialApp === 'games' ? 20 : 10,
      ...APP_META.games.defaultRect
    },
    wallpapers: {
      id: 'wallpapers',
      open: initialApp === 'wallpapers',
      minimized: false,
      maximized: false,
      zIndex: initialApp === 'wallpapers' ? 20 : 10,
      ...APP_META.wallpapers.defaultRect
    }
  };
}

export function formatPomodoro(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatClockTime(date: Date): string {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatClockDate(date: Date): string {
  return date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
}

export function PersonalMonitorOs({
  open,
  onClose,
  activeTab,
  onTabChange,
  agents,
  tasks,
  systemMetrics = null,
  onOpenAgentTerminal,
  onOpenTaskBoard,
  pomodoro,
  onPomodoroToggle,
  onPomodoroReset,
  onPomodoroModeChange,
  moodId,
  onMoodChange,
  wallpaperId: controlledWallpaperId,
  onWallpaperChange,
  vinylIndex,
  onVinylSelect,
  weatherMode,
  onWeatherModeChange,
  timeMode,
  onTimeModeChange,
  fixedTime,
  onFixedTimeChange,
  lavaLampOn,
  onToggleLavaLamp,
  floorLampOn,
  onToggleFloorLamp,
  dndOn,
  onToggleDnd,
  hoopScore,
  hoopStreak,
  selectedCctvCam: controlledCctvCam,
  onSelectCctvCam,
  cctvCanvasRef,
  locked: controlledLocked,
  onLockChange,
  lockAvatarId: controlledAvatarId,
  onLockAvatarChange
}: PersonalMonitorOsProps): React.JSX.Element | null {
  const [uncontrolledCctvCam, setUncontrolledCctvCam] = useState<DesktopCctvCameraId>('cam-main');
  const selectedCam: DesktopCctvCameraId = controlledCctvCam ?? uncontrolledCctvCam;
  const handleSelectCam = useCallback(
    (camId: DesktopCctvCameraId) => {
      if (controlledCctvCam === undefined) {
        setUncontrolledCctvCam(camId);
      }
      onSelectCctvCam?.(camId);
    },
    [controlledCctvCam, onSelectCctvCam]
  );

  // Lock Screen & Profile state
  const [uncontrolledLocked, setUncontrolledLocked] = useState<boolean>(false);
  const isLocked = controlledLocked ?? uncontrolledLocked;
  const setLockedState = useCallback(
    (nextLocked: boolean) => {
      if (controlledLocked === undefined) {
        setUncontrolledLocked(nextLocked);
      }
      onLockChange?.(nextLocked);
    },
    [controlledLocked, onLockChange]
  );

  const [uncontrolledAvatarId, setUncontrolledAvatarId] = useState<LockAvatarId>(() =>
    loadSavedAvatarId()
  );
  const lockAvatarId = controlledAvatarId ?? uncontrolledAvatarId;
  const handleSelectAvatar = useCallback(
    (id: LockAvatarId) => {
      if (controlledAvatarId === undefined) {
        setUncontrolledAvatarId(id);
      }
      saveAvatarId(id);
      onLockAvatarChange?.(id);
    },
    [controlledAvatarId, onLockAvatarChange]
  );

  const [savedPin, setSavedPin] = useState<string | null>(() => loadSavedPin());
  const [pinInput, setPinInput] = useState<string>('');
  const [setupFirstPin, setSetupFirstPin] = useState<string | null>(null);
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinShakeKey, setPinShakeKey] = useState<number>(0);

  // Settings "Change PIN" form state
  const [settingsNewPin, setSettingsNewPin] = useState<string>('');
  const [settingsConfirmPin, setSettingsConfirmPin] = useState<string>('');
  const [settingsPinMessage, setSettingsPinMessage] = useState<{
    kind: 'ok' | 'err';
    text: string;
  } | null>(null);

  // Refresh savedPin and reset temporary lock input when opening or locking
  useEffect(() => {
    if (open && isLocked) {
      setSavedPin(loadSavedPin());
      setPinInput('');
      setSetupFirstPin(null);
      setPinError(null);
    }
  }, [open, isLocked]);

  const handleLockDigit = useCallback(
    (digit: string) => {
      if (!/^\d$/.test(digit)) return;
      if (pinInput.length >= PERSONAL_OS_PIN_LENGTH) return;
      setPinError(null);
      const next = pinInput + digit;
      if (next.length < PERSONAL_OS_PIN_LENGTH) {
        setPinInput(next);
        return;
      }

      if (savedPin === null) {
        // First-time setup: capture initial PIN, then confirm
        if (setupFirstPin === null) {
          setSetupFirstPin(next);
          setPinInput('');
          return;
        }
        if (next === setupFirstPin) {
          savePin(next);
          setSavedPin(next);
          setSetupFirstPin(null);
          setPinInput('');
          setLockedState(false);
          return;
        }
        setPinError('PINs did not match — try again');
        setPinShakeKey((k) => k + 1);
        setSetupFirstPin(null);
        setPinInput('');
        return;
      }

      // Standard unlock verification
      if (next === savedPin) {
        setPinInput('');
        setLockedState(false);
        return;
      }
      setPinError('Incorrect PIN');
      setPinShakeKey((k) => k + 1);
      setPinInput('');
    },
    [pinInput, savedPin, setupFirstPin, setLockedState]
  );

  const handleLockBackspace = useCallback(() => {
    setPinError(null);
    setPinInput((prev) => prev.slice(0, -1));
  }, []);

  const handleLockClear = useCallback(() => {
    setPinError(null);
    setPinInput('');
    if (savedPin === null && setupFirstPin !== null) {
      setSetupFirstPin(null);
    }
  }, [savedPin, setupFirstPin]);

  const handleChangePinSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!isValidPin(settingsNewPin)) {
        setSettingsPinMessage({ kind: 'err', text: 'PIN must be exactly 4 digits.' });
        return;
      }
      if (settingsNewPin !== settingsConfirmPin) {
        setSettingsPinMessage({ kind: 'err', text: 'PINs do not match.' });
        return;
      }
      savePin(settingsNewPin);
      setSavedPin(settingsNewPin);
      setSettingsNewPin('');
      setSettingsConfirmPin('');
      setSettingsPinMessage({ kind: 'ok', text: 'PIN updated!' });
    },
    [settingsNewPin, settingsConfirmPin]
  );
  const [uncontrolledWallpaperId, setUncontrolledWallpaperId] = useState<WallpaperId>(() =>
    loadSavedWallpaper()
  );
  const wallpaperId = controlledWallpaperId ?? uncontrolledWallpaperId;
  const [windows, setWindows] = useState<Record<PersonalOsAppId, WindowState>>(() =>
    createInitialWindows(activeTab)
  );
  const [now, setNow] = useState<Date>(() => new Date());
  const topZRef = useRef(21);
  const desktopRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    appId: PersonalOsAppId;
    startPointerX: number;
    startPointerY: number;
    startWinX: number;
    startWinY: number;
  } | null>(null);

  // Live clock tick every 15s while open
  useEffect(() => {
    if (!open) return;
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(id);
  }, [open]);

  const displayedNow = useMemo(
    () => (timeMode === 'realtime' ? now : dateFromTimeOfDay(fixedTime, now)),
    [timeMode, fixedTime, now]
  );

  // Escape closes Personal OS; digits & Backspace drive PIN entry while locked
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' || e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        onClose();
        return;
      }
      if (!isLocked) return;
      if (/^\d$/.test(e.key)) {
        e.preventDefault();
        handleLockDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleLockBackspace();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose, isLocked, handleLockDigit, handleLockBackspace]);

  const handleSelectWallpaper = useCallback(
    (id: WallpaperId) => {
      if (controlledWallpaperId === undefined) {
        setUncontrolledWallpaperId(id);
      }
      saveWallpaper(id);
      onWallpaperChange?.(id);
    },
    [controlledWallpaperId, onWallpaperChange]
  );

  const focusOrOpenApp = useCallback(
    (appId: PersonalOsAppId) => {
      const nextZ = ++topZRef.current;
      setWindows((prev) => ({
        ...prev,
        [appId]: {
          ...prev[appId],
          open: true,
          minimized: false,
          zIndex: nextZ
        }
      }));
      if (appId === 'command' || appId === 'focus' || appId === 'games') {
        onTabChange(appId);
      }
    },
    [onTabChange]
  );

  const closeWindow = useCallback((appId: PersonalOsAppId) => {
    setWindows((prev) => ({
      ...prev,
      [appId]: { ...prev[appId], open: false, minimized: false, maximized: false }
    }));
  }, []);

  const minimizeWindow = useCallback((appId: PersonalOsAppId) => {
    setWindows((prev) => ({
      ...prev,
      [appId]: { ...prev[appId], minimized: true }
    }));
  }, []);

  const toggleMaximizeWindow = useCallback((appId: PersonalOsAppId) => {
    const nextZ = ++topZRef.current;
    setWindows((prev) => ({
      ...prev,
      [appId]: { ...prev[appId], maximized: !prev[appId].maximized, zIndex: nextZ }
    }));
  }, []);

  const minimizeAllWindows = useCallback(() => {
    setWindows((prev) => {
      const next = { ...prev };
      for (const id of APP_IDS) {
        if (next[id].open) {
          next[id] = { ...next[id], minimized: true };
        }
      }
      return next;
    });
  }, []);

  const handleWindowTitlePointerDown = useCallback(
    (appId: PersonalOsAppId, e: React.PointerEvent<HTMLDivElement>) => {
      if ((e.target as HTMLElement).closest('button')) return;
      const win = windows[appId];
      if (!win || win.maximized) return;
      focusOrOpenApp(appId);
      e.currentTarget.setPointerCapture?.(e.pointerId);
      dragRef.current = {
        appId,
        startPointerX: e.clientX,
        startPointerY: e.clientY,
        startWinX: win.x,
        startWinY: win.y
      };
    },
    [windows, focusOrOpenApp]
  );

  const handleWindowTitlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startPointerX;
    const dy = e.clientY - drag.startPointerY;
    const rect = desktopRef.current?.getBoundingClientRect();
    const maxW = rect ? rect.width : 1120;
    const maxH = rect ? rect.height : 640;

    setWindows((prev) => {
      const current = prev[drag.appId];
      const nextX = Math.max(-current.width + 140, Math.min(maxW - 140, drag.startWinX + dx));
      const nextY = Math.max(4, Math.min(maxH - 110, drag.startWinY + dy));
      return {
        ...prev,
        [drag.appId]: { ...current, x: nextX, y: nextY }
      };
    });
  }, []);

  const handleWindowTitlePointerUp = useCallback(() => {
    dragRef.current = null;
  }, []);

  const focusedAppId = useMemo<PersonalOsAppId | null>(() => {
    let best: WindowState | null = null;
    for (const id of APP_IDS) {
      const w = windows[id];
      if (w.open && !w.minimized) {
        if (!best || w.zIndex > best.zIndex) {
          best = w;
        }
      }
    }
    return best ? best.id : null;
  }, [windows]);

  if (!open) return null;

  const mood = getMoodPreset(moodId);
  const activeVinyl = vinylIndex !== null ? VINYL_TRACKS[vinylIndex % VINYL_TRACKS.length]! : null;
  const activeCamObj = getDesktopCctvCamera(selectedCam);
  const resolvedWallpaper = resolveWallpaperId(wallpaperId, moodId);

  const taskCounts = {
    pending: tasks.filter((t) => t.status === 'pending').length,
    in_progress: tasks.filter((t) => t.status === 'in_progress').length,
    completed: tasks.filter((t) => t.status === 'completed').length,
    failed: tasks.filter((t) => t.status === 'failed').length,
    cancelled: tasks.filter((t) => t.status === 'cancelled').length
  };

  const renderAppContent = (appId: PersonalOsAppId): React.JSX.Element => {
    if (appId === 'command') {
      return (
        <div style={{ display: 'grid', gridTemplateColumns: '1.15fr 1fr', gap: 16 }}>
          {/* Left Column: Live Creature Roster & Task Pipeline */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="pos-glass-card">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 12
                }}
              >
                <h3 style={{ margin: 0, fontSize: 15 }}>Creature Roster ({agents.length})</h3>
                {onOpenTaskBoard && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenTaskBoard();
                    }}
                    style={{
                      padding: '5px 10px',
                      borderRadius: 7,
                      border: '1px solid rgba(255,255,255,0.2)',
                      background: 'rgba(99,102,241,0.34)',
                      color: '#f8fafc',
                      cursor: 'pointer',
                      fontSize: 12,
                      fontWeight: 600
                    }}
                  >
                    Open Full Task Board
                  </button>
                )}
              </div>

              {agents.length === 0 ? (
                <div style={{ fontSize: 13, color: '#94a3b8', padding: '12px 0' }}>
                  No creatures hired yet. Open the Command Dashboard [Tab] to hire your team!
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {agents.map((agent) => (
                    <div
                      key={agent.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '10px 12px',
                        borderRadius: 9,
                        background: 'rgba(15,23,42,0.68)',
                        border: '1px solid rgba(255,255,255,0.08)'
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 14 }}>
                          {agent.name}{' '}
                          <span style={{ fontSize: 11, color: '#94a3b8', fontWeight: 500 }}>
                            ({agent.speciesId})
                          </span>
                        </div>
                        <div style={{ fontSize: 12, color: '#cbd5e1' }}>
                          Status:{' '}
                          <strong
                            style={{
                              color:
                                agent.status === 'running'
                                  ? '#34d399'
                                  : agent.status === 'error'
                                    ? '#fb7185'
                                    : '#38bdf8'
                            }}
                          >
                            {agent.status}
                          </strong>
                        </div>
                      </div>
                      {onOpenAgentTerminal && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenAgentTerminal(agent.id);
                          }}
                          style={{
                            padding: '5px 10px',
                            borderRadius: 6,
                            border: '1px solid rgba(255,255,255,0.18)',
                            background: 'rgba(56,189,248,0.22)',
                            color: '#e0f2fe',
                            cursor: 'pointer',
                            fontSize: 12,
                            fontWeight: 600
                          }}
                        >
                          Terminal
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Task Pipeline Summary */}
            <div className="pos-glass-card">
              <h3 style={{ margin: '0 0 12px 0', fontSize: 15 }}>Task Pipeline</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8 }}>
                {(
                  [
                    ['Pending', taskCounts.pending, '#38bdf8'],
                    ['Active', taskCounts.in_progress, '#fbbf24'],
                    ['Done', taskCounts.completed, '#34d399'],
                    ['Failed', taskCounts.failed, '#fb7185'],
                    ['Cancelled', taskCounts.cancelled, '#94a3b8']
                  ] as const
                ).map(([label, count, color]) => (
                  <div
                    key={label}
                    style={{
                      padding: 9,
                      borderRadius: 8,
                      background: 'rgba(15,23,42,0.68)',
                      textAlign: 'center'
                    }}
                  >
                    <div style={{ fontSize: 19, fontWeight: 800, color }}>{count}</div>
                    <div style={{ fontSize: 10, color: '#94a3b8' }}>{label}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Multi-Room Security CCTV Hub */}
          <div className="pos-glass-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 15 }}>Office CCTV Monitor</h3>
              <span style={{ fontSize: 11, color: '#34d399', fontFamily: 'monospace' }}>● LIVE FEED</span>
            </div>

            <div
              data-testid="personal-os-cctv-viewport"
              style={{
                position: 'relative',
                width: '100%',
                aspectRatio: '16 / 9',
                borderRadius: 10,
                overflow: 'hidden',
                background:
                  'repeating-linear-gradient(0deg, rgba(16,185,129,0.06) 0px, rgba(16,185,129,0.06) 2px, rgba(6,12,24,0.95) 2px, rgba(6,12,24,0.95) 4px)',
                border: '1px solid rgba(52,211,153,0.4)',
                boxShadow: 'inset 0 0 24px rgba(16,185,129,0.12)'
              }}
            >
              <canvas
                ref={cctvCanvasRef}
                width={CCTV_RESOLUTION.width}
                height={CCTV_RESOLUTION.height}
                data-testid="personal-os-cctv-canvas"
                data-camera={activeCamObj.id}
                aria-label={`Live CCTV feed for ${activeCamObj.label}`}
                style={{
                  width: '100%',
                  height: '100%',
                  display: 'block',
                  objectFit: 'cover'
                }}
              />
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: 11,
                fontFamily: 'monospace',
                color: '#94a3b8',
                padding: '0 2px'
              }}
            >
              <span style={{ color: '#6ee7b7' }}>{activeCamObj.label}</span>
              <span>
                {weatherMode.toUpperCase()} · {agents.filter((a) => a.status === 'running').length}{' '}
                ACTIVE · STREAK {hoopStreak}
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {DESKTOP_CCTV_CAMERAS.map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  data-testid={`cctv-cam-btn-${cam.id}`}
                  aria-pressed={selectedCam === cam.id}
                  onClick={() => handleSelectCam(cam.id)}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 8,
                    border:
                      selectedCam === cam.id
                        ? '1px solid #34d399'
                        : '1px solid rgba(255,255,255,0.12)',
                    background:
                      selectedCam === cam.id ? 'rgba(16,185,129,0.22)' : 'rgba(15,23,42,0.65)',
                    color: '#e2e8f0',
                    cursor: 'pointer',
                    fontSize: 12,
                    textAlign: 'left',
                    fontWeight: 600
                  }}
                >
                  {cam.room}
                </button>
              ))}
            </div>

            {/* Live System Telemetry Strip */}
            <div
              data-testid="personal-os-system-telemetry"
              style={{
                marginTop: 6,
                padding: '9px 11px',
                borderRadius: 10,
                background: 'rgba(15,23,42,0.72)',
                border: '1px solid rgba(255,255,255,0.12)',
                display: 'flex',
                flexDirection: 'column',
                gap: 6
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: '#cbd5e1', letterSpacing: 0.4 }}>
                  SYSTEM TELEMETRY
                </span>
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 800,
                    padding: '2px 7px',
                    borderRadius: 999,
                    background:
                      systemMetrics?.status === 'warning'
                        ? 'rgba(239,68,68,0.28)'
                        : systemMetrics?.status === 'busy'
                          ? 'rgba(245,158,11,0.28)'
                          : 'rgba(16,185,129,0.24)',
                    color:
                      systemMetrics?.status === 'warning'
                        ? '#fca5a5'
                        : systemMetrics?.status === 'busy'
                          ? '#fcd34d'
                          : '#6ee7b7'
                  }}
                >
                  {systemMetrics ? systemMetrics.status.toUpperCase() : 'SYNCING'}
                </span>
              </div>
              {systemMetrics ? (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                    gap: 6,
                    fontSize: 11,
                    fontFamily: 'monospace'
                  }}
                >
                  <div>
                    <div style={{ color: '#94a3b8', fontSize: 10 }}>CPU</div>
                    <strong style={{ color: '#f8fafc' }}>{systemMetrics.cpuPercent.toFixed(1)}%</strong>
                  </div>
                  <div>
                    <div style={{ color: '#94a3b8', fontSize: 10 }}>RAM</div>
                    <strong style={{ color: '#f8fafc' }}>
                      {systemMetrics.memoryRssMb.toFixed(0)} MB
                    </strong>
                  </div>
                  <div>
                    <div style={{ color: '#94a3b8', fontSize: 10 }}>DB</div>
                    <strong style={{ color: '#f8fafc' }}>
                      {formatBytesHuman(systemMetrics.dbSizeBytes)}
                    </strong>
                  </div>
                  <div>
                    <div style={{ color: '#94a3b8', fontSize: 10 }}>UPTIME</div>
                    <strong style={{ color: '#f8fafc' }}>
                      {formatUptimeHuman(systemMetrics.uptimeSeconds)}
                    </strong>
                  </div>
                </div>
              ) : (
                <div style={{ fontSize: 11, color: '#94a3b8' }}>Awaiting live host metrics...</div>
              )}
            </div>
          </div>
        </div>
      );
    }

    if (appId === 'focus') {
      return (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr', gap: 16 }}>
          {/* Pomodoro Timer Card */}
          <div
            className="pos-glass-card"
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 15
            }}
          >
            <h3 style={{ margin: 0, fontSize: 16 }}>Pomodoro Focus Timer</h3>
            <div style={{ display: 'flex', gap: 6 }}>
              {(
                [
                  ['focus', 'Focus 25m'],
                  ['short', 'Short 5m'],
                  ['long', 'Long 15m']
                ] as const
              ).map(([mId, label]) => (
                <button
                  key={mId}
                  type="button"
                  onClick={() => onPomodoroModeChange(mId)}
                  style={{
                    padding: '6px 10px',
                    borderRadius: 7,
                    border: '1px solid rgba(255,255,255,0.15)',
                    background: pomodoro.mode === mId ? mood.screenAccent : 'rgba(255,255,255,0.07)',
                    color: pomodoro.mode === mId ? '#0f172a' : '#e2e8f0',
                    cursor: 'pointer',
                    fontWeight: 700,
                    fontSize: 12
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            <div
              style={{
                fontSize: 52,
                fontWeight: 800,
                fontFamily: 'monospace',
                color: mood.screenAccent,
                letterSpacing: 2
              }}
            >
              {formatPomodoro(pomodoro.secondsLeft)}
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                onClick={onPomodoroToggle}
                style={{
                  padding: '9px 20px',
                  borderRadius: 9,
                  border: 'none',
                  background: pomodoro.running ? '#f59e0b' : '#10b981',
                  color: '#0f172a',
                  cursor: 'pointer',
                  fontWeight: 800,
                  fontSize: 13
                }}
              >
                {pomodoro.running ? 'Pause' : 'Start Focus'}
              </button>
              <button
                type="button"
                onClick={onPomodoroReset}
                style={{
                  padding: '9px 15px',
                  borderRadius: 9,
                  border: '1px solid rgba(255,255,255,0.2)',
                  background: 'rgba(255,255,255,0.08)',
                  color: '#f8fafc',
                  cursor: 'pointer',
                  fontWeight: 600,
                  fontSize: 13
                }}
              >
                Reset
              </button>
            </div>

            <div style={{ fontSize: 12, color: '#94a3b8' }}>
              Completed focus sessions:{' '}
              <strong style={{ color: '#f8fafc' }}>{pomodoro.completedSessions}</strong>
            </div>
          </div>

          {/* Ambience, Vinyl, Weather & Lighting Controls */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="pos-glass-card">
              <h4 style={{ margin: '0 0 10px 0', fontSize: 14 }}>Room Lighting Mood</h4>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {PERSONAL_MOOD_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onMoodChange(preset.id)}
                    style={{
                      padding: '8px 11px',
                      borderRadius: 8,
                      border:
                        moodId === preset.id
                          ? `2px solid ${preset.biasColor}`
                          : '1px solid rgba(255,255,255,0.12)',
                      background: 'rgba(15,23,42,0.72)',
                      color: '#f8fafc',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      fontWeight: 600,
                      fontSize: 12
                    }}
                  >
                    <span
                      style={{
                        width: 11,
                        height: 11,
                        borderRadius: '50%',
                        background: preset.biasColor
                      }}
                    />
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pos-glass-card">
              <h4 style={{ margin: '0 0 10px 0', fontSize: 14 }}>Vinyl Turntable & Lo-Fi</h4>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {VINYL_TRACKS.map((track, idx) => (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => onVinylSelect(idx)}
                    style={{
                      padding: '7px 11px',
                      borderRadius: 8,
                      border:
                        vinylIndex === idx
                          ? `1px solid ${track.labelColor}`
                          : '1px solid rgba(255,255,255,0.12)',
                      background:
                        vinylIndex === idx ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.65)',
                      color: '#f8fafc',
                      cursor: 'pointer',
                      fontSize: 12,
                      fontWeight: 600
                    }}
                  >
                    ♪ {track.title}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => onVinylSelect(null)}
                  style={{
                    padding: '7px 11px',
                    borderRadius: 8,
                    border: '1px solid rgba(255,255,255,0.12)',
                    background:
                      vinylIndex === null ? 'rgba(239,68,68,0.28)' : 'rgba(15,23,42,0.65)',
                    color: '#fca5a5',
                    cursor: 'pointer',
                    fontSize: 12,
                    fontWeight: 600
                  }}
                >
                  Stop Vinyl
                </button>
              </div>
            </div>

            <div className="pos-glass-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => onWeatherModeChange(weatherMode === 'rainy' ? 'clear' : 'rainy')}
                  style={{
                    padding: '7px 11px',
                    borderRadius: 8,
                    border: '1px solid rgba(255,255,255,0.16)',
                    background:
                      weatherMode === 'rainy' ? 'rgba(56,189,248,0.28)' : 'rgba(15,23,42,0.7)',
                    color: '#f8fafc',
                    cursor: 'pointer',
                    fontSize: 12,
                    fontWeight: 600
                  }}
                >
                  {weatherMode === 'rainy' ? '🌧️ Rain Window: ON' : '☀️ Weather: Clear'}
                </button>
                <button
                  type="button"
                  onClick={onToggleLavaLamp}
                  style={{
                    padding: '7px 11px',
                    borderRadius: 8,
                    border: '1px solid rgba(255,255,255,0.16)',
                    background: lavaLampOn ? 'rgba(251,146,60,0.28)' : 'rgba(15,23,42,0.7)',
                    color: '#f8fafc',
                    cursor: 'pointer',
                    fontSize: 12,
                    fontWeight: 600
                  }}
                >
                  🫧 Lava Lamp: {lavaLampOn ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={onToggleFloorLamp}
                  style={{
                    padding: '7px 11px',
                    borderRadius: 8,
                    border: '1px solid rgba(255,255,255,0.16)',
                    background: floorLampOn ? 'rgba(250,204,21,0.28)' : 'rgba(15,23,42,0.7)',
                    color: '#f8fafc',
                    cursor: 'pointer',
                    fontSize: 12,
                    fontWeight: 600
                  }}
                >
                  💡 Floor Lamp: {floorLampOn ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={onToggleDnd}
                  style={{
                    padding: '7px 11px',
                    borderRadius: 8,
                    border: '1px solid rgba(255,255,255,0.16)',
                    background: dndOn ? 'rgba(239,68,68,0.32)' : 'rgba(16,185,129,0.22)',
                    color: '#f8fafc',
                    cursor: 'pointer',
                    fontSize: 12,
                    fontWeight: 600
                  }}
                >
                  🚪 {dndOn ? 'Do Not Disturb' : 'Door: Welcome In'}
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10, fontSize: 12 }}>
                <span style={{ color: '#94a3b8' }}>Time of Day:</span>
                {(['realtime', 'fixed', 'accelerated'] as const).map((tm) => (
                  <button
                    key={tm}
                    type="button"
                    onClick={() => onTimeModeChange(tm)}
                    style={{
                      padding: '4px 9px',
                      borderRadius: 6,
                      border: '1px solid rgba(255,255,255,0.15)',
                      background: timeMode === tm ? '#6366f1' : 'rgba(15,23,42,0.7)',
                      color: '#f8fafc',
                      cursor: 'pointer',
                      fontSize: 11,
                      fontWeight: 600
                    }}
                  >
                    {tm === 'realtime' ? 'Real-time' : tm === 'fixed' ? 'Custom' : 'Accelerated'}
                  </button>
                ))}
                <input
                  type="time"
                  aria-label="Set room time of day"
                  value={formatTimeOfDayClock(fixedTime)}
                  onChange={(e) => {
                    const parsed = parseClockTimeToTimeOfDay(e.target.value);
                    if (parsed !== null) {
                      onFixedTimeChange(parsed);
                    }
                  }}
                  style={{
                    padding: '3px 7px',
                    borderRadius: 6,
                    border: '1px solid rgba(255,255,255,0.18)',
                    background: 'rgba(15,23,42,0.75)',
                    color: '#f8fafc',
                    fontSize: 11,
                    fontWeight: 600
                  }}
                />
                {timeMode === 'fixed' && (
                  <input
                    type="range"
                    min={0}
                    max={0.99}
                    step={0.01}
                    value={fixedTime}
                    onChange={(e) => onFixedTimeChange(Number(e.target.value))}
                    style={{ flex: 1, minWidth: 90 }}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (appId === 'games') {
      return <MiniGamesApp />;
    }

    // Wallpapers & Appearance app
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="pos-glass-card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 12
            }}
          >
            <div>
              <h3 style={{ margin: 0, fontSize: 15 }}>Desktop Wallpaper</h3>
              <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>
                Active scene:{' '}
                <strong style={{ color: '#f8fafc' }}>
                  {WALLPAPER_SPECS.find((w) => w.id === resolvedWallpaper)?.label ?? resolvedWallpaper}
                </strong>
                {wallpaperId === 'auto' ? ` (synced to ${mood.label})` : ''}
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
            {WALLPAPER_SPECS.map((wp) => {
              const selected = wallpaperId === wp.id;
              return (
                <button
                  key={wp.id}
                  type="button"
                  data-testid={`wallpaper-option-${wp.id}`}
                  onClick={() => handleSelectWallpaper(wp.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: 10,
                    borderRadius: 11,
                    border: selected
                      ? `2px solid ${mood.screenAccent}`
                      : '1px solid rgba(255,255,255,0.14)',
                    background: selected ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.58)',
                    color: '#f8fafc',
                    cursor: 'pointer',
                    textAlign: 'left'
                  }}
                >
                  <span
                    style={{
                      width: 56,
                      height: 38,
                      borderRadius: 8,
                      background: wp.previewGradient,
                      border: '1px solid rgba(255,255,255,0.22)',
                      flexShrink: 0
                    }}
                  />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{wp.label}</div>
                    <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>{wp.subtitle}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="pos-glass-card">
          <h4 style={{ margin: '0 0 10px 0', fontSize: 14 }}>Lock Screen Profile & PIN</h4>
          <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 10 }}>
            Choose the circular avatar displayed on your Lock Screen and 3D monitor.
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 14 }}>
            {LOCK_AVATAR_PRESETS.map((av) => {
              const selected = lockAvatarId === av.id;
              return (
                <button
                  key={av.id}
                  type="button"
                  data-testid={`lock-avatar-option-${av.id}`}
                  aria-pressed={selected}
                  onClick={() => handleSelectAvatar(av.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '7px 9px',
                    borderRadius: 10,
                    border: selected
                      ? `2px solid ${av.ringColor}`
                      : '1px solid rgba(255,255,255,0.12)',
                    background: selected ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.62)',
                    color: '#f8fafc',
                    cursor: 'pointer',
                    fontSize: 12,
                    fontWeight: 600
                  }}
                >
                  <span
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: '50%',
                      background: `linear-gradient(145deg, ${av.bgStart}, ${av.bgEnd})`,
                      border: `1.5px solid ${av.ringColor}`,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 15,
                      flexShrink: 0
                    }}
                  >
                    {av.emoji}
                  </span>
                  <span>{av.label}</span>
                </button>
              );
            })}
          </div>

          <form
            onSubmit={handleChangePinSubmit}
            style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}
          >
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              placeholder="New 4-digit PIN"
              aria-label="New 4-digit PIN"
              data-testid="settings-new-pin-input"
              value={settingsNewPin}
              onChange={(e) => {
                setSettingsPinMessage(null);
                setSettingsNewPin(e.target.value.replace(/\D/g, '').slice(0, 4));
              }}
              style={{
                flex: '1 1 130px',
                padding: '7px 10px',
                borderRadius: 8,
                border: '1px solid rgba(255,255,255,0.18)',
                background: 'rgba(15,23,42,0.78)',
                color: '#f8fafc',
                fontSize: 12,
                fontFamily: 'monospace'
              }}
            />
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              placeholder="Confirm PIN"
              aria-label="Confirm PIN"
              data-testid="settings-confirm-pin-input"
              value={settingsConfirmPin}
              onChange={(e) => {
                setSettingsPinMessage(null);
                setSettingsConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4));
              }}
              style={{
                flex: '1 1 130px',
                padding: '7px 10px',
                borderRadius: 8,
                border: '1px solid rgba(255,255,255,0.18)',
                background: 'rgba(15,23,42,0.78)',
                color: '#f8fafc',
                fontSize: 12,
                fontFamily: 'monospace'
              }}
            />
            <button
              type="submit"
              data-testid="settings-save-pin-btn"
              style={{
                padding: '7px 13px',
                borderRadius: 8,
                border: '1px solid rgba(255,255,255,0.2)',
                background: 'rgba(16,185,129,0.3)',
                color: '#ecfdf5',
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 700
              }}
            >
              Update PIN
            </button>
          </form>
          {settingsPinMessage && (
            <div
              data-testid="settings-pin-feedback"
              style={{
                marginTop: 7,
                fontSize: 12,
                fontWeight: 600,
                color: settingsPinMessage.kind === 'ok' ? '#34d399' : '#fb7185'
              }}
            >
              {settingsPinMessage.text}
            </div>
          )}
        </div>

        <div className="pos-glass-card">
          <h4 style={{ margin: '0 0 10px 0', fontSize: 14 }}>Room Lighting Mood</h4>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
            {PERSONAL_MOOD_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onMoodChange(preset.id)}
                style={{
                  padding: '8px 10px',
                  borderRadius: 9,
                  border:
                    moodId === preset.id
                      ? `2px solid ${preset.biasColor}`
                      : '1px solid rgba(255,255,255,0.12)',
                  background: 'rgba(15,23,42,0.7)',
                  color: '#f8fafc',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  fontSize: 12,
                  fontWeight: 600
                }}
              >
                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: '50%',
                    background: preset.biasColor
                  }}
                />
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      className="game-modal pos-backdrop"
      data-testid="personal-monitor-os"
      role="dialog"
      aria-label="Personal Monitor OS"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* macOS-inspired Monitor Frame */}
      <div
        className="pos-monitor-bezel"
        style={{
          boxShadow: `0 30px 90px rgba(0,0,0,0.8), 0 0 34px ${mood.biasColor}33`
        }}
      >
        {/* Full-bleed Scenic Wallpaper */}
        <DesktopWallpaper wallpaperId={wallpaperId} moodId={moodId} />

        {isLocked ? (
          (() => {
            const avatar = getLockAvatarSpec(lockAvatarId);
            const promptText =
              savedPin === null
                ? setupFirstPin === null
                  ? 'Create your 4-digit PIN'
                  : 'Confirm your 4-digit PIN'
                : 'Enter your 4-digit PIN';

            return (
              <div className="pos-lock-screen" data-testid="personal-os-lock-screen">
                <div className="pos-lock-topbar">
                  <span style={{ fontWeight: 700, letterSpacing: 0.3 }}>
                    <span style={{ color: mood.screenAccent, marginRight: 6 }}>✦</span>
                    CreatureOS
                  </span>
                  <button type="button" className="pos-close-os-btn" onClick={onClose}>
                    Close [Esc]
                  </button>
                </div>

                <div className="pos-lock-clock">
                  <div className="pos-lock-time">{formatClockTime(displayedNow)}</div>
                  <div className="pos-lock-date">{formatClockDate(displayedNow)}</div>
                </div>

                <div
                  key={pinShakeKey}
                  className={`pos-lock-card${pinError ? ' pos-lock-shake' : ''}`}
                >
                  <div className="pos-lock-avatar-ring" data-testid="personal-os-lock-avatar">
                    <div
                      className="pos-lock-avatar"
                      style={{
                        background: `linear-gradient(145deg, ${avatar.bgStart}, ${avatar.bgEnd})`,
                        border: `2px solid ${avatar.ringColor}`
                      }}
                      aria-label={`${avatar.label} profile picture`}
                    >
                      {avatar.emoji}
                    </div>
                  </div>

                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 16, fontWeight: 700, color: '#ffffff' }}>
                      Personal Office
                    </div>
                    <div
                      data-testid="personal-os-lock-prompt"
                      style={{
                        fontSize: 12,
                        color: pinError ? '#fda4af' : 'rgba(226,232,240,0.82)',
                        marginTop: 3,
                        fontWeight: pinError ? 700 : 500
                      }}
                    >
                      {pinError ?? promptText}
                    </div>
                  </div>

                  <div
                    className="pos-lock-pin-dots"
                    data-testid="personal-os-pin-dots"
                    aria-label={`${pinInput.length} of ${PERSONAL_OS_PIN_LENGTH} digits entered`}
                  >
                    {Array.from({ length: PERSONAL_OS_PIN_LENGTH }).map((_, idx) => (
                      <span
                        key={idx}
                        className={`pos-lock-pin-dot${
                          idx < pinInput.length ? ' pos-lock-pin-dot-filled' : ''
                        }${pinError ? ' pos-lock-pin-dot-error' : ''}`}
                      />
                    ))}
                  </div>

                  <div className="pos-lock-numpad" role="group" aria-label="PIN keypad">
                    {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                      <button
                        key={digit}
                        type="button"
                        className="pos-lock-key"
                        data-testid={`lock-key-${digit}`}
                        onClick={() => handleLockDigit(digit)}
                      >
                        {digit}
                      </button>
                    ))}
                    <button
                      type="button"
                      className="pos-lock-key pos-lock-key-action"
                      data-testid="lock-key-clear"
                      onClick={handleLockClear}
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      className="pos-lock-key"
                      data-testid="lock-key-0"
                      onClick={() => handleLockDigit('0')}
                    >
                      0
                    </button>
                    <button
                      type="button"
                      className="pos-lock-key pos-lock-key-action"
                      data-testid="lock-key-back"
                      onClick={handleLockBackspace}
                    >
                      ⌫
                    </button>
                  </div>
                </div>

                <div style={{ fontSize: 11, color: 'rgba(226,232,240,0.65)' }}>
                  Type on your keyboard or use the keypad
                </div>
              </div>
            );
          })()
        ) : (
        <>
        {/* Frosted macOS Top Menu Bar */}
        <header className="pos-menubar" data-testid="personal-os-menubar">
          <div className="pos-menubar-left">
            <span style={{ fontSize: 14, color: mood.screenAccent }} aria-hidden="true">
              ✦
            </span>
            <strong style={{ fontWeight: 700, letterSpacing: 0.2 }}>
              {focusedAppId ? APP_META[focusedAppId].shortLabel : 'CreatureOS'}
            </strong>
            <button type="button" className="pos-menu-btn" onClick={minimizeAllWindows}>
              Desktop
            </button>
            <button
              type="button"
              className="pos-menu-btn"
              onClick={() => focusOrOpenApp('wallpapers')}
            >
              Wallpaper
            </button>
            <button
              type="button"
              className="pos-menu-btn"
              onClick={() => focusOrOpenApp('focus')}
            >
              Room Controls
            </button>
          </div>

          <div className="pos-menubar-right">
            {dndOn && (
              <span className="pos-menu-pill" style={{ background: 'rgba(239,68,68,0.28)', color: '#fecaca' }}>
                🌙 DND
              </span>
            )}
            <span className="pos-menu-pill">
              ⏱ {formatPomodoro(pomodoro.secondsLeft)}
              {pomodoro.running ? ' •' : ''}
            </span>
            <span
              className="pos-menu-pill"
              style={{ color: activeVinyl ? '#fde68a' : 'rgba(226,232,240,0.65)' }}
            >
              ♪ {activeVinyl ? activeVinyl.title : 'Vinyl Off'}
            </span>
            <span className="pos-menu-pill" style={{ color: '#fdba74' }}>
              🏀 {hoopScore}
            </span>
            <span style={{ fontWeight: 600, color: '#f8fafc', fontSize: 12 }}>
              {formatClockDate(displayedNow)} · {formatClockTime(displayedNow)}
            </span>
            <button
              type="button"
              className="pos-lock-os-btn"
              data-testid="personal-os-lock-btn"
              onClick={() => setLockedState(true)}
            >
              🔒 Lock
            </button>
            <button type="button" className="pos-close-os-btn" onClick={onClose}>
              Close [Esc]
            </button>
          </div>
        </header>

        {/* Interactive Desktop Workspace */}
        <div ref={desktopRef} className="pos-desktop">
          {/* Left Desktop Icons */}
          <div className="pos-desktop-icons" data-testid="personal-os-desktop-icons">
            {APP_IDS.map((id) => {
              const meta = APP_META[id];
              return (
                <button
                  key={id}
                  type="button"
                  className="pos-desktop-icon"
                  data-testid={`desktop-icon-${id}`}
                  onClick={() => focusOrOpenApp(id)}
                >
                  <span className="pos-desktop-icon-glyph" style={{ background: meta.iconBg }}>
                    {meta.icon}
                  </span>
                  <span className="pos-desktop-icon-label">{meta.shortLabel}</span>
                </button>
              );
            })}
            {onOpenTaskBoard && (
              <button
                type="button"
                className="pos-desktop-icon"
                onClick={() => {
                  onClose();
                  onOpenTaskBoard();
                }}
              >
                <span
                  className="pos-desktop-icon-glyph"
                  style={{ background: 'linear-gradient(145deg, #6366f1, #4338ca)' }}
                >
                  📋
                </span>
                <span className="pos-desktop-icon-label">Task Board</span>
              </button>
            )}
          </div>

          {/* Right Floating Desktop Widgets */}
          <aside className="pos-widgets-column" data-testid="personal-os-widgets">
            {/* 1. Live Clock & Mood Widget */}
            <div className="pos-widget-card">
              <div className="pos-widget-title">Personal Office</div>
              <div style={{ fontSize: 30, fontWeight: 800, letterSpacing: -0.5, lineHeight: 1.05 }}>
                {formatClockTime(displayedNow)}
              </div>
              <div style={{ fontSize: 12, color: 'rgba(226,232,240,0.82)', marginTop: 4 }}>
                {formatClockDate(displayedNow)} · {weatherMode === 'rainy' ? '🌧️ Rainy' : '☀️ Clear'}
              </div>
              <div
                style={{
                  marginTop: 8,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 11,
                  color: '#cbd5e1'
                }}
              >
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: mood.biasColor,
                    boxShadow: `0 0 8px ${mood.biasColor}`
                  }}
                />
                {mood.label}
              </div>
            </div>

            {/* 2. Pomodoro Quick Widget */}
            <div className="pos-widget-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="pos-widget-title" style={{ marginBottom: 0 }}>
                  Focus Timer
                </span>
                <span style={{ fontSize: 10, color: '#94a3b8' }}>
                  {pomodoro.completedSessions} done
                </span>
              </div>
              <div
                style={{
                  fontSize: 28,
                  fontWeight: 800,
                  fontFamily: 'monospace',
                  color: mood.screenAccent,
                  margin: '6px 0 8px'
                }}
              >
                {formatPomodoro(pomodoro.secondsLeft)}
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="pos-widget-btn"
                  style={{
                    flex: 1,
                    background: pomodoro.running
                      ? 'rgba(245,158,11,0.32)'
                      : 'rgba(16,185,129,0.32)'
                  }}
                  onClick={onPomodoroToggle}
                >
                  {pomodoro.running ? 'Pause' : 'Start'}
                </button>
                <button type="button" className="pos-widget-btn" onClick={onPomodoroReset}>
                  Reset
                </button>
              </div>
            </div>

            {/* 3. Now Playing Vinyl Widget */}
            <div className="pos-widget-card">
              <div className="pos-widget-title">Now Playing · Room Only</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                <div
                  className={activeVinyl ? 'pos-vinyl-spinning' : undefined}
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: '50%',
                    flexShrink: 0,
                    background:
                      'radial-gradient(circle, #0f172a 0%, #0f172a 24%, #1e293b 25%, #090d16 62%, #334155 100%)',
                    border: `2px solid ${activeVinyl?.labelColor ?? 'rgba(255,255,255,0.2)'}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <span
                    style={{
                      width: 12,
                      height: 12,
                      borderRadius: '50%',
                      background: activeVinyl?.labelColor ?? '#64748b'
                    }}
                  />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}
                  >
                    {activeVinyl ? activeVinyl.title : 'Turntable Standby'}
                  </div>
                  <div style={{ fontSize: 11, color: '#94a3b8' }}>
                    {activeVinyl ? activeVinyl.artist : 'Click Play to spin'}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="pos-widget-btn"
                  style={{ flex: 1 }}
                  onClick={() => {
                    const nextIdx =
                      vinylIndex === null ? 0 : (vinylIndex + 1) % VINYL_TRACKS.length;
                    onVinylSelect(nextIdx);
                  }}
                >
                  {activeVinyl ? 'Next Track' : 'Play Lo-Fi'}
                </button>
                {activeVinyl && (
                  <button
                    type="button"
                    className="pos-widget-btn"
                    style={{ background: 'rgba(239,68,68,0.26)', color: '#fecaca' }}
                    onClick={() => onVinylSelect(null)}
                  >
                    Stop
                  </button>
                )}
              </div>
            </div>
          </aside>

          {/* Draggable Multi-Window Layer */}
          {APP_IDS.map((id) => {
            const win = windows[id];
            if (!win.open || win.minimized) return null;
            const meta = APP_META[id];
            const isFocused = focusedAppId === id;

            return (
              <section
                key={id}
                data-testid={`os-window-${id}`}
                aria-label={meta.title}
                className={`pos-window${isFocused ? ' pos-window-focused' : ''}${
                  win.maximized ? ' pos-window-maximized' : ''
                }`}
                style={{
                  left: win.x,
                  top: win.y,
                  width: win.width,
                  height: win.height,
                  zIndex: win.zIndex
                }}
                onPointerDown={() => {
                  if (!isFocused) focusOrOpenApp(id);
                }}
              >
                <div
                  className="pos-window-titlebar"
                  onPointerDown={(e) => handleWindowTitlePointerDown(id, e)}
                  onPointerMove={handleWindowTitlePointerMove}
                  onPointerUp={handleWindowTitlePointerUp}
                  onDoubleClick={() => toggleMaximizeWindow(id)}
                >
                  <div className="pos-traffic-lights">
                    <button
                      type="button"
                      className="pos-traffic-dot pos-traffic-close"
                      aria-label={`Close ${meta.title}`}
                      onClick={() => closeWindow(id)}
                    >
                      ×
                    </button>
                    <button
                      type="button"
                      className="pos-traffic-dot pos-traffic-minimize"
                      aria-label={`Minimize ${meta.title}`}
                      onClick={() => minimizeWindow(id)}
                    >
                      −
                    </button>
                    <button
                      type="button"
                      className="pos-traffic-dot pos-traffic-maximize"
                      aria-label={`Maximize ${meta.title}`}
                      onClick={() => toggleMaximizeWindow(id)}
                    >
                      +
                    </button>
                  </div>

                  <div className="pos-window-title">
                    <span>{meta.icon}</span>
                    <span>{meta.title}</span>
                  </div>

                  <div style={{ width: 52 }} />
                </div>

                <div className="pos-window-body">{renderAppContent(id)}</div>
              </section>
            );
          })}

          {/* Floating macOS Glass Dock */}
          <nav className="pos-dock-wrap" aria-label="Personal OS Dock" data-testid="personal-os-dock">
            {APP_IDS.map((id) => {
              const meta = APP_META[id];
              const win = windows[id];
              return (
                <button
                  key={id}
                  type="button"
                  className="pos-dock-item"
                  data-testid={`dock-icon-${id}`}
                  aria-label={meta.title}
                  style={{ background: meta.iconBg }}
                  onClick={() => focusOrOpenApp(id)}
                >
                  <span>{meta.icon}</span>
                  <span className="pos-dock-tooltip">{meta.title}</span>
                  {win.open && <span className="pos-dock-dot" />}
                </button>
              );
            })}
            <div className="pos-dock-divider" aria-hidden="true" />
            <button
              type="button"
              className="pos-dock-item"
              aria-label="Show Desktop"
              style={{ background: 'linear-gradient(145deg, #475569, #1e293b)' }}
              onClick={minimizeAllWindows}
            >
              <span>🪟</span>
              <span className="pos-dock-tooltip">Show Desktop</span>
            </button>
          </nav>
        </div>
        </>
        )}
      </div>
    </div>
  );
}
