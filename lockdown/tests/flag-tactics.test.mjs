import test from 'node:test';
import assert from 'node:assert/strict';
import { createConquest } from '../match.js';
import { coordinateFlags } from '../conquest.js';

test('a flank squad stays on task across alarms, but releases respawns and regroups after losing home',()=>{
  for(const [team,home,away] of [['unit','A','D'],['hostile','D','A']]){
    const g=createConquest(1,0,{seed:913,playerSide:team});
    const bots=g.actors.filter(a=>a.team===team&&a!==g.player);
    for(const a of bots)a.siteCall='B';
    for(const f of g.flags){
      if(f.call===home||f.call===away)Object.assign(f,{owner:f.call==='A'?'unit':'hostile',progress:1});
      else f.contested=true;
    }
    // Make the long crossing an unattractive job without an explicit push.
    const coordinate=()=>coordinateFlags(g,(a,f)=>f.call===away?200+a.id:10);
    const raiders=()=>bots.filter(a=>a.siteCall===away);
    g.time=21;
    coordinate();
    const group=raiders();
    assert.equal(group.length,3);
    const reserves=bots.filter(a=>!a.perch&&!group.includes(a));
    assert.deepEqual(reserves.map(a=>a.siteCall).sort(),['B','C','E']);
    g.time+=2;
    group[0].life++;
    coordinate();
    assert.deepEqual(raiders(),group.slice(1));
    g.time+=2;
    g.flags.find(f=>f.call===home).owner=null;
    coordinate();
    assert.equal(raiders().length,0);
    assert.ok(bots.some(a=>a.siteCall===home));
  }
});
