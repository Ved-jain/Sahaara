import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { createApi } from './api.js';
import { apnapanVoiceService, memoryAudioBlobStore } from './chatterbox.js';
import { elevenLabsService } from './elevenlabs.js';
import { familyService } from './family.js';
import { telegramAdapter } from './telegram.js';
import { environmentService, memoryStore } from './environment.js';

const store = memoryStore();
const telegram = process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_BOT_USERNAME
  ? telegramAdapter(process.env.TELEGRAM_BOT_TOKEN, process.env.TELEGRAM_BOT_USERNAME) : undefined;
const family = familyService({ telegram: telegram?.transport });
if (telegram) setInterval(() => void telegram.poll(family.bindTelegram), 3_000).unref();
const apnapan = apnapanVoiceService({
  blobStore: memoryAudioBlobStore(),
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
