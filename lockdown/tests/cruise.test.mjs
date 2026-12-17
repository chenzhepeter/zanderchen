import test from 'node:test';
import assert from 'node:assert/strict';
import * as ship from '../cruise.js';
import {
  canDefuse, clearLine, createMatch, distance, equip, nearbyAmmoPack, nearbyMedkit,
  rayWorld, routeBetween, SPAWN_DISTANCE, tick,
} from '../match.js';
import { createLiveMatch, createOpeningMatch, verifyUnopposedAttack } from './match-fixture.mjs';

const dt=1/60;
function advance(game,frames,input={}){
  for(let i=0;i<frames;i++)tick(game,dt,input);
}
function solo(id='cruise'){
  const g=createLiveMatch(id);
  g.actors=[g.player];
  return g;
}
function stand(p,{x,y,z},yaw=0){
  Object.assign(p,{x,y,z,yaw,vx:0,vy:0,vz:0,grounded:true});
}
const garden=ship.WINTER_GARDEN;
function inGarden({x,y,z}){
  return y===garden.y&&x>=garden.x1&&x<=garden.x2&&z>=garden.z1&&z<=garden.z2;
}
const gardenDoors=ship.DOORWAYS.filter(inGarden);

test('the hull tapers, the bar overhangs open sea and the pool and upper bridge are separate',()=>{
  const {x1,x2,z1,z2}=ship.BOUNDS;
  assert.deepEqual([x2-x1,z2-z1],[108,50]);
  assert.deepEqual(ship.surfaces(52,18),[]);
  assert.deepEqual(ship.surfaces(14,24),[ship.UPPER]);
  assert.deepEqual(ship.surfaces(-7,3.6),[-.35,ship.UPPER]);
  assert.ok(!clearLine(createMatch('cruise'),[-7,1,3.6],[-7,5,3.6]));
  for(let z=-8;z<=8;z+=.25){
    const x=ship.bridgeX(z);
    assert.ok(ship.bridgeAt(x,z)&&!ship.inWater(x,z)&&ship.groundHeight(x,z)===0);
  }
});

test('the sculpted decks stop downward shots and the bow lookout obstructs low sight lines',()=>{
  const g=solo();
  for(const [x,z] of [[-24,-12],[42,0],[10,-3.5],[-12,3.6],[-6,1],[-27,2]]){
    const surface=ship.surfaces(x,z).at(-1),impact={};
    const length=rayWorld(g,[x,surface+1.64,z],[0,-1,0],4,false,impact);
    assert.ok(Math.abs(length-1.64)<.005,[x,z,length].join(','));
    assert.equal(impact.block.kind,'floor');
  }
  assert.ok(!clearLine(g,[34,5.9,1],[44,5.9,1]));
  assert.ok(clearLine(g,[34,7.6,1],[44,7.6,1]));
  assert.ok(!clearLine(g,[3,.42,-3.5],[14,.42,-3.5]));
});

test('the pool and stage meet on a continuous walkable slope',()=>{
  const g=solo(),p=g.player;
  stand(p,{x:3,z:-3.5,y:ship.groundHeight(3,-3.5)},Math.PI/2);
  assert.ok(ship.inWater(p.x,p.z));
  advance(g,88,{forward:1});
  assert.ok(p.grounded&&p.x>10&&p.y===.8);
  advance(g,108,{forward:-1});
  assert.ok(p.grounded&&p.hp===100&&ship.inWater(p.x,p.z));
});

test('all open navigation nodes, garden entrances, platforms and every task or spawn are reachable',()=>{
  const game=createMatch('cruise'),nodes=game.nav.grid.flat();
  assert.equal(game.map,ship);
  assert.equal(game.mapId,'cruise');
  const visited=new Set([nodes[0].id]);
  for(const id of visited)for(const next of game.nav.nodes[id].links)visited.add(next);
  assert.equal(visited.size,nodes.length);
  const points=[
    ...ship.ATTACK_SPAWNS,...ship.GUARD_SPAWNS,
    ...ship.MEDKIT_POINTS,...ship.AMMO_POINTS,...gardenDoors,
    {x:-24,z:-10.7,y:ship.UPPER},{x:40,z:0,y:6.8},
  ];
  for(const v of ship.VARIANTS){
    const {actors}=createOpeningMatch(v.id);
    points.push(...v.sites,...(v.approaches??ship.APPROACHES),...actors.map(({x,y,z})=>({x,y,z})),
      ...actors.filter(a=>a.team==='hostile').map(a=>a.post));
    assert.ok(routeBetween(game,...v.sites).length,v.name);
  }
  for(const p of points){
    const label=JSON.stringify(p);
    assert.ok(ship.surfaces(p.x,p.z).some(y=>Math.abs(y-p.y)<.001),label);
    const path=routeBetween(game,game.player,p);
    assert.ok(path.length&&distance(path.at(-1),p)<1.2,label);
  }
});

test('every cruise supply is available from its marked position',()=>{
  const g=solo();
  for(const [packs,nearby] of [[g.medkits,nearbyMedkit],[g.ammoPacks,nearbyAmmoPack]]){
    for(const pack of packs){
      stand(g.player,pack);
      assert.equal(nearby(g),pack);
    }
  }
});

test('all six stairs support direct routes, walking up and down, and side rails',()=>{
  assert.equal(ship.ROUTES.length,6);
  for(const r of ship.ROUTES){
    const g=solo(),p=g.player,foot=ship.routePoint(r,false),top=ship.routePoint(r,true);
    const path=routeBetween(g,foot,top);
    assert.ok(path.length>1&&path.every(n=>n.x>=r.x1&&n.x<=r.x2),r.name);
    stand(p,foot,top.z<foot.z?0:Math.PI);
    advance(g,120,{forward:1});advance(g,18);
    assert.ok(p.grounded&&distance(p,top)<.6,r.name);
    advance(g,120,{forward:-1});advance(g,18);
    assert.ok(p.grounded&&distance(p,foot)<.6,r.name);
    for(const side of [-1,1]){
      stand(p,{x:foot.x,y:ship.UPPER/2,z:(r.bottom+r.top)/2});
      advance(g,45,{side,sprint:true});advance(g,36);
      assert.ok(side*(p.x-foot.x)>1&&p.x>r.x1+.4&&p.x<r.x2-.4,r.name);
      assert.ok(p.grounded&&p.y===ship.UPPER/2&&p.hp===100,r.name);
    }
  }
});

test('the winter garden has a walkable doorway and a short NPC path on every side',()=>{
  const g=solo(),p=g.player;
  assert.equal(gardenDoors.length,4);
  for(const [axis,edge,sign] of [['x',garden.x1,1],['x',garden.x2,-1],['z',garden.z1,1],['z',garden.z2,-1]]){
    const door=gardenDoors.find(d=>d[axis]===edge);
    assert.ok(door,axis+'='+edge);
    const outside={...door,[axis]:edge-sign},inside={...door,[axis]:edge+sign};
    const path=routeBetween(g,outside,inside);
    assert.ok(path.length>1&&path.length<=4,JSON.stringify(door));
    stand(p,outside,Math.atan2(inside.x-outside.x,outside.z-inside.z));
    advance(g,25,{forward:1});
    assert.ok(p.grounded&&distance(p,inside)<.2,JSON.stringify(door));
  }
});

test('garden glass admits sight but blocks a jump until shot, leaving a solid sill',()=>{
  const g=solo(),p=g.player;
  const pane=ship.WALLS.find(b=>b.kind==='glass'&&b.z===garden.z1&&b.x>garden.x1&&b.x<garden.x1+1.5);
  assert.ok(pane);
  const outside={x:pane.x,y:garden.y,z:pane.z-1.1};
  const from=[pane.x,1.4,outside.z],to=[pane.x,1.4,pane.z+1];
  assert.ok(clearLine(g,from,to));
  assert.ok(!clearLine(g,from,to,{throughGlass:false}));
  for(const shoot of [false,true]){
    stand(p,outside,Math.PI);
    if(shoot){
      p.pitch=-.27;
      tick(g,dt,{fire:true});
      assert.ok(g.events.some(e=>e.type==='glassBreak'&&e.pane===pane));
      assert.ok(clearLine(g,from,to,{throughGlass:false}));
    }
    advance(g,22,{forward:1});
    assert.ok(p.z<pane.z);
    tick(g,dt,{jump:true,forward:1});
    advance(g,42,{forward:1});
    assert.equal(p.z>pane.z,shoot);
  }
});

test('the fixed skylight follows both pitches from above and below and closes both gables',()=>{
  const g=solo(),{x,z,run,depth,eave,ridge}=ship.GARDEN_ROOF;
  function hit(from,direction,expected){
    const impact={};
    const length=rayWorld(g,from,direction,depth,true,impact);
    assert.equal(impact.block?.kind,'skylight',from.join(','));
    assert.ok(Math.abs(length-expected)<.2,[...from,length,expected].join(','));
  }
  for(const fraction of [-1,-.9,-.5,0,.5,.9,1]){
    const at=x+run*fraction,top=ridge-(ridge-eave)*Math.abs(fraction);
    hit([at,ridge+1,z],[0,-1,0],ridge+1-top);
    hit([at,1.64,z],[0,1,0],top-1.64);
  }
  for(const end of [garden.z1,garden.z2]){
    const side=Math.sign(end-z);
    for(const y of [eave,(ridge+eave)/2])hit([x,y,z],[0,0,side],Math.abs(end-z));
    assert.ok(clearLine(g,[x,ridge+.1,z],[x,ridge+.1,end+side]));
  }
});

test('three garden planters provide low cover while leaving standing sight lines open',()=>{
  const g=solo();
  const beds=ship.PROPS.filter(b=>b.kind==='planter'&&inGarden(b));
  assert.equal(beds.length,3);
  for(const b of beds){
    const across=y=>clearLine(g,[b.x-b.w/2-.1,y,b.z],[b.x+b.w/2+.1,y,b.z]);
    assert.ok(!across(.7)&&across(1.64),JSON.stringify(b));
  }
});

test('an attacker reroutes through another garden door while the direct exit is braced',()=>{
  const g=createLiveMatch('cruise'),p=g.player,ally=g.actors[2];
  const door=gardenDoors.find(d=>d.z===garden.z1);
  const goal={x:door.x+3.5,y:door.y,z:door.z-3.2};
  g.actors=[p,ally];
  ally.via=goal;
  stand(p,{...door,z:door.z-1.5},Math.PI);
  stand(ally,{...door,z:door.z+1.8});
  const direct=routeBetween(g,ally,goal);
  assert.ok(direct.some(n=>distance(n,door)<1));
  assert.ok(equip(g,'wedge'));
  assert.equal(g.wedges[0].id,door.id);
  assert.ok(routeBetween(g,ally,goal).length>direct.length);
  let exit;
  for(let i=0;i<8*60&&distance(ally,goal)>1.6;i++){
    tick(g,dt);
    if(!exit&&!inGarden(ally)){
      exit=gardenDoors.find(d=>distance(d,ally)<Math.max(d.w,d.d)/2);
      assert.ok(exit&&exit!==door);
    }
  }
  assert.ok(exit&&g.wedges.length===1&&distance(ally,goal)<=1.6);
});

test('the upper terrace has full rails and E no longer moves the player at either former gate',()=>{
  for(const x of [-24,-27]){
    const g=solo(),p=g.player;
    const start={x,y:ship.UPPER,z:-10.7};
    stand(p,start,Math.PI);
    advance(g,30,{interact:true,pickup:true});
    assert.ok(p.grounded&&distance(p,start)<.001);
    assert.ok(!clearLine(g,[x,ship.UPPER+1,-10.7],[x,ship.UPPER+1,-9.3]));
    const ammo=p.ammo[p.weapon].rounds;
    advance(g,30,{forward:1,fire:true});
    assert.ok(p.grounded&&p.y===ship.UPPER&&p.z>start.z&&p.z<-10);
    assert.ok(p.ammo[p.weapon].rounds<ammo);
  }
});

test('idle cruise sentries watch their assigned approaches before the first contact',()=>{
  for(const {id} of ship.VARIANTS){
    const g=createLiveMatch(id);
    const guards=g.actors.filter(actor=>actor.team==='hostile');
    for(const guard of guards)stand(guard,guard.post);
    advance(g,90);
    for(const a of guards){
      const watch=g.variant.watch[a.openingSlot];
      assert.deepEqual(a.watch,watch);
      const angle=Math.atan2(watch.x-a.x,a.z-watch.z);
      assert.ok(Math.cos(a.yaw-angle)>.98,a.name);
    }
  }
});

test('wading through the shallow lane slows movement by 15 percent',()=>{
  function travel(z){
    const g=solo();
    stand(g.player,{x:-11,z,y:ship.groundHeight(-11,z)},Math.PI/2);
    advance(g,60,{forward:1});
    return g.player.x+11;
  }
  const dry=travel(12),wet=travel(3.6);
  assert.ok(dry>5&&Math.abs(wet/dry-.85)<.001);
});

test('both cruise layouts require both defuses and preserve a live handoff on the main deck',()=>{
  for(const {id} of ship.VARIANTS){
    const g=createLiveMatch(id),[p,bot]=g.actors,[a,b]=g.sites;
    g.actors=[p,bot];
    assert.equal(g.variant.id,id);
    stand(bot,a);
    advance(g,180);
    assert.equal(a.defuser,bot.id);
    stand(p,a);
    advance(g,120,{interact:true});
    assert.equal(a.securedBy,p.id);
    assert.equal(g.winner,null);
    g.actors=[p];
    stand(p,{x:b.x,z:b.z,y:0});
    assert.ok(!canDefuse(g,p,b));
    stand(p,b);
    advance(g,299,{interact:true});
    assert.equal(g.winner,null);
    tick(g,dt,{interact:true});
    assert.equal(b.securedBy,p.id);
    assert.equal(g.winner,'unit');
  }
});

test('all four respawn choices on either side have safe, connected landings for a full team',()=>{
  for(const {id} of ship.VARIANTS)for(const round of [1,2])for(let i=0;i<4;i++){
    const g=createLiveMatch(id,round,i);
    for(const a of g.actors)Object.assign(a,{hp:0,respawnAt:0});
    tick(g,dt);
    const arrivals=g.events.filter(e=>e.type==='respawn');
    assert.equal(arrivals.length,10);
    assert.equal(arrivals.find(e=>e.actor===g.player).index,i);
    for(const {actor:a,index} of arrivals){
      const anchor=g.spawnOptions[a.team][index];
      assert.ok(distance(a,anchor)<3.5);
      // An NPC may already be one step up the sloped bow lookout.
      const surface=anchor.y===ship.UPPER?ship.upperHeight:ship.groundHeight;
      assert.ok(Math.abs(a.y-surface(a.x,a.z))<1e-6);
      assert.ok(g.actors.every(b=>a===b||distance(a,b)>1.1));
      for(const s of g.sites){
        assert.ok(distance(a,s)>=SPAWN_DISTANCE);
        assert.ok(routeBetween(g,a,s).length);
      }
    }
  }
});

test('attacking bots take separate approaches and clear both unattended layouts',()=>{
  for(const {id} of ship.VARIANTS)verifyUnopposedAttack(id,60);
});
