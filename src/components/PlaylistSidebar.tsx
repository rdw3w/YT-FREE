import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Circle,
  Download,
  FolderPlus,
  ListMusic,
  Play,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type { SavedPlaylist } from '../types/study';
import { filterPlaylistItems, getPlaylistProgress } from '../utils/playlistLogic';

interface PlaylistSidebarProps {
  playlists: SavedPlaylist[];
  activePlaylist: SavedPlaylist | null;
  onSelectPlaylist: (playlistId: string) => void;
  onCreatePlaylist: (name: string) => void;
  onDeletePlaylist: (playlistId: string) => void;
  onAddVideoUrlToPlaylist: (urlOrId: string) => void;
  onPlayItemAtIndex: (index: number) => void;
  onToggleItemWatched: (itemId: string) => void;
  onRemoveItem: (itemId: string) => void;
  onReorderItems: (fromIndex: number, toIndex: number) => void;
  onExportPlaylists: () => void;
  onImportPlaylistsFile: (file: File) => void;
}

export const PlaylistSidebar: React.FC<PlaylistSidebarProps> = ({
  playlists,
  activePlaylist,
  onSelectPlaylist,
  onCreatePlaylist,
  onDeletePlaylist,
  onAddVideoUrlToPlaylist,
  onPlayItemAtIndex,
  onToggleItemWatched,
  onRemoveItem,
  onReorderItems,
  onExportPlaylists,
  onImportPlaylistsFile,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [addVideoInput, setAddVideoInput] = useState('');
  const [newPlaylistOpen, setNewPlaylistOpen] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);

  const items = activePlaylist?.items ?? [];
  const filtered = filterPlaylistItems(items, searchQuery);
  const progress = activePlaylist
    ? getPlaylistProgress(activePlaylist)
    : { watched: 0, total: 0, percent: 0 };
  const isFiltered = searchQuery.trim().length > 0;
  const isCustomPlaylist = activePlaylist?.sourceType !== 'youtube-playlist';

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addVideoInput.trim()) return;
    onAddVideoUrlToPlaylist(addVideoInput.trim());
    setAddVideoInput('');
  };

  const handleCreatePlaylistSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaylistName.trim()) return;
    onCreatePlaylist(newPlaylistName.trim());
    setNewPlaylistName('');
    setNewPlaylistOpen(false);
  };

  return (
    <aside
      aria-label="YouTube Study Playlist Queue"
      className="glass-panel rounded-2xl flex flex-col h-full min-h-[500px] lg:max-h-[calc(100vh-110px)] shadow-xl shadow-slate-950/10 dark:shadow-black/40 overflow-hidden"
    >
      {/* Header & Playlist Switcher */}
      <div className="p-4 border-b border-slate-200/80 dark:border-slate-800/80 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ListMusic className="w-4 h-4 text-violet-500" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Playlist Queue
            </h2>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setNewPlaylistOpen((v) => !v)}
              aria-label="Create new study playlist"
              title="New Playlist"
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white/70 dark:bg-slate-900/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5 text-blue-500" />
              <span>New</span>
            </button>

            {activePlaylist && (
              <button
                type="button"
                onClick={() => onDeletePlaylist(activePlaylist.id)}
                aria-label={`Delete playlist ${activePlaylist.name}`}
                title="Delete current playlist"
                className="h-8 w-8 rounded-lg border border-red-500/25 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* New Playlist Inline Creator */}
        {newPlaylistOpen && (
          <form onSubmit={handleCreatePlaylistSubmit} className="flex items-center gap-1.5">
            <label htmlFor="new-playlist-name" className="sr-only">
              New playlist name
            </label>
            <input
              id="new-playlist-name"
              type="text"
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder="e.g. UP SI Maths Playlist"
              className="flex-1 h-8 px-2.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            />
            <button
              type="submit"
              className="h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer"
            >
              Create
            </button>
          </form>
        )}

        {/* Saved Playlists Dropdown */}
        {playlists.length > 0 && (
          <div className="space-y-1.5">
            <label htmlFor="active-playlist-select" className="sr-only">
              Select active playlist
            </label>
            <select
              id="active-playlist-select"
              value={activePlaylist?.id || ''}
              onChange={(e) => onSelectPlaylist(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg text-xs font-medium bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {playlists.map((pl) => (
                <option key={pl.id} value={pl.id}>
                  {pl.name} ({pl.items.length} videos)
                </option>
              ))}
            </select>

            {/* Progress Readout */}
            {progress.total > 0 && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>
                    {activePlaylist?.sourceType === 'youtube-playlist'
                      ? 'YouTube Playlist'
                      : 'Custom Study Queue'}
                  </span>
                  <span className="font-mono-tabular font-medium text-slate-700 dark:text-slate-300">
                    {progress.watched}/{progress.total} watched ({progress.percent}%)
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-blue-500 to-violet-500 transition-all"
                    style={{ width: `${progress.percent}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Quick Add Video to Queue */}
        <form onSubmit={handleAddSubmit} className="flex items-center gap-1.5">
          <label htmlFor="add-video-queue-input" className="sr-only">
            Add YouTube video URL to playlist
          </label>
          <input
            id="add-video-queue-input"
            type="text"
            value={addVideoInput}
            onChange={(e) => setAddVideoInput(e.target.value)}
            placeholder="Add YouTube video URL to queue..."
            className="flex-1 h-9 px-3 rounded-lg text-xs bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          />
          <button
            type="submit"
            aria-label="Add video to playlist"
            className="h-9 px-3 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
        </form>

        {/* Search Queue */}
        {items.length > 0 && (
          <div className="relative">
            <Search
              aria-hidden="true"
              className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <label htmlFor="playlist-search-input" className="sr-only">
              Filter playlist videos
            </label>
            <input
              id="playlist-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search videos in playlist..."
              className="w-full h-8 pl-8 pr-3 rounded-lg text-xs bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            />
          </div>
        )}
      </div>

      {/* Playlist Tracklist */}
      <div className="flex-1 overflow-y-auto thin-scroll p-3 space-y-2">
        {items.length === 0 ? (
          <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-center px-4 py-8">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 dark:text-slate-400 mb-3">
              <ListMusic className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              No Playlist Loaded Yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 max-w-[240px] leading-relaxed">
              Load a YouTube <span className="font-mono-tabular">?list=</span> playlist URL in the top bar, or add individual lecture videos above to build your study queue.
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-500 dark:text-slate-400">
            No lectures match &ldquo;{searchQuery}&rdquo;
          </div>
        ) : (
          filtered.map((item) => {
            const actualIndex = items.findIndex((x) => x.id === item.id);
            const isActive = activePlaylist?.currentIndex === actualIndex;

            return (
              <div
                key={item.id}
                data-testid={`playlist-item-${actualIndex + 1}`}
                draggable={isCustomPlaylist && !isFiltered}
                onDragStart={() => setDraggedIndex(actualIndex)}
                onDragOver={(e) => {
                  if (isCustomPlaylist && !isFiltered) e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (
                    isCustomPlaylist &&
                    !isFiltered &&
                    draggedIndex !== null &&
                    draggedIndex !== actualIndex
                  ) {
                    onReorderItems(draggedIndex, actualIndex);
                  }
                  setDraggedIndex(null);
                }}
                onDragEnd={() => setDraggedIndex(null)}
                className={`rounded-xl border p-2 transition-all ${
                  isActive
                    ? 'bg-blue-600/10 dark:bg-blue-500/15 border-blue-500/50'
                    : 'bg-white/75 dark:bg-slate-900/75 border-slate-200/90 dark:border-slate-800 hover:border-blue-500/40'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {/* Track Index / Play Trigger */}
                  <button
                    type="button"
                    onClick={() => onPlayItemAtIndex(actualIndex)}
                    aria-label={`Play lecture ${actualIndex + 1}: ${item.title}`}
                    className="relative w-24 aspect-video rounded-lg overflow-hidden bg-slate-950 border border-slate-200 dark:border-slate-700 shrink-0 cursor-pointer group"
                  >
                    <img
                      src={item.thumbnailUrl}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-slate-950/85 text-[10px] font-mono-tabular font-semibold text-white">
                      {String(actualIndex + 1).padStart(2, '0')}
                    </span>
                    {isActive && (
                      <span className="absolute inset-0 bg-blue-600/25 flex items-center justify-center">
                        <Play className="w-5 h-5 text-white fill-white drop-shadow" />
                      </span>
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onPlayItemAtIndex(actualIndex)}
                      className={`text-left text-xs font-semibold line-clamp-2 leading-snug cursor-pointer ${
                        isActive
                          ? 'text-blue-700 dark:text-blue-300'
                          : 'text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400'
                      }`}
                    >
                      {item.title}
                    </button>

                    <div className="flex items-center justify-between gap-1 mt-2">
                      <button
                        type="button"
                        onClick={() => onToggleItemWatched(item.id)}
                        aria-label={
                          item.watched
                            ? `Mark lecture ${actualIndex + 1} unwatched`
                            : `Mark lecture ${actualIndex + 1} watched`
                        }
                        className={`text-[11px] font-medium flex items-center gap-1 cursor-pointer ${
                          item.watched
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        {item.watched ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <Circle className="w-3.5 h-3.5" />
                        )}
                        <span>{item.watched ? 'Watched' : 'Mark watched'}</span>
                      </button>

                      <div className="flex items-center gap-0.5">
                        {isCustomPlaylist && !isFiltered && (
                          <>
                            <button
                              type="button"
                              disabled={actualIndex <= 0}
                              onClick={() => onReorderItems(actualIndex, actualIndex - 1)}
                              aria-label={`Move lecture ${actualIndex + 1} up`}
                              className="h-6 w-6 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-500 flex items-center justify-center disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={actualIndex >= items.length - 1}
                              onClick={() => onReorderItems(actualIndex, actualIndex + 1)}
                              aria-label={`Move lecture ${actualIndex + 1} down`}
                              className="h-6 w-6 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-500 flex items-center justify-center disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.id)}
                          aria-label={`Remove lecture ${actualIndex + 1}`}
                          className="h-6 w-6 rounded hover:bg-red-500/15 text-red-500 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Footer Export / Import */}
      <div className="p-3 border-t border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onExportPlaylists}
          disabled={playlists.length === 0}
          className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white/60 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export Playlists</span>
        </button>

        <input
          ref={importRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onImportPlaylistsFile(file);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => importRef.current?.click()}
          className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white/60 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>Import</span>
        </button>
      </div>
    </aside>
  );
};
