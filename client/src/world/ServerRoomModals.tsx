import React, { useEffect, useState } from 'react';
import type { Agent, SystemMetrics, Task } from '@creature/shared';
import { soundEngine } from '../audio/soundEngine.js';
import { formatBytesHuman } from './ServerRoomProps.js';

export type ServerCoolingMode = 'normal' | 'high' | 'eco';

export const SERVER_PIN_STORAGE_KEY = 'creature-agent:server-room-pin';
export const MAX_KEYPAD_ATTEMPTS = 3;
export const KEYPAD_LOCKOUT_MS = 3000;

export interface ServerKeypadModalProps {
  isOpen: boolean;
  unlocked: boolean;
  currentPin: string;
  onClose: () => void;
  onUnlock: () => void;
  onLock: () => void;
  onChangePin: (nextPin: string) => void;
  onErrorFlash?: () => void;
}

export function ServerKeypadModal({
  isOpen,
  unlocked,
  currentPin,
  onClose,
  onUnlock,
  onLock,
  onChangePin,
  onErrorFlash
}: ServerKeypadModalProps): React.JSX.Element | null {
  const [entered, setEntered] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutUntil, setLockoutUntil] = useState<number | null>(null);
  const [lockoutRemainingSec, setLockoutRemainingSec] = useState(0);
  const [newPin, setNewPin] = useState('');
  const [pinSavedMsg, setPinSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setEntered('');
      setErrorMsg(null);
      setNewPin('');
      setPinSavedMsg(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!lockoutUntil) {
      setLockoutRemainingSec(0);
      return;
    }
    const tick = (): void => {
      const remaining = Math.ceil((lockoutUntil - Date.now()) / 1000);
      if (remaining <= 0) {
        setLockoutUntil(null);
        setLockoutRemainingSec(0);
        setFailedAttempts(0);
        setErrorMsg(null);
      } else {
        setLockoutRemainingSec(remaining);
      }
    };
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [lockoutUntil]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isLockedOut = lockoutUntil !== null && Date.now() < lockoutUntil;

  const handleDigit = (d: string): void => {
    if (isLockedOut || unlocked) return;
    if (entered.length >= 6) return;
    soundEngine.play('typing');
    setErrorMsg(null);
    setEntered((prev) => prev + d);
  };

  const handleClear = (): void => {
    if (isLockedOut) return;
    setEntered('');
    setErrorMsg(null);
  };

  const handleSubmit = (): void => {
    if (isLockedOut || unlocked) return;
    if (entered === currentPin) {
      soundEngine.play('chime-complete');
      setFailedAttempts(0);
      setErrorMsg(null);
      setEntered('');
      onUnlock();
      return;
    }
    soundEngine.play('chime-error');
    onErrorFlash?.();
    const nextFails = failedAttempts + 1;
    setFailedAttempts(nextFails);
    setEntered('');
    if (nextFails >= MAX_KEYPAD_ATTEMPTS) {
      setLockoutUntil(Date.now() + KEYPAD_LOCKOUT_MS);
      setErrorMsg('Too many failed attempts — keypad locked for 3s');
    } else {
      setErrorMsg(`Invalid PIN (${nextFails}/${MAX_KEYPAD_ATTEMPTS})`);
    }
  };

  const handleSaveNewPin = (e: React.FormEvent): void => {
    e.preventDefault();
    if (!/^\d{4,6}$/.test(newPin)) {
      setPinSavedMsg('PIN must be 4 to 6 digits');
      return;
    }
    onChangePin(newPin);
    soundEngine.play('activate');
    setNewPin('');
    setPinSavedMsg('PIN updated');
  };

  return (
    <div
      className="game-modal-backdrop"
      data-testid="server-keypad-modal"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(5, 10, 18, 0.72)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1200
      }}
      onClick={onClose}
    >
      <div
        className="game-modal"
        style={{
          width: 'min(360px, 92vw)',
          background: '#0f172a',
          color: '#e2e8f0',
          border: `2px solid ${unlocked ? '#22c55e' : errorMsg ? '#ef4444' : '#38bdf8'}`,
          borderRadius: '14px',
          padding: '1.25rem',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.55)',
          fontFamily: 'monospace'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '0.75rem'
          }}
        >
          <strong style={{ fontSize: '1rem' }}>
            {unlocked ? '🔓 SERVER ACCESS GRANTED' : '🔒 SERVER ROOM KEYPAD'}
          </strong>
          <button
            type="button"
            className="game-btn game-btn-xs game-btn-secondary"
            onClick={onClose}
            data-testid="server-keypad-close-btn"
          >
            ✕
          </button>
        </div>

        {!unlocked ? (
          <>
            <div
              data-testid="server-keypad-display"
              style={{
                background: '#020617',
                border: '1px solid #334155',
                borderRadius: '8px',
                padding: '0.65rem',
                textAlign: 'center',
                fontSize: '1.35rem',
                letterSpacing: '0.35em',
                minHeight: '2.6rem',
                marginBottom: '0.5rem',
                color: isLockedOut ? '#f87171' : '#38bdf8'
              }}
            >
              {isLockedOut
                ? `LOCKED ${lockoutRemainingSec}s`
                : entered.length > 0
                  ? '•'.repeat(entered.length)
                  : 'ENTER PIN'}
            </div>

            {errorMsg && (
              <div
                data-testid="server-keypad-error"
                style={{
                  color: '#f87171',
                  fontSize: '0.8rem',
                  textAlign: 'center',
                  marginBottom: '0.5rem'
                }}
              >
                {errorMsg}
              </div>
            )}

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: '0.45rem'
              }}
            >
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLR', '0', 'OK'].map((key) => {
                const isClear = key === 'CLR';
                const isOk = key === 'OK';
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={isLockedOut}
                    data-testid={`server-keypad-btn-${key}`}
                    onClick={() => {
                      if (isClear) handleClear();
                      else if (isOk) handleSubmit();
                      else handleDigit(key);
                    }}
                    style={{
                      padding: '0.7rem 0.5rem',
                      borderRadius: '8px',
                      border: '1px solid #334155',
                      background: isOk ? '#0284c7' : isClear ? '#7f1d1d' : '#1e293b',
                      color: '#f8fafc',
                      fontWeight: 700,
                      fontSize: '1rem',
                      cursor: isLockedOut ? 'not-allowed' : 'pointer',
                      opacity: isLockedOut ? 0.5 : 1
                    }}
                  >
                    {key}
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div style={{ fontSize: '0.85rem', color: '#86efac' }}>
              Door is currently unlocked for this session.
            </div>
            <button
              type="button"
              className="game-btn game-btn-sm"
              data-testid="server-keypad-relock-btn"
              style={{ background: '#b91c1c', color: '#fff' }}
              onClick={() => {
                soundEngine.play('activate');
                onLock();
              }}
            >
              🔒 Re-lock Server Room Door
            </button>

            <form
              onSubmit={handleSaveNewPin}
              style={{
                borderTop: '1px dashed #334155',
                paddingTop: '0.75rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.45rem'
              }}
            >
              <label style={{ fontSize: '0.78rem', color: '#cbd5e1' }}>
                Change Access PIN (4–6 digits):
              </label>
              <div style={{ display: 'flex', gap: '0.45rem' }}>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="New PIN"
                  data-testid="server-keypad-new-pin-input"
                  style={{
                    flex: 1,
                    padding: '0.45rem 0.6rem',
                    borderRadius: '6px',
                    border: '1px solid #334155',
                    background: '#020617',
                    color: '#f8fafc'
                  }}
                />
                <button
                  type="submit"
                  className="game-btn game-btn-sm game-btn-primary"
                  data-testid="server-keypad-save-pin-btn"
                >
                  Save
                </button>
              </div>
              {pinSavedMsg && (
                <div style={{ fontSize: '0.75rem', color: '#38bdf8' }}>{pinSavedMsg}</div>
              )}
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

export interface NocDashboardModalProps {
  isOpen: boolean;
  metrics: SystemMetrics | null;
  agents: readonly Agent[];
  tasks: readonly Task[];
  coolingMode: ServerCoolingMode;
  doorUnlocked: boolean;
  onChangeCoolingMode: (mode: ServerCoolingMode) => void;
  onToggleDoorLock: () => void;
  onClose: () => void;
}

export function NocDashboardModal({
  isOpen,
  metrics,
  agents,
  tasks,
  coolingMode,
  doorUnlocked,
  onChangeCoolingMode,
  onToggleDoorLock,
  onClose
}: NocDashboardModalProps): React.JSX.Element | null {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const cpu = metrics?.cpuPercent ?? 0;
  const mem = metrics?.memoryRssMb ?? 0;
  const dbBytes = metrics?.dbSizeBytes ?? 0;
  const runningAgents = agents.filter(
    (a) => !a.archivedAt && (a.status === 'running' || a.processStatus === 'running')
  );
  const inProgressTasks = tasks.filter((t) => t.status === 'in_progress');
  const failedTasks = tasks.filter((t) => t.status === 'failed');

  return (
    <div
      className="game-modal-backdrop"
      data-testid="noc-dashboard-modal"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(4, 9, 17, 0.78)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1200
      }}
      onClick={onClose}
    >
      <div
        className="game-modal"
        style={{
          width: 'min(760px, 94vw)',
          maxHeight: '86vh',
          overflowY: 'auto',
          background: '#09111e',
          color: '#e2e8f0',
          border: '2px solid #0ea5e9',
          borderRadius: '14px',
          padding: '1.25rem',
          fontFamily: 'monospace'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: '1px solid #1e293b',
            paddingBottom: '0.75rem',
            marginBottom: '1rem'
          }}
        >
          <div>
            <strong style={{ fontSize: '1.1rem', color: '#38bdf8' }}>
              📡 NOC TELEMETRY WALL — HOT/COLD AISLE
            </strong>
            <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
              6 × 42U RACKS · EAST WALL OPERATIONS DISPLAY
            </div>
          </div>
          <button
            type="button"
            className="game-btn game-btn-xs game-btn-secondary"
            onClick={onClose}
            data-testid="noc-dashboard-close-btn"
          >
            ✕ Close
          </button>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: '0.75rem',
            marginBottom: '1rem'
          }}
        >
          <div style={{ background: '#0f172a', padding: '0.75rem', borderRadius: '8px' }}>
            <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>CPU UTILIZATION</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#38bdf8' }}>
              {cpu.toFixed(1)}%
            </div>
          </div>
          <div style={{ background: '#0f172a', padding: '0.75rem', borderRadius: '8px' }}>
            <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>MEMORY RSS</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#a78bfa' }}>
              {mem.toFixed(1)} MB
            </div>
          </div>
          <div style={{ background: '#0f172a', padding: '0.75rem', borderRadius: '8px' }}>
            <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>ACTIVE AGENTS</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#4ade80' }}>
              {runningAgents.length} / {agents.filter((a) => !a.archivedAt).length}
            </div>
          </div>
          <div style={{ background: '#0f172a', padding: '0.75rem', borderRadius: '8px' }}>
            <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>SQLITE WAL</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#fbbf24' }}>
              {formatBytesHuman(dbBytes)}
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: '0.85rem'
          }}
        >
          <div style={{ background: '#0f172a', padding: '0.85rem', borderRadius: '8px' }}>
            <div style={{ fontWeight: 700, marginBottom: '0.5rem', color: '#38bdf8' }}>
              CRAC COOLING & POWER
            </div>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {(['normal', 'high', 'eco'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  data-testid={`noc-cooling-${mode}-btn`}
                  className="game-btn game-btn-xs"
                  style={{
                    background: coolingMode === mode ? '#0284c7' : '#1e293b',
                    color: '#f8fafc',
                    border: '1px solid #334155'
                  }}
                  onClick={() => onChangeCoolingMode(mode)}
                >
                  {mode === 'high' ? 'High Airflow' : mode === 'eco' ? 'Eco' : 'Normal'}
                </button>
              ))}
            </div>
          </div>

          <div style={{ background: '#0f172a', padding: '0.85rem', borderRadius: '8px' }}>
            <div style={{ fontWeight: 700, marginBottom: '0.5rem', color: '#38bdf8' }}>
              DOOR & TASK STATUS
            </div>
            <div style={{ fontSize: '0.82rem', marginBottom: '0.5rem' }}>
              Tasks: {inProgressTasks.length} in progress · {failedTasks.length} failed
            </div>
            <button
              type="button"
              className="game-btn game-btn-xs"
              data-testid="noc-toggle-door-btn"
              style={{
                background: doorUnlocked ? '#b91c1c' : '#15803d',
                color: '#fff'
              }}
              onClick={onToggleDoorLock}
            >
              {doorUnlocked ? '🔒 Lock Entrance Door' : '🔓 Unlock Entrance Door'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
