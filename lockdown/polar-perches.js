// Snow-filled gullies climb the back of each outcrop. The exposed end faces
// the lake, with room for two shooters and a way around the windward lip.
import { block } from './tower.js';
import { groundHeight } from './polar-terrain.js';

export const perches=[],perchBlocks=[];
export const ridges=[];
for(const north of [true,false])for(const dir of [1,-1]){
  const x=92-dir*(north?32:20),z=north?25:79,y=north?7.15:5.7;
  const steps=north?31:24,run=.46,half=2.3,back=half+steps*run;
  const startX=x-dir*(back+1.25);
  perches.push({x,y,z,start:{x:startX,z,y:groundHeight(startX,z)},
    direction:{x:dir,z:0},yaw:dir*Math.PI/2});
  const tread=[],cover=[];
  // Bury the first tread a little so the approach blends into both sides
  // of the sloping snow. Each rise stays below the navigation limit (.21 m).
  const foot=groundHeight(x-dir*back,z)-.13;
  for(let i=0;i<steps;i++){
    const t=i/steps,u=(i+.5)*run-back;
    const depth=3.45+1.5*t+.44*Math.sin(13*t);
    tread.push(block(x+dir*u,z+.29*Math.sin(9*t),run,depth,foot+(y-foot)*t,0,'perch'));
  }
  tread.push(block(x,z,2*half,5.6,y,0,'perch'));
  cover.push(block(x+dir*1.68,z+(north?-.52:.52),.94,1.96,1.15,y,'perchCover'),
    block(x-dir*.92,z+(north?2.16:-2.16),1.4,1.02,1.38,y,'perchCover'));
  ridges.push({x,z,dir,back,tread,cover});
  for(const b of [...tread,...cover]){
    b.custom=true;
    perchBlocks.push(b);
  }
}

// Support the leading foot before the capsule collides with the next riser.
// Only the highest overlapping shelf is exposed, not the buried stair below.
export function perchSurfaces(x,z){
  const pad=.37;
  for(const ridge of ridges){
    if(Math.abs(x-ridge.x)>ridge.back+pad||Math.abs(z-ridge.z)>3.6)continue;
    for(let i=ridge.tread.length-1;i>=0;i--){
      const b=ridge.tread[i];
      if(Math.abs(x-b.x)<b.w*.5+pad&&Math.abs(z-b.z)<b.d*.5+pad){
        return b.h>groundHeight(x,z)?[b.h]:[];
      }
    }
  }
  return [];
}
