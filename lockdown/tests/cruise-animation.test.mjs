import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';
import { createMatch, tick } from '../match.js';
import { createLiveMatch } from './match-fixture.mjs';
import { displayMotion } from '../view-state.js';
import * as ship from '../cruise.js';

const source=readFileSync(new URL('../../twowaters/vendor/three.min.js',import.meta.url),'utf8');
const T=runInThisContext(source+'\n;THREE;');
const {character,updateCharacter}=await import('../characters.js');
const {contactShadows}=await import('../contacts.js');
const {firstPerson}=await import('../firstperson.js');
const options={dynamicShadows:true};

test('the first-person rig stays visible and movement interpolates across the garden threshold',()=>{
  const game=createLiveMatch('cruise'),p=game.player,camera=new T.PerspectiveCamera();
  const view=firstPerson(camera,[new T.Group(),new T.Group(),new T.Group()]);
  const motion=displayMotion(),rig=camera.getObjectByName('first-person');
  const {x1,x2,y,z1}=ship.WINTER_GARDEN;
  game.actors=[p];
  Object.assign(p,{x:(x1+x2)/2,y,z:z1-1.5,yaw:Math.PI});
  motion.sample(game,p,1);
  for(let i=0;i<48;i++){
    const previous=p.z;
    motion.capture(game);
    tick(game,1/60,{forward:1});
    const frame=motion.sample(game,p,.5);
    view.update(frame,1/60,true,frame.observer,false,0,0,false);
    assert.ok(rig.visible&&frame.observer.grounded);
    assert.ok(Math.abs(frame.observer.z-(previous+p.z)/2)<.001);
  }
  assert.ok(p.z>z1+2);
});

function setup(){
  const game=createMatch('cruise'),actor=game.actors[1],scene=new T.Scene();
  const rig=character(scene,actor),figures=new Map([[actor.id,rig]]);
  const contacts=contactShadows(scene),mesh=scene.getObjectByName('ground-contacts');
  const sun=new T.DirectionalLight();
  sun.position.set(.83,.245,.5);sun.castShadow=true;scene.add(sun);
  game.actors=[actor];game.medkits=[];game.ammoPacks=[];game.sites=[];
  function pose(fields,dt=1){
    Object.assign(actor,fields);
    game.time+=dt;
    updateCharacter(rig,actor,game,dt,actor,true,options);
    scene.updateMatrixWorld();
    contacts(figures,game,options);
  }
  return {rig,mesh,pose};
}

test('both shoes and their contact bounds agree on every tread in both ascent directions',()=>{
  const {rig,mesh,pose}=setup();
  const clip=mesh.geometry.getAttribute('bounds'),matrix=new T.Matrix4();
  for(const r of ship.ROUTES)for(let i=0;i<16;i++){
    const x=(r.x1+r.x2)/2,z=r.bottom+(i+.5)*(r.top-r.bottom)/16;
    const floor=ship.UPPER*(i+1)/16+.025;
    pose({x,z,y:ship.rampY(r,z),yaw:r.top>r.bottom?Math.PI:0});
    assert.equal(mesh.count,2);
    rig.sides.forEach(({ankle},index)=>{
      const sole=ankle.matrixWorld.elements[13]-.088;
      assert.ok(Math.abs(sole-floor)<.001,r.name);
      mesh.getMatrixAt(index,matrix);
      assert.ok(Math.abs(matrix.elements[13]-floor-.017)<.001,r.name);
      const half=Math.abs(r.top-r.bottom)/32;
      assert.ok(Math.abs(clip.getY(index)-z+half)<.001);
      assert.ok(Math.abs(clip.getW(index)-z-half)<.001);
    });
  }
});

test('ascending either stair orientation anticipates the next riser without snapping',()=>{
  for(const route of ship.ROUTES.slice(0,2)){
    const {rig,pose}=setup(),dt=1/60;
    const sign=Math.sign(route.top-route.bottom);
    let prev;
    for(let i=0;i<=140;i++){
      const d=4.45*i*dt,z=route.bottom+sign*(d-.6);
      pose({x:(route.x1+route.x2)/2,z,y:ship.rampY(route,z),yaw:sign>0?Math.PI:0,
        gaitPhase:d*Math.PI/1.36,stride:4.45},dt);
      const positions=rig.sides.map(side=>{
        const sole=side.ankle.matrixWorld.elements[13]-.088;
        assert.ok(sole>=side.floor-.025);
        return sole;
      });
      if(prev)positions.forEach((y,k)=>assert.ok(Math.abs(y-prev[k])<.08));
      prev=positions;
    }
  }
});

test('shoes and shadows follow sunken seating, water, the stage and raised landings',()=>{
  const {rig,mesh,pose}=setup();
  const matrix=new T.Matrix4();
  for(const [x,z,upper] of [[-31,0],[-27,2],[-18.5,-5],[-7,3.6],[15,-6],[18,-7],
    [-26,-17,true],[-24,-12,true],[37,5,true],[42,0,true]]){
    const height=upper?ship.upperHeight:ship.groundHeight;
    pose({x,z,y:height(x,z),yaw:.9});
    rig.sides.forEach(({ankle},i)=>{
      mesh.getMatrixAt(i,matrix);
      const [px,py,pz]=matrix.elements.slice(12,15),y=height(px,pz);
      assert.ok(Math.abs(py-y-.017)<.001);
      assert.ok(Math.abs(ankle.matrixWorld.elements[13]-.088-y)<.001);
      const normal=new T.Vector3(height(px-.1,pz)-height(px+.1,pz),.2,
        height(px,pz-.1)-height(px,pz+.1)).normalize();
      for(const m of [ankle.matrixWorld,matrix]){
        const soleNormal=new T.Vector3(0,1,0).applyMatrix3(new T.Matrix3().getNormalMatrix(m)).normalize();
        assert.ok(soleNormal.dot(normal)>.999);
      }
    });
  }
});
