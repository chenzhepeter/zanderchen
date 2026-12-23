import test from 'node:test';
import assert from 'node:assert/strict';
import { mall } from '../mall.js';
import { createControl, clearLine, distance, equip, footprint, nearestNode, routeBetween, tick } from '../match.js';

const eye=({x,y,z})=>[x,y+1.64,z];
const makeGame=()=>createControl(1,0,{seed:2105});

test('mall · every walkable node and all supplies connect to the four shielded entrances',()=>{
  const game=makeGame();
  const gates=Object.values(game.spawnOptions).flat();
  assert.deepEqual(gates.map(p=>[p.x,p.y,p.z]),[[7,0,27],[7,0,55],[125,0,27],[125,0,55]]);
  const reached=new Set([nearestNode(game,gates[0]).id]);
  for(const id of reached)for(const n of game.nav.nodes[id].links)reached.add(n);
  assert.equal(reached.size,game.nav.nodes.length);
  for(const p of [...gates,...game.actors,...game.medkits,...game.ammoPacks,...mall.DOORWAYS]){
    const where=[p.x,p.y,p.z].join(' ');
    assert.ok(mall.surfaces(p.x,p.z).includes(p.y),where);
    assert.ok(distance(nearestNode(game,p),p)<1.2,where);
    assert.ok(!game.solids.some(b=>p.y+1.7>b.y&&p.y<b.y+b.h&&footprint(b,p.x,p.z,.37)),where);
  }
  for(const a of game.spawnOptions.unit)for(const b of game.spawnOptions.hostile){
    assert.ok(!clearLine(game,eye(a),eye(b)),a.name+' → '+b.name);
  }
  for(const gate of gates){
    for(const point of mall.POINTS){
      for(const dz of [-1.65,0,1.65])assert.ok(!clearLine(game,eye({...gate,z:gate.z+dz}),eye(point)),gate.name+' → '+point.name);
    }
    const west=gate.x<66,north=gate.z<41;
    assert.ok(clearLine(game,eye(gate),[west?20:112,1.64,north?37:45]));
    const flank=routeBetween(game,gate,{x:west?16:116,y:0,z:north?12:70});
    assert.ok(flank.length&&flank.every(n=>north?n.z<30:n.z>52),gate.name+' outer exit');
  }
});

test('mall · the fountain rim blocks walking but allows standing shots, the bridge blocks shots between floors',()=>{
  const game=makeGame();
  const a=game.points.find(p=>p.call==='A'),c=game.points.find(p=>p.call==='C');
  assert.equal(nearestNode(game,a),null);
  assert.ok(!clearLine(game,[58,.5,42],[74,.5,42]));
  assert.ok(clearLine(game,[58,1.64,42],[74,1.64,42]));
  assert.ok(!mall.upperAt(a.x,a.z));
  assert.ok(mall.upperAt(c.x,c.z));
  assert.ok(!clearLine(game,eye(c),[c.x,1.64,c.z]));
  for(const p of game.points)for(const team of ['unit','hostile'])for(const q of p.posts[team]){
    assert.equal(p.y,q.y);
    assert.ok(distance(q,p)<p.radius);
    if(p===a)assert.ok(distance(q,p)>5.4);
  }
});

test('mall · every gate retains access to all control zones with every doorway braced',()=>{
  const game=makeGame();
  const squads=['unit','hostile'].map(team=>game.actors.filter(a=>a.team===team));
  for(const [i,d] of mall.DOORWAYS.entries()){
    const p=game.player=squads[i%2].pop();
    p.kit.wedge=1;
    Object.assign(p,{x:d.x-(d.w<d.d?1:0),y:d.y,z:d.z-(d.w>d.d?1:0)});
    assert.ok(equip(game,'wedge'),'door '+d.id);
    assert.equal(game.wedges.at(-1).id,d.id);
  }
  for(const point of game.points)for(const team of ['unit','hostile']){
    for(const post of point.posts[team])for(const start of game.spawnOptions[team]){
      assert.ok(routeBetween(game,start,post).length,start.name+' → '+point.name);
    }
  }
  // Both angled exhibition entrances remain distinct from the central
  // door and the braced service entrances at the sides of the hall.
  for(const s of [-1,1]){
    const start={x:66+s*16,y:0,z:53},end={x:66+s*11,y:0,z:65};
    const flank=routeBetween(game,start,end);
    assert.ok(flank.length&&flank.every(n=>Math.abs(n.x-66)>9&&Math.abs(n.x-66)<18));
  }
});

test('mall · the compact escalators and new cinema stairs give bots direct routes between floors',()=>{
  const game=makeGame();
  assert.equal(mall.ROUTES.length,8);
  for(const r of mall.ROUTES.slice(0,2)){
    assert.ok(r.width<4.7&&r.length<17);
    assert.equal(r.at(1)[1],32.5);
  }
  for(const r of mall.ROUTES.slice(6)){
    assert.equal(r.dz,1);
    assert.ok(r.at(0)[1]>42&&r.at(1)[1]<63);
  }
  for(const r of mall.ROUTES){
    const [x,z]=r.at(-1/r.length),[u,v]=r.at(1+1/r.length);
    const path=routeBetween(game,{x,y:0,z},{x:u,y:mall.UPPER,z:v});
    assert.ok(path.length&&path.some(n=>mall.stairsAt(n.x,n.z)===r),r.name);
    assert.ok(path.length<r.length+5,r.name);
  }
});

test('mall · all eight flights work up and down, including off axis',()=>{
  const game=makeGame(),p=game.player;
  game.actors=[p];
  for(const r of mall.ROUTES)for(const offset of [-1,0,1])for(const down of [false,true]){
    const [x,z]=r.at(down?1+1/r.length:-1/r.length,offset);
    const y=down?mall.UPPER:0,yaw=Math.atan2(r.dx,-r.dz)+(down?Math.PI:0);
    Object.assign(p,{x,y,z,yaw,vy:0,vx:0,vz:0,fallFrom:y,grounded:true});
    const label=[r.name,offset,down?'down':'up'].join(' ');
    for(let i=0;i<60*(r.length+2.5)/5.75;i++)tick(game,1/60,{forward:1});
    assert.equal(p.y,down?0:mall.UPPER,label);
    assert.ok(((p.x-x)*r.dx+(p.z-z)*r.dz)*(down?-1:1)>r.length+1,label);
  }
});
