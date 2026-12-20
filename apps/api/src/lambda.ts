import { createHash } from 'node:crypto';
import type { APIGatewayProxyEventV2, ScheduledEvent } from 'aws-lambda';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { PollyClient, SynthesizeSpeechCommand } from '@aws-sdk/client-polly';
import { HeadObjectCommand, PutObjectCommand, GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createApi } from './api.js';
import type { Voice } from './api.js';
import { apnapanVoiceService, memoryAudioBlobStore } from './chatterbox.js';
import type { AudioBlobStore } from './chatterbox.js';
import { elevenLabsService } from './elevenlabs.js';
import { environmentService } from './environment.js';
import type { Store } from './environment.js';
import { familyService } from './family.js';
import { dynamoFamilyStore } from './family-store.js';
import { telegramAdapter } from './telegram.js';

const tableName = process.env.TABLE_NAME;
const bucket = process.env.AUDIO_BUCKET;
const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({ maxAttempts: 2 }), {
  marshallOptions: { removeUndefinedValues: true },
});
const polly = new PollyClient({ maxAttempts: 2 });
const s3 = new S3Client({ maxAttempts: 2 });

const store: Store = {
  async get<T>(pk: string) {
    const { Item } = await dynamo.send(new GetCommand({ TableName: tableName, Key: { pk }, ConsistentRead: true }));
    if (!Item || (typeof Item.expiry === 'number' && Item.expiry <= Date.now())) return undefined;
    return Item.value as T;
  },
  async put(pk, value, expiresAt) {
    await dynamo.send(new PutCommand({
      TableName: tableName, Item: { pk, value, expiry: expiresAt,
        expiresAtEpoch: expiresAt === undefined ? undefined : Math.ceil(expiresAt / 1000) },
    }));
  },
  async comparePut(pk, value, expectedVersion, expiresAt) {
    try {
      await dynamo.send(new PutCommand({
        TableName: tableName, Item: { pk, value, expiry: expiresAt,
          expiresAtEpoch: expiresAt === undefined ? undefined : Math.ceil(expiresAt / 1000) },
        ConditionExpression: expectedVersion === 0
          ? 'attribute_not_exists(pk) OR expiry <= :now' : '#value.#version = :expected',
        ExpressionAttributeNames: expectedVersion === 0 ? undefined : { '#value': 'value', '#version': 'version' },
        ExpressionAttributeValues: expectedVersion === 0 ? { ':now': Date.now() } : { ':expected': expectedVersion },
      }));
      return true;
    } catch (error) {
      if (error instanceof Error && error.name === 'ConditionalCheckFailedException') return false;
      throw error;
    }
  },
};
const preferredVoice = process.env.HINDI_VOICE === 'Aditi' ? 'Aditi' : 'Kajal';
const audioPending = new Map<string, Promise<void>>();

async function ensureAudio(key: string, text: string, voiceId: 'Aditi' | 'Kajal', language: 'hi' | 'en') {
  try {
    await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return;
  } catch (error) {
    // S3 returns 403 for a missing object when the role has no ListBucket permission.
    const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
    if (status !== 404 && status !== 403) throw error;
  }
  const response = await polly.send(new SynthesizeSpeechCommand({
    LanguageCode: language === 'hi' ? 'hi-IN' : 'en-IN',
    VoiceId: voiceId, Engine: voiceId === 'Kajal' ? 'neural' : 'standard',
    OutputFormat: 'mp3', Text: text,
  }));
  const bytes = await response.AudioStream?.transformToByteArray();
  if (!bytes?.length) throw new Error('Empty Polly response');
  try {
    await s3.send(new PutObjectCommand({
      Bucket: bucket, Key: key, Body: bytes, ContentType: 'audio/mpeg', IfNoneMatch: '*',
    }));
  } catch (error) {
    const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
    if (status !== 412) throw error;
  }
}

const voice: Voice = async (text, language) => {
  if (!bucket) return null;
  const voices: ('Kajal' | 'Aditi')[] = language === 'hi' && preferredVoice === 'Kajal'
    ? ['Kajal', 'Aditi'] : ['Aditi'];
  for (const voiceId of voices) {
    const engine = voiceId === 'Kajal' ? 'neural' : 'standard';
    const id = createHash('sha256').update(JSON.stringify(['v1', language, voiceId, engine, text])).digest('hex');
    const key = `voice/${id}.mp3`;
    try {
      let pending = audioPending.get(key);
      if (!pending) {
        pending = ensureAudio(key, text, voiceId, language).finally(() => audioPending.delete(key));
        audioPending.set(key, pending);
      }
      await pending;
      const audioUrl = await getSignedUrl(s3, new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn: 300 });
      return { audioUrl, expiresAt: new Date(Date.now() + 300_000).toISOString() };
    } catch (error) {
      console.warn(JSON.stringify({ code: 'VOICE_UNAVAILABLE', voiceId, kind: error instanceof Error ? error.name : 'Unknown' }));
      if (!(error instanceof Error && ['EngineNotSupportedException', 'LanguageNotSupportedException',
        'InvalidParameterValueException'].includes(error.name))) break;
    }
  }
  return null;
};

const s3AudioStore: AudioBlobStore = bucket
  ? {
      async get(key) {
        try {
          const obj = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
          const bytes = await obj.Body?.transformToByteArray();
          return bytes ?? null;
        } catch (error) {
          const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
          if (status === 404 || status === 403) return null;
          throw error;
        }
      },
      async put(key, bytes, contentType) {
        await s3.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: bytes, ContentType: contentType }));
      },
      async getSignedUrl(key) {
        return getSignedUrl(s3, new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn: 300 });
      },
    }
  : memoryAudioBlobStore();

const environment = environmentService(store);
const apnapan = apnapanVoiceService({
  blobStore: s3AudioStore,
  elevenLabs: elevenLabsService(),
});
const familySecret = process.env.FAMILY_STATE_SECRET;
const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
const botToken = process.env.TELEGRAM_BOT_TOKEN;
const botUsername = process.env.TELEGRAM_BOT_USERNAME;
const telegram = botToken && botUsername && webhookSecret && /^[\w-]{32,256}$/.test(webhookSecret)
  ? telegramAdapter(botToken, botUsername).transport : undefined;
const family = tableName && familySecret && familySecret.length >= 32
  ? familyService({ store: dynamoFamilyStore(dynamo, tableName), secret: familySecret, telegram }) : undefined;
const api = createApi({
  store,
  environment,
  voice,
  apnapan,
  family,
  telegramWebhookSecret: telegram ? webhookSecret : undefined,
});

export async function handler(event: APIGatewayProxyEventV2 | ScheduledEvent) {
  if ('source' in event) {
    const points = (process.env.REFRESH_CELLS ?? '').split(';').filter(Boolean).slice(0, 10);
    let failures = 0;
    // Sequential fetches keep scheduled upstream traffic predictable.
    for (const point of points) {
      const [lat, lon] = point.split(',').map(Number);
      if (lat === undefined || lon === undefined || !Number.isFinite(lat) || !Number.isFinite(lon) ||
          Math.abs(lat) > 90 || Math.abs(lon) > 180) {
        failures++;
        continue;
      }
      try {
        await environment(lat, lon);
      } catch {
        failures++;
      }
    }
    console.info(JSON.stringify({ code: 'SCHEDULED_REFRESH', cells: points.length, failures }));
    return;
  }
  const method = event.requestContext.http.method;
  const headers = new Headers();
  for (const [name, value] of Object.entries(event.headers ?? {})) {
    if (value !== undefined) headers.set(name, value);
  }
  const maxBodyBytes = event.rawPath === '/v1/apnapan/clone' ? 7_200_000 : 8192;
  if (event.body && event.body.length > maxBodyBytes) {
    return {
      statusCode: 400, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
      body: JSON.stringify({ error: { code: 'INVALID_INPUT', message: maxBodyBytes > 8192 ? 'Request body exceeds 5 MiB.' : 'Request body exceeds 4 KiB.' },
        requestId: event.requestContext.requestId }),
    };
  }
  const body = event.body && (event.isBase64Encoded ? Buffer.from(event.body, 'base64') : event.body);
  const url = `https://sahaara.invalid${event.rawPath}${event.rawQueryString ? `?${event.rawQueryString}` : ''}`;
  const response = await api(new Request(url, {
    method, headers, body: method === 'GET' || method === 'HEAD' ? undefined : body || undefined,
  }), event.requestContext.requestId, event.requestContext.http.sourceIp);
  return { statusCode: response.status, headers: Object.fromEntries(response.headers), body: await response.text() };
}
