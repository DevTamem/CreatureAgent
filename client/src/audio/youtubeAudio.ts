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

export const DEFAULT_LOFI_STATIONS = [
  { id: 'lofi-girl', label: 'Lofi Girl - Relax / Study Beats', videoId: 'rFZHOHl-L8A' },
  { id: 'synthwave-chill', label: 'Synthwave Radio - Chill Beats', videoId: '4xDzrJKXOOY' },
  { id: 'coffee-shop', label: 'Cozy Coffee Shop Lo-Fi', videoId: 'jfKfPfyJRdk' }
] as const;

export const DEFAULT_LOFI_VIDEO_ID = DEFAULT_LOFI_STATIONS[0].videoId;

let player: YouTubePlayerInstance | null = null;
let isReady = false;
let scriptLoading = false;
let currentVolume = 0;
let pendingPlay = false;
let currentVideoId: string = DEFAULT_LOFI_VIDEO_ID;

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
          enablejsapi: 1
        },
        events: {
          onReady: () => {
            isReady = true;
            if (player) {
              player.setVolume(currentVolume);
              if (pendingPlay && currentVolume > 0) {
                player.playVideo();
              } else {
                player.pauseVideo();
              }
            }
            onReady?.();
          },
          onStateChange: (e: { data: number }) => {
            // Loop automatically when video reaches the end
            if (window.YT && e.data === window.YT.PlayerState.ENDED && player) {
              player.seekTo(0, true);
              player.playVideo();
            }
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
  if (!player || !isReady) return;
  try {
    if (videoId && videoId !== currentVideoId) {
      currentVideoId = videoId;
      player.loadVideoById(videoId);
    } else {
      player.playVideo();
    }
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
    player.setVolume(clamped);
    if (clamped === 0) {
      // Keep silent when out of audible range
    } else if (pendingPlay) {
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
  pendingPlay = false;
}
