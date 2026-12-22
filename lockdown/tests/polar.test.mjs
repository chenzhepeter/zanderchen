import test from 'node:test';
import assert from 'node:assert/strict';
import { clearLine, createConquest, distance, equip, footprint, nearestNode, routeBetween, tick } from '../match.js';
import { FLAG_RADIUS } from '../conquest.js';
import polar from '../polar.js';
import { planData, planSVG } from '../polar-plan.js';

const round=()=>createConquest(1,0,{seed:128});
const eye=p=>[p.x,p.y+1.64,p.z];

test('polar preview shows eight approaches and all ten flag-to-flag paths',()=>{
  const data=planData(round());
  assert.equal(data.routes.length,8);
  for(const [side,path] of data.routes){
    assert.ok(path.length>1);
    const [x,z]=path[0];
    assert.ok(data.bases[side].some(p=>Math.hypot(p.x-x,p.z-z)<1));
    assert.ok(polar.FLAGS.some(p=>Math.hypot(p.x-path.at(-1)[0],p.z-path.at(-1)[1])<1));
  }
  assert.equal(data.transfers.length,10);
  for(const path of data.transfers){
    assert.ok(path.length>1);
    for(const [x,z] of [path[0],path.at(-1)])assert.ok(polar.FLAGS.some(p=>Math.hypot(p.x-x,p.z-z)<1));
  }
  for(const mode of ['all','routes','transfers']){
    const svg=planSVG(data,mode,320);
    assert.doesNotMatch(svg,/NaN|undefined|Infinity/);
    for(const flag of polar.FLAGS)
      assert.ok(svg.includes(flag.name));
  }
});

test('南极研究所 · sheltered ground spawns, flags and field supplies share one navigation graph',()=>{
  const g=round(),spawns=Object.values(g.spawnOptions).flat();
  assert.equal(g.map,polar);
  assert.equal(spawns.length,4);
  assert.deepEqual(g.flags.map(f=>f.y),[1.6,6.4,0,1.6,.48]);
  const reached=new Set([nearestNode(g,spawns[0]).id]);
  for(const id of reached)for(const next of g.nav.nodes[id].links)reached.add(next);
  assert.equal(reached.size,g.nav.nodes.length);
  for(const p of [...spawns,...g.actors,...g.flags,...g.medkits,...g.ammoPacks,...polar.DOORWAYS,polar.station.spawn,...polar.perches]){
    const label=[p.name,p.x,p.y,p.z].join(' ');
    assert.ok(polar.surfaces(p.x,p.z).includes(p.y),label);
    assert.ok(distance(nearestNode(g,p),p)<1.2,label);
    assert.ok(!g.solids.some(b=>p.y+1.7>b.y+.04&&p.y+.035<b.y+b.h&&footprint(b,p.x,p.z,.37)),label);
  }
  for(const spawn of [...spawns,...g.actors]){
    assert.equal(spawn.y,0);
    for(const flag of g.flags)assert.ok(!clearLine(g,eye(spawn),eye(flag)),spawn.name+' → '+flag.call);
  }
});

test('南极研究所 · closing all doors leaves both bases a route to every flag',()=>{
  const g=round();
  for(const [i,door] of polar.DOORWAYS.entries()){
    const actor=g.player=g.actors.filter(a=>a.team===(i%2?'hostile':'unit'))[Math.floor(i/2)];
    actor.kit.wedge=1;
    Object.assign(actor,{x:door.x-(door.w<door.d?1:0),y:door.y,z:door.z-(door.w>door.d?1:0)});
    assert.ok(equip(g,'wedge'));
    assert.equal(g.wedges.at(-1).id,door.id);
  }
  for(const p of Object.values(g.spawnOptions).flat())for(const f of g.flags){
    assert.ok(routeBetween(g,p,f).length,p.name+' → '+f.call);
  }
});

test('中央站 · four doors, two walkable stairways and a bulletproof separation between floors',()=>{
  const g=round(),p=g.player,{station}=polar,f=g.forwardFlag;
  assert.ok(polar.isSheltered(f.x,f.z,f.y));
  assert.ok(!clearLine(g,eye(f),eye(station.spawn)));
  assert.ok(routeBetween(g,station.spawn,f).length);
  for(const [x,z] of [[92,49],[92,67],[80,62],[104,54]]){
    const entry={x,y:polar.groundHeight(x,z),z};
    assert.ok(routeBetween(g,entry,f).length);
  }
  g.actors=[p];
  assert.equal(station.ROUTES.length,2);
  for(const r of station.ROUTES)for(const dir of [1,-1]){
    const [x,z]=r.at(dir===1?-.08:1.08);
    const y=dir===1?f.y:station.spawn.y;
    Object.assign(p,{x,y,z,fallFrom:y,yaw:r.dz*dir>0?Math.PI:0,vx:0,vz:0,vy:0,grounded:true});
    for(let i=0;i<180&&(p.z-z)*dir*r.dz<r.length+1.4;i++){
      tick(g,1/60,{forward:1,sprint:true});
      assert.ok(p.grounded,r.name);
    }
    assert.ok((p.z-z)*dir*r.dz>r.length+1,r.name);
    assert.equal(p.y,dir===1?station.spawn.y:f.y);
  }
});

test('南极研究所 · walk up each firing position, see a distant approach, then descend',()=>{
  const g=round(),p=g.player;
  g.actors=[p];
  assert.equal(polar.perches.length,4);
  for(const perch of polar.perches){
    const {start,direction,yaw}=perch;
    Object.assign(p,{...start,yaw,fallFrom:start.y,vx:0,vz:0,vy:0,grounded:true});
    for(let i=0;i<300&&(perch.x-p.x)*direction.x>.15;i++)tick(g,1/60,{forward:1});
    assert.ok(p.grounded&&distance(p,perch)<.3);
    assert.ok(g.flags.some(f=>distance(p,f)>20&&clearLine(g,eye(p),eye(f))));
    p.yaw+=Math.PI;
    for(let i=0;i<300&&(p.x-start.x)*direction.x>.15;i++)tick(g,1/60,{forward:1,sprint:true});
    assert.ok(p.grounded&&distance(p,start)<.3);
  }
});

test('南极研究所 · separated outdoor capture circles have level footing, cover and room to move',()=>{
  const g=round();
  const outside=g.flags.filter(f=>!f.spawn);
  assert.equal(outside.length,4);
  for(const f of outside){
    assert.ok(!polar.isSheltered(f.x,f.z));
    for(const other of outside)if(other!==f){
      assert.ok(distance(f,other)>60);
      assert.ok(!clearLine(g,eye(f),eye(other)),f.call+' → '+other.call);
    }
    let samples=0,free=0;
    for(let dx=-FLAG_RADIUS;dx<=FLAG_RADIUS;dx+=.5)for(let dz=-FLAG_RADIUS;dz<=FLAG_RADIUS;dz+=.5){
      if(dx*dx+dz*dz>FLAG_RADIUS**2)continue;
      const x=f.x+dx,z=f.z+dz;
      assert.deepEqual(polar.surfaces(x,z),[f.y]);
      samples++;
      if(!g.solids.some(b=>f.y+1.7>b.y&&f.y<b.y+b.h&&footprint(b,x,z,.33)))free++;
    }
    assert.ok(free>samples*.7&&free<samples*.98,f.call);
  }
});

test('南极研究所 · both squads have comparable routes to the ridge, glacier and opposite home flags',()=>{
  const g=round();
  const shortest=(team,flag)=>Math.min(...g.spawnOptions[team].map(spawn=>{
    const path=routeBetween(g,spawn,flag);
    assert.ok(path.length);
    return path.slice(1).reduce((total,node,i)=>total+distance(node,path[i]),0);
  }));
  const [a,b,c,d,e]=g.flags;
  for(const [west,east] of [[a,d],[b,b],[c,c],[d,a],[e,e]]){
    const ratio=shortest('unit',west)/shortest('hostile',east);
    assert.ok(ratio>.85&&ratio<1/.85,west.call+' / '+east.call);
  }
});

test('南极研究所 · one continuous snow slope joins the radar ridge to the frozen lake',()=>{
  const g=round(),p=g.player;
  g.actors=[p];
  for(const [z,dz,goalY] of [[21,1,.48],[54,-1,6.4]]){
    const x=93,y=polar.groundHeight(x,z);
    Object.assign(p,{x,y,z,yaw:dz>0?Math.PI:0,vy:0,vx:0,vz:0,fallFrom:y,grounded:true});
    for(let i=0;i<60*7&&(p.z-z)*dz<33;i++){
      tick(g,1/60,{forward:1});
      assert.ok(p.grounded);
      assert.equal(p.y,polar.groundHeight(p.x,p.z));
    }
    assert.ok((p.z-z)*dz>=33);
    assert.equal(p.y,goalY);
  }
});
