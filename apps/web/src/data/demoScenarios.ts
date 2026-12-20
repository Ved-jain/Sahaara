import type { AirBaseline } from '../api/baseline';
import type { EnvironmentResponse, Language, VoiceResponse } from '../api/types';

export type DemoScenarioId = 'live' | 'dense_fog' | 'clear_sun';

export interface DemoBundle {
  demoNowMs: number;
  environment: EnvironmentResponse;
  voice: VoiceResponse;
  baseline: AirBaseline;
}

/**
 * Generates deterministic winter-morning simulation previews anchored to realistic morning hours
 * (06:30 IST for dense fog, 10:00 IST for clear winter sun) so reviewers testing at any time of
 * day see accurate morning timelines clearly labeled as simulated.
 */
export function buildDemoScenario(
  scenario: Exclude<DemoScenarioId, 'live'>,
  language: Language,
  referenceNowMs = Date.now(),
): DemoBundle {
  const refDate = new Date(referenceNowMs);
  const utcDayMidnight = Date.UTC(
    refDate.getUTCFullYear(),
    refDate.getUTCMonth(),
    refDate.getUTCDate(),
    0,
    0,
    0,
  );
  // 01:00 UTC == 06:30 IST; 04:30 UTC == 10:00 IST
  const baseHourMs =
    scenario === 'dense_fog'
      ? utcDayMidnight + 1 * 3_600_000
      : utcDayMidnight + 4.5 * 3_600_000;
  const demoNowMs = baseHourMs + 60_000;
  const h = (offsetHours: number) => new Date(baseHourMs + offsetHours * 3_600_000).toISOString();
  const nowIso = new Date(demoNowMs).toISOString();

  if (scenario === 'dense_fog') {
    const hours = [
      {
        validAt: h(0),
        temperatureC: 8,
        humidityPct: 94,
        dewPointC: 7.2,
        windKmh: 3,
        visibilityM: 180,
        weatherCode: 45,
        usAqi: 138,
        pm25UgM3: 50.4,
        pm10UgM3: 72,
        daylight: true,
      },
      {
        validAt: h(1),
        temperatureC: 10,
        humidityPct: 88,
        dewPointC: 8.1,
        windKmh: 4,
        visibilityM: 420,
        weatherCode: 45,
        usAqi: 112,
        pm25UgM3: 40.1,
        pm10UgM3: 58,
        daylight: true,
      },
      {
        validAt: h(2),
        temperatureC: 13,
        humidityPct: 76,
        dewPointC: 8.5,
        windKmh: 6,
        visibilityM: 880,
        weatherCode: 2,
        usAqi: 72,
        pm25UgM3: 22.3,
        pm10UgM3: 34,
        daylight: true,
      },
      {
        validAt: h(3),
        temperatureC: 16,
        humidityPct: 60,
        dewPointC: 8.2,
        windKmh: 8,
        visibilityM: 2600,
        weatherCode: 0,
        usAqi: 46,
        pm25UgM3: 13.8,
        pm10UgM3: 24,
        daylight: true,
      },
      {
        validAt: h(4),
        temperatureC: 18,
        humidityPct: 54,
        dewPointC: 8.4,
        windKmh: 9,
        visibilityM: 3200,
        weatherCode: 0,
        usAqi: 44,
        pm25UgM3: 12.6,
        pm10UgM3: 21,
        daylight: true,
      },
      {
        validAt: h(5),
        temperatureC: 19,
        humidityPct: 52,
        dewPointC: 8.5,
        windKmh: 8,
        visibilityM: 3100,
        weatherCode: 1,
        usAqi: 49,
        pm25UgM3: 14.5,
        pm10UgM3: 25,
        daylight: true,
      },
    ];

    return {
      demoNowMs,
      environment: {
        snapshot: {
          mode: 'simulated',
          locationLabel: 'Demo · Lodhi Road (6:30 AM fog simulation)',
          cellKey: '28.6,77.2',
          weatherFetchedAt: nowIso,
          airFetchedAt: nowIso,
          hours,
          sources: ['Simulated winter fog scenario (demo preview)'],
          limitations: ['Simulated demo preview — switch back to Live weather for real readings.'],
        },
        current: hours[0] ?? null,
        advisory: {
          status: 'consider_later',
          reasons: [
            { code: 'LOW_VISIBILITY', severity: 'adverse', value: 180, unit: 'm' },
            { code: 'HIGH_AQI', severity: 'adverse', value: 138, unit: 'US AQI' },
          ],
          validAt: h(0),
          mode: 'simulated',
          ruleVersion: 'v1',
        },
        window: {
          status: 'FOUND',
          start: h(3),
          end: new Date(baseHourMs + 3.5 * 3_600_000).toISOString(),
          runStart: h(3),
          runEnd: h(6),
          evaluatedAt: nowIso,
          mode: 'simulated',
          ruleVersion: 'v1',
          reasons: [{ code: 'CONTIGUOUS_FAVOURABLE_DAYLIGHT_HOURS', severity: 'info' }],
        },
        relativeForecast: null,
        voiceTemplateId: 'consider_later',
      },
      voice: {
        status: 'unavailable',
        text:
          language === 'hi'
            ? 'बाहर घना कोहरा है और रास्ता लगभग 180 मीटर तक ही साफ़ दिख रहा है। अभी तीन घंटे रुककर धूप निकलने के बाद सैर पर जाना बेहतर रहेगा।'
            : 'Dense fog limits sightlines to about 180 metres and morning air is heavy. Waiting around three hours until sunlight clears the mist looks much better.',
        audioUrl: null,
        expiresAt: null,
      },
      baseline: {
        cellKey: '28.6,77.2',
        fetchedAt: nowIso,
        sampleHours: 336,
        avg14dAqi: 175,
        min14dAqi: 112,
        max14dAqi: 248,
        sameHourAvg14dAqi: 184,
        todayAvgAqi: 142,
        avg14dPm25: 62.4,
      },
    };
  }

  const clearHours = [0, 1, 2, 3, 4, 5].map(offset => ({
    validAt: h(offset),
    temperatureC: 17 + Math.min(3, offset),
    humidityPct: 54 - offset * 2,
    dewPointC: 8,
    windKmh: 7,
    visibilityM: 3200 + offset * 200,
    weatherCode: 0,
    usAqi: 42 + offset * 2,
    pm25UgM3: 11.4,
    pm10UgM3: 20.1,
    daylight: true,
  }));

  return {
    demoNowMs,
    environment: {
      snapshot: {
        mode: 'simulated',
        locationLabel: 'Demo · Clear Winter Morning (10:00 AM)',
        cellKey: '28.6,77.2',
        weatherFetchedAt: nowIso,
        airFetchedAt: nowIso,
        hours: clearHours,
        sources: ['Simulated clear morning scenario (demo preview)'],
        limitations: ['Simulated demo preview — switch back to Live weather for real readings.'],
      },
      current: clearHours[0] ?? null,
      advisory: {
        status: 'favourable',
        reasons: [
          { code: 'FAVOURABLE_VISIBILITY', severity: 'info', value: 3200, unit: 'm' },
          { code: 'FAVOURABLE_AQI', severity: 'info', value: 42, unit: 'US AQI' },
        ],
        validAt: h(0),
        mode: 'simulated',
        ruleVersion: 'v1',
      },
      window: {
        status: 'FOUND',
        start: h(0),
        end: new Date(baseHourMs + 0.5 * 3_600_000).toISOString(),
        runStart: h(0),
        runEnd: h(6),
        evaluatedAt: nowIso,
        mode: 'simulated',
        ruleVersion: 'v1',
        reasons: [{ code: 'CONTIGUOUS_FAVOURABLE_DAYLIGHT_HOURS', severity: 'info' }],
      },
      relativeForecast: null,
      voiceTemplateId: 'favourable',
    },
    voice: {
      status: 'unavailable',
      text:
        language === 'hi'
          ? 'धूप खिली है, रास्ता साफ़ दिख रहा है और हवा भी हल्की व साफ़ है। अपनी रफ़्तार से सैर पर निकलने का अच्छा समय है।'
          : 'Morning sunlight is clear with open sightlines and cleaner air. This looks like a comfortable time for your walk.',
      audioUrl: null,
      expiresAt: null,
    },
    baseline: {
      cellKey: '28.6,77.2',
      fetchedAt: nowIso,
      sampleHours: 336,
      avg14dAqi: 158,
      min14dAqi: 38,
      max14dAqi: 210,
      sameHourAvg14dAqi: 162,
      todayAvgAqi: 78,
      avg14dPm25: 34.5,
    },
  };
}
