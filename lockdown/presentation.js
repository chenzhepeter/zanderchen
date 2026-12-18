import { detail, surface, unitBox } from './scenery.js';
import { WEAPONS, alive } from './match.js';
import { GADGETS, smokeGrowth, smokeDensity } from './equipment.js';
import { MEDKIT_POINTS, AMMO_POINTS, UPPER, upperAt } from './tower.js';
import { character, updateCharacter } from './characters.js';
import { Model, enamel, cloth, bevel } from './model.js';
import { firstPerson } from './firstperson.js';
import { contactShadows } from './contacts.js';
import { explosions } from './explosion.js';
import { metroMetal } from './soundscape.js';
const T=globalThis.THREE;
const ball=new T.SphereGeometry(1,12,9), tube=new T.CylinderGeometry(.89,1,1,12);
const dark=surface(0x252b31,.67,.36), gun=surface(0x58636b,.44,.62), gear=surface(0x5e7181,.62,.39);
const brushed=surface(0x9caab0,.47,.51),graphite=surface(0x15191d,.66,.25);
const blue=new T.MeshBasicMaterial({color:0x8be6f4});
const copper=surface(0xa38659,.45,.65);
const billboard=new T.PlaneGeometry(1,1);
const transform=new T.Object3D();
const shardShape=new T.Shape();
shardShape.moveTo(0,.55);shardShape.lineTo(-.46,-.32);shardShape.lineTo(.17,-.55);shardShape.lineTo(.47,.24);shardShape.closePath();
const shardGeometry=new T.ShapeGeometry(shardShape);
const utilityColors=Object.fromEntries(Object.entries(GADGETS).map(([k,g])=>[k,new T.MeshBasicMaterial({color:g.color})]));

// Carry the original surface finish through the first-person mesh merge.
// Two normalized bytes per vertex keep matte grips and metal highlights distinct.
const closeup=enamel.clone();
closeup.onBeforeCompile=shader=>{
  shader.vertexShader='attribute vec2 finish; varying vec2 vFinish;\n'+shader.vertexShader
    .replace('#include <begin_vertex>','#include <begin_vertex>\n vFinish=finish;');
  shader.fragmentShader='varying vec2 vFinish;\n'+shader.fragmentShader
    .replace('#include <roughnessmap_fragment>','float roughnessFactor=vFinish.x;')
    .replace('#include <metalnessmap_fragment>','float metalnessFactor=vFinish.y;');
};

function heldGun(kind){
  const rig=new T.Group();
  const add=(mat,x,y,z,w,h,d)=>detail(rig,mat,unitBox,x,y,z,w,h,d);
  const rifle=kind!==1;
  detail(rig,dark,bevel,0,0,rifle?-.51:-.49,.112,.115,rifle?.46:.27);
  detail(rig,gun,bevel,0,.055,rifle?-.54:-.52,.114,.062,rifle?.48:.30);
  if(rifle){
    detail(rig,gear,bevel,0,.004,-.784,.083,.079,.285);
    add(graphite,0,.087,-.553,.095,.005,.332);
    for(let i=0;i<12;i++){
      const z=-.415-i*.027;
      add(gun,0,.094,z,.111,.015,.014);
      add(gear,0,.101,z+.005,.105,.002,.003);
      add(dark,0,.101,z,.021,.002,.012);
    }
    // Layered plates, rim highlights and a small geometric squad badge.
    detail(rig,dark,bevel,0,.053,-.357,.118,.069,.073);
    add(graphite,0,.088,-.353,.089,.004,.048);
    for(let i=-1;i<=1;i++)add(brushed,.018*i,.091,-.36,.008,.002,.021).rotation.y=-.35;
    add(copper,0,.091,-.338,.041,.002,.003);
    add(graphite,0,.023,-.279,.078,.041,.006);
    for(let i=-2;i<3;i++)add(gun,i*.013,.023,-.275,.006,.031,.003);
    add(copper,.058,.045,-.53,.006,.031,.102);
    for(const s of [-1,1]){
      add(gear,s*.054,-.033,-.535,.014,.025,.25);
      add(brushed,s*.055,.066,-.535,.006,.005,.219);
      add(graphite,s*.056,.033,-.511,.008,.037,.204);
      add(gear,s*.061,.031,-.518,.004,.015,.156);
      add(copper,s*.064,.033,-.453,.003,.012,.027);
      for(const z of [-.391,-.626])detail(rig,brushed,tube,s*.058,.04,z,.012,.007,.012).rotation.z=Math.PI/2;
      for(let i=0;i<5;i++)add(dark,s*.043,.016,-.702-i*.033,.013,.016,.021);
    }
    detail(rig,gear,tube,.062,.043,-.465,.013,.022,.013).rotation.z=Math.PI/2;
    add(dark,0,-.114,-.55,.084,.171,.109).rotation.x=.20;
    detail(rig,gun,tube,0,.004,-.98,.022,.18,.022).rotation.x=Math.PI/2;
    detail(rig,dark,tube,0,.004,-1.071,.032,.121,.032).rotation.x=Math.PI/2;
    detail(rig,dark,bevel,0,.113,-.68,.116,.031,.16);
    add(gear,0,.119,-.594,.083,.012,.015);
    add(blue,0,.119,-.585,.021,.004,.005);
    for(const s of [-1,1]){
      add(dark,.049*s,.151,-.667,.016,.068,.047);
      add(gear,.041*s,.194,-.667,.015,.032,.047).rotation.z=s*.53;
      add(brushed,.046*s,.15,-.643,.003,.03,.002);
      add(blue,.05*s,.17,-.641,.006,.007,.003);
      detail(rig,gear,tube,.058*s,.125,-.675,.021,.022,.021).rotation.z=Math.PI/2;
    }
    add(dark,0,.205,-.667,.072,.012,.047);
    add(gear,0,.211,-.667,.064,.002,.047);
    if(kind===2){
      detail(rig,dark,tube,0,.164,-.59,.061,.242,.061).rotation.x=Math.PI/2;
      detail(rig,gear,tube,0,.164,-.715,.069,.064,.069).rotation.x=Math.PI/2;
      detail(rig,surface(0x426273,.21,.45),ball,0,.164,-.757,.052,.052,.012);
      detail(rig,gun,tube,0,.004,-1.19,.023,.27,.023).rotation.x=Math.PI/2;
    }
  }else{
    for(let i=0;i<6;i++)for(const s of [-1,1])add(dark,s*.056,.066,-.45-i*.016,.008,.027,.009);
    detail(rig,dark,bevel,0,.088,-.507,.089,.013,.124);
    add(gear,0,.108,-.613,.024,.039,.029);
    add(blue,0,.119,-.597,.011,.013,.007);
    for(const s of [-1,1]){
      add(dark,s*.031,.099,-.399,.025,.03,.027);
      add(blue,s*.03,.104,-.385,.01,.008,.003);
      add(brushed,s*.053,.066,-.55,.004,.004,.119);
    }
  }
  add(dark,0,-.084,-.38,.071,.153,.077).rotation.x=-.38;
  const batch=new Model(),finish=[];
  for(const child of rig.children){
    const {position:p,rotation:r,scale:s}=child;
    batch.add(child.geometry,child.material.color.getHex(),p.x,p.y,p.z,s.x,s.y,s.z,r.x,r.y,r.z);
    const {roughness=.32,metalness=0}=child.material;
    for(let i=0;i<child.geometry.attributes.position.count;i++)finish.push(roughness*255,metalness*255);
  }
  const geometry=batch.geometry();
  geometry.setAttribute('finish',new T.Uint8BufferAttribute(finish,2,true));
  return new T.Mesh(geometry,closeup);
}

function flareTexture(){
  const c=document.createElement('canvas');c.width=c.height=96;
  const ctx=c.getContext('2d'),g=ctx.createRadialGradient(48,48,0,48,48,47);
  g.addColorStop(0,'#fff');g.addColorStop(.08,'#fff9e9');g.addColorStop(.27,'#ffc15e88');g.addColorStop(1,'#ff9d4300');
  ctx.fillStyle=g;ctx.fillRect(0,0,96,96);return new T.CanvasTexture(c);
}

function cloudTexture(){
  const c=document.createElement('canvas');c.width=c.height=128;
  const ctx=c.getContext('2d');
  for(let i=0;i<27;i++){
    const rad=19+13*(i%5)/4, theta=i*2.39996, distance=30*Math.sqrt(i/27);
    const x=64+Math.sin(theta)*distance,y=64+Math.cos(theta)*distance;
    const grad=ctx.createRadialGradient(x,y,0,x,y,rad);
    grad.addColorStop(0,'rgba(224,233,237,.31)');grad.addColorStop(.50,'rgba(207,221,227,.11)');grad.addColorStop(1,'rgba(205,220,227,0)');
    ctx.fillStyle=grad;ctx.fillRect(x-rad,y-rad,rad*2,rad*2);
  }
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;return map;
}

function equipmentMesh(e){
  const o=new T.Group();
  if(e.key==='grenade'||e.key==='smoke'){
    detail(o,dark,tube,0,0,0,.095,.22,.095);
    detail(o,utilityColors[e.key],tube,0,.045,0,.097,.048,.097);
  }else{
    detail(o,dark,bevel,0,.11,0,.44,.21,.34);
    detail(o,gear,bevel,0,.217,0,.25,.035,.16);
    detail(o,utilityColors[e.key],unitBox,0,.25,0,.077,.018,.064);
    if(e.key==='trip'){
      const line=new T.Group();o.add(line);
      line.rotation.y=Math.atan2(-e.az,e.ax);
      detail(line,utilityColors.trip,unitBox,(e.right-e.left)/2,.29,0,e.left+e.right,.018,.020);
    }
  }
  return o;
}

function braceMesh(e){
  const o=new T.Group(),long=e.w>e.d, len=long?e.w:e.d;
  o.rotation.y=long?0:Math.PI/2;
  detail(o,gear,unitBox,0,e.h*.5,0,len,e.h,.17,true);
  for(let i=0;i<6;i++) detail(o,dark,unitBox,0,.23+i*.37,0,len,.07,.23,true);
  detail(o,utilityColors.wedge,unitBox,0,1.18,0,len*.27,.075,.25);
  for(const s of [-1,1])detail(o,copper,bevel,s*len*.32,.37,0,.14,.73,.45,true);
  o.traverse(child=>{child.castShadow=false;});
  return o;
}

function batch(scene,name,geometry,material,count){
  const mesh=new T.InstancedMesh(geometry,material,count);
  mesh.name=name;mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(mesh);
  return mesh;
}

// The lid, both side labels and camera-facing icon sample the same tile.
// Only the floating quad receives a view-space offset, so the GPU keeps it
// facing the viewer even in the secondary camera without per-frame uploads.
function supplyBadges(scene,capacity){
  const sheet=document.createElement('canvas');
  sheet.width=96;sheet.height=48;
  const ink=sheet.getContext('2d');
  ink.fillStyle='#52151e';ink.fillRect(0,0,48,48);
  ink.fillStyle='#fff1ed';ink.fillRect(3,3,42,42);
  ink.fillStyle='#d7223a';ink.fillRect(8,20,32,8);ink.fillRect(20,8,8,32);
  const amber='#ffbd49';
  ink.fillStyle=amber;ink.fillRect(48,0,48,48);
  ink.fillStyle='#1c2529';ink.fillRect(51,3,42,42);
  ink.fillStyle=amber;
  for(let i=0;i<3;i++){
    const x=58+i*10,y=25-i*7;
    ink.fillRect(x,y,8,37-y);ink.fillRect(x+2,y-2,4,2);
  }
  const atlas=new T.CanvasTexture(sheet);atlas.colorSpace=T.SRGBColorSpace;
  const geometry=new T.BufferGeometry(),p=[],uv=[],offset=[],indices=[];
  for(let face=0;face<4;face++){
    const k=face*4;
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      if(face===0)p.push(0,.66,0);
      else if(face===1)p.push(u*.145,.302,-v*.145);
      else{
        const side=face===2?1:-1;
        p.push(side*u*.073,.126+v*.073,side*.256);
      }
      offset.push(face?0:u*.22,face?0:v*.22);
      uv.push(.5+u*.48,.5+v*.48);
    }
    indices.push(k,k+1,k+2,k,k+2,k+3);
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setAttribute('offset',new T.Float32BufferAttribute(offset,2));
  geometry.setAttribute('tile',new T.InstancedBufferAttribute(new Float32Array(capacity),1));
  geometry.setIndex(indices);
  const material=new T.ShaderMaterial({
    uniforms:{atlas:{value:atlas}},toneMapped:false,
    vertexShader:`
      attribute float tile;
      attribute vec2 offset;
      varying vec2 badgeUV;
      void main(){
        badgeUV=vec2((uv.x+tile)*.5,uv.y);
        vec4 point=modelViewMatrix*instanceMatrix*vec4(position,1.);
        point.xy+=offset;
        gl_Position=projectionMatrix*point;
      }`,
    fragmentShader:`
      uniform sampler2D atlas;
      varying vec2 badgeUV;
      void main(){
        gl_FragColor=texture2D(atlas,badgeUV);
        #include <colorspace_fragment>
      }`,
  });
  // Shader uniforms are nested, so the renderer swap cannot discover this
  // texture through the usual material.map property.
  material.addEventListener('dispose',()=>atlas.dispose());
  return batch(scene,'supply-badges',geometry,material,capacity);
}

// Both pickup types share two draws. Repack only the slots that changed when
// a case is collected or the round resets. These never cast cached shadows.
function supplies(scene){
  const model=new Model(),capacity=MEDKIT_POINTS.length+AMMO_POINTS.length;
  model.add(bevel,0xffffff,0,.12,0,.70,.24,.50);
  model.add(bevel,0xffffff,0,.25,0,.72,.09,.52);
  for(const x of [-.237,.237])model.box(0x343e46,x,.237,0,.053,.129,.536);
  const cases=batch(scene,'supply-cases',model.geometry(),cloth,capacity);
  const badges=supplyBadges(scene,capacity),tile=badges.geometry.attributes.tile;
  const colors=[new T.Color(0xfff0df),new T.Color(0xffbd49)],visible=[];
  cases.receiveShadow=true;
  let count,dirty;
  function add(items,type){
    for(const item of items){
      if(item.used)continue;
      const slot=count++;
      if(visible[slot]===item)continue;
      visible[slot]=item;
      transform.position.set(item.x,item.y,item.z);
      transform.rotation.set(0,item.id*1.3+.3,0);
      transform.scale.setScalar(1);transform.updateMatrix();
      cases.setMatrixAt(slot,transform.matrix);
      cases.setColorAt(slot,colors[type]);
      badges.setMatrixAt(slot,transform.matrix);
      tile.setX(slot,type);
      dirty=true;
    }
  }
  return function update(kits=[],packs=[]){
    count=0;dirty=false;
    add(kits,0);add(packs,1);
    visible.length=count;
    cases.count=badges.count=count;
    cases.visible=badges.visible=count>0;
    if(dirty){
      cases.instanceMatrix.needsUpdate=cases.instanceColor.needsUpdate=true;
      badges.instanceMatrix.needsUpdate=tile.needsUpdate=true;
    }
  };
}

// A fixed set of GPU buffers serves all shots in the round. Use short-lived
// chips for stone and timber, and warm sparks for the metal furnishings.
function impacts(scene){
  const metal=new Set(['frame','brace','server','rail','shelf','trap']);
  const wood=new Set(['crate','desk','table','case']);
  const chips=batch(scene,'impact-chips',new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial(),48);
  const fragments=Array.from({length:48},()=>({born:-Infinity,velocity:new T.Vector3(),color:new T.Color()}));
  const traces=Array.from({length:16},()=>({until:0,start:new T.Vector3(),end:new T.Vector3()}));
  const lines=new T.LineSegments(new T.BufferGeometry(),
    new T.LineBasicMaterial({color:0xffd1a4,depthWrite:false,transparent:true,opacity:.49}));
  const positions=new T.BufferAttribute(new Float32Array(traces.length*6),3).setUsage(T.DynamicDrawUsage);
  lines.geometry.setAttribute('position',positions);
  lines.name='traces';lines.frustumCulled=false;
  scene.add(lines);
  let index=0,slot=0;
  function reset(){
    for(const p of fragments)p.born=-Infinity;
    for(const t of traces)t.until=0;
    lines.visible=chips.visible=false;
  }
  reset();
  function spawn(game,e,start){
    if(e.actor===game.player||e.actor.id%2===0){
      const line=traces[index++%traces.length];
      line.start.copy(start);
      line.end.fromArray(e.to);
      line.until=game.time+.042;
    }
    if(e.surface&&e.normal){
      const steel=game.mapId==='metro'&&metroMetal(e.surface,e.to);
      scatter(game.time,e.to,e.normal,steel?'frame':e.surface);
    }
  }
  function scatter(now,origin,normal,surface,count=5){
    const spark=metal.has(surface),timber=wood.has(surface);
    for(let i=0;i<count;i++){
      const p=fragments[slot++%fragments.length];
      p.born=now;p.origin=origin;
      p.color.setHex(spark?i%2?0xffbf53:0xffedaf:timber?0xbc9167:0xc1b8b1);
      p.size=spark?.009:.011+Math.random()*.014;
      p.velocity.set(Math.random()*2-1,Math.random()*2-.2,Math.random()*2-1);
      const speed=(.75+Math.random())*(spark?1.7:1);
      p.velocity.x+=speed*normal[0];p.velocity.y+=speed*normal[1];p.velocity.z+=speed*normal[2];
    }
  }
  function update(now){
    let count=0;
    for(const line of traces){
      if(line.until<=now)continue;
      line.start.toArray(positions.array,count++*3);
      line.end.toArray(positions.array,count++*3);
    }
    lines.visible=count>0;
    if(count){lines.geometry.setDrawRange(0,count);positions.needsUpdate=true;}
    count=0;
    for(const p of fragments){
      const age=now-p.born;
      if(age>.31)continue;
      const size=p.size*(1-age/.31);
      transform.position.fromArray(p.origin).addScaledVector(p.velocity,age);
      transform.position.y-=4.9*age*age;
      transform.rotation.set(age*11,age*9,p.velocity.x);
      transform.scale.set(size,size*2.45,size);
      transform.updateMatrix();chips.setMatrixAt(count,transform.matrix);
      chips.setColorAt(count,p.color);
      count++;
    }
    chips.count=count;chips.visible=count>0;
    if(count){chips.instanceMatrix.needsUpdate=chips.instanceColor.needsUpdate=true;}
  }
  return {spawn,scatter,update,reset};
}

// Five panes share one draw, including the pieces that settle on the floor.
function glassFragments(scene){
  const piecesPerPane=30;
  const mat=new T.MeshBasicMaterial({color:0xc2e9f8,side:T.DoubleSide,transparent:true,opacity:.77,depthWrite:false});
  mat.forceSinglePass=true;
  const shards=batch(scene,'glass-shards',shardGeometry,mat,piecesPerPane*5);
  const glint=new T.Color();
  const pieces=Array.from({length:shards.count},()=>({}));
  const signed=()=>Math.random()*2-1;
  let next=0,until=0;
  function reset(){
    until=next=shards.count=0;shards.visible=false;
    for(const p of pieces)p.born=-Infinity;
  }
  reset();
  function burst(game,e){
    const pane=e.pane,alongX=pane.w>pane.d;
    until=game.time+5;
    for(let i=0;i<piecesPerPane;i++){
      const p=pieces[next++%pieces.length],scatter=i>9;
      p.born=game.time;
      p.x=scatter?pane.x+(alongX?signed()*pane.w*.47:0):e.x+signed()*.12;
      p.y=scatter?pane.y+Math.random()*pane.h:e.y+signed()*.16;
      p.z=scatter?pane.z+(alongX?0:signed()*pane.d*.47):e.z+signed()*.12;
      const push=(scatter?.75:1.65)+Math.random()*.9;
      p.vx=e.direction[0]*push+signed()*.9;p.vy=Math.random()*2.5+.4;p.vz=e.direction[2]*push+signed()*.9;
      p.spin=signed()*10;p.tilt=Math.random()*Math.PI;p.size=(scatter?.055:.023)+Math.random()*(scatter?.105:.043);
      // Solve the time of contact once. Let fragments that miss a bridge
      // descend through its opening rather than hanging in mid-air.
      const flight=floor=>(p.vy+Math.sqrt(p.vy*p.vy+19.6*Math.max(0,p.y-floor)))/9.8;
      p.floor=(pane.y>=UPPER?UPPER:0)+.023;
      p.hit=flight(p.floor);
      if(p.floor>UPPER&&!(game.map?.upperAt??upperAt)(p.x+p.vx*p.hit,p.z+p.vz*p.hit)){
        p.floor=.023;p.hit=flight(p.floor);
      }
    }
  }
  function update(now){
    if(now>=until){shards.visible=false;return;}
    let count=0;
    for(const p of pieces){
      const age=now-p.born;
      if(age>=5)continue;
      const t=Math.min(age,p.hit);
      const bounce=Math.min(.19,age-t);
      const height=age<p.hit?p.y+p.vy*t-4.9*t*t:p.floor+4.9*bounce*(.19-bounce);
      transform.position.set(p.x+p.vx*t,height,p.z+p.vz*t);
      if(age>=p.hit)transform.rotation.set(-Math.PI/2,0,p.tilt+p.spin*t);
      else transform.rotation.set(p.tilt+p.spin*t,p.spin*t*.73,p.tilt-p.spin*t*.28);
      transform.scale.setScalar(p.size*Math.min(1,5-age));
      transform.updateMatrix();
      const facing=Math.cos(transform.rotation.x)*Math.cos(transform.rotation.y);
      const sheen=.66+.36*facing*facing+.28*Math.abs(Math.sin(p.tilt+2*t));
      shards.setColorAt(count,glint.setScalar(sheen));
      shards.setMatrixAt(count++,transform.matrix);
    }
    shards.visible=count>0;shards.count=count;shards.instanceMatrix.needsUpdate=true;
    if(count)shards.instanceColor.needsUpdate=true;
  }
  return {burst,update,reset};
}

// Only the screen overlay is feathered. World billboards and AI use the same
// growth and lifetime as before, including at the outer edge.
export function mistOpacity(game,point){
  let alpha=0;
  for(const fog of game.smokes){
    const depth=fog.radius*smokeGrowth(game,fog)
      -Math.hypot(point.x-fog.x,(point.y-fog.y-1.08)*1.72,point.z-fog.z);
    alpha=Math.max(alpha,T.MathUtils.smoothstep(depth,0,.36)*smokeDensity(game,fog));
  }
  return .78*alpha;
}

// Concurrent events share a single additive draw. Keep just one light in
// the shading program and let the strongest nearby pulse drive it.
function lightBursts(scene,camera){
  const light=new T.PointLight(0xffbe78,0,7.5,1.75);scene.add(light);
  const mesh=batch(scene,'light-bursts',billboard,new T.MeshBasicMaterial({
    map:flareTexture(),color:0xffbd72,depthWrite:false,transparent:true,blending:T.AdditiveBlending,
  }),16);
  const pulses=Array.from({length:mesh.count},()=>({point:new T.Vector3()}));
  const brightness=new T.Color();
  let next=0,until=0;
  function reset(){
    light.intensity=next=until=mesh.count=0;mesh.visible=false;
    for(const p of pulses){p.until=0;p.actorId=null;}
  }
  reset();
  return {
    reset,
    add(now,point,size,power,duration,source=null){
      const p=pulses[next++%pulses.length];
      p.point.copy(point);p.size=size;p.power=power;p.duration=duration;
      p.until=now+duration;p.actorId=source?.id??null;
      p.offset=source?.weapon===1?-.18:-.563;
      until=Math.max(until,p.until);
    },
    update(game,figures,view,reduced){
      light.intensity=0;
      const now=game.effectTime??game.time;
      if(now>=until){mesh.visible=false;return;}
      let count=0,best=0;
      for(const p of pulses){
        if(p.until<=now)continue;
        const point=p.point;
        if(p.actorId===game.player.id)view.flashPosition(point);
        else if(p.actorId!==null){
          const fig=figures.get(p.actorId);
          if(fig?.skin.visible)fig.item.localToWorld(point.set(0,.014,p.offset));
        }
        const fade=Math.min(1,(p.until-now)/(.88*p.duration))*(reduced?.35:1);
        transform.position.copy(point);
        transform.quaternion.copy(camera.quaternion);
        transform.scale.setScalar(p.size*(.75+.25*fade));
        transform.updateMatrix();
        mesh.setMatrixAt(count,transform.matrix);
        mesh.setColorAt(count++,brightness.setScalar(fade));
        const value=p.power*fade/(1+point.distanceToSquared(camera.position));
        if(value>best){
          best=value;light.position.copy(point);light.intensity=p.power*fade;
        }
      }
      mesh.visible=count>0;mesh.count=count;
      if(count){mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;}
    },
  };
}

export function combatVisuals(scene,camera){
  const figures=new Map(), objects=new Map();
  const glass=glassFragments(scene);
  const updateSupplies=supplies(scene), marks=impacts(scene);
  const updateContacts=contactShadows(scene);
  const view=firstPerson(camera,WEAPONS.map((_,i)=>heldGun(i)));
  const bursts=lightBursts(scene,camera),blastEffects=explosions(scene,camera);
  const cloud=cloudTexture();
  const shown=new Set();

  function addObject(key,node,dispose){scene.add(node);objects.set(key,{node,dispose});return node;}
  function fieldEffects(game){
    shown.clear();
    updateSupplies(game.medkits,game.ammoPacks);
    for(const e of game.devices){
      const key='device'+e.serial;shown.add(key);
      const node=objects.get(key)?.node||addObject(key,equipmentMesh(e));
      node.position.set(e.x,e.y,e.z);
      if(e.vx!==undefined)node.rotation.x=game.time*11+e.serial;
      if(e.key==='trip')node.children.at(-1).visible=e.armAt<=game.time;
    }
    for(const e of game.wedges){
      const key='brace'+e.serial;shown.add(key);
      const node=objects.get(key)?.node||addObject(key,braceMesh(e));
      node.position.set(e.x,e.y,e.z);
    }
    for(const e of game.smokes){
      const key='smoke'+e.serial;shown.add(key);
      let o=objects.get(key)?.node;
      if(!o){
        const mat=new T.MeshBasicMaterial({map:cloud,color:0xdce6e9,transparent:true,depthWrite:false});
        o=batch(scene,key,billboard,mat,10);
        objects.set(key,{node:o,dispose(){mat.dispose();o.dispose();}});
      }
      o.position.set(e.x,e.y,e.z);
      const age=(game.effectTime??game.time)-e.born,radius=e.radius*smokeGrowth(game,e);
      const density=smokeDensity(game,e);
      // Fade four overlapping layers when the cloud fills the viewport.
      // Compensate their transmittance, without changing the lifetime curve.
      const coverage=(1-T.MathUtils.smoothstep(camera.position.distanceTo(o.position),2.3,5.6))
        *T.MathUtils.smoothstep(density,.35,.72);
      o.count=coverage===1?6:10;
      o.material.opacity=coverage?1-Math.pow(1-.86*density,10/(10-4*coverage)):.86*density;
      transform.quaternion.copy(camera.quaternion);
      for(let i=0;i<o.count;i++){
        const theta=i*2.3999+age*(.14+.009*(i%3));
        const r=Math.sqrt(i/10)*radius*.63*(i<6?1+coverage*.2:1);
        transform.position.set(Math.cos(theta)*r,1.08+radius*((i%3-1)*.115+Math.sin(theta*.83)*.037),Math.sin(theta)*r);
        const size=radius*(i<6?1:1-coverage);
        transform.scale.set((.83+i%3*.155)*size,(.65+i%3*.088)*size,1);
        transform.updateMatrix();o.setMatrixAt(i,transform.matrix);
      }
      o.instanceMatrix.needsUpdate=true;
    }
    for(const [key,o] of objects){
      if(shown.has(key))continue;
      scene.remove(o.node);o.dispose?.();objects.delete(key);
    }
  }
  return {
    headPosition(id,out){
      const v=figures.get(id);
      return v?.skin.visible?v.head.getWorldPosition(out):null;
    },
    reset(){
      for(const v of figures.values()){scene.remove(v.skin);v.skin.skeleton.dispose();}
      figures.clear();
      view.reset();marks.reset();updateSupplies();
      glass.reset();
      for(const o of objects.values()){scene.remove(o.node);o.dispose?.();}objects.clear();
    bursts.reset();blastEffects.reset();
    },
    event(game,e){
      view.event(game,e);
      if(e.type==='glassBreak'){glass.burst(game,e);return;}
      if(e.type==='trapHit'||e.type==='trapBroken')
        return marks.scatter(game.time,[e.x,e.y,e.z],[0,1,0],'trap',e.type==='trapHit'?2:5);
      if(e.type==='blast'||e.type==='braceBroken'){
        const large=e.type==='blast', grenade=large&&e.key==='grenade';
        if(grenade)blastEffects.add(game.time,e);
        bursts.add(game.time,transform.position.set(e.x,e.y+.4,e.z),
          grenade?6.6:large?4.5:1.4,grenade?79:large?55:12,grenade?.23:.17);
        return;
      }
      if(e.type!=='shot')return;
      const start=new T.Vector3().fromArray(e.from),delta=new T.Vector3().fromArray(e.to).sub(start);
      const length=delta.length();
      start.addScaledVector(delta,Math.min(.95,(e.actor===game.player?1.05:.59)/Math.max(.001,length)));
      marks.spawn(game,e,start);
      const local=e.actor===game.player;
      bursts.add(game.time,start,local?.43:.34,local?15:10,.081,e.actor);
    },
    update(game,dt,active,observer,aim,zoom=Number(aim),landing=0,reduced=false,options={}){
      fieldEffects(game);
      glass.update(game.effectTime??game.time);
      for(const a of game.actors){
        if(a===game.player&&alive(a)){
          const previous=figures.get(a.id);
          if(previous)previous.skin.visible=false;
          continue;
        }
        if(!figures.has(a.id))figures.set(a.id,character(scene,a));
        const shown=a!==observer||!alive(game.player)&&(a===game.player.killer||a===game.player);
        updateCharacter(figures.get(a.id),a,game,dt,observer,shown,options);
      }
      updateContacts(figures,game,options);
      marks.update(game.effectTime??game.time);
      view.update(game,dt,active,observer,aim,zoom,landing,reduced);
      blastEffects.update(game,reduced);
      bursts.update(game,figures,view,reduced);
    },
  };
}
