import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import type { Agent, Desk, SystemMetrics, Task } from '@creature/shared';
import type { SocketConnectionManager } from '../realtime/socketManager.js';
import { Player } from './Player.js';
import { Room } from './Room.js';
import { nextProjectorSlideIndex } from './ConferenceRoomProps.js';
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
import {
  PLAYER,
  BREAKROOM_ARCADE_MACHINES,
  SERVER_DEFAULT_PIN,
  resolveWorkstations,
  type ArcadeGameId,
  type Vec3
} from './worldConfig.js';
import {
  NocDashboardModal,
  SERVER_PIN_STORAGE_KEY,
  ServerKeypadModal,
  type ServerCoolingMode
} from './ServerRoomModals.js';
import { WorldAudio } from './WorldAudio.js';
import { buildStatusMap, detectStatusChimes } from './feedback.js';
import type { StatusMap } from './feedback.js';
import { clampVolume, DEFAULT_SOUND_VOLUME, soundEngine } from '../audio/soundEngine.js';
import type { AudioPreferences } from '../audio/soundEngine.js';
import { formatTimeOfDayClock, type TimeMode } from './environmentConfig.js';
import { DayNightCycleTicker, useDayNightCycle } from './useDayNightCycle.js';
import {
  playerBuffStore,
  triggerCoffeeMachineInteraction,
  triggerVendingMachineInteraction,
  type PlayerBuffSnapshot
} from './navGraph.js';
import {
  STATIC_TRANSITION_DURATION_MS,
  cycleChannel,
  getTvChannelSpec,
  type TvChannelIndex
} from './tv/TvChannelManager.js';
import { cycleLofiStationIndex, getLofiStation } from '../audio/youtubeAudio.js';
import { WhiteboardOverlay } from './whiteboard/WhiteboardOverlay.js';
import { ArcadeOverlay } from './arcade/ArcadeOverlay.js';
import { ToonGradientProvider } from './toon/toonStyle.js';
import { CatPet } from './cat/CatPet.js';
import { CatHouse } from './cat/CatHouse.js';
import { DogPet } from './dog/DogPet.js';
import { DogBed } from './dog/DogBed.js';
import { petInteractionStore } from './petInteraction.js';
import { PetInteractionPrompt } from './PetInteractionPrompt.js';
import { hourFromTimeOfDay, isSleepTime } from './cat/catTypes.js';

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
  /** Live backend system telemetry (CPU, memory RSS, SQLite DB size) for Server Room & Conference Room (P18.3). */
  systemMetrics?: SystemMetrics | null;
  /** Shared Socket.IO manager for streaming live terminal output to 3D workstation monitors. */
  socketManager?: SocketConnectionManager;
  /** Controlled or initial Conference Room projector slide index (0..2). */
  projectorSlideIndex?: number;
  /** Called when the Conference Room projector slide cycles. */
  onProjectorSlideChange?: (nextSlideIndex: number) => void;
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
    target.closest(
      '.terminal-panel, .slide-over-drawer, .game-modal, .dashboard-overlay-open, .whiteboard-overlay'
    )
  );
}

export function OfficeWorld({
  overlayOpen = false,
  onOpenDashboard,
  desks = EMPTY_DESKS,
  agents = EMPTY_AGENTS,
  tasks = EMPTY_TASKS,
  systemMetrics = null,
  socketManager,
  projectorSlideIndex: controlledSlideIndex,
  onProjectorSlideChange,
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
  const [internalSlideIndex, setInternalSlideIndex] = useState(0);
  const [tvChannelIndex, setTvChannelIndex] = useState<TvChannelIndex>(0);
  const [tvIsStatic, setTvIsStatic] = useState(false);
  const [tvCctvExpanded, setTvCctvExpanded] = useState(false);
  const [whiteboardOpen, setWhiteboardOpen] = useState(false);
  const [arcadeGame, setArcadeGame] = useState<ArcadeGameId | null>(null);
  const [rgbLightsOn, setRgbLightsOn] = useState(true);
  const [officeSpeakersEnabled, setOfficeSpeakersEnabled] = useState(true);
  const [serverDoorUnlocked, setServerDoorUnlocked] = useState(false);
  const [serverKeypadOpen, setServerKeypadOpen] = useState(false);
  const [nocDashboardOpen, setNocDashboardOpen] = useState(false);
  const [serverCoolingMode, setServerCoolingMode] = useState<ServerCoolingMode>('normal');
  const [serverKeypadErrorFlash, setServerKeypadErrorFlash] = useState(false);
  const [projectorPoweredOn, setProjectorPoweredOn] = useState(true);
  const [serverPin, setServerPin] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(SERVER_PIN_STORAGE_KEY);
      return saved && /^\d{4,6}$/.test(saved) ? saved : SERVER_DEFAULT_PIN;
    } catch {
      return SERVER_DEFAULT_PIN;
    }
  });
  const effectiveOverlayOpen =
    overlayOpen || whiteboardOpen || arcadeGame !== null || serverKeypadOpen || nocDashboardOpen;
  const tvStaticTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const eHoldTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isEHoldingRef = useRef(false);
  const tvPoweredOn = getTvChannelSpec(tvChannelIndex).poweredOn;
  const [lofiStationIndex, setLofiStationIndex] = useState(0);
  const lofiStation = getLofiStation(lofiStationIndex);
  const cycleLofiStation = useCallback(() => {
    soundEngine.play('tv_switch');
    setLofiStationIndex((prev) => cycleLofiStationIndex(prev));
  }, []);
  const [buffState, setBuffState] = useState<PlayerBuffSnapshot>(() =>
    playerBuffStore.getState()
  );
  const [creaturePositions, setCreaturePositions] = useState<ReadonlyMap<string, Vec3>>(
    () => new Map()
  );
  const projectorSlideIndex = controlledSlideIndex ?? internalSlideIndex;

  useEffect(() => {
    return playerBuffStore.subscribe((snap) => setBuffState(snap));
  }, []);

  useEffect(() => {
    return () => {
      if (tvStaticTimerRef.current) {
        clearTimeout(tvStaticTimerRef.current);
      }
      if (eHoldTimerRef.current) {
        clearTimeout(eHoldTimerRef.current);
      }
    };
  }, []);

  const cycleTvChannel = useCallback(() => {
    setTvChannelIndex((prev) => {
      const next = cycleChannel(prev);
      const nextSpec = getTvChannelSpec(next);
      soundEngine.play('tv_switch');
      if (nextSpec.poweredOn) {
        soundEngine.play('tv_static');
      }
      soundEngine.setTvChannel(nextSpec.id, nextSpec.poweredOn);
      return next;
    });
    setTvIsStatic(true);
    if (tvStaticTimerRef.current) {
      clearTimeout(tvStaticTimerRef.current);
    }
    tvStaticTimerRef.current = setTimeout(() => {
      setTvIsStatic(false);
      tvStaticTimerRef.current = null;
      setTvChannelIndex((current) => {
        if (current === 1) {
          soundEngine.play('tv_news_jingle');
        }
        return current;
      });
    }, STATIC_TRANSITION_DURATION_MS);
  }, []);

  useEffect(() => {
    if (!buffState.caffeinated && !buffState.sugarRush) return;
    const interval = setInterval(() => {
      setBuffState(playerBuffStore.getState());
    }, 500);
    return () => clearInterval(interval);
  }, [buffState.caffeinated, buffState.sugarRush]);

  const cycleProjectorSlide = useCallback(() => {
    const next = nextProjectorSlideIndex(projectorSlideIndex);
    setInternalSlideIndex(next);
    onProjectorSlideChange?.(next);
  }, [onProjectorSlideChange, projectorSlideIndex]);
  const handleLock = useCallback((v: boolean) => setLocked(v), []);
  const {
    mode: timeMode,
    timeOfDay,
    weather,
    atmosphere,
    setMode: setTimeMode,
    setTimeOfDay,
    toggleWeather,
    stepFrame
  } = useDayNightCycle({
    initialMode: 'fixed',
    initialTimeOfDay: 0.5,
    initialWeather: 'clear'
  });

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
    return buildInteractables(byDesk, workstations, creaturePositions);
  }, [boundWorkstations, creaturePositions, workstations]);

  const interactActive = locked && !effectiveOverlayOpen;
  const target = interactActive ? (interactables.find((i) => i.id === targetId) ?? null) : null;
  const targetAgentName = target?.agentId
    ? (agents.find((a) => a.id === target.agentId)?.name ?? null)
    : null;

  const targetRef = useRef(target);
  targetRef.current = target;
  const interactActiveRef = useRef(interactActive);
  interactActiveRef.current = interactActive;
  // The cat only re-renders when the sleep window (12:00 AM - 7:00 AM) flips.
  const catSleepTime = isSleepTime(hourFromTimeOfDay(timeOfDay));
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
    const resolved = resolveInteraction(current);
    if (resolved.kind === 'coffee_brew') {
      triggerCoffeeMachineInteraction(soundEngine, playerBuffStore);
      onInteractRef.current?.(resolved);
      return;
    }
    if (resolved.kind === 'vending_dispense') {
      triggerVendingMachineInteraction(soundEngine, playerBuffStore);
      onInteractRef.current?.(resolved);
      return;
    }
    if (resolved.kind === 'speakerphone_toggle') {
      soundEngine.play('activate');
      setProjectorPoweredOn((v) => !v);
      onInteractRef.current?.(resolved);
      return;
    }
    if (resolved.kind === 'tv_channel') {
      cycleTvChannel();
    } else if (resolved.kind === 'conference_whiteboard') {
      soundEngine.play('activate');
      setWhiteboardOpen(true);
    } else if (resolved.kind === 'arcade_game') {
      const machine = BREAKROOM_ARCADE_MACHINES.find((m) => m.id === resolved.interactableId);
      soundEngine.play('activate');
      setArcadeGame(machine?.game ?? 'snake');
    } else if (resolved.kind === 'rgb_toggle') {
      soundEngine.play('activate');
      setRgbLightsOn((v) => !v);
    } else if (resolved.kind === 'speaker_toggle') {
      soundEngine.play('activate');
      setOfficeSpeakersEnabled((v) => !v);
    } else if (resolved.kind === 'noc_monitor_wall') {
      soundEngine.play('activate');
      setNocDashboardOpen(true);
    } else if (resolved.kind === 'server_cooling_toggle') {
      soundEngine.play('activate');
      setServerCoolingMode((m) => (m === 'normal' ? 'high' : m === 'high' ? 'eco' : 'normal'));
    } else if (resolved.kind === 'server_door_keypad') {
      soundEngine.play('activate');
      setServerKeypadOpen(true);
    } else {
      soundEngine.play('activate');
      if (resolved.kind === 'projector_cycle') {
        cycleProjectorSlide();
      }
    }
    onInteractRef.current?.(resolved);
  }, [cycleProjectorSlide, cycleTvChannel]);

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
    const onKeyDown = (e: KeyboardEvent): void => {
      if (effectiveOverlayOpen || isEditableOrOverlayTarget(e.target)) {
        return;
      }
      if (e.code === 'F3') {
        e.preventDefault();
        setDebug((d) => !d);
        return;
      }
      if (e.code === 'Escape' && isEHoldingRef.current) {
        isEHoldingRef.current = false;
        setTvCctvExpanded(false);
        return;
      }
      if (e.code === 'KeyR' && !e.repeat && tvChannelIndex === 2 && tvPoweredOn) {
        e.preventDefault();
        cycleLofiStation();
        return;
      }
      if (e.code === 'KeyE' && !e.repeat) {
        if (targetRef.current?.type === 'breakroom-tv') {
          e.preventDefault();
          isEHoldingRef.current = false;
          if (eHoldTimerRef.current) {
            clearTimeout(eHoldTimerRef.current);
          }
          // Start hold timer for enlarged 70% CCTV view
          eHoldTimerRef.current = setTimeout(() => {
            isEHoldingRef.current = true;
            setTvCctvExpanded(true);
            soundEngine.play('activate');
          }, 240);
          return;
        }
        // Petting never overrides a targeted scene interactable.
        if (!targetRef.current && interactActiveRef.current) {
          const petTarget = petInteractionStore.requestPet();
          if (petTarget) {
            e.preventDefault();
            soundEngine.play(petTarget === 'dog' ? 'puppy_bark' : 'activate');
            return;
          }
          if (petInteractionStore.pokeSleepingPet()) {
            e.preventDefault();
            return;
          }
        }
        if (isActivationKey(e)) {
          e.preventDefault();
          activate();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent): void => {
      if (e.code === 'KeyE') {
        if (eHoldTimerRef.current) {
          clearTimeout(eHoldTimerRef.current);
          eHoldTimerRef.current = null;
        }
        if (isEHoldingRef.current) {
          isEHoldingRef.current = false;
          setTvCctvExpanded(false);
          return;
        }
        // If it was a quick tap (< 240ms) on breakroom-tv, cycle channel
        if (targetRef.current?.type === 'breakroom-tv') {
          activate();
        }
      }
    };

    const onBlur = (): void => {
      if (eHoldTimerRef.current) {
        clearTimeout(eHoldTimerRef.current);
        eHoldTimerRef.current = null;
      }
      isEHoldingRef.current = false;
      setTvCctvExpanded(false);
    };

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      if (eHoldTimerRef.current) {
        clearTimeout(eHoldTimerRef.current);
      }
    };
  }, [activate, cycleLofiStation, effectiveOverlayOpen, tvChannelIndex, tvPoweredOn]);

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
          <color attach="background" args={[atmosphere.skyColor]} />
          <ToonGradientProvider>
          <DayNightCycleTicker mode={timeMode} onStepFrame={stepFrame} />
          <Suspense fallback={null}>
            <WorldAudio
              boundWorkstations={boundWorkstations}
              audio={audio}
              enabled={interactActive}
              weather={weather}
              tvChannelIndex={tvChannelIndex}
              tvIsStatic={tvIsStatic}
              tvPoweredOn={tvPoweredOn}
              officeSpeakersEnabled={officeSpeakersEnabled}
              lofiVideoId={lofiStation.videoId}
            />
            <Physics gravity={[0, -12, 0]} debug={debug} timeStep="vary">
              <Room
                boundWorkstations={boundWorkstations}
                atmosphere={atmosphere}
                weather={weather}
                agents={agents}
                tasks={tasks}
                systemMetrics={systemMetrics}
                socketManager={socketManager}
                projectorSlideIndex={projectorSlideIndex}
                onCycleProjectorSlide={cycleProjectorSlide}
                caffeinated={buffState.caffeinated}
                sugarRush={buffState.sugarRush}
                lastVendingSnack={buffState.lastSnack}
                projectorPoweredOn={projectorPoweredOn}
                tvPoweredOn={tvPoweredOn}
                tvChannelIndex={tvChannelIndex}
                tvIsStatic={tvIsStatic}
                tvCctvExpanded={tvCctvExpanded}
                lofiStationLabel={lofiStation.shortLabel}
                rgbLightsOn={rgbLightsOn}
                officeSpeakersEnabled={officeSpeakersEnabled}
                targetedInteractableId={targetId}
                serverCoolingMode={serverCoolingMode}
                serverDoorUnlocked={serverDoorUnlocked}
                serverKeypadErrorFlash={serverKeypadErrorFlash}
              />
              <CatHouse />
              <DogBed />
              <Player
                sensitivity={sensitivity}
                overlayOpen={effectiveOverlayOpen}
                onLockChange={handleLock}
                pointTrigger={pointTrigger}
                caffeinated={buffState.caffeinated}
              />
            </Physics>
            <WorldCreatures
              boundWorkstations={boundWorkstations}
              agents={agents}
              tasks={tasks}
              occluders={occluders}
              tvChannelIndex={tvChannelIndex}
              tvPoweredOn={tvPoweredOn}
              onCreaturePositionsChange={setCreaturePositions}
            />
            <CatPet isSleepTime={catSleepTime} />
            <DogPet isSleepTime={catSleepTime} />
            <TargetingSystem
              enabled={interactActive}
              interactables={interactables}
              occluders={occluders}
              onTargetChange={setTargetId}
            />
            <TargetHighlight target={target} />
          </Suspense>
        </ToonGradientProvider>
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
            <kbd>E</kbd>{' '}
            {interactionPrompt(target, {
              agentName: targetAgentName,
              tvPoweredOn,
              rgbLightsOn,
              officeSpeakersEnabled,
              serverDoorUnlocked,
              serverCoolingMode,
              projectorPoweredOn
            })}
            {target.type === 'breakroom-tv' && (
              <span
                style={{
                  opacity: 0.85,
                  marginLeft: '0.45rem',
                  fontSize: '0.85em',
                  color: '#059669'
                }}
              >
                · Hold [E] for Camera
                {tvChannelIndex === 2 && tvPoweredOn ? ` · [R] ${lofiStation.shortLabel}` : ''}
              </span>
            )}
          </div>
        )}
        {interactActive && !target && <PetInteractionPrompt />}
        {tvCctvExpanded && (
          <div
            className="world-cctv-expanded-frame"
            data-testid="world-cctv-expanded-frame"
            style={{
              position: 'fixed',
              inset: 0,
              pointerEvents: 'none',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 50
            }}
          >
            <div
              style={{
                width: '70vw',
                height: '70vh',
                boxSizing: 'border-box',
                border: '3px solid rgba(52, 211, 153, 0.85)',
                borderRadius: '12px',
                boxShadow:
                  '0 0 35px rgba(52, 211, 153, 0.35), inset 0 0 25px rgba(52, 211, 153, 0.12)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                padding: '16px 20px',
                pointerEvents: 'none'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span
                  style={{
                    color: '#ef4444',
                    fontWeight: 'bold',
                    fontFamily: 'monospace',
                    fontSize: '15px',
                    letterSpacing: '1px'
                  }}
                >
                  ● REC · LIVE
                </span>
                <span
                  style={{
                    color: '#34d399',
                    fontWeight: 'bold',
                    fontFamily: 'monospace',
                    fontSize: '13px',
                    letterSpacing: '1px'
                  }}
                >
                  CAM-01 · MAIN OFFICE (70% VIEW)
                </span>
              </div>
              <div style={{ textAlign: 'center' }}>
                <span
                  style={{
                    background: 'rgba(15, 23, 42, 0.92)',
                    border: '1px solid #34d399',
                    color: '#a7f3d0',
                    padding: '5px 16px',
                    borderRadius: '6px',
                    fontSize: '13px',
                    fontFamily: 'monospace',
                    letterSpacing: '0.5px'
                  }}
                >
                  [RELEASE E TO EXIT CAMERA VIEW]
                </span>
              </div>
            </div>
          </div>
        )}
        {!locked && !effectiveOverlayOpen && (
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
          <label>
            Cycle
            <select
              value={timeMode}
              onChange={(e) => setTimeMode(e.target.value as TimeMode)}
              aria-label="Day/night cycle mode"
              data-testid="world-time-mode-select"
            >
              <option value="fixed">Fixed</option>
              <option value="accelerated">Accelerated (10m)</option>
              <option value="realtime">Real-time</option>
            </select>
          </label>
          <label>
            Time ({formatTimeOfDayClock(timeOfDay)})
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={timeOfDay}
              onChange={(e) => setTimeOfDay(Number(e.target.value))}
              aria-label="Time of day"
              data-testid="world-time-slider"
            />
          </label>
          <button
            type="button"
            className="game-btn game-btn-xs game-btn-secondary"
            aria-pressed={weather === 'rainy'}
            onClick={toggleWeather}
            data-testid="world-weather-toggle"
          >
            {weather === 'rainy' ? '🌧️ Rainy' : '☀️ Clear'}
          </button>
          {buffState.caffeinated && (
            <span
              className="game-pill"
              data-testid="world-caffeinated-badge"
              style={{ background: '#fef3c7', color: '#92400e', fontWeight: 700 }}
            >
              ☕ Caffeinated +20% ({Math.max(1, Math.ceil(buffState.remainingMs / 1000))}s)
            </span>
          )}
          {buffState.sugarRush && (
            <span
              className="game-pill"
              data-testid="world-sugar-rush-badge"
              style={{ background: '#fce7f3', color: '#9d174d', fontWeight: 700 }}
            >
              {buffState.lastSnack?.emoji ?? '🍬'} {buffState.lastSnack?.label ?? 'Sugar Rush'} +15% (
              {Math.max(1, Math.ceil(buffState.sugarRushRemainingMs / 1000))}s)
            </span>
          )}
        </div>
      </div>
      <WhiteboardOverlay isOpen={whiteboardOpen} onClose={() => setWhiteboardOpen(false)} />
      <ArcadeOverlay game={arcadeGame} onClose={() => setArcadeGame(null)} />
      <ServerKeypadModal
        isOpen={serverKeypadOpen}
        unlocked={serverDoorUnlocked}
        currentPin={serverPin}
        onClose={() => setServerKeypadOpen(false)}
        onUnlock={() => {
          setServerDoorUnlocked(true);
          setServerKeypadOpen(false);
        }}
        onLock={() => {
          setServerDoorUnlocked(false);
          setServerKeypadOpen(false);
        }}
        onChangePin={(nextPin) => {
          setServerPin(nextPin);
          try {
            localStorage.setItem(SERVER_PIN_STORAGE_KEY, nextPin);
          } catch {
            /* ignore storage errors */
          }
        }}
        onErrorFlash={() => {
          setServerKeypadErrorFlash(true);
          setTimeout(() => setServerKeypadErrorFlash(false), 600);
        }}
      />
      <NocDashboardModal
        isOpen={nocDashboardOpen}
        metrics={systemMetrics}
        agents={agents}
        tasks={tasks}
        coolingMode={serverCoolingMode}
        doorUnlocked={serverDoorUnlocked}
        onChangeCoolingMode={setServerCoolingMode}
        onToggleDoorLock={() => setServerDoorUnlocked((v) => !v)}
        onClose={() => setNocDashboardOpen(false)}
      />
    </div>
  );
}

export default OfficeWorld;
