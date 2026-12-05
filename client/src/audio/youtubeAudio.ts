/**
 * Off-screen YouTube IFrame Audio Player for Lo-Fi Radio (P19.3).
 * Streams real Lo-Fi music via the official YouTube IFrame Player API
 * with 3D spatial attenuation and mute/standby compliance.
 */

// Declare window YouTube API types
declare global {
  interface Window {
    YT?: {
      Player: new (
        elementId: string | HTMLElement,
        options: {
          height?: string | number;
          width?: string | number;
          videoId?: string;
          playerVars?: {
            autoplay?: 0 | 1;
            controls?: 0 | 1;
            playsinline?: 0 | 1;
            disablekb?: 0 | 1;
            origin?: string;
            enablejsapi?: 0 | 1;
          };
          events?: {
            onReady?: (event: unknown) => void;
            onStateChange?: (event: { data: number }) => void;
            onError?: (event: unknown) => void;
          };
        }
      ) => YouTubePlayerInstance;
      PlayerState: {
        UNSTARTED: number;
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

export interface YouTubePlayerInstance {
  loadVideoById: (videoId: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (volume: number) => void; // 0 to 100
  getVolume?: () => number;
  getPlayerState?: () => number;
  destroy?: () => void;
}

export interface LofiStationSpec {
  readonly id: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly videoId: string;
}

export const DEFAULT_LOFI_STATIONS: readonly LofiStationSpec[] = [
  { id: 'lofi-girl', label: 'Lofi Girl - Relax / Study Beats', shortLabel: 'LOFI GIRL', videoId: 'rFZHOHl-L8A' },
  { id: 'synthwave-chill', label: 'Synthwave Radio - Chill Beats', shortLabel: 'SYNTHWAVE', videoId: '4xDzrJKXOOY' },
  { id: 'coffee-shop', label: 'Cozy Coffee Shop Lo-Fi', shortLabel: 'COFFEE SHOP', videoId: 'vuc4Dzq61pA' },
  { id: 'jazz-rainy-cafe', label: 'Jazz & Rainy Cafe Radio', shortLabel: 'JAZZ CAFE', videoId: 'Dx5qFachd3A' }
] as const;

export const DEFAULT_LOFI_VIDEO_ID = DEFAULT_LOFI_STATIONS[0]!.videoId;

export function getLofiStation(index: number): LofiStationSpec {
  const len = DEFAULT_LOFI_STATIONS.length;
  const normalized = ((Math.trunc(index) % len) + len) % len;
  return DEFAULT_LOFI_STATIONS[normalized]!;
}

export function cycleLofiStationIndex(currentIndex = 0): number {
  const len = DEFAULT_LOFI_STATIONS.length;
  const normalized = ((Math.trunc(currentIndex) % len) + len) % len;
  return (normalized + 1) % len;
}

let player: YouTubePlayerInstance | null = null;
let isReady = false;
let scriptLoading = false;
let currentVolume = 0;
let lastAppliedVolume: number | null = null;
let pendingPlay = false;
let currentVideoId: string = DEFAULT_LOFI_VIDEO_ID;

function isPlayerPlayingOrBuffering(): boolean {
  if (!player || typeof player.getPlayerState !== 'function' || !window.YT?.PlayerState) {
    return false;
  }
  const state = player.getPlayerState();
  return state === window.YT.PlayerState.PLAYING || state === window.YT.PlayerState.BUFFERING;
}

function getOrCreateHostElements(containerId = 'lofi-yt-player'): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  let target = document.getElementById(containerId);
  if (target) return target;

  let host = document.getElementById('lofi-yt-host');
  if (!host) {
    host = document.createElement('div');
    host.id = 'lofi-yt-host';
    host.style.position = 'fixed';
    host.style.left = '-9999px';
    host.style.top = '-9999px';
    host.style.width = '200px';
    host.style.height = '200px';
    host.style.pointerEvents = 'none';
    document.body.appendChild(host);
  }

  target = document.createElement('div');
  target.id = containerId;
  host.appendChild(target);
  return target;
}

/**
 * Initializes the YouTube Audio Singleton player.
 */
export function initYouTubeAudio(
  containerId = 'lofi-yt-player',
  videoId = DEFAULT_LOFI_VIDEO_ID,
  onReady?: () => void
): void {
  if (typeof window === 'undefined') return;
  currentVideoId = videoId;

  if (player && isReady) {
    onReady?.();
    return;
  }

  getOrCreateHostElements(containerId);

  const initPlayer = (): void => {
    if (!window.YT || !window.YT.Player) return;
    const origin =
      typeof window.location?.origin === 'string' && window.location.origin.startsWith('http')
        ? window.location.origin
        : undefined;
    try {
      player = new window.YT.Player(containerId, {
        height: '200',
        width: '200',
        videoId: currentVideoId,
        playerVars: {
          autoplay: 1,
          controls: 0,
          playsinline: 1,
          disablekb: 1,
          enablejsapi: 1,
          ...(origin ? { origin } : {})
        },
        events: {
          onReady: () => {
            isReady = true;
            if (player) {
              player.setVolume(currentVolume);
              lastAppliedVolume = currentVolume;
              if (pendingPlay && currentVolume > 0) {
                player.playVideo();
              } else {
                player.pauseVideo();
              }
            }
            onReady?.();
          },
          onStateChange: (e: { data: number }) => {
            if (!window.YT || !player) return;
            // Loop automatically when video reaches the end
            if (e.data === window.YT.PlayerState.ENDED) {
              player.seekTo(0, true);
              player.playVideo();
            } else if (
              e.data === window.YT.PlayerState.CUED &&
              pendingPlay &&
              currentVolume > 0
            ) {
              player.playVideo();
            }
          },
          onError: (e: unknown) => {
            console.warn(`[YouTubeAudio] Stream error for videoId=${currentVideoId}:`, e);
          }
        }
      });
    } catch {
      // In non-browser / headless environments, silently ignore
    }
  };

  if (window.YT && window.YT.Player) {
    initPlayer();
    return;
  }

  if (!scriptLoading && typeof document !== 'undefined') {
    scriptLoading = true;
    const existingScript = document.querySelector('script[src*="youtube.com/iframe_api"]');
    if (!existingScript) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(tag);
    }
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevReady?.();
      initPlayer();
    };
  }
}

/**
 * Plays the Lo-Fi audio stream.
 */
export function playYouTubeAudio(videoId?: string): void {
  pendingPlay = true;
  if (videoId && videoId !== currentVideoId) {
    currentVideoId = videoId;
    if (player && isReady) {
      try {
        player.loadVideoById(videoId);
        player.setVolume(currentVolume);
        lastAppliedVolume = currentVolume;
      } catch {
        // Ignore autoplay restriction or unready state
      }
    }
    return;
  }
  if (!player || !isReady) return;
  if (isPlayerPlayingOrBuffering()) return;
  try {
    player.playVideo();
  } catch {
    // Ignore autoplay restriction or unready state
  }
}

/**
 * Pauses the Lo-Fi audio stream.
 */
export function pauseYouTubeAudio(): void {
  pendingPlay = false;
  if (!player || !isReady) return;
  if (
    typeof player.getPlayerState === 'function' &&
    window.YT?.PlayerState &&
    player.getPlayerState() === window.YT.PlayerState.PAUSED
  ) {
    return;
  }
  try {
    player.pauseVideo();
  } catch {
    // Ignore unready state
  }
}

/**
 * Modulates the volume (0 to 100) based on spatial attenuation.
 */
export function setYouTubeAudioVolume(vol: number): void {
  const clamped = Number.isFinite(vol) ? Math.max(0, Math.min(100, Math.round(vol))) : 0;
  currentVolume = clamped;
  if (!player || !isReady) return;
  try {
    if (lastAppliedVolume !== clamped) {
      player.setVolume(clamped);
      lastAppliedVolume = clamped;
    }
    if (clamped > 0 && pendingPlay && !isPlayerPlayingOrBuffering()) {
      player.playVideo();
    }
  } catch {
    // Ignore unready state
  }
}

export function getYouTubeAudioVolume(): number {
  return currentVolume;
}

export function isYouTubeAudioReady(): boolean {
  return isReady;
}

export function getCurrentLoFiVideoId(): string {
  return currentVideoId;
}

export function destroyYouTubeAudio(): void {
  if (player && typeof player.destroy === 'function') {
    try {
      player.destroy();
    } catch {
      // Ignore
    }
  }
  player = null;
  isReady = false;
  lastAppliedVolume = null;
  pendingPlay = false;
  currentVideoId = DEFAULT_LOFI_VIDEO_ID;
}
