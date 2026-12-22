import { UPPER, SOLIDS, SLABS, ROUTES } from './port.js';
import { Model } from './model.js';
import { textureURL } from './finishes.js';

const T=globalThis.THREE;
export const paint=[0xaa4b32,0x295967,0x465971,0x864232,0xb38846,0x466e65,0xd0d5c9];
export const tint=(b,i)=>b.kind==='reefer'?paint.at(-1):b.kind==='tunnel'?0xb43423:paint[(i*5+Math.round(Math.abs(b.x)))%6];
function randomSource(seed){
  return ()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
}
function sheet(w,h){
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  return canvas.getContext('2d');
}
function texture(ctx){
  const t=new T.CanvasTexture(ctx.canvas);
  t.colorSpace=T.SRGBColorSpace;
  t.anisotropy=4;
  return t;
}

// A repeating grain on small metalwork, independent of the larger markings.
export function speckle(ctx,noise,seed=862){
  const {width:w,height:h}=ctx.canvas;
  const rng=randomSource(seed),pixels=ctx.getImageData(0,0,w,h),data=pixels.data;
  for(let i=0;i<data.length;i+=4){
    const offset=(rng()+rng()-1)*noise;
    for(let j=0;j<3;j++)data[i+j]+=offset;
  }
  ctx.putImageData(pixels,0,0);
}
export function metal(){
  const c=sheet(128,128);
  c.fillStyle='#e6e6e6';c.fillRect(0,0,128,128);
  speckle(c,22);
  const t=texture(c);t.wrapS=t.wrapT=T.RepeatWrapping;
  return t;
}

// Each colour has one baked weathered skin. The recessed ribs, corner
// castings, ends, rods and door seals have their own geometry.
export function containerSkin(tone){
  const c=sheet(1024,512),rand=randomSource(tone),cold=tone===paint.at(-1);
  c.fillStyle='#'+tone.toString(16).padStart(6,'0');c.fillRect(0,0,1024,512);
  const shade=c.createLinearGradient(0,0,0,384);
  shade.addColorStop(0,'#070f1e65');shade.addColorStop(.14,'#fff5df20');
  shade.addColorStop(.65,'#26394e0d');shade.addColorStop(1,'#10182280');
  c.fillStyle=shade;c.fillRect(0,0,1024,384);
  const accent=cold?'#1f5a6d':'#efe5c9';
  c.fillStyle=accent;c.globalAlpha=.87;
  c.font='bold 30px monospace';
  c.fillText('THCU '+(197200+tone%712998)+'  7',51,68);
  c.font='bold 21px monospace';c.fillText('45G1',51,96);
  c.fillRect(61,277,13,31);c.fillRect(80,277,13,31);c.fillRect(99,277,13,31);
  c.fillRect(825,63,140,3);c.fillRect(825,105,140,3);
  c.font='bold 22px monospace';c.fillText(cold?'REEFER':'TARE  3.8T',828,93);
  c.globalAlpha=.78;c.font='italic 900 85px Arial, sans-serif';
  const label=cold?'NORTH COLD':tone===0xb43423?'THRU   07':tone%3===0?'ORBITAL':'TIDELINK';
  c.fillText(label,326,235,610);
  for(let i=0;i<3;i++){
    c.beginPath();c.moveTo(180+i*41,171);c.lineTo(227+i*41,205);
    c.lineTo(180+i*41,238);c.lineTo(204+i*41,205);c.fill();
  }
  c.globalAlpha=1;
  for(let i=0;i<1024;i+=32){
    const band=c.createLinearGradient(i,0,i+32,0);
    for(const [p,col] of [[0,'#08142435'],[.15,'#08142447'],[.29,'#fffdda41'],[.72,'#fffdda16'],[.86,'#0d192a66'],[1,'#08142432']])band.addColorStop(p,col);
    c.fillStyle=band;c.fillRect(i,0,32,384);
  }
  for(let i=0;i<340;i++){
    const x=rand()*1024,y=rand()**3*343,n=3+rand()*10;
    c.fillStyle=rand()<.56?'#441c132a':'#f4dcb320';
    c.fillRect(x,y,n,1+rand()*2);
    c.fillStyle='#2c211818';c.fillRect(x,y,rand()*4,rand()*90);
    if(i%3===0){
      c.fillStyle='#451f1696';c.fillRect(x,y,n*.54,rand()*3);
      c.fillStyle='#b4643588';c.fillRect(x,y+3,n*.44,rand()*3);
    }
  }
  // Reserve an unlettered strip for flat roofs and end panels.
  for(let i=0;i<128;i++){
    c.fillStyle=i%3?'#101d290d':'#ffe5b809';
    c.fillRect(0,384+i,1024,1);
  }
  speckle(c,26,tone);
  const t=texture(c);
  return new T.MeshStandardMaterial({map:t,metalness:.31,roughness:.51});
}

// One static RGB map stores occlusion, exposed pavement and lane paint.
// Every dry area also masks the rain and wavelets, including walk-throughs.
function groundMask(){
  const c=sheet(1280,896),rng=randomSource(737);
  c.scale(16,16);c.translate(40,28);
  c.fillStyle='#ffff00';c.fillRect(-40,-28,80,56);
  c.strokeStyle='#ffffff';c.lineWidth=.11;
  for(const z of [-21.7,-17.1,-2.34,2.34,18.5,23.6,26.9]){
    c.beginPath();c.moveTo(-40,z);c.lineTo(40,z);c.stroke();
  }
  c.setLineDash([1.75,1.75]);
  for(const z of [-19.5,0,21]){
    c.beginPath();c.moveTo(-40,z);c.lineTo(40,z);c.stroke();
  }
  c.setLineDash([]);
  c.fillStyle='#ffffff';
  for(const x of [-32,-20,6,29]){
    for(let i=0;i<6;i++)c.fillRect(x,-2+i*.7,.36,.4);
  }
  c.globalCompositeOperation='multiply';
  // Scuff the surface without affecting rain exposure or paint coverage.
  for(const s of [-1,1])for(const j of [-.085,.085]){
    const off=s*.91+j;
    c.strokeStyle='#c8ffff';c.lineWidth=.13;
    c.beginPath();c.moveTo(-40,off);c.lineTo(-30,off);
    c.bezierCurveTo(-19,off,-29+off,21-off,-14,21-off);
    c.lineTo(36,21-off);c.stroke();
    c.beginPath();c.moveTo(6+off,-26);c.lineTo(6+off,-14);
    c.bezierCurveTo(6+off,-8,10,off,16,off);c.lineTo(40,off);c.stroke();
  }
  for(const b of SOLIDS){
    if(b.y>.25||b.kind==='rail')continue;
    c.fillStyle='#a6ffff';c.shadowColor='#51ffff';c.shadowBlur=16;
    c.fillRect(b.x-b.w/2,b.z-b.d/2,b.w,b.d);
  }
  c.shadowBlur=0;
  for(const b of SOLIDS){
    if(b.kind!=='roof'&&!(b.kind==='tunnel'&&b.y>2))continue;
    c.fillStyle='#aa00ff';c.fillRect(b.x-b.w/2,b.z-b.d/2,b.w,b.d);
  }
  for(const r of [...SLABS,...ROUTES]){
    c.fillStyle='#bf00ff';c.fillRect(r.x1,r.z1,r.x2-r.x1,r.z2-r.z1);
  }
  for(let i=0;i<6200;i++){
    c.fillStyle=i%3?'#ffffff':'#eaee66';
    c.fillRect(rng()*80-40,rng()*56-28,rng()*.52,.06);
  }
  const map=new T.CanvasTexture(c.canvas);map.anisotropy=4;
  return map;
}

// Only render simplified, stationary silhouettes into a tiny reflection map.
// Reproject the last image from its original camera between samples.
function mirror(){
  const proxy=new T.Scene(),cam=new T.PerspectiveCamera(),view=new T.Vector3(),matrix=new T.Matrix4();
  const target=new T.WebGLRenderTarget(448,256,{depthBuffer:true});
  const model=new Model();
  proxy.background=new T.Color(0x9eb6c6);
  proxy.fog=new T.FogExp2(0xc9c6b9,.034);
  SOLIDS.forEach((b,i)=>{
    if(b.kind==='glass'||b.kind==='rail')return;
    const color=['container','reefer','tunnel'].includes(b.kind)?tint(b,i):0x394453;
    model.box(color,b.x,b.y+b.h*.5,b.z,b.w,b.h,b.d);
  });
  for(const r of SLABS)model.box(0x39495a,(r.x1+r.x2)/2,UPPER-.14,(r.z1+r.z2)/2,r.x2-r.x1,.28,r.z2-r.z1);
  for(const r of ROUTES)model.box(0x475464,(r.x1+r.x2)/2,1.8,(r.z1+r.z2)/2,r.x2-r.x1,.45,r.z2-r.z1,.45);
  proxy.add(new T.Mesh(model.geometry(),new T.MeshBasicMaterial({vertexColors:true})));
  let last=-Infinity;
  return {
    target,matrix,
    reset(){last=-Infinity;target.dispose();},
    draw(renderer,camera,time){
      if(time>=last&&time-last<.065&&Math.hypot(cam.position.x-camera.position.x,cam.position.y+camera.position.y,cam.position.z-camera.position.z)<.55)return;
      last=time;
      cam.projectionMatrix.copy(camera.projectionMatrix);
      cam.position.copy(camera.position);cam.position.y*=-1;
      camera.getWorldDirection(view);view.y*=-1;
      cam.lookAt(view.add(cam.position));cam.updateMatrixWorld();
      matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
      const prev=renderer.getRenderTarget();
      renderer.setRenderTarget(target);renderer.render(proxy,cam);renderer.setRenderTarget(prev);
    }
  };
}

export function wetYard(scene,weatherTexture){
  const reflection=mirror(),mask=groundMask();
  const grain=new T.TextureLoader().load(textureURL('concrete'));
  grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.anisotropy=4;
  const uniforms={uMask:{value:mask},uGrain:{value:grain},uWeather:{value:weatherTexture},uClock:{value:0},uMirror:{value:reflection.target.texture},
    uProject:{value:reflection.matrix},uGloss:{value:1},uRain:{value:1}};
  const mat=new T.MeshStandardMaterial({roughness:.68,metalness:0});
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader='varying vec3 yardP;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nyardP=(modelMatrix * vec4(position,1.)).xyz;');
    shader.fragmentShader=`
      varying vec3 yardP;
      uniform sampler2D uMask,uGrain,uWeather,uMirror;
      uniform float uClock,uGloss,uRain;
      uniform mat4 uProject;
      float hash2(vec2 p){return fract(sin(dot(p,vec2(23.12,43.11)))*743.121);}
    `+shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 xz=yardP.xz;
      vec3 marks=texture2D(uMask,vec2(xz.x/80.+.5,.5-xz.y/56.)).rgb;
      float detail=texture2D(uGrain,xz*.28).r;
      float field=texture2D(uGrain,xz*.051).g;
      // Fixed world-space noise at two coarse mip levels. Concrete grains
      // affect only the albedo, never the outline or gloss of a puddle.
      float basin=textureLod(uWeather,xz*vec2(.029,.037)+vec2(.25,0.),3.).r;
      float edgeNoise=textureLod(uWeather,xz.yx*vec2(.061,.051)+vec2(-.12,.24),2.).r;
      float wet=marks.g*smoothstep(.455,.715,mix(basin,edgeNoise,.22));
      float paint=marks.b*smoothstep(.24,.56,detail);
      vec3 tar=vec3(.103,.119,.128)*(.23+detail*1.44)*(.42+field);
      vec3 marking=mix(vec3(.72,.39,.082),vec3(.76,.74,.62),step(23.,xz.y));
      diffuseColor.rgb=mix(tar,marking,paint*.88)*marks.r*(1.-wet*.21);
    `).replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(.68,.46,wet);')
      .replace('#include <aomap_fragment>',`
      #include <aomap_fragment>
      // Roll off the low morning sun on the pavement, preserving its hue.
      vec3 sunSpec=reflectedLight.directSpecular;
      reflectedLight.directSpecular/=1.+4.*max(max(sunSpec.r,sunSpec.g),sunSpec.b);
    `)
      .replace('#include <opaque_fragment>',`
      if(uGloss>0.){
      vec4 tc=uProject*vec4(yardP,1.);
      vec2 coord=tc.xy/max(tc.w,.01)*.5+.5;
      vec2 ringUV=xz*1.68;
      float h=hash2(floor(ringUV)),age=fract(uClock*1.05+h*9.);
      vec2 delta=fract(ringUV)-vec2(.25+.5*h,.65-.38*h);
      float resolved=1.-smoothstep(.019,.070,length(fwidth(ringUV)));
      float ripple=(1.-smoothstep(.0,.024,abs(length(delta)-age*.41)))*(1.-age)*step(.48,h)*uRain*resolved;
      vec2 warp=vec2(detail-.56,field-.55)*.014+delta*ripple*.032;
      vec2 edge=smoothstep(vec2(0.),vec2(.075),min(coord,1.-coord));
      vec3 refl=texture2D(uMirror,clamp(coord+warp,0.,1.)).rgb;
      float glancing=1.-abs(normalize(cameraPosition-yardP).y);
      float reflectivity=wet*edge.x*edge.y*(.045+glancing*glancing*.18);
      outgoingLight=mix(outgoingLight,marks.r*refl,reflectivity)+vec3(wet*ripple*.024);
      }
      #include <opaque_fragment>
    `);
  };
  const floor=new T.Mesh(new T.PlaneGeometry(80,56).rotateX(-Math.PI/2),mat);
  floor.receiveShadow=true;scene.add(floor);
  return {
    mask,
    update(renderer,camera,profile,time,reduced){
      uniforms.uClock.value=reduced?0:time;
      uniforms.uGloss.value=profile.details?1:0;
      uniforms.uRain.value=!reduced&&profile.details?1:0;
      if(profile.details)reflection.draw(renderer,camera,time);
    },
    reset:reflection.reset
  };
}
