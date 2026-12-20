import { afterEach, describe, expect, it } from 'vitest';
import type { HourlyReading } from '../api/types';
import { formatTimeInZone } from '../utils/format';
import {
  assessDewPointFogRisk,
  deriveClothingCues,
  loadTodayGroundTruth,
  loadWeeklyWalkCount,
  recordCompletedWalk,
  saveTodayGroundTruth,
} from '../utils/weatherInsights';

function reading(overrides: Partial<HourlyReading> = {}): HourlyReading {
  return {
    validAt: '2026-12-19T01:00:00.000Z',
    temperatureC: 8,
    humidityPct: 92,
    dewPointC: 7,
    windKmh: 3,
    visibilityM: 320,
    weatherCode: 45,
    usAqi: 135,
    pm25UgM3: 48,
    pm10UgM3: 68,
    daylight: true,
    ...overrides,
  };
}

describe('weatherInsights and Hindi time formatting', () => {
  afterEach(() => {
    localStorage.clear();
  });

  it('flags ground-fog thickening risk when dew-point spread is tight in calm humid air', () => {
    const foggy = assessDewPointFogRisk(reading({ temperatureC: 8, dewPointC: 7.2, windKmh: 3, humidityPct: 94 }));
    expect(foggy).toEqual({ likely: true, spreadC: 0.8 });

    const crisp = assessDewPointFogRisk(reading({ temperatureC: 16, dewPointC: 8, windKmh: 8, humidityPct: 55 }));
    expect(crisp).toEqual({ likely: false, spreadC: 8 });

    const zeroSpread = assessDewPointFogRisk(reading({ temperatureC: 0, dewPointC: 0, windKmh: 0, humidityPct: 95 }));
    expect(zeroSpread).toEqual({ likely: true, spreadC: 0 });
  });

  it('derives clothing and mask cues without showing mask cue on stale air', () => {
    expect(deriveClothingCues(reading({ temperatureC: 8, usAqi: 135 }), true)).toEqual([
      'cap_scarf',
      'mask',
    ]);
    expect(deriveClothingCues(reading({ temperatureC: 14, usAqi: 135 }), false)).toEqual(['sweater']);
    expect(deriveClothingCues(reading({ temperatureC: 28, usAqi: 40 }), true)).toEqual(['hydrate']);
  });

  it('persists gate ground-truth observations for the current day and counts weekly walks', () => {
    const now = Date.UTC(2026, 11, 19, 6, 30, 0);
    saveTodayGroundTruth('dense', now);
    expect(loadTodayGroundTruth(now)?.level).toBe('dense');
    expect(loadTodayGroundTruth(now + 2 * 86_400_000)).toBeNull();

    expect(loadWeeklyWalkCount(now)).toBe(0);
    expect(recordCompletedWalk(now - 2 * 86_400_000)).toBe(1);
    expect(recordCompletedWalk(now)).toBe(2);
    expect(loadWeeklyWalkCount(now)).toBe(2);
  });

  it('formats Hindi timestamps using natural day parts without English am/pm markers', () => {
    const morning = formatTimeInZone('2026-12-19T02:00:00.000Z', 'Asia/Kolkata', 'hi');
    const afternoon = formatTimeInZone('2026-12-19T08:30:00.000Z', 'Asia/Kolkata', 'hi');
    const night = formatTimeInZone('2026-12-19T16:30:00.000Z', 'Asia/Kolkata', 'hi');

    expect(morning).toBe('सुबह 7:30');
    expect(afternoon).toBe('दोपहर 2:00');
    expect(night).toBe('रात 10:00');
    expect(`${morning} ${afternoon} ${night}`).not.toMatch(/\b(am|pm)\b/i);
  });
});
