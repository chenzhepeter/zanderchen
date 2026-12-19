// Mistpine Keep. West to east: forest, three arches, crescent rose walk,
// a double-height salon and the eastern water garden. All units in metres.
import { UPPER, block } from './tower.js';
import { EXTERIOR, PERIMETER, GATES, inKeep, inside, oriented, segment } from './castle-shell.js';
import { PARK_SOLIDS } from './castle-park.js';
import { BALCONY, RAILS, ROUTES, stairsAt } from './castle-flights.js';
export { UPPER, block, ROUND_TIME, DEFUSE_TIME } from './tower.js';
export * from './castle-shell.js';
export * from './castle-park.js';
export * from './castle-flights.js';
export { collisionGrid } from './castle-grid.js';

export function areaAt({x,z},level){
  const stair=stairsAt(x,z);
  if(stair)return stair.name;
  if(level&&inside(BALCONY,x,z))return '花庭阳台';
  if(!inKeep(x,z)){
    if(x<15)return '杉林';
    if(x<51.6)return z<23?'蔷薇花架':'月牙花庭';
    return x>78?'后庭':'林荫道';
  }
  if(z<18)return x<53?'北塔':level?'藏书阁':'北厅';
  if(z>42)return level?'宴会厅':'南厅';
  return level?'环廊':'仪典大厅';
}
const point=([x,z,y=0])=>({x,y,z});
const spawn=(name,x,z,y=0)=>({name,x,y,z});
export const ATTACK_SPAWNS=[
  spawn('北杉林',5,13),spawn('猎径北坡',10,24),
  spawn('南林道',5,46.7),spawn('猎径南坡',10,35),
];
export const GUARD_SPAWNS=[
  spawn('花庭前厅',56,28),spawn('水榭后廊',73,51),
  spawn('北塔画廊',53.2,10.64,UPPER),spawn('东翼观景廊',77.84,26.32,UPPER),
];
export const APPROACHES=[[22,16],[21,30],[18.6,28],[19,45],[32,24]].map(point);
export const VARIANTS=[
  {id:'castle',name:'月牙花庭',sites:[
    {call:'A',name:'蔷薇花架',alarmGrenadeDelay:.9,x:42,y:0,z:20},
    {call:'B',name:'藏书阁',x:69,y:UPPER,z:11.4},
  ],guardSpawns:[GUARD_SPAWNS[0],spawn('北墙林径',45.6,3.8),...GUARD_SPAWNS.slice(2)],
    posts:[[48.7,19.6],[72,9],[43.1,14],[69.4,14.3],[49.8,23]],
    watch:[[41,20],[66,11,UPPER],[42,20],[69,11,UPPER],[42,20]].map(point)},
  {id:'castle-east',name:'后庭水榭',sites:[
    {call:'A',name:'后庭镜池',alarmGrenadeDelay:2.9,x:84,y:0,z:41.5},
    {call:'B',name:'宴会厅',alarmGrenadeDelay:.9,x:60,y:UPPER,z:46},
  ],posts:[[82,40],[63,46],[85,45.5],[58,48],[81,43]],
    approaches:[[25,14],[19,29],[19,27],[23,44],[36,50]].map(point),
    watch:[[86,42],[58,46,UPPER],[82,41],[59,44,UPPER],[79,39]].map(point)},
];

// Recessed doors can be braced on either level. The ends of each partition
// stop short of the curved gallery so there is always a second way through.
export const PARTITIONS=[],DOORWAYS=[],FURNITURE=[];
for(const y of [0,UPPER]){
  const h=y?4.8:3.96;
  function wall(a,b,door=false){
    PARTITIONS.push(segment(a,b,.5,door?h-2.95:h,y+(door?2.95:0),door?'lintel':'wall'));
    if(door)DOORWAYS.push({...block((a[0]+b[0])/2,(a[1]+b[1])/2,
      Math.abs(a[0]-b[0])||.5,Math.abs(a[1]-b[1])||.5,2.95,y,'brace'),id:DOORWAYS.length});
  }
  wall([55.8,7],[57,9.9]);wall([57,9.9],[57,13.2],true);wall([57,13.2],[56.1,15.7]);
  wall([60,15.2],[62,16.5]);wall([62,16.5],[65.7,16.5],true);wall([65.7,16.5],[69,16.5]);
  wall([74.6,15.7],[77.6,13.7]);wall([77.6,13.7],[81,14.4]);
  wall([51.8,42.6],[53.4,45.5]);wall([53.4,45.5],[53.4,49],true);wall([53.4,49],[51.4,54.6]);
  wall([56.2,44.3],[58.5,43.3]);wall([58.5,43.3],[61.8,43.3],true);wall([61.8,43.3],[65,43.3]);
  wall([68.4,44.8],[70.5,47.4]);wall([70.5,47.4],[70.5,52]);
  wall([78.4,28.4],[80,30.7]);wall([80,30.7],[82.4,31.4]);
  for(const [x,z] of [[55.2,24.1],[55.2,35.9],[76.1,24],[76.1,36]]){
    FURNITURE.push(oriented(x,z,1.04,1.04,h,y,'pillar'));
  }
}
function furnish(kind,y,h,rows){
  for(const [x,z,w,d,angle=0] of rows)FURNITURE.push(oriented(x,z,w,d,h,y,kind,angle*Math.PI/180));
}
furnish('cabinet',0,2.3,[
  [60.5,11.7,4.4,1.1,63],[71.4,12.8,3.8,1.15,15],[72.8,29.3,4.4,1.3,80],
  [63.7,49,4.8,1.1,-35],[45,46.1,3.8,1.12,28],[55,19.6,2.6,1.2,-22],
]);
furnish('table',0,1.1,[
  [65.3,10.4,4,1.6,-12],[61.8,23.5,3.9,1.6,24],[60,37.9,3.6,1.5,-31],
  [58.3,48.2,4,1.8,-18],[76.3,33.8,2.9,1.3,24],
]);
furnish('chest',0,1.25,[
  [54,32.5,2.6,1.3,62],[49,51,2.9,1.2,-10],[68,40,3,1.25,19],[77,10,2.4,1.2,-27],
  [65,14.6,2.3,1.08,-13],[80,25.4,2,1.25,71],[47.25,6.7,1.8,.98],
]);
furnish('bookcase',UPPER,2.65,[
  [61,11.5,4.8,1.15,68],[65.2,9.2,4.2,1.16,-4],[73.4,12.3,4.6,1.12,70],
  [65.7,14,3.6,1.15,24],[78.4,17.4,3.1,1.15,42],[48,49.1,5.1,1.18,28],
  [66,47.1,4.3,1.18,75],[78.6,23.1,3.4,1.2,-44],
]);
furnish('table',UPPER,1.1,[
  [69.8,7.3,4.2,1.5,-7],[56.7,22,2.6,1.1,49],[59.8,49.5,6,1.7,4],
  [47,45,3.8,1.4,-26],[79,27.8,3,1.4,34],
]);
furnish('chest',UPPER,1.25,[
  [54,14.6,2.2,1.1,-12],[60.4,18.4,2.3,1.1,15],[68.4,42.6,2.3,1.14,-14],
  [74,39,1.95,1.06,-77],[56.7,38,2.4,1.13,-52],[49.5,32.8,1.75,.94,25],
]);

export const MEDKIT_POINTS=[
  [12,7],[19,30],[20.8,52],[31,21],[41,42],[57,36],[71,15],[81,34],[91,50],
  [49.5,29.5,UPPER],[59,16,UPPER],[76.5,32,UPPER],[77,26,UPPER],[67.9,48,UPPER],
].map(point);
export const AMMO_POINTS=[
  [12,28],[28,41],[40,10],[66,40],[90,27],[59,21,UPPER],[76,37,UPPER],
].map(point);
const columns=[28.7,33.2].map(z=>oriented(47.6,z,.6,.6,3.96,0,'pillar'));
const structure=[...PERIMETER,...GATES,...EXTERIOR,...PARTITIONS,...FURNITURE,...columns,...PARK_SOLIDS,
  block(48,30,96,60,.2,-.2,'floor')];
export const SOLIDS=[...structure,...RAILS];
// Wrought iron stops movement along the whole edge. Only the solid top bar
// stops bullets, so the gallery can cover a teammate on the landing below.
export const RAY_SOLIDS=[...structure,...RAILS.map(b=>({...b,y:b.y+b.h-.09,h:.09}))];

export function gateYaw(p){
  const exitZ=p.z<17?13:p.z>43?45.5:29;
  return Math.atan2(15-p.x,p.z-exitZ);
}
const flights=Object.fromEntries(ROUTES.map(r=>[r.id,r.points[Math.floor(r.points.length/2)]]));
export function castleApproach(game,actor,site){
  let plan=actor.court;
  if(!plan||plan.life!==actor.life){
    const wing=game.variant.id==='castle'?'north':'rear';
    const slot=actor.openingSlot;
    const stair=actor.life?[wing,'grand','garden'][(actor.life+slot)%3]:slot===1?'grand':'garden';
    plan=actor.court={life:actor.life,site:site.call,until:game.time+22,
      via:actor.via,flight:site.call==='B'?flights[stair]:null};
    actor.via=null;
  }
  if(plan.site!==site.call||game.remaining<24||site.hold>0||game.time>plan.until){
    plan.via=plan.flight=null;
  }
  if(plan.via&&Math.hypot(actor.x-plan.via.x,actor.z-plan.via.z)<1.5)plan.via=null;
  if(actor.y>=UPPER*.45||(plan.flight&&Math.hypot(actor.x-plan.flight.x,actor.z-plan.flight.z)<1.5))plan.flight=null;
  return plan.via??plan.flight;
}
