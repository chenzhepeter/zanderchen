// One metre samples. The rendered snow, footsteps, routes and ballistic
// traces all use the same two triangles in each square.
const width=184,depth=116,stride=width+1;
export const lakeRadius=(x,z)=>Math.hypot((x-92)/10,(z-58)/12);

// Windward shoulders of the two passes, a rim above the glacier, and
// staggered dunes along the exposed approaches. Last column is yaw.
const drifts=[
  // x, z, elevation, long and short radii, radians
  [35,13,4,31,21,-.4],[148,22,4,31,21,.4],
  [66,37,6.1,34,28,-.76],[112,32,6.15,33,28,.54],
  [71,63,4.05,27,19,1.34],[113,53,4.05,27,19,1.34],
  [91,81,4.8,31,23,.28],[52,92,3.8,26,19,-.45],
  [134,93,4.1,30,20,.54],[26,106,3.5,23,18,-.8],
  [157,81,3.55,24,19,.96],[29,43,3.55,24,19,.84],
  [74,112,3.5,24,18,.83],[123,113,3.5,24,18,-.83],
].map(([x,z,h,w,d,a])=>({x,z,h,w,d,c:Math.cos(a),s:Math.sin(a)}));

function shape(x,z){
  let h=1.05+.28*Math.sin(.21*x+.05*z)+.33*Math.cos(.19*z-.13*x)
    +.12*Math.sin(.46*x+.27*z);
  for(const bank of drifts){
    const u=x-bank.x,v=z-bank.z;
    const r2=((u*bank.c+v*bank.s)/bank.w)**2+((v*bank.c-u*bank.s)/bank.d)**2;
    if(r2>=1)continue;
    const shoulder=bank.h*(1-r2)**2;
    // A soft maximum blends neighbouring ridges without adding their slopes.
    h=Math.max(h,shoulder)+Math.max(0,1-Math.abs(h-shoulder))**2*.25;
  }
  return shelves(h,x,z);
}

// Protect the entire footprint, including the furthest vertex of the 1 m
// triangle containing a point on its edge, and grade out into the drifts.
function shelves(h,x,z){
  function shelf(y,dist){
    const rise=Math.max(0,dist-Math.SQRT2)*.332;
    h=Math.max(y-rise,Math.min(h,y+rise));
  }
  shelf(0,Math.hypot(x-96,z-101)-8);
  shelf(1.6,Math.min(Math.hypot(x-43,z-66),Math.hypot(x-141,z-50))-18);
  // The frozen lake also supports the station and both exterior stairs.
  const dx=Math.abs(x-92),dz=Math.abs(z-58);
  const station=Math.hypot(Math.max(0,dx-11),Math.max(0,dz-10));
  shelf(.48,Math.min(station,Math.hypot(dx,Math.max(0,dz-2))-10));
  shelf(6.4,Math.min(Math.hypot(x-88,z-16)-8,Math.hypot(x-88,z-7)-5));
  return Math.min(h,Math.max(0,Math.min(x-13,171-x))*.332);
}

function snowfield(){
  const raw=new Float64Array(stride*(depth+1)),heights=new Float64Array(raw.length);
  for(let z=0;z<=depth;z++)for(let x=0;x<=width;x++)raw[z*stride+x]=shape(x,z);
  // Smooth once, then restore the flats. Both outermost columns are at sea level.
  const row=j=>(raw[j-1]+raw[j+1])*.25+raw[j]*.5;
  for(let z=0;z<=depth;z++)for(let x=1;x<width;x++){
    const i=z*stride+x;
    const up=z?i-stride:i,down=z<depth?i+stride:i;
    heights[i]=shelves((row(up)+row(down))*.25+row(i)*.5,x,z);
  }
  return heights;
}
const heights=snowfield();

export function groundHeight(x,z){
  x=Math.max(0,Math.min(width,x));z=Math.max(0,Math.min(depth,z));
  const i=Math.min(width-1,Math.floor(x)),j=Math.min(depth-1,Math.floor(z));
  const k=i+j*stride,u=x-i,v=z-j,b=heights[k+1],c=heights[k+stride];
  if(u+v<=1){
    const a=heights[k];
    return a+u*(b-a)+v*(c-a);
  }
  const a=heights[k+stride+1];
  return a+(1-v)*(b-a)+(1-u)*(c-a);
}

export function terrainNormal(x,z){
  const i=Math.max(0,Math.min(width-1,Math.floor(x)));
  const j=Math.max(0,Math.min(depth-1,Math.floor(z)));
  const k=i+j*stride,b=heights[k+1],c=heights[k+stride];
  const first=x-i+z-j<=1,a=heights[first?k:k+stride+1];
  const nx=first?a-b:c-a,nz=first?a-c:b-a;
  const r=1/Math.hypot(nx,1,nz);
  return [nx*r,r,nz*r];
}

const nextEdge=(x,d)=>d>0?(Math.floor(x)+1-x)/d:d<0?(Math.ceil(x)-1-x)/d:Infinity;

// Every triangle edge lies on an integer x, z or x+z line. Between two
// successive crossings the vertical gap is linear, so solve it exactly,
// even for a grazing shot that enters and leaves in the same grid cell.
export function rayTerrain(origin,direction,limit){
  const [x,y,z]=origin,[dx,dy,dz]=direction;
  if(y>6.4&&(dy>=0||y+dy*limit>6.4))return limit;
  let start=0,end=limit;
  if(dx){
    const a=-x/dx,b=(width-x)/dx;
    start=Math.max(start,Math.min(a,b));end=Math.min(end,Math.max(a,b));
  }else if(x<0||x>width)return limit;
  if(dz){
    const a=-z/dz,b=(depth-z)/dz;
    start=Math.max(start,Math.min(a,b));end=Math.min(end,Math.max(a,b));
  }else if(z<0||z>depth)return limit;
  if(start>=end)return limit;
  const u=x+dx*start,v=z+dz*start;
  let gap=y+dy*start-groundHeight(u,v);
  if(gap<0)return start;
  if(!dx&&!dz)return dy<0?Math.min(limit,gap/-dy):limit;
  const sx=Math.abs(1/dx),sz=Math.abs(1/dz),sd=Math.abs(1/(dx+dz));
  let tx=start+nextEdge(u,dx),tz=start+nextEdge(v,dz),td=start+nextEdge(u+v,dx+dz);
  while(start<end){
    const t=Math.min(tx,tz,td,end);
    const next=y+dy*t-groundHeight(x+dx*t,z+dz*t);
    if(next<=0&&next<gap)return start+gap*(t-start)/(gap-next);
    if(t===tx)tx+=sx;
    if(t===tz)tz+=sz;
    if(t===td)td+=sd;
    gap=next;start=t;
  }
  return limit;
}
