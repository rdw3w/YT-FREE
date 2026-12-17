# Study Player Pro — YouTube Study & Playlist Player

A modern dark/light glassmorphism web app for studying YouTube lectures and full YouTube playlists with distraction-free playback, speed controls, up to 200% Web Audio boost, instant PNG screenshots, and saved study queues in IndexedDB.

## Project Folder Structure

```
/
├── index.html                   # Entry HTML & Google Fonts
├── metadata.json                # Application metadata
├── package.json                 # Dependencies
├── tsconfig.json                # TypeScript configuration
├── vite.config.ts               # Vite bundler configuration
└── src/
    ├── main.tsx                 # App root
    ├── index.css                # Tailwind v4 setup, dark/light theme variant, glassmorphism surfaces
    ├── App.tsx                  # Workspace orchestration, YouTube playlist syncing, shortcuts, IndexedDB
    ├── types/
    │   └── study.ts             # TypeScript interfaces for playlists, tracks, and settings
    ├── components/
    │   ├── TopBar.tsx           # Brand header, YouTube video/playlist URL loader, theme toggle, settings
    │   ├── VideoStage.tsx       # YouTube IFrame Player + Playlist API (Prev/Next/Shuffle/Loop), speed, volume, PiP, screenshot
    │   ├── PlaylistSidebar.tsx  # Saved playlists switcher, add-to-queue, watched progress, reorder, export/import
    │   └── Modals.tsx           # Capture setup/screenshot helper, settings/shortcuts, delete playlist confirm
    └── utils/
        ├── youtube.ts           # YouTube video & playlist URL/ID parser, time formatter, speed/volume helpers
        ├── youtube.test.ts      # Unit tests for YouTube parser & helpers
        ├── playlistLogic.ts     # Pure playlist queue operations, progress, next/prev/shuffle, export/import
        ├── playlistLogic.test.ts # Unit tests for playlist logic
        ├── storage.ts           # IndexedDB persistence layer
        └── capture.ts           # Tab/Screen capture (CropTarget + Web Audio 200% boost) & PNG download
```

## How to Run Locally on Windows

1. Install **Node.js 20 LTS** or newer.
2. Open Command Prompt or PowerShell in the project folder:
   ```powershell
   npm install
   npm run dev
   ```
3. Open `http://localhost:3000` in Chrome or Edge.
4. Paste any YouTube playlist link (`https://www.youtube.com/playlist?list=...`) or video link in the top bar and click **Load Video**, or build custom lecture queues in the **Playlist Queue** panel.
