import test from 'node:test';
import assert from 'node:assert/strict';
import { play, score, startAudio, stepSurface, volume } from '../audio.js';
import { blastSample, glassSample, hornSample, listenerZone, metroMetal, soundPath } from '../soundscape.js';
import * as metro from '../metro.js';
import { block, UPPER } from '../tower.js';
import { districts } from '../districts.js';

const listener={x:0,y:0,z:0,yaw:0,id:0,hp:100,team:'unit'};

test('mall fountain fades towards both gates, with stone, escalator and cinema footsteps',()=>{
  const zone=x=>listenerZone({...listener,x,z:42},0,'mall');
  assert.ok(zone(59).city>zone(7).city);
  assert.ok(zone(59).pan>0&&zone(73).pan<0);
  assert.equal(stepSurface({x:45.5,z:41,y:UPPER/2},'mall'),'stairs');
  assert.equal(stepSurface({x:66,z:71,y:UPPER},'mall'),'carpet');
  assert.equal(stepSurface({x:66,z:71,y:0},'mall'),'stone');
});

test('the office transition is continuous and city noise follows the facade',()=>{
  const center=listenerZone(listener,2),door=listenerZone({...listener,x:13},2);
  const office=listenerZone({...listener,x:19},2),edge={...listener,x:31};
  const nearWindow=listenerZone(edge,2);
  assert.equal(center.hall,1);
  assert.equal(door.hall,.5);
  assert.equal(office.hall,0);
  assert.ok(office.air>center.air);
  assert.ok(nearWindow.city>office.city);
  assert.ok(nearWindow.pan>0&&listenerZone({...edge,yaw:Math.PI},2).pan<0);
});

test('district steps distinguish overhead decks, snow, rainwater and every stair',()=>{
  const at=(mapId,x,z,y=0)=>stepSurface({mapId,x,z,y});
  assert.equal(at('park',6,14),'stone');
  assert.equal(at('park',6,14,UPPER),'teak');
  assert.equal(at('park',6,50),'wet');
  assert.equal(at('observatory',6,40),'snow');
  assert.equal(at('observatory',6,40,UPPER),'stone');
  assert.equal(at('observatory',40,31),'stone');
  assert.equal(at('hospital',58,26),'wet');
  assert.equal(at('hospital',55,48),'wet');
  assert.equal(at('hospital',55,44),'stone');
  assert.equal(at('hospital',7,15,UPPER),'teak');
  assert.equal(at('hospital',55,20,UPPER),'stone');
  assert.equal(at('power',39,34),'stone');
  assert.equal(at('power',39,34,UPPER),'metal');
  for(const map of Object.values(districts))for(const r of map.ROUTES)
    assert.equal(at(map.id,r.x,r.z,UPPER/2),'stairs');
});

test('district ambience follows the waterfront, dome, open gardens and turbine exhibits',()=>{
  const at=(mapId,x,z,y=0,yaw=0)=>listenerZone({x,y,z,yaw},2,mapId);
  assert.ok(at('park',6,50).sea>at('park',6,14).sea);
  assert.ok(at('park',63,37).stage>0&&at('park',6,50).stage===0);
  assert.ok(at('park',63,37).stagePan>0&&at('park',63,37,0,Math.PI).stagePan<0);
  const dome=at('observatory',40,31),ridge=at('observatory',6,40,UPPER);
  assert.ok(dome.air<ridge.air&&dome.hall>ridge.hall);
  const ward=at('hospital',7,15,UPPER),birch=at('hospital',31,25),rain=at('hospital',58,26);
  assert.ok(ward.room>birch.room&&birch.birds>ward.birds&&rain.city>birch.city);
  const hall=at('power',38,30),gallery=at('power',6,14);
  assert.ok(hall.hall>gallery.hall&&hall.motor>gallery.motor);
  assert.ok(hall.motorPan>0&&at('power',38,30,0,Math.PI).motorPan<0);
  for(const map of Object.values(districts))for(const spawn of [...map.ATTACK_SPAWNS,...map.GUARD_SPAWNS]){
    const zone=listenerZone({...spawn,yaw:0},2,map.id);
    assert.ok(Object.values(zone).every(Number.isFinite));
    assert.ok(Math.abs(zone.pan)<=1&&Math.abs(zone.motorPan??0)<=1);
  }
});

test('harbor sound follows the quay, overhead cover and cold storage',()=>{
  const zone=(x,z,y=0,yaw=0)=>listenerZone({x,y,z,yaw,mapId:'port'},2);
  const gate=zone(-34,0),pier=zone(0,23),shed=zone(-7,-20);
  const bridge=zone(-8,0),tunnel=zone(-14,0),cabin=zone(18,14,UPPER);
  assert.ok(pier.sea>gate.sea&&pier.horn>gate.horn);
  assert.ok(pier.pan>0&&zone(0,23,0,Math.PI).pan<0);
  assert.ok(shed.hall>gate.hall&&tunnel.room>gate.room&&cabin.room>gate.room);
  assert.ok(gate.air>bridge.air&&bridge.air>tunnel.air);
  assert.ok(gate.airCutoff>shed.airCutoff);
  assert.ok(zone(18,-19).motor>0&&pier.motor===0);
  const step=(x,z,y=0)=>stepSurface({x,y,z},'port');
  assert.equal(step(-34,0),'wet');
  assert.equal(step(-7,-20),'stone');
  assert.equal(step(-8,0),'stone');
  assert.equal(step(-8,0,UPPER),'metal');
  assert.equal(step(-22,-8,2),'metal');
});

test('station footsteps and impacts follow the wet tracks, carriage and two dry platforms',()=>{
  const step=(x,z,y=0)=>stepSurface({x,y,z},'metro');
  assert.equal(step(15,18.5),'wet');
  assert.equal(step(71.5,29.5),'wet');
  assert.equal(step(71.5,18.5),'metal');
  assert.equal(step(71.5,18.5,UPPER),'stone');
  assert.equal(step(59,11),'stone');
  assert.equal(step(60,38),'stone');
  for(const r of metro.ROUTES)
    assert.equal(step((r.x1+r.x2)/2,(r.top+r.bottom)/2,UPPER/2),r.id==='breach'?'stone':'stairs');
  assert.ok(metroMetal('car-panel',[71,1,16]));
  assert.ok(metroMetal('floor',[71,0,18])&&!metroMetal('floor',[71,UPPER,18]));
  assert.ok(metroMetal('minor',[71,1,24])&&!metroMetal('hard',[71,1,24]));
  for(const b of metro.HALL.hard)assert.equal(metroMetal(b.kind,[b.x,b.y+.5,b.z]),b.h<3.3);
});

test('damaged arches leak, the cable stays stationary and cramped areas shorten the echo',()=>{
  const at=(x,z,y=0,yaw=0,t=1)=>listenerZone({x,y,z,yaw},t,'metro');
  const arch=at(10,15),track=at(26,31),service=at(25,48),car=at(71.5,18.5),hall=at(71.5,18.5,UPPER);
  assert.ok(track.hall>service.hall&&track.air>service.air);
  assert.ok(car.room>hall.room&&car.hall<hall.hall&&car.air<hall.air);
  assert.ok(arch.motor>0&&arch.motorPan>0&&at(10,15,0,Math.PI).motorPan<0);
  assert.equal(at(10,15,0,0,90).motorPan,arch.motorPan);
  assert.equal(track.motor,0);
  assert.ok(track.drip>service.drip&&track.tone>service.tone);
  assert.ok(track.pan>0&&at(26,31,0,Math.PI).pan<0);
  assert.ok(at(60,22).drip>at(60,22,UPPER).drip&&at(60,22).drip>at(60,19).drip);
});

test('a slab muffles a source more than an open atrium, glass less than a wall',()=>{
  const across={x:4,y:UPPER,z:0},horizontal={x:4,y:0,z:0};
  const path=(source,...rays)=>soundPath({rays},listener,source,.4);
  const open=path(horizontal),atrium=path(across);
  const slab=path(across,block(2,0,8,4,.28,UPPER-.28,'slab'));
  const pane=path(horizontal,block(2,0,.055,3,3,0,'glass'));
  const wall=path(horizontal,block(2,0,.3,3,3));
  for(const key of ['gain','damp']){
    assert.ok(open[key]>atrium[key]&&atrium[key]>slab[key]);
    assert.ok(open[key]>pane[key]&&pane[key]>wall[key]);
  }
  assert.ok(open.pan>0);
  assert.equal(path({...horizontal,x:-4}).pan,-open.pan);
});

function makeBuffer(channels,frames,sampleRate){
  const data=Array.from({length:channels},()=>new Float32Array(frames));
  return {duration:frames/sampleRate,getChannelData:i=>data[i]};
}

test('the distant horn fades in and out without a sharp transient',()=>{
  const buffer=hornSample({sampleRate:48000,createBuffer:makeBuffer});
  const data=buffer.getChannelData(0);
  assert.equal(buffer.duration,2);
  assert.ok(data.length<=24000&&data.every(v=>Math.abs(v)<.82));
  assert.ok(data.subarray(0,600).every(v=>Math.abs(v)<.04));
  assert.ok(data.subarray(4000,9000).some(v=>Math.abs(v)>.5));
  assert.ok(data.subarray(-1200).every(v=>Math.abs(v)<.01));
});

test('the glass sample has a bounded transient and a quieter, audible tail',()=>{
  const sample=glassSample({sampleRate:48000,createBuffer:makeBuffer});
  const pcm=sample.getChannelData(0);
  let start=0,tail=0,peak=0;
  pcm.forEach((v,i)=>{
    peak=Math.max(peak,Math.abs(v));
    if(i<pcm.length/3)start+=v*v;
    if(i>pcm.length*2/3)tail+=v*v;
  });
  assert.ok(peak>.8&&peak<.9);
  assert.ok(start>tail&&tail>0);
});

test('the grenade cue has a strong transient, rolling tail and quiet release',()=>{
  const sample=blastSample({sampleRate:48000,createBuffer:makeBuffer});
  const pcm=sample.getChannelData(0);
  assert.equal(sample.duration,1);
  assert.ok(pcm.length<=24000);
  const rms=(from,to)=>{
    const section=pcm.subarray(from*pcm.length,to*pcm.length);
    return Math.sqrt(section.reduce((sum,v)=>sum+v*v,0)/section.length);
  };
  const start=rms(0,.1),body=rms(.15,.35),tail=rms(.45,.7);
  assert.ok(pcm.every(v=>Math.abs(v)<.95));
  assert.ok(start>.2&&start>body&&body>tail&&tail>.004);
  assert.ok(rms(.95,1)<.005);
});

// Record Web Audio scheduling and graph ownership without a browser or speaker.
class Param {
  value=0;
  setValueAtTime(v){assert.ok(Number.isFinite(v));this.value=v;}
  setTargetAtTime(v){this.setValueAtTime(v);}
  exponentialRampToValueAtTime(v){assert.ok(v>0);this.setValueAtTime(v);}
  cancelScheduledValues(){}
}
class AudioGraph {
  static instances=[];
  currentTime=1;
  sampleRate=44100;
  state='suspended';
  destination={};
  nodes=[];
  sources=[];
  buffers=[];
  constructor(){AudioGraph.instances.push(this);}
  async resume(){this.state='running';}
  async suspend(){this.state='suspended';}
  node(...params){
    const node={
      outputs:new Set(),
      connect(next){this.outputs.add(next);return next;},
      disconnect(){this.outputs.clear();},
    };
    for(const key of params)node[key]=new Param();
    this.nodes.push(node);
    return node;
  }
  createBuffer(...args){
    const buffer=makeBuffer(...args);
    this.buffers.push(buffer);
    return buffer;
  }
  createGain(){return this.node('gain');}
  createStereoPanner(){return this.node('pan');}
  createBiquadFilter(){return this.node('frequency');}
  createDynamicsCompressor(){return this.node('threshold','ratio','knee','attack','release');}
  createDelay(){return this.node('delayTime');}
  createBufferSource(){
    const source=this.node('playbackRate');
    source.start=(at=0)=>{source.startAt=at;this.sources.push(source);};
    source.stop=at=>{source.stopAt=at;};
    return source;
  }
  createOscillator(){return Object.assign(this.createBufferSource(),{frequency:new Param()});}
}

test('rounds share the audio graph, silence cancels queued notes, and alerts have reserved voices',async t=>{
  const old=globalThis.AudioContext;
  globalThis.AudioContext=AudioGraph;
  t.after(()=>{
    volume(0);
    if(old)globalThis.AudioContext=old;
    else delete globalThis.AudioContext;
  });
  const game={player:listener,time:4,remaining:176,rays:[],sites:[]};
  startAudio(.6);
  const ctx=AudioGraph.instances[0];
  const output=ctx.nodes.find(node=>node.outputs.has(ctx.destination));
  const loops=()=>ctx.sources.filter(s=>s.loop);
  const active=()=>ctx.sources.filter(s=>!s.loop&&s.outputs.size);
  const initial=output.gain.value;
  assert.ok(initial>0&&initial<=.6);
  volume(.3);
  assert.equal(output.gain.value,initial/2);
  assert.equal(loops().length,2);
  assert.equal(ctx.buffers.length,3);
  for(let i=0;i<4;i++){
    startAudio(.6);
    assert.equal(ctx.state,'running');
    ctx.currentTime+=.25;
    score(game);
    play(game,{type:'glassBreak',x:1,y:1,z:1});
    assert.ok(active().some(s=>s.startAt>ctx.currentTime));
    assert.ok(active().some(s=>s.buffer===ctx.buffers[1]));
    volume(0);
    assert.equal(ctx.state,'suspended');
    assert.equal(output.gain.value,0);
    assert.equal(active().length,0);
    assert.ok(ctx.sources.every(s=>s.loop||s.stopAt<=ctx.currentTime));
    const count=ctx.sources.length;
    score(game);play(game,{type:'medkit'});
    assert.equal(ctx.sources.length,count);
  }
  assert.equal(AudioGraph.instances.length,1);
  assert.equal(loops().length,2);
  assert.equal(ctx.buffers.length,3);
  assert.equal(ctx.nodes.filter(n=>n.delayTime).length,5);
  startAudio(.6);
  const blast={type:'blast',key:'grenade',x:4,y:0,z:0};
  play(game,blast);
  play(game,blast);
  ctx.currentTime+=.5;
  play(game,{...blast,x:-18});
  ctx.currentTime+=.5;
  play({...game,rays:[block(2,0,.3,3,3)]},blast);
  play(game,{...blast,x:50});
  assert.equal(active().length,4);
  assert.ok(active().every(s=>s.buffer===ctx.buffers[2]&&s.stopAt-s.startAt>.95));
  const [near,overlap,far,blocked]=active().map(source=>{
    const [filter]=source.outputs,[pan]=filter.outputs,[gain]=pan.outputs;
    return {cutoff:filter.frequency.value,pan:pan.pan.value,gain:gain.gain.value};
  });
  assert.ok(near.pan>0&&far.pan<0);
  assert.ok(overlap.gain>0&&overlap.gain<near.gain);
  assert.ok(near.cutoff>far.cutoff&&near.cutoff>blocked.cutoff);
  assert.ok(near.gain>far.gain&&near.gain>blocked.gain);
  volume(0);
  assert.equal(active().length,0);
  startAudio(.6);
  for(let i=0;i<50;i++)play(game,{type:'blast',x:2,y:0,z:0});
  assert.equal(active().length,40);
  for(let i=0;i<20;i++)play(game,{type:'medkit'});
  assert.equal(active().length,48);
  for(const voice of active())voice.onended();
  play(game,{type:'step',actor:{...listener,id:2,x:2}});
  assert.equal(active().length,3);

  let finishSuspend;
  ctx.suspend=()=>new Promise(resolve=>{
    finishSuspend=()=>{ctx.state='suspended';resolve();};
  });
  volume(0);
  startAudio(.6);
  finishSuspend();
  await Promise.resolve();
  assert.equal(ctx.state,'running');
  delete ctx.suspend;

  await t.test('preparation ticks are distinct from the two-note start signal and obey mute',()=>{
    startAudio(.6);
    play(game,{type:'prepCount',seconds:1});
    const [tick]=active();
    assert.ok(tick.frequency.value>0);
    ctx.currentTime++;
    play(game,{type:'roundLive'});
    const [,low,high]=active();
    assert.ok(low.frequency.value>tick.frequency.value&&high.frequency.value>low.frequency.value);
    assert.ok(low.startAt===ctx.currentTime&&high.startAt>low.startAt);
    volume(0);
    play(game,{type:'roundLive'});
    assert.equal(active().length,0);
  });

  await t.test('each trap impact gives one brief ring at the device and only a break adds a click',()=>{
    startAudio(.6);
    const trap={type:'trapHit',key:'trip',x:4,y:.13,z:0,actor:{...listener,x:-2}};
    play(game,{...trap,x:24});
    assert.equal(active().length,0);
    play(game,trap);
    assert.equal(active().length,1);
    const [ring]=active();
    assert.ok(ring.frequency.value>0&&ring.stopAt-ring.startAt<.1);
    assert.ok([...ring.outputs][0].pan.value>0);
    startAudio(.6);
    play(game,{...trap,type:'trapBroken',x:24});
    assert.equal(active().length,0);
    play(game,{...trap,type:'trapBroken'});
    assert.equal(active().length,2);
    for(const source of active()){
      const [out]=source.outputs,pan=out.pan??[...out.outputs][0].pan;
      assert.ok(pan.value>0);
      assert.ok(source.stopAt-source.startAt<.2);
      assert.notEqual(source.buffer,ctx.buffers[2]);
    }
    volume(0);
  });

  await t.test('harbor shares the two noise loops, yields to alerts and stops the reefer on map change',()=>{
    const dock={...game,mapId:'port',player:{...listener,x:18,z:-19},sites:[{hold:1}]};
    startAudio(.6);
    ctx.currentTime+=10;
    score(dock);
    const motor=active().find(s=>s.frequency?.value===91);
    assert.ok(motor);
    assert.equal(ctx.buffers.length,3);
    dock.sites[0].hold=0;
    ctx.currentTime+=.2;
    score(dock);
    const horn=ctx.buffers[3];
    assert.ok(horn&&active().some(s=>s.buffer===horn));
    ctx.currentTime+=1;
    score(dock);
    assert.equal(active().filter(s=>s.buffer===horn).length,1);
    assert.equal(loops().length,2);
    startAudio(.6);
    assert.equal(motor.outputs.size,0);
    assert.equal(active().length,0);
    ctx.currentTime+=10;
    score(game);
    assert.equal(loops().length,2);
    assert.ok(!active().some(s=>s.buffer===horn||s.frequency?.value===91));
  });

  await t.test('station shares the ambient loops and yields to defusing and combat',()=>{
    startAudio(.6);
    const station={...game,map:metro,mapId:'metro',player:{...listener,x:10,z:15},sites:[{hold:0}]};
    const advance=dt=>{station.time+=dt;ctx.currentTime+=dt;score(station);};
    const drips=()=>active().filter(s=>s.frequency?.value>2100);
    advance(.2);
    const cable=active().find(s=>s.type==='triangle'&&s.frequency.value===100);
    const [side]=cable.outputs,[level]=side.outputs,gain=level.gain.value;
    assert.ok(gain>0&&side.pan.value>0);
    station.sites[0].hold=1;
    advance(4);
    assert.ok(level.gain.value<gain);
    assert.equal(drips().length,0);
    station.sites[0].hold=0;
    play(station,{type:'shot',actor:station.player,weapon:0});
    advance(.2);
    assert.equal(drips().length,0);
    advance(2);
    assert.equal(drips().length,1);
    station.player.x=71.5;station.player.z=18.5;
    advance(.2);
    assert.equal(level.gain.value,0);
    assert.equal(loops().length,2);
    volume(0);
    assert.equal(active().length,0);
  });
});
