import test from 'node:test';
import assert from 'node:assert/strict';
import { scopeFov, pixelDensity, profiles, resolutionControl, summarize } from '../graphics.js';
import { PREP_TIME, createMatch, tick } from '../match.js';
import { createOpeningMatch } from './match-fixture.mjs';
import { displayMotion } from '../view-state.js';

test('single-pass zoom keeps the original 16 degree sight picture at every aspect ratio',()=>{
  for(const [w,h] of [[1366,768],[768,1366],[1000,1000],[3840,2160]]){
    const radius=h*.5*Math.tan(8*Math.PI/180)/Math.tan(scopeFov(w,h)*Math.PI/360);
    assert.ok(Math.abs(radius-.28*Math.min(w,h))<1e-6);
  }
});

test('physical pixel and scale limits apply on large and high density displays',()=>{
  for(const p of Object.values(profiles)){
    for(const [w,h,dpr] of [[1366,768,1],[1920,1080,2],[3840,2160,3]]){
      const density=pixelDensity(p,w,h,dpr,1);
      assert.ok(density<=Math.min(dpr,p.dpr));
      assert.ok(w*h*density*density<=p.pixels+.001);
      assert.equal(pixelDensity(p,w,h,dpr,p.min),density*p.min);
    }
  }
});

test('frame-time statistics report slowest one percent separately',()=>{
  const samples=Array(99).fill(10);samples.unshift(50);
  const summary=summarize(samples);
  assert.deepEqual(summary,{median:10,p95:10,p99:10,low:20,mean:10.4});
  assert.equal(samples[0],50);
});

test('adaptive quality resists spikes, CPU-bound work and a noisy GPU sample',()=>{
  const control=resolutionControl();
  let scale=1;
  function frames(n,ms,logic=1,gpu=null){
    for(let i=0;i<n;i++)scale=control.step(profiles.high,scale,ms,logic,gpu);
  }
  for(let i=0;i<5;i++){frames(65,16.7);frames(1,150);}
  assert.equal(scale,1);
  frames(180,26,21);frames(180,26,1,6);
  assert.equal(scale,1);
  frames(150,27,1,25);
  assert.ok(scale<1);
  frames(120,42);
  assert.equal(scale,profiles.high.min);
  frames(190,16);
  assert.equal(scale,profiles.high.min);
  frames(300,16);
  assert.ok(scale>profiles.high.min&&scale<=1);
});

test('high refresh movement has intermediate poses and unfettered mouse rotation',()=>{
  const motion=displayMotion(),game=createMatch(),p=game.player,bot=game.actors[1];
  const x=p.x;
  motion.sample(game,p,0);
  bot.yaw=Math.PI-.1;
  motion.capture(game);
  p.x+=.12;p.gaitPhase=1;bot.yaw=-Math.PI+.1;p.pitch=.4;
  const view=motion.sample(game,p,.5);
  assert.ok(Math.abs(view.player.x-x-.06)<1e-6);
  assert.equal(view.player.gaitPhase,.5);
  assert.equal(view.player.pitch,.4);
  p.yaw=1.4;
  assert.equal(view.player.yaw,1.4);
  assert.ok(Math.abs(view.actors[1].yaw-Math.PI)<1e-6);
  assert.equal(p.x,x+.12);
  assert.equal(view.player,view.observer);
  assert.equal(view.actors[0],view.player);
  assert.equal(view.time,game.time);
});

test('new lives, observation changes, teleports and round resets never glide across rooms',()=>{
  const motion=displayMotion(),game=createMatch(),p=game.player;
  motion.sample(game,p,0);
  motion.capture(game);
  p.x+=.4;p.life++;
  assert.equal(motion.sample(game,p,.1).player.x,p.x);
  motion.capture(game);
  const bot=game.actors[1];p.killer=bot;
  bot.x+=.22;
  const view=motion.sample(game,bot,.3);
  assert.equal(view.observer.x,bot.x);
  assert.equal(view.observer,view.player.killer);
  motion.capture(game);bot.y+=4;
  assert.equal(motion.sample(game,bot,.5).observer.y,bot.y);
  motion.reset();
  const next=createMatch('archive',2);
  assert.equal(motion.sample(next,next.player,.1).player.x,next.player.x);
});

test('the display layer cannot feed back into simulation state',()=>{
  const game=createOpeningMatch(),other=createOpeningMatch(),motion=displayMotion();
  for(let i=-60*PREP_TIME;i<240;i++){
    const input={forward:1,side:i%91<10?1:0,sprint:i<100};
    motion.capture(game);tick(game,1/60,input);tick(other,1/60,input);
    for(const fraction of [0,.5,1])motion.sample(game,game.player,fraction);
  }
  const state=g=>[g.time,g.remaining,g.seed,g.status,...g.actors.map(a=>[a.x,a.y,a.z,a.yaw,a.pitch,a.hp,a.life,a.gaitPhase,a.siteCall])];
  assert.deepEqual(state(game),state(other));
});
