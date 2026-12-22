import { Model } from './model.js';
import { textureURL } from './finishes.js';
import { siteFixtures, worldLight } from './scenery.js';
import { buildMetroHall } from './metro-hall.js';
import { buildMetroTrack } from './metro-track.js';
import { buildPlatform, stationDamage } from './metro-platform.js';
import { lightAt, bakeStructure, atmosphere, FIRES } from './metro-atmosphere.js';
import { ROUTES, SLABS, SLAB_SOLIDS, UPPER, RAILS, STAIR_RAIL, rampY, HALL, PLATFORM, STATION_X } from './metro.js';

const T=globalThis.THREE;
const steel=0x435862,ink=0x142c37,amber=0xf6b14f,mint=0x69e5c0;
function tileMap(ballast=false){
  const n=512,data=new Uint8Array(n*n*4);
  let state=123;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    const dx=x%64,dy=y%64;
    const tile=Math.sin((Math.floor(y/64)*8+Math.floor(x/64))*76.2);
    const seam=dx===0||dy===0;
    const stain=14*Math.sin(x*.02454+Math.sin(y*.049))+9*Math.cos(y*.074-x*.049);
    const grit=state>>>24;
    const c=ballast?104+stain*1.9+grit*.46:
      seam?94:dx===1||dy===1?197:170+tile*10+stain+grit*.21;
    data.set([c,c,c,255],(y*n+x)*4);
  }
  const map=new T.DataTexture(data,n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.anisotropy=4;map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
  map.colorSpace=T.SRGBColorSpace;map.needsUpdate=true;
  return map;
}

// A low-frequency roughness mask keeps the platforms damp without turning the
// grain of each paving tile into a collection of bright specular specks.
function wetPatches(){
  const width=512,height=256,data=new Uint8Array(width*height*4);
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const x=120*i/width,z=52*j/height;
    const basin=Math.sin(x*1.4+Math.cos(z*.61))+Math.sin(z*1.3-x*.38)+.36*Math.cos(x*3.9+2*z);
    const strength=Math.max(0,Math.min(1,basin*1.25-.65,x,120-x));
    const value=255-139*strength;
    data.set([value,value,value,255],4*(j*width+i));
  }
  const map=new T.DataTexture(data,width,height);
  map.channel=1;map.minFilter=map.magFilter=T.LinearFilter;map.needsUpdate=true;
  return map;
}

// Bake light pools and contact shading into the pavement once. Shared world
// UVs keep grout continuous across every stair cutout and platform strip.
function pavement(scene){
  const p=[],uv=[],uv1=[],c=[],indices=[],colour=new T.Color();
  function level(floor,rects,y,ballast=false){
    const obstacles=[...floor.outer,...floor.hard,...floor.minor];
    if(!y)obstacles.push({x:71.5,z:18.5,w:51,d:5});
    if(!y)for(const r of ROUTES)obstacles.push({x:(r.x1+r.x2)/2,z:(r.z1+r.z2)/2,w:r.x2-r.x1,d:r.z2-r.z1});
    for(const {x1,x2,z1,z2} of rects){
      const nx=Math.ceil((x2-x1)*1.25),nz=Math.ceil((z2-z1)*1.25);
      const local=obstacles.filter(b=>Math.abs(b.x-(x1+x2)/2)<(x2-x1+b.w)/2+3);
      for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++){
        const x=x1+i*(x2-x1)/nx,z=z1+j*(z2-z1)/nz;
        let dist=6;
        for(const b of local){
          const dx=Math.max(0,Math.abs(b.x-x)-b.w/2),dz=Math.max(0,Math.abs(b.z-z)-b.d/2);
          dist=Math.min(dist,dx*dx+dz*dz);
        }
        const ao=.27+.73*Math.min(1,Math.sqrt(dist)*.73);
        const wear=.89+.07*Math.sin(2*x+z*.6)+.04*Math.cos(x*.75-2.3*z);
        colour.setHex(ballast?0x737878:y?0xb6bbb9:0x9aa7a6);
        colour.multiply(lightAt(x,z,y>0)).multiplyScalar(ao*wear);
        const a=p.length/3;
        if(i<nx&&j<nz)indices.push(a,a+1,a+nz+1,a+1,a+nz+2,a+nz+1);
        p.push(x,y,z);c.push(colour.r,colour.g,colour.b);uv.push(x/6,z/6);
        uv1.push(x/120,z/52);
      }
    }
  }
  level(HALL,SLABS,UPPER);
  level(PLATFORM,[
    {x1:STATION_X,x2:120,z1:0,z2:15.65},{x1:0,x2:120,z1:33.05,z2:52},
    {x1:108,x2:120,z1:15.65,z2:33.05},
  ],0);
  const split=indices.length;
  level(PLATFORM,[
    {x1:0,x2:STATION_X,z1:11,z2:15.65},{x1:0,x2:108,z1:15.65,z2:33.05},
  ],0,true);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(c,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('uv1',new T.Float32BufferAttribute(uv1,2));
  g.setIndex(indices);g.computeVertexNormals();
  g.addGroup(0,split,0);g.addGroup(split,indices.length-split,1);
  const roughnessMap=wetPatches();
  scene.add(new T.Mesh(g,[false,true].map(ballast=>new T.MeshStandardMaterial({
    vertexColors:true,roughness:ballast?.63:.68,roughnessMap,metalness:.12,map:tileMap(ballast),
  }))));
}

function transfers(scene,m){
  const body=new Model(),trim=new Model(),light=new Model();
  const atlas=document.createElement('canvas');
  atlas.width=512;atlas.height=128*ROUTES.length;
  const ctx=atlas.getContext('2d'),positions=[],uv=[],indices=[];
  for(const b of SLAB_SOLIDS)body.box(0x526470,b.x,b.y+.117,b.z,b.w,.234,b.d);
  for(const b of RAILS){
    const along=b.w>b.d,len=Math.max(b.w,b.d),n=Math.ceil(len/1.85);
    // These rails stop fire right up to the handrail. Inset steel infill
    // makes the cover as solid in the player's view as in a sight test.
    trim.box(0x384751,b.x,UPPER+.59,b.z,along?len:.048,.88,along?.048:len);
    for(let j=0;j<=n;j++){
      const u=len*(j/n-.5);
      trim.box(steel,b.x+(along?u:0),UPPER+.54,b.z+(along?0:u),.068,1.08,.068);
      if(j<n&&j%3===0){
        const v=u+.5*len/n;
        trim.box(0xb4803c,b.x+(along?v:0),UPPER+.9,b.z+(along?0:v),along?.52:.055,.057,along?.055:.52);
      }
    }
    for(const [dy,h,tint] of [[.09,.18,ink],[.47,.04,steel],[.72,.04,steel],[1.07,.1,steel]])
      trim.box(tint,b.x,UPPER+dy,b.z,b.w,h,b.d);
  }
  function lowerSign(r,x){
    const row=indices.length/6,t=row*128;
    const dir=Math.sign(r.bottom-r.top),z=r.bottom,y=3;
    const colour=r.bottom>30?'#ffba56':'#67ebc1';
    ctx.fillStyle='#091820';ctx.fillRect(0,t,512,128);
    ctx.fillStyle=colour;ctx.fillRect(12,t+12,100,104);
    ctx.font='bold 56px sans-serif';ctx.fillStyle='#112935';ctx.fillText('B1',24,t+84);
    ctx.fillStyle='white';ctx.font='bold 40px sans-serif';
    ctx.fillText('↗  站厅   '+r.tag,137,t+57);
    ctx.fillStyle=colour;ctx.font='bold 26px sans-serif';
    ctx.fillText(r.name+'  /  Concourse',139,t+101);
    trim.box(ink,x,y,z,3.38,.88,.12);
    const h=3.96-3.42;
    for(const s of [-1,1])trim.box(steel,x+s*1.29,y+.42+h/2,z,.042,h,.042);
    const start=positions.length/3;
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
      positions.push(x+dir*(u-.5)*3.32,y+(v-.5)*.83,z+dir*.065);
      uv.push(u,1-(row+1-v)/ROUTES.length);
    }
    indices.push(start,start+1,start+2,start,start+2,start+3);
  }
  for(const r of ROUTES){
    const x=(r.x1+r.x2)/2,len=r.top-r.bottom,step=len/16;
    const escalator=r.id==='north'||r.id==='south';
    const slope=-Math.atan(UPPER/len),run=Math.hypot(UPPER,len);
    if(r.id==='breach'){
      // The intact spine of the collapsed landing provides a smooth path.
      const mid=(r.bottom+r.top)/2;
      body.box(0x7e847e,x,UPPER/2-.17,mid,3.99,.31,run,slope);
      for(let i=0;i<16;i++){
        const z=r.bottom+step*(i+.5),h=rampY(r,z);
        if(h>.3)body.box(0x505a57,x,(h-.26)/2,z,3.97,h-.26,Math.abs(step));
        for(const dir of [-1,1]){
          body.box(i%3?0x737b76:0x949382,x+dir*(1.55+.11*Math.sin(i)),h+.02,z,
            .54,.13+.13*(i%3),.63,slope,i*1.17,.26*dir);
          trim.box(0x6c4c37,x+dir*1.74,h+.19,z,.04,.52,.04,.4,0,.45*dir);
        }
      }
    }else for(let i=0;i<16;i++){
      const z=r.bottom+step*(i+.5),h=UPPER*(i+1)/16;
      body.box(escalator?0x3c505c:0x829295,x,h/2,z,3.99,h,Math.abs(step));
      trim.box(escalator?amber:0xb5bfb7,x,h+.004,z-step*.41,3.96,.008,.053);
      if(escalator)for(let j=-2;j<=2;j++)trim.box(0x263944,x,h+.003,z+step*j*.12,3.96,.006,.028);
    }
    for(const side of [-1,1]){
      const xr=x+side*(2-STAIR_RAIL.inset),z=(r.top+r.bottom)/2;
      const edge=x+side*2;
      trim.box(ink,edge,.105,z,.048,.21,Math.abs(len));
      for(let j=0;j<4;j++){
        const mid=r.bottom+len*(j+.5)/4;
        const h=UPPER*j/4;
        if(h)trim.box(steel,edge,h*.5,mid,.026,h,Math.abs(len/4)-.03);
      }
      trim.box(ink,edge,UPPER/2+.116,z,.062,.27,run,slope);
      light.box(escalator?amber:mint,edge,UPPER/2+.1,z,.071,.036,run,slope);
      // The sloped handrails allow crossfire between the uprights.
      for(const [offset,h,tint] of [[.39,.045,steel],[.7,.056,steel],[1.01,.10,ink]])
        trim.box(tint,xr,UPPER/2+offset,z,STAIR_RAIL.width,h,run,slope);
      light.box(escalator?amber:mint,xr,UPPER/2+.735,z,.097,.036,run,slope);
      for(let i=0;i<=5;i++){
        const at=r.bottom+len*i/5;
        trim.box(steel,xr,rampY(r,at)+.51,at,.07,1,.07);
      }
    }
    lowerSign(r,x);
  }
  const tex=new T.CanvasTexture(atlas);
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  const signs=new T.BufferGeometry();
  signs.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  signs.setAttribute('uv',new T.Float32BufferAttribute(uv,2));signs.setIndex(indices);
  const concrete=new T.TextureLoader().load(textureURL('concrete'));
  concrete.colorSpace=T.SRGBColorSpace;
  concrete.wrapS=concrete.wrapT=T.RepeatWrapping;concrete.repeat.set(.085,.085);
  const aged=m.matte.clone();aged.map=concrete;
  scene.add(new T.Mesh(signs,new T.MeshBasicMaterial({map:tex})),
    new T.Mesh(body.geometry(),aged),new T.Mesh(trim.geometry(),m.metal),new T.Mesh(light.geometry(),m.lit));
}

export function buildMetro(scene,renderer){
  scene.background=new T.Color(0x162635);
  scene.fog=new T.FogExp2(0x19313e,.021);
  const m={
    matte:new T.MeshStandardMaterial({vertexColors:true,roughness:.75,metalness:.065}),
    metal:new T.MeshStandardMaterial({vertexColors:true,roughness:.47,metalness:.44}),
    lit:new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}),
  };
  const key=new T.DirectionalLight(0xbde5fb,1.25),bounce=new T.DirectionalLight(0xffdbb0,.46);
  key.position.set(5,9,-3);bounce.position.set(-6,2,4);
  scene.add(new T.HemisphereLight(0xc0dfee,0x83796f,1.14),key,bounce);
  function reflection(renderer){
    const env=worldLight(renderer,scene);
    scene.environmentIntensity=.39;
    return env;
  }
  let env=reflection(renderer);
  const upper=new T.Group(),lower=new T.Group();
  scene.add(upper,lower);
  pavement(scene);transfers(scene,m);
  const damage=stationDamage(scene);
  buildMetroHall(upper,m,damage.mark);
  buildMetroTrack(lower,m,damage.mark);
  buildPlatform(lower,m,FIRES,damage.mark);
  damage.finish();
  bakeStructure(lower);
  const fixtures=siteFixtures(scene,[]),weather=atmosphere(scene);
  return {
    rebind(next){env.dispose();env=reflection(next);},
    update(game,camera,profile,time,reduced){
      fixtures(game);
      weather(time,profile,reduced);
      lower.userData.trackDetail.visible=profile.details;
    },
  };
}
