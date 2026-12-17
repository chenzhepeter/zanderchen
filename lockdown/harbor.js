// The quayside outside the collision boundary. All distances are in metres.
// Keep the sky, specular highlights, reflections and shadow direction in sync.
import { Model } from './model.js';

const T=globalThis.THREE;
const sunlight=new T.Vector3(.85,.285,.53).normalize();
const sea=-1.7;
const palette=[0x973e2c,0x92463a,0x324961,0x26505b,0xb18a4c,0xb2b3a3,0x526877];
const steel=0x384754, amber=0xcb7a2b, safety=0xe4a957, dark=0x1d2c37, white=0xcdcfbf;

function randomSource(seed){
  return ()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
}

// Bake seven octaves of wrapped value noise once. The sky samples the red
// channel; green and blue store slope perturbations for the wind on the water.
export function weatherMap(){
  const n=512,values=new Float32Array(n*n),bytes=new Uint8Array(n*n*4);
  const random=randomSource(285);
  for(let cells=4,amp=.42;cells<=256;cells*=2,amp*=.58){
    const points=Float32Array.from({length:cells*cells},random),step=n/cells;
    for(let y=0;y<n;y++){
      const j=Math.floor(y/step),r=j*cells,s=((j+1)%cells)*cells;
      let v=y/step-j;v=v*v*(3-2*v);
      for(let x=0;x<n;x++){
        const i=Math.floor(x/step),k=(i+1)%cells;
        let u=x/step-i;u=u*u*(3-2*u);
        values[y*n+x]+=amp*((1-v)*((1-u)*points[r+i]+u*points[r+k])+v*((1-u)*points[s+i]+u*points[s+k]));
      }
    }
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=y*n+x,dx=values[y*n+(x+1)%n]-values[y*n+(x+n-1)%n],
      dy=values[(i+n)%(n*n)]-values[(i+n*n-n)%(n*n)];
    bytes[i*4]=Math.min(255,Math.max(0,(values[i]-.5)*440+132));
    bytes[i*4+1]=Math.min(255,Math.max(0,128+dx*2400));
    bytes[i*4+2]=Math.min(255,Math.max(0,128+dy*2400));
    bytes[i*4+3]=255;
  }
  const map=new T.DataTexture(bytes,n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
  map.generateMipmaps=map.needsUpdate=true;
  return map;
}

function dawn(scene,uniforms){
  const dome=new T.Mesh(new T.BoxGeometry(2,2,2),new T.ShaderMaterial({
    uniforms,side:T.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*ray,1.);
        gl_Position=clip.xyww;
      }`,
    fragmentShader:`
      uniform vec3 sunDir;
      uniform sampler2D weather;
      uniform float seconds;
      varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        float h=max(0.,d.y),s=max(0.,dot(d,sunDir));
        vec3 warm=vec3(1.,.66,.35);
        vec3 horizon=mix(vec3(.55,.66,.75),vec3(1.5,1.03,.59),s*s*s*s);
        vec3 sky=mix(horizon,vec3(.095,.18,.31),1.-exp(-3.7*h));
        // Two cloud decks with independent winds. Near the horizon fade
        // into marine haze instead of compressing the pattern to a line.
        vec2 p=d.xz/(.19+h),wind=seconds*vec2(.00086,-.00015);
        float mass=texture2D(weather,p*.19+wind).r;
        float wisps=texture2D(weather,p*.78+wind*1.35).r;
        float n=mass+.26*(wisps-.5);
        float cover=smoothstep(.31,.59,n-.25*pow(s,16.))*smoothstep(.005,.15,h);
        float rim=max(0.,mass-texture2D(weather,p*.19+wind+vec2(.012,.004)).r);
        vec3 cloud=mix(vec3(.47,.51,.56),vec3(.08,.13,.2),smoothstep(.22,.74,n));
        cloud+=warm*(.16+1.6*rim)*pow(s,4.)+vec3(.12)*rim;
        sky=mix(sky,cloud,cover);
        sky+=warm*(.7*pow(s,10.)+1.1*pow(s,85.)+3.5*pow(s,760.))*(1.-.74*cover);
        sky+=vec3(12.,9.,5.)*smoothstep(.999917,.999961,s);
        sky=mix(sky,vec3(.056,.087,.106),smoothstep(.0,.18,-d.y));
        gl_FragColor=vec4(sky,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  dome.name='晨曦云层';dome.frustumCulled=false;
  dome.renderOrder=100; // Shade only pixels still at the far plane.
  scene.add(dome);
  return dome;
}

function harborLight(scene,dome){
  const sun=new T.DirectionalLight(0xffdfae,3.4);
  sun.target.position.set(0,4,0);sun.position.copy(sunlight).multiplyScalar(87).add(sun.target.position);
  Object.assign(sun.shadow.camera,{left:-49,right:49,top:27,bottom:-27,near:1,far:155});
  sun.shadow.normalBias=.045;sun.shadow.bias=-.0001;sun.shadow.autoUpdate=false;
  scene.add(sun,sun.target,new T.HemisphereLight(0xd8ebff,0x9c8772,1.45));
  scene.background=new T.Color(0xb9cad6);
  scene.fog=new T.FogExp2(0xc1cbd1,.0119);
  let environment,size=-1;
  function rebind(renderer){
    environment?.dispose();
    sun.shadow.map?.dispose();sun.shadow.map=null;size=-1;
    const studio=new T.Scene(),generator=new T.PMREMGenerator(renderer);
    studio.add(new T.Mesh(dome.geometry,dome.material));
    environment=generator.fromScene(studio,0,.1,100,{size:64});
    generator.dispose();
    scene.environment=environment.texture;scene.environmentIntensity=.56;
  }
  function configure(profile){
    const next=profile.shadows?profile.shadowSize:0;
    if(size===next)return;
    size=next;sun.castShadow=size>0;
    sun.intensity=size?3.4:1.85;
    sun.shadow.map?.dispose();sun.shadow.map=null;
    if(size)sun.shadow.mapSize.set(size,size);
    sun.shadow.needsUpdate=size>0;
  }
  return {sun,rebind,configure};
}

// Project the ship's broadside onto the reflected ray. This needs only one
// small texture, never a second scene render or a screen-sized reflection.
function basin(scene,uniforms,profileMap){
  const water=new T.Mesh(new T.PlaneGeometry(300,140),new T.ShaderMaterial({
    uniforms:{...uniforms,shipSide:{value:profileMap}},
    vertexShader:`
      varying vec3 pos;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        pos=p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 pos;
      uniform vec3 sunDir;
      uniform sampler2D weather,shipSide;
      uniform float seconds;
      void main(){
        vec3 v=cameraPosition-pos;
        float dist=length(v);
        v/=max(.01,dist);
        vec2 uv=pos.xz;
        vec2 a=texture2D(weather,uv*vec2(.037,.072)+seconds*vec2(.0065,-.007)).gb-.5;
        vec2 b=texture2D(weather,uv.yx*vec2(.16,.083)+seconds*vec2(-.014,-.005)).bg-.5;
        vec3 n=normalize(vec3((a.x+.42*b.x)*.30,1.,(a.y+.4*b.y)*.39));
        vec3 r=reflect(-v,n);
        float along=max(.0,dot(sunDir,r));
        vec3 sky=mix(vec3(.52,.62,.67),vec3(.08,.19,.27),smoothstep(-.04,.87,r.y));
        sky+=vec3(.85,.55,.3)*pow(along,10.);
        float t=(46.-pos.z)/max(.001,r.z);
        vec2 st=(pos.xy+r.xy*t+vec2(30.,1.7))/vec2(76.,24.);
        vec4 hull=texture2D(shipSide,clamp(st,vec2(0.),vec2(1.)));
        float hit=step(0.,r.z)*step(.0,t)*step(0.,min(st.x,st.y))*step(max(st.x,st.y),1.);
        float fres=.1+.75*pow(1.-clamp(dot(n,v),.0,1.),4.);
        vec3 water=mix(vec3(.015,.065,.08),mix(sky,hull.rgb,hull.a*hit),fres);
        water+=vec3(2.,1.5,.9)*pow(along,340.)*(1.-hit*hull.a);
        water*=.56+.44*smoothstep(28.,30.,pos.z);
        gl_FragColor=vec4(mix(water,vec3(.55,.66,.75),smoothstep(33.,106.,dist)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  water.rotation.x=-Math.PI*.5;water.position.set(0,sea,98);
  water.name='潮汐港池';scene.add(water);
}

// A beam follows the vector between two endpoints. Its cross section is
// independent of its length, even for the diagonal stays of the shore crane.
function beam(m,color,w,x,y,z,X,Y,Z){
  const a=X-x,b=Y-y,c=Z-z;
  m.box(color,(x+X)*.5,(y+Y)*.5,(z+Z)*.5,w,w,Math.hypot(a,b,c),-Math.atan2(b,c),Math.atan2(a,Math.hypot(b,c)));
}

function addBatch(scene,m,name,material){
  const mesh=new T.Mesh(m.geometry(),material);
  mesh.name=name;scene.add(mesh);return mesh;
}

function paintedSheet(w,h,draw){
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  draw(canvas.getContext('2d'),randomSource(34));
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.anisotropy=2;
  return map;
}

// Add wear and plate joints to the long, otherwise featureless hull. The
// broadside moves with the ship, including its waterline marks.
function broadside(ship){
  const map=paintedSheet(1024,96,(c,rand)=>{
    c.fillStyle='#243a4b';c.fillRect(0,0,1024,96);
    c.fillStyle='#b7bab2';c.font='italic 900 44px sans-serif';
    c.fillText('T I D E L I N K',355,56);
    c.fillStyle='#e0ac4a';
    for(let x=275;x<344;x+=18){
      c.beginPath();c.moveTo(x,22);c.lineTo(x+18,22);c.lineTo(x+8,56);c.lineTo(x-10,56);c.fill();
    }
    c.fillStyle='#96a8ae';c.font='bold 14px monospace';c.fillText('TIDAL STAR',34,26);
    for(let x=0;x<1024;x+=64){
      c.fillStyle='#07141c55';c.fillRect(x,0,1,96);
      c.fillStyle='#71899520';c.fillRect(x+1,0,1,96);
      c.fillStyle='#06121b';c.fillRect(x+17,4,9,4);
    }
    for(let y=61;y<96;y+=4)for(const x of [35,628,966]){
      c.fillStyle='#adb6ae';c.fillRect(x,y,y%8===1?8:4,1.2);
    }
    for(let i=0;i<1800;i++){
      c.fillStyle=i%2?'#040b121e':'#c57a3818';
      c.fillRect(rand()*1024,rand()**3*90,rand()*3,rand()**3*61);
    }
  });
  const name=new T.Mesh(new T.PlaneGeometry(53.86,4.8),new T.MeshLambertMaterial({map}));
  name.position.set(-4,1.56,-7.023);name.rotation.y=Math.PI;ship.add(name);
}

function freighter(scene,paint){
  const m=new Model(),random=randomSource(670);
  // Tapered stem and stern, varying breadth along the waterline.
  const sections=[[-38,2],[-36,5.5],[-31,7],[23,7],[29,6.3],[35,3.5],[38,.15]];
  const shape=new T.Shape();
  shape.moveTo(...sections[0]);
  for(const [x,w] of sections.slice(1))shape.lineTo(x,w);
  for(const [x,w] of sections.slice().reverse())shape.lineTo(x,-w);
  for(const [bottom,h,tint] of [[-2.4,1.55,0x923b2e],[-.85,4.83,0x21394a],[3.98,.22,white]]){
    const g=new T.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false});
    m.add(g,tint,0,bottom,0,1,1,1,-Math.PI/2);
    g.dispose();
  }
  const image=document.createElement('canvas');image.width=512;image.height=128;
  const ctx=image.getContext('2d');
  function silhouette(x,y,w,h,tint){
    ctx.fillStyle='#'+tint.toString(16).padStart(6,'0');
    ctx.fillRect((38+x-w/2)*512/76,(22.3-y-h/2)*128/24,w*512/76,h*128/24);
  }
  silhouette(0,.9,76,6,0x263242);
  silhouette(0,4.16,76,.16,white);
  for(let row=0;row<5;row++)for(let col=0;col<8;col++){
    const n=1+Math.floor(random()*(col===7?1:3));
    for(let level=0;level<n;level++){
      const x=col*6.12-17.25,z=(row-2)*2.47,y=5.47+2.56*level;
      const tint=palette[Math.floor(random()*palette.length)];
      m.box(tint,x,y,z,6,2.49,2.4);
      if(row===0){
        silhouette(x,y,6,2.49,tint);
        m.box(dark,x,y-1.15,z-1.21,5.98,.13,.06);
        m.box(white,x+2.24,y+.64,z-1.21,.9,.35,.05);
        for(let i=-6;i<=6;i++)m.box(0x343c42,x+.419*i,y,z-1.217,.068,2.19,.075);
      }
    }
  }
  // Funnel, navigation deck with wraparound windows, gangways and mast.
  for(let i=0;i<4;i++){
    const y=5.36+i*2.23;
    m.box(white,-25,y,0,7,2.22,10);
    m.box(steel,-25,y+.98,0,7.5,.19,11.4);
    for(let x=-27;x<=-23;x++)m.box(dark,x,y+.22,-5.04,.56,.62,.1);
  }
  silhouette(-25,9,7.5,9.6,white);
  m.box(white,-25,14.13,0,7.8,2.1,13);
  m.box(dark,-25,14.52,0,7.92,.92,13.14);
  m.box(white,-25,15.3,0,8.37,.31,13.95);
  m.box(dark,-31,9.55,0,3.8,10.7,5.4);
  m.box(0x9d4435,-31,12.51,0,3.88,2.51,5.5);
  m.box(steel,-25,18,0,.35,5.6,.35);
  for(const y of [17.2,19,20.5])m.box(white,-25,y,0,.18,.19,(21-y)*1.3+1);
  for(let j=0;j<4;j++)m.box(white,-25,16,-5+j*3,.13,2.4,.13);
  m.box(white,32,7.14,0,.21,5.9,.21);
  beam(m,steel,.09,32,9.6,0,36,4.16,0);
  silhouette(-31,9.58,3.8,10.7,dark);silhouette(-25,14.27,8.37,2.4,white);
  for(let i=-29;i<25;i+=1.45)m.box(white,i,4.7,-6.72,.08,1,.08);
  m.box(white,-2,5.19,-6.72,54,.075,.075);
  for(let i=0;i<5;i++)m.box(steel,29+1.18*i,2.4,-6.34+i*.55,.62,.42,.12,0,-.438);
  const ship=addBatch(scene,m,'远洋货轮',paint);
  broadside(ship);
  ship.position.set(8,0,53);
  const profileMap=new T.CanvasTexture(image);
  profileMap.colorSpace=T.SRGBColorSpace;
  return {ship,profileMap};
}

// Ship-to-shore crane. Tapered portal legs, a lattice boom, a cable-stayed
// mast and a trolley. Only the two closest cranes enter the cached shadow.
function crane(scene,x,z,scale,paint,lamps,near){
  const m=new Model(),red=0xbc5128;
  const strut=(width,y1,z1,y2,z2,side,tint=amber)=>beam(m,tint,width,side,y1,z1,side,y2,z2);
  for(const side of [-4.1,4.1]){
    for(const end of [-1,1]){
      const base=end*4.75;
      m.box(steel,side,.61,base,1.35,1.22,4.1);
      m.box(amber,side,1.53,base,1.31,.74,2.8);
      strut(1.06,1.9,base,17.8,end*2.8,side);
      strut(.46,9.7,end*3.72,17.4,-end*2.8,side);
      strut(.69,17.6,end*2.8,27.8,1,side);
      strut(.11,27.45,1,20.5,end<0?-11:20.85,side,steel);
      strut(.13,27.45,1,20.5,end<0?-6:14,side,steel);
      if(near){
        for(let i=0;i<5;i++)m.box(steel,side,2.28+i*.46,base-end*i*.056,1.15,.21,1.15);
      }
    }
    m.box(amber,side,17.75,4.92,.82,1.21,32.45);
    m.box(safety,side,18.34,4.92,.98,.13,32.48);
    m.box(safety,side,20.64,4.92,.37,.43,32.45);
    m.box(amber,side,9.65,0,.46,.79,8.18);
    for(let i=0;i<16;i++){
      const z1=i*2-11;
      strut(.29,i%2?20.5:18.1,z1,i%2?18.1:20.5,z1+2,side,red);
    }
    if(near){
      m.box(steel,side,17.02,5,.23,.3,32.29);
      m.box(safety,side,21.76,5,.09,.09,32.13);
      for(let i=0;i<15;i++)m.box(safety,side,21.25,i*2.26-10.98,.085,1.02,.085);
      for(let i=0;i<3;i++)m.box(white,side,17.75,19.7-i*1.45,.86,1.26,.7);
    }
  }
  for(const end of [-1,1]){
    m.box(amber,0,17.64,end*2.8,9,1.23,.9);
    m.box(steel,0,18.45,end<0?-11:21,9,1.24,.65);
    m.box(amber,0,9.75,end*3.7,9,.9,.57);
    beam(m,amber,.45,4*end,9.75,3.72,0,17.3,2.77);
    m.box(dark,0,16.95,end<0?-11:21,4,.49,.98);
    if(near)lamps.box(0xffe2a4,x,16.65,z+(end<0?-11:21),3,.15,.67);
  }
  m.box(amber,0,27.65,1,9.1,.78,.78);
  m.box(amber,0,18.22,-8.14,8.13,5.4,5.7);
  m.box(white,0,20.98,-8.14,8.5,.25,6);
  m.box(dark,0,19.48,-11.04,7.05,1.52,.13);
  m.box(steel,0,15.55,-8.14,8.4,.48,6.2);
  if(near){
    lamps.box(0xff4a23,x-4.1,28.24,z+1,.27,.38,.27);
    for(const zSide of [-6.08,-2.12]){
      m.box(steel,2.51,8.91,zSide,.14,17.83,.14);
      m.box(steel,4.22,8.91,zSide,.14,17.83,.14);
    }
    for(let i=0;i<6;i++){
      const y=2.3+i*2.52,d=i%2?1:-1;
      m.box(steel,3.32,y,-4.1,1.92,.12,4.8);
      beam(m,steel,.67,3.4,y,-4.1+1.84*d,3.4,y+2.52,-4.1-1.84*d);
      beam(m,safety,.09,2.9,y+.78,-4.1+1.84*d,2.9,y+3.3,-4.1-1.84*d);
      for(const side of [-1,1]){
        m.box(steel,3.33,y+.9,-4.1+2.32*side,1.9,.087,.08);
        m.box(steel,3.33,y+.45,-4.1+2.32*side,1.9,.065,.08);
        m.box(steel,2.53,y+.48,-4.1+2.32*side,.085,.96,.085);
      }
    }
    for(let i=-3;i<=3;i++)m.box(amber,i,19.48,-11.12,.1,1.59,.12);
    m.box(safety,-2.43,15.38,8,2.33,3.12,2.4);
    m.box(dark,-2.43,15.36,8,2.5,1.98,2.47);
  }
  const body=addBatch(scene,m,'港区岸桥',paint);
  body.position.set(x,0,z);body.scale.setScalar(scale);
  body.castShadow=body.receiveShadow=near;
  if(!near)return;
  const rig=new Model();
  rig.box(steel,0,17,0,7.28,1.25,3.82);
  for(const s of [-1,1])for(const t of [-1,1])rig.box(dark,s*2.78,14.8,t*.9,.076,3.76,.076);
  rig.box(red,0,12.85,0,6.38,.52,2.4);
  rig.box(safety,0,13.11,0,6.48,.22,2.52);
  const trolley=addBatch(scene,rig,'岸桥吊具',paint);
  trolley.position.set(x,0,z);
  return trolley;
}

function shore(scene,paint,lamps){
  const m=new Model(),random=randomSource(97);
  // Outer ballast and the crane tracks beyond the southern guardrail.
  m.box(steel,0,-2.09,-27,238,4.13,110);
  for(const side of [-1,1])m.box(steel,side*68,-2.11,43,44,4.09,30);
  for(const x of [-22,22]){
    m.box(steel,x,-.89,35,14,1.73,14);
    for(const z of [30.25,39.75])m.box(0x879296,x,.04,z,14,.12,.2);
    for(const u of [-5,5])m.box(dark,x+u,-1.16,41.98,1.3,2.58,.47);
  }
  for(let x=-38;x<=38;x+=4){
    m.box(0x68717a,x,-1,28.09,3.91,1.89,.17);
    m.box(x%8===2?safety:steel,x,-.147,28.21,3.89,.26,.11);
    m.box(dark,x,-1.15,28.34,.78,1.74,.4);
  }
  for(const side of [-1,1]){
    for(let i=0;i<9;i++){
      const h=3+random()*7;
      const z=-41+9*i,x=side*(54+random()*6);
      m.box(0x627078,x,h/2,z,14,h,8.93);
      m.box(steel,x,h,z,14.65,.38,9);
      m.box(dark,x-side*7.05,h-.95,z,.14,.94,8.74);
      for(let j=0;j<3;j++)m.box(0xaeb9b4,x-side*7.13,h-.95,z+3*j-3,.08,.84,1.4);
    }
    for(let i=0;i<7;i++){
      const z=i*8-23,x=side*(44.16+random()*.65);
      for(let j=0;j<2+Math.floor(2*random());j++){
        m.box(palette[Math.floor(random()*palette.length)],x,1.3+j*2.56,z,2.54,2.49,7.8);
      }
    }
  }
  for(let i=0;i<13;i++){
    const h=4+random()*9,x=-65+10*i;
    m.box(0x445663,x,h*.5,-47,9.96,h,17);
    m.box(0x718490,x,h,-47,10.24,.55,17.94);
    for(let j=0;j<4;j++)m.box(0x92a1a2,x-3+j*2,h-1.6,-38.49,1.8,1.6,.05);
    if(i%2===1)continue;
    m.box(0x596970,x,h+4,-47,1.84,8.2,1.84);
    m.box(white,x,h+7.5,-47,1.88,.63,1.88);
    m.box(0xb1492b,x,h+8,-47,1.9,.43,1.9);
  }
  for(const [x,z] of [[-44,21],[-43,-17],[-25,-33],[10,-33],[44,2],[45,23]]){
    m.box(steel,x,8,z,.29,16,.29);
    m.box(dark,x,16,z,3.7,1.3,.66);
    for(let j=-1;j<=1;j++)lamps.box(0xffe6bd,x+j*1.17,16,z,1,.99,.69);
  }
  addBatch(scene,m,'港区厂房和货堆',paint);
  const city=new Model();
  // A second, hazier skyline behind the wharfs. No individual building draw calls.
  for(let i=0;i<84;i++){
    const a=i*2.4,r=89+14*random(),w=4+9*random();
    const h=5+random()**2*(Math.cos(a)>.3?17:29);
    const x=r*Math.sin(a),z=r*Math.cos(a);
    city.box(i%2?0x597483:steel,x,h*.5-1,z,w,h+3,w);
    if(i%3===0)city.box(dark,x,h,z,w*.61,4,w*.65);
    if(i%5===0)city.box(steel,x,h+2.7,z,.22,6.1,.22);
  }
  const glass=paintedSheet(128,256,(c,rand)=>{
    c.fillStyle='#778892';c.fillRect(0,0,128,256);
    for(let x=1;x<128;x+=8)for(let y=2;y<256;y+=16){
      c.fillStyle=rand()<.09?'#f6c887':rand()<.23?'#b1bac1':'#8ba1b4';c.fillRect(x,y,7,10);
      c.fillStyle='#38495a';c.fillRect(x,y+10,7,2);
    }
  });
  const buildings=addBatch(scene,city,'滨海天际线',new T.MeshLambertMaterial({vertexColors:true,map:glass}));
  const {position,uv}=buildings.geometry.attributes;
  for(let i=0;i<position.count;i++)uv.setXY(i,(position.getX(i)+position.getZ(i))/16,position.getY(i)/32);
}

// Small secondary silhouettes share a single dynamic buffer. They are turned
// off at the lowest quality and don't affect navigation or the shadow cache.
function wind(scene){
  const flags=[[-34,28.42],[11,28.42],[33,28.42],[-41,-9],[41,-17]];
  const birds=11,steps=9,triangles=birds*4+flags.length*steps*2;
  const geom=new T.BufferGeometry(),points=new T.BufferAttribute(new Float32Array(triangles*9),3);
  const colors=new Float32Array(points.array.length);
  const c=new T.Color();
  for(let i=0;i<triangles;i++){
    const band=Math.floor((i-birds*4)/2)%steps;
    c.setHex(i<birds*4?0x54616b:band===2||band===3?white:0xcf502d);
    for(let j=0;j<3;j++)c.toArray(colors,i*9+j*3);
  }
  geom.setAttribute('color',new T.BufferAttribute(colors,3));
  geom.setAttribute('position',points.setUsage(T.DynamicDrawUsage));
  const mesh=new T.Mesh(geom,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  mesh.frustumCulled=false;mesh.name='海鸥与风向标';mesh.layers.set(1);scene.add(mesh);
  const poles=new Model();
  for(const [x,z] of flags)poles.box(steel,x,3.4,z,.085,6.8,.085);
  addBatch(scene,poles,'旗杆',new T.MeshBasicMaterial({vertexColors:true})).layers.set(1);
  return (time,details)=>{
    mesh.visible=details;
    if(!details)return;
    let index=0;
    function vertex(x,y,z){points.setXYZ(index++,x,y,z);}
    for(let i=0;i<birds;i++){
      const phase=time*.095+i*.51;
      const x=Math.sin(phase)*28+i*1.32,y=15+4*Math.sin(i*9.31+time*.28),z=36+7*Math.cos(phase);
      const flap=Math.sin(6*time+i*3)*.31*(.5+.5*Math.cos(phase));
      for(const s of [-1,1]){
        vertex(x,y,z);vertex(x+s*.36,y+.16+flap*.32,z-.1);vertex(x,y,z+.22);
        vertex(x+s*.36,y+.16+flap*.32,z-.1);vertex(x+s*.83,y+flap,z+.15);vertex(x,y,z+.22);
      }
    }
    for(const [x,z] of flags){
      let a=0,b=0;
      for(let i=1;i<=steps;i++){
        const t=i/steps,u=(i-1)/steps,py=t*(.1*Math.sin(i*.67-4*time)-.15);
        const pz=.14*t*Math.cos(i*.9-6*time+z);
        vertex(x-1.73*u,6.74+a,z+b);vertex(x-1.73*t,6.74+py,z+pz);vertex(x-1.73*t,5.9+py,z+pz);
        vertex(x-1.73*u,6.74+a,z+b);vertex(x-1.73*t,5.9+py,z+pz);vertex(x-1.73*u,5.9+a,z+b);
        a=py;b=pz;
      }
    }
    points.needsUpdate=true;
  };
}

export function buildHarbor(scene,renderer){
  const seconds={value:0};
  const uniforms={seconds,sunDir:{value:sunlight},weather:{value:weatherMap()}};
  const dome=dawn(scene,uniforms);
  const {sun,rebind,configure}=harborLight(scene,dome);
  rebind(renderer);
  const flecks=paintedSheet(256,256,(ctx,rng)=>{
    ctx.fillStyle='#ecebe6';ctx.fillRect(0,0,256,256);
    for(let i=0;i<2800;i++){
      ctx.fillStyle=i%3?'#24373d16':'#a350233b';
      ctx.fillRect(rng()*256,rng()*256,rng()*2,rng()**5*28);
    }
  });
  flecks.repeat.set(.085,.085);
  const paint=new T.MeshLambertMaterial({vertexColors:true,map:flecks});
  const lamps=new Model();
  shore(scene,paint,lamps);
  const cranes=[-22,22].map(x=>crane(scene,x,35,1,paint,lamps,true));
  for(const x of [-62,62])crane(scene,x,31,.83,paint,lamps,false);
  addBatch(scene,lamps,'港灯',new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
  const {ship,profileMap}=freighter(scene,paint);
  basin(scene,uniforms,profileMap);
  const gust=wind(scene);
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return {
    sun,rebind,weatherTexture:uniforms.weather.value,
    update(game,camera,profile,dt){
      configure(profile);
      if(!reduced)seconds.value+=dt??0;
      const t=seconds.value;
      ship.position.y=.083*Math.sin(.72*t);
      ship.rotation.x=.007*Math.sin(.43*t);
      for(let i=0;i<cranes.length;i++)cranes[i].position.z=43+5.25*Math.sin(.16*t+i*3.2);
      gust(t,profile.details);
    },
  };
}
