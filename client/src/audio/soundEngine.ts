/**
 * Procedural cartoon sound effects (P16.3) & Room-Aware Acoustic Zone Dampening (P20.2).
 *
 * All sounds are synthesized with the Web Audio API, so there are no external audio assets and
 * therefore no third-party licensing concerns. Playback honors a single persisted preference
 * (mute + volume) and is a silent no-op when Web Audio is unavailable or the user muted audio.
 */

import {
  ALL_ROOM_IDS,
  AcousticEngine,
  calculateFilterCutoffHz,
  calculateRoomAttenuationDb,
  type AcousticBiquadFilterNodeLike,
  type AcousticGainNodeLike,
  type AcousticZoneNodes,
  type RoomId
} from './acousticEngine.js';

export type AmbientSoundKind =
  | 'ambient_server'
  | 'ambient_breakroom'
  | 'ambient_conference'
  | 'ambient_patio';

export type SoundKind =
  | 'footstep'
  | 'hover'
  | 'activate'
  | 'typing'
  | 'rain'
  | 'brew'
  | 'chime-complete'
  | 'chime-waiting'
  | 'chime-error'
  | 'tv_switch'
  | 'tv_static'
  | 'tv_news_jingle'
  | 'tv_lofi_hum'
  | 'puppy_bark'
  | AmbientSoundKind;

export const AMBIENT_SOUND_KINDS: readonly AmbientSoundKind[] = [
  'ambient_server',
  'ambient_breakroom',
  'ambient_conference',
  'ambient_patio'
] as const;

export const ROOM_AMBIENT_SOUNDS: Readonly<Partial<Record<RoomId, AmbientSoundKind>>> = {
  server: 'ambient_server',
  breakroom: 'ambient_breakroom',
  conference: 'ambient_conference',
  patio: 'ambient_patio'
} as const;

export const AMBIENT_SOUND_ROOM: Readonly<Record<AmbientSoundKind, RoomId>> = {
  ambient_server: 'server',
  ambient_breakroom: 'breakroom',
  ambient_conference: 'conference',
  ambient_patio: 'patio'
} as const;

export function isAmbientSound(kind: SoundKind): kind is AmbientSoundKind {
  return (
    kind === 'ambient_server' ||
    kind === 'ambient_breakroom' ||
    kind === 'ambient_conference' ||
    kind === 'ambient_patio'
  );
}

export function isTvSound(kind: SoundKind): boolean {
  return (
    kind === 'tv_switch' ||
    kind === 'tv_static' ||
    kind === 'tv_news_jingle' ||
    kind === 'tv_lofi_hum'
  );
}

export const BREAKROOM_TV_COORDS = { x: 5.0, y: 1.85, z: 14.85 } as const;

/**
 * Calculates spatial audio volume attenuation (0..1) for the Breakroom TV (P19.3).
 * Full volume within 2.5m, logarithmic/linear dropoff, completely silent beyond 9m (outside Breakroom doorway).
 */
export function calculateTvSpatialVolume(
  playerXOrDistance: number,
  playerZ?: number,
  tvX: number = BREAKROOM_TV_COORDS.x,
  tvZ: number = BREAKROOM_TV_COORDS.z
): number {
  const distance =
    typeof playerZ === 'number'
      ? Math.hypot(playerXOrDistance - tvX, playerZ - tvZ)
      : playerXOrDistance;
  return Math.max(0, Math.min(1, 1 - (distance - 2.5) / 6.5));
}

export const MAIN_OFFICE_SPEAKER_BOUNDS = {
  minX: -7,
  maxX: 7,
  minZ: -6,
  maxZ: 6
} as const;

/**
 * Calculates spatial audio volume attenuation (0..1) for the Main Open Office corner speakers.
 * Full volume anywhere inside the Main Open Office, fading linearly to 0 at 9m outside its bounds.
 */
export function calculateOfficeSpeakerSpatialVolume(playerX: number, playerZ: number): number {
  if (!Number.isFinite(playerX) || !Number.isFinite(playerZ)) return 0;
  const clampedX = Math.max(
    MAIN_OFFICE_SPEAKER_BOUNDS.minX,
    Math.min(MAIN_OFFICE_SPEAKER_BOUNDS.maxX, playerX)
  );
  const clampedZ = Math.max(
    MAIN_OFFICE_SPEAKER_BOUNDS.minZ,
    Math.min(MAIN_OFFICE_SPEAKER_BOUNDS.maxZ, playerZ)
  );
  const distFromRoom = Math.hypot(playerX - clampedX, playerZ - clampedZ);
  return Math.max(0, Math.min(1, 1 - distFromRoom / 9));
}

export const RAIN_LOOP_TRACK = 'rain_loop.mp3';

export interface AudioPreferences {
  soundEnabled: boolean;
  /** 0..1 master volume. */
  soundVolume: number;
}

export const DEFAULT_SOUND_VOLUME = 0.6;
/** Master ceiling so even 100% stays subtle rather than intrusive. */
const MASTER_CEILING = 0.35;

export function clampVolume(v: unknown): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return DEFAULT_SOUND_VOLUME;
  return Math.min(1, Math.max(0, v));
}

/** Effective master gain: zero when muted, otherwise a perceptually squared volume curve. */
export function effectiveGain(prefs: AudioPreferences): number {
  if (!prefs.soundEnabled) return 0;
  const v = clampVolume(prefs.soundVolume);
  return v * v * MASTER_CEILING;
}

interface Tone {
  freq: number;
  /** Optional glide target frequency. */
  freqEnd?: number;
  start: number;
  duration: number;
  type: OscillatorType;
  gain: number;
}

/** Declarative recipes; kept pure so they can be unit-tested without audio hardware. */
export const SOUND_RECIPES: Record<SoundKind, readonly Tone[]> = {
  footstep: [{ freq: 110, freqEnd: 60, start: 0, duration: 0.09, type: 'triangle', gain: 0.5 }],
  hover: [{ freq: 620, freqEnd: 760, start: 0, duration: 0.05, type: 'sine', gain: 0.25 }],
  activate: [
    { freq: 520, freqEnd: 880, start: 0, duration: 0.08, type: 'square', gain: 0.18 },
    { freq: 880, start: 0.06, duration: 0.07, type: 'sine', gain: 0.22 }
  ],
  typing: [{ freq: 1800, freqEnd: 900, start: 0, duration: 0.025, type: 'square', gain: 0.08 }],
  rain: [
    { freq: 1100, freqEnd: 650, start: 0, duration: 0.03, type: 'sine', gain: 0.05 },
    { freq: 840, freqEnd: 520, start: 0.04, duration: 0.035, type: 'triangle', gain: 0.04 }
  ],
  brew: [
    { freq: 320, freqEnd: 480, start: 0, duration: 0.08, type: 'triangle', gain: 0.22 },
    { freq: 440, freqEnd: 660, start: 0.07, duration: 0.09, type: 'triangle', gain: 0.25 },
    { freq: 1046, start: 0.16, duration: 0.22, type: 'sine', gain: 0.32 }
  ],
  'chime-complete': [
    { freq: 784, start: 0, duration: 0.18, type: 'sine', gain: 0.4 },
    { freq: 988, start: 0.1, duration: 0.18, type: 'sine', gain: 0.4 },
    { freq: 1318, start: 0.2, duration: 0.35, type: 'sine', gain: 0.4 }
  ],
  'chime-waiting': [
    { freq: 660, start: 0, duration: 0.14, type: 'sine', gain: 0.3 },
    { freq: 784, start: 0.12, duration: 0.2, type: 'sine', gain: 0.3 }
  ],
  'chime-error': [
    { freq: 300, freqEnd: 200, start: 0, duration: 0.25, type: 'triangle', gain: 0.35 }
  ],
  tv_switch: [
    { freq: 900, freqEnd: 300, start: 0, duration: 0.025, type: 'square', gain: 0.22 },
    { freq: 1400, freqEnd: 450, start: 0.01, duration: 0.02, type: 'triangle', gain: 0.18 }
  ],
  tv_static: [
    { freq: 160, freqEnd: 840, start: 0, duration: 0.12, type: 'square', gain: 0.09 },
    { freq: 520, freqEnd: 220, start: 0.02, duration: 0.1, type: 'sawtooth', gain: 0.07 },
    { freq: 1200, freqEnd: 340, start: 0.04, duration: 0.08, type: 'triangle', gain: 0.06 }
  ],
  tv_news_jingle: [
    { freq: 523, start: 0, duration: 0.09, type: 'sine', gain: 0.25 },
    { freq: 659, start: 0.08, duration: 0.09, type: 'sine', gain: 0.25 },
    { freq: 784, start: 0.16, duration: 0.11, type: 'sine', gain: 0.28 },
    { freq: 1046, start: 0.24, duration: 0.22, type: 'triangle', gain: 0.3 }
  ],
  tv_lofi_hum: [
    { freq: 65, start: 0, duration: 0.28, type: 'sine', gain: 0.18 },
    { freq: 130, start: 0, duration: 0.28, type: 'triangle', gain: 0.12 },
    { freq: 196, start: 0, duration: 0.28, type: 'sine', gain: 0.08 }
  ],
  // Phase 20.2 Room-Specific Ambient Loops:
  // Server Room: Deep 60 Hz electrical transformer hum, high-RPM cooling fan whirr, and soft drive-seek chirps.
  ambient_server: [
    { freq: 60, start: 0, duration: 0.42, type: 'sine', gain: 0.14 },
    { freq: 240, freqEnd: 248, start: 0, duration: 0.4, type: 'triangle', gain: 0.08 },
    { freq: 1480, freqEnd: 1920, start: 0.14, duration: 0.04, type: 'square', gain: 0.035 }
  ],
  // Breakroom: Warm refrigerator compressor drone, distant water cooler gurgle, and coffee drip bubbling.
  ambient_breakroom: [
    { freq: 90, freqEnd: 88, start: 0, duration: 0.42, type: 'sine', gain: 0.11 },
    { freq: 340, freqEnd: 460, start: 0.08, duration: 0.09, type: 'sine', gain: 0.06 },
    { freq: 620, freqEnd: 780, start: 0.22, duration: 0.06, type: 'triangle', gain: 0.05 }
  ],
  // Conference Room: Quiet acoustic room air resonance and low projector cooling fan whirr.
  ambient_conference: [
    { freq: 110, start: 0, duration: 0.44, type: 'sine', gain: 0.08 },
    { freq: 185, freqEnd: 190, start: 0.04, duration: 0.4, type: 'triangle', gain: 0.065 }
  ],
  // Outdoor Patio: Subtle rushing open-air breeze and gentle cartoon songbird chitter.
  ambient_patio: [
    { freq: 280, freqEnd: 350, start: 0, duration: 0.42, type: 'sine', gain: 0.075 },
    { freq: 1760, freqEnd: 2320, start: 0.1, duration: 0.07, type: 'sine', gain: 0.055 },
    { freq: 2200, freqEnd: 1960, start: 0.2, duration: 0.08, type: 'sine', gain: 0.05 }
  ],
  puppy_bark: [
    { freq: 390, freqEnd: 540, start: 0, duration: 0.065, type: 'triangle', gain: 0.14 },
    { freq: 540, freqEnd: 310, start: 0.065, duration: 0.075, type: 'triangle', gain: 0.11 },
    { freq: 440, freqEnd: 590, start: 0.17, duration: 0.055, type: 'triangle', gain: 0.12 }
  ]
};

/** Minimum gap between repeats of the same sound kind, preventing spam. */
export const MIN_INTERVAL_MS: Record<SoundKind, number> = {
  footstep: 120,
  hover: 80,
  activate: 150,
  typing: 40,
  rain: 140,
  brew: 250,
  'chime-complete': 400,
  'chime-waiting': 400,
  'chime-error': 400,
  tv_switch: 80,
  tv_static: 100,
  tv_news_jingle: 300,
  tv_lofi_hum: 200,
  ambient_server: 350,
  ambient_breakroom: 350,
  ambient_conference: 350,
  ambient_patio: 350,
  puppy_bark: 400
};

export interface MinimalAudioContext {
  readonly currentTime: number;
  readonly state: string;
  readonly destination: unknown;
  resume?: () => Promise<void>;
  suspend?: () => Promise<void>;
  createOscillator: () => {
    type: string;
    frequency: {
      value?: number;
      setValueAtTime: (v: number, t: number) => void;
      exponentialRampToValueAtTime: (v: number, t: number) => void;
    };
    connect: (n: unknown) => void;
    start: (t: number) => void;
    stop: (t: number) => void;
  };
  createGain: () => AcousticGainNodeLike;
  createBiquadFilter?: () => AcousticBiquadFilterNodeLike;
}

export type AudioContextFactory = () => MinimalAudioContext | null;

function defaultFactory(): MinimalAudioContext | null {
  const g = globalThis as unknown as {
    AudioContext?: new () => MinimalAudioContext;
    webkitAudioContext?: new () => MinimalAudioContext;
  };
  const Ctor = g.AudioContext ?? g.webkitAudioContext;
  if (!Ctor) return null;
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

function createFallbackBiquadFilter(): AcousticBiquadFilterNodeLike {
  const createParam = (initial: number) => {
    const p = {
      value: initial,
      setValueAtTime: (v: number) => {
        p.value = v;
      },
      exponentialRampToValueAtTime: (v: number) => {
        p.value = v;
      }
    };
    return p;
  };
  return {
    type: 'lowpass',
    frequency: createParam(20_000),
    Q: createParam(1),
    connect: () => undefined
  };
}

export class SoundEngine {
  private ctx: MinimalAudioContext | null = null;
  private master: ReturnType<MinimalAudioContext['createGain']> | null = null;
  private tvGain: ReturnType<MinimalAudioContext['createGain']> | null = null;
  private readonly roomNodes = new Map<RoomId, AcousticZoneNodes>();
  private readonly ambientLoopGains = new Map<AmbientSoundKind, AcousticGainNodeLike>();
  private readonly acoustic = new AcousticEngine();
  private prefs: AudioPreferences = { soundEnabled: true, soundVolume: DEFAULT_SOUND_VOLUME };
  private tabHidden = false;
  private ambientLoopsActive = false;
  private lastPlayed = new Map<SoundKind, number>();
  private rainLoopVolume = 0;
  private rainLoopTrack = RAIN_LOOP_TRACK;
  private tvSpatialVolume = 1;
  private tvChannel = 'cctv';
  private tvPoweredOn = true;
  /** Number of oscillators started; exposed for tests. */
  voicesStarted = 0;

  constructor(
    private readonly factory: AudioContextFactory = defaultFactory,
    private readonly now: () => number = () => Date.now()
  ) {}

  setPreferences(prefs: AudioPreferences): void {
    this.prefs = { soundEnabled: prefs.soundEnabled, soundVolume: clampVolume(prefs.soundVolume) };
    const muted = !this.prefs.soundEnabled || this.tabHidden || effectiveGain(this.prefs) <= 0;
    this.acoustic.setMuted(muted, this.ctx?.currentTime ?? 0);
    if (this.master) {
      this.master.gain.value = this.tabHidden ? 0 : effectiveGain(this.prefs);
    }
    if (this.tvGain) {
      this.tvGain.gain.value = this.getEffectiveTvGain();
    }
    this.syncAmbientLoopGains();
    if (muted && this.ctx?.state === 'running') {
      void this.ctx.suspend?.().catch(() => undefined);
    } else if (!muted && this.ctx?.state === 'suspended') {
      void this.ctx.resume?.().catch(() => undefined);
    }
  }

  getPreferences(): AudioPreferences {
    return { ...this.prefs };
  }

  /**
   * Halts and mutes audio output immediately when the browser tab becomes hidden,
   * and restores audio state when the tab becomes visible again (P20.2).
   */
  setTabHidden(hidden: boolean): void {
    this.tabHidden = Boolean(hidden);
    this.acoustic.setTabHidden(this.tabHidden, this.ctx?.currentTime ?? 0);
    const muted = !this.prefs.soundEnabled || this.tabHidden || effectiveGain(this.prefs) <= 0;
    if (this.master) {
      this.master.gain.value = muted ? 0 : effectiveGain(this.prefs);
    }
    if (this.tvGain) {
      this.tvGain.gain.value = this.getEffectiveTvGain();
    }
    this.syncAmbientLoopGains();
    if (muted && this.ctx) {
      void this.ctx.suspend?.().catch(() => undefined);
    } else if (!muted && this.ctx?.state === 'suspended') {
      void this.ctx.resume?.().catch(() => undefined);
    }
  }

  isTabHidden(): boolean {
    return this.tabHidden;
  }

  private syncAmbientLoopGains(): void {
    const muted = !this.prefs.soundEnabled || this.tabHidden || effectiveGain(this.prefs) <= 0;
    const t = this.ctx?.currentTime ?? 0;
    for (const [, gainNode] of this.ambientLoopGains) {
      const target = muted || !this.ambientLoopsActive ? 0 : 1;
      gainNode.gain.value = target;
      gainNode.gain.setValueAtTime(target, t);
    }
  }

  /**
   * Updates the ambient rain loop blend (0..1) for `rain_loop.mp3`.
   */
  setRainLoopVolume(volume: number, track: string = RAIN_LOOP_TRACK): void {
    const clamped = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 0;
    this.rainLoopVolume = clamped;
    this.rainLoopTrack = track;
  }

  getRainLoopVolume(): number {
    return this.rainLoopVolume;
  }

  getRainLoopTrack(): string {
    return this.rainLoopTrack;
  }

  getEffectiveTvGain(): number {
    if (!this.prefs.soundEnabled || this.tabHidden || effectiveGain(this.prefs) <= 0) return 0;
    if (!this.tvPoweredOn || this.tvChannel === 'off') return 0;
    return this.tvSpatialVolume;
  }

  setTvSpatialVolume(volume: number): void {
    const clamped = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 0;
    this.tvSpatialVolume = clamped;
    if (this.tvGain) {
      this.tvGain.gain.value = this.getEffectiveTvGain();
    }
  }

  getTvSpatialVolume(): number {
    return this.tvSpatialVolume;
  }

  setTvChannel(channel: string | number, poweredOn = true): void {
    const channelStr =
      typeof channel === 'number'
        ? (channel === 3 ? 'off' : channel === 1 ? 'news' : channel === 2 ? 'lofi' : 'cctv')
        : channel;
    this.tvChannel = channelStr;
    this.tvPoweredOn = channelStr !== 'off' && poweredOn;
    if (this.tvGain) {
      this.tvGain.gain.value = this.getEffectiveTvGain();
    }
  }

  getTvChannel(): string {
    return this.tvChannel;
  }

  isTvPoweredOn(): boolean {
    return this.tvPoweredOn && this.tvChannel !== 'off';
  }

  getTvGainNode(): ReturnType<MinimalAudioContext['createGain']> | null {
    this.ensure();
    return this.tvGain;
  }

  calculateTvSpatialVolume(playerX: number, playerZ: number, tvX = 5.0, tvZ = 14.85): number {
    return calculateTvSpatialVolume(playerX, playerZ, tvX, tvZ);
  }

  /**
   * Feeds player spatial coordinates into the internal `AcousticEngine` and modulates
   * room low-pass `BiquadFilterNode` cutoffs (20 kHz in same room, 450–600 Hz in other rooms)
   * and room attenuation gains over 0.35s.
   */
  updatePlayerPosition(x: number, zOrY: number, maybeZ?: number): RoomId {
    const currentTime = this.ctx?.currentTime ?? 0;
    const result =
      typeof maybeZ === 'number'
        ? this.acoustic.updatePlayerPosition(x, zOrY, maybeZ, currentTime)
        : this.acoustic.updatePlayerPosition(x, zOrY, currentTime);
    return result.room;
  }

  getPlayerRoom(): RoomId {
    return this.acoustic.getPlayerRoom();
  }

  getAcousticEngine(): AcousticEngine {
    return this.acoustic;
  }

  getRoomAcousticNodes(room: RoomId): AcousticZoneNodes | null {
    this.ensure();
    return this.roomNodes.get(room) ?? null;
  }

  getRoomFilterNode(room: RoomId): AcousticBiquadFilterNodeLike | null {
    this.ensure();
    return this.roomNodes.get(room)?.filterNode ?? null;
  }

  getRoomFilterCutoff(room: RoomId): number {
    return this.acoustic.getZoneState(room).cutoffHz;
  }

  getRoomAttenuationDb(room: RoomId): number {
    return this.acoustic.getZoneState(room).attenuationDb;
  }

  getAmbientLoopGainNode(kind: AmbientSoundKind): AcousticGainNodeLike | null {
    this.ensure();
    return this.ambientLoopGains.get(kind) ?? null;
  }

  /**
   * Activates all 4 room-specific ambient background loops (`ambient_server`,
   * `ambient_breakroom`, `ambient_conference`, `ambient_patio`) routed through
   * their respective room low-pass `BiquadFilterNode` and attenuation chains.
   */
  startAmbientLoops(): boolean {
    if (!this.prefs.soundEnabled || this.tabHidden || effectiveGain(this.prefs) <= 0) {
      this.ambientLoopsActive = false;
      this.syncAmbientLoopGains();
      return false;
    }
    if (!this.ensure() || !this.ctx) return false;
    this.ambientLoopsActive = true;
    this.syncAmbientLoopGains();
    for (const kind of AMBIENT_SOUND_KINDS) {
      this.play(kind, 1, AMBIENT_SOUND_ROOM[kind]);
    }
    return true;
  }

  stopAmbientLoops(): void {
    this.ambientLoopsActive = false;
    this.syncAmbientLoopGains();
  }

  isAmbientLoopsActive(): boolean {
    return this.ambientLoopsActive && this.prefs.soundEnabled && !this.tabHidden;
  }

  private ensure(): boolean {
    if (this.ctx) return true;
    const ctx = this.factory();
    if (!ctx) return false;
    this.ctx = ctx;
    const muted = !this.prefs.soundEnabled || this.tabHidden || effectiveGain(this.prefs) <= 0;

    this.master = ctx.createGain();
    this.master.gain.value = muted ? 0 : effectiveGain(this.prefs);
    this.master.connect(ctx.destination);

    // Build [Distance GainNode] -> [BiquadFilterNode] -> [Room Attenuation GainNode] -> [Master]
    // for every room zone in the facility (P20.2).
    for (const roomId of ALL_ROOM_IDS) {
      const distanceGain = ctx.createGain();
      const filterNode = ctx.createBiquadFilter
        ? ctx.createBiquadFilter()
        : createFallbackBiquadFilter();
      const attenuationGain = ctx.createGain();

      filterNode.type = 'lowpass';
      filterNode.frequency.value = calculateFilterCutoffHz(this.acoustic.getPlayerRoom(), roomId);
      if (filterNode.Q) {
        filterNode.Q.value = 0.707;
      }

      distanceGain.connect(filterNode);
      filterNode.connect(attenuationGain);
      attenuationGain.connect(this.master);

      const zoneNodes: AcousticZoneNodes = {
        room: roomId,
        distanceGain,
        filterNode,
        attenuationGain
      };
      this.roomNodes.set(roomId, zoneNodes);
      this.acoustic.registerZoneNodes(roomId, zoneNodes, ctx.currentTime);
    }

    // Create dedicated ambient loop gain nodes routed into their origin room's distanceGain node.
    for (const kind of AMBIENT_SOUND_KINDS) {
      const originRoom = AMBIENT_SOUND_ROOM[kind];
      const zoneNodes = this.roomNodes.get(originRoom);
      const loopGain = ctx.createGain();
      loopGain.gain.value = muted ? 0 : 1;
      if (zoneNodes) {
        loopGain.connect(zoneNodes.distanceGain);
      } else {
        loopGain.connect(this.master);
      }
      this.ambientLoopGains.set(kind, loopGain);
    }

    this.tvGain = ctx.createGain();
    this.tvGain.gain.value = this.getEffectiveTvGain();
    const breakroomZone = this.roomNodes.get('breakroom');
    if (breakroomZone) {
      this.tvGain.connect(breakroomZone.filterNode);
    } else {
      this.tvGain.connect(this.master);
    }
    return true;
  }

  private resolveDestinationNode(kind: SoundKind, sourceRoom?: RoomId): unknown {
    if (isTvSound(kind) && this.tvGain) {
      return this.tvGain;
    }
    if (isAmbientSound(kind)) {
      const ambientGain = this.ambientLoopGains.get(kind);
      if (ambientGain) return ambientGain;
      const room = sourceRoom ?? AMBIENT_SOUND_ROOM[kind];
      const zone = this.roomNodes.get(room);
      if (zone) return zone.distanceGain;
    }
    if (sourceRoom) {
      const zone = this.roomNodes.get(sourceRoom);
      if (zone) return zone.distanceGain;
    }
    if (kind === 'brew') {
      const zone = this.roomNodes.get('breakroom');
      if (zone) return zone.distanceGain;
    }
    return this.master;
  }

  /** Plays a sound if audio is enabled; returns whether a sound was actually scheduled. */
  play(kind: SoundKind, volumeMultiplier = 1, sourceRoom?: RoomId): boolean {
    if (this.tabHidden || effectiveGain(this.prefs) <= 0) return false;
    const isTv = isTvSound(kind);
    if (isTv && (!this.tvPoweredOn || this.tvChannel === 'off' || this.tvSpatialVolume <= 0)) {
      return false;
    }
    const t = this.now();
    const last = this.lastPlayed.get(kind);
    if (last !== undefined && t - last < MIN_INTERVAL_MS[kind]) return false;
    if (!this.ensure() || !this.ctx || !this.master) return false;
    this.lastPlayed.set(kind, t);
    const ctx = this.ctx;
    if (ctx.state === 'suspended') void ctx.resume?.().catch(() => undefined);
    const base = ctx.currentTime;
    const dest = this.resolveDestinationNode(kind, sourceRoom);
    for (const tone of SOUND_RECIPES[kind]) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      const s = base + tone.start;
      const e = s + tone.duration;
      osc.type = tone.type;
      osc.frequency.setValueAtTime(tone.freq, s);
      if (tone.freqEnd) osc.frequency.exponentialRampToValueAtTime(tone.freqEnd, e);
      env.gain.setValueAtTime(tone.gain * volumeMultiplier, s);
      env.gain.exponentialRampToValueAtTime(0.0001, e);
      osc.connect(env);
      env.connect(dest);
      osc.start(s);
      osc.stop(e + 0.02);
      this.voicesStarted += 1;
    }
    return true;
  }
}

/** Shared engine used by the 3D world and the settings preview. */
export const soundEngine = new SoundEngine();

export { calculateFilterCutoffHz, calculateRoomAttenuationDb };
