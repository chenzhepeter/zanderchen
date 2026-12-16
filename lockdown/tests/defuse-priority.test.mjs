import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, tick } from '../match.js';
import { DEFUSE_TIME, VARIANTS as tower } from '../tower.js';
import { VARIANTS as port } from '../port.js';
import { defuseNotice, defuseProgress } from '../view-state.js';

const dt=1/60;
function place(a,{x,y,z}){
  Object.assign(a,{x,y,z,vx:0,vz:0});
}
function hold(game,frames){
  for(let i=0;i<frames;i++)tick(game,dt,{interact:true});
}

test('NPCs arriving during a player hold cannot reset any site on either map',()=>{
  for(const {id} of [...tower,...port])for(const i of [0,1]){
    const g=createMatch(id),[p,a,b]=g.actors,site=g.sites[i];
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

test('damage or a brief step resets the timer once, without a temporary NPC takeover',()=>{
  for(const id of ['server','port'])for(const hit of [true,false]){
    const g=createMatch(id),[p,a]=g.actors,[site]=g.sites;
    g.actors=[p,a];
    place(p,site);hold(g,60);place(a,site);
    if(hit)p.hitAt=g.time;
    tick(g,dt,{interact:true,forward:hit?0:1});
    assert.equal(site.defuser,null);
    assert.equal(site.hold,0);
    hold(g,24);
    assert.equal(site.defuser,p.id);
    assert.ok(site.hold>0&&site.hold<.4);
    const interruptions=g.events.filter(e=>e.type==='defuseInterrupted');
    assert.deepEqual(interruptions.map(e=>e.reason),[hit?'受到攻击':'移动了']);
    assert.match(defuseNotice(g,interruptions[0]),/你的拆弹进度已重置/);
    assert.deepEqual(g.events.filter(e=>e.type==='defuseStart').map(e=>e.actor.id),[p.id,p.id]);
    hold(g,300);
    assert.equal(site.securedBy,p.id);
  }
});

test('releasing E, leaving, or dying releases a claim immediately even during recovery',()=>{
  for(const cause of ['release','leave','death']){
    const g=createMatch('port'),[p,a]=g.actors,[site]=g.sites;
    g.actors=[p,a];
    place(p,site);hold(g,60);
    p.hitAt=g.time;
    hold(g,1);place(a,site);
    if(cause==='leave')p.x+=3;
    if(cause==='death')p.hp=0;
    tick(g,dt,{interact:cause!=='release'});
    assert.equal(g.defuseIntent,null);
    assert.equal(site.defuser,a.id);
    assert.equal(site.hold,dt);
  }
});

test('holding E while moving cannot indefinitely reserve a site or erase existing teammate progress',()=>{
  const g=createMatch(),[p,a]=g.actors,[site]=g.sites;
  g.actors=[p,a];place(p,site);place(a,site);
  for(let i=0;i<24;i++)tick(g,dt,{interact:true,forward:1,crouch:true});
  assert.equal(site.defuser,a.id);
  const before=site.hold;
  hold(g,2);
  assert.equal(site.defuser,a.id);
  assert.ok(site.hold>before);
  hold(g,15);
  assert.equal(site.defuser,p.id);
  const e=g.events.find(e=>e.type==='defuseInterrupted');
  assert.equal(e.actor,a);
  assert.match(defuseNotice(g,e),/你已接手.*重新计时/);
});

test('the other site never replaces local progress or reports a teammate interruption as the player’s',()=>{
  const g=createMatch('port'),[p,a]=g.actors,[remote,local]=g.sites;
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
  assert.equal(defuseProgress(g,local),null);
  tick(g,dt);
  assert.equal(defuseProgress(g,local),remote);
  assert.ok(defuseNotice(g,e).includes(a.name));
});
