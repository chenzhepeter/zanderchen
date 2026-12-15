import { BOUNDS, UPPER, ROUTES, VARIANTS, SOLIDS, SLABS, DEFUSE_TIME } from './tower.js';
import { RESPAWN_TIME, WEAPONS, alive, aimVector, clamp, createMatch, distance, equip, nearbyMedkit, nearbySite, rayWorld, reload, selectSpawn, selectWeapon, setOrder, sideForRound, tick } from './match.js';
import { GADGETS, nearestDoor, smokeOpacity } from './equipment.js';
import { buildTower } from './scenery.js';
import { skylight } from './skylight.js';
import { combatVisuals } from './presentation.js';
import { play, score, startAudio, volume } from './audio.js';
import { firstPersonView, frameCounter, primaryButton } from './view-state.js';

const T=globalThis.THREE;
const $=name=>document.getElementById(name);
const settingKey='lockdown-settings-v1';
const defaults={quality:'high',volume:65,sensitivity:100};
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const orders={follow:'小队向你集结',hold:'小队就地掩护',defuse:'最近的队友前往拆弹',protect:'小队回防装置'};
const sideName={unit:'进攻',hostile:'防守'};
const regionName={head:'头部',chest:'胸部',abdomen:'腹部',arm:'手臂',leg:'腿部',foot:'脚部'};
const medicalRed='#d7223a';
const levelOf=a=>a.y>=UPPER*.58?1:0;
const floorLabel=a=>(levelOf(a)+1)+'F';
const weaponKeys=new Map(WEAPONS.map((w,i)=>['Digit'+w.key,i]));
const gadgetKeys=new Map(Object.entries(GADGETS).map(([id,item])=>[(id==='grenade'?'Key':'Digit')+item.key,id]));
let settings={...defaults};
const spawnPreference={unit:0,hostile:0};
try {
  const saved=JSON.parse(localStorage.getItem(settingKey));
  if(saved?.quality==='low')settings.quality='low';
  if(Number.isFinite(saved?.volume))settings.volume=clamp(saved.volume,0,100);
  if(Number.isFinite(saved?.sensitivity))settings.sensitivity=clamp(saved.sensitivity,35,165);
  for(const team of Object.keys(spawnPreference)){
    const index=saved?.spawnPreference?.[team];
    if(index===0||index===1)spawnPreference[team]=index;
  }
}catch{ /* Browser storage is optional. */ }
function saveSettings(){
  try{localStorage.setItem(settingKey,JSON.stringify({...settings,spawnPreference}));}catch{ /* Browser storage is optional. */ }
}

const versions=$('versions');
function showVersions(){
  versions.showModal();
  versions.scrollTop=0;
}
$('version-button').addEventListener('click',showVersions);
versions.addEventListener('close',()=>{
  if(location.hash==='#versions')history.replaceState(history.state,'',location.pathname+location.search);
  $('version-button').focus();
});
if(location.hash==='#versions')showVersions();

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
  renderer.shadowMap.autoUpdate=false;
  const tower=buildTower(scene,renderer), sunlight=skylight(scene), combat=combatVisuals(scene,camera);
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
  const hudNames=['timer','allies','hostiles','crosshair','hit-feedback','defuse','defuse-label','progress',
    'health','weapon','rounds','reserve','prompt','mouse-hint','spectate','messages','hurt'];
  const ui=Object.fromEntries(hudNames.map(name=>[name,$(name)]));
  const promptKey=ui.prompt.querySelector('kbd'), promptLabel=ui.prompt.querySelector('span');
  const promptMedical=$('prompt-medical');
  const map=createMap($('map'));
  const spawnMaps=[$('spawn-map-1'),$('spawn-map-2')].map(createMap);
  const entrySpawnButtons=Array.from($('entry-spawn-choices').querySelectorAll('button'));
  const spawnButtons=Array.from($('spawn-choices').querySelectorAll('button'));
  const siteStates=Array.from($('site-states').children);
  const markers=Array.from(document.querySelectorAll('.objective'),element=>({element,tag:element.querySelector('b'),label:element.querySelector('span')}));
  const p3=new T.Vector3(), ray=new T.Vector3(), facing=new T.Vector3();
  let nextRound=1, variant=VARIANTS[0], game=createMatch(variant.id,nextRound,spawnPreference.unit), mode='menu', observer=game.player, spectatorId=null;
  const primary=primaryButton(),view=firstPersonView(reduced),fps=frameCounter();
  const fpsLabel=$('fps');
  let lock=false,lockPending=false,lockUnavailable=!canvas.requestPointerLock,aim=false,jump=false,pickup=false,commands=false,mapManual=null,mapBounds=null,lensSize=1;
  let freeMouse=null,needsPaint=true,lastPaint=-Infinity;
  let renderScale=1,frameTotal=0,frameSamples=0,shadowAt=-Infinity,shadowFrame=-2;
  let before=performance.now(),budget=0,hitUntil=0,hitTextUntil=0,shade=0,messageUntil=0,hudAt=0,mapAt=0,frameIndex=0;

  function resize(){
    needsPaint=true;
    camera.aspect=innerWidth/Math.max(1,innerHeight);camera.updateProjectionMatrix();
    const pixelRatio=Math.min(devicePixelRatio,settings.quality==='high'?1.55:.91)*renderScale;
    renderer.setDrawingBufferSize(innerWidth,innerHeight,pixelRatio);
    lensSize=Math.min(innerWidth,innerHeight)*.56;
    const resolution=Math.min(440,Math.max(1,Math.round(lensSize*pixelRatio*.8)));
    lens.setSize(resolution,resolution);
    mapBounds=$('minimap').getBoundingClientRect();
  }
  function tuneResolution(elapsed){
    frameTotal+=Math.min(elapsed,250);frameSamples++;
    if(frameTotal<1200||frameSamples<6)return;
    const mean=frameTotal/frameSamples;
    frameTotal=frameSamples=0;
    const scale=mean>23?Math.max(.68,renderScale-.12):mean<17.3?Math.min(1,renderScale+.04):renderScale;
    if(scale===renderScale)return;
    renderScale=scale;resize();
  }
  function apply(){
    renderer.shadowMap.enabled=settings.quality==='high';
    renderer.shadowMap.needsUpdate=true;
    for(const name of ['quality','volume','sensitivity'])$(name).value=settings[name];
    volume(mode==='playing'?settings.volume/100:0);
    resize();
  }
  async function lockAim(){
    if(lockPending||document.pointerLockElement===canvas||!canvas.requestPointerLock)return;
    lockPending=true;
    try {
      try {await canvas.requestPointerLock({unadjustedMovement:true});}
      catch(error){
        if(error.name!=='NotSupportedError'&&error.name!=='TypeError')throw error;
        if(mode==='playing'&&alive(game.player))await canvas.requestPointerLock();
      }
    }catch{lockUnavailable=true;}
    finally {lockPending=false;}
  }
  function releaseAim(){
    lock=false;
    if(document.pointerLockElement===canvas)document.exitPointerLock();
  }
  function clear(){
    keys.clear();freeMouse=null;primary.reset();aim=false;jump=false;pickup=false;commands=false;$('commands').hidden=true;
  }
  function resetClock(){
    before=performance.now();budget=frameTotal=frameSamples=0;
    fps.reset();fpsLabel.textContent='—';
  }
  function hideScores(){
    scoreboard.hidden=true;
    $('score-hint').hidden=false;
    $('score-title').textContent='战绩榜';
    $('overlay').before(scoreboard);
    $('overlay').classList.remove('result');
  }
  function prepareRound(){
    needsPaint=true;
    game=createMatch(variant.id,nextRound,spawnPreference[sideForRound(nextRound)]);
    observer=game.player;combat.reset();view.reset();
    renderer.shadowMap.needsUpdate=true;
  }
  function drawEntry(){
    const team=game.player.team;
    $('entry-objectives').textContent=game.sites.map(site=>floorLabel(site)+' '+site.call+' 点 '+site.name).join(' · ');
    $('start-label').textContent='第 '+nextRound+' 局 · '+sideName[team];
    drawSpawnChoices(entrySpawnButtons,team,spawnPreference[team]);
  }
  function message(value,duration=2.7){
    ui.messages.textContent=value;messageUntil=game.time+duration;
  }
  function begin(){
    mode='playing';clear();hideScores();prepareRound();
    spectatorId=null;mapManual=null;
    hitUntil=hitTextUntil=shade=messageUntil=hudAt=mapAt=0;
    resetClock();
    $('entry').hidden=true;$('overlay').hidden=true;$('hud').hidden=false;
    $('minimap').classList.remove('expanded');
    mapBounds=$('minimap').getBoundingClientRect();
    startAudio(settings.volume/100);lockAim();
    const attack=game.player.team==='unit';
    $('round-role').textContent='第 '+game.round+' 局 · '+sideName[game.player.team];
    $('round-role').className=attack?'blue':'rust';
    for(const [i,site] of game.sites.entries())siteStates[i].firstElementChild.textContent=site.call+' · '+floorLabel(site);
    $('advance-order').textContent=attack?'分路推进':'回原位警戒';
    $('objective-order').textContent=attack?'队友拆弹':'回防装置';
    message(attack?'在时限内拆除一楼和二楼的装置。':'分兵保卫一楼和二楼的装置。',4.4);
    drawHUD();drawMap();
  }
  function menu(){
    mode='menu';clear();releaseAim();volume(0);shade=0;ui.hurt.style.opacity=0;
    hideScores();
    $('mist').style.opacity=0;$('scope').hidden=true;
    $('overlay').hidden=true;$('hud').hidden=true;$('entry').hidden=false;$('respawn').hidden=true;
    prepareRound();drawEntry();$('start').focus();
  }
  function panel(type){
    mode=type;clear();releaseAim();volume(0);needsPaint=true;
    const ended=type!=='paused';
    $('respawn').hidden=true;
    $('overlay').hidden=false;$('settings').hidden=ended;$('panel-next').hidden=!ended;
    $('pause-controls').hidden=ended;
    if(type==='paused'){
      scoreboard.hidden=true;
      $('panel-title').textContent='行动暂停';
      $('panel-detail').textContent='未锁定时，在画面内移动鼠标也可转向。点击画面可重新锁定鼠标。';
      $('panel-main').textContent='继续行动';
    }else{
      nextRound=game.round+1;
      const nextSide=sideName[sideForRound(nextRound)];
      $('hud').hidden=true;$('mist').style.opacity=0;ui.hurt.style.opacity=0;
      $('overlay').classList.add('result');
      $('panel-title').textContent=sideName[game.winner]+'方获胜';
      $('panel-detail').textContent='第 '+game.round+' 局 · 你是'+sideName[game.player.team]+'方。'+game.endReason+'。';
      $('panel-main').textContent='下一局 · '+nextSide;
      $('panel-next').textContent='更换装置位置 · '+nextSide;
      $('result-scores').append(scoreboard);
      $('score-title').textContent='本局战绩';$('score-hint').hidden=true;
      scoreboard.hidden=false;drawScores();
    }
    $('panel-main').focus();
  }
  function resume(){
    mode='playing';clear();resetClock();$('overlay').hidden=true;startAudio(settings.volume/100);
    if(alive(game.player))lockAim();
    drawHUD();drawMap();
  }
  function chooseView(){
    if(alive(game.player))return game.player;
    const remaining=spectators();
    return remaining.find(a=>a.id===spectatorId)||remaining[0]||game.player;
  }
  function spectators(){
    const squad=game.actors.filter(a=>a.id&&a.team===game.player.team&&alive(a));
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
    const level=mapManual??levelOf(observer);
    mapManual=1-level;drawMap();
  }
  function drawMap(){
    const floor=mapManual??levelOf(observer);
    const site=game.sites.find(s=>levelOf(s)===floor);
    $('map-floor').textContent=floor===0?'1F 大厅':'2F 连桥';
    $('map-caption').textContent=site.call+' 点 · '+site.name+(site.secured?' · 已拆除':'');
    map.draw(game,observer,floor);
    if(!$('respawn').hidden)spawnMaps.forEach((layer,index)=>layer.draw(game,observer,index,true));
  }
  function rememberSpawn(team,index){
    spawnPreference[team]=index;saveSettings();
  }
  function pickSpawn(index){
    if(!selectSpawn(game,index))return;
    rememberSpawn(game.player.team,index);
    drawRespawn();drawMap();
  }
  function drawSpawnChoices(buttons,team,choice){
    const options=game.spawnOptions[team];
    for(const [i,b] of buttons.entries()){
      const option=options[i];
      b.querySelector('span').textContent=(levelOf(option)===0?'一楼':'二楼')+' · '+option.name;
      b.setAttribute('aria-pressed',String(choice===i));
    }
  }
  function drawRespawn(){
    const p=game.player;
    const waiting=mode==='playing'&&!alive(p);
    $('respawn').hidden=!waiting;
    if(!waiting)return;
    $('respawn-count').textContent=Math.max(0,Math.ceil(p.respawnAt-game.time))+' 秒';
    ui.spectate.textContent=(observer===p.killer?'击倒者视角':observer!==p?'队友 '+(observer.slot+1)+' 视角':'等待小队重整')
      +(spectators().length>1?' · ← / → 切换':'');
    drawSpawnChoices(spawnButtons,p.team,p.spawnChoice);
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
        name.textContent=a===game.player?'你':sideName[team]+' '+(a.slot+1);
        row.append(name);
        const ratio=(a.killCount/Math.max(1,a.deathCount)).toFixed(2);
        const status=active?'存活':game.status!=='playing'?'阵亡':'复活 '+Math.max(0,Math.ceil(a.respawnAt-game.time))+' 秒';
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
    for(const [i,site] of game.sites.entries()){
      const state=siteStates[i], threatened=p.team==='hostile'&&!site.secured&&site.hold>0;
      const status=site.secured?'已拆除':site.hold>0?(threatened?'敌方拆弹 ':'拆弹中 ')
        +Math.max(0,DEFUSE_TIME-site.hold).toFixed(1)+'秒':'待拆除';
      if(state.lastElementChild.textContent!==status)state.lastElementChild.textContent=status;
      state.classList.toggle('secured',site.secured);
      state.classList.toggle('urgent',threatened);
    }
    ui.health.textContent=Math.ceil(p.hp);
    const weapon=WEAPONS[p.weapon];
    ui.weapon.textContent=isAlive?(p.reloadAt?'换弹中':weapon.key+' · '+weapon.name):'观战';
    ui.rounds.textContent=isAlive?p.ammo[p.weapon].rounds:'—';
    ui.reserve.textContent=isAlive?' / '+p.ammo[p.weapon].reserve:'';
    const atBomb=nearbySite(game);
    const atKit=!atBomb&&nearbyMedkit(game);
    const atDoor=isAlive&&p.kit.wedge>0&&nearestDoor(game,p);
    ui.prompt.hidden=(!atBomb&&!atKit&&!atDoor)||(atBomb?.defuser===0&&atBomb.hold>0);
    ui.prompt.classList.toggle('medical',Boolean(atKit));
    promptMedical.hidden=!atKit;
    promptKey.textContent=atBomb||atKit?'E':'7';
    promptLabel.textContent=atBomb?atBomb.call+' 点 · 原地长按 '+DEFUSE_TIME+' 秒'
      :atKit?(p.hp<100?'医疗包 · 恢复 '+Math.min(40,100-p.hp)+' 点生命':'医疗包 · 生命已满'):'加固门洞';
    ui['mouse-hint'].hidden=!isAlive||lock;
    const hint=lockUnavailable?'窗口模式 · 在画面内移动鼠标转向':'点击画面锁定鼠标';
    if(ui['mouse-hint'].textContent!==hint)ui['mouse-hint'].textContent=hint;
    const active=game.sites.filter(site=>!site.secured&&site.hold>0);
    const progressSite=active.find(site=>site.defuser===p.id)||active[0];
    ui.defuse.hidden=!progressSite;
    if(progressSite){
      ui.progress.value=progressSite.hold;
      ui['defuse-label'].textContent=progressSite.call+' 点 · '+(progressSite.defuser===p.id?'正在拆弹':p.team==='unit'?'队友拆弹中':'进攻方正在拆弹')
        +' · '+Math.max(0,DEFUSE_TIME-progressSite.hold).toFixed(1)+' 秒';
    }
    drawRespawn();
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
    camera.getWorldDirection(facing);
    let prior=null;
    for(const [i,v] of game.sites.entries()){
      const {element,tag,label}=markers[i];
      element.hidden=v.secured;
      if(v.secured)continue;
      p3.set(v.x,v.y+.9,v.z);ray.copy(p3).sub(camera.position);
      const f=ray.dot(facing);
      p3.project(camera);
      let x=(p3.x+1)*innerWidth*.5,y=(1-p3.y)*innerHeight*.5;
      if(f<=.1||!Number.isFinite(x)){
        x=-ray.x*facing.z+ray.z*facing.x>0?innerWidth-55:55;
        y=innerHeight*.46;
      }
      x=clamp(x,72,innerWidth-72);y=clamp(y,innerHeight*.22,innerHeight*.73);
      if(mapBounds&&x<mapBounds.right+58&&y<mapBounds.bottom+16)x=mapBounds.right+58;
      if(prior&&Math.abs(x-prior.x)<114&&Math.abs(y-prior.y)<48)y=prior.y<innerHeight*.58?prior.y+49:prior.y-49;
      element.style.left=x+'px';element.style.top=y+'px';
      const meters=Math.ceil(distance(observer,v));
      if(tag.textContent!==v.call)tag.textContent=v.call;
      const caption=floorLabel(v)+(meters<=16?' '+v.name:'')+' · '+meters+'m';
      if(label.textContent!==caption)label.textContent=caption;
      prior={x,y};
    }
  }
  function events(){
    for(const e of game.events.splice(0)){
      combat.event(game,e);play(game,e,observer);
      if(e.type==='shot'&&e.actor===game.player&&e.hit){
        hitUntil=game.time+.14;hitTextUntil=game.time+.75;
        ui['hit-feedback'].textContent=regionName[e.region]+' · '+e.damage;
      }
      if(e.type==='hurt')shade=.68;
      if(e.type==='order')message(e.order==='advance'?(game.player.team==='unit'?'小队分路推进':'小队回原位警戒'):orders[e.order]);
      if(e.type==='notice')message(e.label,1.9);
      if(e.type==='medkit')message('医疗包 · 恢复 '+e.amount+' 点生命',2);
      if(e.type==='landing'&&alive(game.player))message('坠落受伤 · −'+e.impact+' 点生命',2);
      if(e.type==='defuseStart'&&game.player.team==='hostile')message('警报 · '+floorLabel(e.site)+' '+e.site.call+' 点正在被拆除',2.4);
      if(e.type==='defuseInterrupted'&&game.player.team==='unit')message(e.site.call+' 点拆弹中断 · '+e.reason,2.7);
      if(e.type==='siteSecured')message(e.site.call+' 点已拆除 · '+game.sites.filter(site=>!site.secured).length+' 处待拆',2.6);
      if(e.type==='equipment'&&e.actor===game.player){
        message(GADGETS[e.key].name+(e.key==='wedge'?'已加固门洞':e.key==='smoke'||e.key==='grenade'?'已投出':'已布置'),1.55);
      }
      if(e.type==='select')aim=false;
      if(e.type==='respawn'&&e.actor===game.player){
        clear();view.reset();spectatorId=null;shade=0;$('respawn').hidden=true;
        const spawn=game.spawnOptions[game.player.team][e.index];
        message(floorLabel(spawn)+' '+spawn.name+'已复活'+(lockUnavailable?'':' · 点击画面锁定鼠标'),2.6);
      }
      if(e.type==='down'){
        if(e.actor===game.player){clear();releaseAim();drawRespawn();drawMap();}
        else if(e.source===game.player)message(e.region==='head'?'命中头部 · 对手倒下':'对手倒下',1.3);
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
    const forward=Number(keys.has('KeyW'))-Number(keys.has('KeyS'));
    const side=Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
    const crouch=keys.has('ControlLeft')||keys.has('ControlRight');
    const sprint=(keys.has('ShiftLeft')||keys.has('ShiftRight'))&&!crouch&&Boolean(forward||side);
    if(sprint)aim=false;
    tick(game,dt,{
      forward,side,slow:aim,sprint,crouch,jump,
      fire:primary.consume()&&!commands,interact:keys.has('KeyE'),pickup,aim,
    });
    jump=false;pickup=false;observer=chooseView();events();
  }
  function renderView(scoped){
    renderer.render(scene,camera);
    if(!scoped)return;
    optic.position.copy(camera.position);optic.quaternion.copy(camera.quaternion);
    renderer.setRenderTarget(lens);renderer.render(scene,optic);renderer.setRenderTarget(null);
    renderer.autoClear=false;
    renderer.setViewport((innerWidth-lensSize)*.5,(innerHeight-lensSize)*.5,lensSize,lensSize);
    renderer.render(lensScene,camera);
    renderer.setViewport(0,0,innerWidth,innerHeight);
    renderer.autoClear=true;
  }
  function frame(now){
    requestAnimationFrame(frame);
    const menuMode=mode==='menu';
    // The title only drifts slowly. While paused or reading the change log,
    // repaint occasionally to pick up any images that have just loaded.
    if(mode!=='playing'&&!needsPaint&&frameIndex>2){
      const interval=menuMode&&!reduced&&!versions.open?1000/24:250;
      if(now-lastPaint<interval)return;
    }
    const elapsed=Math.max(0,now-before),dt=Math.min(.23,elapsed*.001);before=now;
    if(mode==='playing'){
      const rate=fps.sample(now);
      if(rate!==null)fpsLabel.textContent=String(rate);
      budget+=dt;
      while(budget>=1/60&&mode==='playing'){simulate(1/60);budget-=1/60;}
      tuneResolution(elapsed);
      if(renderer.shadowMap.enabled&&now-shadowAt>=50&&frameIndex-shadowFrame>=2){
        renderer.shadowMap.needsUpdate=true;shadowAt=now;shadowFrame=frameIndex;
      }
    }
    if(menuMode){
      const drift=reduced?0:Math.sin(now*.00018);
      camera.position.set(7.42+drift*.5,6.32,18.06);
      camera.lookAt(-3.7+drift*.75,4.28,-12);
    }else if(!alive(game.player)&&(observer===game.player.killer||observer===game.player)){
      chaseCamera(observer);
    }else{
      const a=observer, v=aimVector(a);
      view.update(a,mode==='playing'?dt:0,aim&&a===game.player);
      camera.position.set(a.x,a.y+view.lift,a.z);
      camera.lookAt(camera.position.x+v[0],camera.position.y+v[1],camera.position.z+v[2]);
    }
    const sniper=game.player.weapon===2;
    const zoom=alive(game.player)?view.zoom:0;
    const fov=69-zoom*(sniper?0:7);
    if(Math.abs(camera.fov-fov)>.1){camera.fov=fov;camera.updateProjectionMatrix();}
    tower.update(game,camera);combat.update(game,mode==='playing'?dt:0,!menuMode,observer,aim,zoom,view.landing,reduced);
    const scoped=mode==='playing'&&aim&&sniper&&alive(game.player);
    sunlight(camera,settings.quality==='high',!reduced,menuMode?now*.001:game.time);
    $('scope').hidden=!scoped;
    if(mode==='playing'){
      score(game,observer);
      camera.updateMatrixWorld();waypoint();
      shade=Math.max(0,shade-dt*1.8);ui.hurt.style.opacity=reduced?Math.min(shade,.29):shade;
      ui.crosshair.classList.toggle('hit',hitUntil>game.time);
      ui['hit-feedback'].hidden=hitTextUntil<=game.time||!alive(game.player);
      ui.crosshair.style.opacity=scoped?(hitUntil>game.time?1:0):1;
      ui.crosshair.style.setProperty('--spread',String(19+game.player.stride*1.8+game.player.recoil*3.4)+'px');
      const at=camera.position.toArray();
      $('mist').style.opacity=smokeOpacity(game,at,at)*.78;
      if(game.time-hudAt>.072){drawHUD();hudAt=game.time;}
      if(game.time-mapAt>.13){drawMap();mapAt=game.time;}
    }
    frameIndex++;
    renderView(scoped);needsPaint=false;lastPaint=now;
  }

  for(const [i,b] of entrySpawnButtons.entries())b.addEventListener('click',()=>{
    const team=game.player.team;
    rememberSpawn(team,i);
    drawSpawnChoices(entrySpawnButtons,team,i);
  });
  $('start').addEventListener('click',begin);
  $('pause').addEventListener('click',()=>panel('paused'));
  $('map-toggle').addEventListener('click',swingMap);
  $('map-switch').addEventListener('click',levelMap);
  for(const [i,b] of spawnButtons.entries())b.addEventListener('click',()=>pickSpawn(i));
  for(const [floor,layer] of spawnMaps.entries())layer.canvas.addEventListener('click',e=>{
    const index=layer.spawnAt(e,game.spawnOptions[game.player.team],floor);
    if(index!==-1)pickSpawn(index);
  });
  $('panel-menu').addEventListener('click',menu);
  $('panel-main').addEventListener('click',()=>mode==='paused'?resume():begin());
  $('panel-next').addEventListener('click',()=>{
    variant=VARIANTS[(VARIANTS.indexOf(variant)+1)%VARIANTS.length];
    begin();
  });
  document.addEventListener('pointerlockerror',()=>{if(!lock)lockUnavailable=true;});
  document.addEventListener('pointerlockchange',()=>{
    const locked=document.pointerLockElement===canvas;
    if(locked&&(mode!=='playing'||!alive(game.player))){releaseAim();return;}
    if(lock&&!locked&&mode==='playing')panel('paused');
    lock=locked;freeMouse=null;if(locked)lockUnavailable=false;
    ui['mouse-hint'].hidden=mode!=='playing'||!alive(game.player)||lock;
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
      if(/^Digit[12]$/.test(e.code))pickSpawn(Number(e.code.at(-1))-1);
      if(e.code==='ArrowRight')nextSpectator();
      if(e.code==='ArrowLeft')nextSpectator(-1);
      return;
    }
    if(e.code==='Space')jump=true;
    if(e.code==='KeyE')pickup=true;
    if(e.code==='KeyQ'){commands=!commands;$('commands').hidden=!commands;}
    if(e.code==='KeyM')swingMap();
    if(e.code==='KeyF')levelMap();
    if(e.code==='KeyR')reload(game);
    if(commands&&/^Digit[1-4]$/.test(e.code)){
      const objective=game.player.team==='unit'?'defuse':'protect';
      setOrder(game,['advance','follow','hold',objective][Number(e.code.at(-1))-1]);
      commands=false;$('commands').hidden=true;
    }else if(weaponKeys.has(e.code))selectWeapon(game,weaponKeys.get(e.code));
    else if(gadgetKeys.has(e.code))equip(game,gadgetKeys.get(e.code));
    events();drawHUD();
  });
  document.addEventListener('keyup',e=>{
    keys.delete(e.code);
    if(e.code==='Tab'&&mode==='playing')scoreboard.hidden=true;
  });
  canvas.addEventListener('mousedown',e=>{
    if(mode!=='playing'||!alive(game.player)||game.player.sprinting&&e.button===2)return;
    if(e.button===0){
      if(!lock&&!e.altKey&&!lockUnavailable){lockAim();return;}
      if(!commands)primary.press();
    }
    if(e.button===2){
      e.preventDefault();
      aim=game.player.weapon===2?!aim:true;
      $('scope').hidden=!(aim&&game.player.weapon===2);
    }
  });
  function releaseButton(e){
    if(e.button===0)primary.release();
    if(e.button===2&&game.player.weapon!==2)aim=false;
  }
  document.addEventListener('pointerup',releaseButton,true);
  document.addEventListener('mouseup',releaseButton,true);
  document.addEventListener('pointercancel',()=>{primary.reset();aim=false;},true);
  document.addEventListener('contextmenu',e=>{if(mode==='playing')e.preventDefault();},true);
  document.addEventListener('mousemove',e=>{
    const p=game.player;
    if(mode!=='playing'||!alive(p)||(!lock&&e.target!==canvas&&!e.altKey)){
      freeMouse=null;return;
    }
    if(!(e.buttons&1))primary.release();
    if(p.weapon!==2&&!(e.buttons&2))aim=false;
    const s=.00202*settings.sensitivity/100*(aim?.7:1);
    const dx=lock?(e.movementX||0):freeMouse?e.clientX-freeMouse.x:0;
    const dy=lock?(e.movementY||0):freeMouse?e.clientY-freeMouse.y:0;
    freeMouse=lock?null:{x:e.clientX,y:e.clientY};
    p.yaw+=dx*s;p.pitch=clamp(p.pitch-dy*s,-1.38,1.38);
  },{passive:true});
  for(const key of ['quality','volume','sensitivity'])$(key).addEventListener('input',()=>{
    settings[key]=key==='quality'?$(key).value:Number($(key).value);
    if(key==='quality'){renderScale=1;frameTotal=frameSamples=0;apply();}
    if(key==='volume'&&mode==='playing')volume(settings.volume/100);
    saveSettings();
  });
  drawEntry();apply();$('start').disabled=false;
  ui.progress.max=DEFUSE_TIME;
  $('support').textContent='进攻方 '+RESPAWN_TIME.unit+' 秒复活，防守方 '+RESPAWN_TIME.hostile+' 秒复活。';
  requestAnimationFrame(frame);
}

function createMap(canvas){
  const ctx=canvas.getContext('2d');
  const inset=12,scale=Math.min((canvas.width-2*inset)/(BOUNDS.x2-BOUNDS.x1),(canvas.height-2*inset)/(BOUNDS.z2-BOUNDS.z1));
  const x=v=>canvas.width*.5+v*scale;
  const y=v=>inset+(v-BOUNDS.z1)*scale;
  const panes=SOLIDS.filter(b=>b.kind==='glass');
  function rect(c,xx,zz,w,d){c.fillRect(x(xx-w*.5),y(zz-d*.5),w*scale,d*scale);}
  const bases=[0,1].map(level=>{
    const c=document.createElement('canvas');c.width=canvas.width;c.height=canvas.height;
    const b=c.getContext('2d');
    b.fillStyle='#0b171d';b.fillRect(0,0,c.width,c.height);
    b.fillStyle='#273942';
    for(const r of level?SLABS:[BOUNDS])rect(b,(r.x1+r.x2)/2,(r.z1+r.z2)/2,r.x2-r.x1,r.z2-r.z1);
    b.fillStyle='#61737a';
    const height=level*UPPER;
    for(const r of SOLIDS)if(r.kind!=='glass'&&r.y<=height+.5&&r.y+r.h>height+.33)rect(b,r.x,r.z,Math.max(.49,r.w),Math.max(.49,r.d));
    return c;
  });
  function dot(a,r,color){
    ctx.beginPath();ctx.arc(x(a.x),y(a.z),r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
  }
  return {canvas,spawnAt(event,options,level){
    const r=canvas.getBoundingClientRect();
    const px=(event.clientX-r.left)*canvas.width/r.width,py=(event.clientY-r.top)*canvas.height/r.height;
    let best=-1,radius=14;
    for(const [i,p] of options.entries()){
      const d=Math.hypot(px-x(p.x),py-y(p.z));
      if(levelOf(p)===level&&d<radius){best=i;radius=d;}
    }
    return best;
  },draw(game,observer,level,showRoster=false){
    ctx.drawImage(bases[level],0,0);
    ctx.fillStyle='#6a9fa9';
    for(const pane of panes)if(levelOf(pane)===level&&!game.brokenGlass.has(pane))
      rect(ctx,pane.x,pane.z,Math.max(.36,pane.w),Math.max(.36,pane.d));
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 12px system-ui,sans-serif';
    for(const r of ROUTES){
      const p={x:(r.x1+r.x2)/2,z:(r.z1+r.z2)/2};
      ctx.fillStyle='#39616c';rect(ctx,p.x,p.z,r.x2-r.x1,r.z2-r.z1);
      ctx.fillStyle='#dcf1f4';ctx.fillText(r.tag,x(p.x),y(p.z));
    }
    for(const site of game.sites){
      if(levelOf(site)!==level)continue;
      dot(site,9,site.secured?'#83cbac':site.hold>0?'#ff997d':'#efc88c');ctx.fillStyle='#142026';
      ctx.fillText(site.secured?'✓':site.call,x(site.x),y(site.z));
    }
    for(const kit of game.medkits)if(!kit.used&&levelOf(kit)===level){
      const px=Math.round(x(kit.x)),py=Math.round(y(kit.z));
      ctx.fillStyle='#fff1ed';ctx.fillRect(px-5,py-5,10,10);
      ctx.fillStyle=medicalRed;ctx.fillRect(px-4,py-1,8,2);ctx.fillRect(px-1,py-4,2,8);
    }
    for(const fog of game.smokes)if((fog.y>=UPPER*.58?1:0)===level)dot(fog,fog.radius*scale,'#a8c1ca56');
    for(const w of game.wedges)if((w.y>=UPPER*.58?1:0)===level){
      ctx.fillStyle=w.owner.team==='unit'?'#83e2d2':'#ff9c73';rect(ctx,w.x,w.z,Math.max(.7,w.w),Math.max(.7,w.d));
    }
    for(const d of game.devices)if(d.owner.team===game.player.team&&(d.key==='decoy'||d.key==='trip')&&(d.y>=UPPER*.58?1:0)===level)
      dot(d,2.7,d.key==='decoy'?'#f2b882':'#df7c70');
    for(const a of game.actors){
      if(levelOf(a)!==level)continue;
      if(showRoster){
        const standing=alive(a), color=a.team==='unit'?'#93dcee':'#efa184';
        dot(a,6.1,standing?color:'#25343c');
        ctx.fillStyle=standing?'#10212b':color;
        ctx.font='700 9px system-ui,sans-serif';
        ctx.fillText(standing?String(a.slot+1):'×',x(a.x),y(a.z));
        continue;
      }
      if(!alive(a)||a===observer)continue;
      if(a.team!==game.player.team&&(a.shootAt<game.time-.38||distance(a,observer)>23))continue;
      dot(a,2.75,a.team==='unit'?'#93dcee':'#efa184');
    }
    if(showRoster){
      ctx.font='bold 11px system-ui,sans-serif';
      for(const [i,p] of game.spawnOptions[game.player.team].entries()){
        if(levelOf(p)!==level)continue;
        const choice=game.player.spawnChoice===i;
        dot(p,11,choice?'#fff1b7':'#192d38');
        ctx.strokeStyle='#f3c879';ctx.lineWidth=choice?2:1;ctx.stroke();
        ctx.fillStyle=choice?'#17222b':'#ffd694';ctx.fillText(i+1,x(p.x),y(p.z));
      }
    }else if(levelOf(observer)===level){
      ctx.save();ctx.translate(x(observer.x),y(observer.z));ctx.rotate(observer.yaw);
      ctx.fillStyle='#ffffff';ctx.beginPath();ctx.moveTo(0,-6);ctx.lineTo(4,4);ctx.lineTo(-4,4);ctx.closePath();ctx.fill();ctx.restore();
    }
  }};
}
