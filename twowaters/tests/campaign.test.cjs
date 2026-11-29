const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../campaign.js');

const C = globalThis.Songgufeng;

test('both search routes branch from the same fork and rejoin near the wounded soldier', () => {
  for (const route of [C.crest, C.gully]) {
    assert.deepEqual(route[0], C.entry.at(-1));
    assert.deepEqual(route.at(-1), C.returnPath[0]);
  }
  assert(C.routeX(C.crest, 120) - C.routeX(C.gully, 120) > 45);
});

test('every route and checkpoint stays within the level boundary', () => {
  for (const route of C.routes) for (let s = route[0][1]; s <= route.at(-1)[1]; s += .5) {
    const x = C.routeX(route, s);
    assert(C.walkable(x, s), `Blocked at x=${x}, s=${s}`);
    assert(Number.isFinite(C.ground(x, s)));
  }
  for (const point of Object.values(C.checkpoints)) assert(C.walkable(point.x, point.s));
  assert.equal(C.walkable(C.roadX(90), 90), false);
});

test('hold ranges, progress and the second position provide distinct objectives', () => {
  const { firstHold, lastHold, lastShelter } = C.points;
  for (const point of [firstHold, lastHold]) {
    assert(C.withinHold(point, point.x, point.s));
    assert.equal(C.withinHold(point, point.x + point.radius + 1, point.s), false);
    assert.equal(C.holdFraction(point, point.duration * .5), .5);
    assert.equal(C.holdFraction(point, point.duration + 10), 1);
  }
  assert(C.withinHold(lastHold, lastShelter.x, lastShelter.s));
  assert(C.walkable(lastShelter.x, lastShelter.s));
  assert.equal(C.withinHold(lastShelter, lastHold.x, lastHold.s), false);
  assert(C.shelterChangeAt > 0 && C.shelterChangeAt < lastHold.duration);
});

test('save recovery validates chapter-specific checkpoints, time, routes and completion', () => {
  const write = data => C.decodeSave(JSON.stringify(data));
  assert.equal(C.decodeSave('invalid'), null);
  assert.equal(write({ checkpoint: 'reunion', time: 32 }), null);
  assert.equal(write({ checkpoint: '__proto__', time: 32 }), null);
  assert.equal(write({ checkpoint: 'search', time: -2 }), null);
  assert.equal(write({ checkpoint: 'last', time: '48' }), null);
  assert.deepEqual(write({ checkpoint: 'last', time: 198.25, route: 'gully', shots: 8, complete: false }),
    { checkpoint: 'last', time: 198.25, route: 'gully', shots: 8, complete: false });
  assert.deepEqual(write({ checkpoint: 'start', time: 0, route: 'water', shots: -1, complete: 'true' }),
    { checkpoint: 'start', time: 0, route: '', shots: 0, complete: false });
  assert.equal(write({ checkpoint: 'last', time: 390, complete: true }).complete, true);
});

test('shell impacts create a basin and a raised lip, then reset with the checkpoint', () => {
  const x = 5;
  const s = 92;
  const original = C.ground(x, s);
  const initialCount = C.craters.length;

  try {
    assert.equal(C.addCrater(x, s, 6, 1.2), true);
    assert(C.ground(x, s) < original - 1);
    assert(C.craterOffset(x + 4.9, s) > 0);
    assert.equal(C.craterOffset(x + 7, s), 0);
    assert.equal(C.addCrater(x, s, 6, .4), false);
    assert.equal(C.craters.length, initialCount + 1);
  } finally {
    C.resetCraters();
  }

  assert.equal(C.ground(x, s), original);
  assert.equal(C.craters.length, initialCount);
});

test('new grenade inventory is bounded and older checkpoints still load', () => {
  const base = { checkpoint: 'last', time: 215 };
  assert.equal(C.decodeSave(JSON.stringify(base)).grenades, undefined);
  assert.equal(C.decodeSave(JSON.stringify({ ...base, grenades: 9 })).grenades, 6);
  assert.equal(C.decodeSave(JSON.stringify({ ...base, grenades: -2 })).grenades, 0);
  assert.equal(C.decodeSave(JSON.stringify({ ...base, grenades: 0 })).grenades, 0);
});

test('passive recovery waits after a hit and preserves health above its cap', () => {
  assert.equal(C.recoverHealth(20, 0, 3), 20);
  assert.equal(C.recoverHealth(20, 4.5, 1), 20);
  assert.equal(C.recoverHealth(20, 4.75, .5), 20.75);
  assert.equal(C.recoverHealth(60, 8, 5), 65);
  assert.equal(C.recoverHealth(86, 20, 6), 86);
  assert.equal(C.recoverHealth(0, 20, 6), 0);
  assert.equal(C.applyMedkit(20), 62);
  assert.equal(C.applyMedkit(80), 100);
});

test('saved health and medical supplies are validated across checkpoints', () => {
  const save = { checkpoint: 'last', time: 200 };
  assert.equal(C.decodeSave(JSON.stringify(save)).health, undefined);
  assert.deepEqual(C.decodeSave(JSON.stringify({
    ...save, health: 49.3, spentMedkits: ['ridge', 'invalid', 'ridge', false, 'aid'],
  })).spentMedkits, ['ridge', 'aid']);
  assert.equal(C.decodeSave(JSON.stringify({ ...save, health: 49.3 })).health, 49.3);
  assert.equal(C.decodeSave(JSON.stringify({ ...save, health: 300 })).health, 100);
  assert(C.medkits.every(({x,s})=>C.walkable(x,s)));
});
