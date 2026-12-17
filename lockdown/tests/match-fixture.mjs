import assert from 'node:assert/strict';
import { createMatch, distance, tick } from '../match.js';

// Keep the random opening split and combat decisions repeatable in scenarios
// that compare runs or rely on a specific sequence of NPC movements.
export function createOpeningMatch(variantId,round,spawnChoice,seed=913){
  return createMatch(variantId,round,spawnChoice,{seed});
}

// Combat fixtures set exact positions, contacts and deadlines at live time zero.
export function createLiveMatch(variantId,round,spawnChoice){
  return createMatch(variantId,round,spawnChoice,{prepTime:0,seed:913});
}

export function verifyUnopposedAttack(id,seconds){
  const g=createOpeningMatch(id,2);
  const team=g.actors.filter(a=>a.team==='unit');
  g.player.hp=0;
  g.actors=[g.player,...team];
  const lanes=g.variant.approaches??g.map.APPROACHES;
  const upper=p=>p.y>g.map.UPPER/2;
  const pending=new Map();
  for(const a of team){
    // A bot entering from the other deck goes directly to its objective.
    const lane=lanes[a.openingSlot];
    assert.equal(a.via,upper(lane)===upper(a)?lane:null,id);
    if(a.via)pending.set(a,a.via);
  }
  const targets=[...pending.values()];
  assert.ok(new Set(targets.map(p=>p.x+','+p.z)).size>=4,id);
  assert.equal(new Set(targets.map(upper)).size,2,id);
  for(let i=0;i<seconds*60&&g.status==='playing';i++){
    tick(g,1/60);
    for(const [a,lane] of pending)if(distance(a,lane)<1.6)pending.delete(a);
  }
  assert.equal(pending.size,0,id);
  assert.equal(g.winner,'unit',id);
  assert.ok(g.sites.every(site=>site.securedBy>0),id);
}
