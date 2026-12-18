import test from 'node:test';
import assert from 'node:assert/strict';
import * as metro from '../metro.js';
import {
  SPAWN_DISTANCE, canDefuse, clearLine, distance, equip, nearestNode, rayWorld, routeBetween, selectSpawn, tick,
} from '../match.js';
import { createLiveMatch, createOpeningMatch } from './match-fixture.mjs';

const {UPPER,ROUTES,CARS,VARIANTS,ATTACK_SPAWNS,GUARD_SPAWNS}=metro;
const length=path=>path.reduce((sum,p,i)=>i?sum+distance(p,path[i-1]):0,0);
const dt=1/60;
function solo(){
  const game=createLiveMatch('metro');
  game.actors=[game.player];
  return game;
}
function stand(player,{x,y,z},yaw=0){
  Object.assign(player,{x,y,z,yaw,vx:0,vz:0,vy:0,fallFrom:y,grounded:true});
}
function move(game,frames,input={}){
  for(let i=0;i<frames;i++)tick(game,dt,input);
}
function walkBothWays(game,from,to,label){
  const p=game.player;
  stand(p,from,from.z>to.z?0:Math.PI);
  const frames=Math.round(Math.abs(from.z-to.z)/5.75/dt);
  for(const [forward,goal] of [[1,to],[-1,from]]){
    move(game,frames,{forward});move(game,10);
    assert.ok(p.grounded&&distance(p,goal)<.4,label+' → '+goal.z);
  }
}
function reachable(game,start,allow=()=>true){
  const ids=new Set([nearestNode(game,start).id]);
  for(const id of ids)for(const next of game.nav.nodes[id].links){
    if(!ids.has(next)&&allow(game.nav.nodes[next]))ids.add(next);
  }
  return ids;
}

test('both station layouts connect every spawn, assignment, pickup and navigation node',()=>{
  const game=createOpeningMatch('metro');
  assert.equal(game.map,metro);
  const nodes=game.nav.grid.flat();
  assert.equal(reachable(game,game.player).size,nodes.length);
  const spawns=[...ATTACK_SPAWNS,...GUARD_SPAWNS];
  const points=[...spawns,...metro.MEDKIT_POINTS,...metro.AMMO_POINTS,...metro.DOORWAYS];
  for(const v of VARIANTS){
    const g=createOpeningMatch(v.id);
    assert.equal(g.mapId,'metro');
    assert.equal(g.variant,v);
    assert.deepEqual(g.sites.map(s=>s.y),[0,UPPER]);
    assert.deepEqual(g.actors.map(a=>[a.x,a.y,a.z]),game.actors.map(a=>[a.x,a.y,a.z]));
    for(const site of v.sites)for(const p of spawns)assert.ok(distance(p,site)>=SPAWN_DISTANCE,p.name);
    points.push(...v.sites,...(v.approaches??metro.APPROACHES),...v.watch,...g.actors,
      ...v.posts.map(([x,z],slot)=>({x,z,y:v.sites[slot%2].y})));
  }
  for(const p of points){
    const where=[p.x,p.y,p.z].join(',');
    assert.ok(metro.surfaces(p.x,p.z).includes(p.y),where);
    assert.ok(distance(nearestNode(game,p),p)<1.2,where);
    assert.ok(!metro.SOLIDS.some(b=>Math.abs(b.x-p.x)<b.w/2+.37&&Math.abs(b.z-p.z)<b.d/2+.37
      &&p.y+1.7>b.y&&p.y<b.y+b.h),where);
  }
});

test('each tunnel reaches both sites with the central escalators cut off',()=>{
  const game=createOpeningMatch('metro');
  // Cross the last section of the western tunnel via just one of the three lanes.
  for(const [low,high] of [[11,22],[23,34],[45,52]]){
    const visited=reachable(game,ATTACK_SPAWNS[0],n=>{
      if(n.x>=35&&n.x<metro.STATION_X)return n.z>low&&n.z<high;
      return !['north','south'].includes(metro.stairsAt(n.x,n.z)?.id);
    });
    for(const v of VARIANTS)for(const site of v.sites)
      assert.ok(visited.has(nearestNode(game,site).id),low+' → '+site.name);
  }
});

test('the layouts have different shortest transfers and each can use any one of seven crossings',()=>{
  const game=solo(),[car,split]=VARIANTS.map(v=>routeBetween(game,...v.sites));
  assert.ok(length(car)>0&&length(split)>length(car)+10);
  const transfer=path=>path.find(n=>n.y>0&&n.y<UPPER);
  assert.ok(transfer(car).z<22&&transfer(split).z>33);
  for(const r of ROUTES){
    const seen=reachable(game,ATTACK_SPAWNS[0],n=>n.y===0||n.y===UPPER||metro.stairsAt(n.x,n.z)===r);
    for(const v of VARIANTS)for(const site of v.sites)
      assert.ok(seen.has(nearestNode(game,site).id),r.name+' → '+site.name);
  }
});

test('no station spawn anchor has an open shot at a target or an opposing spawn anchor',()=>{
  const game=solo();
  const eye=p=>[p.x,p.y+1.64,p.z];
  const occluded=(a,b)=>assert.ok(!clearLine(game,eye(a),eye(b)),a.name+' → '+b.name);
  for(const p of ATTACK_SPAWNS)for(const q of GUARD_SPAWNS)occluded(p,q);
  for(const v of VARIANTS)for(const s of v.sites){
    for(const p of [...ATTACK_SPAWNS,...GUARD_SPAWNS])occluded(p,s);
  }
});

test('attackers start in the two tunnels and can respawn at all four western entrances',()=>{
  assert.deepEqual(ATTACK_SPAWNS.map(p=>[p.name,p.x,p.z]),[
    ['北线隧道',5,17],['断拱检修台',17,14],['南线隧道',5,29.5],['西应急道',18,48.5],
  ]);
  for(const v of VARIANTS)for(const round of [1,2]){
    const g=createLiveMatch(v.id,round),p=g.player;
    const attacking=p.team==='unit';
    const squad=g.actors.filter(a=>a.team==='unit');
    const counts=ATTACK_SPAWNS.map((_,i)=>squad.filter(a=>a.startIndex===i).length);
    assert.deepEqual([counts[0],counts[2]].sort(),[2,3]);
    assert.equal(counts[1]+counts[3],0);
    for(const a of squad)assert.ok(a.y===0&&distance(a,ATTACK_SPAWNS[a.startIndex])<2.4);
    const options=g.spawnOptions[p.team];
    assert.deepEqual(options.map(s=>s.y),attacking?[0,0,0,0]:[0,0,UPPER,UPPER]);
    assert.equal(createLiveMatch(v.id,round,4).player.spawnChoice,0);
    g.actors=[p];
    for(const [index,anchor] of options.entries()){
      assert.equal(createLiveMatch(v.id,round,index).player.spawnChoice,index);
      p.hp=0;p.respawnAt=g.time+dt;
      assert.ok(selectSpawn(g,index));
      assert.equal(selectSpawn(g,4),false);
      assert.equal(p.spawnChoice,index);
      tick(g,dt);
      assert.ok(p.hp>0&&distance(p,anchor)<2,anchor.name);
      assert.equal(p.y,anchor.y);
      assert.equal(p.x<metro.STATION_X,attacking);
    }
  }
});

test('all seven stairways and ramps have a direct NPC route and support walking in both directions',()=>{
  const game=solo();
  assert.equal(ROUTES.length,7);
  for(const r of ROUTES){
    const bottom=metro.routePoint(r,false),top=metro.routePoint(r,true);
    const path=routeBetween(game,bottom,top);
    assert.ok(path.length>1&&path.every(n=>n.x>=r.x1&&n.x<=r.x2),r.name);
    walkBothWays(game,bottom,top,r.name);
  }
});

test('all six opposed pairs of carriage doors admit players and bots, while the middle bay has solid walls',()=>{
  const game=solo();
  assert.equal(CARS.length,3);
  for(const [i,x] of CARS.entries()){
    for(const door of [x+3.5,x+12.5]){
      const from={x:door,y:0,z:15},to={x:door,y:0,z:22};
      const path=routeBetween(game,from,to);
      assert.ok(path.length>1&&length(path)<8,door);
      walkBothWays(game,from,to,'door '+door);
    }
    const sight=(y,u=x+6)=>clearLine(game,[u,y,15],[u,y,22]);
    assert.equal(sight(1.6),i!==1);
    assert.ok(!sight(.9)&&!sight(2.3)&&!sight(1.6,x+5.2));
  }
  // A shortest path may deliberately leave the train. A route down the
  // aisle must still exist if every door is being watched from outside.
  const inside=reachable(game,{x:CARS[0]+2,y:0,z:18.5},
    n=>n.x>CARS[0]&&n.x<CARS[2]+17&&n.z>16&&n.z<21&&n.y===0);
  assert.ok(inside.has(nearestNode(game,{x:CARS[2]+15,y:0,z:18.5}).id));
});

test('the first A site requires entering the middle car, and can be defused from inside',()=>{
  const game=solo(),p=game.player,[site]=game.sites;
  assert.ok(site.x>CARS[1]&&site.x<CARS[2]&&site.z>16&&site.z<21);
  for(const z of [15.5,21.5]){
    stand(p,{...site,z});
    assert.ok(!canDefuse(game,p,site));
    move(game,10,{interact:true});
    assert.equal(site.hold,0);
  }
  stand(p,site);
  assert.ok(canDefuse(game,p,site));
  move(game,Math.ceil(metro.DEFUSE_TIME/dt),{interact:true});
  assert.equal(site.securedBy,p.id);
});

test('the empty track and both emergency links are walkable without switching floors',()=>{
  const game=solo();
  for(const [x,start,end] of [[13,30,49],[28,30,49],[66.5,22,36]]){
    const from={x,y:0,z:start},to={x,y:0,z:end};
    const path=routeBetween(game,from,to);
    assert.ok(path.length&&path.every(n=>n.y===0)&&length(path)<end-start+3);
    walkBothWays(game,from,to,'track '+x);
  }
});

test('B1 starts at the platforms, with two open sight wells and three connected bridges',()=>{
  const game=solo();
  assert.equal(metro.CUTOUTS.length,2);
  const overhead=(x,z)=>rayWorld(game,[x,UPPER+1,z],[0,-1,0],UPPER+2);
  for(const [x,z] of [[29,17],[61,24],[88,25]]){
    assert.deepEqual(metro.surfaces(x,z),[0]);
    assert.ok(!metro.upperAt(x,z));
    assert.ok(overhead(x,z)>UPPER);
  }
  const [west,east]=metro.CUTOUTS;
  for(const [lo,hi] of [[metro.STATION_X,west.x1],[west.x2,east.x1],[east.x2,metro.BOUNDS.x2]]){
    const seen=reachable(game,{x:58,y:UPPER,z:9},n=>n.y===UPPER&&
      (n.z<21||n.z>27||n.x>lo&&n.x<hi));
    assert.ok(seen.has(nearestNode(game,{x:64,y:UPPER,z:41}).id),lo+' → '+hi);
  }
  assert.equal(overhead(71.5,18.5),1);
  // A standing shooter needs to approach the parapet to see into B2.
  const below=[59.25,1.44,31];
  assert.ok(!clearLine(game,[59.25,UPPER+1.64,15],below));
  assert.ok(clearLine(game,[59.25,UPPER+1.64,17.5],below));
});

test('both teams can brace every service opening without cutting off either target',()=>{
  const game=createLiveMatch('metro');
  // Let one team seal the three platform doors and the other seal the four
  // concourse doors, respecting the shared four-wedge limit per side.
  const crews=['unit','hostile'].map(team=>game.actors.filter(a=>a.team===team));
  for(const door of metro.DOORWAYS){
    const p=crews[door.y?1:0].pop();
    game.player=p;p.kit.wedge=1;
    const side=sign=>({x:door.x+(door.w<door.d?sign:0),y:door.y,z:door.z+(door.w>door.d?sign:0)});
    stand(p,side(-1));
    const other=side(1);
    const before=routeBetween(game,p,other);
    assert.ok(before.length>1&&before.length<=4);
    assert.ok(equip(game,'wedge'));
    assert.equal(game.wedges.at(-1).id,door.id);
    const after=routeBetween(game,p,other);
    assert.ok(after.length>before.length);
  }
  for(const v of VARIANTS)for(const s of v.sites)for(const p of [...ATTACK_SPAWNS,...GUARD_SPAWNS])
    assert.ok(routeBetween(game,p,s).length,p.name+' → '+s.name);
});
