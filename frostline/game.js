(() => {
  const F=Frost;
  const ui=Object.fromEntries([...document.querySelectorAll('[id]')].map(node=>[node.id,node]));
  const text=(node,value)=>{if(node.textContent!==String(value))node.textContent=value;};
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const {clamp,mix,smooth,distance,heading,wrap,floor}=F;
  let renderer;
  try{
    if(!globalThis.THREE)throw new Error('Engine unavailable');
    renderer=new THREE.WebGLRenderer({canvas:ui.screen,antialias:true,powerPreference:'high-performance'});
  }catch{
    text(ui.support,'此关卡需要支持 WebGL 2 的桌面浏览器。');
    return;
  }
  const T=THREE,scene=new T.Scene(),camera=new T.PerspectiveCamera(66,1,.08,580);
  camera.rotation.order='YXZ';scene.add(camera);
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.11;
  const city=F.createCity(scene),display=F.createDisplay(renderer),view=F.playerView(camera);
  const effects=F.createEffects(scene),audio=F.createSound(), keys=new Set(), random=F.rng(425119);
  const aimPoint=new T.Vector3(),probe=new T.Vector3(),projected=new T.Vector3();
  const markers=Array.from({length:24},()=>document.createElement('span'));
  ui.markers.append(...markers);
  let settings={quality:'high',volume:62,sensitivity:100};
  let saved=null,snapshot=null,mode='title',state,locked=false,lastFrame=performance.now(),needsDraw=true;
  let firing=false,aiming=false,drag=false,lockRequested=false;
  try{
    const stored=JSON.parse(localStorage.getItem('frostline-settings-v1'));
    if(stored){
      settings.quality=stored.quality==='low'?'low':'high';
      if(Number.isFinite(stored.volume))settings.volume=clamp(stored.volume,0,100);
      if(Number.isFinite(stored.sensitivity))settings.sensitivity=clamp(stored.sensitivity,35,180);
    }
    saved=F.readSave(localStorage.getItem(F.storageKey));
  }catch{}
  ui.quality.value=settings.quality;ui.volume.value=settings.volume;ui.sensitivity.value=settings.sensitivity;
  ui.continue.hidden=!saved;
  const allies=F.roles.map((role,i)=>{
    const row=document.createElement('div');row.className='squad-row';
    const name=document.createElement('strong'),job=document.createElement('span'),hp=document.createElement('small');
    const bar=document.createElement('progress');
    bar.max=role.hp;bar.setAttribute('aria-label',role.name+'装甲值');
    name.textContent=role.name;job.textContent=role.label;row.title=role.label;row.append(name,job,hp,bar);ui.squad.append(row);
    row.style.setProperty('--unit-color',role.color);
    return {...role,index:i,kind:role.id,team:'ally',max:role.hp,radius:1.05,h:2.68*role.scale,
      model:F.mech(role.id,role.color,role.scale),row,hpLabel:hp,statusLabel:job,bar};
  });
  for(const unit of allies)scene.add(unit.model.root);
  const markersByRing=new Map();
  const torus=new T.RingGeometry(.88,1,48);
  const strip=new T.PlaneGeometry(1,1);
  const bossBase={kind:'boss',team:'enemy',x:0,s:350,yaw:Math.PI,max:1110,h:5.65,radius:2.3,model:F.mech('boss','#ffa05c',2.12)};
  scene.add(bossBase.model.root);bossBase.model.root.visible=false;
  const directionArrows=['↑','↗','→','↘','↓','↙','←','↖'];
  const directionNames=['前方','右前','右侧','右后','后方','左后','左侧','左前'];
  const captureTime={1:43,3:55}, moduleHP=228, syncTime=8;
  const radioEvents=[
    ['signal',0,17,null,'避难区','破冰，听得到吗？北区还有四十多人。别关总阀，那是最后一条供热管。'],
    ['station-high',1,83,p=>p.x<-14&&floor(p.x,p.s)>2,'钟摆','站台上看得清。右侧车库门灯在闪，下一批从那里出来。'],
    ['station-low',1,85,p=>p.x>8,'楔石','我在维修道。看到重盾就往它侧面走，回声也能打掉它的干扰屏。'],
    ['pumps',2,167,null,'回声','这儿还有市政检修标记。那些人撤得太急，工牌还在泵边。'],
    ['garage',3,255,p=>p.x>13&&floor(p.x,p.s)>2,'钟摆','停车楼往下能看见配电站。这里能打到街厅背后的曲射机。'],
    ['warning',4,291,null,'避难区','听见振动了吗？封炉在用我们的热水回路供能。你们那边还好吗？'],
  ];

  function resize(){
    const ratio=settings.quality==='high'?Math.min(devicePixelRatio||1,1.35):Math.min(devicePixelRatio||1,.90);
    renderer.setPixelRatio(ratio);renderer.setSize(innerWidth,innerHeight,false);
    camera.aspect=innerWidth/Math.max(1,innerHeight);camera.updateProjectionMatrix();
    display.resize();city.setQuality(settings.quality);needsDraw=true;
  }
  addEventListener('resize',resize);
  function setSettings(){
    settings={quality:ui.quality.value,volume:Number(ui.volume.value),sensitivity:Number(ui.sensitivity.value)};
    audio.volume(settings.volume/100);resize();
    try{localStorage.setItem('frostline-settings-v1',JSON.stringify(settings));}catch{}
  }
  for(const control of [ui.quality,ui.volume,ui.sensitivity])control.addEventListener('change',setSettings);
  audio.volume(settings.volume/100);

  function say(speaker,line,seconds=4.8){
    state.radio={speaker,line,until:state.time+seconds};
  }
  function markImpact(x,s,radius,delay,label,options={}){
    const threat={x,s,y:floor(x,s)+1.15,radius,remaining:delay,delay,label,shape:'circle',damage:57,...options};
    const color=threat.shape==='wave'?'#ebae67':threat.shape==='beam'?F.teamSignal.enemy:'#ff7e54';
    const mesh=new T.Mesh(threat.end?strip:torus,new T.MeshBasicMaterial({color,transparent:true,opacity:.6,depthWrite:false,side:T.DoubleSide}));
    if(threat.end){
      const end=threat.end,midX=(x+end.x)/2,midS=(s+end.s)/2;
      mesh.rotation.set(-Math.PI/2,0,Math.atan2(x-end.x,end.s-s),'YXZ');
      mesh.position.set(midX,floor(midX,midS)+.074,-midS);
      mesh.scale.set(radius*2,distance(threat,end),1);
    }else{
      mesh.rotation.x=-Math.PI/2;mesh.position.set(x,floor(x,s)+.067,-s);
      mesh.scale.setScalar(threat.shape==='wave'?threat.inner:radius);
    }
    scene.add(mesh);
    threat.mesh=mesh;
    state.hazards.push(threat);markersByRing.set(mesh,threat);
    if(distance(state,F.hazardSource(threat,state))<61)audio.warn(pan(F.hazardSource(threat,state)));
    return threat;
  }
  function clearBattle(){
    if(state)for(const enemy of state.enemies){
      scene.remove(enemy.model.root);enemy.model.barrier?.material.dispose();
    }
    for(const [mesh] of markersByRing){scene.remove(mesh);mesh.material.dispose();}
    markersByRing.clear();effects.clear();city.reset();city.flash.intensity=0;
  }
  function place(unit,x,s){
    const p=F.nearestOpen(x,s,unit.radius,state.phase);
    if(!p)return false;
    Object.assign(unit,p);return true;
  }
  function reset(savedState){
    clearBattle();
    const phase=savedState?.phase??0,p=F.checkpoints[phase];
    state={x:p.x,s:p.s,yaw:0,pitch:.015,eye:floor(p.x,p.s)+3.05,phase,time:savedState?.time??0,clock:0,
      hp:savedState?.hp??F.armor,ammo:F.magazine,reserve:192,reload:0,fireAt:0,recoil:0,moving:0,
      thrust:1,winded:false,step:0,foot:0,flash:0,hurt:0,hit:0,aim:0,jump:0,vy:0,
      wave:0,enemies:[],hazards:[],boss:null,radio:null,threat:null,hold:0,holdTarget:null,hudAt:-1,claim:null,pumpAt:0,
      furthestS:p.s,squadAdvance:p.s,rescues:savedState?.rescues??0,downCount:0,restored:false,lastHit:-Infinity,lastPressure:-Infinity,
      portals:new Map(),spent:new Set(savedState?.spent),special:{rail:0,arc:0,...savedState?.special},weapon:'rifle',
      events:new Set(),kitAnimation:0,
      shots:0,kills:0};
    Object.assign(bossBase,{hp:0,down:0,s:350,x:0,yaw:Math.PI,attackAt:0,charge:0,speedNow:0,
      vulnerable:false,stage:1,sync:0,openUntil:0,started:0,parts:[moduleHP,moduleHP],gait:0,path:null,attackNumber:0,moduleUntil:0,activeModule:0});
    bossBase.model.root.visible=false;
    if(phase===4)stageBoss();
    for(const a of allies){
      Object.assign(a,{hp:savedState?.squad[a.index]??a.max,down:0,yaw:0,path:null,pathAt:0,speedNow:0,
        roll:0,gait:a.index,recoil:0,cd:.62+a.index*.27,check:0,target:null,danger:null,shield:0,shieldCD:0,
        abilityAt:0,fx:0,patchAt:0,cover:null,flank:null,evade:null,syncPoint:null,
        lastHit:-Infinity,lastPressure:-Infinity,aggressor:null,status:'巡进',coverAt:0,post:null,duck:0});
      place(a,(a.index-1)*4.75+p.x,p.s-2.0+(a.index===0?3:0));
      a.model.root.visible=a.hp>0;
      F.pose(a,.8,state.time);
    }
    audio.scene(phase===2,true);
    say(...F.stages[phase].intro);
    needsDraw=true;
  }

  function save(phase){
    const onFeet=allies.filter(a=>a.hp>0).length;
    if(onFeet<2)return;
    snapshot=F.readSave(JSON.stringify({phase,time:state.time,hp:state.hp,
      squad:allies.map(a=>a.hp),rescues:state.rescues,spent:[...state.spent],special:state.special}));
    if(snapshot){
      saved=snapshot;ui.continue.hidden=false;
      try{localStorage.setItem(F.storageKey,JSON.stringify(saved));}catch{}
    }
  }
  function enter(phase){
    for(const e of state.enemies)if(e.hp>0)return false;
    state.phase=phase;state.clock=0;state.wave=0;state.hold=0;state.holdTarget=null;state.claim=null;
    if(phase===2||phase===4){
      state.reserve=Math.max(state.reserve,174);
      state.ammo=F.magazine;state.reload=0;
      save(phase);
    }
    if(phase===4)stageBoss();
    for(const a of allies){a.path=null;a.cover=null;a.post=null;a.flank=null;}
    say(...F.stages[phase].intro,6);
    return true;
  }

  function pan(p){return Math.sin(wrap(heading(state,p)*-1+state.yaw));}
  function lock(){
    if(!ui.screen.requestPointerLock||locked||lockRequested)return;
    try{
      lockRequested=true;
      Promise.resolve(ui.screen.requestPointerLock()).catch(()=>{lockRequested=false;});
    }catch{lockRequested=false;}
  }
  function setMode(next){
    mode=next;firing=aiming=drag=false;keys.clear();
    ui.title.hidden=next!=='title';ui.hud.hidden=next!=='playing';
    ui.panel.hidden=next==='title'||next==='playing';
    if(next!=='playing'&&document.pointerLockElement===ui.screen)document.exitPointerLock();
    audio.scene(Boolean(state&&state.s>155&&state.s<224),next==='playing');
    if(next==='title'){ui.continue.hidden=!saved;text(ui.damage,'');ui.damage.style.opacity=0;}
    if(next==='playing')ui.screen.focus({preventScroll:true});
    needsDraw=true;
  }
  function startGame(fromSave=null){
    audio.start();
    snapshot=fromSave;
    if(!fromSave){saved=null;try{localStorage.removeItem(F.storageKey);}catch{}}
    reset(fromSave);setMode('playing');lock();
  }
  function pause(){
    if(mode!=='playing')return;
    setMode('pause');
    text(ui['panel-tag'],'行动暂停');text(ui['panel-title'],'白环城复电');
    text(ui['panel-copy'],'调整座舱设置。鼠标未锁定时，也可以按住左键拖动观察，或用方向键转向。');
    text(ui['panel-main'],'继续行动');ui.settings.hidden=false;ui['panel-main'].focus({preventScroll:true});
  }
  function result(won,reason){
    setMode(won?'won':'failed');
    text(ui['panel-tag'],won?'任务完成':'行动中止');
    text(ui['panel-title'],won?'白环城已恢复供热':'破冰小队失联');
    text(ui['panel-copy'],won?'用时 '+elapsed(state.time)+'　·　归队 '+allies.filter(a=>a.hp>0).length+'/3　·　救援 '+state.rescues+' 次':reason);
    text(ui['panel-main'],won?'再驾驶一次':snapshot?'从检查点重试':'重新部署');
    ui.settings.hidden=true;ui['panel-main'].focus({preventScroll:true});
  }
  ui.start.addEventListener('click',()=>startGame());
  ui.continue.addEventListener('click',()=>startGame(saved));
  ui['pause-button'].addEventListener('click',pause);
  ui['panel-menu'].addEventListener('click',()=>setMode('title'));
  ui['panel-main'].addEventListener('click',()=>{
    if(mode==='pause'){setMode('playing');audio.start();lock();}
    else startGame(mode==='failed'?snapshot:null);
  });
  document.addEventListener('pointerlockchange',()=>{
    locked=document.pointerLockElement===ui.screen;
    lockRequested=false;drag=false;
  });
  document.addEventListener('pointerlockerror',()=>{lockRequested=false;});
  addEventListener('blur',()=>{if(mode==='playing')pause();});
  ui.screen.addEventListener('mousedown',event=>{
    if(mode!=='playing')return;
    if(event.button===0){
      if(!locked)lock();
      drag=!locked;firing=true;
    }
    if(event.button===2)aiming=true;
    event.preventDefault();
  });
  addEventListener('mouseup',e=>{
    if(e.button===0){firing=false;drag=false;}
    if(e.button===2)aiming=false;
  });
  ui.screen.addEventListener('contextmenu',e=>e.preventDefault());
  document.addEventListener('mousemove',e=>{
    if(mode!=='playing'||!locked&&!drag&&!e.altKey)return;
    const sense=.0022*settings.sensitivity/100*(aiming?.57:1);
    state.yaw-=e.movementX*sense;state.pitch=clamp(state.pitch-e.movementY*sense,-1.36,1.36);
  });
  const gameplayKeys=new Set(['KeyW','KeyA','KeyS','KeyD','KeyC','KeyE','KeyR','ShiftLeft','ShiftRight',
    'Digit1','Digit2','Digit3','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space']);
  addEventListener('keydown',event=>{
    if(mode!=='playing')return;
    if(event.code==='Escape'){event.preventDefault();pause();return;}
    if(!gameplayKeys.has(event.code))return;
    event.preventDefault();
    if(!event.repeat){
      const weapon={Digit1:'rifle',Digit2:'rail',Digit3:'arc'}[event.code];
      if(weapon){selectWeapon(weapon);return;}
      if(event.code==='KeyR')reload();
      if(event.code==='Space'&&!state.jump&&state.thrust>.24){
        state.vy=5.2;state.thrust-=.24;state.jump=.01;
        audio.foot(.72);
      }
    }
    keys.add(event.code);
  });
  addEventListener('keyup',event=>keys.delete(event.code));
  function origin(unit,height){
    return {x:unit.x,s:unit.s,y:floor(unit.x,unit.s)+(unit.hover??0)+height};
  }
  function eye(unit){
    return unit===state?{x:unit.x,s:unit.s,y:unit.eye}:origin(unit,(unit.h??2.35)-(unit.duck??0)*.42);
  }
  function visible(a,b){
    if(!b)return false;
    return F.trace(eye(a),eye(b),state.phase)>.998;
  }
  function spawn(x,s,kind){
    const type=F.enemyTypes[kind],id=state.enemies.length;
    const actor={...type,id,team:'enemy',kind,h:type.air?1.05:2.70*type.scale,max:type.hp,
      x,s,yaw:Math.PI,down:0,speedNow:0,gait:id*.71,target:null,path:null,pathAt:0,
      check:0,plan:null,brainAt:0,dodgeAt:0,ambushAt:0,duck:0,lastPressure:-Infinity,lastHit:-Infinity,
      cd:.56+random()*1.15,recoil:0,model:F.mech(kind,type.color,type.scale)};
    if(!place(actor,x,s))return;
    actor.anchor={x:actor.x,s:actor.s};
    const portal=F.entranceFor(state.phase,x,s);
    if(portal){
      let activity=state.portals.get(portal.id);
      if(!activity||state.time>=activity.until){
        activity={since:state.time,until:state.time+10.8,count:0};
        state.portals.set(portal.id,activity);
      }
      const rank=activity.count++;
      const lane=(rank%3-1)*2.05;
      const landing=F.nearestOpen(portal.side*25.6,portal.s+lane,actor.radius,state.phase,5);
      if(landing){
        actor.ingress={portal,landing,start:state.time+.98+rank*.38};
        actor.x=portal.x+portal.side*(7.2+Math.floor(rank/3)*2.6);
        actor.s=portal.s+lane;
        actor.yaw=portal.side*Math.PI/2;
        actor.hover=type.air?.45:0;
      }
    }
    state.enemies.push(actor);scene.add(actor.model.root);
    F.pose(actor,.5,state.time);
  }

  function advanceEntry(a,dt){
    const {landing,start}=a.ingress;
    if(state.time<start)return;
    const distanceLeft=distance(a,landing),step=Math.min(distanceLeft,5.9*dt);
    if(distanceLeft<=.05){
      a.ingress=null;a.arrived=true;a.pathAt=0;a.cd=Math.max(a.cd,.62);
      return;
    }
    face(a,landing,dt);
    a.x=mix(a.x,landing.x,step/distanceLeft);
    a.s=mix(a.s,landing.s,step/distanceLeft);
    a.speedNow=mix(a.speedNow,5.9,1-Math.exp(-dt*7));
  }
  function emerged(unit){
    return !unit.ingress||Math.abs(unit.x)<Math.abs(unit.ingress.portal.x)-.42;
  }

  function collisionNext(unit,x,s){
    const goal={x,s},origin={x:unit.x,s:unit.s};
    if(!F.walk(origin,goal,unit.radius??.98,state.phase))return false;
    if(unit===state){
      const units=state.boss?[...allies,...state.enemies,state.boss]:[...allies,...state.enemies];
      for(const a of units){
        if(a.hp<=0)continue;
        const gap=distance(a,goal);
        if(gap<a.radius+.66&&gap<distance(a,origin))return false;
      }
    }
    return true;
  }
  function npcMove(unit,goal,dt,speed=unit.speed){
    const before={x:unit.x,s:unit.s};
    if(!goal||speed<=0||distance(unit,goal)<.51){unit.speedNow*=Math.exp(-dt*5.5);return;}
    let to=goal;
    if(!F.walk(unit,goal,unit.radius,state.phase)){
      const revised=!unit.pathGoal||distance(goal,unit.pathGoal)>3.5;
      const next=unit.path?.[0];
      if(revised||state.time>=unit.pathAt&&(!next||!F.walk(unit,next,unit.radius,state.phase))){
        const open=F.nearestOpen(goal.x,goal.s,unit.radius,state.phase);
        unit.path=open?F.pathfind(unit,open,unit.radius,state.phase):[];
        unit.pathGoal={...goal};
        unit.pathAt=state.time+1.25+random()*.68;
      }
      // A waypoint on a ramp may be the last place from which the next turn is walkable.
      while(unit.path?.[1]&&F.walk(unit,unit.path[1],unit.radius,state.phase))unit.path.shift();
      to=unit.path?.[0];
      if(to&&distance(unit,to)<.045){
        unit.path=null;unit.pathAt=0;to=null;
      }
      if(!to){unit.speedNow*=Math.exp(-dt*5.5);return;}
    }
    const angle=-heading(unit,to);
    const amount=Math.min(distance(unit,to),speed*dt);
    const nearby=[state,...allies,...state.enemies].filter(a=>a!==unit&&a.hp>0&&distance(a,unit)<3.9);
    let best=-Infinity,choice=null;
    for(const turn of [0,.52,-.52,.94,-.94,1.42,-1.42]){
      const x=unit.x+Math.sin(angle+turn)*amount,s=unit.s+Math.cos(angle+turn)*amount;
      if(!collisionNext(unit,x,s))continue;
      let penalty=0;
      for(const other of nearby){
        const gap=Math.hypot(x-other.x,s-other.s);
        if(gap<(unit.radius+(other.radius??.92))*.88&&gap<distance(unit,other))penalty+=3;
        else if(gap<2.4&&gap<distance(unit,other))penalty+=.27;
      }
      const score=-Math.hypot(x-to.x,s-to.s)-penalty;
      if(score>best){best=score;choice={x,s};}
      if(!turn&&!penalty)break;
    }
    if(choice){
      unit.x=choice.x;unit.s=choice.s;
      if(!unit.target||!visible(unit,unit.target))face(unit,to,dt,5);
    }
    unit.speedNow=mix(unit.speedNow,distance(before,unit)/dt,1-Math.exp(-dt*9));
  }
  function face(unit,target,dt,rate=6){
    unit.yaw+=wrap(heading(unit,target)-unit.yaw)*(1-Math.exp(-rate*dt));
  }
  function risk(point,extra=0){
    return state.hazards.find(h=>h.owner!==point&&F.hazardClearance(h,point)<extra);
  }
  function avoid(unit,dt){
    const blast=risk(unit,1.1);
    if(!blast){unit.evade=null;return false;}
    if(!unit.evade||risk(unit.evade,.5)){
      const source=F.hazardSource(blast,unit);
      const outward=-heading(source,unit)+(distance(source,unit)<.1?(unit.index??unit.id??0)*1.94:0);
      let best=-Infinity;unit.evade=null;
      for(const span of [3.8,7.0,10.4])for(const turn of [0,.87,-.87,1.75,-1.75]){
        const angle=outward+turn;
        const p={x:unit.x+Math.sin(angle)*span,s:unit.s+Math.cos(angle)*span};
        if(!F.walk(unit,p,unit.radius,state.phase))continue;
        const score=Math.min(3,F.hazardClearance(blast,p))-(risk(p)?7:0)-span*.15;
        if(score>best){best=score;unit.evade=p;}
      }
    }
    npcMove(unit,unit.evade,dt,unit.speed*1.33);
    return true;
  }
  function coverNear(unit,threat,maxTravel=16){
    const mates=unit.team==='ally'?allies:state.enemies;
    const candidates=F.covers.filter(p=>distance(unit,p)<maxTravel&&distance(unit,p)>1.7&&
      !risk(p,.6)&&!mates.some(a=>a!==unit&&a.hp>0&&distance(a.cover??a.plan?.point??a,p)<2.5));
    let score=-Infinity,best=null;
    for(const p of candidates){
      if(!F.walk(unit,p,unit.radius,state.phase))continue;
      const sheltered=F.trace(origin(p,unit.h-.50),eye(threat),state.phase)<.997;
      if(!sheltered)continue;
      const canPeek=F.trace(origin(p,unit.h),eye(threat),state.phase)>.998;
      const candidate=(canPeek?3:0)-distance(unit,p)*.16+distance(threat,p)*.022;
      if(candidate>score){score=candidate;best=p;}
    }
    return best;
  }

  function lateralPosition(unit,threat,hidden){
    const angle=-heading(unit,threat);
    const sign=(unit.index??unit.id)%2?1:-1;
    const beforeGap=distance(unit,threat);
    let best=null,score=-Infinity;
    for(const reach of [3.2,6.3,9.1])for(const turn of [1.35,-1.35,2.10,-2.10,.78,-.78]){
      const yaw=angle+turn*sign;
      const p={x:unit.x+Math.sin(yaw)*reach,s:unit.s+Math.cos(yaw)*reach};
      if(risk(p,.6)||!F.walk(unit,p,unit.radius,state.phase))continue;
      const target=eye(threat), high=origin(p,unit.h+(unit.hover??0)), low=origin(p,unit.h+(unit.hover??0)-.5);
      const clear=F.trace(high,target,state.phase)>.998, tucked=F.trace(low,target,state.phase)<.998;
      if(hidden&&clear&&!tucked||!hidden&&!clear)continue;
      const gap=distance(p,threat);
      const value=(tucked?3:0)+(hidden?F.clamp((gap-beforeGap)*.30,-1,2):Math.min(2,beforeGap-gap)*.38)-reach*.19;
      if(value>score){best=p;score=value;}
    }
    return best;
  }

  function rebalanceTarget(unit,targets,buddy=null){
    let own=null,fit=Infinity;
    for(const other of targets){
      if(other.hp<=0||!emerged(other)||distance(unit,other)>unit.reach+15)continue;
      const value=distance(unit,other)+(visible(unit,other)?0:16)-(unit.target===other?4:0)-
        (buddy&&(other.target===buddy||other===buddy.aggressor)?12:0);
      if(value<fit){fit=value;own=other;}
    }
    return own;
  }
  function pressure(unit,source){
    unit.lastPressure=state.time;
    unit.aggressor=source;
  }
  function trackShot(source,start,end){
    const enemies=source.team==='enemy'?[state,...allies]:state.enemies;
    for(const a of enemies){
      if(a.hp<=0||!emerged(a)||a.lastPressure>state.time-.10)continue;
      const center=a===state?eye(a):origin(a,a.h*.76);
      if(F.shotClearance(start,end,center)>2.15||F.trace(start,center,state.phase)<.994)continue;
      pressure(a,source);
    }
  }
  function recover(unit,dt){
    const before=unit.hp;
    const quiet=state.time-Math.max(unit.lastHit,unit.lastPressure);
    unit.hp=F.recoverArmor(before,unit.max??F.armor,quiet,dt);
    unit.recovering=unit.hp>before;
  }
  function shootNPC(unit,target){
    const start=eye(unit),end=eye(target);
    const t=F.trace(start,end,state.phase);
    if(t<.998)return;
    unit.cd=unit.interval*(.86+random()*.32);unit.recoil=1;
    const type=unit.team, playerGap=distance(unit,state);
    const effect=unit.kind==='sniper'?'rail':unit.kind==='tech'?'pulse':type;
    const aim=type==='ally'?.87-unit.speedNow*.045:
      clamp(.72-distance(unit,target)*.008-(target.speedNow??target.moving??0)*.031+(unit.surpriseUntil>state.time?.11:0),.20,.72);
    const landed=random()<aim;
    const miss=landed?end:{x:end.x+(random()-.5)*4,s:end.s+(random()-.5)*2.2,y:end.y+random()*1.15};
    const stop=F.trace(start,miss,state.phase);
    const impact={x:mix(start.x,miss.x,stop),y:mix(start.y,miss.y,stop),s:mix(start.s,miss.s,stop)};
    effects.trail(start,impact,effect);
    trackShot(unit,start,impact);
    if(unit.kind==='sniper')effects.burst(start.x,start.y,start.s,'rail',.58);
    if(playerGap<100&&state.time-(state.npcAudioAt??-1)>.075){
      audio.shot(type,pan(unit),Math.max(.055,1-playerGap/102)*.68);state.npcAudioAt=state.time;
    }
    if(target===state)state.threat={...unit,label:landed?'受击':'来弹',until:state.time+1.15};
    if(!landed)return;
    if(target.kind==='boss'){
      if(target.stage===2&&target.vulnerable)hitBoss(unit.damage*.60);
      else if(target.stage===1){
        const part=unit.x<target.x?0:1;
        damagePart(part,unit.damage*(unit.kind==='sniper'?.58:.32));
      }
      return;
    }
    const armor=F.forwardArmor(target,unit)&&state.time>=(target.disruptedUntil??0);
    hurt(target,unit.damage*(armor?.23:1),unit);
  }
  function squadPost(a){
    const post=F.squadPost(state.phase,a.index,Math.max(state.furthestS,state.squadAdvance));
    if(!a.post||a.post.s!==post.s||a.post.x!==post.x){
      a.post=post;
      a.postGoal=F.nearestOpen(post.x,post.s,a.radius,state.phase,7)??post;
    }
    return a.postGoal;
  }

  function allyThink(a,dt){
    if(a.hp<=0)return;
    a.cd-=dt;a.check-=dt;a.shield=Math.max(0,a.shield-dt);a.shieldCD=Math.max(0,a.shieldCD-dt);
    a.wantsDuck=false;
    if(avoid(a,dt)){a.status='避险';return;}
    if(state.holdTarget===a.id&&state.hold>0&&keys.has('KeyE')&&distance(a,state)<4.45){
      a.status='维修中';
      npcMove(a,null,dt);
      return;
    }
    if(a.syncPoint){
      a.status='同步';
      if(distance(a,a.syncPoint)>2.75)npcMove(a,a.syncPoint,dt,a.speed*1.16);
      else{npcMove(a,null,dt);if(state.boss)face(a,state.boss,dt);}
      return;
    }
    const post=squadPost(a);
    const others=allies.filter(unit=>unit!==a&&unit.hp>0);
    const hurtBuddy=others.filter(unit=>distance(a,unit)<19&&
      (unit.hp<unit.max*.50||state.time-unit.lastHit<2.4))
      .sort((left,right)=>left.hp/left.max-right.hp/right.max)[0];
    const downed=allies.find(unit=>unit.down>0&&unit.hp<=0&&distance(a,unit)<16);
    const protectedUnit=downed??hurtBuddy;
    const boss=state.boss?.hp>0?state.boss:null;
    if(a.check<=0||a.target?.hp<=0){
      a.check=.46+random()*.21;
      const candidates=state.enemies.filter(e=>e.hp>0&&Math.abs(e.s-post.s)<44);
      if(boss)candidates.push(boss);
      const target=rebalanceTarget(a,candidates,protectedUnit);
      if(a.target!==target){a.target=target;a.cover=null;a.flank=null;}
    }
    const enemy=a.target,engaged=enemy&&enemy.hp>0;
    const seen=engaged&&distance(a,enemy)<a.reach&&visible(a,enemy);
    const pressed=state.time-a.lastPressure<1.5;
    if(a.kind==='tech'&&seen&&a.abilityAt<=state.time&&['shield','mortar','drone','ram'].includes(enemy.kind)){
      a.abilityAt=state.time+13.2;a.fx=state.time+1.1;
      disrupt(enemy,3.1);
      effects.trail(eye(a),eye(enemy),'pulse');
      effects.burst(enemy.x,eye(enemy).y,enemy.s,'pulse',2.2);
      if(state.time>(state.techRadioAt??0)){say('回声','干扰命中，趁对方失去锁定。',2.8);state.techRadioAt=state.time+22;}
    }
    if(a.kind==='assault'&&engaged&&a.shieldCD===0&&
      (protectedUnit&&distance(a,protectedUnit)<9||a.hp<a.max*.50&&pressed)){
      a.shield=4.5;a.shieldCD=18;
      say('楔石',downed?'盾已展开，我挡住这边，铲锋可以过去重启。':'盾已展开，受损机体趁现在退到掩体后。',3.4);
    }
    if(seen&&a.cd<=0){
      face(a,enemy,dt,10);shootNPC(a,enemy);
    }
    if(engaged&&(pressed&&a.hp<a.max*.73||a.hp<a.max*.47)){
      if(!a.cover&&a.coverAt<=state.time){
        a.cover=coverNear(a,enemy,16);
        a.coverAt=state.time+1.2;
      }
      if(a.cover&&!risk(a.cover,.5)){
        a.status='找掩护';
        if(distance(a,a.cover)>.86)npcMove(a,a.cover,dt,a.speed*1.08);
        else{
          npcMove(a,null,dt);
          face(a,enemy,dt);
          a.wantsDuck=a.cd>.32;
          if(!seen&&state.time-a.lastPressure>2.6)a.cover=null;
        }
        return;
      }
    }
    if(a.kind==='assault'&&protectedUnit&&engaged&&distance(a,protectedUnit)>7.6){
      const angle=-heading(protectedUnit,enemy);
      const ideal={x:protectedUnit.x+Math.sin(angle)*4.1,s:protectedUnit.s+Math.cos(angle)*4.1};
      const lane=F.nearestOpen(ideal.x,ideal.s,a.radius,state.phase,4);
      if(lane){
        a.status='接应';
        npcMove(a,lane,dt,a.speed*1.12);
        return;
      }
    }
    const lead=Math.floor(state.time/4.2)%allies.length;
    const canAdvance=!engaged||!seen||a.index===lead||distance(a,post)>16&&
      others.every(unit=>distance(unit,post)>24);
    if(engaged&&canAdvance&&(!seen||distance(a,post)>9)){
      if(a.flankAt<=state.time||!a.flankAt){
        const lane=lateralPosition(a,enemy,false);
        a.flank=lane&&distance(lane,post)<24?lane:null;
        a.flankAt=state.time+2.2;
      }
      if(a.flank&&distance(a,a.flank)>.65){
        a.status='换位';
        npcMove(a,a.flank,dt);
        return;
      }
    }
    if(distance(a,post)>2.4&&canAdvance){
      a.status=engaged?'换位':'巡进';
      npcMove(a,post,dt,a.speed*(distance(a,post)>20?1.13:1));
    }else{
      a.status=a.shield>0?'护盾':seen?'压制':'掩护';
      npcMove(a,null,dt);
      if(engaged)face(a,enemy,dt);
      else if(protectedUnit)face(a,protectedUnit,dt,3.6);
    }
  }

  function reconPlan(a,target,sight){
    const threatened=state.time-a.lastPressure<1.15&&a.aggressor&&a.dodgeAt<=state.time;
    if(threatened&&a.kind!=='shield'){
      const point=coverNear(a,a.aggressor,11)??lateralPosition(a,a.aggressor,true)??lateralPosition(a,a.aggressor,false);
      a.dodgeAt=state.time+4.4+random()*2;
      if(point)return {kind:'dodge',point,until:state.time+2.35};
    }
    if(!sight&&target&&a.ambushAt<=state.time){
      a.ambushAt=state.time+11+random()*5;
      if((a.kind==='guard'||a.kind==='ram'||a.kind==='light'&&a.id%2===0)&&distance(a,target)<37){
        const point=coverNear(a,target,13);
        if(point)return {kind:'ambush',point,until:state.time+6.4,ready:0};
      }
    }
    return null;
  }

  function enemyManeuver(a,target,dt){
    const plan=a.plan;
    if(!plan)return false;
    if(state.time>plan.until||risk(plan.point)){a.plan=null;return false;}
    if(distance(a,plan.point)>.80){
      npcMove(a,plan.point,dt,a.speed*(plan.kind==='dodge'?1.27:1));
      if(target&&plan.kind==='dodge')face(a,target,dt);
      return true;
    }
    a.wantsDuck=true;
    if(plan.kind==='ambush'){
      if(!plan.ready)plan.ready=state.time+.72;
      if(target&&state.time>=plan.ready&&distance(a,target)<(a.kind==='ram'?21:28)){
        const lane=lateralPosition(a,target,false);
        if(lane){
          a.plan={kind:'spring',point:lane,until:state.time+2.8};
          a.surpriseUntil=state.time+4.5;a.cd=Math.max(.48,a.cd*.35);
          return true;
        }
        if(visible(a,target)){a.plan=null;a.surpriseUntil=state.time+3.5;}
      }
    }else if(plan.kind==='spring'){
      a.plan=null;a.wantsDuck=false;
    }else if(!plan.ready){
      plan.until=state.time+.54;
      plan.ready=1;
    }
    npcMove(a,null,dt);
    if(target)face(a,target,dt);
    return Boolean(a.plan);
  }

  function enemyThink(a,dt){
    if(a.hp<=0)return;
    a.wantsDuck=false;
    if(a.ingress){advanceEntry(a,dt);return;}
    if(a.kind==='drone'){
      const targetHeight=(a.s>151&&a.s<222?2.45:4.1)+Math.sin(state.time*1.65+a.id)*.46;
      a.hover=mix(a.hover??.45,targetHeight,1-Math.exp(-dt*1.6));
    }
    a.check-=dt;a.cd-=dt;
    if(state.time<(a.disruptedUntil??0)){a.chargeGoal=null;npcMove(a,null,dt);return;}
    if(a.chargeGoal){
      const start=origin(a,1.2);
      npcMove(a,a.chargeGoal,dt,15.2);
      const field={...start,end:origin(a,1.2),radius:1.95};
      for(const target of [state,...allies]){
        if(target.hp<=0||a.chargeHit.has(target)||F.hazardClearance(field,target)>0)continue;
        if(F.trace(eye(a),eye(target),state.phase)<.995)continue;
        a.chargeHit.add(target);hurt(target,a.damage,a);
        if(mode!=='playing')return;
      }
      if(distance(a,a.chargeGoal)<1.25||state.time>=a.chargeUntil)a.chargeGoal=null;
      return;
    }
    if(a.speed&&avoid(a,dt))return;
    if(a.check<=0||a.target?.hp<=0){
      a.check=.47+random()*.26;
      a.target=rebalanceTarget(a,[state,...allies]);
    }
    const target=a.target;
    if(!target){npcMove(a,a.anchor,dt,a.speed*.9);return;}
    const dist=distance(a,target),sight=visible(a,target);
    if(a.windup>state.time){npcMove(a,null,dt);return;}
    if(a.brainAt<=state.time&&(!a.plan||a.plan.kind==='ambush'&&state.time-a.lastPressure<1.15)){
      a.brainAt=state.time+.28+random()*.26;
      const plan=reconPlan(a,target,sight);
      if(plan)a.plan=plan;
    }
    if(enemyManeuver(a,target,dt))return;
    if(sight&&target===state&&a.surpriseUntil>state.time&&a.warnedUntil!==a.surpriseUntil){
      a.warnedUntil=a.surpriseUntil;
      a.cd=Math.max(.48,a.cd);
      state.threat={x:a.x,s:a.s,label:'敌机伏击',until:state.time+1.7};
      audio.warn(pan(a));
    }
    if(a.kind==='mortar'&&dist<a.reach&&a.cd<=0){
      a.cd=a.interval;a.recoil=1;a.windup=state.time+1.3;
      markImpact(target.x,target.s,4.9,2.95,'曲射炮落点',{damage:a.damage,owner:a,committed:true});
      effects.trail(eye(a),origin(target,8),'boss');
      return;
    }
    if(sight&&dist<a.reach){
      face(a,target,dt);
      if(a.cd<=0){
        if(a.kind==='drone'){
          a.cd=a.interval;a.windup=state.time+1.22;
          markLane(eye(a),eye(target),1.32,1.22,'猎隼锁线',a.damage,a);
        }else if(a.kind==='ram'&&dist<21){
          a.cd=a.interval;a.windup=state.time+1.30;
          markLane(origin(a,1.25),origin(target,1.25),2.14,1.30,'撞锤冲锋',a.damage,a,'rush');
        }else if(a.kind!=='mortar'){
          shootNPC(a,target);
          if(a.kind==='guard'&&a.burstLeft!==1){a.burstLeft=1;a.cd=.23;}
          else a.burstLeft=0;
        }
      }
    }
    if(!sight||dist>(a.kind==='ram'?16:a.reach*.80)){
      if(a.flankAt<=state.time||!a.flankAt){
        a.flank=lateralPosition(a,target,false);
        a.flankAt=state.time+2.25;
      }
      const phase=(a.id%3-1)*4.5;
      const p={x:target.x+phase,s:target.s+(a.anchor.s>target.s?(a.kind==='ram'?4.2:8.2):-6.6)};
      if(a.flank&&distance(a,a.flank)>.78&&distance(a.flank,a.anchor)<34)npcMove(a,a.flank,dt);
      else if(distance(a,a.anchor)<34)npcMove(a,F.nearestOpen(p.x,p.s,a.radius,state.phase)??target,dt);
      else npcMove(a,a.anchor,dt);
    }else if(a.kind==='drone'&&a.cd>.65){
      if(!a.flankAt||a.flankAt<=state.time){
        a.flank=lateralPosition(a,target,false);
        a.flankAt=state.time+3.1;
      }
      npcMove(a,a.flank,dt,a.speed*.82);
    }else{npcMove(a,null,dt);}
  }

  function disrupt(unit,seconds){
    unit.disruptedUntil=state.time+seconds;
    unit.cd=Math.max(unit.cd,seconds*.8);
    unit.windup=0;
  }

  function markLane(from,to,radius,delay,label,damage,owner,shape='beam'){
    const fraction=F.trace(from,to,state.phase);
    const end={x:mix(from.x,to.x,fraction),s:mix(from.s,to.s,fraction),y:mix(from.y,to.y,fraction)};
    return markImpact(from.x,from.s,radius,delay,label,{y:from.y,end,shape,damage,owner});
  }

  function hurt(unit,amount,from){
    if(unit.hp<=0)return;
    const protectedBy=unit.team!=='enemy'&&allies[2].shield>0&&distance(unit,allies[2])<8;
    if(unit===state){
      unit.threat={x:from.x,s:from.s,label:'受击',until:unit.time+1.4};
      unit.hurt=Math.max(unit.hurt,.60);
    }
    unit.lastHit=state.time;
    pressure(unit,from);
    unit.hp=Math.max(0,unit.hp-amount*(protectedBy?.66:1));
    if(unit.hp>0)return;
    if(unit===state){result(false,'驾驶机甲已瘫痪。留意沿途医疗包，维修队友前先找好掩护。');return;}
    effects.burst(unit.x,eye(unit).y,unit.s,unit.team==='ally'?'ally':'enemy',2.8);
    if(unit.team==='ally'){
      unit.down=F.rescueWindow;unit.speedNow=0;unit.shield=0;unit.syncPoint=null;state.downCount++;
      say(unit.name,'机体瘫痪，需要重启！',4.2);
    }else{
      unit.deadAt=state.time;state.kills++;
    }
  }
  function revive(unit,speaker){
    if(unit.hp>0||unit.down<=0)return;
    unit.hp=unit.max*.39;unit.down=0;unit.cover=null;state.rescues++;
    effects.burst(unit.x,floor(unit.x,unit.s)+1.1,unit.s,'repair',2);
    say(speaker,'重启成功，'+unit.name+'归队。',3.6);audio.heal();
  }
  function reload(){
    if(state.weapon!=='rifle'||state.reload||state.ammo>=F.magazine||!state.reserve)return;
    state.reload=1.28;audio.click();
  }
  function selectWeapon(kind){
    if(kind!=='rifle'&&!state.special[kind])return;
    state.weapon=kind;state.reload=0;
    state.fireAt=Math.max(state.fireAt,state.time+.25);audio.click();
  }

  function playerStep(dt){
    const p=state;
    p.yaw+=(Number(keys.has('ArrowLeft'))-Number(keys.has('ArrowRight')))*dt*(aiming?.88:1.62);
    p.pitch=clamp(p.pitch+(Number(keys.has('ArrowUp'))-Number(keys.has('ArrowDown')))*dt,-1.36,1.36);
    const fb=Number(keys.has('KeyW'))-Number(keys.has('KeyS')),lr=Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
    const crouch=keys.has('KeyC');
    if(p.thrust<.085)p.winded=true;
    if(p.thrust>.34)p.winded=false;
    const thrust=(keys.has('ShiftLeft')||keys.has('ShiftRight'))&&!p.winded&&Boolean(fb||lr)&&!aiming;
    const pace=thrust?10.55:crouch?3.55:aiming?4.55:6.6;
    p.thrust=clamp(p.thrust+(thrust?-.196:.116)*dt,0,1);
    const move=pace*dt/Math.max(1,Math.hypot(fb,lr));
    const dx=(Math.cos(p.yaw)*lr-Math.sin(p.yaw)*fb)*move,ds=(Math.cos(p.yaw)*fb+Math.sin(p.yaw)*lr)*move;
    const before={x:p.x,s:p.s};
    if(move&&(dx||ds)){
      if(collisionNext(p,p.x+dx,p.s+ds)){p.x+=dx;p.s+=ds;}
      else{
        if(collisionNext(p,p.x+dx,p.s))p.x+=dx;
        if(collisionNext(p,p.x,p.s+ds))p.s+=ds;
      }
    }
    p.furthestS=Math.max(p.furthestS,p.s);
    const stride=distance(before,p);
    p.moving=mix(p.moving,stride/dt,1-Math.exp(-dt*9));
    p.foot+=stride;p.step+=stride*2.62;
    if(p.foot>2.6){audio.foot(thrust?1.45:crouch?.52:1.0);p.foot=0;}
    const level=floor(p.x,p.s);
    if(p.jump>0||p.vy>0){
      const before=p.jump;
      p.vy-=12.2*dt;p.jump=Math.max(0,p.jump+p.vy*dt);
      if(p.jump===0&&before>.02)audio.foot(1.04);
    }
    p.eye=Math.max(level+1.55,mix(p.eye,level+(crouch?2.2:3.05)+p.jump,1-Math.exp(-dt*11)));
    p.aim=mix(p.aim,Number(aiming),1-Math.exp(-dt*14));
    p.recoil*=Math.exp(-dt*12);p.hurt*=Math.exp(-dt*3.5);
    p.flash=Math.max(0,p.flash-dt);
    if(p.reload){
      p.reload=Math.max(0,p.reload-dt);
      if(!p.reload){
        const count=Math.min(F.magazine-p.ammo,p.reserve);
        p.ammo+=count;p.reserve-=count;audio.click();
      }
    }
    if(firing)shoot();
  }

  function raySphere(start,vector,center,radius){
    const dx=center.x-start.x,dy=center.y-start.y,ds=center.s-start.s;
    const depth=dx*vector.x+dy*vector.y+ds*vector.s;
    if(depth<0)return Infinity;
    const square=dx*dx+dy*dy+ds*ds-depth*depth;
    return square<radius*radius?depth-Math.sqrt(radius*radius-square):Infinity;
  }
  function bossModule(b,index){
    const side=index?1:-1,cos=Math.cos(b.yaw),sin=Math.sin(b.yaw);
    return {x:b.x+side*2.36*cos+sin*.58,s:b.s+side*2.36*sin-cos*.58,y:floor(b.x,b.s)+5.74};
  }
  function bossVent(b){
    const side=b.ventSide,cos=Math.cos(b.yaw),sin=Math.sin(b.yaw);
    const back=.84;
    return {x:b.x+side*1.91*cos+sin*back,s:b.s+side*1.91*sin-cos*back,y:floor(b.x,b.s)+5.10};
  }
  function shoot(){
    const p=state;
    if(mode!=='playing'||p.time<p.fireAt||p.reload||p.restored||p.kitAnimation>0)return;
    const kind=p.weapon,weapon=F.weapons[kind];
    if(kind==='rifle'){
      if(!p.ammo){reload();return;}
      p.ammo--;
    }else{
      if(!p.special[kind]){selectWeapon('rifle');return;}
      p.special[kind]--;
    }
    p.fireAt=p.time+weapon.interval;p.shots++;p.recoil=kind==='rail'?1.56:.95;
    const start=eye(p);
    const dir={x:-Math.sin(p.yaw)*Math.cos(p.pitch),y:Math.sin(p.pitch),s:Math.cos(p.yaw)*Math.cos(p.pitch)};
    const reach=kind==='arc'?63:kind==='rail'?152:130;
    const end={x:start.x+dir.x*reach,y:start.y+dir.y*reach,s:start.s+dir.s*reach};
    let best=F.trace(start,end,p.phase)*reach, target=null, part=-1;
    for(const unit of state.enemies){
      if(unit.hp<=0||!emerged(unit))continue;
      const r=unit.radius*(aiming||kind==='arc'?1.11:1)*(1-(unit.duck??0)*.075);
      const a=origin(unit,unit.h*.69-(unit.duck??0)*.30),b=origin(unit,unit.h*.34);
      const dist=Math.min(raySphere(start,dir,a,r),raySphere(start,dir,b,r*.84));
      if(dist<best){best=dist;target=unit;}
    }
    const boss=p.boss;
    if(boss?.hp>0){
      if(boss.stage===1&&p.time<boss.moduleUntil){
        const i=boss.activeModule;
        const dist=raySphere(start,dir,bossModule(boss,i),1.13);
        if(boss.parts[i]>0&&dist<best){best=dist;target=boss;part=i;}
      }
      const center=origin(boss,boss.stage===3?4.98:boss.h*.75);
      if(boss.vulnerable){
        const weak=boss.stage===2?bossVent(boss):center;
        const hit=raySphere(start,dir,weak,boss.stage===2?1.12:1.32);
        if(hit<best){best=hit;target=boss;part=-2;}
      }
      const hull=raySphere(start,dir,center,2.36);
      if(hull<best&&target!==boss){best=hull;target=boss;part=-1;}
    }
    const impact={x:start.x+dir.x*best,y:start.y+dir.y*best,s:start.s+dir.s*best};
    trackShot(p,start,impact);
    view.localToWorld(probe.set(.02,.024,-.88));
    const muzzle={x:probe.x,y:probe.y,s:-probe.z};
    if(F.trace(start,muzzle,p.phase)<.999)Object.assign(muzzle,start);
    p.flash=reduced?0:.065;city.flash.position.set(muzzle.x,muzzle.y,-muzzle.s);
    const effect=kind==='rifle'?'player':kind;
    effects.trail(muzzle,impact,effect);
    if(best<reach-2)effects.burst(impact.x,impact.y,impact.s,effect,target?1.3:.65);
    audio.shot(kind==='rail'?'boss':'player',0,kind==='rail'?.68:1);
    const damage=weapon.damage+(aiming?kind==='rifle'?8:10:0);
    if(target){
      if(target===boss){
        if(part>=0){damagePart(part,damage);p.hit=.12;}
        else if(part===-2){hitBoss(damage);p.hit=.12;}
        else if(!p.armoredAt||p.time-p.armoredAt>2.5){say('座舱','装甲挡住了命中，留意标记的模块或散热窗口。',2.7);p.armoredAt=p.time;}
      }else{
        const armored=F.forwardArmor(target,p)&&state.time>=(target.disruptedUntil??0);
        hurt(target,damage*(armored&&kind==='rifle'?.20:1),p);
        if(kind==='arc'){
          disrupt(target,3.5);
          const chain=state.enemies.filter(e=>e!==target&&e.hp>0&&!e.ingress&&distance(e,target)<10&&visible(target,e))
            .sort((a,b)=>distance(a,target)-distance(b,target)).slice(0,2);
          for(const unit of chain){
            effects.trail(eye(target),eye(unit),'arc');disrupt(unit,2.8);hurt(unit,25,p);
          }
        }
        p.hit=target.hp<=0?.27:.12;
      }
    }
  }

  function stageBoss(){
    Object.assign(bossBase,{x:0,s:373.5,yaw:Math.PI,hp:bossBase.max,speedNow:0,charge:0,vulnerable:false,stage:0});
    bossBase.model.root.visible=true;
    F.pose(bossBase,.4,state.time);
  }
  function startBoss(){
    const b=bossBase;
    Object.assign(b,{hp:b.max,started:state.time,attackAt:state.time+7.4,charge:0,openUntil:0,stage:1,
      yaw:Math.PI,parts:[moduleHP,moduleHP],x:0,s:373.5,speedNow:0,gait:0,sync:0,vulnerable:false,cycleAt:0,moduleUntil:0,activeModule:0});
    b.model.root.visible=true;state.boss=b;
    say('楔石','两侧肩部是热交换模块，打掉它们！',5.6);
  }
  function damagePart(index,amount){
    const b=state.boss;
    if(!b||b.stage!==1||b.activeModule!==index||b.parts[index]<=0||state.time>=b.moduleUntil)return;
    b.parts[index]=Math.max(0,b.parts[index]-amount);
    if(!b.parts[index]){
      const p=bossModule(b,index);effects.burst(p.x,p.y,p.s,'boss',3);
      audio.shot('boss',pan(b),.48);
    }
    if(b.parts.every(part=>part<=0)){
      b.stage=2;b.cycleAt=state.time;b.attackAt=state.time+2.9;b.vents=2;b.ventDamage=0;b.lockedCycle=-1;
      say('钟摆','肩部模块掉了。等它排热，逐个打掉两组散热器。',5);
    }
  }
  function hitBoss(amount){
    const b=state.boss;
    if(!b||!b.vulnerable)return;
    if(b.stage===2){
      const ventLimit=b.max*.32;
      const dealt=Math.min(amount,ventLimit-b.ventDamage);
      b.ventDamage+=dealt;b.hp-=dealt;
      if(b.ventDamage>=ventLimit){
        b.vents--;b.ventDamage=0;b.vulnerable=false;b.lockedCycle=b.cycle;
        const vent=bossVent(b);
        effects.burst(vent.x,vent.y,vent.s,'boss',4.4);
        if(!b.vents){
          b.stage=3;b.hp=b.max*.36;b.vulnerable=false;b.openUntil=0;
          b.attackAt=state.time+3.35;b.shieldBroken=false;
          say('回声','双终端已就绪。我们接入，你来牵制封炉！',6);
        }else say('钟摆','一组散热器熔断了。等下一次排热。',4.0);
      }
      return;
    }
    b.hp=Math.max(0,b.hp-amount);
    if(!b.shieldBroken&&b.hp<=b.max*.17){
      b.hp=b.max*.17;b.shieldBroken=true;b.openUntil=0;
      say('回声','主屏障烧断，重新同步就能打开核心！',4.4);
    }else if(b.hp<=0){
      b.vulnerable=false;b.speedNow=0;b.charge=0;
      for(const a of allies)a.syncPoint=null;
      effects.burst(b.x,floor(b.x,b.s)+5,b.s,'boss',6);
      effects.burst(b.x,floor(b.x,b.s)+3.8,b.s,'boss',5);
      city.flash.position.set(b.x,floor(b.x,b.s)+4.5,-b.s);state.flash=reduced?0:.22;
      audio.shot('boss',pan(b),1);
      for(let i=state.hazards.length-1;i>=0;i--)if(state.hazards[i].owner===b)clearHazard(i,state.hazards[i]);
      enter(5);
    }
  }

  function syncBoss(b,dt){
    if(b.openUntil>state.time){
      b.vulnerable=true;
      for(const a of allies)a.syncPoint=null;
      return;
    }
    if(b.vulnerable){b.vulnerable=false;b.sync=0;}
    const candidates=allies.filter(a=>a.hp>0);
    const terminals=[F.points.syncLeft,F.points.syncRight];
    let pair=[],best=Infinity;
    for(const left of candidates)for(const right of candidates){
      if(left===right)continue;
      const cost=distance(left,terminals[0])+distance(right,terminals[1])+
        (left.syncPoint&&left.syncPoint!==terminals[0]?4:0)+(right.syncPoint&&right.syncPoint!==terminals[1]?4:0);
      if(cost<best){best=cost;pair=[left,right];}
    }
    for(const a of allies)a.syncPoint=null;
    pair.forEach((a,i)=>a.syncPoint=terminals[i]);
    const online=pair.length===2&&pair.every((a,i)=>distance(a,terminals[i])<3.15&&
      !risk(a,.1)&&state.time-(a.lastHit??-5)>.54);
    b.sync=clamp(b.sync+dt*(online?1:-.60),0,syncTime);
    if(b.sync>=syncTime){
      b.openUntil=state.time+7.5;b.vulnerable=true;
      say('钟摆','两端同步！现在打胸口核心！',4.4);audio.heal();
    }
  }

  function bossStep(dt){
    const b=state.boss;
    if(!b||b.hp<=0)return;
    if(b.s>352){
      b.speedNow=5.35;b.s=Math.max(352,b.s-b.speedNow*dt);
      if(state.time>(b.footAt??0)){b.footAt=state.time+.49;audio.foot(1.34);}
      F.pose(b,dt,state.time);return;
    }
    b.charge=Math.max(0,b.charge-dt);
    face(b,state,dt,b.stage===1?1.65:2.05);
    if(b.stage===2){
      const elapsed=state.time-b.cycleAt;
      const since=elapsed%15.9;
      b.cycle=Math.floor(elapsed/15.9);
      b.ventSide=b.cycle%2?1:-1;
      b.vulnerable=b.cycle>b.lockedCycle&&since>6.6&&since<11.4;
    }else if(b.stage===3)syncBoss(b,dt);
    if(state.time>=b.attackAt){
      const delay=bossAttack(b);
      b.attackAt=state.time+(b.stage===1?10.1:b.stage===2?15.9:10.4);
      b.charge=delay;
      if(b.stage===1){
        const candidate=(b.attackNumber)%2;
        b.activeModule=b.parts[candidate]>0?candidate:1-candidate;
        b.moduleUntil=state.time+delay+3.5;
      }
      b.attackNumber++;
    }
    const active=b.stage===1&&b.charge===0&&distance(b,state)>22;
    const moving=active?1.08:0;
    b.speedNow=mix(b.speedNow,moving,1-Math.exp(-dt*3));
    if(active){
      const offset=clamp(state.x,-7,7),x=b.x+Math.sign(offset-b.x)*Math.min(moving*dt,Math.abs(offset-b.x));
      if(collisionNext(b,x,b.s))b.x=x;
    }
    F.pose(b,dt,state.time);
  }

  function bossAttack(b){
    const x=clamp(state.x,-29,29),s=clamp(state.s,305,378);
    const moves=b.stage===1?['salvo','beam']:b.stage===2?['wave','beam']:['beam','salvo','wave'];
    const move=moves[b.attackNumber%moves.length];
    const delay=move==='salvo'?2.35:move==='beam'?1.9:2.4;
    const muzzle=origin(b,5.0);
    if(move==='beam'){
      const start=origin(b,2.5),end={x,s,y:floor(x,s)+2.65};
      markLane(start,end,2.9,delay,'封炉 · 扫描炮线',53,b);
      effects.trail(muzzle,end,'enemyBeam');
    }else if(move==='wave'){
      markImpact(b.x,b.s,32.5,delay,'封炉 · 环形震波',{shape:'wave',inner:3.9,damage:41,owner:b});
      effects.burst(b.x,muzzle.y,b.s,'boss',2.3);
    }else{
      const from=allies.find(a=>a.syncPoint&&a.hp>0&&distance(a,state)>10);
      markImpact(x,s,6.55,delay,'封炉 · 连发肩炮',{damage:57,owner:b,committed:true});
      if(b.stage>1){
        const second=from??{x:clamp(x+Math.sin(b.yaw+Math.PI/2)*6,-28,28),s:clamp(s+4,307,373)};
        markImpact(second.x,second.s,4.5,delay+.84,from?'封炉 · 终端来袭':'封炉 · 第二落点',
          {damage:42,owner:b,committed:true});
      }
      effects.trail(muzzle,{x,y:floor(x,s)+.14,s},'boss');
    }
    audio.shot('boss',pan(b),.45);
    return delay;
  }

  function clearHazard(i,h){
    state.hazards.splice(i,1);scene.remove(h.mesh);markersByRing.delete(h.mesh);h.mesh.material.dispose();
  }

  function applyHazard(h,unit,gap,height){
    if(unit===h.owner||unit.hp<=0||!emerged(unit))return;
    if(h.shape==='wave'){
      if(h.struck.has(unit)||(unit.hover??0)>1.2||unit.jump>.69||
        floor(unit.x,unit.s)-floor(h.x,h.s)>1.25)return;
      h.struck.add(unit);
    }else if(h.shape==='beam'&&Math.abs(eye(unit).y-height)>1.65)return;
    const from=F.hazardSource(h,unit);
    const shield=F.trace({x:from.x,y:height,s:from.s},eye(unit),state.phase)<.998;
    const factor=h.end||h.shape==='wave'?1:.35+.65*(1-smooth(0,h.radius*1.16,gap));
    const damage=h.damage*factor*(shield?.23:1);
    if(damage>=2)hurt(unit,damage,from);
  }

  function updateHazards(dt){
    for(let i=state.hazards.length-1;i>=0;i--){
      const h=state.hazards[i];h.remaining-=dt;
      if(!h.committed&&h.owner&&(h.owner.hp<=0||state.time<(h.owner.disruptedUntil??0))){
        clearHazard(i,h);continue;
      }
      if(h.remaining>0){
        h.mesh.material.opacity=.32+.50*(1-h.remaining/h.delay);
        continue;
      }
      if(h.shape==='wave'){
        if(!h.struck){h.struck=new Set();h.waveAt=h.inner;audio.shot('boss',pan(h),.81);}
        const before=h.waveAt;
        h.waveAt=Math.min(h.radius,before+dt*17);
        h.mesh.scale.setScalar(h.waveAt);
        h.mesh.material.opacity=.78*(1-h.waveAt/h.radius*.63);
        for(const unit of [state,...allies,...state.enemies]){
          const gap=distance(h,unit);
          if(gap>=before-1.1&&gap<=h.waveAt+.83)applyHazard(h,unit,gap,h.y);
          if(mode!=='playing')return;
        }
        if(h.waveAt>=h.radius)clearHazard(i,h);
        continue;
      }
      clearHazard(i,h);
      if(h.end){
        effects.trail(h,h.end,h.shape==='beam'?'enemyBeam':'boss');
        if(h.shape==='rush'&&h.owner.hp>0){
          const owner=h.owner,open=F.nearestOpen(h.end.x,h.end.s,owner.radius,state.phase,4);
          if(open){owner.chargeGoal=open;owner.chargeUntil=state.time+1.55;owner.chargeHit=new Set();}
        }
      }
      const y=floor(h.x,h.s);
      effects.burst(h.x,y+.3,h.s,'boss',5.2);
      effects.burst(h.x,y+1.7,h.s,'boss',2.7);
      if(!reduced&&distance(h,state)<36){
        state.flash=Math.max(state.flash,.18);
        city.flash.position.set(h.x,y+2.5,-h.s);
      }
      if(distance(h,state)<80)audio.shot('boss',pan(h),Math.max(.16,1-distance(h,state)/90));
      if(h.shape==='rush')continue;
      for(const unit of [state,...allies,...state.enemies]){
        if(F.hazardClearance(h,unit)>0)continue;
        const position=F.hazardSource(h,unit);
        const height=h.end?position.y:y+1.4;
        applyHazard(h,unit,distance(position,unit),height);
        if(mode!=='playing')return;
      }
    }
  }

  function guardsReady(){
    return state.wave>=(F.waves[state.phase]?.length??0)&&state.enemies.every(u=>u.hp<=0);
  }
  function recruitPending(){
    return allies.some(a=>a.hp<=0&&a.down>0);
  }

  function interactible(){
    const stage=F.stages[state.phase],p=F.points[stage.point];
    const touch=item=>Math.abs(floor(item.x,item.s)-floor(state.x,state.s))<1.5&&distance(state,item)<4.45;
    const down=allies.filter(a=>a.hp<=0&&a.down>0&&touch(a)&&visible(state,a))
      .sort((a,b)=>distance(state,a)-distance(state,b))[0];
    if(down)return {id:down.id,seconds:3.2,label:'长按 E · 重启'+down.name,unit:down};
    const pack=F.supplies.find(stock=>!state.spent.has(stock.id)&&touch(stock)&&
      (stock.kind!=='med'||state.hp<F.armor-1)&&F.trace(eye(state),origin(stock,.72),state.phase)>.994);
    if(pack) return {id:pack.id,seconds:.32,label:'E · '+(pack.kind==='med'?'使用医疗包':'拾取'+F.weapons[pack.kind].name),pack};
    if(captureTime[state.phase]&&!state.claim&&distance(state,p)<4.4){
      if(state.wave>=2&&state.enemies.every(u=>u.hp<=0)){
        return {id:stage.point,seconds:3,label:'长按 E · '+(state.phase===1?'接入调度台':'接通配电台')};
      }
      return {id:'blocked',seconds:0,label:'清除据点守军后继续'};
    }
    const nearby=allies.filter(a=>a.hp>0&&a.hp<a.max-4&&state.time>=a.patchAt&&touch(a)&&visible(state,a))
      .sort((a,b)=>distance(state,a)-distance(state,b))[0];
    if(nearby)return {id:nearby.id,seconds:1.95,label:'长按 E · 维修'+nearby.name,unit:nearby};
    if(state.phase===2&&!state.pumpAt&&distance(state,F.points.pumpControl)<4.3){
      return {id:'pumpControl',seconds:2.4,label:'长按 E · 启动排水泵'};
    }
    if(state.phase===5&&!state.restored&&distance(state,p)<5.4)return {id:'breaker',seconds:.28,label:'按 E · 恢复供热'};
    return null;
  }
  function missionStep(dt){
    const p=state;
    const waves=F.waves[p.phase];
    if(waves){
      const current=waves[p.wave];
      const reinforced=Boolean(captureTime[p.phase]&&p.wave>=2);
      if(current&&p.clock>=current[0]&&(!reinforced||p.claim&&p.time-p.claim.started>=5+(p.wave-2)*9)){
        if(reinforced) say('钟摆','反扑来了，守住我们的接入口。',3.3);
        for(const [x,s,kind] of current[1])spawn(x,s,kind);
        p.wave++;
      }
    }
    if(p.claim){
      const point=F.points[F.stages[p.phase].point];
      const connected=[p,...allies].some(unit=>unit.hp>0&&distance(unit,point)<16);
      const contested=p.enemies.some(unit=>unit.hp>0&&distance(unit,point)<8.0);
      if(connected&&!contested)p.claim.progress+=dt;
      if(p.claim.progress>=captureTime[p.phase]&&guardsReady()){
        audio.heal();enter(p.phase+1);
      }
    }
    if(p.phase===0){
      if(p.time<7&&!p.boss){
        bossBase.model.root.visible=true;bossBase.x=-26+p.time*8.3;bossBase.s=61;
        bossBase.yaw=-Math.PI/2;bossBase.hp=bossBase.max;bossBase.speedNow=8.3;
        F.pose(bossBase,dt,p.time);
      }else if(!p.boss)bossBase.model.root.visible=false;
      if(p.s>48&&guardsReady()){bossBase.model.root.visible=false;enter(1);}
    }else if(p.phase===2&&p.pumpAt>0&&p.time>=p.pumpAt&&distance(p,F.points.pump)<3.6&&guardsReady()){
      enter(3);
    }else if(p.phase===4&&p.s>=309&&!p.boss)startBoss();
    storySignals();

    for(const a of allies){
      if(a.hp<=0&&a.down>0){
        a.down=Math.max(0,a.down-dt);
        if(a.down===0){
          a.syncPoint=null;
          say('座舱',a.name+'救援窗口已关闭。',3.4);
        }
      }
    }
    if(p.phase<5&&F.capacity(allies)<2){
      result(false,'可救援队友不足两台，无法完成双终端同步。');return;
    }
    const waitingForCheckpoint=p.phase===2&&!p.pumpAt||p.phase===4&&!p.boss;
    if(waitingForCheckpoint&&!recruitPending()&&snapshot?.phase!==p.phase)save(p.phase);
    const choice=interactible();
    if(choice?.seconds&&keys.has('KeyE')&&(!choice.unit||p.time-(p.lastHit??-8)>.42)){
      if(p.holdTarget!==choice.id){p.holdTarget=choice.id;p.hold=0;}
      p.hold+=dt;
      if(choice.unit&&p.time>=(p.repairFxAt??0)){
        p.repairFxAt=p.time+.26;
        effects.trail(origin(p,2.15),origin(choice.unit,choice.unit.hp>0?1.8:1.25),'repair');
      }
      if(p.hold>=choice.seconds){
        p.hold=0;p.holdTarget=null;
        if(choice.unit){
          p.kitAnimation=.37;
          if(choice.unit.hp<=0)revive(choice.unit,'铲锋');
          else{
            const a=choice.unit;
            a.hp=Math.min(a.max,a.hp+46);a.patchAt=p.time+5.0;
            effects.burst(a.x,eye(a).y,a.s,'repair',1.9);audio.heal();
            say(a.name,'装甲读数回升，我能继续走。',3);
          }
        }else if(choice.pack){
          const item=choice.pack;
          p.spent.add(item.id);
          if(item.kind==='med'){
            p.hp=Math.min(F.armor,p.hp+item.amount);p.kitAnimation=.53;
            say('座舱','已使用医疗包。',2.3);audio.heal();
          }else{
            p.special[item.kind]=Math.min(28,p.special[item.kind]+item.amount);
            selectWeapon(item.kind);
            say('座舱',F.weapons[item.kind].name+'已装配。按 1 切回线圈步枪。',3.8);
          }
        }else if(choice.id==='breaker'){
          p.restored=true;p.endAt=p.time+3.4;
          say('避难区','灯亮了。暖气回来了……听得见吗？',4.5);audio.heal();
        }else if(choice.id==='pumpControl'){
          p.pumpAt=p.time+11;
          say('回声','排水泵已启动。压力在降，守住吊桥出口。',5.0);audio.click();
        }else{
          p.claim={started:p.time,progress:0};
          say('钟摆','终端已接入。守住它，等回路稳定。',4.7);audio.click();
        }
      }
    }else{p.hold=Math.max(0,p.hold-dt*2);}
    if(p.restored&&p.time>=p.endAt)result(true);
  }
  function storySignals(){
    const p=state;
    if(p.radio&&p.radio.until-p.time>=1)return;
    for(const [key,phase,s,condition,speaker,line] of radioEvents){
      if(p.phase===phase&&p.s>s&&!p.events.has(key)&&(!condition||condition(p))){
        p.events.add(key);say(speaker,line,5.3);return;
      }
    }
  }

  function update(dt){
    const p=state;
    p.time+=dt;p.clock+=dt;p.hit=Math.max(0,p.hit-dt);p.kitAnimation=Math.max(0,p.kitAnimation-dt);
    recover(p,dt);
    playerStep(dt);
    if(mode!=='playing')return;
    missionStep(dt);
    if(mode!=='playing')return;
    const threatened=allies.some(a=>a.hp>0&&(p.time-a.lastPressure<2.15||
      a.target?.hp>0&&distance(a,a.target)<17&&visible(a,a.target)));
    if(!threatened)p.squadAdvance=Math.min(p.furthestS+21,Math.max(p.squadAdvance,p.furthestS)+dt*1.65);
    for(const a of allies){
      recover(a,dt);
      allyThink(a,dt);
      a.duck=mix(a.duck,Number(Boolean(a.wantsDuck)),1-Math.exp(-dt*9));
      F.pose(a,dt,p.time);
    }
    for(const e of p.enemies){
      if(e.hp>0)enemyThink(e,dt);
      e.duck=mix(e.duck,Number(Boolean(e.wantsDuck)),1-Math.exp(-dt*9));
      if(e.hp>0||p.time-e.deadAt<.8)F.pose(e,dt,p.time);
      if(mode!=='playing')return;
      if(e.hp<=0&&p.time-e.deadAt>22)e.model.root.visible=false;
    }
    bossStep(dt);updateHazards(dt);effects.step(dt);
    city.flash.intensity=p.flash*p.flash*13200;
    if(p.time>=p.hudAt){
      p.hudAt=p.time+.1;updateHUD();
      audio.scene(p.s>155&&p.s<224,true);
    }
  }

  function elapsed(seconds){
    return String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(Math.floor(seconds%60)).padStart(2,'0');
  }
  function bearing(target){
    const angle=wrap(-heading(state,target)+state.yaw);
    const step=(Math.round(angle/(Math.PI/4))+8)%8;
    return {arrow:directionArrows[step],name:directionNames[step]};
  }
  function goal(){
    if(state.phase===2&&!state.pumpAt)return F.points.pumpControl;
    if(state.phase===4&&state.boss?.stage===3&&!state.boss.vulnerable)return F.points.syncLeft;
    return F.points[F.stages[state.phase].point];
  }
  function nearestThreat(){
    let best=null,score=Infinity;
    for(const h of state.hazards){
      const gap=F.hazardClearance(h,state);
      if(gap>25)continue;
      const next=gap<0?Math.max(0,h.remaining):12+gap*.32+Math.max(0,h.remaining)*.7;
      if(next<score){best=h;score=next;}
    }
    return best??(state.threat?.until>state.time?state.threat:null);
  }
  function updateHUD(){
    const p=state,stage=F.stages[p.phase],boss=p.boss;
    text(ui.sector,stage.place);text(ui.time,elapsed(p.time));text(ui.objective,
      p.claim?(p.phase===1?'守住调度台':'守住配电台'):stage.title);
    const enemies=p.enemies.filter(e=>e.hp>0).length;
    const remainingWaves=F.waves[p.phase]?.length-p.wave;
    let detail=stage.detail;
    if(p.phase<4) detail+=(enemies?'　守军 '+enemies:remainingWaves>0?'　注意增援':'');
    if(p.claim)detail='留在接入口附近，击退反扑。　守军 '+enemies;
    if(p.phase===2&&p.pumpAt>p.time)detail='排水泵运行中　剩余 '+Math.ceil(p.pumpAt-p.time)+' 秒';
    if(p.phase===4&&boss?.stage===3&&!boss.vulnerable)detail='两名队友接入终端。引开首领的火力，保护同步。';
    text(ui.detail,detail);
    const degrees=((Math.round(-p.yaw*180/Math.PI)%360)+360)%360;
    text(ui.heading,['北','东北','东','东南','南','西南','西','西北'][Math.round(degrees/45)%8]+' '+String(degrees).padStart(3,'0')+'°');
    const objective=goal();
    text(ui.nav,bearing(objective).arrow+' '+Math.round(distance(p,objective))+' m');
    text(ui.armor,Math.round(p.hp));ui['armor-bar'].value=p.hp;
    const belowCap=p.hp<F.armor*F.armorRecovery.cap;
    ui['armor-recovery'].hidden=!belowCap;
    if(belowCap)text(ui['armor-recovery'],p.recovering?'回充中 · 上限 70%':'脱离火力后回充');
    const primary=p.weapon==='rifle';
    ui.boost.value=p.thrust;text(ui['weapon-name'],F.weapons[p.weapon].name);
    text(ui.rounds,primary?p.ammo:p.special[p.weapon]);text(ui.reserve,primary?' / '+p.reserve:' 发');
    text(ui['weapon-state'],p.reload?'更换弹匣':primary?p.ammo?'':'R　换弹':p.special[p.weapon]?'1　切回步枪':'1　弹药用尽');
    ui['weapon-slots'].hidden=!(p.special.rail||p.special.arc||!primary);
    if(!ui['weapon-slots'].hidden)text(ui['weapon-slots'],'1 步枪　2 磁轨 '+p.special.rail+'　3 电弧 '+p.special.arc);
    for(const a of allies){
      text(a.hpLabel,a.hp<=0?(a.down>0?Math.ceil(a.down)+'s':'失联'):Math.round(a.hp)+' HP');
      text(a.statusLabel,a.hp<=0&&a.down>0?bearing(a).arrow+' 待救':
        a.hp<=0?a.label:a.recovering?'回充中':a.status);
      a.bar.value=a.hp;
      a.row.dataset.state=a.hp<=0?'down':a.recovering?'charging':'ready';
    }
    ui.boss.hidden=!(boss?.hp>0);
    if(!ui.boss.hidden){
      ui['boss-health'].value=boss.stage===1?.75+.25*(boss.parts[0]+boss.parts[1])/(2*moduleHP):
        boss.stage===2?Math.min(.75,boss.hp/boss.max):boss.hp/boss.max;
      text(ui['boss-phase'],boss.stage===1?(p.time<boss.moduleUntil?'肩部模块暴露　':'等待肩炮充能　')+boss.parts.filter(a=>a>0).length+'/2':
        boss.stage===2?(boss.vulnerable?'散热口暴露':'装甲闭合')+'　散热器 '+boss.vents+'/2':
          boss.vulnerable?'核心暴露 '+Math.max(0,boss.openUntil-p.time).toFixed(1)+' s':'双终端同步 '+boss.sync.toFixed(1)+' / '+syncTime+' s');
    }
    const blast=nearestThreat();
    ui.threat.hidden=!blast;
    if(blast){
      const source=F.hazardSource(blast,p),warning=bearing(source),gap=distance(p,source);
      const location=gap<1.3?'脚下':warning.name;
      const timed=Number.isFinite(blast.remaining),leading=blast.shape==='beam'||blast.shape==='rush'?'横向闪避':blast.shape==='wave'?'跳跃或上高台':'立即转移';
      const arrives=blast.shape==='wave'?Math.max(0,blast.remaining)+Math.max(0,gap-(blast.waveAt??blast.inner))/17:blast.remaining;
      const time=timed&&arrives>0?'　'+arrives.toFixed(1)+' s':'';
      text(ui.threat,(gap<1.3?'!':warning.arrow)+'　'+blast.label+' · '+location+time+(timed&&F.hazardClearance(blast,p)<0?'　'+leading:''));
    }
    const choice=interactible();
    ui.prompt.hidden=!choice;
    if(choice)text(ui.prompt,choice.label);
    const activeProgress=p.claim||p.hold>0&&choice?.seconds;
    ui.capture.hidden=!activeProgress;
    if(activeProgress)ui.capture.value=p.claim?clamp(p.claim.progress/captureTime[p.phase],0,1):p.hold/choice.seconds;
    ui.radio.hidden=!p.radio||p.radio.until<p.time;
    if(!ui.radio.hidden){text(ui.speaker,p.radio.speaker);text(ui.line,p.radio.line);}
    ui.reticle.classList.toggle('hit',p.hit>0);
    ui.reticle.classList.toggle('aim',p.aim>.3);
    ui.damage.style.opacity=String(clamp(p.hurt+(p.hp<54?.12+(1-p.hp/54)*.4:0),0,.89));
  }

  function drawMarkers(){
    const p=state,candidates=[];
    for(const a of allies)if(a.hp>0||a.down>0)candidates.push({point:origin(a,a.hp>0?a.h+.91:1.4),
      name:a.hp>0?'◇ '+a.name:'＋ '+a.name,kind:a.hp>0?'friendly '+a.kind:'down',test:a.hp>0});
    const objective=goal();
    if(!(p.phase===4&&p.boss?.stage===1))candidates.push({point:origin(objective,p.phase===4?6.8:4.65),name:'◇ '+objective.label,kind:'goal'});
    if(p.phase===4&&p.boss?.stage===3&&!p.boss.vulnerable){
      candidates.push({point:origin(F.points.syncRight,3.8),name:'◇ 右终端',kind:'goal'});
    }
    if(p.boss?.hp>0&&p.boss.stage===1)for(let i=0;i<2;i++){
      if(p.boss.parts[i]>0&&p.boss.activeModule===i&&p.time<p.boss.moduleUntil){
        candidates.push({point:bossModule(p.boss,i),name:'▼ 模块',kind:'hostile',test:true});
      }
    }
    if(p.boss?.stage===2&&p.boss.vulnerable)candidates.push({point:bossVent(p.boss),name:'▼ 排热口',kind:'hostile',test:true});
    for(const stock of F.supplies){
      if(!p.spent.has(stock.id)&&distance(stock,p)<24)candidates.push({point:origin(stock,1.27),
        name:stock.kind==='med'?'＋ 医疗包':'◇ '+F.weapons[stock.kind].name,kind:'stock '+stock.kind,test:true});
    }
    for(const e of p.enemies){
      const gap=distance(p,e);
      if(e.hp>0&&emerged(e)&&gap<56)candidates.push({point:origin(e,e.h+.43),
        name:gap<29?'▼ '+e.name:'▼',kind:'hostile',test:true});
    }
    let index=0;
    for(const item of candidates){
      if(index>=markers.length)break;
      const {point}=item;
      projected.set(point.x,point.y,-point.s).project(camera);
      if(projected.z<=0||projected.z>=1||Math.abs(projected.x)>.96||Math.abs(projected.y)>.93)continue;
      if(item.test&&F.trace(eye(p),point,p.phase)<.994)continue;
      const marker=markers[index++];
      marker.className='marker '+item.kind;marker.hidden=false;text(marker,item.name);
      marker.style.left=(50+projected.x*50)+'%';marker.style.top=(50-projected.y*50)+'%';
    }
    for(;index<markers.length;index++)markers[index].hidden=true;
  }

  function draw(dt){
    if(mode==='title')return;
    const p=state;
    const bob=reduced?0:Math.min(1,p.moving/9);
    camera.position.set(p.x,p.eye+Math.sin(p.step)*.055*bob,-p.s);
    camera.rotation.set(p.pitch+p.recoil*.021,p.yaw,reduced?0:Math.sin(p.step*.52)*.009*bob+p.hurt*Math.sin(p.time*24)*.012);
    const fov=mix(66+smooth(6,10.5,p.moving)*4,51,p.aim);
    if(Math.abs(camera.fov-fov)>.025){camera.fov=fov;camera.updateProjectionMatrix();}
    const swing=p.reload?Math.sin(p.reload/1.28*Math.PI):p.kitAnimation>0?.63:0;
    F.poseView(view,p.weapon,p.step,swing,p.recoil,p.thrust);
    view.position.set(mix(.42,.005,p.aim)+Math.cos(p.step*.44)*.02*bob,
      mix(-.405,-.247,p.aim)+Math.sin(p.step)*.024*bob-swing*.37,-.82+.16*p.recoil);
    view.rotation.set(-.055+p.recoil*.11-swing*.50,mix(-.045,0,p.aim)+swing*.17,-swing*.29);
    view.scale.setScalar(1);
    view.localToWorld(aimPoint.set(.03,.025,-.9));
    const space=F.trace(eye(p),{x:aimPoint.x,s:-aimPoint.z,y:aimPoint.y},p.phase);
    if(space<.997){const shrink=Math.max(.17,space*.83);view.scale.setScalar(shrink);view.position.multiplyScalar(shrink);}
    city.update(camera,p.time,dt,p.phase,p.restored,reduced,p.portals,p.spent,p.pumpAt);
    camera.updateMatrixWorld();
    if(mode==='playing')drawMarkers();
    view.visible=false;
    city.reflection(renderer,camera,p.time);
    view.visible=true;
    display.render(scene,camera,settings.quality);
  }

  function frame(now){
    const dt=clamp((now-lastFrame)/1000,0,.060);
    lastFrame=now;
    if(mode==='playing'&&dt>0){update(dt);needsDraw=true;}
    if(needsDraw){draw(dt);needsDraw=false;}
    requestAnimationFrame(frame);
  }

  resize();reset(null);audio.scene(false,false);setMode('title');
  ui.start.disabled=matchMedia('(pointer: coarse)').matches;
  if(ui.start.disabled)text(ui.support,'此关卡使用桌面键鼠。');
  requestAnimationFrame(frame);
})();
