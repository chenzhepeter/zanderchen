import { UPPER, DEFUSE_TIME } from './tower.js';
import * as towerMap from './tower.js';
import * as portMap from './port.js';
import { buildPort } from './port-scene.js';
import * as cruiseMap from './cruise.js';
import { buildCruise } from './cruise-scene.js';
import * as castleMap from './castle.js';
import { buildCastle } from './castle-scene.js';
import * as metroMap from './metro.js';
import { buildMetro } from './metro-scene.js';
import { districts } from './districts.js';
import { buildDistrict } from './district-scene.js';
import polar from './polar.js';
import { mall } from './mall.js';
import { buildGalleria } from './mall-atrium.js';
import { controlPanel, controlColor, controlLabel } from './control-view.js';
import { createConquest, createControl, routeBetween } from './match.js';
import { CONQUEST_TIME, INITIAL_TICKETS, TEAM_SIZE } from './conquest.js';
import { CONTROL_INTERVAL, CONTROL_POINT_COUNT, CONTROL_TIME, inControl } from './control.js';
import { flagFixtures, flagPanel, teamLabel, flagColor, teamStanding } from './flag-view.js';
import { setupPlan, drawRelief, drawClimbs } from './polar-plan.js';
import { randomOpening, roundSeries, savedSpawnChoice, scenePicker } from './rounds.js';
import { roundPoints } from './leaderboard.js';
import { scoreView } from './score-view.js';
import { OPENING_SPAWNS, PREP_TIME, RESPAWN_TIME, WEAPONS, alive, aimVector, clamp, createMatch, distance, equip, nearbyAmmoPack, nearbyMedkit, nearbySite, packGain, rayWorld, reload, selectSpawn, selectWeapon, tick } from './match.js';
import { GADGETS, TRAP_HITS_REQUIRED, nearestDoor, preparationAllows } from './equipment.js';
import { buildTower } from './scenery.js';
import { skylight } from './skylight.js';
import { combatVisuals, mistOpacity } from './presentation.js';
import { nameplates } from './nameplates.js';
import { play, score, startAudio, volume } from './audio.js';
import { profiles, scopeFov, pixelDensity, resolutionControl, gpuTimer, performancePanel } from './graphics.js';
import { mouseCapture, mouseLook } from './mouse-look.js';
import { defuseNotice, defuseProgress, defuseSeconds, displayMotion, firstPersonView, frameCounter, minimapLayer, primaryButton } from './view-state.js';

const T=globalThis.THREE;
const $=name=>document.getElementById(name);
const settingKey='lockdown-settings-v1';
const defaults={quality:'balanced',adaptive:true,volume:65,sensitivity:100};
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const sideName={unit:'进攻',hostile:'防守'};
const regionName={head:'头部',chest:'胸部',abdomen:'腹部',arm:'手臂',leg:'腿部',foot:'脚部'};
const medicalRed='#d7223a';
const levelOf=a=>a.y>=UPPER*.58?1:0;
function supplyLabel({amount,items}){
  const parts=[];
  if(amount)parts.push('备弹 +'+amount);
  if(items.length)parts.push(items.map(key=>GADGETS[key].name).join('、')+(items.length>1?' 各 +1':' +1'));
  return parts.join(' · ');
}
const secondsLeft=time=>Math.max(0,Math.ceil(time-1e-6));
function clockLabel(time){
  const seconds=secondsLeft(time);
  return String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
}
const weaponKeys=new Map(WEAPONS.map((w,i)=>['Digit'+w.key,i]));
const gadgetKeys=new Map(Object.entries(GADGETS).map(([id,item])=>[(id==='grenade'?'Key':'Digit')+item.key,id]));
let settings={...defaults};
const locations={
  tower:{name:'中心大厦',map:towerMap,floors:['一楼','二楼'],areas:['大厅','连桥']},
  port:{name:'潮汐港',map:portMap,floors:['地面','上层'],areas:['堆场','栈桥']},
  cruise:{name:'星澜号',map:cruiseMap,floors:['主甲板','上层'],areas:['泳池','廊桥']},
  castle:{name:'雾杉堡',map:castleMap,floors:['一楼','二楼'],areas:['庭院','主堡']},
  metro:{name:'回声站',map:metroMap,floors:['B2 站台','B1 站厅'],areas:['站台','站厅']},
  park:{map:districts.park,name:districts.park.name,floors:['地面','上层'],areas:['游园路','栈桥'],view:[25.4,9,39.6,56,6.8,6.2]},
  observatory:{map:districts.observatory,name:districts.observatory.name,floors:['下层','上层'],areas:['山脊','观测环'],view:[13,16,3,58,12,10.3]},
  hospital:{map:districts.hospital,name:districts.hospital.name,floors:['一楼','二楼'],areas:['庭院','空桥'],view:[51.6,6.8,35.7,44,3.5,21]},
  power:{map:districts.power,name:districts.power.name,floors:['地面','上层'],areas:['机厅','行车桥'],view:[51,8.4,30.5,74,5,22]},
  polar:{map:polar,name:polar.name,floors:['雪原'],areas:['雪原'],view:[110.5,11,81,76,3.4,68]},
  mall:{map:mall,name:mall.name,floors:['1F','2F'],areas:['中庭','回廊'],view:[66,5.45,58,59,8.1,42]},
};
const teamModes={polar:'conquest',mall:'control'};
let locationId='tower',manualSelection=null,defuseLocation='tower';
const preferences=Object.fromEntries(Object.keys(locations).map(id=>[id,{unit:0,hostile:0}]));
try {
  const saved=JSON.parse(localStorage.getItem(settingKey));
  if(Object.hasOwn(profiles,saved?.quality))settings.quality=saved.quality;
  if(saved?.adaptive===false)settings.adaptive=false;
  if(Number.isFinite(saved?.volume))settings.volume=clamp(saved.volume,0,100);
  if(Number.isFinite(saved?.sensitivity))settings.sensitivity=clamp(saved.sensitivity,35,165);
  if(Object.hasOwn(locations,saved?.locationId)&&!teamModes[saved.locationId])locationId=saved.locationId;
  for(const id of Object.keys(locations))for(const team of ['unit','hostile'])
    preferences[id][team]=savedSpawnChoice(saved,id,team);
}catch{ /* Browser storage is optional. */ }
// A shared map link opens its preview without changing saved spawn choices.
const requestedScene=new URLSearchParams(location.search).get('scene');
defuseLocation=locationId;
if(Object.hasOwn(locations,requestedScene))locationId=requestedScene;
function saveSettings(){
  try{localStorage.setItem(settingKey,JSON.stringify({...settings,locationId:manualSelection?.locationId??(teamModes[locationId]?defuseLocation:locationId),
    ...Object.fromEntries(Object.entries(preferences).map(([id,value])=>[id==='tower'?'spawnPreference':id+'SpawnPreference',value])),
    spawnLayout:5}));}catch{ /* Browser storage is optional. */ }
}

const versions=$('versions');
const results=scoreView();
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

function createRenderer(canvas,profile){
  const r=new T.WebGLRenderer({canvas,antialias:profile.aa,powerPreference:'high-performance'});
  r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.14;
  r.shadowMap.type=T.PCFShadowMap;r.shadowMap.autoUpdate=false;
  r.info.autoReset=false;
  return r;
}

let renderer;
try {renderer=createRenderer($('view'),profiles[settings.quality]);}
catch(error){
  console.error('WebGL 初始化失败',error);
  $('support').dataset.error='无法启动 WebGL 2。请启用浏览器硬件加速，或更换支持 WebGL 2 的桌面浏览器。';
}
if(renderer)boot();

function boot(){
  let profile=profiles[settings.quality],gpu=gpuTimer(renderer);
  const camera=new T.PerspectiveCamera(69,1,.065,140);
  // Only the active world is submitted. The static sets are built on
  // first visit and share the camera and all animated match objects.
  const worlds=new Map(),battle=new T.Group();
  function activate(id){
    if(!worlds.has(id)){
      const scene=new T.Scene();
      const build=({tower:buildTower,port:buildPort,cruise:buildCruise,metro:buildMetro,castle:buildCastle,mall:buildGalleria})[id]??buildDistrict;
      const environment=build(scene,renderer,locations[id].map);
      worlds.set(id,{scene,environment,sunlight:id==='tower'?skylight(scene):null,
        flags:id==='polar'?flagFixtures(scene,polar):null});
    }
    const world=worlds.get(id);
    camera.far=id==='polar'?265:140;
    camera.updateProjectionMatrix();
    world.scene.add(camera,battle);
    renderer.shadowMap.enabled=profile.shadows;
    canvasLabel(id);
    return world;
  }
  function canvasLabel(id){
    // Crop the empty margins on the long station plan at the source.
    // Cached projections and click selection both use these canvas sizes.
    const station=id==='metro',castle=id==='castle';
    const bounds=teamModes[id]?locations[id].map.BOUNDS:districts[id]?.BOUNDS;
    const chartHeight=canvas=>Math.ceil((canvas.width-24)*bounds.z2/bounds.x2)+24;
    $('minimap').classList.toggle('station',station||castle||!!bounds);
    $('map').height=bounds?chartHeight($('map')):station?140:castle?184:265;
    $('view').setAttribute('aria-label','突击计划 · '+locations[id].name+' 3D 游戏画面');
    $('panel-location').textContent=locations[id].name;
    $('map-switch').hidden=id==='polar';
    spawnCanvases[0].width=id==='polar'?560:310;
    spawnCanvases[1].parentElement.hidden=id==='polar';
    for(const layer of spawnCanvases)layer.height=bounds?chartHeight(layer):station?154:castle?203:282;
  }
  const spawnCanvases=[$('spawn-map-1'),$('spawn-map-2')];
  let series=roundSeries();
  const teamRounds={polar:{round:1,side:'unit'},mall:{round:1,side:'unit'}};
  const flagsUI=flagPanel();
  const controlUI=controlPanel();
  const previewPlan=setupPlan();
  function shuffle(){
    const previous=manualSelection?{mapId:locationId,...series.plan(locationId)}:null;
    // Preserve manual rotation, including unfinished pairs on other maps.
    manualSelection??={locationId,series};
    const opening=randomOpening(id=>locations[id].map.VARIANTS,previous);
    locationId=opening.mapId;
    series=roundSeries(opening);
  }
  // Draw before building a world so the default preview only loads one map.
  if(!Object.hasOwn(locations,requestedScene))shuffle();
  let world=activate(locationId);
  camera.layers.enable(1); // decorative details
  const combat=combatVisuals(battle,camera);
  const names=nameplates($('nameplates'),combat);
  let canvas=$('view');
  const keys=new Set(),scoreboard=$('scoreboard');
  const motion=displayMotion(),qualityControl=resolutionControl();
  const performanceUI=performancePanel($('performance'));
  const options={camera,scoped:false,reduced,dynamicShadows:profile.dynamicShadows};
  const hudNames=['timer','prep-hint','allies','hostiles','crosshair','hit-feedback','defuse','defuse-label','progress',
    'health','weapon','rounds','reserve','prompt','mouse-hint','spectate','messages','hurt'];
  const ui=Object.fromEntries(hudNames.map(name=>[name,$(name)]));
  const promptKey=ui.prompt.querySelector('kbd'), promptLabel=ui.prompt.querySelector('span');
  const promptMedical=$('prompt-medical'),promptAmmo=$('prompt-ammo');
  const maps=new Map(),mapFloor=minimapLayer();
  function charts(){
    if(!maps.has(game.map))maps.set(game.map,[$('map'),...spawnCanvases.slice(0,game.flags?1:2)].map(c=>createMap(c,game.map)));
    return maps.get(game.map);
  }
  const siteStates=Array.from($('site-states').children);
  const markers=Array.from(document.querySelectorAll('.objective'),element=>({element,tag:element.querySelector('b'),label:element.querySelector('span')}));
  const p3=new T.Vector3(), ray=new T.Vector3(), facing=new T.Vector3();
  const sideButtons=$('side-picker').querySelectorAll('[data-side]');
  const gateButtons=$('mall-gates').querySelectorAll('button');
  const modeButtons=$('mode-picker').querySelectorAll('[data-mode]');
  const spawnChoices=$('spawn-choices');
  function newRound(){
    const {layout,round,side}=teamRounds[locationId]??series.plan(locationId);
    const spawn=preferences[locationId][side];
    const match=locationId==='mall'?createControl(round,spawn,{playerSide:side})
      :locationId==='polar'?createConquest(round,spawn,{playerSide:side})
      :createMatch(locations[locationId].map.VARIANTS[layout].id,round,spawn,{playerSide:side});
    renderSpawns(match);
    return match;
  }
  function renderSpawns(match){
    const conquest=!!match.flags,spawns=match.spawnOptions[match.player.team];
    const forward=conquest&&spawns.includes(match.forwardFlag.spawn);
    for(const [level,layer] of spawnCanvases.entries()){
      if(conquest&&level)continue;
      const ids=spawns.flatMap((s,i)=>conquest||levelOf(s)===level?[i+1]:[]);
      const label=(conquest?'雪原全图':locations[match.mapId].floors[level])+(ids.length?' · 复活点 '+ids.join(' / '):' · 经楼梯抵达')
        +(conquest?'　▲ 狙击岩台　↟ 外梯':'');
      layer.previousElementSibling.textContent=label;
      layer.setAttribute('aria-label',label+' 与全员位置');
    }
    spawnChoices.replaceChildren(...spawns.map((option,i)=>{
      const b=document.createElement('button'),key=document.createElement('kbd'),name=document.createElement('span');
      b.type='button';b.dataset.spawn=i;
      key.textContent=i+1;
      name.textContent=conquest?option.name:locations[match.mapId].floors[levelOf(option)]+' · '+option.name;
      b.setAttribute('aria-keyshortcuts',String(i+1));
      b.addEventListener('click',()=>pickSpawn(i));
      b.append(key,name);
      return b;
    }));
    $('spawn-note').textContent='点击金色方框或按 1–'+spawns.length+' 选点。'+(match.activePoint?'亮圈为当前控制点，默认沿用上次的入口。':
      !conquest?'默认沿用上次的编号。':
      forward?'已占领 E 点，3 号复活点在中央站 2F。失守后回到原营地。':'占领中央站 1F 的 E 点可解锁 2F 复活点。');
  }
  let game=newRound(), mode='menu', observer=game.player, spectatorId=null;
  const awaitingAttack=()=>game.prepRemaining>0&&game.player.team==='unit';
  const floorLabel=a=>game.mapId==='tower'?(levelOf(a)+1)+'F':locations[game.mapId].floors[levelOf(a)];
  const primary=primaryButton(),view=firstPersonView(reduced),fps=frameCounter();
  const fpsLabel=$('fps');
  const mouse=mouseLook(),capture=mouseCapture();
  let lock=false,aim=false,jump=false,pickup=false,mapBounds=null,scopedFov=0;
  let needsPaint=true,lastPaint=-Infinity;
  let renderScale=1;
  let before=performance.now(),budget=0,hitUntil=0,hitTextUntil=0,shade=0,messageUntil=0,hudAt=0,mapAt=0,frameIndex=0;

  function sizeBuffer(){
    const ratio=pixelDensity(profile,innerWidth,innerHeight,devicePixelRatio,renderScale);
    if(canvas.width!==Math.floor(innerWidth*ratio)||canvas.height!==Math.floor(innerHeight*ratio)
        ||renderer.getPixelRatio()!==ratio)renderer.setDrawingBufferSize(innerWidth,innerHeight,ratio);
  }
  function resize(){
    mouse.resize(innerWidth,innerHeight);
    needsPaint=true;
    camera.aspect=innerWidth/Math.max(1,innerHeight);camera.updateProjectionMatrix();
    sizeBuffer();
    scopedFov=scopeFov(innerWidth,innerHeight);
    mapBounds=$('minimap').getBoundingClientRect();
  }
  function tuneResolution(elapsed,logic,gpuMs){
    if(profile.key==='ultra'&&!settings.adaptive)return;
    const scale=qualityControl.step(profile,renderScale,elapsed,logic,gpuMs);
    if(scale!==renderScale){renderScale=scale;sizeBuffer();}
  }
  // Native MSAA is a context attribute. Only crossing the AA boundary while
  // paused needs a new canvas. Keep the scene, poses and match exactly intact.
  function changeContext(nextProfile){
    const replacement=canvas.cloneNode(false);
    let next;
    try {next=createRenderer(replacement,nextProfile);}
    catch {return false;}
    gpu.reset();
    const resources=new Set();
    for(const {scene} of worlds.values())scene.traverse(o=>{
      if(o.geometry)resources.add(o.geometry);
      if(o.isInstancedMesh)resources.add(o);
      if(o.skeleton?.boneTexture)resources.add(o.skeleton.boneTexture);
      if(o.material){
        resources.add(o.material);
        for(const v of Object.values(o.material))if(v?.isTexture)resources.add(v);
      }
    });
    for(const res of resources)res.dispose();
    for(const w of worlds.values())w.environment.rebind(next);
    renderer.dispose();renderer.forceContextLoss();
    renderer=next;gpu=gpuTimer(renderer);
    canvas.removeEventListener('mousedown',pressButton);
    canvas.replaceWith(replacement);canvas=replacement;
    canvas.addEventListener('mousedown',pressButton);
    return true;
  }
  function apply(){
    const next=profiles[settings.quality];
    if(next.aa!==profile.aa&&!changeContext(next)){
      settings.quality=profile.key;
      $('panel-detail').textContent='当前浏览器无法切换抗锯齿，已保留原画质。';
    }
    profile=profiles[settings.quality];
    options.dynamicShadows=profile.dynamicShadows;
    $('adaptive-control').hidden=profile.key!=='ultra';
    $('adaptive').checked=settings.adaptive;
    for(const name of ['quality','volume','sensitivity'])$(name).value=settings[name];
    volume(mode==='playing'?settings.volume/100:0);
    renderScale=1;qualityControl.reset();resize();
  }
  function toggleStatistics(enabled){
    $('statistics').checked=enabled;
    $('performance').hidden=!enabled;
    performanceUI.reset();
  }
  function lockAim(retry=false){
    if(document.pointerLockElement!==canvas)capture.request(canvas,retry);
  }
  function canRelock(){
    return !lock&&!!canvas.requestPointerLock&&!capture.manual;
  }
  function releaseAim(){
    lock=false;
    capture.reset();
    if(document.pointerLockElement===canvas)document.exitPointerLock();
  }
  function clear(keepDefuse=false){
    // Keyup still runs in the pause menu. Preserve only a continuous hold.
    const held=keepDefuse&&game.defuseIntent&&keys.has('KeyE');
    keys.clear();mouse.reset();primary.reset();aim=false;jump=false;pickup=false;
    if(held)keys.add('KeyE');
    names.hide();
  }
  function resetClock(){
    before=performance.now();budget=0;motion.reset();qualityControl.reset();
    performanceUI.reset();gpu.reset();
    fps.reset();fpsLabel.textContent='—';
  }
  function hideScores(){
    scoreboard.hidden=true;
    $('result-sites').replaceChildren();
    $('score-hint').hidden=false;
    $('score-title').textContent='战绩榜';
    results.reset();
    $('overlay').classList.remove('result');
  }
  function prepareRound(){
    needsPaint=true;
    if(game.mapId!==locationId)world=activate(locationId);
    game=newRound();
    observer=game.player;combat.reset();view.reset();
    motion.reset();
  }
  function restoreManual(){
    if(!manualSelection)return;
    locationId=manualSelection.locationId;
    series=manualSelection.series;
    manualSelection=null;
  }
  const highlight=scenePicker($('entry'),(id,direction)=>{
    if(mode!=='menu'||teamModes[locationId]||(!manualSelection&&locationId===id))return;
    if(id==='random')shuffle();
    else{
      restoreManual();
      locationId=id;
      saveSettings();
    }
    prepareRound();drawEntry();
    if(!reduced&&direction){
      canvas.animate([{transform:'translateX('+direction*8+'%)',opacity:.28},{transform:'none',opacity:1}],
        {duration:360,easing:'cubic-bezier(.15,.75,.25,1)'});
    }
  });
  for(const b of modeButtons)b.addEventListener('click',()=>{
    if(mode!=='menu'||b.dataset.mode===(teamModes[locationId]??'defuse'))return;
    if(!teamModes[locationId])defuseLocation=locationId;
    locationId=Object.keys(teamModes).find(id=>teamModes[id]===b.dataset.mode)??defuseLocation;
    prepareRound();drawEntry();
  });
  function drawEntry(){
    const selected=game.mode??'defuse',teams=selected!=='defuse',conquest=selected==='conquest',control=selected==='control';
    results.setMode(selected);
    $('game').classList.toggle('conquest',conquest);
    $('game').classList.toggle('control',control);
    for(const b of modeButtons)b.setAttribute('aria-pressed',String(b.dataset.mode===selected));
    for(const id of ['scene-picker','scene-hint','interact-hint','entry-objectives','entry-opening'])$(id).hidden=teams;
    $('polar-brief').hidden=!conquest;
    $('mall-brief').hidden=!control;
    $('mall-gates').hidden=!control;
    for(const b of sideButtons){
      const team=b.dataset.side;
      const label=teams?teamLabel[team]:sideName[team];
      b.setAttribute('aria-label',label);
      b.querySelector('b').textContent=label;
      b.querySelector('span').textContent=teams?(team==='unit'?'西侧出发':'东侧出发')
        :(team==='unit'?'拆除两处装置':'守住至少一处');
      b.setAttribute('aria-pressed',String(team===game.player.team));
      b.disabled=!teams&&game.round>1;
    }
    if(teams){
      $('entry').dataset.location=locationId;
      $('side-label').textContent='选择队伍';
      $('entry-progress').textContent='双方同时出发 · 阵亡后 5 秒复活';
      $('start-label').textContent='进入'+game.map.name+' · '+teamLabel[game.player.team];
    }
    if(control){
      const gates=game.spawnOptions[game.player.team];
      gateButtons.forEach((b,i)=>{
        b.textContent=(i+1)+'　'+gates[i].name;
        b.setAttribute('aria-pressed',String(i===game.player.spawnChoice));
      });
      for(const label of $('mall-brief').querySelectorAll('.mall-floors b')){
        label.textContent=game.points.length/2+' 选 '+CONTROL_POINT_COUNT/2;
      }
      $('mode-intro').textContent='每 '+CONTROL_INTERVAL+' 秒换点。同层圈内只有一队时，每秒得 1 分。双方争夺或无人时暂停计分。';
      $('support').textContent='每局 '+CONTROL_TIME/60+' 分钟，随机抽取 '+CONTROL_POINT_COUNT+' 个不同的控制点。总分高者获胜。';
      return;
    }
    if(conquest){
      previewPlan(game);
      $('mode-intro').textContent='每队 '+INITIAL_TICKETS+' 兵力，阵亡一人扣 1。先归零的一方落败，'+CONQUEST_TIME/60+' 分钟后兵力多的一方获胜。';
      $('support').textContent='五旗封锁下全员阵亡，兵力归零。时间到时兵力相同则平局。';
      return;
    }
    $('mode-intro').textContent='9 张地图 · 每局 3 分钟，结束后换边。同一布局攻守各打一局，再更换点位。';
    $('support').textContent='防守方开局有 '+PREP_TIME+' 秒布防。进攻方 '+RESPAWN_TIME.unit+' 秒复活，防守方 '+RESPAWN_TIME.hostile+' 秒复活。';
    const random=!!manualSelection;
    highlight(random?'random':locationId);
    const {round,side,layout,completed}=series.plan(locationId);
    const mapName=locations[locationId].name;
    const layoutInfo=['布局 '+(layout+1)+' / '+game.map.VARIANTS.length];
    if(random||districts[locationId])layoutInfo.unshift(mapName);
    if(game.map===metroMap||game.map===castleMap||districts[locationId])layoutInfo.push(game.variant.name);
    $('entry-layout').textContent=layoutInfo.join(' · ');
    for(const site of game.sites)$('entry-'+site.call).textContent=floorLabel(site)+' '+site.call+' 点 · '+site.name;
    $('side-label').textContent=round===1?'首局选边':'本局阵营 · 自动换边';
    $('entry-progress').textContent=completed?'本布局已完成 '+sideName[completed]+' · 1 / 2':'本布局攻守进度 0 / 2';
    $('reroll').hidden=!random;
    $('restore-selection').hidden=!random;
    $('start-label').textContent=random?'进入随机游戏':'进入'+mapName+' · 第 '+round+' 局'+sideName[side];
    $('entry-starts').textContent=OPENING_SPAWNS[game.mapId][side].map(index=>{
      const point=game.spawnOptions[side][index];
      return floorLabel(point)+' '+point.name;
    }).join(' · ');
  }
  function message(value,duration=2.7){
    ui.messages.textContent=value;messageUntil=game.time+duration;
  }
  function begin(){
    mode='playing';clear();hideScores();prepareRound();
    spectatorId=null;
    hitUntil=hitTextUntil=shade=messageUntil=hudAt=mapAt=0;
    resetClock();
    $('entry').hidden=true;$('overlay').hidden=true;$('hud').hidden=false;
    $('minimap').classList.remove('expanded');
    lockAim();startAudio(settings.volume/100);
    const attack=game.player.team==='unit';
    const conquest=game.mode==='conquest',control=game.mode==='control',teams=conquest||control;
    flagsUI.begin(game,markers);
    controlUI.begin(game,markers[0]);
    ui.progress.max=conquest?1:DEFUSE_TIME;
    $('panel-mode').textContent=control?'5V5 控制点':conquest?TEAM_SIZE+'V'+TEAM_SIZE+' 夺旗':'5V5 拆弹';
    for(const team of ['unit','hostile']){
      const name=teams?teamLabel[team]:sideName[team]+'方';
      $(team+'-scores').parentElement.caption.textContent=name;
      $(team+'-scores').parentElement.tHead.rows[0].cells[6].textContent=control?'占点 / 复活':'状态';
      $(team+'-profiles').previousElementSibling.textContent=name;
      $(team+'-label').textContent=control?name:conquest?name+' · 兵力':team==='unit'?'进攻':'守方';
    }
    document.querySelector('.map-legend .blue').textContent=teams?'蓝队 · 西侧':'蓝色 · 进攻';
    document.querySelector('.map-legend .rust').textContent=teams?'橙队 · 东侧':'橙色 · 防守';
    ui['prep-hint'].firstElementChild.textContent=attack?'进攻待命':'防守准备';
    ui['prep-hint'].lastElementChild.textContent=attack?'累计命中雷体 '+TRAP_HITS_REQUIRED+' 枪可排雷，打绊线无效':'用 5 / 6 / 7 布防，开战后最多维持 90 秒';
    $('round-role').textContent='第 '+game.round+' 局 · '+(teams?teamLabel:sideName)[game.player.team];
    $('round-role').className=attack?'blue':'rust';
    for(const [i,site] of game.sites.entries())siteStates[i].firstElementChild.textContent=site.call+' · '+floorLabel(site);
    names.reset(game);
    const layout=locations[game.mapId].name+(teams?'':' · 布局 '+(series.plan(game.mapId).layout+1));
    $('panel-location').textContent=layout;
    message(layout+(control?' · 争夺 '+controlLabel(game.activePoint):conquest?' · 占领 E 解锁中央站 2F 复活点，占齐五旗封锁对方复活':attack?' · 限时拆除 A、B 两处装置':' · 保护 A、B，至少守住一处'),4.4);
    drawHUD();drawMap();
    mapBounds=$('minimap').getBoundingClientRect();
  }
  function menu(){
    mode='menu';clear();releaseAim();volume(0);shade=0;ui.hurt.style.opacity=0;
    hideScores();
    $('mist').style.opacity=0;$('scope').hidden=true;
    $('overlay').hidden=true;$('hud').hidden=true;$('entry').hidden=false;$('respawn').hidden=true;
    prepareRound();drawEntry();$('start').focus();
  }
  function panel(type){
    mode=type;clear(type==='paused');releaseAim();volume(0);needsPaint=true;
    const ended=type!=='paused';
    $('respawn').hidden=true;
    $('overlay').hidden=false;$('settings').hidden=ended;$('panel-next').hidden=true;
    $('result-clock').hidden=!ended;
    $('pause-controls').hidden=ended;
    if(type==='paused'){
      scoreboard.hidden=true;
      drawProfiles();
      $('panel-title').textContent='行动暂停';
      $('panel-detail').textContent='左键射击。未锁定时，鼠标贴边可持续转向，往回移一点即可停止。'+(canvas.requestPointerLock?'按 L 可单独锁定鼠标。':'');
      $('panel-main').textContent='继续行动';
    }else{
      $('hud').hidden=true;$('mist').style.opacity=0;ui.hurt.style.opacity=0;
      $('overlay').classList.add('result');
      $('result-time').textContent=clockLabel(game.remaining);
      if(teamRounds[game.mapId]){
        teamRounds[game.mapId].round++;
        (game.flags?flagsUI:controlUI).finish(game);
        for(const team of ['unit','hostile'])$(team+'-scores').parentElement.tHead.rows[0].cells[6].textContent=game.flags?'夺旗':'占点秒数';
      }else{
        locationId=series.finish(game);
        const next=series.plan(locationId);
        const changeMap=locationId!==game.mapId;
        $('panel-title').textContent=sideName[game.winner]+'方获胜';
        $('panel-detail').textContent='第 '+game.round+' 局 · 你是'+sideName[game.player.team]+'方。'+game.endReason+'。';
        const target=changeMap?locations[locationId].name:next.completed?'同布局换边':'更换布局';
        $('panel-main').textContent='下一局 · '+target+' · '+sideName[next.side];
        $('panel-next').hidden=!changeMap;
        $('panel-next').textContent='留在本图 · 布局 '+(series.plan(game.mapId).layout+1);
        drawSiteResults();
      }
      results.finish(game);
      $('score-title').textContent='本局战绩';$('score-hint').hidden=true;
      scoreboard.hidden=false;drawScores();
    }
    if(ended)$('overlay').querySelector('.panel').scrollTop=0;
    $('panel-main').focus({preventScroll:ended});
  }
  function resume(){
    mode='playing';clear(true);resetClock();$('overlay').hidden=true;
    if(alive(game.player))lockAim();
    startAudio(settings.volume/100);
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
    drawMap(true);
  }
  function drawMap(toggle=false){
    const current=game.flags?0:levelOf(observer),floor=game.flags?0:mapFloor(observer,current,toggle);
    const site=game.sites.find(s=>levelOf(s)===floor);
    const level=game.map===metroMap?'B'+(2-floor):(floor+1)+'F';
    let area=current===floor?game.map.areaAt?.(observer,floor):null;
    if(game.flags&&polar.station.upperAt(observer.x,observer.z))
      area='中央站 '+(observer.y>=polar.station.spawn.y-.2?'2F':'1F');
    $('map-floor').textContent=(game.flags?'':level+' ')+(area??locations[game.mapId].areas[floor]);
    const path=game.activePoint&&observer===game.player&&!inControl(observer,game.activePoint)&&alive(observer)
      ?routeBetween(game,observer,observer.controlPost):null;
    // A same-floor shortcut can graze the first tread of the escalator.
    // Recommend a staircase only when the route crosses its middle.
    const landing=path?.find(n=>n.y>UPPER*.3&&n.y<UPPER*.7);
    const stair=landing&&game.map.stairsAt(landing.x,landing.z);
    $('map-caption').textContent=game.activePoint?controlLabel(game.activePoint)
      +(stair?' · 走'+stair.name:levelOf(game.activePoint)!==floor?' · F 切层':' · 当前目标')
      :game.flags?game.flags.map((f,i)=>(i%2?'　':i?'\n':'')+f.call+' '+f.name+
      (f.spawn?' 1F　2F '+(f.owner===game.player.team?'可复活':f.owner?'敌方复活点':'未解锁'):'')).join('')
      :site.call+' 点 · '+site.name+(site.secured?' · 已拆除':'');
    const [map,...spawnMaps]=charts();
    map.draw(game,observer,floor,false,path);
    if(!$('respawn').hidden)spawnMaps.forEach((layer,index)=>layer.draw(game,observer,index,true));
  }
  function pickSpawn(index){
    if(!selectSpawn(game,index))return;
    const team=game.player.team;
    // The upper station is temporary. Keep the last permanent base for later rounds.
    if(game.spawnOptions[team][index]!==game.forwardFlag?.spawn){
      preferences[game.mapId][team]=index;saveSettings();
    }
    drawRespawn();drawMap();
  }
  function drawRespawn(){
    const p=game.player;
    if(game.flags&&spawnChoices.childElementCount!==game.spawnOptions[p.team].length)renderSpawns(game);
    const waiting=mode==='playing'&&!alive(p);
    $('respawn').hidden=!waiting;
    if(!waiting)return;
    const blocked=game.respawnBlocked?.(p.team);
    $('respawn-title').textContent=game.activePoint?'选择复活点 · '+game.spawnOptions[p.team][p.spawnChoice].name:
      blocked?'敌方全占 · 降下一旗即可解封':'选择复活点';
    $('respawn-count').textContent=blocked?'复活封锁':secondsLeft(p.respawnAt-game.time)+' 秒';
    ui.spectate.textContent=(observer===p?'等待小队重整':(observer===p.killer?'击倒者':'队友')+'视角 · '+observer.name+' / '+observer.profile.role)
      +(spectators().length>1?' · ← / → 切换':'');
    for(const b of spawnChoices.children){
      const i=Number(b.dataset.spawn);
      const pressed=String(p.spawnChoice===i);
      if(b.getAttribute('aria-pressed')!==pressed)b.setAttribute('aria-pressed',pressed);
    }
  }
  function drawProfiles(){
    $('profiles').open=false;
    for(const team of ['unit','hostile']){
      const squad=game.actors.filter(a=>a.team===team).sort((a,b)=>a.slot-b.slot);
      $(team+'-profiles').replaceChildren(...squad.map(a=>{
        const row=document.createElement('li'),name=document.createElement('b');
        name.textContent=a.name+' · '+a.profile.role;
        row.append(name,a.profile.trait);
        return row;
      }));
    }
  }
  function drawSiteResults(){
    $('result-sites').replaceChildren(...game.sites.map(site=>{
      const card=document.createElement('div'),title=document.createElement('dt'),result=document.createElement('dd');
      const marker=document.createElement('b'),state=document.createElement('strong');
      marker.textContent=site.call;
      title.append(marker,' '+floorLabel(site)+' · '+site.name);
      card.classList.toggle('secured',site.secured);
      state.textContent=site.secured?'已拆除':'未拆除';
      result.append(state);
      const actor=game.actors.find(a=>a.id===site.securedBy);
      if(actor)result.append(' 拆除者 '+actor.name);
      card.append(title,result);
      return card;
    }));
  }
  function scoreStatus(a){
    if(game.activePoint&&(game.status!=='playing'||alive(a)))return String(a.controlScore)+(game.status==='playing'?' 秒':'');
    if(game.flags){
      if(game.status!=='playing')return String(a.captures);
      if(!alive(a)&&game.respawnBlocked(a.team))return '复活封锁';
      if(alive(a))return a===game.player||a.team!==game.player.team||!a.siteCall?'存活':a.siteCall+' 点';
    }
    if(!alive(a))return game.status==='playing'?'复活 '+secondsLeft(a.respawnAt-game.time)+' 秒':'阵亡';
    if(game.prepRemaining>0&&a.team===game.player.team){
      if(a.team==='unit')return '待命';
      return a===game.player?'布防':a.siteCall+' · 布防';
    }
    if(game.status!=='playing'||a===game.player||a.team!==game.player.team)return '存活';
    const site=game.sites.find(s=>s.call===a.siteCall&&!s.secured);
    if(!site)return '转场';
    if(a.team==='hostile')return site.call+' · '+(site.hold>.2?'回防':site.responder===a.id?'值守':'协防');
    if(site.defuser===a.id)return site.call+' · 拆弹';
    return site.call+' · '+(site.runner===a.id&&site.defuser===null?'推进':'接应');
  }
  function drawScores(){
    if(game.activePoint&&game.status==='playing')$('score-title').textContent=controlLabel(game.activePoint)+' · '+secondsLeft(game.pointRemaining)+' 秒';
    for(const team of ['unit','hostile']){
      const rows=game.actors.filter(a=>a.team===team).sort((a,b)=>(game.activePoint?b.controlScore-a.controlScore:0)||b.killCount-a.killCount||a.deathCount-b.deathCount||b.damageDealt-a.damageDealt||a.id-b.id);
      const body=$(team+'-scores');
      if(game.activePoint){
        body.parentElement.caption.textContent=teamLabel[team]+'　'+game.scores[team]+' 分　存活 '+rows.filter(alive).length+' / '+rows.length;
      }
      if(game.flags){
        const heading=body.parentElement.caption,{caption}=teamStanding(game,team);
        if(heading.textContent!==caption)heading.textContent=caption;
      }
      while(body.rows.length>rows.length)body.deleteRow(-1);
      for(const [i,a] of rows.entries()){
        const row=body.rows[i]||body.insertRow();
        if(!row.cells.length){
          const name=document.createElement('th');name.scope='row';row.append(name);
          for(let j=0;j<6;j++)row.insertCell();
          row.cells[5].className='round-points';
        }
        const active=alive(a);
        row.toggleAttribute('data-player',a===game.player);
        row.toggleAttribute('data-dead',!active);
        const cell=row.cells[0];
        if(cell.dataset.name!==a.name){
          cell.dataset.name=a.name;
          cell.dataset.slot=a.slot+1;
          cell.title=a.profile.trait;
          const role=document.createElement('small');
          role.textContent=a.profile.role;
          role.classList.toggle('specialist',a.loadout.primary===2);
          cell.replaceChildren(a.name,role);
        }
        const ratio=(a.killCount/Math.max(1,a.deathCount)).toFixed(2);
        const points=game.status==='playing'?'':roundPoints(game,a);
        const values=[a.killCount,a.deathCount,ratio,a.damageDealt,points,scoreStatus(a)];
        for(let j=0;j<values.length;j++){
          const cell=row.cells[j+1],value=String(values[j]);
          if(cell.textContent!==value)cell.textContent=value;
        }
      }
    }
  }
  function drawHUD(){
    const p=game.player,isAlive=alive(p),preparing=game.prepRemaining>0;
    ui.timer.textContent=clockLabel(preparing?game.prepRemaining:game.remaining);
    ui.timer.classList.toggle('preparing',preparing);
    ui.timer.classList.toggle('urgent',!preparing&&game.remaining<=18);
    ui['prep-hint'].hidden=!preparing;
    ui.allies.textContent=game.scores?.unit??game.tickets?.unit??game.actors.filter(a=>a.team==='unit'&&alive(a)).length;
    ui.hostiles.textContent=game.scores?.hostile??game.tickets?.hostile??game.actors.filter(a=>a.team==='hostile'&&alive(a)).length;
    if(game.activePoint)controlUI.update(game);
    for(const [i,site] of game.sites.entries()){
      const state=siteStates[i], threatened=p.team==='hostile'&&!site.secured&&site.hold>0;
      const status=site.secured?'已拆除':site.hold>0?(threatened?'敌方拆弹 ':'拆弹中 ')
        +defuseSeconds(site)+'秒':'待拆除';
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
    const atAmmo=!atBomb&&!atKit&&nearbyAmmoPack(game);
    const gain=atAmmo?packGain(p):null;
    const atDoor=isAlive&&p.kit.wedge>0&&nearestDoor(game,p);
    ui.prompt.hidden=awaitingAttack()||(!atBomb&&!atKit&&!atAmmo&&!atDoor)||(atBomb?.defuser===p.id&&atBomb.hold>0);
    ui.prompt.classList.toggle('medical',Boolean(atKit));
    ui.prompt.classList.toggle('resupply',Boolean(atAmmo));
    promptMedical.hidden=!atKit;
    promptAmmo.hidden=!atAmmo;
    promptKey.hidden=Boolean(atAmmo&&!gain);
    promptKey.textContent=atBomb||atKit||atAmmo?'E':'7';
    promptLabel.textContent=atBomb?atBomb.call+' 点 · '+(atBomb.hold>0?'长按接手，剩余 '+defuseSeconds(atBomb):'原地长按 '+DEFUSE_TIME)+' 秒'
      :atKit?(p.hp<100?'医疗包 · 恢复 '+Math.min(40,100-p.hp)+' 点生命':'医疗包 · 生命已满')
      :atAmmo?'弹药包 · '+(gain?supplyLabel(gain):'备弹和道具已满'):'加固门洞';
    ui['mouse-hint'].hidden=!isAlive||lock;
    const hint=canvas.requestPointerLock?'左键射击 · L 锁定鼠标 · 贴边转向':'左键射击 · 贴边持续转向';
    if(ui['mouse-hint'].textContent!==hint)ui['mouse-hint'].textContent=hint;
    const progressSite=game.flags?null:defuseProgress(game,atBomb);
    if(game.flags)flagsUI.update(game,ui);
    else ui.defuse.hidden=!progressSite;
    if(progressSite){
      ui.progress.value=progressSite.hold;
      const teammate=game.actors.find(a=>a.id===progressSite.defuser);
      ui['defuse-label'].textContent=progressSite.call+' 点 · '+(progressSite.defuser===p.id?'你正在拆弹':p.team==='unit'?teammate.name+' 拆弹中':'进攻方正在拆弹')
        +' · '+defuseSeconds(progressSite)+' 秒';
    }
    drawRespawn();
    for(const key of Object.keys(GADGETS)){
      const count=$(key);
      count.textContent=p.kit[key];
      count.parentElement.classList.toggle('spent',!p.kit[key]||!preparationAllows(game,p,key));
    }
    $('gadgets').hidden=!isAlive;
    ui.messages.hidden=messageUntil<=game.time;
    ui.crosshair.hidden=!isAlive;
    if(!scoreboard.hidden)drawScores();
  }
  function waypoint(){
    camera.getWorldDirection(facing);
    const placed=[];
    const waypoints=game.activePoint?[game.activePoint]:game.flags??game.sites;
    for(const [i,v] of waypoints.entries()){
      const {element,tag,label}=markers[i];
      element.hidden=!!v.secured||!!game.activePoint&&inControl(observer,v);
      if(element.hidden)continue;
      p3.set(v.x,v.y+(game.flags?3.6:game.activePoint?2.35:.9),v.z);ray.copy(p3).sub(camera.position);
      const f=ray.dot(facing);
      p3.project(camera);
      let x=(p3.x+1)*innerWidth*.5,y=(1-p3.y)*innerHeight*.5;
      if(f<=.1||!Number.isFinite(x)){
        x=-ray.x*facing.z+ray.z*facing.x>0?innerWidth-55:55;
        y=innerHeight*.46;
      }
      x=clamp(x,72,innerWidth-72);y=clamp(y,innerHeight*.22,innerHeight*.73);
      if(game.activePoint&&Math.abs(x-innerWidth*.5)<76&&Math.abs(y-innerHeight*.5)<65)y=innerHeight*.5-76;
      if(mapBounds&&x<mapBounds.right+58&&y<mapBounds.bottom+28)x=mapBounds.right+58;
      const step=y<innerHeight*.5?49:-49;
      while(placed.some(p=>Math.abs(x-p.x)<114&&Math.abs(y-p.y)<48))y+=step;
      element.style.transform='translate3d('+Math.round(x)+'px,'+Math.round(y)+'px,0) translate(-50%,-50%)';
      const meters=Math.ceil(distance(observer,v));
      if(tag.textContent!==v.call)tag.textContent=v.call;
      const caption=(game.flags?v.name+(v.spawn?' 1F':''):floorLabel(v)+(meters<=16?' '+v.name:''))+' · '+meters+'m';
      if(label.textContent!==caption)label.textContent=caption;
      placed.push({x,y});
    }
  }
  function events(){
    for(const e of game.events.splice(0)){
      combat.event(game,e);play(game,e,observer);
      if(e.type==='roundLive'){
        primary.reset();
        message(game.player.team==='unit'?'开始进攻':'进攻方已出发',1.6);
        hudAt=0;
      }
      if(e.type==='step')world.environment.step?.(game,e);
      if(e.type==='blast')world.environment.splash?.(game,e);
      if(e.type==='shot'&&e.surface==='floor'&&world.environment.splash){
        const [x,y,z]=e.to;
        world.environment.splash(game,{type:'shot',x,y,z});
      }
      if(e.type==='shot'&&e.actor===game.player&&e.hit){
        hitUntil=game.time+.14;hitTextUntil=game.time+.75;
        ui['hit-feedback'].textContent=regionName[e.region]+' · '+e.damage;
      }
      if((e.type==='trapHit'||e.type==='trapBroken')&&e.actor===game.player){
        const name=GADGETS[e.key].name,broken=e.type==='trapBroken';
        hitUntil=game.time+.14;hitTextUntil=game.time+(broken?1.1:.75);
        ui['hit-feedback'].textContent=broken?'已排除'+name:name+' · 还需 '+e.remaining+' 枪';
      }
      if(e.type==='hurt')shade=.68;
      if(e.type==='notice')message(e.label,1.9);
      if(e.type==='controlChanged'){
        message('控制点已转移 · '+controlLabel(e.point),2.7);
        hudAt=mapAt=-Infinity;
      }
      if(e.type==='flagCaptured'||e.type==='flagNeutralized'){
        const captured=e.type==='flagCaptured';
        const detail=e.flag.spawn?(captured?' · 解锁中央站 2F 复活点':'旗帜 · 中央站复活点关闭'):(captured?' · '+e.flag.name:'旗帜');
        message(teamLabel[e.team]+(captured?'占领 ':'降下 ')+e.flag.call+' 点'+detail,2);
      }
      if(e.type==='medkit')message('医疗包 · 恢复 '+e.amount+' 点生命',2);
      if(e.type==='ammoPack')message('已补充 · '+supplyLabel(e),2.5);
      if(e.type==='landing'&&alive(game.player))message('坠落受伤 · −'+e.impact+' 点生命',2);
      if(e.type.startsWith('defuse')||e.type==='siteSecured')hudAt=-Infinity;
      if(e.type==='defuseStart'&&game.player.team==='hostile')message('警报 · '+floorLabel(e.site)+' '+e.site.call+' 点正在被拆除',2.4);
      if(e.type==='defuseInterrupted'||e.type==='defuseHandoff'){
        const text=defuseNotice(game,e);
        if(text)message(text,1.8);
      }
      if(e.type==='siteSecured')message(e.actor.name+' 已拆除 '+e.site.call+' 点 · '+game.sites.filter(site=>!site.secured).length+' 处待拆',2.6);
      if(e.type==='equipment'&&e.actor===game.player){
        message(GADGETS[e.key].name+(e.key==='wedge'?'已加固门洞':e.key==='smoke'||e.key==='grenade'?'已投出':'已布置'),1.55);
      }
      if(e.type==='select')aim=false;
      if(e.type==='respawn'&&e.actor===game.player){
        clear();view.reset();spectatorId=null;shade=0;$('respawn').hidden=true;drawMap();
        const spawn=game.spawnOptions[game.player.team][e.index]??game.forwardFlag?.spawn;
        message((game.flags?'':floorLabel(spawn)+' ')+spawn.name+' 已复活'+(canRelock()?' · 移动或按 L 锁定鼠标':''),2.6);
      }
      if(e.type==='down'){
        if(e.actor===game.player){clear();releaseAim();drawRespawn();drawMap();}
        else if(e.source===game.player)message(e.region==='head'?'命中头部 · 对手倒下':'对手倒下',1.3);
      }
      if(e.type==='won'||e.type==='lost'||e.type==='draw'){drawHUD();panel(e.type);}
    }
  }
  function simulate(dt){
    if(alive(game.player)){
      const p=game.player;
      if(!lock)mouse.step(p,dt,settings.sensitivity,aim);
      p.yaw+=(Number(keys.has('ArrowRight'))-Number(keys.has('ArrowLeft')))*dt*1.88;
      p.pitch=clamp(p.pitch+(Number(keys.has('ArrowUp'))-Number(keys.has('ArrowDown')))*dt*1.15,-1.38,1.38);
    }
    const forward=Number(keys.has('KeyW'))-Number(keys.has('KeyS'));
    const side=Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
    const crouch=keys.has('ControlLeft')||keys.has('ControlRight');
    const waiting=awaitingAttack();
    const sprint=!waiting&&(keys.has('ShiftLeft')||keys.has('ShiftRight'))&&!crouch&&Boolean(forward||side);
    if(sprint)aim=false;
    tick(game,dt,waiting?{aim}:{
      forward,side,slow:aim,sprint,crouch,jump,
      fire:primary.consume(),interact:keys.has('KeyE'),pickup,aim,
    });
    jump=false;pickup=false;observer=chooseView();events();
  }
  function frame(now){
    requestAnimationFrame(frame);
    const menuMode=mode==='menu';
    // The title only drifts slowly. While paused or reading the change log,
    // repaint occasionally to pick up any images that have just loaded.
    if(mode!=='playing'&&!needsPaint&&frameIndex>2){
      const interval=menuMode&&!reduced&&!versions.open&&!$('career-dialog').open?1000/24:250;
      if(now-lastPaint<interval)return;
    }
    const elapsed=Math.max(0,now-before),dt=Math.min(.23,elapsed*.001);before=now;
    const gpuMs=gpu.poll();
    if(mode==='playing'){
      const start=performance.now();
      const rate=fps.sample(now);
      if(rate!==null)fpsLabel.textContent=String(rate);
      budget+=dt;
      while(budget>=1/60&&mode==='playing'){
        motion.capture(game);
        simulate(1/60);budget-=1/60;
      }
      tuneResolution(elapsed,performance.now()-start,gpuMs);
    }
    const display=motion.sample(game,observer,budget*60);
    if(menuMode){
      const drift=reduced?0:Math.sin(now*.00018);
      const preview=locations[game.mapId].view;
      if(preview){
        const [x,y,z,u,v,w]=preview;
        camera.position.set(x+drift*.36,y,z);
        camera.lookAt(u,v,w+drift*.53);
      }else if(game.mapId==='castle'){
        camera.position.set(29.4+drift*.42,2.75,40.2);
        camera.lookAt(48,5.8,21+drift*.6);
      }else if(game.mapId==='metro'){
        camera.position.set(40.5+drift*.32,1.62,28.7);
        camera.lookAt(53,1.84,15.8+drift*.42);
      }else if(game.mapId==='cruise'){
        camera.position.set(-35+drift,13,-8.5);
        camera.lookAt(0,1.6,-11+drift);
      }else if(game.mapId==='port'){
        camera.position.set(-26+drift*.85,9.1,-8);
        camera.lookAt(19,5.15,17+drift);
      }else{
        camera.position.set(7.42+drift*.5,6.32,18.06);
        camera.lookAt(-3.7+drift*.75,4.28,-12);
      }
    }else if(!alive(game.player)&&(observer===game.player.killer||observer===game.player)){
      chaseCamera(display.observer);
    }else{
      const a=display.observer, v=aimVector(a);
      view.update(a,mode==='playing'?dt:0,aim&&observer===game.player);
      camera.position.set(a.x,a.y+view.lift,a.z);
      camera.lookAt(camera.position.x+v[0],camera.position.y+v[1],camera.position.z+v[2]);
    }
    const sniper=game.player.weapon===2;
    const zoom=alive(game.player)?view.zoom:0;
    const scoped=mode==='playing'&&aim&&sniper&&alive(game.player);
    // One projection for the scene, head labels and objective markers. The
    // reticle switches on the same frame, even on a quick right-click.
    const fov=scoped?scopedFov:menuMode&&game.map===mall?79:69-zoom*(sniper?0:7);
    if(Math.abs(camera.fov-fov)>.1){camera.fov=fov;camera.updateProjectionMatrix();}
    options.scoped=scoped;
    const sceneTime=menuMode?now*.001:display.effectTime;
    frameIndex++;
    renderer.info.reset();
    if(mode==='playing'&&frameIndex%8===0)gpu.start();
    world.environment.update(game,camera,profile,sceneTime,reduced);
    world.flags?.(game,sceneTime,reduced);
    combat.update(display,mode==='playing'?dt:0,!menuMode,display.observer,aim,zoom,view.landing,reduced,options);
    world.sunlight?.(camera,profile,!reduced,sceneTime);
    $('scope').hidden=!scoped;
    if(mode==='playing'){
      score(game,observer);
      camera.updateMatrixWorld();waypoint();
      if(alive(game.player)&&scoreboard.hidden)names.update(display,camera,innerWidth,innerHeight,mapBounds);
      else names.hide();
      shade=Math.max(0,shade-dt*1.8);ui.hurt.style.opacity=reduced?Math.min(shade,.29):shade;
      ui.crosshair.classList.toggle('hit',hitUntil>game.time);
      ui['hit-feedback'].hidden=hitTextUntil<=game.time||!alive(game.player);
      ui.crosshair.style.opacity=scoped?(hitUntil>game.time?1:0):1;
      ui.crosshair.style.setProperty('--spread',String(19+game.player.stride*1.8+game.player.recoil*3.4)+'px');
      $('mist').style.opacity=mistOpacity(game,camera.position);
      if(game.time-hudAt>.072){drawHUD();hudAt=game.time;}
      if(game.time-mapAt>.13){drawMap();mapAt=game.time;}
    }
    renderer.render(world.scene,camera);
    gpu.end();
    if(mode==='playing')performanceUI.record(elapsed,renderer,profile,gpuMs);
    needsPaint=false;lastPaint=now;
  }

  gateButtons.forEach((b,i)=>b.addEventListener('click',()=>{
    if(mode!=='menu'||!game.activePoint||i===game.player.spawnChoice)return;
    preferences.mall[game.player.team]=i;
    saveSettings();
    prepareRound();drawEntry();
  }));
  for(const b of sideButtons)b.addEventListener('click',()=>{
    if(mode!=='menu'||game.player.team===b.dataset.side)return;
    if(teamRounds[game.mapId])teamRounds[game.mapId].side=b.dataset.side;
    else series.chooseSide(b.dataset.side);
    prepareRound();drawEntry();
  });
  $('reroll').addEventListener('click',()=>{
    if(mode!=='menu'||!manualSelection)return;
    shuffle();prepareRound();drawEntry();
  });
  $('restore-selection').addEventListener('click',()=>{
    if(mode!=='menu'||!manualSelection)return;
    restoreManual();
    prepareRound();drawEntry();
    $('scene-picker').querySelector('[aria-pressed="true"]').focus();
  });
  $('start').addEventListener('click',begin);
  $('pause').addEventListener('click',()=>panel('paused'));
  $('map-toggle').addEventListener('click',swingMap);
  $('map-switch').addEventListener('click',levelMap);
  for(const [floor,c] of spawnCanvases.entries())c.addEventListener('click',e=>{
    const layer=charts()[floor+1];
    const index=layer.spawnAt(e,game.spawnOptions[game.player.team],floor);
    if(index!==-1)pickSpawn(index);
  });
  $('panel-menu').addEventListener('click',menu);
  $('panel-main').addEventListener('click',()=>mode==='paused'?resume():begin());
  $('panel-next').addEventListener('click',()=>{
    locationId=game.mapId;
    begin();
  });
  document.addEventListener('pointerlockerror',capture.error);
  document.addEventListener('pointerlockchange',()=>{
    const locked=document.pointerLockElement===canvas;
    if(locked&&(mode!=='playing'||!alive(game.player))){releaseAim();return;}
    if(lock&&!locked&&mode==='playing')panel('paused');
    lock=locked;mouse.reset();
    if(locked)capture.reset();
    ui['mouse-hint'].hidden=mode!=='playing'||!alive(game.player)||lock;
  });
  function loseFocus(){
    keys.delete('KeyE'); // The browser may never deliver keyup outside this tab.
    if(mode==='playing')panel('paused');
  }
  window.addEventListener('blur',loseFocus);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)loseFocus();});
  window.addEventListener('resize',resize);
  document.addEventListener('fullscreenchange',mouse.reset);
  document.addEventListener('mouseout',e=>{
    if(!lock&&e.target===canvas){
      mouse.reset();
      if(!e.relatedTarget&&document.pointerLockElement!==canvas)primary.release();
    }
  });
  document.addEventListener('keydown',e=>{
    if(e.code==='Escape'&&mode==='playing'){panel('paused');return;}
    if(mode!=='playing'||e.metaKey)return;
    if(!alive(game.player)&&!e.ctrlKey&&!e.altKey&&/^(Digit|Numpad)[1-4]$/.test(e.code)){
      e.preventDefault();
      const index=Number(e.code.at(-1))-1;
      if(!e.repeat&&index<game.spawnOptions[game.player.team].length)pickSpawn(index);
      return;
    }
    if(e.code==='F3'){
      e.preventDefault();
      if(!e.repeat)toggleStatistics($('performance').hidden);
      return;
    }
    if(e.code==='Tab'){
      if(e.altKey||e.ctrlKey)return;
      e.preventDefault();
      if(!e.repeat){mouse.reset();scoreboard.hidden=false;drawScores();}
      return;
    }
    if(['Space','KeyE','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code))e.preventDefault();
    // Held movement can start at the signal, but never queue an interaction.
    if(e.code==='KeyE'&&(e.repeat||awaitingAttack()))return;
    // Respawn clears the key set. A key held through the spawn screen can
    // resume movement on a repeat, with no new initial keydown.
    const movementKey=/^Key[WASD]$/.test(e.code),held=keys.has(e.code);
    keys.add(e.code);
    if(e.repeat&&(!movementKey||held))return;
    if(!alive(game.player)){
      if(e.code==='ArrowRight')nextSpectator();
      if(e.code==='ArrowLeft')nextSpectator(-1);
      return;
    }
    if(!lock&&!e.ctrlKey&&!e.altKey){
      // A repeat may not grant user activation. Keep the next click available
      // for a normal retry if the browser rejects it.
      if(e.code==='KeyL'||(canRelock()&&movementKey))lockAim(!e.repeat);
    }
    if(e.code==='Space')jump=true;
    if(e.code==='KeyE')pickup=true;
    if(e.code==='KeyM')swingMap();
    if(e.code==='KeyF')levelMap();
    if(e.code==='KeyR')reload(game);
    if(weaponKeys.has(e.code))selectWeapon(game,weaponKeys.get(e.code));
    else if(gadgetKeys.has(e.code)){
      const key=gadgetKeys.get(e.code);
      if(preparationAllows(game,game.player,key))equip(game,key);
    }
    events();drawHUD();
  });
  document.addEventListener('keyup',e=>{
    keys.delete(e.code);
    if(e.code==='Tab'&&mode==='playing')scoreboard.hidden=true;
  });
  function pressButton(e){
    if(mode!=='playing'||!alive(game.player)||game.player.sprinting&&e.button===2)return;
    if(e.button===0){
      // Shooting must work even when lock is denied or already pending.
      if(!game.prepRemaining)primary.press();
      if(!e.altKey&&canRelock())lockAim(true);
    }
    if(e.button===2){
      e.preventDefault();
      aim=game.player.weapon===2?!aim:true;
    }
  }
  canvas.addEventListener('mousedown',pressButton);
  function releaseButton(e){
    if(e.button===0)primary.release();
    if(e.button===2&&game.player.weapon!==2)aim=false;
  }
  document.addEventListener('pointerup',releaseButton,true);
  document.addEventListener('mouseup',releaseButton,true);
  document.addEventListener('pointercancel',()=>{mouse.reset();primary.reset();aim=false;},true);
  document.addEventListener('contextmenu',e=>{if(mode==='playing')e.preventDefault();},true);
  document.addEventListener('mousemove',e=>{
    const p=game.player;
    if(mode!=='playing'||!alive(p)||(!lock&&(!scoreboard.hidden||e.target!==canvas&&!e.altKey))){
      mouse.reset();return;
    }
    primary.move(e.buttons);
    if(p.weapon!==2&&!(e.buttons&2))aim=false;
    mouse.move(p,e,lock,settings.sensitivity,aim);
  },{passive:true});
  for(const key of ['quality','volume','sensitivity'])$(key).addEventListener('input',()=>{
    settings[key]=key==='quality'?$(key).value:Number($(key).value);
    if(key==='quality')apply();
    if(key==='volume'&&mode==='playing')volume(settings.volume/100);
    saveSettings();
  });
  $('adaptive').addEventListener('change',()=>{settings.adaptive=$('adaptive').checked;apply();saveSettings();});
  $('statistics').addEventListener('change',()=>toggleStatistics($('statistics').checked));
  drawEntry();apply();$('start').disabled=false;
  requestAnimationFrame(frame);
}

function createMap(canvas,map){
  const {BOUNDS,ROUTES,SOLIDS,SLABS}=map;
  const ctx=canvas.getContext('2d');
  const inset=12,scale=Math.min((canvas.width-2*inset)/(BOUNDS.x2-BOUNDS.x1),(canvas.height-2*inset)/(BOUNDS.z2-BOUNDS.z1));
  const x=v=>canvas.width*.5+(v-(BOUNDS.x1+BOUNDS.x2)*.5)*scale;
  const y=v=>canvas.height*.5+(v-(BOUNDS.z1+BOUNDS.z2)*.5)*scale;
  const panes=SOLIDS.filter(b=>b.kind==='glass');
  function rect(c,xx,zz,w,d){c.fillRect(x(xx-w*.5),y(zz-d*.5),w*scale,d*scale);}
  function polygon(c,vertices){
    c.beginPath();
    for(const [u,v] of vertices)c.lineTo(x(u),y(v));
    c.closePath();c.fill();
  }
  const chartLevel=map===polar?()=>0:levelOf;
  const bases=(map===polar?[0]:[0,1]).map(level=>{
    const c=document.createElement('canvas');c.width=canvas.width;c.height=canvas.height;
    const b=c.getContext('2d');
    b.fillStyle='#0b171d';b.fillRect(0,0,c.width,c.height);
    b.fillStyle='#273942';
    if(map===polar){
      drawRelief(b,x,y,scale);
    }else if(map===cruiseMap&&!level){
      for(let u=-54;u<54;u+=.25){
        const top=map.beam(u),bottom=map.deckEdge(u,1);
        b.fillStyle='#3b4444';
        b.fillRect(x(u),y(-top),scale*.25+.7,(top+bottom)*scale);
        b.fillStyle='#197994';
        for(let v=-10;v<=12;v+=.25)if(map.inWater(u,v))b.fillRect(x(u),y(v),scale*.25+.65,scale*.25+.65);
      }
      const {x1,x2,z1,z2}=map.WINTER_GARDEN;
      b.fillStyle='#275e54';
      rect(b,(x1+x2)/2,(z1+z2)/2,x2-x1,z2-z1);
    }else if(map!==castleMap)for(const r of level?SLABS:[BOUNDS])rect(b,(r.x1+r.x2)/2,(r.z1+r.z2)/2,r.x2-r.x1,r.z2-r.z1);
    if(level&&map.bridges)for(const bridge of map.bridges)polygon(b,bridge.poly);
    if(map===castleMap){
      if(!level){
        b.fillStyle='#344937';rect(b,48,30,96,60);
        b.fillStyle='#5c564a';
        for(let u=.25;u<96;u+=.5)for(let v=.25;v<60;v+=.5){
          if(map.onPath(u,v))rect(b,u,v,.58,.58);
        }
      }
      b.fillStyle='#393539';polygon(b,map.OUTLINE);
      if(level){
        polygon(b,map.BALCONY);
        b.fillStyle='#0b171d';
        for(const poly of map.CUTOUTS)polygon(b,poly);
      }
      b.fillStyle='#39616c';
      for(const r of ROUTES)polygon(b,r.poly);
      const {x:u,z:v,w,d}=map.LANDING;
      rect(b,u,v,w,d);
    }
    if(map===metroMap&&!level){
      for(const z of [18.5,29.5]){
        b.fillStyle='#111e25';rect(b,54,z,108,4.4);
        b.fillStyle='#938773';
        for(const v of [z-.86,z+.86])rect(b,54,v,108,.25);
      }
      b.fillStyle='#38746c';
      const train=map.TRAIN.find(b=>b.kind==='car-roof');
      rect(b,train.x,train.z,train.w,train.d);
    }
    b.fillStyle='#61737a';
    const height=level*UPPER;
    for(const r of SOLIDS){
      if(r.kind==='glass'||r.kind==='skylight')continue;
      if(map===castleMap){
        if(level&&r.y<UPPER&&r.kind!=='wall'&&r.kind!=='lintel')continue;
        b.fillStyle=({hedge:'#74995b',tree:'#9cbb73',bed:'#a78067',fountain:'#3594ac'})[r.kind]??'#827a69';
      }
      if(map===polar)b.fillStyle=({ice:'#63acbe',drift:'#708999',rock:'#162d39',wall:'#ca6450',wing:'#d7a65b',tail:'#d7a65b',fuselage:'#d7a65b'})[r.kind]??'#9cacb4';
      const floor=map===polar?map.groundHeight(r.x,r.z):map===cruiseMap?(level?map.upperHeight:map.groundHeight)(r.x,r.z):height;
      if(r.y>floor+.5||r.y+r.h<=floor+.33)continue;
      if(level&&(r.kind==='container'||r.kind==='reefer'))continue;
      if(r.yaw){
        b.save();b.translate(x(r.x),y(r.z));b.rotate(-r.yaw);
        const w=Math.max(.36,r.w)*scale,d=Math.max(.36,r.d)*scale;
        b.fillRect(-w/2,-d/2,w,d);b.restore();
      }else rect(b,r.x,r.z,Math.max(.49,r.w),Math.max(.49,r.d));
    }
    if(map===polar)drawClimbs(b,x,y,scale);
    if(map===mall&&!level){
      b.beginPath();b.arc(x(66),y(42),5.4*scale,0,Math.PI*2);b.fillStyle='#327582';b.fill();
    }
    return c;
  });
  function dot(a,r,color){
    ctx.beginPath();ctx.arc(x(a.x),y(a.z),r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
  }
  // The key for the upper spawn and the E flag share world coordinates.
  // Offset only the key. Both the key and its anchor remain clickable.
  const spawnY=p=>y(p.z)+(p===map.station?.spawn?31:0);
  function deckLabel(label,px,py){
    ctx.save();ctx.fillStyle='#0b171d';ctx.fillRect(px-9,py-6,18,12);
    ctx.fillStyle='#ffe2a5';ctx.font='bold 10px system-ui,sans-serif';ctx.fillText(label,px,py);
    ctx.restore();
  }
  return {canvas,spawnAt(event,options,level){
    const r=canvas.getBoundingClientRect();
    const px=(event.clientX-r.left)*canvas.width/r.width,py=(event.clientY-r.top)*canvas.height/r.height;
    let best=-1,radius=16;
    for(const [i,p] of options.entries()){
      const d=Math.hypot(px-x(p.x),Math.min(Math.abs(py-y(p.z)),Math.abs(py-spawnY(p))));
      if(chartLevel(p)===level&&d<radius){best=i;radius=d;}
    }
    return best;
  },draw(game,observer,level,showRoster=false,path=null){
    ctx.drawImage(bases[level],0,0);
    ctx.fillStyle='#6a9fa9';
    for(const pane of panes)if(chartLevel(pane)===level&&!game.brokenGlass.has(pane))
      rect(ctx,pane.x,pane.z,Math.max(.36,pane.w),Math.max(.36,pane.d));
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 12px system-ui,sans-serif';
    for(const r of ROUTES){
      const p=r.points?.[Math.floor(r.points.length/2)]??{x:(r.x1+r.x2)/2,z:(r.z1+r.z2)/2};
      ctx.fillStyle='#39616c';
      if(!r.points)rect(ctx,p.x,p.z,r.x2-r.x1,r.z2-r.z1);
      ctx.fillStyle='#dcf1f4';ctx.fillText(r.tag,x(p.x),y(p.z));
    }
    // Plot the walkable route only up to the circle. The fountain centre
    // itself is solid. Both floors include the staircase for orientation.
    if(path?.length){
      ctx.save();ctx.strokeStyle='#ffe099';ctx.lineWidth=2;ctx.setLineDash([4,3]);
      ctx.beginPath();
      let drawing=false;
      for(const node of path){
        if(chartLevel(node)!==level&&(node.y===0||node.y===UPPER)){drawing=false;continue;}
        if(drawing)ctx.lineTo(x(node.x),y(node.z));
        else ctx.moveTo(x(node.x),y(node.z));
        drawing=true;
        if(chartLevel(game.activePoint)===level&&distance(node,game.activePoint)<=game.activePoint.radius)break;
      }
      ctx.stroke();ctx.restore();
    }
    for(const site of game.sites){
      if(chartLevel(site)!==level)continue;
      dot(site,9,site.secured?'#83cbac':site.hold>0?'#ff997d':'#efc88c');ctx.fillStyle='#142026';
      ctx.fillText(site.secured?'✓':site.call,x(site.x),y(site.z));
    }
    for(const kit of game.medkits)if(!kit.used&&chartLevel(kit)===level){
      const px=Math.round(x(kit.x)),py=Math.round(y(kit.z));
      ctx.fillStyle='#fff1ed';ctx.fillRect(px-5,py-5,10,10);
      ctx.fillStyle=medicalRed;ctx.fillRect(px-4,py-1,8,2);ctx.fillRect(px-1,py-4,2,8);
    }
    for(const pack of game.ammoPacks)if(!pack.used&&chartLevel(pack)===level){
      const px=Math.round(x(pack.x)),py=Math.round(y(pack.z));
      ctx.fillStyle='#ffbd49';ctx.fillRect(px-6,py-6,12,12);
      ctx.fillStyle='#1c2529';ctx.fillRect(px-5,py-5,10,10);
      ctx.fillStyle='#ffbd49';
      for(let i=0;i<3;i++)ctx.fillRect(px-4+i*3,py+1-i*2,2,3+i*2);
    }
    for(const fog of game.smokes)if(chartLevel(fog)===level)dot(fog,fog.radius*scale,'#a8c1ca56');
    for(const w of game.wedges)if(chartLevel(w)===level){
      ctx.fillStyle=w.owner.team==='unit'?'#83e2d2':'#ff9c73';rect(ctx,w.x,w.z,Math.max(.7,w.w),Math.max(.7,w.d));
    }
    for(const d of game.devices)if(d.owner.team===game.player.team&&(d.key==='decoy'||d.key==='trip')&&chartLevel(d)===level)
      dot(d,2.7,d.key==='decoy'?'#f2b882':'#df7c70');
    // Draw objectives on top of supplies even on the compact chart.
    if(game.activePoint&&chartLevel(game.activePoint)===level){
      const point=game.activePoint,ink=controlColor(point);
      dot(point,point.radius*scale,ink+'44');
      ctx.strokeStyle=ink;ctx.lineWidth=1.7;ctx.stroke();
      dot(point,8,ink);
      ctx.fillStyle='#0b171d';
      ctx.fillText(point.call,x(point.x),y(point.z));
    }
    if(game.flags)for(const f of game.flags){
      dot(f,11,f.contested?'#ffee75':'#0b171d');
      dot(f,9,flagColor(f));ctx.fillStyle='#0b171d';
      ctx.fillText(f.call,x(f.x),y(f.z));
      if(showRoster&&f.spawn)deckLabel('1F',x(f.x)-15,y(f.z)-14);
    }
    for(const a of game.actors){
      if(chartLevel(a)!==level)continue;
      if(showRoster){
        const standing=alive(a), color=a.team==='unit'?'#93dcee':'#efa184';
        // Keep a player standing on a spawn visible beside its fixed key.
        let px=x(a.x),py=y(a.z);
        if(game.flags)for(const flag of game.flags){
          const dx=px-x(flag.x),dy=py-y(flag.z);
          if(Math.hypot(dx,dy)<17){
            const theta=Math.atan2(dy,dx);
            px=x(flag.x)+Math.cos(theta)*17;py=y(flag.z)+Math.sin(theta)*17;
          }
        }
        for(const p of game.spawnOptions[game.player.team]){
          if(chartLevel(p)!==level)continue;
          const dx=px-x(p.x),dy=py-spawnY(p);
          if(Math.max(Math.abs(dx),Math.abs(dy))>=18)continue;
          if(Math.abs(dx)>=Math.abs(dy))px=x(p.x)+(dx<0?-18:18);
          else py=spawnY(p)+(dy<0?-18:18);
        }
        // Offsetting a player beside a perimeter spawn can clip the roster dot.
        px=clamp(px,7,canvas.width-7);
        py=clamp(py,7,canvas.height-7);
        ctx.beginPath();ctx.arc(px,py,6.1,0,Math.PI*2);
        ctx.fillStyle=standing?color:'#25343c';ctx.fill();
        ctx.fillStyle=standing?'#10212b':color;
        ctx.font='700 9px system-ui,sans-serif';
        ctx.fillText(standing?String(a.slot+1):'×',px,py);
        continue;
      }
      if(!alive(a)||a===observer)continue;
      if(a.team!==game.player.team&&(a.shootAt<game.time-.38||distance(a,observer)>23))continue;
      dot(a,2.75,a.team==='unit'?'#93dcee':'#efa184');
    }
    if(showRoster){
      ctx.font='bold 11px system-ui,sans-serif';
      for(const [i,p] of game.spawnOptions[game.player.team].entries()){
        if(chartLevel(p)!==level)continue;
        const choice=game.player.spawnChoice===i,px=Math.round(x(p.x)),py=Math.round(spawnY(p));
        if(p===map.station?.spawn){
          ctx.fillStyle='#f3c879';ctx.fillRect(px-1,y(p.z)+11,2,11);
          deckLabel('2F',px+21,py);
        }
        // Square keys distinguish selectable spawns from the numbered player dots.
        ctx.fillStyle=choice?'#fff1b7':'#192d38';
        ctx.fillRect(px-10,py-10,20,20);
        ctx.strokeStyle='#f3c879';ctx.lineWidth=choice?2:1;ctx.strokeRect(px-10,py-10,20,20);
        ctx.fillStyle=choice?'#17222b':'#ffd694';ctx.fillText(i+1,px,py);
      }
    }else if(chartLevel(observer)===level){
      ctx.save();ctx.translate(x(observer.x),y(observer.z));ctx.rotate(observer.yaw);
      ctx.fillStyle='#ffffff';ctx.beginPath();ctx.moveTo(0,-6);ctx.lineTo(4,4);ctx.lineTo(-4,4);ctx.closePath();ctx.fill();ctx.restore();
    }
  }};
}
