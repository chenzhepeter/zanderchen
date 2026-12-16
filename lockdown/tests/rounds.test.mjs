import test from 'node:test';
import assert from 'node:assert/strict';
import { nextLocation, scenePicker } from '../rounds.js';
import { sideForRound } from '../match.js';

test('either starting scene visits both sides of both maps in four rounds',()=>{
  for(const first of ['tower','port']){
    let id=first;
    const played=[];
    for(let round=1;round<=4;round++){
      played.push([id,sideForRound(round)]);
      id=nextLocation(id,round);
    }
    const second=first==='tower'?'port':'tower';
    assert.deepEqual(played,[[first,'unit'],[second,'hostile'],[second,'unit'],[first,'hostile']]);
    assert.equal(id,first);
  }
});

function picker(){
  const page=new EventTarget(),entry=new EventTarget();
  page.querySelector=()=>null;
  const tabs=['tower','port'].map(scene=>Object.assign(new EventTarget(),{
    dataset:{scene},setAttribute(key,value){this[key]=value;},
  }));
  entry.ownerDocument=page;
  entry.dataset={};
  entry.closest=()=>null;
  entry.hasPointerCapture=()=>true;
  entry.querySelector=()=>({querySelectorAll:selector=>selector==='[data-scene]'?tabs:[]});
  const select=scenePicker(entry,id=>select(id));
  select('tower');
  function send(type,data){
    const e=new Event(type,{cancelable:true});
    for(const [key,value] of Object.entries(data))Object.defineProperty(e,key,{value});
    (type==='keydown'?page:entry).dispatchEvent(e);
    return entry.dataset.location;
  }
  return {tabs,entry,page,send};
}

test('card press and keyboard update the selected map only on the active title screen',()=>{
  const {tabs,entry,page,send}=picker();
  tabs[1].dispatchEvent(new Event('click'));
  assert.deepEqual(tabs.map(tab=>tab['aria-pressed']),['false','true']);
  const left={code:'ArrowLeft'};
  assert.equal(send('keydown',left),'tower');
  assert.equal(send('keydown',{...left,repeat:true}),'tower');
  entry.hidden=true;
  assert.equal(send('keydown',left),'tower');
  entry.hidden=false;page.querySelector=()=>({});
  assert.equal(send('keydown',left),'tower');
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
});

test('trackpad momentum cannot undo a scene change',()=>{
  const {send}=picker();
  const wheel=(timeStamp,deltaX,deltaY=0)=>send('wheel',{timeStamp,deltaX,deltaY});
  assert.equal(wheel(300,20),'tower');
  assert.equal(wheel(316,25),'port');
  assert.equal(wheel(336,65),'port');
  assert.equal(wheel(600,42,63),'port');
  assert.equal(wheel(710,-41),'tower');
});
