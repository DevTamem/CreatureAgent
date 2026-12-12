export interface YoutubeVideoItem {
  videoId: string;
  title: string;
  channel: string;
  duration: string;
  views: string;
  thumbnail: string;
}

export interface CinemaCategoryDef {
  id: string;
  label: string;
  query: string;
}

export const CINEMA_YOUTUBE_CATEGORIES: readonly CinemaCategoryDef[] = [
  { id: 'lofi', label: 'Lo-Fi', query: 'lofi hip hop radio beats' },
  { id: 'coding', label: 'Coding', query: 'coding tech documentary' },
  { id: 'trailers', label: 'Trailers', query: 'official movie trailer 4k' },
  { id: 'music', label: 'Music', query: 'synthwave chill music mix' },
  { id: 'gaming', label: 'Gaming', query: 'game trailer gameplay 4k' },
  { id: 'scenic', label: '4K Scenic', query: '4k hdr nature cinema' }
];

export const DEFAULT_CINEMA_VIDEOS: readonly YoutubeVideoItem[] = [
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
    views: '4K HDR',
    thumbnail: 'https://i.ytimg.com/vi/LXb3EKWsInQ/hqdefault.jpg'
  },
  {
    videoId: 'aqz-KE-bpKQ',
    title: 'Big Buck Bunny 60fps 4K - Official Blender Open Movie',
    channel: 'Blender Foundation',
    duration: '10:35',
    views: 'Open Movie',
    thumbnail: 'https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg'
  }
];

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;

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

export function buildYoutubeEmbedUrl(videoId: string, autoplay = true): string {
  const params = new URLSearchParams({
    autoplay: autoplay ? '1' : '0',
    rel: '0',
    modestbranding: '1'
  });
  return `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?${params.toString()}`;
}

export async function searchYoutubeVideos(
  query: string,
  limit = 12
): Promise<{ results: YoutubeVideoItem[]; source: 'youtube' | 'oembed' | 'fallback' }> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { results: [...DEFAULT_CINEMA_VIDEOS], source: 'fallback' };
  }

  try {
    const res = await fetch(
      `/api/youtube/search?q=${encodeURIComponent(trimmed)}&limit=${encodeURIComponent(String(limit))}`
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      results?: YoutubeVideoItem[];
      source?: 'youtube' | 'oembed' | 'fallback';
    };
    if (Array.isArray(data.results) && data.results.length > 0) {
      return {
        results: data.results,
        source: data.source ?? 'youtube'
      };
    }
  } catch {
    // Fall back to direct ID extraction or curated defaults when server is unavailable.
  }

  const directId = extractYoutubeVideoId(trimmed);
  if (directId) {
    return {
      source: 'oembed',
      results: [
        {
          videoId: directId,
          title: `YouTube Video (${directId})`,
          channel: 'YouTube',
          duration: 'VIDEO',
          views: 'Direct Link',
          thumbnail: `https://i.ytimg.com/vi/${directId}/hqdefault.jpg`
        }
      ]
    };
  }

  return { results: [...DEFAULT_CINEMA_VIDEOS], source: 'fallback' };
}
