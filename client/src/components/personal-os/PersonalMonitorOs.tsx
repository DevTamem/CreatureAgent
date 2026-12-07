import React, { useEffect } from 'react';
import type { Agent, Task } from '@creature/shared';
import type { TimeMode, WeatherMode } from '../../world/environmentConfig.js';
import {
  PERSONAL_MOOD_PRESETS,
  VINYL_TRACKS,
  getMoodPreset,
  type PersonalMoodId
} from '../../world/PersonalOfficeProps.js';
import { MiniGamesApp } from './MiniGamesApp.js';

export type PersonalOsTabId = 'command' | 'focus' | 'games';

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
  onOpenAgentTerminal?: (agentId: string) => void;
  onOpenTaskBoard?: () => void;
  // Focus & Ambience state
  pomodoro: PomodoroState;
  onPomodoroToggle: () => void;
  onPomodoroReset: () => void;
  onPomodoroModeChange: (mode: 'focus' | 'short' | 'long') => void;
  moodId: PersonalMoodId;
  onMoodChange: (mood: PersonalMoodId) => void;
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
}

const CCTV_CAMERAS = [
  { id: 'cam-main', label: 'CAM 01 — Main Open Office', room: 'Main Office' },
  { id: 'cam-conf', label: 'CAM 02 — Conference Room', room: 'Conference' },
  { id: 'cam-server', label: 'CAM 03 — Server Room', room: 'Server Room' },
  { id: 'cam-break', label: 'CAM 04 — Breakroom & Cafe', room: 'Breakroom' },
  { id: 'cam-patio', label: 'CAM 05 — Outdoor Patio', room: 'Patio' }
] as const;

export function formatPomodoro(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function PersonalMonitorOs({
  open,
  onClose,
  activeTab,
  onTabChange,
  agents,
  tasks,
  onOpenAgentTerminal,
  onOpenTaskBoard,
  pomodoro,
  onPomodoroToggle,
  onPomodoroReset,
  onPomodoroModeChange,
  moodId,
  onMoodChange,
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
  hoopStreak
}: PersonalMonitorOsProps): React.JSX.Element | null {
  const [selectedCam, setSelectedCam] = React.useState<string>('cam-main');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const mood = getMoodPreset(moodId);
  const activeVinyl = vinylIndex !== null ? VINYL_TRACKS[vinylIndex % VINYL_TRACKS.length]! : null;
  const activeCamObj = CCTV_CAMERAS.find((c) => c.id === selectedCam) ?? CCTV_CAMERAS[0]!;

  const taskCounts = {
    pending: tasks.filter((t) => t.status === 'pending').length,
    in_progress: tasks.filter((t) => t.status === 'in_progress').length,
    completed: tasks.filter((t) => t.status === 'completed').length,
    failed: tasks.filter((t) => t.status === 'failed').length,
    cancelled: tasks.filter((t) => t.status === 'cancelled').length
  };

  return (
    <div
      className="game-modal"
      data-testid="personal-monitor-os"
      role="dialog"
      aria-label="Personal Monitor OS"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 80,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(6, 10, 20, 0.78)',
        backdropFilter: 'blur(8px)',
        padding: 20
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Monitor Bezel Frame */}
      <div
        style={{
          width: 'min(1040px, 95vw)',
          height: 'min(700px, 90vh)',
          borderRadius: 18,
          border: `2px solid ${mood.screenAccent}`,
          boxShadow: `0 24px 70px rgba(0,0,0,0.7), 0 0 28px ${mood.biasColor}44`,
          background: 'linear-gradient(155deg, #0f172a 0%, #17153b 55%, #111827 100%)',
          color: '#f8fafc',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          fontFamily: 'system-ui, -apple-system, sans-serif'
        }}
      >
        {/* Top OS Status Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '10px 18px',
            background: 'rgba(15, 23, 42, 0.92)',
            borderBottom: '1px solid rgba(255,255,255,0.1)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: '50%',
                background: mood.screenAccent,
                boxShadow: `0 0 10px ${mood.screenAccent}`
              }}
            />
            <strong style={{ letterSpacing: 0.8, fontSize: 14 }}>PERSONAL OS</strong>
            <span style={{ fontSize: 12, color: '#94a3b8' }}>• {mood.label}</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 12 }}>
            <span style={{ color: '#cbd5e1' }}>
              ⏱ {formatPomodoro(pomodoro.secondsLeft)} {pomodoro.running ? '(Running)' : ''}
            </span>
            <span style={{ color: activeVinyl ? '#fbbf24' : '#64748b' }}>
              ♪ {activeVinyl ? activeVinyl.title : 'Vinyl Off'}
            </span>
            <span style={{ color: '#fb923c' }}>🏀 {hoopScore}</span>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '5px 12px',
                borderRadius: 7,
                border: '1px solid rgba(255,255,255,0.2)',
                background: 'rgba(239,68,68,0.22)',
                color: '#fecaca',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: 12
              }}
            >
              Close [Esc]
            </button>
          </div>
        </div>

        {/* Main Workspace Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 22 }}>
          {/* ==================== TAB 1: OFFICE COMMAND & CCTV HUB ==================== */}
          {activeTab === 'command' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1.15fr 1fr', gap: 20 }}>
              {/* Left Column: Live Creature Roster & Task Pipeline */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div
                  style={{
                    padding: 16,
                    borderRadius: 12,
                    background: 'rgba(255,255,255,0.05)',
                    border: '1px solid rgba(255,255,255,0.09)'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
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
                          background: 'rgba(99,102,241,0.28)',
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
                            background: 'rgba(15,23,42,0.7)',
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
                                background: 'rgba(56,189,248,0.18)',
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
                <div
                  style={{
                    padding: 16,
                    borderRadius: 12,
                    background: 'rgba(255,255,255,0.05)',
                    border: '1px solid rgba(255,255,255,0.09)'
                  }}
                >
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
                          padding: 10,
                          borderRadius: 8,
                          background: 'rgba(15,23,42,0.7)',
                          textAlign: 'center'
                        }}
                      >
                        <div style={{ fontSize: 20, fontWeight: 800, color }}>{count}</div>
                        <div style={{ fontSize: 11, color: '#94a3b8' }}>{label}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right Column: Multi-Room Security CCTV Hub */}
              <div
                style={{
                  padding: 16,
                  borderRadius: 12,
                  background: 'rgba(255,255,255,0.05)',
                  border: '1px solid rgba(255,255,255,0.09)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 style={{ margin: 0, fontSize: 15 }}>Office CCTV Monitor</h3>
                  <span style={{ fontSize: 11, color: '#34d399', fontFamily: 'monospace' }}>● LIVE FEED</span>
                </div>

                {/* Stylized Live Telemetry Viewport */}
                <div
                  style={{
                    height: 220,
                    borderRadius: 10,
                    background:
                      'repeating-linear-gradient(0deg, rgba(16,185,129,0.06) 0px, rgba(16,185,129,0.06) 2px, rgba(6,12,24,0.95) 2px, rgba(6,12,24,0.95) 4px)',
                    border: '1px solid rgba(52,211,153,0.35)',
                    padding: 14,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    fontFamily: 'monospace'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#34d399' }}>
                    <span>{activeCamObj.label}</span>
                    <span>REC ●</span>
                  </div>

                  <div style={{ textAlign: 'center', color: '#a7f3d0' }}>
                    <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 6 }}>
                      {activeCamObj.room.toUpperCase()} SECTOR
                    </div>
                    <div style={{ fontSize: 12, color: '#6ee7b7' }}>
                      Weather: {weatherMode.toUpperCase()} • Active Agents: {agents.filter((a) => a.status === 'running').length}
                    </div>
                    <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 6 }}>
                      Motion sensors nominal • Doorways secured
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#64748b' }}>
                    <span>SIGNAL: 100%</span>
                    <span>HOOP STREAK: {hoopStreak}</span>
                  </div>
                </div>

                {/* Camera Selector Grid */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  {CCTV_CAMERAS.map((cam) => (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => setSelectedCam(cam.id)}
                      style={{
                        padding: '8px 10px',
                        borderRadius: 8,
                        border:
                          selectedCam === cam.id
                            ? '1px solid #34d399'
                            : '1px solid rgba(255,255,255,0.12)',
                        background:
                          selectedCam === cam.id ? 'rgba(16,185,129,0.2)' : 'rgba(15,23,42,0.65)',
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
              </div>
            </div>
          )}

          {/* ==================== TAB 2: FOCUS & AMBIENCE STUDIO ==================== */}
          {activeTab === 'focus' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr', gap: 20 }}>
              {/* Pomodoro Timer Card */}
              <div
                style={{
                  padding: 20,
                  borderRadius: 12,
                  background: 'rgba(255,255,255,0.05)',
                  border: '1px solid rgba(255,255,255,0.09)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 16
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
                    fontSize: 56,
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
                      padding: '10px 22px',
                      borderRadius: 9,
                      border: 'none',
                      background: pomodoro.running ? '#f59e0b' : '#10b981',
                      color: '#0f172a',
                      cursor: 'pointer',
                      fontWeight: 800,
                      fontSize: 14
                    }}
                  >
                    {pomodoro.running ? 'Pause' : 'Start Focus'}
                  </button>
                  <button
                    type="button"
                    onClick={onPomodoroReset}
                    style={{
                      padding: '10px 16px',
                      borderRadius: 9,
                      border: '1px solid rgba(255,255,255,0.2)',
                      background: 'rgba(255,255,255,0.08)',
                      color: '#f8fafc',
                      cursor: 'pointer',
                      fontWeight: 600,
                      fontSize: 14
                    }}
                  >
                    Reset
                  </button>
                </div>

                <div style={{ fontSize: 12, color: '#94a3b8' }}>
                  Completed focus sessions: <strong style={{ color: '#f8fafc' }}>{pomodoro.completedSessions}</strong>
                </div>
              </div>

              {/* Ambience, Vinyl, Weather & Lighting Controls */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {/* Mood Presets */}
                <div
                  style={{
                    padding: 16,
                    borderRadius: 12,
                    background: 'rgba(255,255,255,0.05)',
                    border: '1px solid rgba(255,255,255,0.09)'
                  }}
                >
                  <h4 style={{ margin: '0 0 10px 0', fontSize: 14 }}>Room Lighting Mood</h4>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    {PERSONAL_MOOD_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onMoodChange(preset.id)}
                        style={{
                          padding: '9px 12px',
                          borderRadius: 8,
                          border:
                            moodId === preset.id
                              ? `2px solid ${preset.biasColor}`
                              : '1px solid rgba(255,255,255,0.12)',
                          background: 'rgba(15,23,42,0.75)',
                          color: '#f8fafc',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          fontWeight: 600,
                          fontSize: 13
                        }}
                      >
                        <span
                          style={{
                            width: 12,
                            height: 12,
                            borderRadius: '50%',
                            background: preset.biasColor
                          }}
                        />
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Vinyl Turntable Selector */}
                <div
                  style={{
                    padding: 16,
                    borderRadius: 12,
                    background: 'rgba(255,255,255,0.05)',
                    border: '1px solid rgba(255,255,255,0.09)'
                  }}
                >
                  <h4 style={{ margin: '0 0 10px 0', fontSize: 14 }}>Vinyl Turntable & Lo-Fi</h4>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {VINYL_TRACKS.map((track, idx) => (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => onVinylSelect(idx)}
                        style={{
                          padding: '7px 12px',
                          borderRadius: 8,
                          border:
                            vinylIndex === idx
                              ? `1px solid ${track.labelColor}`
                              : '1px solid rgba(255,255,255,0.12)',
                          background:
                            vinylIndex === idx ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.65)',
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
                        padding: '7px 12px',
                        borderRadius: 8,
                        border: '1px solid rgba(255,255,255,0.12)',
                        background: vinylIndex === null ? 'rgba(239,68,68,0.28)' : 'rgba(15,23,42,0.65)',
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

                {/* Weather, Time & Room Switches */}
                <div
                  style={{
                    padding: 16,
                    borderRadius: 12,
                    background: 'rgba(255,255,255,0.05)',
                    border: '1px solid rgba(255,255,255,0.09)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10
                  }}
                >
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => onWeatherModeChange(weatherMode === 'rainy' ? 'clear' : 'rainy')}
                      style={{
                        padding: '7px 12px',
                        borderRadius: 8,
                        border: '1px solid rgba(255,255,255,0.16)',
                        background: weatherMode === 'rainy' ? 'rgba(56,189,248,0.28)' : 'rgba(15,23,42,0.7)',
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
                        padding: '7px 12px',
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
                        padding: '7px 12px',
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
                        padding: '7px 12px',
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

                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12 }}>
                    <span style={{ color: '#94a3b8' }}>Time of Day:</span>
                    {(['realtime', 'accelerated', 'fixed'] as const).map((tm) => (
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
                        {tm}
                      </button>
                    ))}
                    {timeMode === 'fixed' && (
                      <input
                        type="range"
                        min={0}
                        max={0.99}
                        step={0.01}
                        value={fixedTime}
                        onChange={(e) => onFixedTimeChange(Number(e.target.value))}
                        style={{ flex: 1 }}
                      />
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ==================== TAB 3: DESKTOP MINI-GAMES ==================== */}
          {activeTab === 'games' && <MiniGamesApp />}
        </div>

        {/* Bottom OS Dock / Taskbar */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            gap: 12,
            padding: '12px 18px',
            background: 'rgba(15, 23, 42, 0.94)',
            borderTop: '1px solid rgba(255,255,255,0.1)'
          }}
        >
          {(
            [
              { id: 'command', label: '🖥️ Command & CCTV Hub' },
              { id: 'focus', label: '🎧 Focus & Ambience Studio' },
              { id: 'games', label: '🎮 Desktop Mini-Games' }
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              style={{
                padding: '9px 18px',
                borderRadius: 10,
                border:
                  activeTab === tab.id
                    ? `2px solid ${mood.screenAccent}`
                    : '1px solid rgba(255,255,255,0.14)',
                background:
                  activeTab === tab.id ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.04)',
                color: '#f8fafc',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: 13
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
