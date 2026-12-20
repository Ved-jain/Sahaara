export type DataMode = 'live' | 'historical_replay' | 'simulated';
export type Advisory = 'favourable' | 'caution' | 'consider_later' | 'uncertain';

export type HourlyReading = {
  validAt: string;
  temperatureC: number | null;
  humidityPct: number | null;
  dewPointC: number | null;
  windKmh: number | null;
  visibilityM: number | null;
  weatherCode: number | null;
  usAqi: number | null;
  pm25UgM3: number | null;
  pm10UgM3: number | null;
  daylight: boolean | null;
};

export type EnvironmentSnapshot = {
  mode: DataMode;
  locationLabel: string;
  cellKey: string;
  weatherFetchedAt: string | null;
  airFetchedAt: string | null;
  currentReading?: HourlyReading | null;
  hours: HourlyReading[];
  sources: string[];
  limitations: string[];
};

export type Reason = {
  code: string;
  severity: 'info' | 'caution' | 'adverse' | 'unknown';
  value?: number;
  unit?: string;
};

export type AdvisoryResult = {
  status: Advisory;
  reasons: Reason[];
  validAt: string;
  mode: DataMode;
  ruleVersion: string;
};

export type Comfort = { minC: number; maxC: number };
export type WindowPreferences = {
  timeZone: string;
  start: string;
  end: string;
  durationMinutes: number;
  comfort: Comfort | null;
};

const hourMs = 3_600_000;
export const ruleVersion = 'v1';

export function sourceFresh(timestamp: string | null, now: number, mode: DataMode) {
  if (timestamp === null) return false;
  const age = now - Date.parse(timestamp);
  return Number.isFinite(age) && (mode !== 'live' || (age >= 0 && age <= 90 * 60_000));
}

function criticalReason(
  kind: 'VISIBILITY' | 'AQI', value: number | null | undefined,
  fetchedAt: string | null, mode: DataMode, now: number,
): Reason {
  if (fetchedAt !== null && !sourceFresh(fetchedAt, now, mode)) {
    return { code: `${kind}_STALE`, severity: 'unknown' };
  }
  if (!fetchedAt || value == null || !Number.isFinite(value) || value < 0) {
    return { code: `${kind}_UNAVAILABLE`, severity: 'unknown' };
  }
  if (kind === 'VISIBILITY') {
    if (value < 500) return { code: 'LOW_VISIBILITY', severity: 'adverse', value, unit: 'm' };
    if (value < 1000) return { code: 'LIMITED_VISIBILITY', severity: 'caution', value, unit: 'm' };
    return { code: 'FAVOURABLE_VISIBILITY', severity: 'info', value, unit: 'm' };
  }
  if (value > 100) return { code: 'HIGH_AQI', severity: 'adverse', value, unit: 'US AQI' };
  if (value > 50) return { code: 'MODERATE_AQI', severity: 'caution', value, unit: 'US AQI' };
  return { code: 'FAVOURABLE_AQI', severity: 'info', value, unit: 'US AQI' };
}

export function assess(
  snapshot: EnvironmentSnapshot, hour: HourlyReading | null, now: number, comfort: Comfort | null,
): AdvisoryResult {
  const reasons = [
    criticalReason('VISIBILITY', hour?.visibilityM, snapshot.weatherFetchedAt, snapshot.mode, now),
    criticalReason('AQI', hour?.usAqi, snapshot.airFetchedAt, snapshot.mode, now),
  ];
  const temperature = hour?.temperatureC;
  if (comfort && temperature != null && Number.isFinite(temperature) &&
      (temperature < comfort.minC || temperature > comfort.maxC)) {
    reasons.push({ code: 'OUTSIDE_COMFORT_RANGE', severity: 'caution', value: temperature, unit: '°C' });
  }
  if (hour?.weatherCode != null) {
    reasons.push({ code: 'FORECAST_WEATHER_CODE', severity: 'info', value: hour.weatherCode });
  }

  const status = reasons.some(reason => reason.severity === 'adverse') ? 'consider_later'
    : reasons.some(reason => reason.severity === 'unknown') ? 'uncertain'
      : reasons.some(reason => reason.severity === 'caution') ? 'caution' : 'favourable';
  return {
    status, reasons, validAt: hour?.validAt ?? new Date(Math.floor(now / hourMs) * hourMs).toISOString(),
    mode: snapshot.mode, ruleVersion,
  };
}

type WindowMetadata = { evaluatedAt: string; mode: DataMode; ruleVersion: string; reasons: Reason[] };
export type WindowResult = WindowMetadata & (
  { status: 'FOUND'; start: string; end: string; runStart: string; runEnd: string } |
  { status: 'NO_FAVOURABLE_WINDOW' }
);

export function findWindow(snapshot: EnvironmentSnapshot, now: number, prefs: WindowPreferences): WindowResult {
  const meta = { evaluatedAt: new Date(now).toISOString(), mode: snapshot.mode, ruleVersion };
  const format = new Intl.DateTimeFormat('en-GB', {
    timeZone: prefs.timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const duration = prefs.durationMinutes * 60_000;
  const until = now + 24 * hourMs;
  const eligible = new Set<number>();
  const starts: number[] = [];
  const requiredHours = Math.max(2, Math.ceil(duration / hourMs));

  for (const reading of snapshot.hours) {
    const start = Date.parse(reading.validAt);
    if (start % hourMs !== 0 || start < now || start + hourMs > until || eligible.has(start)) continue;
    if (reading.daylight !== true || assess(snapshot, reading, now, prefs.comfort).status !== 'favourable') continue;
    if (prefs.comfort && reading.temperatureC == null) continue;
    eligible.add(start);
    starts.push(start);
  }

  let earliest: { start: number; runStart: number; runEnd: number } | undefined;
  for (const runStart of starts) {
    if (eligible.has(runStart - hourMs)) continue;
    let runEnd = runStart;
    while (eligible.has(runEnd)) runEnd += hourMs;
    for (let start = runStart; start + requiredHours * hourMs <= runEnd; start += hourMs) {
      const localStart = format.format(start);
      const localEnd = format.format(start + duration);
      if (localStart >= prefs.start && localEnd <= prefs.end && localEnd > localStart &&
          (!earliest || start < earliest.start)) {
        earliest = { start, runStart, runEnd };
      }
    }
  }
  if (!earliest) return {
    ...meta, status: 'NO_FAVOURABLE_WINDOW',
    reasons: [{ code: 'NO_CONTIGUOUS_FAVOURABLE_DAYLIGHT_HOURS_WITHIN_PREFERENCES', severity: 'info' }],
  };
  const iso = (time: number) => new Date(time).toISOString();
  return {
    ...meta, status: 'FOUND', start: iso(earliest.start), end: iso(earliest.start + duration),
    runStart: iso(earliest.runStart), runEnd: iso(earliest.runEnd),
    reasons: [{ code: 'CONTIGUOUS_FAVOURABLE_DAYLIGHT_HOURS', severity: 'info' }],
  };
}

export type RelativeForecast = {
  validAt: string; usAqi: number; visibilityM: number; advisory: Advisory;
};

/** A daylight forecast comparison. Absolute advisory rules still govern recommendations. */
export function compareUpcomingHour(
  snapshot: EnvironmentSnapshot, current: HourlyReading | null, now: number, comfort: Comfort | null,
): RelativeForecast | null {
  const aqi = current?.usAqi;
  const visibility = current?.visibilityM;
  if (!current || aqi == null || visibility == null || !Number.isFinite(aqi) || !Number.isFinite(visibility) ||
      aqi < 0 || visibility < 0 || !sourceFresh(snapshot.weatherFetchedAt, now, snapshot.mode) ||
      !sourceFresh(snapshot.airFetchedAt, now, snapshot.mode)) return null;
  let best: RelativeForecast | null = null;
  for (const hour of snapshot.hours) {
    const at = Date.parse(hour.validAt);
    const air = hour.usAqi;
    const vis = hour.visibilityM;
    if (!Number.isFinite(at) || at <= now || at <= Date.parse(current.validAt) ||
        at + hourMs > now + 24 * hourMs || hour.daylight !== true || air == null || vis == null ||
        !Number.isFinite(air) || !Number.isFinite(vis) || air < 0 || air > aqi ||
        vis < visibility || vis < 1000 || (air === aqi && vis === visibility)) continue;
    if (!best || air < best.usAqi || (air === best.usAqi &&
        (vis > best.visibilityM || (vis === best.visibilityM && at < Date.parse(best.validAt))))) {
      best = { validAt: hour.validAt, usAqi: air, visibilityM: vis,
        advisory: assess(snapshot, hour, now, comfort).status };
    }
  }
  return best;
}

export type HistoricalReplay = {
  mode: 'historical_replay';
  date: string;
  station: string;
  source: string;
  sourceUrl: string;
  observations: { at: string; temperatureC: number | null; visibilityM: number | null }[];
};
