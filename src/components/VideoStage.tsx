import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ExternalLink,
  FastForward,
  ListVideo,
  Maximize,
  Minimize,
  MonitorUp,
  NotebookPen,
  Pause,
  PictureInPicture2,
  Play,
  Repeat,
  Rewind,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  computeEffectiveAudioState,
  formatTimestamp,
  resolvePlaybackSpeed,
} from '../utils/youtube';

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  setPlaybackRate: (rate: number) => void;
  getPlaybackRate: () => number;
  getAvailablePlaybackRates: () => number[];
  setVolume: (volume: number) => void;
  getVolume: () => number;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  loadVideoById: (options: { videoId: string; startSeconds?: number }) => void;
  loadPlaylist: (options: {
    list: string;
    listType?: 'playlist';
    index?: number;
    startSeconds?: number;
  }) => void;
  nextVideo: () => void;
  previousVideo: () => void;
  playVideoAt: (index: number) => void;
  setLoop: (loopPlaylists: boolean) => void;
  setShuffle: (shufflePlaylist: boolean) => void;
  getPlaylist: () => string[] | null;
  getPlaylistIndex: () => number;
  getVideoData: () => { title?: string; video_id?: string };
  destroy: () => void;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        elementId: string | HTMLElement,
        options: {
          videoId?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (e: { target: YTPlayerInstance }) => void;
            onStateChange?: (e: { data: number; target: YTPlayerInstance }) => void;
            onPlaybackRateChange?: (e: { data: number }) => void;
            onError?: (e: { data: number }) => void;
          };
        }
      ) => YTPlayerInstance;
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

export interface PlayerControlHandle {
  getCurrentTime: () => number;
  pause: () => void;
  play: () => void;
  togglePlay: () => void;
  seekBy: (deltaSeconds: number) => void;
  seekTo: (seconds: number) => void;
  stepSpeed: (direction: 1 | -1) => void;
  adjustVolume: (delta: number) => void;
  muteIframeForBoost: (shouldMute: boolean) => void;
  playPlaylistIndex: (index: number) => void;
  nextTrack: () => void;
  prevTrack: () => void;
}

interface VideoStageProps {
  videoId: string;
  playlistId: string;
  playlistIndex: number;
  startSeconds: number;
  videoTitle: string;
  hasPlaylistItems: boolean;
  activeTrackNumber: number;
  totalTrackCount: number;
  loopPlaylist: boolean;
  shufflePlaylist: boolean;
  onToggleLoop: () => void;
  onToggleShuffle: () => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
  onVideoEnded: () => void;
  onVideoTitleResolved: (title: string, currentVideoId?: string) => void;
  onYouTubePlaylistSynced: (videoIds: string[], currentIndex: number) => void;
  seekStepSeconds: number;
  isTabCaptureActive: boolean;
  isTabAudioBoostActive: boolean;
  onRequestCaptureSetup: () => void;
  onTakeScreenshotClick: () => void;
  onRequestPiP: () => void;
  onVolumeGainChange: (gainMultiplier: number) => void;
  playerContainerRef: React.RefObject<HTMLDivElement | null>;
  controlHandleRef: React.MutableRefObject<PlayerControlHandle | null>;
  onFocusUrlInput: () => void;
  isCapturing: boolean;
  notesCount: number;
  isNotesDrawerOpen: boolean;
  onToggleNotesDrawer: () => void;
}

const SPEED_OPTIONS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];

let ytApiPromise: Promise<void> | null = null;
function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve();
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<void>((resolve) => {
    const existingPrev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (existingPrev) existingPrev();
      resolve();
    };
    const existingScript = document.querySelector(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      document.head.appendChild(script);
    }
  });
  return ytApiPromise;
}

export const VideoStage: React.FC<VideoStageProps> = ({
  videoId,
  playlistId,
  playlistIndex,
  startSeconds,
  videoTitle,
  hasPlaylistItems,
  activeTrackNumber,
  totalTrackCount,
  loopPlaylist,
  shufflePlaylist,
  onToggleLoop,
  onToggleShuffle,
  onPrevTrack,
  onNextTrack,
  onVideoEnded,
  onVideoTitleResolved,
  onYouTubePlaylistSynced,
  seekStepSeconds,
  isTabCaptureActive,
  isTabAudioBoostActive,
  onRequestCaptureSetup,
  onTakeScreenshotClick,
  onRequestPiP,
  onVolumeGainChange,
  playerContainerRef,
  controlHandleRef,
  onFocusUrlInput,
  isCapturing,
  notesCount,
  isNotesDrawerOpen,
  onToggleNotesDrawer,
}) => {
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const ytHostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const loadedModeRef = useRef<'none' | 'video' | 'playlist'>('none');
  const loadedSourceKeyRef = useRef<string>('');

  const [isPlayerReady, setIsPlayerReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [requestedSpeed, setRequestedSpeed] = useState(1);
  const [appliedSpeed, setAppliedSpeed] = useState(1);
  const [availableRates, setAvailableRates] = useState<number[]>([
    0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2,
  ]);
  const [requestedVolume, setRequestedVolume] = useState(100);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [playerError, setPlayerError] = useState<string | null>(null);

  const audioState = computeEffectiveAudioState(requestedVolume, isTabAudioBoostActive);
  const hasMedia = Boolean(videoId || playlistId);

  const latestRef = useRef({
    onVideoEnded,
    onVideoTitleResolved,
    onYouTubePlaylistSynced,
    youtubeVolume: audioState.youtubePlayerVolume,
    isMuted,
    isTabAudioBoostActive,
    loopPlaylist,
    shufflePlaylist,
  });
  latestRef.current = {
    onVideoEnded,
    onVideoTitleResolved,
    onYouTubePlaylistSynced,
    youtubeVolume: audioState.youtubePlayerVolume,
    isMuted,
    isTabAudioBoostActive,
    loopPlaylist,
    shufflePlaylist,
  };

  // Sync audio gain / YouTube player volume without ever re-initializing the player
  useEffect(() => {
    const p = playerRef.current;
    onVolumeGainChange(isMuted ? 0 : audioState.gainMultiplier);

    if (p && isPlayerReady) {
      try {
        if (isTabAudioBoostActive) {
          p.mute();
          p.setVolume(100);
        } else if (isMuted) {
          p.mute();
        } else {
          p.unMute();
          p.setVolume(audioState.youtubePlayerVolume);
        }
      } catch {
        // Ignore transient YouTube API state
      }
    }
  }, [
    audioState.gainMultiplier,
    audioState.youtubePlayerVolume,
    isMuted,
    isPlayerReady,
    isTabAudioBoostActive,
    onVolumeGainChange,
  ]);

  // Sync Loop / Shuffle state with native YouTube Playlist API
  useEffect(() => {
    const p = playerRef.current;
    if (!p || !isPlayerReady || !playlistId) return;
    try {
      p.setLoop(loopPlaylist);
      p.setShuffle(shufflePlaylist);
    } catch {
      // Ignore if playlist not active yet
    }
  }, [loopPlaylist, shufflePlaylist, isPlayerReady, playlistId]);

  const destroyPlayerSafely = () => {
    if (playerRef.current) {
      try {
        playerRef.current.destroy();
      } catch {
        // Ignore destroy errors
      }
      playerRef.current = null;
    }
    if (ytHostRef.current) {
      ytHostRef.current.innerHTML = '';
    }
    loadedModeRef.current = 'none';
    loadedSourceKeyRef.current = '';
    setIsPlayerReady(false);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
  };

  // Cleanup player on unmount
  useEffect(() => {
    return () => {
      destroyPlayerSafely();
    };
  }, []);

  // Initialize / update YouTube player safely using an imperative inner mount div
  useEffect(() => {
    if (!videoId && !playlistId) {
      destroyPlayerSafely();
      setPlayerError(null);
      return;
    }

    let cancelled = false;
    setPlayerError(null);

    const desiredMode: 'video' | 'playlist' = playlistId ? 'playlist' : 'video';
    const sourceKey = playlistId
      ? `pl:${playlistId}:${playlistIndex}`
      : `vid:${videoId}:${startSeconds}`;

    loadYouTubeIframeApi().then(() => {
      if (cancelled || !window.YT || typeof window.YT.Player !== 'function') return;

      const syncPlaylistFromPlayer = (p: YTPlayerInstance) => {
        try {
          const list = p.getPlaylist?.();
          const idx = p.getPlaylistIndex?.() ?? 0;
          if (Array.isArray(list) && list.length > 0) {
            latestRef.current.onYouTubePlaylistSynced(list, idx);
          }
        } catch {
          // Ignore when playlist data is not ready yet
        }
      };

      // If switching between video <-> playlist, or player errored previously, recreate cleanly
      if (
        playerRef.current &&
        loadedModeRef.current === desiredMode &&
        ytHostRef.current?.querySelector('iframe') &&
        typeof playerRef.current.loadVideoById === 'function' &&
        typeof playerRef.current.loadPlaylist === 'function'
      ) {
        if (loadedSourceKeyRef.current !== sourceKey) {
          loadedSourceKeyRef.current = sourceKey;
          let switchedOk = false;
          try {
            if (playlistId) {
              playerRef.current.loadPlaylist({
                list: playlistId,
                listType: 'playlist',
                index: playlistIndex,
                startSeconds: Math.floor(startSeconds),
              });
              switchedOk = true;
            } else if (videoId) {
              playerRef.current.loadVideoById({
                videoId,
                startSeconds: Math.floor(startSeconds),
              });
              switchedOk = true;
            }
          } catch {
            destroyPlayerSafely();
          }
          if (switchedOk) return;
        } else {
          return;
        }
      }

      destroyPlayerSafely();
      const host = ytHostRef.current;
      if (!host) return;

      const mountDiv = document.createElement('div');
      mountDiv.className = 'w-full h-full';
      host.appendChild(mountDiv);

      loadedModeRef.current = desiredMode;
      loadedSourceKeyRef.current = sourceKey;

      const playerVars: Record<string, string | number> = {
        controls: 1,
        rel: 0,
        modestbranding: 1,
        enablejsapi: 1,
        playsinline: 1,
        start: Math.floor(startSeconds),
        origin: window.location.origin,
      };
      if (playlistId) {
        playerVars.listType = 'playlist';
        playerVars.list = playlistId;
        playerVars.index = playlistIndex;
      }

      type YTPlayerOptions = NonNullable<
        ConstructorParameters<NonNullable<Window['YT']>['Player']>[1]
      >;

      const playerOptions: YTPlayerOptions = {
        playerVars,
        events: {
          onReady: (event) => {
            if (cancelled) return;
            const p = event.target;
            setPlayerError(null);
            setIsPlayerReady(true);
            setDuration(p.getDuration() || 0);
            const rates = p.getAvailablePlaybackRates?.();
            if (rates && rates.length > 0) {
              setAvailableRates(rates);
            }
            const data = p.getVideoData?.();
            if (data?.title) {
              latestRef.current.onVideoTitleResolved(data.title, data.video_id);
            }
            if (latestRef.current.isTabAudioBoostActive || latestRef.current.isMuted) {
              p.mute();
            } else {
              p.unMute();
              p.setVolume(latestRef.current.youtubeVolume);
            }
            if (playlistId) {
              syncPlaylistFromPlayer(p);
              p.setLoop(latestRef.current.loopPlaylist);
              p.setShuffle(latestRef.current.shufflePlaylist);
            }
          },
          onStateChange: (event) => {
            if (cancelled) return;
            const p = event.target;
            setIsPlaying(event.data === 1);
            setDuration(p.getDuration() || 0);
            const data = p.getVideoData?.();
            if (data?.title) {
              latestRef.current.onVideoTitleResolved(data.title, data.video_id);
            }
            if (playlistId) {
              syncPlaylistFromPlayer(p);
            } else if (event.data === 0) {
              latestRef.current.onVideoEnded();
            }
          },
          onPlaybackRateChange: (event) => {
            if (cancelled) return;
            setAppliedSpeed(event.data);
          },
          onError: (event) => {
            if (cancelled) return;
            const code = event.data;
            if (code === 101 || code === 150) {
              setPlayerError(
                'This video owner disabled playback inside embedded players. Try another video or open it directly on YouTube.'
              );
            } else if (code === 100) {
              setPlayerError('This YouTube video or playlist was not found or is private.');
            } else {
              setPlayerError('Unable to play this YouTube link here. Check the URL or open on YouTube.');
            }
          },
        },
      };

      if (!playlistId && videoId) {
        playerOptions.videoId = videoId;
      }

      playerRef.current = new window.YT.Player(mountDiv, playerOptions);
    });

    return () => {
      cancelled = true;
    };
  }, [videoId, playlistId, playlistIndex, startSeconds]);

  // Poll playback time & active playlist track smoothly
  useEffect(() => {
    if (!hasMedia || !isPlayerReady) return;
    const id = window.setInterval(() => {
      const p = playerRef.current;
      if (!p) return;
      try {
        const cur = p.getCurrentTime();
        const dur = p.getDuration();
        if (Number.isFinite(cur)) setCurrentTime(cur);
        if (Number.isFinite(dur) && dur > 0) setDuration(dur);
        const data = p.getVideoData?.();
        if (data?.title && data.title !== videoTitle) {
          latestRef.current.onVideoTitleResolved(data.title, data.video_id);
        }
        if (playlistId) {
          const list = p.getPlaylist?.();
          const idx = p.getPlaylistIndex?.() ?? 0;
          if (Array.isArray(list) && list.length > 0) {
            latestRef.current.onYouTubePlaylistSynced(list, idx);
          }
        }
      } catch {
        // Ignore transient API polling errors
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [hasMedia, isPlayerReady, videoTitle, playlistId]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleTogglePlay = () => {
    const p = playerRef.current;
    if (!p || !isPlayerReady) return;
    if (isPlaying) p.pauseVideo();
    else p.playVideo();
  };

  const handleSeekBy = (delta: number) => {
    const p = playerRef.current;
    if (!p || !isPlayerReady) return;
    const cur = p.getCurrentTime() || 0;
    const dur = p.getDuration() || 0;
    const next = Math.max(0, dur > 0 ? Math.min(dur, cur + delta) : cur + delta);
    p.seekTo(next, true);
    setCurrentTime(next);
  };

  const handleSelectSpeed = (targetRate: number) => {
    setRequestedSpeed(targetRate);
    const resolved = resolvePlaybackSpeed(targetRate, availableRates);
    setAppliedSpeed(resolved.applied);
    const p = playerRef.current;
    if (p && isPlayerReady) {
      p.setPlaybackRate(resolved.applied);
    }
  };

  const handleAdjustVolume = (delta: number) => {
    setIsMuted(false);
    setRequestedVolume((prev) => Math.max(0, Math.min(200, prev + delta)));
  };

  useEffect(() => {
    controlHandleRef.current = {
      getCurrentTime: () => {
        try {
          return playerRef.current?.getCurrentTime() ?? currentTime;
        } catch {
          return currentTime;
        }
      },
      pause: () => playerRef.current?.pauseVideo(),
      play: () => playerRef.current?.playVideo(),
      togglePlay: handleTogglePlay,
      seekBy: handleSeekBy,
      seekTo: (seconds: number) => {
        const p = playerRef.current;
        const target = Math.max(0, Math.floor(seconds));
        setCurrentTime(target);
        if (p && isPlayerReady) {
          p.seekTo(target, true);
          p.playVideo();
        }
      },
      stepSpeed: (dir: 1 | -1) => {
        const idx = SPEED_OPTIONS.findIndex((s) => s >= requestedSpeed);
        const curIdx = idx === -1 ? 3 : idx;
        const nextIdx = Math.max(0, Math.min(SPEED_OPTIONS.length - 1, curIdx + dir));
        handleSelectSpeed(SPEED_OPTIONS[nextIdx]);
      },
      adjustVolume: handleAdjustVolume,
      muteIframeForBoost: (shouldMute: boolean) => {
        if (!playerRef.current) return;
        if (shouldMute) playerRef.current.mute();
        else if (!isMuted) playerRef.current.unMute();
      },
      playPlaylistIndex: (idx: number) => {
        if (playerRef.current && playlistId) {
          playerRef.current.playVideoAt(idx);
        }
      },
      nextTrack: () => {
        if (playerRef.current && playlistId) {
          playerRef.current.nextVideo();
        } else {
          onNextTrack();
        }
      },
      prevTrack: () => {
        if (playerRef.current && playlistId) {
          playerRef.current.previousVideo();
        } else {
          onPrevTrack();
        }
      },
    };
  });

  const handleToggleFullscreen = async () => {
    const el = stageWrapperRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  };

  const speedResolution = resolvePlaybackSpeed(requestedSpeed, availableRates);
  const directYouTubeUrl = playlistId
    ? `https://www.youtube.com/playlist?list=${playlistId}`
    : videoId
      ? `https://www.youtube.com/watch?v=${videoId}`
      : 'https://www.youtube.com';

  return (
    <section
      ref={stageWrapperRef}
      aria-label="YouTube Study & Playlist Player"
      className="glass-panel rounded-2xl overflow-hidden shadow-xl shadow-slate-950/10 dark:shadow-black/40 flex flex-col"
    >
      {/* Video Frame Container */}
      <div className="relative w-full aspect-video bg-slate-950 overflow-hidden">
        <div ref={playerContainerRef} className="w-full h-full relative">
          {/* Imperative host div that React never reconciles children inside */}
          <div
            ref={ytHostRef}
            className={`w-full h-full ${hasMedia ? 'block' : 'hidden'}`}
          />

          {!hasMedia && (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-slate-950 via-[#0d1326] to-slate-950">
              <div className="w-14 h-14 rounded-2xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-400 mb-4">
                <ListVideo className="w-7 h-7" />
              </div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-white tracking-tight text-balance max-w-md">
                Play Any YouTube Video or Full Lecture Playlist
              </h1>
              <p className="mt-2 text-sm text-slate-400 max-w-md leading-relaxed">
                Paste a <span className="font-mono-tabular text-slate-300">youtube.com/playlist?list=...</span> link or any YouTube video URL above, or build a custom study queue on the right.
              </p>
              <button
                type="button"
                onClick={onFocusUrlInput}
                className="mt-5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
              >
                Paste Playlist or Video URL
              </button>
            </div>
          )}

          {playerError && (
            <div
              role="alert"
              className="absolute inset-0 bg-slate-950/92 flex flex-col items-center justify-center p-6 text-center z-10 gap-3"
            >
              <p className="text-sm font-medium text-red-400 max-w-md">{playerError}</p>
              <a
                href={directYouTubeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <span>Open on YouTube</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}
        </div>

        {/* Floating Instant Screenshot Button (sm+ corner overlay) */}
        <div className="hidden sm:flex absolute top-3 right-3 z-20 items-center justify-end">
          <button
            type="button"
            onClick={onTakeScreenshotClick}
            disabled={isCapturing}
            data-testid="floating-take-screenshot"
            className="h-9 px-3.5 rounded-xl bg-slate-950/85 hover:bg-slate-900 backdrop-blur-md border border-white/20 text-white text-xs font-semibold flex items-center gap-2 shadow-lg transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            <Camera className="w-4 h-4 text-sky-400" />
            <span>TAKE SCREENSHOT</span>
          </button>
        </div>
      </div>

      {/* Mobile Screenshot Action Strip (< sm) */}
      <div className="flex sm:hidden items-center justify-between gap-2 px-3 py-2 bg-slate-950/90 border-t border-slate-800/80">
        <span className="text-xs text-slate-300 font-medium truncate">
          {totalTrackCount > 0
            ? `Lecture ${activeTrackNumber} of ${totalTrackCount}`
            : 'Study Player Controls'}
        </span>
        <button
          type="button"
          onClick={onTakeScreenshotClick}
          disabled={isCapturing}
          className="h-8 px-3 rounded-lg bg-slate-900 border border-white/15 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
        >
          <Camera className="w-3.5 h-3.5 text-sky-400" />
          <span>SCREENSHOT</span>
        </button>
      </div>

      {/* Video Info + Progress Scrubber + Playback & Playlist Controls */}
      <div className="p-4 space-y-3 border-t border-slate-200/80 dark:border-slate-800/80">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {videoTitle ||
                (playlistId
                  ? `YouTube Playlist (${playlistId})`
                  : videoId
                    ? `YouTube Video (${videoId})`
                    : 'No video or playlist loaded')}
            </p>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {totalTrackCount > 0 ? (
                <span className="font-mono-tabular text-blue-600 dark:text-blue-400 font-medium">
                  Track {activeTrackNumber} / {totalTrackCount}
                </span>
              ) : (
                <span>Ready for single video or playlist</span>
              )}
              {isTabAudioBoostActive && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-violet-600 dark:text-violet-400 font-medium">
                    Tab Audio Gain Active
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="font-mono-tabular text-xs font-medium text-slate-600 dark:text-slate-300 shrink-0">
            {formatTimestamp(currentTime)} / {formatTimestamp(duration)}
          </div>
        </div>

        {/* Timeline Scrubber */}
        <div className="flex items-center gap-3">
          <label htmlFor="video-progress-slider" className="sr-only">
            Seek video position
          </label>
          <input
            id="video-progress-slider"
            type="range"
            min={0}
            max={Math.max(1, duration)}
            step={1}
            value={Math.min(currentTime, Math.max(1, duration))}
            disabled={!isPlayerReady || duration <= 0}
            onChange={(e) => {
              const target = Number(e.target.value);
              setCurrentTime(target);
              playerRef.current?.seekTo(target, true);
            }}
            style={{
              background: `linear-gradient(to right, #3b82f6 ${
                duration > 0 ? (currentTime / duration) * 100 : 0
              }%, rgba(148,163,184,0.28) 0%)`,
            }}
            className="study-range w-full h-2 rounded-full disabled:opacity-40"
          />
        </div>

        {/* Control Deck */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          {/* Transport + Playlist Prev/Next Controls */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (playlistId && playerRef.current) {
                  playerRef.current.previousVideo();
                } else {
                  onPrevTrack();
                }
              }}
              disabled={!hasPlaylistItems}
              aria-label="Previous video in playlist"
              title="Previous video (Shift + P)"
              className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white/60 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center disabled:opacity-35 cursor-pointer"
            >
              <SkipBack className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => handleSeekBy(-seekStepSeconds)}
              disabled={!isPlayerReady}
              aria-label={`Rewind ${seekStepSeconds} seconds`}
              title={`Rewind ${seekStepSeconds}s (J / Left Arrow)`}
              className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white/60 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium flex items-center gap-1 transition-colors disabled:opacity-40 cursor-pointer"
            >
              <Rewind className="w-3.5 h-3.5" />
              <span className="font-mono-tabular">-{seekStepSeconds}s</span>
            </button>

            <button
              type="button"
              onClick={handleTogglePlay}
              disabled={!isPlayerReady}
              aria-label={isPlaying ? 'Pause video' : 'Play video'}
              title="Play / Pause (K or Space)"
              className="h-9 px-3.5 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-40 cursor-pointer"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleSeekBy(seekStepSeconds)}
              disabled={!isPlayerReady}
              aria-label={`Forward ${seekStepSeconds} seconds`}
              title={`Forward ${seekStepSeconds}s (L / Right Arrow)`}
              className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white/60 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium flex items-center gap-1 transition-colors disabled:opacity-40 cursor-pointer"
            >
              <span className="font-mono-tabular">+{seekStepSeconds}s</span>
              <FastForward className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (playlistId && playerRef.current) {
                  playerRef.current.nextVideo();
                } else {
                  onNextTrack();
                }
              }}
              disabled={!hasPlaylistItems}
              aria-label="Next video in playlist"
              title="Next video (Shift + N)"
              className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white/60 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center disabled:opacity-35 cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onToggleShuffle}
              aria-pressed={shufflePlaylist}
              aria-label="Toggle Shuffle Playlist"
              title="Shuffle Playlist"
              className={`h-9 w-9 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                shufflePlaylist
                  ? 'border-violet-500/60 bg-violet-600/20 text-violet-600 dark:text-violet-300'
                  : 'border-slate-200 dark:border-slate-700/80 bg-white/60 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Shuffle className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={onToggleLoop}
              aria-pressed={loopPlaylist}
              aria-label="Toggle Loop Playlist"
              title="Loop Playlist"
              className={`h-9 w-9 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                loopPlaylist
                  ? 'border-blue-500/60 bg-blue-600/20 text-blue-600 dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-700/80 bg-white/60 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Speed Control */}
          <div className="flex items-center gap-2">
            <label
              htmlFor="playback-speed-select"
              className="text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              Speed
            </label>
            <select
              id="playback-speed-select"
              value={requestedSpeed}
              onChange={(e) => handleSelectSpeed(Number(e.target.value))}
              className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-xs font-mono-tabular focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {SPEED_OPTIONS.map((rate) => (
                <option key={rate} value={rate}>
                  {rate}x{rate > 2 ? ' (Req)' : ''}
                </option>
              ))}
            </select>
            {speedResolution.isClamped && (
              <span
                className="text-[11px] text-amber-600 dark:text-amber-400 font-medium whitespace-nowrap"
                title="YouTube's embedded player caps playback speed at 2x."
              >
                YT max: {appliedSpeed}x
              </span>
            )}
          </div>

          {/* Volume Control */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsMuted((m) => !m)}
              aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
              title="Mute / Unmute (M)"
              className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white/60 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
            >
              {isMuted || audioState.effectivePercent === 0 ? (
                <VolumeX className="w-4 h-4 text-slate-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-blue-500" />
              )}
            </button>

            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <label htmlFor="volume-boost-slider" className="sr-only">
                  Volume 0 to 200
                </label>
                <input
                  id="volume-boost-slider"
                  type="range"
                  min={0}
                  max={200}
                  step={5}
                  value={isMuted ? 0 : requestedVolume}
                  onChange={(e) => {
                    setIsMuted(false);
                    setRequestedVolume(Number(e.target.value));
                  }}
                  style={{
                    background: `linear-gradient(to right, ${
                      requestedVolume > 100 && isTabAudioBoostActive ? '#7c3aed' : '#3b82f6'
                    } ${(isMuted ? 0 : requestedVolume) / 2}%, rgba(148,163,184,0.28) 0%)`,
                  }}
                  className="study-range w-24 sm:w-28 h-2 rounded-full"
                />
                <span
                  data-testid="volume-numeric-display"
                  className="font-mono-tabular text-xs font-semibold text-slate-800 dark:text-slate-200 w-11 text-right"
                >
                  {isMuted ? 0 : audioState.effectivePercent}%
                </span>
              </div>
              {audioState.isCappedByYouTube && !isMuted && (
                <button
                  type="button"
                  onClick={onRequestCaptureSetup}
                  className="text-left text-[11px] text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                >
                  YT cap 100% · Enable Tab Audio for {requestedVolume}%
                </button>
              )}
            </div>
          </div>

          {/* Notes Drawer, Capture Setup, PiP & Fullscreen */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleNotesDrawer}
              aria-expanded={isNotesDrawerOpen}
              aria-label="Toggle Notes and Formulas Drawer"
              title="Auto Hindi Notes, Formulas & Questions (Alt + N)"
              className={`h-9 px-3 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                isNotesDrawerOpen
                  ? 'border-blue-500/60 bg-blue-600/20 text-blue-700 dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-700/80 bg-white/60 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
              }`}
            >
              <NotebookPen className="w-3.5 h-3.5 text-blue-500 dark:text-blue-400" />
              <span>Auto Notes & Formulas{notesCount > 0 ? ` (${notesCount})` : ''}</span>
            </button>

            <button
              type="button"
              onClick={onRequestCaptureSetup}
              className={`h-9 px-2.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                isTabCaptureActive
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700/80 bg-white/60 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
              }`}
            >
              <MonitorUp className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {isTabCaptureActive ? 'Capture Ready' : 'Capture Setup'}
              </span>
            </button>

            <button
              type="button"
              onClick={onRequestPiP}
              aria-label="Picture in Picture"
              title="Picture-in-Picture (uses active Tab Capture video stream)"
              className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white/60 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <PictureInPicture2 className="w-4 h-4" />
              <span className="hidden sm:inline">PiP</span>
            </button>

            <button
              type="button"
              onClick={handleToggleFullscreen}
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
              title="Fullscreen (F)"
              className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white/60 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
            >
              {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
