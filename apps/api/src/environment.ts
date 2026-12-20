import { z } from 'zod';
import type { EnvironmentSnapshot, HourlyReading } from '../../../packages/core/src/index.js';

type Weather = Pick<HourlyReading, 'temperatureC' | 'humidityPct' | 'dewPointC' |
  'windKmh' | 'visibilityM' | 'weatherCode' | 'daylight'>;
type Air = Pick<HourlyReading, 'usAqi' | 'pm25UgM3' | 'pm10UgM3'>;
type Source<T> = { fetchedAt: string; rows: Record<string, T>; current?: { validAt: string; data: T } };
type CacheEntry<T> = { version: number; source?: Source<T>; retryAfter?: number };
type Cell = { lat: number; lon: number; key: string };
type SourceKind = 'weather' | 'air';

export const coarseLocation = (lat: number, lon: number) => ({
  lat: Math.round(lat * 10) / 10 || 0,
  lon: Math.round(lon * 10) / 10 || 0,
});

export function cellFor(lat: number, lon: number): Cell {
  const point = coarseLocation(lat, lon);
  return { ...point, key: `${point.lat.toFixed(1)},${point.lon.toFixed(1)}` };
}

const weatherFields = {
  temperature_2m: '°C', relative_humidity_2m: '%', dew_point_2m: '°C',
  wind_speed_10m: 'km/h', visibility: 'm', weather_code: 'wmo code',
};
const airFields = { us_aqi: 'USAQI', pm2_5: 'μg/m³', pm10: 'μg/m³' };
const payloadSchema = z.object({
  utc_offset_seconds: z.literal(0),
  hourly_units: z.record(z.string(), z.string()),
  hourly: z.object({ time: z.array(z.string()).min(1).max(72) }).catchall(z.unknown()),
  current_units: z.record(z.string(), z.string()).optional(),
  current: z.object({ time: z.string() }).catchall(z.unknown()).optional(),
  daily_units: z.record(z.string(), z.string()).optional(),
  daily: z.object({
    time: z.array(z.string()).max(3),
    sunrise: z.array(z.string().nullable()).max(3),
    sunset: z.array(z.string().nullable()).max(3),
  }).optional(),
});

function parseUtc(minute: string, hourOnly = false) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(minute) || (hourOnly && !minute.endsWith(':00'))) {
    throw new Error('Invalid forecast timestamp');
  }
  const result = new Date(`${minute}:00.000Z`);
  if (!Number.isFinite(+result) || result.toISOString().slice(0, 16) !== minute) {
    throw new Error('Invalid forecast timestamp');
  }
  return result;
}

export function parseProvider(kind: 'weather', input: unknown, fetchedAt: string): Source<Weather>;
export function parseProvider(kind: 'air', input: unknown, fetchedAt: string): Source<Air>;
export function parseProvider(kind: SourceKind, input: unknown, fetchedAt: string) {
  const { hourly, hourly_units: units, current, current_units: curUnits, daily, daily_units: dailyUnits } = payloadSchema.parse(input);
  const fields = kind === 'weather' ? weatherFields : airFields;
  if (units.time !== 'iso8601') throw new Error('Unsupported time unit');
  const columns = new Map<string, (number | null)[]>();
  for (const [name, unit] of Object.entries(fields)) {
    if (hourly[name] === undefined) continue;
    if (units[name] !== unit) throw new Error('Unsupported forecast unit');
    columns.set(name, z.array(z.number().nullable()).length(hourly.time.length).parse(hourly[name]));
  }
  const daylightByDay = new Map<string, [number, number]>();
  if (kind === 'weather' && daily) {
    if (dailyUnits?.time !== 'iso8601' || dailyUnits.sunrise !== 'iso8601' ||
        dailyUnits.sunset !== 'iso8601' || daily.sunrise.length !== daily.time.length ||
        daily.sunset.length !== daily.time.length) throw new Error('Invalid daylight metadata');
    daily.time.forEach((day, i) => {
      const sunrise = daily.sunrise[i];
      const sunset = daily.sunset[i];
      if (sunrise && sunset) {
        const rise = +parseUtc(sunrise);
        const set = +parseUtc(sunset);
        if (rise < set) daylightByDay.set(day, [rise, set]);
      }
    });
  }
  const rows: Record<string, Weather | Air> = {};
  hourly.time.forEach((minute, index) => {
    const time = parseUtc(minute, true);
    const key = time.toISOString();
    if (rows[key]) throw new Error('Duplicate forecast timestamp');
    const get = (column: string, min = 0, max = Infinity) => {
      const value = columns.get(column)?.[index];
      return value != null && value >= min && value <= max ? value : null;
    };
    const daylight = daylightByDay.get(minute.slice(0, 10));
    rows[key] = kind === 'weather' ? {
      temperatureC: get('temperature_2m', -100, 70),
      humidityPct: get('relative_humidity_2m', 0, 100),
      dewPointC: get('dew_point_2m', -100, 70),
      windKmh: get('wind_speed_10m'), visibilityM: get('visibility'),
      weatherCode: get('weather_code', 0, 99),
      daylight: daylight ? +time >= daylight[0] && +time + 3_600_000 <= daylight[1] : null,
    } : { usAqi: get('us_aqi'), pm25UgM3: get('pm2_5'), pm10UgM3: get('pm10') };
  });

  let parsedCurrent: Source<Weather | Air>['current'];
  if (current && curUnits?.time === 'iso8601') {
    try {
      const curTime = parseUtc(current.time, false);
      const curGet = (column: string, min = 0, max = Infinity) => {
        if (current[column] == null || curUnits[column] !== fields[column as keyof typeof fields]) return null;
        const val = current[column];
        return typeof val === 'number' && Number.isFinite(val) && val >= min && val <= max ? val : null;
      };
      const isDayVal = current.is_day;
      const curDaylight = typeof isDayVal === 'number' ? isDayVal === 1 : null;
      parsedCurrent = {
        validAt: curTime.toISOString(),
        data: kind === 'weather'
          ? {
              temperatureC: curGet('temperature_2m', -100, 70),
              humidityPct: curGet('relative_humidity_2m', 0, 100),
              dewPointC: curGet('dew_point_2m', -100, 70),
              windKmh: curGet('wind_speed_10m'),
              visibilityM: curGet('visibility'),
              weatherCode: curGet('weather_code', 0, 99),
              daylight: curDaylight,
            }
          : {
              usAqi: curGet('us_aqi'),
              pm25UgM3: curGet('pm2_5'),
              pm10UgM3: curGet('pm10'),
            },
      };
    } catch {
      parsedCurrent = undefined;
    }
  }
  return { fetchedAt, rows, ...(parsedCurrent ? { current: parsedCurrent } : {}) };
}

export interface Store {
  get<T>(key: string): Promise<T | undefined>;
  put<T>(key: string, value: T, expiresAt?: number): Promise<void>;
  comparePut<T>(key: string, value: T, expectedVersion: number, expiresAt?: number): Promise<boolean>;
}

export function memoryStore(clock = Date.now): Store {
  const records = new Map<string, { value: unknown; expiresAt?: number }>();
  function get<T>(key: string) {
    const record = records.get(key);
    if (record?.expiresAt && record.expiresAt <= clock()) {
      records.delete(key);
      return undefined;
    }
    return record?.value as T | undefined;
  }
  return {
    get: async <T>(key: string) => get<T>(key),
    put: async (key, value, expiresAt) => {
      if (records.size >= 2048 && !records.has(key)) {
        for (const existingKey of records.keys()) get(existingKey);
        if (records.size >= 2048) throw new Error('Local store capacity reached');
      }
      records.set(key, { value, expiresAt });
    },
    comparePut: async (key, value, expectedVersion, expiresAt) => {
      if ((get<{ version: number }>(key)?.version ?? 0) !== expectedVersion) return false;
      records.set(key, { value, expiresAt });
      return true;
    },
  };
}

async function fetchForecast(kind: SourceKind, cell: Cell, fetcher: typeof fetch) {
  const fieldNames = Object.keys(kind === 'weather' ? weatherFields : airFields);
  const query = new URLSearchParams({
    latitude: String(cell.lat), longitude: String(cell.lon), timezone: 'GMT', forecast_days: '3',
    hourly: fieldNames.join(','),
    current: kind === 'weather' ? [...fieldNames, 'is_day'].join(',') : fieldNames.join(','),
  });
  if (kind === 'weather') query.set('daily', 'sunrise,sunset');
  const url = kind === 'weather' ? 'https://api.open-meteo.com/v1/forecast'
    : 'https://air-quality-api.open-meteo.com/v1/air-quality';
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await fetcher(`${url}?${query}`, { signal: AbortSignal.timeout(3500) }).catch(() => null);
    if (response?.ok) return await response.json() as unknown;
    await response?.body?.cancel().catch(() => undefined);
    if (response && response.status < 500) break;
    if (attempt === 0) await new Promise(resolve => setTimeout(resolve, 200));
  }
  throw new Error('Forecast provider unavailable');
}

export class ForecastUnavailable extends Error {}

const LIVE_CACHE_TTL_MS = 5 * 60_000;

export function environmentService(store: Store, fetcher = fetch, clock = Date.now) {
  const inFlight = new Map<string, Promise<EnvironmentSnapshot>>();
  async function refresh<T>(
    cell: Cell, kind: SourceKind, parse: (input: unknown, fetchedAt: string) => Source<T>, force = false,
  ) {
    const key = `CELL#${cell.key}#${kind}`;
    const now = clock();
    const cached = await store.get<CacheEntry<T>>(key);
    const lastFetched = cached?.source ? Date.parse(cached.source.fetchedAt) : 0;
    if (!force && (now - lastFetched < LIVE_CACHE_TTL_MS || (cached?.retryAfter && now < cached.retryAfter))) {
      return cached?.source;
    }

    let source: Source<T>;
    try {
      const result = await fetchForecast(kind, cell, fetcher);
      source = parse(result, new Date(clock()).toISOString());
    } catch {
      const retryAfter = clock() + 5 * 60_000;
      const version = cached?.version ?? 0;
      const saved = await store.comparePut(key, { source: cached?.source, retryAfter, version: version + 1 },
        version, Math.max(lastFetched + 86_400_000, retryAfter));
      return saved ? cached?.source : (await store.get<CacheEntry<T>>(key))?.source;
    }
    let existing = cached;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (existing?.source && existing.source.fetchedAt >= source.fetchedAt && !force) return existing.source;
      const version = existing?.version ?? 0;
      if (await store.comparePut(key, { source, version: version + 1 }, version, clock() + 86_400_000)) break;
      existing = await store.get<CacheEntry<T>>(key);
    }
    return source;
  }
  async function load(cell: Cell, force = false) {
    const [weather, air] = await Promise.all([
      refresh(cell, 'weather', (data, at) => parseProvider('weather', data, at), force),
      refresh(cell, 'air', (data, at) => parseProvider('air', data, at), force),
    ]);
    if (!weather && !air) throw new ForecastUnavailable();
    const timestamps = [...new Set([...Object.keys(weather?.rows ?? {}), ...Object.keys(air?.rows ?? {})])].sort();
    const hours = timestamps.map(validAt => ({
      validAt, temperatureC: null, humidityPct: null, dewPointC: null, windKmh: null,
      visibilityM: null, weatherCode: null, daylight: null, usAqi: null, pm25UgM3: null, pm10UgM3: null,
      ...weather?.rows[validAt], ...air?.rows[validAt],
    }));
    const nowHourIso = new Date(Math.floor(clock() / 3_600_000) * 3_600_000).toISOString();
    const baseHour = hours.find(h => h.validAt === nowHourIso);
    const hasCurrentOverlay = Boolean(weather?.current || air?.current);
    const currentReading: HourlyReading | null = hasCurrentOverlay
      ? {
          validAt: weather?.current?.validAt ?? air?.current?.validAt ?? nowHourIso,
          temperatureC: null, humidityPct: null, dewPointC: null, windKmh: null,
          visibilityM: null, weatherCode: null, daylight: null, usAqi: null, pm25UgM3: null, pm10UgM3: null,
          ...baseHour,
          ...air?.current?.data,
          ...weather?.current?.data,
        }
      : null;
    return {
      mode: 'live', cellKey: cell.key, locationLabel: cell.key,
      weatherFetchedAt: weather?.fetchedAt ?? null, airFetchedAt: air?.fetchedAt ?? null,
      ...(currentReading ? { currentReading } : {}),
      hours,
      sources: ['Open-Meteo Weather API', 'Open-Meteo Air Quality API', 'Copernicus Atmosphere Monitoring Service (CAMS)'],
      limitations: ['Forecasts for an approximate area.', 'Regional US AQI is a model estimate.',
        'Hourly estimates cannot establish conditions throughout a walk.'],
    } satisfies EnvironmentSnapshot;
  }
  return (lat: number, lon: number, opts?: { force?: boolean }) => {
    const cell = cellFor(lat, lon);
    const key = opts?.force ? `${cell.key}:force` : cell.key;
    const existing = inFlight.get(key);
    if (existing) return existing;
    const pending = load(cell, opts?.force).finally(() => inFlight.delete(key));
    inFlight.set(key, pending);
    return pending;
  };
}
