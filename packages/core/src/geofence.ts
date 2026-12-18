export type Point = { lat: number; lon: number };
export type WalkZone = Point & { radiusM: number };
export type Fix = Point & { accuracyM: number; at: number };
export type WalkStatus = 'STOPPED' | 'UNKNOWN' | 'INSIDE' | 'PENDING_EXIT' |
  'OUTSIDE' | 'PENDING_RETURN';
export type WalkState = {
  status: WalkStatus;
  startedAt: number;
  lastObservedAt: number | null;
  lastFix: { at: number; distanceM: number; accuracyM: number } | null;
  reason: 'waiting' | 'boundary' | 'inaccurate' | 'stale' | 'paused' | null;
  streak: { since: number; count: number } | null;
  episode: number | null;
  exits: number;
  reminders: number;
  lastReminderAt: number | null;
};
type Event =
  | { type: 'sample'; now: number; fix: Fix }
  | { type: 'tick' | 'pause' | 'stop'; now: number };

export const MAX_FIX_AGE_MS = 30_000;
const MAX_SESSION_MS = 2 * 60 * 60_000;
const SAMPLE_INTERVAL_MS = 5_000;
const BUFFER_M = 20;
const MAX_ACCURACY_M = 50;

function validPoint(point: Point) {
  return Number.isFinite(point.lat) && Math.abs(point.lat) <= 90 &&
    Number.isFinite(point.lon) && Math.abs(point.lon) <= 180;
}

export function validZone(zone: WalkZone) {
  return validPoint(zone) && Number.isFinite(zone.radiusM) && zone.radiusM >= 50 && zone.radiusM <= 2000;
}

export function distanceM(a: Point, b: Point) {
  const radians = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * radians / 2) ** 2 +
    Math.cos(a.lat * radians) * Math.cos(b.lat * radians) *
    Math.sin((b.lon - a.lon) * radians / 2) ** 2;
  return 12_742_000 * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function startWalk(now: number): WalkState {
  return {
    status: 'UNKNOWN', startedAt: now, lastObservedAt: null, lastFix: null, reason: 'waiting',
    streak: null, episode: null, exits: 0, reminders: 0, lastReminderAt: null,
  };
}

function unknown(state: WalkState, reason: WalkState['reason']): WalkState {
  return { ...state, status: 'UNKNOWN', reason, streak: null };
}

export function updateWalk(state: WalkState, zone: WalkZone, event: Event): WalkState {
  if (state.status === 'STOPPED') return state;
  const { now } = event;
  if (event.type === 'stop' || now - state.startedAt >= MAX_SESSION_MS) {
    return { ...state, status: 'STOPPED', streak: null, episode: null, lastFix: null };
  }
  if (event.type === 'pause') return unknown(state, 'paused');
  if (event.type === 'tick') {
    const last = state.lastFix?.at ?? state.startedAt;
    return now - last > MAX_FIX_AGE_MS && state.reason !== 'paused' && state.reason !== 'stale'
      ? unknown(state, 'stale') : state;
  }
  if (event.type !== 'sample') return state;

  const { fix } = event;
  if (!Number.isFinite(fix.at) || fix.at < state.startedAt || fix.at > now + 2_000 ||
      (state.lastObservedAt !== null && fix.at <= state.lastObservedAt)) return state;
  if (now - fix.at > MAX_FIX_AGE_MS) return unknown(state, 'stale');
  if (!validZone(zone) || !validPoint(fix) || !Number.isFinite(fix.accuracyM) || fix.accuracyM <= 0 ||
      fix.accuracyM > MAX_ACCURACY_M) {
    return unknown({ ...state, lastObservedAt: fix.at }, 'inaccurate');
  }
  if (state.lastFix && fix.at - state.lastFix.at < SAMPLE_INTERVAL_MS) return state;
  if (state.lastFix && fix.at - state.lastFix.at > MAX_FIX_AGE_MS) state = unknown(state, 'stale');

  const distance = distanceM(zone, fix);
  const current = { ...state, lastObservedAt: fix.at,
    lastFix: { at: fix.at, distanceM: distance, accuracyM: fix.accuracyM }, reason: null };
  if (distance + fix.accuracyM <= zone.radiusM - BUFFER_M) {
    if (state.episode === null) return { ...current, status: 'INSIDE', streak: null };
    const streak = advance(state, 'PENDING_RETURN', fix.at);
    if (streak.count >= 2 && fix.at - streak.since >= 10_000) {
      return { ...current, status: 'INSIDE', streak: null, episode: null };
    }
    return { ...current, status: 'PENDING_RETURN', streak };
  }
  if (distance - fix.accuracyM < zone.radiusM + BUFFER_M) {
    if (state.status === 'OUTSIDE' || state.status === 'PENDING_RETURN') {
      return { ...current, status: 'OUTSIDE', reason: 'boundary', streak: null };
    }
    return unknown(current, 'boundary');
  }
  if (state.episode !== null && (state.status === 'OUTSIDE' || state.status === 'PENDING_RETURN')) {
    return { ...current, status: 'OUTSIDE', streak: null };
  }

  const streak = advance(state, 'PENDING_EXIT', fix.at);
  if (streak.count < 3 || fix.at - streak.since < 20_000) {
    return { ...current, status: 'PENDING_EXIT', streak };
  }
  if (state.episode !== null) return { ...current, status: 'OUTSIDE', streak: null };
  const remind = state.lastReminderAt === null || now - state.lastReminderAt >= 60_000;
  const episode = state.exits + 1;
  return { ...current, status: 'OUTSIDE', episode, exits: episode, streak: null,
    reminders: state.reminders + Number(remind), lastReminderAt: remind ? now : state.lastReminderAt };
}

function advance(state: WalkState, status: WalkStatus, at: number) {
  return state.status === status && state.streak
    ? { since: state.streak.since, count: state.streak.count + 1 }
    : { since: at, count: 1 };
}
