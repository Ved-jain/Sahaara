import { distanceM, type Point } from './geofence.js';

export type BenchPhase = 'moving' | 'prompting' | 'resting' | 'family_nudge';

export type BenchCheckState = {
  phase: BenchPhase;
  anchor: Point | null;
  stationarySince: number | null;
  stationarySec: number;
  promptedAt: number | null;
  acknowledgedAt: number | null;
  familyNudgedAt: number | null;
  benchPrompts: number;
};

export const BENCH_IDLE_MIN_MS = 8 * 60_000;
export const BENCH_RESPONSE_GRACE_MS = 2 * 60_000;
export const BENCH_ACK_COOLDOWN_MS = 10 * 60_000;
const BENCH_MAX_ACCURACY_M = 40;

export function startBenchCheck(): BenchCheckState {
  return {
    phase: 'moving',
    anchor: null,
    stationarySince: null,
    stationarySec: 0,
    promptedAt: null,
    acknowledgedAt: null,
    familyNudgedAt: null,
    benchPrompts: 0,
  };
}

function advanceIdleState(state: BenchCheckState, now: number): BenchCheckState {
  if (state.stationarySince === null) return state;
  const idleMs = Math.max(0, now - state.stationarySince);
  const stationarySec = Math.round(idleMs / 1000);

  if (
    state.phase === 'resting' &&
    state.acknowledgedAt !== null &&
    now - state.acknowledgedAt < BENCH_ACK_COOLDOWN_MS
  ) {
    return { ...state, stationarySec };
  }

  if (state.phase === 'prompting' && state.promptedAt !== null) {
    if (now - state.promptedAt >= BENCH_RESPONSE_GRACE_MS) {
      return {
        ...state,
        phase: 'family_nudge',
        stationarySec,
        familyNudgedAt: state.familyNudgedAt ?? now,
      };
    }
    return { ...state, stationarySec };
  }

  if (state.phase === 'family_nudge') {
    return { ...state, stationarySec };
  }

  if (idleMs >= BENCH_IDLE_MIN_MS) {
    return {
      ...state,
      phase: 'prompting',
      stationarySec,
      promptedAt: now,
      benchPrompts: state.benchPrompts + 1,
    };
  }

  return { ...state, phase: 'moving', stationarySec };
}

/**
 * Tracks whether a walker has paused in one spot (e.g. resting on a bench) and requests a gentle
 * confirmation before optionally escalating to an unanswered rest notice.
 */
export function updateBenchCheck(
  state: BenchCheckState,
  event:
    | { type: 'sample'; now: number; fix: Point & { accuracyM: number } }
    | { type: 'tick'; now: number }
    | { type: 'ack_ok'; now: number },
): BenchCheckState {
  const { now } = event;
  if (event.type === 'ack_ok') {
    return {
      ...state,
      phase: 'resting',
      stationarySince: now,
      stationarySec: 0,
      promptedAt: null,
      acknowledgedAt: now,
      familyNudgedAt: null,
    };
  }

  if (event.type === 'tick') {
    return advanceIdleState(state, now);
  }

  const { fix } = event;
  if (!Number.isFinite(fix.accuracyM) || fix.accuracyM <= 0 || fix.accuracyM > BENCH_MAX_ACCURACY_M) {
    return state;
  }

  if (!state.anchor) {
    return {
      ...state,
      anchor: { lat: fix.lat, lon: fix.lon },
      stationarySince: now,
      stationarySec: 0,
    };
  }

  const moveThresholdM = Math.max(20, 12 + Math.min(fix.accuracyM, 15));
  const movedM = distanceM(state.anchor, fix);
  if (movedM > moveThresholdM) {
    return {
      ...state,
      phase: 'moving',
      anchor: { lat: fix.lat, lon: fix.lon },
      stationarySince: now,
      stationarySec: 0,
      promptedAt: null,
      familyNudgedAt: null,
    };
  }

  return advanceIdleState(state, now);
}
