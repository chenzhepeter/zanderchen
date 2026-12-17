import { inWater } from './cruise.js';

const T=globalThis.THREE;

// Water is clipped by the actual sunken deck through the depth buffer. One
// draw covers the lagoon, the poolside plunge pool and the stern infinity pool.
export function buildWater(scene){
  const clock={value:0},quality={value:1};
  const g=new T.BufferGeometry(),pos=[],indices=[];
  for(const [x1,x2,z1,z2] of [[-14.6,14.6,-8.6,8.6],[-23.1,-16.9,5.9,12.1],[-54,-49,-9,9]]){
    const i=pos.length/3;
    pos.push(x1,-.055,z1,x1,-.055,z2,x2,-.055,z2,x2,-.055,z1);
    indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(indices);
  const water=new T.Mesh(g,new T.ShaderMaterial({
    uniforms:{clock,quality},transparent:true,depthWrite:false,
    vertexShader:`
      varying vec3 v;
      void main(){v=position;gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);}
    `,
    fragmentShader:`
      varying vec3 v;
      uniform float clock,quality;
      void main(){
        vec2 p=v.xz;
        float t=clock;
        vec3 eye=normalize(cameraPosition-v);
        p+=.23*vec2(sin(p.y*.78+p.x*.33+t*.44),cos(p.x*.61-p.y*.42+t*.37));
        vec2 wave=vec2(sin(p.x*4.+p.y*2.5+t*1.4),cos(p.y*4.1-p.x*3.2+t*1.7));
        wave+=.55*vec2(cos(p.y*8.2+t*2.1),sin(p.x*6.1+p.y*5.-t*2.3));
        vec3 n=normalize(vec3(wave.x*.075,1.,wave.y*.063));
        vec3 r=reflect(-eye,n);
        float sun=max(0.,dot(r,normalize(vec3(.83,.245,.50))));
        float rim=pow(1.-max(0.,dot(eye,n)),3.);
        vec2 q=p*3.+wave*.27;
        float net=abs(sin(q.x+cos(q.y)+t*.44)+cos(q.y*1.15+sin(q.x+t*.56)));
        float caustic=(1.-smoothstep(.02,.21,net))*.085*quality;
        vec3 pool=vec3(.004,.254,.38)+vec3(.22,.87,1.)*(caustic+wave.x*.028);
        vec3 light=mix(vec3(.125,.36,.49),vec3(.97,.54,.26),smoothstep(.65,.99,sun));
        vec3 col=mix(pool,light,.09+rim*.59)+vec3(1.,.67,.34)*pow(sun,138.)*1.48;
        gl_FragColor=vec4(col,.85+.12*rim);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  water.name='星澜号 · 泳池波纹';water.renderOrder=1;scene.add(water);

  const count=96,vertices=new Float32Array(3*count),alpha=new Float32Array(count);
  const drops=new T.BufferGeometry();
  drops.setAttribute('position',new T.BufferAttribute(vertices,3).setUsage(T.DynamicDrawUsage));
  drops.setAttribute('alpha',new T.BufferAttribute(alpha,1).setUsage(T.DynamicDrawUsage));
  const spray=new T.Points(drops,new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`attribute float alpha;varying float a;
      void main(){a=alpha;vec4 v=modelViewMatrix*vec4(position,1.);gl_PointSize=clamp(53./max(.25,-v.z),1.,19.);gl_Position=projectionMatrix*v;}`,
    fragmentShader:`varying float a;void main(){vec2 p=gl_PointCoord-.5;gl_FragColor=vec4(.81,.96,1.,a*(1.-smoothstep(.02,.25,dot(p,p))));}`
  }));
  spray.renderOrder=2;spray.frustumCulled=false;spray.visible=false;scene.add(spray);
  const particles=[];let next=0,round;
  function step(game,e){
    if(!inWater(e.x,e.z)||e.y>.3)return;
    const big=e.type==='blast';
    for(let i=0;i<(big?44:8);i++){
      const a=i*2.4,r=(.65+Math.random()*1.2)*(big?2:1);
      particles[next++%count]={x:e.x,z:e.z,vx:Math.cos(a)*r,vz:Math.sin(a)*r,
        vy:(1.4+Math.random())*(big?2:1),t:game.time};
    }
  }
  return {step,update(game,time,profile,reduced){
    if(game!==round){particles.length=0;next=0;round=game;}
    clock.value=reduced?0:time;quality.value=profile.details?1:0;
    let n=0;
    if(!reduced&&profile.details)for(const p of particles){
      const t=game.time-p.t,y=t*(p.vy-6*t);
      if(y<0)continue;
      vertices[3*n]=p.x+t*p.vx;vertices[3*n+1]=y;vertices[3*n+2]=p.z+t*p.vz;
      alpha[n++]=.84*(1-t);
    }
    spray.visible=n>0;
    if(n){drops.setDrawRange(0,n);drops.attributes.position.needsUpdate=drops.attributes.alpha.needsUpdate=true;}
  }};
}
