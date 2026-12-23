import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInThisContext} from 'node:vm';
import {createConquest, createMatch, reload, selectWeapon, WEAPONS} from '../match.js';
import {flagFixtures} from '../flag-view.js';
import {UPPER, ROUTES, SOLIDS} from '../tower.js';
import {smokeDensity, smokeGrowth, throughSmoke} from '../equipment.js';
import {nameplates} from '../nameplates.js';
import {scopeFov} from '../graphics.js';

// Exercise the real scene graph and skin transforms without a browser/GPU.
const source=readFileSync(new URL('../../twowaters/vendor/three.min.js',import.meta.url),'utf8');
const T=runInThisContext(source+'\n;THREE;');
globalThis.document={createElement:()=>({style:{},getContext:()=>({
  fillRect(){},createRadialGradient(){return {addColorStop(){}};},
})})};
const {combatVisuals,mistOpacity}=await import('../presentation.js');
const {character,updateCharacter}=await import('../characters.js');
const {contactShadows}=await import('../contacts.js');

test('all sixteen polar rigs render with finite positions and pole height follows the signal',()=>{
  const g=createConquest(),scene=new T.Scene(),camera=new T.PerspectiveCamera(69,1,.065,265);
  const fixtures=flagFixtures(scene,g.map);
  const cloth=scene.children.filter(m=>m.geometry?.type==='PlaneGeometry');
  assert.equal(cloth.length,5);
  fixtures(g,0,false);
  const neutral=cloth[1].position.y;
  Object.assign(g.flags[1],{raising:'unit',progress:.5});
  fixtures(g,1,false);
  assert.ok(cloth[1].position.y>neutral+1);
  const combat=combatVisuals(scene,camera);
  g.player.hp=0;
  g.player.fallAt=0;
  combat.update(g,1/60,true,g.actors[2],false,0,0,false);
  scene.updateMatrixWorld();
  const rigs=scene.children.filter(m=>m.isSkinnedMesh);
  assert.equal(rigs.length,16);
  for(const m of rigs){
    assert.ok(m.geometry.attributes.position.array.every(Number.isFinite));
    assert.ok(m.skeleton.bones.every(b=>b.matrixWorld.elements.every(Number.isFinite)));
  }
});

test('polar shadows follow the snow on high ground and across the steep radar approach',()=>{
  const game=createConquest(),scene=new T.Scene(),a=game.actors[1];
  game.actors=[a];game.medkits=[];game.ammoPacks=[];
  const v=character(scene,a),figures=new Map([[a.id,v]]);
  const contacts=contactShadows(scene),mesh=scene.getObjectByName('ground-contacts');
  const m=new T.Matrix4(),options={dynamicShadows:true};
  for(const z of [18,34,39,55]){
    Object.assign(a,{x:93,y:game.map.groundHeight(93,z),z});
    updateCharacter(v,a,game,1,a,true,options);
    contacts(figures,game,options);
    assert.ok(mesh.count>=2);
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,m);
      const [x,y,z]=m.elements.slice(12,15);
      assert.ok(Math.abs(y-game.map.groundHeight(x,z)-.017)<.001);
    }
  }
});

test('foot contacts stay on the raised station and rock surfaces',()=>{
  const game=createConquest(),scene=new T.Scene(),a=game.actors[1];
  game.actors=[a];game.medkits=[];game.ammoPacks=[];
  const v=character(scene,a),figures=new Map([[a.id,v]]);
  const contacts=contactShadows(scene),mesh=scene.getObjectByName('ground-contacts');
  const m=new T.Matrix4(),options={dynamicShadows:true};
  for(const {x,y,z} of [game.map.station.spawn,...game.map.perches]){
    Object.assign(a,{x,y,z});
    updateCharacter(v,a,game,1,a,true,options);
    contacts(figures,game,options);
    assert.ok(mesh.count>=2);
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,m);
      assert.ok(Math.abs(m.elements[13]-y-.017)<.01);
    }
  }
});

function setup(id){
  const game=createMatch(id),camera=new T.PerspectiveCamera(69,1,.065,140),scene=new T.Scene();
  scene.add(camera);
  const combat=combatVisuals(scene,camera);
  function frame(dt=1/60,aim=false,reduced=false){
    combat.update(game,dt,true,game.player,aim,Number(aim),0,reduced);
    scene.updateMatrixWorld();
  }
  frame();
  return {game,scene,camera,combat,frame};
}

test('district contact shadows render at upper spawns and on every stair orientation',()=>{
  for(const id of ['park','observatory','hospital','power']){
    const {game,frame}=setup(id);
    const actor=game.actors[1];
    for(const r of game.map.ROUTES){
      Object.assign(actor,{x:r.x,z:r.z,y:UPPER/2});
      frame();
      Object.assign(actor,game.map.ATTACK_SPAWNS[2]);
      frame();
    }
  }
});

function taggedScene(){
  const {game,combat,camera,frame}=setup();
  const layer={children:[],append(el){this.children.push(el);},replaceChildren(){this.children.length=0;}};
  const names=nameplates(layer,combat);
  names.reset(game);
  const actor=game.actors[5];
  const tag=layer.children.find(el=>el.textContent===actor.name);
  camera.position.set(-3,1.64,4);
  Object.assign(actor,{x:-3,y:0,z:-5});
  function draw(scoped=false){
    camera.fov=scoped?scopeFov(640,640):69;
    camera.updateProjectionMatrix();
    frame(.2);
    names.update(game,camera,640,640);
  }
  return {game,names,layer,actor,tag,draw};
}

test('nameplates follow the visible head and disappear behind obstacles, smoke and on death',()=>{
  const {game,names,layer,actor,tag,draw}=taggedScene();
  assert.equal(layer.children.length,9);
  assert.ok(!layer.children.some(el=>el.textContent===game.player.name));
  draw();
  assert.equal(tag.hidden,false);
  const standing=tag.style.transform;
  actor.crouch=true;
  draw();
  assert.notEqual(tag.style.transform,standing);
  game.rays.push({x:-3,y:0,z:0,w:2,h:3,d:.2,kind:'brace'});
  draw();
  assert.equal(tag.hidden,true);
  game.rays.pop();
  game.smokes.push({x:-3,y:0,z:0,born:-1,serial:1,until:10,radius:3.75});
  draw();
  assert.equal(tag.hidden,true);
  game.smokes.length=0;
  draw();
  assert.equal(tag.hidden,false);
  actor.hp=0;actor.fallAt=0;
  draw();
  assert.equal(tag.hidden,true);
  names.reset(createMatch('server',2));
  assert.equal(layer.children.length,9);
  assert.ok(!layer.children.some(el=>el.textContent===actor.name));
  assert.ok(layer.children.some(el=>el.textContent==='Cole'&&el.className==='blue'));
});

test('nameplates stay aligned through the reticle edge and disappear outside the zoomed view',()=>{
  const {actor,tag,draw}=taggedScene();
  actor.x+=.6;
  draw();
  const normal=tag.style.transform;
  draw(true);
  assert.equal(tag.hidden,false);
  assert.notEqual(tag.style.transform,normal);
  actor.x+=1.3;
  draw(true);
  assert.equal(tag.hidden,false);
  actor.x+=1;
  draw(true);
  assert.equal(tag.hidden,true);
  draw();
  assert.equal(tag.hidden,false);
  actor.z=9;
  draw();
  assert.equal(tag.hidden,true);
});

test('nine skeletal rigs and first-person equipment have a bounded visible mesh count',()=>{
  const {scene,game,combat,frame}=setup();
  let meshes=0,casters=0;
  const skins=[];
  scene.traverseVisible(n=>{
    if(n.isMesh)meshes++;
    if(n.castShadow)casters++;
    if(n.isSkinnedMesh)skins.push(n);
    assert.ok(n.matrixWorld.elements.every(Number.isFinite));
  });
  assert.equal(skins.length,9);
  assert.ok(meshes<=24);
  assert.ok(casters<=11);
  for(const s of skins){
    assert.equal(s.castShadow,false);
    assert.equal(s.skeleton.bones.length,13);
    const {skinIndex,skinWeight,position}=s.geometry.attributes;
    assert.ok(position.count<5000);
    let blended=0;
    for(let i=0;i<position.count;i++){
      assert.ok(skinIndex.getX(i)<s.skeleton.bones.length);
      assert.ok(skinIndex.getY(i)<s.skeleton.bones.length);
      if(skinWeight.getY(i)>0)blended++;
      const sum=skinWeight.getX(i)+skinWeight.getY(i)+skinWeight.getZ(i)+skinWeight.getW(i);
      assert.ok(Math.abs(sum-1)<1e-6);
    }
    assert.ok(blended>0);
  }
  const cases=scene.getObjectByName('supply-cases'),badges=scene.getObjectByName('supply-badges');
  const total=game.medkits.length+game.ammoPacks.length;
  assert.equal(cases.count,total);
  game.medkits[0].used=true;frame();
  assert.equal(badges.count,total-1);
  assert.equal(cases.count,badges.count);
  combat.reset();
  assert.equal(scene.children.some(m=>m.isSkinnedMesh),false);
  frame();
  const next=scene.children.find(m=>m.isSkinnedMesh);
  assert.equal(next.geometry,skins[0].geometry);
  assert.notEqual(next.skeleton,skins[0].skeleton);
});

test('team slots keep distinct silhouettes and share only immutable geometry across role swaps',()=>{
  const scene=new T.Scene(),keys=new Map(),geometries=new Set();
  for(const [layout,round] of [['server',1],['archive',2]]){
    const game=createMatch(layout,round);
    for(const team of ['unit','hostile']){
      const shoulders=new Set(),heads=new Set(),packs=new Set();
      for(const a of game.actors.filter(a=>a.team===team)){
        const v=character(scene,a),key=team+a.slot;
        const g=v.skin.geometry,previous=keys.get(key);
        if(previous){
          assert.equal(g,previous.skin.geometry);
          assert.notEqual(v.skin.skeleton,previous.skin.skeleton);
          assert.notEqual(v.head,previous.head);
        }
        keys.set(key,v);geometries.add(g);
        assert.ok(g.attributes.position.count<5000);
        assert.equal(g.groups.length,0);
        const {position,skinIndex}=g.attributes;
        const headId=v.bones.indexOf(v.head),torsoId=v.bones.indexOf(v.torso);
        const head=new T.Box3(),back=new T.Box3(),point=new T.Vector3();
        for(let i=0;i<position.count;i++){
          point.fromBufferAttribute(position,i);
          const bone=skinIndex.getX(i);
          if(bone===headId)head.expandByPoint(point);
          if(bone===torsoId&&point.z>.16)back.expandByPoint(point);
        }
        heads.add(head.getSize(point).toArray().map(n=>n.toFixed(3)).join(','));
        packs.add(back.max.z.toFixed(3));
        shoulders.add(v.sides[1].shoulder.position.x);
        for(const crouch of [false,true]){
          a.crouch=crouch;
          updateCharacter(v,a,game,1,a,true);
          const faceY=v.head.getWorldPosition(point).y-a.y;
          assert.ok(Math.abs(faceY-(crouch?1.235:1.555))<.056,key+' head '+faceY);
        }
      }
      assert.equal(shoulders.size,5);
      assert.equal(heads.size,5);
      assert.equal(packs.size,5);
    }
  }
  assert.equal(geometries.size,10);
});

test('supplies share two stable batches and retain the right icons after collection and reset',()=>{
  const {scene,game,camera,combat,frame}=setup();
  const cases=scene.getObjectByName('supply-cases'),badges=scene.getObjectByName('supply-badges');
  const tile=badges.geometry.attributes.tile,position=new T.Vector3(),matrix=new T.Matrix4();
  const versions=[cases.instanceMatrix.version,badges.instanceMatrix.version,tile.version];
  camera.rotation.y=.52;frame();
  assert.deepEqual([cases.instanceMatrix.version,badges.instanceMatrix.version,tile.version],versions);
  function check(){
    let slot=0;
    for(const items of [game.medkits,game.ammoPacks])for(const item of items){
      if(item.used)continue;
      assert.equal(tile.getX(slot),Number(items===game.ammoPacks));
      for(const mesh of [cases,badges]){
        mesh.getMatrixAt(slot,matrix);
        position.setFromMatrixPosition(matrix);
        assert.ok(position.distanceTo(item)<1e-5);
        assert.equal(mesh.castShadow,false);
      }
      slot++;
    }
    for(const mesh of [cases,badges]){
      assert.equal(mesh.count,slot);
      assert.equal(mesh.visible,slot>0);
    }
  }
  check();
  game.ammoPacks[1].used=true;game.medkits[0].used=true;
  frame();check();
  for(const item of [...game.medkits,...game.ammoPacks])item.used=true;
  frame();check();
  combat.reset();
  for(const item of [...game.medkits,...game.ammoPacks])item.used=false;
  frame();check();
});

test('both soles stay grounded when crouching, turning and standing on stairs',()=>{
  const game=createMatch(),a=game.actors[1],scene=new T.Scene(),rig=character(scene,a);
  function check(y){
    updateCharacter(rig,a,game,1,a,true);
    scene.updateMatrixWorld();
    for(const {ankle} of rig.sides){
      const foot=ankle.getWorldPosition(new T.Vector3());
      assert.ok(Math.abs(foot.y-.088-y)<.001,'sole y='+foot.y+' target='+y);
      const normal=new T.Vector3(0,1,0).transformDirection(ankle.matrixWorld);
      assert.ok(normal.y>.999);
    }
  }
  check(a.y);
  const standing=rig.pelvis.position.y;
  a.crouch=true;a.yaw=.76;check(a.y);
  assert.ok(rig.pelvis.position.y<standing-.24);
  for(const route of ROUTES){
    a.x=(route.x1+route.x2)/2;a.z=(route.z1+route.z2)/2+.31;
    a.y=UPPER*(route.z2-a.z)/(route.z2-route.z1);
    check(UPPER/2+.025);
  }
  a.crouch=false;check(UPPER/2+.025);
});

test('running up or down the atrium no longer snaps pelvis or ankle by an entire tread',()=>{
  const game=createMatch(),a=game.actors[1],dt=1/60;
  for(const up of [true,false]){
    const v=character(new T.Scene(),a);
    let previous;
    for(let i=0;i<162;i++){
      const d=i*dt*4.45;
      Object.assign(a,{x:0,z:up?18-d:6+d,y:up?d*.35:UPPER-d*.35,
        stride:4.45,yaw:up?0:Math.PI,gaitPhase:Math.PI*d/1.36});
      game.time=i*dt;updateCharacter(v,a,game,dt,a,true);
      v.skin.updateMatrixWorld(true);
      const heights=[v.pelvis.matrixWorld.elements[13]];
      for(const side of v.sides){
        const sole=side.ankle.matrixWorld.elements[13]-.088;
        heights.push(sole);
        assert.ok(sole>=side.floor-.016);
      }
      if(previous)for(let j=0;j<3;j++){
        assert.ok(Math.abs(previous[j]-heights[j])<(j?.08:.055));
      }
      previous=heights;
    }
  }
});

test('foot plants hold in world space and reset on teleport',()=>{
  const game=createMatch(),a=game.actors[1],v=character(new T.Scene(),a);
  const points=[];
  for(let i=0;i<75;i++){
    const d=i*3.3/60;
    Object.assign(a,{x:-24,y:0,z:23-d,yaw:0,stride:3.3,gaitPhase:Math.PI*d/1.36});
    updateCharacter(v,a,game,1/60,a,true);
    if(i>40&&Math.sin(a.gaitPhase)>.90)points.push(a.z+v.sides[1].z);
  }
  assert.ok(points.length>=5);
  assert.ok(Math.max(...points)-Math.min(...points)<.015);
  Object.assign(a,{x:0,y:UPPER,z:5,stride:0});
  updateCharacter(v,a,game,1/60,a,true);
  for(const side of v.sides)assert.equal(side.soleY,UPPER);
});

test('distant peripheral poses are throttled while scoped silhouettes update each frame',()=>{
  const game=createMatch(),a=game.actors[1],v=character(new T.Scene(),a);
  const camera=new T.PerspectiveCamera(69,1,.065,140);
  camera.position.set(0,1.64,22);
  Object.assign(game.player,{x:0,y:0,z:22});
  Object.assign(a,{x:0,y:0,z:-22,stride:3,gaitPhase:1});
  const options={camera,scoped:true};
  camera.rotation.y=Math.PI;
  updateCharacter(v,a,game,1/120,game.player,true,options);
  a.gaitPhase=1.1;
  updateCharacter(v,a,game,1/120,game.player,true,options);
  assert.equal(v.phase,1);
  camera.rotation.y=0;
  for(let i=0;i<12;i++){
    a.gaitPhase+=.05;
    updateCharacter(v,a,game,1/120,game.player,true,options);
    assert.equal(v.phase,a.gaitPhase);
  }
});

test('bone shadows share the contact draw, clip against walls and holes and respect quality',()=>{
  const game=createMatch(),a=game.actors[1],scene=new T.Scene();
  game.actors=[a];game.medkits=[];game.ammoPacks=[];game.sites=[];
  const v=character(scene,a),figures=new Map([[a.id,v]]);
  const contacts=contactShadows(scene),mesh=scene.getObjectByName('ground-contacts');
  const clip=mesh.geometry.getAttribute('bounds'),m=new T.Matrix4();
  function pose(dynamicShadows,visible=true){
    const options={dynamicShadows};
    updateCharacter(v,a,game,1,a,visible,options);
    contacts(figures,game,options);
  }
  Object.assign(a,{x:-13.75,y:0,z:5});
  pose(false);assert.equal(mesh.count,2);
  pose(true);assert.equal(mesh.count,12);
  assert.equal(v.skin.castShadow,false);
  assert.equal(mesh.castShadow,false);
  assert.ok(clip.getZ(2)<-13);
  mesh.getMatrixAt(3,m);
  const standingX=m.elements[12];
  a.crouch=true;pose(true);
  mesh.getMatrixAt(3,m);
  assert.ok(m.elements[12]<standingX-.08);
  Object.assign(a,{x:-11,y:UPPER,z:0});
  pose(true);
  mesh.getMatrixAt(2,m);
  assert.ok(Math.abs(m.elements[13]-UPPER-.017)<.001);
  assert.equal(clip.getZ(2),-10.5);
  Object.assign(a,{x:0,y:UPPER*.5,z:12});
  pose(true);assert.equal(mesh.count,2);
  assert.ok(clip.getW(0)-clip.getY(0)<=.76);
  pose(true,false);assert.equal(mesh.count,0);
  assert.equal(mesh.visible,false);
});

test('contacts initialize after switching spectators and track pickups',()=>{
  const {scene,game,combat,frame}=setup();
  const a=game.actors[5];
  combat.reset();
  combat.update(game,0,true,a,false);
  const contacts=scene.getObjectByName('ground-contacts');
  const before=contacts.count;
  game.medkits[0].used=true;
  frame(.001);
  assert.equal(contacts.count,before+2-1);
  assert.ok(contacts.instanceMatrix.array.every(Number.isFinite));
  assert.ok(contacts.geometry.getAttribute('density').array.every(Number.isFinite));
});

test('glass fragments share one bounded pool, settle on the floor and clear between rounds',()=>{
  const {scene,game,combat,frame}=setup();
  const pane=SOLIDS.find(b=>b.kind==='glass'&&b.x===13);
  const event={type:'glassBreak',pane,x:pane.x,y:pane.y+1,z:pane.z,direction:[1,0,0]};
  const mesh=scene.getObjectByName('glass-shards');
  for(let i=0;i<8;i++)combat.event(game,event);
  frame();
  assert.equal(mesh.count,150);
  game.time=2;
  frame();
  const m=new T.Matrix4();
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,m);
    const height=m.elements[13];
    assert.ok(Math.abs(height-.023)<.001||Math.abs(height-UPPER-.023)<.001);
  }
  game.time=6;frame();
  assert.equal(mesh.visible,false);
  combat.event(game,event);frame();
  assert.equal(mesh.count,30);
  combat.reset();
  assert.equal(mesh.visible,false);
});

test('first-person animation survives long frames, freezes on pause, and follows scope and life transitions',()=>{
  const {camera,game,combat,frame}=setup(),p=game.player;
  const view=camera.getObjectByName('first-person'),rig=view.children[0];
  const idle=rig.position.clone();
  const e={type:'shot',actor:p,from:[0,1,0],to:[0,1,-8],surface:'frame',normal:[0,0,1]};
  combat.event(game,e);
  game.time+=.1;frame(.1);
  assert.ok(rig.position.z>idle.z+.005);
  const atRest=rig.matrix.clone();
  frame(0);
  assert.ok(atRest.equals(rig.matrix));
  game.time+=1;frame();
  assert.ok(rig.position.distanceTo(idle)<.004);
  p.sprinting=true;p.stride=7;game.time+=.25;frame(.25);
  assert.ok(rig.position.y<idle.y-.03);
  combat.event(game,{type:'medkit',actor:p});game.time+=.36;frame(.36);
  assert.ok(rig.children.at(-1).children[0].visible);
  p.weapon=2;frame(1/60,true);
  assert.equal(view.visible,false);
  p.hp=0;p.fallAt=game.time;frame();
  assert.equal(view.visible,false);
  p.hp=100;p.life++;
  combat.event(game,{type:'respawn',actor:p});frame();
  assert.equal(view.visible,true);
});

test('cancelling an action blends from the last hand pose without delaying the simulation',()=>{
  const {camera,game,combat,frame}=setup(),p=game.player;
  const rig=camera.getObjectByName('first-person').children[0],left=rig.children.at(-1);
  p.ammo[p.weapon].rounds--;
  reload(game);
  game.time=WEAPONS[p.weapon].reload*.45;frame(.1);
  const interrupted=rig.quaternion.clone(),hand=left.position.clone();
  assert.ok(rig.rotation.z<-.6);
  selectWeapon(game,1);
  for(const e of game.events)combat.event(game,e);
  frame(0);
  assert.equal(p.weapon,1);
  assert.equal(p.reloadAt,0);
  assert.ok(rig.quaternion.angleTo(interrupted)<1e-6);
  assert.ok(left.position.distanceTo(hand)<1e-6);
  game.time+=.052;frame(.052);
  assert.ok(rig.quaternion.angleTo(interrupted)>.05);
  const mid=rig.quaternion.clone();
  p.action='smoke';p.actionUntil=game.time+.6;
  combat.event(game,{type:'equipment',actor:p,key:'smoke'});
  frame(0);
  assert.ok(rig.quaternion.angleTo(mid)<1e-6);
  game.time+=.8;frame(.8);
  assert.ok(Math.abs(rig.rotation.z+.049)<1e-5);
  assert.equal(rig.children[1].visible,true);
});

test('smoke growth and fade use the AI curve and shot effects have fixed capacity',()=>{
  const {scene,game,combat,frame}=setup();
  const fog={serial:2,x:0,y:0,z:0,born:0,until:3,radius:3};
  game.smokes.push(fog);frame();
  const smoke=scene.getObjectByName('smoke2'),m=new T.Matrix4();
  smoke.getMatrixAt(0,m);
  assert.ok(Math.abs(m.elements[0]-.83*fog.radius*smokeGrowth(game,fog))<.001);
  fog.radius=4;frame();
  smoke.getMatrixAt(0,m);
  assert.ok(Math.abs(m.elements[0]-.83*fog.radius*smokeGrowth(game,fog))<.001);
  game.time=2.54;frame();
  assert.equal(smoke.material.opacity,.86*smokeDensity(game,fog));
  for(let i=0;i<70;i++)combat.event(game,{
    type:'shot',actor:game.player,from:[0,1,0],to:[1,1,-8],surface:'wall',normal:[0,0,1],
  });
  frame();
  const chips=scene.getObjectByName('impact-chips'),lines=scene.getObjectByName('traces');
  assert.equal(chips.count,48);
  assert.equal(lines.geometry.drawRange.count,32);
  game.time=3;game.smokes.length=0;frame();
  assert.equal(chips.visible,false);
  assert.equal(lines.visible,false);
  assert.equal(smoke.parent,null);
});

test('trap impacts scatter fewer sparks than a break and neither creates a blast',()=>{
  const {game,scene,combat,frame}=setup();
  const chips=scene.getObjectByName('impact-chips'),matrix=new T.Matrix4();
  for(const key of ['trip','decoy'])for(const [type,count] of [['trapHit',2],['trapBroken',5]]){
    const event={type,key,actor:game.player,x:-3,y:.13,z:5};
    combat.event(game,event);frame();
    assert.equal(chips.count,count);
    chips.getMatrixAt(0,matrix);
    assert.ok(new T.Vector3().setFromMatrixPosition(matrix).distanceTo(event)<1e-6);
    for(const name of ['light-bursts','grenade-bursts','traces'])assert.equal(scene.getObjectByName(name).visible,false);
    game.time+=.32;frame();
    assert.equal(chips.visible,false);
  }
});

test('the screen mist feathers only inside the existing smoke volume',()=>{
  const {game,camera,scene,frame}=setup();
  game.time=2;
  game.smokes.push({serial:10,x:0,y:0,z:0,born:0,until:9,radius:3});
  const sample=x=>mistOpacity(game,{x,y:1.08,z:0});
  assert.equal(sample(3.01),0);
  assert.ok(sample(2.99)>0&&sample(2.99)<.01);
  assert.ok(Math.abs(sample(2.82)-.39)<1e-6);
  assert.equal(sample(2.6),.78);
  for(const x of [2.99,3.01]){
    const point=[x,1.08,0];
    assert.equal(throughSmoke(game,point,point),x<3);
  }
  camera.position.set(0,1.08,0);frame();
  const billboards=scene.getObjectByName('smoke10');
  assert.equal(billboards.count,6);
  camera.position.z=8;frame();
  assert.equal(billboards.count,10);
  game.time=9;
  assert.equal(sample(0),0);
});

test('grenade effects share a bounded draw, respect walls and fade on the display clock',()=>{
  const {game,combat,scene,camera,frame}=setup();
  const mesh=scene.getObjectByName('grenade-bursts'),geometry=mesh.geometry;
  const event={type:'blast',key:'grenade',x:-2,y:.16,z:-3};
  camera.position.set(-2,1.64,5);
  combat.event(game,{...event,key:'trip'});
  frame();
  assert.equal(mesh.visible,false);
  combat.event(game,event);
  game.effectTime=.1;frame();
  assert.equal(geometry.instanceCount,1);
  assert.ok(Math.abs(geometry.attributes.burst.getW(0)-.1)<1e-6);
  assert.equal(mesh.material.uniforms.intensity.value,1);
  assert.equal(mesh.material.depthWrite,false);
  assert.equal(mesh.material.depthTest,true);
  game.rays.push({x:-2,y:0,z:1,w:4,h:3,d:.25,kind:'wall'});
  frame();
  assert.equal(mesh.visible,false);
  game.rays.pop();
  frame(1/60,false,true);
  assert.equal(mesh.visible,true);
  assert.ok(mesh.material.uniforms.intensity.value<.5);
  assert.equal(game.smokes.length,0);
  game.time=.6;
  for(let i=0;i<20;i++)combat.event(game,event);
  game.effectTime=.7;frame();
  assert.equal(geometry.instanceCount,geometry.attributes.burst.count);
  assert.equal(scene.children.filter(n=>n.name===mesh.name).length,1);
  assert.ok(geometry.attributes.burst.array.every(Number.isFinite));
  game.effectTime=1.72;frame();
  assert.equal(mesh.visible,false);
  combat.event(game,event);
  combat.reset();
  game.effectTime=.61;frame();
  assert.equal(geometry.instanceCount,0);
});

test('simultaneous effects fade independently, share one light, and reset on a new round',()=>{
  const {game,combat,scene,frame}=setup();
  const mesh=scene.getObjectByName('light-bursts');
  combat.event(game,{type:'blast',key:'grenade',x:1,y:1,z:2});
  for(const a of game.actors.slice(1,4)){
    combat.event(game,{type:'shot',actor:a,from:[0,1,0],to:[2,1,0]});
  }
  frame();
  assert.equal(mesh.count,4);
  assert.equal(scene.children.filter(o=>o.isPointLight).length,1);
  assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
  game.time=.12;frame();
  assert.equal(mesh.count,1);
  combat.reset();
  assert.equal(mesh.visible,false);
  assert.equal(scene.children.find(o=>o.isPointLight).intensity,0);
});
