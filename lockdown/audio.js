import { DEFUSE_TIME, stairsAt, UPPER } from './tower.js';
import { rayWorld } from './match.js';

let ctx,output,noise,music,room,space,nextBeat=0,beat=0,lastCombat=-10,audible=false;
let wind,nextBreath=0,effort=0,lastUpdate=0;
const steps=new Map();
const alerts=new Map();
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
    // A shared pair of early reflections. Music bypasses this bus.
    room=ctx.createGain();room.connect(output);
    space=ctx.createGain();space.gain.value=0;room.connect(space);
    for(const [delay,pan] of [[.038,-.78],[.069,.78]]){
      const echo=ctx.createDelay(.1),wall=ctx.createBiquadFilter(),stereo=ctx.createStereoPanner();
      echo.delayTime.value=delay;wall.frequency.value=2300;stereo.pan.value=pan;
      const tail=ctx.createGain();tail.gain.value=.25;
      space.connect(echo).connect(wall).connect(stereo).connect(output);
      wall.connect(tail).connect(echo);
    }
    noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
    const data=noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
    const air=ctx.createBufferSource(),vent=ctx.createBiquadFilter();
    wind=ctx.createGain();wind.gain.value=0;
    air.buffer=noise;air.loop=true;vent.frequency.value=440;
    air.connect(vent).connect(wind).connect(output);air.start();
  }
  volume(v);ctx.resume().catch(()=>{});nextBeat=0;beat=0;lastCombat=-10;
  nextBreath=lastUpdate=effort=0;steps.clear();alerts.clear();
}
function voice(src,seconds,amount,pan,filter,when,bus){
  if(ctx?.state!=='running'||!audible||amount<.0005)return;
  const now=when??ctx.currentTime,g=ctx.createGain(),side=ctx.createStereoPanner();
  side.pan.value=pan;
  g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(amount,now+.005);
  g.gain.exponentialRampToValueAtTime(.0001,now+seconds);
  if(filter)src.connect(filter).connect(side);else src.connect(side);
  side.connect(g).connect(bus??room);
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

export function stepSurface(p){
  if(stairsAt(p.x,p.z))return 'stairs';
  const x=Math.abs(p.x);
  const carpet=x>15.1&&(p.y>UPPER*.5||(x<32.9&&p.z>-33.4&&p.z<29.4));
  return carpet?'carpet':'stone';
}
const textures={
  stone:{sole:155,grit:2140,volume:1,tail:.115},
  carpet:{sole:96,grit:870,volume:.72,tail:.085},
  stairs:{sole:202,grit:2960,volume:1.08,tail:.15},
};

function footstep(game,event,observer,d,pan){
  const a=event.actor;
  if(d>=18||game.time<(steps.get(a.id)??0))return;
  steps.set(a.id,game.time+.12);
  const self=a===observer;
  const surface=stepSurface(a);
  const differentLevel=Math.abs(observer.y-a.y)>UPPER*.75;
  let occluded=false;
  if(!self&&d>1){
    const ear=[observer.x,observer.y+1.42,observer.z];
    const path=[a.x-ear[0],a.y+.35-ear[1],a.z-ear[2]],len=Math.hypot(...path);
    occluded=rayWorld(game,ear,path.map(v=>v/len),len)<len-.1;
  }
  const material=textures[surface];
  const volume=material.volume*(event.sprint?1.3:event.soft?.48:1);
  const level=volume*(self?1:(occluded?.34:.82)*(differentLevel?.59:1)*(1-d/18)/(1+d*.16));
  if(level<.025)return;
  const pitch=.93+Math.random()*.14;
  const damp=occluded?.32:differentLevel?.67:1;
  const side=self?(Math.cos(a.gaitPhase)>0?.09:-.09):pan;
  knock(material.sole*3*pitch,material.tail,.104*level,side);
  tone(material.sole*pitch,material.tail,.045*level,side,{end:material.sole*.35});
  knock(material.grit*damp*pitch,.09,.058*level*damp,side,{type:'bandpass',when:ctx.currentTime+.034});
}

const bassNotes=[55,55,65.41,49];
export function score(game,observer=game.player){
  if(ctx?.state!=='running'||!audible)return;
  const now=ctx.currentTime;
  if(now>=lastUpdate+.12){
    const hall=Math.abs(observer.x)<13;
    space.gain.setTargetAtTime(hall?.17:.058,now,.28);
    wind.gain.setTargetAtTime(hall?.019:.033,now,.35);
    effort=Math.max(0,Math.min(1,effort+Math.min(.3,now-lastUpdate)*(observer.sprinting?.35:-.25)));
    lastUpdate=now;
    if(now>nextBreath&&observer===game.player&&observer.hp>0&&effort>.44){
      nextBreath=now+1.15;
      knock(1060,.54,.034*effort,0,{type:'bandpass',bus:output});
      knock(650,.48,.045*effort,0,{when:now+.51,bus:output});
    }
  }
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
  if(!audible||ctx?.state!=='running')return;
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
  }else if(event.type==='step'){
    footstep(game,event,observer,d,pan);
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
    if(alert&&game.time<(alerts.get(event.site.call)??0))return;
    if(alert)alerts.set(event.site.call,game.time+2.4);
    tone(alert?940:640,.24,alert?.20:.09,pan);
    if(alert&&ctx)tone(760,.24,.16,pan,{when:ctx.currentTime+.20});
  }
  else if(event.type==='defuseInterrupted'&&event.actor===game.player)tone(330,.18,.08,0,{end:220});
  else if(event.type==='siteSecured')tone(564,.30,.12,pan,{end:730});
  else if(event.type==='won')tone(529,.48,.09);
  else if(event.type==='lost')tone(127,.7,.10);
}
