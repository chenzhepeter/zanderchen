import { holes, UPPER } from './tower.js';

const T=globalThis.THREE;
// The sun travels (13,-26,-12). Keep the illuminated volumes inside the
// three open bays. At the upper floor each centre is still over a void.
const skylights=holes.filter(h=>h.x2-h.x1>20);
const roof=9.44;
const material={
  transparent:true,depthWrite:false,blending:T.AdditiveBlending,
};

function lightColumns(){
  const positions=[],normals=[],weights=[],indices=[];
  const sides=20;
  const levels=[[.1,0],[2,.14],[4.8,.54],[8.6,1],[roof,0]];
  for(const h of skylights)for(const [x,r,z] of [[-5.15,1.32,-.55],[1.76,1.57,.62]]){
    const centre=(h.z1+h.z2)/2+z;
    for(const [row,[y,weight]] of levels.entries()){
      const radius=r*(1+.025*(roof-y));
      const base=positions.length/3;
      for(let i=0;i<sides;i++){
        const angle=i*Math.PI*2/sides,nx=Math.cos(angle),nz=Math.sin(angle);
        positions.push(x+(roof-y)*.5+nx*radius,y,centre+(y-UPPER)*12/26+nz*radius);
        normals.push(nx,nx*.5-nz*12/26,nz);
        weights.push(weight);
        if(!row)continue;
        const a=base+i,b=base+(i+1)%sides;
        indices.push(a,b,b-sides,a,b-sides,a-sides);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geometry.setAttribute('weight',new T.Float32BufferAttribute(weights,1));
  geometry.setIndex(indices);
  // Fade the grazing edges and both ends in the vertex shader. No scene
  // copies, screen-space blur or ray marching are needed.
  return new T.Mesh(geometry,new T.ShaderMaterial({
    ...material,
    vertexShader:`
      attribute float weight;
      varying float glow;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);
        float angle=max(0.,dot(normalize(normalMatrix*normal),normalize(-eye.xyz)));
        glow=weight*angle*angle*smoothstep(1.0,5.,-eye.z);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying float glow;
      void main(){
        gl_FragColor=vec4(1.,.905,.722,glow*.062);
        #include <colorspace_fragment>
      }`,
  }));
}

function dust(){
  const points=[];
  let seed=724;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  for(const h of skylights)for(let i=0;i<220;i++){
    points.push(random()*19-9.5,random()*8+.8,h.z1+random()*(h.z2-h.z1));
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  return new T.Points(geometry,new T.ShaderMaterial({
    ...material,uniforms:{time:{value:0}},
    vertexShader:`
      uniform float time;
      varying float alpha;
      void main(){
        float phase=position.y*17.+position.x;
        vec3 p=position+.15*vec3(sin(phase+time*.72),cos(phase+time*.51),cos(time*.8+position.z));
        vec4 eye=modelViewMatrix*vec4(p,1.);
        float d=-eye.z;
        alpha=(.22+.10*cos(phase+time))*smoothstep(.6,2.,d)*(1.-smoothstep(4.,15.,d));
        gl_PointSize=clamp(8./max(.1,d),1.,3.);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying float alpha;
      void main(){
        float soft=1.-smoothstep(.1,.5,length(gl_PointCoord-.5));
        gl_FragColor=vec4(1.,.9,.74,soft*alpha);
        #include <colorspace_fragment>
      }`,
  }));
}

export function skylight(scene){
  const shafts=lightColumns(),motes=dust();
  motes.layers.set(1);
  scene.add(shafts,motes);
  return (camera,profile,animated,time)=>{
    shafts.visible=profile.shafts;
    motes.visible=profile.dust&&animated&&Math.abs(camera.position.x)<22;
    if(motes.visible)motes.material.uniforms.time.value=time;
  };
}
