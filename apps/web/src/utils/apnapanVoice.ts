import type { EnvironmentResponse, Language } from '../api/types';
import type { ColonySuggestion } from '../data/delhiColonies';
import { hasNumericValue } from './format';

export type RelationKey = 'grandchild' | 'son' | 'daughter' | 'family';

export interface ApnapanProfile {
  relationKey: RelationKey;
  speakerName: string;
  greetingDataUrl: string | null;
  elevenLabsVoiceId: string | null;
  elevenLabsApiKey: string | null;
  updatedAt: string;
}

export interface ElderPrecaution {
  kind: 'jacket' | 'mask' | 'locality';
  text: string;
}

const APNAPAN_STORAGE_KEY = 'sahaara.apnapan.v1';

export function loadApnapanProfile(): ApnapanProfile | null {
  try {
    const raw = window.localStorage.getItem(APNAPAN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ApnapanProfile>;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.updatedAt !== 'string') {
      return null;
    }
    const relationKey: RelationKey =
      parsed.relationKey === 'son' ||
      parsed.relationKey === 'daughter' ||
      parsed.relationKey === 'grandchild' ||
      parsed.relationKey === 'family'
        ? parsed.relationKey
        : 'family';
    return {
      relationKey,
      speakerName: typeof parsed.speakerName === 'string' ? parsed.speakerName.slice(0, 48) : '',
      greetingDataUrl:
        typeof parsed.greetingDataUrl === 'string' && parsed.greetingDataUrl.startsWith('data:audio/')
          ? parsed.greetingDataUrl
          : null,
      elevenLabsVoiceId:
        typeof parsed.elevenLabsVoiceId === 'string' && parsed.elevenLabsVoiceId.trim()
          ? parsed.elevenLabsVoiceId.trim()
          : null,
      elevenLabsApiKey:
        typeof parsed.elevenLabsApiKey === 'string' && parsed.elevenLabsApiKey.trim()
          ? parsed.elevenLabsApiKey.trim()
          : null,
      updatedAt: parsed.updatedAt,
    };
  } catch {
    return null;
  }
}

export function saveApnapanProfile(profile: ApnapanProfile): boolean {
  try {
    window.localStorage.setItem(APNAPAN_STORAGE_KEY, JSON.stringify(profile));
    return true;
  } catch {
    return false;
  }
}

export function clearApnapanProfile(): void {
  try {
    window.localStorage.removeItem(APNAPAN_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors.
  }
}

/**
 * Derives practical, plain-language walking precautions directly from current temperature,
 * fresh AQI, and visibility plus Delhi colony reference spots.
 */
export function deriveElderPrecautions(
  env: EnvironmentResponse,
  weatherFresh: boolean,
  airFresh: boolean,
  colonies: ColonySuggestion[],
  language: Language,
): ElderPrecaution[] {
  const isHi = language === 'hi';
  const current = env.current;
  const list: ElderPrecaution[] = [];

  if (hasNumericValue(current?.temperatureC)) {
    if (current.temperatureC < 10) {
      list.push({
        kind: 'jacket',
        text: isHi
          ? 'बाहर काफ़ी ठंड है — गर्म जैकेट, टोपी और मफलर पहनें'
          : 'It is cold outside — wear a warm jacket, cap, and muffler',
      });
    } else if (current.temperatureC < 17) {
      list.push({
        kind: 'jacket',
        text: isHi
          ? 'सुबह की ठंडक है — हल्का जैकेट या स्वेटर पहनकर जाएं'
          : 'Cool air outside — wear a light jacket or sweater',
      });
    }
  }

  if (airFresh && hasNumericValue(current?.usAqi) && current.usAqi > 100) {
    list.push({
      kind: 'mask',
      text: isHi
        ? 'हवा भारी व प्रदूषित है — बाहर निकलें तो मास्क ज़रूर पहनें'
        : 'Air is heavily polluted — wear a mask if stepping outdoors',
    });
  }

  const vis = current?.visibilityM;
  const denseFog = weatherFresh && hasNumericValue(vis) && vis >= 0 && vis < 500;
  const limitedFog = weatherFresh && hasNumericValue(vis) && vis >= 500 && vis < 1000;
  if (denseFog || limitedFog) {
    const topSpot = colonies[0];
    list.push({
      kind: 'locality',
      text: isHi
        ? `घना कोहरा है — मुख्य सड़क से बचें${topSpot ? `, ${topSpot.title} जैसे अंदरूनी पार्क या बाद के समय जाएं` : ' या बाद में निकलें'}`
        : `Foggy visibility — avoid open roads${topSpot ? ` and prefer sheltered spots like ${topSpot.title} or wait for sun` : ' or walk later'}`,
    });
  }

  return list;
}

/**
 * Formats the spoken guidance line combining loved-one opener, weather message, and actionable
 * jacket/mask/locality reminders in plain speech.
 */
export function buildSpokenGuidanceText(
  baseText: string,
  profile: ApnapanProfile | null,
  precautions: ElderPrecaution[],
  language: Language,
): string {
  const isHi = language === 'hi';
  const name = profile?.speakerName.trim();
  const intro = name
    ? isHi
      ? `नमस्ते, मैं ${name} बोल रहा हूँ। `
      : `Hello, this is ${name}. `
    : '';
  const extra = precautions.map(p => p.text).join(isHi ? '। ' : '. ');
  const combined = `${intro}${baseText}${extra ? (isHi ? ` ${extra}।` : ` ${extra}.`) : ''}`.trim();
  return combined;
}

export function getEffectiveElevenLabsKey(profile: ApnapanProfile | null): string | null {
  const userKey = profile?.elevenLabsApiKey?.trim();
  if (userKey) return userKey;
  const envKey = (import.meta.env.VITE_ELEVENLABS_API_KEY as string | undefined)?.trim();
  return envKey || null;
}

function getElevenLabsBaseUrl(): string {
  // Route through Vite's server proxy in local dev to avoid browser CORS rejections.
  return import.meta.env.DEV ? '/elevenlabs-api/v1' : 'https://api.elevenlabs.io/v1';
}

async function formatElevenLabsFailure(response: Response): Promise<string> {
  let detail = '';
  try {
    const json = (await response.json()) as { detail?: { message?: string; status?: string } | string };
    if (typeof json.detail === 'string') detail = json.detail;
    else if (json.detail?.message) detail = json.detail.message;
  } catch {
    // Ignore non-JSON body.
  }
  if (response.status === 401 || response.status === 403 || detail.toLowerCase().includes('clone')) {
    return `ElevenLabs requires a valid API key on Starter plan+ for voice cloning (${response.status}).${detail ? ` ${detail}` : ''}`;
  }
  return `ElevenLabs request failed (${response.status})${detail ? `: ${detail}` : ''}.`;
}

/**
 * Uploads a recorded family audio sample to ElevenLabs Instant Voice Cloning when an API key
 * is provided via Settings or VITE_ELEVENLABS_API_KEY.
 */
export async function cloneVoiceWithElevenLabs(
  sample: Blob,
  speakerName: string,
  apiKey: string,
): Promise<string> {
  const form = new FormData();
  form.append('name', `Sahaara-${speakerName.trim() || 'Family'}`);
  form.append('description', 'Apnapan family voice companion for elder morning walk guidance');
  form.append('remove_background_noise', 'true');
  const ext = sample.type.includes('mp4') ? 'm4a' : sample.type.includes('mpeg') ? 'mp3' : 'webm';
  form.append('files', sample, `apnapan-sample.${ext}`);

  const response = await fetch(`${getElevenLabsBaseUrl()}/voices/add`, {
    method: 'POST',
    headers: { 'xi-api-key': apiKey.trim() },
    body: form,
  });

  if (!response.ok) {
    throw new Error(await formatElevenLabsFailure(response));
  }
  const data = (await response.json()) as { voice_id?: string };
  if (!data.voice_id) {
    throw new Error('ElevenLabs did not return a voice_id.');
  }
  return data.voice_id;
}

/**
 * Generates spoken multilingual audio in the cloned loved-one voice using ElevenLabs TTS.
 */
export async function synthesizeElevenLabsAudio(
  text: string,
  voiceId: string,
  apiKey: string,
): Promise<string> {
  const response = await fetch(
    `${getElevenLabsBaseUrl()}/text-to-speech/${encodeURIComponent(voiceId)}`,
    {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey.trim(),
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({
        text,
        model_id: 'eleven_multilingual_v2',
        voice_settings: { stability: 0.55, similarity_boost: 0.8 },
      }),
    },
  );
  if (!response.ok) {
    throw new Error(await formatElevenLabsFailure(response));
  }
  const blob = await response.blob();
  return URL.createObjectURL(blob);
}
