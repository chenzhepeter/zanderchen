export const GADGETS = {
  grenade: { key: 'G', name: '手雷', color: 0xeac387 },
  smoke: { key: '4', name: '烟雾弹', color: 0xa9ced7 },
  decoy: { key: '5', name: '诡雷', color: 0xf2a778 },
  trip: { key: '6', name: '绊雷', color: 0xe97769 },
  wedge: { key: '7', name: '门档', color: 0x82d5cb },
};
const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const clamp = (v,a,b) => Math.min(b,Math.max(a,v));
export const GRENADE_RADIUS = 7.75;
export const TRAP_HITS_REQUIRED = 3;
const GRENADE_DAMAGE = 72;
const SMOKE_RADIUS = 4;
const SMOKE_DURATION = 13;
const PLACEMENT_DURATION = 90;
const TEAM_LIMIT_PER_TYPE = 4;

export function preparationAllows(game,actor,key){
  return !game.prepRemaining||actor.team==='hostile'&&(key==='decoy'||key==='trip'||key==='wedge');
}

export function nearestDoor(game, actor) {
  let nearest=null, best=3.05;
  for(const d of game.map.DOORWAYS){
    if(Math.abs(d.y-actor.y)>.55||game.wedges.some(w=>w.id===d.id))continue;
    const delta=dist(actor,d);
    if(delta>=best)continue;
    nearest=d;best=delta;
  }
  return nearest;
}

function overlapsDoor(a,d){
  return a.hp>0&&Math.abs(a.y-d.y)<1.2
    &&Math.abs(a.x-d.x)<d.w/2+.43&&Math.abs(a.z-d.z)<d.d/2+.43;
}

export function useEquipment(game,a,key,view,world,foeDistance=0){
  if(game.status!=='playing'||a.hp<=0||!GADGETS[key]||!a.kit[key]||a.equipAt>game.time||!preparationAllows(game,a,key))return false;
  const [dx,dy,dz]=view;
  const len=Math.hypot(dx,dz)||1;
  const ux=dx/len,uz=dz/len;
  const placeable=key==='decoy'||key==='trip'||key==='wedge';
  // Set-up and arming take real time, but a prepared defense gets its full
  // lifetime once the attackers are released.
  const until=(game.prepRemaining?game.prepTime:game.time)+PLACEMENT_DURATION;
  const reject=label=>{if(a===game.player)game.events.push({type:'notice',label});return false;};

  if(placeable){
    const deployed=key==='wedge'?game.wedges:game.devices;
    const inUse=deployed.filter(d=>d.owner.team===a.team&&(key==='wedge'||d.key===key)).length;
    if(inUse>=TEAM_LIMIT_PER_TYPE)
      return reject('本队'+GADGETS[key].name+'已达上限（'+TEAM_LIMIT_PER_TYPE+' 个）');
  }
  if(key==='wedge'){
    const d=nearestDoor(game,a);
    if(!d)return reject('靠近一处未加固的门洞');
    if(game.actors.some(other=>overlapsDoor(other,d)))return reject('门洞内有人，暂时无法加固');
    const brace={...d,owner:a,hp:62,until,serial:game.nextObject++};
    game.wedges.push(brace);
    world.rebuild(game,[brace]);
  } else if(placeable){
    const x=a.x+ux*1.18,z=a.z+uz*1.18;
    const y=world.supported(game,x,z,a.y,.22);
    if(!Number.isFinite(y)||Math.abs(y-a.y)>.39||world.blocked(game,x,y,z,.26,.34))
      return reject('前方地面无法布置');
    const e={x,y,z,key,owner:a,serial:game.nextObject++,armAt:game.time+.63,until,signalAt:0,
      hitsLeft:TRAP_HITS_REQUIRED};
    if(key==='trip'){
      const o=[x,y+.29,z];
      e.ax=-uz;e.az=ux;
      e.left=Math.max(0,world.ray(game,o,[-e.ax,0,-e.az],1.9)-.12);
      e.right=Math.max(0,world.ray(game,o,[e.ax,0,e.az],1.9)-.12);
      if(e.left+e.right<1.05)return reject('这里太窄，绊雷无法展开');
    }
    game.devices.push(e);
  }else{
    const y=a.y+(a.crouch?.96:1.28);
    const offset=.41, x=a.x+ux*offset,z=a.z+uz*offset;
    if(world.ray(game,[a.x,y,a.z],[ux,0,uz],.5)<offset+.055||world.blocked(game,x,y-.06,z,.06,.12))
      return reject('前方遮挡，无法投掷');
    const smoke=key==='smoke',speed=smoke?21.5:22.5;
    let horizontal=len*speed,vy=clamp(2.7+dy*speed,-12,11.4);
    if(foeDistance){
      // Match the flat-floor travel of the 60 Hz bounce animation. A throw
      // samples the range once, never steering towards an actor in flight.
      const reach=smoke?foeDistance-Math.min(3,foeDistance*.16):foeDistance;
      horizontal=Math.min(speed,(reach-offset)/(a.crouch?.99:1.055));
      vy=4.2;
    }
    game.devices.push({x,y,z,key,owner:a,serial:game.nextObject++,
      vx:ux*horizontal,vz:uz*horizontal,vy,until:game.time+(smoke?1.16:1.4)});
  }
  a.kit[key]--;
  a.equipAt=game.time+(placeable?.52:.62);
  a.actionUntil=game.time+(placeable?.53:.6);
  a.action=key;
  a.reloadAt=0;
  a.next=Math.max(a.next,a.equipAt);
  game.events.push({type:'equipment',actor:a,key});
  return true;
}

export function smokeGrowth(game,fog){
  return clamp((game.time-fog.born)*2.7,.28,1);
}

export function smokeDensity(game,fog){
  return clamp((fog.until-game.time)*.7,0,1);
}

export function smokeOpacity(game,from,to) {
  let opacity=0;
  for(const fog of game.smokes){
    const m=[from[0]-fog.x,(from[1]-fog.y-1.08)*1.72,from[2]-fog.z];
    const d=[to[0]-from[0],(to[1]-from[1])*1.72,to[2]-from[2]];
    const denom=d[0]**2+d[1]**2+d[2]**2;
    const t=denom?clamp(-(m[0]*d[0]+m[1]*d[1]+m[2]*d[2])/denom,0,1):0;
    const r=fog.radius*smokeGrowth(game,fog);
    if(Math.hypot(m[0]+d[0]*t,m[1]+d[1]*t,m[2]+d[2]*t)>=r)continue;
    opacity=Math.max(opacity,smokeDensity(game,fog));
    if(opacity===1)break;
  }
  return opacity;
}

export function throughSmoke(game,from,to) {
  return smokeOpacity(game,from,to)>=.5;
}

function arc(game,d,dt,world) {
  d.vy-=13.4*dt;
  const velocity=[d.vx,d.vy,d.vz], len=Math.hypot(...velocity);
  if(len<.001)return;
  const ray=velocity.map(v=>v/len);
  const impact={};
  const hit=world.ray(game,[d.x,d.y,d.z],ray,len*dt,false,impact);
  if(impact.block){
    const point=[d.x+ray[0]*hit,d.y+ray[1]*hit,d.z+ray[2]*hit];
    const [nx,ny,nz]=world.normal(impact.block,point);
    d.x=point[0]+nx*.055;d.y=point[1]+ny*.055;d.z=point[2]+nz*.055;
    // Preserve tangential motion along angled masonry and curved stair risers.
    if(nx&&nz){
      const normalSpeed=d.vx*nx+d.vz*nz;
      d.vx=d.vx*.67-.96*normalSpeed*nx;
      d.vz=d.vz*.67-.96*normalSpeed*nz;
    }else{
      d.vx*=nx?-.29:.67;d.vz*=nz?-.29:.67;
    }
    d.vy*=ny?-.31:.67;
  }else{
    d.x+=d.vx*dt;d.y+=d.vy*dt;d.z+=d.vz*dt;
  }
  const y=world.supported(game,d.x,d.z,d.y,.14);
  if(Number.isFinite(y)&&d.y<y+.16){d.y=y+.16;d.vy=Math.abs(d.vy)*.31;d.vx*=.67;d.vz*=.67;}
}

function trigger(d,a){
  if(Math.abs(d.y-a.y)>.8||d.owner.team===a.team||a.hp<=0)return false;
  if(d.key==='decoy')return dist(d,a)<1.92;
  const x=a.x-d.x,z=a.z-d.z;
  const along=x*d.ax+z*d.az, across=x*d.az-z*d.ax;
  return along>=-d.left-.17&&along<=d.right+.17&&Math.abs(across)<.46;
}

function burst(game,d,world){
  const strength=d.key==='grenade'?GRENADE_DAMAGE:d.key==='trip'?52:48;
  const radius=d.key==='grenade'?GRENADE_RADIUS:d.key==='trip'?2.85:3.4;
  const o=[d.x,d.y+.20,d.z];
  for(const a of game.actors){
    if(a.team===d.owner.team||a.hp<=0)continue;
    const delta=[a.x-o[0],a.y+.62-o[1],a.z-o[2]],len=Math.hypot(...delta);
    if(len>=radius||len<.005||world.ray(game,o,delta.map(v=>v/len),len)<len-.22)continue;
    world.damage(game,a,Math.round(strength*(1-.76*len/radius)),d.owner);
  }
  game.events.push({type:'blast',key:d.key,team:d.owner.team,x:d.x,y:d.y,z:d.z});
}

export function updateEquipment(game,dt,world){
  const live=[];
  game.smokes=game.smokes.filter(fog=>fog.until>game.time);
  for(const d of game.devices){
    if(d.key==='grenade'||d.key==='smoke'){
      arc(game,d,dt,world);
      if(d.until>game.time){live.push(d);continue;}
      if(d.key==='smoke'){
        const support=world.supported(game,d.x,d.z,d.y,.13);
        const y=Number.isFinite(support)&&d.y-support<1.3?support:d.y;
        game.smokes.push({x:d.x,y,z:d.z,serial:d.serial,born:game.time,until:game.time+SMOKE_DURATION,radius:SMOKE_RADIUS});
        game.events.push({type:'fog',x:d.x,y,z:d.z});
      }else burst(game,d,world);
    }else{
      if(d.until<=game.time+1e-6)continue;
      if(d.armAt<=game.time&&game.actors.some(a=>trigger(d,a))){
        burst(game,d,world);continue;
      }
      if(d.key==='decoy'&&d.armAt<=game.time&&d.signalAt<=game.time){
        d.signalAt=game.time+1.67;
        game.lastNoise={x:d.x,y:d.y,z:d.z,team:d.owner.team,until:game.time+2.9,decoy:true};
        game.events.push({type:'decoy',x:d.x,y:d.y,z:d.z});
      }
      live.push(d);
    }
  }
  game.devices=live;
  const active=game.wedges.filter(d=>d.until>game.time+1e-6&&d.hp>0);
  if(active.length!==game.wedges.length){
    const removed=game.wedges.filter(w=>!active.includes(w));
    game.wedges=active;
    world.rebuild(game,removed);
  }
}
