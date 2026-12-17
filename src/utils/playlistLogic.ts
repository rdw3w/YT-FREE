import type { PlaylistExportPayload, PlaylistItem, SavedPlaylist } from '../types/study';
import { getYouTubeThumbnailUrl } from './youtube';

export function createPlaylistItem(videoId: string, title?: string): PlaylistItem {
  return {
    id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    videoId,
    title: title?.trim() || `Lecture (${videoId})`,
    thumbnailUrl: getYouTubeThumbnailUrl(videoId),
    watched: false,
    addedAt: new Date().toISOString(),
  };
}

export function createCustomPlaylist(
  name: string,
  items: PlaylistItem[] = []
): SavedPlaylist {
  const now = new Date().toISOString();
  return {
    id: `pl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: name.trim() || 'My Study Playlist',
    sourceType: 'custom',
    items,
    currentIndex: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export function createSyncedYouTubePlaylist(
  youtubePlaylistId: string,
  name: string,
  videoIds: string[],
  currentIndex = 0,
  sourceUrl?: string
): SavedPlaylist {
  const now = new Date().toISOString();
  return {
    id: `ytpl_${youtubePlaylistId}`,
    name: name.trim() || `YouTube Playlist (${youtubePlaylistId.slice(0, 10)})`,
    sourceType: 'youtube-playlist',
    youtubePlaylistId,
    sourceUrl,
    items: videoIds.map((vid, idx) =>
      createPlaylistItem(vid, `Lecture ${idx + 1} (${vid})`)
    ),
    currentIndex: Math.max(0, Math.min(Math.max(0, videoIds.length - 1), currentIndex)),
    createdAt: now,
    updatedAt: now,
  };
}

export function mergeYouTubePlaylistItems(
  existing: SavedPlaylist | undefined,
  youtubePlaylistId: string,
  videoIds: string[],
  currentIndex: number,
  sourceUrl?: string
): SavedPlaylist {
  if (!existing) {
    return createSyncedYouTubePlaylist(
      youtubePlaylistId,
      `YouTube Playlist`,
      videoIds,
      currentIndex,
      sourceUrl
    );
  }
  const existingByVideoId = new Map(existing.items.map((item) => [item.videoId, item]));
  const mergedItems: PlaylistItem[] = videoIds.map((vid, idx) => {
    const prev = existingByVideoId.get(vid);
    if (prev) return prev;
    return createPlaylistItem(vid, `Lecture ${idx + 1} (${vid})`);
  });

  return {
    ...existing,
    sourceUrl: sourceUrl || existing.sourceUrl,
    items: mergedItems,
    currentIndex: Math.max(0, Math.min(Math.max(0, mergedItems.length - 1), currentIndex)),
    updatedAt: new Date().toISOString(),
  };
}

export function addItemToPlaylist(
  playlist: SavedPlaylist,
  item: PlaylistItem
): SavedPlaylist {
  return {
    ...playlist,
    items: [...playlist.items, item],
    updatedAt: new Date().toISOString(),
  };
}

export function removeItemFromPlaylist(
  playlist: SavedPlaylist,
  itemId: string
): SavedPlaylist {
  const idx = playlist.items.findIndex((i) => i.id === itemId);
  if (idx === -1) return playlist;
  const nextItems = playlist.items.filter((i) => i.id !== itemId);
  let nextIndex = playlist.currentIndex;
  if (nextItems.length === 0) {
    nextIndex = 0;
  } else if (idx < playlist.currentIndex) {
    nextIndex = Math.max(0, playlist.currentIndex - 1);
  } else if (nextIndex >= nextItems.length) {
    nextIndex = nextItems.length - 1;
  }
  return {
    ...playlist,
    items: nextItems,
    currentIndex: nextIndex,
    updatedAt: new Date().toISOString(),
  };
}

export function reorderPlaylistItems(
  playlist: SavedPlaylist,
  fromIndex: number,
  toIndex: number
): SavedPlaylist {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= playlist.items.length ||
    toIndex >= playlist.items.length ||
    fromIndex === toIndex
  ) {
    return playlist;
  }
  const activeId = playlist.items[playlist.currentIndex]?.id;
  const copy = [...playlist.items];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  const newCurrent = activeId ? copy.findIndex((i) => i.id === activeId) : 0;

  return {
    ...playlist,
    items: copy,
    currentIndex: newCurrent >= 0 ? newCurrent : 0,
    updatedAt: new Date().toISOString(),
  };
}

export function toggleItemWatched(
  playlist: SavedPlaylist,
  itemId: string
): SavedPlaylist {
  return {
    ...playlist,
    items: playlist.items.map((i) =>
      i.id === itemId ? { ...i, watched: !i.watched } : i
    ),
    updatedAt: new Date().toISOString(),
  };
}

export function getNextPlaylistIndex(
  currentIndex: number,
  totalItems: number,
  options: { loop: boolean; shuffle: boolean; randomSeed?: number }
): number | null {
  if (totalItems <= 0) return null;
  if (options.shuffle && totalItems > 1) {
    const r = options.randomSeed ?? Math.random();
    let candidate = Math.floor(r * totalItems) % totalItems;
    if (candidate === currentIndex) {
      candidate = (currentIndex + 1) % totalItems;
    }
    return candidate;
  }
  if (currentIndex + 1 < totalItems) {
    return currentIndex + 1;
  }
  return options.loop ? 0 : null;
}

export function getPreviousPlaylistIndex(
  currentIndex: number,
  totalItems: number,
  loop: boolean
): number | null {
  if (totalItems <= 0) return null;
  if (currentIndex > 0) return currentIndex - 1;
  return loop ? totalItems - 1 : 0;
}

export function getPlaylistProgress(playlist: SavedPlaylist): {
  watched: number;
  total: number;
  percent: number;
} {
  const total = playlist.items.length;
  if (total === 0) return { watched: 0, total: 0, percent: 0 };
  const watched = playlist.items.filter((i) => i.watched).length;
  return {
    watched,
    total,
    percent: Math.round((watched / total) * 100),
  };
}

export function filterPlaylistItems(
  items: PlaylistItem[],
  query: string
): PlaylistItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter(
    (item) =>
      item.title.toLowerCase().includes(q) ||
      item.videoId.toLowerCase().includes(q)
  );
}

export function createPlaylistExport(
  playlists: SavedPlaylist[],
  activePlaylistId: string | null
): PlaylistExportPayload {
  return {
    app: 'STUDY_PLAYER_PRO',
    version: 2,
    exportedAt: new Date().toISOString(),
    playlists,
    activePlaylistId,
  };
}

export function parsePlaylistImport(jsonText: string): {
  playlists: SavedPlaylist[];
  activePlaylistId: string | null;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid JSON file.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid playlist export structure.');
  }

  const obj = parsed as Partial<PlaylistExportPayload>;
  if (!Array.isArray(obj.playlists)) {
    throw new Error('No playlists found in this JSON file.');
  }

  const valid: SavedPlaylist[] = obj.playlists
    .filter((p): p is SavedPlaylist => Boolean(p && typeof p.id === 'string' && Array.isArray(p.items)))
    .map((p) => ({
      ...p,
      name: p.name || 'Imported Playlist',
      items: p.items
        .filter((i) => i && typeof i.videoId === 'string' && i.videoId.length === 11)
        .map((i) => ({
          ...i,
          id: i.id || `item_${Math.random().toString(36).slice(2, 8)}`,
          title: i.title || `Lecture (${i.videoId})`,
          thumbnailUrl: i.thumbnailUrl || getYouTubeThumbnailUrl(i.videoId),
          watched: Boolean(i.watched),
          addedAt: i.addedAt || new Date().toISOString(),
        })),
      currentIndex: typeof p.currentIndex === 'number' ? p.currentIndex : 0,
    }));

  if (valid.length === 0) {
    throw new Error('No valid playlists were found in this file.');
  }

  return {
    playlists: valid,
    activePlaylistId:
      typeof obj.activePlaylistId === 'string' ? obj.activePlaylistId : valid[0].id,
  };
}
