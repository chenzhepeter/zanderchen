// Four outdoor flags flank a two-storey forward base on the frozen lake.
import { block } from './tower.js';
import { oriented, segment } from './castle-shell.js';
import { gridFor } from './castle-grid.js';
import { CONQUEST_TIME } from './conquest.js';
import { groundHeight, rayTerrain, terrainNormal } from './polar-terrain.js';
import { station } from './polar-station.js';
import { perches, perchBlocks, perchSurfaces } from './polar-perches.js';

const BOUNDS={x1:0,z1:0,x2:184,z2:116};
const onDeck=(x,z)=>x>=0&&x<=BOUNDS.x2&&z>=0&&z<=BOUNDS.z2;
const point=(x,z)=>({x,y:groundHeight(x,z),z});
const flags=[
  {call:'A',name:'越冬营地',...point(43,66)},
  {call:'B',name:'风脊雷达',...point(88,16)},
  {call:'C',name:'蓝冰裂谷',...point(96,101)},
  {call:'D',name:'迫降现场',...point(141,50)},
  {call:'E',name:'中央站',...point(92,58),radius:4.5,spawn:station.spawn},
];

const blocks=[];
function prop(kind,x,z,w,d,h,angle=0){
  blocks.push({...oriented(x,z,w,d,h,groundHeight(x,z),kind,angle*Math.PI/180),custom:true});
}

// The inner face of each bank protects a spawn from long shots. Its open
// ends let the squad break north and south without using the same exit.
const bases=(side,x)=>[42,74].map(z=>({name:side+(z<58?'北坡':'南坡'),...point(x,z)}));
for(const side of [-1,1]){
  const x=u=>92+(u-92)*side;
  prop('rock',x(12.3),13.6,3.3,10.1,3.8,side*7);
  prop('drift',x(12.2),41.3,3.7,10,3.1,side*-8);
  prop('rock',x(12.5),74.5,3.4,11,4.2,side*4);
  prop('ice',x(12),102.8,3.2,10.6,3.6,side*-6);
  prop('drift',x(19),27,6.4,3.2,2.2,side*24);
  prop('drift',x(18.5),89,6.4,3.2,2.5,side*-22);
}

// A · A red winter laboratory opens into the capture circle. Barricading
// both side doors still leaves the north and south walk-through available.
const level=flags[0].y;
const doors=[32,48].map((x,id)=>({...block(x,58,.42,3.6,2.85,level,'brace'),id}));
function wall(a,b){blocks.push(segment(a,b,.42,3.96,level,'wall'));}
for(const {x} of doors){
  wall([x,54],[x,56.2]);
  wall([x,59.8],[x,62]);
}
wall([32,54],[35,54]);wall([39,54],[48,54]);
wall([32,62],[39,62]);wall([44,62],[48,62]);
blocks.push(block(40,58,17,9,.38,level+3.96,'roof'));
prop('crate',43,56,3,1.6,1.16,-7);
prop('antenna',53,56,2.2,2.2,8);
prop('module',54,70,5.4,9,3.9,18);
prop('crawler',33,72,8,3.8,3.1,17);
prop('crate',37.8,66,2.2,3.4,1.32,-21);
prop('crate',47.7,69,2.7,2.1,1.12,8);
prop('container',43,78,7.6,3.2,2.9,-12);

// B · A high exposed dome. Low survey equipment at the crest offers
// crouched cover. The taller rocks guard flanking paths below the skyline.
prop('radar',88,7,8,8,9);
prop('crate',83.2,15,2.4,2.1,1.13,8);
prop('crate',92.7,17.5,2.4,2.1,1.15,-16);
prop('rock',76,13,4,8,3.2,-23);
prop('rock',102,11,6,3.4,3.9,17);
prop('drift',87,26,7.1,2.6,1.5,11);
prop('rock',99,27,4.2,5.4,2.55,-20);

// C · Offset ice fins form a close-range bowl. A southern bypass runs
// behind the ice so the entrances from the north are never mandatory.
for(const p of [
  [62,105,12,3.6,3.9,20],[71,94,7,3,3.3,-22],
  [79,110,11,3.4,4.2,-11],[81,98,3.7,9,4.9,-31],
  [87,91,10,3.3,5.6,14],[89,104,3.2,5,3.6,24],
  [96,110,10,3.4,4.1,8],[98,96,3.6,2.2,1.28,28],
  [103,90,9,4,5.1,-13],[105,102,3.4,10,4.4,-25],
  [114,109,9,3.3,4.6,19],[116,95,4.5,8,3.6,23],
  [128,102,11,3.2,3.3,-13],
])prop('ice',...p);

// D · The torn-off tail leaves a walkable breach behind the nose. The
// detached wing is low enough to return fire over it from the east.
prop('fuselage',145,45,14,4.5,4.4,-17);
prop('tail',130.4,41.6,8,4.4,5.8,6);
prop('wing',151,56,4,11,1.1,3);
prop('engine',134,53,3.5,2.3,2.3,-41);
prop('crate',145,53.4,2.2,1.7,1.31,39);
prop('crate',136,61,3.3,2,1.2,-19);
prop('container',143,37,5.4,2.8,2.52,13);

// Beyond each objective the relief provides most of the cover. These
// outcrops break up crossfire without closing the fast frozen lake route.
for(const p of [
  [31,20,4,6,3.5,18],[50,10,8,4.2,3.7,-25],
  [44,36,7,4,3.1,22],
  [68,42,8,4,3.4,-32],[24,56,4,6,2.9,23],
  [63,65,4,8,3.3,-25],[37,95,8,4,3.35,21],
  [56,86,6,3,3.1,-36],[122,55,4,8,3.4,22],
  [149,17,4.1,7.3,3.8,-14],
  [162,60,4,6,3.2,-21],[144,83,8,3.2,3.2,11],
  [157,100,5,7.8,3.7,29],
])prop('rock',...p);
for(const p of [
  [24,38,6.2,2.8,1.9,-39],[58,49,6,3.2,2.1,-11],
  [74,19,4,2.3,1.32,28],[76.5,53,3.1,6,1.6,19],
  [84,73,5.8,3.5,1.55,27],[110,39,6.8,3.6,2.4,20],
  [120,14,8.8,3.3,1.88,-18],[157,33,5,3,2.1,-31],
  [133,71,6,3.7,1.97,20],[153,70,7,3,1.84,-15],
  [149,109,7.4,3.3,2.6,-27],[43,110,8.4,3,2.1,12],
])prop('drift',...p);

const kits=[[22,18],[24,63],[35,59],[39,89],[61,32],[69,70],[78,18],
  [107,16],[109,64],[113,103],[132,36],[140,57],[151,89],[164,30]];
const ammo=[[33,40],[50,65],[73,103],[96,47],[100,31],[132,79],[153,45]];
const lintels=doors.map(b=>block(b.x,b.z,b.w,b.d,1.11,b.y+b.h,'lintel'));
const shell=[...blocks,...lintels];
// Snow banks are modelled down to the slope. Extend just their collision
// bases below the snow so shots from the low side cannot pass underneath.
const solids=shell.map(b=>['ice','rock','drift'].includes(b.kind)?{...b,y:0,h:b.y+b.h}:b);
solids.push(...station.blocks.filter(b=>b.kind!=='step'),...perchBlocks);
const steps=station.blocks.filter(b=>b.kind==='step');
function surfaces(x,z){
  if(!onDeck(x,z))return [];
  if(station.stairsAt(x,z))return station.surfaces(x,z);
  const ground=groundHeight(x,z);
  if(station.upperAt(x,z))return [ground,...station.surfaces(x,z)];
  const ledges=perchSurfaces(x,z);
  return ledges.length?[ground,...ledges]:[ground];
}
export default {
  id:'polar',name:'南极研究所',BOUNDS,FLAGS:flags,ROUND_TIME:CONQUEST_TIME,station,perches,
  blocks,shell,colors:{wall:0xcd3926,roof:0xe5eff6,lintel:0xcd3926},
  ATTACK_SPAWNS:bases('西',6),GUARD_SPAWNS:bases('东',178),VARIANTS:[],
  MEDKIT_POINTS:kits.map(p=>point(...p)),AMMO_POINTS:ammo.map(p=>point(...p)),
  SOLIDS:solids,RAY_SOLIDS:solids,DOORWAYS:doors,collisionGrid:gridFor(BOUNDS),
  ROUTES:[],SLABS:[],SLAB_SOLIDS:[],STAIR_SOLIDS:steps,RAILS:[],bridges:[],holes:[],
  stairsAt:station.stairsAt,upperAt:station.upperAt,onDeck,groundHeight,terrainNormal,rayDeck:rayTerrain,
  surfaces,isSheltered:(x,z,y)=>station.isSheltered(x,z,y)||(x>=32&&x<=48&&z>=54&&z<=62),
  areaAt({x,z}){
    if(x<14||x>170)return (x<92?'西':'东')+'营地';
    if(station.stairsAt(x,z))return '中央站外梯';
    for(const p of perches)if(Math.hypot(p.x-x,p.z-z)<4)return '狙击岩台';
    for(const f of flags)if(Math.hypot(x-f.x,z-f.z)<18)return f.name;
    if(z<35)return x<88?'西风口':'东风口';
    if(z>87)return x<96?'冰舌西缘':'冰舌东缘';
    if(Math.hypot(x-92,z-58)<16)return '冰封湖';
    return x<92?'西雪原':'东雪原';
  },
};
