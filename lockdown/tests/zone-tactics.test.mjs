import test from 'node:test';
import assert from 'node:assert/strict';
import { createConquest, createControl, tick } from '../match.js';
import { inFlag } from '../conquest.js';
import { assignControl, CONTROL_INTERVAL } from '../control.js';

// Isolate one guard. Freeze strategic reassignment so that being sent
// elsewhere after a capture cannot be mistaken for abandoning a zone.
function guard(game,point){
  const bot=game.actors[1];
  game.actors=[game.player,bot];
  game.coordinateAt=Infinity;
  if(game.activePoint){
    game.activePoint=point;
    game.pointRemaining=CONTROL_INTERVAL;
    assignControl(game,bot);
  }
  const post=game.flags?point.posts[bot.slot]:bot.controlPost;
  Object.assign(bot,{...post,siteCall:point.call,checkKitAt:Infinity,plan:null});
  return bot;
}

for(const create of [createControl,createConquest]){
  test(create.name+' · a lone guard patrols and scans without losing capture time or building a route per step',()=>{
    const game=create(1,0,{seed:1});
    for(const point of game.points??game.flags){
      const bot=guard(game,point);
      const fields=game.nav.fields.size,initial=bot.yaw,score=bot.controlTime;
      let travel=0,turn=0;
      for(let frame=0;frame<120;frame++){
        tick(game,1/30);
        assert.ok(inFlag(bot,point),point.name);
        travel+=bot.stride/30;
        turn=Math.max(turn,Math.abs(bot.yaw-initial));
      }
      assert.ok(travel>2&&turn>.7,point.name+' · '+travel+' m / '+turn+' rad');
      assert.equal(game.nav.fields.size,fields);
      if(game.flags)assert.ok(Math.abs(point.progress-.8)<1e-6);
      else assert.ok(Math.abs(bot.controlTime-score-4)<1e-6);
    }
  });
}

test('a guard can sidestep on the narrow rim behind the west passage partition',()=>{
  const g=createControl(1,0,{seed:1}),p=g.points.find(point=>point.call==='I');
  const a=guard(g,p);
  Object.assign(a,{x:35.28,z:36.4});
  let travel=0;
  for(let frame=0;frame<90;frame++){
    tick(g,1/30);
    assert.ok(inFlag(a,p)&&a.z<37);
    travel+=a.stride/30;
  }
  assert.ok(travel>.65);
  assert.equal(a.controlScore,3);
});

for(const [create,name] of [[createControl,'mall market'],[createConquest,'polar station']]){
  test(name+' · guards turn toward noise behind them, strafe and fire while contesting',()=>{
    const g=create(1,0,{seed:526,playerSide:'hostile'});
    const f=g.forwardFlag??g.points.find(point=>point.call==='B'),p=g.player,a=g.actors[2];
    g.actors=[p,a];g.coordinateAt=Infinity;
    if(g.activePoint){
      g.activePoint=f;
      assignControl(g,a);
    }
    Object.assign(p,{x:f.x+4,z:f.z,y:f.y,shieldUntil:10});
    Object.assign(a,{x:f.x-3,z:f.z,y:f.y,siteCall:f.call,yaw:-Math.PI/2,thinkAt:0,checkKitAt:Infinity});
    g.lastNoise={x:p.x,y:p.y,z:p.z,team:p.team,until:2};
    tick(g,1/30);
    assert.equal(a.target,null);
    assert.equal(a.heard.x,p.x);
    for(let i=0;i<90;i++){
      tick(g,1/30);
      assert.ok(f.contested&&inFlag(a,f));
    }
    const shots=g.events.filter(e=>e.type==='shot'&&e.actor===a);
    assert.ok(shots.length>=2&&shots.some(e=>Math.abs(e.from[2]-f.z)>1));
    if(g.flags)assert.equal(f.progress,0);
    else assert.deepEqual(g.scores,{unit:0,hostile:0});
  });
}

test('after a hit a guard can duck behind low cover inside the zone, then resume fire',()=>{
  const g=createConquest(1,0,{seed:526,playerSide:'hostile'});
  const f=g.flags[0],p=g.player,a=g.actors[2];
  g.actors=[p,a];g.coordinateAt=Infinity;
  Object.assign(p,{x:f.x+7,z:f.z+2,y:f.y,shieldUntil:10});
  Object.assign(a,{x:f.x+2,z:f.z,y:f.y,siteCall:f.call,yaw:Math.PI/2,hitAt:0,thinkAt:0,checkKitAt:Infinity});
  let crouched=false,resumed=false;
  for(let i=0;i<90;i++){
    tick(g,1/30);
    assert.ok(inFlag(a,f));
    if(a.crouch)crouched=true;
    else if(crouched&&g.events.some(e=>e.type==='shot'&&e.actor===a))resumed=true;
    g.events.length=0;
  }
  assert.ok(crouched&&resumed);
});
