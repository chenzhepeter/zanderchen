import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, tick } from '../match.js';
import { createLiveMatch } from './match-fixture.mjs';
import { VARIANTS } from '../tower.js';

test('ten named NPC slots persist across layouts and the player replaces only their captain',()=>{
  const names={unit:['Cole','Jax','Reed','Finn','Ash'],hostile:['大熊','阿猫','小白','闪电','石头']};
  const traits=new Set();
  for(const variant of VARIANTS)for(const round of [1,2]){
    const game=createMatch(variant.id,round);
    assert.equal(game.player.name,'你');
    assert.equal(game.player.profile.role,'玩家');
    assert.equal(game.player.slot,0);
    assert.equal(new Set(game.actors.map(a=>a.name)).size,10);
    for(const actor of game.actors.slice(1)){
      assert.equal(actor.name,names[actor.team][actor.slot]);
      assert.ok(actor.profile.trait&&actor.profile.role);
      traits.add(actor.profile.trait);
      assert.equal(actor.profile.role==='狙击手',actor.loadout.primary===2);
    }
  }
  assert.equal(traits.size,10);
});

test('both NPC specialists keep their identity and primary loadout after respawning',()=>{
  const game=createLiveMatch();
  const specialists=game.actors.filter(a=>a.profile.role==='狙击手');
  assert.deepEqual(specialists.map(a=>a.name),['Ash','阿猫']);
  const profiles=specialists.map(a=>a.profile);
  for(const a of specialists)Object.assign(a,{hp:0,respawnAt:0,weapon:1});
  tick(game,1/60);
  for(const [i,a] of specialists.entries()){
    assert.equal(a.life,1);
    assert.equal(a.profile,profiles[i]);
    assert.equal(a.name,profiles[i].name);
    assert.equal(a.weapon,2);
    assert.equal(a.kit.primary,2);
  }
});

test('different personalities change actual movement and contact memory',()=>{
  function travelSpeed(name){
    const game=createLiveMatch(),p=game.player,a=game.actors.find(a=>a.name===name);
    game.actors=[p,a];
    Object.assign(a,{x:p.x,y:p.y,z:p.z-4});
    tick(game,1/60);
    return a.stride;
  }
  assert.ok(travelSpeed('Jax')>travelSpeed('Reed'));

  function memory(name){
    const game=createLiveMatch(),p=game.player,a=game.actors.find(a=>a.name===name);
    game.actors=[p,a];
    Object.assign(a,{x:p.x,y:p.y,z:p.z-3,thinkAt:0});
    tick(game,1/60);
    assert.equal(a.target,p);
    return a.contact.until-game.time;
  }
  assert.ok(memory('阿猫')>memory('小白'));
});
