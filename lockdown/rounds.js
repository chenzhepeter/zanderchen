// Switch locations after each odd round. A pair of consecutive rounds at
// the same location lets both sides play it, even after a manual selection.
export function nextLocation(id,round){
  if(round%2===0)return id;
  return id==='port'?'tower':'port';
}

// Mouse, touch, trackpad and keyboard share the same two-position carousel.
// A trackpad's momentum must not move past the newly selected location.
export function scenePicker(entry,onSelect){
  const page=entry.ownerDocument;
  const controls=entry.querySelector('#scene-picker');
  const tabs=Array.from(controls.querySelectorAll('[data-scene]'));
  let current,drag,wheelX=0,lastWheel=0,didSlide=false,consume=false;
  function choose(direction){
    const index=tabs.findIndex(b=>b.dataset.scene===current);
    onSelect(tabs[(index+direction+tabs.length)%tabs.length].dataset.scene,direction);
  }
  controls.querySelectorAll('[data-turn]').forEach(b=>b.addEventListener('click',()=>choose(+b.dataset.turn)));
  tabs.forEach((b,i)=>b.addEventListener('click',()=>{
    if(current!==b.dataset.scene)onSelect(b.dataset.scene,i?1:-1);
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
    current=id;
    entry.dataset.location=id;
    for(const button of tabs)button.setAttribute('aria-pressed',String(button.dataset.scene===id));
  };
}
