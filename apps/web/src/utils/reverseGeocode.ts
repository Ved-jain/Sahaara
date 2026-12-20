import type { Coordinates, Language } from '../api/types';

/**
 * Resolves a friendly locality/city name for a user's browser coordinates cleanly without
 * sending exact home coordinates to the Sahaara backend.
 */
export async function reverseGeocodeLabel(
  coords: Coordinates,
  language: Language,
  fetcher: typeof fetch = fetch.bind(globalThis),
): Promise<string | null> {
  try {
    const query = new URLSearchParams({
      latitude: String(coords.lat),
      longitude: String(coords.lon),
      localityLanguage: language === 'hi' ? 'hi' : 'en',
    });
    const res = await fetcher(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?${query}`,
      { signal: AbortSignal.timeout(3000) },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      locality?: string;
      city?: string;
      principalSubdivision?: string;
    };
    const parts = [data.locality, data.city || data.principalSubdivision]
      .map(s => s?.trim())
      .filter((s, idx, arr): s is string => Boolean(s) && arr.indexOf(s) === idx);
    return parts.length > 0 ? parts.slice(0, 2).join(', ') : null;
  } catch {
    return null;
  }
}
