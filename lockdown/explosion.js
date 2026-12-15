import { clearLine } from './match.js';

const T=globalThis.THREE;
const lifetime=1.05;
const capacity=6;

// Bake tileable value noise once. Two moving samples give the hot edges and
// the cooling dust different speeds without a framebuffer copy or ray march.
function turbulence(){
  const n=128,data=new Uint8Array(n*n);
  let seed=5843;
  const smooth=t=>t*t*(3-2*t);
  for(let size=4,weight=114;size<=64;size*=2,weight*=.57){
    const grid=Float32Array.from({length:size*size},()=>(
      (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
    ));
    for(let y=0;y<n;y++){
      const v=y*size/n,b=Math.floor(v),fy=smooth(v-b);
      const row=b*size,next=(b+1)%size*size;
      for(let x=0;x<n;x++){
        const u=x*size/n,a=Math.floor(u),c=(a+1)%size,fx=smooth(u-a);
        const lo=grid[row+a]*(1-fx)+grid[row+c]*fx;
        const hi=grid[next+a]*(1-fx)+grid[next+c]*fx;
        data[y*n+x]+=Math.round(weight*(lo*(1-fy)+hi*fy));
      }
    }
  }
  const tex=new T.DataTexture(data,n,n,T.RedFormat);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
  tex.generateMipmaps=tex.needsUpdate=true;
  return tex;
}

// Each instance is a whole burst. The first cards roll outward, the centre
// rises through them, then the small streaks arc down and fade.
function geometry(){
  const g=new T.InstancedBufferGeometry(),points=[],motion=[],indices=[];
  for(let i=0;i<38;i++){
    const spark=i>=10,t=i*2.39996,seed=(i*.3183099+.2)%1;
    const radius=spark?7+seed*12:i<6?1.15+seed*.75:i===9?0:.65;
    const rise=spark?1.2+((i*13)%17)*.54:i<6?.12+seed*.36:i===9?.87:.67+seed*.67;
    const base=points.length/3;
    for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      points.push(x,y,spark?1:0);
      motion.push(radius*Math.cos(t),rise,radius*Math.sin(t),seed);
    }
    indices.push(base,base+1,base+2,base,base+2,base+3);
  }
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('motion',new T.Float32BufferAttribute(motion,4));
  g.setAttribute('burst',new T.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage));
  g.setIndex(indices);
  return g;
}

const vertexShader=`
  attribute vec4 motion;
  attribute vec4 burst;
  uniform float intensity;
  varying vec2 local;
  varying vec4 detail;
  void main(){
    float age=burst.w;
    vec3 center=burst.xyz;
    float phase=dot(center,vec3(.73,1.43,1.09));
    float seed=fract(motion.w+phase*.156);
    float spark=position.z;
    local=position.xy;
    vec4 eye=modelViewMatrix*vec4(center,1.);
    float alpha=intensity*smoothstep(.45,3.5,-eye.z);
    vec3 drift=motion.xyz;
    drift.xz=mat2(cos(phase),sin(phase),-sin(phase),cos(phase))*drift.xz;
    vec3 velocity=mat3(modelViewMatrix)*drift;
    vec3 up=modelViewMatrix[1].xyz;
    if(spark>.5){
      float drag=exp(-4.5*age);
      eye.xyz+=velocity*((1.-drag)/4.5)-up*(4.9*age*age);
      vec2 tangent=(velocity*drag-up*(9.8*age)).xy;
      float speed=length(tangent);
      vec2 axis=tangent/max(.001,speed);
      float fade=1.-smoothstep(.12,.32+seed*.28,age);
      eye.xy+=fade*(axis*local.x*(.046+.023*speed)+vec2(-axis.y,axis.x)*local.y*.025);
      alpha*=fade*smoothstep(.15,1.,-eye.z);
    }else{
      float spread=1.-exp(-age*11.);
      eye.xyz+=velocity*spread+up*(age*(.45+seed*.55));
      float size=.37+spread*(.74+seed*.29)+age*.42;
      eye.xy+=local*size*vec2(1.,.72+.23*seed);
      alpha*=(1.-smoothstep(.24,1.05,age))*smoothstep(.12,.85,-eye.z);
    }
    detail=vec4(age,seed,spark,alpha);
    gl_Position=alpha<=.001?vec4(2.,2.,2.,1.):projectionMatrix*eye;
  }`;

const fragmentShader=`
  uniform sampler2D turbulenceMap;
  varying vec2 local;
  varying vec4 detail;
  void main(){
    float age=detail.x,seed=detail.y;
    float alpha=detail.w;
    vec3 color;
    if(detail.z>.5){
      float core=1.-abs(local.y);
      color=mix(vec3(1.,.17,.008),vec3(2.5,1.45,.49),core*core);
      alpha*=core*smoothstep(-1.,.45,local.x)*(1.-smoothstep(.77,1.,local.x));
    }else{
      vec2 coord=local*.33+vec2(seed,seed*.47-age*.41);
      float noise=texture2D(turbulenceMap,coord).r*.7+
                  texture2D(turbulenceMap,coord*2.62+age*.42).r*.3;
      float volume=1.-dot(local,local)+(noise-.51)*1.62;
      float edge=1.-smoothstep(.77,1.,max(abs(local.x),abs(local.y)));
      alpha*=edge*smoothstep(.04,.72,volume)*(.87-.45*smoothstep(.23,.66,age));
      float heat=.51*volume+noise+.34*seed+.16-age*2.36;
      vec3 dust=mix(vec3(.026,.023,.022),vec3(.24,.218,.18),noise+.19*local.y);
      color=mix(dust,vec3(1.22,.066,.003),smoothstep(.21,.6,heat));
      color=mix(color,vec3(2.7,.65,.026),smoothstep(.58,.97,heat));
      color=mix(color,vec3(3.6,2.,.72),smoothstep(.91,1.31,heat));
    }
    gl_FragColor=vec4(color,alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function explosions(scene,camera){
  const texture=turbulence();
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,vertexShader,fragmentShader,
    uniforms:{turbulenceMap:{value:texture},intensity:{value:1}},
  });
  material.addEventListener('dispose',()=>texture.dispose());
  const mesh=new T.Mesh(geometry(),material);
  mesh.name='grenade-bursts';mesh.frustumCulled=false;
  scene.add(mesh);
  const data=mesh.geometry.attributes.burst;
  const slots=Array.from({length:capacity},()=>({origin:[0,0,0],born:-Infinity}));
  const from=[];
  let next=0,until=0;
  function reset(){
    next=until=mesh.geometry.instanceCount=0;mesh.visible=false;
    for(const s of slots)s.born=-Infinity;
  }
  reset();
  return {
    reset,
    add(now,e){
      const s=slots[next++%capacity];
      s.origin[0]=e.x;s.origin[1]=e.y+.26;s.origin[2]=e.z;
      s.born=now;until=now+lifetime;
    },
    update(game,reduced){
      const now=game.effectTime??game.time;
      if(now>=until){mesh.visible=false;mesh.geometry.instanceCount=0;return;}
      camera.position.toArray(from);
      let count=0;
      for(const s of slots){
        const age=now-s.born,p=s.origin;
        if(age<0||age>=lifetime||!clearLine(game,from,p))continue;
        data.setXYZW(count++,p[0],p[1],p[2],age);
      }
      material.uniforms.intensity.value=reduced?.23:1;
      mesh.visible=count>0;mesh.geometry.instanceCount=count;
      if(count)data.needsUpdate=true;
    },
  };
}
