import { DEFUSE_TIME } from './tower.js';

// F previews the opposite floor only for the current observer and life.
export function minimapLayer(){
  let preview=null;
  return (actor,level,toggle=false)=>{
    if(preview&&(preview.actor!==actor||preview.life!==actor.life||preview.from!==level))preview=null;
    if(toggle)preview=preview?null:{actor,life:actor.life,from:level};
    return preview?1-level:level;
  };
}

// Round up so releasing E at a displayed zero never costs the final frame.
export function defuseSeconds(site){
  const tenths=Math.ceil((DEFUSE_TIME-site.hold-1e-6)*10);
  return (Math.max(0,tenths)/10).toFixed(1);
}

// While holding E, keep the centre of the HUD on the requested site even
// when its progress has just reset. The top bar still tracks both sites.
export function defuseProgress(game,nearby){
  const active=site=>site&&!site.secured&&site.hold>0;
  const requested=game.defuseIntent?.site;
  if(requested)return active(requested)?requested:null;
  if(active(nearby))return nearby;
  return game.sites.find(active)??null;
}

export function defuseNotice(game,event){
  const {site,actor,reason}=event,p=game.player;
  if(p.team!=='unit')return null;
  if(event.type==='defuseHandoff')return site.call+' 点 · 你已接手 '+event.from.name+' 的拆弹，进度保留';
  if(actor===p)return site.call+' 点 · 你的拆弹进度已重置 · '+reason;
  if(game.defuseIntent)return null;
  return site.call+' 点 · '+actor.name+' 拆弹中断 · '+reason;
}

// Real display intervals only. Simulation time is capped and can run several
// ticks per frame, so it cannot measure display throughput.
export function frameCounter() {
  let since = null, count = 0;
  return {
    reset() { since = null; count = 0; },
    sample(now) {
      if (since === null) { since = now; return null; }
      count++;
      const elapsed = now - since;
      if (elapsed < 500) return null;
      const rate = Math.round(1000 * count / elapsed);
      since = now;
      count = 0;
      return rate;
    },
  };
}

// Only a live press on the game canvas starts a burst. A move can briefly
// report zero buttons while pointer lock changes, then report the hold again.
export function primaryButton() {
  let active = false, held = false, pressed = false;
  return {
    press() { active = held = pressed = true; },
    move(buttons) { held = active && Boolean(buttons & 1); },
    release() { active = held = false; },
    reset() { active = held = pressed = false; },
    consume() {
      // A quick tap can start and end between two simulation steps.
      const down = held || pressed;
      pressed = false;
      return down;
    },
  };
}

// Only animate eye height and framing. The actual look direction continues
// to come from the most recent mouse event, even at high refresh rates.
export function firstPersonView(reduced) {
  let last, wasGrounded, speedY, drop, timeSinceLanding, sway, crouch;
  return {
    lift: 1.64, zoom: 0, landing: 0,
    reset() { last = null; this.zoom = this.landing = 0; },
    update(actor, dt, aiming) {
      if (actor !== last) {
        last = actor;
        wasGrounded = actor.grounded;
        speedY = drop = sway = timeSinceLanding = 0;
        crouch = Number(actor.crouch);
      }
      if (!wasGrounded && actor.grounded && speedY < -1.8) {
        drop = Math.min(1, -speedY / 6);
        timeSinceLanding = 0;
      }
      wasGrounded = actor.grounded;
      speedY = actor.vy || 0;
      timeSinceLanding += dt;
      const t = Math.min(1, timeSinceLanding / .24);
      this.landing = reduced ? 0 : drop * 6.75 * t * (1-t) ** 2;
      this.zoom += (Number(aiming) - this.zoom) * (1 - Math.exp(-dt * 16));
      crouch += (Number(actor.crouch) - crouch) * (1 - Math.exp(-dt * 20));
      const amplitude = actor.grounded === false ? 0 : Math.min(1, actor.stride / 7.5);
      sway += (amplitude - sway) * (1 - Math.exp(-dt * 18));
      const bob = reduced ? 0 : -.029 * sway * Math.cos(2 * actor.gaitPhase) * (1 - this.zoom * .76);
      this.lift = 1.64 - .49 * crouch + bob - .076 * this.landing;
    },
  };
}

// Simulation owns collisions, targeting and the clock. These reusable render-only
// objects inherit live action fields and interpolate only the last two poses.
export function displayMotion(){
  let match,display,lastObserver;
  const actors=new Map(),moving=new Map();
  function pose(source){
    return {source,view:Object.create(source),valid:false};
  }
  function capture(p){
    const a=p.source;
    p.x=a.x;p.y=a.y;p.z=a.z;p.yaw=a.yaw;p.pitch=a.pitch;
    p.phase=a.gaitPhase;p.life=a.life;p.up=a.hp>0;p.valid=true;
  }
  function position(p,f){
    const a=p.source,b=p.view,dx=a.x-p.x,dy=a.y-p.y,dz=a.z-p.z;
    if(!p.valid||p.life!==a.life||p.up!==(a.hp>0)||dx*dx+dy*dy+dz*dz>1){
      capture(p);
      b.x=a.x;b.y=a.y;b.z=a.z;
      return;
    }
    b.x=p.x+dx*f;b.y=p.y+dy*f;b.z=p.z+dz*f;
  }
  function bind(game){
    match=game;lastObserver=null;
    actors.clear();moving.clear();
    display=Object.create(game);
    display.actors=game.actors.map(a=>{
      const p=pose(a);actors.set(a,p);return p.view;
    });
    display.player=actors.get(game.player).view;
    display.devices=[];
  }
  return {
    reset(){match=null;lastObserver=null;actors.clear();moving.clear();},
    capture(game){
      if(match!==game)bind(game);
      for(const p of actors.values())capture(p);
      for(const d of game.devices)if(d.vx!==undefined){
        if(!moving.has(d))moving.set(d,pose(d));
        capture(moving.get(d));
      }
    },
    sample(game,observer,fraction){
      if(match!==game)bind(game);
      const f=Math.max(0,Math.min(1,fraction));
      if(lastObserver!==observer){
        for(const p of actors.values())p.valid=false;
        moving.clear();lastObserver=observer;
      }
      for(const [a,p] of actors){
        position(p,f);
        const b=p.view;
        b.gaitPhase=p.phase+(a.gaitPhase-p.phase)*f;
        // Never filter mouse motion, even on a frame with no simulation tick.
        if(a!==game.player){
          const turn=a.yaw-p.yaw;
          b.yaw=p.yaw+Math.atan2(Math.sin(turn),Math.cos(turn))*f;
          b.pitch=p.pitch+(a.pitch-p.pitch)*f;
        }
      }
      display.player.killer=actors.get(game.player.killer)?.view;
      display.observer=actors.get(observer).view;
      display.devices.length=0;
      for(const d of moving.keys())if(!game.devices.includes(d))moving.delete(d);
      for(const d of game.devices){
        const p=moving.get(d);
        if(p)position(p,f);
        display.devices.push(p?p.view:d);
      }
      // Particle travel is continuous; gameplay events retain their tick time.
      display.effectTime=game.time+f/60;
      return display;
    },
  };
}
