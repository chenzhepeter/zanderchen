import test from 'node:test';
import assert from 'node:assert/strict';
import { PREP_TIME, RESPAWN_TIME, createMatch, distance, equip, routeBetween, selectWeapon, tick } from '../match.js';
import { ROUND_TIME, VARIANTS as tower } from '../tower.js';
import { VARIANTS as port } from '../port.js';
import { VARIANTS as cruise } from '../cruise.js';
import { createOpeningMatch } from './match-fixture.mjs';

const dt=1/60;
const prepFrames=Math.round(PREP_TIME/dt);
function advance(game,frames,input){
  for(let i=0;i<frames;i++)tick(game,dt,input);
}
function close(actual,expected){
  assert.ok(Math.abs(actual-expected)<1e-6,actual+' ≠ '+expected);
}
const liveEvents=g=>g.events.filter(e=>e.type==='roundLive');
const position=({x,y,z})=>({x,y,z});

test('each map has two layouts that swap the target wings while retaining their levels',()=>{
  for(const layouts of [tower,port,cruise]){
    assert.equal(layouts.length,2);
    const [first,second]=layouts.map(v=>createOpeningMatch(v.id));
    assert.equal(first.map,second.map);
    assert.notEqual(first.variant.id,second.variant.id);
    for(const game of [first,second]){
      assert.deepEqual(game.sites.map(s=>s.call),['A','B']);
      assert.ok(game.sites[0].y<game.map.UPPER);
      assert.equal(game.sites[1].y,game.map.UPPER);
      assert.ok(game.sites[0].z*game.sites[1].z<0,game.variant.name);
    }
    for(const i of [0,1]){
      assert.ok(first.sites[i].z*second.sites[i].z<0,second.variant.name);
      assert.notEqual(first.sites[i].name,second.sites[i].name);
    }
  }
});

test('both balance-test conditions give the defenders exactly three live minutes',()=>{
  for(const prepTime of [0,PREP_TIME]){
    const g=createMatch('server',2,0,{prepTime});
    g.actors=[g.player];
    assert.equal(g.prepRemaining,prepTime);
    advance(g,(ROUND_TIME+prepTime)*60-1);
    assert.equal(g.status,'playing');
    close(g.remaining,dt);
    tick(g,dt);
    assert.equal(g.remaining,0);
    assert.equal(g.winner,'hostile');
    close(g.time,ROUND_TIME+prepTime);
    assert.deepEqual(g.events.filter(e=>e.type==='prepCount').map(e=>e.seconds),prepTime?[3,2,1]:[]);
  }
});

test('countdown cues fire once at each whole second before the start signal',()=>{
  for(const hz of [30,60,120]){
    const g=createMatch(),cues=[];
    g.actors=[g.player];
    for(let frame=1;frame<=PREP_TIME*hz;frame++){
      tick(g,1/hz);
      for(const e of g.events){
        if(e.type==='prepCount')cues.push([frame,e.seconds]);
        if(e.type==='roundLive')cues.push([frame,0]);
      }
      g.events.length=0;
    }
    assert.deepEqual(cues,[3,2,1,0].map(seconds=>[(PREP_TIME-seconds)*hz,seconds]));
  }
});

test('a frame crossing the start signal charges only its live fraction to the timer and defuse',()=>{
  const g=createMatch('port'),p=g.player,site=g.sites[0];
  g.actors=[p];
  Object.assign(p,position(site));
  advance(g,prepFrames-1,{interact:true});
  tick(g,dt*1.5,{interact:true});
  assert.equal(liveEvents(g).length,1);
  assert.equal(g.prepRemaining,0);
  close(g.remaining,ROUND_TIME-dt/2);
  close(site.hold,dt/2);
});

for(const {id} of [...tower,...port,...cruise]){
  test(id+' holds all five attackers for seven seconds and lets guards prepare on both sides of a swap',()=>{
    assert.equal(PREP_TIME,7);
    for(const round of [1,2]){
      const g=createOpeningMatch(id,round),p=g.player;
      const attackers=g.actors.filter(a=>a.team==='unit');
      const initial=attackers.map(position);
      const guards=g.actors.filter(a=>a.team==='hostile'&&a!==p);
      const remainingSteps=a=>routeBetween(g,a,a.post).length;
      const initialSteps=guards.map(remainingSteps);
      const input=p.team==='unit'?{forward:1,side:1,sprint:true,jump:true,fire:true,interact:true}:{fire:true};
      assert.equal(g.prepRemaining,PREP_TIME);
      assert.equal(g.remaining,ROUND_TIME);
      advance(g,prepFrames-1,input);
      close(g.prepRemaining,dt);
      assert.equal(g.remaining,ROUND_TIME);
      assert.equal(liveEvents(g).length,0);
      // Guards leave the common opening areas. A guard coming from the
      // other level may still be en route, unlike a guard already at a post.
      for(const [i,a] of guards.entries()){
        const steps=remainingSteps(a);
        assert.ok(a.gaitPhase>0&&steps>0&&steps<initialSteps[i],a.name);
      }
      const deployed=[...g.devices,...g.wedges];
      assert.ok(deployed.length>0);
      assert.ok(deployed.every(d=>guards.includes(d.owner)));
      for(const s of g.sites){
        assert.ok(guards.some(a=>a.siteCall===s.call&&distance(a,a.post)<1.5),s.name);
        assert.ok(attackers.every(a=>routeBetween(g,a,s).length),s.name);
      }
      assert.ok(g.events.filter(e=>e.type==='equipment').every(e=>
        guards.includes(e.actor)&&['trip','decoy','wedge'].includes(e.key)));
      tick(g,dt,input);
      assert.equal(g.prepRemaining,0);
      close(g.time,PREP_TIME);
      assert.equal(g.remaining,ROUND_TIME);
      assert.deepEqual(attackers.map(position),initial);
      assert.ok(attackers.every(a=>a.hp===100&&a.stride===0&&a.gaitPhase===0));
      assert.ok(!g.events.some(e=>['beep','shot','blast','defuseStart'].includes(e.type)));
      assert.equal(liveEvents(g).length,1);
      advance(g,12,{forward:1,fire:true});
      close(g.remaining,ROUND_TIME-12*dt);
      assert.ok(attackers.every((a,i)=>distance(a,initial[i])>.01));
      assert.ok(g.events.some(e=>e.type==='shot'&&e.actor===p));
      assert.equal(liveEvents(g).length,1);
    }
  });
}

test('a terrace patrol can deploy both traps inside the bar when both specialists start upstairs',()=>{
  const g=createOpeningMatch('cruise',1,0,(913+Math.imul(202,0x9e3779b1))>>>0);
  advance(g,prepFrames);
  const bar=g.map.ROOMS.find(r=>r.y===g.map.UPPER);
  assert.deepEqual(g.devices.map(d=>d.key).sort(),['decoy','trip']);
  for(const d of g.devices){
    assert.equal(d.owner.siteCall,'B');
    assert.equal(d.y,bar.y);
    assert.ok(d.x>bar.x1&&d.x<bar.x2&&d.z>bar.z1&&d.z<bar.z2);
  }
});

test('waiting attackers can turn and select weapons but cannot deploy, collect supplies or start a hold',()=>{
  const g=createMatch(),[p,ally]=g.actors,[a,b]=g.sites;
  g.actors=[p,ally];
  const door=g.map.DOORWAYS[0];
  Object.assign(p,{x:door.x+1.85,y:door.y,z:door.z,yaw:-Math.PI/2,pitch:.12});
  selectWeapon(g,2);
  advance(g,20,{fire:true});
  assert.equal(p.weapon,2);
  assert.equal(p.yaw,-Math.PI/2);
  assert.equal(p.pitch,.12);
  for(const key of ['grenade','smoke','decoy','trip','wedge'])assert.equal(equip(g,key),false,key);
  assert.deepEqual(p.kit,p.loadout);
  assert.equal(g.devices.length+g.wedges.length,0);
  p.hp=50;p.ammo[0].reserve=0;
  for(const pack of [g.medkits[0],g.ammoPacks[0]]){
    Object.assign(p,position(pack));
    tick(g,dt,{interact:true,pickup:true});
    assert.equal(pack.used,false);
  }
  Object.assign(p,position(a));Object.assign(ally,position(b));
  advance(g,prepFrames-22,{interact:true});
  assert.ok(g.sites.every(s=>s.defuser===null&&s.hold===0));
  tick(g,dt,{interact:true});
  assert.deepEqual(g.sites.map(s=>s.defuser),[p.id,ally.id]);
  assert.deepEqual(g.sites.map(s=>s.hold),[dt,dt]);
});

test('a defending player can sprint and place all three defenses with their full live durations',()=>{
  const g=createMatch('server',2),p=g.player,opponent=g.actors.find(a=>a.team==='unit');
  g.actors=[p,opponent];
  const start={x:0,y:0,z:24};
  Object.assign(p,start,{yaw:0});
  assert.equal(equip(g,'grenade'),false);
  assert.equal(equip(g,'smoke'),false);
  advance(g,15,{forward:1,sprint:true});
  assert.ok(distance(start,p)>1&&p.sprinting);
  advance(g,30,{fire:true});
  assert.ok(!g.events.some(e=>e.type==='shot'));
  assert.ok(equip(g,'decoy'));
  const decoy=g.devices[0];
  // Even a trap directly under an attacker must wait for the live phase.
  Object.assign(opponent,position(decoy));
  advance(g,60);
  assert.equal(opponent.hp,100);
  assert.ok(g.devices.includes(decoy));
  Object.assign(p,{x:2,y:0,z:24});
  assert.ok(equip(g,'trip'));
  advance(g,60);
  const door=g.map.DOORWAYS[0];
  Object.assign(p,{x:door.x+1.85,y:door.y,z:door.z,yaw:-Math.PI/2});
  assert.ok(equip(g,'wedge'));
  advance(g,prepFrames-165);
  assert.equal(g.prepRemaining,0);
  assert.equal(opponent.hp,100);
  assert.deepEqual(g.devices.map(d=>d.key),['decoy','trip']);
  assert.equal(g.wedges.length,1);
  for(const device of [...g.devices,...g.wedges])close(device.until-g.time,90);
  assert.ok(!g.events.some(e=>e.type==='blast'));
  assert.ok(equip(g,'grenade'));
  tick(g,dt);
  assert.ok(opponent.hp<100);
  assert.ok(g.events.some(e=>e.type==='blast'&&e.key==='decoy'));
});

test('defending players can use a supply pack to replenish deployed gear while preparing',()=>{
  const g=createMatch('cruise',2),p=g.player;
  g.actors=[p];
  const pack=g.ammoPacks[0];
  Object.assign(p,position(pack));
  p.kit.trip=0;
  tick(g,dt,{pickup:true});
  assert.ok(pack.used&&p.kit.trip===p.loadout.trip);
  assert.ok(g.prepRemaining>0);
});

test('respawning during combat never restarts preparation or the objective timer',()=>{
  for(const round of [1,2]){
    const g=createMatch('port',round),p=g.player;
    g.actors=[p];
    advance(g,prepFrames+60);
    const delay=RESPAWN_TIME[p.team];
    p.hp=0;p.respawnAt=g.time+delay;
    advance(g,delay*60);
    assert.equal(p.life,1);
    assert.equal(g.prepRemaining,0);
    close(g.remaining,ROUND_TIME-1-delay);
    assert.equal(liveEvents(g).length,1);
  }
});
