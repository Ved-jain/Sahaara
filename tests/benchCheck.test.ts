import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BENCH_ACK_COOLDOWN_MS,
  BENCH_IDLE_MIN_MS,
  BENCH_RESPONSE_GRACE_MS,
  startBenchCheck,
  updateBenchCheck,
} from '../packages/core/src/benchCheck.js';

test('bench rest check prompts after 8 min stationary, respects okay ack, and resumes when walking', () => {
  const t0 = 1_700_000_000_000;
  let state = startBenchCheck();

  state = updateBenchCheck(state, {
    type: 'sample',
    now: t0,
    fix: { lat: 28.6000, lon: 77.2000, accuracyM: 8 },
  });
  assert.equal(state.phase, 'moving');

  // Slight GPS drift (6m) after 3 minutes does not trigger bench check.
  state = updateBenchCheck(state, {
    type: 'sample',
    now: t0 + 3 * 60_000,
    fix: { lat: 28.60005, lon: 77.2000, accuracyM: 8 },
  });
  assert.equal(state.phase, 'moving');

  // Staying still past 8 minutes triggers gentle bench prompt.
  state = updateBenchCheck(state, { type: 'tick', now: t0 + BENCH_IDLE_MIN_MS });
  assert.equal(state.phase, 'prompting');
  assert.equal(state.benchPrompts, 1);

  // Confirming "I'm okay" suppresses alerts during 10-min rest cooldown.
  const ackAt = t0 + BENCH_IDLE_MIN_MS + 10_000;
  state = updateBenchCheck(state, { type: 'ack_ok', now: ackAt });
  assert.equal(state.phase, 'resting');

  state = updateBenchCheck(state, { type: 'tick', now: ackAt + BENCH_ACK_COOLDOWN_MS - 1_000 });
  assert.equal(state.phase, 'resting');

  // Walking > 30m resets anchor and returns automatically to moving.
  state = updateBenchCheck(state, {
    type: 'sample',
    now: ackAt + BENCH_ACK_COOLDOWN_MS + 5_000,
    fix: { lat: 28.6005, lon: 77.2000, accuracyM: 8 },
  });
  assert.equal(state.phase, 'moving');
  assert.equal(state.stationarySec, 0);
});

test('unanswered bench prompt transitions to calm family nudge after 2-min grace', () => {
  const t0 = 1_700_000_000_000;
  let state = updateBenchCheck(startBenchCheck(), {
    type: 'sample',
    now: t0,
    fix: { lat: 28.6000, lon: 77.2000, accuracyM: 10 },
  });

  state = updateBenchCheck(state, { type: 'tick', now: t0 + BENCH_IDLE_MIN_MS });
  assert.equal(state.phase, 'prompting');

  state = updateBenchCheck(state, {
    type: 'tick',
    now: t0 + BENCH_IDLE_MIN_MS + BENCH_RESPONSE_GRACE_MS,
  });
  assert.equal(state.phase, 'family_nudge');
});
