import test from 'node:test';
import assert from 'node:assert/strict';
import { BOUNDS, DEFUSE_TIME, ROUND_TIME, ROUTES, UPPER, VARIANTS, routePoint, surfaces } from '../tower.js';
import { RESPAWN_TIME, WEAPONS, canDefuse, PREP_TIME, createMatch, distance, equip, reload, routeBetween, selectWeapon, sideForRound, tick } from '../match.js';
import { createLiveMatch, createOpeningMatch } from './match-fixture.mjs';

const dt = 1 / 60;
function elapsed(game, seconds, input) {
  for (let i = 0; i < Math.round(seconds / dt); i++) tick(game, dt, input);
}
function place(actor,{x,y,z}) {
  Object.assign(actor,{x,y,z,vx:0,vz:0});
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
  test(variant.name+' has two floors of objectives and six open stairs in both directions',()=>{
    for(const stairs of ROUTES){
      const game=createLiveMatch(variant.id);
      assert.equal(game.actors.length,10);
      assert.equal(game.actors.filter(a=>a.team==='unit').length,5);
      assert.equal(game.actors.filter(a=>a.team==='hostile').length,5);
      assert.deepEqual(game.sites.map(site=>site.y),[0,UPPER]);
      game.actors=[game.player];
      const foot=routePoint(stairs,false),landing=routePoint(stairs,true);
      walk(game,foot);
      elapsed(game,.25);
      game.player.yaw=0;
      const duration=(foot.z-landing.z)/5.75+.1;
      elapsed(game,duration,{forward:1});
      assert.equal(game.player.y,UPPER,stairs.id);
      elapsed(game,.2);
      game.player.yaw=Math.PI;
      elapsed(game,duration+.12,{forward:1});
      assert.equal(game.player.y,0,stairs.id);
      for(const site of game.sites){
        walk(game,site);
        assert.ok(canDefuse(game,game.player,site));
        elapsed(game,DEFUSE_TIME+.3,{interact:true});
      }
      assert.equal(game.status,'won');
      assert.ok(game.time<ROUND_TIME);
    }
  });
}

test('defuse requires five continuous seconds, in range and on the correct floor',()=>{
  assert.equal(DEFUSE_TIME,5);
  const game=createLiveMatch();
  const [first,second]=game.sites;
  game.actors=[game.player];
  place(game.player,{...first,y:UPPER});
  elapsed(game,DEFUSE_TIME,{interact:true});
  assert.equal(first.hold,0);
  place(game.player,first);
  elapsed(game,3,{interact:true});
  assert.ok(first.hold>2.9);
  tick(game,dt);
  assert.equal(first.hold,0);
  assert.equal(first.securedBy,null);
  assert.equal(game.events.at(-1).reason,'松开了 E');
  elapsed(game,DEFUSE_TIME-dt,{interact:true});
  assert.equal(game.status,'playing');
  tick(game,dt,{interact:true});
  assert.ok(first.secured);
  assert.equal(first.securedBy,0);
  assert.equal(first.defuser,null);
  assert.equal(second.hold,0);
  assert.equal(game.status,'playing');
  place(game.player,second);
  elapsed(game,DEFUSE_TIME,{interact:true});
  assert.equal(game.status,'won');
  assert.deepEqual(game.sites.map(site=>site.securedBy),[0,0]);
});

test('a completed site keeps its owner through timeout and resets next round',()=>{
  const game=createLiveMatch('server');
  game.actors=[game.player];
  place(game.player,game.sites[0]);
  elapsed(game,DEFUSE_TIME,{interact:true});
  game.time=ROUND_TIME-dt;
  tick(game,dt);
  assert.equal(game.status,'lost');
  assert.equal(game.endReason,'倒计时归零，B 点仍存活');
  const next=createMatch('server',game.round+1);
  assert.deepEqual(next.sites.map(site=>site.securedBy),[null,null]);
  assert.deepEqual(game.sites.map(site=>site.securedBy),[0,null]);
});

test('five seconds up to the deadline count, but even half a frame short is too late',()=>{
  for(const late of [0,dt/2,dt]){
    const game=createMatch('archive');
    game.actors=[game.player];
    elapsed(game,PREP_TIME);
    place(game.player,game.sites[1]);
    elapsed(game,DEFUSE_TIME,{interact:true});
    place(game.player,game.sites[0]);
    game.time=PREP_TIME+ROUND_TIME-DEFUSE_TIME+late;
    elapsed(game,DEFUSE_TIME,{interact:true});
    assert.equal(game.remaining,0);
    assert.ok(Math.abs(game.time-PREP_TIME-ROUND_TIME)<1e-6);
    assert.ok(Math.abs(game.sites[0].hold-(DEFUSE_TIME-late))<1e-6);
    assert.equal(game.status,late?'lost':'won');
    assert.equal(game.endReason,late?'倒计时归零，A 点仍存活':'两处装置均已拆除');
    assert.deepEqual(game.sites.map(site=>site.securedBy),[late?null:0,0]);
    assert.equal(game.events.filter(e=>e.type==='won'||e.type==='lost').length,1);
  }
});

test('on timeout, a last-frame first defuse is credited and only the other site survives',()=>{
  const game=createLiveMatch('archive');
  game.actors=[game.player];
  place(game.player,game.sites[0]);
  game.time=ROUND_TIME-DEFUSE_TIME;
  elapsed(game,DEFUSE_TIME,{interact:true});
  assert.equal(game.endReason,'倒计时归零，B 点仍存活');
  assert.deepEqual(game.sites.map(site=>site.securedBy),[0,null]);
});

test('standing still lets the player shoot and throw a grenade during one continuous defuse',()=>{
  const game=createLiveMatch();
  const p=game.player,site=game.sites[0];
  game.actors=[p];
  place(p,site);
  elapsed(game,1,{interact:true,fire:true});
  assert.ok(p.ammo[p.weapon].rounds<WEAPONS[p.weapon].capacity);
  p.yaw=Math.PI;
  assert.ok(equip(game,'grenade'));
  elapsed(game,DEFUSE_TIME-1,{interact:true,fire:true});
  assert.equal(p.kit.grenade,1);
  assert.ok(game.events.some(e=>e.type==='shot'));
  assert.ok(game.events.some(e=>e.type==='blast'&&e.key==='grenade'));
  assert.ok(!game.events.some(e=>e.type==='defuseInterrupted'));
  assert.ok(site.secured);
});

test('walking or jumping interrupts defuse even within the interaction radius',()=>{
  for(const motion of [{forward:1},{jump:true}]){
    const game=createLiveMatch();
    const p=game.player,site=game.sites[0];
    game.actors=[p];
    place(p,site);
    elapsed(game,1,{interact:true});
    tick(game,dt,{interact:true,...motion});
    assert.ok(canDefuse(game,p,site));
    assert.equal(site.hold,0);
    assert.equal(game.events.at(-1).reason,'移动了');
    elapsed(game,1.2,{interact:true});
    assert.ok(site.hold>0);
  }
});

test('leaving the device still interrupts the hold after taking damage',()=>{
  const game=createLiveMatch();
  const p=game.player,site=game.sites[0];
  game.actors=[p];
  place(p,site);
  elapsed(game,1,{interact:true});
  p.hitAt=game.time;
  tick(game,dt,{interact:true});
  assert.ok(site.hold>1);
  p.z+=3.1;
  tick(game,dt,{interact:true});
  assert.equal(game.events.at(-1).reason,'离开拆弹范围');
  assert.equal(site.hold,0);
});

test('a stairwell fall hurts once, while normal jumps and stair descent are safe',()=>{
  const game=createLiveMatch();
  const p=game.player;
  game.actors=[p];
  tick(game,dt,{jump:true});
  elapsed(game,1);
  assert.equal(p.hp,100);
  Object.assign(p,{x:0,y:UPPER,z:5.35,yaw:Math.PI});
  elapsed(game,2.5,{forward:1});
  assert.equal(p.y,0);
  assert.equal(p.hp,100);
  game.events.length=0;
  Object.assign(p,{x:3,y:surfaces(3,7)[0],z:7,yaw:Math.PI/2,vx:0,vz:0});
  tick(game,dt,{jump:true,forward:1});
  elapsed(game,.2,{forward:1});
  elapsed(game,1.4);
  assert.equal(p.y,0);
  assert.ok(p.hp>0&&p.hp<100);
  assert.equal(game.events.filter(e=>e.type==='landing').length,1);
  assert.equal(p.killer,null);
});

test('room medkits are floor-specific, heal up to 40 and are consumed once',()=>{
  const game=createLiveMatch();
  const p=game.player, kit=game.medkits.find(k=>k.y===UPPER);
  game.actors=[p];
  Object.assign(p,{x:kit.x,y:0,z:kit.z,hp:19});
  tick(game,dt,{interact:true});
  assert.equal(p.hp,19);
  assert.equal(kit.used,false);
  p.y=UPPER;
  tick(game,dt,{interact:true});
  assert.equal(p.hp,59);
  assert.equal(kit.used,true);
  tick(game,dt,{interact:true});
  assert.equal(p.hp,59);
  const next=game.medkits.find(k=>!k.used);
  Object.assign(p,{x:next.x,y:next.y,z:next.z,hp:100});
  tick(game,dt,{interact:true});
  assert.equal(next.used,false);
  p.hp=92;
  tick(game,dt,{interact:true});
  assert.equal(p.hp,100);
  assert.equal(next.used,true);
});

test('six single-use ammo packs respect reserve caps, leave loaded rounds alone and reset each round',()=>{
  const game=createLiveMatch(),p=game.player;
  game.actors=[p];
  for(const y of [0,UPPER])assert.equal(game.ammoPacks.filter(k=>k.y===y).length,3);
  for(const pack of game.ammoPacks){
    place(p,pack);
    p.ammo.forEach((m,i)=>{m.rounds=1;m.reserve=WEAPONS[i].stock;});
    tick(game,dt,{pickup:true});
    assert.equal(pack.used,false);
    p.ammo[0].reserve=0;p.ammo[1].reserve-=3;p.ammo[2].reserve=0;
    const kit={...p.kit};
    tick(game,dt,{pickup:true});
    assert.equal(pack.used,true);
    assert.deepEqual(p.kit,kit);
    assert.deepEqual(p.ammo.map(m=>m.rounds),[1,1,1]);
    assert.deepEqual(p.ammo.map(m=>m.reserve),[52,36,10]);
    const event=game.events.findLast(e=>e.type==='ammoPack');
    assert.equal(event.amount,65);
    assert.deepEqual(event.items,[]);
    tick(game,dt,{pickup:true});
    assert.equal(p.ammo[0].reserve,52);
  }
  assert.equal(game.events.filter(e=>e.type==='ammoPack').length,6);
  assert.ok(createMatch('server',2).ammoPacks.every(pack=>!pack.used));
});

test('each missing consumable alone allows pickup with full reserves',()=>{
  const game=createLiveMatch('server',2),p=game.player;
  game.actors=[p];
  const full={...p.loadout},ammo=p.ammo.map(m=>({...m}));
  for(const key of ['grenade','smoke','decoy','trip','wedge']){
    const pack=game.ammoPacks.find(k=>!k.used);
    place(p,pack);
    p.kit[key]--;
    tick(game,dt,{pickup:true});
    assert.equal(pack.used,true,key);
    assert.deepEqual(p.kit,full);
    assert.deepEqual(p.ammo,ammo);
    const event=game.events.findLast(e=>e.type==='ammoPack');
    assert.equal(event.amount,0);
    assert.deepEqual(event.items,[key]);
  }
});

test('one pack replenishes reserves and one of each missing consumable, up to the loadout',()=>{
  const game=createLiveMatch(),p=game.player;
  game.actors=[p];
  const full={...p.loadout},[first,second,third]=game.ammoPacks;
  p.ammo[0].reserve-=5;
  const keys=['decoy','grenade','smoke','trip','wedge'];
  for(const key of keys)p.kit[key]=0;
  place(p,first);
  tick(game,dt,{pickup:true});
  assert.equal(p.ammo[0].reserve,WEAPONS[0].stock);
  assert.deepEqual(p.kit,{...full,grenade:1,smoke:1});
  const event=game.events.findLast(e=>e.type==='ammoPack');
  assert.equal(event.amount,5);
  assert.deepEqual([...event.items].sort(),keys);
  tick(game,dt,{pickup:true});
  assert.deepEqual(p.kit,{...full,grenade:1,smoke:1});
  place(p,second);
  tick(game,dt,{pickup:true});
  assert.deepEqual(p.kit,full);
  const topUp=game.events.findLast(e=>e.type==='ammoPack');
  assert.equal(topUp.amount,0);
  assert.deepEqual([...topUp.items].sort(),['grenade','smoke']);
  place(p,third);
  tick(game,dt,{pickup:true});
  assert.equal(third.used,false);
  assert.equal(game.events.filter(e=>e.type==='ammoPack').length,2);
});

test('ammo pickups require access on the same floor and never override a defuse',()=>{
  const game=createLiveMatch(),p=game.player;
  game.actors=[p];p.ammo[0].reserve=0;p.kit.decoy=0;
  const pack=game.ammoPacks.find(k=>k.y===UPPER);
  place(p,{...pack,y:0});
  tick(game,dt,{pickup:true});
  assert.equal(pack.used,false);
  Object.assign(pack,{x:-13.6,y:0,z:5});
  place(p,{x:-12.4,y:0,z:5});
  tick(game,dt,{pickup:true});
  assert.equal(pack.used,false);
  place(p,game.sites[0]);Object.assign(pack,{x:p.x,y:p.y,z:p.z});
  tick(game,dt,{pickup:true,interact:true});
  assert.equal(game.sites[0].defuser,p.id);
  assert.equal(pack.used,false);
  assert.equal(p.ammo[0].reserve,0);
  assert.equal(p.kit.decoy,0);
});

test('eliminating the opposition still leaves the three-minute round timer active',()=>{
  const game=createMatch('archive');
  game.actors=[game.player];
  assert.equal(game.remaining,180);
  elapsed(game,PREP_TIME);
  game.time=PREP_TIME+150-dt;
  tick(game,dt);
  assert.equal(game.status,'playing');
  assert.equal(game.remaining,30);
  game.time=PREP_TIME+ROUND_TIME-dt;
  tick(game,dt);
  assert.equal(game.status,'lost');
  assert.equal(game.remaining,0);
  assert.equal(game.endReason,'倒计时归零，A、B 点仍存活');
});

test('a teammate can complete the objective after the player falls',()=>{
  const game=createLiveMatch('archive');
  const teammates=game.actors.slice(1,3);
  game.actors=[game.player,...teammates];
  game.player.hp=0;
  for(const [i,a] of teammates.entries())place(a,game.sites[i]);
  elapsed(game,DEFUSE_TIME+.05);
  assert.equal(game.status,'won');
  assert.deepEqual(game.events.filter(e=>e.type==='siteSecured').map(e=>e.actor),teammates);
  assert.deepEqual(game.sites.map(site=>site.securedBy),teammates.map(a=>a.id));
});

test('a real five-second player respawn preserves a teammate’s uninterrupted hold',()=>{
  const game=createLiveMatch(),p=game.player,ally=game.actors[1],site=game.sites[0];
  game.actors=[p,ally];
  Object.assign(p,{hp:0,respawnAt:RESPAWN_TIME.unit});
  place(ally,site);
  elapsed(game,DEFUSE_TIME);
  assert.equal(p.life,1);
  assert.ok(site.secured);
  assert.equal(game.events.find(e=>e.type==='siteSecured').actor,ally);
  assert.ok(!game.events.some(e=>e.type==='defuseInterrupted'));
});

test('a respawned player can take over with E or leave a teammate’s hold intact',()=>{
  for(const takeover of [false,true]){
    const game=createLiveMatch(),p=game.player,ally=game.actors[1],site=game.sites[0];
    game.actors=[p,ally];
    Object.assign(p,{hp:0,respawnAt:2});
    place(ally,site);
    elapsed(game,2.25);
    assert.equal(site.defuser,ally.id);
    assert.ok(site.hold>2);
    place(p,site);
    const before=site.hold;
    tick(game,dt,{interact:takeover});
    assert.equal(site.defuser,takeover?p.id:ally.id);
    assert.equal(site.securedBy,null);
    assert.equal(site.hold,before+dt);
    assert.ok(!game.events.some(e=>e.type==='defuseInterrupted'));
    assert.equal(game.events.some(e=>e.type==='defuseHandoff'),takeover);
    elapsed(game,DEFUSE_TIME-before-dt,{interact:takeover});
    assert.equal(site.securedBy,takeover?p.id:ally.id);
  }
});

test('successive rounds swap the player faction while keeping five people per team',()=>{
  const sides=Array.from({length:4},(_,i)=>sideForRound(i+1));
  assert.deepEqual(sides,['unit','hostile','unit','hostile']);
  for(const variant of VARIANTS){
    for(const round of [1,2,3]){
      const game=createMatch(variant.id,round);
      assert.equal(game.round,round);
      assert.equal(game.player.team,sides[round-1]);
      assert.equal(game.actors[0],game.player);
      assert.equal(new Set(game.actors.map(a=>a.id)).size,10);
      for(const team of sides.slice(0,2)){
        const squad=game.actors.filter(a=>a.team===team);
        assert.deepEqual(squad.map(a=>a.slot).sort(),[0,1,2,3,4]);
      }
      assert.ok(game.sites.every(site=>routeBetween(game,game.player,site).length));
    }
  }
});

test('a player defending the bomb wins the countdown and cannot defuse it',()=>{
  const game=createMatch('archive',2);
  assert.equal(game.remaining,180);
  game.actors=[game.player];
  place(game.player,game.sites[0]);
  assert.equal(canDefuse(game),false);
  elapsed(game,PREP_TIME);
  elapsed(game,DEFUSE_TIME+.1,{interact:true});
  assert.ok(game.sites.every(site=>site.hold===0));
  assert.equal(game.status,'playing');
  game.time=PREP_TIME+ROUND_TIME-dt;
  tick(game,dt);
  assert.equal(game.status,'won');
  assert.equal(game.winner,'hostile');
});

test('AI attackers can complete a defuse when the player is on defense',()=>{
  const game=createLiveMatch('archive',2);
  const attackers=game.actors.filter(a=>a.team==='unit').slice(0,2);
  game.actors=[game.player,...attackers];
  for(const [i,a] of attackers.entries())place(a,game.sites[i]);
  elapsed(game,DEFUSE_TIME-dt);
  assert.equal(game.status,'playing');
  assert.deepEqual(game.sites.map(site=>site.defuser),attackers.map(a=>a.id));
  assert.deepEqual(game.sites.map(site=>site.securedBy),[null,null]);
  tick(game,dt);
  assert.equal(game.status,'lost');
  assert.equal(game.winner,'unit');
  assert.deepEqual(game.sites.map(site=>site.securedBy),attackers.map(a=>a.id));
});

test('a defending player records an attacking killer and follows the defending respawn timer',()=>{
  const game=createLiveMatch('server',2);
  const player=game.player, attacker=game.actors.find(a=>a.team==='unit');
  game.actors=[player,attacker];
  Object.assign(player,{x:0,y:0,z:24,hp:1});
  Object.assign(attacker,{x:0,y:0,z:21.1,yaw:Math.PI,target:player,thinkAt:Infinity,readyAt:0});
  tick(game,dt);
  assert.equal(player.hp,0);
  assert.equal(player.killer,attacker);
  assert.equal(player.respawnAt,game.time+RESPAWN_TIME.hostile);
  attacker.next=Infinity;
  elapsed(game,RESPAWN_TIME.hostile-dt);
  assert.equal(player.hp,0);
  tick(game,dt);
  assert.equal(player.hp,100);
  assert.equal(player.killer,null);
});

test('sprinting moves faster, makes louder footsteps, and respects crouching',()=>{
  const walk=createLiveMatch(),run=createLiveMatch(),crouch=createLiveMatch();
  for(const game of [walk,run,crouch]){
    game.actors=[game.player];
    Object.assign(game.player,{x:0,y:0,z:26,yaw:0});
  }
  elapsed(walk,.64,{forward:1});
  elapsed(run,.64,{forward:1,sprint:true});
  elapsed(crouch,.64,{forward:1,sprint:true,crouch:true});
  assert.ok(run.player.z<walk.player.z-1);
  assert.ok(crouch.player.z>walk.player.z);
  assert.ok(run.events.some(e=>e.type==='step'&&e.sprint&&!e.soft));
  assert.ok(crouch.events.some(e=>e.type==='step'&&!e.sprint&&e.soft));
  assert.equal(run.lastNoise.sprint,true);
});

test('movement phase and footstep events follow grounded distance for player and both NPC sides',()=>{
  for(const id of [0,1,5]){
    const game=createLiveMatch(),p=game.player,a=game.actors[id];
    Object.assign(p,{x:0,y:0,z:26,yaw:0});
    if(id){
      game.actors=[p,a];
      Object.assign(a,{x:p.x+2,y:0,z:p.z,thinkAt:Infinity,checkKitAt:Infinity,
        post:{x:p.x+2,y:0,z:p.z-8}});
    }else game.actors=[p];
    elapsed(game,.8,{forward:id?0:1});
    const steps=game.events.filter(e=>e.type==='step'&&e.actor===a);
    assert.ok(steps.length);
    assert.equal(steps.length,Math.floor(a.gaitPhase/Math.PI));
    assert.ok(steps.every(e=>distance(e,p)<18));
    assert.ok(distance(steps[0],a)>.1,'footfall position must not follow a moving actor');
    if(id)assert.equal(game.lastNoise,null);
    else{
      const phase=p.gaitPhase;
      elapsed(game,.3,{forward:1,jump:true});
      assert.equal(p.gaitPhase,phase);
    }
  }
});

test('distant NPCs keep animating without generating local footstep sounds',()=>{
  const game=createLiveMatch(),p=game.player,a=game.actors[1];
  game.actors=[p,a];
  place(p,game.sites[0]);
  elapsed(game,.8);
  assert.ok(a.gaitPhase>Math.PI);
  assert.ok(!game.events.some(e=>e.type==='step'));
  p.hp=0;
  elapsed(game,.8);
  assert.ok(game.events.some(e=>e.type==='step'&&e.actor===a),'a spectator can follow the distant ally');
});

test('both teams act across the tower while the player stays at spawn',()=>{
  const game=createOpeningMatch('server');
  const start={x:game.player.x,y:game.player.y,z:game.player.z};
  let visitedUpper=false;
  for(let i=0;i<25*60;i++){
    tick(game,dt);
    if(game.actors.some(a=>a.id!==0&&a.team==='unit'&&a.y>3.6))visitedUpper=true;
  }
  assert.ok(game.events.some(e=>e.type==='shot'&&e.actor.team==='unit'));
  assert.ok(game.events.some(e=>e.type==='shot'&&e.actor.team==='hostile'));
  assert.ok(visitedUpper);
  assert.equal(distance(game.player,start),0);
  assert.ok(game.player.x>=BOUNDS.x1&&game.player.x<=BOUNDS.x2);
});

test('teammates clear both unattended targets on each tower layout and both teams use cover in combat',()=>{
  for(const variant of VARIANTS){
    const approach=createOpeningMatch(variant.id),reached=new Set();
    approach.actors=approach.actors.filter(a=>a.team==='unit');
    for(let i=0;i<45*30&&approach.status==='playing';i++){
      tick(approach,1/30);
      for(const a of approach.actors.slice(1)){
        const site=approach.sites.find(s=>s.call===a.siteCall);
        if(a.y===site.y&&distance(a,site)<6)reached.add(site.call);
      }
      approach.events.length=0;
    }
    assert.equal(reached.size,2,variant.name);
    assert.equal(approach.winner,'unit',variant.name);
    assert.ok(approach.sites.every(site=>site.securedBy>0),variant.name);
    const game=createOpeningMatch(variant.id),cover=new Set();
    for(let i=0;i<90*30;i++){
      tick(game,1/30);
      for(const a of game.actors.slice(1)){
        if(a.plan?.cover&&a.plan.peek)cover.add(a.team);
      }
      game.events.length=0;
    }
    assert.equal(cover.size,2,variant.name);
  }
});

test('changing weapons retains each magazine and reload uses reserve ammunition',()=>{
  const game=createLiveMatch();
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
