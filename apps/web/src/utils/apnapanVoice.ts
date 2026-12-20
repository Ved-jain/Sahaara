import type { SahaaraApiClient } from '../api/client';
import type { ApnapanSpeakResponse, EnvironmentResponse, Language } from '../api/types';
import type { ColonySuggestion } from '../data/delhiColonies';
import { hasNumericValue } from './format';
import { loadPackClip, savePackClip } from './voicePackStore';

export type RelationKey = 'grandchild' | 'son' | 'daughter' | 'family';

export type VoicePackClipKey =
  | 'advisory_favourable'
  | 'advisory_caution'
  | 'advisory_consider_later'
  | 'advisory_uncertain'
  | 'cue_jacket'
  | 'cue_mask'
  | 'cue_fog_park'
  | 'road_fog_alert'
  | 'zone_exit';

export interface VoicePackClipDef {
  key: VoicePackClipKey;
  labelHi: string;
  labelEn: string;
  textHi: (speaker?: string) => string;
  textEn: (speaker?: string) => string;
}

const hiName = (speaker?: string) => (speaker?.trim() ? `मैं ${speaker.trim()} बोल रहा हूँ। ` : '');
const enName = (speaker?: string) => (speaker?.trim() ? `This is ${speaker.trim()}. ` : '');

/** Reusable "game voice pack" clips generated once per loved-one voice and cached permanently. */
export const VOICE_PACK_CLIP_DEFS: readonly VoicePackClipDef[] = [
  {
    key: 'advisory_favourable',
    labelHi: 'साफ़ मौसम सलाह',
    labelEn: 'Clear weather walk',
    textHi: s => `${hiName(s)}आज कोहरा साफ़ है और हवा ठीक है। आप सैर के लिए जा सकते हैं, बस आसपास ध्यान रखें।`,
    textEn: s => `${enName(s)}Visibility and air look clearer now. You can head out for a gentle walk.`,
  },
  {
    key: 'advisory_caution',
    labelHi: 'सावधानी सलाह',
    labelEn: 'Use caution',
    textHi: s => `${hiName(s)}बाहर हल्की धुंध या ठंड है। आराम से चलें और थकान लगे तो रुक जाएं।`,
    textEn: s => `${enName(s)}There is mild mist or cool air outside. Walk gently and rest if needed.`,
  },
  {
    key: 'advisory_consider_later',
    labelHi: 'रुकने की सलाह',
    labelEn: 'Wait for later',
    textHi: s => `${hiName(s)}अभी कोहरा या हवा का प्रदूषण ज़्यादा है। कृपया थोड़ा रुककर बाद में सैर करें।`,
    textEn: s => `${enName(s)}Fog or air pollution is heavy right now. Please wait until conditions improve.`,
  },
  {
    key: 'advisory_uncertain',
    labelHi: 'अनिश्चित मौसम',
    labelEn: 'Check outside',
    textHi: s => `${hiName(s)}मौसम की पूरी जानकारी अभी साफ़ नहीं है। बाहर देखकर ही टहलने निकलें।`,
    textEn: s => `${enName(s)}Forecast details are incomplete right now. Check outside carefully before walking.`,
  },
  {
    key: 'cue_jacket',
    labelHi: 'जैकेट / ठंड चेतावनी',
    labelEn: 'Wear jacket alert',
    textHi: () => 'बाहर ठंड काफ़ी है, कृपया गर्म जैकेट, टोपी और मफलर ज़रूर पहनें।',
    textEn: () => 'It is chilly outdoors, please wear a warm jacket, cap, and scarf.',
  },
  {
    key: 'cue_mask',
    labelHi: 'मास्क / प्रदूषण चेतावनी',
    labelEn: 'Wear mask alert',
    textHi: () => 'हवा भारी व प्रदूषित है, बाहर निकलने पर मास्क ज़रूर पहनें।',
    textEn: () => 'Outdoor air is polluted right now, please wear a mask if stepping outside.',
  },
  {
    key: 'cue_fog_park',
    labelHi: 'कोहरे में पार्क सलाह',
    labelEn: 'Stay inside park',
    textHi: () => 'कोहरा फैला है, मुख्य सड़कों से दूर अपने अंदरूनी पार्क में ही टहलें।',
    textEn: () => 'Foggy air ahead, stay inside a sheltered park path away from busy roads.',
  },
  {
    key: 'road_fog_alert',
    labelHi: 'सड़क + कोहरा सुरक्षा अलर्ट',
    labelEn: 'Road in fog alert',
    textHi: s => `${hiName(s)}चारों तरफ़ कोहरा है और आप सड़क के पास काफ़ी देर से चल रहे हैं। कृपया मुख्य सड़क से हटकर किसी पार्क या सुरक्षित जगह आ जाएं।`,
    textEn: s => `${enName(s)}There is fog around and you have been on the road too long. Please move to a safer park or colony lane.`,
  },
  {
    key: 'zone_exit',
    labelHi: 'पार्क सीमा अलर्ट',
    labelEn: 'Left park area alert',
    textHi: s => `${hiName(s)}आप अपने तय सैर के क्षेत्र से बाहर आ गए हैं। कृपया रुककर आसपास देखें और सुरक्षित पार्क के अंदर आ जाएं।`,
    textEn: s => `${enName(s)}You have stepped outside your chosen park area. Please check your surroundings and head back inside.`,
  },
];

export interface ApnapanProfile {
  relationKey: RelationKey;
  speakerName: string;
  greetingDataUrl: string | null;
  elevenLabsVoiceId: string | null;
  voiceKind?: 'cloned' | 'narrator' | null;
  shareCode?: string | null;
  packReadyKeys?: string[];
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
      voiceKind:
        parsed.voiceKind === 'cloned' || parsed.voiceKind === 'narrator'
          ? parsed.voiceKind
          : typeof parsed.elevenLabsVoiceId === 'string' && parsed.elevenLabsVoiceId.trim()
            ? 'cloned'
            : null,
      shareCode:
        typeof parsed.shareCode === 'string' && /^[0-9A-F]{6}$/i.test(parsed.shareCode.trim())
          ? parsed.shareCode.trim().toUpperCase()
          : null,
      packReadyKeys: Array.isArray(parsed.packReadyKeys)
        ? parsed.packReadyKeys.filter((k): k is string => typeof k === 'string')
        : [],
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
  // Keep custom voice synthesis within one GPU pass so AWS Lambda completes well before 29s.
  const maxChars = profile?.elevenLabsVoiceId ? 200 : 320;
  if (combined.length <= maxChars) return combined;

  const sentences = combined
    .split(/(?<=[।.!?])\s+/)
    .map(s => s.trim())
    .filter(Boolean);
  let concise = '';
  for (const sentence of sentences) {
    const candidate = concise ? `${concise} ${sentence}` : sentence;
    if (candidate.length <= maxChars) {
      concise = candidate;
    } else {
      break;
    }
  }
  if (concise.length >= intro.length + 25) {
    return concise;
  }

  const slice = combined.slice(0, maxChars - 1);
  const boundary = slice.lastIndexOf(' ');
  const trimmed = (boundary > 80 ? slice.slice(0, boundary) : slice).trimEnd();
  if (trimmed.endsWith('.') || trimmed.endsWith('।')) return trimmed;
  return `${trimmed}${isHi ? '।' : '.'}`;
}

/** Decodes base64 audio returned by `/v1/apnapan/speak` into an object URL for playback. */
export function base64AudioToObjectUrl(audioBase64: string, contentType = 'audio/mpeg'): string {
  const binary = atob(audioBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return URL.createObjectURL(new Blob([bytes], { type: contentType }));
}

export async function speakResponseToBlob(res: ApnapanSpeakResponse): Promise<Blob> {
  if (res.audioBase64) {
    const binary = atob(res.audioBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: res.contentType });
  }
  if (res.audioUrl) {
    const resp = await fetch(res.audioUrl);
    if (!resp.ok) throw new Error(`Could not fetch voice clip (${resp.status}).`);
    return await resp.blob();
  }
  throw new Error('Voice clip response was empty.');
}

export function getVoicePackClipText(
  clipKey: VoicePackClipKey,
  language: Language,
  speakerName?: string,
): string {
  const def = VOICE_PACK_CLIP_DEFS.find(c => c.key === clipKey);
  if (!def) return '';
  return language === 'hi' ? def.textHi(speakerName) : def.textEn(speakerName);
}

/** Plays or fetches a permanent Voice Pack clip from IndexedDB first, then server S3/GPU cache. */
export async function resolvePackClipUrl(
  client: SahaaraApiClient | undefined,
  voiceId: string,
  language: Language,
  clipKey: VoicePackClipKey,
  speakerName?: string,
): Promise<string | null> {
  const localBlob = await loadPackClip(voiceId, language, clipKey);
  if (localBlob) {
    return URL.createObjectURL(localBlob);
  }
  if (!client) return null;
  const text = getVoicePackClipText(clipKey, language, speakerName);
  if (!text) return null;
  const res = await client.speakApnapan(voiceId, text, language, { packClipKey: clipKey });
  const blob = await speakResponseToBlob(res);
  await savePackClip(voiceId, language, clipKey, blob);
  return URL.createObjectURL(blob);
}

/** Builds and caches all reusable Voice Pack clips once so they work across days even if GPU sleeps. */
export async function buildPermanentVoicePack(
  client: SahaaraApiClient,
  voiceId: string,
  language: Language,
  speakerName: string,
  onProgress?: (done: number, total: number, key: VoicePackClipKey) => void,
): Promise<string[]> {
  const ready: string[] = [];
  const total = VOICE_PACK_CLIP_DEFS.length;
  for (let i = 0; i < total; i++) {
    const def = VOICE_PACK_CLIP_DEFS[i]!;
    const existing = await loadPackClip(voiceId, language, def.key);
    if (!existing) {
      const text = language === 'hi' ? def.textHi(speakerName) : def.textEn(speakerName);
      const res = await client.speakApnapan(voiceId, text, language, { packClipKey: def.key });
      const blob = await speakResponseToBlob(res);
      await savePackClip(voiceId, language, def.key, blob);
    }
    ready.push(`${language}:${def.key}`);
    onProgress?.(i + 1, total, def.key);
  }
  return ready;
}

function encodeMonoPcmWav(samples: Float32Array, sampleRate: number): Blob {
  const out = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(out);
  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i] ?? 0));
    view.setInt16(44 + i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }
  return new Blob([out], { type: 'audio/wav' });
}

/**
 * Normalizes recorded browser audio (`webm`/`mp4`/uploaded clips) into a compact <= 18s 16 kHz mono WAV
 * so zero-shot voice cloning works cleanly across Chrome, Safari, Android, and AWS Lambda.
 */
export async function prepareVoiceSampleForCloning(blob: Blob): Promise<Blob> {
  if (typeof window === 'undefined') return blob;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return blob;

  let ctx: AudioContext | null = null;
  try {
    ctx = new AudioCtx();
    const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
    const srcRate = decoded.sampleRate;
    const channelCount = decoded.numberOfChannels;
    const maxInputSamples = Math.min(decoded.length, Math.round(srcRate * 18));
    if (maxInputSamples <= 0 || channelCount <= 0) return blob;

    const mono = new Float32Array(maxInputSamples);
    for (let ch = 0; ch < channelCount; ch++) {
      const data = decoded.getChannelData(ch);
      for (let i = 0; i < maxInputSamples; i++) {
        mono[i] = (mono[i] ?? 0) + (data[i] ?? 0) / channelCount;
      }
    }

    const targetRate = 16_000;
    const targetLen = Math.max(1, Math.round((maxInputSamples * targetRate) / srcRate));
    const resampled = new Float32Array(targetLen);
    const ratio = srcRate / targetRate;
    for (let i = 0; i < targetLen; i++) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = mono[idx] ?? 0;
      const s1 = mono[Math.min(idx + 1, maxInputSamples - 1)] ?? s0;
      resampled[i] = s0 + (s1 - s0) * frac;
    }

    return encodeMonoPcmWav(resampled, targetRate);
  } catch {
    return blob;
  } finally {
    await ctx?.close().catch(() => undefined);
  }
}

export function blobToDataUrl(blob: Blob, maxBytes = 1_200_000): Promise<string | null> {
  if (blob.size > maxBytes || typeof FileReader === 'undefined') return Promise.resolve(null);
  return new Promise(resolve => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}
