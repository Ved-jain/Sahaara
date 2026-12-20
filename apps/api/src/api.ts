import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { HttpError } from './http-error.js';
import { applyTelegramUpdate } from './telegram.js';
import { historicalReplay } from './historical-replay.js';
import type { familyService, Principal } from './family.js';
import { assess, compareUpcomingHour, findWindow } from '../../../packages/core/src/index.js';
import { coarseLocation, ForecastUnavailable } from './environment.js';
import type { environmentService, Store } from './environment.js';
import type { ApnapanVoiceService } from './elevenlabs.js';

const advisoryText = {
  favourable: {
    hi: 'अभी कोहरा साफ़ है और हवा ठीक है। आप वॉक के लिए निकल सकते हैं, बस आसपास ध्यान रखें।',
    en: 'The forecast looks more favourable for walking. Check conditions around you before heading out.',
  },
  caution: {
    hi: 'बाहर हल्की धुंध या ठंड हो सकती है। थोड़ा संभलकर वॉक करें और थकान लगे तो रुक जाएं।',
    en: 'Review the forecast conditions before deciding when to walk.',
  },
  consider_later: {
    hi: 'अभी कोहरा या हवा का प्रदूषण ज़्यादा है। थोड़ा रुककर बाद में वॉक पर जाना बेहतर रहेगा।',
    en: 'Forecast conditions may be less favourable now. Consider planning your walk for later.',
  },
  uncertain: {
    hi: 'मौसम या AQI का पूरा ताज़ा डेटा नहीं मिला है। बाहर का हाल देखकर ही वॉक पर जाएं।',
    en: 'Some forecast information is unavailable, so we cannot suggest conditions are favourable.',
  },
  zone_exit: {
    hi: 'आप अपने चुने हुए पार्क ज़ोन से बाहर आ गए हैं। कृपया आसपास ध्यान दें।',
    en: 'You are outside your chosen walking area. Please check your surroundings.',
  },
  zone_uncertain: {
    hi: 'अभी GPS लोकेशन साफ़ नहीं मिल रही है।',
    en: 'Location information is unclear right now.',
  },
};
type Language = 'hi' | 'en';
export type Voice = (text: string, language: Language) => Promise<{ audioUrl: string; expiresAt: string } | null>;

const lat = z.number().min(-90).max(90);
const lon = z.number().min(-180).max(180);
const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const timeZone = z.string().min(1).max(64).refine(value => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
});
const language = z.enum(['hi', 'en']);
const preferences = z.strictObject({
  language,
  location: z.strictObject({ lat, lon }).nullable(),
  timeZone,
  start: time,
  end: time,
  durationMinutes: z.number().int().min(15).max(120),
  comfort: z.strictObject({ minC: z.number().min(-100).max(70), maxC: z.number().min(-100).max(70) })
    .refine(bounds => bounds.minC <= bounds.maxC).nullable(),
});
type Preferences = z.infer<typeof preferences> & { version: number };
const editPreferences = preferences.partial().extend({ expectedVersion: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER - 1) });
const defaults: Preferences = {
  version: 0, language: 'hi', location: null, timeZone: 'Asia/Kolkata',
  start: '06:00', end: '12:00', durationMinutes: 30, comfort: null,
};
const scopes = ['environment:read', 'voice:read', 'preferences:write'];
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const bodyLimit = 4096;
const audioUploadLimit = 5 * 1024 * 1024;
const apnapanSpeakInput = z.strictObject({
  voiceId: z.string().trim().min(1).max(128),
  text: z.string().trim().min(1).max(480),
  language: language.optional().default('hi'),
  packClipKey: z.string().regex(/^[a-z0-9_]{2,40}$/).optional(),
});
const shareCodeTtlMs = 30 * 86_400_000;
type VoiceOwnership = { ownerId: string; speakerName: string; packClips?: string[] };
type VoiceGrant = { grantedAt: number };
type VoiceShare = { voiceId: string; speakerName: string };

async function readMultipartAudio(request: Request) {
  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('multipart/form-data')) {
    throw new HttpError(400, 'INVALID_INPUT', 'Expected multipart/form-data audio upload.');
  }
  const declaredLength = Number(request.headers.get('content-length') ?? 0);
  if (Number.isFinite(declaredLength) && declaredLength > audioUploadLimit) {
    throw new HttpError(400, 'INVALID_INPUT', 'Voice sample must be 5 MB or smaller.');
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new HttpError(400, 'INVALID_INPUT', 'Could not parse multipart audio upload.');
  }
  const speakerName = z.string().trim().min(1).max(40).parse(form.get('name'));
  const file = form.get('file');
  if (!(file instanceof Blob) || file.size === 0) {
    throw new HttpError(400, 'INVALID_INPUT', 'Attach a non-empty voice sample file.');
  }
  if (file.size > audioUploadLimit) {
    throw new HttpError(400, 'INVALID_INPUT', 'Voice sample must be 5 MB or smaller.');
  }
  const audioBytes = new Uint8Array(await file.arrayBuffer());
  if (audioBytes.byteLength === 0 || audioBytes.byteLength > audioUploadLimit) {
    throw new HttpError(400, 'INVALID_INPUT', 'Voice sample must be between 1 byte and 5 MB.');
  }
  const filename = file instanceof File && file.name ? file.name : 'family-voice.webm';
  return {
    speakerName,
    audioBytes,
    contentType: file.type || 'audio/webm',
    filename,
  };
}

async function jsonBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, 'INVALID_INPUT', 'Expected a JSON body.');
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > bodyLimit) {
      await reader.cancel();
      throw new HttpError(400, 'INVALID_INPUT', 'Request body exceeds 4 KiB.');
    }
    text += decoder.decode(value, { stream: true });
  }
  try {
    return JSON.parse(text + decoder.decode()) as unknown;
  } catch {
    throw new HttpError(400, 'INVALID_INPUT', 'Expected a JSON body.');
  }
}

export function createApi(options: { store: Store; environment: ReturnType<typeof environmentService>; voice: Voice; family?: ReturnType<typeof familyService>; apnapan?: ApnapanVoiceService; telegramWebhookSecret?: string }) {
  const { store, environment, voice, family, apnapan, telegramWebhookSecret } = options;
  const rateLimits = new Map<string, { count: number; resetAt: number }>();

  function enforceRateLimit(key: string, max: number, windowMs: number) {
    const now = Date.now();
    if (rateLimits.size > 1024) {
      for (const [k, v] of rateLimits) if (v.resetAt <= now) rateLimits.delete(k);
    }
    const cur = rateLimits.get(key);
    if (cur && cur.resetAt > now) {
      if (cur.count >= max) throw new HttpError(429, 'RATE_LIMIT', 'Wait before trying again.');
      cur.count++;
    } else {
      rateLimits.set(key, { count: 1, resetAt: now + windowMs });
    }
  }

  async function authenticate(request: Request) {
    const token = /^Bearer ([a-f0-9]{64})$/i.exec(request.headers.get('authorization') ?? '')?.[1];
    const principal = token && await store.get<Principal>(`TOKEN#${digest(token)}`);
    if (!principal || Date.parse(principal.expiresAt) <= Date.now()) {
      throw new HttpError(401, 'UNAUTHORIZED', 'Create or renew your device session.');
    }
    return principal;
  }

  async function route(request: Request, ip: string) {
    const { pathname: path, searchParams: query } = new URL(request.url);
    const { method } = request;
    if (method === 'POST' && path === '/v1/telegram/webhook' && family && telegramWebhookSecret) {
      const header = request.headers.get('x-telegram-bot-api-secret-token') ?? '';
      const given = Buffer.from(digest(header), 'hex');
      const expected = Buffer.from(digest(telegramWebhookSecret), 'hex');
      if (!timingSafeEqual(given, expected)) throw new HttpError(403, 'FORBIDDEN', 'Invalid webhook authorization.');
      await applyTelegramUpdate(await jsonBody(request), family.bindTelegram);
      return { data: { ok: true } };
    }
    if (method === 'POST' && path === '/v1/devices') {
      if (family) await family.onboarding(ip);
      else enforceRateLimit(`onboard:${ip}`, 30, 60_000);
      const { role } = z.strictObject({ role: family ? z.enum(['adult', 'family']) : z.literal('adult') }).parse(await jsonBody(request));
      const token = randomBytes(32).toString('hex');
      const expiry = Date.now() + 86_400_000;
      const principal = { principalId: randomUUID(), role, expiresAt: new Date(expiry).toISOString() };
      await store.put(`TOKEN#${digest(token)}`, principal, expiry);
      return { status: 201, data: { principalId: principal.principalId, token, expiresAt: principal.expiresAt } };
    }
    const principal = await authenticate(request);
    if (method === 'GET' && path === '/v1/me') {
      return { data: { principalId: principal.principalId, role: principal.role, scopes: principal.role === 'adult' ? scopes : ['family:read'] } };
    }
    if (method === 'GET' && path === '/v1/apnapan/status') {
      const baseStatus = apnapan
        ? await apnapan.getStatus()
        : { configured: false, canClone: false, tier: null, voices: [] };
      const rawCode = query.get('shareCode')?.trim().toUpperCase();
      if (!rawCode) {
        return { data: baseStatus };
      }
      enforceRateLimit(`share-claim:${ip}:${principal.principalId}`, 10, 600_000);
      if (!/^[0-9A-F]{6}$/.test(rawCode)) {
        throw new HttpError(400, 'INVALID_INPUT', 'Voice share code must be 6 letters/digits.');
      }
      const share = await store.get<VoiceShare>(`VOICE_SHARE#${rawCode}`);
      if (!share) {
        throw new HttpError(404, 'SHARE_CODE_NOT_FOUND', 'Voice share code not found or expired.');
      }
      const now = Date.now();
      const [ownership] = await Promise.all([
        store.get<VoiceOwnership>(`VOICE#${share.voiceId}`),
        store.put(
          `VOICE_GRANT#${share.voiceId}#${principal.principalId}`,
          { grantedAt: now } satisfies VoiceGrant,
        ),
      ]);
      return {
        data: {
          ...baseStatus,
          sharedVoice: {
            voiceId: share.voiceId,
            speakerName: share.speakerName,
            packClips: ownership?.packClips ?? [],
          },
        },
      };
    }
    if (method === 'POST' && path === '/v1/apnapan/clone') {
      if (!apnapan?.isConfigured()) {
        throw new HttpError(503, 'APNAPAN_NOT_CONFIGURED', 'Custom voice service is not configured.');
      }
      enforceRateLimit(`clone:${ip}:${principal.principalId}`, 10, 600_000);
      const upload = await readMultipartAudio(request);
      const { voiceId } = await apnapan.cloneVoice(upload);
      const shareCode = randomBytes(3).toString('hex').toUpperCase();
      const now = Date.now();
      await Promise.all([
        store.put(
          `VOICE#${voiceId}`,
          { ownerId: principal.principalId, speakerName: upload.speakerName, packClips: [] } satisfies VoiceOwnership,
        ),
        store.put(
          `VOICE_GRANT#${voiceId}#${principal.principalId}`,
          { grantedAt: now } satisfies VoiceGrant,
        ),
        store.put(
          `VOICE_SHARE#${shareCode}`,
          { voiceId, speakerName: upload.speakerName } satisfies VoiceShare,
          now + shareCodeTtlMs,
        ),
      ]);
      return { status: 201, data: { voiceId, speakerName: upload.speakerName, shareCode } };
    }
    if (method === 'POST' && path === '/v1/apnapan/speak') {
      if (!apnapan?.isConfigured()) {
        throw new HttpError(503, 'APNAPAN_NOT_CONFIGURED', 'Custom voice service is not configured.');
      }
      enforceRateLimit(`speak:${principal.principalId}`, 30, 60_000);
      const payload = apnapanSpeakInput.parse(await jsonBody(request));
      const [ownership, grant] = await Promise.all([
        store.get<VoiceOwnership>(`VOICE#${payload.voiceId}`),
        store.get<VoiceGrant>(`VOICE_GRANT#${payload.voiceId}#${principal.principalId}`),
      ]);
      const authorized = Boolean(grant || ownership?.ownerId === principal.principalId);
      if (payload.voiceId.startsWith('cb_')) {
        if (!authorized) {
          throw new HttpError(403, 'FORBIDDEN', 'This custom voice is not shared with this device.');
        }
      } else if (ownership && !authorized) {
        throw new HttpError(403, 'FORBIDDEN', 'This custom voice is not shared with this device.');
      }
      const speech = await apnapan.synthesizeSpeech(payload);
      if (payload.packClipKey && ownership) {
        const tag = `${payload.language}:${payload.packClipKey}`;
        const existingClips = ownership.packClips ?? [];
        if (!existingClips.includes(tag)) {
          await store.put(`VOICE#${payload.voiceId}`, { ...ownership, packClips: [...existingClips, tag] });
        }
      }
      return {
        data: speech.audioUrl
          ? { audioUrl: speech.audioUrl, contentType: speech.contentType }
          : { audioBase64: speech.audioBase64, contentType: speech.contentType },
      };
    }
    const shared = await family?.route(path, method, principal, () => jsonBody(request), ip);
    if (shared !== undefined) return { data: shared };
    if (principal.role !== 'adult') throw new HttpError(403, 'FORBIDDEN', 'This action requires an adult device.');
    if (path === '/v1/replay/2025-12-24' && method === 'GET') return { data: historicalReplay };
    const key = `USER#${principal.principalId}`;
    if (path === '/v1/preferences' || (method === 'GET' && path === '/v1/environment')) {
      const prefs = await store.get<Preferences>(key) ?? defaults;
      if (path === '/v1/preferences' && method === 'GET') return { data: prefs };
      if (path === '/v1/preferences' && method === 'PUT') {
        const { expectedVersion, ...updates } = editPreferences.parse(await jsonBody(request));
        const merged = { ...prefs, ...updates };
        if (merged.start >= merged.end) throw new HttpError(400, 'INVALID_INPUT', 'Start must be before end.');
        if (merged.location) merged.location = coarseLocation(merged.location.lat, merged.location.lon);
        const data = { ...merged, version: expectedVersion + 1 };
        if (prefs.version !== expectedVersion || !await store.comparePut(key, data, expectedVersion, Date.parse(principal.expiresAt))) {
          throw new HttpError(409, 'VERSION_CONFLICT', 'Reload the preferences and retry.');
        }
        return { data };
      }
      if (path === '/v1/environment') {
        let location = prefs.location;
        if (query.has('lat') || query.has('lon')) {
          const latitude = query.get('lat');
          const longitude = query.get('lon');
          if (!latitude?.trim() || !longitude?.trim()) throw new HttpError(400, 'INVALID_INPUT', 'Provide both coordinates.');
          location = { lat: lat.parse(Number(latitude)), lon: lon.parse(Number(longitude)) };
        }
        if (!location) throw new HttpError(400, 'LOCATION_REQUIRED', 'Choose a forecast location.');
        const forceRefresh = query.get('refresh') === '1';
        const snapshot = await environment(location.lat, location.lon, forceRefresh ? { force: true } : undefined);
        const now = Date.now();
        const validAt = new Date(Math.floor(now / 3_600_000) * 3_600_000).toISOString();
        const current = snapshot.currentReading ?? snapshot.hours.find(hour => hour.validAt === validAt) ?? null;
        const advisory = assess(snapshot, current, now, prefs.comfort);
        const window = findWindow(snapshot, now, prefs);
        const relativeForecast = window.status === 'NO_FAVOURABLE_WINDOW'
          ? compareUpcomingHour(snapshot, current, now, prefs.comfort) : null;
        return { data: { snapshot, current, advisory, window, relativeForecast, voiceTemplateId: advisory.status } };
      }
    }

    const templateId = /^\/v1\/voice\/([^/]+)$/.exec(path)?.[1];
    if (method === 'GET' && templateId && Object.hasOwn(advisoryText, templateId)) {
      const lang = language.parse(query.get('lang') ?? 'hi');
      const text = advisoryText[templateId as keyof typeof advisoryText][lang];
      const audio = await voice(text, lang).catch(() => null);
      return { data: { status: audio ? 'available' : 'unavailable', text,
        audioUrl: audio?.audioUrl ?? null, expiresAt: audio?.expiresAt ?? null } };
    }
    throw new HttpError(404, 'NOT_FOUND', 'The requested route does not exist.');
  }

  return async (request: Request, requestId: string = randomUUID(), ip = 'loopback') => {
    const headers = {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    };
    try {
      const { data, status = 200 } = await route(request, ip);
      return Response.json({ data, requestId }, { status, headers });
    } catch (error) {
      const result = error instanceof HttpError ? error
        : error instanceof z.ZodError ? new HttpError(400, 'INVALID_INPUT', 'Check the supplied values.')
          : error instanceof ForecastUnavailable ? new HttpError(503, 'FORECAST_UNAVAILABLE', 'Forecast data is temporarily unavailable.')
            : new HttpError(500, 'INTERNAL_ERROR', 'The request could not be completed.');
      if (result.status === 500) console.error(JSON.stringify({ requestId, code: result.code }));
      return Response.json({ error: { code: result.code, message: result.message }, requestId },
        { status: result.status, headers });
    }
  };
}
