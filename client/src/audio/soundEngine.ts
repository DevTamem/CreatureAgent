/**
 * Procedural cartoon sound effects (P16.3).
 *
 * All sounds are synthesized with the Web Audio API, so there are no external audio assets and
 * therefore no third-party licensing concerns. Playback honors a single persisted preference
 * (mute + volume) and is a silent no-op when Web Audio is unavailable or the user muted audio.
 */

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
  | 'tv_lofi_hum';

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
  tv_lofi_hum: 200
};

interface MinimalAudioContext {
  readonly currentTime: number;
  readonly state: string;
  readonly destination: unknown;
  resume?: () => Promise<void>;
  createOscillator: () => {
    type: string;
    frequency: {
      setValueAtTime: (v: number, t: number) => void;
      exponentialRampToValueAtTime: (v: number, t: number) => void;
    };
    connect: (n: unknown) => void;
    start: (t: number) => void;
    stop: (t: number) => void;
  };
  createGain: () => {
    gain: {
      value: number;
      setValueAtTime: (v: number, t: number) => void;
      exponentialRampToValueAtTime: (v: number, t: number) => void;
    };
    connect: (n: unknown) => void;
  };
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

export class SoundEngine {
  private ctx: MinimalAudioContext | null = null;
  private master: ReturnType<MinimalAudioContext['createGain']> | null = null;
  private tvGain: ReturnType<MinimalAudioContext['createGain']> | null = null;
  private prefs: AudioPreferences = { soundEnabled: true, soundVolume: DEFAULT_SOUND_VOLUME };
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
    if (this.master) this.master.gain.value = effectiveGain(this.prefs);
    if (this.tvGain) this.tvGain.gain.value = this.getEffectiveTvGain();
  }

  getPreferences(): AudioPreferences {
    return { ...this.prefs };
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
    if (!this.prefs.soundEnabled || effectiveGain(this.prefs) <= 0) return 0;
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

  private ensure(): boolean {
    if (this.ctx) return true;
    const ctx = this.factory();
    if (!ctx) return false;
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = effectiveGain(this.prefs);
    this.master.connect(ctx.destination);

    this.tvGain = ctx.createGain();
    this.tvGain.gain.value = this.getEffectiveTvGain();
    this.tvGain.connect(this.master);
    return true;
  }

  /** Plays a sound if audio is enabled; returns whether a sound was actually scheduled. */
  play(kind: SoundKind, volumeMultiplier = 1): boolean {
    if (effectiveGain(this.prefs) <= 0) return false;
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
    const dest = isTv && this.tvGain ? this.tvGain : this.master;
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

