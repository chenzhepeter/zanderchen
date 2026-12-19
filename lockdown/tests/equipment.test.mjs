import test from 'node:test';
import assert from 'node:assert/strict';
import { DOORWAYS, SOLIDS, UPPER, VARIANTS, surfaces } from '../tower.js';
import { smokeDensity, smokeGrowth, smokeOpacity, throughSmoke } from '../equipment.js';
import { SPAWN_DISTANCE, RESPAWN_TIME, WEAPONS, alive, createMatch, distance, equip, rayWorld, routeBetween, selectSpawn, selectWeapon, tick } from '../match.js';
import { createLiveMatch } from './match-fixture.mjs';

const dt=1/60;
function advance(game,seconds,input){
  for(let i=0;i<Math.round(seconds/dt);i++)tick(game,dt,input);
}
function fixture(){
  const game=createLiveMatch();
  const attacker=game.player, opponent=game.actors[5];
  Object.assign(attacker,{x:0,y:0,z:24,yaw:0});
  Object.assign(opponent,{x:0,y:0,z:21.1,yaw:Math.PI,next:Infinity,thinkAt:Infinity,checkKitAt:Infinity,target:null});
  opponent.post={x:opponent.x,y:opponent.y,z:opponent.z};
  game.actors=[attacker,opponent];
  return {game,attacker,opponent};
}

test('a defeated guard revives after eight seconds, at least fourteen meters from both devices',()=>{
  const {game,attacker,opponent}=fixture();
  opponent.hp=1;
  tick(game,dt,{fire:true,aim:true});
  assert.equal(opponent.hp,0);
  assert.equal(opponent.respawnAt,game.time+8);
  assert.equal(attacker.killCount,1);
  assert.equal(attacker.damageDealt,1);
  advance(game,RESPAWN_TIME.hostile-dt);
  assert.equal(opponent.hp,0);
  tick(game,dt);
  assert.equal(opponent.hp,100);
  assert.equal(opponent.life,1);
  assert.ok(game.sites.every(site=>distance(opponent,site)>=SPAWN_DISTANCE));
  assert.ok(opponent.shieldUntil>game.time);
});

test('both teams have two distinct, reachable respawn points per floor in every layout',()=>{
  assert.ok(SPAWN_DISTANCE>=14);
  for(const variant of VARIANTS){
    const game=createMatch(variant.id);
    const quadrant=({x,z})=>(x>0?'east':'west')+'-'+(z<-2?'north':'south');
    assert.deepEqual(game.sites.map(quadrant).sort(),['east-north','east-south']);
    for(const team of ['unit','hostile']){
      const points=game.spawnOptions[team],wing=team==='unit'?'west':'east';
      assert.deepEqual(points.map(p=>p.y),[0,0,UPPER,UPPER]);
      // The two reserve keys switch north and south with the objectives.
      assert.deepEqual([points[0],points[2]].map(quadrant).sort(),[wing+'-north',wing+'-south']);
      assert.equal(new Set(points.map(p=>p.name)).size,4);
      for(const p of points){
        assert.ok(team==='unit'?p.x<0:p.x>0);
        assert.ok(surfaces(p.x,p.z).includes(p.y));
        assert.ok(points.every(other=>p===other||distance(p,other)>0));
        for(const site of game.sites){
          const label=variant.id+' '+p.name+' → '+site.call;
          assert.ok(distance(p,site)>=SPAWN_DISTANCE,label);
          assert.ok(routeBetween(game,p,site).length,label);
        }
      }
    }
  }
});

test('both squads can respawn together without overlapping or landing too close to either site',()=>{
  for(const variant of VARIANTS)for(const round of [1,2]){
    const game=createLiveMatch(variant.id,round);
    for(const a of game.actors)Object.assign(a,{hp:0,respawnAt:0});
    tick(game,dt);
    const arrivals=game.events.filter(e=>e.type==='respawn');
    assert.equal(arrivals.length,10);
    for(const {actor:a,index} of arrivals){
      assert.equal(a.life,1,variant.id);
      const point=game.spawnOptions[a.team][index];
      assert.equal(a.y,point.y);
      assert.ok(distance(a,point)<3.5);
      assert.ok(game.sites.every(site=>distance(a,site)>=SPAWN_DISTANCE),variant.id);
      assert.ok(game.actors.every(b=>b===a||distance(a,b)>1.1),variant.id);
      assert.ok(game.sites.every(site=>routeBetween(game,a,site).length),variant.id);
    }
  }
});

test('either side can preselect, switch and reuse all four respawn points without changing the timer',()=>{
  for(const variant of VARIANTS)for(const round of [1,2]){
    assert.equal(createMatch(variant.id,round,4).player.spawnChoice,0);
    for(let initial=0;initial<4;initial++){
      const game=createLiveMatch(variant.id,round,initial),p=game.player;
      game.actors=[p];
      const options=game.spawnOptions[p.team],next=(initial+1)%4;
      assert.equal(p.spawnChoice,initial);
      assert.equal(selectSpawn(game,next),false);
      for(const [life,index] of [initial,next,next].entries()){
        p.hp=0;p.respawnAt=game.time+RESPAWN_TIME[p.team];
        if(life===1){
          assert.ok(selectSpawn(game,next));
          for(const bad of [-1,4,1.5])assert.equal(selectSpawn(game,bad),false);
        }
        advance(game,RESPAWN_TIME[p.team]-dt);
        assert.equal(p.hp,0);
        tick(game,dt);
        assert.equal(p.hp,100);
        assert.equal(game.events.findLast(event=>event.type==='respawn').index,index);
        assert.equal(p.y,options[index].y);
        assert.ok(distance(p,options[index])<3.5);
        assert.ok(game.sites.every(site=>distance(p,site)>=SPAWN_DISTANCE));
      }
    }
  }
});

test('a lone NPC on either team picks the shortest open route to the last objective',()=>{
  for(const variant of VARIANTS)for(const round of [1,2])for(const completed of ['A','B']){
    const game=createLiveMatch(variant.id,round);
    const bot=game.actors.find(a=>a.team!==game.player.team);
    game.actors=[game.player,bot];
    game.player.hp=0;
    game.sites.find(site=>site.call===completed).secured=true;
    const target=game.sites.find(site=>!site.secured);
    const costs=game.spawnOptions[bot.team].map(p=>routeBetween(game,p,target).length);
    bot.hp=0;bot.respawnAt=dt;
    tick(game,dt);
    assert.equal(bot.hp,100);
    assert.equal(bot.siteCall,target.call);
    const chosen=game.events.find(e=>e.type==='respawn'&&e.actor===bot).index;
    assert.equal(costs[chosen],Math.min(...costs),variant.id+' '+bot.team+' → '+target.call);
  }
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
  assert.equal(soldiers.filter(a=>a.weapon===2).length,2);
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

test('sidearm has a short-range bonus that tapers off without changing critical damage',()=>{
  for(const [range,region,expected] of [[3,'chest',34],[7,'chest',31],[11,'chest',28],[3,'head',84]]){
    const {game,attacker,opponent}=fixture();
    Object.assign(attacker,{x:-2,z:5,pitch:Math.atan2((region==='head'?1.57:1.2)-1.64,range)});
    Object.assign(opponent,{x:-2,z:5-range,yaw:Math.PI});
    selectWeapon(game,1);
    game.time=attacker.next;
    tick(game,dt,{fire:true});
    const hit=game.events.find(e=>e.type==='shot');
    assert.equal(hit.region,region);
    assert.equal(hit.damage,expected);
  }
});

test('sidearm fires once every 14 simulation ticks while held',()=>{
  const {game,attacker}=fixture();
  game.actors=[attacker];
  selectWeapon(game,1);
  game.time=attacker.next;
  const frames=[];
  for(let i=0;i<60;i++){
    tick(game,dt,{fire:true});
    if(game.events.some(e=>e.type==='shot'))frames.push(i);
    game.events.length=0;
  }
  assert.deepEqual(frames,[0,14,28,42,56]);
});

test('held fire averages 8.4 ticks for the primary and 60 ticks for the sniper',()=>{
  for(const [weapon,count,period] of [[0,21,8.4],[2,5,60]]){
    const {game,attacker}=fixture();
    game.actors=[attacker];
    selectWeapon(game,weapon);
    advance(game,1);
    const frames=[];
    for(let i=0;i<=240&&frames.length<count;i++){
      tick(game,dt,{fire:true});
      if(game.events.some(e=>e.type==='shot'))frames.push(i);
      game.events.length=0;
    }
    assert.deepEqual(frames,Array.from({length:count},(_,i)=>Math.ceil(i*period)));
  }
});

test('a pause between bursts does not bank extra primary shots',()=>{
  const {game,attacker}=fixture();
  game.actors=[attacker];
  tick(game,dt,{fire:true});
  advance(game,1);
  advance(game,9*dt,{fire:true});
  assert.equal(attacker.ammo[0].rounds,WEAPONS[0].capacity-2);
  tick(game,dt,{fire:true});
  assert.equal(attacker.ammo[0].rounds,WEAPONS[0].capacity-3);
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

test('each team has one NPC sniper and NPC sniper shots are spaced apart',()=>{
  for(const variant of VARIANTS){
    for(let round=1;round<=5;round++){
      const deployed=createMatch(variant.id,round).actors.slice(1).filter(a=>a.loadout.primary===2);
      assert.deepEqual(deployed.map(a=>a.team).sort(),['hostile','unit']);
    }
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

for(const key of ['grenade','smoke']){
  const event=key==='grenade'?'blast':'fog';
  test(key+' travels further in free aim and samples visible range only once',()=>{
    function travel(range){
      const {game,attacker,opponent}=fixture();
      Object.assign(attacker,{x:-2,z:5});
      Object.assign(opponent,{x:-2,z:5-range});
      if(!range)game.actors=[attacker];
      assert.ok(equip(game,key));
      assert.equal(equip(game,key),false);
      assert.equal(attacker.kit[key],1);
      // Removing the original target cannot redirect an in-flight throw.
      game.actors=[attacker];
      advance(game,1.6);
      const end=game.events.find(e=>e.type===event);
      assert.equal(end.x,attacker.x);
      return attacker.z-end.z;
    }
    assert.ok(travel(0)>18);
    for(const range of [8,15,22]){
      const end=travel(range);
      if(key==='smoke')assert.ok(end<range&&end>range-3.75);
      else assert.ok(Math.abs(end-range)<1);
    }
  });

  test(key+' ignores friendlies, other floors, off-axis and obscured opponents',()=>{
    function launch(changes,obstruction){
      const {game,attacker,opponent}=fixture();
      Object.assign(attacker,{x:-2,z:5});
      Object.assign(opponent,{x:-2,z:-6},changes);
      if(obstruction==='smoke')game.smokes.push({x:-2,y:0,z:0,radius:3.75,born:-2,until:10});
      else if(obstruction)game.rays.push({x:-2,y:0,z:0,w:3,d:.1,h:3,kind:obstruction});
      assert.ok(equip(game,key));
      const {vx,vy,vz}=game.devices[0];
      return [vx,vy,vz];
    }
    const free=launch({hp:0});
    assert.notDeepEqual(launch({}),free);
    assert.deepEqual(launch({team:'unit'}),free);
    assert.deepEqual(launch({y:UPPER}),free);
    assert.deepEqual(launch({x:0}),free);
    for(const blocker of ['glass','wall','smoke'])assert.deepEqual(launch({},blocker),free);
  });

  test('NPC '+key+' range follows the current opponent even beyond the old limit',()=>{
    for(const range of [8,20]){
      const {game,attacker,opponent}=fixture();
      game.seed=1;
      Object.assign(attacker,{x:-2,z:5-range});
      Object.assign(opponent,{x:-2,z:5,target:attacker,checkKitAt:0,hp:50,kit:{[key]:1}});
      tick(game,dt);
      assert.equal(game.devices[0]?.key,key);
      advance(game,1.6);
      const end=game.events.find(e=>e.type===event);
      const gap=end.z-attacker.z;
      if(key==='grenade')assert.ok(Math.abs(gap)<1);
      else assert.ok(gap>0&&gap<3.75);
    }
  });
}

test('a throw cannot spawn inside a wall or spend a charge on rejection',()=>{
  const {game,attacker}=fixture();
  Object.assign(attacker,{x:-13.53,z:5,yaw:Math.PI/2});
  assert.equal(equip(game,'smoke'),false);
  assert.equal(attacker.kit.smoke,2);
  assert.equal(attacker.equipAt,0);
  assert.equal(game.devices.length,0);
  assert.equal(game.events.at(-1).type,'notice');
});

test('a glancing collision reflects only the blocked axis and an overhead hit falls back',()=>{
  for(const ceiling of [false,true]){
    const {game,attacker}=fixture();
    game.actors=[attacker];
    Object.assign(attacker,ceiling?{x:18,z:9,pitch:1.3}:{x:-9,z:5,yaw:-1.3});
    assert.ok(equip(game,'smoke'));
    const d=game.devices[0];
    advance(game,.3);
    assert.ok(d.vz<0);
    if(ceiling)assert.ok(d.vy<0&&d.y<UPPER);
    else assert.ok(d.vx>0&&d.x>-13);
  }
});

test('smoke expands to block sight and clears after its lifetime',()=>{
  const {game,attacker}=fixture();
  assert.ok(equip(game,'smoke'));
  assert.equal(attacker.kit.smoke,1);
  advance(game,2);
  assert.equal(game.smokes.length,1);
  const {x,y,z,born,until,radius}=game.smokes[0];
  assert.equal(radius,4);
  assert.ok(Math.abs(until-born-13)<1e-6);
  assert.ok(throughSmoke(game,[x-5,y+1.5,z],[x+5,y+1.5,z]));
  assert.ok(throughSmoke(game,[x-5,y+1.08,z+3.95],[x+5,y+1.08,z+3.95]));
  assert.ok(!throughSmoke(game,[x-5,y+1.08,z+4.05],[x+5,y+1.08,z+4.05]));
  assert.ok(!throughSmoke(game,[x-5,y+5.7,z],[x+5,y+5.7,z]));
  advance(game,11);
  assert.ok(throughSmoke(game,[x-5,y+1.5,z],[x+5,y+1.5,z]));
  advance(game,1.3);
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

test('each team can deploy four of each defense, and a rejected fifth costs nothing',()=>{
  const game=createLiveMatch('server',2);
  const guards=game.actors.filter(a=>a.team==='hostile');
  const attacker=game.actors.find(a=>a.team==='unit');
  for(const key of ['decoy','trip','wedge']){
    game.time+=1; // Clear the previous placement cooldown for all team members.
    for(const [i,actor] of [...guards,attacker].entries()){
      game.player=actor;
      game.actors=[actor];
      const door=DOORWAYS[i];
      Object.assign(actor,key==='wedge'?{x:door.x+1.85,y:door.y,z:door.z}:{x:0,y:0,z:24,yaw:0});
      actor.kit[key]=1;
      assert.equal(equip(game,key),i!==4);
      assert.equal(actor.kit[key],i===4?1:0);
      if(i===4)assert.match(game.events.at(-1).label,/已达上限.*4/);
    }
    const placed=key==='wedge'?game.wedges:game.devices.filter(d=>d.key===key);
    assert.equal(placed.filter(d=>d.owner.team==='hostile').length,4);
    assert.equal(placed.filter(d=>d.owner.team==='unit').length,1);
  }
});

test('a trap placed mid-round lasts exactly 90 seconds and expires silently',()=>{
  for(const key of ['decoy','trip']){
    const {game,attacker}=fixture();
    game.actors=[attacker];
    advance(game,10);
    assert.ok(equip(game,key));
    advance(game,90-dt);
    assert.equal(game.devices.length,1);
    tick(game,dt);
    assert.equal(game.devices.length,0);
    assert.ok(!game.events.some(e=>e.type==='blast'));
  }
});

// The defending player places a real device. Then exercise the attacking
// player's normal fire controls, including the weapon's aim and spread.
function shootingLane(key='decoy'){
  const {game,attacker,opponent}=fixture();
  game.player=opponent;
  Object.assign(opponent,{x:0,y:0,z:20,yaw:0});
  opponent.kit[key]=1;
  assert.ok(equip(game,key));
  const device=game.devices[0];
  game.player=attacker;
  game.actors=[attacker];
  game.time=1;
  attacker.pitch=Math.atan2(.13-1.64,attacker.z-device.z);
  return {game,attacker,opponent,device};
}

function fireAtTrap(game){
  advance(game,Math.max(0,game.player.next-game.time));
  tick(game,dt,{fire:true,aim:true});
}

test('each gun takes three hits to clear either hostile trap without blast or damage credit',()=>{
  for(const key of ['trip','decoy'])for(const weapon of [0,1,2]){
    const {game,attacker,device}=shootingLane(key);
    attacker.weapon=weapon;
    const magazine=attacker.ammo[weapon],before=magazine.rounds;
    const expiry=device.until;
    for(let hit=1;hit<=3;hit++){
      fireAtTrap(game);
      assert.equal(magazine.rounds,before-hit);
      assert.equal(device.hitsLeft,3-hit);
      assert.equal(device.until,expiry);
      assert.equal(game.devices.includes(device),hit<3);
    }
    assert.deepEqual(game.events.filter(e=>e.type==='trapHit').map(e=>[e.key,e.remaining,e.total]),
      [[key,2,3],[key,1,3]]);
    assert.equal(game.events.filter(e=>e.type==='trapBroken').length,1);
    assert.equal(game.devices.length,0);
    const [event]=game.events.filter(e=>e.type==='trapBroken');
    assert.equal(event.actor,attacker);
    assert.equal(event.key,key);
    assert.equal(event.z,device.z);
    const shot=game.events.find(e=>e.type==='shot');
    assert.equal(shot.hit,false);
    assert.equal(shot.surface,null);
    assert.equal(shot.normal,null);
    assert.ok(Math.abs(shot.to[2]-device.z)<.18);
    assert.equal(attacker.damageDealt,0);
    assert.ok(!game.events.some(e=>e.type==='blast'));
    game.events.length=0;
    Object.assign(attacker,{x:device.x,y:device.y,z:device.z});
    advance(game,2);
    assert.ok(!game.events.some(e=>e.type==='blast'||e.type==='decoy'));
    assert.equal(attacker.hp,100);
  }
});

test('both types of damaged traps remain armed until the final hit',()=>{
  for(const key of ['trip','decoy']){
    const {game,attacker,device}=shootingLane(key);
    fireAtTrap(game);
    fireAtTrap(game);
    assert.equal(device.hitsLeft,1);
    Object.assign(attacker,{x:device.x,y:device.y,z:device.z});
    tick(game,dt);
    assert.ok(attacker.hp<100);
    assert.equal(game.events.filter(e=>e.type==='blast'&&e.key===key).length,1);
    assert.ok(!game.events.some(e=>e.type==='trapBroken'));
    assert.ok(!game.devices.includes(device));
  }
});

test('a teammate can finish a partially cleared trap after a pause',()=>{
  const {game,attacker,device}=shootingLane('trip');
  fireAtTrap(game);
  fireAtTrap(game);
  advance(game,2);
  const bot=createLiveMatch('server').actors[1];
  Object.assign(bot,{x:0,y:0,z:24,yaw:0,thinkAt:0,checkKitAt:Infinity});
  attacker.x=4;
  game.actors.push(bot);
  game.seed=0;
  advance(game,.7);
  assert.ok(!game.devices.includes(device));
  const hits=game.events.filter(e=>e.type==='trapHit'||e.type==='trapBroken');
  assert.deepEqual(hits.map(e=>[e.actor.id,e.remaining]),[[0,2],[0,1],[bot.id,0]]);
  assert.equal(bot.ammo[0].rounds,WEAPONS[0].capacity-1);
});

test('shooting a wire, a friendly trap or a thrown item does not clear it',()=>{
  for(const scenario of ['wire','friendly','grenade','smoke','defender']){
    const {game,attacker,device}=shootingLane('trip');
    if(scenario==='wire'){
      attacker.x=device.x+1;
      attacker.pitch=Math.atan2(.29-1.64,attacker.z-device.z);
    }
    if(scenario==='friendly')device.owner=attacker;
    if(scenario==='defender')attacker.team='hostile';
    if(scenario==='grenade'||scenario==='smoke')
      Object.assign(device,{key:scenario,vx:0,vy:0,vz:0,y:.13});
    tick(game,dt,{fire:true});
    assert.ok(game.events.some(e=>e.type==='shot'));
    assert.ok(game.devices.includes(device),scenario);
    assert.equal(device.hitsLeft,3,scenario);
    assert.ok(!game.events.some(e=>e.type==='trapHit'||e.type==='trapBroken'));
  }
});

test('clearing an unarmed trap immediately frees a deployment slot for its team',()=>{
  const {game,attacker,opponent,device}=shootingLane();
  game.time=0;
  const placeAt=x=>{
    game.player=opponent;
    Object.assign(opponent,{x,equipAt:0});
    opponent.kit.decoy=1;
    const placed=equip(game,'decoy');
    game.player=attacker;
    return placed;
  };
  for(const x of [1,2,3])assert.ok(placeAt(x));
  assert.equal(placeAt(4),false);
  fireAtTrap(game);
  fireAtTrap(game);
  assert.equal(placeAt(4),false);
  fireAtTrap(game);
  assert.ok(game.time<device.armAt);
  assert.equal(game.devices.length,3);
  assert.ok(!game.devices.includes(device));
  assert.ok(placeAt(4));
  assert.equal(game.devices.length,4);
});

test('a shot stops at the first solid, enemy or device and only breaks glass in front',()=>{
  for(const scenario of ['wall','guard','devices','glass']){
    const {game,attacker,opponent,device}=shootingLane();
    if(scenario==='wall'||scenario==='glass'){
      for(const z of [21.5,device.z-.3]){
        const obstacle={kind:scenario,x:0,y:0,z,w:2,h:2,d:.05};
        game.rays.push(obstacle);game.solids.push(obstacle);
      }
    }else if(scenario==='guard'){
      opponent.z=attacker.z-1.4;
      game.actors.push(opponent);
    }else{
      game.devices.unshift({...device,z:device.z-.27,serial:game.nextObject++});
    }
    tick(game,dt,{fire:true});
    const hit=scenario==='devices'||scenario==='glass';
    assert.equal(device.hitsLeft,hit?2:3,scenario);
    assert.equal(game.events.filter(e=>e.type==='trapHit').length,hit?1:0);
    assert.equal(game.brokenGlass.size,scenario==='glass'?1:0);
    if(scenario==='glass')assert.equal([...game.brokenGlass][0].z,21.5);
    if(scenario==='devices')assert.equal(game.devices[0].hitsLeft,3);
    if(scenario==='guard')assert.ok(opponent.hp<100);
  }
});

test('an attacker needs a close, clear view and reaction time to shoot, and prioritizes enemies',()=>{
  for(const scenario of ['visible','smoke','behind','enemy','lost sight','far','peripheral']){
    const {game,attacker,opponent,device}=shootingLane('trip');
    const bot=createLiveMatch('server').actors[1];
    game.actors=[attacker,bot];
    game.seed=0; // First detection roll is below even the scout's 30% chance.
    Object.assign(bot,{x:attacker.x,y:0,z:attacker.z,yaw:scenario==='behind'?Math.PI:0,thinkAt:0});
    if(scenario==='far')bot.z=device.z+6.5;
    if(scenario==='peripheral')bot.yaw=.73;
    attacker.x=4;
    const smoke=()=>game.smokes.push({x:device.x,y:0,z:device.z,born:0,until:10,radius:3});
    if(scenario==='smoke')smoke();
    if(scenario==='enemy')game.actors.push(opponent);
    tick(game,dt);
    assert.equal(bot.trapTarget,scenario==='visible'||scenario==='lost sight'?device:null,scenario);
    if(scenario==='enemy')assert.equal(bot.target,opponent);
    if(!bot.trapTarget)continue;
    advance(game,.55);
    assert.ok(!game.events.some(e=>e.type==='shot'));
    if(scenario==='lost sight')smoke();
    advance(game,.12);
    assert.ok(!game.events.some(e=>e.type==='trapBroken'));
    assert.equal(game.events.some(e=>e.type==='trapHit'&&e.actor===bot),scenario==='visible',scenario);
    if(scenario==='visible')assert.equal(bot.ammo[0].rounds,WEAPONS[0].capacity-1);
  }
});

test('NPCs check each visible trap once per life and an observant teammate can notice one a scout missed',()=>{
  const {game,attacker,device}=shootingLane('trip');
  const [,scout,observer]=createLiveMatch('server').actors;
  attacker.x=4;
  const check=(bot,seed)=>{
    game.actors=[attacker,bot];
    Object.assign(bot,{x:0,y:0,z:24,yaw:0,thinkAt:0});
    game.seed=seed;
    tick(game,dt);
    return bot.trapTarget;
  };
  // The same roll (~0.51) is outside Jax's range and inside Reed's.
  assert.equal(check(scout,700),null);
  assert.equal(check(scout,0),null);
  assert.equal(check(observer,700),device);
  scout.hp=0;scout.respawnAt=game.time;
  game.actors=[attacker,scout];
  tick(game,dt);
  assert.ok(scout.hp>0);
  assert.equal(check(scout,0),device);
});

test('a grenade has a fuse and detonates once',()=>{
  const {game}=fixture();
  assert.ok(equip(game,'grenade'));
  advance(game,.8);
  assert.equal(game.events.filter(e=>e.type==='blast').length,0);
  advance(game,1);
  assert.equal(game.devices.length,0);
  assert.equal(game.events.filter(e=>e.type==='blast').length,1);
});

test('grenade damage falls off within the expanded area and stops outside it',()=>{
  for(const [distance,expected] of [[1,65],[7.6,19],[7.8,0]]){
    const {game,attacker,opponent}=fixture();
    Object.assign(opponent,{x:0,y:0,z:24});
    game.devices.push({key:'grenade',x:0,y:.42,z:24-distance,vx:0,vy:0,vz:0,until:0,owner:attacker});
    tick(game,dt);
    assert.equal(100-opponent.hp,expected);
    assert.equal(attacker.hp,100);
  }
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
  advance(game,90-dt);
  assert.equal(game.wedges.length,1);
  tick(game,dt);
  assert.equal(game.wedges.length,0);
  assert.equal(game.nav.fields.size,0);
  assert.deepEqual(routeBetween(game,attacker,farSide),open);
});

test('an autonomous teammate takes another doorway around an active brace',()=>{
  const game=createLiveMatch();
  const p=game.player,door=DOORWAYS[0],goal=game.sites[0];
  const ally=game.actors.find(a=>a!==p&&a.team===p.team&&a.siteCall===goal.call&&a.y===goal.y);
  assert.ok(ally);
  game.actors=[p,ally];
  Object.assign(p,{x:door.x+1.85,y:door.y,z:door.z,yaw:-Math.PI/2});
  Object.assign(ally,{x:door.x-2.3,y:door.y,z:door.z+.15});
  assert.ok(equip(game,'wedge'));
  const start=distance(ally,goal);
  let crossing=null;
  for(let i=0;i<8*60;i++){
    tick(game,dt);
    if(crossing===null&&ally.x>door.x)crossing=ally.z;
  }
  assert.equal(game.wedges.length,1);
  assert.ok(crossing!==null&&Math.abs(crossing-door.z)>door.d/2);
  assert.ok(ally.x>door.x&&distance(ally,goal)<start-10);
});
