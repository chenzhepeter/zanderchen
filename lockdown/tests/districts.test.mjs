import test from 'node:test';
import assert from 'node:assert/strict';
import { districts } from '../districts.js';
import { returnRoutes } from '../tools/district-routes.mjs';
import { equip, rayWorld, routeBetween, SPAWN_DISTANCE, clearLine, distance, footprint, nearestNode, tick } from '../match.js';
import { createLiveMatch, createOpeningMatch } from './match-fixture.mjs';

const eye=p=>[p.x,p.y+1.64,p.z];

test('the diagonal museum bridge supports the player, intercepts shots and leaves clearance below',()=>{
  const game=createLiveMatch('power'),map=game.map;
  const [{x1,z1,x2,z2}]=map.bridges;
  const x=(x1+x2)/2,z=(z1+z2)/2;
  assert.ok(map.upperAt(x,z));
  assert.equal(rayWorld(game,[x,map.UPPER+1,z],[0,-1,0],7),1);
  assert.ok(!clearLine(game,[x,1,z],[x,map.UPPER+1,z]));
  assert.ok(clearLine(game,[x-2,1,z],[x+2,1,z]));
  const p=game.player;
  game.actors=[p];
  Object.assign(p,{x:x1,y:map.UPPER,z:z1,yaw:Math.atan2(x2-x1,z1-z2)});
  for(let i=0;i<60*(Math.hypot(x2-x1,z2-z1)+.6)/5.75;i++)tick(game,1/60,{forward:1});
  assert.ok(p.x>x2&&p.y===map.UPPER);
});

for(const map of Object.values(districts)){
  test(map.name+' · barricades on both floors leave a path to every site',()=>{
    // Include both ends of the hospital, which has more doors than the
    // maximum number of simultaneous barricades.
    for(const offset of new Set([0,Math.max(0,map.DOORWAYS.length-8)])){
      const g=createLiveMatch(map.id);
      const crews=['unit','hostile'].map(team=>g.actors.filter(a=>a.team===team));
      for(const [i,d] of map.DOORWAYS.slice(offset,offset+8).entries()){
        const p=g.player=crews[i%2].pop();
        p.kit.wedge=1;
        Object.assign(p,{x:d.x-(d.w<d.d?1:0),y:d.y,z:d.z-(d.w>d.d?1:0)});
        assert.ok(equip(g,'wedge'),'door '+d.id);
        assert.equal(g.wedges.at(-1).id,d.id);
      }
      for(const p of Object.values(g.spawnOptions).flat())for(const layout of map.VARIANTS)
        for(const site of layout.sites)assert.ok(routeBetween(g,p,site).length,p.name+' → '+site.name);
    }
  });

  test(map.name+' · all six flights are walkable in both directions, including off centre',()=>{
    assert.equal(map.ROUTES.length,6);
    const game=createLiveMatch(map.id),p=game.player;
    game.actors=[p];
    for(const r of map.ROUTES)for(const side of [-1,0,1])for(const down of [false,true]){
      const [x,z]=r.at(down?1+1/r.length:-1/r.length,side);
      const y=down?map.UPPER:0,yaw=Math.atan2(r.dx,-r.dz)+(down?Math.PI:0);
      Object.assign(p,{x,y,z,yaw,vy:0,vx:0,vz:0,fallFrom:y,grounded:true});
      const label=[r.name,side,down?'down':'up'].join(' ');
      for(let i=0;i<60*(r.length+2.5)/5.75;i++)tick(game,1/60,{forward:1});
      assert.equal(p.y,down?0:map.UPPER,label);
      assert.ok(((p.x-x)*r.dx+(p.z-z)*r.dz)*(down?-1:1)>r.length+1,label);
    }
  });
  for(const v of map.VARIANTS){
    const label=map.name+' · '+v.name;
    test(label+' · spawns, equipment, posts and approaches are accessible',()=>{
      const game=createOpeningMatch(v.id);
      assert.equal(game.map,map);
      assert.deepEqual(game.sites.map(p=>p.y),[0,map.UPPER]);
      for(const [team,points] of Object.entries(game.spawnOptions)){
        assert.deepEqual(points.map(p=>p.y),[0,0,map.UPPER,map.UPPER]);
        const counts=points.map((_,i)=>game.actors.filter(a=>a.team===team&&a.startIndex===i).length);
        assert.deepEqual(counts.sort(),[0,0,2,3]);
      }
      const posts=v.posts.map(([x,z],i)=>({x,z,y:game.sites[i%2].y}));
      const spawns=Object.values(game.spawnOptions).flat();
      const reached=new Set([nearestNode(game,spawns[0]).id]);
      for(const id of reached)for(const next of game.nav.nodes[id].links)reached.add(next);
      assert.equal(reached.size,game.nav.grid.flat().length,'isolated walkable nodes');
      for(const p of [...spawns,...game.actors,...posts,...v.approaches,...game.sites,...game.medkits,...game.ammoPacks,...map.DOORWAYS]){
        const where=[p.name,p.x,p.y,p.z].join(' ');
        assert.ok(map.surfaces(p.x,p.z).includes(p.y),where);
        const n=nearestNode(game,p);
        assert.ok(n&&reached.has(n.id)&&distance(p,n)<1.2,where);
        assert.ok(!game.solids.some(b=>p.y+1.7>b.y&&p.y<b.y+b.h&&footprint(b,p.x,p.z,.37)),where);
      }
    });

    test(label+' · defenders arrive sooner after simultaneous deaths without a spawn sightline',()=>{
      const game=createOpeningMatch(v.id);
      for(const site of game.sites){
        const {metres,lead}=returnRoutes(game,site);
        for(const p of Object.values(game.spawnOptions).flat()){
          const where=p.name+' → '+site.name;
          assert.ok(distance(p,site)>=SPAWN_DISTANCE,where);
          assert.ok(Number.isFinite(metres(p)),where);
          assert.ok(!clearLine(game,eye(p),eye(site)),where);
        }
        assert.ok(lead>.75&&lead<1.55,site.name+' · guard lead '+lead.toFixed(3)+' s');
        for(let i=0;i<72;i++){
          const x=site.x+Math.cos(i*Math.PI/36)*1.69,z=site.z+Math.sin(i*Math.PI/36)*1.69;
          assert.ok(map.surfaces(x,z).includes(site.y),site.name);
          assert.ok(!map.SOLIDS.some(b=>b.y+b.h>site.y+.035&&b.y<site.y+1.7&&footprint(b,x,z,0)),site.name);
        }
      }
    });

    test(label+' · unopposed attackers secure both sites',()=>{
      const game=createOpeningMatch(v.id,2);
      game.actors=game.actors.filter(a=>a===game.player||a.team==='unit');
      Object.assign(game.player,{hp:0,respawnAt:Infinity});
      for(let i=0;i<60*30&&game.status==='playing';i++)tick(game,1/30);
      assert.equal(game.winner,'unit');
      assert.ok(game.sites.every(s=>s.secured&&s.securedBy>0));
    });
  }
}
