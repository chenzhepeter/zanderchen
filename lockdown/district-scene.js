import { Model } from './model.js';
import { worldLight, siteFixtures } from './scenery.js';
import { finish } from './finishes.js';
import { decorate as park } from './park-scene.js';
import { decorate as observatory } from './observatory-scene.js';
import { decorate as hospital } from './hospital-scene.js';
import { decorate as power } from './power-scene.js';
import { decorate as polar, snowMaterial, snowTint } from './polar-scene.js';

const T=globalThis.THREE;
const styles={
  park:{decorate:park,horizon:0xffc598,sky:0x415b94,fog:0xceb3af,light:0xffb66d,
    sun:[-.62,.55,-.78],intensity:2.2,ambient:1.16,ground:0xabb5c3,deck:0xb69881,trim:0x164455,accent:0xe3af5c},
  observatory:{decorate:observatory,horizon:0xffe6c1,sky:0x416798,fog:0xb8cee2,light:0xffdfa3,
    sun:[.68,.62,-.55],intensity:3.3,ambient:1.28,ground:0xc6d4db,deck:0x97afbb,trim:0x314764,accent:0xd47946},
  hospital:{decorate:hospital,horizon:0xf5efdc,sky:0x7db3d9,fog:0xbad6de,light:0xffebbd,
    sun:[-.48,1,.42],intensity:3.05,ambient:1.64,ground:0xd5dfd9,deck:0xe1e4db,trim:0x30616c,accent:0xb88846},
  power:{decorate:power,horizon:0x455f72,sky:0x0c192b,fog:0x506676,light:0x91cfff,
    sun:[.35,1,-.4],intensity:2.7,ambient:1.35,ground:0x8897a2,deck:0x959c9d,trim:0x253643,accent:0xf8a432},
  polar:{decorate:polar,horizon:0xf4fbff,sky:0x629bd1,radius:250,fog:0xe1eff8,light:0xfff0d8,
    sun:[-.27,.51,.91],intensity:4.08,ambient:1.67,ground:0xf3faff,trim:0x293e51,accent:0xffab32},
};

// One directional lookup per pixel. Clouds are part of the sky only.
export function sky(scene,style){
  const dome=new T.Mesh(new T.SphereGeometry(style.radius??126,40,20),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{sun:{value:new T.Vector3(...style.sun).normalize()},zenith:{value:new T.Color(style.sky)},
      horizon:{value:new T.Color(style.horizon)}},
    vertexShader:'varying vec3 ray; void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`
      varying vec3 ray;
      uniform vec3 sun,zenith,horizon;
      float h(vec2 a){return fract(sin(dot(a,vec2(21.653,197.43)))*7624.12);}
      float n(vec2 a){
        vec2 p=floor(a),t=smoothstep(0.,1.,fract(a));
        return mix(mix(h(p),h(p+vec2(1.,0.)),t.x),mix(h(p+vec2(0.,1.)),h(p+1.),t.x),t.y);
      }
      void main(){
        vec3 v=normalize(ray);
        float y=max(0.,v.y),d=max(dot(v,sun),0.);
        vec2 uv=v.xz*vec2(2.1,3.8)/(.13+y);
        float clouds=.57*n(uv)+.28*n(uv*2.1)+.15*n(uv*5.);
        vec3 c=mix(horizon,zenith,smoothstep(-.08,.7,y));
        c=mix(c,horizon*1.24,smoothstep(.42,.78,clouds)*.87);
        c+=horizon*(.68*pow(d,7.)+1.8*pow(d,160.)+10.*smoothstep(.9996,.99986,d));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  dome.renderOrder=3;scene.add(dome);return dome;
}

// All station names, store fronts and directional signs share one atlas.
function signs(scene){
  const labels=[];
  function sign(text,x,y,z,w,h,yaw=0,bg='#162f41',fg='#fff'){
    labels.push({text,x,y,z,w,h,yaw,bg,fg});
  }
  function build(){
    const cols=4,rows=Math.ceil(labels.length/cols),width=512,height=112;
    const canvas=document.createElement('canvas');
    canvas.width=cols*width;canvas.height=height*rows;
    const ctx=canvas.getContext('2d'),points=[],uv=[],idx=[];
    ctx.textAlign='center';ctx.textBaseline='middle';
    labels.forEach(({text,x,y,z,w,h,yaw,bg,fg},i)=>{
      const a=(i%cols)*width,b=Math.floor(i/cols)*height;
      ctx.fillStyle=bg;ctx.fillRect(a,b,width,height);
      ctx.fillStyle=fg;ctx.fillRect(a+13,b+18,6,76);
      ctx.font='bold 62px "PingFang SC",sans-serif';
      ctx.fillText(text,a+width*.505,b+height*.53,width-64);
      const c=Math.cos(yaw),s=Math.sin(yaw);
      for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
        points.push(x+(u-.5)*w*c,y+(v-.5)*h,z-(u-.5)*w*s);
        uv.push((a+3+u*(width-6))/canvas.width,1-(b+3+(1-v)*(height-6))/canvas.height);
      }
      const k=i*4;idx.push(k,k+1,k+2,k,k+2,k+3);
    });
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.setIndex(idx);
    scene.add(new T.Mesh(geometry,new T.MeshBasicMaterial({map,toneMapped:false})));
  }
  return {sign,build};
}

function pavement(scene,map,style,high,ground){
  const y=high?map.UPPER:0,positions=[],colors=[],uv=[],indices=[],tint=new T.Color();
  const isPolar=map.id==='polar';
  const [park,ice,clinic,industrial]=['park','observatory','hospital','power'].map(id=>id===map.id);
  const obstacles=map.SOLIDS.filter(b=>isPolar?b.kind!=='roof'&&b.kind!=='lintel':
    b.kind!=='stringer'&&b.kind!=='rail'&&b.y<=y+.2&&b.y+b.h>y+.28);
  const bins=Array.from({length:Math.ceil(map.BOUNDS.x2)+1},()=>[]);
  for(const b of obstacles){
    const extent=(b.ex??b.w/2)+2;
    for(let i=Math.max(0,Math.floor(b.x-extent));i<=Math.min(bins.length-1,b.x+extent);i++)bins[i].push(b);
  }
  const oak=park&&high;
  const material=isPolar?snowMaterial():!oak&&ground?ground:
    finish(oak?'oak':clinic?'limestone':'concrete',0xffffff,
      industrial||park?.52:.78,oak?3.2:clinic?3.6:5.4);
  material.vertexColors=true;
  const size=material.userData.meters;
  function piece(x1,z1,x2,z2,rise=0){
    const density=isPolar?1:1.6;
    const nx=Math.ceil((x2-x1)*density),nz=Math.ceil((z2-z1)*density);
    for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++){
      const x=x1+(x2-x1)*i/nx,z=z1+(z2-z1)*j/nz+rise*i/nx;
      let dist=2;
      for(const b of bins[Math.floor(x)]){
        const a=x-b.x,v=z-b.z;
        if(Math.abs(v)>(b.ez??b.d/2)+1.8)continue;
        const dx=Math.max(0,Math.abs(b.yaw?a*b.c-v*b.s:a)-b.w/2);
        const dz=Math.max(0,Math.abs(b.yaw?a*b.s+v*b.c:v)-b.d/2);
        dist=Math.min(dist,dx*dx+dz*dz);
      }
      const shade=.42+.58*Math.min(1,Math.sqrt(dist)*.81);
      const weather=Math.sin(x*.81+Math.cos(z*.7))*.04+Math.sin(z*1.7+x*.64)*.025;
      tint.setHex(high?style.deck:style.ground);
      if(ice&&!high){
        const r=Math.hypot(x-51.4,z-31.5);
        if(r>20+weather*19)tint.setHex(0xe6f4ff);
        else if(r<13)tint.setHex(0x92a8bb);
      }
      if(clinic&&!high&&z>26&&z<35)tint.setHex(0xacc9c3);
      if(park&&!high&&z>48+1.4*Math.cos(x*.17))tint.setHex(0xcfa574);
      if(isPolar)snowTint(tint,x,z);
      if(industrial){
        const lit=Math.pow(Math.max(0,Math.cos((x-5)*.52)*.5+.5),3)*Math.pow(Math.cos((z-9)*.15),6);
        tint.r+=lit*.76;tint.g+=lit*.29;tint.b+=lit*.06;
      }
      tint.multiplyScalar(shade*(1+weather)*(high||!map.upperAt(x,z)?1:.8));
      const n=positions.length/3;
      if(i<nx&&j<nz)indices.push(n,n+1,n+nz+1,n+1,n+nz+2,n+nz+1);
      // The 1 m polar grid shares its diagonal and heights with rayTerrain.
      positions.push(x,isPolar?map.groundHeight(x,z):y,z);
      uv.push(x/size,z/size);colors.push(tint.r,tint.g,tint.b);
    }
  }
  for(const b of high?map.SLABS:[map.BOUNDS])piece(b.x1,b.z1,b.x2,b.z2);
  if(high)for(const b of map.bridges)piece(b.x1,b.z1-b.half,b.x2,b.z1+b.half,b.z2-b.z1);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const mesh=new T.Mesh(geometry,material);
  mesh.receiveShadow=true;scene.add(mesh);
  return material;
}

export function structure({map,body,metal,glow,sign},style){
  const H=map.UPPER,{trim,accent}=style;
  for(const b of map.shell){
    // The turbine hall already has full-height perimeter walls.
    if(b.custom||(b.kind==='edge'&&map.id==='power'))continue;
    const {x,y,z,w,h,d,yaw=0}=b;
    const colour=b.color??map.colors[b.kind]??trim;
    // Each exposed face belongs to one material. The observatory wraps
    // its own walls, so only the boundary there needs standard trim.
    const wall=b.kind==='edge'||(b.kind==='wall'&&map.id!=='observatory');
    const base=wall?.21:b.kind==='lintel'?.14:0,cap=wall?.114:0;
    body.box(colour,x,y+(base+h-cap)/2,z,w,h-base-cap,d,0,yaw);
    if(wall){
      // Project across the wall only. The ends meet adjacent door headers.
      const width=w+(w<d?.034:0),depth=d+(w>=d?.034:0);
      metal.box(trim,x,y+base/2,z,width,base,depth,0,yaw);
      metal.box(trim,x,y+h-cap/2,z,width,cap,depth,0,yaw);
    }
    if(b.kind==='lintel'){
      metal.box(accent,x,y+base/2,z,w+.045,base,d+.045,0,yaw);
      glow.box(0xe4f7ff,x,y-.023,z,w*.71,.024,d*.71,0,yaw);
    }
  }
  for(const b of map.SLAB_SOLIDS)body.box(0x778691,b.x,b.y+.115,b.z,b.w,.23,b.d);
  for(const {poly} of map.bridges){
    const shape=new T.Shape(poly.map(([x,z])=>new T.Vector2(x,-z)));
    body.add(new T.ExtrudeGeometry(shape,{depth:.23,bevelEnabled:false}),trim,0,H-.24,0,1,1,1,-Math.PI/2);
  }
  for(const b of map.RAILS){
    const yaw=b.yaw??(b.d>b.w?Math.PI/2:0),l=Math.max(b.w,b.d),n=Math.ceil(l/1.85);
    const c=Math.cos(yaw),s=Math.sin(yaw);
    for(const [dy,h,w,col,length] of [[-.12,.27,.15,trim,l+.04],[.4,.78,.066,trim,l],
        [.72,.046,.092,accent,l+.032],[1.03,.08,.12,accent,l]]){
      metal.box(col,b.x,H+dy,b.z,length,h,w,0,yaw);
    }
    for(let j=0;j<n;j++){
      const u=l*((j+.5)/n-.5);
      metal.box(0x78858b,b.x+u*c,H+.5,b.z-u*s,.074,1,.105,0,yaw);
    }
  }
  for(const r of map.ROUTES){
    const {dx,dz,width:w,length:l}=r,run=l/r.steps.length;
    const yaw=Math.atan2(-dx,-dz);
    for(const [i,step] of r.steps.entries()){
      const {x,z,h}=step;
      const tread=.058;
      body.box(trim,x,(h-tread)/2,z,step.w,h-tread,step.d);
      metal.box(0x97a3a5,x,h-tread/2,z,step.w,tread,step.d);
      const edge=run*.5-.036;
      metal.box(i%5?0x424d52:accent,x-edge*dx,h+.006,z-edge*dz,w,.012,.06,0,yaw);
      if(i%3===0)for(const s of [-1,1]){
        const f=s*(w/2-.25);
        glow.box(0xffe6b3,x+dz*f-dx*run*.505,h-.092,z-dx*f-dz*run*.505,.31,.039,.018,0,yaw);
      }
    }
    for(const side of [-1,1]){
      const [x,z]=r.at(.5,side*w/2);
      const length=Math.hypot(l,H),slope=Math.atan2(H,l);
      for(const [dy,h,thickness,tint] of [[.46,.94,.13,trim],[.99,.083,.17,accent]]){
        if(dx)metal.box(tint,x,H/2+dy,z,length,h,thickness,0,0,dx*slope);
        else metal.box(tint,x,H/2+dy,z,thickness,h,length,-dz*slope);
      }
      for(let i=0;i<=6;i++){
        const [u,v]=r.at(i/6,side*w/2);
        metal.box(trim,u,H*i/6+.52,v,.15,1.04,.15);
      }
    }
    // Flush sign below the top landing, clear of the player's head.
    const [x,z]=r.at(1);
    sign(r.tag+'   '+r.name,x+dx*.036,H-.59,z+dz*.036,w-.2,.72,yaw+Math.PI);
    body.box(trim,x,H-.59,z,w,.76,.036,0,yaw);
  }
}

export function buildDistrict(scene,renderer,map){
  const style=styles[map.id],{x2:w,z2:d}=map.BOUNDS;
  const dome=sky(scene,style);
  const isPolar=map.id==='polar';
  scene.fog=new T.FogExp2(style.fog,isPolar?.0114:map.id==='power'?.014:.0105);
  const sun=new T.DirectionalLight(style.light,style.intensity);
  sun.target.position.set(w/2,2,d/2);
  sun.position.set(...style.sun).normalize().multiplyScalar(isPolar?128:92).add(sun.target.position);
  const span=Math.hypot(w,d)*.51;
  Object.assign(sun.shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:1,far:isPolar?248:193});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.autoUpdate=false;sun.shadow.normalBias=.052;sun.shadow.bias=-.00009;
  scene.add(sun,sun.target,new T.HemisphereLight(isPolar?0xb7d9ff:0xe3f2ff,isPolar?0x9bb6c6:0xafa18b,style.ambient));
  const ground=pavement(scene,map,style,false);
  if(!isPolar)pavement(scene,map,style,true,ground);
  const {sign,build}=signs(scene);
  const ctx={map,scene,sign,body:new Model(),metal:new Model(),glow:new Model()};
  structure(ctx,style);
  const weather=style.decorate(ctx);
  build();
  for(const key of ['body','metal','glow']){
    const mat=key==='glow'?new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}):
      new T.MeshStandardMaterial({vertexColors:true,roughness:key==='metal'?.46:.8,metalness:key==='metal'?.48:.06});
    const geometry=ctx[key].geometry();
    if(key==='body'){
      // World-space grain stays continuous across adjoining wall sections.
      // Sample the existing ground normal texture without tinting painted walls.
      const {position,normal,uv}=geometry.attributes;
      for(let i=0;i<position.count;i++){
        const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
        const vertical=Math.abs(normal.getY(i))<.65;
        uv.setXY(i,(vertical&&Math.abs(normal.getX(i))>.7?z:x)/3.6,(vertical?y:z)/3.6);
      }
      mat.normalMap=ground.normalMap;mat.normalScale.setScalar(.27);
    }
    const mesh=new T.Mesh(geometry,mat);
    mesh.castShadow=mesh.receiveShadow=key!=='glow';
    scene.add(mesh);
  }
  const fixtures=isPolar?null:siteFixtures(scene,[]);
  let reflection,lastSize=-1;
  function rebind(next){
    renderer=next;reflection?.dispose();reflection=worldLight(renderer,scene);
    scene.environmentIntensity=map.id==='power'?.53:.41;
    sun.shadow.map?.dispose();sun.shadow.map=null;lastSize=-1;
  }
  rebind(renderer);
  return {rebind,update(game,camera,profile,time=game.time,reduced=false){
    const size=profile.shadows?profile.shadowSize:0;
    if(lastSize!==size){
      lastSize=size;sun.shadow.map?.dispose();sun.shadow.map=null;
      sun.castShadow=!!size;sun.intensity=style.intensity*(size?1:.56);
      if(size)sun.shadow.mapSize.set(size,size);
      sun.shadow.needsUpdate=!!size;
    }
    if(sun.shadow.needsUpdate)renderer.shadowMap.needsUpdate=true;
    dome.position.copy(camera.position);fixtures?.(game);
    if(isPolar)weather(time,reduced,profile);
  }};
}
