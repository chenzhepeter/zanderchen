import test from 'node:test';
import assert from 'node:assert/strict';
import { createControl, distance, maps, MAX_SUPPLIES, routeBetween, selectSpawn, tick } from '../match.js';
import { assignControl, inControl, updateControl } from '../control.js';
import { savedSpawnChoice } from '../rounds.js';

const teams=['unit','hostile'];
const match=(playerSide='unit',seed=818187)=>createControl(2,0,{playerSide,seed});
const at=(a,{x,y,z})=>Object.assign(a,{x,y,z});

test('the mall splits each team across two protected gates, with a choice of starting lane',()=>{
  assert.ok(!maps.mall);
  for(const side of teams)for(const gate of [0,1]){
    const g=createControl(2,gate,{playerSide:side,seed:198});
    assert.equal(g.player.spawnChoice,gate);
    assert.equal(g.player.startIndex,gate);
    assert.equal(g.round,2);
    assert.equal(g.mode,'control');
    assert.equal(g.mapId,'mall');
    assert.equal(g.remaining,240);
    assert.equal(g.prepRemaining,0);
    assert.equal(g.player,g.actors[0]);
    assert.equal(g.player.team,side);
    assert.equal(g.actors.length,10);
    assert.deepEqual(g.sites,[]);
    assert.equal(g.flags,undefined);
    assert.equal(g.tickets,undefined);
    assert.deepEqual(g.scores,{unit:0,hostile:0});
    assert.ok(MAX_SUPPLIES>=g.medkits.length+g.ammoPacks.length);
    assert.equal(new Set(g.actors.map(a=>a.name)).size,10);
    assert.ok(g.actors.every((a,i)=>a.id===i&&a.controlScore===0&&!g.actors.some(b=>b!==a&&distance(a,b)<1.32)));
    for(const team of teams){
      const squad=g.actors.filter(a=>a.team===team),gates=g.spawnOptions[team];
      assert.equal(gates.length,2);
      assert.equal(squad.length,5);
      assert.equal(squad.filter(a=>a.profile.primary===2).length,1);
      assert.deepEqual(gates.map((s,i)=>squad.filter(a=>a.startIndex===i&&a.y===0&&distance(a,s)<2).length).sort(),[2,3]);
    }
    for(let i=0;i<90;i++)tick(g,1/60,{forward:1,sprint:true});
    assert.ok(distance(g.player,g.spawnOptions[side][gate])>10);
    assert.ok(!g.events.some(e=>e.type==='beep'));
  }
});

test('the seeded schedule takes six different points and changes five times on 40-second boundaries',()=>{
  for(const seed of [1,500,1000,1500,2000]){
    const g=match('unit',seed);
    const schedule=game=>[game.activePoint,...game.rotation].map(p=>p.call);
    const order=schedule(g);
    assert.deepEqual(order,schedule(match('hostile',seed)));
    assert.equal(order.length,6);
    assert.equal(new Set(order).size,6);
    assert.equal([g.activePoint,...g.rotation].filter(p=>p.y===0).length,3);
    for(const [i,call] of order.entries()){
      assert.equal(g.activePoint.call,call);
      assert.equal(g.pointHistory.length,i+1);
      assert.equal(g.pointRemaining,40);
      assert.ok(g.actors.every(a=>a.siteCall===call));
      updateControl(g,39.99);
      assert.equal(g.activePoint.call,call);
      updateControl(g,.01);
      assert.equal(g.events.length,Math.min(i+1,5));
    }
    assert.equal(g.pointRemaining,0);
    assert.deepEqual(g.events.map(e=>e.point.call),order.slice(1));
    assert.deepEqual(g.pointHistory.map(p=>p.call),order);
  }
});

test('all twenty distinct locations can open a round, with varied routes and balanced flanks',()=>{
  const starts=new Set(),stairs=new Set();
  for(let i=0;i<96;i++){
    const g=match('unit',i*3983917);
    starts.add(g.activePoint.call);
    const points=[g.activePoint,...g.rotation];
    assert.equal(new Set(points).size,6);
    assert.ok(Math.abs(points.reduce((sum,p)=>sum+p.x-66,0)/points.length)<5);
    for(const a of g.actors)if(a.via)stairs.add(g.map.stairsAt(a.via.x,a.via.z).name);
  }
  assert.equal(starts.size,20);
  assert.ok(stairs.size>=4);
});

test('occupancy pays one team point per second, never across floors, while empty or contested',()=>{
  const g=match(),p=g.activePoint,[player,ally]=g.actors,enemy=g.actors[5];
  at(player,player.controlPost);
  at(ally,ally.controlPost);
  at(enemy,ally);enemy.y+=g.map.UPPER;
  updateControl(g,.99);
  assert.equal(g.scores.unit,0);
  updateControl(g,.01);
  assert.equal(g.scores.unit,1);
  assert.equal(p.occupant,'unit');
  assert.equal(player.controlScore,1);
  assert.equal(ally.controlScore,1);
  enemy.y=p.y;
  updateControl(g,4);
  assert.equal(p.contested,true);
  assert.equal(p.occupant,null);
  assert.deepEqual(g.scores,{unit:1,hostile:0});
  player.hp=ally.hp=0;
  updateControl(g,2);
  assert.equal(p.contested,false);
  assert.equal(p.occupant,'hostile');
  assert.equal(enemy.controlScore,2);
  enemy.hp=0;
  updateControl(g,2);
  assert.equal(p.occupant,null);
  assert.deepEqual(p.scores,{unit:1,hostile:2});
  assert.deepEqual(g.scores,p.scores);
  assert.equal(player.controlScore,1);
});

test('a straddling tick gives each point exactly its part of the frame',()=>{
  const g=match(),first=g.activePoint,next=g.rotation[0];
  at(g.player,g.player.controlPost);
  at(g.actors[5],next.posts.hostile[0]);
  updateControl(g,39.5);
  updateControl(g,1.5);
  assert.equal(g.activePoint,next);
  assert.deepEqual(first.scores,{unit:40,hostile:0});
  assert.deepEqual(next.scores,{unit:0,hostile:1});
  assert.equal(first.occupant,null);
  assert.equal(g.activePoint.occupant,'hostile');
  assert.equal(g.pointRemaining,39);
  assert.deepEqual(g.scores,{unit:40,hostile:1});
  assert.equal(g.events[0].type,'controlChanged');
});

test('both sides revive five seconds after a lethal shot, including during a fountain round',()=>{
  for(const side of teams){
    const g=match(side,103581842),p=g.player,foe=g.actors[5];
    assert.equal(g.activePoint.call,'A');
    g.actors=[p,foe];
    at(foe,p);
    foe.x+=side==='unit'?2:-2;
    p.yaw=side==='unit'?Math.PI/2:-Math.PI/2;
    foe.hp=1;
    tick(g,1/60,{fire:true});
    assert.equal(foe.hp,0);
    assert.equal(p.killCount,1);
    assert.deepEqual(g.scores,{unit:0,hostile:0});
    for(let i=0;i<299;i++)tick(g,1/60);
    assert.equal(foe.hp,0);
    tick(g,1/60);
    assert.equal(foe.hp,100);
    assert.equal(foe.life,1);
    assert.ok(distance(foe,g.spawnOptions[foe.team][foe.startIndex])<1);
    assert.equal(foe.siteCall,g.activePoint.call);
    Object.assign(p,{hp:0,respawnAt:g.time});
    assert.equal(selectSpawn(g,2),false);
    assert.equal(selectSpawn(g,1),true);
    tick(g,1/60);
    assert.equal(distance(p,g.spawnOptions[side][1]),0);
    assert.equal(p.startIndex,1);
    assert.ok(Math.abs(p.yaw)<Math.PI/2);
  }
});

test('bots prefer the nearer gate for north and south objectives and avoid a crowded arrival',()=>{
  for(const [call,index] of [['B',0],['D',1],['D',0]]){
    const g=match(),bot=g.actors[5];
    g.activePoint=g.points.find(p=>p.call===call);
    assignControl(g,bot);
    const others=call==='D'&&index===0?g.actors.filter(a=>a.team===bot.team&&a.startIndex===1):[];
    g.actors=[g.player,bot,...others];
    Object.assign(bot,{hp:0,respawnAt:0});
    tick(g,1/60);
    assert.equal(bot.life,1);
    assert.equal(bot.startIndex,index);
  }
  const saved={mallSpawnPreference:{unit:1,hostile:2}};
  assert.equal(savedSpawnChoice(saved,'mall','unit'),1);
  assert.equal(savedSpawnChoice(saved,'mall','hostile'),0);
});

test('every designated holding position is distinct, reachable and inside its active circle',()=>{
  const g=match();
  assert.equal(g.points.length,20);
  assert.equal(new Set(g.points.map(p=>[p.x,p.y,p.z].join())).size,20);
  assert.equal(g.points.filter(p=>!p.y).length,10);
  for(const p of g.points)for(const team of teams){
    const posts=p.posts[team];
    assert.equal(posts.length,5);
    for(const post of posts){
      assert.ok(inControl({...post,hp:100},p));
      assert.ok(Object.values(p.posts).flat().every(other=>other===post||distance(post,other)>1.2));
      for(const spawn of g.spawnOptions[team])assert.ok(routeBetween(g,spawn,post).length);
    }
  }
});

test('the final fraction counts before timeout and a tie can end in a draw',()=>{
  for(const side of [null,...teams]){
    const g=match();
    g.actors=[g.player,g.actors[5]];
    updateControl(g,239);
    if(side){
      const scorer=g.actors.find(a=>a.team===side);
      at(scorer,scorer.controlPost);
    }
    updateControl(g,.75);
    g.time=239.75;
    assert.deepEqual(g.scores,{unit:0,hostile:0});
    tick(g,.5);
    assert.equal(g.status,!side?'draw':side==='unit'?'won':'lost');
    assert.equal(g.winner,side);
    assert.equal(g.remaining,0);
    assert.equal(g.pointRemaining,0);
    if(side)assert.equal(g.scores[side],1);
    tick(g,1);
    assert.equal(g.events.filter(e=>e.type===g.status).length,1);
  }
});

test('bots contest both floors for a complete seeded match and point totals reconcile',()=>{
  const g=match(),visited=new Set();
  let rotations=0;
  for(let frame=0;frame<240*30;frame++){
    tick(g,1/30);
    if(g.activePoint.contested)visited.add(g.activePoint.call);
    for(const e of g.events)if(e.type==='controlChanged')rotations++;
    g.events.length=0;
  }
  assert.equal(rotations,5);
  assert.ok(visited.size>=4);
  assert.equal(new Set(g.points.filter(p=>visited.has(p.call)).map(p=>p.y)).size,2);
  assert.equal(g.pointHistory.length,6);
  assert.notEqual(g.status,'playing');
  for(const side of teams){
    assert.equal(g.scores[side],g.pointHistory.reduce((sum,p)=>sum+p.scores[side],0));
    assert.ok(g.scores[side]>0);
    assert.ok(g.actors.some(a=>a.team===side&&a.controlScore>0&&a.life>0));
  }
  assert.ok(g.scores.unit+g.scores.hostile<=240);
});
