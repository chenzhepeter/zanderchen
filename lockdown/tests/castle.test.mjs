import test from 'node:test';
import assert from 'node:assert/strict';
import * as keep from '../castle.js';
import { MAX_SUPPLIES, SPAWN_DISTANCE, canDefuse, clearLine, distance, equip, footprint, nearestNode, rayWorld, routeBetween, selectSpawn, tick } from '../match.js';
import { createLiveMatch, createOpeningMatch } from './match-fixture.mjs';
import { listenerZone } from '../soundscape.js';
import { stepSurface } from '../audio.js';

const {UPPER, ROUTES, VARIANTS, PORTALS}=keep;
const eye=p=>[p.x,p.y+1.64,p.z];
const dt=1/60;
function walk(g,frames,input){
  for(let i=0;i<frames;i++)tick(g,dt,input);
}
function stand(p,{x,y,z},yaw=0){
  Object.assign(p,{x,y,z,yaw,vx:0,vz:0,vy:0,fallFrom:y,grounded:true});
}
function reachable(g,allow=()=>true){
  const ids=new Set([nearestNode(g,keep.ATTACK_SPAWNS[0]).id]);
  for(const id of ids)for(const next of g.nav.nodes[id].links){
    if(!ids.has(next)&&allow(g.nav.nodes[next]))ids.add(next);
  }
  return ids;
}

for(const v of VARIANTS){
  test(v.name+' · spawns, posts, supplies and both sites are accessible and protected at spawn',()=>{
    const g=createOpeningMatch(v.id);
    assert.equal(g.map,keep);
    assert.deepEqual(g.sites.map(s=>s.y),[0,UPPER]);
    for(const s of g.sites)assert.ok(s.name.startsWith(keep.areaAt(s,s.y?1:0)));
    assert.equal(reachable(g).size,g.nav.grid.flat().length);
    const spawns=Object.values(g.spawnOptions).flat();
    for(const p of spawns)for(const s of g.sites){
      assert.ok(distance(p,s)>=SPAWN_DISTANCE,p.name);
      assert.ok(!clearLine(g,eye(p),eye(s)),p.name+' → '+s.name);
    }
    const posts=v.posts.map(([x,z],i)=>({x,z,y:v.sites[i%2].y}));
    posts.forEach((p,i)=>assert.ok(clearLine(g,eye(p),eye(v.watch[i])),v.name+' post '+i));
    assert.ok(g.medkits.length+g.ammoPacks.length<=MAX_SUPPLIES);
    for(const p of [...g.sites,...spawns,...posts,...g.actors,...g.medkits,...g.ammoPacks,
      ...keep.DOORWAYS,...(v.approaches??keep.APPROACHES)]){
      const where=[p.x,p.y,p.z].join(',');
      assert.ok(keep.surfaces(p.x,p.z).includes(p.y),where);
      assert.ok(distance(nearestNode(g,p),p)<1.2,where);
      assert.ok(!g.solids.some(b=>footprint(b,p.x,p.z,.37)
        &&p.y+1.7>b.y&&p.y<b.y+b.h),where);
    }
  });

  test(v.name+' · both teams can respawn at all four anchors, attackers face an open arch',()=>{
    for(const round of [1,2]){
      const g=createLiveMatch(v.id,round),p=g.player;
      for(const team of ['unit','hostile']){
        const size=g.spawnOptions[team].map((_,i)=>g.actors.filter(a=>a.team===team&&a.startIndex===i).length);
        assert.deepEqual([size[0],size[2]].sort(),[2,3]);
      }
      g.actors=[p];
      for(const [index,anchor] of g.spawnOptions[p.team].entries()){
        p.hp=0;p.respawnAt=g.time+dt;
        assert.ok(selectSpawn(g,index));
        tick(g,dt);
        assert.ok(p.hp>0&&distance(p,anchor)<1,anchor.name);
        if(p.team==='unit'){
          walk(g,148,{forward:1});
          assert.ok(p.x>15.5,anchor.name);
        }
      }
    }
  });

  test(v.name+' · player can defuse both devices at their actual heights',()=>{
    const g=createLiveMatch(v.id),p=g.player;
    g.actors=[p];
    for(const s of g.sites){
      stand(p,s);
      assert.ok(canDefuse(g,p,s));
      walk(g,Math.ceil(keep.DEFUSE_TIME/dt)+1,{interact:true});
      assert.equal(s.securedBy,p.id);
    }
    assert.equal(g.winner,'unit');
  });

  test(v.name+' · an unopposed squad splits across all arches and multiple stairs',()=>{
    for(const seed of [913,80165]){
      const g=createOpeningMatch(v.id,2,0,seed);
      const attackers=g.actors.filter(a=>a.team==='unit');
      Object.assign(g.player,{hp:0,respawnAt:Infinity});
      g.actors=[g.player,...attackers];
      tick(g,g.prepTime);
      const gates=new Set(),stairs=new Set();
      for(let i=0;i<30*45&&g.status==='playing';i++){
        tick(g,1/30);
        for(const a of attackers){
          if(Math.abs(a.x-15)<.5)gates.add(a.z<20?'north':a.z>39?'south':'centre');
          if(a.y>1&&a.y<3)stairs.add(keep.stairsAt(a.x,a.z).id);
        }
      }
      assert.equal(gates.size,3);
      // The shared landing and one of its two branches are a single approach.
      assert.ok(stairs.has('grand')&&['garden','north','rear'].some(id=>stairs.has(id)));
      assert.equal(g.winner,'unit');
    }
  });
}

test('even eight simultaneous barricades leave a route through each gate to every site',()=>{
  const g=createLiveMatch('castle');
  const crews=['unit','hostile'].map(team=>g.actors.filter(a=>a.team===team));
  for(const [i,door] of keep.DOORWAYS.entries()){
    const p=g.player=crews[i%2].pop();
    p.kit.wedge=1;
    stand(p,{x:door.x-(door.w<door.d?1:0),y:door.y,z:door.z-(door.w>door.d?1:0)});
    assert.ok(equip(g,'wedge'),door.id);
    assert.equal(g.wedges.at(-1).id,door.id);
  }
  assert.equal(g.wedges.length,8);
  assert.equal(reachable(g).size,g.nav.grid.flat().length);
  for(const z of [13,29,45.5]){
    const ids=reachable(g,n=>Math.abs(n.x-15)>1.2||Math.abs(n.z-z)<2);
    for(const v of VARIANTS)for(const site of v.sites)assert.ok(ids.has(nearestNode(g,site).id),site.name);
  }
});

test('all arches and the three balcony doors are open to movement and gunfire',()=>{
  const g=createLiveMatch('castle'),p=g.player;
  g.actors=[p];
  assert.equal(PORTALS.filter(d=>d.y===UPPER).length,3);
  for(const d of PORTALS){
    const side=s=>({x:d.x+s*d.s,y:d.y,z:d.z+s*d.c});
    const from=side(1),to=side(-1),label=[d.x,d.y,d.z].join(',');
    assert.ok(clearLine(g,eye(from),eye(to)),label);
    stand(p,from,-d.yaw);
    walk(g,22,{forward:1});
    walk(g,10);
    assert.ok(p.grounded&&distance(p,to)<.35,label);
  }
});

test('all six flights support two-way movement and block shots at tread height',()=>{
  const g=createLiveMatch('castle'),p=g.player;
  g.actors=[p];
  assert.equal(ROUTES.length,6);
  for(const r of ROUTES){
    const from=keep.routePoint(r,false),to=keep.routePoint(r,true);
    const path=routeBetween(g,from,to);
    assert.ok(path.some(n=>keep.stairsAt(n.x,n.z)===r),r.name);
    // Steer along the stair's centreline. Only set position at the start,
    // so a broken joint or a fall can't be hidden by teleporting up a step.
    stand(p,from);
    const points=[from,...r.points,to];
    for(const run of [points,points.slice().reverse()]){
      for(const target of run){
        for(let i=0;i<32&&distance(p,target)>.23;i++){
          p.yaw=Math.atan2(target.x-p.x,p.z-target.z);
          tick(g,dt,{forward:1});
        }
        assert.ok(p.grounded&&distance(p,target)<=.23,r.name+' → '+[target.x,target.y,target.z]);
      }
      walk(g,10);
      assert.ok(p.grounded&&distance(p,run.at(-1))<.4,r.name);
    }
    for(let i=1;i<r.points.length;i++){
      const a=r.points[i-1],b=r.points[i],x=(a.x+b.x)/2,z=(a.z+b.z)/2;
      assert.ok(Math.abs(keep.rampY(r,x,z)-(a.y+b.y)/2)<.005,r.name);
      const hit={};
      const drop=rayWorld(g,[x,b.y+.2,z],[0,-1,0],.4,false,hit);
      assert.equal(hit.block?.kind,'step',r.name);
      assert.ok(Math.abs(drop-.2)<.001,r.name);
    }
  }
});

test('side stairs, the front entrance and both galleries allow off-centre sprints without steering',()=>{
  // Start beyond the bottom step and finish beyond the top landing. A test
  // that aims at each successive tread misses rails intruding into a run.
  const lanes=[
    ['north gate to library',[40,10.75,0],[59,11.55,UPPER]],
    ['garden through French door',[35,25,0],[53,25,UPPER]],
    ['water court to upper gallery',[74.56,50.95,0],[74.56,39.8,UPPER]],
    ['front arch to landing',[48.5,30,0],[67,30,keep.LANDING.h]],
    ['west gallery',[53.6,17,UPPER],[53.6,42,UPPER]],
    ['east gallery',[76.1,21,UPPER],[76.1,41,UPPER]],
  ];
  for(const [name,a,b] of lanes)for(const [start,end] of [[a,b],[b,a]]){
    const dx=end[0]-start[0],dz=end[1]-start[1],yaw=Math.atan2(dx,-dz);
    const length=Math.hypot(dx,dz);
    for(const offset of [-1,-.5,0,.5,1]){
      const g=createLiveMatch('castle'),p=g.player;
      g.actors=[p];
      const lane=([x,z,y])=>({x:x+offset*dz/length,z:z-offset*dx/length,y});
      const label=name+' offset '+offset;
      stand(p,lane(start),yaw);
      const target=lane(end);
      for(let frame=0;frame<240&&distance(p,target)>.15;frame++){
        tick(g,dt,{forward:1,sprint:true});
        assert.ok(p.grounded,label);
        if(frame>17)assert.ok(p.stride>7,label+' slowed near '+[p.x,p.z]);
      }
      assert.ok(distance(p,target)<=.15,label);
    }
  }
});

test('bronze fountains block shots through the column and bowls but not the water jets',()=>{
  const g=createLiveMatch('castle');
  for(const {x,z,h} of keep.FOUNTAINS){
    const open=(offset,y)=>clearLine(g,[x-3,y,z+offset],[x+3,y,z+offset]);
    assert.ok(!open(0,1.64));
    assert.ok(!open(.62,h-keep.WATER_INSET+1.15));
    assert.ok(open(1.1,1.64));
  }
});

test('forest, spraying water and indoor spaces use different acoustics and surfaces',()=>{
  const zone=(x,z)=>listenerZone({x,y:0,z,yaw:0},2,'castle');
  const forest=zone(4,10),pool=zone(34,33),hall=zone(63,25);
  assert.ok(forest.birds>pool.birds&&pool.city>hall.city&&hall.room>forest.room);
  for(const [x,z,y,material] of [[5,17,0,'grass'],[18,30,0,'stone'],[62,30,.74,'stairs'],[42.4,25,2.1,'stairs'],[68,14,UPPER,'teak']]){
    assert.equal(stepSurface({x,y,z},'castle'),material);
  }
});

test('the gallery has a true double-height opening and solid edges, including the garden balcony',()=>{
  const g=createLiveMatch('castle');
  const through=(x,z)=>clearLine(g,[x,6.1,z],[x,2.1,z]);
  assert.ok(through(62,27),'over the main stairs');
  assert.ok(through(59,34),'beside the main stairs');
  assert.ok(!through(53,30),'west gallery');
  assert.ok(!through(49,30),'balcony');
  assert.ok(!through(42,20),'covered rose walk');
  assert.ok(!through(70,11),'library');
  assert.equal(stepSurface({x:49,y:UPPER,z:30},'castle'),'stone');
  for(const v of VARIANTS){
    const site=v.sites[0],origin=(v.guardSpawns??keep.GUARD_SPAWNS)[0];
    const route=routeBetween(g,origin,site);
    assert.ok(route.length>0);
    if(v.id==='castle')assert.ok(route.length<22,'ground-floor return to the garden');
  }
});

test('indexed movement, visibility and shot distance match full collision scans including a door brace',()=>{
  const g=createLiveMatch('castle'),d=keep.DOORWAYS[0];
  stand(g.player,{x:d.x-1,y:d.y,z:d.z});
  assert.ok(equip(g,'wedge'));
  const full={...g,spatial:null},hit={};
  rayWorld(g,[d.x-1,1,d.z],[1,0,0],2,false,hit);
  assert.equal(hit.block?.kind,'brace');
  let seed=827;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const point=()=>[random()*96,random()*8,random()*60];
  for(let i=0;i<320;i++){
    const start=point(),end=point(),delta=end.map((n,i)=>n-start[i]);
    const len=Math.hypot(...delta),dir=delta.map(n=>n/len);
    assert.equal(rayWorld(g,start,dir,len),rayWorld(full,start,dir,len));
    assert.equal(clearLine(g,start,end),clearLine(full,start,end));
    const [x,,z]=start,nearby=g.spatial.nearby(x,z,.38);
    for(const b of keep.SOLIDS)if(footprint(b,x,z,.38))assert.ok(nearby.includes(b));
  }
});
