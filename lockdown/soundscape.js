import { BOUNDS, UPPER } from './tower.js';
import * as port from './port.js';
import * as cruise from './cruise.js';
import * as metro from './metro.js';
import { FOUNTAINS, PORTALS, inKeep } from './castle.js';
import { districts } from './districts.js';
import polar from './polar.js';
import { clamp, rayWorld } from './match.js';

// Crossfade across the two office door lines instead of changing rooms at a
// single coordinate. The city is most audible beside the outside facade.
export function listenerZone(p,time,mapId=p.mapId){
  if(mapId==='mall'){
    const x=66-p.x,z=42-p.z,d=Math.hypot(x,z);
    const atrium=clamp((33-d)/16,0,1),splash=clamp((22-d)/16,0,1);
    return {hall:.28+.62*atrium,room:.33-.2*atrium,air:.016,airCutoff:550,
      city:.002+.046*splash,tone:820+2890*splash,
      pan:.84*(x*Math.cos(p.yaw)+z*Math.sin(p.yaw))/Math.max(1,d)};
  }
  if(mapId==='polar'){
    const covered=polar.isSheltered(p.x,p.z,p.y);
    const gust=.5+.29*Math.sin(time*.39+p.x*.02)+.21*Math.cos(time*.79);
    return {hall:covered?.44:.06,room:covered?.21:.04,
      air:(.018+.027*gust)*(covered?.4:1),airCutoff:covered?510:930+1150*gust,
      city:.005+.014*gust,tone:175+135*gust,pan:.5*Math.sin(time*.15)};
  }
  if(mapId==='port')return harborZone(p,time);
  if(mapId==='cruise')return cruiseZone(p,time);
  if(mapId==='metro')return stationZone(p,time);
  if(mapId==='castle')return castleZone(p,time);
  if(districts[mapId])return districtZone(p,time,districts[mapId]);
  const hall=clamp((15.5-Math.abs(p.x))/5,0,1);
  const edge=Math.min(p.x-BOUNDS.x1,BOUNDS.x2-p.x,p.z-BOUNDS.z1,BOUNDS.z2-p.z);
  const windows=clamp(1-edge/11,0,1);
  const traffic=(.5+.5*Math.sin(time*.37+Math.sin(time*.21)))**3;
  const side=p.x/34*Math.cos(p.yaw)+(p.z+2)/32*Math.sin(p.yaw);
  return {
    hall,
    air:(.038-.016*hall)*(1+.065*Math.sin(.51*time)),
    city:.007+windows*(.035+.028*traffic),
    tone:270+windows*(170+220*traffic),
    pan:clamp(side*.66+Math.sin(time*.43)*.15,-.8,.8),
  };
}

function castleZone(p,time){
  let distance=2;
  for(const door of PORTALS){
    if(Math.abs(p.y-door.y)>2)continue;
    const dx=p.x-door.x,dz=p.z-door.z;
    if(Math.abs(dx*door.c-dz*door.s)<door.w/2+.4)
      distance=Math.min(distance,Math.abs(dx*door.s+dz*door.c));
  }
  const inside=.5+(inKeep(p.x,p.z)?1:-1)*distance/4;
  const courtyard=1-inside;
  const fountain=FOUNTAINS[p.x<60?0:1];
  const x=fountain.x-p.x,z=fountain.z-p.z,d=Math.hypot(x,z);
  const splash=courtyard*clamp((14-d)/11,0,1);
  const wind=.75+.17*Math.sin(.45*time)+.08*Math.sin(1.2*time);
  return {
    hall:.12+.84*inside,room:.13+.21*inside,
    air:.008+.036*courtyard*wind,airCutoff:310+780*courtyard,
    city:.002+.043*splash,tone:780+3020*splash,
    pan:.86*(x*Math.cos(p.yaw)+z*Math.sin(p.yaw))/Math.max(d,1),
    birds:courtyard*(1-splash),
  };
}

// Sample the same covered areas used by the wet ground and the port geometry.
const tunnels=port.PROPS.filter(b=>b.kind==='tunnel'&&b.y>2);
const chillers=port.PROPS.filter(b=>b.kind==='reefer'&&b.y===0);
const shed={x:-7,z:-20,w:24,d:12},cabin={x:18,z:14,w:10,d:8};
const margin=(p,b)=>Math.min(b.w/2-Math.abs(p.x-b.x),b.d/2-Math.abs(p.z-b.z));
const indoors=(p,b)=>clamp(.5+margin(p,b)/2,0,1);

// Match the two shallow tiled patches in hospital-scene.js. The rain film
// makes the sole hiss, without the deep splash of the ship's swimming pool.
const pools=[{x:55.6,z:48,w:14.1,d:4.7},{x:57.5,z:26.4,w:9.4,d:6.1}];
const wards=districts.hospital.blocks.filter(b=>b.kind==='roof');
const stageWhale=districts.park.blocks.find(b=>b.kind==='whale');
const mainScope=districts.observatory.blocks.find(b=>b.kind==='scope');
const turbines=districts.power.blocks.filter(b=>b.kind==='turbine');
const distance=(p,b)=>Math.hypot(b.x-p.x,b.z-p.z);

export function districtSurface(p,map){
  if(map.stairsAt(p.x,p.z))return 'stairs';
  const high=p.y>UPPER/2;
  if(map.id==='park')return high?'teak':map.upperAt(p.x,p.z)?'stone':'wet';
  if(map.id==='power')return high?'metal':'stone';
  if(map.id==='hospital'){
    if(!high)return pools.some(b=>margin(p,b)>=0)?'wet':'stone';
    return wards.some(b=>margin(p,b)>=0)?'teak':'stone';
  }
  return !high&&distance(p,mainScope)>20?'snow':'stone';
}

// Feed the existing two noise beds and reflection taps. Only the listener
// samples the environment, irrespective of the number of visible props.
function districtZone(p,time,map){
  const covered=p.y<UPPER/2&&map.upperAt(p.x,p.z);
  const gust=.5+.5*Math.sin(time*.54+Math.sin(time*.24));
  const cos=Math.cos(p.yaw),sin=Math.sin(p.yaw);
  const side=b=>.77*((b.x-p.x)*cos+(b.z-p.z)*sin)/Math.max(distance(p,b),1);
  if(map.id==='park'){
    const shore=clamp(1-(map.BOUNDS.z2-p.z)/27,0,1);
    const swell=.5+.5*Math.cos(time*1.4+.68*Math.sin(time));
    return {
      hall:.14,room:covered?.42:.08,
      air:(.012+.01*gust)*(covered?.5:1),airCutoff:covered?720:2110,
      sea:(.005+shore*(.018+.035*swell))*(covered?.55:1),tone:340+780*swell,pan:.7*sin,
      stage:clamp(1-distance(p,stageWhale)/17,0,1),stagePan:side(stageWhale),
    };
  }
  if(map.id==='observatory'){
    const dome=clamp((17-distance(p,mainScope))/5,0,1);
    const wind=(1-.78*dome)*(covered?.57:1);
    return {
      hall:.09+.83*dome,room:covered?.29:.08,
      air:.006+(.016+.02*gust)*wind,airCutoff:510+wind*(1670+1110*gust),
      city:.003+.02*wind,tone:160+175*gust,pan:-side(mainScope),
    };
  }
  if(map.id==='hospital'){
    let inside=0;
    for(const roof of wards)inside=Math.max(inside,indoors(p,roof));
    const pool=distance(p,pools[0])<distance(p,pools[1])?pools[0]:pools[1];
    const rain=clamp((margin(p,pool)+8)/8,0,1)*(p.y>UPPER/2?.45:1);
    const garden=1-inside;
    return {
      hall:.18+.3*inside,room:.12+.67*inside,
      air:.008+garden*(.009+.01*gust),airCutoff:470+1460*garden,
      city:.003+.021*rain,tone:680+2160*rain,pan:side(pool),birds:garden*(1-rain),
    };
  }
  // A tall museum hall with rain on the roof and a quiet exhibit hum.
  // Blend the two displays into one panned oscillator at the crossover.
  const [a,b]=turbines;
  const left=clamp(1-distance(p,a)/20,0,1),right=clamp(1-distance(p,b)/20,0,1);
  return {
    hall:covered?.68:.95,room:covered?.4:.12,
    air:.012+.006*gust,airCutoff:covered?590:1070,
    city:covered?.005:.012,tone:820+360*gust,pan:.24*sin,
    motor:.008*Math.max(left,right),motorHz:73,
    motorPan:(left*side(a)+right*side(b))/Math.max(.01,left+right),
  };
}

const carriage=metro.TRAIN.find(b=>b.kind==='car-roof');
const cabinets=metro.HALL.hard.filter(b=>b.h<3.3);
const steel=new Set(['car-panel','car-end','car-roof','lintel','step','minor']);
const leaks=[[12,15],[28,31],[60,22],[88,25]];
export function metroSurface(p){
  const ramp=metro.stairsAt(p.x,p.z);
  if(ramp)return ramp.id==='breach'?'stone':'stairs';
  if(p.y>=UPPER/2)return 'stone';
  if(margin(p,carriage)>=0)return 'metal';
  const tracks=p.x<metro.STATION_X?p.z<34:p.x<108&&p.z>=16&&p.z<33;
  return tracks?'wet':'stone';
}

// Use the same contact material for sound and the impact particles.
export function metroMetal(kind,[x,y,z]){
  if(kind==='hard')return y>=UPPER&&cabinets.some(b=>margin({x,z},b)>-.01);
  if(kind==='floor')return y<UPPER/2&&margin({x,z},carriage)>=0;
  return steel.has(kind);
}

function stationZone(p,time){
  const high=clamp(p.y/UPPER,0,1);
  const car=(1-high)*indoors(p,carriage);
  const tunnel=clamp((metro.STATION_X+3-p.x)/7,0,1)*(1-high);
  const service=tunnel*clamp((p.z-34)/8,0,1);
  const gust=.5+.5*Math.sin(.57*time+.4*Math.cos(time*1.37));
  const cos=Math.cos(p.yaw),sin=Math.sin(p.yaw);
  const side=(x,z)=>(x*cos+z*sin)/Math.max(1,Math.hypot(x,z))*.7;
  // One shared hiss for water spilling through the broken roof. Blend
  // overlapping sources before panning, so crossing a midpoint is seamless.
  let weight=0,pan=0;
  for(const [x,z] of leaks){
    const dx=x-p.x,dz=z-p.z,level=clamp(1-Math.hypot(dx,dz,p.y)/14,0,1)**2;
    weight+=level;
    pan+=level*side(dx,dz);
  }
  const drip=weight*(1-.8*car);
  const cable=clamp(1-Math.hypot(12-p.x,15-p.z,p.y)/11,0,1);
  return {
    hall:.78+.18*tunnel-.51*service-.64*car,room:.16+.53*service+.61*car,
    air:(.016+.013*tunnel+.007*gust)*(1-.60*car-.38*service),
    airCutoff:710+490*tunnel-330*car-530*service,
    city:.009+.036*drip,tone:290+2400*drip,pan:weight?pan/weight:0,drip,
    // The exposed cable in the west arch buzzes in place.
    motor:.009*cable*(.89+.11*Math.sin(time*13)),motorPan:side(12-p.x,15-p.z),motorHz:100,
  };
}

const stage=cruise.PROPS.find(b=>b.kind==='screen');
const deckMargin=(p,r)=>Math.min(p.x-r.x1,r.x2-p.x,p.z-r.z1,r.z2-p.z);
export function cruiseSurface(p){
  if(cruise.stairsAt(p.x,p.z))return 'stairs';
  if(p.y>=UPPER-.05&&deckMargin(p,cruise.BRIDGE)>=0)return 'metal';
  if(p.y<=0&&cruise.inWater(p.x,p.z))return 'water';
  return 'teak';
}

// Drive the wash, wind and early reflections from the ship's footprint.
// The overhanging cocktail bar and the restaurant have overlapping plans.
function cruiseZone(p,time){
  const high=p.y>=UPPER*.5;
  let inside=0,garden=0;
  for(const r of cruise.ROOMS){
    if((r.y>=UPPER)!==high)continue;
    const blend=clamp(.5+deckMargin(p,r)/2,0,1);
    inside=Math.max(inside,blend);
    if(r===cruise.WINTER_GARDEN)garden=blend;
  }
  const covered=!high&&cruise.upperAt(p.x,p.z);
  const exposure=1-Math.max(inside*.84,covered?.48:0);
  const wake=clamp((-p.x-29)/24,0,1);
  const side=clamp(1-(cruise.beam(p.x)-Math.abs(p.z))/18,0,1);
  const ebb=.5+.5*Math.cos(time*1.71+.51*Math.sin(time*.62));
  const gust=.5+.5*Math.sin(time*.46+Math.sin(time*.21));
  const water=cruiseSurface(p)==='water';
  const cos=Math.cos(p.yaw),sin=Math.sin(p.yaw);
  const dx=stage.x-p.x,dz=stage.z-p.z,d=Math.hypot(dx,dz,p.y-stage.y);
  return {
    // The vaulted glass roof shifts reflections toward the brighter hall taps.
    hall:.08+.32*inside+.12*garden,room:.07+.78*inside-.12*garden+(covered?.13:0),
    air:(.012+.009*gust)*exposure,airCutoff:610+exposure*(1890+1150*gust),
    sea:(.012+Math.max(wake,side)*(.025+.048*ebb)+(water?.023:0))*(1-.76*inside),
    tone:405+750*ebb+(water?570:0),
    pan:clamp((Math.sign(p.z)*side*sin-wake*cos)*.61,-.75,.75),
    motor:wake*.009,motorPan:-.43*cos,
    stage:clamp(1-d/22,0,1)*(1-.92*inside),stagePan:(dx*cos+dz*sin)/Math.max(1,d)*.74
  };
}

export function portSurface(p){
  if(p.y>=UPPER-.05||port.stairsAt(p.x,p.z)||tunnels.some(b=>margin(p,b)>0))return 'metal';
  return port.upperAt(p.x,p.z)||margin(p,shed)>0?'stone':'wet';
}

function harborZone(p,time){
  const ground=p.y<UPPER/2;
  const workshop=ground?indoors(p,shed):0;
  const room=ground?Math.max(...tunnels.map(b=>indoors(p,b))):indoors(p,cabin);
  const inside=Math.max(workshop,room);
  const underDeck=ground&&port.upperAt(p.x,p.z);
  const exposure=1-Math.max(inside*.88,underDeck?.57:0);
  const offshore=clamp(1-(port.BOUNDS.z2-p.z)/36,0,1);
  const swell=(.5+.5*Math.sin(1.19*time+.55*Math.sin(.86*time)))**2;
  const gust=.5+.5*Math.sin(time*.44+Math.sin(time*.19));
  // The freighter is south of the working quay. Blend nearby reefer motors
  // into one quiet, slowly panned loop instead of one graph per container.
  const side=(x,z)=>(x*Math.cos(p.yaw)+z*Math.sin(p.yaw))/Math.max(1,Math.hypot(x,z));
  let weight=0,pan=0,motor=0;
  for(const b of chillers){
    const x=b.x-p.x,z=b.z-p.z;
    const level=clamp(1-Math.hypot(x,z,p.y)/13,0,1);
    weight+=level;pan+=level*side(x,z);
    motor=Math.max(motor,level);
  }
  return {
    hall:.13+.72*workshop,room:.12+.78*room,
    air:(.014+.007*gust)*exposure,airCutoff:680+exposure*(2100+840*gust),
    sea:(.006+offshore*(.022+.039*swell))*(1-.7*inside),tone:300+660*swell,
    pan:side(8-p.x,53-p.z)*.68,horn:(.015+.015*offshore)*(1-.65*inside),
    motor:motor*.012*(1-.6*inside),motorPan:weight?.74*pan/weight:0,
  };
}

// One geometry query per audible world cue. An open stairwell carries more
// sound between floors than a slab. The mix and high frequencies fall together.
export function soundPath(game,listener,source,height=0){
  const x=source.x-listener.x,y=source.y-listener.y,z=source.z-listener.z;
  const d=Math.hypot(x,y,z);
  const side=(x*Math.cos(listener.yaw)+z*Math.sin(listener.yaw))/Math.max(d,1);
  const pan=clamp(side*.89,-.9,.9);
  if(d<.65)return {d,pan,gain:1,damp:1};
  const ear=listener.crouch?1.15:1.6,dy=y+height-ear,len=Math.hypot(x,dy,z);
  const origin=[listener.x,listener.y+ear,listener.z],impact={};
  const blocked=len>.1&&rayWorld(game,origin,[x/len,dy/len,z/len],len,false,impact)<len-.09;
  const glass=impact.block?.kind==='glass';
  const across=Math.abs(y)>UPPER*.75;
  const gain=(across?.71:1)*(blocked?(glass?.75:.43):1);
  const damp=(across?.72:1)*(blocked?(glass?.62:.34):1);
  return {d,pan,gain,damp};
}

// Five fixed taps, no feedback or per-source convolution. Muting the returns
// until the longest tap has emptied also clears echoes after context suspension.
export function createSoundscape(ctx,noise,room,mix){
  function reflections(cutoff,taps){
    const wall=ctx.createBiquadFilter(),wet=ctx.createGain();
    wall.frequency.value=cutoff;
    room.connect(wall);wet.gain.value=0;wet.connect(mix);
    for(const [seconds,pan,amount] of taps){
      const delay=ctx.createDelay(.14),side=ctx.createStereoPanner(),level=ctx.createGain();
      delay.delayTime.value=seconds;side.pan.value=pan;level.gain.value=amount;
      wall.connect(delay).connect(side).connect(level).connect(wet);
    }
    return wet.gain;
  }
  const hall=reflections(3400,[[.035,-.79,.14],[.069,.73,.092],[.124,-.24,.043]]);
  const office=reflections(1750,[[.013,.42,.073],[.026,-.59,.048]]);

  // Two independently pitched loops share the same noise buffer. Removing
  // sub-bass leaves headroom for the score and avoids a continuous rumble.
  function bed(rate,low,high,pan){
    const source=ctx.createBufferSource(),hp=ctx.createBiquadFilter(),lp=ctx.createBiquadFilter();
    const side=ctx.createStereoPanner(),level=ctx.createGain();
    source.buffer=noise;source.loop=true;source.playbackRate.value=rate;
    hp.type='highpass';hp.frequency.value=low;lp.frequency.value=high;
    side.pan.value=pan;level.gain.value=0;
    source.connect(hp).connect(lp).connect(side).connect(level).connect(mix);
    source.start();
    return {gain:level.gain,pan:side.pan,frequency:lp.frequency};
  }
  const air=bed(.83,95,540,-.19),outside=bed(.57,54,350,0);
  let clearAt=0,motor=null;
  return {
    silence(){
      const now=ctx.currentTime;
      if(motor){
        motor.src.stop(now);
        motor.src.disconnect();motor.side.disconnect();motor.gain.disconnect();
        motor=null;
      }
      for(const gain of [hall,office,air.gain,outside.gain]){
        gain.cancelScheduledValues(now);gain.setValueAtTime(0,now);
      }
      clearAt=now+.14;
    },
    update(observer,now,busy,mapId){
      const zone=listenerZone(observer,now,mapId),level=busy?.57:1;
      if(now>=clearAt){
        hall.setTargetAtTime(zone.hall,now,.18);
        office.setTargetAtTime(zone.room??1-zone.hall,now,.18);
      }
      air.gain.setTargetAtTime(zone.air*level,now,.42);
      air.frequency.setTargetAtTime(zone.airCutoff??540,now,.32);
      outside.gain.setTargetAtTime((zone.sea??zone.city)*level,now,mapId==='metro'?.14:.57);
      outside.frequency.setTargetAtTime(zone.tone,now,mapId==='metro'?.14:zone.sea?.35:.58);
      outside.pan.setTargetAtTime(zone.pan,now,.26);
      if(zone.motor&&!motor){
        const src=ctx.createOscillator(),side=ctx.createStereoPanner(),gain=ctx.createGain();
        src.type='triangle';src.frequency.value=zone.motorHz??91;gain.gain.value=0;
        src.connect(side).connect(gain).connect(mix);src.start();
        motor={src,side,gain};
      }
      if(motor){
        if(zone.motorHz)motor.src.frequency.setTargetAtTime(zone.motorHz,now,.11);
        motor.gain.gain.setTargetAtTime((zone.motor??0)*level,now,mapId==='metro'?.14:.34);
        motor.side.pan.setTargetAtTime(zone.motorPan??0,now,.22);
      }
      return zone;
    },
  };
}

// A soft, detuned pair of ship horns in a single low-rate voice.
export function hornSample(ctx){
  const rate=Math.min(ctx.sampleRate,12000),buffer=ctx.createBuffer(1,2*rate,rate);
  const pcm=buffer.getChannelData(0);
  for(let i=0;i<pcm.length;i++){
    const t=i/rate,phase=2*Math.PI*(103*t+.17*Math.sin(t*3.2));
    const envelope=Math.min(1,t/.25)**2*Math.min(1,(2-t)/1.08)**2;
    pcm[i]=envelope*(.42*Math.sin(phase)+.25*Math.sin(phase*1.337)+.14*Math.sin(2*phase));
  }
  return buffer;
}

// Shared shallow-pool footstep, with a short slap and rising bubble tones.
export function splashSample(ctx){
  const rate=Math.min(ctx.sampleRate,24000),length=Math.ceil(.78*rate);
  const buffer=ctx.createBuffer(1,length,rate),pcm=buffer.getChannelData(0);
  let seed=9517,low=0,mid=0;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  for(let i=0;i<length;i++){
    const t=i/rate,n=random()*2-1;
    mid+=(n-mid)*.53;low+=(mid-low)*.08;
    const slap=low*2.1*Math.exp(-t*14);
    const spray=(mid-low)*.69*(1+.19*Math.sin(t*87))*Math.exp(-t*6.8);
    pcm[i]=.84*Math.tanh(slap+spray)*Math.min(1,t*580,(length-i)/(rate*.06));
  }
  for(let i=0;i<84;i++){
    const t=random()**1.6,start=Math.floor((.024+t*.65)*rate);
    const duration=Math.ceil((.013+random()*.04)*rate);
    const f=Math.PI*2*(350+random()**2*2700)/rate;
    const volume=(.018+random()*.099)*(1-t);
    for(let j=0;j<duration;j++){
      const u=j/duration;
      pcm[start+j]+=volume*Math.sin(f*j*(1+.17*u))*Math.min(1,u*16)*(1-u)**2;
    }
  }
  return buffer;
}

// Bake the layers into one mono cue so overlapping blasts only need one
// voice each. Panning, filtering and room reflections stay live at playback.
export function blastSample(ctx){
  const rate=Math.min(24000,ctx.sampleRate),buffer=ctx.createBuffer(1,rate,rate);
  const data=buffer.getChannelData(0);
  let seed=417;
  function random(){seed=seed*16807%2147483647;return seed/2147483647;}
  let phase=0,high=0,mid=0,low=0,sub=0;
  for(let i=0;i<data.length;i++){
    const t=i/rate,n=random()*2-1;
    high+=(n-high)*.45;mid+=(n-mid)*.106;low+=(mid-low)*.035;sub+=(low-sub)*.007;
    const snap=(n-high)*.86*Math.exp(-t*82)+(high-mid)*.65*Math.exp(-t*21);
    // A falling note with enough upper harmonics to read on laptop speakers.
    phase+=2*Math.PI*(49+105*Math.exp(-t*47)+26*Math.exp(-t*6))/rate;
    const punch=(Math.sin(phase)+.31*Math.sin(phase*2.04))*.43*Math.exp(-t*12);
    const tail=(mid-low)*.96*Math.exp(-t*7)+(low-sub)*1.87*Math.exp(-t*4.1);
    data[i]=.87*Math.tanh((snap+punch+tail)*1.4)*Math.min(1,t*1200,(1-t)*20);
  }
  // Short, uneven ticks remain distinct as the low rumble dies away.
  for(let i=0;i<19;i++){
    const t=(i+random())/19,start=Math.floor((.09+t**1.5*.73)*rate);
    const length=Math.ceil((.011+random()*.034)*rate);
    const speed=2*Math.PI*(850+random()*3200)/rate,amount=(.09+random()*.08)*(1-t);
    for(let j=0;j<length;j++){
      data[start+j]+=amount*Math.min(1,j/(rate*.001))*(1-j/length)**3
        *(.55*Math.sin(j*speed)+random()-.5);
    }
  }
  return buffer;
}

// Bake a scatter of progressively smaller glass contacts once. A pane then
// costs one buffer voice for the whole fall, regardless of fragment count.
export function glassSample(ctx){
  // The highest partial is below 8 kHz, even the source needn't be full rate.
  const rate=Math.min(24000,ctx.sampleRate),buffer=ctx.createBuffer(1,Math.ceil(.64*rate),rate);
  const data=buffer.getChannelData(0);
  let seed=193;
  function random(){seed=seed*16807%2147483647;return seed/2147483647;}
  for(let i=0;i<35;i++){
    const t=(i+random())/35,start=Math.floor(.55*t**1.45*rate);
    const duration=Math.ceil((.024+random()*.061)*rate);
    const phase=Math.PI*2*(1200+random()*3800)/rate;
    const gain=(.3+random()*.7)*(1-.71*t);
    for(let j=0;j<duration;j++){
      const envelope=gain*Math.min(1,j/(.001*rate))*(1-j/duration)**3;
      data[start+j]+=envelope*(Math.sin(j*phase)+.33*Math.sin(j*phase*1.57));
    }
  }
  let peak=.001;
  for(let i=0;i<data.length;i++)peak=Math.max(peak,Math.abs(data[i]));
  for(let i=0;i<data.length;i++)data[i]*=.86/peak;
  return buffer;
}
