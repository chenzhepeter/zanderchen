import test from 'node:test';
import assert from 'node:assert/strict';
import { createConquest, distance, maps, routeBetween, selectSpawn, tick, MAX_SUPPLIES } from '../match.js';
import { updateFlags } from '../conquest.js';
import { teamStanding } from '../flag-view.js';

const teams=['unit','hostile'];
const match=(playerSide='unit',spawn=0)=>createConquest(2,spawn,{playerSide,seed:234});
const opponent=g=>g.actors.find(a=>a.team!==g.player.team&&a.slot===0);
const at=(a,{x,y,z})=>Object.assign(a,{x,y,z});
const advance=(g,frames)=>{for(let i=0;i<frames;i++)tick(g,1/60);};

test('polar is separate from the nine bomb maps, with eight players and two edge bases per side',()=>{
  assert.equal(Object.keys(maps).length,9);
  assert.ok(!maps.polar);
  for(const team of teams)for(let spawn=0;spawn<2;spawn++){
    const g=match(team,spawn);
    assert.equal(g.mode,'conquest');
    assert.equal(g.mapId,'polar');
    assert.equal(g.round,2);
    assert.equal(g.remaining,240);
    assert.equal(g.map.ROUND_TIME,240);
    assert.equal(g.prepRemaining,0);
    assert.deepEqual(g.sites,[]);
    assert.equal(g.flags.length,5);
    assert.ok(g.flags.every(f=>!f.owner&&!f.raising&&f.progress===0));
    assert.deepEqual(g.tickets,{unit:100,hostile:100});
    assert.ok(MAX_SUPPLIES>=g.medkits.length+g.ammoPacks.length);
    assert.equal(g.actors[0],g.player);
    assert.equal(g.player.team,team);
    assert.equal(distance(g.player,g.spawnOptions[team][spawn]),0);
    assert.equal(new Set(g.actors.map(a=>a.name)).size,16);
    assert.ok(g.actors.every((a,i)=>a.id===i&&a.captures===0&&!g.actors.some(b=>a!==b&&distance(a,b)<1.32)));
    for(const side of teams){
      const squad=g.actors.filter(a=>a.team===side);
      assert.equal(squad.length,8);
      assert.equal(new Set(squad.map(a=>a.slot)).size,8);
      assert.equal(g.spawnOptions[side].length,2);
      assert.equal(squad.filter(a=>a.startIndex===0).length,4);
      assert.equal(squad.filter(a=>a.startIndex===1).length,4);
      assert.equal(squad.filter(a=>a.profile.primary===2).length,1);
      assert.ok(squad.every(a=>a.y===0&&(side==='unit'?a.x<10:a.x>158)));
    }
    for(let i=0;i<90;i++)tick(g,1/60,{forward:1,sprint:true});
    assert.ok(distance(g.player,g.spawnOptions[team][spawn])>10,team+' bay '+spawn);
  }
});

test('team readouts distinguish remaining tickets, living players and actual ownership during transitions',()=>{
  const g=match();
  g.actors[0].hp=0;
  g.tickets.unit=81;
  Object.assign(g.flags[0],{owner:'unit',progress:.4,contested:true});
  Object.assign(g.flags[1],{raising:'hostile',progress:.6});
  Object.assign(g.flags[2],{owner:'unit',progress:1});
  assert.equal(teamStanding(g,'unit').caption,'蓝队　兵力 81　存活 7/8　控旗 2 · A C');
  assert.equal(teamStanding(g,'hostile').caption,'橙队　兵力 100　存活 8/8　控旗 0');
  at(opponent(g),g.flags[1]);
  updateFlags(g,2);
  assert.equal(teamStanding(g,'hostile').strength,'存活 8/8　控旗 1 · B');
});

test('a neutral pole takes five seconds even with friends, and only living same-level opponents contest it',()=>{
  const g=match(),f=g.flags[1],p=g.player,ally=g.actors[1],enemy=opponent(g);
  assert.ok(f.y>0);
  for(const a of [p,ally,enemy])at(a,f);
  p.x+=6;
  enemy.y=0;
  updateFlags(g,2);
  assert.equal(f.progress,.4);
  assert.equal(f.raising,'unit');
  enemy.y=f.y;
  updateFlags(g,3);
  assert.ok(f.contested);
  assert.equal(f.progress,.4);
  enemy.hp=0;
  updateFlags(g,2.999);
  assert.equal(f.owner,null);
  updateFlags(g,.001);
  assert.equal(f.owner,'unit');
  assert.equal(f.raising,null);
  assert.equal(f.progress,1);
  assert.equal(p.captures,1);
  assert.equal(ally.captures,1);
  assert.equal(enemy.captures,0);
  updateFlags(g,1);
  assert.equal(g.events.filter(e=>e.type==='flagCaptured').length,1);
});

test('under enemy control, lower for five seconds then raise for another five, including across tick boundaries',()=>{
  const g=match(),f=g.flags[0];
  Object.assign(f,{owner:'hostile',progress:1});
  at(g.player,f);
  updateFlags(g,4.999);
  assert.equal(f.owner,'hostile');
  updateFlags(g,.501);
  assert.equal(f.owner,null);
  assert.ok(Math.abs(f.progress-.1)<1e-6);
  updateFlags(g,4.5);
  assert.equal(f.owner,'unit');
  assert.equal(g.player.captures,1);
  assert.deepEqual(g.events.map(e=>e.type),['flagNeutralized','flagCaptured']);
  assert.deepEqual(g.tickets,{unit:100,hostile:100});
  g.player.x+=6.01;
  const foe=opponent(g);
  at(foe,f);
  updateFlags(g,2);
  assert.equal(f.progress,.6);
  foe.hp=0;
  at(g.player,f);
  updateFlags(g,2);
  assert.equal(f.progress,1);
  assert.equal(g.player.captures,1);
});

test('a real shot costs the victim one ticket and both teams respawn five seconds after death',()=>{
  for(const side of teams){
    const g=match(side),p=g.player,foe=opponent(g);
    g.actors=[p,foe];
    at(foe,p);
    p.yaw=side==='unit'?Math.PI/2:-Math.PI/2;
    foe.x+=side==='unit'?2:-2;
    foe.hp=1;
    tick(g,1/60,{fire:true});
    assert.equal(foe.hp,0);
    assert.equal(foe.deathCount,1);
    assert.equal(p.killCount,1);
    assert.equal(g.tickets[foe.team],99);
    assert.equal(g.tickets[side],100);
    advance(g,299);
    assert.equal(foe.hp,0);
    advance(g,1);
    assert.equal(foe.hp,100);
    assert.equal(foe.life,1);
    assert.equal(g.tickets[foe.team],99);
  }
});

for(const side of teams){
  test(side+' · only the owner can select the station and its upper floor cannot contest E',()=>{
    const g=match(side,1),p=g.player,f=g.forwardFlag,other=teams.find(t=>t!==side);
    const ally=g.actors.find(a=>a.team===side&&a.slot===1),enemy=opponent(g);
    g.actors=[p,ally,enemy];
    assert.equal(f.call,'E');
    assert.equal(f.x,f.spawn.x);
    assert.equal(f.z,f.spawn.z);
    assert.ok(f.spawn.y-f.y>3);
    Object.assign(p,{hp:0,respawnAt:0});
    at(ally,f);at(enemy,f.spawn);
    updateFlags(g,4.99);
    assert.ok(!f.contested);
    assert.ok(!selectSpawn(g,2));
    updateFlags(g,.01);
    assert.equal(f.owner,side);
    assert.equal(g.spawnOptions[other].length,2);
    assert.equal(g.spawnOptions[side][2],f.spawn);
    assert.ok(selectSpawn(g,2));
    assert.ok(!selectSpawn(g,3));
    // A clear upper landing must be used even though the capturer is below.
    enemy.hp=0;
    tick(g,1/60);
    assert.equal(distance(p,f.spawn),0);
    assert.equal(p.hp,100);
    assert.ok(g.events.some(e=>e.type==='respawn'&&e.actor===p&&e.index===2));
    assert.equal(match(side).spawnOptions[side].length,2);
  });

  test(side+' · losing the station on the respawn tick restores the last selected camp',()=>{
    const g=match(side),p=g.player,f=g.forwardFlag,foe=opponent(g);
    at(p,f);updateFlags(g,5);
    Object.assign(p,{hp:0,respawnAt:0});
    assert.ok(selectSpawn(g,1)&&selectSpawn(g,2));
    g.actors=[p,foe];
    at(foe,f);
    updateFlags(g,4.99);
    assert.equal(g.spawnOptions[side].length,3);
    tick(g,1/60);
    assert.equal(f.owner,null);
    assert.equal(p.spawnChoice,1);
    assert.equal(distance(p,g.spawnOptions[side][1]),0);
    assert.equal(g.spawnOptions[side].length,2);
    updateFlags(g,5);
    assert.equal(g.spawnOptions[foe.team][2],f.spawn);
    assert.equal(g.spawnOptions[side].length,2);
  });
}

test('the fifth flag blocks a due respawn until a survivor neutralizes any flag',()=>{
  const g=match(),p=g.player,ally=g.actors[1],enemy=opponent(g);
  g.actors=[p,ally,enemy];
  for(const f of g.flags)Object.assign(f,{owner:'hostile',progress:1});
  Object.assign(g.flags[4],{owner:null,raising:'hostile',progress:.999});
  assert.equal(g.respawnBlocked('unit'),false);
  at(enemy,g.flags[4]);
  Object.assign(p,{hp:0,respawnAt:0});
  tick(g,1/60);
  assert.equal(p.hp,0);
  assert.ok(g.respawnBlocked('unit'));
  assert.ok(!g.respawnBlocked('hostile'));
  assert.equal(g.status,'playing');
  assert.ok(selectSpawn(g,1));
  at(ally,g.flags[0]);
  ally.siteCall='A';
  g.coordinateAt=Infinity;
  advance(g,299);
  assert.equal(p.hp,0);
  advance(g,1);
  assert.equal(g.flags[0].owner,null);
  assert.equal(p.hp,100);
  assert.equal(distance(p,g.spawnOptions.unit[1]),0);
  assert.ok(!g.respawnBlocked('unit'));
  assert.equal(g.tickets.unit,100);
});

test('a locked wipe, zero tickets, and timeouts including a draw resolve once',()=>{
  const locked=match();
  for(const f of locked.flags)Object.assign(f,{owner:'unit',progress:1});
  for(const a of locked.actors)if(a.team==='hostile')Object.assign(a,{hp:0,respawnAt:0});
  tick(locked,1/60);
  assert.equal(locked.winner,'unit');
  assert.equal(locked.tickets.hostile,0);
  assert.equal(locked.status,'won');
  assert.ok(locked.remaining>239);
  const empty=match();
  empty.tickets.unit=0;
  tick(empty,1/60);
  assert.equal(empty.winner,'hostile');
  assert.equal(empty.status,'lost');
  for(const [unit,hostile,winner,status] of [[2,1,'unit','lost'],[1,2,'hostile','won'],[2,2,null,'draw']]){
    const g=match('hostile');
    g.time=239.99;
    g.tickets={unit,hostile};
    tick(g,.009);
    assert.equal(g.status,'playing');
    tick(g,1/60);
    tick(g,1/60);
    assert.equal(g.time,240);
    assert.equal(g.remaining,0);
    assert.equal(g.winner,winner);
    assert.equal(g.status,status);
    assert.equal(g.events.filter(e=>e.type===status).length,1);
    assert.ok(!g.events.some(e=>e.type==='beep'));
  }
});

test('both squads distribute over all lanes and can reach and capture every flag without player help',()=>{
  for(const team of teams){
    const g=match(team,1);
    for(const anchor of g.spawnOptions[team])for(const flag of g.flags)
      assert.ok(routeBetween(g,anchor,flag).length>0,anchor.name+' → '+flag.call);
    for(const a of g.actors)if(a.team!==team)a.hp=0;
    const bots=g.actors.filter(a=>a.team===team&&a.id);
    assert.equal(new Set(bots.map(a=>a.siteCall)).size,5);
    for(let i=0;i<40*30&&g.status==='playing';i++)tick(g,1/30);
    assert.equal(g.winner,team);
    assert.ok(g.flags.every(f=>f.owner===team));
    assert.equal(g.player.captures,0);
    assert.ok(bots.some(a=>Math.abs(a.y-g.flags[1].y)<.1&&a.captures>0));
  }
});
