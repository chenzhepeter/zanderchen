import test from 'node:test';
import assert from 'node:assert/strict';
import { PREP_TIME, distance, tick } from '../match.js';
import { createLiveMatch, createOpeningMatch, verifyUnopposedAttack } from './match-fixture.mjs';
import { DEFUSE_TIME, ROUND_TIME, VARIANTS } from '../tower.js';

const dt=1/60;
function advance(game,seconds,input){
  for(let n=0;n<Math.round(seconds/dt);n++)tick(game,dt,input);
}
function place(a,{x,y,z}){
  Object.assign(a,{x,y,z,vx:0,vz:0});
}

test('an idle living player can leave both objectives to autonomous teammates in every layout',()=>{
  for(const {id} of VARIANTS){
    const game=createOpeningMatch(id),start={...game.player};
    game.actors=game.actors.filter(a=>a.team==='unit');
    advance(game,PREP_TIME);
    tick(game,dt);
    assert.equal(new Set(game.sites.map(s=>s.runner)).size,2);
    assert.ok(game.sites.every(s=>s.runner>0&&s.defuser===null&&s.hold===0));
    advance(game,36);
    assert.equal(game.status,'won',id);
    assert.ok(game.sites.every(s=>s.securedBy>0));
    assert.equal(distance(game.player,start),0);
    assert.equal(game.player.life,0);
  }
});

test('exhibition and archive teams can flank through both levels of the atrium',()=>{
  verifyUnopposedAttack('archive',45);
});

test('an interrupted hold can pass to another teammate without sharing progress',()=>{
  const game=createLiveMatch(),[p,a,b]=game.actors,site=game.sites[0];
  game.actors=[p,a,b];
  place(b,site);
  advance(game,1);
  assert.equal(site.defuser,b.id);
  assert.ok(site.hold>.9);
  b.hp=0;
  place(a,site);
  tick(game,dt);
  assert.equal(site.defuser,a.id);
  assert.equal(site.hold,dt);
  assert.ok(game.events.some(e=>e.type==='defuseInterrupted'&&e.actor===b));
  advance(game,DEFUSE_TIME);
  assert.equal(site.securedBy,a.id);
});

test('recent contact delays a new attempt but not the final seconds or an active hold',()=>{
  const game=createLiveMatch(),a=game.actors[2],site=game.sites[0];
  game.actors=[game.player,a];
  place(a,site);
  a.contact={...site,id:5,until:2};
  tick(game,dt);
  assert.equal(site.hold,0);
  a.contact=null;
  tick(game,dt);
  assert.equal(site.hold,dt);
  a.contact={...site,id:5,until:2};
  tick(game,dt);
  assert.equal(site.hold,dt*2);
  a.hitAt=game.time;
  tick(game,dt);
  assert.equal(site.hold,0);
  game.time=ROUND_TIME-10;
  a.contact.until=game.time+2;
  tick(game,dt);
  assert.equal(site.hold,dt);
});

test('both sides send a helper, preserve the other assignment and rotate after completion',()=>{
  const game=createLiveMatch(),p=game.player,[a,b]=game.sites;
  // Isolate coordination from fights. Four NPCs per team initially split 2:2.
  game.actors=game.actors.filter(bot=>bot===p||bot.slot>0);
  for(const bot of game.actors.slice(1)){
    Object.assign(bot,{thinkAt:Infinity,checkKitAt:Infinity,siteCall:game.sites[bot.slot%2].call});
  }
  const assigned=(team,site)=>game.actors.slice(1).filter(bot=>bot.team===team&&bot.siteCall===site.call);
  tick(game,dt);
  const runner=b.runner,responder=b.responder;
  place(p,a);
  for(const team of ['unit','hostile'])assert.equal(assigned(team,b).length,2);
  advance(game,1,{interact:true});
  for(const team of ['unit','hostile']){
    assert.equal(assigned(team,a).length,3);
    assert.equal(assigned(team,b).length,1);
  }
  assert.equal(b.runner,runner);
  assert.equal(b.responder,responder);
  advance(game,DEFUSE_TIME-1,{interact:true});
  assert.equal(a.securedBy,0);
  assert.equal(a.runner,null);
  assert.equal(a.responder,null);
  assert.ok(game.actors.slice(1).every(bot=>bot.siteCall===b.call));
});

test('a vacancy cannot pull the closest responder away from an active defuse',()=>{
  const game=createLiveMatch('server'),[a,b]=game.sites;
  const [near,far]=game.actors.filter(bot=>bot.team==='hostile');
  game.actors=[game.player,near,far];
  place(game.player,a);
  // The west guard also has the shortest route to the empty second site.
  place(near,{x:18,y:0,z:-25.5});
  place(far,{x:24,y:0,z:-30});
  for(const bot of [near,far])Object.assign(bot,{siteCall:'A',thinkAt:Infinity});
  Object.assign(a,{defuser:game.player.id,hold:1});
  tick(game,dt,{interact:true});
  assert.equal(a.responder,near.id);
  assert.equal(b.responder,far.id);
  assert.ok(near.sprinting);
  assert.ok(distance(near,a)<3);
  // The same guard slows down when the defuser is in view.
  near.thinkAt=0;
  tick(game,dt,{interact:true});
  assert.equal(near.target,game.player);
  assert.equal(near.sprinting,false);
});

test('an empty site takes precedence over reinforcing a busy site, including after losses',()=>{
  const game=createLiveMatch(),p=game.player,[a,b]=game.sites;
  game.actors=game.actors.filter(bot=>bot===p||bot.team==='hostile');
  for(const bot of game.actors.slice(1))Object.assign(bot,{thinkAt:Infinity,checkKitAt:Infinity});
  place(p,a);
  advance(game,.6,{interact:true});
  for(const bot of game.actors.slice(1))if(bot.siteCall===b.call)bot.hp=0;
  advance(game,.4,{interact:true});
  assert.ok(a.hold>.9);
  assert.ok(game.actors.some(bot=>bot.id===b.responder&&bot.siteCall===b.call&&bot.hp>0));
  assert.ok(game.actors.some(bot=>bot.id===a.responder&&bot.siteCall===a.call&&bot.hp>0));
  for(const bot of game.actors.slice(1))bot.hp=0;
  advance(game,1);
  assert.ok(game.sites.every(site=>site.responder===null));
});

function reinforcement(variant,round){
  const game=createLiveMatch(variant,round);
  const [bot,...others]=game.actors.filter(a=>a.team!==game.player.team);
  game.actors=[game.player,bot];
  game.player.hp=0;
  bot.hp=0;bot.respawnAt=dt;
  function arrive(input){
    tick(game,dt,input);
    return game.events.find(e=>e.type==='respawn'&&e.actor===bot).index;
  }
  return {game,bot,others,arrive};
}

test('a reinforcement chooses a route for the uncovered site even if its previous duty was elsewhere',()=>{
  for(const {id} of VARIANTS)for(const round of [1,2])for(const i of [0,1]){
    const {game,bot,others,arrive}=reinforcement(id,round);
    const covered=game.sites[i],open=game.sites[1-i];
    bot.siteCall=covered.call;
    const teammate=others[0];
    place(teammate,covered);
    teammate.siteCall=covered.call;
    game.actors.push(teammate);
    const index=arrive();
    assert.equal(bot.siteCall,open.call);
    assert.equal(game.spawnOptions[bot.team][index].y,open.y);
    assert.equal(teammate.siteCall,covered.call);
  }
});

test('a returning defender reacts to an ongoing hold on either floor',()=>{
  for(const {id} of VARIANTS)for(const i of [0,1]){
    const {game,bot,arrive}=reinforcement(id,1);
    const site=game.sites[i];
    place(game.player,site);
    game.player.hp=100;
    bot.siteCall=game.sites[1-i].call;
    bot.respawnAt=.5;
    advance(game,.5-dt,{interact:true});
    assert.ok(site.hold>.2);
    const index=arrive({interact:true});
    assert.ok(site.hold>.4);
    assert.equal(game.spawnOptions[bot.team][index].y,site.y);
    assert.equal(bot.siteCall,site.call);
  }
});

test('both teams avoid a contested or crowded entry even with a single objective left',()=>{
  for(const {id} of VARIANTS)for(const round of [1,2])for(const i of [0,1]){
    function choose(obstruction){
      const {game,bot,others,arrive}=reinforcement(id,round);
      const options=game.spawnOptions[bot.team];
      game.sites[1-i].secured=true;
      if(obstruction){
        const anchor=options[preferred];
        if(obstruction==='opponent'){
          game.player.hp=100;
          place(game.player,{...anchor,x:anchor.x-1.7});
        }else{
          for(const [n,ally] of others.slice(0,2).entries()){
            place(ally,{...anchor,x:anchor.x+(n?1.7:-1.7)});
            game.actors.push(ally);
          }
        }
      }
      const index=arrive();
      assert.equal(bot.siteCall,game.sites[i].call);
      return index;
    }
    const preferred=choose();
    assert.notEqual(choose('opponent'),preferred,id+' '+round+' contested');
    assert.notEqual(choose('friends'),preferred,id+' '+round+' crowded');
  }
});

test('simultaneous NPC arrivals spread out and stick with their new duties',()=>{
  for(const {id} of VARIANTS)for(const round of [1,2]){
    const {game,bot,others}=reinforcement(id,round);
    game.actors.push(...others);
    for(const a of others)Object.assign(a,{hp:0,respawnAt:dt});
    tick(game,dt);
    const arrivals=game.events.filter(e=>e.type==='respawn');
    assert.equal(arrivals.length,5);
    assert.ok(new Set(arrivals.map(e=>e.index)).size>=2);
    const duties=[bot,...others].map(a=>a.siteCall);
    assert.ok(game.sites.every(s=>duties.filter(call=>call===s.call).length>=2));
    advance(game,.85);
    assert.deepEqual([bot,...others].map(a=>a.siteCall),duties);
  }
});
