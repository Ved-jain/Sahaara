import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearBaselineCache,
  compareAqiToBaseline,
  fetchAirQualityBaseline,
  parseAirBaselinePayload,
} from '../api/baseline';

describe('air quality 14-day baseline', () => {
  beforeEach(() => {
    clearBaselineCache();
  });

  it('computes 14-day average, same-hour average, and today average in user timezone', () => {
    const nowMs = Date.parse('2026-12-17T06:00:00.000Z'); // 11:30 IST
    const times = [
      '2026-12-15T06:00',
      '2026-12-16T06:00',
      '2026-12-16T12:00',
      '2026-12-17T06:00',
      '2026-12-17T12:00', // future relative to nowMs
    ];
    const payload = {
      hourly: {
        time: times,
        us_aqi: [140, 160, 120, 200, 90],
        pm2_5: [55, 65, 45, 75, 30],
      },
    };

    const baseline = parseAirBaselinePayload(payload, '28.6,77.2', 'Asia/Kolkata', nowMs);
    expect(baseline).not.toBeNull();
    // Historical hours <= 06:00Z on Dec 17: [140, 160, 120, 200] -> avg 155
    expect(baseline?.sampleHours).toBe(4);
    expect(baseline?.avg14dAqi).toBe(155);
    expect(baseline?.min14dAqi).toBe(120);
    expect(baseline?.max14dAqi).toBe(200);
    // Same local hour (11:30 IST -> hour 11 from 06:00Z): [140, 160, 200] -> avg 167
    expect(baseline?.sameHourAvg14dAqi).toBe(167);
    // Today in Asia/Kolkata (Dec 17): 06:00Z (200) and 12:00Z (90) -> avg 145
    expect(baseline?.todayAvgAqi).toBe(145);
    expect(baseline?.avg14dPm25).toBe(60);
  });

  it('classifies current AQI relative to 14-day local average', () => {
    expect(compareAqiToBaseline(135, 180)).toEqual({
      deltaAqi: -45,
      deltaPct: -25,
      band: 'better',
    });
    expect(compareAqiToBaseline(175, 180)).toEqual({
      deltaAqi: -5,
      deltaPct: -3,
      band: 'typical',
    });
    expect(compareAqiToBaseline(225, 180)).toEqual({
      deltaAqi: 45,
      deltaPct: 25,
      band: 'worse',
    });
  });

  it('caches Open-Meteo baseline fetches per coarse cell and degrades cleanly on error', async () => {
    const nowMs = Date.parse('2026-12-17T06:00:00.000Z');
    const fetcher = vi.fn<typeof fetch>(async () =>
      Response.json({
        hourly: {
          time: ['2026-12-17T06:00'],
          us_aqi: [150],
          pm2_5: [60],
        },
      }),
    );

    const first = await fetchAirQualityBaseline({ lat: 28.613, lon: 77.211 }, 'Asia/Kolkata', {
      fetcher,
      now: () => nowMs,
    });
    const second = await fetchAirQualityBaseline({ lat: 28.59, lon: 77.19 }, 'Asia/Kolkata', {
      fetcher,
      now: () => nowMs + 60_000,
    });

    expect(first?.avg14dAqi).toBe(150);
    expect(second?.avg14dAqi).toBe(150);
    expect(fetcher).toHaveBeenCalledTimes(1);

    clearBaselineCache();
    const failed = await fetchAirQualityBaseline({ lat: 19.1, lon: 72.9 }, 'Asia/Kolkata', {
      fetcher: async () => new Response('', { status: 500 }),
      now: () => nowMs,
    });
    expect(failed).toBeNull();
  });
});
