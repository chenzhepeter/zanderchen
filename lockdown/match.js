import { BOUNDS, ENTRY, UPPER, ROUTES, VARIANTS, SOLIDS, SLAB_SOLIDS, ROUND_TIME, DEFUSE_TIME, MEDKIT_POINTS,
  block, closedGate, routePoint, surfaces } from './tower.js';
import { GADGETS, nearestDoor, throughSmoke, updateEquipment, useEquipment } from './equipment.js';

export const WEAPONS = [
  { key:'2', name: '战术冲锋枪', capacity: 26, stock: 104, interval: .118, reload: 1.56, body: 34, head: 100 },
  { key:'1', name: '备用手枪', capacity: 12, stock: 36, interval: .241, reload: 1.21, body: 28, head: 84 },
  { key:'3', name: '精确狙击枪', capacity: 5, stock: 20, interval: 1.05, reload: 2.05, body: 76, head: 100 },
];
export const RESPAWN_TIME = {unit:5,hostile:8};
export const GUARD_SPAWN_DISTANCE = 12;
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
  meeting:[[18,26],[27,24],[5,3.8],[19,-4],[28,1.3]],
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

export function rayWorld(game,o,d,limit,throughGlass=false) {
  let result=limit;
  for(const b of game.rays){
    if(throughGlass&&b.kind==='glass')continue;
    result=Math.min(result,rayBox(o,d,b));
  }
  return result;
}

function clearLine(game,o,end,{smoke=true,throughGlass=true}={}) {
  const d=end.map((v,i)=>v-o[i]);
  const len=Math.hypot(...d);
  return len<.07 || ((!smoke||!throughSmoke(game,o,end))&&rayWorld(game,o,d.map(v=>v/len),len,throughGlass)>=len-.09);
}

const visible=(game,a,b)=>clearLine(game,eye(a),[b.x,b.y+(b.crouch?1:1.44),b.z]);

function supported(x,z,y,step) {
  let floor=-Infinity;
  for(const s of surfaces(x,z)) if(s<=y+step && s>floor)floor=s;
  return floor;
}

function blocked(game,x,y,z,r,h) {
  return !Number.isFinite(y) || x<BOUNDS.x1+r || x>BOUNDS.x2-r || z<BOUNDS.z1+r || z>BOUNDS.z2-r
    || game.solids.some(b=>extent(b,x,y,z,r,h));
}

function walkClear(game,from,to,r=.36) {
  const n=Math.ceil(Math.hypot(to.x-from.x,to.z-from.z)/.24);
  let y=from.y;
  for(let i=1;i<=n;i++){
    const p=i/n, x=from.x+(to.x-from.x)*p, z=from.z+(to.z-from.z)*p;
    const rise=.21, floor=supported(x,z,y,rise);
    if(y-floor>rise||blocked(game,x,floor,z,r,1.70))return false;
    y=floor;
  }
  return Math.abs(y-to.y)<.2;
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
      if(blocked(game,x,y,z,.37,1.70))continue;
      const n={x,y,z,i,id:nodes.length,links:[]};
      grid[i].push(n);nodes.push(n);
    }
  }
  for(const n of nodes) for(const [dx,dz] of DELTAS) {
    if(n.i%W+dx<0 || n.i%W+dx>=W)continue;
    const j=n.i+dx+dz*W;
    for(const other of (grid[j]||[])) {
      if(other.id<=n.id||Math.abs(other.y-n.y)>.68||!walkClear(game,n,other))continue;
      n.links.push(other.id);
      other.links.push(n.id);
    }
  }
  return {grid,nodes,fields:new Map()};
}

function* localNodes(game,p,radius) {
  const {grid}=game.nav;
  const index=gridCell(p.x,p.z), col=index%W,row=Math.floor(index/W);
  for(let dz=-radius;dz<=radius;dz++) for(let dx=-radius;dx<=radius;dx++) {
    if(col+dx<0||col+dx>=W||row+dz<0||row+dz>=D)continue;
    yield* (grid[index+dx+W*dz]??[]);
  }
}

export function nearestNode(game,p) {
  let best=null, score=Infinity;
  for(const n of localNodes(game,p,2)){
    if(Math.abs(n.y-p.y)>1.18)continue;
    const d=distance(n,p);
    if(d<score){score=d;best=n;}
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
  if(distance(actor,goal)<1.7&&walkClear(game,actor,goal,RADIUS)){
    actor.navStep=null;
    return goal;
  }
  const target=nearestNode(game,goal);
  if(!target)return actor;
  const stored=actor.navStep;
  if(stored?.graph===game.nav&&stored.goal===target&&distance(actor,stored.node)>.24)return stored.node;
  const cost=field(game,target);
  let current=null, closest=Infinity;
  for(const n of localNodes(game,actor,2)){
    const d=distance(actor,n);
    if(cost[n.id]<0||d>=closest||Math.abs(n.y-actor.y)>.68||!walkClear(game,actor,n,RADIUS))continue;
    current=n;closest=d;
  }
  if(!current)return actor;
  let chosen=current, best=Infinity;
  if(current!==target)for(const i of current.links){
    const n=game.nav.nodes[i], avoid=actor.avoid;
    if((avoid?.graph===game.nav&&avoid.node===n&&avoid.until>game.time)||cost[i]<0||cost[i]>cost[current.id]+1)continue;
    const rank=cost[i]+.23*distance(actor,n);
    if(rank<best&&walkClear(game,actor,n,RADIUS)){chosen=n;best=rank;}
  }
  actor.navStep={graph:game.nav,goal:target,node:chosen};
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
    stride:0,approach:0,route:null,nextStep:0,heard:null,contact:null,plan:null,navStep:null,avoid:null,stalledFor:0,
    home:p,loadout,kit:{...loadout},weapon:loadout.primary,ammo:ammunition(),
    reloadAt:0,equipAt:0,checkKitAt:3+id*.43,actionUntil:0,action:null,
    respawnAt:Infinity,shieldUntil:0,life:0,killCount:0,deathCount:0,damageDealt:0,
  };
}

export function createMatch(variantId='server') {
  const variant=VARIANTS.find(v=>v.id===variantId)||VARIANTS[0];
  const gate=closedGate(variant);
  const game={variant,gate,solids:[...SOLIDS,gate],rays:[...SOLIDS,...SLAB_SOLIDS,...STEPS,gate],
    time:0,remaining:ROUND_TIME,status:'playing',endReason:'',events:[],hold:0,defuser:null,
    order:'advance',orderSpot:null,seed:913+VARIANTS.indexOf(variant)*137,lastNoise:null,beepAt:0,actors:[],
    devices:[],smokes:[],wedges:[],brokenGlass:new Set(),nextObject:1,
    medkits:MEDKIT_POINTS.map((point,id)=>({...point,id,used:false}))};
  game.nav=makeNavigation(game);
  const player=Object.assign(person(0,'unit',ENTRY,{primary:0,grenade:2,smoke:2,decoy:1,trip:1,wedge:1}),{
    recoil:0,vx:0,vz:0,vy:0,grounded:true,body:1.7,fallFrom:0,killer:null,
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
  const dealt=Math.min(a.hp,amt);
  a.hp-=dealt;a.hitAt=game.time;
  if(source&&source.team!==a.team)source.damageDealt+=dealt;
  if(source&&a!==game.player)a.contact={x:source.x,y:source.y,z:source.z,crouch:source.crouch,id:source.id,until:game.time+1.9};
  if(a===game.player)game.events.push({type:'hurt',source});
  if(a.hp===0){
    a.fallAt=game.time;
    a.respawnAt=game.time+RESPAWN_TIME[a.team];
    a.deathCount++;
    if(source)source.killCount++;
    if(a===game.player)a.killer=source?.team==='hostile'?source:null;
    game.events.push({type:'down',source,actor:a,head});
  }
}

function reentry(game,a) {
  if(a.team==='unit')return fixPoint(game,a.home);
  const bomb=game.variant.bomb,target=nearestNode(game,bomb);
  if(!target)return null;
  const costs=field(game,target);
  const neighbors=game.actors.filter(alive);
  const choices=GUARD_REENTRY[game.variant.id];
  let best=null,score=-Infinity;
  function consider(point,index,node){
    const fromBomb=Math.hypot(point.x-bomb.x,point.z-bomb.z);
    if(fromBomb<GUARD_SPAWN_DISTANCE||Math.abs(point.y-UPPER)>.03)return;
    if(!node){
      if(supported(point.x,point.z,UPPER,.015)<UPPER-.03||blocked(game,point.x,UPPER,point.z,.42,1.7))return;
      node=nearestNode(game,point);
    }
    if(!node||costs[node.id]<0||neighbors.some(other=>distance(other,point)<1.35))return;
    let enemyDist=26;
    for(const foe of neighbors)if(foe.team!==a.team)enemyDist=Math.min(enemyDist,distance(foe,point));
    const rank=Math.min(enemyDist,18)-index*.4-Math.abs(fromBomb-16)*.19;
    if(rank>score){best=point;score=rank;}
  }
  for(let i=0;i<choices.length;i++){
    const [x,z]=choices[(i+a.id+a.life)%choices.length];
    consider({x,y:UPPER,z},i);
  }
  if(!best){
    for(const n of game.nav.nodes)consider({x:n.x,y:n.y,z:n.z},0,n);
  }
  return best;
}

function respawn(game,a) {
  const p=reentry(game,a);
  if(!p)return;
  Object.assign(a,p,{
    hp:100,life:a.life+1,yaw:a.team==='unit'?0:Math.atan2(game.variant.bomb.x-p.x,p.z-game.variant.bomb.z),pitch:0,
    crouch:false,fallAt:Infinity,respawnAt:Infinity,shieldUntil:game.time+1.12,reloadAt:0,
    next:game.time+.75,shootAt:0,hitAt:-10,thinkAt:game.time+.22,target:null,readyAt:Infinity,
    stride:0,approach:0,heard:null,contact:null,plan:null,navStep:null,avoid:null,stalledFor:0,
    weapon:a.loadout.primary,ammo:ammunition(),kit:{...a.loadout},
    equipAt:game.time+.7,checkKitAt:game.time+3+a.id*.24,action:null,actionUntil:0,
  });
  if(a===game.player)Object.assign(a,{vx:0,vz:0,vy:0,recoil:0,grounded:true,body:1.7,nextStep:0,fallFrom:p.y,killer:null});
  game.events.push({type:'respawn',actor:a});
}

function rebuild(game){
  game.solids=[...SOLIDS.filter(b=>!game.brokenGlass.has(b)),game.gate,...game.wedges];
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
  let n=rayWorld(game,from,d,63,true), target=null, head=false;
  for(const b of game.actors) {
    if(!alive(b)||a.team===b.team)continue;
    const high=b.crouch?1.15:1.65;
    const h=rayBox(from,d,block(b.x,b.z,.34,.34,.31,b.y+high-.12));
    const torso=rayBox(from,d,block(b.x,b.z,.66,.58,high-.21,b.y+.13));
    if(Math.min(h,torso)>=n)continue;
    n=Math.min(h,torso);target=b;head=h<=torso;
  }
  const impacts=[];
  for(const pane of game.solids){
    if(pane.kind!=='glass')continue;
    const at=rayBox(from,d,pane);
    if(at<n)impacts.push({pane,at});
  }
  if(impacts.length){
    for(const {pane,at} of impacts.sort((a,b)=>a.at-b.at)){
      game.brokenGlass.add(pane);
      game.events.push({type:'glassBreak',pane,direction:d,x:from[0]+d[0]*at,y:from[1]+d[1]*at,z:from[2]+d[2]*at});
    }
    rebuild(game);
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
  if(p.grounded)p.fallFrom=p.y;
  move(game,p,p.vx*dt,p.vz*dt,dt);
  if(input.jump&&p.grounded&&!p.crouch){p.grounded=false;p.vy=5.25;}
  if(!p.grounded){
    p.vy-=17.8*dt;
    const y=p.y+p.vy*dt;
    const floor=supported(p.x,p.z,p.y,.015);
    if(y<=floor && p.vy<=0){
      const impact=Math.round((p.fallFrom-floor-1.65)*15);
      p.y=floor;p.vy=0;p.grounded=true;
      if(impact>0){
        damage(game,p,impact);
        game.events.push({type:'landing',actor:p,impact});
        if(!alive(p))return;
      }
    }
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
  if(game.order==='follow'&&alive(p)){
    const spread=(a.id%2?1:-1)*1.7, back=a.id<3?2:4;
    const spot={x:p.x+Math.cos(p.yaw)*spread-Math.sin(p.yaw)*back,y:p.y,
      z:p.z+Math.sin(p.yaw)*spread+Math.cos(p.yaw)*back};
    return walkClear(game,p,spot)?spot:p;
  }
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
  const spread=(marksman?.044:enemy?.070:.080)*(delta>13?1.17:.77)*(a.crouch?.89:1+a.stride*.05);
  const adjusted=toward.map(v=>v/len+(random(game)-.5)*spread);
  const size=Math.hypot(...adjusted);
  const base=marksman?(enemy?46:50):sidearm?(enemy?12:14):enemy?19:21;
  shot(game,a,adjusted.map(v=>v/size),base,marksman?72:base+12);
  m.rounds--;
  a.next=game.time+(marksman?1.18:sidearm?.53:enemy?.47:.43)+random(game)*.21;
}

const intel=(target,until)=>({x:target.x,y:target.y,z:target.z,crouch:target.crouch,id:target.id,until});

function combatPlan(game,a,threat,partners){
  const current=nearestNode(game,a);
  const plan={threat,graph:game.nav,until:game.time+1.85+(a.id%4)*.22,cover:null,peek:null};
  if(!current||Math.abs(a.y-threat.y)>1.0)return plan;
  const steps=field(game,current);
  const support=partners.find(b=>b.contact?.id===threat.id&&b.contact.until>game.time);
  const flank=support&&(support.id<a.id||support.loadout.primary===2)&&a.loadout.primary!==2
    &&(a.team==='hostile'||game.order!=='hold');
  const front=eye(threat);
  const range=distance(a,threat), preferred=a.loadout.primary===2?12:7.6;
  const base=support??a;
  const dx=base.x-threat.x,dz=base.z-threat.z, length=Math.hypot(dx,dz)||1;
  let best=-Infinity;
  for(const n of localNodes(game,a,5)){
    const travel=steps[n.id];
    if(travel<0||travel>8||Math.abs(a.y-n.y)>.42||distance(a,n)>5.8)continue;
    const d=distance(n,threat);
    if(d<Math.min(3.2,range*.73)||d>ATTACK_RANGE)continue;
    const covered=!clearLine(game,front,[n.x,n.y+.98,n.z],{smoke:false});
    const direct=clearLine(game,front,[n.x,n.y+1.56,n.z]);
    if(!covered&&!direct)continue;
    const peek=direct?n:n.links.map(id=>game.nav.nodes[id]).find(p=>Math.abs(n.y-p.y)<.44
      &&clearLine(game,front,[p.x,p.y+1.56,p.z]));
    if(!peek||partners.some(b=>distance(peek,b.plan?.peek??b)<1.06))continue;
    const angle=Math.abs(dx*(peek.z-threat.z)-dz*(peek.x-threat.x))/length;
    const room=partners.reduce((min,b)=>Math.min(min,distance(n,b)),3.2);
    const rank=(covered?flank?2.4:5.4:0)+Math.min(7,angle)*(flank?1.17:.52)+room*.66
      -travel*.37-Math.abs(d-Math.max(preferred,range-4.8))*.27;
    if(rank<=best)continue;
    best=rank;plan.cover=covered?n:null;plan.peek=peek;
  }
  return plan;
}

function updateBot(game,a,dt) {
  if(!alive(a))return;
  loadMagazine(game,a);
  let target=a.target;
  const task=game.defuser===a.id;
  if(game.time>=a.thinkAt||(target&&!alive(target))){
    const previous=target;
    target=candidates(game,a);
    a.target=target;
    if(target)a.contact=intel(target,game.time+2.35);
    if(target&&target!==previous)a.readyAt=game.time+(a.team==='unit'?.27:.30)+random(game)*.19;
    const heard=game.lastNoise;
    if(!target&&heard&&heard.team!==a.team&&(heard.decoy||(a.team==='hostile'&&a.id%2))&&heard.until>game.time&&distance(a,heard)<23)
      a.heard={...heard,until:game.time+3.8};
    a.thinkAt=game.time+.11+(a.id%4)*.037;
  }
  const partners=game.actors.filter(b=>b!==a&&b.id!==0&&b.team===a.team&&alive(b)&&distance(a,b)<12.5);
  const known=a.contact?.until>game.time?a.contact:partners.find(b=>b.target&&b.contact?.until>game.time)?.contact;
  const threat=known&&game.actors.some(b=>b.id===known.id&&alive(b))?known:null;
  const urgent=a.team==='hostile'&&game.hold>.2;
  if(!threat||task||urgent)a.plan=null;
  else if(!a.plan||a.plan.threat.id!==threat.id||a.plan.graph!==game.nav||game.time>a.plan.until||distance(threat,a.plan.threat)>3.8)
    a.plan=combatPlan(game,a,threat,partners);
  const resting=a.plan?.cover&&(a.reloadAt>game.time||game.time-a.hitAt<.57||(game.time+a.id*.53)%3.2<1.02);
  const position=resting?a.plan.cover:a.plan?.peek;
  const goal=position??botGoal(game,a);
  const atSite=task&&canDefuse(game,a), inPosition=position&&distance(a,position)<.62;
  a.crouch=Boolean(atSite||resting&&inPosition||!task&&!position&&threat&&a.stride<1.3);
  const delta=target?distance(a,target):Infinity;
  const fighting=!task&&target&&alive(target)&&visible(game,a,target);
  botEquipment(game,a,fighting?target:null,delta,task||resting);
  if(fighting&&!resting)botFire(game,a,target,delta);
  const next=pathStep(game,a,goal);
  let x=next.x-a.x,z=next.z-a.z;
  const k=Math.hypot(x,z);
  const moving=!atSite&&k>.17;
  if(moving){
    x/=k;z/=k;
    for(const buddy of game.actors){
      if(buddy===a||!alive(buddy)||!sameFloor(a,buddy))continue;
      const gap=Math.hypot(a.x-buddy.x,a.z-buddy.z);
      if(gap>.03&&gap<1.02){
        const push=Math.min(.36,(1.02-gap)*.56)/gap;
        x+=(a.x-buddy.x)*push;z+=(a.z-buddy.z)*push;
      }
    }
    const speed=a.crouch?2.23:fighting&&position?3.12:a.team==='unit'?4.45:3.30;
    const step=Math.min(k,speed*dt)/Math.max(1,Math.hypot(x,z));
    move(game,a,x*step,z*step,dt);
    const progress=k-Math.hypot(next.x-a.x,next.z-a.z);
    a.stalledFor=progress<step*.19?a.stalledFor+dt:0;
    if(a.stalledFor>.47){
      a.avoid={graph:game.nav,node:next,until:game.time+1.6};
      a.navStep=null;a.plan=null;a.stalledFor=0;
    }
  }else{
    a.stride=0;a.stalledFor=0;
  }
  const aim=fighting?target:inPosition&&threat?threat:moving?next:null;
  if(aim) {
    const yaw=Math.atan2(aim.x-a.x,a.z-aim.z), diff=yaw-a.yaw;
    a.yaw+=Math.atan2(Math.sin(diff),Math.cos(diff))*Math.min(1,dt*9);
  }
  a.pitch+=((fighting?Math.atan2(target.y-a.y,Math.max(delta,.5)):0)-a.pitch)*Math.min(1,dt*7);
}

export function canDefuse(game,a=game.player) {
  const bomb=game.variant.bomb;
  return alive(a)&&sameFloor(a,bomb)&&distance(a,bomb)<2.05
    &&clearLine(game,eye(a),[bomb.x,bomb.y+.55,bomb.z],{smoke:false,throughGlass:false});
}

export function nearbyMedkit(game) {
  const p=game.player;
  if(!alive(p))return null;
  const from=eye(p);
  return game.medkits.find(kit=>{
    if(kit.used||!sameFloor(p,kit)||distance(p,kit)>1.65)return false;
    const offset=[kit.x-from[0],kit.y+.25-from[1],kit.z-from[2]], len=Math.hypot(...offset);
    return rayWorld(game,from,offset.map(v=>v/len),len)>=len-.05;
  })??null;
}

function collectMedkit(game) {
  const p=game.player, kit=p.hp<100&&nearbyMedkit(game);
  if(!kit)return;
  const amount=Math.min(40,100-p.hp);
  p.hp+=amount;kit.used=true;
  game.events.push({type:'medkit',actor:p,amount});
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
  if((input.pickup??input.interact)&&!canDefuse(game))collectMedkit(game);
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
