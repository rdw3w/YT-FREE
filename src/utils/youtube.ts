export interface ParsedYouTubeInput {
  kind: 'video' | 'playlist' | 'video_in_playlist';
  videoId: string | null;
  playlistId: string | null;
  startSeconds: number;
  playlistIndex: number; // 0-based
  canonicalUrl: string;
}

const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const PLAYLIST_ID_REGEX = /^(PL|UU|LL|FL|OLAK5uy_|RD|EL|CL)[a-zA-Z0-9_-]{8,}$/;

/**
 * Parses YouTube time strings like "90", "90s", "2m30s", "1h2m10s".
 */
export function parseYouTubeTimeParam(raw: string | null): number {
  if (!raw) return 0;
  const trimmed = raw.trim();
  if (/^\d+$/.test(trimmed)) {
    return Math.max(0, parseInt(trimmed, 10));
  }
  const match = trimmed.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/i);
  if (!match) return 0;
  const hours = parseInt(match[1] || '0', 10);
  const minutes = parseInt(match[2] || '0', 10);
  const seconds = parseInt(match[3] || '0', 10);
  return Math.max(0, hours * 3600 + minutes * 60 + seconds);
}

/**
 * Extracts valid YouTube video ID and/or playlist ID from watch, playlist,
 * youtu.be, shorts, live, embed URLs, or raw IDs.
 */
export function parseYouTubeInput(input: string): ParsedYouTubeInput | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (YOUTUBE_ID_REGEX.test(trimmed)) {
    return {
      kind: 'video',
      videoId: trimmed,
      playlistId: null,
      startSeconds: 0,
      playlistIndex: 0,
      canonicalUrl: `https://www.youtube.com/watch?v=${trimmed}`,
    };
  }

  if (PLAYLIST_ID_REGEX.test(trimmed)) {
    return {
      kind: 'playlist',
      videoId: null,
      playlistId: trimmed,
      startSeconds: 0,
      playlistIndex: 0,
      canonicalUrl: `https://www.youtube.com/playlist?list=${trimmed}`,
    };
  }

  let urlStr = trimmed;
  if (!/^https?:\/\//i.test(urlStr)) {
    urlStr = `https://${urlStr}`;
  }

  let url: URL;
  try {
    url = new URL(urlStr);
  } catch {
    return null;
  }

  const host = url.hostname.replace(/^www\./i, '').replace(/^m\./i, '').toLowerCase();
  let videoId: string | null = null;
  let playlistId: string | null = null;

  const listParam = url.searchParams.get('list');
  if (listParam && /^[a-zA-Z0-9_-]{10,}$/.test(listParam)) {
    playlistId = listParam;
  }

  if (host === 'youtu.be') {
    const seg = url.pathname.split('/').filter(Boolean)[0];
    if (seg && YOUTUBE_ID_REGEX.test(seg)) {
      videoId = seg;
    }
  } else if (
    host === 'youtube.com' ||
    host === 'youtube-nocookie.com' ||
    host === 'music.youtube.com'
  ) {
    const vParam = url.searchParams.get('v');
    if (vParam && YOUTUBE_ID_REGEX.test(vParam)) {
      videoId = vParam;
    } else {
      const parts = url.pathname.split('/').filter(Boolean);
      if (
        parts.length >= 2 &&
        ['embed', 'shorts', 'live', 'v'].includes(parts[0].toLowerCase()) &&
        YOUTUBE_ID_REGEX.test(parts[1])
      ) {
        videoId = parts[1];
      }
    }
  } else {
    return null;
  }

  if (!videoId && !playlistId) return null;

  const startSeconds = parseYouTubeTimeParam(
    url.searchParams.get('t') || url.searchParams.get('start')
  );
  const rawIndex = parseInt(url.searchParams.get('index') || '1', 10);
  const playlistIndex = Number.isFinite(rawIndex) && rawIndex > 0 ? rawIndex - 1 : 0;

  if (videoId && playlistId) {
    return {
      kind: 'video_in_playlist',
      videoId,
      playlistId,
      startSeconds,
      playlistIndex,
      canonicalUrl: `https://www.youtube.com/watch?v=${videoId}&list=${playlistId}`,
    };
  }

  if (playlistId) {
    return {
      kind: 'playlist',
      videoId: null,
      playlistId,
      startSeconds: 0,
      playlistIndex,
      canonicalUrl: `https://www.youtube.com/playlist?list=${playlistId}`,
    };
  }

  return {
    kind: 'video',
    videoId,
    playlistId: null,
    startSeconds,
    playlistIndex: 0,
    canonicalUrl: `https://www.youtube.com/watch?v=${videoId}`,
  };
}

export function getYouTubeThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;
}

/**
 * Formats seconds into HH:MM:SS or MM:SS for tabular display.
 */
export function formatTimestamp(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '00:00';
  const rounded = Math.floor(totalSeconds);
  const hrs = Math.floor(rounded / 3600);
  const mins = Math.floor((rounded % 3600) / 60);
  const secs = rounded % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

/**
 * Generates sequential PNG screenshot filenames: Lecture_Screenshot_001.png, etc.
 */
export function formatScreenshotFilename(sequenceNumber: number): string {
  const safeNum = Math.max(1, Math.floor(sequenceNumber));
  return `Lecture_Screenshot_${String(safeNum).padStart(3, '0')}.png`;
}

/**
 * Evaluates honest effective volume vs requested volume (0-200).
 * YouTube IFrame API caps output at 100 unless Web Audio GainNode boost is active on captured tab audio.
 */
export function computeEffectiveAudioState(
  requestedVolume: number,
  isTabAudioBoostActive: boolean
): {
  requested: number;
  effectivePercent: number;
  youtubePlayerVolume: number;
  gainMultiplier: number;
  isBoosted: boolean;
  isCappedByYouTube: boolean;
} {
  const clamped = Math.min(200, Math.max(0, Math.round(requestedVolume)));
  if (isTabAudioBoostActive) {
    return {
      requested: clamped,
      effectivePercent: clamped,
      youtubePlayerVolume: 100,
      gainMultiplier: clamped / 100,
      isBoosted: clamped > 100,
      isCappedByYouTube: false,
    };
  }
  const capped = Math.min(100, clamped);
  return {
    requested: clamped,
    effectivePercent: capped,
    youtubePlayerVolume: capped,
    gainMultiplier: 1,
    isBoosted: false,
    isCappedByYouTube: clamped > 100,
  };
}

/**
 * Evaluates requested playback rate against YouTube's available rates.
 */
export function resolvePlaybackSpeed(
  requestedRate: number,
  availableRates: number[] = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]
): {
  requested: number;
  applied: number;
  isClamped: boolean;
} {
  const validRates =
    availableRates.length > 0 ? availableRates : [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
  const maxAvailable = Math.max(...validRates);
  const minAvailable = Math.min(...validRates);
  const clamped = Math.min(maxAvailable, Math.max(minAvailable, requestedRate));
  let closest = validRates[0];
  let bestDiff = Math.abs(closest - clamped);
  for (const r of validRates) {
    const diff = Math.abs(r - clamped);
    if (diff < bestDiff) {
      bestDiff = diff;
      closest = r;
    }
  }
  return {
    requested: requestedRate,
    applied: closest,
    isClamped: Math.abs(requestedRate - closest) > 0.01,
  };
}
