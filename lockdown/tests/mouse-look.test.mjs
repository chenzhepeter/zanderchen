import test from 'node:test';
import assert from 'node:assert/strict';
import { mouseCapture, mouseLook } from '../mouse-look.js';
import { createMatch, maps, tick } from '../match.js';
import { DEFUSE_TIME } from '../tower.js';

function setup() {
  const mouse = mouseLook(), player = {yaw:0, pitch:0};
  mouse.resize(1440, 900);
  const move = (clientX, clientY = 450) => mouse.move(player, {clientX, clientY}, false, 100, false);
  return {mouse, player, move};
}

test('unlocked mouse keeps turning beyond 360 degrees with no new events and stops on a one-pixel reversal', () => {
  for (const sign of [-1, 1]) {
    const {mouse, player, move} = setup();
    const edge = sign < 0 ? 0 : 1439;
    move(720);
    move(edge);
    const before = player.yaw;
    for (let i=0; i<240; i++) mouse.step(player, 1/60, 100, false);
    assert.ok(sign * (player.yaw - before) > 2 * Math.PI);
    move(edge - sign);
    const stopped = player.yaw;
    mouse.step(player, 1, 100, false);
    assert.equal(player.yaw, stopped);
    assert.equal(player.pitch, 0);
  }
});

test('edge motion uses elapsed time, zoom and sensitivity, and respects the vertical limit', () => {
  for (const rate of [30, 60, 144]) {
    const {mouse, player, move} = setup();
    move(720);
    move(1439, 0);
    const before = player.yaw;
    for (let i=0; i<rate; i++) mouse.step(player, 1/rate, 120, true);
    assert.ok(Math.abs(player.yaw - before - 2.02 * 1.2 * .7) < 1e-10);
    assert.equal(player.pitch, 1.38);
    move(1438, 899);
    mouse.step(player, 2, 100, false);
    assert.equal(player.pitch, -1.38);
  }
});

test('locked motion ignores absolute coordinates, resets edge turning and has no horizontal limit', () => {
  const {mouse, player, move} = setup();
  move(720);
  move(1439);
  const before = player.yaw;
  for (let i=0; i<50; i++) {
    mouse.move(player, {clientX:0, clientY:0, movementX:100, movementY:0}, true, 100, false);
  }
  mouse.step(player, 1, 100, false);
  assert.ok(Math.abs(player.yaw - before - 10.1) < 1e-10);
  assert.equal(player.pitch, 0);
});

test('reset and fullscreen resize clear both the edge turn and the old mouse origin', () => {
  const {mouse, player, move} = setup();
  mouse.move(player, {clientX:1439, clientY:450, movementX:180}, false, 100, false);
  assert.equal(player.yaw, 0);
  mouse.step(player, .25, 100, false);
  assert.ok(player.yaw > 0);
  for (const reset of [mouse.reset, () => mouse.resize(1920, 1080)]) {
    move(0);
    const before = player.yaw;
    reset();
    mouse.step(player, 1, 100, false);
    move(900);
    mouse.step(player, 1, 100, false);
    assert.equal(player.yaw, before);
  }
});

test('transient denial allows one ordinary retry, then shooting and explicit retries', async () => {
  const capture = mouseCapture(), calls = [];
  const canvas = {requestPointerLock(options) {
    calls.push(options);
    return Promise.reject(new Error('denied'));
  }};
  await capture.request(canvas);
  assert.equal(capture.manual, false);
  await capture.request(canvas, true);
  assert.equal(capture.manual, true);
  await capture.request(canvas, true);
  assert.deepEqual(calls, [{unadjustedMovement:true}, undefined, undefined]);
  capture.reset();
  assert.equal(capture.manual, false);
});

test('raw input fallback survives a delayed error event without issuing duplicate requests', async () => {
  const capture = mouseCapture(), calls = [];
  const canvas = {requestPointerLock(options) {
    calls.push(options);
    if (options) return Promise.reject(new DOMException('raw', 'NotSupportedError'));
    return Promise.resolve();
  }};
  await capture.request(canvas, true);
  capture.error();
  await capture.request(canvas);
  assert.deepEqual(calls, [{unadjustedMovement:true}, undefined]);
  assert.equal(capture.manual, false);
  capture.reset();
});

test('event-only browsers can retry and a stale rejection cannot request a lock during respawn', async () => {
  const capture = mouseCapture();
  let calls = 0;
  const canvas = {requestPointerLock() { calls++; }};
  await capture.request(canvas);
  capture.error();
  await capture.request(canvas, true);
  capture.error();
  assert.equal(calls, 2);
  assert.equal(capture.manual, true);
  const next = mouseCapture();
  const stale = next.request({requestPointerLock() {
    calls++;
    return Promise.reject(new TypeError('no raw input'));
  }});
  next.reset();
  await stale;
  assert.equal(calls, 3);
});

for (const [mapId, map] of Object.entries(maps)) {
  test(mapId + ' lets the player turn and shoot while holding E at either site in both layouts', () => {
    for (const {id} of map.VARIANTS) for (const index of [0, 1]) {
      const game = createMatch(id, 1, 0, {prepTime:0, seed:913});
      const p = game.player, site = game.sites[index], mouse = mouseLook();
      game.actors = [p];
      Object.assign(p, {x:site.x, y:site.y, z:site.z});
      mouse.resize(1440, 900);
      mouse.move(p, {clientX:720, clientY:450}, false, 100, false);
      mouse.move(p, {clientX:index ? 0 : 1439, clientY:450}, false, 100, false);
      const initialYaw = p.yaw, initialAmmo = p.ammo[p.weapon].rounds;
      for (let frame=0; frame<DEFUSE_TIME*60; frame++) {
        mouse.step(p, 1/60, 100, false);
        tick(game, 1/60, {interact:true, fire:frame===60});
      }
      assert.ok(Math.abs(p.yaw-initialYaw) > 2*Math.PI);
      assert.equal(p.ammo[p.weapon].rounds, initialAmmo-1);
      assert.equal(site.securedBy, p.id, id+' '+site.call);
    }
  });
}
