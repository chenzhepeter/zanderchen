(() => {
  const C = Songgufeng;
  const get = id => document.getElementById(id);
  const ui = Object.fromEntries([
    'view', 'menu', 'start', 'continue', 'support', 'hud', 'objective-index', 'objective-title',
    'objective-detail', 'heading', 'bearing-target', 'reticle', 'prompt', 'toast', 'subtitle', 'speaker',
    'line', 'hint', 'pause', 'health', 'health-value', 'low-health', 'ammo', 'reserve', 'weapon-state', 'damage', 'panel',
    'panel-title', 'panel-copy', 'panel-main', 'panel-menu', 'options', 'results', 'quality', 'volume',
    'sensitivity', 'aim-sensitivity', 'aim-mode', 'hold', 'hold-label', 'hold-meter', 'grenades', 'squad', 'incoming',
    'incoming-arrow', 'incoming-copy', 'incoming-time',
    'threat-arcs', 'threat-copy', 'stamina', 'stamina-bar', 'fov', 'fov-value', 'goal-world', 'unit-markers','ammo-world','medkit-world',
    'field-voice','field-speaker','field-line','squad-orders','battle-voice',
  ].map(id => [id, get(id)]));
  if (!globalThis.THREE) {
    ui.start.textContent = '无法载入 3D 引擎';
    return;
  }
  const T = THREE, mobile = matchMedia('(pointer: coarse)').matches;
  const { clamp, mix, smooth } = C;
  const settingsKey = 'songgufeng-settings-v1';
  const pressed = new Set();
  const magazine = 5;
  let state, mode = 'title', aiming = false, wasLocked = false, lockPending = false;
  let needsRender = true, lastAudioAt = -Infinity;
  let saved = null, settings = { quality:'high', volume:65, sensitivity:100, aimSensitivity:65, aimMode:'hold', fov:65, battleVoice:true };
  try {
    saved = C.decodeSave(localStorage.getItem(C.storageKey));
    const stored = JSON.parse(localStorage.getItem(settingsKey));
    if (stored) {
      if (stored.quality === 'low') settings.quality = 'low';
      if (Number.isFinite(stored.volume)) settings.volume = clamp(stored.volume, 0, 100);
      if (Number.isFinite(stored.sensitivity)) settings.sensitivity = clamp(stored.sensitivity, 35, 200);
      if (Number.isFinite(stored.aimSensitivity)) settings.aimSensitivity = clamp(stored.aimSensitivity, 20, 110);
      if (stored.aimMode === 'toggle') settings.aimMode = 'toggle';
      if (Number.isFinite(stored.fov)) settings.fov = clamp(stored.fov, 55, 85);
      if(stored.battleVoice===false) settings.battleVoice=false;
    }
  } catch { /* Storage can be unavailable in private or file-based sessions. */ }

  let renderer;
  try {
    renderer = new T.WebGLRenderer({ canvas: ui.view, antialias: true, powerPreference: 'high-performance' });
  } catch {
    ui.start.textContent = '需要 WebGL 2';
    ui.support.textContent = '请在支持 WebGL 2 并开启硬件加速的桌面浏览器中打开。';
    return;
  }

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(64, 1, .055, 1050);
  camera.rotation.order = 'YXZ';
  scene.add(camera);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;

  const landscape = C.buildLandscape(scene);
  const cinematic = C.createCinematicPipeline(renderer);
  const viewModel = C.viewWeapon(camera);
  const audio = C.createAudio();
  const guide = C.actor(scene,'guide',0,12,0,0,landscape);
  const friend = C.actor(scene,'friend',C.points.ally.x,C.points.ally.s,-2.42,0,landscape);
  const captain = C.actor(scene,'captain',-13.9,43.5,2.65,0,landscape);
  const medic = C.actor(scene,'guide',C.points.aid.x-2,C.points.aid.s+1.8,-.7,0,landscape);
  placeActor(medic,medic.x,medic.s);
  C.pose(medic, 0, 'seated');
  // Scheduled battlefield cues run on stage time, even when hold progress pauses.
  const strikes = [
    [[4,14,9,4.6],[11,20,27,4.2],[18,-2,26,6.5,'heavy']],
    [[3,9,57,4.8],[11,-3,46,5.3],[20,22,57,4.2],[29,8,52,0,'air'],[38,-19,46,6.7,'heavy'],
      [47,6,64,6.7,'heavy'],[56,-3,43,4.8],[64,25,58,5.5],[73,-17,53,6.4,'heavy'],[82,-24,45,4.7]],
    [[2,8,77,6.9,'heavy'],[10,-33,88,4.9],[17,-33,103,5.5],[24,26,114,5.6],[32,20,122,0,'air'],
      [39,-23,128,5.1],[46,-47,121,6.8,'heavy'],[53,22,147,5.9],[60,2,150,5.0],[69,-34,136,5.4]],
    [[5,5,166,4.8],[11,-1,176,5.4],[18,-34,182,6.6,'heavy'],[25,-18,187,4.6]],
    [[5,-2,219,5.6],[14,-30,201,5.2],[23,10,218,6.8,'heavy'],[32,-9,209,4.7],[41,7,221,0,'air'],
      [50,-35,216,6.8,'heavy'],[59,-15,228,4.8],[68,-35,231,7.2,'heavy'],[77,-17,226,4.7],
      [86,-24,221,0,'air'],[96,3,218,6.9,'heavy'],[105,-29,214,5.1],[114,14,233,7.2,'heavy'],
      [124,-32,207,4.5],[133,-16,227,6.8,'heavy'],[142,-27,220,4.9],[152,-4,227,5.0],[162,-35,238,6.7,'heavy']],
    [],
  ];

  const forward = new T.Vector3(), hitTest = new T.Vector3();
  const ray = new T.Raycaster(), origin = new T.Vector3(), target = new T.Vector3(), throwOrigin = new T.Vector3();
  const muzzle = new T.Vector3(), trailAim = new T.Vector3(), goalScreen = new T.Vector3();
  const modelProbe=new T.Vector3();
  const rifleTip=new T.Vector3(0,.055,-.602);
  const rifleBounds=[[0,.055,-.65],[-.14,.085,-.57],[.14,.085,-.57],[-.20,-.18,-.33],[.25,-.28,-.10]];
  const palmBounds=[[0,0,-.10],[-.07,-.10,0],[.07,.06,0]];
  const effects = [];
  const lootEye = new T.Vector3(), lootPosition = new T.Vector3();
  const unitAnchor = new T.Vector3(), screenPoint = new T.Vector3();
  const unitMarkers = Array.from({length:18},()=>document.createElement('i'));
  ui['unit-markers'].append(...unitMarkers);
  const sparkMat = new T.MeshBasicMaterial({ color: 0xffd584 });
  const spark = new T.Mesh(new T.IcosahedronGeometry(.048, 0), sparkMat);
  spark.visible = false;
  spark.frustumCulled = false;
  scene.add(spark);
  const prefReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let flashTime = 0;
  const threats = C.createThreats();
  const stationPressure = C.createStationPressure();
  const threatArcs = [...ui['threat-arcs'].children];
  const battle = C.createBattle(scene, landscape, {
    fire: npcFire, fall: npcFall, call:fieldCall,
    aim(actor, active) {
      if (active) threats.report(actor.id, 'aim', actor.x, actor.s, state.time);
      else threats.stopAim(actor.id, state.time);
    },
  });
  const fieldLines={
    contact:{zh:'发现敌人！',en:'Contact! Enemy ahead!'},
    cover:{zh:'快找掩护！',en:'Get to cover!'},
    support:{zh:'需要支援！',en:'I need help over here!'},
    wounded:{zh:'有人倒下了！注意周围。',en:'Someone is down. Stay alert!'},
    followAck:{zh:'收到。散开，跟上！',en:'Copy. Spreading out.'},
    holdAck:{zh:'明白，我就地掩护。',en:'Copy. Holding here.'},
    supportAck:{zh:'听到了，我过来接应。',en:'Copy. On my way to help.'},
  };
  const orderKeys={Digit1:'follow',Digit2:'hold',Digit3:'support'};
  const ordnance = C.createOrdnance(scene, landscape, {
    blast: onBlast,
    incoming(x,s) {
      const side=directionTo(x,s);
      if(side.distance<37) audio.incoming(side.distance,side.pan);
    },
    air(x,s) {
      const side=directionTo(x,s);
      if(side.distance<90) audio.airPass(side.pan);
    },
    land(x,s) {
      const side=directionTo(x,s);
      if(side.distance<41) audio.metal(.055);
    },
  },prefReduced);

  function setText(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }

  function resize() {
    const w = ui.view.clientWidth, h = ui.view.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, settings.quality === 'high' ? 1.5 : 1));
    renderer.setSize(w, h, false);
    cinematic.resize();
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    needsRender = true;
  }

  function applySettings() {
    ui.quality.value = settings.quality;
    ui.volume.value = settings.volume;
    ui.sensitivity.value = settings.sensitivity;
    ui['aim-sensitivity'].value = settings.aimSensitivity;
    ui['aim-mode'].value = settings.aimMode;
    ui['battle-voice'].value = settings.battleVoice?'on':'off';
    ui.fov.value = settings.fov;
    setText(ui['fov-value'],settings.fov+'°');
    landscape.setQuality(settings.quality);
    audio.setVolume(settings.volume / 100);
    audio.setSpeechEnabled(settings.battleVoice);
    resize();
  }
  applySettings();
  window.addEventListener('resize', resize);
  ui.quality.addEventListener('change', () => {
    settings.quality = ui.quality.value;
    applySettings();
    try { localStorage.setItem(settingsKey, JSON.stringify(settings)); } catch {}
  });
  for (const [id,key] of [['volume','volume'],['sensitivity','sensitivity'],['aim-sensitivity','aimSensitivity'],['fov','fov']]) {
    ui[id].addEventListener('input', () => {
      settings[key] = +ui[id].value;
      if(key==='volume') audio.setVolume(settings.volume / 100);
      if(key==='fov') setText(ui['fov-value'],settings.fov+'°');
      try { localStorage.setItem(settingsKey, JSON.stringify(settings)); } catch {}
    });
  }
  ui['aim-mode'].addEventListener('change', () => {
    settings.aimMode = ui['aim-mode'].value;
    aiming = false;
    try { localStorage.setItem(settingsKey, JSON.stringify(settings)); } catch {}
  });
  ui['battle-voice'].addEventListener('change',()=>{
    settings.battleVoice=ui['battle-voice'].value==='on';
    audio.setSpeechEnabled(settings.battleVoice);
    try { localStorage.setItem(settingsKey,JSON.stringify(settings)); } catch {}
  });

  function saveCheckpoint(checkpoint, complete = false) {
    state.checkpoint = checkpoint;
    state.retry = { checkpoint, time: state.time, route: state.route, shots: state.shots, grenades: state.grenades,
      health: state.health, spentMedkits: [...state.spentMedkits], complete };
    saved = state.retry;
    try { localStorage.setItem(C.storageKey, JSON.stringify(saved)); } catch {}
  }

  function refreshTitle() {
    ui.continue.hidden = !saved || saved.complete;
    if (saved && !saved.complete) {
      ui.continue.textContent = saved.checkpoint === 'start' ? '继续任务' : '继续检查点';
    }
  }

  function dialogue(speaker, text, duration = 4.5, spatial = null) {
    state.caption = { speaker, text, until: state.time + duration, spatial };
  }

  function fieldCall(actor,event,target=null,urgent=false) {
    if(mode!=='playing' || state.report || !urgent && state.fieldCaption?.until>state.time) return false;
    const bearing=directionTo(actor.x,actor.s);
    if(!urgent && bearing.distance>46) return false;
    const line=fieldLines[event];
    const hostile=actor.team==='enemy';
    const source=hostile?actor:target||actor;
    state.fieldCaption={ speaker:hostile?'敌军喊话':'战友',text:line.zh,until:state.time+(urgent?2.8:2.4),
      x:source.x,s:source.s };
    audio.voice({...line,lang:hostile?'en':'zh'},bearing.distance,bearing.pan,urgent);
    return true;
  }

  function giveOrder(type) {
    ui['squad-orders'].hidden=true;
    const {count,speaker}=battle.issueOrder(type,state,state.stage);
    if(!count) {
      toast('附近没有可响应的战友');
      updateHUD();
      return;
    }
    toast(C.squadOrders[type].label+'　·　'+count+' 名战友响应');
    fieldCall(speaker,type+'Ack',null,true);
    updateHUD();
  }

  function toast(text, duration = 3.3) {
    state.notice = { text, until: state.time + duration };
  }

  function hint(text, duration = 8) {
    state.hint = { text, until: state.time + duration };
  }

  function lockMouse() {
    if (!ui.view.requestPointerLock || document.pointerLockElement || lockPending) return;
    lockPending = true;
    try {
      const result = ui.view.requestPointerLock();
      result?.catch(() => { lockPending = false; });
    } catch {
      lockPending = false;
    }
  }

  function releaseMouse() {
    pressed.clear();
    aiming = false;
    if(state) state.triggerUntil=-10;
    ui['squad-orders'].hidden=true;
    if (document.pointerLockElement === ui.view) document.exitPointerLock();
  }

  function switchMode(next) {
    mode = next;
    needsRender = true;
    lastAudioAt = -Infinity;
    ui.menu.hidden = mode !== 'title';
    ui.hud.hidden = mode === 'title' || mode === 'complete';
    ui.panel.hidden = mode === 'title' || mode === 'playing';
    viewModel.group.visible = mode !== 'title';
    if (mode !== 'playing') viewModel.palm.visible = false;
    if (mode !== 'playing') ui['goal-world'].hidden=true;
    ui['unit-markers'].hidden=mode!=='playing';
    if(mode!=='playing') ui['ammo-world'].hidden=true;
    if(mode!=='playing') ui['medkit-world'].hidden=true;
    if (mode !== 'playing') {
      releaseMouse();
      audio.ambience(50, false, false);
      audio.stopSpeech();
    }
    if (mode === 'title') {
      ui.damage.style.opacity = 0;
      ui['low-health'].style.opacity = 0;
      ui.panel.hidden = true;
      refreshTitle();
      ui.start.focus({ preventScroll: true });
    }
    if (!ui.panel.hidden) ui['panel-main'].focus({ preventScroll: true });
  }

  function reset(checkpoint, snapshot = null) {
    const p = C.checkpoints[checkpoint];
    const time = snapshot?.time || 0;
    landscape.resetTerrain();
    ordnance.clear();
    battle.reset();
    threats.reset();
    stationPressure.reset();
    const spawn=landscape.openPosition(p.x,p.s)??p;
    state = {
      x: spawn.x, s: spawn.s, yaw: p.yaw, pitch: .029, stage: p.stage, time,
      health: snapshot?.health ?? C.vitalRules.maximum, spentMedkits: new Set(snapshot?.spentMedkits),
      ammo: magazine, reserve: p.stage >= 4 ? 40 : 30, shots: snapshot?.shots || 0,
      grenades: snapshot?.grenades ?? (p.stage >= 4 ? 4 : 3), throwAt: -10, soundAt: 0,
      route: snapshot?.route || '', checkpoint, retry: snapshot, passed: new Set(),
      eye: C.walkHeight(spawn.x,spawn.s) + 1.62, crouch: 0, step: 0, bob: 0, foot: 0, rifleRoom:1,
      sprint: 0, stamina: 7.4, winded: false, aim: 0, recoil: 0, reload: 0, shotAt: -10,
      lastHit: time - 10, hitMarker: -10, killMarker: -10, triggerUntil: -10, hurt: 0, shake: 0, reunited: p.stage >= 4,
      trail: [], lastCrumb:spawn, foundAge: 0, ambientAt: time + 10, nextCall: time,
      panelAt: 0, report: false, stageAt: time, holdTime: 0, blastIndex: 0, resupply: false,
    };
    for(const kit of C.medkits) landscape.showMedkit(kit.id,!state.spentMedkits.has(kit.id));
    placeActor(guide,C.routeX(C.entry,p.s+7)-.35,p.s+7);
    guide.root.visible = p.stage === 0;
    const rest=landscape.openPosition(medic.x+1.1,medic.s+1.4,C.bodyRadius,true);
    state.escortRest=rest??{x:medic.x+1.1,s:medic.s+1.4};
    const waiting=p.stage>=4?state.escortRest:C.points.ally;
    placeActor(friend,waiting.x,waiting.s);
    friend.yaw = -.69;
    friend.root.visible = p.stage >= 2;
    C.pose(friend, 0, 'seated');
    placeActor(captain,p.stage>=4?C.points.report.x:-13.9,p.stage>=4?C.points.report.s:43.5);
    captain.yaw = p.stage >= 4 ? 2.5 : -1.35;
    for (const item of effects) {
      scene.remove(item.object);
      item.object.geometry.dispose();
      item.object.material.dispose();
    }
    effects.length = 0;
    flashTime = 0;
    spark.visible = false;
    landscape.flash.intensity = 0;
    landscape.clearDust();
    scene.updateMatrixWorld(true);
    setStage(p.stage);
    if (p.stage === 0) {
      dialogue('战友', '听见山下的引擎声了吗？班长在石脊，跟我来。', 6.2, guide);
      hint('W A S D 移动　·　鼠标观察　·　Shift 奔跑', 9);
    } else if (p.stage === 1) {
      dialogue('班长', '都到这边来。公路上又有动静。', 5.4, captain);
    } else if (p.stage === 2) {
      dialogue('班长', '小周在焦木那边失联了。把人接回来。', 5.8);
    } else {
      dialogue('救护员', '我接住了。给我一点时间，别离开阵地。', 6, medic);
    }
    updateHUD();
  }

  function play(checkpoint, snapshot = null) {
    audio.unlock();
    reset(checkpoint, snapshot);
    saveCheckpoint(checkpoint);
    switchMode('playing');
    ui.view.focus({ preventScroll: true });
    lockMouse();
  }

  function panel(kind) {
    ui.options.hidden = kind !== 'paused';
    ui.results.hidden = kind !== 'complete';
    if (kind === 'paused') {
      ui['panel-title'].textContent = '任务暂停';
      ui['panel-copy'].textContent = '游戏时间已暂停。';
      ui['panel-main'].textContent = '继续任务';
    } else if (kind === 'failed') {
      ui['panel-title'].textContent = '任务中断';
      ui['panel-copy'].textContent = '你未能抵达集合点。可以从最近的检查点重新出发。';
      ui['panel-main'].textContent = '重试检查点';
    } else {
      ui['panel-title'].textContent = '阵地仍在';
      ui['panel-copy'].textContent = '小周已交给救护员。班长收到了你的报告。';
      ui['panel-main'].textContent = '重玩第一关';
      const sec = Math.floor(state.time);
      const duration = Math.floor(sec / 60) + ' 分 ' + (sec % 60) + ' 秒';
      const rows = [['任务用时', duration], ['搜索路线', state.route === 'gully' ? '石沟' : state.route === 'crest' ? '焦木岭' : '山脊'],
        ['战友', '已交接']];
      ui.results.replaceChildren(...rows.map(([label, value]) => {
        const row = document.createElement('div'), term = document.createElement('dt'), detail = document.createElement('dd');
        term.textContent = label;
        detail.textContent = value;
        row.append(term, detail);
        return row;
      }));
    }
    switchMode(kind);
  }

  ui.start.addEventListener('click', () => play('start'));
  ui.continue.addEventListener('click', () => {
    if (saved && !saved.complete) play(saved.checkpoint, saved);
  });
  ui.pause.addEventListener('click', () => { if (mode === 'playing') panel('paused'); });
  ui['panel-menu'].addEventListener('click', () => switchMode('title'));
  ui['panel-main'].addEventListener('click', () => {
    if (mode === 'paused') {
      switchMode('playing');
      ui.view.focus({ preventScroll: true });
      lockMouse();
    } else if (mode === 'failed') {
      play(state.checkpoint, state.retry);
    } else if (mode === 'complete') {
      play('start');
    }
  });

  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === ui.view;
    lockPending = false;
    if (wasLocked && !locked && mode === 'playing') panel('paused');
    if (locked && mode !== 'playing') document.exitPointerLock();
    wasLocked = locked;
  });
  document.addEventListener('pointerlockerror', () => { lockPending = false; });
  window.addEventListener('blur', () => {
    if (mode === 'playing') panel('paused');
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && mode === 'playing') panel('paused');
  });
  document.addEventListener('keydown', event => {
    if (mode !== 'playing') return;
    if (event.code === 'Escape') {
      panel('paused');
      return;
    }
    if(event.code==='KeyQ' || !ui['squad-orders'].hidden && orderKeys[event.code]) {
      event.preventDefault();
      if(event.repeat) return;
      if(event.code==='KeyQ') ui['squad-orders'].hidden=!ui['squad-orders'].hidden;
      else giveOrder(orderKeys[event.code]);
      return;
    }
    if (!/^(Key[WASDCREG]|Shift(Left|Right)|Control(Left|Right)|Alt(Left|Right)|Arrow(Left|Right|Up|Down))$/.test(event.code)) return;
    event.preventDefault();
    pressed.add(event.code);
    if (event.repeat) return;
    if (event.code === 'KeyR') startReload();
    if (event.code === 'KeyG') throwGrenade();
    if (event.code === 'KeyE') interact();
  });
  document.addEventListener('keyup', e => pressed.delete(e.code));
  document.addEventListener('mousemove', event => {
    if (mode !== 'playing' || (document.pointerLockElement !== ui.view && !event.altKey)) return;
    const factor = settings.sensitivity * .000021 * (aiming ? settings.aimSensitivity / 100 : 1);
    state.yaw -= event.movementX * factor;
    state.pitch = clamp(state.pitch - event.movementY * factor, -1.45, 1.45);
  });
  ui.view.addEventListener('mousedown', event => {
    if (mode !== 'playing') return;
    if (event.button === 2) aiming = settings.aimMode === 'toggle' ? !aiming : true;
    if (event.button === 0) {
      if ((state.reload > 0 && state.reload <= .15) || state.time-state.shotAt >= .24 && state.time-state.shotAt < .35) {
        state.triggerUntil=state.time+.17;
      } else shoot();
    }
  });
  window.addEventListener('mouseup', event => {
    if (event.button === 2 && settings.aimMode === 'hold') aiming = false;
  });
  ui.view.addEventListener('contextmenu', event => event.preventDefault());
  ui.view.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    if (mode === 'playing') panel('paused');
  });

  function setStage(stage) {
    state.stage = stage;
    state.stageAt = state.time;
    state.holdTime = 0;
    state.blastIndex = 0;
    stationPressure.reset();
    const data = C.stages[stage];
    setText(ui['objective-index'], '阶段 ' + String(stage + 1).padStart(2, '0') + '　/　06');
    setText(ui['objective-title'], data.title);
    setText(ui['objective-detail'], data.detail);
  }

  function within(x, s, distance) {
    return Math.hypot(state.x - x, state.s - s) <= distance;
  }

  function holdPoint() {
    return state.stage === 1 ? C.points.firstHold : state.stage === 4 ? C.points.lastHold : null;
  }

  function changingShelter() {
    return state.stage === 4 && state.holdTime >= C.shelterChangeAt && !state.passed.has('shelter');
  }

  function nearestAmmo(radius) {
    let nearest=null, best=radius;
    const eye=lootEye.set(state.x,state.eye,-state.s);
    for(const actor of battle.members) {
      const drop=actor.ammoDrop;
      if(!actor.death?.settled || !drop?.rounds) continue;
      const distance=Math.hypot(drop.x-state.x,drop.s-state.s);
      if(distance>best) continue;
      lootPosition.set(drop.x,C.ground(drop.x,drop.s)+.35,-drop.s);
      if(landscape.occludes(eye,lootPosition)) continue;
      nearest=actor;
      best=distance;
    }
    return nearest;
  }

  function nearestMedkit(radius) {
    let best=radius, nearest=null;
    const eye=lootEye.set(state.x,state.eye,-state.s);
    for(const kit of C.medkits) {
      if(state.spentMedkits.has(kit.id)) continue;
      const distance=Math.hypot(kit.x-state.x,kit.s-state.s);
      if(distance>best) continue;
      lootPosition.set(kit.x,C.ground(kit.x,kit.s)+.41,-kit.s);
      if(landscape.occludes(eye,lootPosition)) continue;
      nearest=kit;
      best=distance;
    }
    return nearest;
  }

  function interaction() {
    if (state.report) return null;
    if (state.stage === 2 && within(friend.x,friend.s,3.25) &&
      !landscape.occludes(lootEye.set(state.x,state.eye,-state.s),
        lootPosition.set(friend.x,C.ground(friend.x,friend.s)+.75,-friend.s))) {
      return {type:'rescue',label:'接应小周'};
    }
    if (state.stage === 4 && !state.resupply && within(-22.8, 221, 2.35)) return {type:'resupply',label:'领取弹药'};
    const end = C.points.report;
    if (state.stage === 5 && within(end.x, end.s, 4.15)) return {type:'report',label:'向班长报告'};
    const medkit=state.health<C.vitalRules.maximum?nearestMedkit(2.6):null;
    if(medkit) return {type:'medkit',medkit,label:'使用医药包'};
    const actor=nearestAmmo(2.75);
    if(!actor) return null;
    const side=actor.team==='ally'?'友军':'敌军';
    return {type:'loot',actor,side,label:'拾取'+side+'弹药 · '+actor.ammoDrop.rounds+' 发'};
  }

  function interact() {
    const action = interaction();
    if (!action) return;
    if (action.type === 'rescue') {
      state.reunited = true;
      state.trail.push({ x: state.x, s: state.s });
      state.lastCrumb = { x: state.x, s: state.s };
      state.reserve = Math.max(state.reserve, 18);
      setStage(3);
      dialogue('小周', '我能走。前面的岩石后面，有条路下去。', 5.6, friend);
    } else if (action.type === 'resupply') {
      state.resupply = true;
      state.reserve += 15;
      state.grenades = Math.min(6,state.grenades+2);
      audio.metal();
      toast('补给　步枪弹药与手榴弹');
      if(!state.ammo) startReload();
    } else if(action.type==='medkit') {
      const healed=C.applyMedkit(state.health);
      const restored=healed-state.health;
      if(restored<=0) return;
      state.health=healed;
      state.spentMedkits.add(action.medkit.id);
      landscape.showMedkit(action.medkit.id,false);
      audio.cloth(0);
      toast('医药包　恢复 '+Math.ceil(restored)+' 点生命');
    } else if (action.type === 'loot') {
      const rounds=battle.takeAmmo(action.actor);
      if(!rounds) return;
      state.reserve+=rounds;
      audio.metal(.16);
      toast('已拾取'+action.side+'弹药　+'+rounds+' 发');
      if(!state.ammo) startReload();
    } else if (action.type === 'report') {
      state.report = true;
      state.panelAt = state.time + 9.4;
      dialogue('你', '班长，小周交给救护员了。背坡还在我们手里。', 4.7);
    }
  }

  function damagePlayer(amount, impulse, source) {
    if (state.report || mode !== 'playing' || !source?.blast && state.time - state.lastHit < .36) return;
    if (source) threats.report(source.id, 'hit', source.x, source.s, state.time);
    state.health = Math.max(0, state.health - amount);
    state.lastHit = state.time;
    state.hurt = Math.max(state.hurt,impulse);
    if (!state.health) panel('failed');
  }

  function onBlast(x,s,radius,source) {
    const side = directionTo(x, s);
    const heavy=source==='heavy';
    audio.boom(side.distance, side.pan);
    state.shake = Math.max(state.shake, (heavy?1.42:.97) * (1 - smooth(7, heavy?62:47, side.distance)));
    battle.scatter(x,s,radius,source);
    if(side.distance>radius || state.stage===5) return;
    origin.set(x,C.ground(x,s)+.69,-s);
    target.set(state.x,state.eye-.21,-state.s);
    const sheltered=landscape.occludes(origin,target);
    const coverFactor=sheltered?(heavy?.58:.24):1;
    const power=(1-smooth(0,radius,side.distance))*coverFactor*(1-state.crouch*(heavy?.20:.38));
    if(power>.08) damagePlayer(Math.round(power*(C.bombardment[source]?.damage??24)),.78,
      { id:source+'-'+x+'-'+s,x,s,blast:true });
  }

  function throwGrenade() {
    if(state.stage===5 || state.report || state.time-state.throwAt<.87) return;
    if(!state.grenades) {
      toast('手榴弹已用完',1.8);
      return;
    }
    state.grenades--;
    state.throwAt=state.time;
    state.throwPending=true;
    state.reload=0;
    audio.metal(.14);
  }

  function releaseGrenade() {
    const { x, s, eye, yaw, pitch }=state;
    forward.set(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
    origin.set(x,eye-.22,-s);
    throwOrigin.copy(origin).addScaledVector(forward,.62);
    const room=landscape.clearance(origin,throwOrigin,.10);
    if(room<1) throwOrigin.lerp(origin,1-room*.72);
    state.throwPending=false;
    ordnance.toss(throwOrigin,forward);
  }

  function narrative(dt) {
    const { firstHold, fork, aid, lastHold, report } = C.points;
    const elapsed = state.time - state.stageAt;
    const point = holdPoint();
    if (changingShelter() && C.withinHold(C.points.lastShelter, state.x, state.s)) {
      state.passed.add('shelter');
      toast('已转入岩缝');
      setText(ui['objective-detail'], C.stages[4].detail);
    }
    if (point && !changingShelter() && C.withinHold(point, state.x, state.s)) state.holdTime += dt;
    const scheduled = strikes[state.stage][state.blastIndex];
    if (scheduled && elapsed >= scheduled[0]) {
      const [,x,s,radius,kind='mortar']=scheduled;
      if(kind==='air') ordnance.raid(x,s);
      else ordnance.queue(x,s,radius,kind);
      state.blastIndex++;
    }
    const occupying=Boolean(point && C.withinHold(point,state.x,state.s));
    const nearStrike=ordnance.pending.some(p=>Math.hypot(state.x-p.x,state.s-p.s)<p.radius+3);
    const targeted=stationPressure.check(state,dt,state.stage,occupying,nearStrike);
    if(targeted) ordnance.queue(targeted.x,targeted.s,targeted.radius,targeted.kind,targeted.delay);
    if (state.stage === 0 && within(firstHold.x, firstHold.s, 5.6)) {
      setStage(1);
      saveCheckpoint('first');
      dialogue('班长', '先把这儿守住！有动静就贴着石头走。', 5.8, captain);
      hint('炮击预警出现时，按 Shift 冲出落点范围', 8);
    } else if (state.stage === 1 && C.holdFraction(firstHold, state.holdTime) >= 1) {
      setStage(2);
      state.reserve = Math.max(24, state.reserve);
      state.grenades = Math.max(2,state.grenades);
      saveCheckpoint('search');
      dialogue('班长', '小周没回来。在焦木那边找找，找到就往背坡带。', 6.1);
      toast('检查点 · 接应小周');
    } else if (state.stage === 2) {
      if (within(fork.x, fork.s, 6) && !state.passed.has('fork')) {
        state.passed.add('fork');
        hint('左侧石沟　·　右侧焦木岭', 8);
      }
      if (state.s > 90 && state.s < 144) {
        const left = Math.abs(state.x - C.routeX(C.gully, state.s));
        const right = Math.abs(state.x - C.routeX(C.crest, state.s));
        if (Math.abs(left - right) > 9) state.route = left < right ? 'gully' : 'crest';
      }
      if (within(friend.x, friend.s, 34) && state.time > state.nextCall) {
        const side = directionTo(friend.x, friend.s);
        audio.cloth(side.pan);
        dialogue('小周', '我在石头旁边……听得见吗？', 4.7, friend);
        audio.call('我在石头旁边。听得见吗？', side.distance);
        state.nextCall = state.time + 15;
      }
    } else if (state.stage === 3 && within(aid.x, aid.s, 5.2) && Math.hypot(friend.x - state.x, friend.s - state.s) < 9.0) {
      setStage(4);
      state.reserve = Math.max(state.reserve, 36);
      placeActor(captain,report.x,report.s);
      captain.yaw = 2.5;
      state.grenades = Math.max(4,state.grenades);
      saveCheckpoint('last');
      dialogue('救护员', '人交给我！背坡这里有医药包。', 5.4, medic);
      toast('检查点 · 背坡');
    } else if (state.stage === 4) {
      if (changingShelter() && !state.passed.has('shelter-called')) {
        state.passed.add('shelter-called');
        setText(ui['objective-detail'], '炮火压住了外沿，转到左侧岩缝。');
        dialogue('班长', '外沿守不住了，往左面的岩缝退！', 5.5, captain);
        ordnance.queue(-9,220,7.4,'heavy');
      }
      if (state.holdTime > 55 && !state.passed.has('last-2')) {
        state.passed.add('last-2');
        dialogue('班长', '石头后面还有一箱弹药。小周能听见我们。', 5.25);
      }
      if (state.holdTime > 109 && !state.passed.has('last-3')) {
        state.passed.add('last-3');
        dialogue('救护员', '快好了，再给我一点时间。', 4.6, medic);
      }
      if (C.holdFraction(lastHold, state.holdTime) >= 1) {
        setStage(5);
        dialogue('班长', '上坡来，告诉我小周怎么样了。', 5, captain);
      }
    } else if (state.stage === 5 && state.report) {
      if (state.time + 4.1 >= state.panelAt && !state.passed.has('report')) {
        state.passed.add('report');
        dialogue('班长', '听到了。把三连的位置报上去，我们还在。', 4.1, captain);
      }
      if (state.time >= state.panelAt) {
        saveCheckpoint(state.checkpoint, true);
        panel('complete');
      }
    }
    if (state.stage < 5 && state.time >= state.ambientAt) {
      audio.shot(75 + Math.random() * 55, Math.random() * 1.6 - .8);
      state.ambientAt = state.time + 11 + Math.random() * 8;
    }
  }

  function stepPlayer(dt) {
    const turn = Number(pressed.has('ArrowLeft')) - Number(pressed.has('ArrowRight'));
    state.yaw += turn * dt * (aiming ? 1.1 : 1.75);
    const tilt = Number(pressed.has('ArrowUp')) - Number(pressed.has('ArrowDown'));
    state.pitch = clamp(state.pitch + tilt * dt * 1.05, -1.45, 1.45);
    const fb = Number(pressed.has('KeyW')) - Number(pressed.has('KeyS'));
    const lr = Number(pressed.has('KeyD')) - Number(pressed.has('KeyA'));
    const crouching = pressed.has('KeyC') || pressed.has('ControlLeft') || pressed.has('ControlRight');
    if (state.stamina < .1) state.winded = true;
    if (state.stamina > 2.25) state.winded = false;
    const sprinting = fb > 0 && !aiming && !crouching && !state.winded &&
      (pressed.has('ShiftLeft') || pressed.has('ShiftRight')) && !state.report;
    state.stamina = clamp(state.stamina + (sprinting ? -1 : .54) * dt, 0, 7.4);
    state.crouch = mix(state.crouch, Number(crouching), 1 - Math.exp(-dt * 13));
    state.sprint = mix(state.sprint, Number(sprinting), 1 - Math.exp(-dt * 9));
    const pace = crouching ? 1.27 : aiming ? 1.58 : mix(2.32, 4.26, state.sprint);
    const distance = !state.report && (fb || lr) ? pace * dt / Math.hypot(fb, lr) : 0;
    const sin = Math.sin(state.yaw), cos = Math.cos(state.yaw);
    const dx = (lr * cos - fb * sin) * distance, ds = (fb * cos + lr * sin) * distance;
    const oldX = state.x, oldS = state.s;
    if (distance && landscape.canTraverse(state.x,state.s,state.x+dx,state.s+ds)) {
      state.x += dx;
      state.s += ds;
    } else if (distance) {
      if (landscape.canTraverse(state.x,state.s,state.x+dx,state.s)) state.x += dx;
      if (landscape.canTraverse(state.x,state.s,state.x,state.s+ds)) state.s += ds;
    }
    const travelled = Math.hypot(state.x - oldX, state.s - oldS);
    state.step += travelled * (sprinting ? 5.2 : 7.2);
    state.foot += travelled;
    if (state.foot >= (sprinting ? 1.18 : .86)) {
      audio.footstep('ground', crouching ? .48 : sprinting ? 1.23 : .85);
      state.foot = 0;
    }
    state.bob = mix(state.bob, clamp(travelled / dt / 2.1, 0, 1.42), 1 - Math.exp(-dt * 8));
    const floor=C.walkHeight(state.x,state.s);
    const eyeHeight=floor+mix(1.64,1.10,state.crouch);
    state.eye=Math.max(floor+.76,mix(state.eye,eyeHeight,1-Math.exp(-dt*17)));
    state.aim = mix(state.aim, Number(aiming && !state.reload && !state.report), 1 - Math.exp(-dt * 12));
    state.recoil *= Math.exp(-dt * 13);
    state.hurt *= Math.exp(-dt * 2.95);
    state.shake *= Math.exp(-dt * 2.37);
    if (state.reload > 0) {
      state.reload -= dt;
      if (state.reload <= 0) {
        const amount = Math.min(magazine - state.ammo, state.reserve);
        state.ammo += amount;
        state.reserve -= amount;
        state.reload = 0;
        audio.metal(.16);
      }
    }
    state.health=C.recoverHealth(state.health,state.time-state.lastHit,dt);
  }

  function placeActor(actor,x,s) {
    const open=landscape.openPosition(x,s,C.bodyRadius,true);
    actor.x=open?.x??x;
    actor.s=open?.s??s;
    actor.moving=0;
  }

  function moveActor(actor, x, s, goalSpeed, dt) {
    const dx = x - actor.x, ds = s - actor.s;
    const dist = Math.hypot(dx, ds), stride = Math.min(dist, goalSpeed * dt);
    const heading=Math.atan2(dx,ds);
    if(stride>.001) for(const turn of [0,.52,-.52,1.04,-1.04,1.55,-1.55]) {
      const angle=heading+turn;
      const nx=actor.x+Math.sin(angle)*stride, ns=actor.s+Math.cos(angle)*stride;
      if(!landscape.canTraverse(actor.x,actor.s,nx,ns,C.bodyRadius,true)) continue;
      actor.x=nx;
      actor.s=ns;
      actor.yaw+=angleDelta(-angle,actor.yaw)*Math.min(1,dt*7);
      actor.moving=mix(actor.moving,stride/dt,1-Math.exp(-dt*9));
      return;
    }
    actor.moving*=Math.exp(-dt*8);
  }

  function angleDelta(to, from) {
    return Math.atan2(Math.sin(to - from), Math.cos(to - from));
  }

  function directionTo(x, s) {
    const delta = angleDelta(Math.atan2(state.x - x, s - state.s), state.yaw);
    return { delta, pan: -Math.sin(delta), distance: Math.hypot(x - state.x, s - state.s) };
  }

  function updateAllies(dt) {
    guide.root.visible = state.stage === 0;
    if (guide.root.visible) {
      const next = Math.min(42, Math.max(guide.s, state.s + 8));
      moveActor(guide,C.routeX(C.entry,next)-.21,next,3.1,dt);
      C.pose(guide, dt, 'idle');
    }
    friend.root.visible = state.stage >= 2;
    let pose = 'seated';
    if (state.reunited && state.stage === 3) {
      state.foundAge += dt;
      if (Math.hypot(state.x - state.lastCrumb.x, state.s - state.lastCrumb.s) > .44) {
        state.lastCrumb = { x: state.x, s: state.s };
        state.trail.push(state.lastCrumb);
      }
      const gap = Math.hypot(friend.x - state.x, friend.s - state.s);
      if (state.trail.length && state.foundAge > .45 && gap > 2.2) {
        const at = state.trail[0];
        if (Math.hypot(friend.x-at.x,friend.s-at.s)<.20) state.trail.shift();
        else moveActor(friend,at.x,at.s,gap>4.9?4.22:2.81,dt);
      } else friend.moving *= Math.exp(-dt * 7);
      pose = 'limp';
    } else if (state.stage >= 4) {
      const rest=state.escortRest;
      const gap=Math.hypot(friend.x-rest.x,friend.s-rest.s);
      if (gap > .3) {
        moveActor(friend,rest.x,rest.s,2.5,dt);
        pose = 'idle';
      } else friend.moving = 0;
    }
    C.pose(friend, dt, pose);
    C.pose(captain, dt, 'idle');
    C.pose(medic, dt, 'seated');
  }



  function effectLine(from, to, color, life) {
    if(effects.length>=32) return;
    const geometry = new T.BufferGeometry().setFromPoints([from, to]);
    const material = new T.LineBasicMaterial({ color, transparent: true, opacity: .88, depthWrite: false, fog: false });
    const object = new T.Line(geometry, material);
    scene.add(object);
    effects.push({ object, life, total: life });
  }

  function npcFire(actor,victim,height) {
    if(mode!=='playing') return;
    const vector=directionTo(actor.x,actor.s);
    if(state.time-state.soundAt>.072 && vector.distance<107) {
      audio.shot(vector.distance,vector.pan);
      state.soundAt=state.time;
    }
    origin.set(actor.x,C.ground(actor.x,actor.s)+height,-actor.s);
    target.set(victim.x+(Math.random()-.50)*1.65,C.ground(victim.x,victim.s)+victim.height,
      -victim.s+(Math.random()-.50)*1.42);
    effectLine(origin,target,actor.team==='ally'?'#ffe2ac':'#e8a16a',.072);
    if(!prefReduced && flashTime<=.025 && vector.distance<52) {
      flashTime=.039;
      spark.position.copy(origin);
      landscape.flash.position.copy(origin);
    }
    const distance=Math.hypot(actor.x-victim.x,actor.s-victim.s);
    if(victim.player) {
      threats.report(actor.id,'shot',actor.x,actor.s,state.time);
      const accuracy=mix(.24,.092,smooth(7,53,distance))*(1-state.crouch*.54)*(1-state.sprint*.20);
      if(Math.random()<accuracy) damagePlayer(state.stage===4?8:7,.89,actor);
    } else {
      battle.suppress(victim,actor,1.16);
      const accuracy=mix(.70,.30,smooth(7,45,distance))*(1-victim.crouchAmount*.42);
      if(Math.random()<accuracy) battle.hit(victim,1,2.05,actor);
    }
  }

  function npcFall(actor) {
    const side=directionTo(actor.x,actor.s);
    if(side.distance<23) audio.cloth(side.pan);
    if(actor.team==='ally' && side.distance<28) {
      const witness=battle.active.find(a=>a.team==='ally' && a.health>0 && Math.hypot(a.x-actor.x,a.s-actor.s)<13);
      if(witness) fieldCall(witness,'wounded',actor);
    }
  }

  function startReload() {
    if (state.reload || state.ammo === magazine || !state.reserve || state.report) return;
    state.reload = 1.55;
    audio.metal(.22);
  }

  function shoot() {
    if (state.stage === 5 || state.report || state.reload || state.time-state.throwAt<.56 || state.time - state.shotAt < .35) return;
    if (!state.ammo) {
      audio.metal(.11);
      startReload();
      if (!state.reserve) toast('弹药耗尽，靠近倒地单位按 E 拾取');
      return;
    }
    state.ammo--;
    state.shots++;
    state.shotAt = state.time;
    state.recoil = 1;
    forward.set(-Math.sin(state.yaw)*Math.cos(state.pitch),Math.sin(state.pitch),-Math.cos(state.yaw)*Math.cos(state.pitch));
    origin.set(state.x,state.eye,-state.s);
    target.copy(origin).addScaledVector(forward,180);
    ray.set(origin,forward);
    ray.far = 180;
    const solidHit=landscape.obstacleHit(origin,target);
    if(solidHit) ray.far=solidHit.distance;
    const worldHit=ray.intersectObject(landscape.land,false)[0]??solidHit;
    let closest = worldHit?.distance ?? 180;
    let hitActor = null;
    if (worldHit) target.copy(worldHit.point);
    for (const actor of battle.targets) {
      if (actor.team !== 'enemy' || actor.health <= 0) continue;
      hitTest.set(actor.x, C.ground(actor.x, actor.s) + actor.height, -actor.s);
      const along = ray.ray.direction.dot(trailAim.subVectors(hitTest, ray.ray.origin));
      if (along <= 0 || along >= closest) continue;
      const hitRadius=(aiming ? .41 : .37)*(1-actor.crouchAmount*.18);
      if (ray.ray.distanceSqToPoint(hitTest) > hitRadius ** 2) continue;
      closest = along;
      target.copy(origin).addScaledVector(forward,along);
      hitActor = actor;
    }
    audio.shot(0, -.02);
    viewModel.rifle.localToWorld(muzzle.copy(rifleTip));
    const room=landscape.clearance(origin,muzzle,.10);
    if(room<1) muzzle.lerp(origin,1-room*.86);
    if (closest > 1.6) effectLine(muzzle, target, '#fff4be', .055);
    spark.position.copy(muzzle);
    spark.visible = !prefReduced;
    flashTime = .066;
    landscape.flash.position.copy(muzzle);
    if (!hitActor && worldHit && closest < 115) {
      landscape.addDust(worldHit.point.x, worldHit.point.y + .08, -worldHit.point.z, .75);
    }
    if (hitActor) {
      const down=battle.hit(hitActor,1,2.2,{x:state.x,s:state.s,height:state.eye-C.ground(state.x,state.s)});
      state.hitMarker = state.time + (down ? .29 : .16);
      if(down) state.killMarker=state.hitMarker;
      audio.metal(down ? .14 : .07);
    }
  }

  function updateEffects(dt) {
    flashTime = Math.max(0, flashTime - dt);
    spark.visible = flashTime > 0 && !prefReduced;
    landscape.flash.intensity = prefReduced ? 0 : flashTime * 220;
    for (let i = effects.length - 1; i >= 0; i--) {
      const item = effects[i];
      item.life -= dt;
      if (item.life > 0) {
        item.object.material.opacity = .86 * item.life / item.total;
        continue;
      }
      scene.remove(item.object);
      item.object.geometry.dispose();
      item.object.material.dispose();
      effects.splice(i, 1);
    }
  }

  function navigation() {
    const { stage, s, x } = state;
    const limit = C.points[C.stages[stage].target];
    if (changingShelter()) return C.points.lastShelter;
    if (stage === 1 || stage === 4 || stage === 5) return limit;
    if (stage === 2 && s > 147) return friend;
    const path = stage === 3 ? C.returnPath : stage === 2 && s > 76 ?
      (state.route === 'gully' || !state.route && x < -21 ? C.gully : C.crest) : C.entry;
    const goalS = Math.min(stage === 2 && s <= 76 ? C.points.fork.s : limit.s, s + 15, path.at(-1)[1]);
    return { x: C.routeX(path, goalS), s: goalS };
  }

  function updateHUD() {
    const compass = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
    const heading = ((-state.yaw * 180 / Math.PI % 360) + 360) % 360;
    setText(ui.heading, compass[Math.round(heading / 45) % 8] + '　' + String(Math.round(heading) % 360).padStart(3, '0') + '°');
    const goal = navigation();
    const lead = directionTo(goal.x, goal.s);
    const distant = changingShelter() ? C.points.lastShelter : C.points[C.stages[state.stage].target];
    const far = Math.round(Math.hypot(state.x - distant.x, state.s - distant.s));
    const cue = Math.abs(lead.delta) > 2.35 ? '↓' : Math.abs(lead.delta) < .18 ? '◆' : lead.delta > 0 ? '‹' : '›';
    setText(ui['bearing-target'], cue + '　' + far + ' m');
    const point = holdPoint();
    ui.hold.hidden = !point;
    if (point) {
      const inside = C.withinHold(point, state.x, state.s);
      const progress = C.holdFraction(point, state.holdTime);
      ui['hold-meter'].value = progress;
      ui['hold-meter'].setAttribute('aria-label', '坚守进度');
      const status = changingShelter() ? '转移到左侧岩缝' :
        inside ? '坚守进度　' + Math.floor(progress*100) + '%' : '返回阵地继续坚守';
      setText(ui['hold-label'], status);
    }
    const nearbyAllies=battle.active.filter(a=>a.team==='ally' && a.health>0 && within(a.x,a.s,42)).length;
    ui.squad.hidden=nearbyAllies===0;
    if(nearbyAllies) setText(ui.squad, '附近战友　'+nearbyAllies+' 人　·　Q 指令');
    const strike=ordnance.nearest(state.x,state.s);
    ui.incoming.hidden=!strike || state.stage===5;
    if(!ui.incoming.hidden) {
      const distance=Math.hypot(state.x-strike.x,state.s-strike.s);
      const close=distance<1.25, inside=distance<strike.radius;
      const {direction,arrow}=C.bearingCue(state,strike);
      const location=close?'脚下':direction+' '+Math.round(distance)+' m';
      ui.incoming.classList.toggle('urgent',inside);
      setText(ui['incoming-arrow'],close?'!':arrow);
      setText(ui['incoming-copy'],C.bombardment[strike.kind].label+'落点　'+location+(inside?'　·　立即转移':''));
      setText(ui['incoming-time'],strike.remaining.toFixed(1)+' s');
    }
    setText(ui.grenades, 'G　手榴弹 '+state.grenades);
    setText(ui.ammo, state.ammo);
    setText(ui.reserve, '/ ' + state.reserve);
    setText(ui['weapon-state'], state.reload ? '换弹中' : state.ammo ? '步枪' : state.reserve ? 'R　换弹' : '弹药耗尽');
    ui.health.style.width = state.health + '%';
    setText(ui['health-value'],Math.ceil(state.health));
    const low=state.health<=C.vitalRules.lowHealth;
    ui.health.classList.toggle('low',low);
    ui['health-value'].classList.toggle('low',low);
    ui['low-health'].style.opacity=low ? mix(.32,.94,1-state.health/C.vitalRules.lowHealth) : 0;
    ui.damage.style.opacity = prefReduced ? state.hurt * .34 : state.hurt * .81;
    ui.reticle.classList.toggle('aim', state.aim > .65);
    ui.reticle.classList.toggle('hit', state.hitMarker > state.time);
    ui.reticle.classList.toggle('kill', state.killMarker > state.time);
    ui.stamina.hidden=state.stamina>=7.39;
    ui['stamina-bar'].style.width=(state.stamina/7.4*100)+'%';
    const visibleThreats=threats.visible(state,state.time);
    for(const [i,arrow] of threatArcs.entries()) {
      const threat=visibleThreats[i];
      arrow.hidden=!threat;
      if(!threat) continue;
      arrow.dataset.kind=threat.kind;
      arrow.style.setProperty('--bearing',threat.angle+'rad');
      arrow.style.setProperty('--strength',threat.strength);
    }
    ui['threat-copy'].hidden=visibleThreats.length===0;
    if(visibleThreats.length) {
      const focus=visibleThreats[0];
      ui['threat-copy'].dataset.kind=focus.kind;
      setText(ui['threat-copy'],focus.label);
    }
    const action = interaction();
    ui.prompt.hidden = !action;
    if (action) setText(ui.prompt, 'E　' + action.label);
    ui.toast.hidden = !state.notice || state.notice.until <= state.time;
    if (!ui.toast.hidden) setText(ui.toast, state.notice.text);
    ui.hint.hidden = !state.hint || state.hint.until <= state.time;
    if (!ui.hint.hidden) setText(ui.hint, state.hint.text);
    ui.subtitle.hidden = !state.caption || state.caption.until <= state.time;
    if (!ui.subtitle.hidden) {
      const bearing = state.caption.spatial && directionTo(state.caption.spatial.x, state.caption.spatial.s);
      const where = !bearing ? '' : Math.abs(bearing.delta) > 2.35 ? ' · 后方' :
        bearing.pan < -.38 ? ' · 左侧' : bearing.pan > .38 ? ' · 右侧' : ' · 前方';
      setText(ui.speaker, state.caption.speaker + where);
      setText(ui.line, state.caption.text);
    }
    const field=state.fieldCaption;
    ui['field-voice'].hidden=mode!=='playing' || !field || field.until<=state.time;
    if(!ui['field-voice'].hidden) {
      const bearing=directionTo(field.x,field.s);
      const where=Math.abs(bearing.delta)>2.37?'后方':bearing.pan<-.40?'左侧':bearing.pan>.40?'右侧':'前方';
      ui['field-voice'].classList.toggle('with-story',!ui.subtitle.hidden);
      setText(ui['field-speaker'],field.speaker+' · '+where);
      setText(ui['field-line'],field.text);
    }
  }

  function placeGoalMarker() {
    const marker=ui['goal-world'];
    marker.hidden=true;
    const hold=holdPoint();
    if(state.report || state.stage===2 && state.s>139 || hold && !changingShelter() &&
      C.withinHold(hold,state.x,state.s)) return;
    const {x,s}=navigation();
    if(within(x,s,3.0)) return;
    goalScreen.set(x,C.ground(x,s)+1.48,-s);
    camera.updateMatrixWorld();
    goalScreen.project(camera);
    if(goalScreen.z < -1 || goalScreen.z > 1 || Math.abs(goalScreen.x)>.87 || Math.abs(goalScreen.y)>.75) return;
    marker.style.left=((goalScreen.x*.5+.5)*100)+'%';
    marker.style.top=((.5-goalScreen.y*.5)*100)+'%';
    marker.hidden=false;
  }

  function projectMarker(marker, position) {
    screenPoint.copy(position).project(camera);
    if(screenPoint.z < -1 || screenPoint.z > 1 || Math.abs(screenPoint.x)>.96 || Math.abs(screenPoint.y)>.92) return false;
    marker.style.left=((screenPoint.x*.5+.5)*100)+'%';
    marker.style.top=((.5-screenPoint.y*.5)*100)+'%';
    return true;
  }

  function placeActorMarkers() {
    const candidates=[];
    const storyAllies=[guide,captain,medic,friend];
    for(const actor of [...battle.members,...storyAllies]) {
      const distance=Math.hypot(actor.x-state.x,actor.s-state.s);
      if(actor.root.visible) C.detailActor(actor,distance);
      if(!actor.root.visible || actor.health<=0 || distance>50 || actor===friend && !state.reunited) continue;
      candidates.push({actor,distance});
    }
    candidates.sort((a,b)=>a.distance-b.distance);
    camera.updateMatrixWorld();
    let count=0;
    for(const {actor} of candidates) {
      actor.rig.head.getWorldPosition(unitAnchor);
      unitAnchor.y+=.26;
      const marker=unitMarkers[count];
      if(!projectMarker(marker,unitAnchor) || landscape.occludes(camera.position,unitAnchor)) continue;
      unitAnchor.y+=.21;
      if(!projectMarker(marker,unitAnchor)) continue;
      marker.hidden=false;
      marker.dataset.side=actor.team==='enemy'?'enemy':'ally';
      if(++count===unitMarkers.length) break;
    }
    for(let i=count;i<unitMarkers.length;i++) unitMarkers[i].hidden=true;

    const ammo=ui['ammo-world'];
    const drop=(!state.report && state.reserve<6 && nearestAmmo(13))?.ammoDrop;
    ammo.hidden=true;
    if(drop) {
      lootPosition.set(drop.x,C.ground(drop.x,drop.s)+.48,-drop.s);
      ammo.hidden=!projectMarker(ammo,lootPosition);
    }
    const marker=ui['medkit-world'];
    const medkit=!state.report && state.health<92 && nearestMedkit(17);
    marker.hidden=true;
    if(medkit) {
      lootPosition.set(medkit.x,C.ground(medkit.x,medkit.s)+.65,-medkit.s);
      marker.hidden=!projectMarker(marker,lootPosition);
    }
  }

  function tick(dt) {
    state.time += dt;
    stepPlayer(dt);
    narrative(dt);
    updateAllies(dt);
    if(mode==='playing') {
      if(state.triggerUntil>=state.time && !state.reload && state.time-state.shotAt>=.35) {
        state.triggerUntil=-10;
        shoot();
      }
      if(state.throwPending && state.time-state.throwAt>=.25) releaseGrenade();
      const clock=holdPoint()?state.holdTime:state.time-state.stageAt;
      battle.update(state.stage,clock,state,dt,ordnance.pending);
      ordnance.step(dt);
    }
    updateEffects(dt);
    updateHUD();
  }

  let titleClock = 0, lastFrame = performance.now();
  function nearbyModelRoom(model,probes) {
    model.scale.setScalar(1);
    model.updateWorldMatrix(true,false);
    let room=1;
    for(const point of probes) {
      modelProbe.set(...point).applyMatrix4(model.matrixWorld);
      const clearance=landscape.clearance(camera.position,modelProbe,.13);
      if(clearance<1) room=Math.min(room,clearance*.88);
    }
    return Math.max(.12,room);
  }

  function draw(dt) {
    if (mode === 'title') {
      const drift = prefReduced ? 0 : titleClock;
      const x = -29 + Math.sin(drift * .15) * 2.45, s = 9.8 + Math.sin(drift * .09) * 1.4;
      camera.position.set(x, C.ground(x, s) + 11.2, -s);
      camera.lookAt(17, 13.8, -123);
      camera.fov = 59;
      camera.updateProjectionMatrix();
      renderer.toneMappingExposure = 1.01;
      landscape.update(x, s, titleClock + 60, dt);
      return;
    }

    const movement = prefReduced ? 0 : state.bob;
    const shudder = prefReduced ? 0 : state.shake;
    camera.position.set(state.x, state.eye + Math.sin(state.step) * .026 * movement, -state.s);
    camera.rotation.set(state.pitch + state.recoil * .035 + Math.sin(state.time * 36) * shudder * .029,
      state.yaw, Math.sin(state.step * .53) * .005 * movement + Math.sin(state.time * 24) * shudder * .021);
    const fov = mix(settings.fov + state.sprint * 4, settings.fov*.74, state.aim);
    if (Math.abs(camera.fov - fov) > .02) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    const reloadSwing = state.reload ? Math.sin(Math.PI * (state.reload / 1.55)) : 0;
    const throwProgress=clamp((state.time-state.throwAt)/.74,0,1);
    const throwSwing=state.time-state.throwAt<.74 ? Math.sin(throwProgress*Math.PI) : 0;
    viewModel.setArms(reloadSwing,throwSwing?throwProgress:0);
    viewModel.palm.visible = Boolean(state.throwPending);
    if(viewModel.palm.visible) {
      const arm = smooth(0,.25,state.time-state.throwAt);
      viewModel.palm.position.set(mix(.49,.19,arm),mix(-.46,.015,arm),mix(-.70,-.43,arm));
      viewModel.palm.rotation.set(mix(.7,-.73,arm),-.32 + arm*.2,-.67+arm*.8);
      const room=nearbyModelRoom(viewModel.palm,palmBounds);
      viewModel.palm.position.multiplyScalar(room);
      viewModel.palm.scale.setScalar(room);
    }
    viewModel.group.position.set(mix(.285, .002, state.aim) + Math.sin(state.step * .5) * movement * .021,
      mix(-.245, -.131, state.aim) + Math.abs(Math.sin(state.step)) * movement * .019 - reloadSwing * .35 - throwSwing*.38,
      -.55 + state.recoil * .12);
    viewModel.group.rotation.set(-.035 + .15 * state.recoil - reloadSwing * .55 - throwSwing*.34 - state.sprint * .15,
      mix(-.045, .002, state.aim) + reloadSwing * .25, -.04 - reloadSwing * .26);
    const room=nearbyModelRoom(viewModel.group,rifleBounds);
    state.rifleRoom=Math.min(room,mix(state.rifleRoom,room,1-Math.exp(-dt*15)));
    viewModel.group.position.multiplyScalar(state.rifleRoom);
    viewModel.group.scale.setScalar(state.rifleRoom);
    const targetExposure = state.stage === 2 ? .94 : 1.085;
    renderer.toneMappingExposure = mix(renderer.toneMappingExposure, targetExposure, 1-Math.exp(-dt * 2.4));
    landscape.update(state.x, state.s, state.time, dt, state.stage);
    if(mode==='playing') {
      placeGoalMarker();
      placeActorMarkers();
    }
    if(mode === 'playing' && state.time - lastAudioAt > .19) {
      const traffic = directionTo(C.roadX(state.s + 12), state.s + 12);
      audio.ambience(traffic.distance, state.stage === 2, true, traffic.pan);
      lastAudioAt = state.time;
    }
  }

  function frame(now) {
    const dt = clamp((now - lastFrame) / 1000, 0, .075);
    lastFrame = now;
    if (mode === 'title') titleClock += dt;
    if (mode === 'playing' && dt > 0) tick(dt);
    if (mode === 'title' || mode === 'playing') {
      draw(dt);
      needsRender = true;
    }
    if (needsRender) {
      cinematic.render(scene, camera, mode === 'title' ? titleClock : state.time, settings.quality, prefReduced);
      needsRender = false;
    }
    requestAnimationFrame(frame);
  }

  ui.start.disabled = mobile;
  ui.start.textContent = '开始任务';
  if (mobile) ui.support.textContent = '此关卡使用桌面键盘和鼠标操作。';
  ui.view.tabIndex = -1;
  refreshTitle();
  if (mobile) ui.continue.hidden = true;
  reset('start');
  viewModel.group.visible = false;
  draw(0);
  requestAnimationFrame(frame);
})();
