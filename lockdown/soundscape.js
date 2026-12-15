import { BOUNDS, UPPER } from './tower.js';
import { clamp, rayWorld } from './match.js';

// Crossfade across the two office door lines instead of changing rooms at a
// single coordinate. The city is most audible beside the outside facade.
export function listenerZone(p,time){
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
  const air=bed(.83,95,540,-.19),city=bed(.57,54,350,0);
  let clearAt=0;
  return {
    silence(){
      const now=ctx.currentTime;
      for(const gain of [hall,office,air.gain,city.gain]){
        gain.cancelScheduledValues(now);gain.setValueAtTime(0,now);
      }
      clearAt=now+.14;
    },
    update(observer,now,busy){
      const zone=listenerZone(observer,now),level=busy?.57:1;
      if(now>=clearAt){
        hall.setTargetAtTime(zone.hall,now,.18);
        office.setTargetAtTime(1-zone.hall,now,.18);
      }
      air.gain.setTargetAtTime(zone.air*level,now,.42);
      city.gain.setTargetAtTime(zone.city*level,now,.57);
      city.frequency.setTargetAtTime(zone.tone,now,.58);
      city.pan.setTargetAtTime(zone.pan,now,.26);
    },
  };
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
