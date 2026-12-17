import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { roundSeries, scenePicker } from '../rounds.js';
import { createMatch } from '../match.js';
import * as tower from '../tower.js';
import * as port from '../port.js';
import * as cruise from '../cruise.js';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const scenes=Array.from(html.matchAll(/data-scene="([\w-]+)"/g),match=>match[1]);
const maps={tower,port,cruise};
const sides=Array.from(html.matchAll(/data-side="(\w+)"/g),match=>match[1]);

function current(series,id){
  const {layout,round,side}=series.plan(id);
  return createMatch(maps[id].VARIANTS[layout].id,round,0,{playerSide:side,seed:7});
}

function finish(series,id,status='won'){
  const game=current(series,id);
  game.status=status;
  return series.finish(game);
}

test('either opening side plays both roles on each layout before advancing to the next map',()=>{
  assert.deepEqual(scenes,['tower','port','cruise']);
  assert.deepEqual(sides,['unit','hostile']);
  for(const [i,first] of scenes.entries())for(const opening of sides){
    const series=roundSeries();
    series.chooseSide(opening);
    let id=first;
    for(let step=0;step<12;step++){
      const side=step%2?sides.find(s=>s!==opening):opening;
      assert.equal(id,scenes[(i+Math.floor(step/4))%3]);
      assert.equal(maps[id].VARIANTS.length,2);
      const layout=Math.floor(step/2)%2;
      assert.deepEqual(series.plan(id),{round:step+1,side,layout,completed:step%2?opening:null});
      const game=current(series,id);
      assert.equal(game.player.team,side);
      assert.equal(game.variant.id,maps[id].VARIANTS[layout].id);
      game.status=step%2?'won':'lost';
      id=series.finish(game);
      // Returning to the title cannot override the scheduled side.
      series.chooseSide(side);
    }
    assert.equal(id,first);
    assert.deepEqual(series.plan(id),{round:13,side:opening,layout:0,completed:null});
  }
});

test('preview, abandonment and repeated result events never advance a round',()=>{
  const series=roundSeries();
  series.chooseSide('hostile');
  current(series,'tower');
  const game=current(series,'cruise');
  series.finish(game);
  game.status='paused';
  series.finish(game);
  assert.deepEqual(series.plan('cruise'),{round:1,side:'hostile',layout:0,completed:null});
  game.status='lost';
  series.finish(game);
  series.finish(game);
  assert.deepEqual(series.plan('cruise'),{round:2,side:'unit',layout:0,completed:'hostile'});
});

test('manual map changes preserve unfinished pairs, even when the same role is played twice',()=>{
  const series=roundSeries();
  finish(series,'tower'); // attack
  finish(series,'port'); // defend
  finish(series,'tower','lost'); // attack again
  assert.deepEqual(series.plan('tower'),{round:4,side:'hostile',layout:0,completed:'unit'});
  finish(series,'tower');
  assert.deepEqual(series.plan('tower'),{round:5,side:'unit',layout:1,completed:null});
  assert.deepEqual(series.plan('port'),{round:5,side:'unit',layout:0,completed:'hostile'});
  finish(series,'port');
  assert.equal(series.plan('port').layout,1);
  assert.equal(series.plan('cruise').layout,0);
});

test('staying after both layouts restarts the map with the next scheduled side',()=>{
  const series=roundSeries();
  for(let i=0;i<3;i++)assert.equal(finish(series,'port'),'port');
  assert.equal(finish(series,'port'),'cruise');
  assert.deepEqual(series.plan('port'),{round:5,side:'unit',layout:0,completed:null});
  assert.equal(finish(series,'port'),'port');
  assert.equal(series.plan('port').completed,'unit');
  assert.equal(series.plan('cruise').completed,null);
});

function picker(){
  const page=new EventTarget(),entry=new EventTarget();
  page.querySelector=()=>null;
  const tabs=scenes.map(scene=>Object.assign(new EventTarget(),{
    dataset:{scene},setAttribute(key,value){this[key]=value;},
  }));
  const turns=[-1,1].map(turn=>Object.assign(new EventTarget(),{dataset:{turn:String(turn)}}));
  entry.ownerDocument=page;
  entry.dataset={};
  entry.closest=()=>null;
  entry.hasPointerCapture=()=>true;
  entry.querySelector=()=>({querySelectorAll:selector=>selector==='[data-scene]'?tabs:turns});
  const moves=[];
  const select=scenePicker(entry,(id,direction)=>{moves.push([id,direction]);select(id);});
  select('tower');
  function send(type,data){
    const e=new Event(type,{cancelable:true});
    for(const [key,value] of Object.entries(data))Object.defineProperty(e,key,{value});
    (type==='keydown'?page:entry).dispatchEvent(e);
    return entry.dataset.location;
  }
  return {tabs,turns,moves,entry,page,send};
}

test('arrow buttons wrap in both directions and direct clicks animate towards the selected card',()=>{
  const {turns,tabs,moves}=picker();
  for(const button of [turns[0],turns[1],tabs[2],tabs[2],tabs[1]])button.dispatchEvent(new Event('click'));
  assert.deepEqual(moves,[['cruise',-1],['tower',1],['cruise',1],['port',-1]]);
  assert.deepEqual(tabs.map(tab=>tab['aria-pressed']),['false','true','false']);
});

test('card press and keyboard update the selected map only on the active title screen',()=>{
  const {tabs,entry,page,send}=picker();
  tabs[1].dispatchEvent(new Event('click'));
  assert.equal(send('keydown',{code:'ArrowRight'}),'cruise');
  assert.deepEqual(tabs.map(tab=>tab['aria-pressed']),['false','false','true']);
  assert.equal(send('keydown',{code:'ArrowRight'}),'tower');
  const left={code:'ArrowLeft'};
  assert.equal(send('keydown',left),'cruise');
  assert.equal(send('keydown',{...left,repeat:true}),'cruise');
  entry.hidden=true;
  assert.equal(send('keydown',left),'cruise');
  entry.hidden=false;page.querySelector=()=>({});
  assert.equal(send('keydown',left),'cruise');
});

test('horizontal swipes work both ways and ignore short drags and vertical scrolling',()=>{
  const {send}=picker();
  function swipe(clientX,clientY){
    const pointer={pointerId:3,button:0,isPrimary:true};
    send('pointerdown',{...pointer,clientX:90,clientY:60});
    send('pointermove',{...pointer,clientX,clientY});
    return send('pointerup',{...pointer,clientX,clientY});
  }
  assert.equal(swipe(10,64),'port');
  assert.equal(swipe(106,62),'port');
  assert.equal(swipe(142,159),'port');
  assert.equal(swipe(164,52),'tower');
  assert.equal(swipe(164,52),'cruise');
  assert.equal(swipe(10,64),'tower');
});

test('trackpad momentum cannot undo a scene change',()=>{
  const {send}=picker();
  const wheel=(timeStamp,deltaX,deltaY=0)=>send('wheel',{timeStamp,deltaX,deltaY});
  assert.equal(wheel(300,20),'tower');
  assert.equal(wheel(316,25),'port');
  assert.equal(wheel(336,65),'port');
  assert.equal(wheel(600,42,63),'port');
  assert.equal(wheel(710,-41),'tower');
  assert.equal(wheel(1020,-58),'cruise');
  assert.equal(wheel(1030,-80),'cruise');
});
