// Tideport, berth 07. The quay runs east-west at +Z, the repair shed is north.
import { UPPER, block } from './tower.js';
export { UPPER, block, routePoint, ROUND_TIME, DEFUSE_TIME } from './tower.js';
export const BOUNDS = {x1:-40,x2:40,z1:-28,z2:28};
const point=([x,z,y=0])=>({x,y,z});
const spawn=(name,x,z,y=0)=>({name,x,y,z});
export const ATTACK_SPAWNS=[
  spawn('西北货场',-38.5,-24.5),spawn('装卸梯南口',-23,24.5),
  spawn('装卸台西端',-36,10,UPPER),spawn('检修棚西桥',-29.5,-16,UPPER),
];
export const GUARD_SPAWNS=[
  spawn('东岸闸口',37,-.5),spawn('北侧货道',-5.5,-24.5),
  spawn('东岸长廊',35,1.5,UPPER),spawn('检修桥中段',6.5,-4,UPPER),
];
export const APPROACHES=[[-13,0],[-4,6,UPPER],[-8,-19],[-14,10,UPPER],[-15,-14.5,UPPER]].map(point);
export const ROUTES=[
  {id:'shed',name:'检修棚西梯',x1:-24,x2:-20,z1:-12,z2:-3.5,tag:'01'},
  {id:'loading',name:'西装卸梯',x1:-24,x2:-20,z1:12,z2:20.5,tag:'02'},
  {id:'east',name:'冷链东梯',x1:27,x2:31,z1:-19,z2:-10.5,tag:'03'},
  {id:'yard',name:'堆场中梯',x1:0,x2:4,z1:8,z2:16.5,tag:'04'},
  {id:'quay',name:'海侧梯',x1:27,x2:31,z1:17,z2:25.5,tag:'05'},
  {id:'chiller',name:'机房梯',x1:13,x2:17,z1:-13.5,z2:-5,tag:'06'},
];
// The same sloping rails bound both the rendered stairs and walkable lanes.
export const STAIR_RAIL={inset:.11,width:.115,top:1.06};
const rampY=(r,z)=>UPPER*(r.z2-z)/(r.z2-r.z1);
export function stairRailTop(x,z,radius){
  const {inset,width,top}=STAIR_RAIL;
  for(const r of ROUTES){
    if(z<r.z1-radius||z>r.z2+radius)continue;
    const dx=Math.min(Math.abs(x-r.x1-inset),Math.abs(x-r.x2+inset));
    if(dx>=radius+width/2)continue;
    const zOnRail=Math.max(r.z1,Math.min(r.z2,z));
    return rampY(r,zOnRail)+top+.05;
  }
  return -Infinity;
}
export const VARIANTS=[
  {id:'port',name:'冷链区与岸桥',sites:[
    {call:'A',name:'冷链查验区',x:18,y:0,z:-19},
    {call:'B',name:'岸桥调度台',x:15.6,y:UPPER,z:14},
  ],posts:[[21,-19],[16,12],[13,-20],[21,15],[19,-15]]},
  {id:'port-east',name:'海侧车道与冷链栈桥',sites:[
    {call:'A',name:'海侧车道',x:24.85,y:0,z:21.2},
    {call:'B',name:'冷链栈桥',x:18.5,y:UPPER,z:-15.8},
  ],posts:[[24,22.5],[20,-13],[19,19],[15,-16],[25,17]],
    attackSpawns:[ATTACK_SPAWNS[0],spawn('西南车道',-38.5,14.5),spawn('装卸台东段',-15,11,UPPER),ATTACK_SPAWNS[3]],
    guardSpawns:[GUARD_SPAWNS[0],spawn('海侧护栏',5.5,26.5),GUARD_SPAWNS[2],GUARD_SPAWNS[3]],
    approaches:[[-5,22],[-8,-8,UPPER],[-13,0],[5,-3,UPPER],[-15,-14.5,UPPER]].map(point)},
];
export const MEDKIT_POINTS=[
  [-29,-12],[-14,-22.5],[-7.5,0],[18,-8],[20.5,23],
  [-27,-14.5,UPPER],[-8,2,UPPER],[7,10,UPPER],[33,-12,UPPER],[-26,10,UPPER],[24,16,UPPER],
].map(point);
export const AMMO_POINTS=[
  [-30,5],[-4,18],[32,-9],
  [-11,10,UPPER],[4,-3,UPPER],[34,10,UPPER],
].map(point);

// Non-overlapping deck plates. A bridge's underside never blocks the yard.
const rect=(x1,x2,z1,z2)=>({x1,x2,z1,z2});
export const SLABS=[
  rect(-37,8,-17,-12),rect(8,21,-18,-13.5),rect(17,21,-13.5,-5),
  rect(-10,-6,-12,7.5),rect(-6,31,-5,-1),
  rect(25,37,-23,-19),rect(31,37,-19,17),
  rect(-37,-6,7.5,12),rect(-6,6,4,8),rect(6,10,4,17),
  rect(16,20,-1,7.5),rect(10,27,7.5,20),rect(27,31,11,17),
];
export const SLAB_SOLIDS=SLABS.map(r=>block((r.x1+r.x2)/2,(r.z1+r.z2)/2,r.x2-r.x1,r.z2-r.z1,.28,UPPER-.28,'slab'));
const contains=(r,x,z)=>x>=r.x1&&x<=r.x2&&z>=r.z1&&z<=r.z2;
export const stairsAt=(x,z)=>ROUTES.find(r=>contains(r,x,z));
export const upperAt=(x,z)=>SLABS.some(r=>contains(r,x,z));
export function surfaces(x,z){
  if(!contains(BOUNDS,x,z))return [];
  const stair=stairsAt(x,z);
  if(stair)return [rampY(stair,z)];
  return upperAt(x,z)?[0,UPPER]:[0];
}

// The same plate contours drive shadow clipping and the uninterrupted rails
// along the exposed edges. Leave all six landings open.
const cuts=(axis)=>[...new Set([BOUNDS,...SLABS].flatMap(r=>[r[axis+'1'],r[axis+'2']]))].sort((a,b)=>a-b);
export const holes=[];
const columns=cuts('x'),rows=cuts('z');
for(let j=1;j<rows.length;j++){
  const z1=rows[j-1],z2=rows[j];
  for(let i=1;i<columns.length;i++){
    const x1=columns[i-1],x2=columns[i];
    if(upperAt((x1+x2)/2,(z1+z2)/2))continue;
    const last=holes.at(-1);
    if(last&&last.z1===z1&&last.x2===x1)last.x2=x2;
    else holes.push(rect(x1,x2,z1,z2));
  }
}
export const RAILS=[block(0,28,79.84,.16,1.1,0,'rail')];
function edge(slab,fixed,horizontal){
  const short=horizontal?'z':'x', long=horizontal?'x':'z';
  let spans=[[slab[long+'1'],slab[long+'2']]];
  const landings=horizontal?ROUTES.filter(r=>r.z1===fixed):[];
  for(const other of [...SLABS,...landings]){
    if(other===slab)continue;
    if(other[short+'1']!==fixed&&other[short+'2']!==fixed)continue;
    const a=other[long+'1'],b=other[long+'2'];
    spans=spans.flatMap(([p,q])=>[[p,Math.min(a,q)],[Math.max(p,b),q]].filter(([s,t])=>s<t));
  }
  for(const [p,q] of spans){
    const mid=(p+q)/2;
    const dims=horizontal?[mid,fixed,q-p,.1]:[fixed,mid,.1,q-p];
    RAILS.push(block(...dims,1.12,UPPER,'rail'));
  }
}
for(const r of SLABS){
  for(const x of [r.x1,r.x2])edge(r,x,false);
  for(const z of [r.z1,r.z2])edge(r,z,true);
}

const walls=[
  block(0,-28,79.84,.16,2.85),block(-40,0,.16,56,2.85),block(40,0,.16,56,2.85),
  block(-7,-26,23.78,.24,3.68),block(-7,-21.56,24.22,9.12,.24,3.68,'roof'),
  block(18,14,10.3,8.3,.18,UPPER+3.25,'roof'),
];
export const DOORWAYS=[];
function partition(axis,fixed,start,end,gaps,glazed=false){
  const y=glazed?UPPER:0;
  const section=(a,b,t,height,base,kind)=>{
    const mid=(a+b)/2,len=b-a;
    const dims=axis==='x'?[fixed,mid,t,len]:[mid,fixed,len,t];
    return block(...dims,height,base,kind);
  };
  // South panels meet the service deck, north panels meet the lower shed roof.
  const height=z=>glazed?3.25:axis==='z'||z>=-17?UPPER-.28:3.68;
  function panel(a,b){
    const h=height(a);
    if(!glazed){walls.push(section(a,b,.22,h,y,'wall'));return;}
    walls.push(section(a,b,.17,.65,y,'wall'),section(a,b,.17,.1,y+h-.1,'frame'));
    const cells=Math.ceil((b-a)/2.5),span=(b-a)/cells;
    for(let i=0;i<cells;i++){
      const p=a+span*i,q=i===cells-1?b-.08:p+span;
      walls.push(section(p,p+.08,.15,h-.75,y+.65,'frame'),section(p+.08,q,.06,h-.75,y+.65,'glass'));
    }
    walls.push(section(b-.08,b,.15,h-.75,y+.65,'frame'));
  }
  let last=start;
  for(const [a,b] of gaps){
    panel(last,a);walls.push(section(a,b,.22,height(a)-2.55,y+2.55,'wall'));
    DOORWAYS.push({...section(a,b,.32,2.53,y,'brace'),id:DOORWAYS.length});
    last=b;
  }
  panel(last,end);
}
for(const x of [-19,5])partition('x',x,-26.12,-13.89,[[-21.8,-17]]);
partition('z',-14,-18.89,4.89,[[-16,-12],[-.5,3.5]]);
for(const x of [13,23])partition('x',x,9.915,18.085,[[12.5,15.5]],true);
partition('z',10,13.085,22.915,[[16.5,19.5]],true);
partition('z',18,13.085,22.915,[],true);

export const PROPS=[];
function cargo(x,z,length,count=1,across=true,kind='container'){
  const w=across?length:2.6,d=across?2.6:length;
  for(let i=0;i<count;i++)PROPS.push(block(x,z,w,d,2.85,i*2.85,kind));
}
// Red walk-through boxes open to the west and east, with a gap under the bridge.
for(const x of [-14,-2]){
  for(const z of [-1.62,1.62])PROPS.push(block(x,z,8,.14,2.8,0,'tunnel'));
  PROPS.push(block(x,0,8,3.38,.14,2.8,'tunnel'));
}
for(const args of [
  [-31,-24,10,3],[-29,-7,7,2,false],[-28,7,7,1,false],[-28,16,7,2,false],
  [-15,-8,7,2],[-15,-5,7],[-2,-8,7,2],[-2,-5,7],
  [-15,4,7,2],[-15,7,7],[-2,4,7],[-14,16,9,2],[-4,13,6,2,false],
  [-32,25,8],[-14,25,8,2],[1,24,6],[8,16,6,1,false],
  [10,-25,7,2,true,'reefer'],[20,-25,10,3,true,'reefer'],[24,-15,7,1,false,'reefer'],
  [9,-11.5,6,1,true,'reefer'],[7,-6.7,6,1,false,'reefer'],[35,-16,8,1,false,'reefer'],
  [25,-7,7,2],[27,-3,6],[32,-1,6,1,false],[35,14,7,1,false],
  [18,4,9,1],[24,8,7,1,false],[13,13,7,1,false],[18,17,7],[20,25,10,2],
])cargo(...args);
PROPS.push(
  block(-37,-13,2.6,7,2.7,0,'truck'),block(-36,14,2.6,7,2.7,0,'truck'),
  block(-11,-24,5,1.6,2.4,0,'crate'),block(-3,-18.2,3.5,2,1.6,0,'crate'),
  block(-17,-16,2,1.8,1.2,0,'crate'),block(11,-15,3,1.4,1.3,0,'crate'),
  block(22,-22,2.4,2,1.8,0,'crate'),block(-8,19,2.9,1.7,2.2,0,'forklift'),
  block(5,2,1.8,3.2,2.2,0,'forklift'),block(27,2,2.6,1.6,1.5,0,'crate'),
  block(6,21,4,1,1.05,0,'barrier'),block(21,21,4,1,1.05,0,'barrier'),
  block(-32,-3,.75,4,1.05,0,'barrier'),block(33,6,.75,4,1.05,0,'barrier'),
  block(-27,-13,2.3,1.2,1.2,UPPER,'crate'),block(-6,-16,3,1.4,1.6,UPPER,'crate'),
  block(3,-13,1.7,1.5,1.25,UPPER,'crate'),block(-31,8.5,3,1.1,1.9,UPPER,'crate'),
  block(-18,11,2,1.1,1.15,UPPER,'crate'),block(-9,5,1.2,2.7,1.3,UPPER,'crate'),
  block(17,-3.8,.8,2,1.05,UPPER,'barrier'),block(29,-2,.8,1.8,1.9,UPPER,'crate'),
  block(32.5,3,1.5,3.5,2,UPPER,'crate'),block(25,10,1.5,2,1.5,UPPER,'crate'),
  block(21.5,16.6,2,1.1,1,UPPER,'crate'),block(8.5,14,1.5,3,1.45,UPPER,'crate'),
);
for(const [x,z] of [[-34,-16],[-25,-16],[-9.5,-10],[-6.5,6],[5,-4.5],[19,-4.5],[30.5,-4.5],
  [-34,11],[-25,11],[-18,11],[-6.5,11],[5,7.5],[10.5,8],[26.5,8],[10.5,19.5],[26.5,19.5],[36.75,16],[36,-21]]){
  PROPS.push(block(x,z,.45,.45,UPPER-.28,0,'pillar'));
}
export const SOLIDS=[...walls,...PROPS,...RAILS];
