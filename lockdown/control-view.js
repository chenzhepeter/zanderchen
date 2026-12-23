import { CONTROL_INTERVAL, inControl } from './control.js';
import { teamLabel } from './flag-view.js';

const $=id=>document.getElementById(id);
const colors={unit:'#75dcff',hostile:'#ff9960'};
export const controlColor=p=>p.contested?'#ffcf4e':colors[p.occupant]??'#fff0ba';
export const controlLabel=p=>p.call+' · '+(p.y?'2F':'1F')+' '+p.name;

export function controlPanel(){
  const bar=$('control-strip'),label=$('control-location'),state=$('control-state'),clock=$('control-clock');
  let marker;
  function begin(game,waypoint){
    bar.hidden=!game.activePoint;
    if(bar.hidden)return;
    marker=waypoint.element;
    $('site-states').hidden=true;
    $('result-sites').setAttribute('aria-label','各控制点得分');
  }
  function update(game){
    const p=game.activePoint,ink=controlColor(p);
    const inside=inControl(game.player,p);
    const left=Math.ceil(game.pointRemaining-1e-7);
    const status=p.contested?'争夺中 · 停分':inside?'你在占点 +1/s':p.occupant?teamLabel[p.occupant]+' +1/s':'无人占领';
    const deadline=(game.remaining<=CONTROL_INTERVAL+1e-6?'结束 ':'换点 ')+left+'s';
    if(label.textContent!==controlLabel(p))label.textContent=controlLabel(p);
    if(state.textContent!==status)state.textContent=status;
    if(clock.textContent!==deadline)clock.textContent=deadline;
    bar.style.setProperty('--point-color',ink);
    bar.style.setProperty('--remaining',100*game.pointRemaining/CONTROL_INTERVAL+'%');
    bar.classList.toggle('closing',left<=5);
    marker.style.setProperty('--flag-color',ink);
  }
  function finish(game){
    const team=teamLabel[game.player.team];
    $('panel-title').textContent=game.winner?teamLabel[game.winner]+'获胜':'平局';
    $('panel-detail').textContent='第 '+game.round+' 局 · 你在'+team+'　蓝队 '+game.scores.unit+' 分　橙队 '+game.scores.hostile+' 分　个人有效占点 '+game.player.controlScore+' 秒';
    $('panel-main').textContent='再来一局 · '+team;
    $('result-sites').replaceChildren(...game.pointHistory.map(p=>{
      const card=document.createElement('div'),title=document.createElement('dt'),result=document.createElement('dd');
      const call=document.createElement('b');
      call.textContent=p.call;
      title.append(call,(p.y?'2F':'1F')+' · '+p.name);
      for(const team of ['unit','hostile']){
        const points=document.createElement('span');
        points.className=team==='unit'?'blue':'rust';
        points.textContent=teamLabel[team]+' '+p.scores[team];
        result.append(points);
      }
      card.append(title,result);
      return card;
    }));
  }
  return {begin,update,finish};
}

// A single depth-tested ring moves between floors. Keep the centre clear
// for sights and make the perimeter visible from inside the zone too.
export function controlRing(scene){
  const T=globalThis.THREE;
  const group=new T.Group(),material=new T.MeshBasicMaterial({toneMapped:false});
  const band=new T.Mesh(new T.RingGeometry(.976,1,96),material);
  band.rotation.x=-Math.PI/2;group.add(band);
  const glow=new T.Mesh(new T.CylinderGeometry(1,1,.26,96,1,true),
    new T.MeshBasicMaterial({transparent:true,opacity:.24,depthWrite:false,side:T.DoubleSide,toneMapped:false}));
  glow.position.y=.13;
  group.add(glow);
  scene.add(group);
  return (game,time,reduced)=>{
    const p=game.activePoint;
    group.visible=game.status==='playing'&&game.time>0;
    if(!group.visible)return;
    group.scale.set(p.radius,1,p.radius);
    group.position.set(p.x,p.y+.043,p.z);
    material.color.set(controlColor(p));
    glow.material.color.copy(material.color);
    glow.material.opacity=reduced?.22:.22+.08*Math.cos(time*(p.contested?6:3));
  };
}
