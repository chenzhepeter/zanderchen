import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomOpening, roundSeries, savedSpawnChoice, scenePicker } from '../rounds.js';
import { createMatch, maps } from '../match.js';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const cards=Array.from(html.matchAll(/data-scene="([\w-]+)"/g),match=>match[1]);
const scenes=cards.filter(id=>id!=='random');
const rotation=['tower','port','cruise','metro','castle','park','observatory','hospital','power'];
const cycle=rotation.length*4;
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

test('random openings cover every map, layout and side equally and rerolls exclude only the current one',()=>{
  const options=scenes.flatMap(mapId=>maps[mapId].VARIANTS.flatMap((_,layout)=>sides.map(side=>({mapId,layout,side}))));
  assert.equal(options.length,36);
  function drawAll(previous=null){
    const count=options.length-(previous?1:0);
    return Array.from({length:count},(_,i)=>randomOpening(id=>maps[id].VARIANTS,previous,()=>(i+.5)/count));
  }
  const draws=drawAll();
  assert.deepEqual(new Set(draws),new Set(options));
  for(const opening of draws){
    assert.deepEqual(new Set(drawAll(opening)),new Set(draws.filter(choice=>choice!==opening)));
  }
});

test('each random preview starts the selected match and plays both sides of both layouts before changing maps',()=>{
  for(let i=0;i<cycle;i++){
    const opening=randomOpening(id=>maps[id].VARIANTS,null,()=>(i+.5)/cycle);
    const {mapId,layout,side}=opening;
    const series=roundSeries(opening);
    const otherSide=sides.find(s=>s!==side);
    const nextMap=scenes[(scenes.indexOf(mapId)+1)%scenes.length];
    current(series,mapId); // Build the title preview first.
    for(let step=0;step<4;step++){
      const game=current(series,mapId);
      assert.equal(game.mapId,mapId);
      assert.equal(game.variant.id,maps[mapId].VARIANTS[step<2?layout:1-layout].id);
      assert.equal(game.player.team,step%2?otherSide:side);
      game.status=step%2?'won':'lost';
      assert.equal(series.finish(game),step===3?nextMap:mapId);
    }
    assert.deepEqual(series.plan(mapId),{round:5,side,layout,completed:null});
    assert.deepEqual(series.plan(nextMap),{round:5,side,layout:0,completed:null});
  }
});

test('either opening side plays both roles on each layout before advancing to the next map',()=>{
  assert.deepEqual(scenes,rotation);
  assert.deepEqual(sides,['unit','hostile']);
  for(const [i,first] of scenes.entries())for(const opening of sides){
    const series=roundSeries();
    series.chooseSide(opening);
    let id=first;
    for(let step=0;step<cycle;step++){
      const side=step%2?sides.find(s=>s!==opening):opening;
      assert.equal(id,scenes[(i+Math.floor(step/4))%scenes.length]);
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
    assert.deepEqual(series.plan(id),{round:cycle+1,side:opening,layout:0,completed:null});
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
  const tabs=cards.map(scene=>Object.assign(new EventTarget(),{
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
  select(cards[0]);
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
  for(const button of [turns[0],turns[1],tabs[3],tabs[3],tabs[2]])button.dispatchEvent(new Event('click'));
  assert.deepEqual(moves,[['power',-1],['random',1],['cruise',1],['port',-1]]);
  assert.deepEqual(tabs.map(tab=>tab['aria-pressed']),tabs.map((_,i)=>String(i===2)));
});

test('card press and keyboard update the selected map only on the active title screen',()=>{
  const {tabs,entry,page,send}=picker();
  tabs[2].dispatchEvent(new Event('click'));
  assert.equal(send('keydown',{code:'ArrowRight'}),'cruise');
  assert.deepEqual(tabs.map(tab=>tab['aria-pressed']),tabs.map((_,i)=>String(i===3)));
  assert.equal(send('keydown',{code:'ArrowRight'}),'metro');
  assert.equal(send('keydown',{code:'ArrowRight'}),'castle');
  for(const id of rotation.slice(5))assert.equal(send('keydown',{code:'ArrowRight'}),id);
  assert.equal(send('keydown',{code:'ArrowRight'}),'random');
  assert.equal(send('keydown',{code:'ArrowRight'}),'tower');
  const left={code:'ArrowLeft'};
  assert.equal(send('keydown',left),'random');
  assert.equal(send('keydown',left),'power');
  assert.equal(send('keydown',{...left,repeat:true}),'power');
  entry.hidden=true;
  assert.equal(send('keydown',left),'power');
  entry.hidden=false;page.querySelector=()=>({});
  assert.equal(send('keydown',left),'power');
});

test('horizontal swipes work both ways and ignore short drags and vertical scrolling',()=>{
  const {send}=picker();
  function swipe(clientX,clientY){
    const pointer={pointerId:3,button:0,isPrimary:true};
    send('pointerdown',{...pointer,clientX:90,clientY:60});
    send('pointermove',{...pointer,clientX,clientY});
    return send('pointerup',{...pointer,clientX,clientY});
  }
  assert.equal(swipe(10,64),'tower');
  assert.equal(swipe(106,62),'tower');
  assert.equal(swipe(142,159),'tower');
  assert.equal(swipe(164,52),'random');
  assert.equal(swipe(164,52),'power');
  assert.equal(swipe(10,64),'random');
});

test('trackpad momentum cannot undo a scene change',()=>{
  const {send}=picker();
  const wheel=(timeStamp,deltaX,deltaY=0)=>send('wheel',{timeStamp,deltaX,deltaY});
  assert.equal(wheel(300,20),'random');
  assert.equal(wheel(316,25),'tower');
  assert.equal(wheel(336,65),'tower');
  assert.equal(wheel(600,42,63),'tower');
  assert.equal(wheel(710,-41),'random');
  assert.equal(wheel(1020,-58),'power');
  assert.equal(wheel(1030,-80),'power');
});


test('random game is selected first, can reroll, and yields to any map card',()=>{
  const bar=html.match(/<div id="scene-picker"[\s\S]*?<\/div>/)[0];
  assert.deepEqual(cards,['random',...rotation]);
  assert.match(bar,/id="random-opening"[^>]*aria-pressed="true"[^>]*aria-label="随机游戏"/);
  assert.equal(bar.match(/aria-pressed="true"/g).length,1);
  assert.match(html,/id="start-label"[^>]*>进入随机游戏</);
  assert.doesNotMatch(bar,/id="start"/);
  assert.equal(html.match(/id="random-opening"/g).length,1);
  const {tabs,moves}=picker();
  tabs[0].dispatchEvent(new Event('click'));
  tabs[1].dispatchEvent(new Event('click'));
  assert.deepEqual(moves,[['random',0],['tower',1]]);
});

test('the two-choice save migrates the south tunnel back to slot 3 and four-choice saves keep their slots',()=>{
  for(const spawnLayout of [2,3,4])for(const i of [0,1,2,3]){
    const saved={metroSpawnPreference:{unit:i,hostile:i},spawnLayout};
    assert.equal(savedSpawnChoice(saved,'metro','unit'),spawnLayout===3?[0,2,0,0][i]:i);
    assert.equal(savedSpawnChoice(saved,'metro','hostile'),i);
  }
  assert.equal(savedSpawnChoice({spawnPreference:{unit:1}},'tower','unit'),2);
  assert.equal(savedSpawnChoice({spawnLayout:2,spawnPreference:{unit:1}},'tower','unit'),1);
  assert.equal(savedSpawnChoice(null,'metro','unit'),0);
});

test('old polar spawn choices retain their flank and the station is never restored on a new round',()=>{
  for(const index of [0,1,2,3]){
    const saved={polarSpawnPreference:{unit:index},spawnLayout:4};
    assert.equal(savedSpawnChoice(saved,'polar','unit'),index<2?0:1);
    saved.spawnLayout=5;
    assert.equal(savedSpawnChoice(saved,'polar','unit'),index<2?index:0);
  }
});
