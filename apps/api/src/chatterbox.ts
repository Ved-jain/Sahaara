import { createHash, randomUUID } from 'node:crypto';
import type { ApnapanStatus, ApnapanVoiceService } from './elevenlabs.js';
import { HttpError } from './http-error.js';

export interface AudioBlobStore {
  get(key: string): Promise<Uint8Array | null>;
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  getSignedUrl?(key: string): Promise<string | null>;
}

/** Simple bounded in-memory audio store for local `dev:api` usage and unit tests. */
export function memoryAudioBlobStore(): AudioBlobStore {
  const entries = new Map<string, Uint8Array>();
  return {
    async get(key) {
      return entries.get(key) ?? null;
    },
    async put(key, bytes) {
      entries.set(key, bytes);
    },
  };
}

/** Splits text cleanly along sentence boundaries so every TTS chunk fits Chatterbox limits. */
export function chunkTtsText(text: string, maxLen = 240): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  if (normalized.length <= maxLen) return [normalized];

  const sentences = normalized.split(/(?<=[।.?!])\s+/).filter(Boolean);
  const chunks: string[] = [];
  let current = '';

  const pushSplit = (longPart: string) => {
    const words = longPart.split(' ');
    let buf = '';
    for (const word of words) {
      const candidate = buf ? `${buf} ${word}` : word;
      if (candidate.length <= maxLen) {
        buf = candidate;
      } else {
        if (buf) chunks.push(buf);
        buf = word.length > maxLen ? word.slice(0, maxLen) : word;
      }
    }
    if (buf) chunks.push(buf);
  };

  for (const sentence of sentences) {
    if (sentence.length > maxLen) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      pushSplit(sentence);
      continue;
    }
    const next = current ? `${current} ${sentence}` : sentence;
    if (next.length <= maxLen) {
      current = next;
    } else {
      if (current) chunks.push(current);
      current = sentence;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function parseWavFmtAndData(wav: Uint8Array): { fmtChunk: Uint8Array; dataChunk: Uint8Array } | null {
  if (wav.byteLength < 44) return null;
  const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
  const ascii = (offset: number, len: number) =>
    String.fromCharCode(...wav.subarray(offset, offset + len));
  if (ascii(0, 4) !== 'RIFF' || ascii(8, 4) !== 'WAVE') return null;

  let offset = 12;
  let fmtChunk: Uint8Array | null = null;
  let dataChunk: Uint8Array | null = null;
  while (offset + 8 <= wav.byteLength) {
    const id = ascii(offset, 4);
    const size = view.getUint32(offset + 4, true);
    const start = offset + 8;
    const end = Math.min(wav.byteLength, start + size);
    if (id === 'fmt ' && size >= 16) fmtChunk = wav.subarray(start, start + 16);
    if (id === 'data') dataChunk = wav.subarray(start, end);
    offset = start + size + (size % 2);
  }
  if (!fmtChunk || !dataChunk) return null;
  return { fmtChunk, dataChunk };
}

/** Joins multiple RIFF/WAVE outputs sharing the same audio format into a single WAV payload. */
export function concatWavBuffers(buffers: Uint8Array[]): Buffer {
  if (buffers.length === 1 && buffers[0]) return Buffer.from(buffers[0]);
  const parsed = buffers.map(parseWavFmtAndData);
  const first = parsed[0];
  if (!first || parsed.some(p => !p)) {
    return Buffer.from(buffers[0] ?? []);
  }
  const totalData = parsed.reduce((sum, item) => sum + (item?.dataChunk.byteLength ?? 0), 0);
  const out = Buffer.alloc(44 + totalData);
  out.write('RIFF', 0, 'ascii');
  out.writeUInt32LE(36 + totalData, 4);
  out.write('WAVE', 8, 'ascii');
  out.write('fmt ', 12, 'ascii');
  out.writeUInt32LE(16, 16);
  Buffer.from(first.fmtChunk).copy(out, 20);
  out.write('data', 36, 'ascii');
  out.writeUInt32LE(totalData, 40);
  let cursor = 44;
  for (const item of parsed) {
    if (!item) continue;
    Buffer.from(item.dataChunk).copy(out, cursor);
    cursor += item.dataChunk.byteLength;
  }
  return out;
}

const DEFAULT_CHATTERBOX_URL = 'https://resembleai-chatterbox-multilingual-tts.hf.space';
const REFERENCE_PREFIX = 'voice/apnapan/ref/';
const PACK_PREFIX = 'packs/apnapan/';
const TTS_CACHE_PREFIX = 'voice/apnapan/tts/';

interface StoredVoiceMeta {
  bytes: Uint8Array;
  contentType: string;
  filename: string;
  hfPath: string | null;
}

/** Zero-shot Hindi & English voice cloning backed by Chatterbox Multilingual + optional ElevenLabs upgrade. */
export function apnapanVoiceService(options: {
  blobStore: AudioBlobStore;
  elevenLabs?: ApnapanVoiceService;
  baseUrl?: string;
  customVoiceUrl?: string;
  fetcher?: typeof fetch;
}): ApnapanVoiceService {
  const {
    blobStore,
    elevenLabs,
    baseUrl = (process.env.CHATTERBOX_BASE_URL ?? DEFAULT_CHATTERBOX_URL).replace(/\/+$/, ''),
    customVoiceUrl = (process.env.CUSTOM_VOICE_URL ?? '').trim().replace(/\/+$/, ''),
    fetcher = fetch.bind(globalThis),
  } = options;
  const hfToken = process.env.HF_TOKEN?.trim();
  const refCache = new Map<string, StoredVoiceMeta>();
  const synthPending = new Map<string, Promise<{ audioBase64?: string; audioUrl?: string; contentType: string }>>();

  async function toPlaybackResult(
    key: string,
    wavBytes: Uint8Array,
  ): Promise<{ audioBase64?: string; audioUrl?: string; contentType: string }> {
    const signedUrl = await blobStore.getSignedUrl?.(key).catch(() => null);
    if (signedUrl) return { audioUrl: signedUrl, contentType: 'audio/wav' };
    return { audioBase64: Buffer.from(wavBytes).toString('base64'), contentType: 'audio/wav' };
  }

  function hfHeaders(extra: Record<string, string> = {}): Record<string, string> {
    return hfToken ? { Authorization: `Bearer ${hfToken}`, ...extra } : extra;
  }

  async function uploadReferenceToSpace(bytes: Uint8Array, contentType: string, filename: string): Promise<string> {
    const form = new FormData();
    form.append('files', new Blob([Buffer.from(bytes)], { type: contentType || 'audio/wav' }), filename || 'reference.wav');
    const res = await fetcher(`${baseUrl}/gradio_api/upload`, {
      method: 'POST',
      headers: hfHeaders(),
      body: form,
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) {
      throw new HttpError(502, 'APNAPAN_UPSTREAM_ERROR', `Custom voice server returned HTTP ${res.status} while uploading sample.`);
    }
    const paths = (await res.json()) as unknown;
    if (!Array.isArray(paths) || typeof paths[0] !== 'string' || !paths[0]) {
      throw new HttpError(502, 'APNAPAN_UPSTREAM_ERROR', 'Custom voice server did not return an uploaded file path.');
    }
    return paths[0];
  }

  async function generateChunkWav(chunk: string, language: 'hi' | 'en', hfPath: string): Promise<Uint8Array> {
    const callRes = await fetcher(`${baseUrl}/gradio_api/call/generate_tts_audio`, {
      method: 'POST',
      headers: hfHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        data: [chunk, language, { path: hfPath, meta: { _type: 'gradio.FileData' } }, 0.5, 0.8, 0, 0.5],
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!callRes.ok) {
      throw new HttpError(502, 'APNAPAN_UPSTREAM_ERROR', `Custom voice synthesis enqueue failed (${callRes.status}).`);
    }
    const { event_id: eventId } = (await callRes.json()) as { event_id?: string };
    if (!eventId) {
      throw new HttpError(502, 'APNAPAN_UPSTREAM_ERROR', 'Custom voice server did not return a synthesis event ID.');
    }
    const sseText = await (await fetcher(`${baseUrl}/gradio_api/call/generate_tts_audio/${encodeURIComponent(eventId)}`, {
      headers: hfHeaders(),
      signal: AbortSignal.timeout(25_000),
    })).text();
    const errorMatch = /event:\s*error\s+data:\s*(.*)/i.exec(sseText);
    if (errorMatch) {
      throw new HttpError(502, 'APNAPAN_UPSTREAM_ERROR', `Voice model could not generate audio (${errorMatch[1]?.slice(0, 140) || 'error'}).`);
    }
    const completeMatch = /event:\s*complete\s+data:\s*(.*)/.exec(sseText);
    if (!completeMatch?.[1]) {
      throw new HttpError(502, 'APNAPAN_UPSTREAM_ERROR', 'Custom voice generation did not complete in time. Please retry.');
    }
    const data = JSON.parse(completeMatch[1]) as Array<{ url?: string; path?: string }>;
    const audioUrl = data[0]?.url || (data[0]?.path ? `${baseUrl}/gradio_api/file=${data[0].path}` : null);
    if (!audioUrl) {
      throw new HttpError(502, 'APNAPAN_UPSTREAM_ERROR', 'Custom voice output audio URL was missing.');
    }
    const wavRes = await fetcher(audioUrl, { headers: hfHeaders(), signal: AbortSignal.timeout(10_000) });
    if (!wavRes.ok) {
      throw new HttpError(502, 'APNAPAN_UPSTREAM_ERROR', `Could not download synthesized audio (${wavRes.status}).`);
    }
    return new Uint8Array(await wavRes.arrayBuffer());
  }

  async function generateChunkViaCustomServer(chunk: string, language: 'hi' | 'en', refBytes: Uint8Array): Promise<Uint8Array> {
    const res = await fetcher(`${customVoiceUrl}/speak`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: chunk,
        language,
        refAudioBase64: Buffer.from(refBytes).toString('base64'),
      }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) {
      throw new HttpError(502, 'APNAPAN_UPSTREAM_ERROR', `Custom voice server returned HTTP ${res.status}.`);
    }
    const payload = (await res.json()) as { audioBase64?: string };
    if (!payload.audioBase64) {
      throw new HttpError(502, 'APNAPAN_UPSTREAM_ERROR', 'Custom voice server returned empty audio.');
    }
    return new Uint8Array(Buffer.from(payload.audioBase64, 'base64'));
  }

  async function prepareCustomServerVoice(refBytes: Uint8Array): Promise<void> {
    const res = await fetcher(`${customVoiceUrl}/prepare`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refAudioBase64: Buffer.from(refBytes).toString('base64') }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      throw new HttpError(502, 'APNAPAN_UPSTREAM_ERROR', `Custom voice GPU server prepare check failed (${res.status}).`);
    }
  }

  async function elevenLabsCanClone(): Promise<boolean> {
    if (!elevenLabs?.isConfigured()) return false;
    try {
      const status = await elevenLabs.getStatus();
      return status.canClone;
    } catch {
      return false;
    }
  }

  return {
    isConfigured: () => true,
    async getStatus(): Promise<ApnapanStatus> {
      if (await elevenLabsCanClone() && elevenLabs) {
        return elevenLabs.getStatus();
      }
      return {
        configured: true,
        canClone: true,
        tier: 'custom',
        voices: [],
      };
    },
    async cloneVoice(input) {
      if (await elevenLabsCanClone() && elevenLabs) {
        return elevenLabs.cloneVoice(input);
      }
      const voiceId = `cb_${randomUUID().replace(/-/g, '')}`;
      let hfPath: string | null = null;
      if (customVoiceUrl) {
        await prepareCustomServerVoice(input.audioBytes);
      } else {
        hfPath = await uploadReferenceToSpace(input.audioBytes, input.contentType, input.filename);
      }
      await blobStore.put(`${PACK_PREFIX}${voiceId}/ref.audio`, input.audioBytes, input.contentType || 'audio/wav');
      refCache.set(voiceId, {
        bytes: input.audioBytes,
        contentType: input.contentType || 'audio/wav',
        filename: input.filename || 'reference.wav',
        hfPath,
      });
      return { voiceId };
    },
    async synthesizeSpeech(input) {
      if (!input.voiceId.startsWith('cb_') && elevenLabs?.isConfigured()) {
        return elevenLabs.synthesizeSpeech(input);
      }

      const safePackKey = input.packClipKey && /^[a-z0-9_]{2,40}$/.test(input.packClipKey)
        ? input.packClipKey
        : null;
      const ttsCacheKey = safePackKey
        ? `${PACK_PREFIX}${input.voiceId}/${input.language}/${safePackKey}.wav`
        : `${TTS_CACHE_PREFIX}${createHash('sha256').update(JSON.stringify(['cb-v1', input.voiceId, input.language, input.text])).digest('hex')}.wav`;
      const cached = await blobStore.get(ttsCacheKey);
      if (cached && cached.byteLength > 0) {
        return toPlaybackResult(ttsCacheKey, cached);
      }

      let pending = synthPending.get(ttsCacheKey);
      if (!pending) {
        pending = (async () => {
          let meta = refCache.get(input.voiceId);
          if (!meta) {
            const storedBytes =
              (await blobStore.get(`${PACK_PREFIX}${input.voiceId}/ref.audio`)) ??
              (await blobStore.get(`${REFERENCE_PREFIX}${input.voiceId}.audio`));
            if (!storedBytes?.byteLength) {
              throw new HttpError(404, 'VOICE_NOT_FOUND', 'Custom voice sample expired or not found. Re-record your voice in Family or Settings.');
            }
            meta = {
              bytes: storedBytes,
              contentType: 'audio/wav',
              filename: 'reference.wav',
              hfPath: null,
            };
            refCache.set(input.voiceId, meta);
          }

          const chunks = chunkTtsText(input.text);
          if (chunks.length === 0) {
            throw new HttpError(400, 'INVALID_INPUT', 'Speech text cannot be empty.');
          }

          if (customVoiceUrl) {
            const wavParts: Uint8Array[] = [];
            for (const chunk of chunks) {
              wavParts.push(await generateChunkViaCustomServer(chunk, input.language, meta.bytes));
            }
            const merged = concatWavBuffers(wavParts);
            await blobStore.put(ttsCacheKey, merged, 'audio/wav');
            return toPlaybackResult(ttsCacheKey, merged);
          }

          if (!meta.hfPath) {
            meta.hfPath = await uploadReferenceToSpace(meta.bytes, meta.contentType, meta.filename);
          }

          const wavParts: Uint8Array[] = [];
          for (const chunk of chunks) {
            try {
              wavParts.push(await generateChunkWav(chunk, input.language, meta.hfPath));
            } catch (error) {
              // If the Space restarted and discarded /tmp/gradio, re-upload our durable S3/memory reference once.
              if (error instanceof HttpError) {
                meta.hfPath = await uploadReferenceToSpace(meta.bytes, meta.contentType, meta.filename);
                wavParts.push(await generateChunkWav(chunk, input.language, meta.hfPath));
              } else {
                throw error;
              }
            }
          }

          const merged = concatWavBuffers(wavParts);
          await blobStore.put(ttsCacheKey, merged, 'audio/wav');
          return toPlaybackResult(ttsCacheKey, merged);
        })().finally(() => {
          synthPending.delete(ttsCacheKey);
        });
        synthPending.set(ttsCacheKey, pending);
      }

      return pending;
    },
  };
}
