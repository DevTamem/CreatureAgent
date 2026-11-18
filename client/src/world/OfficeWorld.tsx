import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import type { Agent, Desk, Task } from '@creature/shared';
import { Player } from './Player.js';
import { Room } from './Room.js';
import { TargetHighlight, TargetingSystem, WorldCreatures } from './InteractionLayer.js';
import {
  buildInteractables,
  buildOccluders,
  interactionPrompt,
  isActivationKey,
  resolveInteraction
} from './interaction.js';
import type { Interactable, InteractionRequest } from './interaction.js';
import { bindWorkstationsToBackend } from './workstationBinding.js';
import { PALETTE, PLAYER, resolveWorkstations } from './worldConfig.js';
import { WorldAudio } from './WorldAudio.js';
import { buildStatusMap, detectStatusChimes } from './feedback.js';
import type { StatusMap } from './feedback.js';
import { clampVolume, DEFAULT_SOUND_VOLUME, soundEngine } from '../audio/soundEngine.js';
import type { AudioPreferences } from '../audio/soundEngine.js';

export function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      (window as unknown as { WebGLRenderingContext?: unknown }).WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    );
  } catch {
    return false;
  }
}

class WorldErrorBoundary extends React.Component<
  { children: React.ReactNode; onError: (message: string) => void },
  { error: string | null }
> {
  state = { error: null as string | null };

  static getDerivedStateFromError(error: unknown): { error: string } {
    return { error: error instanceof Error ? error.message : String(error) };
  }

  componentDidCatch(error: unknown): void {
    this.props.onError(error instanceof Error ? error.message : String(error));
  }

  render(): React.ReactNode {
    if (this.state.error) return null;
    return this.props.children;
  }
}

export function WorldFallback({
  reason,
  onOpenDashboard,
  interactables = [],
  onInteract
}: {
  reason: string;
  onOpenDashboard?: () => void;
  interactables?: readonly Interactable[];
  onInteract?: (request: InteractionRequest) => void;
}): React.JSX.Element {
  const computers = interactables.filter((i) => i.type === 'computer' && i.deskId);
  return (
    <div className="world-fallback" role="alert" data-testid="world-fallback">
      <h2>3D office unavailable</h2>
      <p>{reason}</p>
      <p>The 2D dashboard still has every essential action.</p>
      {onOpenDashboard && (
        <button type="button" className="game-btn game-btn-primary" onClick={onOpenDashboard}>
          Open 2D Dashboard
        </button>
      )}
      {onInteract && computers.length > 0 && (
        <div className="world-desk-actions" data-testid="world-fallback-computers">
          {computers.map((comp) => (
            <button
              key={comp.id}
              type="button"
              className="game-btn game-btn-xs game-btn-secondary"
              onClick={() => onInteract(resolveInteraction(comp))}
              data-testid={`world-computer-interact-${comp.deskId}`}
            >
              🖥️ Inspect {comp.deskId}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export interface OfficeWorldProps {
  /** True while any overlay/modal is open: releases pointer lock and stops movement. */
  overlayOpen?: boolean;
  onOpenDashboard?: () => void;
  /** Backend-confirmed desks, agents, and tasks used for workstation layout, creature models, and interaction targets. */
  desks?: readonly Desk[];
  agents?: readonly Agent[];
  tasks?: readonly Task[];
  /** Called once per activation; the host opens the matching shared panel. */
  onInteract?: (request: InteractionRequest) => void;
  /** Persisted sound preferences (mute + volume). */
  audio?: AudioPreferences;
  /** Called when the HUD mute/volume controls change the preferences. */
  onAudioChange?: (audio: AudioPreferences) => void;
}

const DEFAULT_AUDIO: AudioPreferences = { soundEnabled: true, soundVolume: DEFAULT_SOUND_VOLUME };
const EMPTY_DESKS: readonly Desk[] = [];
const EMPTY_AGENTS: readonly Agent[] = [];
const EMPTY_TASKS: readonly Task[] = [];
/** Ignore repeat activations within this window (ms) while the host opens its panel. */
const ACTIVATION_COOLDOWN_MS = 400;

function isEditableOrOverlayTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) {
    return true;
  }
  return Boolean(
    target.closest('.terminal-panel, .slide-over-drawer, .game-modal, .dashboard-overlay-open')
  );
}

export function OfficeWorld({
  overlayOpen = false,
  onOpenDashboard,
  desks = EMPTY_DESKS,
  agents = EMPTY_AGENTS,
  tasks = EMPTY_TASKS,
  onInteract,
  audio = DEFAULT_AUDIO,
  onAudioChange
}: OfficeWorldProps): React.JSX.Element {
  const [webgl] = useState(() => isWebGLAvailable());
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [debug, setDebug] = useState(false);
  const [sensitivity, setSensitivity] = useState<number>(PLAYER.defaultSensitivity);
  const [targetId, setTargetId] = useState<string | null>(null);
  const [pointTrigger, setPointTrigger] = useState(0);
  const handleLock = useCallback((v: boolean) => setLocked(v), []);

  const workstations = useMemo(() => resolveWorkstations(desks), [desks]);
  const boundWorkstations = useMemo(
    () => bindWorkstationsToBackend(workstations, agents, tasks, desks),
    [workstations, agents, tasks, desks]
  );
  const occluders = useMemo(() => buildOccluders(workstations), [workstations]);
  const interactables = useMemo(() => {
    const byDesk = new Map<string, string>();
    for (const b of boundWorkstations) {
      if (b.agent) {
        byDesk.set(b.ws.deskId, b.agent.id);
      }
    }
    return buildInteractables(byDesk, workstations);
  }, [boundWorkstations, workstations]);

  const interactActive = locked && !overlayOpen;
  const target = interactActive ? (interactables.find((i) => i.id === targetId) ?? null) : null;
  const targetAgentName = target?.agentId
    ? (agents.find((a) => a.id === target.agentId)?.name ?? null)
    : null;

  const targetRef = useRef(target);
  targetRef.current = target;
  const onInteractRef = useRef(onInteract);
  onInteractRef.current = onInteract;
  const lastActivation = useRef(0);

  const activate = useCallback(() => {
    setPointTrigger((c) => c + 1);
    const current = targetRef.current;
    if (!current) return;
    const now = performance.now();
    if (now - lastActivation.current < ACTIVATION_COOLDOWN_MS) return;
    lastActivation.current = now;
    soundEngine.play('activate');
    onInteractRef.current?.(resolveInteraction(current));
  }, []);

  // Subtle hover pop when the crosshair lands on a new interactable.
  useEffect(() => {
    if (target) soundEngine.play('hover');
  }, [target?.id]);

  // Chimes only on backend-confirmed status transitions (never on first snapshot / reconnect).
  const prevStatuses = useRef<StatusMap | null>(null);
  useEffect(() => {
    soundEngine.setPreferences(audio);
    const next = buildStatusMap(agents, tasks);
    for (const kind of detectStatusChimes(prevStatuses.current, next)) soundEngine.play(kind);
    prevStatuses.current = next;
  }, [agents, tasks]);

  const rootRef = useRef<HTMLDivElement>(null);
  const resumeLook = useCallback(() => {
    try {
      const result = rootRef.current?.querySelector('canvas')?.requestPointerLock() as unknown;
      if (result instanceof Promise) result.catch(() => undefined);
    } catch {
      /* refused; the player can press the button again */
    }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (overlayOpen || isEditableOrOverlayTarget(e.target)) {
        return;
      }
      if (e.code === 'F3') {
        e.preventDefault();
        setDebug((d) => !d);
        return;
      }
      if (isActivationKey(e)) {
        e.preventDefault();
        activate();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [activate, overlayOpen]);

  if (!webgl) {
    return (
      <WorldFallback
        reason="WebGL is not available in this browser."
        onOpenDashboard={onOpenDashboard}
        interactables={interactables}
        onInteract={onInteract}
      />
    );
  }
  if (error) {
    return (
      <WorldFallback
        reason={`The 3D scene failed to start: ${error}`}
        onOpenDashboard={onOpenDashboard}
        interactables={interactables}
        onInteract={onInteract}
      />
    );
  }

  return (
    <div
      ref={rootRef}
      className="world-root"
      data-testid="office-world"
      onClick={() => {
        // Click fallback: only while pointer-locked, so the first click just engages the lock.
        if (locked) activate();
      }}
    >
      <WorldErrorBoundary onError={setError}>
        <Canvas
          shadows="soft"
          camera={{ fov: 70, near: 0.05, far: 100, position: [PLAYER.spawn[0], PLAYER.eyeHeight, PLAYER.spawn[2]] }}
          dpr={[1, 2]}
          onCreated={({ gl }) => {
            gl.domElement.addEventListener('webglcontextlost', (e) => {
              e.preventDefault();
              setError('The WebGL context was lost.');
            });
          }}
        >
          <color attach="background" args={[PALETTE.sky]} />
          <Suspense fallback={null}>
            <WorldAudio boundWorkstations={boundWorkstations} audio={audio} enabled={interactActive} />
            <Physics gravity={[0, -12, 0]} debug={debug} timeStep="vary">
              <Room boundWorkstations={boundWorkstations} />
              <Player
                sensitivity={sensitivity}
                overlayOpen={overlayOpen}
                onLockChange={handleLock}
                pointTrigger={pointTrigger}
              />
            </Physics>
            <WorldCreatures boundWorkstations={boundWorkstations} occluders={occluders} />
            <TargetingSystem
              enabled={interactActive}
              interactables={interactables}
              occluders={occluders}
              onTargetChange={setTargetId}
            />
            <TargetHighlight target={target} />
          </Suspense>
        </Canvas>
      </WorldErrorBoundary>

      <div className="world-hud" data-testid="world-hud">
        <div
          className={`world-crosshair${target ? ' world-crosshair-active' : ''}`}
          data-testid="world-crosshair"
          data-targeting={target ? target.type : 'none'}
          aria-hidden="true"
        />
        {target && (
          <div className="world-interact-prompt" data-testid="world-interact-prompt" role="status">
            <kbd>E</kbd> {interactionPrompt(target, { agentName: targetAgentName })}
          </div>
        )}
        {!locked && !overlayOpen && (
          <button
            type="button"
            className="world-click-prompt"
            data-testid="world-click-prompt"
            onClick={(e) => {
              e.stopPropagation();
              resumeLook();
            }}
          >
            Click to look around · WASD to walk · E to interact · Tab / Esc for Dashboard
          </button>
        )}
        <div className="world-hud-controls">
          <label>
            Sensitivity
            <input
              type="range"
              min={0.0008}
              max={0.006}
              step={0.0002}
              value={sensitivity}
              onChange={(e) => setSensitivity(Number(e.target.value))}
              aria-label="Mouse sensitivity"
            />
          </label>
          <button
            type="button"
            className="game-btn game-btn-xs game-btn-secondary"
            aria-pressed={!audio.soundEnabled}
            onClick={() => onAudioChange?.({ ...audio, soundEnabled: !audio.soundEnabled })}
            data-testid="world-mute-toggle"
          >
            {audio.soundEnabled ? '🔊 Mute' : '🔇 Unmute'}
          </button>
          <label>
            Volume
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(audio.soundVolume * 100)}
              disabled={!audio.soundEnabled}
              onChange={(e) =>
                onAudioChange?.({ ...audio, soundVolume: clampVolume(Number(e.target.value) / 100) })
              }
              aria-label="Sound volume"
              data-testid="world-volume-slider"
            />
          </label>
          <button
            type="button"
            className="game-btn game-btn-xs game-btn-secondary"
            aria-pressed={debug}
            onClick={() => setDebug((d) => !d)}
            data-testid="world-debug-toggle"
          >
            Colliders (F3)
          </button>
        </div>
      </div>
    </div>
  );
}

export default OfficeWorld;
