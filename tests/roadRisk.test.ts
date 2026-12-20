import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  findNearestRoad,
  findNearestSafePark,
  startRoadExposure,
  updateRoadExposure,
} from '../packages/core/src/roadRisk.js';

test('findNearestRoad and findNearestSafePark compute closest distances accurately', () => {
  const origin = { lat: 28.6000, lon: 77.2000 };
  const roads = [
    {
      name: 'Lodhi Road',
      points: [
        { lat: 28.60005, lon: 77.1990 },
        { lat: 28.60005, lon: 77.2010 },
      ],
    },
    {
      name: 'Far Highway',
      points: [
        { lat: 28.6020, lon: 77.1990 },
        { lat: 28.6020, lon: 77.2010 },
      ],
    },
  ];
  const nearest = findNearestRoad(origin, roads);
  assert.ok(nearest);
  assert.equal(nearest.name, 'Lodhi Road');
  assert.ok(nearest.distanceM <= 10);

  const refuge = findNearestSafePark(origin, [
    { name: 'Lodhi Gardens', center: { lat: 28.5990, lon: 77.2000 } },
    { name: 'Nehru Park', center: { lat: 28.5900, lon: 77.1900 } },
  ]);
  assert.equal(refuge?.name, 'Lodhi Gardens');
  assert.ok((refuge?.distanceM ?? 999) < 200);
});

test('road exposure tolerates brief crossings in fog and alerts after sustained road exposure with cooldown', () => {
  const t0 = 1_700_000_000_000;
  let state = startRoadExposure();

  // Poor GPS accuracy marks uncertain without false alarm.
  state = updateRoadExposure(state, {
    now: t0,
    accuracyM: 65,
    roadDistanceM: 4,
    roadName: 'Main Ring Road',
    insideSafeZone: false,
    visibilityM: 320,
  });
  assert.equal(state.phase, 'uncertain');
  assert.equal(state.roadAlerts, 0);

  // Brief 20s road crossing in dense fog -> crossing phase only, zero alert.
  state = updateRoadExposure(state, {
    now: t0 + 10_000,
    accuracyM: 10,
    roadDistanceM: 6,
    roadName: 'Main Ring Road',
    insideSafeZone: false,
    visibilityM: 320,
    saferPark: { name: 'Colony Park', distanceM: 95 },
  });
  assert.equal(state.phase, 'crossing');
  assert.equal(state.roadAlerts, 0);

  state = updateRoadExposure(state, {
    now: t0 + 30_000,
    accuracyM: 10,
    roadDistanceM: 5,
    roadName: 'Main Ring Road',
    insideSafeZone: false,
    visibilityM: 320,
    saferPark: { name: 'Colony Park', distanceM: 95 },
  });
  assert.equal(state.phase, 'crossing');
  assert.equal(state.roadAlerts, 0);

  // Reaching 45s+ on road in fog triggers first safety alert.
  state = updateRoadExposure(state, {
    now: t0 + 56_000,
    accuracyM: 10,
    roadDistanceM: 5,
    roadName: 'Main Ring Road',
    insideSafeZone: false,
    visibilityM: 320,
    saferPark: { name: 'Colony Park', distanceM: 95 },
  });
  assert.equal(state.phase, 'alert');
  assert.equal(state.reason, 'fog_and_road');
  assert.equal(state.roadAlerts, 1);
  assert.equal(state.saferRefugeLabel, 'Colony Park');

  // Inside 90s cooldown -> stays alert, does not double-count voice alert.
  state = updateRoadExposure(state, {
    now: t0 + 75_000,
    accuracyM: 10,
    roadDistanceM: 8,
    roadName: 'Main Ring Road',
    insideSafeZone: false,
    visibilityM: 320,
  });
  assert.equal(state.roadAlerts, 1);

  // Stepping inside park zone clears alert.
  state = updateRoadExposure(state, {
    now: t0 + 95_000,
    accuracyM: 8,
    roadDistanceM: 6,
    roadName: 'Main Ring Road',
    insideSafeZone: true,
    visibilityM: 320,
  });
  assert.equal(state.phase, 'clear');
  assert.equal(state.roadDurationSec, 0);
});

test('road exposure also warns on sustained walking along main road even in clear visibility', () => {
  const t0 = 1_700_000_000_000;
  let state = updateRoadExposure(startRoadExposure(), {
    now: t0,
    accuracyM: 8,
    roadDistanceM: 5,
    roadName: 'Mathura Road',
    insideSafeZone: false,
    visibilityM: 4500,
    saferPark: { name: 'Sundar Nursery', distanceM: 150 },
  });
  assert.equal(state.phase, 'crossing');

  state = updateRoadExposure(state, {
    now: t0 + 25_000,
    accuracyM: 8,
    roadDistanceM: 4,
    roadName: 'Mathura Road',
    insideSafeZone: false,
    visibilityM: 4500,
    saferPark: { name: 'Sundar Nursery', distanceM: 150 },
  });
  assert.equal(state.phase, 'crossing');

  state = updateRoadExposure(state, {
    now: t0 + 50_000,
    accuracyM: 8,
    roadDistanceM: 4,
    roadName: 'Mathura Road',
    insideSafeZone: false,
    visibilityM: 4500,
    saferPark: { name: 'Sundar Nursery', distanceM: 150 },
  });
  assert.equal(state.phase, 'alert');
  assert.equal(state.reason, 'prolonged_road');
  assert.equal(state.roadAlerts, 1);
});
