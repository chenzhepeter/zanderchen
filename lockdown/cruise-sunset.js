import { weatherMap } from './harbor.js';

const T=globalThis.THREE;
const sunlight=new T.Vector3(.83,.245,.50).normalize();

// One azimuth lookup gives both island silhouettes. Leave open water under
// the sun and behind the stern. Store coast lights with the nearest ridge.
function archipelago(){
  const n=4096,pixels=new Uint8Array(4*n);
  const peaks=[
    [-2.43,.34,.082],[-2.16,.24,.058],[-1.35,.21,.035],[-.93,.62,.14],
    [-.49,.27,.08],[-.25,.26,.061],[.10,.30,.074],[.28,.1,.024],
    [1.04,.3,.042],[1.43,.48,.124],[1.78,.29,.065],[2.37,.24,.036],
  ];
  let seed=915;
  const random=()=>(seed=Math.imul(seed,16807)>>>0)/4294967296;
  function height(a){
    let h=0;
    for(const [center,width,peak] of peaks){
      const t=Math.abs(a-center)/width;
      if(t<1)h=Math.max(h,peak*(1-t*t)*(1-.36*t));
    }
    return h*(.79+.11*Math.sin(23*a)+.08*Math.sin(53*a)+.038*Math.cos(103*a)+.02*Math.sin(240*a));
  }
  for(let i=0;i<n;i++){
    const a=(i/n-.5)*Math.PI*2;
    const far=height(a),near=height(a-.085)*.58;
    pixels[i*4]=Math.min(255,far*1650+random()*far*90);
    pixels[i*4+1]=Math.min(255,near*1650+random()*near*175);
    pixels[i*4+2]=near>.017&&Math.cos(a*31)>.65&&random()<.31?210:0;
    pixels[i*4+3]=255;
  }
  const map=new T.DataTexture(pixels,n,1);
  map.minFilter=map.magFilter=T.LinearFilter;
  map.wrapS=T.RepeatWrapping;map.needsUpdate=true;
  return map;
}

// Intersect view rays with sea level in the sky pass. This keeps the
// horizon at infinity even when the game camera clips geometry at 140 m.
function oceanSky(scene,clock){
  const mesh=new T.Mesh(new T.BoxGeometry(2,2,2),new T.ShaderMaterial({
    uniforms:{clock,sun:{value:sunlight},weather:{value:weatherMap()},coast:{value:archipelago()}},
    side:T.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*ray,1.)).xyww;
      }`,
    fragmentShader:`
      varying vec3 ray;
      uniform vec3 sun;
      uniform float clock;
      uniform sampler2D weather,coast;
      const vec3 amber=vec3(1.,.43,.128);

      vec3 clouds(vec3 d,vec3 horizon,float facing){
        float h=max(d.y,0.);
        float closeSun=pow(facing,9.);
        vec3 sky=mix(horizon,vec3(.034,.098,.232),1.-exp(-3.4*h));
        vec2 q=d.xz/(h+.145)*vec2(.105,.22)+clock*vec2(.00091,-.00012);
        float base=texture2D(weather,q).r;
        float density=base+.18*(texture2D(weather,q*3.7).r-.5);
        float mass=smoothstep(.415,.61,density-.2*closeSun)*smoothstep(.006,.12,h);
        float shade=texture2D(weather,q+sun.xz*.014).r;
        float glow=clamp(.38+2.8*(base-shade)+.47*facing-.4*density,0.,1.);
        vec3 cloud=mix(vec3(.11,.095,.188),vec3(.91,.34,.185),glow*(1.-.68*h));
        sky=mix(sky,cloud,mass);
        sky+=amber*(.59*closeSun+1.13*pow(facing,71.)+2.1*pow(facing,868.))*(1.-.84*mass);
        sky+=vec3(9.,5.4,2.)*smoothstep(.99947,.99958,facing);
        return sky;
      }

      vec3 ocean(vec3 d,vec3 horizon){
        float dist=(cameraPosition.y+9.)/max(-d.y,.006);
        vec2 p=cameraPosition.xz+dist*d.xz;
        vec2 flow=p+vec2(4.7,.25)*clock;
        vec3 swell=texture2D(weather,flow*vec2(.016,.022)).rgb;
        vec3 chop=texture2D(weather,p.yx*vec2(.081,.044)+clock*vec2(.013,.17)).rbg;
        vec2 slope=(swell.gb-.5)*.34+(chop.gb-.5)*.18;
        vec3 normal=normalize(vec3(slope.x,1.,slope.y));
        vec3 r=reflect(d,normal);
        float shine=clamp(dot(r,sun),0.,1.);
        float fade=1.-smoothstep(52.,320.,dist);
        vec3 deep=mix(vec3(.005,.048,.095),vec3(.012,.158,.202),swell.r);
        float fresnel=.04+.77*pow(1.-clamp(dot(-d,normal),0.,1.),4.);
        vec3 color=mix(deep,mix(horizon,vec3(.08,.15,.225),smoothstep(.0,.6,r.y)),fresnel);
        color+=amber*(.49*pow(shine,25.)+1.28*pow(shine,190.)+4.2*pow(shine,980.));
        // The bow throws two diverging wakes. The twin stern plumes widen
        // and blend as they move away from the propellers.
        float aft=54.-p.x;
        float beam=abs(p.y);
        float wave=beam-min(23.,aft*.86)-aft*.067;
        float wash=swell.r+.57*chop.r;
        float foam=(1.-smoothstep(.35,5.4,abs(wave+3.*(wash-.72))))*smoothstep(1.,16.,aft);
        float behind=-54.-p.x;
        float churn=(1.-smoothstep(2.,9.+.18*max(behind,0.),abs(beam-9.)))*smoothstep(-3.,5.,behind);
        foam=max(foam,churn)*smoothstep(.26,1.3,wash)*fade;
        color=mix(color,vec3(.64,.73,.74),foam);
        return mix(color,horizon*.65,smoothstep(113.,1220.,dist));
      }
      void main(){
        vec3 d=normalize(ray);
        float facing=clamp(dot(d,sun),0.,1.);
        float west=pow(facing,4.);
        vec3 horizon=mix(vec3(.48,.293,.326),vec3(1.68,.63,.215),west);
        vec3 color;
        if(d.y<-.006){
          color=ocean(d,horizon);
        }else{
          color=clouds(d,horizon,facing);
          if(d.y<.16){
            float h=d.y+.006;
            vec3 shore=texture2D(coast,vec2(.5+atan(d.z,d.x)*.15915494,.5)).rgb;
            float far=1.-smoothstep(shore.r*.155,shore.r*.155+.0018,h);
            float near=1.-smoothstep(shore.g*.155,shore.g*.155+.0014,h);
            color=mix(color,vec3(.118,.091,.145)+horizon*.26,far);
            color=mix(color,vec3(.042,.045,.095)+horizon*(.09+.10*west),near);
            color+=amber*shore.b*(1.-smoothstep(.0008,.0033,abs(h-.003)));
          }
        }
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.name='星澜号 · 晚霞、群岛和航迹';
  mesh.frustumCulled=false;mesh.renderOrder=100;
  scene.add(mesh);
  return mesh;
}

// A small flock banks off the starboard side. All wings share one draw.
function gulls(scene){
  const count=9,g=new T.BufferGeometry();
  const wings=new T.BufferAttribute(new Float32Array(count*36),3);
  g.setAttribute('position',wings.setUsage(T.DynamicDrawUsage));
  const flock=new T.Mesh(g,new T.MeshBasicMaterial({color:0x56495a,side:T.DoubleSide}));
  flock.frustumCulled=false;flock.layers.set(1);flock.name='海鸥';scene.add(flock);
  return (t,visible)=>{
    flock.visible=visible;
    if(!visible)return;
    let k=0;
    for(let i=0;i<count;i++){
      const a=t*.11+i*.22;
      const x=45*Math.cos(a),y=14+Math.cos(i*8.17+t*.54)*2.7,z=48+13*Math.sin(a);
      const flap=.39*Math.sin(i*7.84+t*5.8)*Math.max(0,Math.cos(a*6.));
      for(const side of [-1,1]){
        const bank=side*.22*Math.sin(a*2.);
        wings.setXYZ(k++,x,y,z);wings.setXYZ(k++,x-.24,y,z);
        wings.setXYZ(k++,x+.1,y+.18+bank*.4,z+.36*side);
        wings.setXYZ(k++,x+.1,y+.18+bank*.4,z+.36*side);
        wings.setXYZ(k++,x-.24,y,z);wings.setXYZ(k++,x-.1,y+flap+bank,z+.85*side);
      }
    }
    wings.needsUpdate=true;
  };
}

export function buildSunset(scene,renderer){
  const clock={value:0},dome=oceanSky(scene,clock),birds=gulls(scene);
  const sun=new T.DirectionalLight(0xffc184,3.95);
  sun.target.position.set(0,4,0);
  sun.position.copy(sunlight).multiplyScalar(86).add(sun.target.position);
  Object.assign(sun.shadow.camera,{left:-52,right:52,top:25,bottom:-25,near:4,far:160});
  sun.shadow.autoUpdate=false;sun.shadow.normalBias=.052;sun.shadow.bias=-.00011;
  scene.add(sun,sun.target,new T.HemisphereLight(0xd4e9ff,0xc4a399,1.64));
  scene.fog=new T.FogExp2(0xf5c0aa,.0063);
  let reflection,shadowSize=-1;
  function rebind(next){
    if(reflection){
      // Textures nested inside ShaderMaterial uniforms are not visited by
      // the renderer replacement's generic material cleanup.
      const {weather,coast}=dome.material.uniforms;
      weather.value.dispose();coast.value.dispose();
      reflection.dispose();
    }
    renderer=next;
    renderer.shadowMap.autoUpdate=false;
    sun.shadow.map?.dispose();sun.shadow.map=null;shadowSize=-1;
    // Bake the ambient reflection on context creation only. The deck never
    // enters this pass, nor is the moving sea redrawn per material.
    const studio=new T.Scene(),generator=new T.PMREMGenerator(renderer);
    studio.add(new T.Mesh(dome.geometry,dome.material));
    reflection=generator.fromScene(studio,0,.1,100,{size:64});
    generator.dispose();
    scene.environment=reflection.texture;scene.environmentIntensity=.61;
  }
  rebind(renderer);
  return {
    rebind,
    update(game,camera,profile,time,reduced){
      const size=profile.shadows?profile.shadowSize:0;
      if(size!==shadowSize){
        shadowSize=size;
        sun.shadow.map?.dispose();sun.shadow.map=null;
        sun.castShadow=size>0;
        sun.intensity=size?3.95:2.4;
        if(size)sun.shadow.mapSize.set(size,size);
        sun.shadow.needsUpdate=size>0;
      }
      renderer.shadowMap.enabled=profile.shadows;
      if(sun.shadow.needsUpdate)renderer.shadowMap.needsUpdate=true;
      clock.value=reduced?0:time;
      birds(clock.value,profile.details&&!reduced);
    }
  };
}
