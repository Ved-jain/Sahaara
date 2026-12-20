import type { DataMode, Language } from '../api/types';

export const STALE_THRESHOLD_MS = 90 * 60_000;

export function hasNumericValue(value: number | null | undefined): value is number {
  return value !== null && value !== undefined && Number.isFinite(value);
}

export function isSourceFresh(timestamp: string | null, nowMs: number, mode: DataMode): boolean {
  if (!timestamp) return false;
  const parsed = Date.parse(timestamp);
  if (!Number.isFinite(parsed)) return false;
  if (mode !== 'live') return true;
  const age = nowMs - parsed;
  // Tolerate minor device clock skew relative to server timestamps while flagging >90m age as stale.
  return age >= -5 * 60_000 && age <= STALE_THRESHOLD_MS;
}

export function formatSourceAgeMinutes(timestamp: string | null, nowMs: number): number | null {
  if (!timestamp) return null;
  const parsed = Date.parse(timestamp);
  if (!Number.isFinite(parsed)) return null;
  return Math.max(0, Math.round((nowMs - parsed) / 60_000));
}

function resolveLocale(language: Language): string {
  return language === 'hi' ? 'hi-IN' : 'en-IN';
}

function getHourAndMinute(
  date: Date,
  timeZone: string,
): { hour24: number; minuteText: string; hour12: number } | null {
  try {
    const parts = new Intl.DateTimeFormat('en-IN', {
      timeZone,
      hour: 'numeric',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date);
    const hourVal = Number(parts.find(p => p.type === 'hour')?.value);
    const minuteText = parts.find(p => p.type === 'minute')?.value ?? '00';
    if (!Number.isFinite(hourVal)) return null;
    const hour24 = hourVal % 24;
    const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
    return { hour24, minuteText, hour12 };
  } catch {
    const hour24 = date.getHours();
    return {
      hour24,
      minuteText: String(date.getMinutes()).padStart(2, '0'),
      hour12: hour24 % 12 === 0 ? 12 : hour24 % 12,
    };
  }
}

function formatHindiTime(date: Date, timeZone: string): string {
  const hm = getHourAndMinute(date, timeZone);
  if (!hm) return date.toLocaleTimeString();
  const { hour24, minuteText, hour12 } = hm;
  let period = 'सुबह';
  if (hour24 >= 20 || hour24 < 4) period = 'रात';
  else if (hour24 >= 16) period = 'शाम';
  else if (hour24 >= 12) period = 'दोपहर';
  return `${period} ${hour12}:${minuteText}`;
}

export function formatTimeInZone(iso: string, timeZone: string, language: Language): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return iso;
  if (language === 'hi') return formatHindiTime(date, timeZone);
  try {
    return new Intl.DateTimeFormat(resolveLocale(language), {
      timeZone,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat(resolveLocale(language), {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  }
}

export function formatDateTimeInZone(iso: string, timeZone: string, language: Language): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return iso;
  if (language === 'hi') {
    try {
      const dayMonth = new Intl.DateTimeFormat('hi-IN', {
        timeZone,
        day: 'numeric',
        month: 'short',
      }).format(date);
      return `${dayMonth}, ${formatHindiTime(date, timeZone)}`;
    } catch {
      return formatHindiTime(date, timeZone);
    }
  }
  try {
    return new Intl.DateTimeFormat(resolveLocale(language), {
      timeZone,
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

export function formatTimeZoneShort(iso: string, timeZone: string, language: Language): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return timeZone;
  try {
    const parts = new Intl.DateTimeFormat(resolveLocale(language), {
      timeZone,
      timeZoneName: 'short',
    }).formatToParts(date);
    return parts.find(part => part.type === 'timeZoneName')?.value ?? timeZone;
  } catch {
    return timeZone;
  }
}

export function formatVisibility(meters: number | null | undefined, language: Language): {
  primary: string;
  secondary?: string;
} {
  if (!hasNumericValue(meters) || meters < 0) {
    return { primary: language === 'hi' ? 'उपलब्ध नहीं' : 'Unavailable' };
  }
  const roundedMeters = Math.round(meters);
  if (roundedMeters < 1000) {
    return {
      primary: `${new Intl.NumberFormat('en-IN').format(roundedMeters)} ${language === 'hi' ? 'मी' : 'm'}`,
    };
  }
  const km = roundedMeters / 1000;
  const kmText = Number.isInteger(km) ? String(km) : km.toFixed(1);
  return {
    primary: `${kmText} ${language === 'hi' ? 'किमी' : 'km'}`,
    secondary: `${new Intl.NumberFormat('en-IN').format(roundedMeters)} ${language === 'hi' ? 'मी' : 'm'}`,
  };
}

export function formatNumber(
  value: number | null | undefined,
  decimals = 0,
): string | null {
  if (!hasNumericValue(value)) return null;
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function roundCoarseCoordinate(value: number): number {
  return Math.round(value * 10) / 10 || 0;
}

export function getWmoCondition(code: number | null | undefined, language: Language): string | null {
  if (!hasNumericValue(code)) return null;
  const rounded = Math.round(code);
  const hi = language === 'hi';
  if (rounded === 0) return hi ? 'साफ़ आसमान' : 'Clear sky';
  if (rounded <= 3) return hi ? 'हल्के बादल' : 'Partly cloudy';
  if (rounded === 45 || rounded === 48) return hi ? 'कोहरा / धुंध' : 'Fog or mist';
  if (rounded >= 51 && rounded <= 57) return hi ? 'हल्की फुहार' : 'Drizzle';
  if (rounded >= 61 && rounded <= 67) return hi ? 'बारिश' : 'Rain';
  if (rounded >= 71 && rounded <= 77) return hi ? 'बर्फ़बारी' : 'Snow';
  if (rounded >= 80 && rounded <= 82) return hi ? 'बौछारें' : 'Rain showers';
  if (rounded >= 95) return hi ? 'आंधी / गरज' : 'Thunderstorm';
  return hi ? `मौसम कोड ${rounded}` : `Weather code ${rounded}`;
}
