import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frameCounter, firstPersonView, minimapLayer, primaryButton } from '../view-state.js';
import { stepSurface } from '../audio.js';
import { UPPER } from '../tower.js';

test('minimap resumes following after a second F, changing levels, respawning or spectating',()=>{
  const floor=minimapLayer(),player={life:0},ally={life:0};
  assert.equal(floor(player,0,true),1);
  assert.equal(floor(player,0),1);
  assert.equal(floor(player,0,true),0);
  assert.equal(floor(player,1),1);
  assert.equal(floor(player,1,true),0);
  assert.equal(floor(player,0),0);
  assert.equal(floor(player,1),1);
  assert.equal(floor(player,1,true),0);
  player.life++;
  assert.equal(floor(player,1),1);
  assert.equal(floor(player,1,true),0);
  assert.equal(floor(ally,1),1);
  assert.equal(floor(player,0),0);
});

test('FPS counts displayed intervals including a long frame and excludes pauses', () => {
  const fps = frameCounter();
  for (let i = 0; i < 30; i++) assert.equal(fps.sample(i * 1000 / 60), null);
  assert.equal(fps.sample(500), 60);
  assert.equal(fps.sample(1500), 1);
  fps.reset();
  assert.equal(fps.sample(50000), null);
  for (let i = 1; i < 60; i++) fps.sample(50000 + i * 1000 / 120);
  assert.equal(fps.sample(50500), 120);
});

test('a tap between ticks survives once, a held button repeats, reset discards both', () => {
  const button = primaryButton();
  button.press();
  button.release();
  assert.equal(button.consume(), true);
  assert.equal(button.consume(), false);
  button.press();
  assert.equal(button.consume(), true);
  assert.equal(button.consume(), true);
  button.release();
  assert.equal(button.consume(), false);
  button.press();
  button.reset();
  assert.equal(button.consume(), false);
});

test('a transient missing button mask can recover a live burst, even while aiming', () => {
  const button = primaryButton();
  button.press();
  assert.equal(button.consume(), true);
  button.move(0);
  assert.equal(button.consume(), false);
  button.move(3);
  assert.equal(button.consume(), true);
  button.move(2);
  assert.equal(button.consume(), false);
  button.move(1);
  assert.equal(button.consume(), true);
});

test('dragging into play, releasing, or cancelling cannot start a burst from movement alone', () => {
  const button = primaryButton();
  button.move(1);
  assert.equal(button.consume(), false);
  button.press();
  button.release();
  button.move(1);
  assert.equal(button.consume(), true); // the original quick tap
  assert.equal(button.consume(), false);
  button.press();
  button.reset();
  button.move(3);
  assert.equal(button.consume(), false);
});

const standing = () => ({ crouch: false, grounded: true, vy: 0, stride: 0, gaitPhase: 0 });
test('view transitions agree at 30 and 120 Hz without snapping on crouch', () => {
  const samples = [30,120].map(rate => {
    const eye = firstPersonView(false), p = standing();
    eye.update(p, 0, false);
    p.crouch = true;
    for (let i = 0; i < rate / 10; i++) eye.update(p, 1 / rate, true);
    assert.ok(eye.lift > 1.15 && eye.lift < 1.64);
    assert.ok(eye.zoom > 0 && eye.zoom < 1);
    return eye;
  });
  assert.ok(Math.abs(samples[0].lift - samples[1].lift) < 1e-6);
  assert.ok(Math.abs(samples[0].zoom - samples[1].zoom) < 1e-6);
});

test('landing motion is transient and honors reduced motion', () => {
  for (const reduced of [false, true]) {
    const eye = firstPersonView(reduced), p = standing();
    p.grounded = false; p.vy = -5;
    eye.update(p, .04, false);
    p.grounded = true; p.vy = 0;
    eye.update(p, .04, false);
    assert.equal(eye.landing > 0, !reduced);
    eye.update(p, .23, false);
    assert.equal(eye.landing, 0);
    assert.equal(eye.lift, 1.64);
  }
});

test('steps follow the actual office, atrium and stair footprints', () => {
  assert.equal(stepSurface({ x:-20, y:0, z:24 }), 'carpet');
  assert.equal(stepSurface({ x:0, y:UPPER, z:4 }), 'stone');
  assert.equal(stepSurface({ x:14, y:UPPER, z:4 }), 'stone');
  assert.equal(stepSurface({ x:33, y:0, z:4 }), 'stone');
  assert.equal(stepSurface({ x:-28, y:2, z:10 }), 'stairs');
});
