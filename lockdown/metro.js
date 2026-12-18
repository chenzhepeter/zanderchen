// Echo Station. +x east, +z south. The western tunnels only have one floor.
// The train, stairs, bridges and tactile strips share the same world coordinates.
import { UPPER, block } from './tower.js';
export { UPPER, block, ROUND_TIME, DEFUSE_TIME } from './tower.js';

export const BOUNDS={x1:0,z1:0,x2:120,z2:52};
export const STATION_X=44;
const point=([x,z,y=0])=>({x,y,z});
const spawn=(name,x,z,y=0)=>({name,x,y,z});
export const ATTACK_SPAWNS=[
  spawn('北线隧道',5,17),spawn('断拱检修台',17,14),
  spawn('南线隧道',5,29.5),spawn('西应急道',18,48.5),
];
export const GUARD_SPAWNS=[
  spawn('北台东口',100,13),spawn('南线机柜',95,28),
  spawn('调度后廊',99,4,UPPER),spawn('东廊南口',84,32,UPPER),
];
export const APPROACHES=[[57,18.5],[50,3,UPPER],[63,22.5],[55,37,UPPER],[47,14.5]].map(point);
export const VARIANTS=[
  {id:'metro',name:'车厢争夺',sites:[
    {call:'A',name:'2 号车厢',alarmGrenadeDelay:.45,x:71.5,y:0,z:18.5},
    {call:'B',name:'北侧调度室',x:73,y:UPPER,z:11},
  ],posts:[[74,18.5],[69.5,5],[65.5,22],[70,13],[66.5,14.5]],
    watch:[[66,18.5],[65,4,UPPER],[56,22],[64,15,UPPER],[64,14.5]].map(point)},
  {id:'metro-night',name:'南北分守',sites:[
    {call:'A',name:'北台信号室',x:83,y:0,z:6},
    {call:'B',name:'南端避难所',alarmGrenadeDelay:2.45,x:64,y:UPPER,z:41},
  ],posts:[[82,9],[65,44],[80,6],[61,38.5],[85,13.5]],
    approaches:[[66,10],[55,38,UPPER],[76,15],[60,31,UPPER],[76,2]].map(point),
    watch:[[73,9],[56,38,UPPER],[72,6],[62,32,UPPER],[75,14]].map(point)},
];
export const MEDKIT_POINTS=[
  [15,13],[22,31],[36,48],[47,10],[58,26],[70,48],[92,12],[101,35],
  [51,16,UPPER],[55,35,UPPER],[76,24,UPPER],[86,37,UPPER],[100,14,UPPER],
].map(point);
export const AMMO_POINTS=[
  [17,18],[41,30],[51,42],[91,23],[65,13,UPPER],[85,34,UPPER],
].map(point);

export const ROUTES=[
  ['tail','车尾梯',50,13,4],['escape','应急梯',55,48,39],
  ['north','北扶梯',62,13,4],['south','南扶梯',71,35,44],
  ['breach','坍塌坡',82,35,46],['signal','信号梯',89,13,4],['depot','后勤梯',96,36,45],
].map(([id,name,x,bottom,top],i)=>({id,name,tag:'0'+(i+1),x1:x-2,x2:x+2,
  z1:Math.min(top,bottom),z2:Math.max(top,bottom),top,bottom}));
export const CUTOUTS=[{x1:53,z1:18,x2:65,z2:28},{x1:83,z1:20,x2:94,z2:30}];
export const holes=[...ROUTES,...CUTOUTS];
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
for(const {x1,x2,z1,z2,bottom} of holes){
  for(const x of [x1,x2])RAILS.push(block(x,(z1+z2)/2,.1,z2-z1,1.12,UPPER,'rail'));
  for(const z of bottom===undefined?[z1,z2]:[bottom])
    RAILS.push(block((x1+x2)/2,z,x2-x1,.1,1.12,UPPER,'rail'));
}
// A shaft can overlap a skylight in X. Slice at each edge then subtract
// *all* openings in that strip so the render and projectile slabs coincide.
export const SLABS=[];
const edges=[...new Set([STATION_X,BOUNDS.x2,...holes.flatMap(r=>[r.x1,r.x2])])].sort((a,b)=>a-b);
for(let i=1;i<edges.length;i++){
  const x1=edges[i-1],x2=edges[i];
  let z1=0;
  for(const h of holes.filter(r=>r.x1<x2&&r.x2>x1).sort((a,b)=>a.z1-b.z1)){
    if(h.z1>z1)SLABS.push({x1,x2,z1,z2:h.z1});
    z1=Math.max(z1,h.z2);
  }
  if(z1<BOUNDS.z2)SLABS.push({x1,x2,z1,z2:BOUNDS.z2});
}
export const SLAB_SOLIDS=SLABS.map(({x1,z1,x2,z2})=>
  block((x1+x2)/2,(z1+z2)/2,x2-x1,z2-z1,.24,UPPER-.24,'slab'));
export const upperAt=(x,z)=>x>=STATION_X&&inside(BOUNDS,x,z)&&!holes.some(h=>inside(h,x,z));
export function surfaces(x,z){
  if(!inside(BOUNDS,x,z))return [];
  if(x<STATION_X)return [0];
  const stair=stairsAt(x,z);
  if(stair)return [rampY(stair,z)];
  return CUTOUTS.some(h=>inside(h,x,z))?[0]:[0,UPPER];
}

// [west,north,east,south,optional height]. Low cover leaves standing
// sightlines. Full-height pieces can also stop a grenade.
const boxes=(kind,y,h,rows)=>rows.map(([x1,z1,x2,z2,height=h])=>
  block((x1+x2)/2,(z1+z2)/2,x2-x1,z2-z1,height,y,kind));
export const HALL={
  outer:boxes('wall',UPPER,5.4,[
    [43.65,0,44,52],[120,0,120.35,52],[44,-.35,120,0],[44,52,120,52.35],
  ]),
  hard:boxes('hard',UPPER,5.4,[
    [46,8,48,13],[54,3,56,7],[55,12,59,14],[64.5,6,68,8,2.1],[70,3,76,5],
    [68,9,69.5,14],[72,14,79,15.5],[77.5,7,79,11],[83,4,86,8,2.6],[93,8,98,10,2.4],
    [102,3,105,13],[106,14,109,16,2.6],[47,21,50,27],[66.5,21,69,25],
    [75,26,81,28.5,2.55],[97,20,99,26],[101,29,106,31],[45,33,50,36,2.6],
    [59,36,63,37.5],[59,40,60,45],[62,45,68,46.5],[66.5,38,68,42,2.8],
    [74,33,78,36],[75,40,78,43],[83,48,88,50],[100,38,103,45],[104,33,109,35,2.3],
    [110,7,111,13],[110,40,111,47],[114,25,120,27],
  ]),
  minor:boxes('minor',UPPER,1.16,[
    [53,31,59,33],[73,18,77,20],[86,15,91,17],[108,21,110,24],
    [48,42,52,45],[87,40,91,43],[92,31.5,96,33],
  ]),
};
export const PLATFORM={
  outer:boxes('wall',0,3.96,[
    [0,0,44,11],[0,34,11,45],[15,34,26,45],[30,34,44,45],
    [44,-.35,120,0],[44,52,120,52.35],[120,0,120.35,52],[-.35,0,0,52,6.3],
  ]),
  hard:boxes('hard',0,3.96,[
    ...[5,13,21,29,37].map(x=>[x-.8,21.7,x+.8,23.3]),
    [9,11,12,14,2.3],[18,19.5,20,21.5,2.2],[30,11,33,14,2.4],[35,25,38,27,2.1],
    [17,30,20,34,2.1],[21,45,24,47.5,2.3],[33,49,37,52,2.5],
    [44,2,47,8],[54,5,58,7],[54,11,57,14],[67,3,69,8],[69,11,74,13,2.35],
    [75,3,79,5],[77,5,78,10],[80,11,85,12.5],[85,4,86,8],[94,7,98,11],
    [102,1,104,9],[105,11,109,14,2.4],[41.5,14,43.5,16,2.6],[53,23,57,25,2.1],
    [83,23,86,25,2.3],[102,16,104,23],[60,26,64,28.5,2.4],[89,27,92,30,2.3],
    [106,25,109,32],[48,36,50,40],[58,33,62,36],[64,38,67,42],[75,35,78,39],
    [86,41,89,45],[91,33,93,37],[100,37,104,42],[104,46,107,51],
    [45,43.5,52,45,2.5],[58,43.5,62,45],[74,43.5,79,45],[86,47,93,48.5,2.5],
    [110,4,111,10],[110,41,111,48],[114,25,120,27],
  ]),
  minor:boxes('minor',0,1.16,[
    [12,18,14,20],[24,25,27,27],[33,18,35,20],[7,45,9,47],[39,31,41,33],
    [41,23,44,25],[69,23,73,25],[94,22.5,97,25],[46,30,49,33],[74,29,78,32],
    [99,31,104,34],[36,43.5,41,45],[65,46,69,47.5],
  ]),
};

export const CARS=[46,63,80];
export const TRAIN=[
  block(46.25,18.5,.5,5,2.85,0,'car-end'),block(96.75,18.5,.5,5,2.85,0,'car-end'),
  block(71.5,18.5,51,5,.4,2.85,'car-roof'),
];
for(const [i,x] of CARS.entries()){
  for(const z of [16.25,20.75]){
    const panel=(a,b,base,h)=>TRAIN.push(block(x+(a+b)/2,z,b-a,.5,h,base,'car-panel'));
    panel(0,2,0,2.85);
    for(const door of [2,11])panel(door,door+3,2.36,.49);
    for(const [start,end,pane] of [[5,11,10.6],[14,17,16.4]]){
      if(i===1&&start===5){panel(5,11,0,2.85);continue;}
      panel(start,end,0,1.125);panel(start,end,2.05,.8);
      panel(start,start+.4,1.125,.925);panel(pane,end,1.125,.925);
    }
    if(i!==1)TRAIN.push(block(x+7.5,z<18?16.7:20.3,3,.4,.95,0,'car-seat'));
  }
}
TRAIN.push(...boxes('car-seat',0,1.32,[
  [53,16.5,54.5,18.5],[64,16.5,64.8,18.6],[78.5,18.4,79.3,20.5],[87,18.5,88.5,20.5],
]));

// Only service doors can be braced. All stairs and carriage entrances stay open.
export const DOORWAYS=[
  [55.5,9,.32,4],[76,41.25,.32,4.5],[87.5,46,.32,2],
  [55.5,9.5,.32,5,UPPER],[70.75,14,2.5,.32,UPPER],
  [59.5,38.75,.32,2.5,UPPER],[76.5,38,.32,4,UPPER],
].map(([x,z,w,d,y=0],id)=>({...block(x,z,w,d,2.53,y,'brace'),id}));
export const DOOR_LINTELS=DOORWAYS.map(({x,z,w,d,y})=>block(x,z,w,d,.34,y+2.53,'lintel'));
export const SOLIDS=[
  ...HALL.outer,...HALL.hard,...HALL.minor,...PLATFORM.outer,...PLATFORM.hard,...PLATFORM.minor,
  ...TRAIN,...DOOR_LINTELS,...RAILS,
  block(60,26,120,52,.2,-.2,'floor'),block(82,26,76,52,.2,9.6,'roof'),
  block(22,22.5,44,23,.2,6.25,'roof'),block(22,43,44,18,.2,3.96,'roof'),
];
