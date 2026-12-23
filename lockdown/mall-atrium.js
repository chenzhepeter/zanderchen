import { Model } from './model.js';
import { worldLight } from './scenery.js';
import { sky } from './district-scene.js';
import { buildMall } from './mall-scene.js';
import { controlRing } from './control-view.js';

const T=globalThis.THREE;
const tau=2*Math.PI;
const brass=0xd49c4b,bronze=0x83562f,cream=0xead7b1;
function batch(parent,model,options={},shadow=false){
  const mesh=new T.Mesh(model.geometry(),new T.MeshStandardMaterial({vertexColors:true,...options}));
  mesh.receiveShadow=true;
  mesh.castShadow=shadow;
  parent.add(mesh);
  return mesh;
}

// All ribs, collars and glazing bars are baked into one mesh. Leave the
// panes open to the procedural sky to avoid sorting layers of glass.
function skylight(parent){
  const frame=new Model();
  const collar=(r,y,t,color)=>frame.add(new T.TorusGeometry(r,t,6,96),color,0,y,0,1,1,1,Math.PI/2);
  const arch=(radius)=>11+7.5*Math.sqrt(Math.max(0,1-(radius/18)**2));
  for(const [r,y,t,c] of [[18,10.94,.27,bronze],[17.7,10.81,.15,brass],[17.56,11.05,.062,cream],
    [2.52,18.42,.17,brass],[1.92,18.44,.07,bronze],[.92,18.47,.12,brass]])collar(r,y,t,c);
  for(const r of [6.2,10.8,14.4,16.6,17.75])collar(r,arch(r),.074,bronze);
  const meridian=[];
  for(let j=0;j<=24;j++){
    const theta=.14+(Math.PI/2-.14)*j/24;
    meridian.push(new T.Vector3(Math.sin(theta)*18,11+Math.cos(theta)*7.5,0));
  }
  const curve=new T.CatmullRomCurve3(meridian);
  const major=new T.TubeGeometry(curve,24,.148,6),minor=new T.TubeGeometry(curve,24,.066,5);
  for(let i=0;i<32;i++){
    const a=i*tau/32,c=Math.cos(a),s=-Math.sin(a);
    frame.add(i%2?minor:major,i%2?bronze:brass,0,0,0,1,1,1,0,a);
    if(i%2)continue;
    frame.box(brass,1.68*c,18.43,1.68*s,1.44,.08,.09,0,a);
    frame.box(cream,17.91*c,10.92,17.91*s,.71,.71,.51,0,a);
  }
  frame.ball(0xefba62,0,18.46,0,.85,.19,.85);
  batch(parent,frame,{metalness:.55,roughness:.32},true);
  const glass=new T.Mesh(new T.SphereGeometry(1,64,24,0,tau,0,Math.PI/2),
    new T.MeshBasicMaterial({color:0xa9dffa,transparent:true,opacity:.135,depthWrite:false,side:T.BackSide}));
  glass.scale.set(18,7.5,18);glass.position.y=11;parent.add(glass);
}

// The dial is inlaid into the floor. Its facets use different metals to
// show the direction of the light, even at low shadow resolution.
function dial(parent){
  const pattern=new Model();
  for(const r of [5.57,5.76,9.97,10.24]){
    pattern.add(new T.RingGeometry(r-.056,r,128),bronze,0,.009,0,1,1,1,-Math.PI/2);
  }
  for(let i=0;i<32;i++){
    const a=i*tau/32,L=i%2?7.66:i%4?9.02:9.82;
    const t=i%2?.36:.52;
    for(const side of [-1,1]){
      const g=new T.BufferGeometry();
      const v=[5.8,0,0,L,0,0,5.8,0,side*t];
      g.setAttribute('position',new T.Float32BufferAttribute(v,3));
      g.setIndex(side===1?[0,2,1]:[0,1,2]);g.computeVertexNormals();
      pattern.add(g,side===1?0xe7b555:0xa37232,0,.009,0,1,1,1,0,a);
    }
    pattern.box(0xb97d3d,10.61*Math.cos(a),.006,-10.61*Math.sin(a),.44,.01,.06,0,a);
  }
  batch(parent,pattern,{metalness:.43,roughness:.33});
}

// Planar burst and scattered sunlight. The actual directional shadow map
// resolves railings and props. The baked mask keeps the long spokes soft.
function sunlight(parent){
  const paper=document.createElement('canvas');
  paper.width=paper.height=768;
  const c=paper.getContext('2d');
  c.translate(384,384);
  const light=c.createRadialGradient(0,0,0,0,0,380);
  light.addColorStop(0,'#ffdb9c');light.addColorStop(.69,'#ffe0a9e5');light.addColorStop(1,'#ffdb8900');
  c.fillStyle=light;c.fillRect(-384,-384,768,768);
  c.globalCompositeOperation='destination-out';
  c.strokeStyle='#ffffffee';
  for(let j=0;j<32;j++){
    c.rotate(tau/32);c.lineWidth=j%2?4:8;
    c.beginPath();c.moveTo(47,0);c.lineTo(380,0);c.stroke();
  }
  for(const r of [47,124,216,288,332]){
    c.lineWidth=r===47?10:4;
    c.beginPath();c.arc(0,0,r,0,tau);c.stroke();
  }
  const texture=new T.CanvasTexture(paper);
  texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  const pool=new T.Mesh(new T.PlaneGeometry(38.4,38.4),new T.MeshBasicMaterial({
    map:texture,transparent:true,blending:T.AdditiveBlending,depthWrite:false,opacity:.14,toneMapped:false}));
  pool.rotation.x=-Math.PI/2;pool.position.set(3.25,.014,2.8);parent.add(pool);
}

// The lip follows the outer radius of the collision hull. The jets share
// a clock with their ripples.
function fountain(parent){
  const stone=new Model(),metal=new Model(),streams=new Model();
  const ring=(r,y,t,c)=>metal.add(new T.TorusGeometry(r,t,6,96),c,0,y,0,1,1,1,Math.PI/2);
  stone.add(new T.CylinderGeometry(5.31,5.36,.68,96),cream,0,.34,0,1,1,1);
  stone.add(new T.TorusGeometry(5.105,.29,8,96),0xffefd3,0,.699,0,1,1,.41,Math.PI/2);
  for(const [r,y,t,col] of [[5.36,.064,.061,bronze],[5.325,.19,.037,brass],[5.33,.6,.068,brass],
    [5.346,.705,.041,brass],[4.83,.688,.042,brass],[.66,.755,.093,brass]])ring(r,y,t,col);
  for(let j=0;j<48;j++){
    const a=j*tau/48;
    metal.box(bronze,5.34*Math.sin(a),.376,5.34*Math.cos(a),.015,.32,.018,0,a);
  }
  const beads=[];
  for(let j=0;j<16;j++){
    const a=j*tau/16,s=Math.sin(a),c=Math.cos(a);
    metal.tube(brass,s*4.19,.74,c*4.19,.097,.12,.097);
    const height=j%2?1.18:1.89;
    const arc=new T.QuadraticBezierCurve3(new T.Vector3(0,.788,4.19),new T.Vector3(0,.8+height*2,2.98),new T.Vector3(0,.68,.72));
    streams.add(new T.TubeGeometry(arc,22,.028,5),0xc9f4ff,0,0,0,1,1,1,0,a);
    for(let k=0;k<11;k++){
      const u=(k+.55)/11,v=arc.getPoint(u);
      beads.push(s*v.z,v.y,c*v.z);
    }
  }
  batch(parent,stone,{roughness:.46},true);
  batch(parent,metal,{metalness:.62,roughness:.25});
  const jets=new T.Mesh(streams.geometry(),new T.MeshBasicMaterial({color:0xe0faff,transparent:true,opacity:.63,depthWrite:false}));
  parent.add(jets);
  const points=new T.BufferGeometry();
  points.setAttribute('position',new T.Float32BufferAttribute(beads,3));
  const droplets=new T.Points(points,new T.PointsMaterial({color:0xeaffff,size:.073,transparent:true,opacity:.94,depthWrite:false}));
  parent.add(droplets);
  const time={value:0};
  const water=new T.Mesh(new T.CircleGeometry(4.845,96),new T.ShaderMaterial({
    uniforms:{time},
    vertexShader:'varying vec2 p; void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`
      varying vec2 p;
      uniform float time;
      void main(){
        float r=length(p),t=time;
        float a=sin(p.x*13.+p.y*4.+t*2.)*.5+sin(p.y*20.-p.x*9.-t*1.7)*.5;
        float wave=sin(r*18.-t*5.+a*3.);
        float glint=smoothstep(.76,1.,wave*a);
        float foam=exp(-abs(r-.72)*3.)*(.45+.31*a);
        vec3 col=mix(vec3(.028,.21,.22),vec3(.086,.49,.51),.5+.32*a+.18*wave);
        col*=.62+.38*smoothstep(0.,.4,4.83-r);
        gl_FragColor=vec4(col+vec3(foam+glint*.74),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  water.rotation.x=-Math.PI/2;water.position.y=.703;parent.add(water);
  return (now,reduced,profile)=>{
    time.value=reduced?0:now;
    droplets.visible=profile.details&&!reduced;
    if(!droplets.visible)return;
    const pos=points.attributes.position;
    for(let i=0;i<pos.count;i++){
      const k=(now*1.18+i*.618)%1;
      pos.setY(i,beads[i*3+1]+.092*Math.sin(k*tau+i*7)-.29*k*k);
    }
    pos.needsUpdate=true;
  };
}

export function buildGalleria(scene,renderer,map){
  const sunVector=[-.24,1,-.22];
  const dome=sky(scene,{horizon:0xfff6db,sky:0x3987cb,sun:sunVector});
  scene.fog=new T.FogExp2(0xcfbfac,.008);
  const sun=new T.DirectionalLight(0xffe2b7,2.55);
  sun.target.position.set(66,0,42);
  sun.position.set(...sunVector).multiplyScalar(86).add(sun.target.position);
  Object.assign(sun.shadow.camera,{left:-68,right:68,top:68,bottom:-68,near:8,far:161});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.autoUpdate=false;sun.shadow.normalBias=.044;sun.shadow.bias=-.000095;
  scene.add(sun,sun.target,new T.HemisphereLight(0xf7f4ff,0xc7aa8c,1.44));
  buildMall(scene,map);
  const center=new T.Group();center.position.set(66,0,42);scene.add(center);
  skylight(center);dial(center);sunlight(center);
  const flow=fountain(center),zone=controlRing(scene);
  let reflection,lastSize=-1;
  function rebind(next){
    renderer=next;reflection?.dispose();reflection=worldLight(renderer,scene);
    scene.environmentIntensity=.49;
    sun.shadow.map?.dispose();sun.shadow.map=null;lastSize=-1;
  }
  rebind(renderer);
  return {rebind,update(game,camera,profile,time,reduced){
    const size=profile.shadows?profile.shadowSize:0;
    if(lastSize!==size){
      lastSize=size;sun.shadow.map?.dispose();sun.shadow.map=null;
      sun.castShadow=!!size;sun.intensity=size?2.55:1.32;
      if(size)sun.shadow.mapSize.set(size,size);
      sun.shadow.needsUpdate=!!size;
    }
    if(sun.shadow.needsUpdate)renderer.shadowMap.needsUpdate=true;
    dome.position.copy(camera.position);
    flow(time,reduced,profile);
    zone(game,time,reduced);
  }};
}
