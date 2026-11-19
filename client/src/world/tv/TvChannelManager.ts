import * as THREE from 'three';

export type TvChannelId = 'cctv' | 'news' | 'lofi' | 'off';
export type TvChannelIndex = 0 | 1 | 2 | 3;

export interface TvChannelSpec {
  readonly index: TvChannelIndex;
  readonly id: TvChannelId;
  readonly label: 'CCTV Feed' | 'Office News' | 'Lo-Fi Media' | 'Standby / Off';
  readonly poweredOn: boolean;
  readonly emissiveColor: string;
  readonly baseColor: string;
}

/**
 *Ordered broadcast cycle:
 * `[CCTV Feed]` (0) ➔ `[Office News]` (1) ➔ `[Lo-Fi Media]` (2) ➔ `[Standby / Off]` (3) ➔ `[CCTV Feed]` (0).
 */
export const TV_CHANNELS: readonly TvChannelSpec[] = [
  {
    index: 0,
    id: 'cctv',
    label: 'CCTV Feed',
    poweredOn: true,
    emissiveColor: '#10b981',
    baseColor: '#052e16'
  },
  {
    index: 1,
    id: 'news',
    label: 'Office News',
    poweredOn: true,
    emissiveColor: '#38bdf8',
    baseColor: '#0c2d48'
  },
  {
    index: 2,
    id: 'lofi',
    label: 'Lo-Fi Media',
    poweredOn: true,
    emissiveColor: '#c084fc',
    baseColor: '#2e1065'
  },
  {
    index: 3,
    id: 'off',
    label: 'Standby / Off',
    poweredOn: false,
    emissiveColor: '#0f172a',
    baseColor: '#090d16'
  }
] as const;

/** Momentary white-noise static burst duration (ms) played during channel changes. */
export const STATIC_TRANSITION_DURATION_MS = 150;

/**
 * Pure state-machine transition helper wrapping channel index: `0 ➔ 1 ➔ 2 ➔ 3 ➔ 0`.
 */
export function cycleChannel(currentIndex: number = 0): TvChannelIndex {
  const normalized = ((Math.trunc(currentIndex) % TV_CHANNELS.length) + TV_CHANNELS.length) % TV_CHANNELS.length;
  return ((normalized + 1) % TV_CHANNELS.length) as TvChannelIndex;
}

export function getTvChannelSpec(index: number): TvChannelSpec {
  const normalized = ((Math.trunc(index) % TV_CHANNELS.length) + TV_CHANNELS.length) % TV_CHANNELS.length;
  return TV_CHANNELS[normalized]!;
}

export function getTvChannelById(id: TvChannelId): TvChannelSpec {
  return TV_CHANNELS.find((ch) => ch.id === id) ?? TV_CHANNELS[0]!;
}

/**
 * Creates a procedural white-noise static `THREE.DataTexture` with horizontal CRT scanline bands.
 */
export function createStaticNoiseTexture(width = 128, height = 72, seed = 1): THREE.DataTexture {
  const data = new Uint8Array(width * height * 4);
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  updateStaticNoiseTexture(texture, seed);
  return texture;
}

/**
 * Fills a static noise `THREE.DataTexture` with fresh deterministic white-noise and CRT scanlines.
 */
export function updateStaticNoiseTexture(texture: THREE.DataTexture, seed = 1): void {
  const image = texture.image as { data: Uint8Array; width: number; height: number };
  if (!image || !image.data) return;
  const { data, width, height } = image;
  let state = (Math.floor(seed * 100003) ^ 0x5deece66d) >>> 0;
  if (state === 0) state = 0x9e3779b9;

  for (let y = 0; y < height; y++) {
    const isScanline = y % 3 === 0;
    const isSyncBar = ((y + Math.floor(seed * 17)) % height) < 5;
    for (let x = 0; x < width; x++) {
      // xorshift32 PRNG for deterministic fast noise
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      const raw = state & 0xff;
      let lum = isScanline ? Math.floor(raw * 0.45) : raw;
      if (isSyncBar) {
        lum = Math.min(255, lum + 90);
      }
      const idx = (y * width + x) * 4;
      data[idx] = lum;
      data[idx + 1] = Math.min(255, Math.floor(lum * 1.04));
      data[idx + 2] = Math.min(255, Math.floor(lum * 1.08));
      data[idx + 3] = 255;
    }
  }
  texture.needsUpdate = true;
}

/**
 * Creates a GLSL white-noise static burst `THREE.ShaderMaterial` for the 150ms channel switch transition.
 */
export function createStaticBurstShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      void main() {
        float scanline = sin(vUv.y * 180.0 + uTime * 40.0) * 0.25 + 0.75;
        float noise = hash(floor(vUv * vec2(160.0, 90.0)) + vec2(uTime * 13.7, uTime * 29.3));
        float lum = noise * scanline * uIntensity;
        gl_FragColor = vec4(vec3(lum * 0.92, lum * 0.97, lum), 1.0);
      }
    `
  });
}

export interface TvChannelSnapshot {
  channelIndex: TvChannelIndex;
  channel: TvChannelSpec;
  poweredOn: boolean;
  staticUntilMs: number;
  isStatic: boolean;
}

export type TvChannelListener = (snapshot: TvChannelSnapshot) => void;

export interface DisposableResource {
  dispose: () => void;
}

/**
 * Multi-Channel TV State Machine & Render Texture Coordinator (P19.2).
 * Coordinates channel cycling (`0 -> 1 -> 2 -> 3 -> 0`), 150ms static transitions,
 * active channel textures, and leak-free disposal of `WebGLRenderTarget` and `Texture` objects.
 */
export class TvChannelManager {
  private channelIndex: TvChannelIndex;
  private staticUntilMs = 0;
  private readonly listeners = new Set<TvChannelListener>();
  private readonly channelTextures = new Map<TvChannelId, THREE.Texture>();
  private readonly renderTargets = new Map<string, THREE.WebGLRenderTarget>();
  private readonly disposables = new Map<string, DisposableResource>();
  private staticNoiseTexture: THREE.DataTexture | null = null;
  private staticShaderMaterial: THREE.ShaderMaterial | null = null;
  private disposed = false;

  constructor(initialIndex: TvChannelIndex = 0) {
    this.channelIndex = getTvChannelSpec(initialIndex).index;
  }

  getChannelIndex(): TvChannelIndex {
    return this.channelIndex;
  }

  getChannel(): TvChannelSpec {
    return getTvChannelSpec(this.channelIndex);
  }

  isPoweredOn(): boolean {
    return this.getChannel().poweredOn;
  }

  isStaticActive(nowMs: number = performance.now()): boolean {
    return nowMs < this.staticUntilMs;
  }

  getSnapshot(nowMs: number = performance.now()): TvChannelSnapshot {
    const channel = this.getChannel();
    return {
      channelIndex: this.channelIndex,
      channel,
      poweredOn: channel.poweredOn,
      staticUntilMs: this.staticUntilMs,
      isStatic: this.isStaticActive(nowMs)
    };
  }

  /**
   * Cycles to the next TV channel (`0 ➔ 1 ➔ 2 ➔ 3 ➔ 0`) and triggers a 150ms static burst.
   */
  cycleChannel(nowMs: number = performance.now()): TvChannelIndex {
    this.channelIndex = cycleChannel(this.channelIndex);
    this.staticUntilMs = nowMs + STATIC_TRANSITION_DURATION_MS;
    if (this.staticNoiseTexture) {
      updateStaticNoiseTexture(this.staticNoiseTexture, nowMs);
    }
    this.emit(nowMs);
    return this.channelIndex;
  }

  setChannelIndex(
    nextIndex: number,
    nowMs: number = performance.now(),
    triggerStatic = false
  ): TvChannelIndex {
    const spec = getTvChannelSpec(nextIndex);
    this.channelIndex = spec.index;
    this.staticUntilMs = triggerStatic ? nowMs + STATIC_TRANSITION_DURATION_MS : 0;
    this.emit(nowMs);
    return this.channelIndex;
  }

  clearStatic(nowMs: number = performance.now()): void {
    if (this.staticUntilMs !== 0) {
      this.staticUntilMs = 0;
      this.emit(nowMs);
    }
  }

  registerChannelTexture(channelId: TvChannelId, texture: THREE.Texture): void {
    const existing = this.channelTextures.get(channelId);
    if (existing && existing !== texture) {
      existing.dispose();
    }
    this.channelTextures.set(channelId, texture);
    this.disposables.set(`channel-tex:${channelId}`, texture);
  }

  registerRenderTarget(key: string, renderTarget: THREE.WebGLRenderTarget): void {
    const existing = this.renderTargets.get(key);
    if (existing && existing !== renderTarget) {
      existing.dispose();
    }
    this.renderTargets.set(key, renderTarget);
    this.disposables.set(`rt:${key}`, renderTarget);
  }

  registerDisposable(key: string, resource: DisposableResource): void {
    const existing = this.disposables.get(key);
    if (existing && existing !== resource) {
      existing.dispose();
    }
    this.disposables.set(key, resource);
  }

  getStaticNoiseTexture(): THREE.DataTexture {
    if (!this.staticNoiseTexture) {
      this.staticNoiseTexture = createStaticNoiseTexture(128, 72, 1);
      this.disposables.set('static-noise-texture', this.staticNoiseTexture);
    }
    return this.staticNoiseTexture;
  }

  getStaticShaderMaterial(): THREE.ShaderMaterial {
    if (!this.staticShaderMaterial) {
      this.staticShaderMaterial = createStaticBurstShaderMaterial();
      this.disposables.set('static-shader-material', this.staticShaderMaterial);
    }
    return this.staticShaderMaterial;
  }

  getChannelTexture(channelId: TvChannelId = this.getChannel().id): THREE.Texture | null {
    if (channelId === 'off') return null;
    return this.channelTextures.get(channelId) ?? null;
  }

  getActiveTexture(nowMs: number = performance.now()): THREE.Texture | null {
    const channel = this.getChannel();
    if (!channel.poweredOn) {
      return null;
    }
    if (this.isStaticActive(nowMs)) {
      const tex = this.getStaticNoiseTexture();
      updateStaticNoiseTexture(tex, nowMs);
      return tex;
    }
    return this.getChannelTexture(channel.id);
  }

  getRenderTarget(key: string): THREE.WebGLRenderTarget | undefined {
    return this.renderTargets.get(key);
  }

  isDisposed(): boolean {
    return this.disposed;
  }

  subscribe(listener: TvChannelListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(nowMs: number): void {
    const snap = this.getSnapshot(nowMs);
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  /**
   * Disposes all registered `WebGLRenderTarget`s, channel textures, and static resources.
   */
  dispose(): void {
    this.disposed = true;
    const seen = new Set<DisposableResource>();
    for (const rt of this.renderTargets.values()) {
      if (!seen.has(rt)) {
        seen.add(rt);
        rt.dispose();
      }
    }
    for (const tex of this.channelTextures.values()) {
      if (!seen.has(tex)) {
        seen.add(tex);
        tex.dispose();
      }
    }
    for (const res of this.disposables.values()) {
      if (!seen.has(res)) {
        seen.add(res);
        res.dispose();
      }
    }
    this.renderTargets.clear();
    this.channelTextures.clear();
    this.disposables.clear();
    this.staticNoiseTexture = null;
    this.staticShaderMaterial = null;
    this.listeners.clear();
  }
}

export const tvChannelManager = new TvChannelManager(0);
