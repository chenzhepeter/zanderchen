import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, distance, OPENING_SPAWNS, routeBetween, SPAWN_DISTANCE, tick } from '../match.js';
import * as tower from '../tower.js';
import * as port from '../port.js';
import * as cruise from '../cruise.js';

const sides=['unit','hostile'];
const squad=(game,team)=>game.actors.filter(a=>a.team===team).sort((a,b)=>a.slot-b.slot);
const positions=game=>sides.flatMap(team=>squad(game,team).map(a=>
  [a.startIndex,a.openingSlot,a.x,a.y,a.z]));

function routeLength(game,point,site){
  const path=routeBetween(game,point,site);
  assert.ok(path.length,point.name+' → '+site.name);
  const line=[point,...path,site];
  return line.slice(1).reduce((sum,p,i)=>sum+distance(line[i],p),0);
}

// Use the actual hull and elevated platforms, not a rectangle over the water.
function nearEdge(map,{x,y,z}){
  const {x1,x2,z1,z2}=map.BOUNDS;
  const inside=y?map.upperAt:map.onDeck??((x,z)=>x>=x1&&x<=x2&&z>=z1&&z<=z2);
  return [4.01,-4.01].some(d=>!inside(x+d,z)||!inside(x,z+d));
}

for(const [id,map] of Object.entries({tower,port,cruise})){
  test(id+' keeps both objective rings clear and both teams away from all four targets',()=>{
    const spawns=map.VARIANTS.flatMap(v=>Object.values(createMatch(v.id).spawnOptions).flat());
    for(const variant of map.VARIANTS)for(const site of variant.sites){
      const label=variant.name+' / '+site.name;
      for(const point of spawns){
        assert.ok(distance(point,site)>=SPAWN_DISTANCE,label+' / '+point.name);
      }
      // Both actions use E. A usable pack must not also start a defuse.
      for(const pack of [...map.MEDKIT_POINTS,...map.AMMO_POINTS]){
        if(Math.abs(site.y-pack.y)<.9)assert.ok(distance(pack,site)>=2.05+1.65,label);
      }
      for(let i=0;i<72;i++){
        const angle=i*Math.PI/36,r=site.ringRadius??1.70;
        const x=site.x+Math.cos(angle)*r,z=site.z+Math.sin(angle)*r;
        assert.ok(map.surfaces(x,z).includes(site.y),label);
        assert.ok(!map.SOLIDS.some(b=>site.y+.02>b.y&&site.y<b.y+b.h&&
          Math.abs(x-b.x)<b.w/2+.005&&Math.abs(z-b.z)<b.d/2+.005),label);
      }
    }
  });

  test(id+' separates perimeter spawns while keeping both routes to each floor target comparable',()=>{
    for(const {id:layout} of map.VARIANTS){
      const game=createMatch(layout);
      const {unit,hostile}=game.spawnOptions;
      for(const a of unit)for(const b of hostile)assert.ok(distance(a,b)>=24,layout);
      for(const i of OPENING_SPAWNS[id].unit)for(const j of OPENING_SPAWNS[id].hostile)
        assert.ok(distance(unit[i],hostile[j])>=60,layout);
      for(const team of sides)for(const [floor,site] of game.sites.entries()){
        const pair=game.spawnOptions[team].slice(2*floor,2*floor+2);
        const label=layout+' '+team+' → '+site.call;
        assert.ok(distance(...pair)>=26,label);
        for(const point of pair){
          assert.equal(point.y,floor*map.UPPER,label);
          assert.ok(nearEdge(map,point),label+' '+point.name);
        }
        const [a,b]=pair.map(p=>routeLength(game,p,site));
        assert.ok(Math.abs(a-b)<=8&&Math.abs(a-b)<=.15*Math.max(a,b),label+' '+a+' / '+b);
      }
    }
  });

  test(id+' lands an uncontested player at the exact selected anchor on both layouts',()=>{
    for(const {id:layout} of map.VARIANTS)for(const team of sides)for(let i=0;i<4;i++){
      const game=createMatch(layout,1,i,{playerSide:team,prepTime:0,seed:913});
      const p=game.player,point=game.spawnOptions[team][i];
      game.actors=[p];
      Object.assign(p,{hp:0,respawnAt:0});
      tick(game,1/60);
      assert.equal(game.events.find(e=>e.type==='respawn')?.index,i);
      assert.ok(distance(p,point)<.001,layout+' '+point.name);
    }
  });

  test(id+' shares two separate floor starts per side across layouts, player roles and respawn choices',()=>{
    const seen=sides.map(()=>Array.from({length:5},()=>new Set()));
    const splits=[new Set(),new Set()];
    for(let i=0;i<24;i++){
      const seed=Math.imul(i,0x9e3779b1)>>>0;
      const base=createMatch(map.VARIANTS[0].id,1,0,{seed});
      for(const {id:layout} of map.VARIANTS)for(const playerSide of sides){
        const game=createMatch(layout,1,3,{seed,playerSide});
        assert.equal(game.player.team,playerSide);
        assert.equal(game.player.spawnChoice,3);
        assert.deepEqual(positions(game),positions(base));
        assert.equal(game.seed,base.seed);
      }
      for(const [side,team] of sides.entries()){
        const actors=squad(base,team),options=base.spawnOptions[team],pair=OPENING_SPAWNS[id][team];
        assert.equal(options.length,4);
        assert.deepEqual(pair.map(n=>options[n].y),[0,map.UPPER]);
        assert.equal(actors.length,5);
        const counts=pair.map(n=>actors.filter(a=>a.startIndex===n).length);
        splits[side].add(counts[0]);
        assert.deepEqual(counts.sort(),[2,3]);
        for(const a of actors){
          seen[side][a.slot].add(a.startIndex);
          const origin=options[a.startIndex];
          assert.equal(a.y,origin.y);
          assert.ok(distance(a,origin)<2.4);
          assert.ok(map.surfaces(a.x,a.z).includes(a.y));
          assert.ok(base.actors.every(b=>a===b||distance(a,b)>=1.32));
          assert.ok(map.VARIANTS.every(v=>v.sites.every(s=>distance(s,a)>=SPAWN_DISTANCE)));
        }
      }
    }
    for(const side of seen)for(const actor of side)assert.equal(actor.size,2);
    for(const counts of splits)assert.equal(counts.size,2);
  });

  test(id+' starts both pairs on their objective floor and reserves one flexible post',()=>{
    for(const {id:layout} of map.VARIANTS)for(const seed of [0,913,0x80000000,0xffffffff]){
      const game=createMatch(layout,1,0,{seed,playerSide:'hostile'});
      for(const team of sides){
        const actors=squad(game,team);
        assert.deepEqual(actors.map(a=>a.openingSlot).sort(),[0,1,2,3,4]);
        for(const a of actors){
          const site=game.sites[a.openingSlot%2];
          assert.equal(a.siteCall,site.call);
          if(a.openingSlot!==4)assert.ok(Math.abs(a.y-site.y)<.9);
          if(a.via)assert.ok(Math.abs(a.via.y-a.y)<.9);
          if(a.post)assert.ok(Math.abs(a.post.y-site.y)<.9);
          assert.ok(routeBetween(game,a,a.post??a.via??site).length);
        }
      }
    }
  });
}
