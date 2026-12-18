// Echo Station. The northwest corner is the origin, +x east and +z south.
// B2 (platform) is at y=0, B1 (concourse) is one floor above it.
import { UPPER, block } from './tower.js';
export { UPPER, block, ROUND_TIME, DEFUSE_TIME } from './tower.js';

export const BOUNDS={x1:0,z1:0,x2:116,z2:52};
const point=([x,z,y=0])=>({x,y,z});
const spawn=(name,x,z,y=0)=>({name,x,y,z});
export const ATTACK_SPAWNS=[
  spawn('老线西口',5,22),spawn('西检修道',5,5),
  spawn('下沉广场',5,31.5,UPPER),spawn('西北雨棚',5,7,UPPER),
];
export const GUARD_SPAWNS=[
  spawn('东站台',106,11.5),spawn('东侧信号室',108.5,31),
  spawn('站务后廊',101,32,UPPER),spawn('东北员工口',111,7,UPPER),
];
export const APPROACHES=[
  [40,15.5],[46,16,UPPER],[42,6],[35,44,UPPER],[49.5,24],
].map(point);
export const VARIANTS=[
  {id:'metro',name:'票厅争夺',sites:[
    {call:'A',name:'三号车尾',x:74,y:0,z:24},
    {call:'B',name:'时钟票厅',x:74,y:UPPER,z:18},
  ],posts:[[76,23],[76,17],[72,21],[69,17],[75,17]],
    watch:[[65,23],[67,17,UPPER],[65,18.5],[59,16,UPPER],[67,12]].map(point)},
  {id:'metro-night',name:'南北分守',sites:[
    {call:'A',name:'北检修库',x:80,y:0,z:7},
    {call:'B',name:'南街夜市',x:75,y:UPPER,z:45},
  ],posts:[[81,6],[76,46],[77,7],[72,42],[84,10]],
    approaches:[[48,15.5],[38,44,UPPER],[48,32],[42.5,25,UPPER],[44,6]].map(point),
    watch:[[72,7],[71,40,UPPER],[71,12],[62,42,UPPER],[80,14]].map(point)},
];
export const MEDKIT_POINTS=[
  [16,22],[32,11],[49,21],[56,31],[72,46],[87,22],
  [14,32,UPPER],[32,15,UPPER],[42,39,UPPER],[65,12,UPPER],[91,42,UPPER],
].map(point);
export const AMMO_POINTS=[
  [20,7],[38,23],[84,28],[19,33,UPPER],[52,40,UPPER],[86,15,UPPER],
].map(point);

export const ROUTES=[
  ['west','广场西梯',13,7,17],['south-west','西食街梯',28,40,49],
  ['gates','西闸机扶梯',46,21,31],['clock','时钟厅扶梯',64,21,31],
  ['south-east','东夜市梯',82,40,49],['east','东站务梯',91,28,18],
].map(([id,name,x,top,bottom],i)=>({id,name,tag:'0'+(i+1),x1:x-2,x2:x+2,
  z1:Math.min(top,bottom),z2:Math.max(top,bottom),top,bottom}));
export const holes=ROUTES;
const inside=(r,x,z)=>x>=r.x1&&x<=r.x2&&z>=r.z1&&z<=r.z2;
export const routePoint=(r,up)=>({x:(r.x1+r.x2)/2,y:up?UPPER:0,
  z:(up?r.top:r.bottom)+(up?1:-1)*Math.sign(r.top-r.bottom)});
export const stairsAt=(x,z)=>ROUTES.find(r=>inside(r,x,z));
export const rampY=(r,z)=>UPPER*Math.max(0,Math.min(1,(z-r.bottom)/(r.top-r.bottom)));
export const STAIR_RAIL={inset:.11,width:.115,top:1.06};
export function stairRailTop(x,z,radius){
  const {inset,width,top}=STAIR_RAIL;
  for(const r of ROUTES){
    if(z<r.z1-radius||z>r.z2+radius)continue;
    if(Math.min(Math.abs(x-r.x1-inset),Math.abs(x-r.x2+inset))<radius+width/2)
      return rampY(r,z)+top+.05;
  }
  return -Infinity;
}
export const RAILS=[];
export const SLABS=[];
// The six stair openings occupy disjoint x ranges, leaving one slab to the
// north and one to the south of each flight. The east flight faces south.
let left=BOUNDS.x1;
for(const {x1,x2,z1,z2,bottom} of ROUTES){
  SLABS.push({...BOUNDS,x1:left,x2:x1},{x1,x2,z1:0,z2:z1},{x1,x2,z1:z2,z2:BOUNDS.z2});
  left=x2;
  for(const x of [x1,x2])RAILS.push(block(x,(z1+z2)/2,.1,z2-z1,1.12,UPPER,'rail'));
  RAILS.push(block((x1+x2)/2,bottom,x2-x1,.1,1.12,UPPER,'rail'));
}
SLABS.push({...BOUNDS,x1:left});
export const SLAB_SOLIDS=SLABS.map(({x1,z1,x2,z2})=>
  block((x1+x2)/2,(z1+z2)/2,x2-x1,z2-z1,.24,UPPER-.24,'slab'));
export const upperAt=(x,z)=>SLABS.some(r=>inside(r,x,z));
export function surfaces(x,z){
  if(!inside(BOUNDS,x,z))return [];
  const stair=stairsAt(x,z);
  if(stair)return [rampY(stair,z)];
  return z>34&&z<39?[UPPER]:[0,UPPER];
}
// A virtual platform edge also catches jumping players. Keep the space
// between the sills clear for projectiles and sightlines when no train passes.
export const outside=(x,y,z,r=0)=>y<UPPER-.04&&z>34-r&&z<39+r;

// [west,north,east,south,optional height]. Rendering and collision share
// these footprints, including equipment cabinets, gates and market counters.
const boxes=(kind,y,h,rows)=>rows.map(([x1,z1,x2,z2,height=h])=>
  block((x1+x2)/2,(z1+z2)/2,x2-x1,z2-z1,height,y,kind));
export const HALL={
  outer:boxes('wall',UPPER,5.4,[
    [0,0,116,2],[0,51.5,116,52],[0,2,18,4],[0,46,11,50],[22,2,38,6],[48,2,64,6],
    [91,2,104,6],[34,47,47,50],[54,47,67,50],[86,45,103,50],[114,2,116,12],
    [0,49.5,20,51.5],[34,50,66,51.5],[89,50,116,51.5],
  ]),
  hard:boxes('hard',UPPER,5.4,[
    [0,13.5,7,16,2],[0,26.5,6,28.5,2],[9,36.5,17,38.5,1.2],[11,24.5,17,26.5,1.2],
    [18.5,10,20.5,17],[26.5,20,30,28],[29,10.5,35,12.5,1.2],[36.5,16,40,23],
    [36.5,30,40,36],[40.5,3,43,13],[48,10.5,54,13,2.4],[48,16.5,57,18.5,2.65],
    [49,24.5,60,29],[51,34.5,57,38],[67.5,8,70,14],[70,20.5,77,22.5,2.65],
    [76,11.5,81,13.5,1.25],[72.5,28,74.5,34],[80.5,17,83,27],[87,8.5,93,13],
    [94,26,97,29],[100.5,16,102.5,21],[107,26.5,116,29],[107.5,34,109.5,39],
    [13,41.5,21,44,2.65],[33,39.5,38,42,2.65],[42,41.5,49,43.5,2.65],[60,37.5,64,40,1.25],
    [68.5,43.5,71,50],[73,37.5,76,39,1.3],[88,38.5,93,40.5,2.65],[94,36,104,40],[100,9.5,107,10.5,1.3],
  ]),
  minor:boxes('minor',UPPER,1.15,[
    [16,30,19,32],[21,34,24,37],[23,15,26,17],[33,24,34,27],[45,12,46,15],
    [43,16,44,19],[59,10,62,13],[65,15,67,18],[86,19,88,21],[54,41,57,42],
    [97,20,98,24],[98,29,100,30],[50,20,51,22],[53,22,54,23],[56,20,57,22],
  ]),
};
export const PLATFORM={
  outer:boxes('wall',0,3.96,[
    [0,0,116,1],[0,39,17,52],[94,39,116,52],[17,51.5,94,52],[0,29,9,34],
    [9,31,18,34],[99,0,116,3],[97,32,116,34],[30,1,41,3],[57,1,66,3],
  ]),
  hard:boxes('hard',0,3.96,[
    [0,10.5,7,13],[8,5.5,15,6.5,1.25],[18,2.5,22,5,2.35],[21,8.5,31,9.5],
    [35,8.5,43,9.5,2.4],[48.5,2,50.5,7],[53,8.5,64,9.5],[66,8,72,10,1.3],
    [76,9.5,83,11.5],[83,2.5,87,5,2.4],[90,7.5,96,8.5,1.22],[101,9.5,105,12],
    [107,19.5,116,21.5],[97,24,102,26,1.35],[87.5,26,90,31],[76,18.5,81,21],
    [79.5,24.5,83,26.5,2.3],[69,26.5,73,28.5,1.35],[60,19,62,22],[35,19,39,21,1.24],
    [19,22.5,24,25,1.15],[28,27.5,36,29.5,2.35],[31,20.5,34,22.5,1.35],[8,19,11,21],
    [51,24,54,29],[44,39,49,42.5,2.45],[53,45.5,62,51.5],[69.5,39,72,43,2.35],
    [35,46,39,52,1.35],[85,39.5,90,43,1.25],[72,47,75,52],[26,39,30,40],[80,39,84,40],
  ]),
  minor:boxes('minor',0,1.15,[
    [14,25,17,27],[18,9,20,12],[33,5,35,6],[52,23,54,25],[37,24,39,26],
    [40,30,42,32],[72,16,74,18],[42,30,43,31],[78,4,80,5],[85,13,88,15],
    [89,20,90,23],[94,23,96,24],[76,45,79,46],[32,40,34,42],[57,43,58,45],[78,41,79,42],
  ]),
};

// The stopped train has two pairs of facing doors per car. Its window
// openings are also real gaps in the ray collision geometry.
export const TRAIN=[
  block(20.25,15.5,.5,5,2.85,0,'car-end'),
  block(70.75,15.5,.5,5,2.85,0,'car-end'),
  block(45.5,15.5,51,5,.4,2.85,'car-roof'),
];
for(const [i,x] of [20,37,54].entries()){
  for(const z of [13.25,17.75]){
    const panel=(a,b,base,h)=>TRAIN.push(block(x+(a+b)/2,z,b-a,.5,h,base,'car-panel'));
    panel(0,2,0,2.85);
    for(const door of [2,11])panel(door,door+3,2.36,.49);
    for(const [start,end,pane] of [[5,11,10.6],[14,17,16.4]]){
      panel(start,end,0,1.125);panel(start,end,2.05,.8);
      panel(start,start+.4,1.125,.925);panel(pane,end,1.125,.925);
    }
    TRAIN.push(block(x+7.5,z===13.25?13.75:17.25,3,.5,.95,0,'car-seat'));
  }
  TRAIN.push(block(x+7.75,i===1?16.5:14.5,1.5,2,1.32,0,'car-seat'));
}
export const EXPRESS_WALLS=[];
for(const z of [34.12,38.88]){
  for(const [a,b] of [[0,36],[44,62],[75,116]])
    EXPRESS_WALLS.push(block((a+b)/2,z,b-a,.24,3.96,0,'track-wall'));
  for(const [a,b] of [[36,44],[62,75]]){
    EXPRESS_WALLS.push(block((a+b)/2,z,b-a,.24,1,0,'track-sill'),
      block((a+b)/2,z,b-a,.24,1.16,2.8,'track-lintel'));
  }
}

// Only service and shop doors can be braced. All stairways and carriage
// doors stay open even when both teams spend their full wedge inventories.
export const DOORWAYS=[
  [33,9,4,.32],[74,9.75,4,.32],[80.25,22.75,.32,3.5],
  [50,14.75,.32,3.5,UPPER],[37,37.75,.32,3.5,UPPER],
  [73.5,35.75,.32,3.5,UPPER],[78.75,21.5,3.5,.32,UPPER],
].map(([x,z,w,d,y=0],id)=>({...block(x,z,w,d,2.53,y,'brace'),id}));
export const DOOR_LINTELS=DOORWAYS.map(({x,z,w,d,y})=>block(x,z,w,d,.34,y+2.53,'lintel'));
export const SOLIDS=[
  ...HALL.outer,...HALL.hard,...HALL.minor,...PLATFORM.outer,...PLATFORM.hard,...PLATFORM.minor,
  ...TRAIN,...EXPRESS_WALLS,...DOOR_LINTELS,...RAILS,
  // The track bed takes impacts even though it is not a walkable surface.
  block(58,26,116,52,.2,-.2,'floor'),block(69,26,94,52,.2,9.6,'roof'),
];
