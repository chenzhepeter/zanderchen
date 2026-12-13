import test from 'node:test';
import assert from 'node:assert/strict';
import { BOUNDS, DEFUSE_TIME, ROUND_TIME, ROUTES, UPPER, VARIANTS, routePoint } from '../tower.js';
import { WEAPONS, canDefuse, createMatch, reload, routeBetween, selectWeapon, setOrder, tick } from '../match.js';

const dt = 1 / 60;
function elapsed(game, seconds, input) {
  for (let i = 0; i < Math.round(seconds / dt); i++) tick(game, dt, input);
}
function walk(game,target) {
  const p=game.player;
  const path=routeBetween(game,p,target);
  assert.ok(path.length,'No route to '+JSON.stringify(target));
  for(const point of [...path,target]) {
    let frames=0;
    while(Math.hypot(point.x-p.x,point.z-p.z)>.23){
      p.yaw=Math.atan2(point.x-p.x,p.z-point.z);
      tick(game,dt,{forward:1});
      game.events.length=0;
      assert.ok(++frames<140,'Player stopped at '+JSON.stringify({x:p.x,y:p.y,z:p.z}));
    }
  }
}

for(const variant of VARIANTS){
  test(variant.name+' has five playable approaches and one physically sealed stair',()=>{
    for(const stairs of ROUTES){
      const game=createMatch(variant.id);
      assert.equal(game.actors.length,10);
      assert.equal(game.actors.filter(a=>a.team==='unit').length,5);
      assert.equal(game.actors.filter(a=>a.team==='hostile').length,5);
      game.actors=[game.player];
      walk(game,routePoint(stairs,false));
      if(stairs.id===variant.closed) {
        game.player.yaw=0;
        elapsed(game,2,{forward:1});
        assert.ok(game.player.y<.65&&game.player.z>stairs.z2-1.6);
        continue;
      }
      walk(game,routePoint(stairs,true));
      assert.ok(game.player.y>UPPER-.3);
      walk(game,variant.bomb);
      assert.ok(canDefuse(game));
      elapsed(game,DEFUSE_TIME+.08,{interact:true});
      assert.equal(game.status,'won');
      assert.ok(game.time<ROUND_TIME);
    }
  });
}

test('defuse requires eight continuous seconds, in range and on the correct floor',()=>{
  const game=createMatch();
  game.actors=[game.player];
  Object.assign(game.player,game.variant.bomb,{y:0});
  elapsed(game,DEFUSE_TIME,{interact:true});
  assert.equal(game.hold,0);
  Object.assign(game.player,game.variant.bomb);
  elapsed(game,3,{interact:true});
  assert.ok(game.hold>2.9);
  tick(game,dt);
  assert.equal(game.hold,0);
  elapsed(game,DEFUSE_TIME-dt,{interact:true});
  assert.equal(game.status,'playing');
  tick(game,dt,{interact:true});
  assert.equal(game.status,'won');
});

test('eliminating the opposition still leaves the objective and round timer active',()=>{
  const game=createMatch('archive');
  game.actors=[game.player];
  elapsed(game,2);
  assert.equal(game.status,'playing');
  assert.ok(game.remaining<ROUND_TIME);
  game.time=ROUND_TIME-dt;
  tick(game,dt);
  assert.equal(game.status,'lost');
  assert.equal(game.remaining,0);
});

test('a teammate can complete the objective after the player falls',()=>{
  const game=createMatch('meeting');
  const teammate=game.actors[1];
  game.actors=[game.player,teammate];
  game.player.hp=0;
  Object.assign(teammate,game.variant.bomb);
  elapsed(game,DEFUSE_TIME+.05);
  assert.equal(game.status,'won');
  assert.equal(game.defuser,teammate.id);
});

test('team bots advance across the tower, exchange fire and accept a squad order',()=>{
  const game=createMatch('server');
  elapsed(game,25);
  assert.ok(game.events.some(e=>e.type==='shot'&&e.actor.team==='unit'));
  assert.ok(game.events.some(e=>e.type==='shot'&&e.actor.team==='hostile'));
  assert.ok(game.actors.some(a=>a.id!==0&&a.team==='unit'&&a.y>3.6));
  setOrder(game,'follow');
  assert.equal(game.order,'follow');
  assert.ok(game.player.x>=BOUNDS.x1&&game.player.x<=BOUNDS.x2);
});

test('changing weapons retains each magazine and reload uses reserve ammunition',()=>{
  const game=createMatch();
  game.actors=[game.player];
  elapsed(game,.07,{fire:true});
  assert.equal(game.player.ammo[0].rounds,WEAPONS[0].capacity-1);
  selectWeapon(game,1);
  assert.equal(game.player.ammo[1].rounds,WEAPONS[1].capacity);
  selectWeapon(game,0);
  reload(game);
  elapsed(game,WEAPONS[0].reload+.08);
  assert.equal(game.player.ammo[0].rounds,WEAPONS[0].capacity);
  assert.equal(game.player.ammo[0].reserve,WEAPONS[0].stock-1);
});
