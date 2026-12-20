import type { Point } from '../../../../packages/core/src/geofence';
import type { RoadPolyline, SafePark } from '../../../../packages/core/src/roadRisk';

export interface NearbyRoadContext {
  roads: RoadPolyline[];
  parks: SafePark[];
  unavailable: boolean;
}

const CACHE_TTL_MS = 10 * 60_000;
const cache = new Map<string, { expiresAt: number; data: NearbyRoadContext }>();

function tileKey(point: Point): string {
  // ~370 m tile cache avoids hitting Overpass repeatedly during one neighborhood walk.
  return `${Math.round(point.lat * 300) / 300},${Math.round(point.lon * 300) / 300}`;
}

interface OverpassElement {
  type?: string;
  lat?: number;
  lon?: number;
  center?: { lat?: number; lon?: number };
  geometry?: Array<{ lat?: number; lon?: number }>;
  tags?: { name?: string; highway?: string; leisure?: string };
}

/**
 * Fetches nearby vehicular roads and sheltered parks from OpenStreetMap Overpass API.
 * Gracefully degrades to `unavailable: true` if offline or rate-limited.
 */
export async function fetchNearbyRoadsAndParks(
  point: Point,
  fetcher: typeof fetch = fetch.bind(globalThis),
): Promise<NearbyRoadContext> {
  const key = tileKey(point);
  const now = Date.now();
  const cached = cache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  const query = `[out:json][timeout:4];(way["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential)$"](around:160,${point.lat.toFixed(5)},${point.lon.toFixed(5)});way["leisure"~"^(park|garden)$"](around:350,${point.lat.toFixed(5)},${point.lon.toFixed(5)});node["leisure"~"^(park|garden)$"](around:350,${point.lat.toFixed(5)},${point.lon.toFixed(5)}););out geom center;`;

  try {
    const res = await fetcher('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: new URLSearchParams({ data: query }).toString(),
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) {
      return { roads: [], parks: [], unavailable: true };
    }
    const body = (await res.json()) as { elements?: OverpassElement[] };
    const roads: RoadPolyline[] = [];
    const parks: SafePark[] = [];

    for (const el of body.elements ?? []) {
      if (el.tags?.highway && Array.isArray(el.geometry)) {
        const pts = el.geometry
          .filter((g): g is { lat: number; lon: number } => Number.isFinite(g.lat) && Number.isFinite(g.lon));
        if (pts.length >= 2) {
          roads.push({ name: el.tags.name ?? null, points: pts });
        }
      } else if (el.tags?.leisure) {
        const latVal = el.center?.lat ?? el.lat;
        const lonVal = el.center?.lon ?? el.lon;
        if (typeof latVal === 'number' && Number.isFinite(latVal) && typeof lonVal === 'number' && Number.isFinite(lonVal)) {
          parks.push({
            name: el.tags.name ?? 'Nearby park',
            center: { lat: latVal, lon: lonVal },
          });
        }
      }
    }

    const result: NearbyRoadContext = { roads, parks, unavailable: false };
    cache.set(key, { expiresAt: now + CACHE_TTL_MS, data: result });
    return result;
  } catch {
    return { roads: [], parks: [], unavailable: true };
  }
}

export function clearOsmRoadCache(): void {
  cache.clear();
}
