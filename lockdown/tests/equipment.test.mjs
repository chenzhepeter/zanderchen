import test from 'node:test';
import assert from 'node:assert/strict';
import { DOORWAYS } from '../tower.js';
import { throughSmoke } from '../equipment.js';
import { RESPAWN_TIME, WEAPONS, alive, createMatch, distance, equip, rayWorld, routeBetween, selectWeapon, setOrder, tick } from '../match.js';

const dt=1/60;
function advance(game,seconds,input){
  for(let i=0;i<Math.round(seconds/dt);i++)tick(game,dt,input);
}
function fixture(primary=0){
  const game=createMatch('server',primary);
  const attacker=game.player, opponent=game.actors[5];
  Object.assign(opponent,{x:0,y:0,z:21.1,next:Infinity,thinkAt:Infinity,checkKitAt:Infinity,target:null});
  opponent.post={x:opponent.x,y:opponent.y,z:opponent.z};
  game.actors=[attacker,opponent];
  return {game,attacker,opponent};
}

test('a defeated guard revives exactly five seconds later, outside the immediate bomb site',()=>{
  const {game,attacker,opponent}=fixture(2);
  opponent.hp=1;
  tick(game,dt,{fire:true,aim:true});
  assert.equal(opponent.hp,0);
  assert.equal(opponent.respawnAt,game.time+RESPAWN_TIME);
  assert.equal(attacker.killCount,1);
  advance(game,RESPAWN_TIME-dt);
  assert.equal(opponent.hp,0);
  tick(game,dt);
  assert.equal(opponent.hp,100);
  assert.equal(opponent.life,1);
  assert.ok(Math.hypot(opponent.x-game.variant.bomb.x,opponent.z-game.variant.bomb.z)>7);
  assert.ok(opponent.shieldUntil>game.time);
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
  advance(game,RESPAWN_TIME-dt);
  assert.equal(attacker.hp,0);
  tick(game,dt);
  assert.equal(attacker.hp,100);
  assert.equal(attacker.kit.smoke,2);
  assert.equal(attacker.killer,null);
  assert.equal(attacker.deathCount,1);
  assert.ok(game.actors.some(a=>a.team==='unit'&&alive(a)));
});

test('each bot has its own equipment and a selected sniper keeps its sidearm',()=>{
  const game=createMatch('archive',2);
  const p=game.player;
  assert.equal(p.weapon,2);
  assert.equal(p.ammo[2].rounds,WEAPONS[2].capacity);
  selectWeapon(game,0);
  assert.equal(p.weapon,2);
  selectWeapon(game,1);
  assert.equal(p.weapon,1);
  selectWeapon(game,2);
  assert.equal(p.weapon,2);
  const soldiers=game.actors.slice(1);
  assert.ok(soldiers.some(a=>a.weapon===2));
  assert.ok(soldiers.some(a=>a.weapon===0));
  assert.ok(soldiers.every(a=>a.kit.grenade&&a.kit.smoke));
  const [a,b]=soldiers;
  a.kit.smoke=0;
  assert.ok(b.kit.smoke>0);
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
  assert.ok(rayWorld(game,from,direction,4)>3.8);
  assert.ok(equip(game,'wedge'));
  assert.equal(game.wedges.length,1);
  assert.ok(rayWorld(game,from,direction,4)<2);
  const alternate=routeBetween(game,attacker,farSide);
  assert.ok(alternate.length>open.length);
  advance(game,1.02,{fire:true});
  assert.equal(game.wedges.length,0);
  assert.ok(rayWorld(game,from,direction,4)>3.8);
  attacker.kit.wedge=1;
  assert.ok(equip(game,'wedge'));
  advance(game,14.1);
  assert.equal(game.wedges.length,0);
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
