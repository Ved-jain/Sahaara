import type { Language } from '../api/types';

const DB_NAME = 'sahaara_voice_packs_v1';
const STORE_NAME = 'clips';
const fallbackMemory = new Map<string, Blob>();

function entryKey(voiceId: string, language: Language, clipKey: string): string {
  return `${voiceId}:${language}:${clipKey}`;
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise(resolve => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function savePackClip(
  voiceId: string,
  language: Language,
  clipKey: string,
  blob: Blob,
): Promise<void> {
  const key = entryKey(voiceId, language, clipKey);
  fallbackMemory.set(key, blob);
  const db = await openDb();
  if (!db) return;
  try {
    await new Promise<void>(resolve => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(blob, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } finally {
    db.close();
  }
}

export async function loadPackClip(
  voiceId: string,
  language: Language,
  clipKey: string,
): Promise<Blob | null> {
  const key = entryKey(voiceId, language, clipKey);
  const inMem = fallbackMemory.get(key);
  if (inMem) return inMem;
  const db = await openDb();
  if (!db) return null;
  try {
    return await new Promise<Blob | null>(resolve => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => {
        const val = req.result instanceof Blob ? req.result : null;
        if (val) fallbackMemory.set(key, val);
        resolve(val);
      };
      req.onerror = () => resolve(null);
    });
  } finally {
    db.close();
  }
}

export async function listPackClipKeys(voiceId: string, language: Language): Promise<string[]> {
  const prefix = `${voiceId}:${language}:`;
  const keys = new Set<string>();
  for (const key of fallbackMemory.keys()) {
    if (key.startsWith(prefix)) keys.add(key.slice(prefix.length));
  }
  const db = await openDb();
  if (!db) return [...keys];
  try {
    const dbKeys = await new Promise<string[]>(resolve => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAllKeys();
      req.onsuccess = () => {
        const found: string[] = [];
        for (const item of req.result) {
          if (typeof item === 'string' && item.startsWith(prefix)) {
            found.push(item.slice(prefix.length));
          }
        }
        resolve(found);
      };
      req.onerror = () => resolve([]);
    });
    for (const k of dbKeys) keys.add(k);
    return [...keys];
  } finally {
    db.close();
  }
}

export async function clearVoicePackCache(voiceId?: string): Promise<void> {
  if (!voiceId) {
    fallbackMemory.clear();
  } else {
    for (const key of fallbackMemory.keys()) {
      if (key.startsWith(`${voiceId}:`)) fallbackMemory.delete(key);
    }
  }
  const db = await openDb();
  if (!db) return;
  try {
    await new Promise<void>(resolve => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      if (!voiceId) {
        store.clear();
      } else {
        const req = store.getAllKeys();
        req.onsuccess = () => {
          for (const item of req.result) {
            if (typeof item === 'string' && item.startsWith(`${voiceId}:`)) {
              store.delete(item);
            }
          }
        };
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } finally {
    db.close();
  }
}
