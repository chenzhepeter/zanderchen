import { DEFUSE_TIME, stairsAt, UPPER } from './tower.js';
import * as castle from './castle.js';
import { districts } from './districts.js';
import polar from './polar.js';
import { mall } from './mall.js';
import { blastSample, createSoundscape, cruiseSurface, districtSurface, glassSample, hornSample, metroMetal, metroSurface,
  portSurface, soundPath, splashSample } from './soundscape.js';

let ctx,output,mix,noise,glass,blast,music,room,space,nextBeat=0,beat=0,lastCombat=-10,audible=false;
let nextBreath=0,effort=0,lastUpdate=0,nextImpact=0;
let lastBlast=0,blastLoad=0;
let horn,splash,nextHorn=0,nextAmbientCue=0,stageLevel=0,stagePan=0;
const steps=new Map();
const alerts=new Map();
const voices=new Map();

function silence(){
  audible=false;
  stageLevel=0;
  lastBlast=blastLoad=0;
  const now=ctx.currentTime;
  output.gain.cancelScheduledValues(now);
  output.gain.setValueAtTime(0,now);
  space.silence();
  // Also cancel score notes and delayed layers scheduled ahead of the pause.
  for(const [source,gain] of voices){
    source.onended=null;
    source.stop(now);source.disconnect();gain.disconnect();
  }
  voices.clear();
}
export function volume(v) {
  if(!ctx)return;
  if(!(v>0)){
    silence();
    ctx.suspend().then(()=>{
      // A quick resume can arrive before the audio thread handles suspend.
      if(audible&&ctx.state==='suspended')return ctx.resume();
    }).catch(()=>{});
    return;
  }
  const now=ctx.currentTime;
  if(!audible){
    audible=true;
    ctx.resume().catch(()=>{});
    nextBeat=now+.02;beat=0;lastCombat=-10;nextImpact=0;nextHorn=now+9;nextAmbientCue=now+3;
    nextBreath=effort=0;lastUpdate=now-.12;steps.clear();alerts.clear();
  }
  output.gain.setTargetAtTime(Math.min(1,v)*.82,now+.012,.035);
}
export function startAudio(v){
  if(!ctx){
    const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
    if(!Audio)return;
    ctx=new Audio();mix=ctx.createGain();output=ctx.createGain();output.gain.value=0;
    // Control peaks before the volume slider so quiet settings stay quiet.
    const limiter=ctx.createDynamicsCompressor();
    limiter.threshold.value=-14;limiter.knee.value=12;limiter.ratio.value=6;
    limiter.attack.value=.004;limiter.release.value=.18;
    mix.connect(limiter).connect(output).connect(ctx.destination);
    music=ctx.createGain();music.gain.value=.42;music.connect(mix);
    room=ctx.createGain();room.connect(mix);
    noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
    const data=noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
    glass=glassSample(ctx);
    blast=blastSample(ctx);
    space=createSoundscape(ctx,noise,room,mix);
  }
  if(audible)silence();
  volume(v);
}

function canPlay(amount,bus){
  // Reserve eight voices for objective cues and first-person feedback.
  return audible&&ctx.state==='running'&&amount>=.0005&&voices.size<(bus===mix?48:40);
}
function voice(src,seconds,amount,pan,filter,when,bus){
  const now=when??ctx.currentTime,g=ctx.createGain(),side=ctx.createStereoPanner();
  side.pan.value=pan;
  if(src.buffer&&src.buffer!==noise)g.gain.setValueAtTime(amount,now);
  else{
    g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(amount,now+.005);
    g.gain.exponentialRampToValueAtTime(.0001,now+seconds);
  }
  if(filter)src.connect(filter).connect(side);else src.connect(side);
  side.connect(g).connect(bus??room);
  voices.set(src,g);
  src.onended=()=>{voices.delete(src);src.disconnect();g.disconnect();};
  if(src.buffer===noise)src.start(now,Math.random()*(noise.duration-seconds));
  else src.start(now);
  src.stop(now+seconds);
}
function tone(f,d,g,p=0,{end=f,type='sine',when,bus}={}){
  if(!canPlay(g,bus))return;
  const src=ctx.createOscillator(), t=when??ctx.currentTime;
  src.type=type;src.frequency.setValueAtTime(f,t);
  if(end!==f)src.frequency.exponentialRampToValueAtTime(end,t+d*.8);
  voice(src,d,g,p,null,when,bus);
}
function knock(freq,d,g,p=0,{type='lowpass',when,bus}={}){
  if(!canPlay(g,bus))return;
  const src=ctx.createBufferSource(),f=ctx.createBiquadFilter();
  src.buffer=noise;f.type=type;f.frequency.value=freq;voice(src,d,g,p,f,when,bus);
}

export function stepSurface(p,mapId=p.mapId){
  if(mapId==='mall'){
    if(mall.stairsAt(p.x,p.z))return 'stairs';
    return p.y>=UPPER-.05&&p.z>=63&&Math.abs(p.x-66)<24?'carpet':'stone';
  }
  if(mapId==='polar')return polar.stairsAt(p.x,p.z)?'stairs':polar.isSheltered(p.x,p.z,p.y)?'metal':'snow';
  if(districts[mapId])return districtSurface(p,districts[mapId]);
  if(mapId==='port')return portSurface(p);
  if(mapId==='cruise')return cruiseSurface(p);
  if(mapId==='metro')return metroSurface(p);
  if(mapId==='castle'){
    if(castle.stairsAt(p.x,p.z))return 'stairs';
    if(p.y>=UPPER-.05)return castle.inside(castle.BALCONY,p.x,p.z)?'stone':'teak';
    return castle.onPath(p.x,p.z)?'stone':'grass';
  }
  if(stairsAt(p.x,p.z))return 'stairs';
  const x=Math.abs(p.x);
  const carpet=x>15.1&&(p.y>UPPER*.5||(x<32.9&&p.z>-33.4&&p.z<29.4));
  return carpet?'carpet':'stone';
}
const textures={
  snow:{sole:89,grit:2540,volume:.8,tail:.13},
  grass:{sole:102,grit:3180,volume:.76,tail:.09},
  stone:{sole:155,grit:2140,volume:1,tail:.115},
  carpet:{sole:96,grit:870,volume:.72,tail:.085},
  stairs:{sole:202,grit:2960,volume:1.08,tail:.15},
  wet:{sole:129,grit:3450,volume:.94,tail:.105},
  metal:{sole:251,grit:2760,volume:.93,tail:.185},
  teak:{sole:183,grit:1530,volume:.93,tail:.146},
  water:{volume:1.17},
};

function footstep(game,event,observer){
  const a=event.actor;
  const at=Number.isFinite(event.x)?event:a;
  if(game.time<(steps.get(a.id)??0)||Math.hypot(at.x-observer.x,at.y-observer.y,at.z-observer.z)>=18)return;
  steps.set(a.id,game.time+.12);
  const self=a===observer;
  const {d,pan,gain,damp}=soundPath(game,observer,at,.35);
  const surface=stepSurface(at,game.mapId),material=textures[surface];
  const volume=material.volume*(event.sprint?1.3:event.soft?.48:1);
  const level=volume*(self?1:gain*.82*(1-d/18)/(1+d*.16));
  if(level<.025)return;
  const pitch=.93+Math.random()*.14;
  const side=self?(Math.cos(a.gaitPhase)>0?.09:-.09):pan;
  if(surface==='water'){
    splash??=splashSample(ctx);
    return sample(splash,.14*level,side,4200*damp,2.2*pitch);
  }
  knock(material.sole*3*pitch,material.tail,.104*level,side);
  const ring=surface==='metal';
  tone(material.sole*pitch,material.tail,.045*level,side,
    {end:material.sole*(ring?.91:.35),type:ring?'triangle':'sine'});
  knock(material.grit*damp*pitch,surface==='wet'?.16:.09,.058*level*damp,side,{type:'bandpass',when:ctx.currentTime+.034});
}

function sample(buffer,gain,pan,cutoff,rate,delay=0){
  if(!canPlay(gain))return;
  const source=ctx.createBufferSource();
  source.buffer=buffer;
  source.playbackRate.value=rate;
  const filter=ctx.createBiquadFilter();
  filter.frequency.value=cutoff;
  voice(source,buffer.duration/rate,gain,pan,filter,ctx.currentTime+delay);
}

// Use the visible world contact rather than playing every impact at the
// emitting actor. Keep the brief material layer local in crowded frames.
function impact(game,event,observer){
  if(!event.surface||!event.to||ctx.currentTime<nextImpact||voices.size>=34)return;
  const [x,y,z]=event.to;
  if(Math.hypot(x-observer.x,y-observer.y,z-observer.z)>14)return;
  const {d,pan,gain,damp}=soundPath(game,observer,{x,y,z});
  const level=gain/(1+d*.21);
  if(level<.12)return;
  nextImpact=ctx.currentTime+.042;
  const kind=event.surface;
  const floor=kind==='floor'||kind==='slab'?stepSurface({x,y,z},game.mapId):null;
  const metal=['rail','frame','brace','shelf','server','bronze','container','reefer','tunnel','truck','forklift'].includes(kind)
    ||game.mapId==='power'&&(floor==='metal'||['turbine','housing','tram','rotor','cabinet'].includes(kind))
    ||kind==='step'&&game.mapId!=='castle'
    ||kind==='slab'&&game.mapId==='port'||game.mapId==='metro'&&metroMetal(kind,event.to);
  const wood=['desk','table','kiosk','crate','case','bookcase','cabinet','chest','tree'].includes(kind)
    ||floor==='teak'&&districts[game.mapId]
    ||game.mapId==='castle'&&kind==='slab'
    ||game.mapId==='cruise'&&(kind==='slab'||kind==='floor'||kind==='counter');
  const soft=kind==='sofa'||kind==='hedge'||kind==='bed'||['carpet','grass','snow'].includes(floor);
  const pitch=.92+Math.random()*.16;
  const when=ctx.currentTime+.022;
  knock((metal?4660:wood?1170:soft?540:2460)*damp*pitch,soft?.08:.13,
    (soft?.1:.19)*level,pan,{type:'bandpass',when});
  if(metal||wood){
    const note=(metal?1630:245)*pitch;
    tone(note,metal?.21:.09,.067*level*damp,pan,{end:note*(metal?.93:.69),when});
  }
}

// Short unsynchronised details reuse the room and the capped voice pool.
// A falling drip rises in pitch. Loose concrete trails off into fine grit.
function stationCue(zone,now){
  if(zone.drip>.14){
    const f=1420+Math.random()*470;
    knock(3450,.072,.044*zone.drip,zone.pan,{type:'bandpass'});
    tone(f,.083,.018*zone.drip,zone.pan,{end:f*1.64,when:now+.008});
    return now+1.7+Math.random()*3;
  }
  const side=Math.random()-.5;
  knock(270,.85,.067*zone.hall,side);
  knock(1450,.41,.046*zone.hall,side,{type:'bandpass',when:now+.096});
  knock(2850,.17,.025*zone.hall,side,{type:'bandpass',when:now+.28});
  return now+7+Math.random()*8;
}

const bassNotes=[55,55,65.41,49];
export function score(game,observer=game.player){
  if(ctx?.state!=='running'||!audible)return;
  const now=ctx.currentTime;
  const busy=game.time-lastCombat<1.3;
  if(now>=lastUpdate+.12){
    const defusing=(game.mapId==='metro'||game.mapId==='castle'||districts[game.mapId])&&game.sites.some(s=>s.hold&&!s.secured);
    const zone=space.update(observer,now,busy||defusing,game.mapId);
    if(game.mapId==='metro'&&now>=nextAmbientCue&&!busy&&!defusing&&game.remaining>24&&
      !game.prepRemaining&&voices.size<28)nextAmbientCue=stationCue(zone,now);
    if(zone.birds>.5&&now>=nextAmbientCue&&!busy&&!defusing&&game.remaining>30&&voices.size<24){
      const side=.65*Math.sin(now),f=2130+Math.sin(now*.74)*290;
      for(const [t,ratio,end] of [[0,1,1.31],[.16,1.23,.98],[.29,1.06,1.2]])
        tone(f*ratio,.105,.008*zone.birds,side,{end:f*end,when:now+t,bus:mix});
      nextAmbientCue=now+12+Math.sin(now)*3;
    }
    stageLevel=zone.stage??0;stagePan=zone.stagePan??0;
    if(zone.horn&&now>=nextHorn&&!busy&&game.remaining>30&&!game.sites.some(s=>s.hold&&!s.secured)){
      horn??=hornSample(ctx);
      sample(horn,zone.horn,zone.pan,1050,1);
      nextHorn=now+43;
    }
    effort=Math.max(0,Math.min(1,effort+Math.min(.3,now-lastUpdate)*(observer.sprinting?.35:-.25)));
    lastUpdate=now;
    if(now>nextBreath&&observer===game.player&&observer.hp>0&&effort>.44){
      nextBreath=now+1.15;
      knock(1060,.54,.034*effort,0,{type:'bandpass',bus:mix});
      knock(650,.48,.045*effort,0,{when:now+.51,bus:mix});
    }
  }
  if(nextBeat<now-.09)nextBeat=now+.02;
  if(nextBeat>=now+.12)return;
  const danger=Math.max(0,1-(game.time-lastCombat)/4,1-game.remaining/24,
    ...game.sites.filter(site=>!site.secured).map(site=>site.hold/DEFUSE_TIME));
  music.gain.setTargetAtTime(busy?.32:.42+danger*.09,now,busy?.10:.48);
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
    // Stage mallets follow the existing score and give way to combat and
    // defuse cues. No extra looping audio graph follows the player on shore.
    if(stageLevel>0&&!busy&&game.remaining>30&&!danger&&(step===2||step===11)){
      const note=root*(step===2?8:6);
      tone(note,.41,.067*stageLevel,stagePan,sync);
      tone(note*2.04,.16,.031*stageLevel,stagePan,sync);
    }
    nextBeat+=60/(112+danger*22)/4;beat++;
  }
}

const ranges={shot:42,reload:15,equipment:20,blast:43,fog:17,decoy:20,glassBreak:35,braceBroken:22,trapHit:14,trapBroken:20};
export function play(game,event,observer=game.player){
  if(!audible||ctx?.state!=='running')return;
  if(event.type==='controlChanged'){
    tone(659,.15,.076,0,{bus:mix});
    return tone(988,.33,.065,0,{when:ctx.currentTime+.12,bus:mix});
  }
  if(event.type==='flagCaptured'||event.type==='flagNeutralized'){
    const ours=game.player.team===event.team;
    tone(ours?554:392,.18,.065,0,{bus:mix});
    return tone(ours?830:277,.32,.055,0,{when:ctx.currentTime+.115,bus:mix});
  }
  if(event.type==='prepCount')return tone(495,.14,.083,0,{bus:mix});
  if(event.type==='roundLive'){
    tone(660,.16,.095,0,{bus:mix});
    return tone(990,.27,.092,0,{when:ctx.currentTime+.09,bus:mix});
  }
  if(event.type==='step')return footstep(game,event,observer);
  if(event.type==='shot')impact(game,event,observer);
  // Hits and breaks both sound at the device, away from the shooter.
  const radius=ranges[event.type],trap=event.type==='trapHit'||event.type==='trapBroken';
  const source=trap?event:event.site||(radius?event.actor||event:observer);
  if(radius&&Math.hypot(source.x-observer.x,source.y-observer.y,source.z-observer.z)>=radius)return;
  const height=trap?0:event.site?.55:event.actor?event.actor.crouch?1.15:1.6:.12;
  const {d,pan,gain,damp}=soundPath(game,observer,source,height);
  if(event.type==='shot'){
    const weapon=event.weapon??event.actor.weapon;
    const self=event.actor===observer,heavy=weapon===2,pistol=weapon===1;
    if(d<18)lastCombat=game.time;
    const level=gain/(1+d*.20);
    const pitch=heavy?104:pistol?181:138;
    const when=ctx.currentTime;
    knock((pistol?6200:3850)*damp,.09,(heavy?.41:.31)*level,pan,{type:'bandpass'});
    tone(pitch,heavy?.22:.115,.27*level,pan,{end:heavy?43:66,type:'triangle'});
    knock(2250*damp,heavy?.47:.30,.19*level,-pan*.58,{when:when+.047});
    if(self)knock(5900,.072,.079,.16,{type:'highpass',when:when+.060});
  }else if(event.type==='beep')tone(game.remaining<15?890:720,.13,.08*(.66+.34*gain)/(1+d*.17),pan);
  else if(event.type==='hurt')knock(690,.17,.22,0,{bus:mix});
  else if(event.type==='reload')knock(3400*damp,.14,.10*gain/(1+d*.26),pan);
  else if(event.type==='equipment')knock(1450*damp,.16,.13*gain/(1+d*.28),pan);
  else if(event.type==='blast'){
    if(d<23)lastCombat=game.time;
    const distanceGain=gain/(1+d*.095);
    if(event.key==='grenade'){
      // Keep near-simultaneous copies of the same transient from summing
      // above the limiter. Distant, muffled cues take less of the headroom.
      const now=ctx.currentTime;
      blastLoad*=Math.exp((lastBlast-now)*18);
      lastBlast=now;
      const amount=.94*distanceGain/(1+blastLoad*blastLoad);
      blastLoad+=distanceGain;
      return sample(blast,amount,pan,7900*damp/(1+d*.062),.96+Math.random()*.08);
    }
    const level=.68*distanceGain,when=ctx.currentTime;
    knock(3550*damp,.15,.38*level,pan,{type:'bandpass'});
    knock(390,.91,.55*level,pan);
    tone(93,.65,.43*level,pan,{end:33,type:'triangle'});
    knock(1100*damp,.68,.22*level,-pan*.64,{when:when+.11});
    knock(4600,.30,.095*level*damp,pan,{type:'highpass',when:when+.14});
  }
  else if(event.type==='fog')knock(2500*damp,.45,.10*gain/(1+d*.17),pan);
  else if(event.type==='decoy')tone(710,.17,.075*gain/(1+d*.18),pan);
  else if(trap){
    const level=gain/(1+d*.18),when=ctx.currentTime+.045;
    if(event.type==='trapHit')return tone(1820,.085,.06*level*damp,pan,{when,end:1640,type:'triangle'});
    knock(4850*damp,.10,.23*level,pan,{when,type:'bandpass'});
    tone(1570,.16,.085*level*damp,pan,{when,end:840,type:'triangle'});
  }
  else if(event.type==='glassBreak'){
    const level=gain/(1+d*.09);
    knock(5650*damp,.18,.29*level,pan,{type:'bandpass'});
    sample(glass,.21*level,pan,7900*damp,.91+Math.random()*.18,.035);
  }
  else if(event.type==='braceBroken')knock(2150*damp,.36,.24*gain/(1+d*.2),pan);
  else if(event.type==='respawn'&&event.actor===game.player)tone(450,.27,.095,0,{bus:mix});
  else if(event.type==='medkit')tone(440,.28,.082,0,{end:660,type:'triangle',bus:mix});
  else if(event.type==='ammoPack')tone(320,.19,.072,0,{end:520,type:'triangle',bus:mix});
  else if(event.type==='landing'){knock(375,.29,.28);tone(92,.17,.16,0,{end:47});}
  else if(event.type==='defuseStart'){
    const alert=game.player.team==='hostile';
    if(alert&&game.time<(alerts.get(event.site.call)??0))return;
    if(alert)alerts.set(event.site.call,game.time+2.4);
    tone(alert?940:640,.24,alert?.20:.09,pan,{bus:mix});
    if(alert)tone(760,.24,.16,pan,{when:ctx.currentTime+.20,bus:mix});
  }
  else if(event.type==='defuseInterrupted'&&event.actor===game.player)tone(330,.18,.08,0,{end:220,bus:mix});
  else if(event.type==='siteSecured')tone(564,.30,.12,pan,{end:730,bus:mix});
  else if(event.type==='won')tone(529,.48,.09);
  else if(event.type==='lost')tone(127,.7,.10);
}
