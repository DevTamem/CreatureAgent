// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  initYouTubeAudio,
  playYouTubeAudio,
  pauseYouTubeAudio,
  setYouTubeAudioVolume,
  getYouTubeAudioVolume,
  isYouTubeAudioReady,
  DEFAULT_LOFI_VIDEO_ID,
  DEFAULT_LOFI_STATIONS,
  destroyYouTubeAudio
} from './youtubeAudio.js';

describe('YouTube Lo-Fi Audio Player (P19.3)', () => {
  beforeEach(() => {
    destroyYouTubeAudio();
    document.body.innerHTML = '';
  });

  afterEach(() => {
    destroyYouTubeAudio();
  });

  it('exposes default Lo-Fi stations and canonical video ID', () => {
    expect(DEFAULT_LOFI_STATIONS.length).toBeGreaterThanOrEqual(2);
    expect(DEFAULT_LOFI_VIDEO_ID).toBe('rFZHOHl-L8A');
  });

  it('creates offscreen host DOM container dynamically if not already in document', () => {
    initYouTubeAudio('lofi-yt-player', DEFAULT_LOFI_VIDEO_ID);
    const host = document.getElementById('lofi-yt-host');
    const target = document.getElementById('lofi-yt-player');
    expect(host).not.toBeNull();
    expect(target).not.toBeNull();
  });

  it('modulates volume smoothly between 0 and 100 with strict bounds', () => {
    setYouTubeAudioVolume(50);
    expect(getYouTubeAudioVolume()).toBe(50);

    setYouTubeAudioVolume(-10);
    expect(getYouTubeAudioVolume()).toBe(0);

    setYouTubeAudioVolume(150);
    expect(getYouTubeAudioVolume()).toBe(100);

    setYouTubeAudioVolume(NaN);
    expect(getYouTubeAudioVolume()).toBe(0);
  });

  it('safely handles play and pause without crashing when player is not ready', () => {
    expect(() => playYouTubeAudio()).not.toThrow();
    expect(() => pauseYouTubeAudio()).not.toThrow();
    expect(isYouTubeAudioReady()).toBe(false);
  });

  it('initializes YouTube player when window.YT.Player is present', () => {
    let volumeSet = 0;
    let played = false;
    let paused = false;

    window.YT = {
      Player: class MockPlayer {
        constructor(_id: string, options: { events?: { onReady?: (e: unknown) => void } }) {
          setTimeout(() => options.events?.onReady?.({}), 0);
        }
        setVolume(v: number) {
          volumeSet = v;
        }
        playVideo() {
          played = true;
        }
        pauseVideo() {
          paused = true;
        }
        stopVideo() {}
        seekTo() {}
        loadVideoById() {}
      } as unknown as NonNullable<Window['YT']>['Player'],
      PlayerState: {
        UNSTARTED: -1,
        ENDED: 0,
        PLAYING: 1,
        PAUSED: 2,
        BUFFERING: 3,
        CUED: 5
      }
    };

    const readySpy = vi.fn();
    initYouTubeAudio('lofi-yt-player', DEFAULT_LOFI_VIDEO_ID, readySpy);

    return new Promise<void>((resolve) => {
      setTimeout(() => {
        expect(readySpy).toHaveBeenCalled();
        expect(isYouTubeAudioReady()).toBe(true);

        setYouTubeAudioVolume(75);
        expect(volumeSet).toBe(75);

        playYouTubeAudio();
        expect(played).toBe(true);

        pauseYouTubeAudio();
        expect(paused).toBe(true);

        resolve();
      }, 20);
    });
  });
});
