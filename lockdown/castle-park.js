// West court, rose walk and eastern water garden, in map metres.
// Shared by the map, navigation, shots, footfalls and the scene builder.
import { oriented, segment, inKeep } from './castle-shell.js';

export const TREES=[
  [5.4,5.4],[9.9,7.4],[4.6,19.5],[11.5,20],[5.4,27.7],[3.6,33.5],[8.8,40.5],[5.9,54.1],
  [19,6.3],[24,6.5],[29.4,4.8],[20,21.7],[21.3,24.8],[21.8,37.2],[19.5,52],
  [31.9,45.9],[34.5,54.1],[28.2,17.1],[30,31.1],[46,36.1],[36.8,13.5],[35.1,13.5],
  [87.7,9.7],[90.8,14.8],[92.1,30.8],[80.7,55.7],[88.8,53.9],
  [2,56],[2,3],[2,25],[21,58],[38,2],[52,2],[71,2],[65,58],[94,21],[93,49],[94,5]
].map(([x,z],i)=>{const d=.64+i%4*.08;return oriented(x,z,d,d,6,0,'tree');});

// Quadratic arcs supply both the thickness of the foliage and the actual
// cover. The short tangent segments are also used to place the stone caps.
function curve([x,z,a,b,u,v],n){
  return Array.from({length:n+1},(_,i)=>{
    const t=i/n,s=1-t;
    return [s*s*x+2*s*t*a+t*t*u,s*s*z+2*s*t*b+t*t*v];
  });
}
function borders(kind,arcs){
  return arcs.flatMap(([d,h,...arc],group)=>{
    const [x,z,,,u,v]=arc;
    const points=curve(arc,Math.max(3,Math.ceil(Math.hypot(u-x,v-z)/1.5)));
    return points.slice(1).map((p,i)=>{
      const block=segment(points[i],p,d,h,0,kind);
      block.group=group;
      return block;
    });
  });
}
export const HEDGES=borders('hedge',[
  [1.5,1.95,19.3,11.4,23.4,14.2,26,10.1],
  [1.3,1.89,17.3,32.2,20.8,32.8,22,31.2],
  [1.7,1.18,32.1,17.3,28.8,17.6,28.1,21.5],
  [1.4,1.28,32.9,12.9,36.7,10,39.7,13.5],
  [1.3,1.17,19.8,35,23.9,31.4,26.6,35.9],
  [1.5,1.91,22,46,22.2,49.1,25.1,51.8],
  [1.4,1.22,29.6,41,33.2,42.6,34.9,39.6],
  [1.3,1.21,42.8,39.5,41,40.6,38.6,39.6],
  [1.2,1.32,82.1,35.7,86.2,38,86.9,32.8],
  [1.6,1.31,87.3,46.4,87.2,50.3,82.8,51.4],
  [1.3,1.94,92,37,92.6,41.6,90,42.5],
  [1.4,1.86,9.8,16.6,7.2,18,6.6,21],
  [1.2,1.88,6.3,39.7,7.1,42.1,10.6,42.2],
  [1.3,1.18,49,2.8,51,4,54,3.3],
  [1.4,1.93,66,57.5,69.1,55.4,71.3,56.7],
  [1.4,1.93,83.4,16.6,86,15.5,87.4,12.7],
  [1.15,1.21,36.6,19.1,38.3,18.1,40.4,17.8],
  [1.05,1.19,42.9,21.8,44,22.2,45.5,21.2]
]);
export const BEDS=borders('bed',[
  [1.15,.85,32.7,31.9,32.3,34.8,35.5,35.65],
  [1.1,.87,41.6,28.6,44.3,29.7,44.6,32.4],
  [1.25,.87,26.5,26.3,27.1,28.7,29.7,28.3],
  [1.15,.72,18.4,17.5,21.6,16,23.8,18.8],
  [1.1,.77,20.5,42.8,24,43,25.1,41.5],
  [1.2,.85,80.6,35.4,81.1,37.4,83.7,38.2],
  [1.1,.83,80.7,46.4,82,48.4,84.1,48.5],
  [1.3,.76,34.4,6,36.1,7.7,39.5,6.1],
  [1.1,.79,30.6,55.7,28.8,53.6,26.2,54.4],
  [1.1,.73,92.7,26.4,91.6,23.7,89.6,22.6],
  [1.2,.84,10.7,28.2,9.3,30,10.7,31.1],
  [.84,1.16,46.35,21.7,47.75,21.4,48.4,20.45]
]);

export const WATER_INSET=.065;
function basin(x,z,w,d,h,degrees){
  return oriented(x,z,w,d,h,0,'fountain',-degrees*Math.PI/180);
}
export const FOUNTAINS=[basin(38.4,33.1,8,4.8,1.06,-12),basin(86.4,27.8,7.8,4.4,.99,71)];
export const PONDS=[basin(87.35,42,7,3,.77,-71),basin(31.6,48.9,6.4,3.2,.73,-14)];
// Contour the ellipse with parallel slices. Leaving the outer corners clear
// makes it possible to hug the coping and shoot around the ends of a pool.
function rim({x,z,w,d,h,c,s,yaw}){
  const step=w/9;
  return Array.from({length:9},(_,i)=>{
    const u=step*(i-4);
    return oriented(x+c*u,z-s*u,step,d*Math.sqrt(1-(2*u/w)**2),h,0,'fountain',yaw);
  });
}
const bronze=FOUNTAINS.flatMap(({x,z,h})=>
  [[0,.42,1.14],[1.03,1.54,.18],[1.21,.24,1.04],[1.70,.78,.14]]
    .map(([y,w,height])=>oriented(x,z,w,w,height,h-WATER_INSET+y,'bronze')));

// Open ends let the teams contest the walk. A shallow timber canopy over
// the middle two bays shields the device from the balcony and thrown grenades.
export const ARCHES=[
  [[35.2,19.7],[37.4,22.6]],[[37.9,17.5],[39.3,22.2]],[[41.2,16.9],[41.8,22.1]],
  [[44.95,17.6],[44.4,21.9]],[[45.9,18],[47.7,21.1]]
];
export const CANOPY=oriented(41.8,19.72,6.1,3.75,.15,3.47,'canopy',.054);
const columns=ARCHES.flat().map(([x,z])=>oriented(x,z,.53,.53,2.7,0,'pillar'));
export const PARK_SOLIDS=[...TREES,...HEDGES,...BEDS,...FOUNTAINS.flatMap(rim),
  ...PONDS.flatMap(rim),...bronze,...columns,CANOPY];

// A small spatial index keeps the distance test local when generating
// paving and when different actors cross the gravel at the same time.
const lanes=Array.from({length:24*15},()=>[]);
function lane(width,...arcs){
  const r=width/2;
  for(const arc of arcs){
    const pts=curve(arc,8);
    for(let i=1;i<pts.length;i++){
      const [x,z]=pts[i-1],[u,v]=pts[i],dx=u-x,dz=v-z;
      const part={x,z,dx,dz,len2:dx*dx+dz*dz,r};
      for(let a=Math.floor((Math.min(x,u)-r)/4);a<=(Math.max(x,u)+r)/4;a++)
        for(let b=Math.floor((Math.min(z,v)-r)/4);b<=(Math.max(z,v)+r)/4;b++)
          if(a>=0&&a<24&&b>=0&&b<15)lanes[a+24*b].push(part);
    }
  }
}
lane(3.3,[4.6,13,11,9.6,15.3,13.7],[15.3,13.7,20,18,25.8,16.5],[25.8,16.5,29.7,8.9,40,9.6],
  [5.5,46.7,12.2,50.1,16.6,44.8],[16.6,44.8,20.6,39.7,27,40.8],
  [27,40.8,32,44.4,35.9,42.3],[35.9,42.3,39.3,40.9,44.8,46.5]);
lane(3,[10,24,18,30.4,24.1,29.4],[24.1,29.4,29,28.8,33,24],[33,24,36,20.4,41.1,19.9],
  [41.1,19.9,46.1,19.7,51,19],[10,35,14.8,30,21,29.5],[21,29.5,28,31.7,30.1,35.8],
  [30.1,35.8,34.9,41.4,43,36.6],[43,36.6,48,34,52,30.8],
  [34.2,26.6,32,28.8,36,31.1],[36,31.1,40,33.4,44.5,29.3],[44.5,29.3,49,29.5,53,29.4]);
lane(2.5,[26.4,16.5,24.8,29,34.8,24.4],[34.8,24.4,39.5,21.9,41.1,19.9],
  [27.9,38.7,21.9,43.6,26.1,49],[26.1,49,29.6,54.1,39.1,50.4],
  [34.5,42.1,36.2,52.9,41.7,55.2],[41.7,55.2,56,60.5,63.1,52.8],
  [29.4,15.1,34.8,17.7,35.4,21.8],[35.4,21.8,36,24,36.2,24.7]);
lane(3.1,[77.3,18.3,86.2,16.3,90.2,24.2],[90.2,24.2,94.2,32.1,88,38.1],
  [88,38.1,82.1,47.5,79.1,47.6],[77,37.9,78.4,36.7,84.2,41.9],[84.2,41.9,85.5,45,87.4,48.2],
  [85,42.2,88.9,42.6,90.7,51.6],[90.7,51.6,86.7,57.5,74,51.8]);
export function onPath(x,z){
  if(inKeep(x,z)||((x-41.7)/6.2)**2+((z-19.7)/3.25)**2<1||
     ((x-38.4)/6.2)**2+((z-33.1)/4.8)**2<1)return true;
  const bucket=lanes[Math.floor(x/4)+24*Math.floor(z/4)];
  return bucket?.some(p=>{
    const u=x-p.x,v=z-p.z,t=Math.min(1,Math.max(0,(u*p.dx+v*p.dz)/p.len2));
    return (u-t*p.dx)**2+(v-t*p.dz)**2<p.r*p.r;
  })??false;
}
