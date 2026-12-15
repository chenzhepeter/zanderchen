import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInThisContext} from 'node:vm';
import {createMatch} from '../match.js';
import {UPPER, ROUTES, SOLIDS} from '../tower.js';
import {smokeDensity, smokeGrowth} from '../equipment.js';

// Exercise the real scene graph and skin transforms without a browser/GPU.
const source=readFileSync(new URL('../../twowaters/vendor/three.min.js',import.meta.url),'utf8');
const T=runInThisContext(source+'\n;THREE;');
globalThis.document={createElement:()=>({getContext:()=>({
  fillRect(){},createRadialGradient(){return {addColorStop(){}};},
})})};
const {combatVisuals}=await import('../presentation.js');
const {character,updateCharacter}=await import('../characters.js');

function setup(){
  const game=createMatch(),camera=new T.PerspectiveCamera(69,1,.065,140),scene=new T.Scene();
  scene.add(camera);
  const combat=combatVisuals(scene,camera);
  function frame(dt=1/60,aim=false,reduced=false){
    combat.update(game,dt,true,game.player,aim,Number(aim),0,reduced);
    scene.updateMatrixWorld();
  }
  frame();
  return {game,scene,camera,combat,frame};
}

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
  const cases=scene.getObjectByName('medkits'),badges=scene.getObjectByName('medkit-badges');
  assert.equal(cases.count,game.medkits.length);
  game.medkits[0].used=true;frame();
  assert.equal(badges.count,game.medkits.length-1);
  assert.equal(cases.count,badges.count);
  combat.reset();
  assert.equal(scene.children.some(m=>m.isSkinnedMesh),false);
  frame();
  const next=scene.children.find(m=>m.isSkinnedMesh);
  assert.equal(next.geometry,skins[0].geometry);
  assert.notEqual(next.skeleton,skins[0].skeleton);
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
  check(0);
  const standing=rig.pelvis.position.y;
  a.crouch=true;a.yaw=.76;check(0);
  assert.ok(rig.pelvis.position.y<standing-.24);
  for(const route of ROUTES){
    a.x=(route.x1+route.x2)/2;a.z=(route.z1+route.z2)/2+.31;
    a.y=UPPER*(route.z2-a.z)/(route.z2-route.z1);
    check(UPPER/2+.025);
  }
  a.crouch=false;check(UPPER/2+.025);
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

test('smoke growth and fade use the AI curve and shot effects have fixed capacity',()=>{
  const {scene,game,combat,frame}=setup();
  const fog={serial:2,x:0,y:0,z:0,born:0,until:3,radius:3};
  game.smokes.push(fog);frame();
  const smoke=scene.getObjectByName('smoke2'),m=new T.Matrix4();
  smoke.getMatrixAt(0,m);
  assert.ok(Math.abs(m.elements[0]-3.1*smokeGrowth(game,fog))<.001);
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
