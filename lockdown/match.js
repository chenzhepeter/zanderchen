import { BOUNDS, ENTRY, UPPER, ROUTES, VARIANTS, SOLIDS, SLAB_SOLIDS, ROUND_TIME, DEFUSE_TIME,
  block, closedGate, routePoint, stairsAt, surfaces } from './tower.js';
import { GADGETS, nearestDoor, throughSmoke, updateEquipment, useEquipment } from './equipment.js';

export const WEAPONS = [
  { name: '战术卡宾枪', capacity: 26, stock: 104, interval: .118, reload: 1.56, body: 34, head: 100 },
  { name: '备用手枪', capacity: 12, stock: 36, interval: .241, reload: 1.21, body: 28, head: 84 },
  { name: '精确狙击枪', capacity: 5, stock: 20, interval: 1.05, reload: 2.05, body: 76, head: 100 },
];
export const RESPAWN_TIME = 5;
const FRONT_KITS = [
  {primary:0,grenade:2,smoke:1,decoy:0,trip:0,wedge:0},
  {primary:2,grenade:1,smoke:1,decoy:0,trip:0,wedge:0},
  {primary:0,grenade:1,smoke:2,decoy:0,trip:0,wedge:1},
  {primary:0,grenade:1,smoke:1,decoy:1,trip:0,wedge:0},
];
const GUARD_KITS = [
  {primary:0,grenade:1,smoke:1,decoy:1,trip:0,wedge:0},
  {primary:2,grenade:1,smoke:1,decoy:0,trip:0,wedge:0},
  {primary:0,grenade:1,smoke:1,decoy:0,trip:1,wedge:0},
  {primary:0,grenade:2,smoke:1,decoy:0,trip:0,wedge:0},
  {primary:0,grenade:1,smoke:2,decoy:0,trip:0,wedge:1},
];
const GUARD_REENTRY = {
  server:[[-24,-14],[-16,-17],[-8,-27],[-19,-8.5],[-22,-3]],
  archive:[[20,-14],[19,-9],[7,-28],[14.6,-13],[29,-16]],
  meeting:[[17,23],[27,24],[10.9,4],[19,-4],[26,2]],
};
const RADIUS = .33;
const ATTACK_RANGE = 26;
const SPACING = 1.12;
const W = Math.ceil((BOUNDS.x2-BOUNDS.x1)/SPACING);
const D = Math.ceil((BOUNDS.z2-BOUNDS.z1)/SPACING);
const DELTAS = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const RISE = .29;
const STEPS = ROUTES.flatMap(r=>Array.from({length:16},(_,i)=>{
  const depth=(r.z2-r.z1)/16;
  return block((r.x1+r.x2)/2,r.z2-(i+.5)*depth,r.x2-r.x1,depth,UPPER*(i+1)/16,0,'step');
}));

export const clamp = (x,a,b)=>Math.max(a,Math.min(b,x));
export const distance = (a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
export const alive = a=>a.hp>0;
const sameFloor = (a,b)=>Math.abs(a.y-b.y)<.9;
const eye = a=>[a.x,a.y+(a.crouch?1.15:1.64),a.z];
const extent = (b,x,y,z,r,h)=>Math.abs(x-b.x)<b.w/2+r && Math.abs(z-b.z)<b.d/2+r && y+.035<b.y+b.h && y+h>b.y+.04;

function rayBox(o,d,b) {
  const x=b.x-o[0], y=b.y+b.h/2-o[1], z=b.z-o[2];
  const w=b.w*.5,h=b.h*.5,l=b.d*.5;
  let enter=0, exit=Infinity;
  for (let j=0;j<3;j++) {
    const dir=d[j], c=j===0?x:j===1?y:z, r=j===0?w:j===1?h:l;
    if (Math.abs(dir)<.000001) { if(Math.abs(c)>r)return Infinity; continue; }
    const a=(c-r)/dir, g=(c+r)/dir;
    enter=Math.max(enter,Math.min(a,g)); exit=Math.min(exit,Math.max(a,g));
    if(enter>exit)return Infinity;
  }
  return enter;
}

export function rayWorld(game,o,d,limit) {
  let result=limit;
  for(const b of game.rays) result=Math.min(result,rayBox(o,d,b));
  return result;
}

function visible(game,a,b) {
  const o=eye(a);
  const d=[b.x-o[0],b.y+(b.crouch?1:1.44)-o[1],b.z-o[2]];
  const len=Math.hypot(...d);
  const end=o.map((v,i)=>v+d[i]);
  return len<.07 || (!throughSmoke(game,o,end)&&rayWorld(game,o,d.map(v=>v/len),len)>=len-.12);
}

function supported(x,z,y,step) {
  let floor=-Infinity;
  for(const s of surfaces(x,z)) if(s<=y+step && s>floor)floor=s;
  return floor;
}

function blocked(game,x,y,z,r,h) {
  return !Number.isFinite(y) || x<BOUNDS.x1+r || x>BOUNDS.x2-r || z<BOUNDS.z1+r || z>BOUNDS.z2-r
    || game.solids.some(b=>extent(b,x,y,z,r,h));
}

function neighborSurface(game,x,z,y,step,r,h) {
  const floor=supported(x,z,y,step);
  if (stairsAt(x,z) && !Number.isFinite(floor)) return null;
  return blocked(game,x,floor,z,r,h) ? null : floor;
}

function gridCell(x,z) {
  return clamp(Math.floor((x-BOUNDS.x1)/SPACING),0,W-1)
    +clamp(Math.floor((z-BOUNDS.z1)/SPACING),0,D-1)*W;
}

function makeNavigation(game) {
  const grid=Array.from({length:W*D},()=>[]);
  const nodes=[];
  for(let i=0;i<grid.length;i++) {
    const x=BOUNDS.x1+(i%W+.5)*SPACING,z=BOUNDS.z1+(Math.floor(i/W)+.5)*SPACING;
    for(const y of surfaces(x,z)) {
      if(blocked(game,x,y,z,.37,1.68))continue;
      const n={x,y,z,i,id:nodes.length,links:[]};
      grid[i].push(n);nodes.push(n);
    }
  }
  for(const n of nodes) for(const [dx,dz] of DELTAS) {
    if(n.i%W+dx<0 || n.i%W+dx>=W)continue;
    const j=n.i+dx+dz*W;
    for(const other of (grid[j]||[])) {
      if(Math.abs(other.y-n.y)>.68)continue;
      const y=(n.y+other.y)/2;
      if(blocked(game,(n.x+other.x)/2,y,(n.z+other.z)/2,.39,1.68))continue;
      n.links.push(other.id);
    }
  }
  return {grid,nodes,fields:new Map()};
}

export function nearestNode(game,p) {
  const {grid}=game.nav;
  const index=gridCell(p.x,p.z), col=index%W,row=Math.floor(index/W);
  let best=null, score=Infinity;
  for(let dz=-2;dz<=2;dz++) for(let dx=-2;dx<=2;dx++) {
    if(col+dx<0||col+dx>=W||row+dz<0||row+dz>=D)continue;
    for(const n of grid[index+dx+W*dz]) {
      if(Math.abs(n.y-p.y)>1.18)continue;
      const d=distance(n,p);
      if(d<score){score=d;best=n;}
    }
  }
  return best;
}

function field(game, target) {
  const {fields,nodes}=game.nav;
  if(fields.has(target.id))return fields.get(target.id);
  const cost=new Int16Array(nodes.length).fill(-1);
  const queue=new Uint16Array(nodes.length);
  let end=1;
  queue[0]=target.id;cost[target.id]=0;
  for(let j=0;j<end;j++) {
    const n=queue[j];
    for(const id of nodes[n].links) if(cost[id]<0) {
      cost[id]=cost[n]+1;queue[end++]=id;
    }
  }
  if(fields.size>=48) fields.delete(fields.keys().next().value);
  fields.set(target.id,cost);
  return cost;
}

export function routeBetween(game, from, to) {
  const start=nearestNode(game,from), goal=nearestNode(game,to);
  if(!start||!goal)return [];
  const costs=field(game,goal);
  if(costs[start.id]<0)return [];
  const path=[start];
  while(path.at(-1).id!==goal.id) {
    const n=path.at(-1);
    path.push(game.nav.nodes[n.links.find(id=>costs[id]===costs[n.id]-1)]);
  }
  return path;
}

function pathStep(game,actor,goal) {
  const target=nearestNode(game,goal), current=nearestNode(game,actor);
  if(!target||!current)return actor;
  const cost=field(game,target);
  if(current===target || distance(actor,goal)<1.0)return goal;
  let chosen=current, best=cost[current.id]<0?Infinity:cost[current.id];
  for(const i of current.links) {
    if(cost[i]<0||cost[i]>=best)continue;
    const n=game.nav.nodes[i];
    const midway=neighborSurface(game,(actor.x+n.x)/2,(actor.z+n.z)/2,Math.max(actor.y,n.y),.15,.34,1.63);
    if(midway===null || Math.abs(midway-actor.y)>.72)continue;
    chosen=n;best=cost[i];
  }
  return chosen;
}

function fixPoint(game,p) {
  if(!blocked(game,p.x,p.y,p.z,.36,1.65))return p;
  const n=nearestNode(game,p);
  return n?{x:n.x,y:n.y,z:n.z}:p;
}

const ammunition = ()=>WEAPONS.map(w=>({rounds:w.capacity,reserve:w.stock}));

function person(id,team,p,loadout) {
  return { id,team,...p,hp:100,yaw:team==='unit'?0:Math.PI,pitch:0,crouch:false,
    fallAt:Infinity,shootAt:0,next:0,hitAt:-10,thinkAt:id*.013,target:null,readyAt:Infinity,
    stride:0,approach:0,route:null,nextStep:0,heard:null,
    home:p,loadout,kit:{...loadout},weapon:loadout.primary,ammo:ammunition(),
    reloadAt:0,equipAt:0,checkKitAt:3+id*.43,actionUntil:0,action:null,
    respawnAt:Infinity,shieldUntil:0,life:0,killCount:0,deathCount:0,
  };
}

export function createMatch(variantId='server',primary=0) {
  const variant=VARIANTS.find(v=>v.id===variantId)||VARIANTS[0];
  const gate=closedGate(variant);
  const game={variant,gate,solids:[...SOLIDS,gate],rays:[...SOLIDS,...SLAB_SOLIDS,...STEPS,gate],
    time:0,remaining:ROUND_TIME,status:'playing',endReason:'',events:[],hold:0,defuser:null,
    order:'advance',orderSpot:null,seed:913+VARIANTS.indexOf(variant)*137,lastNoise:null,beepAt:0,actors:[],
    devices:[],smokes:[],wedges:[],nextObject:1};
  game.nav=makeNavigation(game);
  const player=Object.assign(person(0,'unit',ENTRY,{primary:primary===2?2:0,grenade:2,smoke:2,decoy:1,trip:1,wedge:1}),{
    recoil:0,vx:0,vz:0,vy:0,grounded:true,body:1.7,
  });
  game.player=player;
  const routes=ROUTES.filter(r=>r.id!==variant.closed);
  const nearest=[...routes].sort((a,b)=>distance(routePoint(a,true),variant.bomb)-distance(routePoint(b,true),variant.bomb));
  game.actors=[player,...Array.from({length:4},(_,i)=>{
    const spawn={x:[-2.9,3.1,-7.4,7.3][i],y:0,z:[20.8,20.6,24.2,24.3][i]};
    const ally=person(i+1,'unit',spawn,FRONT_KITS[i]);
    ally.route=nearest[i];
    return ally;
  }),...variant.defenders.map(([x,z,y=UPPER],i)=>{
    const enemy=person(i+5,'hostile',fixPoint(game,{x,y,z}),GUARD_KITS[i]);
    enemy.post={x:enemy.x,y:enemy.y,z:enemy.z};
    return enemy;
  })];
  return game;
}

function move(game,a,dx,dz,dt) {
  const startX=a.x,startZ=a.z;
  const player=a===game.player,h=a.crouch?1.22:1.7;
  for(const [u,v] of [[dx,0],[0,dz]]) {
    if(!u&&!v)continue;
    const x=a.x+u,z=a.z+v;
    const floor=supported(x,z,a.y,RISE);
    if(!Number.isFinite(floor))continue;
    const below=a.y-floor;
    if(!player && below>.56)continue;
    const y=player&&!a.grounded?Math.max(a.y,floor):below>.35?a.y:floor;
    if(blocked(game,x,y,z,RADIUS,h))continue;
    a.x=x;a.z=z;a.y=y;
    if(player && below>.35)a.grounded=false;
  }
  a.stride=Math.hypot(a.x-startX,a.z-startZ)/dt;
}

export function aimVector(a) {
  const w=Math.cos(a.pitch);
  return [Math.sin(a.yaw)*w,Math.sin(a.pitch),-Math.cos(a.yaw)*w];
}

function random(game) {
  game.seed=(Math.imul(game.seed,1664525)+1013904223)>>>0;
  return game.seed/4294967296;
}

function finish(game,status,reason) {
  game.status=status;game.endReason=reason;
  game.events.push({type:status});
}

function damage(game,a,amt,source,head) {
  if(!alive(a)||a.shieldUntil>game.time)return;
  a.hp=Math.max(0,a.hp-amt);a.hitAt=game.time;
  if(a===game.player)game.events.push({type:'hurt',source});
  if(a.hp===0){
    a.fallAt=game.time;
    a.respawnAt=game.time+RESPAWN_TIME;
    a.deathCount++;
    source.killCount++;
    game.events.push({type:'down',source,actor:a,head});
  }
}

function reentry(game,a) {
  if(a.team==='unit')return fixPoint(game,a.home);
  const choices=GUARD_REENTRY[game.variant.id];
  let best=a.home,score=-Infinity;
  for(let i=0;i<choices.length;i++){
    const [x,z]=choices[(i+a.id+a.life)%choices.length];
    const point={x,y:UPPER,z};
    if(supported(x,z,UPPER,.015)<UPPER-.03||blocked(game,x,UPPER,z,.42,1.7))continue;
    let enemyDist=28;
    for(const foe of game.actors) if(foe.team!==a.team&&alive(foe)) enemyDist=Math.min(enemyDist,distance(foe,point));
    const rank=Math.min(enemyDist,13)-i*.4;
    if(rank>score){best=point;score=rank;}
  }
  return best;
}

function respawn(game,a) {
  const p=reentry(game,a);
  Object.assign(a,p,{
    hp:100,life:a.life+1,yaw:a.team==='unit'?0:Math.atan2(game.variant.bomb.x-p.x,p.z-game.variant.bomb.z),pitch:0,
    crouch:false,fallAt:Infinity,respawnAt:Infinity,shieldUntil:game.time+1.12,reloadAt:0,
    next:game.time+.75,shootAt:0,hitAt:-10,thinkAt:game.time+.22,target:null,readyAt:Infinity,
    stride:0,approach:0,heard:null,weapon:a.loadout.primary,ammo:ammunition(),kit:{...a.loadout},
    equipAt:game.time+.7,checkKitAt:game.time+3+a.id*.24,action:null,actionUntil:0,
  });
  if(a===game.player)Object.assign(a,{vx:0,vz:0,vy:0,recoil:0,grounded:true,body:1.7,nextStep:0});
  game.events.push({type:'respawn',actor:a});
}

function rebuild(game){
  game.solids=[...SOLIDS,game.gate,...game.wedges];
  game.rays=[...game.solids,...SLAB_SOLIDS,...STEPS];
  game.nav=makeNavigation(game);
}

const equipmentWorld={supported,blocked,ray:rayWorld,rebuild,damage};

export function equip(game,key){
  const p=game.player;
  if(!GADGETS[key])return false;
  if(alive(p)&&!p.kit[key]){game.events.push({type:'notice',label:GADGETS[key].name+'已用完'});return false;}
  return useEquipment(game,p,key,aimVector(p),equipmentWorld);
}

export function selectWeapon(game,index) {
  if(game.status!=='playing'||!alive(game.player)||!WEAPONS[index])return;
  const p=game.player;
  if(index!==p.loadout.primary&&index!==1)return;
  if(index===p.weapon)return;
  p.weapon=index;p.reloadAt=0;p.next=game.time+.21;p.recoil=0;
  game.events.push({type:'select'});
}

export function reload(game,p=game.player) {
  if(game.status!=='playing'||!alive(p))return;
  const m=p.ammo[p.weapon],w=WEAPONS[p.weapon];
  if(!p.reloadAt&&m.rounds<w.capacity&&m.reserve>0) {
    p.reloadAt=game.time+w.reload;game.events.push({type:'reload',actor:p});
  }
}

function loadMagazine(game,a){
  if(!a.reloadAt||a.reloadAt>game.time)return;
  const m=a.ammo[a.weapon],n=Math.min(WEAPONS[a.weapon].capacity-m.rounds,m.reserve);
  m.rounds+=n;m.reserve-=n;a.reloadAt=0;
}

function shot(game,a,d,base,critical) {
  const from=eye(a);
  let n=rayWorld(game,from,d,63), target=null, head=false;
  for(const b of game.actors) {
    if(!alive(b)||a.team===b.team)continue;
    const high=b.crouch?1.15:1.65;
    const h=rayBox(from,d,block(b.x,b.z,.34,.34,.31,b.y+high-.12));
    const torso=rayBox(from,d,block(b.x,b.z,.66,.58,high-.21,b.y+.13));
    if(Math.min(h,torso)>=n)continue;
    n=Math.min(h,torso);target=b;head=h<=torso;
  }
  if(target)damage(game,target,head?critical:base,a,head);
  else for(const brace of game.wedges) {
    if(rayBox(from,d,brace)>n+.015)continue;
    brace.hp-=base;
    if(brace.hp<=0){
      game.wedges=game.wedges.filter(d=>d!==brace);rebuild(game);
      game.events.push({type:'braceBroken',x:brace.x,y:brace.y,z:brace.z});
    }
    break;
  }
  a.shootAt=game.time+.095;
  a.shieldUntil=0;
  game.lastNoise={x:a.x,y:a.y,z:a.z,team:a.team,until:game.time+2.35};
  game.events.push({type:'shot',actor:a,from,to:from.map((v,i)=>v+d[i]*n),hit:Boolean(target),head});
}

function playerFire(game,focus) {
  const p=game.player,m=p.ammo[p.weapon],w=WEAPONS[p.weapon];
  if(p.reloadAt||game.time<p.next)return;
  if(m.rounds===0){reload(game);return;}
  m.rounds--;p.next=game.time+w.interval;
  const scope = p.weapon===2&&focus;
  const spread=(p.crouch?.0025:.0047)+p.stride*.0065+p.recoil*.017+(!p.grounded?.052:0)+(p.weapon===2&&!scope?.037:0);
  const d=aimVector({yaw:p.yaw+(random(game)-.5)*spread,pitch:p.pitch+p.recoil*.009+(random(game)-.5)*spread});
  shot(game,p,d,w.body,w.head);
  p.recoil=Math.min(4,p.recoil+(p.weapon===0?.54:.69));
}

export function setOrder(game,order) {
  if(game.status!=='playing' || !['advance','follow','hold','defuse'].includes(order))return;
  game.order=order;
  game.orderSpot={x:game.player.x,y:game.player.y,z:game.player.z};
  game.events.push({type:'order',order});
}

function updatePlayer(game,dt,input) {
  const p=game.player;
  if(!alive(p))return;
  p.crouch=Boolean(input.crouch);
  p.body=p.crouch?1.22:1.7;
  const f=input.forward||0,s=input.side||0,len=Math.max(1,Math.hypot(f,s));
  const speed=p.crouch?2.13:input.slow?2.56:5.75;
  const dx=(Math.sin(p.yaw)*f+Math.cos(p.yaw)*s)*speed/len;
  const dz=(-Math.cos(p.yaw)*f+Math.sin(p.yaw)*s)*speed/len;
  const blend=1-Math.exp(-dt*(f||s?13.5:23));
  p.vx+=(dx-p.vx)*blend;p.vz+=(dz-p.vz)*blend;
  move(game,p,p.vx*dt,p.vz*dt,dt);
  if(input.jump&&p.grounded&&!p.crouch){p.grounded=false;p.vy=5.25;}
  if(!p.grounded){
    p.vy-=17.8*dt;
    let y=p.y+p.vy*dt;
    const floor=supported(p.x,p.z,p.y,.015);
    if(y<=floor && p.vy<=0){p.y=floor;p.vy=0;p.grounded=true;}
    else if(!blocked(game,p.x,y,p.z,RADIUS,p.body))p.y=y;
    else if(p.vy>0)p.vy=0;
  }
  loadMagazine(game,p);
  p.recoil=Math.max(0,p.recoil-dt*(game.time-p.shootAt>.12?6.3:2.2));
  if(p.stride>1.0&&p.grounded&&p.nextStep<=game.time){
    p.nextStep=game.time+(input.slow?.44:.32);
    if(!input.slow&&!p.crouch)game.lastNoise={x:p.x,y:p.y,z:p.z,team:p.team,until:game.time+.85};
    game.events.push({type:'step',actor:p,soft:input.slow||p.crouch});
  }
  if(input.fire&&!input.interact)playerFire(game,input.aim);
}

function candidates(game,a) {
  let best=null, rank=ATTACK_RANGE;
  for(const b of game.actors) {
    if(b.team===a.team||!alive(b))continue;
    const d=distance(a,b);
    if(d>=rank||!visible(game,a,b))continue;
    const bearing=Math.atan2(b.x-a.x,a.z-b.z);
    const delta=Math.atan2(Math.sin(bearing-a.yaw),Math.cos(bearing-a.yaw));
    if(d>6&&Math.abs(delta)>1.69&&a.target!==b&&game.time-a.hitAt>.48)continue;
    best=b;rank=d;
  }
  return best;
}

function coverPoint(game,a) {
  const index=(a.id-1)%4;
  const angle=index*Math.PI/2+.37;
  const spot={x:game.variant.bomb.x+Math.cos(angle)*4.2,y:UPPER,z:game.variant.bomb.z+Math.sin(angle)*4.2};
  return fixPoint(game,spot);
}

function botGoal(game,a) {
  if(a.team==='hostile') {
    if(game.defuser!==null&&game.hold>.2)return game.variant.bomb;
    if(a.heard&&a.heard.until>game.time)return a.heard;
    return a.post;
  }
  const p=game.player,b=game.variant.bomb;
  if(game.defuser===a.id)return b;
  if(game.order==='advance'&&a.heard?.decoy&&a.heard.until>game.time)return a.heard;
  if(game.order==='hold'&&alive(p)){
    const q=game.orderSpot;
    return fixPoint(game,{x:q.x+(a.id%2?-1:1)*(2+a.id*.43),y:q.y,z:q.z+(a.id<3?1.9:-1.9)});
  }
  if(game.order==='follow'&&alive(p))return p;
  if(a.y>=UPPER-.03)a.approach=2;
  if(a.approach<2&&a.route){
    const via=routePoint(a.route,a.approach===1);
    if(distance(a,via)>1.4)return via;
    a.approach++;
    return a.approach===2?coverPoint(game,a):routePoint(a.route,true);
  }
  return coverPoint(game,a);
}

function botEquipment(game,a,target,range,task){
  if(task||a.checkKitAt>game.time)return;
  a.checkKitAt=game.time+1.30+random(game)*1.38;
  if(target&&range>5&&range<12&&a.kit.grenade&&random(game)<.49){
    const yaw=Math.atan2(target.x-a.x,a.z-target.z);
    useEquipment(game,a,'grenade',aimVector({yaw,pitch:.09}),equipmentWorld);
  } else if(a.kit.smoke&&target&&range>7.2&&(a.hp<66||a.id===3)&&random(game)<.5) {
    const yaw=Math.atan2(target.x-a.x,a.z-target.z);
    useEquipment(game,a,'smoke',aimVector({yaw,pitch:-.13}),equipmentWorld);
  } else if(a.team==='hostile'&&!target&&distance(a,game.variant.bomb)<11.8&&game.time>10&&random(game)<.52){
    const key=a.kit.trip?'trip':a.kit.decoy?'decoy':a.kit.wedge&&nearestDoor(game,a)?'wedge':null;
    if(key)useEquipment(game,a,key,aimVector(a),equipmentWorld);
  }
}

function botFire(game,a,target,delta){
  if(game.time<a.next||game.time<a.readyAt||a.reloadAt)return;
  let m=a.ammo[a.weapon];
  if((a.weapon===2&&delta<6.6)||(m.rounds<=0&&a.weapon!==1&&delta<8.5&&a.ammo[1].rounds>0)){
    a.weapon=1;a.next=game.time+.26;return;
  }
  if(a.weapon===1&&delta>10.3&&a.ammo[a.loadout.primary].rounds>0){
    a.weapon=a.loadout.primary;a.next=game.time+.27;return;
  }
  m=a.ammo[a.weapon];
  if(!m.rounds){reload(game,a);return;}
  const from=eye(a), toward=[target.x-a.x,target.y+(target.crouch?.93:1.21)-from[1],target.z-a.z];
  const len=Math.hypot(...toward),marksman=a.weapon===2,sidearm=a.weapon===1;
  if(len<.08)return;
  const enemy=a.team==='hostile';
  const spread=(marksman?.044:enemy?.070:.080)*(delta>13?1.17:.77);
  const adjusted=toward.map(v=>v/len+(random(game)-.5)*spread);
  const size=Math.hypot(...adjusted);
  const base=marksman?(enemy?46:50):sidearm?(enemy?12:14):enemy?19:21;
  shot(game,a,adjusted.map(v=>v/size),base,marksman?72:base+12);
  m.rounds--;
  a.next=game.time+(marksman?1.18:sidearm?.53:enemy?.47:.43)+random(game)*.21;
}

function updateBot(game,a,dt) {
  if(!alive(a))return;
  loadMagazine(game,a);
  let target=a.target;
  if(game.time>=a.thinkAt||(target&&!alive(target))){
    const previous=target;
    target=candidates(game,a);
    a.target=target;
    if(target&&target!==previous)a.readyAt=game.time+(a.team==='unit'?.27:.30)+random(game)*.19;
    const heard=game.lastNoise;
    if(!target&&heard&&heard.team!==a.team&&(heard.decoy||(a.team==='hostile'&&a.id%2))&&heard.until>game.time&&distance(a,heard)<23)
      a.heard={...heard,until:game.time+3.8};
    a.thinkAt=game.time+.11+(a.id%4)*.037;
  }
  const delta=target?distance(a,target):Infinity;
  const task=game.defuser===a.id;
  const fighting=!task&&target&&alive(target)&&visible(game,a,target);
  a.crouch=Boolean(task&&canDefuse(game,a)||fighting&&a.id%3===0&&delta>7.0);
  botEquipment(game,a,fighting?target:null,delta,task);
  if(fighting)botFire(game,a,target,delta);
  const goal=botGoal(game,a);
  const next=pathStep(game,a,goal);
  let x=next.x-a.x,z=next.z-a.z,k=Math.hypot(x,z);
  if(k>.27){x/=k;z/=k;}else{x=0;z=0;}
  if(fighting){
    const turn=a.id%2?1:-1;
    const side=Math.sin(game.time*1.93+a.id)*.64;
    x=(a.z-target.z)/Math.max(delta,.2)*side*turn;
    z=(target.x-a.x)/Math.max(delta,.2)*side*turn;
    if(delta<4.3){x+=(a.x-target.x)*.13;z+=(a.z-target.z)*.13;}
  }
  for(const buddy of game.actors) {
    if(buddy===a||!alive(buddy)||!sameFloor(a,buddy))continue;
    const d=Math.hypot(a.x-buddy.x,a.z-buddy.z);
    if(d>.04&&d<.86){const push=(.86-d)/d;x+=(a.x-buddy.x)*push;z+=(a.z-buddy.z)*push;}
  }
  const s=task&&canDefuse(game,a)?0:fighting?2.0:a.team==='unit'?4.45:3.05;
  const norm=Math.max(1,Math.hypot(x,z));
  move(game,a,x*s*dt/norm,z*s*dt/norm,dt);
  const aim=fighting?target:k>.26?next:null;
  if(aim) {
    const yaw=Math.atan2(aim.x-a.x,a.z-aim.z), diff=yaw-a.yaw;
    a.yaw+=Math.atan2(Math.sin(diff),Math.cos(diff))*Math.min(1,dt*9);
  }
  a.pitch+=((fighting?Math.atan2(target.y-a.y,Math.max(delta,.5)):0)-a.pitch)*Math.min(1,dt*7);
}

export function canDefuse(game,a=game.player) {
  return alive(a)&&sameFloor(a,game.variant.bomb)&&distance(a,game.variant.bomb)<2.05;
}

function chooseDefuser(game,input) {
  const p=game.player;
  if(input.interact&&canDefuse(game,p)&&game.time-p.hitAt>.27)return p;
  if(alive(p)&&(game.order!=='defuse'||distance(p,game.variant.bomb)>17.5))return null;
  const squad=game.actors.filter(a=>a.id!==0&&a.team==='unit'&&alive(a));
  const active=squad.find(a=>a.id===game.defuser);
  if(active)return active;
  const goal=nearestNode(game,game.variant.bomb);
  if(!goal)return null;
  const costs=field(game,goal);
  let chosen=null, best=Infinity;
  for(const a of squad){
    const n=nearestNode(game,a), cost=n?costs[n.id]:-1;
    if(cost>=0&&cost<best){chosen=a;best=cost;}
  }
  return chosen;
}

export function tick(game,dt,input={}) {
  if(game.status!=='playing'||dt<=0)return;
  game.time+=dt;
  game.remaining=Math.max(0,ROUND_TIME-game.time);
  if(game.remaining<=1e-6){finish(game,'lost','倒计时归零');return;}
  if(game.time>=game.beepAt){
    game.events.push({type:'beep'});
    game.beepAt=game.time+clamp(.27+game.remaining*.009,.27,1.3);
  }
  for(const a of game.actors)if(!alive(a)&&a.respawnAt<=game.time+1e-6)respawn(game,a);
  updatePlayer(game,dt,input);
  updateEquipment(game,dt,equipmentWorld);
  const doing=chooseDefuser(game,input);
  const id=doing?.id??null;
  if(game.defuser!==id){game.defuser=id;game.hold=0;}
  for(const a of game.actors.slice(1))updateBot(game,a,dt);
  if(doing&&canDefuse(game,doing)&&game.time-doing.hitAt>.27){
    if(!game.hold)game.events.push({type:'defuseStart',actor:doing});
    game.hold+=dt;
    if(game.hold+1e-6>=DEFUSE_TIME){game.hold=DEFUSE_TIME;finish(game,'won','装置已停机');return;}
  }else game.hold=0;
}
