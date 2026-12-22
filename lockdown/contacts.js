import * as tower from './tower.js';
import { MAX_SUPPLIES } from './match.js';

const {UPPER}=tower;
const T=globalThis.THREE;
const cache=new WeakMap();
function staticBounds(map){
  if(!cache.has(map))cache.set(map,map.SOLIDS.filter(b=>b.h>.15&&b.kind!=='rail').map(b=>({
    x1:b.x-(b.ex??b.w/2),x2:b.x+(b.ex??b.w/2),z1:b.z-(b.ez??b.d/2),z2:b.z+(b.ez??b.d/2),block:b,
  })));
  return cache.get(map);
}

// Restrict each projected silhouette to the connected floor at the actor.
// At corners, clipping to the nearer face is deliberately conservative.
function exclude(bounds,x,z,r){
  const left=r.x1-x,right=x-r.x2,near=r.z1-z,far=z-r.z2;
  const dx=Math.max(left,right),dz=Math.max(near,far);
  if(dx>1.9||dz>1.9)return;
  if(dx<0&&dz<0){bounds.z=bounds.x;return;}
  if(dx>dz){
    if(left>=0)bounds.z=Math.min(bounds.z,r.x1);
    else bounds.x=Math.max(bounds.x,r.x2);
  }else{
    if(near>=0)bounds.w=Math.min(bounds.w,r.z1);
    else bounds.y=Math.max(bounds.y,r.z2);
  }
}

function floorBounds(bounds,x,z,y,game){
  const map=game.map??tower;
  const {BOUNDS,holes,ROUTES}=map;
  bounds.set(BOUNDS.x1,BOUNDS.z1,BOUNDS.x2,BOUNDS.z2);
  for(const r of y>UPPER*.5?holes:ROUTES)exclude(bounds,x,z,r);
  for(const r of staticBounds(map)){
    const b=r.block;
    if(b.y>y+.12||b.y+b.h<y+.04||game.brokenGlass?.has(b))continue;
    exclude(bounds,x,z,r);
  }
  for(const b of game.wedges){
    if(Math.abs(y-b.y)>.1)continue;
    exclude(bounds,x,z,{x1:b.x-b.w/2,x2:b.x+b.w/2,z1:b.z-b.d/2,z2:b.z+b.d/2});
  }
}

// Two footprints per actor, with ten additional low-cost silhouette segments
// on higher settings. All characters and floor props still share one draw.
export function contactShadows(scene){
  const capacity=12*20+MAX_SUPPLIES+2;
  const density=new T.InstancedBufferAttribute(new Float32Array(capacity),1);
  const clip=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4);
  const plane=new T.PlaneGeometry().rotateX(-Math.PI/2);
  plane.setAttribute('density',density.setUsage(T.DynamicDrawUsage));
  plane.setAttribute('bounds',clip.setUsage(T.DynamicDrawUsage));
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      attribute float density;
      attribute vec4 bounds;
      varying float weight;
      varying vec2 offset;
      varying vec4 edge;
      void main(){
        vec4 p=instanceMatrix*vec4(position,1.);
        edge=vec4(p.xz-bounds.xy,bounds.zw-p.xz);
        weight=density;
        offset=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*p;
      }`,
    fragmentShader:`
      varying float weight;
      varying vec2 offset;
      varying vec4 edge;
      void main(){
        float falloff=max(0.,1.-dot(offset,offset));
        float clipEdge=smoothstep(0.,.04,min(min(edge.x,edge.y),min(edge.z,edge.w)));
        gl_FragColor=vec4(.016,.022,.028,weight*falloff*falloff*clipEdge);
        #include <colorspace_fragment>
      }`,
  });
  const batch=new T.InstancedMesh(plane,material,capacity);
  batch.name='ground-contacts';
  batch.frustumCulled=false;
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(batch);
  const pose=new T.Object3D(),floor=new T.Vector4(),tread=new T.Vector4();
  const unbounded=new T.Vector4(-200,-200,200,200);
  const start=new T.Vector3(),end=new T.Vector3();
  let dx,dz,terrain;
  let count=0;

  function stamp(x,y,z,angle,w,d,alpha,limit,slopeX=0,slopeZ=0){
    if(terrain&&limit!==tread){
      const [nx,ny,nz]=terrain.terrainNormal(x,z);
      y=terrain.groundHeight(x,z);
      slopeX=-nx/ny;slopeZ=-nz/ny;
    }
    pose.position.set(x,y+.017,z);
    pose.rotation.y=angle;
    pose.scale.set(w,1,d);
    pose.updateMatrix();
    if(slopeX||slopeZ){
      // Shear the XZ footprint onto its tangent plane, preserving the
      // horizontal dimensions used by the bounds clipping shader.
      const e=pose.matrix.elements;
      e[1]=slopeX*e[0]+slopeZ*e[2];
      e[9]=slopeX*e[8]+slopeZ*e[10];
    }
    batch.setMatrixAt(count,pose.matrix);
    clip.setXYZW(count,limit.x,limit.y,limit.z,limit.w);
    density.setX(count++,alpha);
  }

  function segment(a,b,level,width,opacity,extend=0){
    start.setFromMatrixPosition(a.matrixWorld);
    end.set(0,-extend,0).applyMatrix4(b.matrixWorld);
    const u=start.x+dx*(start.y-level),v=start.z+dz*(start.y-level);
    const x=end.x+dx*(end.y-level)-u,z=end.z+dz*(end.y-level)-v;
    stamp(u+x*.5,level,v+z*.5,Math.atan2(-z,x),width+Math.hypot(x,z),width,opacity,floor);
  }

  return (figures,game,options={})=>{
    const map=game.map??tower;
    const snow=map.terrainNormal?map:null;
    const {stairsAt,ROUTES}=map;
    const sun=(scene.parent||scene).children.find(node=>node.isDirectionalLight&&node.castShadow);
    const drop=sun?sun.position.y-sun.target.position.y:52;
    dx=sun?(sun.target.position.x-sun.position.x)/drop:.5;
    dz=sun?(sun.target.position.z-sun.position.z)/drop:-24/52;
    count=0;
    for(const actor of game.actors){
      const v=figures.get(actor.id);
      if(!v?.skin.visible)continue;
      const root=v.skin.position,yaw=-v.skin.rotation.y,cos=Math.cos(yaw),sin=Math.sin(yaw);
      const down=actor.hp<=0;
      const fall=down?Math.min(1,((game.effectTime??game.time)-actor.fallAt)/.45):0;
      const upper=root.y>UPPER/2&&(!map.groundHeight||!!map.upperHeight);
      const height=upper?map.upperHeight:map.groundHeight;
      const surface=height?height(root.x,root.z):upper?UPPER:0;
      // Elevated rock shelves and the station deck have their own support.
      // Projecting these silhouettes onto the snow makes them show downstairs.
      const raised=snow&&root.y>surface+.075;
      const level=raised?root.y:surface;
      terrain=raised?null:snow;
      const stairs=stairsAt(root.x,root.z);
      if(!stairs)floorBounds(floor,root.x,root.z,level,game);
      for(const side of v.sides){
        const x=side.hip.position.x+side.x;
        const z=v.pelvis.position.z+side.z-.047;
        const px=root.x+x*cos-z*sin,pz=root.z+x*sin+z*cos;
        const step=side.tread;
        let limits=floor;
        if(step?.kind==='step'){
          limits=tread.set(step.x-step.w/2,step.z-step.d/2,step.x+step.w/2,step.z+step.d/2);
        }else if(step){
          const depth=(step.z2-step.z1)/16;
          limits=tread.set(step.x1,side.treadZ,step.x2,side.treadZ+depth);
        }else{
          // Beyond a stair edge the solved ankle can be over an open shaft.
          if(!snow&&Math.abs(side.floor-(height?height(px,pz):level))>.03)continue;
          if(stairs)limits=unbounded;
        }
        // The solver already determined the support height; sampling again at
        // another point on the shoe would let contact and sole disagree.
        const opacity=down?.24:.54*Math.max(.08,1-side.lift*5);
        stamp(px,side.floor,pz,-yaw,.51+fall*.34,step?.53:.73+fall*.34,opacity,limits,side.slopeX,side.slopeZ);
      }
      // A long projection would float over the step below. Fade into just
      // the two clipped footprints as the character approaches the stairs.
      if(!options.dynamicShadows||!v.shadow||stairs||raised||Math.abs(root.y-level)>.025)continue;
      let weight=v.shadow;
      for(const r of ROUTES){
        const margin=Math.max(r.x1-root.x,root.x-r.x2,r.z1-root.z,root.z-r.z2);
        weight*=Math.min(1,margin/.58);
      }
      if(weight<=.01)continue;
      if(height&&!terrain){
        // Stop long sunset shadows before they float off a raised deck or
        // stretch over water. The short shoe contacts above follow slopes.
        for(let t=.12;t<2.1;t+=.12){
          const x=root.x+dx*t,z=root.z+dz*t;
          if(Math.abs(height(x,z)-level)<.03&&(upper?map.upperAt(x,z):map.onDeck(x,z)))continue;
          if(Math.abs(dx)>Math.abs(dz)){
            if(dx<0)floor.x=Math.max(floor.x,x);else floor.z=Math.min(floor.z,x);
          }else if(dz<0)floor.y=Math.max(floor.y,z);else floor.w=Math.min(floor.w,z);
          break;
        }
      }
      v.skin.updateMatrixWorld(true);
      segment(v.pelvis,v.head,level,.69,.27*weight);
      segment(v.head,v.head,level,.43,.23*weight);
      for(const side of v.sides){
        segment(side.hip,side.knee,level,.36,.22*weight);
        segment(side.knee,side.ankle,level,.29,.21*weight);
        segment(side.shoulder,side.elbow,level,.29,.18*weight);
        segment(side.elbow,side.elbow,level,.26,.18*weight,.26);
      }
    }
    terrain=snow;
    for(const group of [game.medkits,game.ammoPacks,game.sites])for(const item of group){
      if(item.used)continue;
      const kit=group!==game.sites;
      stamp(item.x,item.y,item.z,kit?item.id*1.3+.3:0,kit?1.24:1.66,kit?.95:1.08,.63,unbounded);
    }
    batch.visible=count>0;
    batch.count=count;
    batch.instanceMatrix.needsUpdate=density.needsUpdate=clip.needsUpdate=true;
  };
}
