import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ClipboardPaste,
  MonitorUp,
  Upload,
  X,
} from 'lucide-react';
import type { AppSettings } from '../types/study';

/* -------------------------------------------------------------------------- */
/* 1. Capture Setup & Screenshot Modal                                        */
/* -------------------------------------------------------------------------- */

interface CaptureSetupModalProps {
  open: boolean;
  intent: 'screenshot' | 'setup';
  errorNotice: string | null;
  isDisplaySupported: boolean;
  onClose: () => void;
  onStartTabCapture: (withAudioBoost: boolean) => Promise<void>;
  onUploadImageFile: (file: File) => void;
  onPasteFromClipboard: () => void;
}

export const CaptureSetupModal: React.FC<CaptureSetupModalProps> = ({
  open,
  intent,
  errorNotice,
  isDisplaySupported,
  onClose,
  onStartTabCapture,
  onUploadImageFile,
  onPasteFromClipboard,
}) => {
  const [withAudio, setWithAudio] = useState(true);
  const [starting, setStarting] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="capture-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="glass-panel rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-slate-200/80 dark:border-slate-800/80">
          <h3
            id="capture-modal-title"
            className="font-display text-base font-bold text-slate-900 dark:text-white"
          >
            {intent === 'screenshot'
              ? 'Take YouTube Video Screenshot'
              : 'Screen Capture & Tab Audio Boost'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close capture dialog"
            className="h-8 w-8 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800 text-slate-500 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-sm text-slate-700 dark:text-slate-300">
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Browsers restrict websites from reading pixels or amplifying audio directly inside a cross-origin YouTube iframe. Granting one-time <strong className="text-slate-900 dark:text-slate-200">Current Tab</strong> permission unlocks instant PNG screenshot downloads, Picture-in-Picture, and true up to 200% Web Audio amplification.
          </p>

          {errorNotice && (
            <div
              role="alert"
              className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300"
            >
              {errorNotice}
            </div>
          )}

          {isDisplaySupported && (
            <div className="rounded-xl border border-blue-500/30 bg-blue-500/5 p-3.5 space-y-3">
              <label className="flex items-start gap-2.5 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={withAudio}
                  onChange={(e) => setWithAudio(e.target.checked)}
                  className="mt-0.5 rounded border-slate-400 text-blue-600"
                />
                <span>
                  <strong className="text-slate-900 dark:text-slate-100">
                    Share Tab Audio (enables 101–200% Volume Boost)
                  </strong>
                  <span className="block text-slate-500 dark:text-slate-400 mt-0.5">
                    When selecting the current tab in the browser dialog, check &ldquo;Also share tab audio&rdquo;.
                  </span>
                </span>
              </label>

              <button
                type="button"
                disabled={starting}
                onClick={async () => {
                  setStarting(true);
                  try {
                    await onStartTabCapture(withAudio);
                  } finally {
                    setStarting(false);
                  }
                }}
                className="w-full h-10 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <MonitorUp className="w-4 h-4" />
                <span>
                  {starting ? 'Waiting for browser permission...' : 'Share Current Tab for Screenshots & Boost'}
                </span>
              </button>
            </div>
          )}

          <div className="pt-1 border-t border-slate-200/80 dark:border-slate-800/80 space-y-2.5">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Or Convert a Clipboard / File Image to PNG
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onPasteFromClipboard}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium flex items-center justify-center gap-2 cursor-pointer"
              >
                <ClipboardPaste className="w-4 h-4 text-blue-500" />
                <span>Paste Image (Ctrl+V)</span>
              </button>

              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadImageFile(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium flex items-center justify-center gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4 text-violet-500" />
                <span>Upload Image File</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. Settings & Keyboard Shortcuts Modal                                     */
/* -------------------------------------------------------------------------- */

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  onUpdateSettings,
  onClose,
}) => {
  if (!open) return null;

  const shortcuts = [
    ['Space / K', 'Play or Pause video'],
    ['J / Left Arrow', `Rewind ${settings.seekStepSeconds}s`],
    ['L / Right Arrow', `Forward ${settings.seekStepSeconds}s`],
    ['Shift + N / Shift + P', 'Next / Previous video in playlist'],
    ['[ / ]', 'Decrease / Increase speed'],
    ['Up / Down Arrow', 'Volume +10 / -10 (up to 200)'],
    ['Alt + N', 'Open / Close Notes & Formulas Drawer'],
    ['Alt + S', 'Take PNG Screenshot'],
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="glass-panel rounded-2xl w-full max-w-lg max-h-[88vh] overflow-y-auto thin-scroll shadow-2xl">
        <div className="flex items-center justify-between p-4 border-b border-slate-200/80 dark:border-slate-800/80">
          <h3
            id="settings-modal-title"
            className="font-display text-base font-bold text-slate-900 dark:text-white"
          >
            Study Player Settings & Shortcuts
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="h-8 w-8 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800 text-slate-500 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div className="space-y-3">
            <div>
              <label
                htmlFor="settings-seek-step"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Forward / Backward Jump Interval
              </label>
              <select
                id="settings-seek-step"
                value={settings.seekStepSeconds}
                onChange={(e) => onUpdateSettings({ seekStepSeconds: Number(e.target.value) })}
                className="w-full h-9 px-3 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              >
                <option value={5}>5 seconds</option>
                <option value={10}>10 seconds</option>
                <option value={15}>15 seconds</option>
                <option value={30}>30 seconds</option>
              </select>
            </div>

            <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.autoAdvancePlaylist}
                onChange={(e) => onUpdateSettings({ autoAdvancePlaylist: e.target.checked })}
                className="rounded border-slate-400 text-blue-600"
              />
              <span>Auto-play next lecture in playlist when a video finishes</span>
            </label>
          </div>

          <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800/80">
            <h4 className="font-display text-xs font-bold text-slate-900 dark:text-white mb-2.5">
              Keyboard Shortcuts
            </h4>
            <div className="divide-y divide-slate-200/60 dark:divide-slate-800/60 text-xs">
              {shortcuts.map(([keyCombo, desc]) => (
                <div key={keyCombo} className="py-1.5 flex items-center justify-between gap-4">
                  <span className="text-slate-600 dark:text-slate-400">{desc}</span>
                  <kbd className="font-mono-tabular px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shrink-0">
                    {keyCombo}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. Confirm Delete Playlist Modal                                           */
/* -------------------------------------------------------------------------- */

interface ConfirmDeletePlaylistModalProps {
  playlistName: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ConfirmDeletePlaylistModal: React.FC<ConfirmDeletePlaylistModalProps> = ({
  playlistName,
  onCancel,
  onConfirm,
}) => {
  if (!playlistName) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-del-pl-title"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="glass-panel rounded-2xl w-full max-w-md p-5 space-y-4 shadow-2xl">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-xl bg-red-500/15 text-red-500 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </span>
          <div>
            <h3
              id="confirm-del-pl-title"
              className="font-display text-base font-bold text-slate-900 dark:text-white"
            >
              Delete &ldquo;{playlistName}&rdquo;?
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
              This will remove this saved playlist and its watched progress from IndexedDB.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="h-9 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="h-9 px-4 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold cursor-pointer"
          >
            Delete Playlist
          </button>
        </div>
      </div>
    </div>
  );
};
