import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceM, startWalk, updateWalk, validZone } from '../packages/core/src/geofence.js';
import type { WalkState } from '../packages/core/src/geofence.js';

const zone = { lat: 28.6, lon: 77.2, radiusM: 150 };
const fix = (second: number, metres: number, accuracyM = 8) =>
  ({ lat: zone.lat + metres / 111_195, lon: zone.lon, at: second * 1000, accuracyM });
const sample = (state: WalkState, second: number, metres: number, accuracyM?: number) =>
  updateWalk(state, zone, { type: 'sample', now: second * 1000, fix: fix(second, metres, accuracyM) });
const confirmedExit = () => [0, 10, 20].reduce((state, second) => sample(state, second, 260), startWalk(0));

test('geofence distance uses metres and accepts only bounded zones', () => {
  assert.equal(distanceM(zone, zone), 0);
  assert.ok(Math.abs(distanceM(zone, fix(0, 500)) - 500) < 0.1);
  assert.ok(distanceM({ lat: 0, lon: 179.99 }, { lat: 0, lon: -179.99 }) < 2230);
  assert.ok(validZone(zone));
  assert.ok(!validZone({ ...zone, lat: 91 }));
  assert.ok(!validZone({ ...zone, radiusM: 49 }));
  assert.ok(!validZone({ ...zone, radiusM: 2001 }));
});

test('jitter and poor accuracy clear departure counts; sustained crossing emits one event', () => {
  let state = sample(startWalk(0), 0, 20);
  assert.equal(state.status, 'INSIDE');
  state = sample(state, 10, 220);
  assert.equal(state.status, 'PENDING_EXIT');
  state = sample(state, 20, 149, 18);
  assert.equal(state.status, 'UNKNOWN');
  state = sample(state, 30, 230, 51);
  assert.equal(state.reason, 'inaccurate');
  state = sample(state, 40, 230);
  state = sample(state, 50, 240);
  assert.equal(state.status, 'PENDING_EXIT');
  state = sample(state, 60, 250);
  assert.equal(state.status, 'OUTSIDE');
  assert.equal(state.exits, 1);
  assert.equal(state.reminders, 1);
  state = sample(state, 70, 260);
  assert.equal(state.reminders, 1);
});

test('duplicates, out-of-order reports, future fixes, and long gaps cannot confirm departure', () => {
  const first = sample(startWalk(0), 10, 250);
  assert.equal(sample(first, 10, 250), first);
  assert.equal(sample(first, 9, 250), first);
  assert.equal(sample(first, 12, 250), first);
  assert.equal(updateWalk(first, zone, { type: 'sample', now: 20_000, fix: fix(40, 250) }), first);
  const second = sample(first, 20, 250);
  const afterGap = sample(second, 51, 250);
  assert.equal(afterGap.status, 'PENDING_EXIT');
  assert.equal(afterGap.streak?.count, 1);
  assert.equal(updateWalk(afterGap, zone, { type: 'tick', now: 82_000 }).reason, 'stale');
});

test('pausing preserves dedupe; a sustained return closes the episode and allows a later reminder', () => {
  const paused = updateWalk(confirmedExit(), zone, { type: 'pause', now: 22_000 });
  assert.equal(paused.status, 'UNKNOWN');
  const resumed = [31, 41, 51].reduce((state, second) => sample(state, second, 260), paused);
  assert.equal(resumed.status, 'OUTSIDE');
  assert.equal(resumed.reminders, 1);
  const returning = sample(resumed, 61, 20);
  assert.equal(returning.status, 'PENDING_RETURN');
  assert.equal(sample(returning, 71, 151).status, 'OUTSIDE');
  const inside = sample(returning, 71, 20);
  assert.equal(inside.episode, null);
  const nextExit = [81, 91, 101].reduce((state, second) => sample(state, second, 260), inside);
  assert.equal(nextExit.exits, 2);
  assert.equal(nextExit.reminders, 2);
});

test('a quick second exit obeys reminder cooldown; stop and expiry discard current fix', () => {
  const returned = sample(sample(confirmedExit(), 25, 20), 35, 20);
  const secondExit = [40, 50, 60].reduce((state, second) => sample(state, second, 260), returned);
  assert.equal(secondExit.exits, 2);
  assert.equal(secondExit.reminders, 1);
  const stopped = updateWalk(secondExit, zone, { type: 'stop', now: 61_000 });
  assert.equal(stopped.status, 'STOPPED');
  assert.equal(stopped.lastFix, null);
  assert.equal(sample(stopped, 70, 60), stopped);
  assert.equal(updateWalk(secondExit, zone, { type: 'tick', now: 7_200_000 }).status, 'STOPPED');
});
