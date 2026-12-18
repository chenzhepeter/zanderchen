import test from 'node:test';
import assert from 'node:assert/strict';
import * as metro from '../metro.js';
import {
  SPAWN_DISTANCE, clearLine, distance, equip, nearestNode, rayWorld, routeBetween, tick,
} from '../match.js';
import { createLiveMatch, createOpeningMatch } from './match-fixture.mjs';

const {UPPER,ROUTES,VARIANTS,ATTACK_SPAWNS,GUARD_SPAWNS}=metro;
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
  for(const [i,v] of VARIANTS.entries()){
    const g=createOpeningMatch(v.id);
    assert.equal(g.mapId,'metro');
    assert.equal(g.variant,v);
    assert.deepEqual(g.sites.map(s=>s.y),[0,UPPER]);
    assert.deepEqual(g.actors.map(a=>[a.x,a.y,a.z]),game.actors.map(a=>[a.x,a.y,a.z]));
    for(const site of v.sites)for(const p of spawns)assert.ok(distance(p,site)>=SPAWN_DISTANCE,p.name);
    points.push(...v.sites,...(v.approaches??metro.APPROACHES),...g.actors,
      ...v.posts.map(([x,z],slot)=>({x,z,y:v.sites[slot%2].y})));
    const rotation=routeBetween(g,...v.sites);
    const stairs=ROUTES[i?5:3];
    assert.ok(rotation.some(n=>metro.stairsAt(n.x,n.z)===stairs),v.name);
    assert.ok(i?length(rotation)>48:length(rotation)<48,v.name);
  }
  for(const p of points){
    const where=[p.x,p.y,p.z].join(',');
    assert.ok(metro.surfaces(p.x,p.z).includes(p.y),where);
    assert.ok(distance(nearestNode(game,p),p)<1.2,where);
    assert.ok(!metro.SOLIDS.some(b=>Math.abs(b.x-p.x)<b.w/2+.37&&Math.abs(b.z-p.z)<b.d/2+.37
      &&p.y+1.7>b.y&&p.y<b.y+b.h),where);
  }
});

test('each target has independent same-floor approaches even when both central escalators are blocked',()=>{
  const game=createOpeningMatch('metro');
  // Slice the map through the second car and the concourse west of the
  // escalators. Allow exactly one passage through that slice per search.
  for(const v of VARIANTS)for(const site of v.sites){
    const platform=site.call==='A';
    const start=ATTACK_SPAWNS[platform?0:2];
    const lanes=platform?[z=>z<12,z=>z>13&&z<18,z=>z>20]:[z=>z<20,z=>z>34];
    for(const lane of lanes){
      const visited=reachable(game,start,n=>n.y===start.y&&(Math.abs(n.x-42)>1.5||lane(n.z)));
      assert.ok(visited.has(nearestNode(game,site).id),site.name);
    }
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

test('all six stairwells have a direct NPC route and support player movement in both directions',()=>{
  const game=solo(),p=game.player;
  assert.equal(ROUTES.length,6);
  for(const r of ROUTES){
    const bottom=metro.routePoint(r,false),top=metro.routePoint(r,true);
    const path=routeBetween(game,bottom,top);
    assert.ok(path.length>1&&path.every(n=>n.x>=r.x1&&n.x<=r.x2),r.name);
    stand(p,bottom,bottom.z>top.z?0:Math.PI);
    const frames=Math.round(Math.abs(bottom.z-top.z)/5.75/dt);
    move(game,frames,{forward:1});move(game,10);
    assert.ok(p.grounded&&distance(p,top)<.4,r.name);
    move(game,frames,{forward:-1});move(game,10);
    assert.ok(p.grounded&&distance(p,bottom)<.4,r.name);
  }
});

test('the stopped train has six cross-passages and actual waist-high cover under the windows',()=>{
  const game=solo(),p=game.player;
  for(const x of [20,37,54]){
    for(const door of [x+3.5,x+12.5]){
      const from={x:door,y:0,z:12},to={x:door,y:0,z:19};
      const path=routeBetween(game,from,to);
      assert.ok(path.length>1&&length(path)<8);
      stand(p,from,Math.PI);
      move(game,75,{forward:1});move(game,10);
      assert.ok(distance(p,to)<.3);
    }
    const sight=(y,u=x+6)=>clearLine(game,[u,y,12.5],[u,y,18.5]);
    assert.ok(sight(1.6)&&!sight(.9)&&!sight(2.3)&&!sight(1.6,x+5.2));
  }
});

test('the express line allows two sight lines but players must cross via the concourse',()=>{
  const game=solo(),p=game.player;
  const sight=(x,y)=>clearLine(game,[x,y,33],[x,y,40]);
  assert.ok(!sight(52,1.6));
  for(const x of [38,67]){
    assert.ok(sight(x,1.6)&&!sight(x,.85)&&!sight(x,3));
    assert.deepEqual(metro.surfaces(x,36.5),[UPPER]);
    assert.equal(rayWorld(game,[x,2,36.5],[0,-1,0],4),2);
    const route=routeBetween(game,{x,y:0,z:33},{x,y:0,z:42});
    assert.ok(route.some(n=>n.y===UPPER)&&route.every(n=>!metro.outside(n.x,n.y,n.z)));
    stand(p,{x,y:0,z:31},Math.PI);
    move(game,12,{sprint:true,forward:1});
    move(game,48,{sprint:true,forward:1,jump:true});move(game,30);
    assert.ok(p.grounded&&p.z>33&&p.z<34&&p.y===0);
  }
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

test('unopposed attackers can reach and defuse both targets of either layout',()=>{
  for(const v of VARIANTS){
    const game=createOpeningMatch(v.id,2);
    game.player.hp=0;
    game.actors=game.actors.filter(a=>a===game.player||a.team==='unit');
    for(let i=0;i<60/dt&&game.status==='playing';i++)tick(game,dt);
    assert.equal(game.winner,'unit',v.name);
    assert.ok(game.sites.every(site=>site.securedBy>0));
  }
});
