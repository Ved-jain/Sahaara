import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AirBaseline } from '../api/baseline';
import { ApiClientError, type SahaaraApiClient } from '../api/client';
import type {
  AdvisoryStatus,
  EnvironmentResponse,
  Language,
  Preferences,
  PreferencesPatch,
  VoiceResponse,
  VoiceTemplateId,
} from '../api/types';
import { App } from '../App';
import { clearVoicePackCache } from '../utils/voicePackStore';

function makePreferences(overrides: Partial<Preferences> = {}): Preferences {
  return {
    version: 0,
    language: 'hi',
    location: null,
    timeZone: 'Asia/Kolkata',
    start: '06:00',
    end: '12:00',
    durationMinutes: 30,
    comfort: null,
    ...overrides,
  };
}

function makeEnvironment(overrides: Partial<EnvironmentResponse> = {}): EnvironmentResponse {
  const now = Date.now();
  const recent = new Date(now - 10 * 60_000).toISOString();
  const validAt = new Date(Math.floor(now / 3_600_000) * 3_600_000).toISOString();
  return {
    snapshot: {
      mode: 'live',
      locationLabel: '28.6,77.2',
      cellKey: '28.6,77.2',
      weatherFetchedAt: recent,
      airFetchedAt: recent,
      hours: [],
      sources: ['Open-Meteo Weather API', 'Open-Meteo Air Quality API'],
      limitations: ['Forecasts for an approximate area.'],
    },
    current: {
      validAt,
      temperatureC: 16,
      humidityPct: 58,
      dewPointC: 8,
      windKmh: 7,
      visibilityM: 2500,
      weatherCode: 0,
      usAqi: 42,
      pm25UgM3: 11.2,
      pm10UgM3: 18.4,
      daylight: true,
    },
    advisory: {
      status: 'favourable',
      reasons: [
        { code: 'FAVOURABLE_VISIBILITY', severity: 'info', value: 2500, unit: 'm' },
        { code: 'FAVOURABLE_AQI', severity: 'info', value: 42, unit: 'US AQI' },
      ],
      validAt,
      mode: 'live',
      ruleVersion: 'v1',
    },
    window: {
      status: 'FOUND',
      start: '2026-12-17T04:30:00.000Z',
      end: '2026-12-17T05:00:00.000Z',
      runStart: '2026-12-17T04:00:00.000Z',
      runEnd: '2026-12-17T06:00:00.000Z',
      evaluatedAt: recent,
      mode: 'live',
      ruleVersion: 'v1',
      reasons: [{ code: 'CONTIGUOUS_FAVOURABLE_DAYLIGHT_HOURS', severity: 'info' }],
    },
    voiceTemplateId: 'favourable',
    ...overrides,
  };
}

function createMockClient(config: {
  initialPrefs?: Preferences;
  environment?: EnvironmentResponse | (() => Promise<EnvironmentResponse>);
  voice?: (templateId: VoiceTemplateId, lang: Language) => Promise<VoiceResponse>;
} = {}) {
  let prefs = config.initialPrefs ?? makePreferences();

  const client: SahaaraApiClient = {
    baseUrl: 'http://localhost:3001/v1',
    getSession: () => null,
    clearSession: () => undefined,
    familyRequest: vi.fn(async () => { throw new Error("No family fixture"); }),
    sendWalkFix: vi.fn(async () => undefined),
    getPreferences: vi.fn(async () => prefs),
    updatePreferences: vi.fn(async (patch: PreferencesPatch) => {
      prefs = {
        ...prefs,
        ...patch,
        version: prefs.version + 1,
      };
      return prefs;
    }),
    getEnvironment: vi.fn(async () => {
      if (typeof config.environment === 'function') {
        return config.environment();
      }
      return config.environment ?? makeEnvironment();
    }),
    getVoice: vi.fn(async (templateId: VoiceTemplateId, lang: Language): Promise<VoiceResponse> => {
      if (config.voice) return config.voice(templateId, lang);
      return {
        status: 'available',
        text:
          lang === 'hi'
            ? 'सैर के लिए मौसम और हवा का अनुमान अनुकूल है।'
            : 'The forecast looks more favourable for walking.',
        audioUrl: 'https://audio.example.test/clip.mp3',
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
      };
    }),
    getApnapanStatus: vi.fn(async () => ({
      configured: true,
      canClone: true,
      tier: 'starter',
      voices: [{ voiceId: 'EXAVITQu4vr4xnSDxMaL', name: 'Sarah', category: 'premade' }],
    })),
    claimApnapanShareCode: vi.fn(async () => ({
      configured: true,
      canClone: true,
      tier: 'custom',
      voices: [],
      sharedVoice: { voiceId: 'cb_shared_1', speakerName: 'Ved' },
    })),
    cloneApnapanVoice: vi.fn(async (_sample: Blob, speakerName: string) => ({
      voiceId: 'voice_clone_mock_1',
      speakerName,
      shareCode: 'A1B2C3',
    })),
    speakApnapan: vi.fn(async () => ({
      audioBase64: btoa('ID3-mock-audio'),
      contentType: 'audio/mpeg',
    })),
  };

  return client;
}

describe('Sahaara App', () => {
  beforeEach(async () => {
    await clearVoicePackCache();
    Object.defineProperty(HTMLMediaElement.prototype, 'play', {
      configurable: true,
      value: vi.fn().mockResolvedValue(undefined),
    });
    Object.defineProperty(HTMLMediaElement.prototype, 'pause', {
      configurable: true,
      value: vi.fn(),
    });
  });

  it('guides first-time location selection, switches Hindi/English, and plays voice audio', async () => {
    const user = userEvent.setup();
    const client = createMockClient();

    render(<App apiClient={client} fetchBaseline={async () => null} />);

    // First-run location picker appears in Hindi by default
    expect(await screen.findByText('अपना शहर या इलाका चुनें')).toBeInTheDocument();

    // Tap New Delhi preset
    await user.click(screen.getByRole('button', { name: /नई दिल्ली/i }));

    // Advisory, walking window, and Hindi audio appear cleanly without raw metric clutter
    expect(await screen.findByText('अभी सैर पर जाएं')).toBeInTheDocument();
    expect(screen.getByText('आज सैर का बेहतर समय')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /अधिक मौसम डेटा/i }));
    expect(screen.getByText('2.5 किमी')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
    expect(screen.getByText('58 %')).toBeInTheDocument();

    const listenBtn = await screen.findByRole('button', { name: /सलाह सुनें/i });
    await user.click(listenBtn);
    expect(screen.getByRole('button', { name: /रोकें/i })).toHaveAttribute('aria-pressed', 'true');

    // Switch to English
    await user.click(screen.getByRole('button', { name: 'English' }));
    expect(await screen.findByText('Walk now')).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');
    expect(
      await screen.findByText('The forecast looks more favourable for walking.'),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/10:00 am – 10:30 am/i).length).toBeGreaterThan(0);
  });

  it('preserves valid zeroes across temperature, visibility, AQI, and humidity', async () => {
    const user = userEvent.setup();
    const env = makeEnvironment({
      current: {
        validAt: new Date().toISOString(),
        temperatureC: 0,
        humidityPct: 0,
        dewPointC: 0,
        windKmh: 0,
        visibilityM: 0,
        weatherCode: 45,
        usAqi: 0,
        pm25UgM3: 0,
        pm10UgM3: 0,
        daylight: true,
      },
      advisory: {
        status: 'consider_later',
        reasons: [{ code: 'LOW_VISIBILITY', severity: 'adverse', value: 0, unit: 'm' }],
        validAt: new Date().toISOString(),
        mode: 'live',
        ruleVersion: 'v1',
      },
      voiceTemplateId: 'consider_later',
    });

    const client = createMockClient({
      initialPrefs: makePreferences({ language: 'en', location: { lat: 28.6, lon: 77.2 } }),
      environment: env,
    });

    render(<App apiClient={client} fetchBaseline={async () => null} />);

    expect(await screen.findByText('Wait for later')).toBeInTheDocument();
    expect(screen.getByText(/Walk after 10:00 am/i)).toBeInTheDocument();
    expect(screen.getByText(/wear a warm jacket, cap, and muffler/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /More weather details/i }));
    expect(screen.getByText('0 m')).toBeInTheDocument();
    expect(screen.getByText('0 %')).toBeInTheDocument();
    expect(screen.getByText('0')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /View data sources & technical details/i }));
    expect(screen.getByText('0 km/h')).toBeInTheDocument();
  });

  it.each<[AdvisoryStatus, string]>([
    ['favourable', 'Walk now'],
    ['caution', 'Be careful'],
    ['consider_later', 'Wait for later'],
    ['uncertain', 'Wait — check outside first'],
  ])('renders %s advisory state with plain language and no safety guarantee', async (status, headline) => {
    const env = makeEnvironment({
      advisory: {
        status,
        reasons: [{ code: 'FORECAST_WEATHER_CODE', severity: 'info', value: 3 }],
        validAt: new Date().toISOString(),
        mode: 'live',
        ruleVersion: 'v1',
      },
      voiceTemplateId: status,
    });

    const client = createMockClient({
      initialPrefs: makePreferences({ language: 'en', location: { lat: 28.6, lon: 77.2 } }),
      environment: env,
    });

    render(<App apiClient={client} fetchBaseline={async () => null} />);
    expect(await screen.findByText(headline)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/\bsafe to walk\b/i);
  });

  it('handles NO_FAVOURABLE_WINDOW, stale sources (>90 min), partial sources, and local unavailable audio', async () => {
    const staleWeather = new Date(Date.now() - 110 * 60_000).toISOString();
    const env = makeEnvironment({
      snapshot: {
        mode: 'live',
        locationLabel: '28.6,77.2',
        cellKey: '28.6,77.2',
        weatherFetchedAt: staleWeather,
        airFetchedAt: null,
        hours: [],
        sources: ['Open-Meteo Weather API'],
        limitations: ['Forecasts for an approximate area.'],
      },
      current: null,
      advisory: {
        status: 'uncertain',
        reasons: [
          { code: 'VISIBILITY_STALE', severity: 'unknown' },
          { code: 'AQI_UNAVAILABLE', severity: 'unknown' },
        ],
        validAt: new Date().toISOString(),
        mode: 'live',
        ruleVersion: 'v1',
      },
      window: {
        status: 'NO_FAVOURABLE_WINDOW',
        evaluatedAt: new Date().toISOString(),
        mode: 'live',
        ruleVersion: 'v1',
        reasons: [
          { code: 'NO_CONTIGUOUS_FAVOURABLE_DAYLIGHT_HOURS_WITHIN_PREFERENCES', severity: 'info' },
        ],
      },
      voiceTemplateId: 'uncertain',
    });

    const client = createMockClient({
      initialPrefs: makePreferences({ language: 'en', location: { lat: 28.6, lon: 77.2 } }),
      environment: env,
      voice: async () => ({
        status: 'unavailable',
        text: 'Some forecast information is unavailable, so we cannot suggest conditions are favourable.',
        audioUrl: null,
        expiresAt: null,
      }),
    });

    render(<App apiClient={client} fetchBaseline={async () => null} />);

    expect(await screen.findByText('No completely clear window in your chosen hours')).toBeInTheDocument();
    expect(screen.getByText(/One or more sources are over 90 minutes old/i)).toBeInTheDocument();
    expect(screen.getByText(/Only one environmental source responded/i)).toBeInTheDocument();
    // Voice text remains visible and no broken play button appears when audioUrl is null
    expect(
      screen.getByText(/Some forecast information is unavailable, so we cannot suggest/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Listen to advisory/i })).not.toBeInTheDocument();
  });

  it('recovers gracefully from 503 forecast outage and audio playback error', async () => {
    const user = userEvent.setup();
    let failEnv = true;
    Object.defineProperty(HTMLMediaElement.prototype, 'play', {
      configurable: true,
      value: vi.fn().mockRejectedValue(new Error('Audio blocked')),
    });

    const client = createMockClient({
      initialPrefs: makePreferences({ language: 'en', location: { lat: 28.6, lon: 77.2 } }),
      environment: async () => {
        if (failEnv) {
          throw new ApiClientError(503, 'FORECAST_UNAVAILABLE', 'Unavailable');
        }
        return makeEnvironment();
      },
    });

    render(<App apiClient={client} fetchBaseline={async () => null} />);

    expect(
      await screen.findByText(/Weather and air-quality sources are temporarily unavailable/i),
    ).toBeInTheDocument();

    failEnv = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Walk now')).toBeInTheDocument();
    const playBtn = await screen.findByRole('button', { name: /Listen to advisory/i });
    await user.click(playBtn);

    expect(await screen.findByText(/Audio could not play/i)).toBeInTheDocument();
    expect(
      screen.getByText('The forecast looks more favourable for walking.'),
    ).toBeInTheDocument();
  });

  it('allows retrying when fetching voice text fails and tolerates slight device clock lag', async () => {
    const user = userEvent.setup();
    let failVoice = true;
    const slightlyAhead = new Date(Date.now() + 20_000).toISOString();
    const env = makeEnvironment({
      snapshot: {
        mode: 'live',
        locationLabel: '28.6,77.2',
        cellKey: '28.6,77.2',
        weatherFetchedAt: slightlyAhead,
        airFetchedAt: slightlyAhead,
        hours: [],
        sources: ['Open-Meteo Weather API'],
        limitations: [],
      },
    });

    const client = createMockClient({
      initialPrefs: makePreferences({ language: 'en', location: { lat: 28.6, lon: 77.2 } }),
      environment: env,
      voice: async () => {
        if (failVoice) {
          throw new ApiClientError(500, 'INTERNAL_ERROR', 'Voice failed transiently');
        }
        return {
          status: 'unavailable',
          text: 'Recovered guidance text.',
          audioUrl: null,
          expiresAt: null,
        };
      },
    });

    render(<App apiClient={client} fetchBaseline={async () => null} />);

    expect(await screen.findByText('Voice failed transiently')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /More weather details/i }));
    await user.click(screen.getByRole('button', { name: /View data sources & technical details/i }));
    expect(screen.getAllByText('Fresh')).toHaveLength(2);

    failVoice = false;
    await user.click(screen.getByRole('button', { name: 'Retry audio' }));
    expect(await screen.findByText('Recovered guidance text.')).toBeInTheDocument();
  });

  it('renders upcoming hourly outlook strip and highlights the suggested walk window', async () => {
    const baseHourMs = Math.floor(Date.now() / 3_600_000) * 3_600_000;
    const h = (offset: number) => new Date(baseHourMs + offset * 3_600_000).toISOString();
    const env = makeEnvironment({
      snapshot: {
        mode: 'live',
        locationLabel: '28.6,77.2',
        cellKey: '28.6,77.2',
        weatherFetchedAt: new Date(baseHourMs).toISOString(),
        airFetchedAt: new Date(baseHourMs).toISOString(),
        hours: [
          {
            validAt: h(0),
            temperatureC: 11,
            humidityPct: 82,
            dewPointC: 8,
            windKmh: 4,
            visibilityM: 350,
            weatherCode: 45,
            usAqi: 130,
            pm25UgM3: 48,
            pm10UgM3: 62,
            daylight: true,
          },
          {
            validAt: h(1),
            temperatureC: 14,
            humidityPct: 70,
            dewPointC: 7,
            windKmh: 5,
            visibilityM: 750,
            weatherCode: 2,
            usAqi: 65,
            pm25UgM3: 24,
            pm10UgM3: 32,
            daylight: true,
          },
          {
            validAt: h(2),
            temperatureC: 18,
            humidityPct: 55,
            dewPointC: 7,
            windKmh: 6,
            visibilityM: 2200,
            weatherCode: 0,
            usAqi: 38,
            pm25UgM3: 12,
            pm10UgM3: 19,
            daylight: true,
          },
        ],
        sources: ['Open-Meteo Weather API'],
        limitations: [],
      },
      advisory: {
        status: 'consider_later',
        reasons: [{ code: 'LOW_VISIBILITY', severity: 'adverse', value: 350, unit: 'm' }],
        validAt: h(0),
        mode: 'live',
        ruleVersion: 'v1',
      },
      window: {
        status: 'FOUND',
        start: h(2),
        end: new Date(baseHourMs + 2.5 * 3_600_000).toISOString(),
        runStart: h(2),
        runEnd: h(4),
        evaluatedAt: new Date(baseHourMs).toISOString(),
        mode: 'live',
        ruleVersion: 'v1',
        reasons: [{ code: 'CONTIGUOUS_FAVOURABLE_DAYLIGHT_HOURS', severity: 'info' }],
      },
      voiceTemplateId: 'consider_later',
    });

    const client = createMockClient({
      initialPrefs: makePreferences({ language: 'en', location: { lat: 28.6, lon: 77.2 } }),
      environment: env,
    });

    const user = userEvent.setup();
    render(<App apiClient={client} fetchBaseline={async () => null} />);

    expect(await screen.findByText('Wait for later')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /More weather details/i }));
    expect(await screen.findByText('Next hours ahead')).toBeInTheDocument();
    expect(screen.getByText('14 °C')).toBeInTheDocument();
    expect(screen.getByText('18 °C')).toBeInTheDocument();
    expect(screen.getByText('Best')).toBeInTheDocument();
  });

  it('displays 14-day local AQI comparison and clearest daylight hour under NO_FAVOURABLE_WINDOW', async () => {
    const baseHourMs = Math.floor(Date.now() / 3_600_000) * 3_600_000;
    const h = (offset: number) => new Date(baseHourMs + offset * 3_600_000).toISOString();
    const baseline: AirBaseline = {
      cellKey: '28.6,77.2',
      fetchedAt: new Date(baseHourMs).toISOString(),
      sampleHours: 336,
      avg14dAqi: 185,
      min14dAqi: 120,
      max14dAqi: 265,
      sameHourAvg14dAqi: 192,
      todayAvgAqi: 155,
      avg14dPm25: 88.2,
    };

    const env = makeEnvironment({
      snapshot: {
        mode: 'live',
        locationLabel: '28.6,77.2',
        cellKey: '28.6,77.2',
        weatherFetchedAt: new Date(baseHourMs).toISOString(),
        airFetchedAt: new Date(baseHourMs).toISOString(),
        hours: [
          {
            validAt: h(0),
            temperatureC: 16,
            humidityPct: 60,
            dewPointC: 8,
            windKmh: 5,
            visibilityM: 2500,
            weatherCode: 1,
            usAqi: 138,
            pm25UgM3: 50,
            pm10UgM3: 70,
            daylight: true,
          },
          {
            validAt: h(1),
            temperatureC: 19,
            humidityPct: 50,
            dewPointC: 8,
            windKmh: 8,
            visibilityM: 4200,
            weatherCode: 0,
            usAqi: 126,
            pm25UgM3: 44,
            pm10UgM3: 60,
            daylight: true,
          },
        ],
        sources: ['Open-Meteo Weather API'],
        limitations: [],
      },
      current: {
        validAt: h(0),
        temperatureC: 16,
        humidityPct: 60,
        dewPointC: 8,
        windKmh: 5,
        visibilityM: 2500,
        weatherCode: 1,
        usAqi: 138,
        pm25UgM3: 50,
        pm10UgM3: 70,
        daylight: true,
      },
      advisory: {
        status: 'consider_later',
        reasons: [{ code: 'HIGH_AQI', severity: 'adverse', value: 138, unit: 'US AQI' }],
        validAt: h(0),
        mode: 'live',
        ruleVersion: 'v1',
      },
      window: {
        status: 'NO_FAVOURABLE_WINDOW',
        evaluatedAt: new Date(baseHourMs).toISOString(),
        mode: 'live',
        ruleVersion: 'v1',
        reasons: [
          { code: 'NO_CONTIGUOUS_FAVOURABLE_DAYLIGHT_HOURS_WITHIN_PREFERENCES', severity: 'info' },
        ],
      },
      voiceTemplateId: 'consider_later',
    });

    const client = createMockClient({
      initialPrefs: makePreferences({ language: 'en', location: { lat: 28.6, lon: 77.2 } }),
      environment: env,
    });

    const user = userEvent.setup();
    render(<App apiClient={client} fetchBaseline={async () => baseline} />);

    expect(await screen.findByText(/15-minute walk inside your home/i)).toBeInTheDocument();
    expect(screen.getByText(/Cleaner option later/i)).toBeInTheDocument();
    expect(screen.getByText(/126 US AQI/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /More weather details/i }));
    expect(
      await screen.findByText(/47 points cleaner than 14-day average/i),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /View data sources & technical details/i }));
    expect(await screen.findByText('14-day local AQI baseline')).toBeInTheDocument();
    expect(screen.getByText('Cleaner than usual')).toBeInTheDocument();
    expect(screen.getByText('185')).toBeInTheDocument();
    expect(screen.getByText('192')).toBeInTheDocument();
    expect(screen.getByText('155')).toBeInTheDocument();
    expect(screen.getByText('120–265')).toBeInTheDocument();
  });

  it('validates and saves walking preferences including comfort temperature range', async () => {
    const user = userEvent.setup();
    const client = createMockClient({
      initialPrefs: makePreferences({ language: 'en', location: { lat: 28.6, lon: 77.2 } }),
    });

    render(<App apiClient={client} fetchBaseline={async () => null} />);

    await screen.findByText('Walk now');
    await user.click(screen.getByRole('button', { name: /Change walking hours/i }));

    const startInput = screen.getByLabelText('Earliest start');
    const endInput = screen.getByLabelText('Latest end');
    await user.clear(startInput);
    await user.type(startInput, '14:00');
    await user.clear(endInput);
    await user.type(endInput, '10:00');

    await user.click(screen.getByRole('button', { name: 'Save preferences' }));
    expect(
      await screen.findByText('Earliest start time must be earlier than latest end time.'),
    ).toBeInTheDocument();

    await user.clear(startInput);
    await user.type(startInput, '07:00');
    await user.clear(endInput);
    await user.type(endInput, '11:30');
    await user.click(screen.getByRole('checkbox', { name: /Set preferred temperature range/i }));
    await user.click(screen.getByRole('button', { name: 'Save preferences' }));

    await waitFor(() => {
      expect(client.updatePreferences).toHaveBeenCalledWith(
        {
          start: '07:00',
          end: '11:30',
          durationMinutes: 30,
          timeZone: 'Asia/Kolkata',
          comfort: { minC: 10, maxC: 28 },
        },
        0,
      );
    });
    expect(
      await screen.findByText('Preferences saved and forecast updated.'),
    ).toBeInTheDocument();
  });

  it('switches across Today, My Walk, Family, and Settings tabs with auto-vanish Apnapan onboarding', async () => {
    const user = userEvent.setup();
    const client = createMockClient({
      initialPrefs: makePreferences({ language: 'en', location: { lat: 28.6, lon: 77.2 } }),
    });

    render(<App apiClient={client} fetchBaseline={async () => null} />);
    expect(await screen.findByText('Walk now')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'My Walk' }));
    expect(await screen.findByRole('button', { name: 'Save where I am as my park' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Family' }));
    expect(await screen.findByText(/Apnapan — Loved One’s Voice/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage sharing' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Family dashboard' })).toBeInTheDocument();

    const nameInput = screen.getByLabelText('Your first name');
    await user.type(nameInput, 'Ved');
    await user.click(screen.getByRole('button', { name: 'Save & finish setup' }));

    // Recorder/onboarding vanishes once saved and moves to a concise summary + Settings link
    expect(screen.getByText('Apnapan voice is ready')).toBeInTheDocument();
    expect(screen.queryByLabelText('Your first name')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Change audio in Settings' }));
    expect(await screen.findByText('Change Apnapan Audio & AI Voice')).toBeInTheDocument();
    expect(screen.getByLabelText('Your first name')).toHaveValue('Ved');

    await user.click(screen.getByRole('button', { name: 'Today' }));
    expect(await screen.findByRole('button', { name: /Listen in Ved’s voice/i })).toBeInTheDocument();
    localStorage.clear();
  });

  it('switches into 6:30 AM dense fog demo from Settings and inspects details drawer', async () => {
    const user = userEvent.setup();
    const client = createMockClient({
      initialPrefs: makePreferences({ language: 'en', location: { lat: 28.6, lon: 77.2 } }),
    });

    render(<App apiClient={client} fetchBaseline={async () => null} />);
    expect(await screen.findByText('Walk now')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Settings' }));
    await user.click(screen.getByRole('button', { name: '6:30 AM · Dense fog' }));
    expect(
      await screen.findByText(/Simulated demo morning preview — not current live weather/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/wear a warm jacket, cap, and muffler/i)).toBeInTheDocument();
    expect(screen.getByText(/wear a mask if stepping outdoors/i)).toBeInTheDocument();
    expect(screen.getByText(/Walk after 9:30 am/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /More weather details/i }));
    expect(screen.getByText('180 m')).toBeInTheDocument();
    expect(screen.getByText(/Ground fog can thicken rapidly nearby/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Dense fog' }));
    expect(screen.getByText(/You noted "Dense fog" at/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Back to live weather' }));
    expect(await screen.findByText('Walk now')).toBeInTheDocument();
    localStorage.clear();
  });

  it('speaks guidance aloud via device speech synthesis when Polly audioUrl is null', async () => {
    const user = userEvent.setup();
    const speakMock = vi.fn();
    const cancelMock = vi.fn();
    class MockUtterance {
      text: string;
      lang = '';
      rate = 1;
      voice: SpeechSynthesisVoice | null = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }
    vi.stubGlobal('SpeechSynthesisUtterance', MockUtterance);
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        speak: speakMock,
        cancel: cancelMock,
        getVoices: () => [{ lang: 'hi-IN', localService: true }],
      },
    });

    try {
      const client = createMockClient({
        initialPrefs: makePreferences({ language: 'en', location: { lat: 28.6, lon: 77.2 } }),
        voice: async () => ({
          status: 'unavailable',
          text: 'Conditions look steady for a short morning walk.',
          audioUrl: null,
          expiresAt: null,
        }),
      });

      render(<App apiClient={client} fetchBaseline={async () => null} />);
      const listenButton = await screen.findByRole('button', { name: 'Listen to advisory' });
      await user.click(listenButton);

      expect(speakMock).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/Spoken aloud using your device voice/i)).toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
      delete (window as unknown as { speechSynthesis?: unknown }).speechSynthesis;
    }
  });

  it('clones uploaded Apnapan sample via backend and speaks daily guidance in cloned voice without browser API keys', async () => {
    const user = userEvent.setup();
    const origCreateObjectUrl = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const origRevokeObjectUrl = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:mock-cloned'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });

    try {
      const client = createMockClient({
        initialPrefs: makePreferences({ language: 'en', location: { lat: 28.6, lon: 77.2 } }),
      });

      render(<App apiClient={client} fetchBaseline={async () => null} />);
      expect(await screen.findByText('Walk now')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Family' }));
      expect(await screen.findByText(/Apnapan — Loved One’s Voice/i)).toBeInTheDocument();
      expect(screen.queryByLabelText(/ElevenLabs API Key/i)).not.toBeInTheDocument();

      const nameInput = screen.getByLabelText('Your first name');
      await user.type(nameInput, 'Ved');

      const uploadInput = document.getElementById('apnapan-audio-upload-onboarding') as HTMLInputElement;
      const sampleFile = new File(['mock-voice-data'], 'ved.webm', { type: 'audio/webm' });
      await user.upload(uploadInput, sampleFile);

      await waitFor(() => {
        expect(client.cloneApnapanVoice).toHaveBeenCalledWith(sampleFile, 'Ved');
      });
      expect(await screen.findByText('Apnapan voice is ready')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Today' }));
      const listenButton = await screen.findByRole('button', { name: /Listen in Ved’s voice/i });
      await user.click(listenButton);

      await waitFor(() => {
        expect(client.speakApnapan).toHaveBeenCalledWith(
          'voice_clone_mock_1',
          expect.stringMatching(/Hello, this is Ved\./),
          'en',
        );
      });
    } finally {
      if (origCreateObjectUrl) Object.defineProperty(URL, 'createObjectURL', origCreateObjectUrl);
      else delete (URL as unknown as { createObjectURL?: unknown }).createObjectURL;
      if (origRevokeObjectUrl) Object.defineProperty(URL, 'revokeObjectURL', origRevokeObjectUrl);
      else delete (URL as unknown as { revokeObjectURL?: unknown }).revokeObjectURL;
      localStorage.clear();
    }
  });

  it('uses premade ElevenLabs narrator voice cleanly when server tier is free (canClone: false)', async () => {
    const user = userEvent.setup();
    const origCreateObjectUrl = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const origRevokeObjectUrl = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:mock-narrator'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });

    try {
      const client = createMockClient({
        initialPrefs: makePreferences({ language: 'en', location: { lat: 28.6, lon: 77.2 } }),
      });
      client.getApnapanStatus = vi.fn(async () => ({
        configured: true,
        canClone: false,
        tier: 'free',
        voices: [{ voiceId: 'CwhRBWXzGAHq8TQ4Fs17', name: 'Roger', category: 'premade' }],
      }));

      render(<App apiClient={client} fetchBaseline={async () => null} />);
      expect(await screen.findByText('Walk now')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Family' }));
      expect(
        await screen.findByLabelText(/Choose AI voice for full weather forecast/i),
      ).toBeInTheDocument();

      await user.type(screen.getByLabelText('Your first name'), 'Ved');
      await user.click(screen.getByRole('button', { name: 'Use selected AI voice' }));

      expect(await screen.findByText('Apnapan voice is ready')).toBeInTheDocument();
      expect(client.cloneApnapanVoice).not.toHaveBeenCalled();

      await user.click(screen.getByRole('button', { name: 'Today' }));
      expect(screen.getByText('US AQI 42')).toBeInTheDocument();
      expect(screen.getByText('View 2.5 km')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Refresh' }));
      expect(client.getEnvironment).toHaveBeenLastCalledWith(undefined, { refresh: true });

      await user.click(await screen.findByRole('button', { name: /Listen in Ved’s voice/i }));

      await waitFor(() => {
        expect(client.speakApnapan).toHaveBeenCalledWith(
          'CwhRBWXzGAHq8TQ4Fs17',
          expect.stringMatching(/Hello, this is Ved\./),
          'en',
        );
      });
    } finally {
      if (origCreateObjectUrl) Object.defineProperty(URL, 'createObjectURL', origCreateObjectUrl);
      else delete (URL as unknown as { createObjectURL?: unknown }).createObjectURL;
      if (origRevokeObjectUrl) Object.defineProperty(URL, 'revokeObjectURL', origRevokeObjectUrl);
      else delete (URL as unknown as { revokeObjectURL?: unknown }).revokeObjectURL;
      localStorage.clear();
    }
  });

  it('claims a remote family voice share code, falls back gracefully when custom TTS fails, and resets stale audio on location changes', async () => {
    const user = userEvent.setup();
    const origCreateObjectUrl = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const origRevokeObjectUrl = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:mock-shared-audio'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });

    try {
      let currentEnv = makeEnvironment({
        current: {
          validAt: new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000).toISOString(),
          temperatureC: 8,
          humidityPct: 80,
          dewPointC: 6,
          windKmh: 3,
          visibilityM: 350,
          weatherCode: 45,
          usAqi: 165,
          pm25UgM3: 55,
          pm10UgM3: 80,
          daylight: true,
        },
        advisory: {
          status: 'consider_later',
          reasons: [{ code: 'LOW_VISIBILITY', severity: 'adverse', value: 350, unit: 'm' }],
          validAt: new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000).toISOString(),
          mode: 'live',
          ruleVersion: 'v1',
        },
        voiceTemplateId: 'consider_later',
      });
      const client = createMockClient({
        initialPrefs: makePreferences({ language: 'en', location: { lat: 28.6, lon: 77.2 } }),
        environment: async () => currentEnv,
      });

      render(<App apiClient={client} fetchBaseline={async () => null} />);
      expect(await screen.findByText('Wait for later')).toBeInTheDocument();
      expect(screen.getAllByText('Same weather area').length).toBeGreaterThan(0);

      await user.click(screen.getByRole('button', { name: 'Family' }));
      await user.type(screen.getByLabelText(/Have a voice share code/i), 'A1B2C3');
      await user.click(screen.getByRole('button', { name: 'Connect family voice' }));
      expect(await screen.findByText('Apnapan voice is ready')).toBeInTheDocument();
      expect(client.claimApnapanShareCode).toHaveBeenCalledWith('A1B2C3');

      // Editing display details in Settings preserves shareCode.
      await user.click(screen.getByRole('button', { name: 'Settings' }));
      expect(await screen.findByText('A1B2C3')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Save & finish setup' }));
      expect(await screen.findByText('A1B2C3')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Today' }));
      const listenBtn = await screen.findByRole('button', { name: /Listen in Ved’s voice/i });
      await user.click(listenBtn);
      await waitFor(() => {
        expect(client.speakApnapan).toHaveBeenCalledTimes(1);
      });

      // Switch to Settings -> clear sun demo (changes spokenCommandText); verify cached audio resets cleanly.
      currentEnv = makeEnvironment({
        current: {
          validAt: new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000).toISOString(),
          temperatureC: 22,
          humidityPct: 45,
          dewPointC: 8,
          windKmh: 5,
          visibilityM: 350,
          weatherCode: 45,
          usAqi: 165,
          pm25UgM3: 55,
          pm10UgM3: 80,
          daylight: true,
        },
        advisory: {
          status: 'consider_later',
          reasons: [{ code: 'LOW_VISIBILITY', severity: 'adverse', value: 350, unit: 'm' }],
          validAt: new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000).toISOString(),
          mode: 'live',
          ruleVersion: 'v1',
        },
        voiceTemplateId: 'consider_later',
      });
      await user.click(screen.getByRole('button', { name: 'Refresh' }));
      await waitFor(() => {
        expect(screen.queryByText(/wear a warm jacket/i)).not.toBeInTheDocument();
      });

      // Simulate GPU server offline -> Listen gracefully falls back to standard audioUrl instead of breaking.
      client.speakApnapan = vi.fn(async () => {
        throw new ApiClientError(502, 'APNAPAN_UPSTREAM_ERROR', 'GPU server offline');
      });
      await user.click(await screen.findByRole('button', { name: /Listen in Ved’s voice/i }));
      expect(await screen.findByText(/Custom voice server is unavailable right now/i)).toBeInTheDocument();
    } finally {
      if (origCreateObjectUrl) Object.defineProperty(URL, 'createObjectURL', origCreateObjectUrl);
      else delete (URL as unknown as { createObjectURL?: unknown }).createObjectURL;
      if (origRevokeObjectUrl) Object.defineProperty(URL, 'revokeObjectURL', origRevokeObjectUrl);
      else delete (URL as unknown as { revokeObjectURL?: unknown }).revokeObjectURL;
      localStorage.clear();
    }
  });

  it('builds a permanent 9-clip Voice Pack and replays cloned Voice Pack offline when server is unavailable', async () => {
    const user = userEvent.setup();
    const origCreateObjectUrl = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const origRevokeObjectUrl = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:mock-pack-clip'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });

    try {
      const client = createMockClient({
        initialPrefs: makePreferences({ language: 'en', location: { lat: 28.6, lon: 77.2 } }),
      });

      render(<App apiClient={client} fetchBaseline={async () => null} />);
      expect(await screen.findByText('Walk now')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Family' }));
      await user.type(screen.getByLabelText(/Have a voice share code/i), 'A1B2C3');
      await user.click(screen.getByRole('button', { name: 'Connect family voice' }));
      expect(await screen.findByText('0 / 9 alert & weather clips stored permanently — plays in this voice everywhere.')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Save full 9-clip permanent voice pack' }));
      await waitFor(() => {
        expect(screen.getByText('9 / 9 alert & weather clips stored permanently — plays in this voice everywhere.')).toBeInTheDocument();
      });

      // Even if live GPU/API goes offline later, Today plays the saved cloned Voice Pack seamlessly.
      client.speakApnapan = vi.fn(async () => {
        throw new ApiClientError(502, 'APNAPAN_UPSTREAM_ERROR', 'GPU server offline');
      });
      await user.click(screen.getByRole('button', { name: 'Today' }));
      expect(screen.getByText('US AQI 42')).toBeInTheDocument();
      expect(screen.getByText('View 2.5 km')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Refresh' }));
      expect(client.getEnvironment).toHaveBeenLastCalledWith(undefined, { refresh: true });

      await user.click(await screen.findByRole('button', { name: /Listen in Ved’s voice/i }));

      await waitFor(() => {
        expect(screen.getByText(/Speaking full forecast in your cloned Apnapan voice/i)).toBeInTheDocument();
      });
      expect(screen.queryByText(/Custom voice server is unavailable right now/i)).not.toBeInTheDocument();
    } finally {
      if (origCreateObjectUrl) Object.defineProperty(URL, 'createObjectURL', origCreateObjectUrl);
      else delete (URL as unknown as { createObjectURL?: unknown }).createObjectURL;
      if (origRevokeObjectUrl) Object.defineProperty(URL, 'revokeObjectURL', origRevokeObjectUrl);
      else delete (URL as unknown as { revokeObjectURL?: unknown }).revokeObjectURL;
      localStorage.clear();
    }
  });
});
