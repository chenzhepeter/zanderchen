import test from 'node:test';
import assert from 'node:assert/strict';
import { stepSurface } from '../audio.js';
import { listenerZone, soundPath, splashSample } from '../soundscape.js';
import { SOLIDS, WINTER_GARDEN, UPPER, groundHeight } from '../cruise.js';

test('Aurora footsteps follow the decks, both pools, dry crossing and winter garden',()=>{
  const step=(x,z,y=groundHeight(x,z))=>stepSurface({x,y,z,mapId:'cruise'});
  assert.equal(step(-20,9),'water');
  assert.equal(step(-18.5,-5),'teak');
  assert.equal(step(-7,3.6),'water');
  assert.equal(step(-7,3.6,UPPER),'metal');
  assert.equal(step(1.45,3.6),'teak');
  assert.equal(step(-27,0),'teak');
  assert.equal(step(27,9,2.3),'stairs');
  assert.equal(step(19,-7.5),'teak');
});

test('Aurora sea, wake and stage cues follow listener position and facing',()=>{
  const zone=(x,z,y=0,yaw=0)=>listenerZone({x,y,z,yaw,mapId:'cruise'},1.7);
  const lounge=zone(-27,0),stern=zone(-48,0),rail=zone(-20,24),restaurant=zone(15,15);
  assert.ok(rail.sea>lounge.sea&&stern.sea>lounge.sea);
  assert.ok(rail.air>restaurant.air&&restaurant.room>rail.room);
  assert.ok(stern.motor>0&&rail.motor===0);
  assert.ok(stern.pan<0&&zone(-48,0,0,Math.PI).pan>0);
  assert.ok(zone(15,15,UPPER).room>zone(15,24,UPPER).room);
  const stage=zone(19,-7.5,.8);
  assert.ok(stage.stage>.7&&stern.stage===0);
  assert.ok(stage.stagePan>0&&zone(19,-7.5,.8,Math.PI).stagePan<0);
});

test('the winter garden crossfades wind, waves and bright reflections at the entrance',()=>{
  const {x1,x2,z1,y}=WINTER_GARDEN;
  const zone=(z,height=y)=>listenerZone({x:(x1+x2)/2,y:height,z,yaw:0,mapId:'cruise'},2);
  const deck=zone(z1-1.5),door=zone(z1),garden=zone(z1+1.5);
  assert.ok(deck.air>door.air&&door.air>garden.air);
  assert.ok(deck.sea>door.sea&&door.sea>garden.sea);
  assert.ok(garden.room>door.room&&door.room>deck.room);
  assert.ok(garden.hall>listenerZone({x:15,y:0,z:15,yaw:0,mapId:'cruise'},2).hall);
  assert.equal(zone(z1+1.5,UPPER).hall,deck.hall);
});

test('the winter garden glass muffles sound while the open entrance stays clear',()=>{
  const {x1,x2,z1,y}=WINTER_GARDEN;
  const across=x=>soundPath({rays:SOLIDS},{x,y,z:z1+1.5,yaw:0},{x,y,z:z1-1.5},1.6);
  const door=across((x1+x2)/2),glass=across(x1+.75);
  assert.equal(door.gain,1);
  assert.ok(glass.gain<door.gain&&glass.damp<door.damp);
});

test('the wading footstep buffer is mono, short and trails off without clipping',()=>{
  const sample=splashSample({
    sampleRate:48000,
    createBuffer(channels,length,rate){
      assert.equal(channels,1);
      const data=new Float32Array(length);
      return {duration:length/rate,getChannelData:()=>data};
    }
  });
  const pcm=sample.getChannelData(0);
  assert.ok(sample.duration<1&&pcm.length<24000);
  assert.ok(pcm.every(v=>Math.abs(v)<1));
  assert.ok(pcm.subarray(0,2400).some(v=>Math.abs(v)>.35));
  assert.ok(pcm.subarray(7200,10800).some(v=>Math.abs(v)>.04));
  assert.ok(pcm.subarray(-240).every(v=>Math.abs(v)<.002));
});
