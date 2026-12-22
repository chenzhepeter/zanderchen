// E · The ice lab. The two exterior flights climb in opposite directions.
// Both land over a ground-floor entrance, keeping all four approaches open.
import { block } from './tower.js';
import { oriented } from './castle-shell.js';

const ground=.48,upper=4.68,roof=8.23,deck=.28;
const blocks=[],ROUTES=[],SLABS=[],RAILS=[];
function add(b){
  b.custom=true;
  blocks.push(b);
  return b;
}
function floor(x1,z1,x2,z2){
  SLABS.push({x1,z1,x2,z2});
  add(block((x1+x2)/2,(z1+z2)/2,x2-x1,z2-z1,deck,upper-deck,'slab'));
}
function railing(x,z,w,d){
  RAILS.push(add(block(x,z,w,d,1.08,upper,'rail')));
}
floor(84,51,100,65);
add(block(92,58,16.56,14.56,.3,roof,'station-roof'));

for(const side of [-1,1]){
  const x=92+side*9.4,z=58+side*3.5,dz=-side,width=2.8,length=9;
  const at=(t,offset=0)=>[x-dz*offset,z+dz*(t-.5)*length];
  const steps=[],count=21;
  for(let i=0;i<count;i++){
    const [u,v]=at((i+.5)/count);
    const h=(i+1)*(upper-ground)/count;
    steps.push(add(block(u,v,width,length/count,h,ground,'step')));
    // Closed stringers prevent slipping into the flight from either side.
    for(const s of [-1,1])add(block(u+s*1.34,v,.12,length/count,h+1,ground,'stringer'));
  }
  ROUTES.push({name:side<0?'西侧登站梯':'东侧登站梯',x,z,dx:0,dz,width,length,at,steps,
    x1:x-width/2,x2:x+width/2,z1:z-length/2,z2:z+length/2});
  const landing=58+dz*3.7;
  floor(x-1.4,landing-2.7,x+1.4,landing+2.7);
  railing(x+side*1.34,landing,.12,5.4);
  railing(x-side*.06,landing+dz*2.64,2.68,.12);
}

// Each run is split at the opening. The window sills and headers are real
// cover; the drawing code never paints glass over a firing aperture.
function facade(x,z,yaw,span,level,openings){
  const cap=level===ground?upper-deck:roof;
  function section(a,b,base,top,kind){
    const u=(a+b)/2;
    add(oriented(x+Math.cos(yaw)*u,z-Math.sin(yaw)*u,b-a,.36,top-base,base,kind,yaw));
  }
  let start=-span/2;
  for(const [a,b,sill] of openings){
    section(start,a,level,cap,'station-panel');
    if(sill)section(a,b,level,level+sill,'station-sill');
    section(a,b,level+(sill?2.36:2.88),cap,sill?'station-shade':'station-entry');
    start=b;
  }
  section(start,span/2,level,cap,'station-panel');
}
for(const s of [-1,1]){
  const front=[92,58+s*6.82,s>0?0:Math.PI,16];
  const flank=[92+s*7.82,58,s*Math.PI/2,13.28];
  facade(...front,ground,[[-2,2,0]]);
  facade(...front,upper,[[-2.65,2.65,1.08]]);
  facade(...flank,ground,[[1.8,5.5,0]]);
  facade(...flank,upper,[[-5.35,-1.2,1.08],[1.8,5.5,0]]);

  // An instrument island screens the upper spawn from the observation
  // slots. Its diagonal aisles lead straight out to the two landings.
  add(oriented(92+2.9*s,58,3.54,.82,2.32,upper,'station-rack',s*Math.PI/2));
  add(oriented(92,58+3.45*s,2.96,.79,2.32,upper,'station-rack',s>0?0:Math.PI));
  for(const end of [-1,1]){
    add(oriented(92+s*4.85,58+end*2.85,2.35,.96,1.15,ground,'station-case',
      s*Math.PI/2+end*s*.21));
  }
}

const inside=(b,x,z)=>x>=b.x1&&x<=b.x2&&z>=b.z1&&z<=b.z2;
const stairsAt=(x,z)=>ROUTES.find(r=>inside(r,x,z))??null;
const upperAt=(x,z)=>SLABS.some(b=>inside(b,x,z));
function surfaces(x,z){
  const r=stairsAt(x,z);
  if(!r)return upperAt(x,z)?[upper]:[];
  // Reach the deck before the body's leading edge touches the solid slab.
  const run=r.length/2+r.dz*(z-r.z);
  return [run>=r.length-.41?upper:ground+run*(upper-ground)/(r.length-.41)];
}
function isSheltered(x,z,y=ground){
  return y<roof&&Math.abs(x-92)<8&&Math.abs(z-58)<7||y<upper-deck&&upperAt(x,z);
}

export const station={blocks,ROUTES,SLABS,RAILS,upperAt,stairsAt,surfaces,isSheltered,
  spawn:{x:92,y:upper,z:58,name:'中央站 · 2F'}};
