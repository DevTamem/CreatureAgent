import { describe, it, expect, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import {
  createYoutubeRouter,
  extractYoutubeVideoId,
  parseYoutubeInitialDataFromHtml,
  FALLBACK_YOUTUBE_VIDEOS
} from './youtubeRoutes.js';

describe('youtubeRoutes', () => {
  it('extracts video IDs from watch, short, embed, and bare ID strings', () => {
    expect(extractYoutubeVideoId('jfKfPfyJRdk')).toBe('jfKfPfyJRdk');
    expect(extractYoutubeVideoId('https://www.youtube.com/watch?v=jfKfPfyJRdk&t=30s')).toBe(
      'jfKfPfyJRdk'
    );
    expect(extractYoutubeVideoId('https://youtu.be/LXb3EKWsInQ?si=abc')).toBe('LXb3EKWsInQ');
    expect(extractYoutubeVideoId('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYoutubeVideoId('https://www.youtube.com/embed/4xDzrJKXOOY')).toBe('4xDzrJKXOOY');
    expect(extractYoutubeVideoId('not a youtube url')).toBeNull();
  });

  it('parses ytInitialData videoRenderer entries from YouTube HTML', () => {
    const fakeHtml = `
      <html><body><script>var ytInitialData = ${JSON.stringify({
        contents: {
          twoColumnSearchResultsRenderer: {
            primaryContents: {
              sectionListRenderer: {
                contents: [
                  {
                    itemSectionRenderer: {
                      contents: [
                        {
                          videoRenderer: {
                            videoId: 'abcDEF12345',
                            title: { runs: [{ text: 'Cinema Test Video' }] },
                            ownerText: { runs: [{ text: 'Creature Channel' }] },
                            lengthText: { simpleText: '12:34' },
                            shortViewCountText: { simpleText: '1.2M views' },
                            thumbnail: {
                              thumbnails: [{ url: 'https://i.ytimg.com/vi/abcDEF12345/hqdefault.jpg' }]
                            }
                          }
                        }
                      ]
                    }
                  }
                ]
              }
            }
          }
        }
      })};</script></body></html>
    `;

    const videos = parseYoutubeInitialDataFromHtml(fakeHtml, 5);
    expect(videos).toHaveLength(1);
    expect(videos[0]).toEqual({
      videoId: 'abcDEF12345',
      title: 'Cinema Test Video',
      channel: 'Creature Channel',
      duration: '12:34',
      views: '1.2M views',
      thumbnail: 'https://i.ytimg.com/vi/abcDEF12345/hqdefault.jpg'
    });
  });

  it('serves live YouTube InnerTube search results via GET /api/youtube/search', async () => {
    const mockFetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        contents: [
          {
            videoRenderer: {
              videoId: 'xyz98765432',
              title: { runs: [{ text: 'Chill Beats' }] },
              ownerText: { runs: [{ text: 'Beats Lab' }] },
              lengthText: { simpleText: '45:00' },
              shortViewCountText: { simpleText: '50K views' }
            }
          }
        ]
      })
    })) as unknown as typeof fetch;

    const app = express();
    app.use('/api/youtube', createYoutubeRouter(mockFetch));

    const res = await request(app).get('/api/youtube/search?q=chill+beats');
    expect(res.status).toBe(200);
    expect(res.body.source).toBe('youtube');
    expect(res.body.results).toHaveLength(1);
    expect(res.body.results[0].videoId).toBe('xyz98765432');
  });

  it('resolves direct YouTube URLs via oEmbed', async () => {
    const mockFetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        title: 'Direct Link Movie',
        author_name: 'Director Bot'
      })
    })) as unknown as typeof fetch;

    const app = express();
    app.use('/api/youtube', createYoutubeRouter(mockFetch));

    const res = await request(app).get(
      '/api/youtube/search?q=https%3A%2F%2Fyoutu.be%2FLXb3EKWsInQ'
    );
    expect(res.status).toBe(200);
    expect(res.body.source).toBe('oembed');
    expect(res.body.results[0].videoId).toBe('LXb3EKWsInQ');
    expect(res.body.results[0].title).toBe('Direct Link Movie');
  });

  it('falls back cleanly to curated videos when offline', async () => {
    const mockFetch = vi.fn(async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;

    const app = express();
    app.use('/api/youtube', createYoutubeRouter(mockFetch));

    const res = await request(app).get('/api/youtube/search?q=anything&limit=3');
    expect(res.status).toBe(200);
    expect(res.body.source).toBe('fallback');
    expect(res.body.results).toHaveLength(3);
    expect(res.body.results[0].videoId).toBe(FALLBACK_YOUTUBE_VIDEOS[0]!.videoId);
  });
});
