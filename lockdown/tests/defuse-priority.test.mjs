import test from 'node:test';
import assert from 'node:assert/strict';
import { tick } from '../match.js';
import { createLiveMatch } from './match-fixture.mjs';
import { DEFUSE_TIME, VARIANTS as tower } from '../tower.js';
import { VARIANTS as port } from '../port.js';
import { VARIANTS as cruise } from '../cruise.js';
import { defuseNotice, defuseProgress, defuseSeconds } from '../view-state.js';

const dt=1/60;
function place(a,{x,y,z}){
  Object.assign(a,{x,y,z,vx:0,vz:0});
}
function hold(game,frames){
  for(let i=0;i<frames;i++)tick(game,dt,{interact:true});
}

test('a real shot on the last frame interrupts only a lethal hit at all twelve sites',()=>{
  for(const {id} of [...tower,...port,...cruise])for(const i of [0,1])for(const hp of [100,1]){
    const g=createLiveMatch(id),p=g.player,site=g.sites[i];
    const guard=g.actors.find(a=>a.team==='hostile'&&a.weapon===0);
    g.actors=[p];place(p,site);p.hp=hp;
    hold(g,DEFUSE_TIME*60-1);
    assert.equal(defuseSeconds(site),'0.1');
    Object.assign(guard,{x:site.x-1,y:site.y,z:site.z,target:p,thinkAt:Infinity,readyAt:0,next:0,checkKitAt:Infinity});
    g.actors.push(guard);
    hold(g,1);
    assert.ok(g.events.some(e=>e.type==='shot'&&e.hit&&e.actor===guard));
    assert.ok(p.hp<hp);
    assert.equal(g.defuseIntent,null);
    assert.equal(site.defuser,null);
    const stops=g.events.filter(e=>e.type==='defuseInterrupted');
    if(hp===1){
      assert.equal(p.hp,0);
      assert.equal(site.hold,0);
      assert.equal(site.securedBy,null);
      assert.deepEqual(stops.map(e=>e.reason),['拆弹队员阵亡']);
    }else{
      assert.ok(p.hp>0);
      assert.equal(stops.length,0);
      assert.equal(site.securedBy,p.id);
      assert.equal(defuseSeconds(site),'0.0');
    }
  }
});

test('a blast that wounds both teammates on the handoff frame keeps the same clock',()=>{
  const g=createLiveMatch('cruise-encore'),[p,a]=g.actors,[site]=g.sites;
  const owner=g.actors.find(b=>b.team==='hostile');
  g.actors=[p,a];place(a,site);
  for(let i=0;i<180;i++)tick(g,dt);
  assert.equal(site.defuser,a.id);
  const before=site.hold;
  place(p,site);
  g.devices.push({owner,key:'grenade',x:p.x,y:p.y+.2,z:p.z,vx:0,vy:0,vz:0,until:g.time});
  hold(g,1);
  assert.ok([p,a].every(b=>b.hp>0&&b.hp<100));
  assert.equal(site.defuser,p.id);
  assert.equal(site.hold,before+dt);
  hold(g,119);
  assert.equal(site.securedBy,p.id);
  assert.deepEqual(g.events.filter(e=>e.site===site&&e.type!=='beep').map(e=>e.type),
    ['defuseStart','defuseHandoff','siteSecured']);
});

test('a player inherits three seconds on every site and finishes after exactly two more',()=>{
  for(const {id} of [...tower,...port,...cruise])for(const i of [0,1]){
    const g=createLiveMatch(id),[p,a]=g.actors,site=g.sites[i];
    g.actors=[p,a];place(a,site);
    for(let n=0;n<180;n++)tick(g,dt);
    assert.equal(site.defuser,a.id);
    const before=site.hold;
    place(p,site);hold(g,1);
    assert.equal(site.defuser,p.id);
    assert.equal(site.hold,before+dt);
    hold(g,118);
    assert.ok(!site.secured&&site.hold>4.98);
    hold(g,1);
    assert.equal(site.securedBy,p.id);
    assert.deepEqual(g.events.filter(e=>e.site===site&&e.type!=='beep').map(e=>e.type),
      ['defuseStart','defuseHandoff','siteSecured']);
  }
});

test('a last-frame handoff credits the player and keeps the other site independent',()=>{
  const g=createLiveMatch('port'),[p,a,b]=g.actors,[first,second]=g.sites;
  g.actors=[p,a,b];place(a,first);
  for(let i=0;i<299;i++){
    if(i===180)place(b,second);
    tick(g,dt);
  }
  const before=second.hold;
  place(p,first);hold(g,1);
  assert.equal(first.securedBy,p.id);
  assert.equal(second.defuser,b.id);
  assert.equal(second.hold,before+dt);
  assert.equal(g.events.filter(e=>e.type==='siteSecured').length,1);
});

test('a teammate interrupted before the handoff cannot pass on lost progress',()=>{
  for(const cause of ['hit','death','leave']){
    const g=createLiveMatch('port-east'),[p,a]=g.actors,[site]=g.sites;
    g.actors=[p,a];place(a,site);
    for(let i=0;i<60;i++)tick(g,dt);
    if(cause==='hit'){
      a.hitAt=g.time;
      tick(g,dt); // The NPC already broke off before the player arrived.
      assert.equal(site.hold,0);
    }
    place(p,site);
    if(cause==='death')a.hp=0;
    if(cause==='leave')a.x+=4;
    hold(g,1);
    assert.equal(site.defuser,p.id);
    assert.equal(site.hold,dt);
    assert.ok(!g.events.some(e=>e.type==='defuseHandoff'));
    const interrupted=g.events.find(e=>e.type==='defuseInterrupted');
    assert.equal(interrupted.actor,a);
    assert.equal(defuseNotice(g,interrupted),null);
  }
});

test('NPCs arriving during a player hold cannot reset any site on any map',()=>{
  for(const {id} of [...tower,...port,...cruise])for(const i of [0,1]){
    const g=createLiveMatch(id),[p,a,b]=g.actors,site=g.sites[i];
    g.actors=[p,a,b];
    place(p,site);
    hold(g,60);place(a,site);
    hold(g,90);place(b,site);
    hold(g,DEFUSE_TIME*60-151);
    assert.equal(site.defuser,p.id);
    assert.ok(site.hold>4.98&&!site.secured);
    hold(g,1);
    assert.equal(site.securedBy,p.id);
    assert.ok(!g.events.some(e=>e.type==='defuseInterrupted'));
  }
});

test('taking repeated hits never gives a nearby NPC the player’s hold or delays starting',()=>{
  const g=createLiveMatch('port'),[p,a]=g.actors,[site]=g.sites;
  g.actors=[p,a];place(p,site);place(a,site);
  for(let i=0;i<DEFUSE_TIME*60;i++){
    p.hitAt=g.time;
    hold(g,1);
    assert.ok(Math.abs(site.hold-(i+1)*dt)<1e-6);
    if(!site.secured)assert.equal(site.defuser,p.id);
  }
  assert.equal(site.securedBy,p.id);
  assert.deepEqual(g.events.filter(e=>e.site===site&&e.type!=='beep').map(e=>e.type),['defuseStart','siteSecured']);
});

test('a brief step resets the timer once, without a temporary NPC takeover',()=>{
  for(const id of ['server','port']){
    const g=createLiveMatch(id),[p,a]=g.actors,[site]=g.sites;
    g.actors=[p,a];
    place(p,site);hold(g,60);place(a,site);
    p.hitAt=g.time;
    tick(g,dt,{interact:true,forward:1});
    assert.equal(site.defuser,null);
    assert.equal(site.hold,0);
    hold(g,24);
    assert.equal(site.defuser,p.id);
    assert.ok(site.hold>0&&site.hold<.4);
    const interruptions=g.events.filter(e=>e.type==='defuseInterrupted');
    assert.deepEqual(interruptions.map(e=>e.reason),['移动了']);
    assert.match(defuseNotice(g,interruptions[0]),/你的拆弹进度已重置/);
    assert.deepEqual(g.events.filter(e=>e.type==='defuseStart').map(e=>e.actor.id),[p.id,p.id]);
    hold(g,300);
    assert.equal(site.securedBy,p.id);
  }
});

test('releasing E, leaving, or dying releases a claim immediately even when wounded',()=>{
  for(const cause of ['release','leave','death']){
    const g=createLiveMatch('port'),[p,a]=g.actors,[site]=g.sites;
    g.actors=[p,a];
    place(p,site);hold(g,60);
    p.hitAt=g.time;
    hold(g,1);place(a,site);
    assert.ok(site.hold>1);
    if(cause==='leave')p.x+=3;
    if(cause==='death')p.hp=0;
    tick(g,dt,{interact:cause!=='release'});
    assert.equal(g.defuseIntent,null);
    assert.equal(site.defuser,a.id);
    assert.equal(site.hold,dt);
  }
});

test('holding E while moving cannot indefinitely reserve a site or erase existing teammate progress',()=>{
  const g=createLiveMatch(),[p,a]=g.actors,[site]=g.sites;
  g.actors=[p,a];place(p,site);place(a,site);
  for(let i=0;i<24;i++)tick(g,dt,{interact:true,forward:1,crouch:true});
  assert.equal(site.defuser,a.id);
  const before=site.hold;
  hold(g,2);
  assert.equal(site.defuser,a.id);
  assert.ok(site.hold>before);
  hold(g,15);
  assert.equal(site.defuser,p.id);
  assert.ok(Math.abs(site.hold-before-17*dt)<1e-6);
  assert.ok(!g.events.some(e=>e.type==='defuseInterrupted'));
  const e=g.events.find(e=>e.type==='defuseHandoff');
  assert.equal(e.from,a);
  assert.match(defuseNotice(g,e),/你已接手.*进度保留/);
});

test('the other site never replaces local progress or reports a teammate interruption as the player’s',()=>{
  const g=createLiveMatch('port'),[p,a]=g.actors,[remote,local]=g.sites;
  g.actors=[p,a];
  place(p,local);place(a,remote);hold(g,60);
  assert.equal(defuseProgress(g,local),local);
  a.hitAt=g.time;hold(g,1);
  const e=g.events.find(e=>e.type==='defuseInterrupted');
  assert.equal(e.actor,a);
  assert.equal(defuseNotice(g,e),null);
  assert.equal(defuseProgress(g,local),local);
  assert.ok(local.hold>1);
  hold(g,30);
  assert.ok(remote.hold>0);
  p.hitAt=g.time;hold(g,1);
  assert.equal(defuseProgress(g,local),local);
  tick(g,dt,{interact:true,side:1});
  assert.equal(defuseProgress(g,local),null);
  tick(g,dt);
  assert.equal(defuseProgress(g,local),remote);
  assert.ok(defuseNotice(g,e).includes(a.name));
});
