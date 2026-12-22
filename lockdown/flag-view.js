import { FLAG_RADIUS, FLAG_SECONDS, inFlag } from './conquest.js';

export const teamLabel={unit:'蓝队',hostile:'橙队'};
const colors={unit:'#8be2ff',hostile:'#ffad75',neutral:'#ffe6a7'};
const owner=f=>f.owner??f.raising;
export const flagColor=f=>colors[f.owner??'neutral'];
const $=id=>document.getElementById(id);

// Raising a neutral flag changes the cloth, but not ownership until it reaches the top.
export function teamStanding(game,team){
  const squad=game.actors.filter(a=>a.team===team);
  const flags=game.flags.filter(f=>f.owner===team).map(f=>f.call);
  const live=squad.filter(a=>a.hp>0).length;
  const strength='存活 '+live+'/'+squad.length+'　控旗 '+flags.length+(flags.length?' · '+flags.join(' '):'');
  const station=game.forwardFlag?.owner===team?'　中央站 2F 可复活':'';
  return {strength,caption:teamLabel[team]+'　兵力 '+game.tickets[team]+'　'+strength+station};
}

export function flagFixtures(scene,map){
  const T=globalThis.THREE;
  const mast=new T.CylinderGeometry(.045,.06,3.38,8);
  const metal=new T.MeshStandardMaterial({color:0x444f58,metalness:.6,roughness:.52});
  const circle=new T.RingGeometry(FLAG_RADIUS-.12,FLAG_RADIUS,80);
  const textile=new T.PlaneGeometry(1.44,.85,14,2);
  const uv=textile.attributes.uv;
  const objects=map.FLAGS.map(f=>{
    const pole=new T.Mesh(mast,metal);
    pole.position.set(f.x,f.y+1.69,f.z);
    const dye=new T.MeshBasicMaterial({side:T.DoubleSide,toneMapped:false});
    const cloth=new T.Mesh(textile.clone(),dye);
    cloth.rotation.y=-.7;
    const ring=new T.Mesh(circle,new T.MeshBasicMaterial({toneMapped:false}));
    // The indoor capture radius stops short of the station walls.
    ring.scale.setScalar((f.radius??FLAG_RADIUS)/FLAG_RADIUS);
    ring.rotation.x=-Math.PI/2;
    ring.position.set(f.x,f.y+(f.spawn?.052:.026),f.z);
    scene.add(pole,cloth,ring);
    return {cloth,ring};
  });
  return (game,time,reduced)=>{
    for(const [i,f] of game.flags.entries()){
      const {cloth,ring}=objects[i];
      const team=owner(f);
      cloth.material.color.set(team==='unit'?0x148be9:team==='hostile'?0xf66524:0x718593);
      ring.material.color.set(f.contested?0xffbc20:team?cloth.material.color:0xc49640);
      cloth.position.set(f.x,f.y+.58+2.25*f.progress,f.z);
      const pos=cloth.geometry.attributes.position;
      for(let k=0;k<pos.count;k++){
        const u=uv.getX(k),v=uv.getY(k);
        const wave=Math.sin(7*u-(reduced?0:time*5)+v*.6+i);
        pos.setXYZ(k,.045+1.44*u,(v-.5)*.85+u*(wave*.052-.09),u*wave*.19);
      }
      pos.needsUpdate=true;
    }
  };
}

function action(f){
  if(f.contested)return '争夺中';
  if(f.occupant&&owner(f)&&f.occupant!==owner(f))return '降旗';
  if(f.occupant&&f.progress<1)return '升旗';
  return teamLabel[f.owner]??'中立';
}

export function flagPanel(){
  const strip=$('flag-states'),blockade=$('blockade');
  let markers=[];
  function begin(game,waypoints){
    markers=waypoints;
    for(const {element} of markers){
      element.hidden=true;
      element.style.removeProperty('--flag-color');
    }
    $('site-states').hidden=!!game.flags;
    $('result-sites').setAttribute('aria-label',game.flags?'旗点归属':'拆弹结果');
    strip.hidden=!game.flags;blockade.hidden=true;
    if(!game.flags)return;
    strip.replaceChildren(...game.flags.map(f=>{
      const tile=document.createElement('span'),call=document.createElement('b'),label=document.createElement('em');
      call.textContent=f.call;
      tile.append(call,label);
      return tile;
    }));
  }
  function update(game,ui){
    for(const team of Object.keys(teamLabel)){
      const label=$(team+'-strength'),{strength}=teamStanding(game,team);
      if(label.textContent!==strength)label.textContent=strength;
    }
    let near=null;
    for(const [i,f] of game.flags.entries()){
      const tile=strip.children[i],state=action(f),color=flagColor(f);
      if(inFlag(game.player,f))near=f;
      markers[i].element.style.setProperty('--flag-color',color);
      tile.style.setProperty('--flag-color',colors[owner(f)??'neutral']);
      tile.style.setProperty('--raised',100*f.progress+'%');
      tile.classList.toggle('contested',f.contested);
      const label=state==='升旗'||state==='降旗'?teamLabel[f.occupant]+(state==='升旗'?' ↑':' ↓'):state;
      if(tile.lastChild.textContent!==label)tile.lastChild.textContent=label;
    }
    const blocked=game.respawnBlocked('unit')?'unit':game.respawnBlocked('hostile')?'hostile':null;
    blockade.hidden=!blocked;
    if(blocked)blockade.textContent=blocked===game.player.team?'复活已封锁 · 降下任意一旗解除':'我方全占 · 对方无法复活';
    ui.defuse.hidden=!near||(!near.contested&&near.owner===game.player.team&&near.progress===1);
    if(ui.defuse.hidden)return;
    const state=action(near),lowering=state==='降旗';
    ui.progress.value=lowering?1-near.progress:near.progress;
    ui['defuse-label'].textContent=near.call+' · '+near.name+'　'+(near.contested?'双方在场，进度暂停':
      state+' · 剩余 '+(Math.ceil((1-ui.progress.value)*FLAG_SECONDS*10)/10).toFixed(1)+' 秒');
  }
  function finish(game){
    const team=teamLabel[game.player.team];
    $('panel-title').textContent=game.winner?teamLabel[game.winner]+'获胜':'平局';
    $('panel-detail').textContent='第 '+game.round+' 局 · 你在'+team+'　剩余兵力　蓝队 '+game.tickets.unit+' ／ 橙队 '+game.tickets.hostile+'　'+game.endReason;
    $('panel-main').textContent='再来一局 · '+team;
    $('result-sites').replaceChildren(...game.flags.map(f=>{
      const card=document.createElement('div'),title=document.createElement('dt'),result=document.createElement('dd');
      const call=document.createElement('b'),status=document.createElement('strong');
      call.textContent=f.call;title.append(call,' '+f.name);
      card.style.setProperty('--state',colors[f.owner??'neutral']);
      status.textContent=f.owner?teamLabel[f.owner]+'占领':'中立';
      result.append(status);card.append(title,result);
      return card;
    }));
  }
  return {begin,update,finish};
}
