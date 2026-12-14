import { BOUNDS, UPPER, ROUTES, VARIANTS, SOLIDS, SLABS, DEFUSE_TIME } from './tower.js';
import { RESPAWN_TIME, WEAPONS, alive, aimVector, canDefuse, clamp, createMatch, distance, equip, nearbyMedkit, rayWorld, reload, selectWeapon, setOrder, tick } from './match.js';
import { GADGETS, nearestDoor, throughSmoke } from './equipment.js';
import { buildTower } from './scenery.js';
import { combatVisuals, play, score, startAudio, volume } from './presentation.js';

const T=globalThis.THREE;
const $=name=>document.getElementById(name);
const settingKey='lockdown-settings-v1';
const defaults={quality:'high',volume:65,sensitivity:100};
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const orders={advance:'小队分路推进',follow:'小队向你集结',hold:'小队就地掩护',defuse:'最近的队友前往拆弹'};
const weaponKeys=new Map(WEAPONS.map((w,i)=>['Digit'+w.key,i]));
const gadgetKeys=new Map(Object.entries(GADGETS).map(([id,item])=>[(id==='grenade'?'Key':'Digit')+item.key,id]));
let settings={...defaults};
try {
  const saved=JSON.parse(localStorage.getItem(settingKey));
  if(saved?.quality==='low')settings.quality='low';
  if(Number.isFinite(saved?.volume))settings.volume=clamp(saved.volume,0,100);
  if(Number.isFinite(saved?.sensitivity))settings.sensitivity=clamp(saved.sensitivity,35,165);
}catch{ /* Browser storage is optional. */ }

let renderer;
try {renderer=new T.WebGLRenderer({canvas:$('view'),antialias:settings.quality==='high',powerPreference:'high-performance'});}
catch{$('support').textContent='需要支持 WebGL 2 的桌面浏览器。';}
if(renderer)boot();

function boot(){
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(69,1,.065,140);
  scene.add(camera);
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.14;
  renderer.shadowMap.type=T.PCFShadowMap;
  const tower=buildTower(scene,renderer), combat=combatVisuals(scene,camera);
  const optic=new T.PerspectiveCamera(16,1,camera.near,camera.far);
  const lens=new T.WebGLRenderTarget(1,1,{type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType});
  const lensScene=new T.Scene();
  const lensQuad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{image:{value:lens.texture}},depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 lensUV; void main(){ lensUV=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader:`uniform sampler2D image; varying vec2 lensUV;
      void main(){
        if(distance(lensUV,vec2(.5))>.5)discard;
        gl_FragColor=texture2D(image,lensUV);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  lensQuad.frustumCulled=false;lensScene.add(lensQuad);
  const canvas=$('view'), keys=new Set(), scoreboard=$('scoreboard');
  const hudNames=['timer','allies','hostiles','site','distance','objective','crosshair','defuse','defuse-label','progress',
    'health','weapon','rounds','reserve','prompt','spectate','messages','hurt'];
  const ui=Object.fromEntries(hudNames.map(name=>[name,$(name)]));
  const promptKey=ui.prompt.querySelector('kbd'), promptLabel=ui.prompt.querySelector('span');
  const map=createMap($('map'));
  const p3=new T.Vector3(), ray=new T.Vector3(), facing=new T.Vector3();
  let variant=VARIANTS[0], game=createMatch(variant.id), mode='menu', observer=game.player, spectatorId=null;
  let lock=false,fire=false,aim=false,jump=false,pickup=false,commands=false,mapManual=null,mapBounds=null,lensSize=1;
  let before=performance.now(),budget=0,hitUntil=0,shade=0,messageUntil=0,hudAt=0,mapAt=0,frameIndex=0;

  function resize(){
    camera.aspect=innerWidth/Math.max(1,innerHeight);camera.updateProjectionMatrix();
    renderer.setPixelRatio(settings.quality==='high'?Math.min(devicePixelRatio,1.55):Math.min(devicePixelRatio,.91));
    renderer.setSize(innerWidth,innerHeight,false);
    lensSize=Math.min(innerWidth,innerHeight)*.56;
    const resolution=Math.min(760,Math.max(1,Math.round(lensSize*renderer.getPixelRatio())));
    lens.setSize(resolution,resolution);
    mapBounds=$('minimap').getBoundingClientRect();
  }
  function apply(){
    renderer.shadowMap.enabled=settings.quality==='high';
    renderer.shadowMap.needsUpdate=true;
    for(const name of ['quality','volume','sensitivity'])$(name).value=settings[name];
    volume(mode==='playing'?settings.volume/100:0);
    resize();
  }
  function lockAim(){
    if(document.pointerLockElement===canvas)return;
    try { canvas.requestPointerLock?.()?.catch(()=>{}); }catch{ /* Arrow keys still aim. */ }
  }
  function releaseAim(){
    lock=false;
    if(document.pointerLockElement===canvas)document.exitPointerLock();
  }
  function clear(){
    keys.clear();fire=false;aim=false;jump=false;pickup=false;commands=false;$('commands').hidden=true;
  }
  function setVariant(id){
    variant=VARIANTS.find(v=>v.id===id)||VARIANTS[0];
    $('variant-detail').textContent=variant.desc;
    for(const b of $('variants').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.variant===variant.id));
    if(mode==='menu'){
      game=createMatch(variant.id);
      observer=game.player;combat.reset();
    }
  }
  function message(value,duration=2.7){
    ui.messages.textContent=value;messageUntil=game.time+duration;
  }
  function begin(){
    mode='playing';clear();scoreboard.hidden=true;game=createMatch(variant.id);combat.reset();
    observer=game.player;spectatorId=null;mapManual=null;
    budget=hitUntil=shade=messageUntil=hudAt=mapAt=0;
    $('entry').hidden=true;$('overlay').hidden=true;$('hud').hidden=false;
    mapBounds=$('minimap').getBoundingClientRect();
    startAudio(settings.volume/100);lockAim();
    const route=ROUTES.find(r=>r.id===variant.closed);
    message('本轮封闭 '+route.name+'。按 M 查看可通行路线。',4.4);
    drawHUD();drawMap();
  }
  function menu(){
    mode='menu';clear();releaseAim();volume(0);shade=0;ui.hurt.style.opacity=0;
    scoreboard.hidden=true;
    $('mist').style.opacity=0;$('scope').hidden=true;
    $('overlay').hidden=true;$('hud').hidden=true;$('entry').hidden=false;
    setVariant(variant.id);$('start').focus();
  }
  function panel(type){
    mode=type;clear();releaseAim();volume(0);
    scoreboard.hidden=true;
    $('overlay').hidden=false;$('settings').hidden=type!=='paused';$('panel-next').hidden=type==='paused';
    if(type==='paused'){
      $('panel-title').textContent='行动暂停';
      $('panel-detail').textContent='鼠标未锁定时，可用方向键转动视角，或按住 Alt 移动鼠标。';
      $('panel-main').textContent='继续行动';
    }else{
      $('panel-title').textContent=type==='won'?'拆弹完成':'行动失败';
      $('panel-detail').textContent=game.endReason+'。你击倒 '+game.player.killCount+' 人，本局阵亡 '+game.player.deathCount+' 次。';
      $('panel-main').textContent='重试本局';
    }
    $('panel-main').focus();
  }
  function resume(){
    mode='playing';clear();$('overlay').hidden=true;startAudio(settings.volume/100);lockAim();
  }
  function chooseView(){
    if(alive(game.player))return game.player;
    const remaining=spectators();
    return remaining.find(a=>a.id===spectatorId)||remaining[0]||game.player;
  }
  function spectators(){
    const squad=game.actors.filter(a=>a.id&&a.team==='unit'&&alive(a));
    return game.player.killer?[game.player.killer,...squad]:squad;
  }
  function nextSpectator(direction=1){
    const squad=spectators();
    if(!squad.length)return;
    spectatorId=squad[(Math.max(0,squad.indexOf(observer))+direction+squad.length)%squad.length].id;
    observer=chooseView();
  }
  function chaseCamera(a){
    const standing=alive(a), from=[a.x,a.y+(standing?(a.crouch?1.06:1.38):.49),a.z];
    let best=0;
    for(const angle of [0,.76,-.76,1.5,-1.5,2.42,-2.42,Math.PI]){
      const yaw=a.yaw+angle, rise=.24;
      const d=[-Math.sin(yaw)*.971,rise,Math.cos(yaw)*.971];
      const room=Math.max(0,rayWorld(game,from,d,3.45)-.24);
      const rank=room-Math.abs(angle)*.28;
      if(rank<=best)continue;
      best=rank;
      camera.position.set(from[0]+d[0]*room,from[1]+d[1]*room,from[2]+d[2]*room);
    }
    if(!best)camera.position.set(from[0],from[1]+.04,from[2]+.12);
    camera.lookAt(a.x,a.y+(standing?(a.crouch?.79:1.04):.24),a.z);
  }
  function swingMap(){
    $('minimap').classList.toggle('expanded');
    mapBounds=$('minimap').getBoundingClientRect();
    drawMap();
  }
  function levelMap(){
    const level=mapManual??(observer.y>=UPPER*.58?1:0);
    mapManual=1-level;drawMap();
  }
  function drawMap(){
    const floor=mapManual??(observer.y>=UPPER*.58?1:0);
    $('map-floor').textContent=floor===0?'1F 大厅':'2F 连桥';
    $('map-caption').textContent=ROUTES.find(r=>r.id===variant.closed).name+'封闭';
    map.draw(game,observer,floor);
  }
  function drawScores(){
    for(const team of ['unit','hostile']){
      const rows=game.actors.filter(a=>a.team===team).sort((a,b)=>b.killCount-a.killCount||a.deathCount-b.deathCount||b.damageDealt-a.damageDealt||a.id-b.id);
      const body=$(team+'-scores');
      body.replaceChildren(...rows.map(a=>{
        const row=document.createElement('tr'), name=document.createElement('th');
        const active=alive(a);
        row.toggleAttribute('data-player',a===game.player);
        row.toggleAttribute('data-dead',!active);
        name.scope='row';
        name.textContent=a===game.player?'你':(team==='unit'?'进攻 ':'守方 ')+(team==='unit'?a.id:a.id-4);
        row.append(name);
        const ratio=(a.killCount/Math.max(1,a.deathCount)).toFixed(2);
        const status=active?'存活':'复活 '+Math.max(0,Math.ceil(a.respawnAt-game.time))+' 秒';
        for(const v of [a.killCount,a.deathCount,ratio,a.damageDealt,status]){
          const cell=document.createElement('td');cell.textContent=v;row.append(cell);
        }
        return row;
      }));
    }
  }
  function drawHUD(){
    const p=game.player,isAlive=alive(p),remain=Math.ceil(game.remaining);
    ui.timer.textContent=Math.floor(remain/60).toString().padStart(2,'0')+':'+String(remain%60).padStart(2,'0');
    ui.timer.classList.toggle('urgent',remain<=18);
    ui.allies.textContent=game.actors.filter(a=>a.team==='unit'&&alive(a)).length;
    ui.hostiles.textContent=game.actors.filter(a=>a.team==='hostile'&&alive(a)).length;
    ui.site.textContent=variant.call;
    ui.distance.textContent=variant.name+' · 2F · '+Math.ceil(distance(observer,variant.bomb))+'m';
    ui.health.textContent=Math.ceil(p.hp);
    const weapon=WEAPONS[p.weapon];
    ui.weapon.textContent=isAlive?(p.reloadAt?'换弹中':weapon.key+' · '+weapon.name):'观战';
    ui.rounds.textContent=isAlive?p.ammo[p.weapon].rounds:'—';
    ui.reserve.textContent=isAlive?' / '+p.ammo[p.weapon].reserve:'';
    const atBomb=canDefuse(game);
    const atKit=!atBomb&&nearbyMedkit(game);
    const atDoor=isAlive&&p.kit.wedge>0&&nearestDoor(game,p);
    ui.prompt.hidden=(!atBomb&&!atKit&&!atDoor)||(game.defuser===0&&game.hold>0);
    promptKey.textContent=atBomb||atKit?'E':'7';
    promptLabel.textContent=atBomb?'长按拆弹 · '+DEFUSE_TIME+' 秒':atKit?(p.hp<100?'使用医疗包 · 最多恢复 40':'医疗包 · 生命已满'):'加固门洞';
    ui.defuse.hidden=game.hold<=0;
    ui.progress.value=game.hold;
    ui['defuse-label'].textContent=(game.defuser===0?'拆弹中':'队友拆弹中')+' · '+Math.max(0,DEFUSE_TIME-game.hold).toFixed(1)+' 秒';
    ui.spectate.hidden=isAlive;
    if(!isAlive)ui.spectate.textContent=Math.ceil(Math.max(0,p.respawnAt-game.time))+' 秒后复活'
      +(observer===p.killer?' · 击倒者第三视角':observer!==p?' · 队友 '+observer.id+' 视角':' · 等待小队重整')
      +(spectators().length>1?' · ← / → 切换':'');
    for(const key of Object.keys(GADGETS)){
      const count=$(key);
      count.textContent=p.kit[key];
      count.parentElement.classList.toggle('spent',!p.kit[key]);
    }
    $('gadgets').hidden=!isAlive;
    ui.messages.hidden=messageUntil<=game.time;
    ui.crosshair.hidden=!isAlive;
    if(!scoreboard.hidden)drawScores();
  }
  function waypoint(){
    const v=variant.bomb;
    p3.set(v.x,v.y+.9,v.z);ray.copy(p3).sub(camera.position);
    camera.getWorldDirection(facing);
    const f=ray.dot(facing);
    p3.project(camera);
    let x=(p3.x+1)*innerWidth*.5,y=(1-p3.y)*innerHeight*.5;
    if(f<=.1||!Number.isFinite(x)){
      x=-ray.x*facing.z+ray.z*facing.x>0?innerWidth-55:55;
      y=innerHeight*.46;
    }
    x=clamp(x,72,innerWidth-72);y=clamp(y,innerHeight*.19,innerHeight*.73);
    if(mapBounds&&x<mapBounds.right+58&&y<mapBounds.bottom+16)x=mapBounds.right+58;
    ui.objective.style.left=x+'px';ui.objective.style.top=y+'px';
  }
  function events(){
    for(const e of game.events.splice(0)){
      combat.event(game,e);play(game,e,observer);
      if(e.type==='shot'&&e.actor===game.player&&e.hit)hitUntil=game.time+.14;
      if(e.type==='hurt')shade=.68;
      if(e.type==='order')message(orders[e.order]);
      if(e.type==='notice')message(e.label,1.9);
      if(e.type==='medkit')message('医疗包 · 恢复 '+e.amount+' 点生命',2);
      if(e.type==='landing'&&alive(game.player))message('坠落受伤 · −'+e.impact+' 点生命',2);
      if(e.type==='equipment'&&e.actor===game.player){
        message(GADGETS[e.key].name+(e.key==='wedge'?'已加固门洞':e.key==='smoke'||e.key==='grenade'?'已投出':'已布置'),1.55);
      }
      if(e.type==='select')aim=false;
      if(e.type==='respawn'&&e.actor===game.player){clear();spectatorId=null;shade=0;message('已复活 · 弹药与道具已补充',2);}
      if(e.type==='down'){
        if(e.actor===game.player){clear();message('你已倒下，'+RESPAWN_TIME.unit+' 秒后复活。',3);}
        else if(e.source===game.player)message(e.head?'命中头部 · 对手倒下':'对手倒下',1.3);
      }
      if(e.type==='won'||e.type==='lost'){drawHUD();panel(e.type);}
    }
  }
  function simulate(dt){
    if(alive(game.player)){
      const p=game.player;
      p.yaw+=(Number(keys.has('ArrowRight'))-Number(keys.has('ArrowLeft')))*dt*1.88;
      p.pitch=clamp(p.pitch+(Number(keys.has('ArrowUp'))-Number(keys.has('ArrowDown')))*dt*1.15,-1.38,1.38);
    }
    tick(game,dt,{
      forward:Number(keys.has('KeyW'))-Number(keys.has('KeyS')),
      side:Number(keys.has('KeyD'))-Number(keys.has('KeyA')),
      slow:keys.has('ShiftLeft')||keys.has('ShiftRight')||aim,
      crouch:keys.has('ControlLeft')||keys.has('ControlRight'),jump,
      fire:fire&&!commands,interact:keys.has('KeyE'),pickup,aim,
    });
    jump=false;pickup=false;observer=chooseView();events();
  }
  function renderView(scoped){
    renderer.render(scene,camera);
    if(!scoped)return;
    optic.position.copy(camera.position);optic.quaternion.copy(camera.quaternion);
    renderer.shadowMap.autoUpdate=false;
    renderer.setRenderTarget(lens);renderer.render(scene,optic);renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate=true;
    renderer.autoClear=false;
    renderer.setViewport((innerWidth-lensSize)*.5,(innerHeight-lensSize)*.5,lensSize,lensSize);
    renderer.render(lensScene,camera);
    renderer.setViewport(0,0,innerWidth,innerHeight);
    renderer.autoClear=true;
  }
  let zoom=0;
  function frame(now){
    const dt=Math.min(.23,(now-before)*.001);before=now;
    if(mode==='playing'){
      budget+=dt;
      while(budget>=1/60&&mode==='playing'){simulate(1/60);budget-=1/60;}
    }
    const menuMode=mode==='menu';
    if(menuMode){
      const drift=reduced?0:Math.sin(now*.00018);
      camera.position.set(7.42+drift*.5,5.75,23.8);
      camera.lookAt(-3.7+drift*.75,4.95,-12);
    }else if(!alive(game.player)&&(observer===game.player.killer||observer===game.player)){
      chaseCamera(observer);
    }else{
      const a=observer, v=aimVector(a);
      const bob=mode==='playing'&&!reduced&&alive(a)?Math.sin(game.time*12)*a.stride*.005:0;
      camera.position.set(a.x,a.y+(a.crouch?1.15:1.64)+bob,a.z);
      camera.lookAt(camera.position.x+v[0],camera.position.y+v[1],camera.position.z+v[2]);
    }
    zoom+=((aim&&alive(game.player)&&mode==='playing'?1:0)-zoom)*Math.min(1,dt*9);
    const sniper=game.player.weapon===2;
    const fov=69-zoom*(sniper?0:7);
    if(Math.abs(camera.fov-fov)>.1){camera.fov=fov;camera.updateProjectionMatrix();}
    tower.update(game,camera);combat.update(game,mode==='playing'?dt:0,!menuMode,observer,aim);
    const scoped=mode==='playing'&&aim&&sniper&&alive(game.player);
    $('scope').hidden=!scoped;
    if(mode==='playing'){
      score(game);
      camera.updateMatrixWorld();waypoint();
      shade=Math.max(0,shade-dt*1.8);ui.hurt.style.opacity=reduced?Math.min(shade,.29):shade;
      ui.crosshair.classList.toggle('hit',hitUntil>game.time);
      ui.crosshair.style.opacity=scoped?(hitUntil>game.time?1:0):1;
      ui.crosshair.style.setProperty('--spread',String(19+game.player.stride*1.8+game.player.recoil*3.4)+'px');
      const at=camera.position.toArray();
      $('mist').style.opacity=throughSmoke(game,at,at)?.78:0;
      if(game.time-hudAt>.072){drawHUD();hudAt=game.time;}
      if(game.time-mapAt>.13){drawMap();mapAt=game.time;}
    }
    frameIndex++;
    if(mode==='playing'||(menuMode&&!reduced)||frameIndex<3||frameIndex%10===0)renderView(scoped);
    requestAnimationFrame(frame);
  }

  for(const b of $('variants').querySelectorAll('button'))b.addEventListener('click',()=>setVariant(b.dataset.variant));
  $('start').addEventListener('click',begin);
  $('pause').addEventListener('click',()=>panel('paused'));
  $('map-toggle').addEventListener('click',swingMap);
  $('map-switch').addEventListener('click',levelMap);
  $('panel-menu').addEventListener('click',menu);
  $('panel-main').addEventListener('click',()=>mode==='paused'?resume():begin());
  $('panel-next').addEventListener('click',()=>{setVariant(VARIANTS[(VARIANTS.indexOf(variant)+1)%VARIANTS.length].id);begin();});
  document.addEventListener('pointerlockchange',()=>{
    const locked=document.pointerLockElement===canvas;
    if(lock&&!locked&&mode==='playing')panel('paused');
    lock=locked;
  });
  window.addEventListener('blur',()=>{if(mode==='playing')panel('paused');});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='playing')panel('paused');});
  window.addEventListener('resize',resize);
  document.addEventListener('keydown',e=>{
    if(e.code==='Escape'&&mode==='playing'){panel('paused');return;}
    if(mode!=='playing'||e.metaKey)return;
    if(e.code==='Tab'){
      if(e.altKey||e.ctrlKey)return;
      e.preventDefault();
      if(!e.repeat){scoreboard.hidden=false;drawScores();}
      return;
    }
    if(['Space','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code))e.preventDefault();
    keys.add(e.code);
    if(e.repeat)return;
    if(!alive(game.player)){
      if(e.code==='ArrowRight')nextSpectator();
      if(e.code==='ArrowLeft')nextSpectator(-1);
    }
    if(e.code==='Space')jump=true;
    if(e.code==='KeyE')pickup=true;
    if(e.code==='KeyQ'){commands=!commands;$('commands').hidden=!commands;}
    if(e.code==='KeyM')swingMap();
    if(e.code==='KeyF')levelMap();
    if(e.code==='KeyR')reload(game);
    if(commands&&/^Digit[1-4]$/.test(e.code)){
      setOrder(game,['advance','follow','hold','defuse'][Number(e.code.at(-1))-1]);
      commands=false;$('commands').hidden=true;
    }else if(weaponKeys.has(e.code))selectWeapon(game,weaponKeys.get(e.code));
    else if(gadgetKeys.has(e.code))equip(game,gadgetKeys.get(e.code));
    events();drawHUD();
  });
  document.addEventListener('keyup',e=>{
    keys.delete(e.code);
    if(e.code==='Tab')scoreboard.hidden=true;
  });
  canvas.addEventListener('mousedown',e=>{
    if(mode!=='playing'||!alive(game.player))return;
    if(e.button===0){if(!lock&&!e.altKey)lockAim();fire=true;}
    if(e.button===2){
      e.preventDefault();
      aim=game.player.weapon===2?!aim:true;
      $('scope').hidden=!(aim&&game.player.weapon===2);
    }
  });
  function releaseButton(e){
    if(e.button===0)fire=false;
    if(e.button===2&&game.player.weapon!==2)aim=false;
  }
  document.addEventListener('pointerup',releaseButton,true);
  document.addEventListener('mouseup',releaseButton,true);
  document.addEventListener('pointercancel',()=>{fire=false;aim=false;},true);
  document.addEventListener('contextmenu',e=>{if(mode==='playing')e.preventDefault();},true);
  document.addEventListener('mousemove',e=>{
    const p=game.player;
    if(mode!=='playing'||!alive(p)||(!lock&&!e.altKey))return;
    if(!(e.buttons&1))fire=false;
    if(p.weapon!==2&&!(e.buttons&2))aim=false;
    const s=.00202*settings.sensitivity/100*(aim?.7:1);
    p.yaw+=e.movementX*s;p.pitch=clamp(p.pitch-e.movementY*s,-1.38,1.38);
  });
  for(const key of ['quality','volume','sensitivity'])$(key).addEventListener('input',()=>{
    settings[key]=key==='quality'?$(key).value:Number($(key).value);
    apply();
    try{localStorage.setItem(settingKey,JSON.stringify(settings));}catch{ /* Optional. */ }
  });
  setVariant(variant.id);apply();$('start').disabled=false;
  ui.progress.max=DEFUSE_TIME;
  $('support').textContent='进攻方 '+RESPAWN_TIME.unit+' 秒复活，防守方 '+RESPAWN_TIME.hostile+' 秒复活。长按 E 拆弹 '+DEFUSE_TIME+' 秒。';
  requestAnimationFrame(frame);
}

function createMap(canvas){
  const ctx=canvas.getContext('2d');
  const inset=12,scale=Math.min((canvas.width-2*inset)/(BOUNDS.x2-BOUNDS.x1),(canvas.height-2*inset)/(BOUNDS.z2-BOUNDS.z1));
  const x=v=>canvas.width*.5+v*scale;
  const y=v=>inset+(v-BOUNDS.z1)*scale;
  function rect(c,xx,zz,w,d){c.fillRect(x(xx-w*.5),y(zz-d*.5),w*scale,d*scale);}
  const bases=[0,1].map(level=>{
    const c=document.createElement('canvas');c.width=canvas.width;c.height=canvas.height;
    const b=c.getContext('2d');
    b.fillStyle='#0b171d';b.fillRect(0,0,c.width,c.height);
    b.fillStyle='#273942';
    for(const r of level?SLABS:[BOUNDS])rect(b,(r.x1+r.x2)/2,(r.z1+r.z2)/2,r.x2-r.x1,r.z2-r.z1);
    b.fillStyle='#61737a';
    const height=level*UPPER;
    for(const r of SOLIDS)if(r.y<=height+.5&&r.y+r.h>height+.33)rect(b,r.x,r.z,Math.max(.49,r.w),Math.max(.49,r.d));
    return c;
  });
  function dot(a,r,color){
    ctx.beginPath();ctx.arc(x(a.x),y(a.z),r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
  }
  return {draw(game,observer,level){
    ctx.drawImage(bases[level],0,0);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 12px system-ui,sans-serif';
    for(const r of ROUTES){
      const p={x:(r.x1+r.x2)/2,z:(r.z1+r.z2)/2};
      const closed=r.id===game.variant.closed;
      ctx.fillStyle=closed?'#7e4941':'#39616c';rect(ctx,p.x,p.z,r.x2-r.x1,r.z2-r.z1);
      ctx.fillStyle=closed?'#ffd1b9':'#dcf1f4';ctx.fillText(closed?'×':r.tag,x(p.x),y(p.z));
    }
    if(level===1){
      const site=game.variant.bomb;
      dot(site,9,'#efc88c');ctx.fillStyle='#142026';ctx.fillText(game.variant.call,x(site.x),y(site.z));
    }
    for(const kit of game.medkits)if(!kit.used&&(kit.y>=UPPER*.58?1:0)===level){
      ctx.fillStyle='#a8f1d3';ctx.fillText('+',x(kit.x),y(kit.z));
    }
    for(const fog of game.smokes)if((fog.y>=UPPER*.58?1:0)===level)dot(fog,fog.radius*scale,'#a8c1ca56');
    for(const w of game.wedges)if((w.y>=UPPER*.58?1:0)===level){
      ctx.fillStyle=w.owner.team==='unit'?'#83e2d2':'#ff9c73';rect(ctx,w.x,w.z,Math.max(.7,w.w),Math.max(.7,w.d));
    }
    for(const d of game.devices)if(d.owner.team==='unit'&&(d.key==='decoy'||d.key==='trip')&&(d.y>=UPPER*.58?1:0)===level)
      dot(d,2.7,d.key==='decoy'?'#f2b882':'#df7c70');
    for(const a of game.actors){
      if(!alive(a)||a===observer||(a.y>=UPPER*.58?1:0)!==level)continue;
      if(a.team==='hostile'&&(a.shootAt<game.time-.38||distance(a,observer)>23))continue;
      dot(a,2.75,a.team==='unit'?'#93dcee':'#efa184');
    }
    if((observer.y>=UPPER*.58?1:0)===level){
      ctx.save();ctx.translate(x(observer.x),y(observer.z));ctx.rotate(observer.yaw);
      ctx.fillStyle='#ffffff';ctx.beginPath();ctx.moveTo(0,-6);ctx.lineTo(4,4);ctx.lineTo(-4,4);ctx.closePath();ctx.fill();ctx.restore();
    }
  }};
}
