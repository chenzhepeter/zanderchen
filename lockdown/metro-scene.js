import { Model } from './model.js';
import { siteFixtures, worldLight } from './scenery.js';
import { buildMetroHall } from './metro-hall.js';
import { buildMetroTrack, buildExpressTrain } from './metro-track.js';
import { ROUTES, SLABS, SLAB_SOLIDS, UPPER, RAILS, STAIR_RAIL, rampY, HALL, PLATFORM, BOUNDS } from './metro.js';

const T=globalThis.THREE;
const steel=0x435862,ink=0x142c37,amber=0xf6b14f,mint=0x69e5c0;
function tileMap(){
  const n=512,data=new Uint8Array(n*n*4);
  let state=123;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    const dx=x%64,dy=y%64;
    const tile=Math.sin((Math.floor(y/64)*8+Math.floor(x/64))*76.2);
    const c=dx===0||dy===0?153:dx===1||dy===1?249:224+tile*7+(state>>>27)*.66;
    data.set([c,c,c,255],(y*n+x)*4);
  }
  const map=new T.DataTexture(data,n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.anisotropy=4;map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
  map.colorSpace=T.SRGBColorSpace;map.needsUpdate=true;
  return map;
}

// A low-frequency roughness mask keeps the plaza damp without turning the
// grain of each paving tile into a collection of bright specular specks.
function plazaGloss(){
  const width=128,height=256,data=new Uint8Array(width*height*4);
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const x=22*i/width,z=52*j/height;
    const basin=Math.sin(x*1.4+Math.cos(z*.61))+Math.sin(z*1.3-x*.38)+.36*Math.cos(x*3.9+2*z);
    const strength=Math.max(0,Math.min(1,basin*1.6-.8,x,21-x));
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
  function level(floor,rects,y){
    const obstacles=[...floor.outer,...floor.hard,...floor.minor];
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
        const ao=.45+.55*Math.min(1,Math.sqrt(dist)*.68);
        const lights=(.5+.5*Math.cos(x*Math.PI/4))*(.5+.5*Math.cos((z-5)*Math.PI/4));
        const market=y&&z>35&&x>22;
        colour.setHex(!y?z>39?0x62717c:0x899b9d:x<22?0x506774:market?0x9f7963:0xbaa48b);
        colour.multiplyScalar(ao*(.69+lights*.55));
        if(market)colour.r+=lights*.24;
        if(!y&&z>31&&z<42)colour.b+=.045;
        const a=p.length/3;
        if(i<nx&&j<nz)indices.push(a,a+1,a+nz+1,a+1,a+nz+2,a+nz+1);
        p.push(x,y,z);c.push(colour.r,colour.g,colour.b);uv.push(x/6,z/6);
        uv1.push(y?x/22:0,z/52);
      }
    }
  }
  level(HALL,SLABS,UPPER);
  level(PLATFORM,[{...BOUNDS,z2:34},{...BOUNDS,z1:39}],0);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(c,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('uv1',new T.Float32BufferAttribute(uv1,2));
  g.setIndex(indices);g.computeVertexNormals();
  scene.add(new T.Mesh(g,new T.MeshStandardMaterial({
    vertexColors:true,roughness:.54,roughnessMap:plazaGloss(),metalness:.17,map:tileMap(),
  })));
}

function transfers(scene,m){
  const body=new Model(),trim=new Model(),light=new Model();
  const atlas=document.createElement('canvas');
  atlas.width=512;atlas.height=128*ROUTES.length;
  const ctx=atlas.getContext('2d'),positions=[],uv=[],indices=[];
  for(const b of SLAB_SOLIDS)body.box(0x526470,b.x,b.y+.117,b.z,b.w,.234,b.d);
  for(const b of RAILS){
    const along=b.w>b.d,len=Math.max(b.w,b.d),n=Math.ceil(len/1.85);
    for(let j=0;j<=n;j++){
      const u=len*(j/n-.5);
      trim.box(steel,b.x+(along?u:0),UPPER+.54,b.z+(along?0:u),.068,1.08,.068);
    }
    for(const [dy,h,tint] of [[.09,.18,ink],[.47,.04,steel],[.72,.04,steel],[1.07,.1,steel]])
      trim.box(tint,b.x,UPPER+dy,b.z,b.w,h,b.d);
  }
  function lowerSign(r,x){
    const row=indices.length/6,t=row*128;
    const dir=Math.sign(r.bottom-r.top),z=r.bottom,y=3;
    const colour=r.id.startsWith('south-')?'#ffba56':'#67ebc1';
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
    const escalator=r.id==='clock'||r.id==='gates';
    const slope=-Math.atan(UPPER/len),run=Math.hypot(UPPER,len);
    for(let i=0;i<16;i++){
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
      for(const [offset,h,tint] of [[.39,.62,steel],[1.01,.10,ink]])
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
  scene.add(new T.Mesh(signs,new T.MeshBasicMaterial({map:tex})),
    new T.Mesh(body.geometry(),m.matte),new T.Mesh(trim.geometry(),m.metal),new T.Mesh(light.geometry(),m.lit));
}

function shower(scene){
  const p=[];
  for(let i=0;i<900;i++){
    const x=Math.random()*21,y=Math.random()*11,z=4+Math.random()*42;
    p.push(x,y,z,x+.028,y+.32,z);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{time:{value:0}},
    vertexShader:'uniform float time; void main(){vec3 p=position; float end=mod(float(gl_VertexID),2.0)*.32; p.y=4.2+mod(p.y-end-time*9.,11.)+end; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
    fragmentShader:'void main(){gl_FragColor=vec4(.72,.86,1.,.22);}',
  });
  const rain=new T.LineSegments(g,material);rain.frustumCulled=false;scene.add(rain);
  return (camera,time,enabled)=>{
    rain.visible=enabled&&camera.position.x<38&&camera.position.y>3.9;
    material.uniforms.time.value=time;
  };
}

export function buildMetro(scene,renderer){
  scene.background=new T.Color(0x152c3b);
  scene.fog=new T.FogExp2(0x233947,.013);
  const m={
    matte:new T.MeshStandardMaterial({vertexColors:true,roughness:.69,metalness:.08}),
    metal:new T.MeshStandardMaterial({vertexColors:true,roughness:.4,metalness:.49}),
    lit:new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}),
  };
  const key=new T.DirectionalLight(0xffedd6,1.7),bounce=new T.DirectionalLight(0x91c6ff,.75);
  key.position.set(4,8,-3);bounce.position.set(-5,3,4);
  scene.add(new T.HemisphereLight(0xdcecff,0x9d9c9b,1.5),key,bounce);
  let env=worldLight(renderer,scene);
  const upper=new T.Group(),lower=new T.Group();
  scene.add(upper,lower);
  pavement(scene);transfers(scene,m);
  buildMetroHall(upper,m);buildMetroTrack(lower,m);
  const train=buildExpressTrain(m),fixtures=siteFixtures(scene,[]),rain=shower(scene);
  train.visible=false;
  const lamps=new Model();
  for(const x of [40,68.5])for(const z of [33.88,39.12])
    lamps.box(0xffffff,x,2.93,z,4.5,.085,.072);
  const signal=new T.MeshBasicMaterial({color:mint,toneMapped:false});
  scene.add(train,new T.Mesh(lamps.geometry(),signal));
  return {
    rebind(next){env.dispose();env=worldLight(next,scene);},
    update(game,camera,profile,time,reduced){
      fixtures(game);
      rain(camera,time,profile.details&&!reduced);
      lower.userData.trackDetail.visible=profile.details;
      train.visible=!!game.express;
      if(train.visible)train.position.set(game.express.x,0,game.express.z);
      signal.color.setHex(game.trainWarning||train.visible?amber:mint);
    },
  };
}
