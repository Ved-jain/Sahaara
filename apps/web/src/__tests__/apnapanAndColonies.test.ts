import { afterEach, describe, expect, it } from 'vitest';
import type { EnvironmentResponse } from '../api/types';
import { suggestSaferDelhiColonies } from '../data/delhiColonies';
import {
  buildSpokenGuidanceText,
  clearApnapanProfile,
  deriveElderPrecautions,
  loadApnapanProfile,
  saveApnapanProfile,
} from '../utils/apnapanVoice';

function makeEnv(overrides: Partial<EnvironmentResponse['current']> = {}): EnvironmentResponse {
  const validAt = '2026-12-19T01:30:00.000Z';
  return {
    snapshot: {
      mode: 'live',
      locationLabel: 'Lodhi Colony',
      cellKey: '28.6,77.2',
      weatherFetchedAt: validAt,
      airFetchedAt: validAt,
      hours: [],
      sources: ['Open-Meteo'],
      limitations: [],
    },
    current: {
      validAt,
      temperatureC: 8,
      humidityPct: 92,
      dewPointC: 7,
      windKmh: 3,
      visibilityM: 220,
      weatherCode: 45,
      usAqi: 165,
      pm25UgM3: 64,
      pm10UgM3: 90,
      daylight: true,
      ...overrides,
    },
    advisory: {
      status: 'consider_later',
      reasons: [],
      validAt,
      mode: 'live',
      ruleVersion: 'v1',
    },
    window: {
      status: 'NO_FAVOURABLE_WINDOW',
      evaluatedAt: validAt,
      mode: 'live',
      ruleVersion: 'v1',
      reasons: [],
    },
    voiceTemplateId: 'consider_later',
  };
}

describe('Apnapan voice profile and Delhi colony precautions', () => {
  afterEach(() => {
    clearApnapanProfile();
    localStorage.clear();
  });

  it('derives jacket, mask, and sheltered Delhi colony guidance from live readings', () => {
    const colonies = suggestSaferDelhiColonies({ lat: 28.6, lon: 77.2 }, 'en', 3);
    expect(colonies.length).toBe(3);
    expect(colonies.some(c => c.colony.terrain === 'open_river')).toBe(false);

    const precautions = deriveElderPrecautions(makeEnv(), true, true, colonies, 'en');
    expect(precautions.map(p => p.kind)).toEqual(['jacket', 'mask', 'locality']);
    expect(precautions[0]?.text).toMatch(/warm jacket/i);
    expect(precautions[1]?.text).toMatch(/wear a mask/i);
    expect(precautions[2]?.text).toContain(colonies[0]!.title);
  });

  it('omits mask precaution when air data is stale and builds personalized Apnapan voice text', () => {
    const colonies = suggestSaferDelhiColonies({ lat: 28.6, lon: 77.2 }, 'hi', 3);
    const precautions = deriveElderPrecautions(
      makeEnv({ temperatureC: 14, visibilityM: 3200 }),
      true,
      false,
      colonies,
      'hi',
    );
    expect(precautions.map(p => p.kind)).toEqual(['jacket']);

    saveApnapanProfile({
      relationKey: 'grandchild',
      speakerName: 'वेद',
      greetingDataUrl: null,
      elevenLabsVoiceId: null,
      updatedAt: '2026-12-19T06:30:00.000Z',
    });
    const loaded = loadApnapanProfile();
    expect(loaded?.speakerName).toBe('वेद');

    const line = buildSpokenGuidanceText('सुबह की हवा ठंडी है।', loaded, precautions, 'hi');
    expect(line).toMatch(/^नमस्ते, मैं वेद बोल रहा हूँ।/);
    expect(line).toMatch(/जैकेट या स्वेटर/);

    const clonedProfile = { ...loaded!, elevenLabsVoiceId: 'cb_test_voice' };
    const fullPrecautions = deriveElderPrecautions(makeEnv(), true, true, colonies, 'en');
    const concise = buildSpokenGuidanceText(
      'Forecast conditions may be less favourable now. Consider planning your walk for later.',
      clonedProfile,
      fullPrecautions,
      'en',
    );
    expect(concise).toMatch(/^Hello, this is वेद\./);
    expect(concise.length).toBeLessThanOrEqual(200);
  });
});
