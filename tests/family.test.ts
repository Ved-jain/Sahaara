import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApi } from '../apps/api/src/api.js';
import { environmentService, memoryStore } from '../apps/api/src/environment.js';
import { familyService } from '../apps/api/src/family.js';
import { telegramAdapter } from '../apps/api/src/telegram.js';
import type { Telegram } from '../apps/api/src/family.js';

function setup(telegram?: Telegram) {
  let now = Date.now();
  const service = familyService({ telegram, clock: () => now });
  const store = memoryStore();
  const api = createApi({ store, environment: environmentService(store), voice: async () => null, family: service });
  async function call(path: string, token?: string, data?: object, expected = 200) {
    const response = await api(new Request(`http://localhost/v1${path}`, {
      method: data ? 'POST' : 'GET', body: data ? JSON.stringify(data) : undefined,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }));
    const body = await response.json();
    assert.equal(response.status, expected, JSON.stringify(body));
    return body.data;
  }
  const device = async (role: string) => (await call('/devices', undefined, { role }, 201)).token as string;
  async function paired(alerts: boolean) {
    const adult = await device('adult');
    const family = await device('family');
    const { code } = await call('/pairing/codes', adult, {});
    const { id } = await call('/pairing/claim', family, { code });
    await call(`/pairing/${id}/approve`, adult, { shareStatus: true, shareAlerts: alerts });
    return { adult, family, id };
  }
  return { call, device, paired, service, clock: () => now, tick: (ms: number) => { now += ms; } };
}

test('role checks, one-time codes, and explicit approval precede sharing', async () => {
  const { call, device, tick } = setup();
  const adult = await device('adult');
  const other = await device('adult');
  const family = await device('family');
  await call('/preferences', family, undefined, 403);
  await call('/environment', family, undefined, 403);
  await call('/family/status', adult, undefined, 403);
  const { code: expired } = await call('/pairing/codes', adult, {});
  tick(601_000);
  await call('/pairing/claim', family, { code: expired }, 404);
  const { code } = await call('/pairing/codes', adult, {});
  const { id } = await call('/pairing/claim', family, { code });
  const unrelated = await device('family');
  await call('/pairing/claim', unrelated, { code }, 404);
  const input = { mode: 'live', linkId: id, zone: { lat: 28.6, lon: 77.2, radiusM: 150 } };
  await call('/walks', adult, input, 404);
  assert.deepEqual(await call('/family/status', family), []);
  await call(`/pairing/${id}/approve`, family, { shareStatus: true, shareAlerts: true }, 403);
  await call(`/pairing/${id}/approve`, other, { shareStatus: true, shareAlerts: true }, 404);
  await call(`/pairing/${id}/approve`, adult, { shareStatus: false, shareAlerts: true }, 400);
  await call(`/pairing/${id}/approve`, adult, { shareStatus: true, shareAlerts: false });
  await call('/walks', adult, { ...input, mode: 'simulation' }, 400);
  const walk = await call('/walks', adult, input);
  await call(`/walks/${walk.id}/status`, unrelated, undefined, 404);
  const [status] = await call('/family/status', family);
  assert.equal(status.phase, 'uncertain');
  assert.ok(!JSON.stringify(status).includes('28.6'));
});

test('pairing claims are throttled and simultaneous claims consume a code once', async () => {
  const { call, device } = setup();
  const adult = await device('adult');
  const a = await device('family');
  const b = await device('family');
  const { code } = await call('/pairing/codes', adult, {});
  const result = await Promise.allSettled([call('/pairing/claim', a, { code }), call('/pairing/claim', b, { code })]);
  assert.equal(result.filter(entry => entry.status === 'fulfilled').length, 1);
  const c = await device('family');
  for (let i = 0; i < 5; i++) await call('/pairing/claim', c, { code: '0000000000' }, 404);
  await call('/pairing/claim', c, { code: '0000000000' }, 429);
});

test('pause rejects older GPS, duplicate sequences are ignored, and completion or revocation stops sharing', async () => {
  const { call, paired, clock, tick } = setup();
  const { adult, family, id } = await paired(false);
  const zone = { lat: 28.6, lon: 77.2, radiusM: 150 };
  const walk = await call('/walks', adult, { mode: 'live', linkId: id, zone });
  const path = `/walks/${walk.id}`;
  const fix = { lat: zone.lat, lon: zone.lon, accuracyM: 10, at: clock(), sequence: 0 };
  assert.equal((await call(path + '/samples', adult, fix)).status, 'INSIDE');
  await call(path + '/samples', family, fix, 403);
  await call(path + '/pause', adult, {});
  assert.equal((await call(path + '/samples', adult, { ...fix, sequence: 1 })).phase, 'paused');
  tick(31_000);
  assert.equal((await call(path + '/status', family)).phase, 'paused');
  assert.equal((await call(path + '/samples', adult, { ...fix, at: clock(), sequence: 1 })).phase, 'active');
  assert.equal((await call(path + '/samples', adult, { ...fix, at: clock(), sequence: 1, lat: 50 })).status, 'INSIDE');
  await call(path + '/end', adult, {});
  assert.equal((await call(path + '/samples', adult, { ...fix, at: clock(), sequence: 10 })).phase, 'completed');
  await call(`/pairing/${id}/revoke`, family, {});
  assert.deepEqual(await call('/family/status', family), []);
  await call(path + '/status', family, undefined, 404);
  await call(path + '/samples', adult, fix, 404);
});

test('Telegram links are single use and sustained real exits claim one delivery per episode', async () => {
  const sends: number[] = [];
  const { call, paired, clock, tick, service } = setup({
    bot: 'test_sahaara_bot', send: async (chat) => { sends.push(chat); return 'failed'; },
  });
  const { adult, family, id } = await paired(true);
  const { url } = await call('/telegram/link', family, {});
  const token = new URL(url).searchParams.get('start')!;
  assert.ok(await service.bindTelegram(token, 12345));
  assert.equal(await service.bindTelegram(token, 54321), false);
  const zone = { lat: 28.6, lon: 77.2, radiusM: 150 };
  const walk = await call('/walks', adult, { mode: 'live', linkId: id, zone });
  const path = `/walks/${walk.id}`;
  const fix = { lat: 28.603, lon: zone.lon, accuracyM: 10 };
  for (let i = 0; i < 5; i++) {
    const status = await call(path + '/samples', adult, { ...fix, at: clock(), sequence: i });
    assert.equal(status.alert, null);
    tick(10_000);
  }
  const departure = { ...fix, at: clock(), sequence: 5 };
  await Promise.all([call(path + '/samples', adult, departure), call(path + '/samples', adult, departure)]);
  assert.deepEqual(sends, [12345]);
  assert.equal((await call(path + '/status', family)).alert.delivery, 'failed');
  for (let i = 0; i < 2; i++) {
    tick(10_000);
    await call(path + '/samples', adult, { ...fix, lat: zone.lat, at: clock(), sequence: 6 + i });
  }
  assert.equal((await call(path + '/status', family)).status, 'INSIDE');
  await call(`/pairing/${id}/revoke`, adult, {});
  assert.deepEqual(sends, [12345]);
});

test('Telegram polling binds private start commands and transport handles uncertain responses', async () => {
  const token = 'a'.repeat(32);
  let offset = -1;
  const transport = telegramAdapter('123:fake', 'test_bot', async (url, init) => {
    const input = JSON.parse(String(init?.body));
    if (String(url).endsWith('/sendMessage')) {
      assert.equal(input.chat_id, 88);
      assert.doesNotMatch(input.text, /https:|latitude/);
      throw new Error('synthetic timeout');
    }
    offset = input.offset;
    return Response.json({ ok: true, result: offset ? [] : [
      { update_id: 3, message: { text: '/start ' + token, chat: { id: 88, type: 'private' } } },
      { update_id: 4, message: { text: '/start ' + token, chat: { id: -1, type: 'group' } } },
    ] });
  });
  const binds: string[] = [];
  const bind = (secret: string, chat: number) => { binds.push(secret + ':' + chat); return true; };
  await transport.poll(bind);
  await transport.poll(bind);
  assert.equal(offset, 5);
  assert.deepEqual(binds, [token + ':88']);
  assert.equal(await transport.transport.send(88), 'uncertain');
});

test('archive is adult-only, whitelisted, and read-only with recorded timestamps', async () => {
  const { call, device } = setup();
  const adult = await device('adult');
  const family = await device('family');
  const replay = await call('/replay/2025-12-24', adult);
  assert.equal(replay.mode, 'historical_replay');
  assert.equal(replay.station, 'VIDP');
  assert.equal(replay.observations.length, 48);
  assert.equal(replay.observations[0].at, '2025-12-24T00:00:00Z');
  assert.equal(replay.observations[0].visibilityM, 257);
  assert.ok(replay.observations.every((item: { at: string }) => item.at.startsWith('2025-12-24T')));
  assert.deepEqual(await call('/family/status', family), []);
  await call('/replay/2025-12-24', family, undefined, 403);
  await call('/replay/2025-12-25', adult, undefined, 404);
});

test('Telegram webhook requires its dedicated secret and cannot replay a consumed token', async () => {
  const secret = 'test-webhook-secret-not-a-real-token';
  const store = memoryStore();
  const telegram = { bot: 'test_bot', send: async () => 'sent' as const };
  const family = familyService({ telegram });
  const api = createApi({ store, family, environment: environmentService(store), voice: async () => null,
    telegramWebhookSecret: secret });
  const post = (path: string, body: object, headers = {}) => api(new Request('http://localhost/v1' + path, {
    method: 'POST', body: JSON.stringify(body), headers,
  }));
  const response = await post('/devices', { role: 'family' });
  const { token } = (await response.json()).data;
  const headers = { Authorization: 'Bearer ' + token };
  const link = await post('/telegram/link', {}, headers);
  const binding = new URL((await link.json()).data.url).searchParams.get('start');
  const update = (id: number) => ({ message: { text: '/start ' + binding, chat: { id, type: 'private' } } });
  assert.equal((await post('/telegram/webhook', update(88), headers)).status, 403);
  assert.equal((await post('/telegram/webhook', update(88), { 'X-Telegram-Bot-Api-Secret-Token': secret })).status, 200);
  assert.equal(await family.bindTelegram(binding!, 99), false);
});
