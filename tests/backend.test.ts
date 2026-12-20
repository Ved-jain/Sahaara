import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assess, compareUpcomingHour, findWindow } from '../packages/core/src/index.js';
import type { EnvironmentSnapshot, HourlyReading, WindowPreferences } from '../packages/core/src/index.js';
import { environmentService, memoryStore, parseProvider } from '../apps/api/src/environment.js';
import { createApi } from '../apps/api/src/api.js';
import {
  apnapanVoiceService,
  chunkTtsText,
  concatWavBuffers,
  memoryAudioBlobStore,
} from '../apps/api/src/chatterbox.js';

// Synthetic inputs for software tests.
const now = Date.parse('2026-12-17T02:00:00Z');
const iso = (value: number) => new Date(value).toISOString();
const hour = (offset: number, overrides: Partial<HourlyReading> = {}): HourlyReading => ({
  validAt: iso(now + offset * 3_600_000), temperatureC: 12, humidityPct: 60,
  dewPointC: 4, windKmh: 3, visibilityM: 1000, weatherCode: 0, usAqi: 50,
  pm25UgM3: 4, pm10UgM3: 8, daylight: true, ...overrides,
});
const snapshot = (hours: HourlyReading[], overrides: Partial<EnvironmentSnapshot> = {}): EnvironmentSnapshot => ({
  mode: 'live', cellKey: '28.6,77.2', locationLabel: 'Test Delhi cell', weatherFetchedAt: iso(now),
  airFetchedAt: iso(now), hours, sources: [], limitations: [], ...overrides,
});
const prefs: WindowPreferences = { start: '06:00', end: '12:00', timeZone: 'Asia/Kolkata',
  durationMinutes: 30, comfort: null };

test('advisory cutoffs, adverse precedence, freshness and temperature comfort', () => {
  for (const [visibilityM, usAqi, expected] of [
    [1000, 50, 'favourable'], [500, 50, 'caution'], [499, 50, 'consider_later'],
    [999, 0, 'caution'], [1000, 51, 'caution'], [1000, 100, 'caution'],
    [1000, 101, 'consider_later'], [-1, 50, 'uncertain'], [1000, null, 'uncertain'],
  ] as const) {
    assert.equal(assess(snapshot([]), hour(0, { visibilityM, usAqi }), now, null).status, expected);
  }
  const stale = snapshot([], { airFetchedAt: iso(now - 91 * 60_000) });
  assert.equal(assess(stale, hour(0), now, null).status, 'uncertain');
  assert.equal(assess(stale, hour(0, { visibilityM: 100 }), now, null).status, 'consider_later');
  assert.equal(assess(snapshot([]), hour(0), now, { minC: 15, maxC: 22 }).status, 'caution');
});

test('window takes earliest complete future run within local preferences', () => {
  const hours = [hour(3), hour(2), hour(1), hour(0), hour(-1)];
  const found = findWindow(snapshot(hours), now + 1, prefs);
  assert.equal(found.status, 'FOUND');
  if (found.status === 'FOUND') {
    assert.equal(found.start, '2026-12-17T03:00:00.000Z');
    assert.equal(found.end, '2026-12-17T03:30:00.000Z');
  }
  assert.equal(findWindow(snapshot(hours), now, { ...prefs, start: '10:00', end: '12:00' }).status, 'NO_FAVOURABLE_WINDOW');
  assert.equal(findWindow(snapshot([hour(0), hour(1)]), now, { ...prefs, end: '08:30', durationMinutes: 120 }).status, 'NO_FAVOURABLE_WINDOW');
  assert.equal(findWindow(snapshot([hour(0), hour(1)]), now, { ...prefs, durationMinutes: 120 }).status, 'FOUND');
});

test('window rejects gaps, missing data, nighttime, cautions, and stale input', () => {
  for (const hours of [[hour(0)], [], [hour(0), hour(2)], [hour(0), hour(1, { daylight: false })],
    [hour(0), hour(1, { usAqi: null })], [hour(0), hour(1, { usAqi: 51 })]]) {
    assert.equal(findWindow(snapshot(hours), now, prefs).status, 'NO_FAVOURABLE_WINDOW');
  }
  assert.equal(findWindow(snapshot([hour(0), hour(1)], { airFetchedAt: null }), now, prefs).status, 'NO_FAVOURABLE_WINDOW');
});

const weather = {
  utc_offset_seconds: 0,
  hourly_units: { time: 'iso8601', visibility: 'm' },
  hourly: { time: ['2026-12-17T02:00', '2026-12-17T03:00'], visibility: [1100, null] },
  daily_units: { time: 'iso8601', sunrise: 'iso8601', sunset: 'iso8601' },
  daily: { time: ['2026-12-17'], sunrise: ['2026-12-17T01:40'], sunset: ['2026-12-17T12:00'] },
};
const air = {
  utc_offset_seconds: 0,
  hourly_units: { time: 'iso8601', us_aqi: 'USAQI' },
  hourly: { time: ['2026-12-17T03:00', '2026-12-17T04:00'], us_aqi: [30, 110] },
};

test('provider parser validates timestamp, array lengths, units and preserves null', () => {
  const output = parseProvider('weather', weather, iso(now));
  assert.equal(output.rows[iso(now)]?.daylight, true);
  assert.equal(output.rows[iso(now + 3_600_000)]?.visibilityM, null);
  assert.throws(() => parseProvider('weather', { ...weather, utc_offset_seconds: 3600 }, iso(now)));
  assert.throws(() => parseProvider('weather', { ...weather, hourly_units: { ...weather.hourly_units, visibility: 'km' } }, iso(now)));
  assert.throws(() => parseProvider('weather', { ...weather, hourly: { ...weather.hourly, visibility: [1] } }, iso(now)));
  assert.throws(() => parseProvider('weather', { ...weather, hourly: { ...weather.hourly, time: ['2026-02-31T02:00', '2026-12-17T03:00'] } }, iso(now)));
});

test('upstream timeout retries once and concurrent requests share the refresh', async () => {
  const store = memoryStore();
  let requests = 0;
  const forecasts = environmentService(store, async input => {
    if (String(input).includes('air-quality')) return Response.json(air);
    requests++;
    if (requests === 1) throw new DOMException('Synthetic timeout', 'TimeoutError');
    return Response.json(weather);
  }, () => now);
  const [one, two] = await Promise.all([forecasts(28.6, 77.2), forecasts(28.61, 77.21)]);
  assert.equal(one, two);
  assert.equal(requests, 2);
});

test('provider join uses timestamps, cache cells coalesce, and 429 preserves stale data', async () => {
  let clock = now;
  let weatherRequests = 0;
  let airRequests = 0;
  const forecasts = environmentService(memoryStore(() => clock), async input => {
    if (String(input).includes('air-quality')) {
      airRequests++;
      return clock === now ? Response.json(air) : new Response('', { status: 429 });
    }
    weatherRequests++;
    return Response.json(weather);
  }, () => clock);
  const first = await forecasts(28.61, 77.21);
  assert.equal(first.hours[0]?.usAqi, null);
  assert.equal(first.hours[1]?.usAqi, 30);
  assert.equal(first.hours[2]?.visibilityM, null);
  await forecasts(28.59, 77.2);
  assert.deepEqual([weatherRequests, airRequests], [1, 1]);
  clock += 91 * 60_000;
  const next = await forecasts(28.61, 77.21);
  assert.equal(next.weatherFetchedAt, iso(clock));
  assert.equal(next.airFetchedAt, iso(now));
  assert.equal(assess(next, first.hours[1] ?? null, clock, null).status, 'uncertain');
  await forecasts(28.61, 77.21);
  assert.deepEqual([weatherRequests, airRequests], [2, 2]);
});

test('HTTP contract covers adult onboarding, preference version conflicts, environment and voice fallback', async () => {
  const store = memoryStore();
  const forecasts = environmentService(store, async input =>
    Response.json(String(input).includes('air-quality') ? air : weather));
  const api = createApi({ store, environment: forecasts, voice: async () => { throw new Error('Synthetic Polly failure'); } });
  const request = (path: string, init?: RequestInit) => api(new Request(`http://localhost/v1${path}`, init));
  assert.equal((await request('/environment')).status, 401);
  const device = await request('/devices', { method: 'POST', body: JSON.stringify({ role: 'adult' }) });
  assert.equal(device.status, 201);
  const { data: { token } } = await device.json();
  assert.match(token, /^[a-f0-9]{64}$/);
  const headers = { Authorization: `Bearer ${token}` };
  assert.equal((await request('/environment', { headers })).status, 400);
  const put = () => request('/preferences', { method: 'PUT', headers,
    body: JSON.stringify({ expectedVersion: 0, location: { lat: 28.6139, lon: 77.209 } }) });
  const results = await Promise.all([put(), put()]);
  assert.deepEqual(results.map(response => response.status).sort(), [200, 409]);
  const environment = await request('/environment', { headers });
  assert.equal(environment.status, 200);
  assert.equal((await environment.json()).data.snapshot.cellKey, '28.6,77.2');

  // Verify live Open-Meteo current 15-min readings and explicit ?refresh=1 cache bypass.
  let fetchCount = 0;
  const liveStore = memoryStore(() => now);
  const liveForecasts = environmentService(liveStore, async input => {
    fetchCount++;
    const isAir = String(input).includes('air-quality');
    return Response.json(isAir
      ? {
          ...air,
          current_units: { time: 'iso8601', us_aqi: 'USAQI', pm2_5: 'μg/m³', pm10: 'μg/m³' },
          current: { time: '2026-12-17T02:00', us_aqi: 184, pm2_5: 76.4, pm10: 80.6 },
        }
      : {
          ...weather,
          current_units: { time: 'iso8601', temperature_2m: '°C', visibility: 'm', wind_speed_10m: 'km/h', is_day: '' },
          current: { time: '2026-12-17T02:45', temperature_2m: 19.8, visibility: 7560, wind_speed_10m: 4.7, is_day: 1 },
        },
    );
  }, () => now);
  const liveApi = createApi({ store: liveStore, environment: liveForecasts, voice: async () => null });
  const liveReq = (p: string, init?: RequestInit) => liveApi(new Request(`http://localhost/v1${p}`, init));
  const liveDev = await (await liveReq('/devices', { method: 'POST', body: JSON.stringify({ role: 'adult' }) })).json();
  const liveHdr = { Authorization: `Bearer ${liveDev.data.token}` };
  await liveReq('/preferences', { method: 'PUT', headers: liveHdr, body: JSON.stringify({ expectedVersion: 0, location: { lat: 28.6, lon: 77.2 } }) });

  const env1 = (await (await liveReq('/environment', { headers: liveHdr })).json()).data;
  assert.equal(env1.current.temperatureC, 19.8);
  assert.equal(env1.current.usAqi, 184);
  assert.equal(fetchCount, 2);

  await liveReq('/environment', { headers: liveHdr });
  assert.equal(fetchCount, 2);

  await liveReq('/environment?refresh=1', { headers: liveHdr });
  assert.equal(fetchCount, 4);
  const voice = await request('/voice/consider_later?lang=hi', { headers });
  const { data } = await voice.json();
  assert.equal(data.status, 'unavailable');
  assert.equal(data.audioUrl, null);
  assert.match(data.text, /[\u0900-\u097F]/u);
  assert.equal((await request('/voice/arbitrary-text', { headers })).status, 404);
});

test('a failed concurrent refresh cannot replace a newer successful source', async () => {
  const store = memoryStore(() => now);
  const slowFailure = Promise.withResolvers<Response>();
  const weatherStarted = Promise.withResolvers<void>();
  const failing = environmentService(store, async input => {
    if (String(input).includes('air-quality')) return Response.json(air);
    weatherStarted.resolve();
    return slowFailure.promise;
  }, () => now);
  const succeeding = environmentService(store, async input =>
    Response.json(String(input).includes('air-quality') ? air : weather), () => now);
  const pending = failing(28.6, 77.2);
  await weatherStarted.promise;
  await succeeding(28.6, 77.2);
  slowFailure.resolve(new Response('', { status: 429 }));
  assert.equal((await pending).weatherFetchedAt, iso(now));
  assert.equal((await succeeding(28.6, 77.2)).hours[0]?.visibilityM, 1100);
});

test('relative comparison keeps absolute advisory thresholds and skips stale or worse conditions', () => {
  const current = hour(0, { usAqi: 170, visibilityM: 1100 });
  const better = hour(2, { usAqi: 130, visibilityM: 1900 });
  const data = snapshot([hour(1, { usAqi: 10, visibilityM: 300 }), better, hour(3, { daylight: false }), current]);
  assert.equal(findWindow(data, now, prefs).status, 'NO_FAVOURABLE_WINDOW');
  assert.equal(assess(data, current, now, null).status, 'consider_later');
  assert.deepEqual(compareUpcomingHour(data, current, now, null), {
    validAt: better.validAt, usAqi: 130, visibilityM: 1900, advisory: 'consider_later',
  });
  assert.equal(compareUpcomingHour(data, current, now + 91 * 60_000, null), null);
  assert.equal(compareUpcomingHour(data, { ...current, usAqi: null }, now, null), null);
});

test('server-side Apnapan status, voice cloning upload, and speech routes work with auth', async () => {
  const store = memoryStore();
  const forecasts = environmentService(store, async input =>
    Response.json(String(input).includes('air-quality') ? air : weather));
  let capturedSpeaker = '';
  let capturedText = '';
  const api = createApi({
    store,
    environment: forecasts,
    voice: async () => null,
    apnapan: {
      isConfigured: () => true,
      async getStatus() {
        return {
          configured: true,
          canClone: true,
          tier: 'starter',
          voices: [{ voiceId: 'voice_test_123', name: 'Sarah', category: 'premade' }],
        };
      },
      async cloneVoice(input) {
        capturedSpeaker = input.speakerName;
        assert.ok(input.audioBytes.byteLength > 0);
        return { voiceId: 'voice_test_123' };
      },
      async synthesizeSpeech(input) {
        capturedText = input.text;
        return {
          audioBase64: Buffer.from('ID3-mock-mp3').toString('base64'),
          contentType: 'audio/mpeg',
        };
      },
    },
  });
  const request = (path: string, init?: RequestInit) => api(new Request(`http://localhost/v1${path}`, init));

  assert.equal((await request('/apnapan/status')).status, 401);
  const device = await request('/devices', { method: 'POST', body: JSON.stringify({ role: 'adult' }) });
  const { data: { token } } = await device.json();
  const headers = { Authorization: `Bearer ${token}` };

  const statusRes = await request('/apnapan/status', { headers });
  assert.equal(statusRes.status, 200);
  assert.deepEqual((await statusRes.json()).data, {
    configured: true,
    canClone: true,
    tier: 'starter',
    voices: [{ voiceId: 'voice_test_123', name: 'Sarah', category: 'premade' }],
  });

  const invalidClone = await request('/apnapan/clone', { method: 'POST', headers, body: '{}' });
  assert.equal(invalidClone.status, 400);

  const form = new FormData();
  form.append('name', 'Ved');
  form.append('file', new Blob(['mock-audio-bytes'], { type: 'audio/webm' }), 'sample.webm');
  const cloneRes = await request('/apnapan/clone', { method: 'POST', headers, body: form });
  assert.equal(cloneRes.status, 201);
  const cloneData = (await cloneRes.json()).data;
  assert.equal(cloneData.voiceId, 'voice_test_123');
  assert.equal(cloneData.speakerName, 'Ved');
  assert.match(cloneData.shareCode, /^[0-9A-F]{6}$/);
  assert.equal(capturedSpeaker, 'Ved');

  const otherDevice = await request('/devices', { method: 'POST', body: JSON.stringify({ role: 'adult' }) });
  const thirdDevice = await request('/devices', { method: 'POST', body: JSON.stringify({ role: 'adult' }) });
  const { data: { token: otherToken } } = await otherDevice.json();
  const { data: { token: thirdToken } } = await thirdDevice.json();
  const otherHeaders = { Authorization: `Bearer ${otherToken}` };
  const thirdHeaders = { Authorization: `Bearer ${thirdToken}` };
  assert.equal((await request('/apnapan/speak', {
    method: 'POST',
    headers: otherHeaders,
    body: JSON.stringify({ voiceId: 'voice_test_123', text: 'सुबह की हवा ठंडी है।', language: 'hi' }),
  })).status, 403);

  // Concurrent share-code claims must both succeed without clobbering each other's VOICE_GRANT#.
  const [claimRes, thirdClaimRes] = await Promise.all([
    request(`/apnapan/status?shareCode=${cloneData.shareCode}`, { headers: otherHeaders }),
    request(`/apnapan/status?shareCode=${cloneData.shareCode}`, { headers: thirdHeaders }),
  ]);
  assert.equal(claimRes.status, 200);
  assert.equal(thirdClaimRes.status, 200);
  assert.deepEqual((await claimRes.json()).data.sharedVoice, {
    voiceId: 'voice_test_123',
    speakerName: 'Ved',
    packClips: [],
  });
  assert.equal((await request('/replay/2025-12-24', { headers: otherHeaders })).status, 200);

  const speakRes = await request('/apnapan/speak', {
    method: 'POST',
    headers: otherHeaders,
    body: JSON.stringify({ voiceId: 'voice_test_123', text: 'सुबह की हवा ठंडी है।', language: 'hi' }),
  });
  assert.equal(speakRes.status, 200);
  const spoken = (await speakRes.json()).data;
  assert.equal(spoken.contentType, 'audio/mpeg');
  assert.equal(Buffer.from(spoken.audioBase64, 'base64').toString('utf8'), 'ID3-mock-mp3');
  assert.equal(capturedText, 'सुबह की हवा ठंडी है।');

  const thirdSpeakRes = await request('/apnapan/speak', {
    method: 'POST',
    headers: thirdHeaders,
    body: JSON.stringify({ voiceId: 'voice_test_123', text: 'नमस्ते।', language: 'hi' }),
  });
  assert.equal(thirdSpeakRes.status, 200);
  assert.equal(capturedText, 'नमस्ते।');
});

test('chatterbox custom voice clones WAV, chunks long Hindi text, caches, and merges WAV cleanly', async () => {
  const buildTinyWav = (fill: number) => {
    const b = Buffer.alloc(48, fill);
    b.write('RIFF', 0, 'ascii');
    b.writeUInt32LE(40, 4);
    b.write('WAVE', 8, 'ascii');
    b.write('fmt ', 12, 'ascii');
    b.writeUInt32LE(16, 16);
    b.writeUInt16LE(1, 20);
    b.writeUInt16LE(1, 22);
    b.writeUInt32LE(24000, 24);
    b.writeUInt32LE(48000, 28);
    b.writeUInt16LE(2, 32);
    b.writeUInt16LE(16, 34);
    b.write('data', 36, 'ascii');
    b.writeUInt32LE(4, 40);
    return b;
  };

  assert.equal(chunkTtsText('पहला वाक्य। दूसरा वाक्य।', 14).length, 2);
  const merged = concatWavBuffers([buildTinyWav(1), buildTinyWav(2)]);
  assert.equal(merged.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(merged.readUInt32LE(40), 8);

  let uploadCalls = 0;
  let ttsCalls = 0;
  const service = apnapanVoiceService({
    blobStore: memoryAudioBlobStore(),
    baseUrl: 'https://chatterbox.example.test',
    fetcher: async (input, init) => {
      const url = String(input);
      if (url.endsWith('/gradio_api/upload')) {
        uploadCalls++;
        return Response.json(['/tmp/gradio/ref.wav']);
      }
      if (url.endsWith('/gradio_api/call/generate_tts_audio')) {
        ttsCalls++;
        assert.ok(String(init?.body).includes('"hi"'));
        return Response.json({ event_id: 'evt-1' });
      }
      if (url.endsWith('/gradio_api/call/generate_tts_audio/evt-1')) {
        return new Response(
          'event: complete\ndata: [{"url":"https://chatterbox.example.test/gradio_api/file=out.wav"}]\n\n',
          { status: 200 },
        );
      }
      return new Response(buildTinyWav(3), { status: 200 });
    },
  });

  const status = await service.getStatus();
  assert.equal(status.configured, true);
  assert.equal(status.canClone, true);
  const { voiceId } = await service.cloneVoice({
    speakerName: 'Ved',
    audioBytes: buildTinyWav(7),
    contentType: 'audio/wav',
    filename: 'ref.wav',
  });
  assert.match(voiceId, /^cb_/);
  assert.equal(uploadCalls, 1);

  const first = await service.synthesizeSpeech({ voiceId, text: 'नमस्ते दादाजी।', language: 'hi' });
  const second = await service.synthesizeSpeech({ voiceId, text: 'नमस्ते दादाजी।', language: 'hi' });
  assert.equal(first.contentType, 'audio/wav');
  assert.equal(first.audioBase64, second.audioBase64);
  assert.equal(ttsCalls, 1);

  let gpuHealthCalls = 0;
  let gpuSpeakCalls = 0;
  const gpuService = apnapanVoiceService({
    blobStore: memoryAudioBlobStore(),
    customVoiceUrl: 'http://127.0.0.1:8008',
    fetcher: async (input, init) => {
      const url = String(input);
      if (url.endsWith('/prepare')) {
        gpuHealthCalls++;
        return Response.json({ ok: true });
      }
      gpuSpeakCalls++;
      const payload = JSON.parse(String(init?.body)) as { refAudioBase64: string; language: string };
      assert.ok(payload.refAudioBase64.length > 0);
      assert.equal(payload.language, 'hi');
      return Response.json({ audioBase64: buildTinyWav(9).toString('base64'), contentType: 'audio/wav' });
    },
  });
  const gpuClone = await gpuService.cloneVoice({
    speakerName: 'Ved',
    audioBytes: buildTinyWav(4),
    contentType: 'audio/wav',
    filename: 'ved.wav',
  });
  const gpuSpoken = await gpuService.synthesizeSpeech({ voiceId: gpuClone.voiceId, text: 'सुबह की हवा साफ़ है।', language: 'hi' });
  assert.equal(gpuHealthCalls, 1);
  assert.equal(gpuSpeakCalls, 1);
  assert.equal(gpuSpoken.contentType, 'audio/wav');

  const memStore = memoryAudioBlobStore();
  const s3SignedService = apnapanVoiceService({
    blobStore: {
      ...memStore,
      async getSignedUrl(key) { return `https://s3.example.test/${key}`; },
    },
    customVoiceUrl: 'http://127.0.0.1:8008',
    fetcher: async url => String(url).endsWith('/prepare')
      ? Response.json({ ok: true })
      : Response.json({ audioBase64: buildTinyWav(8).toString('base64'), contentType: 'audio/wav' }),
  });
  const signedClone = await s3SignedService.cloneVoice({
    speakerName: 'Ved', audioBytes: buildTinyWav(5), contentType: 'audio/wav', filename: 'ved.wav',
  });
  const signedSpoken = await s3SignedService.synthesizeSpeech({
    voiceId: signedClone.voiceId,
    text: 'नमस्ते।',
    language: 'hi',
    packClipKey: 'road_fog_alert',
  });
  assert.match(signedSpoken.audioUrl ?? '', /^https:\/\/s3\.example\.test\/packs\/apnapan\/.*\/hi\/road_fog_alert\.wav$/);
  assert.equal(signedSpoken.audioBase64, undefined);
});
