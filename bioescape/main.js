import { BOUNDS, CHECKPOINTS, GATES, ROOMS, YARDS, WALLS, GANTRY, PROPS, NORTH_ENTRY, TRAP_WALLS, floorAt } from './factory.js';
import { createGame, update, nearby, interact, reload, useItem, look, snapshot, restore } from './simulation.js';
import { buildScenery } from './scenery.js';
import { createVisuals } from './visuals.js';
import { enableAudio, setVolume, sound, footstep } from './audio.js';

const T = globalThis.THREE;
const $ = id => document.getElementById(id);
const ui = Object.fromEntries([
  'view', 'title', 'hud', 'overlay', 'start', 'support', 'cp-number', 'cp-name', 'elapsed', 'goal', 'hold',
  'map', 'map-toggle', 'survivors', 'infected', 'reticle', 'target', 'pause', 'prompt', 'notice', 'damage',
  'hp', 'health-meter', 'grenade', 'tnt', 'delay', 'rounds', 'reserve', 'weapon-label', 'panel-title',
  'panel-detail', 'panel-main', 'panel-menu', 'settings', 'quality', 'volume', 'sensitivity',
].map(id => [id, $(id)]));

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const defaults = { quality: 'high', volume: 60, sensitivity: 100 };
const settingsKey = 'bioescape-factory-settings-v1';
const clamp = (val, min, max) => Math.min(max, Math.max(min, val));
let settings = { ...defaults };
try {
  const saved = JSON.parse(localStorage.getItem(settingsKey));
  if (saved?.quality === 'low') settings.quality = 'low';
  if (Number.isFinite(saved?.volume)) settings.volume = clamp(saved.volume, 0, 100);
  if (Number.isFinite(saved?.sensitivity)) settings.sensitivity = clamp(saved.sensitivity, 35, 170);
} catch { /* Browser storage can be disabled. */ }

let renderer;
try {
  renderer = new T.WebGLRenderer({ canvas: ui.view, antialias: true, powerPreference: 'high-performance' });
} catch {
  ui.support.textContent = '这个关卡需要支持 WebGL 2 的桌面浏览器。';
}
if (renderer) boot();

function boot() {
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(68, 1, 0.07, 215);
  const lamp = new T.SpotLight(0xe2edff, 79, 28, 0.52, 0.67, 1.88);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.camera.near = 0.45;
  lamp.shadow.normalBias = 0.023;
  lamp.shadow.bias = -0.0002;
  const lampTarget = new T.Object3D();
  lamp.position.set(0.16, -0.11, -0.37);
  lampTarget.position.set(0.15, -0.12, -10);
  lamp.target = lampTarget;
  camera.add(lamp, lampTarget);
  scene.add(camera);

  const scenery = buildScenery(scene, renderer);
  const visuals = createVisuals(scene, camera);
  const map = createMap(ui.map);
  const keys = new Set();
  const input = { fire: false, jump: false, aim: false };
  const vec = new T.Vector3(), point = new T.Vector3();
  const targetText = ui.target.querySelector('span');
  const promptText = ui.prompt.querySelector('span');
  const survey = ui.map.parentElement;
  let game = createGame(), saved = null, mode = 'title', noticeUntil = 0, hitUntil = 0, mapAt = 0;
  let damage = 0, realPrevious = performance.now(), accumulator = 0, heldLock = false;
  let lastHUD = 0, frameNumber = 0;
  let mapBounds = null;

  function resize() {
    camera.aspect = innerWidth / Math.max(1, innerHeight);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(settings.quality === 'high' ? Math.min(1.6, devicePixelRatio) : Math.min(1, devicePixelRatio));
    renderer.setSize(innerWidth, innerHeight, false);
    mapBounds = survey.getBoundingClientRect();
  }

  function applySettings() {
    renderer.shadowMap.enabled = settings.quality === 'high';
    renderer.shadowMap.needsUpdate = true;
    ui.quality.value = settings.quality;
    ui.volume.value = settings.volume;
    ui.sensitivity.value = settings.sensitivity;
    setVolume(mode === 'playing' ? settings.volume / 100 : 0);
    resize();
  }

  function clearInput() {
    keys.clear();
    input.fire = input.aim = input.jump = false;
  }

  function requestAim() {
    if (document.pointerLockElement === ui.view) return;
    try {
      const result = ui.view.requestPointerLock?.();
      result?.catch(() => {});
    } catch { /* Arrow keys and Alt-mouse remain available. */ }
  }

  function releaseAim() {
    heldLock = false;
    if (document.pointerLockElement === ui.view) document.exitPointerLock();
  }

  function start(fromSave = false) {
    game = fromSave && saved ? restore(saved) : createGame();
    if (!fromSave) saved = null;
    visuals.reset();
    clearInput();
    damage = noticeUntil = hitUntil = mapAt = lastHUD = accumulator = 0;
    ui.notice.hidden = true;
    ui.damage.style.opacity = 0;
    ui.title.hidden = true;
    ui.hud.hidden = false;
    ui.overlay.hidden = true;
    mapBounds = survey.getBoundingClientRect();
    mode = 'playing';
    enableAudio(settings.volume / 100);
    requestAim();
    uiFrame();
    if (!fromSave) message('尸群从北侧装卸口追来。靠近黄色控制箱按 E 启动诱捕道。', 6);
    map.draw(game);
  }

  function panel(kind) {
    if (mode === 'title') return;
    mode = kind;
    clearInput();
    releaseAim();
    setVolume(0);
    ui.overlay.hidden = false;
    ui.settings.hidden = kind !== 'paused';
    if (kind === 'paused') {
      ui['panel-title'].textContent = '行动暂停';
      ui['panel-detail'].textContent = '鼠标未锁定时，可用方向键转动视角，或按住 Alt 移动鼠标。';
      ui['panel-main'].textContent = '继续任务';
    } else if (kind === 'won') {
      const count = game.actors.filter(a => a.kind === 'ally' && a.hp > 0).length + 1;
      ui['panel-title'].textContent = '撤离成功';
      const contained = game.traps.reduce((total, trap) => total + trap.count, 0);
      ui['panel-detail'].textContent = '已通过全部 10 个检查点。' + count + ' 名幸存者存活，' + game.converted
        + ' 人转化，' + contained + ' 只丧尸被永久扣留。';
      ui['panel-main'].textContent = '重新挑战';
    } else {
      ui['panel-title'].textContent = '撤离失败';
      ui['panel-detail'].textContent = '已通过 ' + game.stage + ' / 10 个检查点。' + (saved ? '可从最后确认的检查点重试。' : '可以重新进入工厂。');
      ui['panel-main'].textContent = saved ? '从检查点重试' : '重新开始';
    }
    ui['panel-main'].focus();
  }

  function resume() {
    mode = 'playing';
    ui.overlay.hidden = true;
    enableAudio(settings.volume / 100);
    clearInput();
    requestAim();
  }

  function endToTitle() {
    releaseAim();
    clearInput();
    mode = 'title';
    saved = null;
    game = createGame();
    visuals.reset();
    ui.overlay.hidden = true;
    ui.hud.hidden = true;
    ui.title.hidden = false;
    ui.damage.style.opacity = 0;
    ui.start.focus();
  }

  function message(text, span = 3.6) {
    ui.notice.textContent = text;
    ui.notice.hidden = false;
    noticeUntil = game.time + span;
  }

  function handleEvents() {
    for (const e of game.events.splice(0)) {
      visuals.events(game, e);
      sound(e);
      if (e.type === 'shot' && e.hit) hitUntil = game.time + 0.14;
      if (e.type === 'damage' || e.type === 'explosion') damage = Math.max(damage, e.type === 'damage' ? 0.72 : 0.19);
      if (e.type === 'checkpoint') { saved = snapshot(game); message(e.label); }
      if (e.type === 'reinforcement' && ui.notice.hidden) message('北侧装卸口有新的丧尸进入', 2.8);
      if (e.type === 'infected') message('一名倒下的幸存者已转化', 2.6);
      if (e.type === 'trapArmed' || e.type === 'trapCaptured') message(e.label, 2.8);
      if (e.type === 'pickup') message(e.label, 1.8);
      if (e.type === 'notice') message(e.label, 2.3);
      if (e.type === 'lost' || e.type === 'won') panel(e.type);
    }
  }

  function uiFrame() {
    const p = game.player, cp = CHECKPOINTS[game.stage];
    const format = n => Math.floor(n).toString().padStart(2, '0');
    ui['cp-number'].textContent = '检查点 ' + format(Math.min(10, game.stage + 1)) + ' / 10';
    ui['elapsed'].textContent = format(game.time / 60) + ':' + format(game.time % 60);
    ui['cp-name'].textContent = cp?.name ?? '撤离码头';
    ui.goal.textContent = !cp ? '已完成撤离' : game.hold > 0 ? '保持驻守 · ' + (10 - game.hold).toFixed(1) + ' 秒' : '进入标记区并连续驻守 10 秒';
    ui.hold.value = game.hold;
    ui.hp.textContent = Math.ceil(p.hp);
    ui['health-meter'].value = p.hp;
    ui.rounds.textContent = p.rounds;
    ui.reserve.textContent = ' / ' + p.reserve;
    ui['weapon-label'].textContent = p.reloadUntil ? '换弹中' : '制式步枪';
    for (const type of ['grenade', 'tnt', 'delay']) ui[type].textContent = p[type];
    ui.survivors.textContent = game.actors.filter(a => a.kind !== 'zombie' && a.hp > 0).length;
    ui.infected.textContent = game.actors.filter(a => a.kind === 'zombie' && a.hp > 0 && a.trappedIn === null).length;
    const object = nearby(game);
    ui.prompt.hidden = !object;
    if (object) promptText.textContent = object.item.type === 'medkit' && p.hp >= p.maxHp ? '医疗包 · 生命已满' : object.title;
    ui.notice.hidden = game.time > noticeUntil || noticeUntil === 0;
  }

  function waypoint() {
    const cp = CHECKPOINTS[game.stage];
    if (!cp) { ui.target.hidden = true; return; }
    ui.target.hidden = false;
    const p = game.player;
    const gate = GATES[game.stage - 1];
    let current = cp;
    if (gate) {
      const a = gate.axis;
      if ((cp[a] - gate[a]) * (p[a] - gate[a]) < -4) current = gate;
    }
    const x = current.x, z = current.z;
    const d = Math.hypot(p.x - x, p.z - z);
    point.set(x, floorAt(x, z) + (current === gate ? 2.14 : 2.3), z);
    const to = vec.copy(point).sub(camera.position);
    const front = to.x * Math.sin(p.yaw) - to.z * Math.cos(p.yaw) > 0.2;
    point.project(camera);
    let screenX = (point.x + 1) * innerWidth / 2;
    let screenY = (1 - point.y) * innerHeight / 2;
    if (!front || !Number.isFinite(screenX) || !Number.isFinite(screenY)) {
      screenX = to.x * Math.cos(p.yaw) + to.z * Math.sin(p.yaw) > 0 ? innerWidth - 45 : 45;
      screenY = innerHeight * 0.54;
    }
    screenX = clamp(screenX, 42, innerWidth - 42);
    screenY = clamp(screenY, innerHeight * 0.18, innerHeight * 0.77);
    if (mapBounds && screenX > mapBounds.left - 54 && screenY < mapBounds.bottom + 20) screenX = mapBounds.left - 54;
    ui.target.style.left = screenX + 'px';
    ui.target.style.top = screenY + 'px';
    targetText.textContent = (current === gate ? '通行门' : cp.name) + ' · ' + Math.ceil(d) + 'm';
  }

  function advance(dt) {
    const turn = (Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'))) * dt * 1.95;
    const pitch = (Number(keys.has('ArrowUp')) - Number(keys.has('ArrowDown'))) * dt * 1.13;
    game.player.yaw += turn;
    game.player.pitch = clamp(game.player.pitch + pitch, -1.35, 1.35);
    update(game, dt, {
      forward: Number(keys.has('KeyW')) - Number(keys.has('KeyS')),
      side: Number(keys.has('KeyD')) - Number(keys.has('KeyA')),
      sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'), fire: input.fire,
      jump: input.jump,
    });
    input.jump = false;
    if (game.player.grounded) footstep(game.time, game.player.speed);
    handleEvents();
  }

  function frame(now) {
    const dt = Math.min(0.24, (now - realPrevious) / 1000);
    realPrevious = now;
    if (mode === 'playing') {
      accumulator += dt;
      while (accumulator >= 1 / 60 && mode === 'playing') {
        advance(1 / 60);
        accumulator -= 1 / 60;
      }
    }
    const p = game.player;
    const isTitle = mode === 'title';
    if (isTitle) {
      const sweep = reducedMotion ? 0 : Math.sin(now / 5300) * 0.23;
      camera.position.set(-48 - sweep * 2, 2.45, -5.6);
      camera.lookAt(-55 + sweep * 10, 2.85, -30);
      lamp.intensity = 50;
    } else {
      const bob = !reducedMotion && mode === 'playing' && p.grounded ? Math.sin(game.time * 14) * p.speed * 0.0037 : 0;
      camera.position.set(p.x, p.y + 1.66 + bob, p.z);
      const [x, y, z] = look(p);
      camera.lookAt(p.x + x, p.y + 1.66 + bob + y, p.z + z);
      lamp.intensity = 37;
    }
    scenery.update(game, Math.max(0.016, dt));
    const zoom = visuals.update(game, mode === 'playing' ? dt : 0, !isTitle, input.aim);
    const fov = 68 - 19 * zoom;
    if (Math.abs(camera.fov - fov) > 0.07) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    if (mode === 'playing') {
      camera.updateMatrixWorld();
      waypoint();
      ui.reticle.classList.toggle('hit', hitUntil > game.time);
      ui.reticle.style.opacity = input.aim && hitUntil <= game.time ? 0.45 : 1;
      damage = Math.max(0, damage - dt * 2.1);
      ui.damage.style.opacity = reducedMotion ? Math.min(0.26, damage) : damage;
      if (game.time - lastHUD >= 0.075) { uiFrame(); lastHUD = game.time; }
      if (game.time - mapAt >= 0.14) { map.draw(game); mapAt = game.time; }
    }
    frameNumber++;
    if (mode === 'playing' || (isTitle && !reducedMotion) || frameNumber < 3 || frameNumber % 12 === 0) renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', resize);
  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === ui.view;
    if (heldLock && !locked && mode === 'playing') panel('paused');
    heldLock = locked;
  });
  window.addEventListener('blur', () => { if (mode === 'playing') panel('paused'); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && mode === 'playing') panel('paused');
  });
  ui.start.addEventListener('click', () => start());
  ui.pause.addEventListener('click', () => panel('paused'));
  const toggleMap = () => {
    survey.classList.toggle('spread');
    mapBounds = survey.getBoundingClientRect();
  };
  ui['map-toggle'].addEventListener('click', toggleMap);
  ui['panel-menu'].addEventListener('click', endToTitle);
  ui['panel-main'].addEventListener('click', () => {
    if (mode === 'paused') resume();
    else start(mode === 'lost' && Boolean(saved));
  });
  document.addEventListener('keydown', e => {
    if (e.code === 'Escape' && mode === 'playing') { panel('paused'); return; }
    if (mode !== 'playing' || e.metaKey || e.ctrlKey) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    keys.add(e.code);
    if (e.repeat) return;
    if (e.code === 'Space') input.jump = true;
    if (e.code === 'KeyR') reload(game);
    if (e.code === 'KeyE') interact(game);
    if (e.code === 'Digit1') useItem(game, 'grenade');
    if (e.code === 'Digit2') useItem(game, 'tnt');
    if (e.code === 'Digit3') useItem(game, 'delay');
    if (e.code === 'KeyM') toggleMap();
    handleEvents();
  });
  document.addEventListener('keyup', e => keys.delete(e.code));
  ui.view.addEventListener('mousedown', e => {
    if (mode !== 'playing') return;
    if (e.button === 0 && document.pointerLockElement !== ui.view && !e.altKey) requestAim();
    if (e.button === 0) input.fire = true;
    if (e.button === 2) input.aim = true;
  });
  document.addEventListener('mouseup', e => {
    if (e.button === 0) input.fire = false;
    if (e.button === 2) input.aim = false;
  });
  ui.view.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('mousemove', e => {
    if (mode !== 'playing' || (document.pointerLockElement !== ui.view && !e.altKey)) return;
    const s = 0.0021 * settings.sensitivity / 100 * (input.aim ? 0.58 : 1);
    game.player.yaw += e.movementX * s;
    game.player.pitch = clamp(game.player.pitch - e.movementY * s, -1.35, 1.35);
  });
  for (const name of ['quality', 'volume', 'sensitivity']) {
    ui[name].addEventListener('input', () => {
      settings[name] = name === 'quality' ? ui[name].value : Number(ui[name].value);
      applySettings();
      try { localStorage.setItem(settingsKey, JSON.stringify(settings)); } catch { /* Optional persistence. */ }
    });
  }
  applySettings();
  ui.start.disabled = false;
  ui.support.textContent = '丧尸会反复爬起。驻守 10 秒，开门后立即转移。';
  requestAnimationFrame(frame);
}

function createMap(canvas) {
  const ctx = canvas.getContext('2d');
  const base = document.createElement('canvas');
  base.width = canvas.width; base.height = canvas.height;
  const bg = base.getContext('2d');
  const scale = Math.min((canvas.width - 16) / (BOUNDS.right - BOUNDS.left), (canvas.height - 18) / (BOUNDS.near - BOUNDS.far));
  const x = v => canvas.width / 2 + v * scale;
  const y = v => 9 + (BOUNDS.near - v) * scale;
  const rect = (c, px, pz, w, d) => c.fillRect(x(px - w / 2), y(pz + d / 2), w * scale, d * scale);
  bg.fillStyle = '#111b22';
  bg.fillRect(0, 0, canvas.width, canvas.height);
  bg.fillStyle = '#1b2930';
  for (const [a, b, w, d] of YARDS) rect(bg, a, b, w, d);
  bg.fillStyle = '#26343b';
  for (const [a, b, w, d] of ROOMS) rect(bg, a, b, w, d);
  bg.fillStyle = '#395960';
  for (const p of GANTRY) rect(bg, (p.x1 + p.x2) / 2, (p.z1 + p.z2) / 2, p.x2 - p.x1, p.z2 - p.z1);
  bg.fillStyle = '#46535a';
  for (const b of PROPS) rect(bg, b.x, b.z, b.w, b.d);
  bg.fillStyle = '#7a858c';
  for (const b of WALLS) rect(bg, b.x, b.z, Math.max(1.1, b.w), Math.max(1.1, b.d));
  for (const b of TRAP_WALLS) rect(bg, b.x, b.z, Math.max(0.8, b.w), Math.max(0.8, b.d));
  bg.fillStyle = '#e2775c';
  bg.beginPath();
  bg.moveTo(x(NORTH_ENTRY.x) - 4.5, y(5) - 3.5);
  bg.lineTo(x(NORTH_ENTRY.x) + 4.5, y(5) - 3.5);
  bg.lineTo(x(NORTH_ENTRY.x), y(5) + 4.5);
  bg.fill();

  function dot(a, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x(a.x), y(a.z), r, 0, Math.PI * 2);
    ctx.fill();
  }
  return {
    draw(game) {
      ctx.drawImage(base, 0, 0);
      for (const g of GATES) {
        ctx.fillStyle = game.stage > g.after ? '#79ab9b' : '#b68053';
        rect(ctx, g.x, g.z, Math.max(1.35, g.w), Math.max(1.35, g.d));
      }
      for (const a of game.actors) {
        if (a.hp <= 0 || a.kind === 'player' || a.trappedIn !== null || Math.hypot(a.x - game.player.x, a.z - game.player.z) > 36) continue;
        dot(a, 1.5, a.kind === 'ally' ? '#96e4d1' : a.stunUntil > game.time ? '#bd735f' : '#ff8976');
      }
      for (const trap of game.traps) {
        ctx.fillStyle = trap.armed ? '#8de6cc' : '#e8b371';
        rect(ctx, trap.x, trap.z, 3.2, 3.2);
      }
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const [i, cp] of CHECKPOINTS.entries()) {
        dot(cp, i === game.stage ? 7.8 : 6, i > game.stage ? '#3d4c54' : i < game.stage ? '#71b691' : '#ffbd79');
        ctx.fillStyle = i > game.stage ? '#e3e7e9' : '#11191c';
        ctx.fillText(i + 1, x(cp.x), y(cp.z) + 0.7);
      }
      const p = game.player;
      ctx.save();
      ctx.translate(x(p.x), y(p.z));
      ctx.rotate(p.yaw);
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#1b2329'; ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, -5.8); ctx.lineTo(-3.7, 3.7); ctx.lineTo(3.7, 3.7); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
    },
  };
}
