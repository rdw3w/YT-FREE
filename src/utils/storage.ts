import type {
  AppSettings,
  LectureNoteEntry,
  PracticeQuestion,
  SavedPlaylist,
  VideoSessionState,
} from '../types/study';

const DB_NAME = 'StudyPlayerProDB';
const DB_VERSION = 4;
const STORE_PLAYLISTS = 'playlists';
const STORE_NOTES = 'notes';
const STORE_QUESTIONS = 'questions';
const STORE_META = 'meta';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  theme: 'dark',
  seekStepSeconds: 10,
  autoAdvancePlaylist: true,
};

export const DEFAULT_VIDEO_SESSION: VideoSessionState = {
  urlInput: '',
  videoId: '',
  playlistId: '',
  videoTitle: '',
  lastTimestamp: 0,
};

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PLAYLISTS)) {
        db.createObjectStore(STORE_PLAYLISTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_NOTES)) {
        db.createObjectStore(STORE_NOTES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_QUESTIONS)) {
        db.createObjectStore(STORE_QUESTIONS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    req.onblocked = () => {
      dbPromise = null;
      reject(new Error('IndexedDB upgrade was blocked by another tab.'));
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error('Failed to open IndexedDB'));
    };
  });

  return dbPromise;
}

export async function loadAllPlaylists(): Promise<SavedPlaylist[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PLAYLISTS, 'readonly');
    const store = tx.objectStore(STORE_PLAYLISTS);
    const req = store.getAll();
    req.onsuccess = () => {
      const items = (req.result as SavedPlaylist[]) || [];
      items.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      resolve(items);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to load playlists'));
  });
}

export async function replaceAllPlaylists(playlists: SavedPlaylist[]): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PLAYLISTS, 'readwrite');
    const store = tx.objectStore(STORE_PLAYLISTS);
    const clearReq = store.clear();
    clearReq.onerror = () => reject(clearReq.error);
    clearReq.onsuccess = () => {
      for (const pl of playlists) {
        store.put(pl);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to persist playlists'));
  });
}

async function getMetaValue<T>(key: string, fallback: T): Promise<T> {
  const db = await openDatabase();
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_META, 'readonly');
    const store = tx.objectStore(STORE_META);
    const req = store.get(key);
    req.onsuccess = () => {
      const record = req.result as { key: string; value: T } | undefined;
      resolve(record ? record.value : fallback);
    };
    req.onerror = () => resolve(fallback);
  });
}

async function setMetaValue<T>(key: string, value: T): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    const store = tx.objectStore(STORE_META);
    store.put({ key, value });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save metadata'));
  });
}

export async function loadAppSettings(): Promise<AppSettings> {
  const saved = await getMetaValue<Partial<AppSettings>>('app_settings', {});
  return { ...DEFAULT_APP_SETTINGS, ...saved };
}

export async function saveAppSettings(settings: AppSettings): Promise<void> {
  await setMetaValue('app_settings', settings);
}

export async function loadVideoSession(): Promise<VideoSessionState> {
  const saved = await getMetaValue<Partial<VideoSessionState>>('video_session', {});
  return { ...DEFAULT_VIDEO_SESSION, ...saved };
}

export async function saveVideoSession(session: VideoSessionState): Promise<void> {
  await setMetaValue('video_session', session);
}

export async function loadActivePlaylistId(): Promise<string | null> {
  return getMetaValue<string | null>('active_playlist_id', null);
}

export async function saveActivePlaylistId(id: string | null): Promise<void> {
  await setMetaValue('active_playlist_id', id);
}

export async function loadScreenshotCounter(): Promise<number> {
  return getMetaValue<number>('screenshot_counter', 0);
}

export async function saveScreenshotCounter(count: number): Promise<void> {
  await setMetaValue('screenshot_counter', count);
}

export async function loadAllStudyNotes(): Promise<LectureNoteEntry[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NOTES, 'readonly');
    const store = tx.objectStore(STORE_NOTES);
    const req = store.getAll();
    req.onsuccess = () => {
      const items = (req.result as LectureNoteEntry[]) || [];
      items.sort((a, b) => a.timestampSeconds - b.timestampSeconds);
      resolve(items);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to load study notes'));
  });
}

export async function upsertStudyNote(note: LectureNoteEntry): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NOTES, 'readwrite');
    tx.objectStore(STORE_NOTES).put(note);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save study note'));
  });
}

export async function deleteStudyNoteById(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NOTES, 'readwrite');
    tx.objectStore(STORE_NOTES).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete study note'));
  });
}

export async function upsertStudyNotesBatch(notes: LectureNoteEntry[]): Promise<void> {
  if (notes.length === 0) return;
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NOTES, 'readwrite');
    const store = tx.objectStore(STORE_NOTES);
    for (const note of notes) {
      store.put(note);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save study notes'));
  });
}

export async function loadAllPracticeQuestions(): Promise<PracticeQuestion[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_QUESTIONS, 'readonly');
    const req = tx.objectStore(STORE_QUESTIONS).getAll();
    req.onsuccess = () => {
      const items = (req.result as PracticeQuestion[]) || [];
      items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      resolve(items);
    };
    req.onerror = () =>
      reject(req.error ?? new Error('Failed to load practice questions'));
  });
}

export async function upsertPracticeQuestions(
  questions: PracticeQuestion[]
): Promise<void> {
  if (questions.length === 0) return;
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_QUESTIONS, 'readwrite');
    const store = tx.objectStore(STORE_QUESTIONS);
    for (const q of questions) {
      store.put(q);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error('Failed to save practice questions'));
  });
}

export async function deletePracticeQuestionById(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_QUESTIONS, 'readwrite');
    tx.objectStore(STORE_QUESTIONS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error('Failed to delete practice question'));
  });
}


