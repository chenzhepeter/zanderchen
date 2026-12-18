import test from 'node:test';
import assert from 'node:assert/strict';
import { clearLine, equip, rayWorld, routeBetween, tick } from '../match.js';
import { stationApproach } from '../metro-flow.js';
import { createLiveMatch, createOpeningMatch } from './match-fixture.mjs';

const dt=1/60;
function solo(){
  const game=createLiveMatch('metro');
  game.actors=[game.player];
  return game;
}

// Test both sight and bullet collision through the two opposing platform windows.
function windows(game,west,east){
  for(const [x,covered] of [[38,west],[67,east]]){
    for(const sign of [1,-1]){
      const from=[x,1.6,36.5-sign*3.5],to=[x,1.6,36.5+sign*3.5],impact={};
      assert.equal(clearLine(game,from,to),!covered);
      assert.equal(rayWorld(game,from,[0,0,sign],7,true,impact),covered?1.75:7);
      assert.equal(impact.block,covered?game.express:null);
    }
  }
}

test('both express passes warn once and cover the west then east windows without touching navigation',()=>{
  const game=solo(),nav=game.nav,rays=game.rays.slice(),solids=game.solids.slice();
  assert.ok(routeBetween(game,...game.sites).length);
  const fields=[...nav.fields];
  const warnings=()=>game.events.filter(e=>e.type==='trainWarning').length;
  const until=remaining=>tick(game,game.remaining-remaining);
  for(const [i,arrival] of [120,60].entries()){
    until(arrival+3.25);
    assert.equal(game.trainWarning,false);
    assert.equal(warnings(),i);
    until(arrival+3);
    assert.equal(game.trainWarning,true);
    until(arrival+.25);
    assert.equal(game.trainWarning,true);
    assert.equal(warnings(),i+1);
    assert.ok(!game.express);
    until(arrival);
    assert.equal(game.trainWarning,false);
    const train=game.express;
    assert.equal(train.kind,'express');
    for(const [seconds,west,east] of [[1.5,false,false],[2.5,true,false],[4,true,true],[6.5,false,true],[8,false,false]]){
      until(arrival-seconds);
      assert.equal(game.express,train);
      assert.equal(game.rays.length,rays.length+1);
      windows(game,west,east);
      assert.ok(game.nav===nav&&fields.every(([id,cost])=>nav.fields.get(id)===cost));
      assert.deepEqual(game.solids,solids);
    }
    until(arrival-10);
    assert.ok(!game.express);
    assert.equal(warnings(),i+1);
    assert.deepEqual(game.rays,rays);
    windows(game,false,false);
  }
});

test('adding and expiring a door brace preserves the moving train exactly once in rebuilt rays',()=>{
  const game=solo(),rays=game.rays.slice(),nav=game.nav;
  tick(game,64);
  Object.assign(game.player,{x:33,y:0,z:8,fallFrom:0});
  const train=game.express;
  assert.ok(equip(game,'wedge'));
  const braced=game.nav;
  assert.ok(nav!==braced);
  assert.equal(game.rays.filter(b=>b===train).length,1);
  windows(game,true,true);
  game.wedges[0].until=game.time+dt/2;
  tick(game,dt);
  assert.ok(game.nav!==braced);
  assert.equal(game.wedges.length,0);
  assert.equal(game.rays.filter(b=>b===train).length,1);
  windows(game,true,true);
  tick(game,6);
  assert.deepEqual(game.rays,rays);
  windows(game,false,false);
});

test('a passing train stops live rounds and reflects grenades through otherwise open windows',()=>{
  for(const covered of [false,true]){
    const game=createLiveMatch('metro-night'),p=game.player;
    const guard=game.actors.find(a=>a.team!==p.team);
    game.actors=[p];
    tick(game,covered?64:50);
    Object.assign(p,{x:38,y:0,z:33,fallFrom:0,yaw:Math.PI,pitch:-.045});
    Object.assign(guard,{x:38,y:0,z:40.5,thinkAt:Infinity});
    game.actors.push(guard);
    tick(game,dt,{fire:true});
    const shot=game.events.find(e=>e.type==='shot'&&e.actor===p);
    assert.equal(shot.surface,covered?'express':null);
    assert.equal(shot.hit,!covered);
    assert.equal(guard.hp<100,!covered);
    game.actors=[p];
    assert.ok(equip(game,'grenade'));
    for(let i=0;i<6;i++)tick(game,dt);
    const grenade=game.devices.find(d=>d.key==='grenade');
    assert.equal(grenade.vz<0,covered);
    assert.equal(grenade.z<34.75,covered);
  }
});

test('both station layouts split five unopposed attackers across distinct physical approaches',()=>{
  for(const id of ['metro','metro-night']){
    const game=createOpeningMatch(id,2,0,913);
    const squad=game.actors.filter(a=>a.team==='unit');
    Object.assign(game.player,{hp:0,respawnAt:Infinity});
    game.actors=[game.player,...squad];
    tick(game,game.prepTime);
    const crossing=new Map();
    for(let frame=0;frame<16*30;frame++){
      tick(game,1/30);
      for(const a of squad)if(a.x>=42&&!crossing.has(a.station.lane)){
        crossing.set(a.station.lane,{z:a.z,y:a.y});
      }
    }
    assert.equal(crossing.size,5,id);
    const inside=(lane,floor,z1,z2)=>{
      const p=crossing.get(lane);
      assert.ok(p&&p.y===floor&&p.z>z1&&p.z<z2,id+' '+lane);
    };
    inside('train',0,13,18);
    inside('bypass',0,39,52);
    inside('gates',game.map.UPPER,0,25);
    inside('market',game.map.UPPER,34,52);
    if(id==='metro')inside('north',0,0,10);
    else inside('south',0,20,34);
  }
});

test('attackers limit train congestion, try a different route after deaths and drop stale detours',()=>{
  const game=createLiveMatch('metro',2),[site,other]=game.sites;
  const squad=game.actors.filter(a=>a.team==='unit').slice(0,3);
  for(const a of squad){
    Object.assign(a,{openingSlot:0,x:5,y:0});
    assert.ok(stationApproach(game,a,site));
  }
  assert.deepEqual(squad.map(a=>a.station.lane),['train','train','north']);
  const [a,b,c]=squad;
  a.life+=2;
  assert.ok(stationApproach(game,a,site));
  assert.equal(a.station.lane,'north');
  assert.equal(stationApproach(game,a,other),null);
  site.hold=.1;
  assert.equal(stationApproach(game,b,site),null);
  site.hold=0;
  game.remaining=24;
  assert.equal(stationApproach(game,c,site),null);
});

test('an attacker on the far platform sprints only while screened by the train',()=>{
  for(const elapsed of [50,61,64,68]){
    const game=createLiveMatch('metro',2),a=game.actors.find(b=>b.team==='unit');
    game.actors=[game.player];
    tick(game,elapsed);
    Object.assign(game.player,{hp:0,respawnAt:Infinity});
    Object.assign(a,{x:42,z:44,y:0,siteCall:'B'});
    game.actors.push(a);
    game.coordinateAt=Infinity;
    tick(game,dt);
    assert.equal(a.sprinting,elapsed===64);
  }
});

test('the split layout uses local approaches from its north and market respawns',()=>{
  const g=createLiveMatch('metro-night',2);
  const attackers=g.actors.filter(a=>a.team==='unit');
  for(const [i,side,z] of [[0,0,5],[1,1,31.5]]){
    const a=attackers[i],s=g.sites[side];
    Object.assign(a,{x:5,y:s.y,z,life:1,openingSlot:i});
    const via=stationApproach(g,a,s);
    assert.equal(via.y,s.y);
    assert.equal(a.station.lane,i?'market':'north');
  }
});
