// B2 concrete, trackside cabinets and blast damage. The art is built from
// the same footprints as navigation. Only small loose fragments are cosmetic.
import { Model } from './model.js';
import { textureURL } from './finishes.js';
import { PLATFORM, DOOR_LINTELS, STATION_X, CUTOUTS } from './metro.js';

const T=globalThis.THREE;
const steel=0x53696c,ink=0x19282d,teal=0x246869,rust=0x8f5030,amber=0xe6a952;
const ice=0xb4e7ef;
export const PLATFORM_LIGHTS=[];
for(let i=0;i<9;i++)for(const [j,z] of [7,14,25,34,46].entries()){
  const x=48+8*i;
  if(CUTOUTS.some(h=>x>=h.x1-1&&x<=h.x2+1&&z>=h.z1&&z<=h.z2))continue;
  PLATFORM_LIGHTS.push([x,z,(i*3+j)%5>1]);
}

function concrete(group,model){
  const g=model.geometry(),{position:p,normal:n,uv}=g.attributes;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    uv.setXY(i,(Math.abs(n.getX(i))>.7?z:x)/3.5,(Math.abs(n.getY(i))>.7?z:y)/3.5);
  }
  const map=new T.TextureLoader().load(textureURL('concrete'));
  map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4;
  group.add(new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.89,map})));
}

// One projected stain atlas for the entire station, including small contact
// shadows. Decals are baked into a single mesh, never one object per rock.
export function stationDamage(group){
  let state=443;
  const rnd=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const paper=document.createElement('canvas');
  paper.width=1024;paper.height=512;
  const c=paper.getContext('2d'),positions=[],uv=[],indices=[];
  for(let i=0;i<8;i++){
    c.setTransform(1,0,0,1,128+i%4*256,128+Math.floor(i/4)*256);
    if(i<4){
      const g=c.createRadialGradient(0,0,0,0,0,124);
      g.addColorStop(0,i?'#100f0eda':'#04080bce');
      g.addColorStop(.45,i?'#130f0c79':'#06090c96');g.addColorStop(1,'#06080800');
      c.fillStyle=g;c.fillRect(-128,-128,256,256);
      if(!i)continue;
      for(let j=0;j<570;j++){
        const a=j*2.4,d=117*rnd(),s=1+5*rnd()*(1-d/125);
        c.fillStyle=j%6?'#100e0b80':'#604c387d';
        c.fillRect(Math.cos(a)*d,Math.sin(a)*d,s,s*.72);
      }
      for(let j=0;j<24;j++){
        const a=rnd()*Math.PI*2;
        c.beginPath();c.moveTo(0,0);
        for(let k=1;k<8;k++)c.lineTo(15*k*Math.cos(a)+rnd()*16,15*k*Math.sin(a)+rnd()*16);
        c.strokeStyle='#100d0acc';c.lineWidth=.6+1.6*rnd();c.stroke();
      }
    }else{
      c.rotate(rnd()*.12-.06);
      c.fillStyle=i%2?'#d3b16aaf':'#a6c3b9b0';
      c.font='900 86px sans-serif';c.textAlign='center';
      c.fillText(['04','B2','×','←'][i-4],0,24);
      c.fillRect(-80,45,160,5);
      c.globalCompositeOperation='destination-out';
      for(let j=0;j<980;j++)c.fillRect(rnd()*190-95,rnd()*134-67,1+rnd()*5,rnd()**3*9);
      c.globalCompositeOperation='source-over';
    }
  }
  function mark(i,x,y,z,w,h,angle=0,wall=false){
    const n=positions.length/3,s=Math.sin(angle),t=Math.cos(angle);
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
      const a=(u-.5)*w,b=(v-.5)*h;
      if(wall)positions.push(x+a*t,y+b,z-a*s);
      else positions.push(x+a*t-b*s,y,z-a*s-b*t);
      uv.push((i%4+u*.98+.01)/4,1-(Math.floor(i/4)+.99-v*.98)/2);
    }
    indices.push(n,n+1,n+2,n,n+2,n+3);
  }
  function finish(){
    const map=new T.CanvasTexture(paper);
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);
    const mesh=new T.Mesh(g,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false}));
    mesh.renderOrder=-1;group.add(mesh);
  }
  return {mark,finish};
}

export function buildPlatform(group,m,fires,mark){
  let state=443;
  const rnd=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const stone=new Model(),trim=new Model(),lit=new Model(),chips=new Model();
  const shard=new T.OctahedronGeometry(1);
  // Both arch mouths lead to the platform. The approach tunnel is taller
  // than the B2 soffit, so cap the arch ends above the deck here.
  stone.box(0x787e7d,43.73,5.4,22.5,.51,2.9,23);
  stone.box(0x929a99,43.75,1.98,5.5,.5,3.96,11.06);
  stone.box(0x929a99,43.75,1.98,39.5,.5,3.96,11.06);
  for(const x of [13,28]){
    stone.box(0x808c8d,x,3.62,39.5,4,.68,11);
    lit.box(0xf7a257,x,3.26,39.5,.29,.05,1.74);
    for(const s of [-1,1]){
      stone.box(0x818884,x+s*2.15,1.79,39.5,.3,3.58,11);
      trim.box(rust,x+s*1.99,1.33,39.5,.04,.22,11);
      for(const y of [2.43,2.7])trim.box(steel,x+s*1.89,y,39.5,.19,.15,11);
    }
  }
  for(const b of [...PLATFORM.outer.filter(b=>b.x>STATION_X),...PLATFORM.hard]){
    const {x,z,w,d}=b,h=x<44&&z===22.5?3.15:b.h;
    const shade=rnd()>.54?0xadb5ae:0x99a4a4;
    // Split the longer outer wall panels for shadow and lamp fall-off.
    const n=Math.ceil(Math.max(w,d)/3.5);
    for(let i=0;i<n;i++){
      const u=(i+.5)/n-.5;
      stone.box(shade,x+(w>d?w*u:0),(h+.27)/2,z+(d>w?d*u:0),w>d?w/n:w,h-.27,d>w?d/n:d);
    }
    trim.box(ink,x,.135,z,w+.04,.27,d+.04);
    if(h>2.65){
      trim.box(z>28?rust:teal,x,2.13,z,w+.024,.32,d+.024);
      trim.box(steel,x,2.346,z,w+.03,.034,d+.03);
      if(w<4&&d<4){
        trim.box(ink,x,h-.16,z,w+.072,.24,d+.072);
        for(const s of [-1,1]){
          const cx=x+s*(w*.5+.037);
          trim.box(ink,cx,1.62,z,.087,.61,.23);
          lit.box(z>28?0xffaf53:ice,cx+s*.05,1.62,z,.034,.46,.15);
          for(let j=0;j<4;j++)trim.box(steel,cx+s*.075,1.43+.135*j,z,.02,.018,.185);
        }
      }
    }else{
      // Shattered lintels: tilted fragments, splintered edges and bare rebar.
      for(let i=0;i<22;i++){
        const u=x+(rnd()-.5)*(w-.3),v=z+(rnd()-.5)*(d-.3);
        chips.add(shard,shade,u,h-.04,v,.27+rnd()*.3,.11+rnd()*.28,.29,rnd(),rnd());
        if(i<5)trim.box(rust,u,h+.115,v,.034,.38+rnd()*.39,.034,.3+rnd()*.47,0,rnd()*.51);
      }
      for(let i=0;i<3;i++){
        stone.box(i?0x858579:0x736e5b,x+(rnd()-.5)*w*.5,h+.055,z,
          w*(.4+.47*rnd()),.15+rnd()*.22,d*.6,.25*rnd(),.18-rnd()*.36,.25-rnd()*.5);
      }
    }
    if(x<110&&w<8&&d<8)for(const side of [-1,1]){
      const sideX=x+side*(w/2+.005),sideZ=z+side*(d/2+.005);
      const wear=Math.sin(x*43+z*7+side),a=1+Math.floor(rnd()*3),b=1+Math.floor(rnd()*3);
      if(wear<.58)mark(a,sideX,1.15+.17*wear,z+.19*wear,Math.min(1.85,d*.8),1.86,side*Math.PI/2,true);
      if(wear>-.45)mark(b,x,1.16-.17*wear,sideZ,Math.min(2.21,w),1.8,side>0?0:Math.PI,true);
      if(d>1.5){
        const symbol=4+Math.floor(rnd()*4);
        if(wear>.12)mark(symbol,sideX+side*.01,1.38,z,1.28,1.22,side*Math.PI/2,true);
      }
      if(h<2.65)for(let i=0;i<5;i++){
        const u=x+side*(w/2+.025),v=z+(i-2)*d*.17;
        trim.box(rnd()>.2?0xb0792d:ink,u,.47,v,.041,.26,.14,.48);
      }
    }
  }
  for(const {x,z,w,d,h} of PLATFORM.minor){
    // Stand the cabinet skin clear of the emergency tunnel wall.
    trim.box(0x43595e,x,(h-.105)/2,z,w,h-.105,d+.024);
    trim.box(ink,x,h-.0525,z,w+.032,.105,d+.056);
    for(const s of [-1,1]){
      for(const t of [-1,1])trim.box(steel,x+s*(w/2-.03),(h-.105)/2,z+t*(d/2-.03),.115,h-.105,.115);
      for(let j=0;j<5;j++)trim.box(ink,x+s*(w/2+.02),h*.47+j*.084,z,.05,.047,d*.58);
      trim.box(amber,x,.33,z+s*(d/2+.021),w*.95,.09,.023);
      trim.box(ink,x,.72,z+s*(d/2+.026),.63,.21,.031);
    }
  }
  for(const b of DOOR_LINTELS)if(b.y<4){
    trim.box(ink,b.x,b.y+b.h/2,b.z,b.w,b.h,b.d);
    for(const side of [-1,1]){
      const z=b.z+side*(b.d/2-.045);
      trim.box(steel,b.x,b.y/2,z,b.w,b.y,.09);
      for(let i=0;i<4;i++)trim.box(amber,b.x,.5+.14*i,z,b.w+.013,.06,.11);
    }
    lit.box(0x82dbc7,b.x,2.73,b.z,b.w+.022,.035,b.d*.68);
  }
  // Raised warning studs and missing sections of the platform edge.
  for(const [z,side] of [[15.65,-1],[33.05,1]])for(let i=0;i<64;i++){
    const x=44.5+i;
    trim.box(ink,x,.012,z,.985,.024,.33);
    if(rnd()<.09)continue;
    trim.box(rnd()>.27?amber:0x966635,x,.021,z+side*.24,.987,.042,.24);
    for(let j=-2;j<=2;j++)chips.box(0xf9c164,x+j*.18,.046,z+side*.24,.075,.011,.08);
  }
  for(const [x,z,on] of PLATFORM_LIGHTS){
    trim.box(ink,x,3.83,z,3.25,.21,.49);
    if(on)for(const s of [-1,1])lit.box(ice,x,3.694,z+s*.116,2.99,.064,.086);
    else if(x<100){
      trim.box(steel,x,3.32,z,2.9,.08,.33,.3,0,.24);
      trim.box(ink,x-1.25,3.46,z,.036,.96,.036);
    }
  }
  for(const x of [46,54,62,70,78,86,94,102]){
    // Suspend damaged cable trays between the structural openings.
    for(const z of [2,31.8,49.7]){
      trim.box(ink,x,3.61,z,7.99,.14,.43);
      for(let j=-3;j<=3;j++)trim.box(steel,x+j,3.76,z,.065,.39,.55);
      if(rnd()>.4)continue;
      const y=k=>3.51-.85*Math.sin(k*Math.PI/14);
      for(let j=0;j<14;j++){
        const dy=y(j+1)-y(j);
        trim.box(ink,x+(j-6.5)*.4,(y(j)+y(j+1))/2,z,.41+dy*dy,.042,.046,0,0,Math.atan2(dy,.4));
      }
    }
  }
  // Blast cones have a dense, blackened core and a long tail of finer debris.
  const rubble=[[9,12],[14,21.5],[19,29.4],[21,23.4],[27,32.4],[33,13.7],[40,24.2],
    [41,45.6],[44,34.1],[50,36],[54,22.7],[60,27.8],[67,9],[79,11.8],[83,33.3],
    [90,26],[96,10],[107,23],[100,41],[74,44],[94,48]];
  for(const [x,z] of [...rubble,...fires.filter(f=>!f[2])]){
    mark(1+Math.floor(rnd()*3),x,.009,z,6,4,rnd()*6);
    for(let j=0;j<59;j++){
      const a=rnd()*Math.PI*2,r=rnd()**1.37,s=.033+(1-r)*rnd()**2*.32;
      const u=x+Math.cos(a)*r*3.85,v=z+Math.sin(a)*r*2.46;
      if(u>45&&u<98&&v>=15.1&&v<=21.75)continue;
      const tint=[0x4c5152,0x92918c,0x6f7475,0x434a4b,0x655b54][j%5];
      chips.add(shard,tint,u,s*.18,v,s*1.57,s*.76,s,rnd(),rnd()*6,rnd()*.45);
      if(s>.075)mark(0,u,.011,v,s*4.2,s*3.6);
    }
    for(let i=0;i<4;i++)chips.box(i?rust:0x242321,x+rnd()-.5,.089,z+rnd()-.5,
      .035,.036,.8+rnd()*1.78,rnd()*.12,rnd()*3);
  }
  shard.dispose();
  concrete(group,stone);
  group.add(new T.Mesh(trim.geometry(),m.metal),new T.Mesh(lit.geometry(),m.lit));
  const debris=new T.Mesh(chips.geometry(),m.matte);
  group.add(debris);
}
