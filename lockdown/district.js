// Shared two-storey construction. The same stair cutouts drive navigation,
// the tactical map, the rendered deck, and projectile collisions.
import { block, UPPER, ROUND_TIME, DEFUSE_TIME } from './tower.js';
import { gridFor } from './castle-grid.js';
import { segment } from './castle-shell.js';

const contains=(r,x,z)=>x>=r.x1&&x<=r.x2&&z>=r.z1&&z<=r.z2;
const point=([x,z,y=0])=>({x,y,z});
const anchor=([name,x,z],index)=>({name,x,z,y:index>=2?UPPER:0});
const rect=([x1,z1,x2,z2])=>({x1,z1,x2,z2});
const centre=(x,z,w,d)=>({x1:x-w*.5,x2:x+w*.5,z1:z-d*.5,z2:z+d*.5});
const stairCount=22;

function flight([name,x,z,dir,length=8,width=3.8],i){
  const sign=dir[0]==='+'?1:-1,dx=dir[1]==='x'?sign:0,dz=dx?0:sign;
  const at=(t,side=0)=>[x+dx*(t-.5)*length-dz*side,z+dz*(t-.5)*length+dx*side];
  const shape=(run,span)=>dx?[run,span]:[span,run];
  const steps=[],sides=[];
  for(let k=0;k<stairCount;k++){
    const t=(k+.5)/stairCount,h=(k+1)*UPPER/stairCount;
    steps.push(block(...at(t),...shape(length/stairCount,width),h,0,'step'));
    for(const side of [-1,1])
      sides.push(block(...at(t,side*width/2),...shape(length/stairCount,.12),h+1,0,'stringer'));
  }
  const tag=String(i+1).padStart(2,'0');
  return {...centre(x,z,...shape(length,width)),name,tag,dx,dz,x,z,length,width,steps,sides,at,shape};
}

// Sweep over the distinct wall coordinates, merging adjacent runs. The
// resulting slab rectangles never overlap, even at multi-way junctions.
export function buildDeck(decks,routes){
  const rects=decks.map(rect),edges=[...rects,...routes];
  const axis=key=>[...new Set(edges.flatMap(r=>[r[key+'1'],r[key+'2']]))].sort((a,b)=>a-b);
  const xs=axis('x'),zs=axis('z'),tiles=[],slabs=[],rails=[];
  for(let i=0;i<xs.length-1;i++){
    const x=(xs[i]+xs[i+1])/2;
    tiles[i]=[];
    for(let k=0;k<zs.length-1;k++){
      const z=(zs[k]+zs[k+1])/2;
      tiles[i][k]=rects.some(r=>contains(r,x,z))&&!routes.some(r=>contains(r,x,z));
    }
    for(let k=0;k<zs.length-1;){
      if(!tiles[i][k]){k++;continue;}
      const z1=zs[k];
      while(tiles[i][k])k++;
      const z2=zs[k],prev=slabs.find(r=>r.x2===xs[i]&&r.z1===z1&&r.z2===z2);
      if(prev)prev.x2=xs[i+1];
      else slabs.push({x1:xs[i],x2:xs[i+1],z1,z2});
    }
  }
  // A stair's high end is always open. Its sloping sides have their own
  // stringers, with a separate level guard on the adjacent balcony.
  function outline(horizontal,a,b){
    const on=(i,j)=>!!(horizontal?tiles[j]?.[i]:tiles[i]?.[j]);
    for(let i=0;i<a.length;i++){
      let start=null;
      for(let j=0;j<b.length;j++){
        const mid=(b[j]+b[j+1])/2;
        const opening=routes.some(r=>{
          const [x,z]=r.at(1);
          return horizontal?r.dz&&z===a[i]&&Math.abs(mid-x)<r.width/2
            :r.dx&&x===a[i]&&Math.abs(mid-z)<r.width/2;
        });
        if(on(i-1,j)!==on(i,j)&&!opening){start??=b[j];continue;}
        if(start===null)continue;
        const c=(start+b[j])/2,l=b[j]-start;
        rails.push(horizontal?block(c,a[i],l,.12,1.07,UPPER,'rail'):block(a[i],c,.12,l,1.07,UPPER,'rail'));
        start=null;
      }
    }
  }
  outline(true,zs,xs);outline(false,xs,zs);
  return {slabs,rails};
}

export function district(config){
  const {id,name,blocks,colors,areaAt,size:[w,d]}=config;
  const BOUNDS={x1:0,z1:0,x2:w,z2:d};
  const ROUTES=config.stairs.map(flight);
  const {slabs:SLABS,rails:RAILS}=buildDeck(config.decks,ROUTES);
  // A skew span joins two straight slab edges. Break only the rail at each
  // abutment, keeping the open floor and the firing angles underneath.
  const bridges=(config.bridges??[]).map(([x1,z1,x2,z2,depth])=>{
    const half=depth/2;
    for(const [x,z] of [[x1,z1],[x2,z2]]){
      const i=RAILS.findIndex(b=>b.x===x&&b.d/2>=Math.abs(b.z-z)+half);
      if(i<0)throw new Error('Missing bridge landing at '+x+', '+z);
      const [b]=RAILS.splice(i,1);
      for(const s of [-1,1]){
        const a=z+s*half,end=b.z+s*b.d/2;
        if(Math.abs(a-end)>.01)RAILS.push({...b,z:(a+end)/2,d:Math.abs(a-end)});
      }
    }
    for(const side of [-half,half])
      RAILS.push(segment([x1,z1+side],[x2,z2+side],.12,1.07,UPPER,'rail'));
    return {x1,z1,x2,z2,half,poly:[[x1,z1-half],[x2,z2-half],[x2,z2+half],[x1,z1+half]]};
  });
  const onBridge=(x,z)=>bridges.some(b=>x>=b.x1&&x<=b.x2&&
    Math.abs(z-b.z1-(x-b.x1)*(b.z2-b.z1)/(b.x2-b.x1))<=b.half);
  function rayDeck(o,d,limit){
    if(Math.abs(d[1])<1e-7)return limit;
    for(const h of [UPPER,UPPER-.24]){
      const t=(h-o[1])/d[1];
      if(t>0&&t<limit&&onBridge(o[0]+t*d[0],o[2]+t*d[2]))limit=t;
    }
    return limit;
  }
  const SLAB_SOLIDS=SLABS.map(({x1,z1,x2,z2})=>block((x1+x2)/2,(z1+z2)/2,x2-x1,z2-z1,.24,UPPER-.24,'slab'));
  // Clip character contact shadows at stairwells and exposed balcony edges.
  const holes=[...ROUTES,...RAILS.filter(b=>!b.yaw).map(b=>centre(b.x,b.z,b.w,b.d))];
  const STAIR_SOLIDS=ROUTES.flatMap(r=>r.steps);
  const DOORWAYS=config.doors.map(([x,z,w,d,y=0],id)=>({...block(x,z,w,d,2.85,y,'brace'),id}));
  const lintels=DOORWAYS.map(b=>block(b.x,b.z,b.w,b.d,1.11,b.y+b.h,'lintel'));
  const boundary=[0,w].map(x=>block(x,d/2,.32,d,1.34,0,'edge'))
    .concat([0,d].map(z=>block(w/2,z,w,.32,1.34,0,'edge')));
  const shell=[...blocks,...boundary,...lintels];
  const SOLIDS=[...shell,...RAILS,...ROUTES.flatMap(r=>r.sides),block(w/2,d/2,w,d,.2,-.2,'floor')];
  const VARIANTS=config.layouts.map((v,i)=>({
    id:i?id+'-2':id,name:v.name,posts:v.posts,approaches:v.approaches.map(point),
    sites:v.sites.map(([name,x,z,delay],n)=>({
      call:n?'B':'A',name,x,y:n*UPPER,z,alarmGrenadeDelay:delay,
    })),
  }));
  const stairsAt=(x,z)=>ROUTES.find(r=>contains(r,x,z));
  const rampY=(r,x,z)=>UPPER*(.5+((x-r.x)*r.dx+(z-r.z)*r.dz)/r.length);
  const upperAt=(x,z)=>SLABS.some(r=>contains(r,x,z))||onBridge(x,z);
  function surfaces(x,z){
    if(!contains(BOUNDS,x,z))return [];
    const stair=stairsAt(x,z);
    if(stair)return [rampY(stair,x,z)];
    return upperAt(x,z)?[0,UPPER]:[0];
  }
  return {id,name,blocks,colors,shell,areaAt,BOUNDS,UPPER,ROUND_TIME,DEFUSE_TIME,VARIANTS,
    ATTACK_SPAWNS:config.attack.map(anchor),GUARD_SPAWNS:config.guard.map(anchor),
    MEDKIT_POINTS:config.kits.map(point),AMMO_POINTS:config.ammo.map(point),
    SLABS,RAILS,ROUTES,holes,SLAB_SOLIDS,STAIR_SOLIDS,SOLIDS,RAY_SOLIDS:SOLIDS,DOORWAYS,
    hasXStairs:ROUTES.some(r=>r.dx!==0),
    collisionGrid:gridFor(BOUNDS),upperAt,stairsAt,rampY,surfaces,bridges,rayDeck:bridges.length?rayDeck:null};
}
