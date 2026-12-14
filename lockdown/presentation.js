import { detail, surface, unitBox } from './scenery.js';
import { DEFUSE_TIME } from './tower.js';
import { WEAPONS, alive, rayWorld } from './match.js';
import { GADGETS } from './equipment.js';
const T=globalThis.THREE;
const ball=new T.SphereGeometry(1,12,9), tube=new T.CylinderGeometry(.89,1,1,12);
const plate=new T.Shape();
plate.moveTo(-.38,-.38);plate.lineTo(.38,-.38);plate.lineTo(.38,.38);plate.lineTo(-.38,.38);plate.closePath();
const bevel=new T.ExtrudeGeometry(plate,{depth:.76,bevelEnabled:true,bevelSize:.12,bevelThickness:.12,bevelSegments:2});
bevel.translate(0,0,-.38);
const dark=surface(0x242b32,.67,.36), gun=surface(0x414c55,.44,.62), gear=surface(0x455562,.62,.39);
const navy=surface(0x284764,.85), navyPants=surface(0x2a3947,.84), navyVest=surface(0x325a76,.75);
const olive=[0x786e49,0x626343,0x83624f,0x736762,0x655c54].map(color=>surface(color,.82));
const wraps=[0x945d48,0x775645,0x876a4e].map(color=>surface(color,.88));
const skin=[0xbe9274,0xa77b64,0xd2a286,0x9a6d57].map(color=>surface(color,.79));
const blue=new T.MeshBasicMaterial({color:0x8be6f4});
const copper=surface(0xa38659,.45,.65);
const medShell=surface(0xfff0df,.54,.12);
const medRed=new T.MeshBasicMaterial({color:0xd7223a,toneMapped:false});
const medBadge=document.createElement('canvas');
medBadge.width=medBadge.height=48;
const medInk=medBadge.getContext('2d');
medInk.fillStyle='#52151e';medInk.fillRect(0,0,48,48);
medInk.fillStyle='#fff1ed';medInk.fillRect(3,3,42,42);
medInk.fillStyle='#d7223a';medInk.fillRect(8,20,32,8);medInk.fillRect(20,8,8,32);
const medTexture=new T.CanvasTexture(medBadge);
medTexture.colorSpace=T.SRGBColorSpace;
const medMarker=new T.SpriteMaterial({map:medTexture,depthWrite:false,toneMapped:false});
const shardShape=new T.Shape();
shardShape.moveTo(0,.55);shardShape.lineTo(-.46,-.32);shardShape.lineTo(.17,-.55);shardShape.lineTo(.47,.24);shardShape.closePath();
const shardGeometry=new T.ShapeGeometry(shardShape);
const utilityColors=Object.fromEntries(Object.entries(GADGETS).map(([k,g])=>[k,new T.MeshBasicMaterial({color:g.color})]));
const spawnRing=new T.RingGeometry(.39,.43,32);
const guardRing=new T.MeshBasicMaterial({color:0xf4976e,side:T.DoubleSide,transparent:true,opacity:.73,depthWrite:false});
const unitRing=guardRing.clone();unitRing.color.setHex(0x94dfef);

function joint(parent,x,y,z){const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g;}

function body(scene,a){
  const unit=a.team==='unit',cloth=unit?navy:olive[a.id%olive.length],face=skin[a.id%skin.length];
  const root=new T.Group();scene.add(root);
  const pose=joint(root,0,0,0), chest=joint(pose,0,.91,0), head=joint(chest,0,.64,-.018);
  detail(pose,unit?navyPants:cloth,ball,0,.86,0,.22,.16,.135,true);
  detail(chest,cloth,tube,0,.27,0,.252,.51,.139,true);
  detail(chest,unit?navyVest:olive[(a.id+2)%5],ball,0,.25,-.024,.246,.225,.153,true);
  detail(chest,face,tube,0,.52,0,.061,.15,.073);
  detail(head,face,ball,0,.015,0,.111,.151,.111,true);
  detail(head,face,ball,0,-.029,-.09,.052,.07,.038);
  for(const x of [-.103,.103])detail(head,face,ball,x,0,0,.025,.048,.035);
  if(unit){
    detail(head,gear,ball,0,.065,.019,.146,.103,.147,true);
    detail(head,dark,unitBox,0,.032,-.11,.212,.052,.054);
    detail(head,navy,unitBox,-.128,.021,.027,.077,.097,.079);
    detail(chest,navyVest,unitBox,0,.262,.129,.278,.32,.15);
    for(const x of [-.15,0,.15])detail(chest,dark,unitBox,x,.15,-.175,.083,.132,.052);
    detail(chest,blue,unitBox,.17,.355,-.15,.092,.04,.016);
  }else{
    detail(head,olive[(a.id+1)%5],ball,0,.078,.009,.122,.078,.12,true);
    const brim=detail(head,cloth,ball,0,.055,-.103,.126,.021,.105);
    brim.rotation.x=-.16;
    detail(head,wraps[a.id%3],ball,0,-.08,-.016,.122,.084,.126);
    const strap=detail(chest,dark,unitBox,0,.23,-.159,.073,.51,.025);strap.rotation.z=.58;
    detail(chest,wraps[a.id%3],unitBox,.19,.14,.068,.13,.16,.133);
  }
  const arms=[],legs=[];
  for(const s of [-1,1]){
    const shoulder=joint(chest,s*.245,.414,0),elbow=joint(shoulder,0,-.218,0);
    shoulder.rotation.z=s*.095;
    detail(shoulder,cloth,ball,0,-.109,0,.091,.165,.086,true);
    detail(elbow,unit?navy:face,tube,0,-.107,0,.063,.235,.061,true);
    detail(elbow,unit?dark:face,ball,0,-.234,0,.049,.06,.048);
    const leg=joint(pose,.109*s,.847,0),knee=joint(leg,0,-.386,0);
    detail(leg,unit?navyPants:cloth,tube,0,-.186,0,.104,.41,.11,true);
    detail(knee,unit?navyPants:olive[a.id%5],tube,0,-.19,0,.079,.39,.08,true);
    detail(knee,dark,ball,0,-.391,-.055,.087,.059,.155,true);
    if(unit)detail(knee,gear,ball,0,-.054,-.065,.078,.093,.041);
    arms.push({shoulder,elbow});legs.push({leg,knee});
  }
  const w=joint(chest,.116,.384,-.29);
  const weapons=WEAPONS.map((_,i)=>{
    const item=new T.Group();w.add(item);
    const long=i===2, sidearm=i===1;
    detail(item,dark,bevel,0,0,-.062,.094,.085,sidearm?.20:long?.49:.44);
    detail(item,unit?gun:cloth,bevel,0,.008,sidearm?-.13:-.29,.071,.067,sidearm?.15:.21);
    detail(item,gun,tube,0,0,sidearm?-.19:long?-.51:-.43,.024,long?.42:.23,.024).rotation.x=Math.PI/2;
    detail(item,gun,bevel,0,-.08,-.084,.061,.123,.084).rotation.x=.20;
    if(long)detail(item,dark,tube,0,.071,-.176,.047,.22,.047).rotation.x=Math.PI/2;
    return item;
  });
  const held=detail(chest,utilityColors.grenade,tube,.17,.4,-.32,.065,.15,.065);
  held.visible=false;
  const ring=detail(root,unit?unitRing:guardRing,spawnRing,0,.022,0,1,1,1);ring.rotation.x=-Math.PI/2;
  return {root,pose,chest,head,arms,legs,weapons,w,held,ring,phase:a.id*.83};
}

function heldGun(camera,kind){
  const rig=new T.Group();camera.add(rig);
  const add=(mat,x,y,z,w,h,d)=>detail(rig,mat,unitBox,x,y,z,w,h,d);
  const rifle=kind!==1;
  detail(rig,dark,bevel,0,0,rifle?-.51:-.49,.112,.115,rifle?.46:.27);
  detail(rig,gun,bevel,0,.055,rifle?-.54:-.52,.114,.062,rifle?.48:.30);
  if(rifle){
    detail(rig,gear,bevel,0,.004,-.784,.083,.079,.285);
    for(let i=0;i<12;i++)add(gun,0,.092,-.415-i*.027,.116,.015,.014);
    add(copper,.058,.045,-.53,.006,.031,.102);
    for(const s of [-1,1]){
      add(gear,s*.054,-.033,-.535,.014,.025,.25);
      for(let i=0;i<5;i++)add(dark,s*.043,.016,-.702-i*.033,.013,.016,.021);
    }
    detail(rig,gear,tube,.062,.043,-.465,.013,.022,.013).rotation.z=Math.PI/2;
    add(dark,0,-.114,-.55,.084,.171,.109).rotation.x=.20;
    detail(rig,gun,tube,0,.004,-.98,.022,.18,.022).rotation.x=Math.PI/2;
    detail(rig,dark,tube,0,.004,-1.071,.032,.121,.032).rotation.x=Math.PI/2;
    add(gun,0,.13,-.68,.106,.025,.16);
    add(dark,-.042,.166,-.68,.024,.077,.028);
    add(dark,.042,.166,-.68,.024,.077,.028);
    add(blue,0,.142,-.76,.009,.022,.015);
    if(kind===2){
      detail(rig,dark,tube,0,.164,-.59,.061,.242,.061).rotation.x=Math.PI/2;
      detail(rig,gear,tube,0,.164,-.715,.069,.064,.069).rotation.x=Math.PI/2;
      detail(rig,surface(0x426273,.21,.45),ball,0,.164,-.757,.052,.052,.012);
      detail(rig,gun,tube,0,.004,-1.19,.023,.27,.023).rotation.x=Math.PI/2;
    }
  }else{
    for(let i=0;i<6;i++)add(dark,.056,.066,-.45-i*.016,.008,.027,.009);
    add(gear,0,.108,-.554,.024,.039,.029);
    add(blue,0,.108,-.567,.011,.013,.007);
  }
  add(dark,0,-.084,-.38,.071,.153,.077).rotation.x=-.38;
  detail(rig,navy,ball,.10,-.16,-.25,.075,.078,.20).rotation.y=-.30;
  detail(rig,dark,ball,.039,-.065,-.38,.067,.082,.060);
  detail(rig,navy,ball,-.112,-.166,rifle?-.58:-.40,.077,.070,.228).rotation.y=.11;
  detail(rig,dark,ball,-.046,-.043,rifle?-.71:-.45,.073,.054,.084);
  return rig;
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
  return o;
}

export function combatVisuals(scene,camera){
  const figures=new Map(), rigs=WEAPONS.map((_,i)=>heldGun(camera,i)), fx=[], glassFx=[], objects=new Map();
  const amberTrace=new T.LineBasicMaterial({color:0xffd1a4,transparent:true,opacity:.63});
  const flash=new T.Sprite(new T.SpriteMaterial({map:flareTexture(),color:0xffbd72,depthWrite:false,
    blending:T.AdditiveBlending,transparent:true}));
  flash.visible=false;scene.add(flash);
  const lamp=new T.PointLight(0xffbe78,0,7.5,1.75);scene.add(lamp);
  const cloud=cloudTexture();
  const shardTransform=new T.Object3D();
  let until=0,recoil=0,phase=0;

  function addObject(key,node,dispose){scene.add(node);objects.set(key,{node,dispose});return node;}
  function burstGlass(game,e){
    const mat=new T.MeshBasicMaterial({color:0xc2e9f8,side:T.DoubleSide,transparent:true,opacity:.9,depthWrite:false});
    const shards=new T.InstancedMesh(shardGeometry,mat,30), pane=e.pane, alongX=pane.w>pane.d;
    const signed=()=>Math.random()*2-1;
    const particles=Array.from({length:shards.count},(_,i)=>{
      const scatter=i>9;
      const x=scatter?pane.x+(alongX?signed()*pane.w*.47:0):e.x+signed()*.12;
      const y=scatter?pane.y+Math.random()*pane.h:e.y+signed()*.16;
      const z=scatter?pane.z+(alongX?0:signed()*pane.d*.47):e.z+signed()*.12;
      const push=(scatter?1.2:3.1)+Math.random()*1.7;
      return {x,y,z,vx:e.direction[0]*push+signed()*1.3,vy:Math.random()*2.5+.4,vz:e.direction[2]*push+signed()*1.3,
        spin:signed()*10,tilt:Math.random()*Math.PI,size:(scatter?.072:.026)+Math.random()*(scatter?.13:.055)};
    });
    shards.name='glass-shards';shards.frustumCulled=false;
    scene.add(shards);glassFx.push({shards,particles,born:game.time});
  }
  function removeGlassEffect(effect){
    scene.remove(effect.shards);effect.shards.material.dispose();effect.shards.dispose();
  }
  function fieldEffects(game){
    const shown=new Set();
    for(const e of game.medkits){
      if(e.used)continue;
      const key='medkit'+e.id;shown.add(key);
      if(objects.has(key))continue;
      const box=new T.Group();
      box.position.set(e.x,e.y,e.z);
      box.rotation.y=e.id*1.3+.3;
      detail(box,medShell,bevel,0,.12,0,.70,.24,.50,true);
      detail(box,medShell,bevel,0,.25,0,.72,.09,.52,true);
      detail(box,medRed,unitBox,0,.313,0,.32,.012,.075);
      detail(box,medRed,unitBox,0,.313,0,.075,.012,.32);
      for(const z of [-.269,.269]){
        detail(box,medRed,unitBox,0,.154,z,.20,.046,.012);
        detail(box,medRed,unitBox,0,.154,z,.046,.15,.012);
      }
      const marker=new T.Sprite(medMarker);
      marker.position.y=.66;marker.scale.set(.44,.44,1);
      box.add(marker);
      addObject(key,box);
    }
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
        const mat=new T.SpriteMaterial({map:cloud,color:0xdce6e9,transparent:true,depthWrite:false,opacity:.64});
        o=new T.Group();for(let i=0;i<13;i++)o.add(new T.Sprite(mat));
        addObject(key,o,()=>mat.dispose());
      }
      o.position.set(e.x,e.y,e.z);
      const age=game.time-e.born, grow=Math.min(1,.30+age*1.3);
      o.children[0].material.opacity=.69*Math.min(1,(e.until-game.time)*.70);
      for(const [i,s] of o.children.entries()){
        const theta=i*2.3999+age*.14;
        const r=Math.sqrt(i/13)*e.radius*.64*grow;
        s.position.set(Math.cos(theta)*r,.58+(i%3)*.43+Math.sin(theta*.83)*.14,Math.sin(theta)*r);
        s.scale.set((2.9+i%3*.58)*grow,(2.25+i%3*.33)*grow,1);
      }
    }
    for(const [key,o] of objects){
      if(shown.has(key))continue;
      scene.remove(o.node);o.dispose?.();objects.delete(key);
    }
  }
  return {
    reset(){
      for(const v of figures.values())scene.remove(v.root);figures.clear();
      for(const f of fx){scene.remove(f.line);f.geo.dispose();}fx.length=0;
      for(const f of glassFx)removeGlassEffect(f);glassFx.length=0;
      for(const o of objects.values()){scene.remove(o.node);o.dispose?.();}objects.clear();
      recoil=0;until=0;
    },
    event(game,e){
      if(e.type==='glassBreak'){burstGlass(game,e);return;}
      if(e.type==='blast'||e.type==='braceBroken'){
        const large=e.type==='blast', grenade=e.key==='grenade';
        flash.position.set(e.x,e.y+.4,e.z);flash.scale.setScalar(grenade?6.6:large?4.5:1.4);
        flash.visible=true;until=game.time+(grenade?.23:.17);
        lamp.position.copy(flash.position);lamp.intensity=grenade?79:large?55:12;
        return;
      }
      if(e.type!=='shot')return;
      const a=new T.Vector3(...e.from),b=new T.Vector3(...e.to);
      const delta=b.clone().sub(a).normalize();
      const start=a.clone().addScaledVector(delta,e.actor===game.player?1.05:.59);
      if(e.actor===game.player||e.actor.id%2===0) {
        const geo=new T.BufferGeometry().setFromPoints([start,b]);
        const line=new T.Line(geo,amberTrace);scene.add(line);
        fx.push({geo,line,until:game.time+.042});
      }
      if(e.actor===game.player||!flash.visible){
        flash.position.copy(start);flash.scale.setScalar(e.actor===game.player?.65:.34);
        lamp.position.copy(start);lamp.intensity=e.actor===game.player?26:11;
        flash.visible=true;until=game.time+.044;
      }
      if(e.actor===game.player)recoil=Math.min(.8,recoil+.38);
    },
    update(game,dt,active,observer,aim){
      fieldEffects(game);
      for(let i=glassFx.length-1;i>=0;i--){
        const effect=glassFx[i],t=game.time-effect.born;
        if(t>=.92){removeGlassEffect(effect);glassFx.splice(i,1);continue;}
        effect.shards.material.opacity=.94*Math.min(1,(.92-t)*2.5);
        for(const [j,p] of effect.particles.entries()){
          shardTransform.position.set(p.x+p.vx*t,p.y+p.vy*t-4.9*t*t,p.z+p.vz*t);
          shardTransform.rotation.set(p.tilt+p.spin*t,p.spin*t*.73,p.tilt-p.spin*t*.28);
          shardTransform.scale.setScalar(p.size);shardTransform.updateMatrix();
          effect.shards.setMatrixAt(j,shardTransform.matrix);
        }
        effect.shards.instanceMatrix.needsUpdate=true;
      }
      for(const a of game.actors){
        if(a===game.player&&alive(a)){
          const previous=figures.get(a.id);
          if(previous)previous.root.visible=false;
          continue;
        }
        if(!figures.has(a.id))figures.set(a.id,body(scene,a));
        const v=figures.get(a.id), shown=a!==observer||!alive(game.player)&&(a===game.player.killer||a===game.player);
        v.root.visible=shown;v.root.position.set(a.x,a.y,a.z);v.root.rotation.y=-a.yaw;
        const fall=alive(a)?0:Math.min(1,(game.time-a.fallAt)*3.6);
        v.phase+=dt*(2.2+a.stride*2.6);
        const wave=Math.sin(v.phase)*Math.min(.68,a.stride*.145);
        const flinch=alive(a)?Math.max(0,1-(game.time-a.hitAt)*4.5):0;
        const rise=Math.max(0,(a.shieldUntil-game.time-.70)*.47);
        const crouch=a.crouch&&!fall?.30:0;
        const loading=a.reloadAt>game.time?Math.sin(Math.min(1,(a.reloadAt-game.time)/WEAPONS[a.weapon].reload)*Math.PI):0;
        const action=a.actionUntil>game.time?Math.sin(Math.min(1,(a.actionUntil-game.time)/.62)*Math.PI):0;
        v.pose.rotation.x=fall*(a.id%2?1.56:-1.52);
        v.pose.rotation.z=(a.id%2?1:-1)*flinch*.15;
        v.pose.position.y=fall*.12+Math.abs(wave)*.037-crouch-rise+Math.sin(v.phase*.40)*.009;
        v.chest.rotation.x=alive(a)?-.07+(a.shootAt>game.time?.17:0)-crouch*.43+flinch*.17:.14;
        v.head.rotation.x=-a.pitch*.56+flinch*.19;
        v.w.rotation.x=-loading*.63+action*.13-a.pitch*.7;
        v.w.position.z=-.29+(a.shootAt>game.time?.046:0);
        v.held.visible=action>.23;v.held.material=utilityColors[a.action]||utilityColors.grenade;
        v.ring.visible=a.shieldUntil>game.time&&alive(a);
        for(const [i,w] of v.weapons.entries())w.visible=i===a.weapon&&action<.38;
        for(const [i,l] of v.legs.entries()){
          l.leg.rotation.x=(i?-1:1)*wave+crouch*.9;
          l.knee.rotation.x=Math.max(0,(i?1:-1)*wave*.87)+crouch*.9;
        }
        for(const [i,arm] of v.arms.entries()){
          arm.shoulder.rotation.x=.99+(i?.12:0)+wave*.16-loading*(i?.30:.82)+action*(i?.78:-.46);
          arm.elbow.rotation.x=.45+loading*(i?.31:.84)+flinch*.13;
        }
      }
      for(let i=fx.length-1;i>=0;i--)if(fx[i].until<=game.time){
        scene.remove(fx[i].line);fx[i].geo.dispose();fx.splice(i,1);
      }
      if(game.time>=until){flash.visible=false;lamp.intensity=0;}
      const p=game.player;
      recoil*=Math.max(0,1-dt*12);
      phase+=dt*(3+p.stride*1.87);
      const magazine=p.reloadAt?Math.sin(Math.min(1,(p.reloadAt-game.time)/WEAPONS[p.weapon].reload)*Math.PI):0;
      const utility=p.actionUntil>game.time?Math.sin(Math.min(1,(p.actionUntil-game.time)/.62)*Math.PI):0;
      for(const [i,rig] of rigs.entries()){
        rig.visible=active&&observer===p&&alive(p)&&i===p.weapon&&!(aim&&p.weapon===2);
        rig.position.set((aim?.13:.285)+Math.sin(phase)*Math.min(p.stride,5)*.0019,
          (aim?-.24:-.28)+Math.cos(phase*2)*p.stride*.0014-magazine*.19-utility*.29, .02+recoil*.089);
        rig.rotation.set(.015+recoil*.14-magazine*.36-utility*.28,aim?-.03:-.084,-.043-magazine*.50);
      }
    },
  };
}

let ctx,output,noise,music,nextSound=0,nextBeat=0,beat=0,lastCombat=-10,audible=false;
export function volume(v) {
  audible=v>0;
  if(ctx)output.gain.setTargetAtTime(v,ctx.currentTime,.041);
}
export function startAudio(v){
  if(!ctx){
    const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
    if(!Audio)return;
    ctx=new Audio();output=ctx.createGain();output.gain.value=0;
    const limiter=ctx.createDynamicsCompressor();
    limiter.threshold.value=-15;limiter.ratio.value=6;
    output.connect(limiter).connect(ctx.destination);
    music=ctx.createGain();music.gain.value=.52;music.connect(output);
    noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
    const data=noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
  }
  volume(v);ctx.resume().catch(()=>{});nextSound=0;nextBeat=0;beat=0;lastCombat=-10;
}
function voice(src,seconds,amount,pan,filter,when,bus){
  if(ctx?.state!=='running'||!audible||amount<.0005)return;
  const now=when??ctx.currentTime,g=ctx.createGain(),side=ctx.createStereoPanner();
  side.pan.value=pan;
  g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(amount,now+.005);
  g.gain.exponentialRampToValueAtTime(.0001,now+seconds);
  if(filter)src.connect(filter).connect(side);else src.connect(side);
  side.connect(g).connect(bus??output);
  if(src.buffer)src.start(now,Math.random()*(src.buffer.duration-seconds));
  else src.start(now);
  src.stop(now+seconds);
}
function tone(f,d,g,p=0,{end=f,type='sine',when,bus}={}){
  if(!ctx||!audible)return;
  const src=ctx.createOscillator(), t=when??ctx.currentTime;
  src.type=type;src.frequency.setValueAtTime(f,t);
  if(end!==f)src.frequency.exponentialRampToValueAtTime(end,t+d*.8);
  voice(src,d,g,p,null,when,bus);
}
function knock(freq,d,g,p=0,{type='lowpass',when,bus}={}){
  if(!ctx||!audible)return;
  const src=ctx.createBufferSource(),f=ctx.createBiquadFilter();
  src.buffer=noise;f.type=type;f.frequency.value=freq;voice(src,d,g,p,f,when,bus);
}

const bassNotes=[55,55,65.41,49];
export function score(game){
  if(ctx?.state!=='running'||!audible)return;
  const now=ctx.currentTime;
  if(nextBeat<now-.09)nextBeat=now+.02;
  if(nextBeat>=now+.12)return;
  const danger=Math.max(0,1-(game.time-lastCombat)/4,1-game.remaining/24,
    ...game.sites.filter(site=>!site.secured).map(site=>site.hold/DEFUSE_TIME));
  music.gain.setTargetAtTime(.42+danger*.19,now,.45);
  while(nextBeat<now+.12){
    const step=beat%16, root=bassNotes[Math.floor(beat/16)%bassNotes.length];
    const sync={when:nextBeat,bus:music};
    if(step===0||step===6||step===10&&danger>.4){
      tone(106,.20,.16,0,{...sync,end:42});
      knock(390,.11,.053,0,sync);
    }
    if(step===0||step===3||step===7||step===10||step===14){
      tone(root*(step===7?1.5:step===14?2:1),step===0?.33:.18,.087,0,{...sync,type:'triangle'});
    }
    if(step===4||step===12)knock(1750,.16,.045,-.14,{...sync,type:'bandpass'});
    if(step%2===0||danger>.33)knock(6300,step%4===0?.075:.04,.024+(step%4===0?.016:0),step%4===0?.26:-.23,{...sync,type:'highpass'});
    if(step===0){
      tone(root*4,.83,.03,-.44,{...sync,type:'triangle'});
      tone(root*6,.72,.025,.44,{...sync,type:'triangle'});
    }
    nextBeat+=60/(112+danger*22)/4;beat++;
  }
}

export function play(game,event,observer){
  const source=event.actor||event.site||(Number.isFinite(event.x)?event:observer);
  const d=Math.hypot(source.x-observer.x,source.y-observer.y,source.z-observer.z);
  const side=((source.x-observer.x)*Math.cos(observer.yaw)+(source.z-observer.z)*Math.sin(observer.yaw))/Math.max(d,1);
  const pan=Math.max(-.9,Math.min(.9,side*.89));
  if(event.type==='shot'){
    if(d>=42)return;
    const self=event.actor===game.player,heavy=event.actor.weapon===2,pistol=event.actor.weapon===1;
    if(d<18)lastCombat=game.time;
    const head=[observer.x,observer.y+(observer.crouch?1.15:1.64),observer.z];
    const path=event.from.map((v,i)=>v-head[i]), len=Math.hypot(...path);
    const muffled=!self&&len>.05&&rayWorld(game,head,path.map(v=>v/len),len)<len-.1;
    const level=self?1:(muffled?.48:1)/(1+d*.20);
    const pitch=heavy?104:pistol?181:138;
    const when=ctx?.currentTime;
    knock(muffled?980:pistol?6200:3850,.09,(heavy?.41:.31)*level,pan,{type:'bandpass'});
    tone(pitch,heavy?.22:.115,.27*level,pan,{end:heavy?43:66,type:'triangle'});
    if(when!==undefined){
      knock(muffled?720:2250,heavy?.47:.30,.19*level,-pan*.58,{when:when+.047});
      if(self)knock(5900,.072,.079,.16,{type:'highpass',when:when+.060});
    }
  }else if(event.type==='step'&&game.time>=nextSound){
    nextSound=game.time+.19;knock(event.sprint?710:600,.11,event.sprint?.131:event.soft?.043:.085,pan);
  }else if(event.type==='beep')tone(game.remaining<15?890:720,.13,.08/(1+d*.17),pan);
  else if(event.type==='hurt')knock(690,.17,.22);
  else if(event.type==='reload'&&d<15)knock(3400,.14,.10/(1+d*.26),pan);
  else if(event.type==='equipment'&&d<20)knock(1450,.16,.13/(1+d*.28),pan);
  else if(event.type==='blast'&&d<43){
    if(d<23)lastCombat=game.time;
    const level=(event.key==='grenade'?1:.68)/(1+d*.095), when=ctx?.currentTime;
    knock(3550,.15,.38*level,pan,{type:'bandpass'});
    knock(390,.91,.55*level,pan);
    tone(93,.65,.43*level,pan,{end:33,type:'triangle'});
    if(when!==undefined){
      knock(1100,.68,.22*level,-pan*.64,{when:when+.11});
      knock(4600,.30,.095*level,pan,{type:'highpass',when:when+.14});
    }
  }
  else if(event.type==='fog'&&d<17)knock(2500,.45,.10/(1+d*.17),pan);
  else if(event.type==='decoy'&&d<20)tone(710,.17,.075/(1+d*.18),pan);
  else if(event.type==='glassBreak'&&d<35){
    const level=1/(1+d*.09), when=ctx?.currentTime;
    knock(5650,.20,.34*level,pan,{type:'bandpass'});
    tone(2750,.16,.095*level,pan,{end:1900});
    if(when!==undefined){
      knock(7100,.27,.16*level,pan,{type:'highpass',when:when+.042});
      tone(4140,.14,.05*level,pan,{end:3000,when:when+.054});
    }
  }
  else if(event.type==='braceBroken'&&d<22)knock(2150,.36,.24/(1+d*.2),pan);
  else if(event.type==='respawn'&&event.actor===game.player)tone(450,.27,.095);
  else if(event.type==='medkit')tone(440,.28,.082,0,{end:660,type:'triangle'});
  else if(event.type==='landing'){knock(375,.29,.28);tone(92,.17,.16,0,{end:47});}
  else if(event.type==='defuseStart'){
    const alert=game.player.team==='hostile';
    tone(alert?940:640,.24,alert?.20:.09,pan);
    if(alert&&ctx)tone(760,.24,.16,pan,{when:ctx.currentTime+.20});
  }
  else if(event.type==='defuseInterrupted'&&event.actor===game.player)tone(330,.18,.08,0,{end:220});
  else if(event.type==='siteSecured')tone(564,.30,.12,pan,{end:730});
  else if(event.type==='won')tone(529,.48,.09);
  else if(event.type==='lost')tone(127,.7,.10);
}
