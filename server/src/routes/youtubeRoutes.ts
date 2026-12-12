import { Router, type Request, type Response } from 'express';

export interface YoutubeVideoResult {
  videoId: string;
  title: string;
  channel: string;
  duration: string;
  views: string;
  thumbnail: string;
}

export interface YoutubeSearchResponse {
  query: string;
  results: YoutubeVideoResult[];
  source: 'youtube' | 'oembed' | 'fallback';
}

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;

/** Extracts an 11-character YouTube video ID from a URL or bare ID string, or returns null. */
export function extractYoutubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (YOUTUBE_ID_RE.test(trimmed)) return trimmed;

  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const url = new URL(withProto);
    const host = url.hostname.replace(/^www\./i, '').toLowerCase();

    if (host === 'youtu.be') {
      const candidate = url.pathname.split('/').filter(Boolean)[0] ?? '';
      return YOUTUBE_ID_RE.test(candidate) ? candidate : null;
    }

    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      const vParam = url.searchParams.get('v');
      if (vParam && YOUTUBE_ID_RE.test(vParam)) return vParam;

      const parts = url.pathname.split('/').filter(Boolean);
      if (
        parts.length >= 2 &&
        (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live' || parts[0] === 'v')
      ) {
        const candidate = parts[1] ?? '';
        return YOUTUBE_ID_RE.test(candidate) ? candidate : null;
      }
    }
  } catch {
    return null;
  }

  return null;
}

/** Curated embeddable fallback videos used only if YouTube search is unreachable/offline. */
export const FALLBACK_YOUTUBE_VIDEOS: readonly YoutubeVideoResult[] = [
  {
    videoId: 'jfKfPfyJRdk',
    title: 'lofi hip hop radio - beats to relax/study to',
    channel: 'Lofi Girl',
    duration: 'LIVE',
    views: 'Live',
    thumbnail: 'https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg'
  },
  {
    videoId: '4xDzrJKXOOY',
    title: 'synthwave radio - beats to chill/game to',
    channel: 'Lofi Girl',
    duration: 'LIVE',
    views: 'Live',
    thumbnail: 'https://i.ytimg.com/vi/4xDzrJKXOOY/hqdefault.jpg'
  },
  {
    videoId: 'LXb3EKWsInQ',
    title: 'COSTA RICA IN 4K 60fps HDR (Ultra HD)',
    channel: 'Jacob + Katie Schwarz',
    duration: '5:14',
    views: '4K Demo',
    thumbnail: 'https://i.ytimg.com/vi/LXb3EKWsInQ/hqdefault.jpg'
  },
  {
    videoId: 'aqz-KE-bpKQ',
    title: 'Big Buck Bunny 60fps 4K - Official Blender Open Movie',
    channel: 'Blender Foundation',
    duration: '10:35',
    views: 'Open Movie',
    thumbnail: 'https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg'
  },
  {
    videoId: 'dQw4w9WgXcQ',
    title: 'Rick Astley - Never Gonna Give You Up (Official Video)',
    channel: 'Rick Astley',
    duration: '3:33',
    views: 'Classic',
    thumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg'
  },
  {
    videoId: '5qap5aO4i9A',
    title: 'Chill Coding & Focus Beats Session',
    channel: 'Lo-Fi Radio',
    duration: '1:00:00',
    views: 'Focus Mix',
    thumbnail: 'https://i.ytimg.com/vi/5qap5aO4i9A/hqdefault.jpg'
  }
];

function extractText(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const obj = node as Record<string, unknown>;
  if (typeof obj.simpleText === 'string') return obj.simpleText;
  if (Array.isArray(obj.runs)) {
    return obj.runs
      .map((r) => (r && typeof r === 'object' && typeof (r as Record<string, unknown>).text === 'string'
        ? (r as Record<string, unknown>).text
        : ''))
      .join('');
  }
  return '';
}

/**
 * Extracts the JSON object assigned to `var ytInitialData = ...;` from YouTube search HTML
 * and parses video renderer items.
 */
export function parseYoutubeInitialDataFromHtml(html: string, limit = 12): YoutubeVideoResult[] {
  const markers = ['var ytInitialData = ', 'window["ytInitialData"] = ', 'ytInitialData = '];
  let startIdx = -1;
  for (const marker of markers) {
    const idx = html.indexOf(marker);
    if (idx !== -1) {
      startIdx = idx + marker.length;
      break;
    }
  }
  if (startIdx === -1) return [];

  // Balance braces to slice the exact JSON literal safely.
  const firstBrace = html.indexOf('{', startIdx);
  if (firstBrace === -1) return [];

  let depth = 0;
  let inString = false;
  let escaped = false;
  let endIdx = -1;

  for (let i = firstBrace; i < html.length; i++) {
    const ch = html[i]!;
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        endIdx = i + 1;
        break;
      }
    }
  }

  if (endIdx === -1) return [];

  let data: unknown;
  try {
    data = JSON.parse(html.slice(firstBrace, endIdx));
  } catch {
    return [];
  }

  return extractVideosFromInitialData(data, limit);
}

export function extractVideosFromInitialData(data: unknown, limit = 12): YoutubeVideoResult[] {
  const results: YoutubeVideoResult[] = [];
  const seen = new Set<string>();

  const walk = (node: unknown): void => {
    if (results.length >= limit || !node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) {
        if (results.length >= limit) break;
        walk(item);
      }
      return;
    }

    const obj = node as Record<string, unknown>;
    if (obj.videoRenderer && typeof obj.videoRenderer === 'object') {
      const vr = obj.videoRenderer as Record<string, unknown>;
      const videoId = typeof vr.videoId === 'string' ? vr.videoId : '';
      if (YOUTUBE_ID_RE.test(videoId) && !seen.has(videoId)) {
        seen.add(videoId);
        const title = extractText(vr.title).trim();
        const channel =
          extractText(vr.ownerText).trim() ||
          extractText(vr.longBylineText).trim() ||
          extractText(vr.shortBylineText).trim() ||
          'YouTube';
        const duration = extractText(vr.lengthText).trim() || 'LIVE';
        const views =
          extractText(vr.shortViewCountText).trim() ||
          extractText(vr.viewCountText).trim() ||
          '';

        const thumbList = (vr.thumbnail as { thumbnails?: Array<{ url?: string }> } | undefined)
          ?.thumbnails;
        const pickedThumb =
          (Array.isArray(thumbList) && thumbList.length > 0
            ? thumbList[thumbList.length - 1]?.url
            : undefined) || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

        if (title) {
          results.push({
            videoId,
            title,
            channel,
            duration,
            views,
            thumbnail: pickedThumb
          });
        }
      }
      return;
    }

    for (const value of Object.values(obj)) {
      if (results.length >= limit) break;
      if (value && typeof value === 'object') {
        walk(value);
      }
    }
  };

  walk(data);
  return results;
}

interface CacheEntry {
  expiresAt: number;
  payload: YoutubeSearchResponse;
}

const CACHE_TTL_MS = 5 * 60 * 1000;

export function createYoutubeRouter(
  fetchImpl: typeof fetch = globalThis.fetch
): Router {
  const router = Router();
  const cache = new Map<string, CacheEntry>();

  router.get('/search', async (req: Request, res: Response) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const query = rawQuery || 'lofi hip hop coding music';
    const rawLimit = typeof req.query.limit === 'string' ? Number.parseInt(req.query.limit, 10) : 12;
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(20, rawLimit)) : 12;

    const cacheKey = `${query.toLowerCase()}::${limit}`;
    const cached = cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.payload);
      return;
    }

    // If the user pasted a direct YouTube URL or 11-char video ID, resolve via oEmbed.
    const directId = extractYoutubeVideoId(query);
    if (directId) {
      let title = `YouTube Video (${directId})`;
      let channel = 'YouTube';
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        const oembedRes = await fetchImpl(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${directId}`)}&format=json`,
          { signal: controller.signal }
        );
        clearTimeout(timer);
        if (oembedRes.ok) {
          const json = (await oembedRes.json()) as { title?: string; author_name?: string };
          if (typeof json.title === 'string' && json.title.trim()) title = json.title.trim();
          if (typeof json.author_name === 'string' && json.author_name.trim()) {
            channel = json.author_name.trim();
          }
        }
      } catch {
        // Use basic title fallback when oEmbed is unreachable.
      }

      const payload: YoutubeSearchResponse = {
        query,
        source: 'oembed',
        results: [
          {
            videoId: directId,
            title,
            channel,
            duration: 'VIDEO',
            views: 'Direct Link',
            thumbnail: `https://i.ytimg.com/vi/${directId}/hqdefault.jpg`
          }
        ]
      };
      cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, payload });
      res.json(payload);
      return;
    }

    try {
      // 1) Primary: YouTube InnerTube search API (pure JSON, no HTML consent wall)
      const ytController = new AbortController();
      const ytTimer = setTimeout(() => ytController.abort(), 8000);
      const innerTubeRes = await fetchImpl(
        'https://www.youtube.com/youtubei/v1/search?prettyPrint=false',
        {
          method: 'POST',
          signal: ytController.signal,
          headers: {
            'Content-Type': 'application/json',
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            'Accept-Language': 'en-US,en;q=0.9',
            Origin: 'https://www.youtube.com',
            Referer: 'https://www.youtube.com/'
          },
          body: JSON.stringify({
            context: {
              client: {
                clientName: 'WEB',
                clientVersion: '2.20241120.01.00',
                hl: 'en',
                gl: 'US'
              }
            },
            query
          })
        }
      );
      clearTimeout(ytTimer);

      if (innerTubeRes.ok) {
        const json = await innerTubeRes.json();
        const parsed = extractVideosFromInitialData(json, limit);
        if (parsed.length > 0) {
          const payload: YoutubeSearchResponse = {
            query,
            source: 'youtube',
            results: parsed
          };
          cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, payload });
          res.json(payload);
          return;
        }
      }
    } catch {
      // Fall through to HTML search fallback
    }

    try {
      // 2) Secondary: YouTube web search HTML with consent cookie
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=en&gl=US`;
      const ytRes = await fetchImpl(searchUrl, {
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
          Cookie: 'SOCS=CAI; PREF=hl=en&gl=US'
        }
      });
      clearTimeout(timer);

      if (ytRes.ok) {
        const html = await ytRes.text();
        const parsed = parseYoutubeInitialDataFromHtml(html, limit);
        if (parsed.length > 0) {
          const payload: YoutubeSearchResponse = {
            query,
            source: 'youtube',
            results: parsed
          };
          cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, payload });
          res.json(payload);
          return;
        }
      }
    } catch {
      // Fall through to curated fallback results when offline or blocked.
    }

    const payload: YoutubeSearchResponse = {
      query,
      source: 'fallback',
      results: FALLBACK_YOUTUBE_VIDEOS.slice(0, limit)
    };
    res.json(payload);
  });

  return router;
}
