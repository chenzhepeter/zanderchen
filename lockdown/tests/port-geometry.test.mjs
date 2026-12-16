import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AMMO_POINTS, APPROACHES, ATTACK_ENTRY, ATTACK_SPAWNS, BOUNDS, DOORWAYS,
  GUARD_SPAWNS, MEDKIT_POINTS, ROUTES, SLABS, SLAB_SOLIDS, SOLIDS, UPPER,
  VARIANTS, block, holes, routePoint, surfaces,
} from '../port.js';
import { createMatch, distance, routeBetween } from '../match.js';

const intersects=(a,b)=>Math.abs(a.x-b.x)<(a.w+b.w)/2-.001
  &&Math.abs(a.z-b.z)<(a.d+b.d)/2-.001
  &&a.y<b.y+b.h-.001&&b.y<a.y+a.h-.001;
const area=r=>(r.x2-r.x1)*(r.z2-r.z1);
const body=p=>block(p.x,p.z,.76,.76,1.7,p.y);

test('open deck and shadow cutouts cover the quay without overlapping',()=>{
  const deck=SLABS.reduce((sum,r)=>sum+area(r),0);
  assert.ok(deck/area(BOUNDS)>.25&&deck/area(BOUNDS)<.35);
  assert.ok(Math.abs(deck+holes.reduce((sum,r)=>sum+area(r),0)-area(BOUNDS))<.01);
  for(const [i,s] of SLAB_SOLIDS.entries()){
    assert.ok(!SLAB_SOLIDS.slice(i+1).some(b=>intersects(s,b)));
    assert.ok(!SOLIDS.some(b=>intersects(s,b)),JSON.stringify(s));
  }
  // The east-west red passage runs under the north-south bridge.
  assert.deepEqual(surfaces(-8,0),[0,UPPER]);
  for(let x=-19;x<=3;x+=.5)assert.ok(!SOLIDS.some(b=>intersects(block(x,0,.4,2.4,2.5),b)));
  for(let z=-10;z<=10;z+=.5)assert.ok(!SOLIDS.some(b=>intersects(body({x:-8,y:UPPER,z}),b)));
});

test('each visible objective ring stays on its deck and clear of walls and rails',()=>{
  for(const variant of VARIANTS)for(const site of variant.sites){
    for(let i=0;i<72;i++){
      const a=i*Math.PI/36,r=site.ringRadius??1.70;
      const x=site.x+Math.cos(a)*r,z=site.z+Math.sin(a)*r;
      assert.ok(surfaces(x,z).includes(site.y),site.name);
      assert.ok(!SOLIDS.some(b=>intersects(block(x,z,.01,.01,.02,site.y),b)),site.name);
    }
  }
});

test('all six stairs and seven door openings have clearance and direct navigation links',()=>{
  const game=createMatch('port');
  assert.equal(ROUTES.length,6);
  for(const r of ROUTES){
    const from=routePoint(r,false),to=routePoint(r,true);
    assert.ok(r.x2-r.x1>=2.4);
    for(let i=0;i<=16;i++){
      const z=r.z2-(r.z2-r.z1)*i/16,y=UPPER*i/16;
      assert.ok(surfaces(from.x,z).some(s=>Math.abs(s-y)<.001));
      assert.ok(!SOLIDS.some(b=>intersects(block(from.x,z,2.4,.5,1.8,y),b)),r.name);
    }
    const path=routeBetween(game,from,to);
    assert.ok(path.length>1&&path.every(p=>p.x>=r.x1&&p.x<=r.x2),r.name);
  }
  assert.equal(DOORWAYS.length,7);
  assert.equal(new Set(DOORWAYS.map(d=>d.id)).size,DOORWAYS.length);
  for(const door of DOORWAYS){
    assert.ok(!SOLIDS.some(b=>intersects(door,b)),JSON.stringify(door));
    const side=sign=>({x:door.x+(door.w<door.d?sign:0),y:door.y,z:door.z+(door.w>door.d?sign:0)});
    const path=routeBetween(game,side(-1),side(1));
    assert.ok(path.length>1&&path.length<=4,JSON.stringify(door));
  }
});

test('all accessible port nodes belong to one component, including supplies and start positions',()=>{
  const game=createMatch('port'),nodes=game.nav.grid.flat(),visited=new Set([nodes[0].id]);
  for(const id of visited)for(const next of game.nav.nodes[id].links)visited.add(next);
  assert.equal(visited.size,nodes.length);
  const positions=[...ATTACK_ENTRY,...APPROACHES,...ATTACK_SPAWNS,...GUARD_SPAWNS,...AMMO_POINTS,...MEDKIT_POINTS];
  for(const v of VARIANTS){
    positions.push(...v.sites,...v.defenders.map(([x,z],i)=>({x,z,y:v.sites[i%2].y})));
    const path=routeBetween(game,...v.sites);
    const length=path.reduce((sum,p,i)=>i?sum+distance(p,path[i-1]):0,0);
    assert.ok(length>=45&&length<=60,v.name+' '+length);
  }
  for(const p of positions){
    assert.ok(surfaces(p.x,p.z).includes(p.y),JSON.stringify(p));
    assert.ok(!SOLIDS.some(b=>intersects(body(p),b)),JSON.stringify(p));
    const path=routeBetween(game,game.player,p);
    assert.ok(path.length>0&&distance(path.at(-1),p)<1.2,JSON.stringify(p));
  }
});
