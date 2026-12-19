// The same cross sections drive treads, sloping walk surfaces, side rails,
// openings in the gallery, and the stair silhouettes on the two floor maps.
import { UPPER, block } from './tower.js';
import { BOUNDS, inKeep, inside, segment } from './castle-shell.js';

export const LANDING=block(67.15,30,3.3,5.8,1.6,0,'landing');
export const STAIR_RAIL={width:.11,top:1.06};
export const STAIR_SOLIDS=[LANDING],ROUTES=[];
const bounds=poly=>{
  const x=poly.map(p=>p[0]),z=poly.map(p=>p[1]);
  return {x1:Math.min(...x),x2:Math.max(...x),z1:Math.min(...z),z2:Math.max(...z)};
};
const side=(p,w)=>[p.x+w*p.nx,p.z+w*p.nz];
const near=(r,x,z,d=0)=>x>=r.x1-d&&x<=r.x2+d&&z>=r.z1-d&&z<=r.z2+d;
function flight(id,name,width,rise,start,n,curve){
  const points=[],edges=[[],[]],rails=[];
  for(let i=0;i<=n;i++){
    const t=i/n,[x,z]=curve(t),[ax,az]=curve(t-.0001),[bx,bz]=curve(t+.0001);
    const len=Math.hypot(bx-ax,bz-az);
    const p={x,y:start+rise*t,z,nx:(az-bz)/len,nz:(bx-ax)/len};
    points.push(p);
    for(const j of [0,1]){
      const e=edges[j];
      e.push(side(p,(j-.5)*width));
      if(i){
        const rail=segment(e[i-1],e[i],STAIR_RAIL.width,STAIR_RAIL.top,p.y,'rail');
        rails.push(rail);
        STAIR_SOLIDS.push({...rail,y:rail.y+rail.h-.08,h:.08});
      }
    }
    if(i){
      const prev=points[i-1];
      STAIR_SOLIDS.push(segment([prev.x,prev.z],[x,z],width,p.y,0,'step'));
    }
  }
  const poly=edges[0].concat(edges[1].slice().reverse());
  ROUTES.push({id,name,tag:'0'+(ROUTES.length+1),width,points,poly,rails,...bounds(poly)});
}
const ease=t=>(1-Math.cos(Math.PI*t))/2;
flight('grand','仪典主梯',5.8,1.6,0,9,t=>[59+6.5*t,30]);
for(const s of [-1,1]){
  flight(s<0?'left':'right',s<0?'北弧梯':'南弧梯',3.3,UPPER-1.6,1.6,15,
    t=>[67.15+4.35*ease(t),30+s*(2.9+7.3*t)]);
}
// Each side stair has a straight running line between its landings. The
// shallow bow keeps the stonework curved without steering into the rails.
// North faces the tower gate and the library, west faces a French door.
flight('north','北塔弧梯',3.6,UPPER,0,23,t=>[44+8*t,10.75+.65*ease(t)+.27*Math.sin(Math.PI*t)**2]);
flight('garden','花园外梯',3.6,UPPER,0,23,t=>[36.8+11.2*t,25+.3*Math.sin(Math.PI*t)**2]);
flight('rear','水榭侧梯',3.4,UPPER,0,23,t=>[74.56-.22*Math.sin(Math.PI*t)**2,49.15-7.2*t]);

// Use the flight's edge vertices for the gap, including after a width change.
const garden=ROUTES.find(r=>r.id==='garden');
const lip=garden.points.at(-1);
export const BALCONY=[[51.6,21.5],[49.7,21.8],[48.5,22.7],side(lip,-garden.width/2),
  side(lip,garden.width/2),[47.85,28.1],[46.9,28.8],[46,30],[45.6,31.7],[45.7,33.6],
  [46.3,35.4],[47.5,37],[49.3,38.1],[51.6,38.5]];
export const HALL=[[69.85,19.8],[73.15,19.8],[73.15,22.8],[74,24.9],[74.5,27.5],[74.65,30],
  [74.5,32.5],[74,35.1],[73.15,37.2],[73.15,40.2],[69.85,40.2],[67,40.5],[64,40.45],
  [61.3,39.7],[58.8,38],[56.8,35.8],[55.6,33],[55.2,30],[55.6,27],[56.8,24.2],[58.8,22],
  [61.3,20.3],[64,19.55],[67,19.5]];
const shafts=ROUTES.filter(r=>r.id==='north'||r.id==='rear');
export const CUTOUTS=[HALL,...shafts.map(r=>r.poly)];
export const holes=CUTOUTS.map(bounds);
export const RAILS=[segment([68.8,27.1],[68.8,32.9],.11,1.06,1.6,'rail')];
export const SLAB_SOLIDS=[];
for(const poly of [...CUTOUTS,BALCONY]){
  const balcony=poly===BALCONY;
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length];
    const gap=balcony?(i===3||i===poly.length-1):poly===HALL?(i===0||i===9):i===poly.length/2-1;
    SLAB_SOLIDS.push(segment(a,b,.025,.24,UPPER-.24,'slab'));
    if(!gap)RAILS.push({...segment(a,b,.11,1.1,UPPER,'rail'),balcony});
  }
}

export function upperAt(x,z){
  if(x<=51.6&&inside(BALCONY,x,z))return true;
  return inKeep(x,z)&&!CUTOUTS.some((poly,i)=>near(holes[i],x,z)&&inside(poly,x,z));
}
export function rayDeck(o,d,limit){
  if(Math.abs(d[1])<1e-7)return limit;
  for(const y of [UPPER,UPPER-.24,9]){
    const t=(y-o[1])/d[1];
    if(t<=0||t>=limit)continue;
    const x=o[0]+d[0]*t,z=o[2]+d[2]*t;
    if(y===9?inKeep(x,z):upperAt(x,z))limit=t;
  }
  return limit;
}

const onLanding=(x,z)=>Math.abs(x-LANDING.x)<=LANDING.w/2&&Math.abs(z-LANDING.z)<=LANDING.d/2;
export function stairsAt(x,z){
  if(onLanding(x,z))return ROUTES[0];
  return ROUTES.find(r=>near(r,x,z)&&inside(r.poly,x,z));
}
// Interpolate between successive tread edges, including on the short inside
// of a bend. Nearest-centre projection alone would create a lip at every turn.
export function rampY(r,x,z){
  if(onLanding(x,z))return LANDING.h;
  const pts=r.points;
  for(let i=1;i<pts.length;i++){
    const a=pts[i-1],b=pts[i];
    const u=(x-a.x)*a.nz-(z-a.z)*a.nx,v=(b.x-x)*b.nz-(b.z-z)*b.nx;
    if(u>=-1e-7&&v>=-1e-7)return a.y+(b.y-a.y)*u/(u+v);
  }
  return pts.at(-1).y;
}
export function surfaces(x,z){
  if(!near(BOUNDS,x,z))return [];
  const r=stairsAt(x,z);
  return r?[rampY(r,x,z)]:upperAt(x,z)?[0,UPPER]:[0];
}
export function stairRailTop(x,z,radius){
  for(const r of ROUTES){
    if(!near(r,x,z,radius+.1))continue;
    for(const b of r.rails){
      const dx=x-b.x,dz=z-b.z;
      if(Math.abs(dx)>b.ex+radius||Math.abs(dz)>b.ez+radius)continue;
      if(Math.abs(dx*b.c-dz*b.s)<=b.w/2+radius&&Math.abs(dx*b.s+dz*b.c)<=radius+b.d/2)return b.y+b.h;
    }
  }
  return -Infinity;
}
export function routePoint(r,up){
  const p=up?r.points.at(-1):r.points[0],s=up?1:-1;
  return {x:p.x+s*p.nz,y:p.y,z:p.z-s*p.nx};
}
