const rotation=['tower','port','cruise','metro','castle','park','observatory','hospital','power'];
export function nextLocation(id){
  return rotation[(rotation.indexOf(id)+1)%rotation.length];
}

// Only layout 3 stored the south tunnel as the second attacker choice.
export function savedSpawnChoice(saved,mapId,team){
  const key=mapId==='tower'?'spawnPreference':mapId+'SpawnPreference';
  const index=saved?.[key]?.[team];
  if(!Number.isInteger(index)||index<0||index>3)return 0;
  if(mapId==='mall')return index<2?index:0;
  // The old polar bays were ordered north to south. Keep the same flank
  // across the change to two bases. The temporary station is never saved.
  if(mapId==='polar')return saved.spawnLayout===4?Math.floor(index/2):index<2?index:0;
  if(mapId==='tower'&&!saved.spawnLayout&&index===1)return 2;
  if(mapId==='metro'&&team==='unit'&&saved.spawnLayout===3)return index===1?2:0;
  return index;
}

// Each map / layout / side combination has one ticket. Rerolls skip the current one.
export function randomOpening(variantsFor,previous=null,random=Math.random){
  const choices=[];
  for(const mapId of rotation)for(const layout of variantsFor(mapId).keys())for(const side of ['unit','hostile']){
    if(mapId===previous?.mapId&&layout===previous.layout&&side===previous.side)continue;
    choices.push({mapId,layout,side});
  }
  return choices[Math.floor(random()*choices.length)];
}

// The side alternates globally, but each map keeps its own unfinished pair.
// Returning to a map on the same side must not count as completing both.
export function roundSeries(opening=null){
  let round=1,side=opening?.side??'unit';
  const firstLayout=id=>id===opening?.mapId?opening.layout:0;
  const progress=Object.fromEntries(rotation.map(id=>[id,{layout:firstLayout(id),completed:null}]));
  return {
    plan(id){return {round,side,...progress[id]};},
    chooseSide(team){
      if(round===1&&(team==='unit'||team==='hostile'))side=team;
    },
    finish(game){
      const {mapId,map}=game;
      if(game.round!==round||!['won','lost'].includes(game.status))return mapId;
      const state=progress[mapId];
      const paired=state.completed!==null&&state.completed!==side;
      state.completed=paired?null:side;
      round++;
      side=side==='unit'?'hostile':'unit';
      if(!paired)return mapId;
      state.layout=(state.layout+1)%map.VARIANTS.length;
      return state.layout===firstLayout(mapId)?nextLocation(mapId):mapId;
    },
  };
}

// Mouse, touch, trackpad and keyboard share the same carousel.
// A trackpad's momentum must not move past the newly selected location.
export function scenePicker(entry,onSelect){
  const page=entry.ownerDocument;
  const controls=entry.querySelector('#scene-picker');
  const tabs=Array.from(controls.querySelectorAll('[data-scene]'));
  let current=0,drag,wheelX=0,lastWheel=0,didSlide=false,consume=false;
  function choose(direction){
    onSelect(tabs[(current+direction+tabs.length)%tabs.length].dataset.scene,direction);
  }
  controls.querySelectorAll('[data-turn]').forEach(b=>b.addEventListener('click',()=>choose(+b.dataset.turn)));
  tabs.forEach((b,i)=>b.addEventListener('click',()=>{
    if(current!==i||b.dataset.scene==='random')onSelect(b.dataset.scene,Math.sign(i-current));
  }));
  entry.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0||e.target.closest('a,button:not(#scene-picker button)'))return;
    drag={x:e.clientX,y:e.clientY,id:e.pointerId};
  });
  entry.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(Math.abs(dy)>16&&Math.abs(dy)>Math.abs(dx)){drag=null;return;}
    if(Math.abs(dx)>12&&!entry.hasPointerCapture(e.pointerId))entry.setPointerCapture(e.pointerId);
  });
  entry.addEventListener('pointerup',e=>{
    if(!drag||e.pointerId!==drag.id)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    drag=null;
    if(Math.abs(dx)>38&&Math.abs(dx)>Math.abs(dy)*1.35){
      consume=true;
      setTimeout(()=>{consume=false;},0);
      choose(dx<0?1:-1);
    }
  });
  entry.addEventListener('pointercancel',()=>{drag=null;});
  entry.addEventListener('click',e=>{if(consume){e.preventDefault();e.stopPropagation();}},true);
  entry.addEventListener('wheel',e=>{
    if(e.ctrlKey||Math.abs(e.deltaX)<=Math.abs(e.deltaY))return;
    e.preventDefault();
    if(e.timeStamp-lastWheel>200){wheelX=0;didSlide=false;}
    lastWheel=e.timeStamp;
    wheelX+=e.deltaX*(e.deltaMode?16:1);
    if(!didSlide&&Math.abs(wheelX)>36){didSlide=true;choose(wheelX>0?1:-1);}
  },{passive:false});
  page.addEventListener('keydown',e=>{
    if(entry.hidden||page.querySelector('dialog[open]')||e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.code!=='ArrowRight'&&e.code!=='ArrowLeft')return;
    e.preventDefault();
    if(!e.repeat)choose(e.code==='ArrowRight'?1:-1);
  });
  return id=>{
    current=tabs.findIndex(b=>b.dataset.scene===id);
    entry.dataset.location=id;
    for(const button of tabs)button.setAttribute('aria-pressed',String(button.dataset.scene===id));
  };
}
