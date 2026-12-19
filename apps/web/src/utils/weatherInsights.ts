import type { HourlyReading } from '../api/types';
import { hasNumericValue } from './format';

export type ClothingCue = 'cap_scarf' | 'sweater' | 'comfortable' | 'hydrate' | 'mask';

export interface DewPointFogRisk {
  likely: boolean;
  spreadC: number;
}

export type GateFogLevel = 'clear' | 'misty' | 'dense';

export interface GroundTruthEntry {
  level: GateFogLevel;
  atIso: string;
  dayKey: string;
}

const GROUND_TRUTH_KEY = 'sahaara_gate_visibility_v1';
const WALK_LOG_KEY = 'sahaara_walk_completions_v1';

/**
 * Estimates whether surface radiation fog can intensify rapidly using temperature–dew point spread
 * and calm wind conditions, without making ML predictions.
 */
export function assessDewPointFogRisk(current: HourlyReading | null): DewPointFogRisk | null {
  if (!current || !hasNumericValue(current.temperatureC) || !hasNumericValue(current.dewPointC)) {
    return null;
  }
  const spreadC = Number((current.temperatureC - current.dewPointC).toFixed(1));
  const calmWind = !hasNumericValue(current.windKmh) || current.windKmh <= 7;
  const humid = !hasNumericValue(current.humidityPct) || current.humidityPct >= 75;
  return {
    likely: spreadC >= -0.5 && spreadC <= 2.5 && calmWind && humid,
    spreadC,
  };
}

/**
 * Selects practical clothing and breathing cues derived directly from temperature and fresh AQI.
 */
export function deriveClothingCues(current: HourlyReading | null, airFresh: boolean): ClothingCue[] {
  const cues: ClothingCue[] = [];
  if (hasNumericValue(current?.temperatureC)) {
    if (current.temperatureC < 10) cues.push('cap_scarf');
    else if (current.temperatureC < 18) cues.push('sweater');
    else if (current.temperatureC <= 26) cues.push('comfortable');
    else cues.push('hydrate');
  }
  if (airFresh && hasNumericValue(current?.usAqi) && current.usAqi > 100) {
    cues.push('mask');
  }
  return cues;
}

function getLocalDayKey(ms = Date.now()): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function loadTodayGroundTruth(nowMs = Date.now()): GroundTruthEntry | null {
  try {
    const raw = window.localStorage.getItem(GROUND_TRUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GroundTruthEntry>;
    if (
      (parsed.level === 'clear' || parsed.level === 'misty' || parsed.level === 'dense') &&
      typeof parsed.atIso === 'string' &&
      parsed.dayKey === getLocalDayKey(nowMs)
    ) {
      return parsed as GroundTruthEntry;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveTodayGroundTruth(level: GateFogLevel, nowMs = Date.now()): GroundTruthEntry {
  const entry: GroundTruthEntry = {
    level,
    atIso: new Date(nowMs).toISOString(),
    dayKey: getLocalDayKey(nowMs),
  };
  try {
    window.localStorage.setItem(GROUND_TRUTH_KEY, JSON.stringify(entry));
  } catch {
    // Ignore storage errors (private mode / quota).
  }
  return entry;
}

export function loadWeeklyWalkCount(nowMs = Date.now()): number {
  const cutoff = nowMs - 7 * 86_400_000;
  try {
    const raw = window.localStorage.getItem(WALK_LOG_KEY);
    if (!raw) return 0;
    const list = JSON.parse(raw) as unknown;
    if (!Array.isArray(list)) return 0;
    return list.filter(ts => typeof ts === 'number' && Number.isFinite(ts) && ts >= cutoff && ts <= nowMs + 60_000)
      .length;
  } catch {
    return 0;
  }
}

export function recordCompletedWalk(nowMs = Date.now()): number {
  const cutoff = nowMs - 7 * 86_400_000;
  let existing: number[] = [];
  try {
    const raw = window.localStorage.getItem(WALK_LOG_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    if (Array.isArray(parsed)) {
      existing = parsed.filter(
        ts => typeof ts === 'number' && Number.isFinite(ts) && ts >= cutoff && ts <= nowMs + 60_000,
      );
    }
  } catch {
    existing = [];
  }
  const updated = [...existing, nowMs].slice(-30);
  try {
    window.localStorage.setItem(WALK_LOG_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage errors.
  }
  return updated.length;
}
