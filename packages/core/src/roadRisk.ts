import { distanceM, type Point } from './geofence.js';

export type RoadPolyline = {
  name: string | null;
  points: Point[];
};

export type SafePark = {
  name: string;
  center: Point;
};

export type RoadExposurePhase = 'clear' | 'crossing' | 'alert' | 'uncertain';

export type RoadExposureState = {
  phase: RoadExposurePhase;
  startedRoadAt: number | null;
  roadDurationSec: number;
  lastSampleAt: number | null;
  lastAlertAt: number | null;
  roadAlerts: number;
  nearestRoadName: string | null;
  nearestRoadDistM: number | null;
  saferRefugeLabel: string | null;
  saferRefugeDistM: number | null;
  reason: 'fog_and_road' | 'brief_crossing' | 'clear_visibility' | 'inaccurate' | null;
};

export const ROAD_PROXIMITY_M = 18;
export const ROAD_FOG_MIN_DURATION_MS = 45_000;
export const ROAD_FOG_ALERT_COOLDOWN_MS = 90_000;
export const ROAD_FOG_MAX_VISIBILITY_M = 1000;
const MAX_GPS_ACCURACY_M = 40;

/** Approximate Euclidean distance from point `p` to segment `a-b` in metres using local tangent scaling. */
export function pointToSegmentDistanceM(p: Point, a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const meanLatCos = Math.cos(p.lat * rad);
  const kx = 111_320 * meanLatCos;
  const ky = 110_574;

  const ax = (a.lon - p.lon) * kx;
  const ay = (a.lat - p.lat) * ky;
  const bx = (b.lon - p.lon) * kx;
  const by = (b.lat - p.lat) * ky;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0.0001) return Math.hypot(ax, ay);

  const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lenSq));
  return Math.hypot(ax + t * dx, ay + t * dy);
}

/** Finds nearest vehicular road centerline to `point` in metres. */
export function findNearestRoad(
  point: Point,
  roads: readonly RoadPolyline[],
): { distanceM: number; name: string | null } | null {
  let bestDist = Infinity;
  let bestName: string | null = null;
  for (const road of roads) {
    for (let i = 0; i + 1 < road.points.length; i++) {
      const a = road.points[i]!;
      const b = road.points[i + 1]!;
      const d = pointToSegmentDistanceM(point, a, b);
      if (d < bestDist) {
        bestDist = d;
        bestName = road.name;
      }
    }
  }
  return Number.isFinite(bestDist) ? { distanceM: Math.round(bestDist), name: bestName } : null;
}

/** Finds nearest safer park/garden center if one is known around the walker. */
export function findNearestSafePark(
  point: Point,
  parks: readonly SafePark[],
): { name: string; distanceM: number } | null {
  let best: { name: string; distanceM: number } | null = null;
  for (const park of parks) {
    const d = Math.round(distanceM(point, park.center));
    if (!best || d < best.distanceM) {
      best = { name: park.name, distanceM: d };
    }
  }
  return best;
}

export function startRoadExposure(): RoadExposureState {
  return {
    phase: 'clear',
    startedRoadAt: null,
    roadDurationSec: 0,
    lastSampleAt: null,
    lastAlertAt: null,
    roadAlerts: 0,
    nearestRoadName: null,
    nearestRoadDistM: null,
    saferRefugeLabel: null,
    saferRefugeDistM: null,
    reason: null,
  };
}

/**
 * Evaluates sustained vehicular-road exposure during foggy visibility without alarming on brief crossings.
 */
export function updateRoadExposure(
  state: RoadExposureState,
  input: {
    now: number;
    accuracyM: number;
    roadDistanceM: number | null;
    roadName?: string | null;
    insideSafeZone: boolean;
    visibilityM: number | null | undefined;
    saferPark?: { name: string; distanceM: number } | null;
  },
): RoadExposureState {
  const { now, accuracyM, roadDistanceM, roadName = null, insideSafeZone, visibilityM, saferPark } = input;
  if (!Number.isFinite(accuracyM) || accuracyM <= 0 || accuracyM > MAX_GPS_ACCURACY_M) {
    return {
      ...state,
      phase: 'uncertain',
      reason: 'inaccurate',
      lastSampleAt: now,
    };
  }

  const fogActive =
    visibilityM != null &&
    Number.isFinite(visibilityM) &&
    visibilityM >= 0 &&
    visibilityM < ROAD_FOG_MAX_VISIBILITY_M;

  if (roadDistanceM === null || !Number.isFinite(roadDistanceM)) {
    return {
      ...state,
      phase: 'clear',
      startedRoadAt: null,
      roadDurationSec: 0,
      lastSampleAt: now,
      nearestRoadName: null,
      nearestRoadDistM: null,
      reason: null,
    };
  }

  const effectiveLimit = ROAD_PROXIMITY_M + Math.min(accuracyM, 12);
  const nearRoad = roadDistanceM <= effectiveLimit && !insideSafeZone;

  if (!nearRoad) {
    return {
      ...state,
      phase: 'clear',
      startedRoadAt: null,
      roadDurationSec: 0,
      lastSampleAt: now,
      nearestRoadName: roadName,
      nearestRoadDistM: roadDistanceM,
      saferRefugeLabel: saferPark?.name ?? state.saferRefugeLabel,
      saferRefugeDistM: saferPark?.distanceM ?? null,
      reason: fogActive ? null : 'clear_visibility',
    };
  }

  if (!fogActive) {
    return {
      ...state,
      phase: 'clear',
      startedRoadAt: null,
      roadDurationSec: 0,
      lastSampleAt: now,
      nearestRoadName: roadName,
      nearestRoadDistM: roadDistanceM,
      saferRefugeLabel: saferPark?.name ?? null,
      saferRefugeDistM: saferPark?.distanceM ?? null,
      reason: 'clear_visibility',
    };
  }

  // Gap > 30s restarts road streak conservatively so brief disconnected hops don't aggregate falsely.
  const gapReset = state.lastSampleAt !== null && now - state.lastSampleAt > 30_000;
  const startedAt = gapReset || state.startedRoadAt === null ? now : state.startedRoadAt;
  const durationMs = Math.max(0, now - startedAt);
  const durationSec = Math.round(durationMs / 1000);

  if (durationMs < ROAD_FOG_MIN_DURATION_MS) {
    return {
      ...state,
      phase: 'crossing',
      startedRoadAt: startedAt,
      roadDurationSec: durationSec,
      lastSampleAt: now,
      nearestRoadName: roadName,
      nearestRoadDistM: roadDistanceM,
      saferRefugeLabel: saferPark?.name ?? null,
      saferRefugeDistM: saferPark?.distanceM ?? null,
      reason: 'brief_crossing',
    };
  }

  const canRemind = state.lastAlertAt === null || now - state.lastAlertAt >= ROAD_FOG_ALERT_COOLDOWN_MS;
  return {
    ...state,
    phase: 'alert',
    startedRoadAt: startedAt,
    roadDurationSec: durationSec,
    lastSampleAt: now,
    lastAlertAt: canRemind ? now : state.lastAlertAt,
    roadAlerts: state.roadAlerts + Number(canRemind),
    nearestRoadName: roadName,
    nearestRoadDistM: roadDistanceM,
    saferRefugeLabel: saferPark?.name ?? null,
    saferRefugeDistM: saferPark?.distanceM ?? null,
    reason: 'fog_and_road',
  };
}
