import type { DeviceSession, Language, SavedLocationDisplay } from '../api/types';

const SESSION_KEY = 'sahaara.deviceSession.v1';
const LOCATION_DISPLAY_KEY = 'sahaara.locationDisplay.v1';
const LANGUAGE_KEY = 'sahaara.language.v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getSafeStorage(kind: 'session' | 'local'): StorageLike | null {
  try {
    if (typeof window === 'undefined') return null;
    const target = kind === 'session' ? window.sessionStorage : window.localStorage;
    const testKey = '__sahaara_probe__';
    target.setItem(testKey, '1');
    target.removeItem(testKey);
    return target;
  } catch {
    return null;
  }
}

export function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: key => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: key => {
      map.delete(key);
    },
  };
}

export function loadStoredSession(storage = getSafeStorage('session')): DeviceSession | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DeviceSession>;
    if (
      typeof parsed.token === 'string' &&
      typeof parsed.principalId === 'string' &&
      typeof parsed.expiresAt === 'string'
    ) {
      return {
        principalId: parsed.principalId,
        token: parsed.token,
        expiresAt: parsed.expiresAt,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStoredSession(session: DeviceSession | null, storage = getSafeStorage('session')): void {
  if (!storage) return;
  try {
    if (!session) {
      storage.removeItem(SESSION_KEY);
      return;
    }
    storage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore quota/security storage failures
  }
}

export function loadSavedLocationDisplay(storage = getSafeStorage('local')): SavedLocationDisplay | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(LOCATION_DISPLAY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedLocationDisplay>;
    if (
      typeof parsed.labelEn === 'string' &&
      typeof parsed.labelHi === 'string' &&
      typeof parsed.lat === 'number' &&
      typeof parsed.lon === 'number' &&
      (parsed.source === 'preset' || parsed.source === 'gps' || parsed.source === 'custom')
    ) {
      return parsed as SavedLocationDisplay;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveLocationDisplay(
  location: SavedLocationDisplay | null,
  storage = getSafeStorage('local'),
): void {
  if (!storage) return;
  try {
    if (!location) {
      storage.removeItem(LOCATION_DISPLAY_KEY);
      return;
    }
    storage.setItem(LOCATION_DISPLAY_KEY, JSON.stringify(location));
  } catch {
    // Ignore storage failures
  }
}

export function loadStoredLanguage(storage = getSafeStorage('local')): Language | null {
  if (!storage) return null;
  const val = storage.getItem(LANGUAGE_KEY);
  return val === 'hi' || val === 'en' ? val : null;
}

export function saveStoredLanguage(language: Language, storage = getSafeStorage('local')): void {
  if (!storage) return;
  try {
    storage.setItem(LANGUAGE_KEY, language);
  } catch {
    // Ignore storage failures
  }
}
