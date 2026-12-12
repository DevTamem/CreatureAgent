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
  CINEMA_SEATS,
  PERSONAL_BASKETBALL,
  PERSONAL_CHAIR,
  resolveWorkstations,
  type ArcadeGameId,
  type SeatAnchor,
  type Vec3
} from './worldConfig.js';
import { WorkshopTrophyModal } from './WorkshopModals.js';
import { WorldAudio } from './WorldAudio.js';
import { buildStatusMap, detectStatusChimes } from './feedback.js';
import type { StatusMap } from './feedback.js';
import { DEFAULT_SOUND_VOLUME, soundEngine } from '../audio/soundEngine.js';
import type { AudioPreferences } from '../audio/soundEngine.js';
import {
  DayNightCycleTicker,
  useDayNightCycle,
  type DayNightCycleState
} from './useDayNightCycle.js';
import { WorldControlsHud } from './WorldControlsHud.js';
import {
  isInteractiveRoomDoorId,
  toggleDoorManualMode,
  type RoomDoorId,
  type RoomDoorManualMode
} from './RoomDoors.js';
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
import { CinemaYoutubeModal } from './cinema/CinemaYoutubeModal.js';
import {
  DEFAULT_CINEMA_VIDEOS,
  searchYoutubeVideos,
  type YoutubeVideoItem
} from './cinema/cinemaYoutube.js';
import {
  RUBBER_DUCK_WISDOM,
  VINYL_TRACKS,
  type PersonalMoodId
} from './PersonalOfficeProps.js';
import {
  DesktopCctvCapture,
  type DesktopCctvCameraId
} from './tv/CctvChannel.js';
import {
  PersonalMonitorOs,
  formatPomodoro,
  type PersonalOsTabId,
  type PomodoroState
} from '../components/personal-os/PersonalMonitorOs.js';
import {
  loadSavedWallpaper,
  type WallpaperId
} from '../components/personal-os/personalOsWallpapers.js';
import {
  loadSavedAvatarId,
  type LockAvatarId
} from '../components/personal-os/personalOsLock.js';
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
  /** Optional externally-managed day/night cycle state shared with the dashboard. */
  dayNightCycle?: DayNightCycleState;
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
  onAudioChange,
  dayNightCycle: controlledDayNightCycle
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
  const [workshopTrophyOpen, setWorkshopTrophyOpen] = useState(false);
  const [projectorPoweredOn, setProjectorPoweredOn] = useState(true);
  // Cinema & YouTube state
  const [cinemaDimmed, setCinemaDimmed] = useState(false);
  const [cinemaRemoteOpen, setCinemaRemoteOpen] = useState(false);
  const [cinemaCurrentVideo, setCinemaCurrentVideo] = useState<YoutubeVideoItem | null>(null);
  const [cinemaSearchQuery, setCinemaSearchQuery] = useState('');
  const [cinemaSearchResults, setCinemaSearchResults] = useState<readonly YoutubeVideoItem[]>(
    DEFAULT_CINEMA_VIDEOS
  );
  const [cinemaSearchLoading, setCinemaSearchLoading] = useState(false);
  const [cinemaSearchSource, setCinemaSearchSource] = useState<
    'youtube' | 'oembed' | 'fallback' | null
  >(null);
  const [cinemaRecentVideos, setCinemaRecentVideos] = useState<readonly YoutubeVideoItem[]>(() => {
    try {
      const raw = window.localStorage.getItem('creature_cinema_recent_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.slice(0, 12) : [];
    } catch {
      return [];
    }
  });
  const [doorManualModes, setDoorManualModes] = useState<Record<RoomDoorId, RoomDoorManualMode>>({
    'door-conference': 'auto',
    'door-workshop': 'auto',
    'door-breakroom': 'auto',
    'door-patio': 'auto',
    'door-personal': 'auto'
  });
  const [roomDoorOpenStates, setRoomDoorOpenStates] = useState<Record<RoomDoorId, boolean>>({
    'door-conference': false,
    'door-workshop': false,
    'door-breakroom': false,
    'door-patio': false,
    'door-personal': false
  });
  // Seated state (shared between Personal Office executive chair and Cinema Room recliners)
  const [activeSeatId, setActiveSeatId] = useState<string | null>(null);
  const personalSeated = activeSeatId === PERSONAL_CHAIR.id;
  const activeCinemaSeat = useMemo(
    () => (activeSeatId ? (CINEMA_SEATS.find((s) => s.id === activeSeatId) ?? null) : null),
    [activeSeatId]
  );
  const activeSeatAnchor: SeatAnchor | null = personalSeated ? PERSONAL_CHAIR : activeCinemaSeat;
  const [personalOsOpen, setPersonalOsOpen] = useState(false);
  const [personalOsLocked, setPersonalOsLocked] = useState(true);
  const [personalLockAvatarId, setPersonalLockAvatarId] = useState<LockAvatarId>(() =>
    loadSavedAvatarId()
  );
  const [personalOsTab, setPersonalOsTab] = useState<PersonalOsTabId>('command');
  const [desktopCctvCam, setDesktopCctvCam] = useState<DesktopCctvCameraId>('cam-main');
  const desktopCctvCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [personalMoodId, setPersonalMoodId] = useState<PersonalMoodId>('warm-study');
  const [personalWallpaperId, setPersonalWallpaperId] = useState<WallpaperId>(() =>
    loadSavedWallpaper()
  );
  const [personalVinylIndex, setPersonalVinylIndex] = useState<number | null>(null);
  const [personalLavaOn, setPersonalLavaOn] = useState(true);
  const [personalFloorLampOn, setPersonalFloorLampOn] = useState(true);
  const [personalDndOn, setPersonalDndOn] = useState(false);
  const [personalCradleTrigger, setPersonalCradleTrigger] = useState(0);
  const [personalDuckTrigger, setPersonalDuckTrigger] = useState(0);
  const [holdingBasketball, setHoldingBasketball] = useState(false);
  const holdingBasketballRef = useRef(false);
  holdingBasketballRef.current = holdingBasketball;
  const [basketballPos, setBasketballPos] = useState<Vec3>(PERSONAL_BASKETBALL.spawnPosition);
  const [basketballThrowTrigger, setBasketballThrowTrigger] = useState(0);
  const [basketballResetTrigger, setBasketballResetTrigger] = useState(0);
  const [personalHoopScore, setPersonalHoopScore] = useState(0);
  const [personalHoopStreak, setPersonalHoopStreak] = useState(0);
  const [personalToast, setPersonalToast] = useState<string | null>(null);
  const personalToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pomodoro, setPomodoro] = useState<PomodoroState>({
    mode: 'focus',
    secondsLeft: 25 * 60,
    running: false,
    completedSessions: 0
  });

  const showPersonalToast = useCallback((msg: string) => {
    setPersonalToast(msg);
    if (personalToastTimerRef.current) clearTimeout(personalToastTimerRef.current);
    personalToastTimerRef.current = setTimeout(() => {
      setPersonalToast(null);
      personalToastTimerRef.current = null;
    }, 4200);
  }, []);

  // Pomodoro tick effect
  useEffect(() => {
    if (!pomodoro.running) return;
    const id = setInterval(() => {
      setPomodoro((prev) => {
        if (!prev.running) return prev;
        if (prev.secondsLeft <= 1) {
          soundEngine.play('chime-complete');
          const nextCompleted =
            prev.mode === 'focus' ? prev.completedSessions + 1 : prev.completedSessions;
          return {
            ...prev,
            secondsLeft: 0,
            running: false,
            completedSessions: nextCompleted
          };
        }
        return { ...prev, secondsLeft: prev.secondsLeft - 1 };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [pomodoro.running]);

  const handleSelectVinyl = useCallback((idx: number | null) => {
    setPersonalVinylIndex(idx);
    if (idx !== null) {
      const track = VINYL_TRACKS[idx % VINYL_TRACKS.length]!;
      setLofiStationIndex(track.stationIndex);
      soundEngine.play('activate');
      showPersonalToast(`♪ Vinyl spinning: ${track.title}`);
    } else {
      soundEngine.play('activate');
      showPersonalToast('Vinyl turntable stopped');
    }
  }, [showPersonalToast]);

  const handleHoopScore = useCallback(() => {
    setPersonalHoopScore((s) => s + 1);
    setPersonalHoopStreak((st) => st + 1);
    showPersonalToast('🏀 SWISH! +1 point!');
  }, [showPersonalToast]);
  const roomDoorOpenStatesRef = useRef(roomDoorOpenStates);
  roomDoorOpenStatesRef.current = roomDoorOpenStates;

  const handleResetDoorManualMode = useCallback((doorId: RoomDoorId) => {
    setDoorManualModes((prev) => (prev[doorId] === 'auto' ? prev : { ...prev, [doorId]: 'auto' }));
  }, []);

  const handleDoorEffectiveOpenChange = useCallback((doorId: RoomDoorId, open: boolean) => {
    setRoomDoorOpenStates((prev) => (prev[doorId] === open ? prev : { ...prev, [doorId]: open }));
  }, []);
  const effectiveOverlayOpen =
    overlayOpen ||
    whiteboardOpen ||
    arcadeGame !== null ||
    workshopTrophyOpen ||
    personalOsOpen ||
    cinemaRemoteOpen;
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
  const creaturePositionList = useMemo(
    () => [...creaturePositions.values()],
    [creaturePositions]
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

  const handleCinemaSearch = useCallback(async (query: string) => {
    setCinemaSearchQuery(query);
    setCinemaSearchLoading(true);
    try {
      const { results, source } = await searchYoutubeVideos(query, 12);
      setCinemaSearchResults(results);
      setCinemaSearchSource(source);
    } finally {
      setCinemaSearchLoading(false);
    }
  }, []);

  const handleCinemaSelectVideo = useCallback((video: YoutubeVideoItem) => {
    setCinemaCurrentVideo(video);
    setProjectorPoweredOn(true);
    setCinemaRecentVideos((prev) => {
      const next = [video, ...prev.filter((v) => v.videoId !== video.videoId)].slice(0, 12);
      try {
        window.localStorage.setItem('creature_cinema_recent_v1', JSON.stringify(next));
      } catch {
        /* ignore storage quota errors */
      }
      return next;
    });
  }, []);

  const handleCinemaToggleDimmer = useCallback(() => {
    soundEngine.play('activate');
    setCinemaDimmed((prev) => {
      const next = !prev;
      showPersonalToast(
        next ? '🌙 Cinema: Movie Mode (Lights Dimmed)' : '💡 Cinema: Intermission Lights On'
      );
      return next;
    });
  }, [showPersonalToast]);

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
  const internalDayNightCycle = useDayNightCycle({
    initialMode: 'realtime',
    initialWeather: 'clear',
    enabled: !controlledDayNightCycle
  });
  const {
    mode: timeMode,
    timeOfDay,
    weather,
    atmosphere,
    setMode: setTimeMode,
    setTimeOfDay,
    toggleWeather,
    stepFrame
  } = controlledDayNightCycle ?? internalDayNightCycle;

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
    return buildInteractables(
      byDesk,
      workstations,
      creaturePositions,
      holdingBasketball ? null : basketballPos
    );
  }, [basketballPos, boundWorkstations, creaturePositions, holdingBasketball, workstations]);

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
    const now = performance.now();
    if (holdingBasketballRef.current) {
      if (now - lastActivation.current < 220) return;
      lastActivation.current = now;
      soundEngine.play('hover');
      setHoldingBasketball(false);
      setBasketballThrowTrigger((n) => n + 1);
      return;
    }
    const current = targetRef.current;
    if (!current) return;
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
    if (resolved.kind === 'cinema_dimmer_toggle') {
      handleCinemaToggleDimmer();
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
    } else if (resolved.kind === 'workshop_trophy_case') {
      soundEngine.play('activate');
      setWorkshopTrophyOpen(true);
    } else if (resolved.kind === 'room_door_toggle') {
      soundEngine.play('activate');
      if (isInteractiveRoomDoorId(resolved.interactableId)) {
        const doorId = resolved.interactableId;
        const currentlyOpen = roomDoorOpenStatesRef.current[doorId];
        setDoorManualModes((prev) => ({
          ...prev,
          [doorId]: toggleDoorManualMode(currentlyOpen)
        }));
      }
    } else if (resolved.kind === 'personal_sit_toggle') {
      soundEngine.play('activate');
      setActiveSeatId((prev) => (prev === PERSONAL_CHAIR.id ? null : PERSONAL_CHAIR.id));
    } else if (resolved.kind === 'cinema_sit_toggle') {
      soundEngine.play('activate');
      setActiveSeatId((prev) =>
        prev === resolved.interactableId ? null : resolved.interactableId
      );
    } else if (resolved.kind === 'personal_monitor_os') {
      soundEngine.play('activate');
      setActiveSeatId(PERSONAL_CHAIR.id);
      setPersonalOsOpen(true);
    } else if (resolved.kind === 'personal_vinyl_cycle') {
      setPersonalVinylIndex((prev) => {
        const next = prev === null ? 0 : prev + 1 >= VINYL_TRACKS.length ? null : prev + 1;
        if (next !== null) {
          const track = VINYL_TRACKS[next]!;
          setLofiStationIndex(track.stationIndex);
          soundEngine.play('activate');
          showPersonalToast(`♪ Vinyl spinning: ${track.title}`);
        } else {
          soundEngine.play('activate');
          showPersonalToast('Vinyl turntable stopped');
        }
        return next;
      });
    } else if (resolved.kind === 'personal_basketball_pickup') {
      soundEngine.play('activate');
      setHoldingBasketball(true);
      showPersonalToast('🏀 Picked up basketball! Aim at the hoop & Click or [E] to throw.');
    } else if (resolved.kind === 'personal_hoop_shoot') {
      soundEngine.play('activate');
      setHoldingBasketball(false);
      setBasketballResetTrigger((n) => n + 1);
      showPersonalToast('🏀 Basketball recalled to court');
    } else if (resolved.kind === 'personal_fidget_cradle') {
      soundEngine.play('activate');
      setPersonalCradleTrigger((n) => n + 1);
    } else if (resolved.kind === 'personal_fidget_lava') {
      soundEngine.play('activate');
      setPersonalLavaOn((v) => !v);
    } else if (resolved.kind === 'personal_fidget_duck') {
      soundEngine.play('hover');
      setPersonalDuckTrigger((n) => n + 1);
      const quote = RUBBER_DUCK_WISDOM[Math.floor(Math.random() * RUBBER_DUCK_WISDOM.length)]!;
      showPersonalToast(`🦆 ${quote}`);
    } else if (resolved.kind === 'personal_floor_lamp_toggle') {
      soundEngine.play('activate');
      setPersonalFloorLampOn((v) => !v);
    } else if (resolved.kind === 'personal_dnd_toggle') {
      soundEngine.play('activate');
      setPersonalDndOn((v) => {
        const next = !v;
        showPersonalToast(next ? '🚪 Do Not Disturb: ON' : '🚪 Personal Office: Welcome In');
        return next;
      });
    } else {
      soundEngine.play('activate');
      if (resolved.kind === 'projector_cycle') {
        setCinemaRemoteOpen(true);
      }
    }
    onInteractRef.current?.(resolved);
  }, [cycleTvChannel, handleCinemaToggleDimmer, showPersonalToast]);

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
      if (e.code === 'KeyR' && !e.repeat && holdingBasketballRef.current) {
        e.preventDefault();
        soundEngine.play('activate');
        setHoldingBasketball(false);
        setBasketballResetTrigger((n) => n + 1);
        showPersonalToast('🏀 Basketball returned to court');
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
              personalVinylActive={personalVinylIndex !== null}
            />
            <Physics gravity={[0, -12, 0]} debug={debug} timeStep="vary">
              <Room
                boundWorkstations={boundWorkstations}
                atmosphere={atmosphere}
                weather={weather}
                timeMode={timeMode}
                timeOfDay={timeOfDay}
                sweepClockSeconds={timeMode === 'fixed'}
                agents={agents}
                tasks={tasks}
                desks={desks}
                systemMetrics={systemMetrics}
                socketManager={socketManager}
                projectorSlideIndex={projectorSlideIndex}
                onCycleProjectorSlide={cycleProjectorSlide}
                caffeinated={buffState.caffeinated}
                sugarRush={buffState.sugarRush}
                lastVendingSnack={buffState.lastSnack}
                projectorPoweredOn={projectorPoweredOn}
                cinemaDimmed={cinemaDimmed}
                cinemaCurrentVideo={cinemaCurrentVideo}
                cinemaSearchQuery={cinemaSearchQuery}
                cinemaSearchResults={cinemaSearchResults}
                cinemaSearchLoading={cinemaSearchLoading}
                onCinemaSearch={handleCinemaSearch}
                onCinemaSelectVideo={handleCinemaSelectVideo}
                onCinemaStopVideo={() => setCinemaCurrentVideo(null)}
                onCinemaOpenRemote={() => setCinemaRemoteOpen(true)}
                onCinemaToggleDimmer={handleCinemaToggleDimmer}
                tvPoweredOn={tvPoweredOn}
                tvChannelIndex={tvChannelIndex}
                tvIsStatic={tvIsStatic}
                tvCctvExpanded={tvCctvExpanded}
                lofiStationLabel={lofiStation.shortLabel}
                rgbLightsOn={rgbLightsOn}
                officeSpeakersEnabled={officeSpeakersEnabled}
                targetedInteractableId={targetId}
                doorManualModes={doorManualModes}
                onResetDoorManualMode={handleResetDoorManualMode}
                onDoorEffectiveOpenChange={handleDoorEffectiveOpenChange}
                creaturePositions={creaturePositionList}
                personalOffice={{
                  moodId: personalMoodId,
                  wallpaperId: personalWallpaperId,
                  vinylIndex: personalVinylIndex,
                  lavaLampOn: personalLavaOn,
                  floorLampOn: personalFloorLampOn,
                  dndOn: personalDndOn,
                  cradleTrigger: personalCradleTrigger,
                  duckTrigger: personalDuckTrigger,
                  holdingBasketball,
                  basketballThrowTrigger,
                  basketballResetTrigger,
                  onBasketballPosChange: setBasketballPos,
                  hoopScore: personalHoopScore,
                  hoopStreak: personalHoopStreak,
                  onHoopScore: handleHoopScore,
                  activeAgentCount: agents.length,
                  pomodoroLabel: formatPomodoro(pomodoro.secondsLeft),
                  activeOsTabLabel:
                    personalOsTab === 'command'
                      ? 'Command'
                      : personalOsTab === 'focus'
                        ? 'Focus'
                        : 'Games',
                  osLocked: personalOsLocked,
                  lockAvatarId: personalLockAvatarId
                }}
              />
              <CatHouse />
              <DogBed />
              <Player
                sensitivity={sensitivity}
                overlayOpen={effectiveOverlayOpen}
                onLockChange={handleLock}
                pointTrigger={pointTrigger}
                caffeinated={buffState.caffeinated}
                seated={activeSeatAnchor !== null}
                seatAnchor={activeSeatAnchor}
                onStandUp={() => setActiveSeatId(null)}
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
            <DesktopCctvCapture
              active={personalOsOpen && !personalOsLocked}
              cameraId={desktopCctvCam}
              targetCanvasRef={desktopCctvCanvasRef}
              trackedCount={Math.max(4, agents.length)}
            />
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
              projectorPoweredOn,
              cinemaDimmed,
              activeCinemaSeatId: activeCinemaSeat?.id ?? null,
              roomDoorOpenStates,
              personalSeated,
              personalVinylTrack:
                personalVinylIndex !== null
                  ? VINYL_TRACKS[personalVinylIndex % VINYL_TRACKS.length]!.title
                  : null,
              personalLavaOn,
              personalFloorLampOn,
              personalDndOn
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
        {personalSeated && !effectiveOverlayOpen && (
          <div
            data-testid="personal-seated-badge"
            style={{
              position: 'fixed',
              bottom: 72,
              left: '50%',
              transform: 'translateX(-50%)',
              padding: '7px 16px',
              borderRadius: 999,
              background: 'rgba(15, 23, 42, 0.88)',
              border: '1px solid rgba(129, 140, 248, 0.5)',
              color: '#e2e8f0',
              fontSize: 13,
              fontWeight: 600,
              pointerEvents: 'none',
              zIndex: 35
            }}
          >
            🪑 Seated at Personal Desk · Look at Monitor & press [E] for OS · [Space] to Stand Up
          </div>
        )}
        {activeCinemaSeat && !effectiveOverlayOpen && (
          <div
            data-testid="cinema-seated-badge"
            style={{
              position: 'fixed',
              bottom: 72,
              left: '50%',
              transform: 'translateX(-50%)',
              padding: '7px 16px',
              borderRadius: 999,
              background: 'rgba(15, 23, 42, 0.88)',
              border: '1px solid rgba(244, 63, 94, 0.55)',
              color: '#ffe4e6',
              fontSize: 13,
              fontWeight: 600,
              pointerEvents: 'none',
              zIndex: 35
            }}
          >
            🍿 Seated in Cinema (Row {activeCinemaSeat.row}) · Look at Screen & press [E] for Remote
            · [Space] to Stand Up
          </div>
        )}
        {holdingBasketball && !effectiveOverlayOpen && (
          <div
            data-testid="personal-basketball-hud"
            style={{
              position: 'fixed',
              bottom: 72,
              left: '50%',
              transform: 'translateX(-50%)',
              padding: '7px 16px',
              borderRadius: 999,
              background: 'rgba(15, 23, 42, 0.9)',
              border: '1px solid rgba(249, 115, 22, 0.7)',
              color: '#ffedd5',
              fontSize: 13,
              fontWeight: 600,
              pointerEvents: 'none',
              zIndex: 36
            }}
          >
            🏀 Holding Basketball · Aim at Hoop & Left-Click or [E] to Throw · [R] to Reset
          </div>
        )}
        {personalToast && (
          <div
            data-testid="personal-office-toast"
            role="status"
            style={{
              position: 'fixed',
              bottom: 114,
              left: '50%',
              transform: 'translateX(-50%)',
              padding: '8px 18px',
              borderRadius: 10,
              background: 'rgba(15, 23, 42, 0.94)',
              border: '1px solid rgba(251, 191, 36, 0.6)',
              color: '#fef3c7',
              fontSize: 13,
              fontWeight: 600,
              pointerEvents: 'none',
              zIndex: 45,
              boxShadow: '0 8px 24px rgba(0,0,0,0.4)'
            }}
          >
            {personalToast}
          </div>
        )}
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
        <WorldControlsHud
          sensitivity={sensitivity}
          onSensitivityChange={setSensitivity}
          audio={audio}
          onAudioChange={onAudioChange}
          debug={debug}
          onToggleDebug={() => setDebug((d) => !d)}
          timeMode={timeMode}
          onTimeModeChange={setTimeMode}
          timeOfDay={timeOfDay}
          onTimeOfDayChange={setTimeOfDay}
          weather={weather}
          onToggleWeather={toggleWeather}
          buffState={buffState}
          shouldDismiss={locked || effectiveOverlayOpen}
        />
      </div>
      <WhiteboardOverlay isOpen={whiteboardOpen} onClose={() => setWhiteboardOpen(false)} />
      <CinemaYoutubeModal
        isOpen={cinemaRemoteOpen}
        onClose={() => {
          setCinemaRemoteOpen(false);
          resumeLook();
        }}
        currentVideo={cinemaCurrentVideo}
        searchQuery={cinemaSearchQuery}
        searchResults={cinemaSearchResults}
        searchLoading={cinemaSearchLoading}
        searchSource={cinemaSearchSource}
        recentVideos={cinemaRecentVideos}
        cinemaDimmed={cinemaDimmed}
        projectorPoweredOn={projectorPoweredOn}
        onSearch={handleCinemaSearch}
        onSelectVideo={handleCinemaSelectVideo}
        onStopVideo={() => setCinemaCurrentVideo(null)}
        onToggleDimmer={handleCinemaToggleDimmer}
        onTogglePower={() => {
          soundEngine.play('activate');
          setProjectorPoweredOn((v) => !v);
        }}
      />
      <ArcadeOverlay game={arcadeGame} onClose={() => setArcadeGame(null)} />
      <WorkshopTrophyModal
        isOpen={workshopTrophyOpen}
        agents={agents}
        tasks={tasks}
        desks={desks}
        onClose={() => setWorkshopTrophyOpen(false)}
      />
      <PersonalMonitorOs
        open={personalOsOpen}
        onClose={() => {
          setPersonalOsOpen(false);
          resumeLook();
        }}
        activeTab={personalOsTab}
        onTabChange={setPersonalOsTab}
        agents={agents}
        tasks={tasks}
        systemMetrics={systemMetrics}
        onOpenAgentTerminal={(agentId) => {
          onInteractRef.current?.({
            kind: 'terminal',
            interactableId: `personal-os-agent-${agentId}`,
            deskId: null,
            agentId
          });
        }}
        onOpenTaskBoard={() => {
          onInteractRef.current?.({
            kind: 'task_board',
            interactableId: 'personal-os-task-board',
            deskId: null,
            agentId: null
          });
        }}
        pomodoro={pomodoro}
        onPomodoroToggle={() =>
          setPomodoro((prev) => ({ ...prev, running: !prev.running }))
        }
        onPomodoroReset={() =>
          setPomodoro((prev) => ({
            ...prev,
            running: false,
            secondsLeft:
              prev.mode === 'focus' ? 25 * 60 : prev.mode === 'short' ? 5 * 60 : 15 * 60
          }))
        }
        onPomodoroModeChange={(mode) =>
          setPomodoro((prev) => ({
            ...prev,
            mode,
            running: false,
            secondsLeft: mode === 'focus' ? 25 * 60 : mode === 'short' ? 5 * 60 : 15 * 60
          }))
        }
        moodId={personalMoodId}
        onMoodChange={setPersonalMoodId}
        wallpaperId={personalWallpaperId}
        onWallpaperChange={setPersonalWallpaperId}
        vinylIndex={personalVinylIndex}
        onVinylSelect={handleSelectVinyl}
        weatherMode={weather}
        onWeatherModeChange={(nextWeather) => {
          if (nextWeather !== weather) toggleWeather();
        }}
        timeMode={timeMode}
        onTimeModeChange={setTimeMode}
        fixedTime={timeOfDay}
        onFixedTimeChange={setTimeOfDay}
        lavaLampOn={personalLavaOn}
        onToggleLavaLamp={() => setPersonalLavaOn((v) => !v)}
        floorLampOn={personalFloorLampOn}
        onToggleFloorLamp={() => setPersonalFloorLampOn((v) => !v)}
        dndOn={personalDndOn}
        onToggleDnd={() => setPersonalDndOn((v) => !v)}
        hoopScore={personalHoopScore}
        hoopStreak={personalHoopStreak}
        selectedCctvCam={desktopCctvCam}
        onSelectCctvCam={setDesktopCctvCam}
        cctvCanvasRef={desktopCctvCanvasRef}
        locked={personalOsLocked}
        onLockChange={setPersonalOsLocked}
        lockAvatarId={personalLockAvatarId}
        onLockAvatarChange={setPersonalLockAvatarId}
      />
    </div>
  );
}

export default OfficeWorld;
