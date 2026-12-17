import { roundCoarseCoordinate } from '../utils/format';
import type { Coordinates } from './types';

export interface AirBaseline {
  cellKey: string;
  fetchedAt: string;
  sampleHours: number;
  avg14dAqi: number;
  min14dAqi: number;
  max14dAqi: number;
  sameHourAvg14dAqi: number | null;
  todayAvgAqi: number | null;
  avg14dPm25: number | null;
}

export type BaselineComparisonBand = 'better' | 'typical' | 'worse';

export interface BaselineComparison {
  deltaAqi: number;
  deltaPct: number;
  band: BaselineComparisonBand;
}

const CACHE_TTL_MS = 60 * 60_000;
const BASELINE_STORAGE_PREFIX = 'sahaara.airBaseline.v1:';
const memoryCache = new Map<string, { expiresAt: number; data: AirBaseline }>();
const inFlight = new Map<string, Promise<AirBaseline | null>>();

function getDateKeyInZone(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function getHourInZone(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      hourCycle: 'h23',
    }).format(date);
  } catch {
    return String(date.getUTCHours()).padStart(2, '0');
  }
}

function loadCachedBaseline(cacheKey: string, nowMs: number): AirBaseline | null {
  const mem = memoryCache.get(cacheKey);
  if (mem && mem.expiresAt > nowMs) return mem.data;

  try {
    if (typeof window === 'undefined') return null;
    const raw = window.sessionStorage.getItem(`${BASELINE_STORAGE_PREFIX}${cacheKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { expiresAt?: number; data?: AirBaseline };
    if (parsed.expiresAt && parsed.expiresAt > nowMs && parsed.data) {
      memoryCache.set(cacheKey, { expiresAt: parsed.expiresAt, data: parsed.data });
      return parsed.data;
    }
  } catch {
    // Ignore storage access failures
  }
  return null;
}

function saveCachedBaseline(cacheKey: string, data: AirBaseline, nowMs: number): void {
  const entry = { expiresAt: nowMs + CACHE_TTL_MS, data };
  memoryCache.set(cacheKey, entry);
  try {
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(`${BASELINE_STORAGE_PREFIX}${cacheKey}`, JSON.stringify(entry));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function clearBaselineCache(): void {
  memoryCache.clear();
  inFlight.clear();
}

export function parseAirBaselinePayload(
  payload: unknown,
  cellKey: string,
  timeZone: string,
  nowMs: number,
): AirBaseline | null {
  if (!payload || typeof payload !== 'object') return null;
  const hourly = (payload as { hourly?: unknown }).hourly;
  if (!hourly || typeof hourly !== 'object') return null;

  const times = (hourly as { time?: unknown }).time;
  const usAqi = (hourly as { us_aqi?: unknown }).us_aqi;
  const pm25 = (hourly as { pm2_5?: unknown }).pm2_5;

  if (!Array.isArray(times) || !Array.isArray(usAqi) || times.length !== usAqi.length) {
    return null;
  }

  const nowDate = new Date(nowMs);
  const currentHourMs = Math.floor(nowMs / 3_600_000) * 3_600_000;
  const todayDateKey = getDateKeyInZone(nowDate, timeZone);
  const targetHour = getHourInZone(nowDate, timeZone);

  const histAqi: number[] = [];
  const sameHourAqi: number[] = [];
  const todayAqi: number[] = [];
  const histPm25: number[] = [];

  for (let i = 0; i < times.length; i++) {
    const rawTime = times[i];
    const aqi = usAqi[i];
    if (typeof rawTime !== 'string' || typeof aqi !== 'number' || !Number.isFinite(aqi) || aqi < 0) {
      continue;
    }

    const iso = rawTime.length === 16 ? `${rawTime}:00.000Z` : rawTime;
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) continue;

    const date = new Date(ms);
    if (getDateKeyInZone(date, timeZone) === todayDateKey) {
      todayAqi.push(aqi);
    }

    if (ms <= currentHourMs) {
      histAqi.push(aqi);
      if (getHourInZone(date, timeZone) === targetHour) {
        sameHourAqi.push(aqi);
      }
      const pmVal = Array.isArray(pm25) ? pm25[i] : null;
      if (typeof pmVal === 'number' && Number.isFinite(pmVal) && pmVal >= 0) {
        histPm25.push(pmVal);
      }
    }
  }

  if (histAqi.length === 0) return null;

  const avg = (list: number[]) => list.reduce((sum, val) => sum + val, 0) / list.length;

  let min14d = Infinity;
  let max14d = -Infinity;
  for (const val of histAqi) {
    if (val < min14d) min14d = val;
    if (val > max14d) max14d = val;
  }

  return {
    cellKey,
    fetchedAt: new Date(nowMs).toISOString(),
    sampleHours: histAqi.length,
    avg14dAqi: Math.round(avg(histAqi)),
    min14dAqi: Math.round(min14d),
    max14dAqi: Math.round(max14d),
    sameHourAvg14dAqi: sameHourAqi.length > 0 ? Math.round(avg(sameHourAqi)) : null,
    todayAvgAqi: todayAqi.length > 0 ? Math.round(avg(todayAqi)) : null,
    avg14dPm25: histPm25.length > 0 ? Math.round(avg(histPm25) * 10) / 10 : null,
  };
}

export function compareAqiToBaseline(currentAqi: number, avg14dAqi: number): BaselineComparison {
  const deltaAqi = Math.round(currentAqi - avg14dAqi);
  const deltaPct = avg14dAqi > 0 ? Math.round((deltaAqi / avg14dAqi) * 100) : 0;
  const band: BaselineComparisonBand =
    deltaPct <= -12 ? 'better' : deltaPct >= 12 ? 'worse' : 'typical';

  return { deltaAqi, deltaPct, band };
}

export interface FetchBaselineOptions {
  fetcher?: typeof fetch;
  now?: () => number;
  signal?: AbortSignal;
}

export async function fetchAirQualityBaseline(
  coords: Coordinates,
  timeZone: string,
  options: FetchBaselineOptions = {},
): Promise<AirBaseline | null> {
  const now = options.now ?? Date.now;
  const fetcher = options.fetcher ?? fetch.bind(globalThis);
  const nowMs = now();

  const lat = roundCoarseCoordinate(coords.lat);
  const lon = roundCoarseCoordinate(coords.lon);
  const cellKey = `${lat.toFixed(1)},${lon.toFixed(1)}`;
  const cacheKey = `${cellKey}|${timeZone}`;

  const cached = loadCachedBaseline(cacheKey, nowMs);
  if (cached) return cached;

  const pending = inFlight.get(cacheKey);
  if (pending) return pending;

  const task = (async (): Promise<AirBaseline | null> => {
    try {
      const query = new URLSearchParams({
        latitude: String(lat),
        longitude: String(lon),
        timezone: 'GMT',
        past_days: '14',
        forecast_days: '1',
        hourly: 'us_aqi,pm2_5',
      });
      const response = await fetcher(
        `https://air-quality-api.open-meteo.com/v1/air-quality?${query}`,
        { signal: options.signal ?? AbortSignal.timeout(4500) },
      );
      if (!response.ok) return null;
      const json = (await response.json()) as unknown;
      const parsed = parseAirBaselinePayload(json, cellKey, timeZone, now());
      if (parsed) {
        saveCachedBaseline(cacheKey, parsed, now());
      }
      return parsed;
    } catch {
      return null;
    } finally {
      inFlight.delete(cacheKey);
    }
  })();

  inFlight.set(cacheKey, task);
  return task;
}
