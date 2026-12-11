import {
  BLOCKERS, BOUNDS, CHECKPOINTS, CHECKPOINT_SECONDS, DELAY_SECONDS, GATES, PLAYER_RADIUS, START,
  INITIAL_ZOMBIES, NORTH_ENTRY, CRATES, PICKUPS, PICKUP_KINDS, TRAPS, floorAt, inNorthApproach,
} from './factory.js';

const CELL = 2;
const { left: LEFT, right: RIGHT, far: FAR, near: NEAR } = BOUNDS;
const WIDTH = (RIGHT - LEFT) / CELL;
const DEPTH = (NEAR - FAR) / CELL;
const MAX_EXTERIOR_ZOMBIES = 58;
const TAU = Math.PI * 2;
const neighbors = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clamp = (val, min, max) => Math.min(max, Math.max(min, val));
const sameLevel = (a, b) => Math.abs(a.y - (b.y ?? floorAt(b.x, b.z))) < 1.45;
const alive = actor => actor.hp > 0;

const blockContains = (b, x, z, radius) =>
  Math.abs(x - b.x) < b.w / 2 + radius && Math.abs(z - b.z) < b.d / 2 + radius;

function blocked(x, y, z, radius, blocks) {
  return blocks.some(b => y + 1.35 > b.y + 0.06 && y < b.y + b.h - 0.04 && blockContains(b, x, z, radius));
}

function rayBox(origin, direction, b) {
  let enter = 0;
  let exit = Infinity;
  const centers = [b.x, b.y + b.h / 2, b.z];
  const halves = [b.w / 2, b.h / 2, b.d / 2];
  for (let i = 0; i < 3; i++) {
    const value = origin[i] - centers[i];
    if (Math.abs(direction[i]) < 0.000001) {
      if (Math.abs(value) > halves[i]) return Infinity;
      continue;
    }
    const a = (-halves[i] - value) / direction[i];
    const c = (halves[i] - value) / direction[i];
    enter = Math.max(enter, Math.min(a, c));
    exit = Math.min(exit, Math.max(a, c));
    if (enter > exit) return Infinity;
  }
  return enter;
}

export function worldHit(origin, direction, limit, blocks) {
  let hit = limit;
  for (const b of blocks) hit = Math.min(hit, rayBox(origin, direction, b));
  return hit;
}

function visible(a, b, blocks) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy, dz);
  return len < 0.08 || worldHit([a.x, a.y + 1.4, a.z], [dx / len, dy / len, dz / len], len, blocks) >= len - 0.15;
}

function clearRoute(a, b, blocks) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.22) return true;
  return worldHit([a.x, a.y + 0.45, a.z], [dx / len, 0, dz / len], len, blocks) >= len - 0.18;
}

function makeActor(id, kind, x, z, time = 0) {
  const hp = kind === 'zombie' ? 1 : 100;
  return {
    id, kind, x, z, y: floorAt(x, z), hp, maxHp: hp, yaw: 0, speed: 0,
    nextAttack: time + 0.45 + (id % 7) * 0.13, stagger: 0, shotUntil: 0,
    fallAt: Infinity, turnAt: Infinity, stunUntil: 0, downUntil: 0, impulseX: 0, impulseZ: 0,
    impact: 0, impactAt: 0, target: null, thinkAt: time + (id % 7) * 0.05,
    strikeAt: 0, position: null, positionAt: 0, hurtUntil: 0, trappedIn: null,
  };
}

export function createGame() {
  const player = { ...makeActor(0, 'player', START.x, START.z), hp: 125, maxHp: 125, pitch: -0.04,
    rounds: 30, reserve: 120, grenade: 1, tnt: 0, delay: 1, reloadUntil: 0, velocityY: 0, grounded: true };
  const rally = [
    [-61, -12], [-56, -5], [-55, -9], [-47, -8], [-44, -6], [-68, -14], [-67, -23], [-68.5, -4],
    [-59, -13], [-59, -17], [-63, -22], [-68, -25], [-44, -11], [-45, -15], [-43, -18], [-46, -21],
    [-49, -25], [-47, -28], [-42, -27], [-32, -22], [-35, -16], [-32, -13], [-29, -18],
  ];
  const allies = rally.map(([x, z], i) => ({ ...makeActor(i + 1, 'ally', x, z), yaw: (i % 6 - 2.5) * 0.23 }));
  const zombies = INITIAL_ZOMBIES.map(([x, z], i) => {
    const a = makeActor(24 + i, 'zombie', x, z);
    a.yaw = Math.atan2(player.x - x, z - player.z);
    return a;
  });
  return {
    player, actors: [player, ...allies, ...zombies], nextId: 32, stage: 0, hold: 0, time: 0,
    status: 'playing', pickups: PICKUPS.map(p => ({ ...p, taken: false })),
    crates: CRATES.map(p => ({ ...p, taken: false })), walls: [], devices: [], events: [],
    blocks: [...BLOCKERS, ...GATES], nav: null, field: null, repels: 0, converted: 0,
    traps: TRAPS.map(trap => ({ ...trap, armed: false, count: 0, field: null })),
    nextWave: 6, wave: 0, alertedUntil: 0,
  };
}

export function look(player) {
  const flat = Math.cos(player.pitch);
  return [Math.sin(player.yaw) * flat, Math.sin(player.pitch), -Math.cos(player.yaw) * flat];
}

function walkable(x, z, blocks, radius) {
  return x > LEFT + 0.6 && x < RIGHT - 0.6 && z < NEAR - 0.6 && z > FAR + 0.6
    && !blocked(x, floorAt(x, z), z, radius, blocks);
}

function navIndex(x, z) {
  return clamp(Math.floor((x - LEFT) / CELL), 0, WIDTH - 1)
    + clamp(Math.floor((z - FAR) / CELL), 0, DEPTH - 1) * WIDTH;
}

const cellX = i => LEFT + (i % WIDTH + 0.5) * CELL;
const cellZ = i => FAR + (Math.floor(i / WIDTH) + 0.5) * CELL;

function navigation(blocks) {
  const open = new Uint8Array(WIDTH * DEPTH);
  const height = new Float32Array(open.length);
  const links = new Uint8Array(open.length);
  for (let i = 0; i < open.length; i++) {
    open[i] = walkable(cellX(i), cellZ(i), blocks, 0.46);
    height[i] = floorAt(cellX(i), cellZ(i));
  }
  for (let i = 0; i < open.length; i++) {
    if (!open[i]) continue;
    for (let n = 0; n < neighbors.length; n++) {
      const [dx, dz] = neighbors[n];
      const j = i + dx + dz * WIDTH;
      if (i % WIDTH + dx < 0 || i % WIDTH + dx >= WIDTH || !open[j]) continue;
      if (dx && dz && (!open[i + dx] || !open[i + dz * WIDTH])) continue;
      if (Math.abs(height[i] - height[j]) > 0.88) continue;
      if (blocked(cellX(i) + dx, (height[i] + height[j]) / 2, cellZ(i) + dz, 0.44, blocks)) continue;
      links[i] |= 1 << n;
    }
  }
  return { open, links };
}

function buildField(game, point, previous) {
  const { open, links } = game.nav ??= navigation(game.blocks);
  let root = navIndex(point.x, point.z);
  if (!open[root]) {
    let best = Infinity;
    for (let i = 0; i < open.length; i++) {
      if (!open[i]) continue;
      const d = Math.hypot(cellX(i) - point.x, cellZ(i) - point.z);
      if (d < best) { best = d; root = i; }
    }
  }
  if (previous?.root === root) return previous;
  const costs = new Int16Array(open.length).fill(-1);
  const queue = new Uint16Array(open.length);
  let write = 1;
  queue[0] = root;
  costs[root] = 0;
  for (let read = 0; read < write; read++) {
    const i = queue[read];
    for (let n = 0; n < neighbors.length; n++) {
      if (!(links[i] & (1 << n))) continue;
      const [dx, dz] = neighbors[n];
      const j = i + dx + dz * WIDTH;
      if (costs[j] !== -1) continue;
      costs[j] = costs[i] + 1;
      queue[write++] = j;
    }
  }
  return { root, costs };
}

function pathTarget(game, actor, field = game.field) {
  const index = navIndex(actor.x, actor.z);
  const { costs } = field;
  let best = index;
  let bestCost = costs[index] < 0 ? Infinity : costs[index] + 0.6;
  for (const [dx, dz] of neighbors) {
    if (index % WIDTH + dx < 0 || index % WIDTH + dx >= WIDTH) continue;
    const i = index + dx + dz * WIDTH;
    if (costs[i] >= 0 && costs[i] < bestCost) {
      const x = cellX(i);
      const z = cellZ(i);
      if (Math.abs(actor.y - floorAt(x, z)) > 0.92) continue;
      const midX = (actor.x + x) / 2;
      const midZ = (actor.z + z) / 2;
      if (blocked(midX, floorAt(midX, midZ), midZ, 0.4, game.blocks)) continue;
      best = i;
      bestCost = costs[i];
    }
  }
  return { x: cellX(best), z: cellZ(best) };
}

function move(game, actor, dx, dz, radius) {
  const beforeX = actor.x;
  const beforeZ = actor.z;
  for (const [stepX, stepZ] of [[dx, 0], [0, dz]]) {
    const x = actor.x + stepX;
    const z = actor.z + stepZ;
    if (x < LEFT + 0.55 || x > RIGHT - 0.55 || z > NEAR - 0.55 || z < FAR + 0.55) continue;
    const surface = floorAt(x, z);
    if (surface > actor.y + 0.42 || (actor.kind !== 'player' && surface < actor.y - 0.55)) continue;
    if (blocked(x, Math.max(actor.y, surface), z, radius, game.blocks)) continue;
    if (actor.kind === 'zombie' && game.walls.some(w => blockContains(w, x, z, radius)
      && Math.abs(w.y - actor.y) < 2.2)) {
      actor.stunUntil = Math.max(actor.stunUntil, game.time + DELAY_SECONDS);
      actor.impulseX = actor.impulseZ = 0;
      actor.strikeAt = 0;
      break;
    }
    actor.x = x;
    actor.z = z;
    if (actor.kind === 'player' && actor.grounded && surface < actor.y - 0.45) actor.grounded = false;
    if (actor.kind !== 'player' || actor.grounded) actor.y = surface;
  }
  return Math.hypot(actor.x - beforeX, actor.z - beforeZ);
}

function hurt(game, actor, damage, bite = false) {
  if (actor.kind === 'zombie' || !alive(actor) || (actor === game.player && actor.hurtUntil > game.time)) return;
  actor.hp = Math.max(0, actor.hp - damage);
  actor.stagger = game.time + 0.12;
  if (actor === game.player) {
    actor.hurtUntil = game.time + 0.38;
    game.events.push({ type: 'damage' });
  }
  if (actor.hp > 0) return;
  actor.fallAt = game.time;
  if (actor.kind === 'ally' && bite) actor.turnAt = game.time + 2.2;
  if (actor === game.player) {
    game.status = 'lost';
    game.events.push({ type: 'lost' });
  }
}

function repel(game, actor, dx, dz, force, pause, heavy = false, player = false) {
  if (actor.trappedIn !== null) return;
  const len = Math.hypot(dx, dz) || 1;
  actor.impulseX = clamp(actor.impulseX + dx / len * force, -19, 19);
  actor.impulseZ = clamp(actor.impulseZ + dz / len * force, -19, 19);
  actor.stagger = game.time + 0.26;
  actor.stunUntil = Math.max(actor.stunUntil, game.time + pause);
  actor.strikeAt = 0;
  actor.impact = Math.max(0, actor.impact - (game.time - actor.impactAt) * 0.52) + force / 13;
  actor.impactAt = game.time;
  if (heavy || actor.impact > 1.38) {
    actor.impact = 0;
    actor.downUntil = Math.max(actor.downUntil, game.time + (heavy ? pause : 0.95));
    actor.stunUntil = Math.max(actor.stunUntil, actor.downUntil);
  }
  if (player) game.repels++;
}

export function reload(game) {
  const p = game.player;
  if (game.status === 'playing' && !p.reloadUntil && p.reserve && p.rounds < 30) {
    p.reloadUntil = game.time + 1.42;
    game.events.push({ type: 'reload' });
  }
}

function fire(game) {
  const p = game.player;
  if (p.nextAttack > game.time || p.reloadUntil) return;
  if (!p.rounds) { reload(game); return; }
  p.rounds--;
  p.nextAttack = game.time + 0.12;
  game.alertedUntil = game.time + 4;
  const direction = look(p);
  const origin = [p.x, p.y + 1.66, p.z];
  let nearest = worldHit(origin, direction, 90, game.blocks);
  let victim;
  let headshot = false;
  for (const a of game.actors) {
    if (a.kind !== 'zombie' || !alive(a) || a.trappedIn !== null) continue;
    const down = a.downUntil > game.time + 0.18;
    const head = down ? Infinity : rayBox(origin, direction, { x: a.x, z: a.z, y: a.y + 1.43, w: 0.36, d: 0.36, h: 0.37 });
    const body = rayBox(origin, direction, { x: a.x, z: a.z, y: a.y + 0.15, w: down ? 1.1 : 0.70, d: down ? 1.1 : 0.59, h: down ? 0.65 : 1.30 });
    const dist = Math.min(head, body);
    if (dist >= nearest) continue;
    nearest = dist;
    victim = a;
    headshot = head <= body;
  }
  if (victim) repel(game, victim, direction[0], direction[2], headshot ? 10.6 : 5.2, headshot ? 0.73 : 0.31, false, true);
  game.events.push({ type: 'shot', origin, direction, distance: nearest, hit: Boolean(victim), headshot });
}

export function nearby(game) {
  const p = game.player;
  const options = [
    ...game.crates.filter(c => !c.taken).map(item => ({ item, title: '弹药库 · 补充步枪弹药' })),
    ...game.pickups.filter(c => !c.taken).map(item => ({ item, title: PICKUP_KINDS[item.type].name })),
    ...game.traps.filter(trap => !trap.armed).map(item => ({ item, title: '启动诱捕道' })),
  ];
  return options.map(choice => ({ ...choice, point: choice.item.control ?? choice.item }))
    .filter(({ point }) => distance(point, p) < 2.5 && sameLevel(p, point))
    .sort((a, b) => distance(a.point, p) - distance(b.point, p))[0];
}

export function interact(game) {
  if (game.status !== 'playing') return;
  const choice = nearby(game);
  if (!choice) return;
  const p = game.player;
  const item = choice.item;
  if (item.control) {
    item.armed = true;
    game.events.push({ type: 'trapArmed', label: '诱捕道已启动，附近丧尸会被引入' });
    return;
  }
  if (item.type === 'medkit' && p.hp === p.maxHp) return;
  item.taken = true;
  if (item.type === 'medkit') p.hp = Math.min(p.maxHp, p.hp + 55);
  else if (item.type) p[item.type]++;
  else p.reserve = Math.min(360, p.reserve + 150);
  game.events.push({ type: 'pickup', label: choice.title, item });
}

export function useItem(game, type) {
  const p = game.player;
  if (game.status !== 'playing' || !['grenade', 'tnt', 'delay'].includes(type) || p[type] < 1) return;
  const [dx, dy, dz] = look(p);
  const dirX = Math.sin(p.yaw);
  const dirZ = -Math.cos(p.yaw);
  if (type === 'delay') {
    const travel = Math.min(3.4, worldHit([p.x, p.y + 1.1, p.z], [dirX, 0, dirZ], 3.6, game.blocks) - 0.33);
    if (travel < 0.85) {
      game.events.push({ type: 'notice', label: '前方空间不足，无法展开延迟墙' });
      return;
    }
    const x = p.x + dirX * travel;
    const z = p.z + dirZ * travel;
    const across = Math.abs(dirZ) > Math.abs(dirX);
    const w = { x, y: floorAt(x, z), z, w: across ? 8.4 : 0.38, d: across ? 0.38 : 8.4, h: 2.55,
      expires: game.time + DELAY_SECONDS };
    game.walls.push(w);
    game.events.push({ type: 'wall', wall: w });
  } else {
    const thrown = type === 'grenade';
    const offset = Math.max(0, worldHit([p.x, p.y + 1.35, p.z], [dirX, 0, dirZ], 0.7, game.blocks) - 0.14);
    const x = p.x + dirX * offset;
    const z = p.z + dirZ * offset;
    const device = {
      x, y: thrown ? p.y + 1.4 : floorAt(x, z) + 0.18, z, type,
      vx: thrown ? dx * 12.5 : 0, vz: thrown ? dz * 12.5 : 0, vy: thrown ? Math.max(dy * 11 + 4.6, 1.8) : 0,
      fuse: game.time + (thrown ? 1.35 : 3),
    };
    game.devices.push(device);
    game.events.push({ type: 'device', device });
  }
  p[type]--;
}

function updateDevices(game, dt) {
  game.walls = game.walls.filter(w => w.expires > game.time);
  for (const d of game.devices) {
    if (d.type === 'grenade') {
      d.vy -= 15 * dt;
      const x = d.x + d.vx * dt;
      const z = d.z + d.vz * dt;
      const y = d.y + d.vy * dt;
      if (blocked(x, y, z, 0.16, game.blocks)) { d.vx *= -0.37; d.vz *= -0.37; }
      else { d.x = x; d.z = z; }
      const floor = floorAt(d.x, d.z) + 0.15;
      d.y = Math.max(floor, y);
      if (y <= floor) { d.vy = Math.abs(d.vy) * 0.33; d.vx *= 0.66; d.vz *= 0.66; }
    }
    if (game.time < d.fuse) continue;
    game.alertedUntil = Math.max(game.alertedUntil, game.time + 7);
    const range = d.type === 'tnt' ? 10.5 : 6.2;
    for (const a of game.actors) {
      if (!alive(a) || a.kind === 'ally') continue;
      const dist = Math.hypot(a.x - d.x, a.z - d.z, a.y + 0.6 - d.y);
      if (dist > range || !visible({ ...d, y: d.y - 0.9 }, a, game.blocks)) continue;
      if (a === game.player && dist < range * 0.52) hurt(game, a, 30 * (1 - dist / range));
      if (a.kind === 'zombie') {
        const strength = 1 - 0.5 * dist / range;
        const pause = d.type === 'tnt' ? 12 - 3 * dist / range : 8 - 2 * dist / range;
        repel(game, a, a.x - d.x, a.z - d.z, 18 * strength, pause, true, true);
      }
    }
    game.events.push({ type: 'explosion', device: d, range });
  }
  game.devices = game.devices.filter(d => game.time < d.fuse);
}

function reinforce(game) {
  if (game.time < game.nextWave) return;
  const cap = Math.min(MAX_EXTERIOR_ZOMBIES, 20 + game.stage * 4);
  const count = Math.min(2 + Math.floor(game.stage / 3), cap - (game.nextId - 24));
  game.nextWave = game.time + Math.max(6.0, 8.1 - game.stage * 0.28);
  if (count <= 0) return;
  let added = 0;
  for (let i = 0; i < 30 && added < count; i++) {
    const angle = (i + game.wave * 2.3) * 2.4 % TAU;
    const radius = 1.25 + (i % 6) * 0.7;
    const q = { x: NORTH_ENTRY.x + Math.cos(angle) * radius, z: NORTH_ENTRY.z + Math.sin(angle) * radius };
    if (!inNorthApproach(q.x, q.z) || !walkable(q.x, q.z, game.blocks, 0.42)) continue;
    if (game.actors.some(a => a.kind === 'zombie' && distance(a, q) < 0.72)) continue;
    const actor = makeActor(game.nextId++, 'zombie', q.x, q.z, game.time);
    actor.yaw = Math.atan2(game.player.x - q.x, q.z - game.player.z);
    game.actors.push(actor);
    added++;
  }
  game.wave++;
  if (added && (game.wave === 1 || game.wave % 3 === 0)) game.events.push({ type: 'reinforcement' });
}

function turnFallenAllies(game) {
  for (let i = 1; i < game.actors.length; i++) {
    const a = game.actors[i];
    if (a.kind !== 'ally' || a.turnAt > game.time) continue;
    const turned = makeActor(a.id, 'zombie', a.x, a.z, game.time);
    turned.yaw = a.yaw;
    turned.turned = true;
    turned.downUntil = turned.stunUntil = game.time + 0.8;
    game.actors[i] = turned;
    game.converted++;
    game.events.push({ type: 'infected' });
  }
}

export function updateCheckpoint(game, dt) {
  if (game.status !== 'playing') return;
  const cp = CHECKPOINTS[game.stage];
  if (!cp || distance(game.player, cp) > cp.radius || !sameLevel(game.player, cp)) {
    game.hold = 0;
    return;
  }
  game.hold += dt;
  if (game.hold + 0.000001 < CHECKPOINT_SECONDS) return;
  game.hold = 0;
  game.stage++;
  if (game.stage === CHECKPOINTS.length) {
    game.status = 'won';
    game.events.push({ type: 'won' });
    return;
  }
  game.blocks = [...BLOCKERS, ...GATES.filter(g => g.after >= game.stage)];
  game.nav = null;
  game.field = null;
  for (const trap of game.traps) trap.field = null;
  game.player.hp = Math.min(game.player.maxHp, game.player.hp + (game.stage < 6 ? 29 : 24));
  game.nextWave = Math.min(game.nextWave, game.time + 2.35);
  game.events.push({ type: 'checkpoint', label: cp.name + '已确认，防火门开启' });
}

function pickTarget(game, actor, candidates, range) {
  let score = range;
  let target = null;
  const zombie = actor.kind === 'zombie';
  for (const enemy of candidates) {
    if (!alive(enemy) || enemy.trappedIn !== null) continue;
    const d = distance(actor, enemy);
    if (d > range) continue;
    const hunter = actor.id % 4 === 0 || (game.stage >= 6 && actor.id % 4 === 1);
    const leader = enemy === game.player ? (hunter ? 3.2 + game.stage * 0.72 : game.stage * 0.23)
      + (game.alertedUntil > game.time ? 1.5 : 0) : 0;
    const priority = zombie
      ? d - leader + enemy.hp / enemy.maxHp * 1.1
      : d + (enemy.stunUntil > game.time + 0.5 ? 6 : 0) - Math.max(0, 5 - distance(game.player, enemy)) * 0.6;
    if (priority >= score || !visible(actor, enemy, game.blocks)) continue;
    score = priority;
    target = enemy;
  }
  return target;
}

function allyPosition(game, actor, target) {
  const p = game.player;
  const n = actor.id % 6;
  const leeway = target ? 1.05 : 0.45;
  const heading = actor.id * 2.39996 + (Math.floor(game.time / 5.5) % 5) * leeway;
  let ideal = null, best = Infinity;
  for (let i = 0; i < 9; i++) {
    const angle = heading + (i % 2 ? -1 : 1) * i * 0.53;
    const r = 3.5 + n * 0.9 - (i > 5 ? 1.45 : 0);
    const q = { x: p.x + Math.cos(angle) * r, z: p.z + Math.sin(angle) * r };
    q.y = floorAt(q.x, q.z);
    if (game.field.costs[navIndex(q.x, q.z)] < 0 || !sameLevel(p, q) || !walkable(q.x, q.z, game.blocks, 0.43)) continue;
    let score = i * 0.29 + distance(actor, q) * 0.08;
    if (target) {
      if (distance(q, target) < 6) score += 5;
      if (!visible(q, target, game.blocks)) score += 2.5;
      if (BLOCKERS.some(b => b.h > 0.75 && b.h < 1.6 && blockContains(b, q.x, q.z, 1.65))) score -= 1.25;
    }
    if (score < best) { best = score; ideal = q; }
  }
  return ideal;
}

function contain(game, actor) {
  for (const trap of game.traps) {
    if (!trap.armed || trap.count >= trap.capacity || Math.abs(actor.y - floorAt(trap.x, trap.z)) > 0.8) continue;
    if (Math.abs(actor.x - trap.x) >= trap.w / 2 - 0.67 || Math.abs(actor.z - trap.z) >= trap.d / 2 - 0.53) continue;
    actor.trappedIn = trap.index;
    actor.target = null;
    actor.strikeAt = actor.impulseX = actor.impulseZ = 0;
    trap.count++;
    if (trap.count === 1 || trap.count === trap.capacity) {
      const label = trap.count === trap.capacity ? '诱捕道已满 · 已永久扣留 ' + trap.count + ' 只' : '诱捕道已扣留丧尸';
      game.events.push({ type: 'trapCaptured', label });
    }
    return true;
  }
  return false;
}

function luringTrap(game, actor) {
  const cell = navIndex(actor.x, actor.z);
  return game.traps.find(trap => trap.field && trap.count < trap.capacity && distance(trap, actor) < 18.5
    && trap.field.costs[cell] >= 0 && trap.field.costs[cell] < 13);
}

function zombieGoal(game, actor, target, trap) {
  if (trap) return clearRoute(actor, trap, game.blocks) ? trap : pathTarget(game, actor, trap.field);
  if (target && (distance(actor, game.player) < 22 || distance(actor, target) < 3.5)
    && sameLevel(actor, target) && clearRoute(actor, target, game.blocks)) return target;
  return pathTarget(game, actor);
}

function allyGoal(game, actor, target, reach, playerDist) {
  if (target && reach < (actor.hp < 45 ? 6.8 : 5.0) && sameLevel(actor, target)) {
    const away = Math.atan2(actor.z - target.z, actor.x - target.x);
    for (const offset of [0, 0.83, -0.83, 1.36, -1.36]) {
      const x = actor.x + Math.cos(away + offset) * 2.1;
      const z = actor.z + Math.sin(away + offset) * 2.1;
      if (walkable(x, z, game.blocks, 0.4) && clearRoute(actor, { x, z }, game.blocks)) return { x, z };
    }
  }
  if (playerDist > 10.6 || !sameLevel(actor, game.player)) return pathTarget(game, actor);
  if (actor.positionAt <= game.time) {
    actor.position = allyPosition(game, actor, target);
    actor.positionAt = game.time + 0.59 + actor.id % 7 * 0.12;
  }
  if (actor.position && clearRoute(actor, actor.position, game.blocks)) return actor.position;
  return playerDist > 5.5 ? pathTarget(game, actor) : actor;
}

function updateActor(game, actor, humans, zombies, dt) {
  actor.speed = 0;
  if (!alive(actor)) return;
  const isZombie = actor.kind === 'zombie';
  if (isZombie && (actor.trappedIn !== null || contain(game, actor))) return;
  if (isZombie && Math.abs(actor.impulseX) + Math.abs(actor.impulseZ) > 0.09) {
    move(game, actor, actor.impulseX * dt, actor.impulseZ * dt, 0.33);
    const damping = Math.exp(-dt * 7.6);
    actor.impulseX *= damping;
    actor.impulseZ *= damping;
  }
  if (actor.stunUntil > game.time) return;
  const trap = isZombie ? luringTrap(game, actor) : null;
  if (trap) {
    actor.target = null;
    actor.strikeAt = 0;
  } else if (actor.thinkAt <= game.time || (actor.target && (!alive(actor.target) || actor.target.trappedIn !== null))) {
    actor.thinkAt = game.time + 0.22 + (actor.id % 7) * 0.042;
    actor.target = pickTarget(game, actor, isZombie ? humans : zombies, isZombie ? 22 + game.stage * 0.7 : 18.8);
  }
  const target = actor.target;
  const reach = target ? distance(actor, target) : Infinity;
  const playerDist = distance(actor, game.player);
  if (isZombie && actor.strikeAt && actor.strikeAt <= game.time) {
    if (target && reach < 1.75 && sameLevel(actor, target) && clearRoute(actor, target, game.blocks)) {
      const damage = target === game.player ? 11 + Math.min(2, Math.floor(game.stage / 3)) : 16 + Math.min(3, game.stage);
      hurt(game, target, damage, true);
    }
    actor.strikeAt = 0;
    actor.nextAttack = game.time + 0.66 + actor.id % 4 * 0.08;
  } else if (target && actor.nextAttack <= game.time) {
    if (isZombie && !actor.strikeAt && reach < 1.66 && sameLevel(actor, target) && clearRoute(actor, target, game.blocks)) {
      actor.strikeAt = game.time + (actor.id % 3 === 0 ? 0.13 : 0.2);
      actor.shotUntil = game.time + 0.32;
    }
    if (!isZombie && reach < 18.8 && visible(actor, target, game.blocks)) {
      repel(game, target, target.x - actor.x, target.z - actor.z, 2.85 + actor.id % 3 * 0.36, 0.13 + actor.id % 3 * 0.035);
      actor.nextAttack = game.time + 0.82 + (actor.id % 5) * 0.12;
      actor.shotUntil = game.time + 0.12;
      if (playerDist < 25) game.events.push({ type: 'allyShot', actor, target });
    }
  }

  const goal = isZombie ? zombieGoal(game, actor, target, trap) : allyGoal(game, actor, target, reach, playerDist);
  const dx = goal.x - actor.x;
  const dz = goal.z - actor.z;
  const len = Math.hypot(dx, dz);
  let vx = 0;
  let vz = 0;
  if (len > (goal === target ? 0.88 : 0.29)) { vx = dx / len; vz = dz / len; }
  for (const other of isZombie ? zombies : humans) {
    if (other === actor || other.trappedIn !== null || Math.abs(other.y - actor.y) > 1.4) continue;
    const d = distance(actor, other);
    if (d < 1.35 && d > 0.015) {
      const push = 0.93 * (1.35 - d) / d;
      vx += (actor.x - other.x) * push;
      vz += (actor.z - other.z) * push;
    }
  }
  const mag = Math.max(1, Math.hypot(vx, vz));
  const rush = isZombie && reach > 2.3 && reach < 15 && (game.time + actor.id * 0.79) % 5.3 < 1.4;
  const chase = isZombie && !trap && playerDist > 17 && reach > 3.5 ? Math.min(2.5, (playerDist - 17) * 0.14) : 0;
  const speed = isZombie
    ? (actor.strikeAt ? 1.22 : 2.85 + actor.id % 4 * 0.18 + Math.min(game.stage, 6) * 0.058 + (rush ? 1.45 : 0) + chase)
    : (playerDist > 12 ? 5.6 : reach < 5.3 ? 4.95 : 4.12);
  actor.speed = move(game, actor, vx * speed * dt / mag, vz * speed * dt / mag, 0.30) / dt;
  const aim = (!trap && target && (chase < 0.4 || reach < 3.5) ? target : null) || (len > 0.22 ? goal : null);
  if (aim) {
    const yaw = Math.atan2(aim.x - actor.x, actor.z - aim.z);
    const turn = Math.atan2(Math.sin(yaw - actor.yaw), Math.cos(yaw - actor.yaw));
    actor.yaw += turn * Math.min(1, dt * 10);
  }
}

export function update(game, dt, input = {}) {
  if (game.status !== 'playing' || dt <= 0) return;
  game.time += dt;
  const p = game.player;
  const len = Math.hypot(input.forward || 0, input.side || 0);
  const speed = input.sprint ? 7.3 : 4.65;
  if (len > 0) {
    const f = (input.forward || 0) * speed * dt / len;
    const s = (input.side || 0) * speed * dt / len;
    p.speed = move(game, p, Math.sin(p.yaw) * f + Math.cos(p.yaw) * s,
      -Math.cos(p.yaw) * f + Math.sin(p.yaw) * s, PLAYER_RADIUS) / dt;
  } else p.speed = 0;
  if (input.jump && p.grounded) { p.velocityY = 6.1; p.grounded = false; }
  if (!p.grounded) {
    p.velocityY -= 19.5 * dt;
    p.y += p.velocityY * dt;
    const floor = floorAt(p.x, p.z);
    if (p.y <= floor) { p.y = floor; p.velocityY = 0; p.grounded = true; }
  }
  if (p.reloadUntil && p.reloadUntil <= game.time) {
    const load = Math.min(30 - p.rounds, p.reserve);
    p.rounds += load;
    p.reserve -= load;
    p.reloadUntil = 0;
  }
  if (input.fire) fire(game);
  updateDevices(game, dt);
  if (game.status !== 'playing') return;
  reinforce(game);
  turnFallenAllies(game);
  const humans = game.actors.filter(a => a.kind !== 'zombie' && alive(a));
  const zombies = game.actors.filter(a => a.kind === 'zombie' && alive(a));
  game.field = buildField(game, p, game.field);
  for (const trap of game.traps) {
    if (trap.armed && trap.count < trap.capacity) trap.field = buildField(game, trap, trap.field);
  }
  for (const actor of humans) if (actor !== p) updateActor(game, actor, humans, zombies, dt);
  for (const actor of zombies) updateActor(game, actor, humans, zombies, dt);
  updateCheckpoint(game, dt);
}

export function snapshot(game) {
  const copyActor = actor => ({ ...actor, target: null });
  return {
    ...game, player: copyActor(game.player), actors: game.actors.map(copyActor),
    pickups: game.pickups.map(p => ({ ...p })), crates: game.crates.map(c => ({ ...c })),
    traps: game.traps.map(trap => ({ ...trap, field: null })),
    walls: [], devices: [], events: [], field: null, nav: null,
  };
}

export function restore(saved) {
  const game = snapshot(saved);
  game.actors[0] = game.player;
  return game;
}
