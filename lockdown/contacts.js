import { stairsAt, UPPER, MEDKIT_POINTS } from './tower.js';

const T=globalThis.THREE;

// Under a desk or ceiling, the sun's shadow map cannot give the boots a
// contact edge. Draw both footprints for all ten characters in a single pass.
export function contactShadows(scene){
  const capacity=20+MEDKIT_POINTS.length+2;
  const density=new T.InstancedBufferAttribute(new Float32Array(capacity),1);
  const plane=new T.PlaneGeometry().rotateX(-Math.PI/2);
  plane.setAttribute('density',density.setUsage(T.DynamicDrawUsage));
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      attribute float density;
      varying float weight;
      varying vec2 offset;
      void main(){
        weight=density;
        offset=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying float weight;
      varying vec2 offset;
      void main(){
        float falloff=max(0.,1.-dot(offset,offset));
        gl_FragColor=vec4(.016,.022,.028,weight*falloff*falloff);
        #include <colorspace_fragment>
      }`,
  });
  const batch=new T.InstancedMesh(plane,material,capacity);
  batch.name='ground-contacts';
  batch.frustumCulled=false;
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(batch);
  const pose=new T.Object3D();
  return (figures,game)=>{
    let count=0;
    for(const actor of game.actors){
      const v=figures.get(actor.id);
      if(!v?.skin.visible)continue;
      const cos=Math.cos(actor.yaw),sin=Math.sin(actor.yaw);
      const down=actor.hp<=0;
      const fall=down?Math.min(1,(game.time-actor.fallAt)/.45):0;
      for(const side of v.sides){
        const x=side.hip.position.x+side.x;
        const z=v.pelvis.position.z+side.z-.047;
        const px=actor.x+x*cos-z*sin,pz=actor.z+x*sin+z*cos;
        // Do not stretch a single shadow over multiple treads.
        const stairs=stairsAt(px,pz);
        const level=stairs?Math.ceil(16*(stairs.z2-pz)/(stairs.z2-stairs.z1))*UPPER/16+.025:side.floor;
        pose.position.set(px,level+.017,pz);
        pose.rotation.y=-actor.yaw;
        pose.scale.set(.51+fall*.34,1,stairs?.53:.73+fall*.34);
        pose.updateMatrix();
        batch.setMatrixAt(count,pose.matrix);
        density.setX(count++,down?.24:.54*Math.max(.25,1-side.lift*5));
      }
    }
    // Reuse the same pass for the floor props that can disappear in a round.
    for(const group of [game.medkits,game.sites])for(const item of group){
      if(item.used)continue;
      const kit=group===game.medkits;
      pose.position.set(item.x,item.y+.017,item.z);
      pose.rotation.y=kit?item.id*1.3+.3:0;
      pose.scale.set(kit?1.24:1.66,1,kit?.95:1.08);
      pose.updateMatrix();
      batch.setMatrixAt(count,pose.matrix);
      density.setX(count++,.63);
    }
    batch.visible=count>0;
    batch.count=count;
    batch.instanceMatrix.needsUpdate=density.needsUpdate=true;
  };
}
