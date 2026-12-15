import test from 'node:test';
import assert from 'node:assert/strict';
import { DOORWAYS, SOLIDS, UPPER, VARIANTS } from '../tower.js';
import { smokeDensity, smokeGrowth, smokeOpacity, throughSmoke } from '../equipment.js';
import { GUARD_SPAWN_DISTANCE, RESPAWN_TIME, WEAPONS, alive, createMatch, distance, equip, rayWorld, routeBetween, selectSpawn, selectWeapon, setOrder, tick } from '../match.js';

const dt=1/60;
function advance(game,seconds,input){
  for(let i=0;i<Math.round(seconds/dt);i++)tick(game,dt,input);
}
function fixture(){
  const game=createMatch();
  const attacker=game.player, opponent=game.actors[5];
  Object.assign(attacker,{x:0,y:0,z:24});
  Object.assign(opponent,{x:0,y:0,z:21.1,next:Infinity,thinkAt:Infinity,checkKitAt:Infinity,target:null});
  opponent.post={x:opponent.x,y:opponent.y,z:opponent.z};
  game.actors=[attacker,opponent];
  return {game,attacker,opponent};
}

test('a defeated guard revives after ten seconds, at least fourteen meters from both devices',()=>{
  const {game,attacker,opponent}=fixture();
  opponent.hp=1;
  tick(game,dt,{fire:true,aim:true});
  assert.equal(opponent.hp,0);
  assert.equal(opponent.respawnAt,game.time+10);
  assert.equal(attacker.killCount,1);
  assert.equal(attacker.damageDealt,1);
  advance(game,RESPAWN_TIME.hostile-dt);
  assert.equal(opponent.hp,0);
  tick(game,dt);
  assert.equal(opponent.hp,100);
  assert.equal(opponent.life,1);
  assert.ok(game.sites.every(site=>distance(opponent,site)>=GUARD_SPAWN_DISTANCE));
  assert.ok(opponent.shieldUntil>game.time);
});

test('each layout places sites and both teams’ spawn options in the requested quadrants',()=>{
  for(const variant of VARIANTS){
    const game=createMatch(variant.id);
    const quadrant=({x,z})=>(x>0?'east':'west')+'-'+(z<-2?'north':'south');
    assert.deepEqual(game.sites.map(quadrant),['east-north','east-south']);
    assert.deepEqual(game.spawnOptions.hostile.map(quadrant),['east-south','east-north']);
    assert.deepEqual(game.spawnOptions.unit.map(quadrant),['west-south','west-north']);
  }
});

test('all layouts can respawn five guards away from both sites',()=>{
  for(const variant of VARIANTS){
    const game=createMatch(variant.id);
    const guards=game.actors.filter(a=>a.team==='hostile');
    assert.deepEqual(game.spawnOptions.hostile.map(p=>p.y),[0,UPPER]);
    for(const p of game.spawnOptions.hostile){
      assert.ok(game.sites.every(site=>distance(p,site)>=GUARD_SPAWN_DISTANCE),variant.id);
    }
    for(const a of guards)Object.assign(a,{hp:0,respawnAt:0});
    tick(game,dt);
    for(const a of guards){
      assert.equal(a.life,1,variant.id);
      assert.ok(game.sites.every(site=>distance(a,site)>=GUARD_SPAWN_DISTANCE),variant.id);
      assert.ok(guards.every(b=>b===a||distance(a,b)>1.1),variant.id);
      assert.ok(game.sites.every(site=>routeBetween(game,a,site).length),variant.id);
    }
  }
});

test('either side can choose a spawn on another floor and reuse it on a later death',()=>{
  for(const round of [1,2]){
    const game=createMatch('archive',round,2),p=game.player;
    game.actors=[p];
    const options=game.spawnOptions[p.team];
    assert.deepEqual(options.map(p=>p.y),[0,UPPER]);
    assert.equal(p.spawnChoice,0);
    assert.equal(selectSpawn(game,1),false);
    for(const change of [true,false]){
      p.hp=0;p.respawnAt=game.time+RESPAWN_TIME[p.team];
      if(change){
        assert.ok(selectSpawn(game,1));
        assert.equal(selectSpawn(game,2),false);
      }
      advance(game,RESPAWN_TIME[p.team]-dt);
      assert.equal(p.hp,0);
      tick(game,dt);
      assert.equal(p.hp,100);
      assert.equal(game.events.findLast(event=>event.type==='respawn').index,1);
      assert.equal(p.y,UPPER);
      assert.ok(distance(p,options[1])<3.5);
    }
  }
});

test('an attacking bot changes reinforcements when the remaining device changes',()=>{
  const chosen=[];
  for(const completed of ['A','B']){
    const game=createMatch('server',2);
    const bot=game.actors.find(a=>a.team==='unit');
    game.actors=[game.player,bot];
    game.sites.find(site=>site.call===completed).secured=true;
    bot.hp=0;bot.respawnAt=dt;
    tick(game,dt);
    assert.equal(bot.hp,100);
    assert.notEqual(bot.siteCall,completed);
    chosen.push(game.events.find(event=>event.type==='respawn').index);
  }
  assert.deepEqual(chosen,[1,0]);
});

test('team wipe does not cut off the five-second player respawn and equipment refresh',()=>{
  const {game,attacker,opponent}=fixture();
  attacker.hp=1;
  attacker.kit.smoke=0;
  Object.assign(opponent,{next:0,readyAt:0,target:attacker});
  tick(game,dt);
  assert.equal(attacker.hp,0);
  assert.equal(attacker.killer,opponent);
  assert.equal(game.status,'playing');
  opponent.next=Infinity;
  assert.equal(attacker.respawnAt,game.time+5);
  advance(game,RESPAWN_TIME.unit-dt);
  assert.equal(attacker.hp,0);
  tick(game,dt);
  assert.equal(attacker.hp,100);
  assert.equal(attacker.kit.smoke,2);
  assert.equal(attacker.killer,null);
  assert.equal(attacker.deathCount,1);
  assert.ok(game.actors.some(a=>a.team==='unit'&&alive(a)));
});

test('the player starts with a submachine gun and can select all three weapons',()=>{
  const game=createMatch('archive');
  const p=game.player;
  assert.equal(p.weapon,0);
  assert.equal(p.ammo[2].rounds,WEAPONS[2].capacity);
  selectWeapon(game,2);
  assert.equal(p.weapon,2);
  selectWeapon(game,1);
  assert.equal(p.weapon,1);
  selectWeapon(game,0);
  assert.equal(p.weapon,0);
  const soldiers=game.actors.slice(1);
  assert.ok(soldiers.filter(a=>a.weapon===2).length<=1);
  assert.ok(soldiers.some(a=>a.weapon===0));
  assert.ok(soldiers.every(a=>a.kit.grenade&&a.kit.smoke));
  const [a,b]=soldiers;
  a.kit.smoke=0;
  assert.ok(b.kit.smoke>0);
});

test('shots use distinct damage for six body regions, including limbs and feet',()=>{
  const targets=[
    ['head',0,1.56,100],['chest',0,1.20,34],['abdomen',0,.88,29],
    ['arm',.27,1.18,22],['leg',.11,.40,18],['foot',.11,.03,13],
  ];
  for(const [region,offset,height,damage] of targets){
    const {game,attacker,opponent}=fixture();
    Object.assign(opponent,{yaw:Math.PI/2,hp:150});
    Object.assign(attacker,{x:3.1,z:opponent.z+offset,yaw:-Math.PI/2,pitch:Math.atan2(height-1.64,3.1)});
    tick(game,dt,{fire:true,aim:true});
    const hit=game.events.find(e=>e.type==='shot');
    assert.equal(hit.region,region);
    assert.equal(hit.damage,damage,region);
    assert.equal(opponent.hp,150-damage,region);
  }
});

test('the player can drop an opponent with a sniper chest hit, including against crouching targets',()=>{
  for(const crouch of [false,true]){
    const {game,attacker,opponent}=fixture();
    opponent.crouch=crouch;
    selectWeapon(game,2);
    attacker.pitch=Math.atan2((crouch?.87:1.19)-1.64,attacker.z-opponent.z);
    game.time=attacker.next;
    tick(game,dt,{fire:true,aim:true});
    assert.equal(opponent.hp,0);
    assert.equal(game.events.find(e=>e.type==='shot').region,'chest');
  }
});

test('sniper loadouts are limited and NPC sniper shots are spaced apart',()=>{
  for(const variant of VARIANTS){
    const deployed=Array.from({length:5},(_,i)=>createMatch(variant.id,i+1).actors.slice(1)
      .filter(a=>a.loadout.primary===2).length);
    assert.ok(deployed.every(count=>count<=1));
    assert.equal(deployed.reduce((total,count)=>total+count,0),3);
  }
  const {game,attacker,opponent}=fixture();
  Object.assign(attacker,{hp:1000,z:4});
  Object.assign(opponent,{x:0,z:-10,weapon:2,loadout:{...opponent.loadout,primary:2},next:0,readyAt:0,target:attacker});
  opponent.post={x:opponent.x,y:opponent.y,z:opponent.z};
  const times=[];
  for(let i=0;i<8*60;i++){
    tick(game,dt);
    if(game.events.some(e=>e.type==='shot'&&e.actor===opponent&&e.weapon===2))times.push(game.time);
    game.events.length=0;
  }
  assert.ok(times.length>=2);
  assert.ok(times.slice(1).every((time,i)=>time-times[i]>=2.4));
  attacker.z=-6;
  advance(game,3);
  assert.equal(opponent.weapon,1);
  assert.ok(game.events.some(e=>e.type==='shot'&&e.actor===opponent&&e.weapon===1));
});

test('a live round penetrates and shatters an indoor pane only once',()=>{
  const {game,attacker,opponent}=fixture();
  const pane=SOLIDS.find(b=>b.kind==='glass'&&b.x===13&&b.z>15&&b.z<17);
  Object.assign(attacker,{x:11.7,y:UPPER,z:pane.z,yaw:Math.PI/2,pitch:-.12});
  Object.assign(opponent,{x:15.3,y:UPPER,z:pane.z});
  opponent.post={x:opponent.x,y:opponent.y,z:opponent.z};
  const nav=game.nav;
  routeBetween(game,attacker,opponent);
  assert.ok(nav.fields.size);
  tick(game,dt,{fire:true});
  const impacts=game.events.filter(e=>e.type==='glassBreak');
  assert.equal(impacts.length,1);
  assert.equal(impacts[0].pane,pane);
  assert.ok(game.brokenGlass.has(pane));
  assert.ok(!game.solids.includes(pane));
  assert.notEqual(game.nav,nav);
  // A reacting NPC may have already requested fresh fields in this tick.
  for(const [id,cost] of nav.fields)assert.notEqual(game.nav.fields.get(id),cost);
  assert.equal(game.nav.nodes[0],nav.nodes[0]);
  const shot=game.events.find(e=>e.type==='shot');
  assert.equal(shot.surface,null);
  assert.equal(shot.normal,null);
  assert.ok(opponent.hp<100);
  assert.equal(attacker.damageDealt,100-opponent.hp);
  advance(game,.25,{fire:true});
  assert.equal(game.events.filter(e=>e.type==='glassBreak').length,1);
  assert.ok(!createMatch().brokenGlass.has(pane));
});

test('world impacts include the visible endpoint, surface and outward normal',()=>{
  for(const [yaw,pitch,surface,normal] of [
    [Math.PI,0,'wall',[0,0,-1]],
    [0,-1.25,'floor',[0,1,0]],
  ]){
    const {game,attacker}=fixture();
    game.actors=[attacker];
    Object.assign(attacker,{yaw,pitch});
    tick(game,dt,{fire:true});
    const shot=game.events.find(e=>e.type==='shot');
    assert.equal(shot.surface,surface);
    assert.deepEqual(shot.normal,normal);
    if(surface==='floor')assert.ok(Math.abs(shot.to[1])<1e-6);
  }
});

test('a solid frame stops a round before it can shatter the neighboring pane',()=>{
  const {game,attacker,opponent}=fixture();
  const frame=SOLIDS.find(b=>b.kind==='frame'&&b.x===13&&b.z>15&&b.z<19&&b.h>3);
  Object.assign(attacker,{x:11.7,y:UPPER,z:frame.z,yaw:Math.PI/2,pitch:-.12});
  Object.assign(opponent,{x:16,y:UPPER,z:frame.z});
  opponent.post={x:opponent.x,y:opponent.y,z:opponent.z};
  tick(game,dt,{fire:true});
  assert.equal(opponent.hp,100);
  assert.equal(game.brokenGlass.size,0);
});

test('smoke expands to block sight and clears after its lifetime',()=>{
  const {game,attacker}=fixture();
  assert.ok(equip(game,'smoke'));
  assert.equal(attacker.kit.smoke,1);
  advance(game,2);
  assert.equal(game.smokes.length,1);
  const {x,y,z}=game.smokes[0];
  assert.ok(throughSmoke(game,[x-5,y+1.5,z],[x+5,y+1.5,z]));
  assert.ok(!throughSmoke(game,[x-5,y+5.7,z],[x+5,y+5.7,z]));
  advance(game,12);
  assert.equal(game.smokes.length,0);
});

test('smoke sight checks use the same growth and fade as overlapping visual clouds',()=>{
  const fog={x:0,y:0,z:0,born:0,until:10,radius:3.75};
  const game={time:0,smokes:[fog]};
  const from=[-5,1,2],to=[5,1,2];
  assert.equal(smokeGrowth(game,fog),.28);
  assert.equal(smokeOpacity(game,from,to),0);
  game.time=1;
  assert.equal(smokeGrowth(game,fog),1);
  assert.equal(throughSmoke(game,from,to),true);
  game.time=9.5;
  assert.equal(smokeOpacity(game,from,to),smokeDensity(game,fog));
  assert.equal(throughSmoke(game,from,to),false);
  game.smokes.push({...fog,born:8,until:18});
  assert.equal(smokeOpacity(game,from,to),1);
  assert.equal(throughSmoke(game,from,to),true);
});

for(const item of ['decoy','trip']){
  test(item+' arms, affects opposing actors and is consumed after triggering',()=>{
    const {game,attacker,opponent}=fixture();
    assert.ok(equip(game,item));
    const trap=game.devices[0];
    Object.assign(opponent,{x:trap.x,y:trap.y,z:trap.z});
    opponent.post={x:trap.x,y:trap.y,z:trap.z};
    advance(game,.3);
    assert.equal(opponent.hp,100);
    advance(game,.65);
    assert.ok(opponent.hp<100);
    assert.equal(attacker.kit[item],0);
    assert.equal(game.devices.length,0);
    assert.ok(game.events.some(e=>e.type==='blast'&&e.key===item));
  });
}

test('a grenade has a fuse and detonates once',()=>{
  const {game}=fixture();
  assert.ok(equip(game,'grenade'));
  advance(game,.8);
  assert.equal(game.events.filter(e=>e.type==='blast').length,0);
  advance(game,1);
  assert.equal(game.devices.length,0);
  assert.equal(game.events.filter(e=>e.type==='blast').length,1);
});

test('grenades reach opponents six meters away, with walls still blocking the blast',()=>{
  const {game,attacker,opponent}=fixture();
  Object.assign(opponent,{x:0,y:0,z:24});
  const behindWall={...opponent,id:6,x:-14,z:18};
  opponent.post={x:0,y:0,z:24};
  behindWall.post={x:-14,y:0,z:18};
  game.actors.push(behindWall);
  const burstAt=(x,z)=>({key:'grenade',x,y:.22,z,vx:0,vy:0,vz:0,until:0,owner:attacker});
  // The west partition is solid at z=18 between the blast and the second target.
  game.devices.push(burstAt(0,18),burstAt(-11,18));
  tick(game,dt);
  assert.ok(opponent.hp<100);
  assert.equal(behindWall.hp,100);
});

test('a doorway brace is a temporary collision and can be broken by gunfire',()=>{
  const {game,attacker}=fixture();
  game.actors=[attacker];
  const d=DOORWAYS[0];
  Object.assign(attacker,{x:d.x+1.85,y:d.y,z:d.z,yaw:-Math.PI/2,pitch:0});
  const from=[attacker.x,attacker.y+1.64,attacker.z],direction=[-1,0,0];
  const farSide={x:d.x-2.1,y:d.y,z:d.z};
  const open=routeBetween(game,attacker,farSide);
  const initial=game.nav;
  assert.ok(initial.fields.size);
  assert.ok(rayWorld(game,from,direction,4)>3.8);
  assert.ok(equip(game,'wedge'));
  assert.equal(game.nav.fields.size,0);
  assert.equal(game.nav.grid[0],initial.grid[0]);
  const other=createMatch();
  assert.equal(other.nav.fields.size,0);
  assert.deepEqual(routeBetween(other,attacker,farSide),open);
  assert.equal(game.wedges.length,1);
  assert.ok(rayWorld(game,from,direction,4)<2);
  const alternate=routeBetween(game,attacker,farSide);
  assert.ok(alternate.length>open.length);
  advance(game,1.02,{fire:true});
  assert.equal(game.wedges.length,0);
  assert.equal(game.nav.fields.size,0);
  assert.deepEqual(routeBetween(game,attacker,farSide),open);
  assert.ok(rayWorld(game,from,direction,4)>3.8);
  attacker.kit.wedge=1;
  assert.ok(equip(game,'wedge'));
  assert.deepEqual(routeBetween(game,attacker,farSide),alternate);
  advance(game,14.1);
  assert.equal(game.wedges.length,0);
  assert.equal(game.nav.fields.size,0);
  assert.deepEqual(routeBetween(game,attacker,farSide),open);
});

test('a following teammate takes another doorway around an active brace',()=>{
  const game=createMatch();
  const p=game.player, ally=game.actors[1], door=DOORWAYS[0];
  game.actors=[p,ally];
  Object.assign(p,{x:door.x+1.85,y:door.y,z:door.z,yaw:-Math.PI/2});
  Object.assign(ally,{x:door.x-2.3,y:door.y,z:door.z+.15});
  assert.ok(equip(game,'wedge'));
  setOrder(game,'follow');
  advance(game,8);
  assert.equal(game.wedges.length,1);
  assert.ok(ally.x>door.x&&distance(ally,p)<3);
});
