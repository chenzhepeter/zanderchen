// Plan coordinates in metres, north at -Z. Positive yaw follows Three.js.
// Keep the local dimensions for drawing and exact collisions, and cache the
// projected half extents for rejecting distant rays without rotating them.
import { block, UPPER } from './tower.js';
export const BOUNDS={x1:0,z1:0,x2:96,z2:60};
export const KEEP={x1:39.2,z1:5.2,x2:83.1,z2:55};
export function oriented(x,z,w,d,h,y,kind,yaw=0){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  return {...block(x,z,w,d,h,y,kind),yaw,c,s,
    ex:(Math.abs(c)*w+Math.abs(s)*d)*.5,ez:(Math.abs(s)*w+Math.abs(c)*d)*.5};
}
export function segment([ax,az],[bx,bz],depth,h,y,kind){
  return oriented((ax+bx)/2,(az+bz)/2,Math.hypot(bx-ax,bz-az),depth,h,y,kind,Math.atan2(az-bz,bx-ax));
}
export function inside(poly,x,z){
  let hit=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [u,v]=poly[i],[a,b]=poly[j];
    if((v>z)!==(b>z)&&x<(a-u)*(z-v)/(b-v)+u)hit=!hit;
  }
  return hit;
}

// The west front recedes between a round north tower and a longer salon.
// A list of openings belongs to the edge *starting* at that vertex.
// [offset along edge, clear width, sill, clear height].
const front=[
  [51.6,21,[[9,5.8,0,3.65],[4,2.85,UPPER,3.25],[9,3.15,UPPER,3.25],[14,2.85,UPPER,3.25]]],
  [51.6,39,[[2.6,3.3]]],[44,42],[39.2,45.1,[[2.9,3.4]]],[39.2,51],
  [43.4,53.6],[49.3,55],[59,53.3,[[4,3.2]]],[65,54],[68.8,52],
  [77.2,52],[80.1,47.5],[77.9,41.4,[[3.1,3.9]]],[78.5,34.5,[[2.2,2.8]]],
  [82.4,31.7],[83.1,27],[80.7,23.2],[77.8,20.3],
  [81.1,15.2],[81.7,11],[79.2,7.9],[74.6,5.4],[60.5,5.4],[55.4,7],
  [47.6,5.2],[44.2,5.9],[41.5,8,[[2.75,3.15]]],[41.5,13.5,[[2.15,2.75]]],[45,16.4],
  [47.3,16.9],[50,16.4,[[2.4,3.15]]]
];
// Reverse the perimeter walk so that the local +Z of every wall faces out.
export const OUTLINE=front.map(([x,z])=>[x,z]).reverse();
export const inKeep=(x,z)=>x>=KEEP.x1&&x<=KEEP.x2&&z>=KEEP.z1&&z<=KEEP.z2&&inside(OUTLINE,x,z);
export const EXTERIOR=[],GATES=[],PORTALS=[];
function wall(list,a,b,doors=[],height=9,depth=.74){
  const edge=segment(a,b,depth,height,0,'wall');
  const point=t=>[a[0]+t*edge.c,a[1]-t*edge.s];
  function add(lo,hi,y,h,kind){
    if(hi-lo<.001||h<.001)return;
    list.push(oriented(...point((lo+hi)*.5),hi-lo,depth,h,y,kind,edge.yaw));
  }
  // Split once at each jamb. Multiple levels can have different openings.
  const cuts=[0,edge.w];
  for(const [t,w,y=0,h=3.25] of doors){
    cuts.push(t-w/2,t+w/2);
    PORTALS.push(oriented(...point(t),w,depth,h,y,'portal',edge.yaw));
  }
  cuts.sort((a,b)=>a-b);
  for(let i=1;i<cuts.length;i++){
    const lo=cuts[i-1],hi=cuts[i],mid=(lo+hi)*.5;
    const start=lo<.001?-.16:lo,end=hi>edge.w-.001?edge.w+.16:hi;
    let base=0;
    for(const [t,w,y=0,h=3.25] of doors)if(Math.abs(t-mid)<w/2){
      add(start,end,base,y-base,base?'lintel':'wall');
      base=y+h;
    }
    add(start,end,base,height-base,base?'lintel':'wall');
  }
}
for(let i=0;i<front.length;i++){
  const [x,z,doors]=front[i],next=front[(i+1)%front.length];
  wall(EXTERIOR,[x,z],next,doors);
}
wall(GATES,[15,0],[15,60],[[13,5.2],[29,7.2],[45.5,5.2]],4.4,1);
export const PERIMETER=[
  block(-.25,30,.5,60,2.3,0,'wall'),block(96.25,30,.5,60,2.3,0,'wall'),
  block(48,-.25,97,.5,2.3,0,'wall'),block(48,60.25,97,.5,2.3,0,'wall'),
];
