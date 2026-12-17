import test from 'node:test';
import assert from 'node:assert/strict';
import * as port from '../port.js';
import * as tower from '../tower.js';
import { canDefuse, clearLine, createMatch, distance, equip, routeBetween, SPAWN_DISTANCE, tick } from '../match.js';
import { createLiveMatch, verifyUnopposedAttack } from './match-fixture.mjs';
import { nearestDoor } from '../equipment.js';

const dt=1/60;
function advance(game,seconds,input){
  for(let i=0;i<Math.round(seconds/dt);i++)tick(game,dt,input);
}

test('switching maps keeps geometry, route caches and temporary doors independent',()=>{
  const office=createMatch(),dock=createLiveMatch('port',2),other=createMatch('port',3);
  assert.equal(office.map,tower);
  assert.equal(dock.map,port);
  assert.equal(dock.player.team,'hostile');
  assert.equal(other.player.team,'unit');
  assert.notEqual(dock.nav.grid,office.nav.grid);
  assert.equal(dock.nav.grid,other.nav.grid);
  const initial=dock.nav;
  const crossing=routeBetween(dock,...dock.sites);
  assert.ok(crossing.length);
  assert.equal(other.nav.fields.size,0);
  dock.actors=[dock.player];
  const door=port.DOORWAYS[0];
  Object.assign(dock.player,{x:door.x+1.3,y:door.y,z:door.z});
  assert.equal(nearestDoor(dock,dock.player),door);
  assert.ok(equip(dock,'wedge'));
  assert.notEqual(dock.nav.grid,initial.grid);
  assert.equal(dock.nav.fields.size,0);
  assert.equal(other.nav.grid,initial.grid);
  assert.ok(!other.wedges.length&&!office.wedges.length);
  assert.ok(routeBetween(office,...office.sites).length);
  advance(dock,90-dt);
  assert.equal(dock.wedges.length,1);
  tick(dock,dt);
  assert.ok(!dock.wedges.length);
  assert.deepEqual(routeBetween(dock,...dock.sites).map(p=>p.id),crossing.map(p=>p.id));
});

test('three braced control room doors allow both teams to respawn and attackers to breach',()=>{
  const g=createLiveMatch('port',2),p=g.player,[a,b]=g.sites;
  const bot=g.actors.find(actor=>actor.team==='unit'&&actor.slot===1);
  g.actors=[p];
  for(const door of port.DOORWAYS.filter(d=>d.y===port.UPPER)){
    Object.assign(p,{x:door.x+(door.w<door.d?1.6:0),y:door.y,z:door.z+(door.w<door.d?0:1.6)});
    p.kit.wedge=1;
    assert.ok(equip(g,'wedge'));
    advance(g,1);
  }
  assert.equal(g.wedges.length,3);
  assert.ok([...port.ATTACK_SPAWNS,...port.GUARD_SPAWNS].every(spawn=>!routeBetween(g,spawn,b).length));
  a.secured=true;
  g.actors.push(bot);
  for(const actor of g.actors){actor.hp=0;actor.respawnAt=g.time+dt;}
  tick(g,dt);
  assert.ok(g.actors.every(actor=>actor.hp===100&&actor.life===1));
  // Remove the guard so we can observe the attacker's route and gunfire alone.
  p.hp=0;p.respawnAt=Infinity;
  advance(g,40);
  assert.equal(g.events.filter(e=>e.type==='braceBroken').length,1);
  assert.ok(g.events.some(e=>e.type==='shot'&&e.actor===bot&&e.surface==='brace'));
  assert.equal(g.wedges.length,2);
  assert.equal(b.securedBy,bot.id);
  assert.equal(g.winner,'unit');
});

test('each port stair works both ways at walking speed with no jump or fall',()=>{
  const game=createLiveMatch('port'),p=game.player;
  game.actors=[p];
  for(const r of port.ROUTES){
    const foot=port.routePoint(r,false),top=port.routePoint(r,true);
    Object.assign(p,foot,{vx:0,vz:0,yaw:0});
    const seconds=(foot.z-top.z)/5.75+.1;
    advance(game,seconds,{forward:1});
    assert.equal(p.y,port.UPPER,r.id);
    advance(game,.2);
    p.yaw=Math.PI;
    advance(game,seconds+.12,{forward:1});
    assert.equal(p.y,0,r.id);
    assert.equal(p.hp,100,r.id);
  }
});

test('both sides of every port stair stop lateral movement without a fall',()=>{
  const game=createLiveMatch('port'),p=game.player;
  game.actors=[p];
  for(const r of port.ROUTES)for(const side of [-1,1]){
    const x=(r.x1+r.x2)/2,z=r.z1+1.8,y=port.surfaces(x,z)[0];
    Object.assign(p,{x,y,z,vx:0,vy:0,vz:0,yaw:0});
    advance(game,.7,{side,sprint:true});
    advance(game,.8);
    assert.ok(side*(p.x-x)>1&&p.x>r.x1+.4&&p.x<r.x2-.4,r.name);
    assert.equal(p.y,y,r.name);
    assert.ok(p.grounded&&p.hp===100,r.name);
  }
});

test('a broken control room window leaves a walkable sill and the nearby rail supports landing',()=>{
  const game=createLiveMatch('port'),p=game.player;
  game.actors=[p];
  const pane=game.solids.find(b=>b.kind==='glass'&&b.z===18&&Math.abs(b.x-16.8)<.1);
  assert.ok(pane);
  game.brokenGlass.add(pane);
  game.solids=game.solids.filter(b=>b!==pane);
  game.rays=game.rays.filter(b=>b!==pane);
  Object.assign(p,{x:pane.x,y:port.UPPER,z:17.1,yaw:Math.PI});
  function jump(frames){
    tick(game,dt,{jump:true,forward:1});
    advance(game,(frames-1)*dt,{forward:1});
    advance(game,1);
    assert.ok(p.grounded&&p.vy===0);
  }
  jump(14);
  assert.equal(p.y,pane.y);
  jump(22);
  assert.equal(p.y,port.UPPER+1.12);
  advance(game,.22,{forward:-1});
  advance(game,1);
  assert.equal(p.y,port.UPPER);
  assert.ok(p.grounded&&p.hp===100);
});

test('a solid deck separates the two floors even at identical plan coordinates',()=>{
  const game=createLiveMatch('port'),p=game.player,b=game.sites[1];
  assert.equal(clearLine(game,[b.x,1,b.z],[b.x,b.y+1,b.z]),false);
  Object.assign(p,{x:b.x,y:0,z:b.z});
  assert.equal(canDefuse(game,p,b),false);
  p.y=b.y;
  assert.equal(canDefuse(game,p,b),true);
});

test('both port layouts support a simultaneous full respawn and all four player choices',()=>{
  for(const {id} of port.VARIANTS)for(const round of [1,2])for(let i=0;i<4;i++){
    const g=createLiveMatch(id,round,i);
    for(const a of g.actors)Object.assign(a,{hp:0,respawnAt:0});
    tick(g,dt);
    const arrivals=g.events.filter(e=>e.type==='respawn');
    assert.equal(arrivals.length,10);
    assert.equal(arrivals.find(e=>e.actor===g.player).index,i);
    for(const {actor:a,index} of arrivals){
      const anchor=g.spawnOptions[a.team][index];
      assert.equal(a.y,anchor.y);
      assert.ok(distance(a,anchor)<3.5);
      assert.ok(g.actors.every(b=>a===b||distance(a,b)>1.1));
      for(const site of g.sites){
        assert.ok(distance(a,site)>=SPAWN_DISTANCE);
        assert.ok(routeBetween(g,a,site).length);
      }
    }
  }
});

test('dock bots take distinct approaches and finish both unattended objectives',()=>{
  for(const {id} of port.VARIANTS)verifyUnopposedAttack(id,40);
});
