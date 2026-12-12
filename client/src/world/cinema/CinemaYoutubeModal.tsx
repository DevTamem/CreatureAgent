import React, { useEffect, useState } from 'react';
import {
  CINEMA_YOUTUBE_CATEGORIES,
  extractYoutubeVideoId,
  type YoutubeVideoItem
} from './cinemaYoutube.js';

export interface CinemaYoutubeModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentVideo: YoutubeVideoItem | null;
  searchQuery: string;
  searchResults: readonly YoutubeVideoItem[];
  searchLoading: boolean;
  searchSource: 'youtube' | 'oembed' | 'fallback' | null;
  recentVideos: readonly YoutubeVideoItem[];
  cinemaDimmed: boolean;
  projectorPoweredOn: boolean;
  onSearch: (query: string) => void;
  onSelectVideo: (video: YoutubeVideoItem) => void;
  onStopVideo: () => void;
  onToggleDimmer: () => void;
  onTogglePower: () => void;
}

export function CinemaYoutubeModal({
  isOpen,
  onClose,
  currentVideo,
  searchQuery,
  searchResults,
  searchLoading,
  searchSource,
  recentVideos,
  cinemaDimmed,
  projectorPoweredOn,
  onSearch,
  onSelectVideo,
  onStopVideo,
  onToggleDimmer,
  onTogglePower
}: CinemaYoutubeModalProps): React.JSX.Element | null {
  const [inputValue, setInputValue] = useState(searchQuery);
  const [activeTab, setActiveTab] = useState<'browse' | 'recent'>('browse');

  useEffect(() => {
    setInputValue(searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    const trimmed = inputValue.trim();
    if (!trimmed) return;
    setActiveTab('browse');
    const directId = extractYoutubeVideoId(trimmed);
    if (directId) {
      onSelectVideo({
        videoId: directId,
        title: `YouTube Video (${directId})`,
        channel: 'YouTube',
        duration: 'VIDEO',
        views: 'Direct Link',
        thumbnail: `https://i.ytimg.com/vi/${directId}/hqdefault.jpg`
      });
    }
    onSearch(trimmed);
  };

  const displayedVideos = activeTab === 'recent' ? recentVideos : searchResults;

  return (
    <div
      className="cinema-remote-backdrop"
      data-testid="cinema-remote-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Cinema YouTube Remote"
      onClick={onClose}
    >
      <div className="cinema-remote-panel" onClick={(e) => e.stopPropagation()}>
        <div className="cinema-remote-header">
          <div>
            <div className="cinema-remote-kicker">🎬 CINEMA & SCREENING ROOM</div>
            <h2 className="cinema-remote-title">YouTube Cinema Remote</h2>
          </div>
          <div className="cinema-remote-header-actions">
            <button
              type="button"
              className={`cinema-chip-btn${cinemaDimmed ? ' is-active' : ''}`}
              onClick={onToggleDimmer}
              data-testid="cinema-remote-dimmer-btn"
            >
              {cinemaDimmed ? '🌙 Movie Mode' : '💡 Intermission Lights'}
            </button>
            <button
              type="button"
              className={`cinema-chip-btn${projectorPoweredOn ? ' is-active' : ''}`}
              onClick={onTogglePower}
              data-testid="cinema-remote-power-btn"
            >
              {projectorPoweredOn ? '📽️ Screen On' : '📽️ Screen Off'}
            </button>
            <button
              type="button"
              className="cinema-close-btn"
              onClick={onClose}
              data-testid="cinema-remote-close-btn"
            >
              Done [Esc]
            </button>
          </div>
        </div>

        {currentVideo && (
          <div className="cinema-now-playing" data-testid="cinema-remote-now-playing">
            <img
              src={currentVideo.thumbnail}
              alt={currentVideo.title}
              className="cinema-now-playing-thumb"
            />
            <div className="cinema-now-playing-meta">
              <div className="cinema-now-playing-badge">▶ NOW PLAYING ON 3D SCREEN</div>
              <div className="cinema-now-playing-title">{currentVideo.title}</div>
              <div className="cinema-now-playing-sub">
                {currentVideo.channel} · {currentVideo.duration}
              </div>
            </div>
            <button
              type="button"
              className="cinema-stop-btn"
              onClick={onStopVideo}
              data-testid="cinema-remote-stop-btn"
            >
              ⏹ Back to Browse
            </button>
          </div>
        )}

        <form className="cinema-search-form" onSubmit={handleSubmit}>
          <input
            type="text"
            className="cinema-search-input"
            placeholder="Search YouTube or paste any YouTube URL / video ID..."
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            data-testid="cinema-remote-search-input"
            autoFocus
          />
          <button
            type="submit"
            className="cinema-search-submit"
            disabled={searchLoading}
            data-testid="cinema-remote-search-btn"
          >
            {searchLoading ? 'Searching...' : 'Search'}
          </button>
        </form>

        <div className="cinema-category-row">
          {CINEMA_YOUTUBE_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`cinema-cat-pill${activeTab === 'browse' && searchQuery === cat.query ? ' is-active' : ''}`}
              onClick={() => {
                setActiveTab('browse');
                setInputValue(cat.query);
                onSearch(cat.query);
              }}
            >
              {cat.label}
            </button>
          ))}
          <button
            type="button"
            className={`cinema-cat-pill${activeTab === 'recent' ? ' is-active' : ''}`}
            onClick={() => setActiveTab('recent')}
          >
            🕒 Recent ({recentVideos.length})
          </button>
        </div>

        <div className="cinema-grid-wrap">
          {searchSource === 'fallback' && activeTab === 'browse' && (
            <div className="cinema-fallback-note">
              Showing curated picks (live YouTube search unavailable or offline). You can still
              paste any YouTube URL above.
            </div>
          )}
          {displayedVideos.length === 0 ? (
            <div className="cinema-empty-state">
              {activeTab === 'recent'
                ? 'No videos watched yet. Pick a video from Browse to play it on the cinema screen!'
                : searchLoading
                  ? 'Searching YouTube...'
                  : 'No videos found. Try another search term or paste a YouTube link.'}
            </div>
          ) : (
            <div className="cinema-video-grid" data-testid="cinema-remote-video-grid">
              {displayedVideos.map((video) => {
                const isPlaying = currentVideo?.videoId === video.videoId;
                return (
                  <button
                    key={video.videoId}
                    type="button"
                    className={`cinema-video-card${isPlaying ? ' is-playing' : ''}`}
                    onClick={() => {
                      onSelectVideo(video);
                    }}
                    data-testid={`cinema-video-card-${video.videoId}`}
                  >
                    <div className="cinema-thumb-wrap">
                      <img
                        src={video.thumbnail}
                        alt={video.title}
                        className="cinema-thumb-img"
                        loading="lazy"
                      />
                      <span className="cinema-duration-badge">{video.duration}</span>
                      {isPlaying && <span className="cinema-playing-pill">▶ PLAYING</span>}
                    </div>
                    <div className="cinema-card-body">
                      <div className="cinema-card-title">{video.title}</div>
                      <div className="cinema-card-meta">
                        {video.channel}
                        {video.views ? ` · ${video.views}` : ''}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
