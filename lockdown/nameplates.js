import { alive, clearLine } from './match.js';

// The scope replaces the middle of the normal view with a second camera.
// Both share a pose, but use different focal lengths and viewport sizes.
function project(point,camera,width,height,optic,lensSize,tag){
  point.applyMatrix4(camera.matrixWorldInverse);
  const depth=-point.z;
  if(depth<=camera.near||depth>=camera.far)return false;
  let scale=height*.5*camera.projectionMatrix.elements[5]/depth;
  if(optic&&Math.hypot(point.x,point.y)*scale<lensSize*.5){
    scale=lensSize*.5*optic.projectionMatrix.elements[5]/depth;
    if(Math.hypot(point.x,point.y)*scale>=lensSize*.5)return false;
  }
  const x=width*.5+point.x*scale,y=height*.5-point.y*scale;
  if(x<0||x>width||y<0||y>height)return false;
  tag.x=Math.round(Math.max(25,Math.min(width-25,x)));
  tag.y=Math.round(y-.205*scale-8);
  // Leave space for the crosshair when looking just above a distant head.
  if(Math.abs(x-width*.5)<39&&Math.abs(tag.y-height*.5-10)<24)
    tag.y=Math.round(height*.5-18);
  return tag.y>=21;
}

export function nameplates(layer,combat){
  const point=new globalThis.THREE.Vector3();
  const tags=new Map(),visible=[],from=[],end=[];
  return {
    hide(){layer.hidden=true;},
    reset(game){
      tags.clear();
      layer.replaceChildren();
      for(const a of game.actors){
        if(a===game.player)continue;
        const element=document.createElement('span');
        element.textContent=a.name;
        element.className=a.team==='unit'?'blue':'rust';
        element.hidden=true;
        tags.set(a.id,{element,x:0,y:0});
        layer.append(element);
      }
    },
    update(game,camera,width,height,optic,lensSize,map){
      visible.length=0;
      camera.position.toArray(from);
      for(const a of game.actors){
        const tag=tags.get(a.id);
        if(!tag)continue;
        let show=false;
        if(alive(a)&&combat.headPosition(a.id,point)){
          point.toArray(end);
          // Test the head itself, not the label floating above an obstruction.
          show=project(point,camera,width,height,optic,lensSize,tag)&&clearLine(game,from,end);
        }
        if(!show){
          if(!tag.element.hidden)tag.element.hidden=true;
          continue;
        }
        visible.push(tag);
      }
      // Resolve overlapping names without measuring the DOM on every frame.
      visible.sort((a,b)=>b.y-a.y);
      for(let i=0;i<visible.length;i++){
        const tag=visible[i];
        for(let j=0;j<i;j++){
          const other=visible[j];
          if(Math.abs(tag.x-other.x)<50&&Math.abs(tag.y-other.y)<26)tag.y=other.y-26;
        }
        // The minimap can be expanded mid-round. Avoid half-covered names
        // at its right edge without reading the layout inside the frame loop.
        if(map&&tag.y<map.bottom+22&&tag.x<map.right+24){
          if(tag.x<map.right-4){tag.element.hidden=true;continue;}
          tag.x=Math.ceil(map.right)+24;
        }
        if(tag.element.hidden)tag.element.hidden=false;
        tag.element.style.transform='translate3d('+tag.x+'px,'+tag.y+'px,0) translate(-50%,-100%)';
      }
      if(layer.hidden)layer.hidden=false;
    },
  };
}
