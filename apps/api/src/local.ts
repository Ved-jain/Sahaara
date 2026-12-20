import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { createApi } from './api.js';
import { apnapanVoiceService, type AudioBlobStore } from './chatterbox.js';
import { elevenLabsService } from './elevenlabs.js';
import { familyService } from './family.js';
import { telegramAdapter } from './telegram.js';
import { environmentService, memoryStore, type Store } from './environment.js';

const localVoiceRoot = resolve('.sahaara-local-voice');
const recordsPath = join(localVoiceRoot, 'records.json');

/** Lightweight disk-backed store decorator so cloned Apnapan packs survive `dev:api` restarts locally. */
function persistentLocalStore(): Store {
  const base = memoryStore();
  const diskSnapshot = new Map<string, { value: unknown; expiresAt?: number }>();
  try {
    if (existsSync(recordsPath)) {
      const saved = JSON.parse(readFileSync(recordsPath, 'utf8')) as Record<string, { value: unknown; expiresAt?: number }>;
      for (const [k, entry] of Object.entries(saved)) {
        if (!entry.expiresAt || entry.expiresAt > Date.now()) {
          diskSnapshot.set(k, entry);
          void base.put(k, entry.value, entry.expiresAt);
        }
      }
    }
  } catch {
    // Ignore malformed local cache file on startup.
  }
  const flushDisk = () => {
    try {
      mkdirSync(localVoiceRoot, { recursive: true });
      writeFileSync(recordsPath, JSON.stringify(Object.fromEntries(diskSnapshot)), 'utf8');
    } catch {
      // Non-fatal in read-only environments.
    }
  };
  return {
    get: base.get,
    async put(key, value, expiresAt) {
      await base.put(key, value, expiresAt);
      if (key.startsWith('VOICE')) {
        diskSnapshot.set(key, { value, expiresAt });
        flushDisk();
      }
    },
    comparePut: base.comparePut,
  };
}

function localFileBlobStore(): AudioBlobStore {
  const mem = new Map<string, Uint8Array>();
  return {
    async get(key) {
      const cached = mem.get(key);
      if (cached) return cached;
      if (!key.startsWith('packs/')) return null;
      const diskPath = resolve(localVoiceRoot, key);
      if (!diskPath.startsWith(localVoiceRoot) || !existsSync(diskPath)) return null;
      const bytes = new Uint8Array(readFileSync(diskPath));
      mem.set(key, bytes);
      return bytes;
    },
    async put(key, bytes) {
      mem.set(key, bytes);
      if (!key.startsWith('packs/')) return;
      const diskPath = resolve(localVoiceRoot, key);
      if (!diskPath.startsWith(localVoiceRoot)) return;
      mkdirSync(dirname(diskPath), { recursive: true });
      writeFileSync(diskPath, bytes);
    },
  };
}

const store = persistentLocalStore();
const telegram = process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_BOT_USERNAME
  ? telegramAdapter(process.env.TELEGRAM_BOT_TOKEN, process.env.TELEGRAM_BOT_USERNAME) : undefined;
const family = familyService({ telegram: telegram?.transport });
if (telegram) setInterval(() => void telegram.poll(family.bindTelegram), 3_000).unref();
const apnapan = apnapanVoiceService({
  blobStore: localFileBlobStore(),
  elevenLabs: elevenLabsService(),
  customVoiceUrl: process.env.CUSTOM_VOICE_URL ?? 'http://127.0.0.1:8008',
});
const api = createApi({ store, environment: environmentService(store), voice: async () => null, family, apnapan });
const allowedOrigin = process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173';
const port = Number(process.env.PORT ?? 3001);

createServer(async (incoming, outgoing) => {
  if (incoming.headers.origin === allowedOrigin) {
    outgoing.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    outgoing.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
    outgoing.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    outgoing.setHeader('Vary', 'Origin');
  }
  if (incoming.method === 'OPTIONS') {
    outgoing.writeHead(204).end();
    return;
  }
  try {
    const method = incoming.method ?? 'GET';
    const headers = new Headers();
    for (const [name, value] of Object.entries(incoming.headers)) {
      if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(', ') : value);
    }
    const url = new URL(incoming.url ?? '/', `http://localhost:${port}`);
    const init: RequestInit & { duplex?: 'half' } = { headers, method };
    if (method !== 'GET' && method !== 'HEAD') {
      init.duplex = 'half';
      init.body = Readable.toWeb(incoming) as unknown as ReadableStream<Uint8Array>;
    }
    const response = await api(new Request(url, init), undefined, incoming.socket.remoteAddress);
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(await response.text());
  } catch {
    if (!outgoing.headersSent) outgoing.writeHead(400);
    outgoing.end();
  }
}).listen(port, 'localhost', () => console.info(`Sahaara API listening on http://localhost:${port}`));
