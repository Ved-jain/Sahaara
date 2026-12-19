import { ElevenLabsClient, ElevenLabsError } from '@elevenlabs/elevenlabs-js';
import { HttpError } from './http-error.js';

export interface ApnapanVoiceService {
  isConfigured(): boolean;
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
  }): Promise<{ audioBase64: string; contentType: 'audio/mpeg' }>;
}

function extractElevenLabsDetail(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const record = body as { detail?: unknown; message?: unknown };
  if (typeof record.message === 'string' && record.message.trim()) return record.message.trim();
  if (record.detail && typeof record.detail === 'object') {
    const detail = record.detail as { message?: unknown };
    if (typeof detail.message === 'string' && detail.message.trim()) return detail.message.trim();
  }
  if (typeof record.detail === 'string' && record.detail.trim()) return record.detail.trim();
  return null;
}

function mapElevenLabsError(error: unknown): never {
  if (error instanceof HttpError) throw error;
  if (error instanceof ElevenLabsError) {
    const detail = extractElevenLabsDetail(error.body);
    if (error.statusCode === 401) {
      throw new HttpError(502, 'APNAPAN_AUTH_ERROR', 'ElevenLabs rejected the server API key.');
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

  return {
    isConfigured,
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
