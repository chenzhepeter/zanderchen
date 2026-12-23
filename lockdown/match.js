import { profileFor } from './roster.js';
import * as tower from './tower.js';
import * as port from './port.js';
import * as cruise from './cruise.js';
import * as castle from './castle.js';
import * as metro from './metro.js';
import { stationApproach } from './metro-flow.js';
import { districts } from './districts.js';
import polar from './polar.js';
import { mall } from './mall.js';
import { CONTROL_RESPAWN, CONTROL_TEAM_SIZE, initControl, assignControl, controlGoal, controlYaw, updateControl, controlResult } from './control.js';
import { CONQUEST_RESPAWN, TEAM_SIZE, FLAG_RADIUS, inFlag, initConquest, flagLoad, coordinateFlags, updateFlags, conquestResult } from './conquest.js';
import { GADGETS, TRAP_HITS_REQUIRED, nearestDoor, preparationAllows, throughSmoke, updateEquipment, useEquipment } from './equipment.js';

const { DEFUSE_TIME, block } = tower;

export const WEAPONS = [
  { key:'2', name: '战术冲锋枪', capacity: 26, stock: 104, interval: .14, reload: 1.56, body: 34, head: 100 },
  { key:'1', name: '备用手枪', capacity: 12, stock: 36, interval: .225, reload: 1.21, body: 28, closeBody: 34, head: 84 },
  { key:'3', name: '精确狙击枪', capacity: 5, stock: 20, interval: 1, reload: 2.05, body: 108, head: 145 },
];
export const PREP_TIME = 7;
export const RESPAWN_TIME = {unit:5,hostile:8};
export const SPAWN_DISTANCE = 14;
export { SPAWN_DISTANCE as GUARD_SPAWN_DISTANCE };
// Indices into each team's respawn options. Both layouts on a map use
// the same two starting areas per side. The subway attack starts below.
export const OPENING_SPAWNS = {
  tower:{unit:[0,2],hostile:[1,3]},
  port:{unit:[0,3],hostile:[0,2]},
  cruise:{unit:[0,3],hostile:[0,3]},
  castle:{unit:[0,2],hostile:[0,2]},
  metro:{unit:[0,2],hostile:[0,2]},
  ...Object.fromEntries(Object.keys(districts).map(id=>[id,{unit:[0,2],hostile:[0,2]}])),
};
export const maps={tower,port,cruise,metro,castle,...districts};
// Cases and their badges share an instancing buffer across map changes.
export const MAX_SUPPLIES=Math.max(...[...Object.values(maps),polar,mall].map(m=>m.MEDKIT_POINTS.length+m.AMMO_POINTS.length));
const mapForVariant=new Map(Object.entries(maps).flatMap(([id,map])=>map.VARIANTS.map(v=>[v.id,id])));
export const sideForRound = round=>round%2===0?'hostile':'unit';
const FRONT_KITS = [
  {primary:0,grenade:2,smoke:1,decoy:0,trip:0,wedge:0},
  {primary:0,grenade:1,smoke:1,decoy:0,trip:0,wedge:0},
  {primary:0,grenade:1,smoke:2,decoy:0,trip:0,wedge:1},
  {primary:0,grenade:1,smoke:1,decoy:1,trip:0,wedge:0},
];
const GUARD_KITS = [
  {primary:0,grenade:1,smoke:1,decoy:1,trip:0,wedge:0},
  {primary:0,grenade:1,smoke:1,decoy:0,trip:0,wedge:0},
  {primary:0,grenade:1,smoke:1,decoy:0,trip:1,wedge:0},
  {primary:0,grenade:2,smoke:1,decoy:0,trip:0,wedge:0},
  {primary:0,grenade:1,smoke:2,decoy:0,trip:0,wedge:1},
];
const PLAYER_KIT={primary:0,grenade:2,smoke:2,decoy:1,trip:1,wedge:1};
const RADIUS = .33;
const ATTACK_RANGE = 26;
const FINAL_PUSH = 14;
// NPCs break off to react to incoming fire. A player's held E takes priority.
const BOT_HIT_RECOVERY = .27;
// A brief claim covers braking, without granting progress.
const DEFUSE_GRACE = .30;
const SPACING = 1.12;
const DELTAS = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const RISE = .29;
const NAV_RADIUS = .37;
const BODY_DAMAGE = {chest:1,abdomen:.84,arm:.65,leg:.54,foot:.38};
const hitbox=(region,x,z,w,d,bottom,height)=>({region,...block(x,z,w,d,height,bottom)});
const HITBOXES = [false,true].map(crouch=>[
  hitbox('head',0,-.035,.34,.36,crouch?1.08:1.40,.31),
  hitbox('chest',0,-.025,.46,.38,crouch?.75:1.04,crouch?.33:.36),
  hitbox('abdomen',0,0,.40,.33,crouch?.51:.80,.24),
  ...[-1,1].flatMap(side=>[
    hitbox('arm',side*.26,-.22,.17,.45,crouch?.79:1.08,.26),
    hitbox('leg',side*.11,crouch?-.09:0,.22,crouch?.51:.38,.15,crouch?.37:.65),
    hitbox('foot',side*.11,.01,.20,.36,.015,.135),
  ]),
]);

export const clamp = (x,a,b)=>Math.max(a,Math.min(b,x));
export const distance = (a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
export const alive = a=>a.hp>0;
const sameFloor = (a,b)=>Math.abs(a.y-b.y)<.9;
const symmetric = game=>game.mode==='control'||game.mode==='conquest';
const stationary = a=>a.grounded&&a.stride<=.1;
const eye = a=>[a.x,a.y+(a.crouch?1.15:1.64),a.z];
export function footprint(b,x,z,r){
  const dx=x-b.x,dz=z-b.z;
  if(!b.yaw)return Math.abs(dx)<b.w/2+r&&Math.abs(dz)<b.d/2+r;
  if(Math.abs(dx)>b.ex+r||Math.abs(dz)>b.ez+r)return false;
  return Math.abs(dx*b.c-dz*b.s)<b.w/2+r&&Math.abs(dx*b.s+dz*b.c)<b.d/2+r;
}
const extent = (b,x,y,z,r,h)=>footprint(b,x,z,r) && y+.035<b.y+b.h && y+h>b.y+.04;

function rayBox(o,d,b) {
  const u=b.x-o[0], y=b.y+b.h/2-o[1], v=b.z-o[2];
  let x=u,z=v,dx=d[0],dz=d[2];
  if(b.yaw){
    x=u*b.c-v*b.s;z=u*b.s+v*b.c;
    dx=d[0]*b.c-d[2]*b.s;dz=d[0]*b.s+d[2]*b.c;
  }
  const w=b.w*.5,h=b.h*.5,l=b.d*.5;
  let enter=0, exit=Infinity;
  for (let j=0;j<3;j++) {
    const dir=j===0?dx:j===1?d[1]:dz, c=j===0?x:j===1?y:z, r=j===0?w:j===1?h:l;
    if (Math.abs(dir)<.000001) { if(Math.abs(c)>r)return Infinity; continue; }
    const a=(c-r)/dir, g=(c+r)/dir;
    enter=Math.max(enter,Math.min(a,g)); exit=Math.min(exit,Math.max(a,g));
    if(enter>exit)return Infinity;
  }
  return enter;
}

export function rayWorld(game,o,d,limit,throughGlass=false,impact=null) {
  let result=limit;
  if(impact)impact.block=null;
  if(game.spatial)result=game.spatial.trace(o,d,limit,game.wedges,rayBox,impact,false);
  else for(const b of game.rays){
    if(throughGlass&&b.kind==='glass')continue;
    const at=rayBox(o,d,b);
    if(at>=result)continue;
    result=at;
    if(impact)impact.block=b;
  }
  if(game.map?.rayDeck){
    const at=game.map.rayDeck(o,d,result);
    if(at<result){
      if(impact)impact.block={kind:'floor',normal:game.map.terrainNormal?.(o[0]+d[0]*at,o[2]+d[2]*at)??[0,d[1]>0?-1:1,0]};
      return at;
    }
  }
  return result;
}

export function clearLine(game,o,end,{smoke=true,throughGlass=true}={}) {
  const d=end.map((v,i)=>v-o[i]);
  const len=Math.hypot(...d);
  if(len<.07)return true;
  if(smoke&&throughSmoke(game,o,end))return false;
  // A sight test only needs the first obstruction. Reject solids outside
  // the segment's bounds before computing the exact ray intersection.
  const x=o[0]+d[0]*.5,y=o[1]+d[1]*.5,z=o[2]+d[2]*.5;
  const w=Math.abs(d[0])*.5+.0001,h=Math.abs(d[1])*.5+.0001,l=Math.abs(d[2])*.5+.0001;
  const dir=d.map(v=>v/len);
  if(game.spatial){
    if(game.spatial.trace(o,dir,len-.09,game.wedges,rayBox,null,true)<len-.09)return false;
  }else for(const b of game.rays){
    if(Math.abs(b.x-x)>w+(b.ex??b.w*.5)||Math.abs(b.z-z)>l+(b.ez??b.d*.5)||Math.abs(b.y+b.h*.5-y)>h+b.h*.5)continue;
    if(throughGlass&&b.kind==='glass')continue;
    if(rayBox(o,dir,b)<len-.09)return false;
  }
  return !game.map?.rayDeck||game.map.rayDeck(o,dir,len)>=len-.09;
}

const visible=(game,a,b)=>clearLine(game,eye(a),[b.x,b.y+(b.crouch?1:1.44),b.z]);

function supported(game,x,z,y,step) {
  let floor=-Infinity;
  for(const s of game.map.surfaces(x,z)) if(s<=y+step && s>floor)floor=s;
  return floor;
}

// In the port a broken window gives access to the sill and nearby rail.
// Treat reachable tops as support, even when only the feet overlap them.
function playerFloor(game,x,z,y,step){
  let floor=supported(game,x,z,y,step);
  if(!game.map.stairRailTop||y<=floor)return floor;
  const rail=game.map.stairRailTop(x,z,RADIUS);
  if(rail<=y+.035)floor=Math.max(floor,rail);
  for(const b of game.solids){
    const top=b.y+b.h;
    if(top>floor&&top<=y+.035&&footprint(b,x,z,RADIUS))floor=top;
  }
  return floor;
}

function blocked(game,x,y,z,r,h) {
  const {BOUNDS}=game.map;
  const solids=game.spatial?.nearby(x,z,r)??game.solids;
  return !Number.isFinite(y) || x<BOUNDS.x1+r || x>BOUNDS.x2-r || z<BOUNDS.z1+r || z>BOUNDS.z2-r
    || game.map.outside?.(x,y,z,r)
    || y+.035<game.map.stairRailTop?.(x,z,r) || solids.some(b=>extent(b,x,y,z,r,h))
    || (game.spatial&&game.wedges.some(b=>extent(b,x,y,z,r,h)));
}

function walkClear(game,from,to,r=.36) {
  const n=Math.ceil(Math.hypot(to.x-from.x,to.z-from.z)/.24);
  let y=from.y;
  for(let i=1;i<=n;i++){
    const p=i/n, x=from.x+(to.x-from.x)*p, z=from.z+(to.z-from.z)*p;
    const rise=.21, floor=supported(game,x,z,y,rise);
    if(y-floor>rise||blocked(game,x,floor,z,r,1.70))return false;
    y=floor;
  }
  return Math.abs(y-to.y)<.2;
}

function gridCell({map:{BOUNDS},W,D},x,z) {
  return clamp(Math.floor((x-BOUNDS.x1)/SPACING),0,W-1)
    +clamp(Math.floor((z-BOUNDS.z1)/SPACING),0,D-1)*W;
}

function makeNavigation(game) {
  const {map}=game,{BOUNDS,surfaces}=map;
  const W=Math.ceil((BOUNDS.x2-BOUNDS.x1)/SPACING);
  const D=Math.ceil((BOUNDS.z2-BOUNDS.z1)/SPACING);
  const grid=Array.from({length:W*D},()=>[]);
  const nodes=[];
  for(let i=0;i<grid.length;i++) {
    const x=BOUNDS.x1+(i%W+.5)*SPACING,z=BOUNDS.z1+(Math.floor(i/W)+.5)*SPACING;
    for(const y of surfaces(x,z)) {
      if(blocked(game,x,y,z,NAV_RADIUS,1.70))continue;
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
  return {map,W,D,grid,nodes};
}

// Stable IDs include every potentially walkable node. Closed nodes stay out of
// the spatial index and have no links. Unmodified cells are shared across rounds.
const terrainCache=new Map();
function terrainFor(map) {
  if(terrainCache.has(map))return terrainCache.get(map);
  const glass=map.SOLIDS.filter(b=>b.kind==='glass');
  const count=16;
  const steps=map.STAIR_SOLIDS??map.ROUTES.flatMap(r=>Array.from({length:count},(_,i)=>{
    const depth=(r.z2-r.z1)/count;
    return block((r.x1+r.x2)/2,r.top===r.z2?r.z1+(i+.5)*depth:r.z2-(i+.5)*depth,r.x2-r.x1,depth,map.UPPER*(i+1)/count,0,'step');
  }));
  const floors=[...map.SLAB_SOLIDS,...steps];
  const solids=map.SOLIDS.filter(b=>b.kind!=='glass');
  const spatial=map.collisionGrid?.(solids,[...map.RAY_SOLIDS,...floors]);
  const open=makeNavigation({map,solids,spatial,wedges:[]});
  const initial=patchNavigation(open,open,glass,glass);
  const terrain={open,initial,glass,floors,spatial};
  terrainCache.set(map,terrain);
  return terrain;
}

function patchNavigation(open,current,changed,obstacles) {
  const {map,W,D}=open;
  const dirty=new Set();
  // A pane may intersect a link without covering either endpoint. Include
  // one grid step on both sides so both directions are recalculated.
  const padding=SPACING+NAV_RADIUS;
  for(const b of changed){
    const low=gridCell(open,b.x-b.w/2-padding,b.z-b.d/2-padding);
    const high=gridCell(open,b.x+b.w/2+padding,b.z+b.d/2+padding);
    for(let row=Math.floor(low/W);row<=Math.floor(high/W);row++){
      for(let col=low%W;col<=high%W;col++)dirty.add(row*W+col);
    }
  }
  const grid=current.grid.slice(),nodes=current.nodes.slice();
  const dynamic={map,solids:obstacles};
  const covered=n=>blocked(dynamic,n.x,n.y,n.z,NAV_RADIUS,1.70);
  for(const i of dirty){
    const cell=[];
    for(const n of open.grid[i]){
      if(covered(n)){
        nodes[n.id]={...n,links:[]};
        continue;
      }
      const links=n.links.filter(id=>{
        const other=open.nodes[id];
        if(covered(other))return false;
        return n.id<id?walkClear(dynamic,n,other):walkClear(dynamic,other,n);
      });
      nodes[n.id]=links.length===n.links.length?n:{...n,links};
      cell.push(nodes[n.id]);
    }
    grid[i]=cell;
  }
  return {map,W,D,grid,nodes};
}

function* localNodes(game,p,radius) {
  const {grid,W,D}=game.nav;
  const index=gridCell(game.nav,p.x,p.z), col=index%W,row=Math.floor(index/W);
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

function field(game, target, maxSteps=Infinity) {
  const {fields,nodes}=game.nav;
  if(fields.has(target.id))return fields.get(target.id);
  const cost=new Int16Array(nodes.length).fill(-1);
  const queue=new Uint16Array(nodes.length);
  let end=1;
  queue[0]=target.id;cost[target.id]=0;
  for(let j=0;j<end;j++) {
    const n=queue[j];
    if(cost[n]>=maxSteps)break;
    for(const id of nodes[n].links) if(cost[id]<0) {
      cost[id]=cost[n]+1;queue[end++]=id;
    }
  }
  // A short-range cover search should neither replace complete routes to
  // flags nor let a partial field masquerade as a full path on a later tick.
  if(maxSteps!==Infinity)return cost;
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
    // In open snow many diagonal detours tie for fewest grid steps.
    // Prefer the link with the least extra walking over that distance.
    let next,best=Infinity;
    for(const id of n.links){
      if(costs[id]!==costs[n.id]-1)continue;
      const candidate=game.nav.nodes[id];
      if(!symmetric(game)){next=candidate;break;}
      const score=distance(n,candidate)+distance(candidate,goal);
      if(score<best){next=candidate;best=score;}
    }
    path.push(next);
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
    // Let the next bot use the other side of a dock lane if the shortest
    // routes tie. Keep this cheaper than taking a whole extra grid step.
    const taken=(symmetric(game)||game.map.APPROACHES)&&game.actors.some(b=>b!==actor&&b.team===actor.team&&alive(b)
      &&(distance(b,n)<1||b.navStep?.graph===game.nav&&b.navStep.node===n));
    const rank=cost[i]+.23*distance(actor,n)+(taken?.42:0);
    if(rank<best&&walkClear(game,actor,n,RADIUS)){chosen=n;best=rank;}
  }
  actor.navStep={graph:game.nav,goal:target,node:chosen};
  return chosen;
}

function fixPoint(game,p,fallback=p) {
  if(!blocked(game,p.x,p.y,p.z,.36,1.65)&&game.map.surfaces(p.x,p.z).includes(p.y))return p;
  const n=nearestNode(game,p);
  const {x,y,z}=n??fallback;
  return {x,y,z};
}

const ammunition = ()=>WEAPONS.map(w=>({rounds:w.capacity,reserve:w.stock}));

function person(mapId,id,team,slot,p,kit) {
  const profile=profileFor(team,slot,id===0);
  const loadout={...kit,primary:profile.primary??kit.primary};
  const yaw=mapId!=='tower'?(team==='unit'?1:-1)*Math.PI/2:team==='unit'?0:Math.PI;
  return { id,mapId,team,slot,name:profile.name,profile,...p,hp:100,yaw,pitch:0,crouch:false,
    fallAt:Infinity,shootAt:0,next:0,hitAt:-10,thinkAt:id*.013,target:null,trapTarget:null,breach:null,readyAt:Infinity,
    stride:0,gaitPhase:0,via:null,stayUntil:0,heard:null,contact:null,plan:null,navStep:null,avoid:null,stalledFor:0,
    loadout,kit:{...loadout},weapon:loadout.primary,ammo:ammunition(),
    reloadAt:0,equipAt:0,checkKitAt:3+id*.43,actionUntil:0,action:null,
    respawnAt:Infinity,shieldUntil:0,life:0,killCount:0,deathCount:0,damageDealt:0,
  };
}

function openingSquad(game,team){
  const pair=OPENING_SPAWNS[game.mapId][team];
  const starts=[...pair,...pair,pair[random(game)<.5?0:1]];
  for(let i=starts.length-1;i>0;i--){
    const j=Math.floor(random(game)*(i+1));
    [starts[i],starts[j]]=[starts[j],starts[i]];
  }
  // Each starting area supplies two assignments. The fifth covers A.
  const jobs=[[0,2],[1,3]],occupied=[];
  return starts.map(startIndex=>{
    const anchor=game.spawnOptions[team][startIndex];
    const openingSlot=jobs[pair.indexOf(startIndex)].shift()??4;
    // Check both layouts so that the same seed starts at the same positions.
    for(const [dx,dz] of [[0,0],...DELTAS]){
      const p={x:anchor.x+dx*1.65,y:anchor.y,z:anchor.z+dz*1.65,startIndex,openingSlot};
      if(occupied.some(q=>distance(p,q)<1.32))continue;
      if(!game.map.surfaces(p.x,p.z).includes(p.y)||blocked(game,p.x,p.y,p.z,.38,1.7))continue;
      if(game.map.VARIANTS.some(v=>v.sites.some(s=>distance(s,p)<SPAWN_DISTANCE)))continue;
      if(!walkClear(game,anchor,p))continue;
      occupied.push(p);
      return p;
    }
    throw new Error('Insufficient starting space at '+anchor.name);
  });
}

function createRound(map,mapId,variant,round,prepTime,seed){
  const {ATTACK_SPAWNS,GUARD_SPAWNS,SOLIDS,MEDKIT_POINTS,AMMO_POINTS}=map;
  const {initial,floors,spatial}=terrainFor(map);
  return {map,mapId,variant,round,spatial,solids:[...SOLIDS],rays:[...(map.RAY_SOLIDS??SOLIDS),...floors],nav:{...initial,fields:new Map()},
    time:0,prepTime,prepRemaining:prepTime,remaining:map.ROUND_TIME,status:'playing',endReason:'',winner:null,events:[],defuseIntent:null,
    sites:variant.sites.map(site=>({...site,hold:0,defuser:null,runner:null,responder:null,secured:false,securedBy:null})),
    // Only reserve positions vary with the objectives. Both layouts keep
    // the same opening anchors and the same floor for each number key.
    spawnOptions:{unit:variant.attackSpawns??ATTACK_SPAWNS,hostile:variant.guardSpawns??GUARD_SPAWNS},
    coordinateAt:0,seed:seed>>>0,lastNoise:null,beepAt:0,actors:[],
    devices:[],smokes:[],wedges:[],brokenGlass:new Set(),nextObject:1,
    medkits:MEDKIT_POINTS.map((point,id)=>({...point,id,used:false})),
    ammoPacks:AMMO_POINTS.map((point,id)=>({...point,id,used:false}))};
}

function playerControls(game,spawnChoice){
  game.player=game.actors[0];
  Object.assign(game.player,{recoil:0,vx:0,vz:0,vy:0,grounded:true,body:1.7,fallFrom:game.player.y,killer:null,sprinting:false,
    spawnChoice:Number.isInteger(spawnChoice)&&game.spawnOptions[game.player.team][spawnChoice]?spawnChoice:0});
}

export function createMatch(variantId='server',round=1,spawnChoice=0,
  {prepTime=PREP_TIME,playerSide=sideForRound(round),seed=Math.random()*4294967296}={}) {
  const mapId=mapForVariant.get(variantId)??'tower',map=maps[mapId];
  const variant=map.VARIANTS.find(v=>v.id===variantId)||map.VARIANTS[0];
  const game=createRound(map,mapId,variant,round,prepTime,seed);
  const approaches=variant.approaches??map.APPROACHES;
  const attackers=openingSquad(game,'unit').map((spawn,slot)=>{
    const id=slot===0&&playerSide==='hostile'?5:slot;
    const actor=person(mapId,id,'unit',slot,spawn,id===0?PLAYER_KIT:FRONT_KITS[(slot+3)%4]);
    const site=game.sites[actor.openingSlot%2];
    actor.siteCall=site.call;
    const via=approaches?.[actor.openingSlot];
    if(id!==0&&via&&sameFloor(actor,via))actor.via=via;
    return actor;
  });
  const defenders=openingSquad(game,'hostile').map((spawn,slot)=>{
    const id=slot===0&&playerSide==='hostile'?0:slot+5;
    const site=game.sites[spawn.openingSlot%2];
    const [x,z]=variant.posts[spawn.openingSlot];
    const actor=person(mapId,id,'hostile',slot,spawn,id===0?PLAYER_KIT:GUARD_KITS[slot]);
    actor.post=fixPoint(game,{x,y:site.y,z},site);
    actor.watch=variant.watch?.[spawn.openingSlot];
    actor.siteCall=site.call;
    return actor;
  });
  game.actors=[...attackers,...defenders].sort((a,b)=>a.id-b.id);
  for(const a of game.actors){
    a.thinkAt+=prepTime;
    a.checkKitAt+=prepTime;
  }
  playerControls(game,spawnChoice);
  const objective=game.sites.find(site=>sameFloor(game.player,site))??game.sites[0];
  game.player.yaw=map===castle&&playerSide==='unit'?castle.gateYaw(game.player)
    :Math.atan2(objective.x-game.player.x,game.player.z-objective.z);
  return game;
}

// The long snow fence in each bay is deliberate spawn protection. Face
// the opening on its inner side instead of running straight into it.
function polarYaw(player){
  return (player.team==='unit'?1:-1)*(player.z<polar.BOUNDS.z2/2?Math.PI-.55:.55);
}

// On an approach from camp, the marksman can cover a crossing before
// joining the push. Never send a station reinforcement back up the ridge.
function polarOverwatch(game,a,anchor){
  if(a.id===0||a.loadout.primary!==2)return;
  a.perch=null;
  if(anchor===game.forwardFlag.spawn||game.remaining<35)return;
  a.perch=polar.perches.reduce((best,p)=>distance(p.start,anchor)<distance(best.start,anchor)?p:best);
  a.siteCall=a.perch.z<polar.BOUNDS.z2/2?'B':'C';
  a.perchUntil=game.time+26;
}

// Equal teams use the same kits on both sides. Slot zero on the selected
// team belongs to the human, whose actor ID is always zero.
function deployTeams(game,size,playerSide,spawnChoice){
  for(const team of ['unit','hostile']){
    const anchors=game.spawnOptions[team];
    const first=team===playerSide&&Number.isInteger(spawnChoice)&&anchors[spawnChoice]?spawnChoice:0;
    for(let slot=0;slot<size;slot++){
      const id=slot===0?(team===playerSide?0:size):slot+(team==='unit'?0:size);
      const startIndex=(first+slot)%anchors.length;
      const {x,y,z}=anchors[startIndex];
      const spawn={x,y,z:z+[0,-1.65,1.65,-3.3,3.3][Math.floor(slot/anchors.length)],startIndex};
      game.actors[id]=person(game.mapId,id,team,slot,spawn,id===0?PLAYER_KIT:GUARD_KITS[slot%GUARD_KITS.length]);
    }
  }
  playerControls(game,spawnChoice);
}

export function createControl(round=1,spawnChoice=0,{playerSide='unit',seed=Math.random()*4294967296}={}){
  const game=createRound(mall,mall.id,{id:mall.id,name:mall.name,sites:[]},round,0,seed);
  deployTeams(game,CONTROL_TEAM_SIZE,playerSide,spawnChoice);
  initControl(game,random);
  game.player.yaw=controlYaw(game,game.player);
  return game;
}

export function createConquest(round=1,spawnChoice=0,{playerSide='unit',seed=Math.random()*4294967296}={}){
  const game=createRound(polar,'polar',{id:'polar',name:'南极研究所',sites:[]},round,0,seed);
  initConquest(game);
  deployTeams(game,TEAM_SIZE,playerSide,spawnChoice);
  for(const a of game.actors){
    a.captures=0;
    polarOverwatch(game,a,game.spawnOptions[a.team][a.startIndex]);
  }
  game.player.homeSpawn=game.player.spawnChoice;
  game.player.yaw=polarYaw(game.player);
  // Reuse the long-range flow fields. Inside a capture zone, approach
  // different positions on the correct deck instead of stacking on the pole.
  for(const flag of game.flags){
    flag.posts=DELTAS.map(([dx,dz])=>{
      const p=fixPoint(game,{x:flag.x+dx*2.7,y:flag.y,z:flag.z+dz*2.7},flag);
      return sameFloor(p,flag)&&distance(p,flag)<5.5&&walkClear(game,flag,p)?p:{x:flag.x,y:flag.y,z:flag.z};
    });
  }
  assignFlags(game);
  return game;
}

function assignFlags(game){
  const starts=new Map(game.actors.map(a=>[a,nearestNode(game,a)]));
  const costs=new Map();
  for(const flag of game.flags){
    const goal=nearestNode(game,flag);
    if(goal)costs.set(flag,field(game,goal));
  }
  coordinateFlags(game,(a,f)=>costs.get(f)?.[starts.get(a)?.id]??-1);
}

function move(game,a,dx,dz,dt) {
  const startX=a.x,startZ=a.z;
  if(a.y<0&&game.map.inWater?.(a.x,a.z)){dx*=.85;dz*=.85;}
  const player=a===game.player,h=a.crouch?1.22:1.7;
  for(const [u,v] of [[dx,0],[0,dz]]) {
    if(!u&&!v)continue;
    const x=a.x+u,z=a.z+v;
    const floor=player?playerFloor(game,x,z,a.y,RISE):supported(game,x,z,a.y,RISE);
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

// Phase follows distance actually travelled, so feet and audio stop together
// at a wall. Each half-cycle ends with one footfall.
function advanceGait(game,a,dt,soft) {
  const sprint=Boolean(a.sprinting),player=a===game.player;
  const stepLength=a.crouch?.9:soft?1.12:sprint?1.74:player?1.62:1.36;
  const before=a.gaitPhase;
  a.gaitPhase+=Math.PI*a.stride*dt/stepLength;
  if(Math.floor(before/Math.PI)===Math.floor(a.gaitPhase/Math.PI))return;
  // While spectating, audio.js filters relative to the chosen observer.
  if(!player&&alive(game.player)&&distance(a,game.player)>18)return;
  const {x,y,z}=a;
  if(player&&!soft)game.lastNoise={x,y,z,team:a.team,until:game.time+(sprint?1.28:.85),sprint};
  game.events.push({type:'step',actor:a,x,y,z,soft,sprint});
}

export function aimVector(a) {
  const w=Math.cos(a.pitch);
  return [Math.sin(a.yaw)*w,Math.sin(a.pitch),-Math.cos(a.yaw)*w];
}

function random(game) {
  game.seed=(Math.imul(game.seed,1664525)+1013904223)>>>0;
  return game.seed/4294967296;
}

function finish(game,winner,reason) {
  game.winner=winner;game.endReason=reason;
  game.status=winner===null?'draw':winner===game.player.team?'won':'lost';
  game.events.push({type:game.status});
}

function damage(game,a,amt,source,region) {
  if(game.prepRemaining||!alive(a)||a.shieldUntil>game.time)return 0;
  const dealt=Math.min(a.hp,amt);
  a.hp-=dealt;a.hitAt=game.time;
  if(source&&source.team!==a.team)source.damageDealt+=dealt;
  if(source&&a!==game.player)a.contact={x:source.x,y:source.y,z:source.z,crouch:source.crouch,id:source.id,until:game.time+1.9};
  if(a===game.player)game.events.push({type:'hurt',source});
  if(a.hp===0){
    a.fallAt=game.time;
    a.respawnAt=game.time+(game.activePoint?CONTROL_RESPAWN:game.flags?CONQUEST_RESPAWN:RESPAWN_TIME[a.team]);
    if(game.flags)game.tickets[a.team]=Math.max(0,game.tickets[a.team]-1);
    if(a!==game.player)game.coordinateAt=0;
    a.deathCount++;
    if(source)source.killCount++;
    if(a===game.player)a.killer=source&&source.team!==a.team?source:null;
    game.events.push({type:'down',source,actor:a,region});
  }
  return dealt;
}

function assignedSite(game,a) {
  if(game.activePoint)return game.activePoint;
  if(game.flags)return game.flags.find(f=>f.call===a.siteCall)??game.flags[0];
  return game.sites.find(site=>site.call===a.siteCall&&!site.secured)||game.sites.find(site=>!site.secured)||game.sites[0];
}

export function selectSpawn(game,index) {
  if(game.status!=='playing'||alive(game.player)||!Number.isInteger(index)||!game.spawnOptions[game.player.team][index])return false;
  if(game.flags&&game.spawnOptions[game.player.team][index]!==game.forwardFlag?.spawn)game.player.homeSpawn=index;
  game.player.spawnChoice=index;
  return true;
}

// Compare assignments in navigation steps. Count teammates who are already
// on the way, including actors that respawned earlier in this same tick.
function reinforcementCost(game,a,site,friends){
  const assigned=friends.filter(b=>b!==game.player&&b.siteCall===site.call).length;
  if(game.flags)return flagLoad(a.team,site,assigned);
  const nearby=friends.filter(b=>sameFloor(b,site)&&distance(b,site)<12).length;
  const pressure=sitePressure(game,friends,site);
  const load=assigned?assigned*11:-24;
  const switchCost=site.call===a.siteCall?0:4;
  if(a.team==='hostile'){
    // Cover both sites, with priority for a public alarm or recent sightings.
    return load+switchCost+nearby*3-pressure*6;
  }
  // Pair up with a lone teammate, then favour the less crowded approach.
  const support=nearby===1?-4:nearby*2;
  return load+switchCost+support+(nearby?-2:3)*pressure;
}

function spawnTraffic(game,a,anchor,neighbors){
  let crowd=0,risk=0;
  for(const b of neighbors){
    const d=distance(b,anchor);
    if(b.team===a.team){
      if(sameFloor(b,anchor)&&d<10)crowd++;
    }else if(d<12){
      const exposed=visible(game,b,anchor);
      if(exposed||sameFloor(b,anchor))risk+=(12-d)*(exposed?4:1.5);
    }
  }
  return risk+crowd*12+Math.max(0,crowd-1)*6;
}

function reentry(game,a) {
  const neighbors=game.actors.filter(alive);
  const friends=neighbors.filter(b=>b.team===a.team);
  const human=a===game.player;
  const routes=[];
  // Route reinforcements to a walkable position in the ring. Some
  // objective centres (the fountain, for example) are deliberately solid.
  for(const site of game.activePoint?[game.activePoint]:game.flags??game.sites){
    if(site.secured)continue;
    const goal=nearestNode(game,game.activePoint?a.controlPost:site);
    if(goal)routes.push({site,costs:field(game,goal),priority:human||game.activePoint?0:reinforcementCost(game,a,site,friends)});
  }
  let best=null,bestScore=Infinity;
  const options=game.spawnOptions[a.team];
  for(let n=0;n<options.length;n++){
    const i=human?(a.spawnChoice+n)%options.length:n,anchor=options[i];
    // Player choice wins whenever it has a free landing. Evaluate traffic
    // once per area, so sidestepping a few metres cannot erase a crowd.
    const traffic=human?0:spawnTraffic(game,a,anchor,neighbors);
    for(const point of [anchor,...localNodes(game,anchor,3)]){
      const offset=distance(anchor,point);
      if(offset>3.4||Math.abs(point.y-anchor.y)>.04||blocked(game,point.x,point.y,point.z,.38,1.7))continue;
      if(game.sites.some(site=>distance(point,site)<SPAWN_DISTANCE+.16))continue;
      if(neighbors.some(b=>distance(b,point)<1.32))continue;
      const node=point.id===undefined?nearestNode(game,point):point;
      if(!node)continue;
      for(const route of routes){
        const cost=route.costs[node.id];
        // An entire room can now be closed by several temporary braces.
        // Prefer reachable sites, but don't hold respawns until a door expires.
        if(cost<0&&!game.wedges.length)continue;
        const stairs=sameFloor(point,route.site)?0:4;
        const score=(cost<0?1000:0)+(human?offset+stairs:traffic+offset*2+cost+route.priority+stairs);
        if(score>=bestScore||!walkClear(game,anchor,point))continue;
        bestScore=score;best={x:point.x,y:point.y,z:point.z,index:i,site:route.site};
      }
    }
    if(human&&best)return best;
  }
  return best;
}

function respawn(game,a) {
  const p=reentry(game,a);
  if(!p)return;
  const site=p.site;
  Object.assign(a,{x:p.x,y:p.y,z:p.z,
    hp:100,life:a.life+1,yaw:Math.atan2(site.x-p.x,p.z-site.z),pitch:0,
    crouch:false,fallAt:Infinity,respawnAt:Infinity,shieldUntil:game.time+1.12,reloadAt:0,
    next:game.time+.75,shootAt:0,hitAt:-10,thinkAt:game.time+.22,target:null,trapTarget:null,trapChecks:null,breach:null,readyAt:Infinity,
    stride:0,gaitPhase:0,sprinting:false,heard:null,contact:null,plan:null,navStep:null,avoid:null,stalledFor:0,
    weapon:a.loadout.primary,ammo:ammunition(),kit:{...a.loadout},
    equipAt:game.time+.7,checkKitAt:game.time+3+a.id*.24,action:null,actionUntil:0,
  });
  if(a===game.player&&game.map===castle&&a.team==='unit')a.yaw=castle.gateYaw(p);
  if(game.activePoint){
    a.startIndex=p.index;
    if(a===game.player)a.yaw=controlYaw(game,a);
  }
  if(a===game.player&&game.flags)a.yaw=game.spawnOptions[a.team][p.index]===game.forwardFlag?.spawn?
    (a.team==='unit'?1:-3)*Math.PI/4:polarYaw(a);
  if(a===game.player)Object.assign(a,{vx:0,vz:0,vy:0,recoil:0,grounded:true,body:1.7,fallFrom:p.y,killer:null,sprinting:false});
  if(a!==game.player){
    a.via=null;a.siteCall=site.call;a.stayUntil=0;
    if(game.activePoint)assignControl(game,a);
    if(game.flags)polarOverwatch(game,a,game.spawnOptions[a.team][p.index]);
    game.coordinateAt=0;
  }
  game.events.push({type:'respawn',actor:a,index:p.index});
}

function rebuild(game,changed){
  const {open,floors,glass}=terrainFor(game.map);
  game.solids=[...game.map.SOLIDS.filter(b=>!game.brokenGlass.has(b)),...game.wedges];
  game.rays=game.map.RAY_SOLIDS?[...game.map.RAY_SOLIDS,...game.wedges,...floors]:[...game.solids,...floors];
  const obstacles=[...glass.filter(b=>!game.brokenGlass.has(b)),...game.wedges];
  // Route plans and cached steps key off graph identity. No prior distance
  // field is safe after adding or removing a shortcut, even far from the edit.
  game.nav={...patchNavigation(open,game.nav,changed,obstacles),fields:new Map()};
}

const equipmentWorld={supported,blocked,ray:rayWorld,normal:faceNormal,rebuild,damage};

function throwVisible(game,a,b){
  return sameFloor(a,b)&&clearLine(game,eye(a),[b.x,b.y+(b.crouch?1:1.4),b.z],{throughGlass:false});
}

// Only adjust distance when the reticle is close to a visible opponent.
// Looking above or beside them leaves the player's free throw untouched.
function throwRange(game,view){
  const p=game.player,from=eye(p);
  let best=0,error=Infinity;
  for(const b of game.actors){
    if(!alive(b)||p.team===b.team)continue;
    const dx=b.x-p.x,dz=b.z-p.z,range=Math.hypot(dx,dz);
    if(range<5||range>ATTACK_RANGE||dx*view[0]+dz*view[2]<=0)continue;
    const lateral=Math.abs(dx*view[2]-dz*view[0]);
    const height=from[1]+range*Math.tan(p.pitch)-b.y;
    if(lateral>.32+range*.025||height<-.12||height>(b.crouch?1.52:1.92))continue;
    const miss=lateral/range;
    if(miss>=error||!throwVisible(game,p,b))continue;
    best=range;error=miss;
  }
  return best;
}

export function equip(game,key){
  const p=game.player;
  if(!GADGETS[key]||!preparationAllows(game,p,key))return false;
  if(alive(p)&&!p.kit[key]){game.events.push({type:'notice',label:GADGETS[key].name+'已用完'});return false;}
  const view=aimVector(p);
  const range=key==='grenade'||key==='smoke'?throwRange(game,view):0;
  return useEquipment(game,p,key,view,equipmentWorld,range);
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

function faceNormal(b,[x,y,z]) {
  if(b.kind==='floor')return b.normal??[0,1,0];
  const u=x-b.x,dy=y-b.y-b.h/2,v=z-b.z;
  const c=b.c??1,s=b.s??0,dx=u*c-v*s,dz=u*s+v*c;
  const ex=Math.abs(Math.abs(dx)-b.w/2),ey=Math.abs(Math.abs(dy)-b.h/2),ez=Math.abs(Math.abs(dz)-b.d/2);
  if(ex<=ey&&ex<=ez)return [Math.sign(dx)*c,0,s?-Math.sign(dx)*s:0];
  if(ey<=ez)return [0,Math.sign(dy),0];
  return [s?Math.sign(dz)*s:0,0,Math.sign(dz)*c];
}

// The tripwire is a sensor. Only the housing and its top light stop bullets.
const TRAP_CENTER=.13;
const enemyTrap=(a,d)=>d.owner.team!==a.team&&(d.key==='decoy'||d.key==='trip');

function shot(game,a,d,base,critical) {
  const from=eye(a),impact={};
  let n=rayWorld(game,from,d,63,true,impact),target=null,region=null;
  for(const b of game.actors) {
    if(!alive(b)||a.team===b.team)continue;
    const cos=Math.cos(b.yaw),sin=Math.sin(b.yaw),dx=from[0]-b.x,dz=from[2]-b.z;
    const origin=[cos*dx+sin*dz,from[1]-b.y,cos*dz-sin*dx];
    const direction=[cos*d[0]+sin*d[2],d[1],cos*d[2]-sin*d[0]];
    for(const box of HITBOXES[Number(b.crouch)]){
      const at=rayBox(origin,direction,box);
      if(at>=n)continue;
      n=at;target=b;region=box.region;
    }
  }
  let trap=null;
  if(symmetric(game)||a.team==='unit')for(const device of game.devices){
    if(!enemyTrap(a,device)||device.until<=game.time+1e-6)continue;
    const at=rayBox(from,d,block(device.x,device.z,.44,.34,TRAP_CENTER*2,device.y));
    if(at>=n)continue;
    n=at;trap=device;target=null;region=null;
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
    rebuild(game,impacts.map(hit=>hit.pane));
  }
  let dealt=0;
  if(trap){
    const remaining=--trap.hitsLeft;
    if(!remaining)game.devices.splice(game.devices.indexOf(trap),1);
    game.events.push({type:remaining?'trapHit':'trapBroken',key:trap.key,actor:a,remaining,total:TRAP_HITS_REQUIRED,
      x:trap.x,y:trap.y+TRAP_CENTER,z:trap.z});
  }else if(target){
    // Scale the NPC's own base by the same curve. Critical hits stay unchanged.
    const w=WEAPONS[a.weapon];
    const bonus=w.closeBody?(w.closeBody/w.body-1)*clamp((9-n)/4.5,0,1):0;
    const amount=region==='head'?critical:Math.round(base*(1+bonus)*BODY_DAMAGE[region]);
    dealt=damage(game,target,amount,a,region);
  }else for(const brace of game.wedges) {
    if(rayBox(from,d,brace)>n+.015)continue;
    brace.hp-=base;
    if(brace.hp<=0){
      game.wedges=game.wedges.filter(d=>d!==brace);rebuild(game,[brace]);
      game.events.push({type:'braceBroken',x:brace.x,y:brace.y,z:brace.z});
    }
    break;
  }
  a.shootAt=game.time+.095;
  a.shieldUntil=0;
  game.lastNoise={x:a.x,y:a.y,z:a.z,team:a.team,until:game.time+2.35};
  // Flat maps have no ground slab in game.rays. On the ship the real
  // floor (including submerged sections) was already tested above.
  const ground=!game.map.rayDeck&&!target&&!trap&&d[1]<0&&-from[1]/d[1]<n;
  if(ground)n=-from[1]/d[1];
  const to=from.map((v,i)=>v+d[i]*n);
  const surface=target||trap?null:ground?'floor':impact.block?.kind??null;
  const normal=ground?[0,1,0]:surface?faceNormal(impact.block,to):null;
  game.events.push({type:'shot',actor:a,weapon:a.weapon,from,to,surface,normal,
    hit:dealt>0,region,damage:dealt});
}

function playerFire(game,focus,dt) {
  const p=game.player,m=p.ammo[p.weapon],w=WEAPONS[p.weapon];
  if(p.reloadAt||game.time+1e-8<p.next)return;
  if(m.rounds===0){reload(game);return;}
  // At 60 Hz the primary needs 8.4 ticks per shot. Carry only the fraction
  // of a tick lost to rounding, never time spent idle or reloading.
  const due=p.weapon===0&&p.next>game.time-dt+1e-8?p.next:game.time;
  m.rounds--;p.next=due+w.interval;
  const scope = p.weapon===2&&focus;
  const spread=(p.crouch?.0025:.0047)+p.stride*.0065+p.recoil*.017+(!p.grounded?.052:0)+(p.weapon===2&&!scope?.037:0);
  const d=aimVector({yaw:p.yaw+(random(game)-.5)*spread,pitch:p.pitch+p.recoil*.009+(random(game)-.5)*spread});
  shot(game,p,d,w.body,w.head);
  p.recoil=Math.min(4,p.recoil+(p.weapon===0?.54:.69));
}

function updatePlayer(game,dt,input) {
  const p=game.player;
  if(!alive(p))return;
  p.crouch=Boolean(input.crouch);
  p.body=p.crouch?1.22:1.7;
  const f=input.forward||0,s=input.side||0,len=Math.max(1,Math.hypot(f,s));
  p.sprinting=Boolean(input.sprint&&!p.crouch&&(f||s));
  const speed=p.crouch?2.13:p.sprinting?7.55:input.slow?2.56:5.75;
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
    const floor=playerFloor(game,p.x,p.z,p.y,.015);
    if(y<=floor && p.vy<=0){
      const impact=Math.round((p.fallFrom-floor-1.65)*15);
      p.y=floor;p.vy=0;p.grounded=true;
      if(impact>0&&!game.prepRemaining){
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
  if(p.grounded)advanceGait(game,p,dt,p.crouch||Boolean(input.slow&&!p.sprinting));
  if(input.fire&&!game.prepRemaining)playerFire(game,input.aim,dt);
}

function candidates(game,a) {
  let best=null, rank=symmetric(game)&&a.loadout.primary===2?42:ATTACK_RANGE;
  const alert=!symmetric(game)&&a.team==='hostile'?assignedSite(game,a):null;
  for(const b of game.actors) {
    if(b.team===a.team||!alive(b))continue;
    const d=distance(a,b);
    const urgent=alert?.hold>.2&&b.id===alert.defuser;
    if(d>=(urgent?ATTACK_RANGE:rank)||!visible(game,a,b))continue;
    const bearing=Math.atan2(b.x-a.x,a.z-b.z);
    const delta=Math.atan2(Math.sin(bearing-a.yaw),Math.cos(bearing-a.yaw));
    if(d>6&&Math.abs(delta)>1.69&&a.target!==b&&game.time-a.hitAt>.48)continue;
    if(urgent)return b;
    best=b;rank=d;
  }
  return best;
}

function coverPoint(game,a) {
  const angle=a.slot===0?1.11:(a.slot-1)*Math.PI/2+.37;
  const site=assignedSite(game,a);
  const spot={x:site.x+Math.cos(angle)*4.2,y:site.y,z:site.z+Math.sin(angle)*4.2};
  return fixPoint(game,spot,site);
}

function botGoal(game,a,b) {
  if(game.activePoint)return controlGoal(a);
  if(game.flags)return sameFloor(a,b)&&distance(a,b)<9?b.posts[a.slot%b.posts.length]:b;
  if(a.team==='hostile') {
    if(b.hold>.2&&b.responder===a.id)return b;
    if(b.call!==game.sites[a.openingSlot%2].call||b.hold>.2)return coverPoint(game,a);
    if(b.responder!==a.id&&a.heard&&a.heard.until>game.time&&sameFloor(a.heard,b)&&distance(a.heard,b)<16)return a.heard;
    return a.post;
  }
  const lead=b.runner===a.id&&b.defuser===null;
  if(!lead&&a.heard?.decoy&&a.heard.until>game.time)return a.heard;
  if(game.map===metro){
    const via=stationApproach(game,a,b);
    if(via)return via;
  }else if(game.map===castle){
    const via=castle.castleApproach(game,a,b);
    if(via)return via;
  }
  // The two squads start on separate floors. Optional same-level waypoints
  // spread them across the approaches without forcing a detour up the stairs.
  if(a.via){
    if(game.time-game.prepTime<18&&distance(a,a.via)>1.4&&distance(a,b)>9)return a.via;
    a.via=null;
  }
  return lead?b:coverPoint(game,a);
}

function botEquipment(game,a,target,range,task,site){
  if(task||a.checkKitAt>game.time)return;
  a.checkKitAt=game.time+1.30+random(game)*1.38;
  // Smoke at the entrance screens the entire carriage or shelter. Save a
  // grenade for the alarm and aim at the device, never at a hidden actor.
  if(site.alarmGrenadeDelay!=null&&a.team==='hostile'){
    const d=distance(a,site);
    if(a.kit.grenade&&site.hold>site.alarmGrenadeDelay&&sameFloor(a,site)&&d>3&&d<14&&
      clearLine(game,eye(a),[site.x,site.y+1.1,site.z],{smoke:false})&&
      !game.devices.some(item=>item.key==='grenade'&&item.owner.team===a.team&&distance(item,site)<14)){
      const dx=site.x-a.x,dz=site.z-a.z,r=Math.hypot(dx,dz);
      if(useEquipment(game,a,'grenade',[dx/r,0,dz/r],equipmentWorld,r))return;
    }
    if(d<10&&target)return;
  }
  const holding=game.activePoint?site.occupant===a.team&&sameFloor(a,site):game.flags?site.owner===a.team:a.team==='hostile';
  if(target&&range>5&&range<=ATTACK_RANGE&&throwVisible(game,a,target)){
    const wantsSmoke=range>7.2&&(a.hp<66||a.profile.prefersSmoke);
    const key=wantsSmoke&&a.kit.smoke&&random(game)<.5?'smoke'
      :a.kit.grenade&&random(game)<.42?'grenade':null;
    if(!key)return;
    const dx=target.x-a.x,dz=target.z-a.z,r=Math.hypot(dx,dz);
    useEquipment(game,a,key,[dx/r,0,dz/r],equipmentWorld,r);
  } else if(holding&&!target&&distance(a,site)<11.8&&game.time-game.prepTime>10&&random(game)<.52){
    const key=a.kit.trip?'trip':a.kit.decoy?'decoy':a.kit.wedge&&nearestDoor(game,a)?'wedge':null;
    if(key)useEquipment(game,a,key,aimVector(a),equipmentWorld);
  }
}

function seesTrap(game,a,trap){
  return clearLine(game,eye(a),[trap.x,trap.y+TRAP_CENTER,trap.z]);
}

function spotTrap(game,a){
  // Only scan a short cone ahead, on the same floor, when not in a firefight.
  let best=null,range=6;
  for(const device of game.devices){
    if(!enemyTrap(a,device)||!sameFloor(a,device))continue;
    const dx=device.x-a.x,dz=device.z-a.z,r=Math.hypot(dx,dz);
    if(r>=range||dx*Math.sin(a.yaw)-dz*Math.cos(a.yaw)<.82*r||!seesTrap(game,a,device))continue;
    // One chance per visible device per life. Rolling every AI tick would
    // make even inattentive bots spot almost every trap on approach.
    a.trapChecks??=new WeakMap();
    if(!a.trapChecks.has(device))a.trapChecks.set(device,random(game)<a.profile.trapAwareness);
    if(!a.trapChecks.get(device))continue;
    best=device;range=r;
  }
  return best;
}

// Walk around closed doors whenever possible. If a room is sealed, choose
// a door with a reachable firing position and a path to the site beyond it.
function breachPlan(game,a,site){
  const start=nearestNode(game,a),end=nearestNode(game,site);
  if(!start||!end)return null;
  const costs=field(game,end);
  if(costs[start.id]>=0)return null;
  let best=null,score=Infinity;
  for(const door of game.wedges){
    if(door.owner.team===a.team)continue;
    const [left,right]=[-1.55,1.55].map(offset=>nearestNode(game,{
      x:door.x+(door.w<door.d?offset:0),y:door.y,z:door.z+(door.w<door.d?0:offset),
    }));
    if(!left||!right)continue;
    const [near,far]=costs[left.id]<0?[left,right]:[right,left];
    if(costs[far.id]<0)continue;
    const steps=field(game,near)[start.id];
    if(steps<0||steps+costs[far.id]>=score)continue;
    best={door,near};score=steps+costs[far.id];
  }
  return best;
}

function botFire(game,a,target,delta){
  if(game.time<a.next||game.time<a.readyAt||a.reloadAt)return;
  const trap=target===a.trapTarget;
  if(trap&&!seesTrap(game,a,target))return;
  let m=a.ammo[a.weapon];
  // Two permanent specialists share the existing slow cadence. Keep the
  // primary uncommon indoors, with separate thresholds to avoid switch loops.
  if((a.weapon===2&&delta<13)||(m.rounds<=0&&a.weapon!==1&&delta<8.5&&a.ammo[1].rounds>0)){
    a.weapon=1;a.next=game.time+.26;return;
  }
  if(a.weapon===1&&delta>(a.loadout.primary===2?18:10.3)&&a.ammo[a.loadout.primary].rounds>0){
    a.weapon=a.loadout.primary;a.next=game.time+.27;return;
  }
  m=a.ammo[a.weapon];
  if(!m.rounds){reload(game,a);return;}
  const from=eye(a), toward=[target.x-a.x,target.y+(trap?TRAP_CENTER:target.crouch?.93:1.21)-from[1],target.z-a.z];
  const len=Math.hypot(...toward),marksman=a.weapon===2,sidearm=a.weapon===1;
  if(len<.08)return;
  const equal=symmetric(game),enemy=!equal&&a.team==='hostile';
  const aim=equal?(marksman?.027:.062):(marksman?.044:enemy?.070:.080);
  const spread=aim*(delta>13?1.17:.77)*(a.crouch?.89:1+a.stride*.05);
  const adjusted=toward.map(v=>v/len+(random(game)-.5)*spread);
  const size=Math.hypot(...adjusted);
  const base=equal?(marksman?76:sidearm?16:24):marksman?(enemy?60:64):sidearm?(enemy?12:14):enemy?19:21;
  shot(game,a,adjusted.map(v=>v/size),base,marksman?84:base+12);
  m.rounds--;
  a.next=game.time+(marksman?2.4:sidearm?.50:enemy?.47:.43)+random(game)*.21;
}

const intel=(target,until)=>({x:target.x,y:target.y,z:target.z,crouch:target.crouch,id:target.id,until});

function combatPlan(game,a,threat,partners){
  const current=nearestNode(game,a);
  const plan={threat,graph:game.nav,until:game.time+1.85+(a.id%4)*.22,cover:null,peek:null};
  if(!current||(!game.flags&&Math.abs(a.y-threat.y)>1.0))return plan;
  const duty=!symmetric(game)&&a.team==='hostile'?assignedSite(game,a):null;
  const anchor=duty?.responder===a.id;
  const steps=field(game,current,symmetric(game)?8:Infinity);
  const support=partners.find(b=>b.contact?.id===threat.id&&b.contact.until>game.time);
  const flank=support&&(support.id<a.id||support.loadout.primary===2)&&a.loadout.primary!==2;
  const front=eye(threat);
  const range=distance(a,threat), preferred=a.loadout.primary===2?12:7.6;
  const base=support??a;
  const dx=base.x-threat.x,dz=base.z-threat.z, length=Math.hypot(dx,dz)||1;
  let best=-Infinity;
  for(const n of localNodes(game,a,5)){
    const travel=steps[n.id];
    if(travel<0||travel>8||(!game.flags&&Math.abs(a.y-n.y)>.42)||distance(a,n)>5.8)continue;
    if(anchor&&distance(n,duty)>7.5)continue;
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

// A post guides arrival. Inside the zone choose short, walkable segments.
// A full route around a fountain or partition could leave the circle.
function defendZone(game,a,zone,threat,partners){
  const old=a.plan;
  const pressure=threat&&(a.reloadAt>game.time||game.time-a.hitAt<a.profile.recovery);
  if(old?.zone===zone&&old.graph===game.nav&&game.time<old.until&&old.hitAt===a.hitAt
    &&(!pressure||old.pressure)&&old.threat?.id===threat?.id&&(!threat||distance(old.threat,threat)<2.8))return old;
  a.navStep=null;
  const post=game.activePoint?a.controlPost:zone.posts[a.slot%zone.posts.length];
  const radius=zone.radius??FLAG_RADIUS;
  const interval=(threat&&!pressure ? .73 : 1.17)+(a.id%4)*.095;
  const start={x:a.x,y:a.y,z:a.z};
  const plan={zone,graph:game.nav,threat,pressure,hitAt:a.hitAt,until:game.time+interval,
    start,peek:start,cover:null};
  const origin=threat&&eye(threat),range=threat&&Math.max(.1,distance(a,threat));
  let best=-Infinity;
  for(const n of localNodes(game,a,3)){
    if(!n.links.length||Math.abs(n.y-zone.y)>.7||(n.x-zone.x)**2+(n.z-zone.z)**2>(radius-.42)**2)continue;
    if(a.avoid?.node===n&&a.avoid.until>game.time)continue;
    const travel=distance(n,a);
    if(travel<.65||travel>3.3)continue;
    // Keep different sectors covered, including when teammates converge
    // through the same doorway. Avoid both bodies and intended stops.
    let room=2.3;
    for(const b of partners)room=Math.min(room,distance(n,b),distance(n,b.plan?.peek??b));
    let score=1.25*room-Math.abs(travel-2.2)-distance(n,post)*(threat ? .28 : .8);
    if(old?.zone===zone&&distance(old.start,n)<1.3)score-=1.6;
    let covered=false;
    if(threat){
      const across=Math.abs((a.x-threat.x)*(n.z-a.z)-(a.z-threat.z)*(n.x-a.x))/range;
      score+=1.3*across;
      if(pressure)covered=!clearLine(game,origin,[n.x,n.y+.98,n.z],{smoke:false});
      if(covered)score+=5;
      else if(clearLine(game,origin,[n.x,n.y+1.56,n.z]))score+=3;
    }
    if(score<=best||!walkClear(game,a,n,RADIUS))continue;
    best=score;
    plan.peek=n;plan.cover=covered?n:null;
  }
  // A partition can leave a strip too narrow for two grid nodes. Try
  // half-steps there, still requiring floor support and actual clearance.
  if(plan.peek===start)for(const [dx,dz] of DELTAS){
    const x=a.x+dx*.55,z=a.z+dz*.55;
    if(Math.hypot(x-zone.x,z-zone.z)>radius-.06)continue;
    const step={x,z,y:supported(game,x,z,a.y,RISE)};
    if(sameFloor(step,zone)&&walkClear(game,a,step,RADIUS)){plan.peek=step;break;}
  }
  return plan;
}

function scanZone(game,a,site){
  if(a.heard?.until>game.time)return a.heard;
  // Sweep different approaches while strafing, including the rear when
  // someone contests the point. No unseen enemy coordinates are needed.
  const sweep=Math.sin(game.time*1.6+a.slot*2.4)*(site.contested?2.65:1.55);
  return {x:a.x+(a.team==='unit'?1:-1)*Math.cos(sweep),z:a.z+Math.sin(sweep)};
}

function updateBot(game,a,dt) {
  if(!alive(a))return;
  const style=a.profile;
  const equal=symmetric(game);
  const site=assignedSite(game,a);
  const holding=equal&&!a.perch&&inFlag(a,site);
  loadMagazine(game,a);
  let target=a.target;
  const task=game.sites.find(site=>!site.secured&&site.defuser===a.id);
  if(game.time>=a.thinkAt||(target&&!alive(target))){
    const previous=target;
    target=candidates(game,a);
    a.target=target;
    if(target)a.contact=intel(target,game.time+style.memory);
    const canAttack=equal||a.team==='unit';
    if(target&&target!==previous)a.readyAt=game.time+(canAttack?.27:.30)+random(game)*.19;
    const trap=!target&&!task&&canAttack?spotTrap(game,a):null;
    if(trap&&trap!==a.trapTarget)a.readyAt=game.time+.6;
    a.trapTarget=trap;
    const breach=!holding&&!target&&!task&&!trap&&canAttack&&game.wedges.length?breachPlan(game,a,a.controlPost??site):null;
    if(breach&&breach.door!==a.breach?.door)a.readyAt=game.time+.3;
    a.breach=breach;
    const heard=game.lastNoise;
    if(!target&&heard&&heard.team!==a.team&&(holding||heard.decoy||((equal||a.team==='hostile'||heard.sprint)&&a.id%2))
      &&heard.until>game.time&&distance(a,heard)<(heard.sprint?28:23))
      a.heard={...heard,until:game.time+3.8};
    a.thinkAt=game.time+.11+(a.id%4)*.037;
  }
  const partners=game.actors.filter(b=>b!==a&&b.id!==0&&b.team===a.team&&alive(b)&&distance(a,b)<style.teamRadius);
  const known=a.contact?.until>game.time?a.contact:partners.find(b=>b.target&&b.contact?.until>game.time)?.contact;
  const threat=known&&game.actors.some(b=>b.id===known.id&&alive(b))?known:null;
  const responding=equal?site.contested:a.team==='hostile'&&site.hold>.2&&site.responder===a.id;
  if(a.perch&&(game.time>=a.perchUntil||game.respawnBlocked(a.team)||
      game.flags.some(f=>f.owner===a.team&&f.progress<1&&distance(a,f)<32)))a.perch=null;
  // Finish entering the circle under fire. Between flags, some teammates
  // press on while others use the usual cover and flanking behaviour.
  const urgent=game.activePoint?distance(a,site)<site.radius+4||a.controlRole<3||game.pointRemaining<10
    :game.flags?distance(a,site)<10||a.slot%3===0||game.respawnBlocked(a.team)
    :responding||a.team==='unit'&&site.runner===a.id&&site.defuser===null&&game.remaining<=FINAL_PUSH;
  if(holding)a.plan=defendZone(game,a,site,threat,partners);
  else if(!threat||task||urgent||a.perch)a.plan=null;
  else if(!a.plan||a.plan.zone||a.plan.threat.id!==threat.id||a.plan.graph!==game.nav||game.time>a.plan.until||distance(threat,a.plan.threat)>3.8)
    a.plan=combatPlan(game,a,threat,partners);
  const cover=a.plan?.cover;
  const resting=cover&&(holding?distance(a,cover)<.62:
    a.reloadAt>game.time||game.time-a.hitAt<style.recovery||(game.time-game.prepTime+a.id*.53)%3.2<style.coverTime);
  const position=resting?a.plan.cover:a.plan?.peek;
  const breach=!task&&!position&&a.breach&&game.wedges.includes(a.breach.door)?a.breach:null;
  const door=breach&&distance(a,breach.near)<.85?breach.door:null;
  const goal=task??position??breach?.near??a.perch??botGoal(game,a,site);
  const atSite=task&&canDefuse(game,a,task), inPosition=position&&distance(a,position)<.62;
  a.crouch=Boolean(atSite||resting&&inPosition||!responding&&!task&&!position&&threat&&a.stride<1.3);
  const delta=target?distance(a,target):Infinity;
  const fighting=!task&&target&&alive(target)&&visible(game,a,target);
  botEquipment(game,a,fighting?target:null,delta,task||resting,site);
  const trap=!task&&!target&&!resting&&a.trapTarget&&game.devices.includes(a.trapTarget)?a.trapTarget:null;
  // A bot that noticed a mine approaches cautiously while lining up shots.
  // It can still stumble into a close trap or miss while under pressure.
  if(trap&&!position)a.crouch=true;
  if(fighting&&!resting)botFire(game,a,target,delta);
  else if(trap)botFire(game,a,trap,distance(a,trap));
  else if(door&&!throughSmoke(game,eye(a),[door.x,door.y+1.21,door.z]))botFire(game,a,door,distance(a,door));
  const next=walkBot(game,a,dt,goal,atSite,holding||fighting&&position,responding);
  const watch=holding?threat??scanZone(game,a,site):a.perch?{x:92,z:a.perch.z}:equal?{x:site.x+(a.team==='unit'?24:-24),z:site.z}
    :a.team==='hostile'?(site.hold===0&&a.post&&distance(a,a.post)<1.5&&a.watch)||site:null;
  const aim=fighting?target:trap??door??(holding?watch:inPosition&&threat?threat:next??watch);
  turnBot(a,dt,aim);
  const pitch=trap?Math.atan2(trap.y+TRAP_CENTER-eye(a)[1],Math.hypot(trap.x-a.x,trap.z-a.z))
    :fighting?Math.atan2(target.y-a.y,Math.max(delta,.5)):0;
  a.pitch+=(pitch-a.pitch)*Math.min(1,dt*7);
}

function walkBot(game,a,dt,goal,atSite=false,peeking=false,responding=false){
  const next=a.plan?.zone?goal:pathStep(game,a,goal);
  let x=next.x-a.x,z=next.z-a.z;
  const k=Math.hypot(x,z);
  const moving=!atSite&&k>.17;
  // Cover the approach from a shared spawn quickly. Slow down to hold an
  // angle on contact, and only re-sprint for a distant post or a public alarm.
  const approachRun=a.team==='unit'&&!a.target&&((game.map===metro&&a.x<metro.STATION_X)||(game.map===castle&&a.x<34));
  const equal=symmetric(game);
  a.sprinting=moving&&!a.crouch&&Boolean(approachRun||((equal||a.team==='hostile')&&(
    game.prepRemaining>0||(!a.target&&!a.plan&&distance(a,goal)>(responding?1.5:7)))));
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
    const sprintSpeed=game.prepRemaining||responding||equal?7:5.75;
    const speed=(a.sprinting?sprintSpeed:a.crouch?2.23:peeking?3.12:equal||a.team==='unit'?4.45:3.30)*a.profile.pace;
    const step=Math.min(k,speed*dt)/Math.max(1,Math.hypot(x,z));
    move(game,a,x*step,z*step,dt);
    advanceGait(game,a,dt,a.crouch);
    const progress=k-Math.hypot(next.x-a.x,next.z-a.z);
    a.stalledFor=progress<step*.19?a.stalledFor+dt:0;
    if(a.stalledFor>.47){
      a.avoid={graph:game.nav,node:next,until:game.time+1.6};
      a.navStep=null;a.plan=null;a.stalledFor=0;
    }
  }else{
    a.stride=0;a.stalledFor=0;
  }
  return moving?next:null;
}

function turnBot(a,dt,aim){
  if(!aim)return;
  const yaw=Math.atan2(aim.x-a.x,a.z-aim.z),diff=yaw-a.yaw;
  a.yaw+=Math.atan2(Math.sin(diff),Math.cos(diff))*Math.min(1,dt*a.profile.turn);
}

export function canDefuse(game,a=game.player,site=null) {
  if(game.prepRemaining)return false;
  if(!site)return Boolean(nearbySite(game,a));
  return !site.secured&&a.team==='unit'&&alive(a)&&sameFloor(a,site)&&distance(a,site)<2.05
    &&clearLine(game,eye(a),[site.x,site.y+.55,site.z],{smoke:false,throughGlass:false});
}

export function nearbySite(game,a=game.player) {
  return game.sites.find(site=>canDefuse(game,a,site))??null;
}

function nearbyPack(game,packs) {
  const p=game.player;
  if(!alive(p)||game.prepRemaining&&p.team==='unit')return null;
  const from=eye(p);
  return packs.find(kit=>{
    if(kit.used||!sameFloor(p,kit)||distance(p,kit)>1.65)return false;
    const offset=[kit.x-from[0],kit.y+.25-from[1],kit.z-from[2]], len=Math.hypot(...offset);
    return rayWorld(game,from,offset.map(v=>v/len),len)>=len-.05;
  })??null;
}

export const nearbyMedkit=game=>nearbyPack(game,game.medkits);
export const nearbyAmmoPack=game=>nearbyPack(game,game.ammoPacks);

// Restock up to two magazines per weapon. Never refill the active magazine
// or cancel an in-progress reload.
const refill=(m,i)=>clamp(WEAPONS[i].stock-m.reserve,0,2*WEAPONS[i].capacity);
export const ammoGain=p=>p.ammo.reduce((sum,m,i)=>sum+refill(m,i),0);

// The prompt and the pickup share the same limits. Each listed item gains one.
export function packGain(p){
  const amount=ammoGain(p);
  const items=Object.keys(GADGETS).filter(key=>p.kit[key]<p.loadout[key]);
  return amount||items.length?{amount,items}:null;
}

function collectPack(game) {
  const p=game.player, kit=p.hp<100&&nearbyMedkit(game);
  if(kit){
    const amount=Math.min(40,100-p.hp);
    p.hp+=amount;kit.used=true;
    game.events.push({type:'medkit',actor:p,amount});
    return;
  }
  const pack=nearbyAmmoPack(game);
  if(!pack)return;
  const gain=packGain(p);
  if(!gain)return;
  p.ammo.forEach((m,i)=>{m.reserve+=refill(m,i);});
  for(const key of gain.items)p.kit[key]++;
  pack.used=true;
  game.events.push({type:'ammoPack',actor:p,...gain});
}

// Estimate travel from the existing navigation fields. When the difference is
// small, keep the current runner instead of swapping roles at every doorway.
function closestBot(game,group,site,incumbent=null){
  if(!group.length)return null;
  const goal=nearestNode(game,site);
  if(!goal)return null;
  const costs=field(game,goal);
  let best=null,score=Infinity;
  for(const a of group){
    const node=nearestNode(game,a),steps=node?costs[node.id]:-1;
    if(steps<0)continue;
    const eta=steps/a.profile.pace-(a.id===incumbent?4:0);
    if(eta<score){score=eta;best=a;}
  }
  return best;
}

function transfer(game,a,site){
  a.siteCall=site.call;a.stayUntil=game.time+8;
  a.via=null;a.plan=null;a.navStep=null;a.avoid=null;a.heard=null;
}

// A public site alert outranks recent contacts. Two reports of the same
// opponent are still a single sighting, not a reason to abandon a post.
function sitePressure(game,squad,site){
  if(site.hold>.2)return 3;
  const seen=new Set();
  for(const {contact} of squad){
    if(contact?.until>game.time&&sameFloor(contact,site)&&distance(contact,site)<13)seen.add(contact.id);
  }
  return Math.min(seen.size,2);
}

function reinforce(game,squad,sites,job){
  const groups=sites.map(site=>squad.filter(a=>a.siteCall===site.call));
  const vacant=squad.length>=2&&groups.some(group=>!group.length);
  // Give the first helper time to arrive before rerouting another. Filling a
  // vacancy after a casualty always takes precedence over an active alert.
  if(!vacant&&squad.some(a=>a.stayUntil>game.time))return;
  const [left,right]=sites.map(site=>sitePressure(game,squad,site));
  const busy=left!==right&&Math.max(left,right)>=2;
  const smaller=groups[0].length<groups[1].length?0:1;
  const need=vacant||!busy?smaller:left>right?0:1;
  const dest=sites[need],origin=sites[1-need],source=groups[1-need];
  if(groups[need].length>=Math.floor(squad.length/2)+(busy?1:0))return;
  if(source.length<2&&!(squad.length===1&&dest.hold>.2))return;
  // Even after a casualty on the other floor, keep the nearest guard on
  // an active alarm. The previous responder may have just been eliminated.
  const stay=job==='responder'&&origin.hold>.2?closestBot(game,source,origin):null;
  // A freshly assigned reinforcement should start its trip before being
  // rerouted, unless there's an uncovered site or no other teammate.
  const free=source.filter(a=>a!==stay&&a.id!==origin.defuser&&
    (vacant||!a.target&&(a.shieldUntil<=game.time||squad.length===1)
      &&(a.id!==origin[job]||source.length===1)));
  const helper=closestBot(game,free,dest);
  if(helper)transfer(game,helper,dest);
}

function coordinateTeams(game){
  game.coordinateAt=game.time+.8;
  const sites=game.sites.filter(site=>!site.secured);
  for(const team of ['unit','hostile']){
    const squad=game.actors.filter(a=>a!==game.player&&a.team===team&&alive(a));
    const job=team==='unit'?'runner':'responder';
    if(sites.length===1){
      for(const a of squad)if(a.siteCall!==sites[0].call)transfer(game,a,sites[0]);
    }else if(sites.length===2&&squad.length)reinforce(game,squad,sites,job);
    for(const site of sites){
      const group=squad.filter(a=>a.siteCall===site.call);
      site[job]=closestBot(game,group,site,site[job])?.id??null;
    }
  }
}

function chooseDefusers(game,input) {
  const p=game.player,choices=new Map();
  const requested=input.interact&&p.grounded?nearbySite(game,p):null;
  const ready=requested&&stationary(p);
  if(!requested)game.defuseIntent=null;
  else if(requested!==game.defuseIntent?.site)game.defuseIntent={site:requested,until:game.time+DEFUSE_GRACE};
  else if(ready)game.defuseIntent.until=game.time+DEFUSE_GRACE;
  for(const site of game.sites){
    if(site.secured)continue;
    if(site===requested){
      if(ready){choices.set(site,p);continue;}
      // Do not start a transient NPC hold while E is still down. An ally
      // already working here continues until the player can actually take over.
      if(game.time<game.defuseIntent.until&&(site.defuser===null||site.defuser===p.id))continue;
    }
    // An assignment alone never starts a hold or silences a moving NPC.
    let chosen=null;
    for(const a of game.actors){
      if(a===p||game.time-a.hitAt<=BOT_HIT_RECOVERY||!canDefuse(game,a,site))continue;
      if(a.id===site.defuser){chosen=a;break;}
      // Wait for a break in recent contact before starting, but finish an
      // existing hold and give the objective priority as the clock runs out.
      if(game.remaining>FINAL_PUSH&&a.contact?.until>game.time)continue;
      if(!chosen||a.id===site.runner)chosen=a;
    }
    if(chosen){
      if(chosen.siteCall!==site.call){transfer(game,chosen,site);game.coordinateAt=0;}
      choices.set(site,chosen);
    }
  }
  return choices;
}

function defuseBlocked(game,site,actor,input) {
  if(!actor||!alive(actor))return '拆弹队员阵亡';
  if(actor!==game.player&&game.time-actor.hitAt<=BOT_HIT_RECOVERY)return '受到攻击';
  if(!sameFloor(actor,site)||distance(actor,site)>=2.05)return '离开拆弹范围';
  if(!canDefuse(game,actor,site))return '装置被遮挡';
  if(actor===game.player){
    if(!input.interact)return '松开了 E';
    if(!stationary(actor))return '移动了';
  }
  return null;
}

function interruptDefuse(game,site,actor,reason) {
  site.defuser=null;
  if(site.hold<=0)return;
  site.hold=0;
  game.events.push({type:'defuseInterrupted',actor,site,reason});
}

function assignDefuser(game,site,next,input) {
  const id=next?.id??null;
  if(site.defuser===id)return;
  if(site.hold>0){
    const previous=game.actors.find(a=>a.id===site.defuser);
    // A live teammate can hand off on the same tick as a nonlethal hit.
    // A completed interruption on an earlier tick already cleared hold.
    if(next===game.player&&previous&&canDefuse(game,previous,site)){
      game.events.push({type:'defuseHandoff',site,actor:next,from:previous});
    }else{
      const reason=defuseBlocked(game,site,previous,input);
      interruptDefuse(game,site,previous,reason??'拆弹队员切换');
    }
  }
  site.defuser=id;
}

// Plan once from public approach lanes. No targeting or knowledge of the
// attackers' actual movements is needed to prepare a doorway or a trap.
function guardDuty(game,a){
  const site=assignedSite(game,a);
  const entry=OPENING_SPAWNS[game.mapId].unit[a.openingSlot%2];
  const approach=(game.variant.approaches??game.map.APPROACHES)?.[a.openingSlot]??game.spawnOptions.unit[entry];
  const lane=routeBetween(game,approach,site);
  a.watch??=lane.at(-10)??approach;
  if(a.kit.wedge){
    // Stand clear on the friendly side so the guard can return to the post.
    const door=game.map.DOORWAYS.filter(d=>sameFloor(d,site)&&distance(d,site)<10&&distance(d,approach)<distance(site,approach))
      .sort((u,v)=>distance(u,site)-distance(v,site))[0];
    if(!door)return null;
    const path=routeBetween(game,door,a.post);
    const spot=path.find(p=>distance(p,door)>1.35);
    return spot&&path.length<10?{spot,aim:door,key:'wedge'}:null;
  }
  const key=a.kit.trip?'trip':a.kit.decoy?'decoy':null;
  if(!key)return null;
  // Face out along the lane so the wire runs across it. Keep the decoy
  // nearer the device and the wire further out, instead of stacking both.
  const offset=(key==='trip'?5:2)+(site.trapSetback??0);
  const spot=lane.at(-offset),aim=lane.at(-offset-1);
  return spot&&aim&&sameFloor(spot,site)&&distance(spot,a)<39?{spot,aim,key}:null;
}

function prepareGuard(game,a,dt){
  if(a.duty===undefined)a.duty=guardDuty(game,a);
  const duty=a.duty;
  const next=walkBot(game,a,dt,duty?.spot??a.post);
  if(duty&&distance(a,duty.spot)<.36){
    turnBot(a,dt,duty.aim);
    const view=aimVector(a);
    const dx=duty.aim.x-a.x,dz=duty.aim.z-a.z;
    if(view[0]*dx+view[2]*dz>.98*Math.hypot(dx,dz)){
      useEquipment(game,a,duty.key,view,equipmentWorld);
      a.duty=null;
    }
  }else turnBot(a,dt,next??a.watch);
}

function prepare(game,dt,input){
  game.time+=dt;
  if(game.player.team==='hostile'){
    updatePlayer(game,dt,input);
    if(input.pickup??input.interact)collectPack(game);
  }
  for(const a of game.actors){
    if(a.team==='hostile'&&a!==game.player&&alive(a))prepareGuard(game,a,dt);
  }
  const previous=game.prepRemaining;
  game.prepRemaining=game.prepTime-game.time;
  if(game.prepRemaining>1e-8){
    const seconds=Math.ceil(game.prepRemaining-1e-8);
    if(seconds<=3&&previous>seconds+1e-8)game.events.push({type:'prepCount',seconds});
    return;
  }
  game.time=game.prepTime;
  game.prepRemaining=0;
  game.lastNoise=null;
  for(const a of game.actors)a.duty=null;
  game.events.push({type:'roundLive'});
}

function expireRound(game){
  game.remaining=0;
  if(symmetric(game)){
    const {winner,reason}=game.activePoint?controlResult(game):conquestResult(game);
    return finish(game,winner,reason);
  }
  const remaining=game.sites.filter(site=>!site.secured).map(site=>site.call);
  finish(game,'hostile','倒计时归零，'+remaining.join('、')+' 点仍存活');
}

export function tick(game,dt,input={}) {
  if(game.status!=='playing'||dt<=0)return;
  // Split a tick straddling the signal. An exact 7 s ends preparation with
  // all 180 seconds left, without moving attackers or advancing a defuse.
  if(game.prepRemaining>0){
    const step=Math.min(dt,game.prepRemaining);
    prepare(game,step,input);
    dt-=step;
    if(dt<=1e-8)return;
  }
  // Count the last playable fraction before deciding the round, never overtime.
  const deadline=game.prepTime+game.map.ROUND_TIME;
  dt=Math.min(dt,deadline-game.time);
  if(dt<=0)return expireRound(game);
  game.time+=dt;
  game.remaining=deadline-game.time;
  if(game.remaining<=1e-6)game.remaining=0;
  if(game.sites.length&&game.remaining>0&&game.time>=game.beepAt){
    const site=game.sites.filter(site=>!site.secured).sort((a,b)=>distance(a,game.player)-distance(b,game.player))[0];
    game.events.push({type:'beep',site});
    game.beepAt=game.time+clamp(.27+game.remaining*.009,.27,1.3);
  }
  if(!game.flags)for(const a of game.actors)if(!alive(a)&&a.respawnAt<=game.time+1e-6)respawn(game,a);
  updatePlayer(game,dt,input);
  updateEquipment(game,dt,equipmentWorld);
  if((input.pickup??input.interact)&&!canDefuse(game))collectPack(game);
  if(game.activePoint){
    for(const a of game.actors.slice(1))updateBot(game,a,dt);
    updateControl(game,dt);
    if(!game.remaining)expireRound(game);
    return;
  }
  if(game.flags){
    if(game.time>=game.coordinateAt)assignFlags(game);
    for(const a of game.actors.slice(1)){
      if(!game.tickets.unit||!game.tickets.hostile)break;
      updateBot(game,a,dt);
    }
    updateFlags(game,dt);
    const result=conquestResult(game);
    if(result)return finish(game,result.winner,result.reason);
    // Resolve the poles first. Full control blocks even a respawn due now,
    // and a completed lowering releases every overdue timer on this tick.
    for(const a of game.actors){
      if(!alive(a)&&a.respawnAt<=game.time+1e-6&&!game.respawnBlocked(a.team))respawn(game,a);
    }
    return;
  }
  const choices=chooseDefusers(game,input);
  for(const site of game.sites){
    if(!site.secured)assignDefuser(game,site,choices.get(site),input);
  }
  if(game.time>=game.coordinateAt)coordinateTeams(game);
  for(const a of game.actors.slice(1))updateBot(game,a,dt);
  for(const [site,actor] of choices){
    const reason=defuseBlocked(game,site,actor,input);
    if(reason){
      interruptDefuse(game,site,actor,reason);
      if(actor===game.player&&!canDefuse(game,actor,site))game.defuseIntent=null;
      continue;
    }
    if(!site.hold)game.events.push({type:'defuseStart',actor,site});
    site.hold+=dt;
    if(site.hold+1e-6<DEFUSE_TIME)continue;
    site.hold=DEFUSE_TIME;site.secured=true;site.securedBy=actor.id;site.defuser=null;
    if(game.defuseIntent?.site===site)game.defuseIntent=null;
    site.runner=site.responder=null;game.coordinateAt=0;
    game.events.push({type:'siteSecured',actor,site});
  }
  if(game.sites.every(site=>site.secured))finish(game,'unit','两处装置均已拆除');
  else if(game.remaining===0)expireRound(game);
  else if(game.coordinateAt===0)coordinateTeams(game);
}
