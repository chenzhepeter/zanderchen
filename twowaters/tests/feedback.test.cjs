const assert = require('node:assert/strict');
const { test } = require('node:test');
require('../campaign.js');
require('../feedback.js');
const C = globalThis.Songgufeng;

test('threat bearings follow the current view, including sources behind the player', () => {
  const player = { x: 0, s: 0, yaw: 0 };
  assert.equal(C.relativeBearing(player, { x: 0, s: 3 }), 0);
  assert.equal(C.relativeBearing(player, { x: 3, s: 0 }), Math.PI / 2);
  assert.equal(C.relativeBearing(player, { x: -3, s: 0 }), -Math.PI / 2);
  assert.equal(Math.abs(C.relativeBearing(player, { x: 0, s: -3 })), Math.PI);
  player.yaw = -Math.PI / 2;
  assert(Math.abs(C.relativeBearing(player, { x: 3, s: 0 })) < 1e-8);
});

test('a hit overrides shots and aim, and reprojects while the player turns', () => {
  const tracker = C.createThreats();
  const player = { x: 0, s: 0, yaw: 0 };
  tracker.report(4, 'aim', 5, 0, 0);
  assert.equal(tracker.visible(player, .1)[0].label, '右侧 · 敌人瞄准');
  tracker.report(4, 'shot', 5, 0, .2);
  tracker.report(4, 'hit', 5, 0, .25);
  tracker.report(4, 'aim', 5, 0, .4);
  assert.equal(tracker.visible(player, .5)[0].kind, 'hit');
  player.yaw = -Math.PI / 2;
  assert.equal(tracker.visible(player, .6)[0].label, '正前方 · 受击');
  assert.deepEqual(tracker.visible(player, 1.60), []);
});

test('aim clears on disengagement and markers collapse by sector', () => {
  const tracker = C.createThreats();
  const player = { x: 0, s: 0, yaw: 0 };
  tracker.report(1, 'aim', 8, 0, 0);
  tracker.report(2, 'shot', 7, 1, .1);
  tracker.report(3, 'aim', -7, 0, .1);
  tracker.stopAim(3, .2);
  assert.deepEqual(tracker.visible(player, .4).map(t => t.kind), ['shot']);
  tracker.reset();
  assert.deepEqual(tracker.visible(player, .41), []);
});
