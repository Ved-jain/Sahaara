import {
  createMemoryStorage,
  loadStoredSession,
  saveStoredSession,
  type StorageLike,
} from '../utils/storage';
import type {
  ApiErrorEnvelope,
  ApiSuccessEnvelope,
  ApnapanCloneResponse,
  ApnapanSpeakResponse,
  ApnapanStatusResponse,
  Coordinates,
  DeviceSession,
  EnvironmentResponse,
  Language,
  Preferences,
  PreferencesPatch,
  VoiceResponse,
  VoiceTemplateId,
} from './types';

export const DEFAULT_API_BASE_URL = 'http://localhost:3001/v1';

export function resolveApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL as string | undefined;
  const trimmed = configured?.trim().replace(/\/+$/, '');
  return trimmed || DEFAULT_API_BASE_URL;
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId?: string;

  constructor(status: number, code: string, message: string, requestId?: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Request aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    function onAbort() {
      clearTimeout(timer);
      reject(new DOMException('Request aborted', 'AbortError'));
    }
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function parseRetryAfterMs(header: string | null, attempt: number): number {
  if (header) {
    const seconds = Number(header);
    if (Number.isFinite(seconds) && seconds > 0 && seconds <= 30) {
      return Math.round(seconds * 1000);
    }
  }
  const base = 700 * 2 ** attempt;
  const jitter = Math.floor(Math.random() * 250);
  return base + jitter;
}

async function parseErrorResponse(response: Response): Promise<ApiClientError> {
  let code =
    response.status === 429
      ? 'RATE_LIMITED'
      : response.status === 503
        ? 'FORECAST_UNAVAILABLE'
        : response.status === 401
          ? 'UNAUTHORIZED'
          : 'HTTP_ERROR';
  let message = response.statusText || `HTTP ${response.status}`;
  let requestId: string | undefined;

  try {
    const body = (await response.json()) as Partial<ApiErrorEnvelope> & { message?: unknown };
    if (body.error && typeof body.error.code === 'string' && typeof body.error.message === 'string') {
      code = body.error.code;
      message = body.error.message;
      requestId = body.requestId;
    } else if (typeof body.message === 'string' && body.message.trim()) {
      message = body.message;
    }
  } catch {
    // Non-JSON response body (for instance gateway-level error)
  }

  return new ApiClientError(response.status, code, message, requestId);
}

export interface ApiClientOptions {
  baseUrl?: string;
  fetcher?: typeof fetch;
  storage?: StorageLike;
  now?: () => number;
  maxRateLimitRetries?: number;
  role?: 'adult' | 'family';
}

export function createApiClient(options: ApiClientOptions = {}) {
  const baseUrl = (options.baseUrl ?? resolveApiBaseUrl()).replace(/\/+$/, '');
  const fetcher = options.fetcher ?? fetch.bind(globalThis);
  const role = options.role ?? 'adult';
  const familyStorage: StorageLike = {
    getItem: key => window.sessionStorage.getItem(`family:${key}`),
    setItem: (key, value) => window.sessionStorage.setItem(`family:${key}`, value),
    removeItem: key => window.sessionStorage.removeItem(`family:${key}`),
  };
  const storage = options.storage ?? (typeof window === 'undefined' ? createMemoryStorage() :
    role === 'family' ? familyStorage : undefined);
  const now = options.now ?? Date.now;
  const maxRateLimitRetries = options.maxRateLimitRetries ?? 2;

  let cachedSession: DeviceSession | null = loadStoredSession(storage);
  let onboardingPromise: Promise<DeviceSession> | null = null;
  const inFlightGets = new Map<string, Promise<unknown>>();

  function raceAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
    if (!signal) return promise;
    if (signal.aborted) {
      return Promise.reject(new DOMException('Request aborted', 'AbortError'));
    }
    return new Promise<T>((resolve, reject) => {
      const onAbort = () => reject(new DOMException('Request aborted', 'AbortError'));
      signal.addEventListener('abort', onAbort, { once: true });
      promise.then(
        value => {
          signal.removeEventListener('abort', onAbort);
          resolve(value);
        },
        error => {
          signal.removeEventListener('abort', onAbort);
          reject(error);
        },
      );
    });
  }

  function coalesceGet<T>(key: string, run: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    let existing = inFlightGets.get(key) as Promise<T> | undefined;
    if (!existing) {
      existing = run().finally(() => {
        inFlightGets.delete(key);
      });
      inFlightGets.set(key, existing);
    }
    return raceAbort(existing, signal);
  }

  function hasValidSession(session: DeviceSession | null): session is DeviceSession {
    if (!session) return false;
    const expiry = Date.parse(session.expiresAt);
    return Number.isFinite(expiry) && expiry > now() + 10_000;
  }

  function clearSession() {
    cachedSession = null;
    saveStoredSession(null, storage);
  }

  async function rawFetch(path: string, init: RequestInit): Promise<Response> {
    try {
      return await fetcher(`${baseUrl}${path}`, init);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw error;
      }
      throw new ApiClientError(0, 'NETWORK_ERROR', 'Unable to reach the Sahaara service.');
    }
  }

  async function requestWithBackoff(
    path: string,
    init: RequestInit,
    signal?: AbortSignal,
  ): Promise<Response> {
    for (let attempt = 0; ; attempt++) {
      const response = await rawFetch(path, { ...init, signal });
      if (response.status === 429 && attempt < maxRateLimitRetries) {
        await response.body?.cancel().catch(() => undefined);
        const waitMs = parseRetryAfterMs(response.headers.get('retry-after'), attempt);
        await sleep(waitMs, signal);
        continue;
      }
      return response;
    }
  }

  async function onboardDevice(signal?: AbortSignal): Promise<DeviceSession> {
    if (onboardingPromise) return onboardingPromise;
    onboardingPromise = (async () => {
      const response = await requestWithBackoff(
        '/devices',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ role }),
        },
        signal,
      );
      if (!response.ok) {
        throw await parseErrorResponse(response);
      }
      const envelope = (await response.json()) as ApiSuccessEnvelope<DeviceSession>;
      cachedSession = envelope.data;
      saveStoredSession(envelope.data, storage);
      return envelope.data;
    })().finally(() => {
      onboardingPromise = null;
    });

    return onboardingPromise;
  }

  async function ensureSession(signal?: AbortSignal): Promise<DeviceSession> {
    if (hasValidSession(cachedSession)) return cachedSession;
    const stored = loadStoredSession(storage);
    if (hasValidSession(stored)) {
      cachedSession = stored;
      return stored;
    }
    return onboardDevice(signal);
  }

  async function authorizedRequest<T>(
    path: string,
    init: RequestInit = {},
    signal?: AbortSignal,
  ): Promise<T> {
    for (let authAttempt = 0; authAttempt < 2; authAttempt++) {
      const session = await ensureSession(signal);
      const headers = new Headers(init.headers);
      headers.set('Authorization', `Bearer ${session.token}`);
      if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }

      const response = await requestWithBackoff(path, { ...init, headers }, signal);
      if (response.status === 401 && authAttempt === 0) {
        await response.body?.cancel().catch(() => undefined);
        clearSession();
        await onboardDevice(signal);
        continue;
      }
      if (!response.ok) {
        throw await parseErrorResponse(response);
      }
      const envelope = (await response.json()) as ApiSuccessEnvelope<T>;
      return envelope.data;
    }
    throw new ApiClientError(401, 'UNAUTHORIZED', 'Create or renew your device session.');
  }

  return {
    baseUrl,
    getSession: () => cachedSession,
    clearSession,

    familyRequest<T>(path: string, body?: object, signal?: AbortSignal) {
      return authorizedRequest<T>(path, body ? { method: 'POST', body: JSON.stringify(body) } : { method: 'GET' }, signal);
    },

    async sendWalkFix(path: string, body: object, signal: AbortSignal) {
      if (!hasValidSession(cachedSession)) throw new ApiClientError(401, 'UNAUTHORIZED', 'The shared walk session expired.');
      const response = await rawFetch(path, { method: 'POST', signal, body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cachedSession.token}` } });
      if (!response.ok) throw await parseErrorResponse(response);
    },

    async getPreferences(signal?: AbortSignal): Promise<Preferences> {
      return coalesceGet('GET:/preferences', () =>
        authorizedRequest<Preferences>('/preferences', { method: 'GET' }),
      signal);
    },

    async updatePreferences(
      patch: PreferencesPatch,
      expectedVersion: number,
      signal?: AbortSignal,
    ): Promise<Preferences> {
      try {
        return await authorizedRequest<Preferences>(
          '/preferences',
          {
            method: 'PUT',
            body: JSON.stringify({ ...patch, expectedVersion }),
          },
          signal,
        );
      } catch (error) {
        if (error instanceof ApiClientError && error.status === 409) {
          const latest = await authorizedRequest<Preferences>('/preferences', { method: 'GET' }, signal);
          return authorizedRequest<Preferences>(
            '/preferences',
            {
              method: 'PUT',
              body: JSON.stringify({ ...patch, expectedVersion: latest.version }),
            },
            signal,
          );
        }
        throw error;
      }
    },

    async getEnvironment(
      coords?: Coordinates | null,
      signalOrOpts?: AbortSignal | { refresh?: boolean; signal?: AbortSignal },
    ): Promise<EnvironmentResponse> {
      const opts =
        signalOrOpts && 'aborted' in signalOrOpts
          ? { signal: signalOrOpts }
          : (signalOrOpts ?? {});
      const params = new URLSearchParams();
      if (coords) {
        params.set('lat', String(coords.lat));
        params.set('lon', String(coords.lon));
      }
      if (opts.refresh) {
        params.set('refresh', '1');
      }
      const search = params.size > 0 ? `?${params}` : '';
      const path = `/environment${search}`;
      return coalesceGet(
        opts.refresh ? `GET:${path}:${Date.now()}` : `GET:${path}`,
        () => authorizedRequest<EnvironmentResponse>(path, { method: 'GET' }),
        opts.signal,
      );
    },

    async getVoice(
      templateId: VoiceTemplateId,
      language: Language,
      signal?: AbortSignal,
    ): Promise<VoiceResponse> {
      const query = new URLSearchParams({ lang: language });
      const path = `/voice/${encodeURIComponent(templateId)}?${query}`;
      return coalesceGet(`GET:${path}`, () =>
        authorizedRequest<VoiceResponse>(path, { method: 'GET' }),
      signal);
    },

    async getApnapanStatus(signal?: AbortSignal): Promise<ApnapanStatusResponse> {
      return coalesceGet('GET:/apnapan/status', () =>
        authorizedRequest<ApnapanStatusResponse>('/apnapan/status', { method: 'GET' }),
      signal);
    },

    async claimApnapanShareCode(
      shareCode: string,
      signal?: AbortSignal,
    ): Promise<ApnapanStatusResponse> {
      const query = new URLSearchParams({ shareCode: shareCode.trim().toUpperCase() });
      return authorizedRequest<ApnapanStatusResponse>(
        `/apnapan/status?${query}`,
        { method: 'GET' },
        signal,
      );
    },

    async cloneApnapanVoice(
      sample: Blob,
      speakerName: string,
      signal?: AbortSignal,
    ): Promise<ApnapanCloneResponse> {
      const form = new FormData();
      form.append('name', speakerName.trim() || 'Family');
      const ext = sample.type.includes('wav')
        ? 'wav'
        : sample.type.includes('mp4')
          ? 'm4a'
          : sample.type.includes('mpeg')
            ? 'mp3'
            : 'webm';
      form.append('file', sample, `apnapan-sample.${ext}`);
      return authorizedRequest<ApnapanCloneResponse>(
        '/apnapan/clone',
        { method: 'POST', body: form },
        signal,
      );
    },

    async speakApnapan(
      voiceId: string,
      text: string,
      language: Language,
      signalOrOptions?: AbortSignal | { packClipKey?: string; signal?: AbortSignal },
    ): Promise<ApnapanSpeakResponse> {
      const opts =
        signalOrOptions && 'aborted' in signalOrOptions
          ? { signal: signalOrOptions }
          : (signalOrOptions ?? {});
      const body = opts.packClipKey
        ? { voiceId, text, language, packClipKey: opts.packClipKey }
        : { voiceId, text, language };
      return authorizedRequest<ApnapanSpeakResponse>(
        '/apnapan/speak',
        {
          method: 'POST',
          body: JSON.stringify(body),
        },
        opts.signal,
      );
    },
  };
}

export type SahaaraApiClient = ReturnType<typeof createApiClient>;
