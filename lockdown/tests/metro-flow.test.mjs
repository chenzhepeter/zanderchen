import test from 'node:test';
import assert from 'node:assert/strict';
import { clearLine, distance, equip, nearestNode, routeBetween, tick } from '../match.js';
import * as metro from '../metro.js';
import { stationApproach } from '../metro-flow.js';
import { createLiveMatch, createOpeningMatch } from './match-fixture.mjs';

const dt=1/60;
const middle=metro.CARS[1]+8.5,door=metro.CARS[1]+12.5;
const attackers=game=>game.actors.filter(a=>a.team==='unit');

test('the train stays fixed through both former pass windows and dynamic door updates',()=>{
  const g=createLiveMatch('metro'),p=g.player;
  g.actors=[p];
  const geometry=metro.TRAIN.map(b=>({...b})),rays=g.rays.slice();
  const check=()=>{
    assert.deepEqual(metro.TRAIN,geometry);
    assert.equal(g.rays.length,rays.length+g.wedges.length);
    assert.ok(metro.TRAIN.every(b=>g.rays.includes(b)&&g.solids.includes(b)));
    assert.ok(clearLine(g,[door,1.6,15],[door,1.6,22]));
    assert.ok(!clearLine(g,[middle,1.6,15],[middle,1.6,22]));
    assert.ok(routeBetween(g,...g.sites).length);
  };
  const brace=metro.DOORWAYS[0];
  Object.assign(p,{x:brace.x-1,y:brace.y,z:brace.z});
  assert.ok(equip(g,'wedge'));
  for(const remaining of [123,116,63,56,1]){
    tick(g,g.remaining-remaining);
    check();
  }
  assert.equal(g.wedges.length,0);
  assert.deepEqual(g.rays,rays);
  assert.ok(!g.events.some(e=>e.type==='trainWarning'));
});

test('the solid middle panel stops shots and grenades while the adjacent doors let both through',()=>{
  for(const x of [middle,door]){
    const g=createLiveMatch('metro'),p=g.player,guard=g.actors.find(a=>a.team!==p.team);
    Object.assign(p,{x,y:0,z:14.5,fallFrom:0,yaw:Math.PI,pitch:-.045});
    Object.assign(guard,{x,y:0,z:22,thinkAt:Infinity});
    g.actors=[p,guard];
    tick(g,dt,{fire:true});
    const shot=g.events.find(e=>e.type==='shot'&&e.actor===p);
    assert.equal(shot.surface,x===middle?'car-panel':null);
    assert.equal(shot.hit,x===door);
    assert.equal(guard.hp<100,x===door);
    g.actors=[p];
    assert.ok(equip(g,'grenade'));
    for(let i=0;i<19;i++)tick(g,dt);
    const grenade=g.devices.find(d=>d.key==='grenade');
    assert.ok(x===middle?grenade.vz<0&&grenade.z<16:grenade.vz>0&&grenade.z>21);
  }
});

for(const v of metro.VARIANTS){
  test(v.name+' · bots enter on all three approaches, use multiple stairs and secure both sites unopposed',()=>{
    for(const seed of [913,80165]){
      const g=createOpeningMatch(v.id,2,0,seed),squad=attackers(g);
      Object.assign(g.player,{hp:0,respawnAt:Infinity});
      g.actors=[g.player,...squad];
      tick(g,g.prepTime);
      const entry=new Map(),upstairs=new Set();
      let usedTrain=false,sprinted=false;
      for(let frame=0;frame<60*30&&g.status==='playing';frame++){
        tick(g,1/30);
        for(const a of squad){
          if(a.x<metro.STATION_X&&a.sprinting)sprinted=true;
          if(a.x>=metro.STATION_X&&!entry.has(a.id)){
            assert.equal(a.y,0);
            entry.set(a.id,a.z<22.5?'train':a.z>40?'service':'track');
          }
          if(a.y===0&&a.x>46&&a.x<97&&a.z>16.5&&a.z<20.5)usedTrain=true;
          const stair=metro.stairsAt(a.x,a.z);
          if(stair&&a.y>1&&a.y<3)upstairs.add(stair.id);
        }
      }
      assert.equal(entry.size,5);
      assert.equal(new Set(entry.values()).size,3);
      assert.ok(sprinted);
      assert.ok(usedTrain);
      assert.ok(upstairs.size>=2);
      assert.equal(g.winner,'unit');
      assert.ok(g.sites.every(s=>s.secured&&squad.some(a=>a.id===s.securedBy)));
    }
  });
}

test('carriage guards respond to a sustained alarm through smoke, never through panels or in duplicate',()=>{
  for(const [hold,blocked,count] of [[.2,false,0],[.6,true,0],[.6,false,1]]){
    const g=createLiveMatch('metro'),[site]=g.sites;
    const guards=g.actors.filter(a=>a.team==='hostile'&&a.siteCall==='A').slice(0,2);
    assert.equal(guards.length,2);
    g.actors=[g.player,...guards];
    g.coordinateAt=Infinity;
    Object.assign(g.player,{x:site.x,y:0,z:site.z,fallFrom:0});
    Object.assign(site,{defuser:g.player.id,hold});
    g.smokes.push({x:site.x,y:0,z:site.z,born:-1,until:10,radius:6});
    guards.forEach((a,i)=>{
      const side=i?1:-1;
      Object.assign(a,{x:site.x+(blocked?0:5*side),z:site.z+(blocked?4*side:0),
        y:0,checkKitAt:0,equipAt:0,thinkAt:Infinity});
      a.kit.grenade=1;
    });
    tick(g,dt,{interact:true});
    assert.ok(site.hold>hold);
    const grenades=g.devices.filter(d=>d.key==='grenade');
    assert.equal(grenades.length,count);
    if(count)assert.ok(grenades[0].vx>0&&grenades[0].vz===0);
  }
});

test('a shelter alarm directs the guard to B upstairs even with A still active',()=>{
  const g=createLiveMatch('metro-night'),[a,b]=g.sites;
  const guard=g.actors.find(actor=>actor.team==='hostile'&&actor.siteCall==='B');
  g.actors=[g.player,guard];
  g.coordinateAt=Infinity;
  Object.assign(g.player,{x:b.x,y:b.y,z:b.z,fallFrom:b.y});
  Object.assign(b,{defuser:g.player.id,hold:2.4});
  Object.assign(guard,{x:61,y:b.y,z:38.5,checkKitAt:0,equipAt:0,thinkAt:Infinity});
  guard.kit.grenade=1;
  tick(g,dt,{interact:true});
  assert.equal(guard.kit.grenade,1);
  b.hold=2.5;
  guard.checkKitAt=0;
  tick(g,dt,{interact:true});
  assert.equal(a.hold,0);
  assert.ok(b.hold>2.5);
  const grenade=g.devices.find(d=>d.key==='grenade');
  assert.ok(grenade&&grenade.y>b.y&&grenade.vx>0&&grenade.vz>0);
});

test('simultaneous NPC reinforcements spread across all four western entrances without stacking',()=>{
  for(const v of metro.VARIANTS){
    const g=createLiveMatch(v.id,2),squad=attackers(g);
    g.actors=[g.player,...squad];
    for(const a of squad)Object.assign(a,{hp:0,respawnAt:dt});
    tick(g,dt);
    const spawns=g.events.filter(e=>e.type==='respawn');
    assert.equal(spawns.length,5);
    assert.deepEqual(new Set(spawns.map(e=>e.index)),new Set([0,1,2,3]));
    for(const {actor,index} of spawns){
      assert.ok(distance(actor,metro.ATTACK_SPAWNS[index])<3.6);
      assert.ok(squad.every(a=>a===actor||distance(a,actor)>1));
    }
  }
});

test('the squad spreads out and a fresh life can avoid a previous route',()=>{
  const g=createLiveMatch('metro',2),[site]=g.sites;
  const squad=attackers(g).slice(0,3);
  for(const a of squad){
    Object.assign(a,{...metro.ATTACK_SPAWNS[0],openingSlot:0});
    assert.ok(stationApproach(g,a,site));
  }
  assert.equal(new Set(squad.map(a=>a.station.lane)).size,squad.length);
  const [a]=squad,failed=a.station.lane;
  g.actors=[g.player,a];
  a.life++;
  assert.ok(stationApproach(g,a,site));
  assert.notEqual(a.station.lane,failed);
});

test('changes of target, active defuses and time pressure cancel stale detours',()=>{
  for(const change of ['transfer','hold','deadline','expiry']){
    const g=createLiveMatch('metro',2),[site,other]=g.sites,[a]=attackers(g);
    assert.ok(stationApproach(g,a,site));
    if(change==='hold')site.hold=.1;
    if(change==='deadline')g.remaining=24;
    if(change==='expiry')g.time=a.station.until+.01;
    assert.equal(stationApproach(g,a,change==='transfer'?other:site),null);
    assert.equal(a.station.active,false);
    assert.equal(stationApproach(g,a,site),null);
  }
});

test('waypoints from each respawn follow accessible terrain to both levels',()=>{
  for(const v of metro.VARIANTS){
    const g=createLiveMatch(v.id,2),[a]=attackers(g);
    g.actors=[g.player,a];
    for(const start of metro.ATTACK_SPAWNS)for(const site of g.sites){
      Object.assign(a,{...start,life:a.life+1,openingSlot:site.call==='A'?0:1});
      let count=0;
      for(let via=stationApproach(g,a,site);via;via=stationApproach(g,a,site)){
        assert.ok(++count<10);
        assert.ok(metro.surfaces(via.x,via.z).includes(via.y));
        assert.ok(distance(via,nearestNode(g,via))<1.2);
        assert.ok(routeBetween(g,a,via).length);
        Object.assign(a,via);
      }
      assert.ok(count>0&&routeBetween(g,a,site).length);
      if(start===metro.ATTACK_SPAWNS[3])assert.equal(a.station.lane,site.call==='A'?'rail':'escape');
    }
  }
});
