// Station lighting is static except for the small fires and airborne motes.
// Bake the light pools once so their count has no effect on fragment cost.
import { UPPER } from './metro.js';
import { STRIPS, SHAFTS, BEACONS } from './metro-hall.js';
import { PLATFORM_LIGHTS } from './metro-platform.js';

const T=globalThis.THREE;
export const FIRES=[[11.6,21.5,0,.75],[18.3,29.5,0,.84],[31,14.4,0,.95],
  [36.7,27.5,0,.6],[41,46,0,.52],[52.7,25.3,0,.84],[64.6,28.4,0,.58],
  [82.6,34.3,0,.72],[95.6,11.6,0,.61],[107,22,0,.92],[80,25.2,UPPER,.63],[102.4,37,UPPER,.9]];
const western=[[5,16],[21,16],[37,16],[13,30],[37,30],[5,48.5],[23,48.5],[41,48.5]];
const work=[[7,33],[24,33],[40,33],[14,48.5],[32,48.5],[13,39.5],[28,39.5]];
// [x,z,falloff radius,linear RGB]. Window light enters at a slight angle.
const lighting=[0,UPPER].map(y=>[
  ...(y?STRIPS:PLATFORM_LIGHTS).filter(l=>l[2]).map(([x,z])=>[x,z,5.3,.5,1.09,1.27]),
  ...SHAFTS.map(([x,z])=>[x-(y?1:2.3),z+1,6.75,1.8,4.3,5.2]),
  ...(y?BEACONS:work).map(([x,z])=>[x,z,4.3,2,.73,.16]),
  ...FIRES.filter(f=>f[2]===y).map(([x,z,,r])=>[x,z,5*r,9,2.25,.18]),
  ...(y?[]:[
    ...western.map(([x,z])=>[x,z,5,.54,1.47,1.9]),
    ...[[10.5,15.8],[26.5,30]].map(([x,z])=>[x,z,5,2.7,6,7.9]),
    ...[49.5,58.5,66.5,75.5,83.5,92.5].map(x=>[x,18.5,4.3,.81,1.44,1.64]),
    [44,18.5,4,3,1.7,.52],
  ]),
]);
// Pre-bin by x before touching the vertex buffers.
const bins=lighting.map(lights=>Array.from({length:121},(_,i)=>lights.filter(([x,,r])=>Math.abs(x-i)<r+1)));
const tint=new T.Color();
export function lightAt(x,z,high=false){
  let r=.38,g=.49,b=.58;
  for(const [u,v,w,cr,cg,cb] of bins[+high][Math.max(0,Math.min(120,Math.floor(x)))]){
    const l=1-((x-u)**2+(z-v)**2)/(w*w);
    if(l<=0)continue;
    const k=l*l;
    r+=k*cr;g+=k*cg;b+=k*cb;
  }
  return tint.setRGB(r,g,b);
}

export function bakeStructure(group){
  group.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.material.isMeshStandardMaterial)return;
    const {position:p,color:c}=mesh.geometry.attributes;
    if(!c)return;
    for(let i=0;i<p.count;i++){
      const y=p.getY(i),v=lightAt(p.getX(i),p.getZ(i));
      const shade=y<.19?.57:y>3.4?.66:1;
      c.setXYZ(i,c.getX(i)*(.52+.5*v.r)*shade,c.getY(i)*(.54+.51*v.g)*shade,
        c.getZ(i)*(.53+.52*v.b)*shade);
    }
  });
}

// Crossed, translucent light volumes with soft edges at the collapsed bridges.
function daylight(scene){
  const p=[],colors=[],faces=[];
  for(const [x,z] of SHAFTS)for(const angle of [0,1.57,2.4]){
    for(const [offset,width,a] of [[0,3.25,.085],[-1.95,.53,.077],[1.24,.23,.105]]){
      const k=p.length/3;
      for(const t of [0,.46,1]){
        for(const side of [-1,0,1]){
          const u=(offset+side*width)*(1.4-t*.4);
          p.push(x+u*Math.cos(angle)-2.3*(1-t),.12+t*9.53,z+u*Math.sin(angle)+1-t);
          colors.push(.41,.83,1,side?0:a*(.12+t));
        }
      }
      for(const j of [0,1,3,4])faces.push(k+j,k+j+1,k+j+3,k+j+1,k+j+4,k+j+3);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,4));g.setIndex(faces);
  const shafts=new T.Mesh(g,new T.MeshBasicMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
    forceSinglePass:true,vertexColors:true,toneMapped:false,blending:T.AdditiveBlending}));
  shafts.layers.set(1);scene.add(shafts);
  return shafts;
}

// Four offset tongues and a halo per source share one camera-facing batch.
// The shader uses local coordinates so fire size is stable as players move.
function embers(scene,clock){
  const p=[],uv=[],params=[],indices=[];
  for(const [x,z,y,r] of FIRES)for(let i=0;i<5;i++){
    const base=p.length/3,phase=x*.91+i*3.4;
    for(const [u,v] of [[-1,0],[1,0],[1,1],[-1,1]]){
      p.push(x+Math.sin(phase)*.23*i*r,y+.02,z+Math.cos(phase)*.19*i*r);
      uv.push(u,v);
      params.push(r*(i===0?2.9:1.55-i*.23),phase,i===0?1:0);
    }
    indices.push(base,base+1,base+2,base,base+2,base+3);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('params',new T.Float32BufferAttribute(params,3));g.setIndex(indices);
  const material=new T.ShaderMaterial({
    uniforms:{clock},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      uniform float clock;
      attribute vec3 params;
      varying vec2 vUv;
      varying vec3 flame;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        float t=clock*5.+params.y;
        float h=params.x*(1.+.09*sin(t)+.08*sin(2.3*t));
        p.x+=uv.x*params.x*mix(.53,1.,params.z);
        p.y+=uv.y*h-params.z*h*.33;
        vUv=uv; flame=vec3(t,params.z,1.-smoothstep(25.,58.,-p.z));
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec2 vUv;
      varying vec3 flame;
      void main(){
        float x=vUv.x,h=vUv.y,t=flame.x;
        float halo=max(0.,1.-length(vec2(x,2.*h-.93)));
        float warp=(.21*sin(t-7.*h)+.14*sin(1.65*t-15.*h+4.*x)+.075*sin(t*3.-28.*h))*h;
        float d=length(vec2((x+warp)*(1.2+h),h+.22*abs(x)+.12*sin(8.*x+2.*t-9.*h)));
        float k=1.-smoothstep(.05,.96,d);
        vec3 col=mix(vec3(1.,.16,.027),vec3(1.,.92,.47),k*k);
        float a=mix(k,.32*halo*halo,flame.y);
        gl_FragColor=vec4(mix(col,vec3(1.,.39,.06),flame.y),a*flame.z);
      }`,
  });
  const fire=new T.Mesh(g,material);fire.renderOrder=1;scene.add(fire);
}

function fallout(scene,clock){
  const points=[],params=[];
  let seed=481;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(const [x,z,y,r] of FIRES)for(let i=0;i<15;i++){
    points.push(x+random()*r-.5*r,y+.09,z+random()*r-.5*r);
    params.push(random(),r*1.8,1);
  }
  for(const [x,z] of [[12,15],[28,31],...SHAFTS])for(let i=0;i<135;i++){
    points.push(x+random()*5-3.5,0,z+random()*5-2.2);
    params.push(random(),x<44?5.9:9.5,0);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('params',new T.Float32BufferAttribute(params,3));
  const dust=new T.Points(g,new T.ShaderMaterial({
    uniforms:{clock},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      uniform float clock;
      attribute vec3 params;
      varying vec4 vColor;
      void main(){
        vec3 p=position;
        float f=params.z,t=fract(clock*mix(-.06,.67,f)*(1.+params.x*.68)+params.x);
        p.y+=t*params.y;
        p.x+=.27*sin(clock*1.7+params.x*19.)+t*f*.52;
        p.z+=.2*cos(clock*1.3+params.x*14.);
        vec4 view=modelViewMatrix*vec4(p,1.);
        float a=sin(t*3.14)*(1.-smoothstep(10.,38.,-view.z));
        vColor=mix(vec4(.72,.9,1.,.38),vec4(1.,.5,.13,.98),f)*a;
        gl_PointSize=clamp((12.+16.*f)/max(.01,-view.z),1.,4.);
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      varying vec4 vColor;
      void main(){gl_FragColor=vColor*(1.-smoothstep(.14,.5,length(gl_PointCoord-.5)));}
    `,
  }));
  dust.layers.set(1);scene.add(dust);
  return dust;
}

export function atmosphere(scene){
  const clock={value:0},shafts=daylight(scene),dust=fallout(scene,clock);
  embers(scene,clock);
  return (time,profile,reduced)=>{
    clock.value=reduced?1.5:time;
    shafts.visible=profile.shafts;
    dust.visible=profile.details&&!reduced;
  };
}
