import { Model, cloth } from './model.js';
import { alive, clamp, WEAPONS } from './match.js';

const T=globalThis.THREE;
const leather=0x424445,rubber=0x1c2024,padded=0x555d5e,stitch=0xaaa88e;
const hands=new Map();

function sleeve(team,s){
  const key=team+s;
  if(hands.has(key))return hands.get(key);
  const unit=team==='unit',fabric=unit?0x527698:0xa67a50,hem=unit?0x354a60:0x625947;
  const arm=new Model();
  // Offset elliptical rings run from the palm through the wrist and bunched cuff.
  const sections=(tint,rings)=>arm.shell(tint,rings,14,Math.PI/2);
  sections(fabric,[
    [.108,.055,.054,.063,s*.045],[.15,.082,.077,.079,s*.065],
    [.167,.073,.066,.09,s*.072],[.195,.083,.086,.106,s*.083],
    [.226,.081,.073,.119,s*.097],[.289,.10,.088,.139,s*.14],
    [.36,.102,.099,.154,s*.187],[.48,.11,.11,.192,s*.239],
  ]);
  sections(hem,[[.181,.083,.08,.099,s*.077],[.195,.084,.087,.106,s*.083],[.205,.084,.084,.112,s*.088]]);
  sections(hem,[[.135,.075,.068,.075,s*.057],[.151,.082,.078,.079,s*.065],[.158,.08,.074,.084,s*.069]]);
  sections(leather,[
    [-.069,.018,.029,.003,-s*.014],[-.047,.04,.059,.006,0],
    [.021,.043,.059,.009,s*.01],[.054,.041,.054,.026,s*.023],
    [.115,.053,.051,.065,s*.048],[.133,.058,.052,.069,s*.056],
  ]);
  sections(rubber,[[.084,.051,.055,.045,s*.034],[.12,.061,.06,.061,s*.05]]);
  arm.box(padded,s*.051,-.007,.108,.075,.016,.045,.34,.08,s*.13);
  arm.box(rubber,s*.051,.001,.108,.061,.006,.032,.34,.08,s*.13);
  const badge=unit?0x62c4d8:0xe0813c;
  for(let i=-2;i<=2;i++){
    arm.box(badge,s*.051+i*.009,.005,.109,.006,.005,.012,.34,.08,s*.13);
    arm.box(stitch,s*.069+i*.012,-.002,.154,.006,.003,.002,.19,0,s*.08);
  }
  for(let i=0;i<3;i++)arm.box(padded,s*.047,.004-i*.012,.051,.036,.009,.006,.45,.27,-s*.16);
  for(let j=0;j<4;j++){
    const y=.033-j*.023,z=-.034+j*.0026,x=s*.022;
    arm.ball(padded,x,y,z,.024,.016,.021);
    arm.ball(leather,x-s*.019,y,z-.016,.031,.014,.016,0,s*.23);
    arm.ball(rubber,x-s*.051,y,z-.009,.021,.013,.014,0,s*.81);
    arm.box(stitch,x+s*.017,y,z+.01,.0024,.003,.011,0,s*.54);
  }
  arm.ball(leather,-s*.015,.032,.005,.024,.024,.052,-.43,-s*.48);
  arm.ball(padded,-s*.036,.051,-.028,.018,.018,.029,-.26,-s*.33);
  arm.box(padded,s*.047,-.005,.004,.014,.064,.051,.06,s*.15,-s*.16);
  for(let i=0;i<3;i++)arm.box(rubber,s*.055,.014-i*.018,.002,.009,.01,.041,.04,s*.15,-s*.16);
  const geometry=arm.geometry();
  hands.set(key,geometry);
  return geometry;
}

function aidPack(){
  const model=new Model();
  model.box(0xf4ede1,0,0,0,.092,.123,.046);
  model.box(0xc51c36,0,0,.024,.068,.019,.003);
  model.box(0xc51c36,0,0,.024,.019,.068,.003);
  return new T.Mesh(model.geometry(),cloth);
}

const damp=(from,to,k,dt)=>to+(from-to)*Math.exp(-k*dt);
function ease(t,start,end){
  const x=clamp((t-start)/(end-start),0,1);
  return x*x*(3-2*x);
}
function pulse(t,start,peak,end){
  return ease(t,start,peak)*(1-ease(t,peak,end));
}

export function firstPerson(camera,items){
  const view=new T.Group(),rig=new T.Group();
  view.name='first-person';view.visible=false;
  // Uniform camera-space scaling keeps the silhouette constant while limiting
  // clipping against scenery. The arms still depth-test against each other.
  view.scale.setScalar(.29);
  camera.add(view);view.add(rig);
  const right=new T.Mesh(sleeve('unit',1),cloth);
  const left=new T.Mesh(sleeve('unit',-1),cloth);
  const aid=aidPack();
  rig.add(...items,right,left);left.add(aid);
  aid.position.set(.023,.073,-.014);
  const transition=[rig,left,right].map(node=>({
    node,position:new T.Vector3(),rotation:new T.Quaternion(),
  }));
  let shot,heal,swap,shown,team,run,pace,turn,yaw,stop,pitch,tilt,strafe;
  let interrupted,grip,prop;
  function reset(){
    shot=heal=swap=prop=interrupted=-Infinity;
    shown=team=yaw=pitch=grip=null;
    run=pace=turn=stop=tilt=strafe=0;
    view.visible=false;
  }
  reset();
  // Simulation may cancel an action instantly. Preserve the last displayed
  // pose, even if it was already blending out of an earlier interruption.
  function interrupt(now){
    if(!view.visible)return;
    interrupted=now;
    for(const part of transition){
      part.position.copy(part.node.position);
      part.rotation.copy(part.node.quaternion);
    }
  }
  function event(game,e){
    if(e.type==='select'){interrupt(game.time);swap=game.time;shot=-Infinity;}
    if(e.actor!==game.player)return;
    if(e.type==='shot')shot=game.time;
    if(e.type==='medkit')heal=game.time;
    if(e.type==='equipment'){interrupt(game.time);prop=game.time;}
    if(e.type==='respawn')reset();
  }

  function update(game,dt,active,observer,aim,zoom,landing,reduced){
    const p=game.player,now=game.effectTime??game.time;
    view.visible=active&&observer===p&&alive(p)&&!(aim&&p.weapon===2);
    if(!view.visible){yaw=p.yaw;pitch=p.pitch;return;}
    if(team!==p.team){
      team=p.team;
      right.geometry=sleeve(team,1);left.geometry=sleeve(team,-1);
    }
    const delta=yaw===null?0:Math.sin(p.yaw-yaw);
    const rise=pitch===null?0:p.pitch-pitch;
    yaw=p.yaw;pitch=p.pitch;
    turn=damp(clamp(turn+delta,-.25,.25),0,12,dt);
    tilt=damp(clamp(tilt+rise,-.16,.16),0,14,dt);
    const side=((p.vx||0)*Math.cos(yaw)+(p.vz||0)*Math.sin(yaw))/7.55;
    strafe=damp(strafe,clamp(side,-1,1),10,dt);
    const speed=Math.min(1,p.stride/6);
    stop=damp(Math.max(stop,pace-speed),0,12,dt);
    pace=damp(pace,p.grounded?speed:0,13,dt);
    run=damp(run,p.sprinting&&now-shot>.2?1:0,12,dt);

    // Pose envelopes are sampled from simulation time so low frame rates don't
    // suppress the initial impulse, or extend actions when the game is paused.
    const changing=pulse(now-swap,0,.084,.23);
    if(shown===null||now-swap>=.08)shown=p.weapon;
    for(let i=0;i<items.length;i++)items[i].visible=i===shown;
    // Follow the change in reach while the equipment is lowered.
    grip=damp(grip??Number(shown===1),Number(p.weapon===1),16,dt);
    const t=p.reloadAt>now?1-(p.reloadAt-now)/WEAPONS[p.weapon].reload:0;
    const roll=ease(t,0,.19)*(1-ease(t,.73,1));
    const reach=pulse(t,.1,.42,.69),seat=pulse(t,.59,.72,.85);
    const toss=p.action==='grenade'||p.action==='smoke';
    const duration=toss?.6:.53;
    const use=p.actionUntil>now?(Number.isFinite(prop)?(now-prop)/duration:1-(p.actionUntil-now)/duration):0;
    const gesture=pulse(use,0,toss?.31:.47,1);
    const aidWeight=1-Math.max(gesture,reach,changing);
    const aidMotion=pulse(now-heal,0,.24,.64)*aidWeight;
    const secondHand=pulse(now-heal,.18,.35,.58)*aidWeight;
    aid.visible=secondHand>.12;
    const motion=reduced?.23:1;
    const kick=(1-ease(now-shot,.025,.164))*(p.weapon===2?1.45:1)*motion;
    const step=p.gaitPhase||0,sway=motion*pace*(1-.76*zoom);
    const lower=run*motion*(1-zoom);
    const bob=Math.cos(2*step)*sway;
    const drop=(.103*roll+.19*gesture+.18*changing+.064*aidMotion)*(reduced?.68:1);
    const inhale=motion*Math.sin(now*2.2)*.002*(1-zoom);
    const lag=motion*(1-.86*zoom);
    rig.position.set(.253-(.209+.003*grip)*zoom+Math.sin(step)*sway*.017+lag*(turn*.09-strafe*.012)-.048*lower,
      -.252+(.078+.047*grip)*zoom+bob*.008-drop+inhale+motion*(.017*stop-.055*landing)-.045*lower-.04*tilt*lag,
      .012+kick*.045+motion*(stop*.051+.03*landing)+.051*lower);
    rig.rotation.set(.012+kick*.085-.28*roll-.19*gesture-.29*changing-.17*lower+motion*(.065*stop-.083*landing)-tilt*.16*lag,
      .125-.058*zoom+.37*lower+turn*.12*lag,
      -.049+.044*zoom-(reduced?.24:.59)*roll-.25*lower+sway*Math.sin(step)*.045-.15*changing+.037*strafe*lag);
    right.position.set(.046,-.071,-.384);
    right.rotation.set(-.03,.025,-.12);
    left.position.set(-.058-.079*reach-.17*gesture-.264*aidMotion,
      -.047-.208*reach+.022*seat+gesture*(toss?.27:.125)+.212*aidMotion,
      -.72+.27*grip+(.164-.233*grip)*roll+.152*reach-.085*gesture+.118*aidMotion);
    left.rotation.set(-.16+.45*reach-.32*seat+.65*gesture+.13*secondHand,
      .25*roll-.46*gesture-.22*aidMotion,.38-.21*roll-.42*gesture-.62*aidMotion);
    const residual=1-ease(now-interrupted,0,.105);
    if(residual>0)for(const part of transition){
      part.node.position.lerp(part.position,residual);
      part.node.quaternion.slerp(part.rotation,residual);
    }
  }
  function flashPosition(out){
    if(!view.visible)return;
    // Put the light at the apparent tip in world space. Keep it outside the
    // depth-compressed hand geometry so the entire foreground doesn't blow out.
    out.set(0,.004,shown===2?-1.33:shown===1?-.644:-1.13);
    out.applyQuaternion(rig.quaternion).add(rig.position);
    out.applyQuaternion(camera.quaternion).add(camera.position);
  }
  return {reset,event,update,flashPosition};
}
