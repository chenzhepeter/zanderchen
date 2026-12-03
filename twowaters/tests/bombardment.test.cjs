const assert = require('node:assert/strict');
const { test } = require('node:test');
require('../campaign.js');
require('../feedback.js');
require('../ordnance.js');
const C = globalThis.Songgufeng;

test('staying in one area locks a fixed impact, while moving before the lock resets the timer', () => {
  const pressure = C.createStationPressure(), player = {x:0,s:0};
  assert.equal(pressure.check(player,0,1,true,false),null);
  assert.equal(pressure.check(player,13.1,1,true,false),null);
  player.x=6;
  assert.equal(pressure.check(player,.2,1,true,false),null);
  assert.equal(pressure.check(player,13.1,1,true,false),null);
  const strike=pressure.check(player,.2,1,true,false);
  assert.equal(strike.kind,'mortar');
  player.x=15;
  assert.equal(strike.x,6);
});

test('close scheduled blasts defer targeted shelling and the back slope starts with heavy fire', () => {
  const pressure = C.createStationPressure(), player = {x:0,s:0};
  pressure.check(player,0,4,true,false);
  assert.equal(pressure.check(player,11.1,4,true,false),null);
  assert.equal(pressure.check(player,.2,4,true,true),null);
  const strike=pressure.check(player,.1,4,true,false);
  assert.equal(strike.kind,'heavy');
  assert.equal(strike.delay,C.bombardment.heavy.delay);
  assert.equal(pressure.check(player,14.9,4,true,false),null);
  assert.equal(pressure.check(player,.1,4,false,false),null);
  assert.equal(pressure.check(player,14.9,4,true,false),null);
  pressure.reset();
  assert.equal(pressure.check(player,14.9,4,true,false),null);
});

test('warning favors an imminent blast that covers the player and points behind the current view', () => {
  const player={x:0,s:0,yaw:0};
  const close={x:1,s:0,radius:.5,remaining:.2};
  const behind={x:0,s:-5,radius:7,remaining:1.4};
  const later={x:0,s:2,radius:6,remaining:3.2};
  const far={x:0,s:38,radius:6,remaining:.9};
  assert.equal(C.nearestStrike([close,behind,later,far],player.x,player.s),behind);
  assert.equal(C.nearestStrike([far],player.x,player.s),null);
  assert.equal(C.bearingCue(player,behind).arrow,'↓');
  player.yaw=-Math.PI;
  assert.equal(C.bearingCue(player,behind).arrow,'↑');
});
