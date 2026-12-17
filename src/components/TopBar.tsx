import React from 'react';
import { BookOpen, Moon, Settings, Sun, Youtube } from 'lucide-react';
import type { ThemeMode } from '../types/study';

interface TopBarProps {
  urlInput: string;
  onUrlInputChange: (value: string) => void;
  onLoadVideo: () => void;
  urlError: string | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  urlInput,
  onUrlInputChange,
  onLoadVideo,
  urlError,
  theme,
  onToggleTheme,
  onOpenSettings,
}) => {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onLoadVideo();
  };

  return (
    <header className="glass-panel md:sticky md:top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 px-4 lg:px-6 py-3">
      <div className="max-w-[1680px] mx-auto flex flex-wrap md:flex-nowrap items-center justify-between gap-3 md:gap-8">
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center gap-2.5 shrink-0">
          <span
            aria-hidden="true"
            className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-violet-600 flex items-center justify-center text-white shadow-sm shadow-blue-600/25"
          >
            <BookOpen className="w-4 h-4" />
          </span>
          <span className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
            STUDY PLAYER PRO
          </span>
        </div>

        {/* Zone 2: YouTube URL Input + Load Video */}
        <form
          onSubmit={handleSubmit}
          className="order-3 md:order-2 w-full md:w-auto md:flex-1 md:max-w-2xl flex items-center gap-2"
          noValidate
        >
          <div className="relative flex-1">
            <Youtube
              aria-hidden="true"
              className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <label htmlFor="youtube-url-input" className="sr-only">
              YouTube Video or Playlist URL
            </label>
            <input
              id="youtube-url-input"
              type="text"
              value={urlInput}
              onChange={(e) => onUrlInputChange(e.target.value)}
              placeholder="Paste YouTube video or playlist URL (e.g. youtube.com/playlist?list=...)"
              aria-invalid={Boolean(urlError)}
              className={`w-full h-10 pl-10 pr-3 rounded-xl text-sm bg-white/90 dark:bg-slate-900/90 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                urlError
                  ? 'border-red-500 dark:border-red-500'
                  : 'border-slate-200 dark:border-slate-700/80'
              }`}
            />
          </div>
          <button
            type="submit"
            className="h-10 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-sm font-semibold shadow-sm shadow-blue-600/20 transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            Load Video
          </button>
        </form>

        {/* Zone 3: Theme Toggle & Settings */}
        <div className="order-2 md:order-3 flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
            title={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
            className="h-10 w-10 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white/70 dark:bg-slate-900/70 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open Settings"
            className="h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white/70 dark:bg-slate-900/70 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <Settings className="w-4 h-4" />
            <span className="hidden sm:inline">Settings</span>
          </button>
        </div>
      </div>

      {urlError && (
        <div
          role="alert"
          className="max-w-[1680px] mx-auto mt-2 text-xs font-medium text-red-600 dark:text-red-400"
        >
          {urlError}
        </div>
      )}
    </header>
  );
};
