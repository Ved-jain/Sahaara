import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { CreateTableCommand, DeleteTableCommand, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
import { familyService } from '../apps/api/src/family.js';
import type { Principal } from '../apps/api/src/family.js';
import { dynamoFamilyStore } from '../apps/api/src/family-store.js';

const endpoint = process.env.SAHAARA_DYNAMODB_LOCAL;

test('DynamoDB Local enforces single-use consent and delivery across independent service instances', {
  skip: !endpoint && 'Set SAHAARA_DYNAMODB_LOCAL to a local DynamoDB endpoint.',
}, async () => {
  const url = new URL(endpoint!);
  assert.ok(url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname));
  const connection = () => new DynamoDBClient({
    endpoint, region: 'ap-southeast-2', credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
  });
  const first = connection();
  const second = connection();
  const table = 'SahaaraTest-' + randomUUID();
  await first.send(new CreateTableCommand({ TableName: table, BillingMode: 'PAY_PER_REQUEST',
    KeySchema: [{ AttributeName: 'pk', KeyType: 'HASH' }], AttributeDefinitions: [{ AttributeName: 'pk', AttributeType: 'S' }] }));
  try {
    let now = Date.now();
    const sent: number[] = [];
    const clock = () => now;
    const expiry = new Date(now + 86_400_000).toISOString();
    const adult: Principal = { principalId: randomUUID(), role: 'adult', expiresAt: expiry };
    const family: Principal = { principalId: randomUUID(), role: 'family', expiresAt: expiry };
    const stranger: Principal = { principalId: randomUUID(), role: 'family', expiresAt: expiry };
    const telegram = { bot: 'example_bot', send: async (chat: number) => { sent.push(chat); return 'sent' as const; } };
    const client = DynamoDBDocumentClient.from(first);
    const a = familyService({ clock, telegram, store: dynamoFamilyStore(client, table), secret: 'fixed-test-secret-for-two-workers' });
    const b = familyService({ clock, telegram, store: dynamoFamilyStore(DynamoDBDocumentClient.from(second), table), secret: 'fixed-test-secret-for-two-workers' });
    const call = (service: typeof a, principal: Principal, path: string, body?: object): Promise<unknown> =>
      service.route('/v1' + path, body ? 'POST' : 'GET', principal, async () => body, '127.0.0.1');
    const { code } = await call(a, adult, '/pairing/codes', {}) as { code: string };
    const contenders = await Promise.allSettled([
      call(a, family, '/pairing/claim', { code }),
      call(b, family, '/pairing/claim', { code }),
    ]);
    assert.equal(contenders.filter(result => result.status === 'fulfilled').length, 1);
    const links = await call(b, adult, '/pairing/requests') as { id: string }[];
    const link = links[0]!;
    assert.deepEqual(await call(a, family, '/family/status'), []);
    await call(b, adult, `/pairing/${link.id}/approve`, { shareStatus: true, shareAlerts: true });
    const linkReply = await call(a, family, '/telegram/link', {}) as { url: string };
    const bind = new URL(linkReply.url).searchParams.get('start')!;
    assert.equal(await b.bindTelegram(bind, 88), true);
    assert.equal(await a.bindTelegram(bind, 99), false);
    const zone = { lat: 28.6, lon: 77.2, radiusM: 150 };
    const walk = await call(b, adult, '/walks', { mode: 'live', linkId: link.id, zone }) as { id: string };
    const path = `/walks/${walk.id}`;
    assert.deepEqual(await call(b, stranger, '/family/status'), []);
    const fix = { lat: 28.603, lon: 77.2, accuracyM: 5 };
    for (let i = 0; i < 5; i++) {
      await call(i % 2 ? a : b, adult, path + '/samples', { ...fix, at: now, sequence: i });
      now += 10_000;
    }
    const final = { ...fix, at: now, sequence: 5 };
    await Promise.all([call(a, adult, path + '/samples', final), call(b, adult, path + '/samples', final)]);
    assert.deepEqual(sent, [88]);
    assert.equal((await call(a, family, path + '/status') as { alert: { delivery: string } }).alert.delivery, 'sent');
    now += 31_000;
    assert.equal((await call(b, family, path + '/status') as { phase: string }).phase, 'paused');
    await call(a, adult, path + '/end', {});
    assert.equal((await call(b, family, path + '/status') as { phase: string }).phase, 'completed');
    assert.equal((await client.send(new GetCommand({ TableName: table, Key: { pk: 'FAMILY#zone:' + walk.id } }))).Item, undefined);
    await call(b, family, `/pairing/${link.id}/revoke`, {});
    assert.deepEqual(await call(a, family, '/family/status'), []);
    await assert.rejects(call(a, adult, path + '/samples', final), { status: 404 });
    const pending = await call(b, adult, '/pairing/codes', {}) as { code: string };
    now += 601_000;
    await assert.rejects(call(a, family, '/pairing/claim', { code: pending.code }), { status: 404 });
  } finally {
    await first.send(new DeleteTableCommand({ TableName: table }));
    first.destroy();
    second.destroy();
  }
});
