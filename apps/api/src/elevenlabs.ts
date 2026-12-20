import { ElevenLabsClient, ElevenLabsError } from '@elevenlabs/elevenlabs-js';
import { HttpError } from './http-error.js';

export interface ApnapanVoiceOption {
  voiceId: string;
  name: string;
  category: string;
}

export interface ApnapanStatus {
  configured: boolean;
  canClone: boolean;
  tier: string | null;
  voices: ApnapanVoiceOption[];
}

export interface ApnapanVoiceService {
  isConfigured(): boolean;
  getStatus(): Promise<ApnapanStatus>;
  cloneVoice(input: {
    speakerName: string;
    audioBytes: Uint8Array;
    contentType: string;
    filename: string;
  }): Promise<{ voiceId: string }>;
  synthesizeSpeech(input: {
    voiceId: string;
    text: string;
    language: 'hi' | 'en';
    packClipKey?: string;
  }): Promise<{ audioBase64?: string; audioUrl?: string; contentType: string }>;
}

const FALLBACK_NARRATOR_VOICES: ApnapanVoiceOption[] = [
  { voiceId: 'EXAVITQu4vr4xnSDxMaL', name: 'Sarah - Mature, Reassuring, Confident', category: 'premade' },
  { voiceId: 'CwhRBWXzGAHq8TQ4Fs17', name: 'Roger - Laid-Back, Casual, Resonant', category: 'premade' },
  { voiceId: 'JBFqnCBsd6RMkjVDRZzb', name: 'George - Warm, Captivating Storyteller', category: 'premade' },
];

function extractElevenLabsErrorInfo(body: unknown): { message: string | null; status: string | null } {
  if (!body || typeof body !== 'object') return { message: null, status: null };
  const record = body as { detail?: unknown; message?: unknown };
  if (record.detail && typeof record.detail === 'object') {
    const detail = record.detail as { message?: unknown; status?: unknown };
    return {
      message: typeof detail.message === 'string' && detail.message.trim() ? detail.message.trim() : null,
      status: typeof detail.status === 'string' && detail.status.trim() ? detail.status.trim() : null,
    };
  }
  return {
    message: typeof record.message === 'string' && record.message.trim()
      ? record.message.trim()
      : typeof record.detail === 'string' && record.detail.trim()
        ? record.detail.trim()
        : null,
    status: null,
  };
}

function mapElevenLabsError(error: unknown): never {
  if (error instanceof HttpError) throw error;
  if (error instanceof ElevenLabsError) {
    const { message: detail, status } = extractElevenLabsErrorInfo(error.body);
    if (error.statusCode === 401 && (status === 'missing_permissions' || detail?.toLowerCase().includes('permission'))) {
      throw new HttpError(
        402,
        'APNAPAN_PLAN_REQUIRED',
        'Custom voice cloning requires an ElevenLabs Starter+ key with voices_write permission. Use your personal recorded clip + a premade narrator voice below.',
      );
    }
    if (error.statusCode === 401) {
      throw new HttpError(502, 'APNAPAN_AUTH_ERROR', detail ?? 'ElevenLabs rejected the server API key.');
    }
    if (error.statusCode === 402 || error.statusCode === 403) {
      throw new HttpError(402, 'APNAPAN_PLAN_REQUIRED', detail ?? 'This ElevenLabs feature requires an eligible plan or quota.');
    }
    if (error.statusCode === 429) {
      throw new HttpError(429, 'APNAPAN_RATE_LIMITED', 'ElevenLabs rate limit reached. Try again in a moment.');
    }
    if (error.statusCode === 400 || error.statusCode === 422) {
      throw new HttpError(400, 'INVALID_INPUT', detail ?? 'Audio sample or voice request was rejected by ElevenLabs.');
    }
    throw new HttpError(502, 'APNAPAN_UPSTREAM_ERROR', detail ?? 'ElevenLabs voice request failed.');
  }
  throw new HttpError(502, 'APNAPAN_UPSTREAM_ERROR', 'ElevenLabs voice service could not be reached.');
}

/** Server-side ElevenLabs wrapper reading `ELEVENLABS_API_KEY` from process environment. */
export function elevenLabsService(): ApnapanVoiceService {
  const isConfigured = () => Boolean(process.env.ELEVENLABS_API_KEY?.trim());
  const requireClient = () => {
    if (!isConfigured()) {
      throw new HttpError(503, 'APNAPAN_NOT_CONFIGURED', 'Server ElevenLabs API key is not configured.');
    }
    return new ElevenLabsClient();
  };

  let cachedStatus: { value: ApnapanStatus; expiresAt: number } | null = null;
  let pendingStatus: Promise<ApnapanStatus> | null = null;

  return {
    isConfigured,
    async getStatus() {
      if (!isConfigured()) {
        return { configured: false, canClone: false, tier: null, voices: [] };
      }
      if (cachedStatus && cachedStatus.expiresAt > Date.now()) {
        return cachedStatus.value;
      }
      if (pendingStatus) return pendingStatus;
      pendingStatus = (async () => {
        const client = requireClient();
        const [subRes, voicesRes] = await Promise.allSettled([
          client.user.subscription.get(),
          client.voices.getAll(),
        ]);
        const tier = subRes.status === 'fulfilled' ? (subRes.value.tier ?? null) : null;
        const canClone = subRes.status === 'fulfilled' ? Boolean(subRes.value.canUseInstantVoiceCloning) : false;
        const parsedVoices: ApnapanVoiceOption[] = voicesRes.status === 'fulfilled'
          ? (voicesRes.value.voices ?? [])
              .filter(v => v.voiceId && (v.category === 'premade' || v.category === 'cloned'))
              .slice(0, 8)
              .map(v => ({
                voiceId: v.voiceId,
                name: v.name ?? 'ElevenLabs Voice',
                category: v.category ?? 'premade',
              }))
          : [];
        const value: ApnapanStatus = {
          configured: true,
          canClone,
          tier,
          voices: parsedVoices.length > 0 ? parsedVoices : FALLBACK_NARRATOR_VOICES,
        };
        cachedStatus = { value, expiresAt: Date.now() + 300_000 };
        return value;
      })().finally(() => {
        pendingStatus = null;
      });
      return pendingStatus;
    },
    async cloneVoice(input) {
      try {
        const created = await requireClient().voices.ivc.create({
          name: `Sahaara - ${input.speakerName}`,
          files: [{
            data: Buffer.from(input.audioBytes),
            filename: input.filename,
            contentType: input.contentType,
          }],
          removeBackgroundNoise: true,
          description: 'Sahaara Apnapan family voice for elder morning walking alerts',
        });
        if (!created.voiceId) {
          throw new HttpError(502, 'APNAPAN_UPSTREAM_ERROR', 'ElevenLabs did not return a voice ID.');
        }
        return { voiceId: created.voiceId };
      } catch (error) {
        return mapElevenLabsError(error);
      }
    },
    async synthesizeSpeech(input) {
      try {
        const audioStream = await requireClient().textToSpeech.convert(input.voiceId, {
          text: input.text,
          modelId: 'eleven_multilingual_v2',
          outputFormat: 'mp3_44100_128',
          voiceSettings: {
            stability: 0.55,
            similarityBoost: 0.8,
          },
        });
        const bytes = Buffer.from(await new Response(audioStream).arrayBuffer());
        if (bytes.length === 0) {
          throw new HttpError(502, 'APNAPAN_UPSTREAM_ERROR', 'ElevenLabs returned empty audio.');
        }
        return { audioBase64: bytes.toString('base64'), contentType: 'audio/mpeg' };
      } catch (error) {
        return mapElevenLabsError(error);
      }
    },
  };
}
