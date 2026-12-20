import { describe, expect, it, vi } from 'vitest';
import { ApiClientError, createApiClient } from '../api/client';
import { createMemoryStorage } from '../utils/storage';

describe('SahaaraApiClient', () => {
  it('onboards an adult device, stores token in sessionStorage, and attaches Bearer token', async () => {
    const storage = createMemoryStorage();
    const calls: Array<{ url: string; init?: RequestInit }> = [];

    const client = createApiClient({
      baseUrl: 'https://api.example.test/v1',
      storage,
      fetcher: async (input, init) => {
        const url = String(input);
        calls.push({ url, init });
        if (url.endsWith('/devices')) {
          return Response.json({
            data: {
              principalId: 'p-1',
              token: 'a'.repeat(64),
              expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
            },
            requestId: 'req-1',
          });
        }
        return Response.json({
          data: {
            version: 0,
            language: 'hi',
            location: null,
            timeZone: 'Asia/Kolkata',
            start: '06:00',
            end: '12:00',
            durationMinutes: 30,
            comfort: null,
          },
          requestId: 'req-2',
        });
      },
    });

    const prefs = await client.getPreferences();
    expect(prefs.language).toBe('hi');
    expect(calls).toHaveLength(2);
    expect(calls[0]?.url).toBe('https://api.example.test/v1/devices');
    expect(calls[0]?.init?.body).toBe(JSON.stringify({ role: 'adult' }));
    const authHeader = new Headers(calls[1]?.init?.headers).get('Authorization');
    expect(authHeader).toBe(`Bearer ${'a'.repeat(64)}`);
    expect(storage.getItem('sahaara.deviceSession.v1')).toContain('p-1');
  });

  it('re-onboards once on 401 and retries the original request', async () => {
    const storage = createMemoryStorage();
    let deviceCount = 0;
    let envCalls = 0;

    const client = createApiClient({
      baseUrl: 'http://localhost:3001/v1',
      storage,
      fetcher: async input => {
        const url = String(input);
        if (url.endsWith('/devices')) {
          deviceCount++;
          return Response.json({
            data: {
              principalId: `p-${deviceCount}`,
              token: String(deviceCount).repeat(64),
              expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
            },
            requestId: `d-${deviceCount}`,
          });
        }
        envCalls++;
        if (envCalls === 1) {
          return Response.json(
            { error: { code: 'UNAUTHORIZED', message: 'Expired' }, requestId: 'e-1' },
            { status: 401 },
          );
        }
        return Response.json({
          data: {
            version: 1,
            language: 'en',
            location: null,
            timeZone: 'Asia/Kolkata',
            start: '06:00',
            end: '12:00',
            durationMinutes: 30,
            comfort: null,
          },
          requestId: 'e-2',
        });
      },
    });

    const prefs = await client.getPreferences();
    expect(prefs.language).toBe('en');
    expect(deviceCount).toBe(2);
    expect(envCalls).toBe(2);
  });

  it('retries 429 responses with backoff and handles non-envelope gateway errors', async () => {
    const storage = createMemoryStorage();
    let voiceCalls = 0;

    const client = createApiClient({
      baseUrl: 'http://localhost:3001/v1',
      storage,
      maxRateLimitRetries: 1,
      fetcher: async input => {
        const url = String(input);
        if (url.endsWith('/devices')) {
          return Response.json({
            data: {
              principalId: 'p-1',
              token: 'b'.repeat(64),
              expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
            },
            requestId: 'd-1',
          });
        }
        voiceCalls++;
        if (voiceCalls === 1) {
          return new Response(JSON.stringify({ message: 'Too Many Requests' }), {
            status: 429,
            headers: { 'Retry-After': '0.01', 'Content-Type': 'application/json' },
          });
        }
        return Response.json({
          data: { status: 'unavailable', text: 'नमस्ते', audioUrl: null, expiresAt: null },
          requestId: 'v-1',
        });
      },
    });

    const voice = await client.getVoice('favourable', 'hi');
    expect(voice.text).toBe('नमस्ते');
    expect(voiceCalls).toBe(2);
  });

  it('resolves 409 version conflicts on PUT /preferences by reloading latest version', async () => {
    const storage = createMemoryStorage();
    const versionsSent: number[] = [];

    const client = createApiClient({
      baseUrl: 'http://localhost:3001/v1',
      storage,
      fetcher: async (input, init) => {
        const url = String(input);
        if (url.endsWith('/devices')) {
          return Response.json({
            data: {
              principalId: 'p-1',
              token: 'c'.repeat(64),
              expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
            },
            requestId: 'd-1',
          });
        }
        if (url.endsWith('/preferences') && init?.method === 'PUT') {
          const parsed = JSON.parse(String(init.body)) as { expectedVersion: number };
          versionsSent.push(parsed.expectedVersion);
          if (parsed.expectedVersion === 0) {
            return Response.json(
              { error: { code: 'VERSION_CONFLICT', message: 'Stale version' }, requestId: 'c-1' },
              { status: 409 },
            );
          }
          return Response.json({
            data: {
              version: 4,
              language: 'en',
              location: null,
              timeZone: 'Asia/Kolkata',
              start: '07:00',
              end: '11:00',
              durationMinutes: 45,
              comfort: null,
            },
            requestId: 'p-2',
          });
        }
        return Response.json({
          data: {
            version: 3,
            language: 'en',
            location: null,
            timeZone: 'Asia/Kolkata',
            start: '06:00',
            end: '12:00',
            durationMinutes: 30,
            comfort: null,
          },
          requestId: 'g-1',
        });
      },
    });

    const updated = await client.updatePreferences({ start: '07:00', durationMinutes: 45 }, 0);
    expect(versionsSent).toEqual([0, 3]);
    expect(updated.version).toBe(4);
  });

  it('throws typed ApiClientError on 503 FORECAST_UNAVAILABLE and coalesces duplicate GETs', async () => {
    const storage = createMemoryStorage();
    const envFetch = vi.fn<typeof fetch>(async () =>
      Response.json(
        {
          error: {
            code: 'FORECAST_UNAVAILABLE',
            message: 'Forecast data is temporarily unavailable.',
          },
          requestId: 'err-503',
        },
        { status: 503 },
      ),
    );

    const client = createApiClient({
      baseUrl: 'http://localhost:3001/v1',
      storage,
      fetcher: async (input, init) => {
        if (String(input).endsWith('/devices')) {
          return Response.json({
            data: {
              principalId: 'p-1',
              token: 'd'.repeat(64),
              expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
            },
            requestId: 'd-1',
          });
        }
        return envFetch(input, init);
      },
    });

    const first = client.getEnvironment();
    const second = client.getEnvironment();
    await expect(Promise.all([first, second])).rejects.toMatchObject({
      name: 'ApiClientError',
      status: 503,
      code: 'FORECAST_UNAVAILABLE',
    } satisfies Partial<ApiClientError>);
    expect(envFetch).toHaveBeenCalledTimes(1);
  });

  it('keeps coalesced GET alive when an earlier StrictMode caller aborts', async () => {
    const storage = createMemoryStorage();
    let statusCalls = 0;
    let resolveStatus!: (res: Response) => void;
    const deferred = new Promise<Response>(resolve => {
      resolveStatus = resolve;
    });

    const client = createApiClient({
      baseUrl: 'http://localhost:3001/v1',
      storage,
      fetcher: async input => {
        if (String(input).endsWith('/devices')) {
          return Response.json({
            data: {
              principalId: 'p-1',
              token: 'e'.repeat(64),
              expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
            },
            requestId: 'd-1',
          });
        }
        statusCalls++;
        return deferred;
      },
    });

    const firstController = new AbortController();
    const secondController = new AbortController();
    const first = client.getApnapanStatus(firstController.signal);
    const second = client.getApnapanStatus(secondController.signal);

    firstController.abort();
    await expect(first).rejects.toMatchObject({ name: 'AbortError' });

    resolveStatus(Response.json({ data: { configured: true }, requestId: 's-1' }));
    await expect(second).resolves.toEqual({ configured: true });
    expect(statusCalls).toBe(1);
  });
});
