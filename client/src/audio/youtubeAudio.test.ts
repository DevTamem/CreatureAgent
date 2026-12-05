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
  getLofiStation,
  cycleLofiStationIndex,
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

  it('exposes default Lo-Fi stations including Jazz & Rainy Cafe and canonical video ID', () => {
    expect(DEFAULT_LOFI_STATIONS.length).toBeGreaterThanOrEqual(4);
    expect(DEFAULT_LOFI_VIDEO_ID).toBe('rFZHOHl-L8A');
    expect(DEFAULT_LOFI_STATIONS.some((s) => s.id === 'jazz-rainy-cafe')).toBe(true);
  });

  it('cycles and wraps Lo-Fi station indices cleanly', () => {
    const count = DEFAULT_LOFI_STATIONS.length;
    expect(getLofiStation(0).id).toBe('lofi-girl');
    expect(getLofiStation(count).id).toBe('lofi-girl');
    expect(getLofiStation(-1).id).toBe(DEFAULT_LOFI_STATIONS[count - 1]!.id);
    expect(cycleLofiStationIndex(0)).toBe(1);
    expect(cycleLofiStationIndex(count - 1)).toBe(0);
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

  it('switches stations with loadVideoById without spamming playVideo or setVolume while playing/buffering', () => {
    const loadSpy = vi.fn();
    const playSpy = vi.fn();
    const volSpy = vi.fn();
    let mockState = 2; // PAUSED

    window.YT = {
      Player: class MockPlayer {
        constructor(_id: string, options: { events?: { onReady?: (e: unknown) => void } }) {
          setTimeout(() => options.events?.onReady?.({}), 0);
        }
        setVolume(v: number) {
          volSpy(v);
        }
        playVideo() {
          playSpy();
          mockState = 1; // PLAYING
        }
        pauseVideo() {
          mockState = 2;
        }
        stopVideo() {}
        seekTo() {}
        loadVideoById(id: string) {
          loadSpy(id);
          mockState = 3; // BUFFERING
        }
        getPlayerState() {
          return mockState;
        }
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

    initYouTubeAudio('lofi-yt-player', DEFAULT_LOFI_VIDEO_ID);

    return new Promise<void>((resolve) => {
      setTimeout(() => {
        setYouTubeAudioVolume(60);
        playYouTubeAudio(DEFAULT_LOFI_STATIONS[2]!.videoId);
        expect(loadSpy).toHaveBeenCalledWith(DEFAULT_LOFI_STATIONS[2]!.videoId);

        const playCountAfterSwitch = playSpy.mock.calls.length;
        const volCountAfterSwitch = volSpy.mock.calls.length;

        // Simulate 60fps useFrame calls while BUFFERING / PLAYING
        for (let i = 0; i < 10; i++) {
          setYouTubeAudioVolume(60);
          playYouTubeAudio(DEFAULT_LOFI_STATIONS[2]!.videoId);
        }
        expect(playSpy.mock.calls.length).toBe(playCountAfterSwitch);
        expect(volSpy.mock.calls.length).toBe(volCountAfterSwitch);

        resolve();
      }, 20);
    });
  });
});
