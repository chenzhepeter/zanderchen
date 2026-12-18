// Starliner Aurora. Metres, +X toward the bow, +Z to starboard.
// The scene, foot placement, minimap and navigation all sample these surfaces.
import { UPPER, block } from './tower.js';
export { UPPER, block, ROUND_TIME, DEFUSE_TIME } from './tower.js';
export const BOUNDS={x1:-54,x2:54,z1:-25,z2:25};
const rect=(x1,x2,z1,z2)=>({x1,x2,z1,z2});
const inside=(r,x,z)=>x>=r.x1&&x<=r.x2&&z>=r.z1&&z<=r.z2;
const clamp=t=>Math.max(0,Math.min(1,t));
const point=([x,z,y=0])=>({x,y,z});
const spawn=(name,x,z,y=0)=>({name,x,y,z});
export const ATTACK_SPAWNS=[
  spawn('船尾左舷',-42,-23.5),spawn('船尾右舷',-39,23.5),
  spawn('左舷日光台',-21.5,-23,UPPER),spawn('船尾观景台',-48,3.5,UPPER)
];
export const GUARD_SPAWNS=[
  spawn('船首右舷',37,21.5),spawn('剧场左舷',4.5,-23.5),
  spawn('右舷步道',-6,23,UPPER),spawn('船首瞭望台',34,3,UPPER)
];
export const APPROACHES=[[-10,4,-.35],[-14,18,UPPER],[-15,-11],[-12,-17,UPPER],[-18,21]].map(point);
export const VARIANTS=[
  {id:'cruise',name:'水上剧场与酒吧露台',sites:[
    {call:'A',name:'水上剧场',x:19.6,y:.8,z:-4.55},
    // Cover the bar entrance instead of placing equipment against the
    // terrace railing and the narrow strip beside the glass wall.
    {call:'B',name:'酒吧露台',x:18.9,y:UPPER,z:23.1,trapSetback:5}
  ],posts:[[21.2,-4.5],[20.1,22.6],[15,-3.5],[13,17.8],[18.6,-10.6]],
    watch:[[8,-7],[11,22],[4,5],[5,15],[8,-14]].map(point)},
  {id:'cruise-encore',name:'海景餐厅与看台',sites:[
    {call:'A',name:'海景餐厅',x:12.3,y:0,z:18.5,ringRadius:1.36},
    {call:'B',name:'左舷看台',x:22.3,y:UPPER,z:-19.4}
  ],posts:[[12,13],[25,-21],[7.9,17.6],[21.6,-15.48],[16,13.64]],
    attackSpawns:[ATTACK_SPAWNS[0],ATTACK_SPAWNS[1],spawn('右舷日光台',-27.5,23,UPPER),ATTACK_SPAWNS[3]],
    guardSpawns:[GUARD_SPAWNS[0],spawn('池畔右舷',-3.5,23.5),spawn('左舷步道',-6,-23,UPPER),GUARD_SPAWNS[3]],
    approaches:[[-10,4,-.35],[-7,-9,UPPER],[-6,12],[-14,-17,UPPER],[-19,15]].map(point),
    watch:[[5,16],[-6,-22],[10,9],[0,-15],[12,20]].map(point)}
];
export const MEDKIT_POINTS=[
  [-32,-8],[-22,12],[-6,-11],[7,10],[30,-11],[33,14],
  [-40,10,UPPER],[-15,-16,UPPER],[-7,6,UPPER],[13.8,22.5,UPPER],[34,-14,UPPER]
].map(point);
export const AMMO_POINTS=[
  [-24,-14],[-5,11],[32,0],[-33,20,UPPER],[2,-18,UPPER],[28,20,UPPER]
].map(point);

// Half-beams define the actual tapered hull, including the cut-in under the bar.
export const HULL=[[-54,17],[-51,22],[-46,25],[29,25],[36,23],[43,19],[49,13],[54,4]];
export function beam(x){
  for(let i=1;i<HULL.length;i++){
    const [b,w]=HULL[i];
    if(x<=b){
      const [a,u]=HULL[i-1];
      return u+(w-u)*(x-a)/(b-a);
    }
  }
  return 0;
}
export function deckEdge(x,side){
  return side===1&&x>3&&x<26?25-4*clamp(Math.min(x-3,26-x)/4):beam(x);
}
export function onDeck(x,z,margin=0){
  return x>=-54+margin&&x<=54-margin&&Math.abs(z)<=deckEdge(x,z>0?1:-1)-margin;
}
export const ROUTES=[
  ['stern','船尾左梯',-35,-14,-5],['garden','花园右梯',-35,14,5],
  ['theater','看台梯',-2,-19,-10],['pool','池畔梯',-2,19,10],
  ['wing','后台梯',27,-14,-5],['dining','餐厅梯',27,14,5],
].map(([id,name,x,top,bottom],i)=>({id,name,tag:'0'+(i+1),x1:x-2,x2:x+2,
  z1:Math.min(top,bottom),z2:Math.max(top,bottom),top,bottom}));
export const routePoint=(r,up)=>({x:(r.x1+r.x2)/2,y:up?UPPER:0,z:(up?r.top:r.bottom)+(up?1:-1)*Math.sign(r.top)});
export const stairsAt=(x,z)=>ROUTES.find(r=>inside(r,x,z));
export const rampY=(r,z)=>UPPER*clamp((z-r.bottom)/(r.top-r.bottom));
export const STAIR_RAIL={inset:.11,width:.115,top:1.06};
export function stairRailTop(x,z,radius){
  for(const r of ROUTES){
    if(z<r.z1-radius||z>r.z2+radius)continue;
    if(Math.min(Math.abs(x-r.x1-.11),Math.abs(x-r.x2+.11))<radius+.0575)return rampY(r,z)+1.11;
  }
  return -Infinity;
}
export const SLABS=[
  rect(-49,-37,-19,19),rect(-37,-4,-24,-14),rect(-4,0,-24,-19),rect(0,33,-24,-14),
  rect(-37,-4,14,24),rect(-4,0,19,24),rect(0,33,14,24),
  rect(-9,-5,-14,14),rect(-32,-19,-14,-10),rect(4,24,10,14),rect(7,22,24,25),
  rect(33,41,-18,18),rect(41,48,-9,9),rect(-46,-37,-24,-19),rect(-46,-37,19,24),
];
export const upperAt=(x,z)=>SLABS.some(r=>inside(r,x,z));
export const BRIDGE=SLABS[7];
export const SKYWALK=SLABS[10];
export const RAILS=[],holes=[];
// Split only at real openings. An upper slab can overhang open sea.
for(const slab of SLABS){
  for(const flat of [true,false]){
    const a=flat?'x':'z',b=flat?'z':'x';
    for(const fixed of [slab[b+'1'],slab[b+'2']]){
      let edges=[[slab[a+'1'],slab[a+'2']]];
      for(const r of [...SLABS,...(flat?ROUTES.filter(s=>s.top===fixed):[])]){
        if(r===slab||fixed!==r[b+'1']&&fixed!==r[b+'2'])continue;
        edges=edges.flatMap(([p,q])=>[[p,Math.min(r[a+'1'],q)],[Math.max(r[a+'2'],p),q]].filter(([u,v])=>v>u));
      }
      for(const [p,q] of edges){
        const m=(p+q)*.5;
        // Follow the slope at the bow lookout.
        if(!flat&&fixed===48){
          for(let u=p;u<q;u+=.5){
            RAILS.push(block(fixed,u+.25,.12,.5,1.12,upperHeight(fixed,u+.25),'rail'));
          }
        }else RAILS.push(block(...(flat?[m,fixed,q-p,.12]:[fixed,m,.12,q-p]),1.12,UPPER,'rail'));
      }
    }
  }
}
const cuts=k=>[...new Set([BOUNDS,...SLABS].flatMap(r=>[r[k+'1'],r[k+'2']]))].sort((a,b)=>a-b);
const xs=cuts('x'),zs=cuts('z');
for(let j=1;j<zs.length;j++)for(let i=1;i<xs.length;i++){
  const x1=xs[i-1],x2=xs[i],z1=zs[j-1],z2=zs[j];
  if(upperAt((x1+x2)/2,(z1+z2)/2))continue;
  const last=holes.at(-1);
  if(last&&last.z1===z1&&last.x2===x1)last.x2=x2;
  else holes.push(rect(x1,x2,z1,z2));
}
export const SLAB_SOLIDS=SLABS.map(r=>block((r.x1+r.x2)/2,(r.z1+r.z2)/2,r.x2-r.x1,r.z2-r.z1,.28,UPPER-.28,'slab'));

// The bow lookout rises gradually from the upper walking surface.
export function upperHeight(x,z){
  const lookout=Math.min((x-34)/6,(9-Math.abs(z))/5.5);
  return UPPER+2.6*clamp(lookout);
}
export const poolDistance=(x,z)=>Math.hypot(Math.abs(x)-6,z)-8.5;
export const bridgeX=z=>1.45*Math.max(-1,Math.min(1,z/2.8));
export function bridgeAt(x,z){return Math.abs(z)<=8.6&&Math.abs(x-bridgeX(z))<=1.5;}
function stageInset(x,z){
  const main=Math.min(x-13,25-x,z+13,-z);
  const walk=Math.min(x-6,18-x,4.1-Math.abs(z+3.5));
  return Math.max(main,walk,5.3-Math.hypot(x-10,z+3.5));
}
export const stageLevel=(x,z)=>clamp(stageInset(x,z)/2.25);
export function poolDepth(x,z){
  const edge=Math.max(-poolDistance(x,z),3-Math.hypot(x+20,z-9),Math.min(-49-x,9-Math.abs(z)));
  if(edge<=0)return 0;
  const crossing=Math.abs(x-bridgeX(z))-1.5;
  const band=clamp((Math.abs(z-3.6)-1.4)/1.5);
  return Math.min(edge*.39,.35+band*.3,Math.max(0,crossing)*.43,Math.max(0,-stageInset(x,z))*.43);
}
export const inWater=(x,z)=>poolDepth(x,z)>.07&&!stageLevel(x,z);
export const loungeDepth=(x,z)=>.8*clamp(Math.min(x+32,-22-x,5-Math.abs(z))/2.5);
export function groundHeight(x,z){
  const level=stageLevel(x,z);
  return level>0?.8*level:-Math.max(poolDepth(x,z),loungeDepth(x,z));
}
export function surfaces(x,z){
  const stair=stairsAt(x,z);
  if(stair)return [rampY(stair,z)];
  const floors=[];
  if(onDeck(x,z))floors.push(groundHeight(x,z));
  if(upperAt(x,z))floors.push(upperHeight(x,z));
  return floors;
}
export function outside(x,y,z,r){
  if(y<UPPER-.04)return !onDeck(x,z,r);
  return !onDeck(x,z,r)&&!upperAt(x,z);
}

// The underside of the upper deck and the stairs already have solid boxes.
// Only sample segments in the two height bands containing sculpted surfaces.
// A short binary refinement keeps close impacts on the actual visible slope.
export function rayDeck(o,d,limit){
  const end=o[1]+d[1]*limit,lo=Math.min(o[1],end),hi=Math.max(o[1],end);
  if(hi>=UPPER&&lo<=6.8)limit=hitBand(o,d,limit,UPPER,6.8,upperAt,upperHeight);
  if(hi>=-.8&&lo<=.8)limit=hitBand(o,d,limit,-.8,.8,onDeck,groundHeight);
  return limit;
}
function hitBand(o,d,limit,low,high,inside,height){
  let a=0,b=limit;
  if(d[1]!==0){
    const u=(low-o[1])/d[1],v=(high-o[1])/d[1];
    a=Math.max(a,Math.min(u,v));b=Math.min(b,Math.max(u,v));
  }
  if(b<a)return limit;
  const under=t=>{
    const x=o[0]+d[0]*t,z=o[2]+d[2]*t;
    return inside(x,z)&&o[1]+d[1]*t<=height(x,z)+.00001;
  };
  const n=Math.max(1,Math.ceil((b-a)/.25));
  for(let i=0;i<=n;i++){
    let t=a+(b-a)*i/n;
    if(!under(t))continue;
    if(!i)return t;
    let previous=t-(b-a)/n;
    for(let j=0;j<6;j++){
      const mid=(previous+t)/2;
      if(under(mid))t=mid;else previous=mid;
    }
    return t;
  }
  return limit;
}

export const PROPS=[],WALLS=[],DOORWAYS=[],ROOMS=[];
function prop(kind,x,z,w,d,h,y=0,flip=false){PROPS.push({...block(x,z,w,d,h,y,kind),flip});}
function room(x1,x2,z1,z2,y,gaps,glassSides,skylight=false){
  const bounds={x1,x2,z1,z2,y};
  ROOMS.push(bounds);
  if(!skylight)WALLS.push(block((x1+x2)/2,(z1+z2)/2,x2-x1+.42,z2-z1+.42,.21,y+3.45,'roof'));
  function wall(side,fixed,a,b){
    const along=side<2,glass=glassSides.includes(side);
    const add=(u,v,bottom,h,t,kind)=>{
      const dims=along?[(u+v)/2,fixed,v-u,t]:[fixed,(u+v)/2,t,v-u];
      const piece=block(...dims,h,bottom,kind);
      if(kind==='brace')DOORWAYS.push({...piece,id:DOORWAYS.length});else WALLS.push(piece);
    };
    function panel(u,v){
      if(!glass){add(u,v,y,3.45,.19,'wall');return;}
      add(u,v,y,.48,.18,'wall');
      const n=Math.ceil((v-u)/2.5),span=(v-u)/n;
      for(let i=0;i<n;i++){
        add(u+i*span,u+i*span+.085,y+.48,2.97,.16,'frame');
        add(u+i*span+.085,u+(i+1)*span,y+.48,2.97,.06,'glass');
      }
    }
    let u=a;
    for(const [left,right] of gaps[side]){
      panel(u,left);add(left,right,y+2.55,.9,.2,'wall');add(left,right,y,2.53,.32,'brace');u=right;
    }
    panel(u,b);
  }
  wall(0,z1,x1,x2);wall(1,z2,x1,x2);wall(2,x1,z1+.1,z2-.1);wall(3,x2,z1+.1,z2-.1);
  return bounds;
}
room(3,22,11.5,20,0,[[[5,9],[16,19]],[[10,13]],[[14,17]],[[14,17]]],[0,1,2]);
room(5,19,11.5,21,UPPER,[[[9,12]],[[11,14]],[[14,17]],[[14,17]]],[0,1]);
room(34,45,-5.5,5.5,0,[[[36,39]],[[40,43]],[[-2,2]],[]],[0,1,3]);

// The two offset side doors keep a straight shot from the stern off the pool.
export const WINTER_GARDEN=room(-21.5,-15.5,-7.8,4.8,0,
  [[[-20,-17]],[[-20,-17]],[[-4.7,-1.6]],[[.2,3.1]]],[0,1,2,3],true);

// The pitched skylight is fixed, unlike the breakable side panes. Use strips
// following its pitch for projectiles instead of a false flat ceiling.
function gardenRoof({x1,x2,z1,z2}){
  const x=(x1+x2)/2,z=(z1+z2)/2,run=(x2-x1)/2+.1,depth=z2-z1+.4;
  const base=3.45,eave=3.64,ridge=4.8,segments=8;
  const dx=run/segments,dy=(ridge-eave)/segments;
  // Overlap adjoining strips by a few millimetres so rays on seams still hit.
  const overlap=.004;
  for(const side of [-1,1]){
    const end=z+side*(depth/2-.2);
    WALLS.push(block(x+side*(run-.1),z,.2,depth,eave-base+overlap,base-overlap/2,'skylight'));
    WALLS.push(block(x,end,2*run,.15,eave-base+overlap,base-overlap/2,'skylight'));
    for(let i=0;i<segments;i++){
      WALLS.push(block(x+side*(i+.5)*dx,z,dx+overlap,depth,dy+.08,ridge-(i+1)*dy-.04,'skylight'));
      WALLS.push(block(x,end,2*(run-i*dx),.1,dy+overlap,eave+i*dy-overlap/2,'skylight'));
    }
  }
  return {x,z,run,depth,eave,ridge};
}
export const GARDEN_ROOF=gardenRoof(WINTER_GARDEN);
for(const bed of [[-18.7,-1.2,1.48,2.2,1.15],[-20.65,2.35,1,3.6,.81],[-16.3,-5.4,1.12,3.52,.85]]){
  PROPS.push({...block(...bed,0,'planter'),flowers:true});
}
prop('palm',-24.6,-7.7,2.1,2.1,1.02);
prop('palm',-26,8.9,2,2,1);
prop('planter',-30,-11.75,3,1,1.04,UPPER);
prop('sofa',-26,-12,2.75,1.12,.9,UPPER);
prop('umbrella',-26,-13.5,.4,.4,2.93,UPPER);

for(const z of [-1,1]){
  prop('planter',-39,z*9,1.6,5,1.3);
  prop('vent',-37.5,z*18,3,2,2.1);
  prop('case',-30,z*18,2.3,3,1.3);
  prop('planter',-12,z*16,1.2,4,1.35);
  prop('vent',3,z*19,2,3,2.3);
  prop('planter',31,z*14,1.6,5,1.45);
  prop('vent',40,z*9,2.5,4.5,2.3);
  prop('counter',-46,z*15,5,1.85,1.1,0,z>0);
  prop('sofa',-45,z*6,1.4,4.8,1.04,UPPER);
  prop('planter',-38,z*12,1.15,3.2,1.1,UPPER);
  prop('cabana',-39,z*20,4.6,3,1,UPPER,z>0);
  prop('vent',-35,z*17,1.8,3.2,2,UPPER);
  prop('palm',-16,z*18,2.2,2.2,1,UPPER);
  prop('planter',-11,z*20,1.3,4.4,1.3,UPPER);
  prop('case',30,z*19,2.6,2.4,1.6,UPPER);
  prop('vent',35,z*11,2.1,4.3,2,UPPER);
  prop('planter',-30,z*6.4,3.3,1.1,1.15);
  prop('pillar',-38,z*6,.5,.5,3.92);
  for(const x of [-29,-14,2,24,37])prop('pillar',x,z*14.4,.48,.48,3.92);
}
for(const x of [-24,-9,8,22])prop('lifeboat',x,-21,8,2.5,1.8);
for(const x of [-37,-11,6,32])prop('palm',x,x===-37?-3:x===-11?10:x===6?-10:6,2.2,2.2,1.05);
for(const [x,z] of [[-11,-10],[16,7],[32,-6],[-34,1]])prop('planter',x,z,4,1.1,1.2);
for(const x of [-30,-23.8])prop('sofa',x,0,1.3,3.1,1,-.5,x>-27);
prop('firepit',-27,0,1.05,2.8,.56,-.8);
prop('counter',-16,10,1.85,6.6,1.12);
prop('shelf',-16,13.6,5,.75,2.4);
prop('cabana',-21,-16,4.3,3,1);
prop('cabana',-24,18,4.3,3,1);
prop('cabana',-26,18,4.3,3,1,UPPER);
for(const x of [-21,-19])prop('lounger',x,20,1,2.2,.65,UPPER);
prop('umbrella',-20,18,.45,.45,2.7,UPPER);
prop('palm',-43,0,2.1,2.1,1,UPPER);
prop('planter',-8,-7,1.5,1,1.1,UPPER);
prop('planter',-6,9,1.5,1,1.1,UPPER);
prop('screen',23,-7.5,.5,9,4.7,.8);
for(const z of [-10.1,-4.9])prop('speaker',16.6,z,1.35,1.3,2.45,.8);
prop('case',21,-16,4.1,1.9,1.55);
prop('case',13,-14,2.75,1.9,1.38);
prop('case',27,-1,3.6,1.9,1.38);
prop('case',15,1.9,2,1.5,1.1);
for(const [row,z] of [-16.2,-18.5,-20.8].entries()){
  for(const x of [6,12,18])prop('seat',x,z,5,1,.94+row*.31,UPPER);
}
prop('counter',12,14,7,1.8,1.13,UPPER);
prop('shelf',16.5,12.2,4,.74,2.3,UPPER);
prop('sofa',17.6,19.6,2.4,1.2,1,UPPER,true);
prop('sofa',7.3,19.6,2.4,1.2,1,UPPER,true);
prop('planter',21,20,1.15,3,1.25,UPPER);
prop('kitchen',14,13,2,1.2,1.15);
prop('kitchen',19,18,4.8,1.2,1.15);
// Leave a walkable aisle between the last table and the kitchen counter.
for(const x of [6,10,15])prop('dining',x,x===15?15.3:16,2.5,2,1.1);
prop('radar',43,0,1.7,6,1.25,0,true);
prop('radar',45,0,1.7,5,1.25,6.8,true);
prop('sofa',36,-3.5,1.25,3,1.05);
prop('sofa',40,3.6,3,1.25,1.05,0,true);
prop('vent',47,0,1.6,3,2.2);
prop('pillar',-7,-9,.55,.55,3.92);prop('pillar',-7,9,.55,.55,3.92);
export const SOLIDS=[...WALLS,...PROPS,...RAILS];
