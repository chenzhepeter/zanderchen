import { CHECKPOINTS, PICKUP_KINDS, floorAt } from './factory.js';

const T = globalThis.THREE;
const cube = new T.BoxGeometry(1, 1, 1);
const sphere = new T.SphereGeometry(1, 10, 7);
const drum = new T.CylinderGeometry(0.84, 1, 1, 10);
const metal = new T.MeshStandardMaterial({ color: 0x424d56, roughness: 0.45, metalness: 0.7 });
const rubber = new T.MeshStandardMaterial({ color: 0x1e2429, roughness: 0.86 });
const brass = new T.MeshStandardMaterial({ color: 0x9e8255, roughness: 0.45, metalness: 0.67 });
const tint = (color, roughness = 0.85) => new T.MeshStandardMaterial({ color, roughness });
const canvasText = (text, color) => {
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 96, 96);
  ctx.beginPath();
  ctx.moveTo(48, 7); ctx.lineTo(89, 48); ctx.lineTo(48, 89); ctx.lineTo(7, 48); ctx.closePath();
  ctx.fillStyle = '#101923'; ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = 'bold 32px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 48, 49);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  return new T.SpriteMaterial({ map, depthTest: true, depthWrite: false });
};

function mesh(parent, material, geometry, x, y, z, sx, sy, sz, shadow = false) {
  const m = new T.Mesh(geometry, material);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz);
  m.castShadow = shadow;
  parent.add(m);
  return m;
}

function fabricTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const ctx = c.getContext('2d');
  const image = ctx.createImageData(96, 96);
  let seed = 27;
  for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const weave = ((x * 3 + y * 5) % 7) * 3;
    const v = 187 + weave + (seed >>> 27);
    image.data.set([v, v, v, 255], (x + y * 96) * 4);
  }
  ctx.putImageData(image, 0, 0);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

const weave = fabricTexture();
const fabric = color => new T.MeshStandardMaterial({ color, map: weave, bumpMap: weave, bumpScale: 0.015, roughness: 0.9 });
const uniforms = {
  heads: [0xc19676, 0x9b684e, 0xd5b5a0, 0x8e7771].map(color => tint(color)),
  dead: [0x898973, 0x718279, 0xa49c80].map(color => tint(color)),
  fabric: [0x303c43, 0x555845, 0x4f555a, 0x635341].map(fabric),
  rags: [0x595e50, 0x694e3e, 0x414953, 0x6a5e55].map(fabric),
  vest: fabric(0x42463a),
  helmet: tint(0x48555b, 0.48),
  dark: tint(0x273036),
  ally: new T.MeshBasicMaterial({ color: 0x8edac8 }),
  zombie: new T.MeshBasicMaterial({ color: 0xe7a565 }),
  lenses: new T.MeshStandardMaterial({ color: 0x293c47, roughness: 0.24, metalness: 0.5 }),
};

function pivot(parent, x, y, z) {
  const g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

function makeBody(scene, actor) {
  const ally = actor.kind === 'ally';
  const palette = ally ? uniforms.fabric : uniforms.rags;
  const cloth = palette[actor.id % palette.length];
  const skin = (ally ? uniforms.heads : uniforms.dead)[actor.id % (ally ? 4 : 3)];
  const root = new T.Group();
  scene.add(root);
  const pose = pivot(root, 0, 0, 0);
  const chest = pivot(pose, 0, 0.95, 0);
  mesh(pose, cloth, sphere, 0, 0.93, 0, 0.215, 0.18, 0.135, true);
  mesh(chest, cloth, drum, 0, 0.27, 0, 0.235, 0.47, 0.133, true);
  mesh(chest, ally ? uniforms.vest : cloth, sphere, 0, 0.33, -0.017, 0.253, 0.239, 0.151);
  mesh(chest, skin, drum, 0, 0.545, 0, 0.071, 0.17, 0.072);
  const head = pivot(chest, 0, 0.67, 0);
  mesh(head, skin, sphere, 0, 0, -0.004, 0.115, 0.152, 0.105, true);
  mesh(head, skin, sphere, 0, -0.046, -0.029, 0.083, 0.085, 0.080);
  mesh(head, skin, sphere, 0, -0.018, -0.099, 0.031, 0.039, 0.026);
  for (const x of [-0.104, 0.104]) mesh(head, skin, sphere, x, -0.015, 0.006, 0.025, 0.045, 0.030);
  if (ally) {
    mesh(head, uniforms.helmet, sphere, 0, 0.069, 0.012, 0.132, 0.090, 0.130);
    mesh(head, uniforms.lenses, cube, 0, 0.014, -0.095, 0.197, 0.048, 0.052);
    mesh(chest, uniforms.vest, cube, 0, 0.30, 0.13, 0.32, 0.33, 0.12);
    for (const x of [-0.155, 0.155]) mesh(chest, uniforms.dark, cube, x, 0.39, -0.144, 0.051, 0.19, 0.026);
    for (const x of [-0.104, 0, 0.104]) mesh(chest, uniforms.dark, cube, x, 0.16, -0.16, 0.078, 0.125, 0.063);
    mesh(chest, uniforms.ally, cube, 0.145, 0.37, -0.157, 0.085, 0.021, 0.014);
  } else {
    for (const x of [-0.044, 0.044]) mesh(head, uniforms.zombie, sphere, x, 0.019, -0.090, 0.018, 0.008, 0.019);
    mesh(head, rubber, cube, 0, -0.072, -0.094, 0.075, 0.017, 0.012);
    if (actor.turned) {
      mesh(chest, uniforms.vest, cube, 0.018, 0.29, 0.124, 0.29, 0.30, 0.11).rotation.z = -0.23;
      mesh(chest, uniforms.dark, cube, -0.10, 0.16, -0.16, 0.073, 0.129, 0.06).rotation.z = 0.21;
    }
    head.rotation.z = (actor.id % 3 - 1) * 0.14;
  }
  const arms = [], legs = [];
  for (const side of [-1, 1]) {
    const arm = pivot(chest, 0.24 * side, 0.43, 0);
    arm.rotation.z = 0.075 * side;
    mesh(arm, cloth, sphere, 0, -0.115, 0, 0.08, 0.19, 0.081, true);
    const elbow = pivot(arm, 0, -0.244, 0);
    mesh(elbow, ally ? cloth : skin, drum, 0, -0.094, 0, 0.06, 0.23, 0.064);
    mesh(elbow, ally ? rubber : skin, sphere, 0, -0.229, 0, 0.052, 0.075, 0.046);
    arms.push({ arm, elbow });

    const leg = pivot(pose, 0.102 * side, 0.87, 0);
    const knee = pivot(leg, 0, -0.39, 0);
    mesh(leg, cloth, drum, 0, -0.193, 0, 0.111, 0.40, 0.105, true);
    mesh(knee, cloth, drum, 0, -0.183, 0.004, 0.078, 0.39, 0.073, true);
    if (ally) mesh(knee, uniforms.dark, sphere, 0, -0.047, -0.063, 0.081, 0.095, 0.048);
    mesh(knee, rubber, sphere, 0, -0.398, -0.049, 0.086, 0.063, 0.148);
    legs.push({ leg, knee });
  }
  if (ally) {
    const weapon = pivot(chest, 0.122, 0.32, -0.33);
    mesh(weapon, rubber, cube, 0, 0, -0.16, 0.075, 0.089, 0.49);
    mesh(weapon, metal, drum, 0, 0.009, -0.478, 0.029, 0.30, 0.029).rotation.x = Math.PI / 2;
    mesh(weapon, metal, cube, 0, -0.084, -0.135, 0.060, 0.133, 0.094);
  }
  return { root, pose, chest, arms, legs, kind: actor.kind, knockdown: 0 };
}

function makeRifle(camera) {
  const rig = new T.Group();
  const add = (mat, x, y, z, w, h, d) => mesh(rig, mat, cube, x, y, z, w, h, d);
  add(rubber, 0, 0, -0.53, 0.126, 0.135, 0.476);
  add(metal, 0, 0.023, -0.56, 0.112, 0.082, 0.432);
  add(metal, 0, -0.010, -0.84, 0.076, 0.078, 0.30);
  add(brass, 0.064, 0.018, -0.51, 0.004, 0.043, 0.115);
  for (const x of [-0.062, 0.062]) {
    add(metal, x, -0.034, -0.50, 0.013, 0.026, 0.25);
    for (const z of [-0.393, -0.56, -0.607]) mesh(rig, brass, drum, x * 1.12, -0.02, z, 0.009, 0.009, 0.009).rotation.z = Math.PI / 2;
  }
  add(rubber, 0, -0.123, -0.55, 0.079, 0.193, 0.116).rotation.x = 0.14;
  add(rubber, 0, -0.107, -0.347, 0.081, 0.15, 0.084).rotation.x = -0.3;
  add(rubber, 0, 0.078, -0.58, 0.12, 0.029, 0.39);
  for (let i = 0; i < 15; i++) add(metal, 0, 0.095, -0.401 - i * 0.024, 0.12, 0.016, 0.012);
  for (let i = 0; i < 6; i++) for (const side of [-1, 1]) {
    add(rubber, 0.059 * side, 0.001, -0.65 - i * 0.036, 0.012, 0.026, 0.019);
  }
  const barrel = mesh(rig, metal, drum, 0, 0.004, -1.01, 0.025, 0.21, 0.025);
  barrel.rotation.x = Math.PI / 2;
  mesh(rig, rubber, drum, 0, 0.003, -1.126, 0.037, 0.105, 0.037).rotation.x = Math.PI / 2;
  add(metal, 0, 0.135, -0.57, 0.08, 0.048, 0.062);
  add(rubber, -0.051, 0.177, -0.57, 0.025, 0.104, 0.033);
  add(rubber, 0.051, 0.177, -0.57, 0.025, 0.104, 0.033);
  add(rubber, 0, 0.222, -0.57, 0.116, 0.025, 0.033);
  add(uniforms.ally, 0, 0.165, -0.585, 0.011, 0.010, 0.012);
  mesh(rig, uniforms.fabric[2], sphere, 0.11, -0.19, -0.28, 0.075, 0.08, 0.23).rotation.y = -0.34;
  mesh(rig, rubber, sphere, 0.032, -0.099, -0.354, 0.073, 0.103, 0.07);
  mesh(rig, uniforms.fabric[2], sphere, -0.117, -0.20, -0.63, 0.084, 0.074, 0.25).rotation.y = 0.14;
  mesh(rig, rubber, sphere, -0.043, -0.082, -0.732, 0.079, 0.062, 0.095);
  camera.add(rig);
  return rig;
}

function ring(scene, inner, outer, color, opacity) {
  const mat = new T.MeshBasicMaterial({ color, transparent: true, opacity, side: T.DoubleSide, depthWrite: false });
  const m = new T.Mesh(new T.RingGeometry(inner, outer, 72), mat);
  m.rotation.x = -Math.PI / 2;
  scene.add(m);
  return m;
}

const glow = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const ctx = c.getContext('2d'), grad = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
  grad.addColorStop(0, '#fff');
  grad.addColorStop(0.1, 'rgba(255,255,255,.8)');
  grad.addColorStop(0.45, 'rgba(255,255,255,.21)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 96, 96);
  return new T.CanvasTexture(c);
})();

export function createVisuals(scene, camera) {
  const bodies = new Map();
  const transients = [];
  const things = new Map();
  const rifle = makeRifle(camera);
  const flash = new T.PointLight(0xffb269, 0, 14, 1.8);
  scene.add(flash);
  let glowUntil = 0;
  let recoil = 0;
  let sway = 0;
  let zoom = 0;
  const rings = CHECKPOINTS.map(cp => {
    const circle = ring(scene, cp.radius - 0.079, cp.radius, 0xffba70, 0.78);
    const inside = ring(scene, cp.radius - 0.43, cp.radius - 0.31, 0xff8a45, 0.26);
    for (const m of [circle, inside]) m.position.set(cp.x, floorAt(cp.x, cp.z) + 0.027, cp.z);
    return { circle, inside };
  });
  const materials = {};
  for (const [key, value] of Object.entries(PICKUP_KINDS)) {
    materials[key] = {
      icon: canvasText({ grenade: 'G', tnt: 'T', delay: 'D', medkit: '+' }[key], value.color),
      body: new T.MeshStandardMaterial({ color: value.color, roughness: 0.51, metalness: 0.33, emissive: value.color, emissiveIntensity: 0.24 }),
    };
  }
  const pickupGroup = new T.Group();
  scene.add(pickupGroup);

  function updatePickup(game) {
    if (pickupGroup.children.length === 0) {
      for (const item of game.pickups) {
        const group = pivot(pickupGroup, item.x, floorAt(item.x, item.z), item.z);
        const m = materials[item.type];
        const sprite = new T.Sprite(m.icon);
        sprite.position.y = 0.91;
        sprite.scale.setScalar(0.58);
        group.add(sprite);
        if (item.type === 'grenade') {
          mesh(group, m.body, sphere, 0, 0.23, 0, 0.15, 0.19, 0.15);
          mesh(group, metal, cube, 0, 0.42, 0, 0.15, 0.083, 0.13);
        } else {
          mesh(group, m.body, cube, 0, 0.24, 0, 0.39, 0.16, 0.32);
          mesh(group, rubber, cube, 0, 0.24, 0, 0.065, 0.172, 0.33);
        }
      }
    }
    for (const [i, group] of pickupGroup.children.entries()) group.visible = !game.pickups[i].taken;
  }

  function addTransient(obj, life, tick, dispose) {
    scene.add(obj);
    transients.push({ obj, life, tick, dispose });
  }

  function burst(x, y, z, size, time) {
    const mat = new T.SpriteMaterial({ map: glow, color: 0xffa04b, transparent: true,
      blending: T.AdditiveBlending, depthWrite: false, opacity: 1 });
    const sprite = new T.Sprite(mat);
    sprite.position.set(x, y + 0.31, z);
    addTransient(sprite, time + 0.48, dt => {
      const f = 1 - dt / 0.48;
      sprite.scale.setScalar(size * (0.47 + f * 1.5));
      mat.opacity = (1 - f) * 0.93;
    }, () => mat.dispose());
    flash.position.set(x, y + 0.62, z);
    flash.intensity = 270 + size * 20;
    glowUntil = time + 0.20;
  }

  const tracerMat = new T.LineBasicMaterial({ color: 0xffc38f, transparent: true, opacity: 0.6 });
  function tracer(a, b, time) {
    const geo = new T.BufferGeometry().setFromPoints([new T.Vector3(...a), new T.Vector3(...b)]);
    const line = new T.Line(geo, tracerMat);
    addTransient(line, time + 0.045, null, () => geo.dispose());
  }

  function deviceMesh(device) {
    const g = new T.Group();
    const m = materials[device.type].body;
    if (device.type === 'grenade') mesh(g, m, sphere, 0, 0, 0, 0.12, 0.16, 0.12);
    else {
      for (const dx of [-0.13, 0, 0.13]) mesh(g, m, drum, dx, 0, 0, 0.064, 0.30, 0.064).rotation.x = Math.PI / 2;
      mesh(g, rubber, cube, 0, 0.03, 0, 0.42, 0.13, 0.07);
    }
    mesh(g, uniforms.zombie, sphere, 0.06, 0.09, 0.01, 0.035, 0.037, 0.034);
    scene.add(g);
    return { group: g };
  }

  function wallMesh(wall) {
    const g = new T.Group();
    const m = new T.MeshBasicMaterial({ color: 0x71d4f6, transparent: true, opacity: 0.20,
      depthWrite: false, blending: T.AdditiveBlending });
    const solid = mesh(g, m, cube, 0, wall.h / 2, 0, wall.w, wall.h, wall.d);
    const edges = new T.EdgesGeometry(cube);
    const lineMat = new T.LineBasicMaterial({ color: 0x96e6ff, transparent: true, opacity: 0.73, depthWrite: false });
    const border = new T.LineSegments(edges, lineMat);
    border.position.copy(solid.position); border.scale.copy(solid.scale); g.add(border);
    for (let i = 1; i < 8; i++) {
      const across = wall.w > wall.d;
      mesh(g, m, cube, across ? wall.w * (i / 8 - 0.5) : 0, wall.h / 2,
        across ? 0 : wall.d * (i / 8 - 0.5), 0.026, wall.h, 0.026);
    }
    g.position.set(wall.x, wall.y, wall.z);
    scene.add(g);
    return { group: g, dispose: () => { m.dispose(); edges.dispose(); lineMat.dispose(); } };
  }

  function reset() {
    for (const b of bodies.values()) scene.remove(b.root);
    bodies.clear();
    for (const v of things.values()) { scene.remove(v.group); v.dispose?.(); }
    things.clear();
    for (const fx of transients) { scene.remove(fx.obj); fx.dispose?.(); }
    transients.length = 0;
    flash.intensity = 0; glowUntil = 0; recoil = 0;
  }

  return {
    reset,
    events(game, event) {
      if (event.type === 'shot') {
        const { direction: d, origin: a, distance: l } = event;
        tracer(a.map((v, i) => v + d[i] * 1.13), a.map((v, i) => v + d[i] * l), game.time);
        const source = a.map((v, i) => v + d[i] * 1.10);
        flash.position.set(...source); flash.intensity = 31; glowUntil = game.time + 0.04;
        recoil = Math.min(1, recoil + 0.40);
      } else if (event.type === 'allyShot') {
        const a = event.actor, b = event.target;
        tracer([a.x + Math.sin(a.yaw) * 0.46, a.y + 1.31, a.z - Math.cos(a.yaw) * 0.46],
          [b.x, b.y + 1.12, b.z], game.time);
      } else if (event.type === 'explosion') {
        const { x, y, z } = event.device;
        burst(x, y, z, event.range * 0.73, game.time);
      }
    },
    update(game, dt, active, aim) {
      const p = game.player;
      updatePickup(game);
      for (const [i, r] of rings.entries()) {
        r.circle.visible = i === game.stage;
        r.inside.visible = i === game.stage;
        r.inside.material.opacity = 0.23 + Math.sin(game.time * 3.4) * 0.11;
        r.circle.material.color.setHex(game.hold > 0 ? 0x8be2c7 : 0xffba70);
      }
      for (const actor of game.actors) {
        if (actor.kind === 'player') continue;
        const existing = bodies.get(actor.id);
        if (existing && existing.kind !== actor.kind) {
          scene.remove(existing.root);
          bodies.delete(actor.id);
        }
        const alive = actor.hp > 0;
        const dx = actor.x - p.x, dz = actor.z - p.z;
        const d = Math.hypot(dx, dz);
        const forward = dx * Math.sin(p.yaw) - dz * Math.cos(p.yaw);
        const show = d < 52 && (d < 7 || forward / d > -0.19) && game.time - actor.fallAt < 28;
        if (!show) {
          const body = bodies.get(actor.id);
          if (body) body.root.visible = false;
          continue;
        }
        if (!bodies.has(actor.id)) bodies.set(actor.id, makeBody(scene, actor));
        const b = bodies.get(actor.id);
        b.root.visible = true;
        b.root.position.set(actor.x, actor.y, actor.z);
        b.root.rotation.y = -actor.yaw;
        const frozen = actor.stunUntil > game.time;
        const cycle = game.time * (actor.kind === 'zombie' ? 10.4 : 8.8) + actor.id * 0.92;
        const stride = Math.min(1, actor.speed / 3.1);
        const swing = Math.sin(cycle) * stride * 0.53;
        const down = alive && actor.downUntil > game.time;
        b.knockdown = T.MathUtils.lerp(b.knockdown, down ? 1 : 0, Math.min(1, dt * (down ? 10 : 4.5)));
        const fall = alive ? b.knockdown : Math.min(1, (game.time - actor.fallAt) * 2.8);
        b.pose.rotation.x = fall * (actor.id % 3 ? -1.52 : 1.51);
        b.pose.rotation.z = actor.stagger > game.time && fall < 0.4 ? Math.sin((actor.stagger - game.time) * 12) * 0.15 : 0;
        b.pose.position.y = (alive && !frozen ? Math.abs(swing) * 0.037 : 0) + fall * 0.12;
        b.chest.rotation.x = alive && actor.kind === 'zombie'
          ? -0.16 - Math.max(0, actor.speed - 3.6) * 0.08 + (actor.stagger > game.time ? 0.17 : 0) : 0;
        const attacking = actor.shotUntil > game.time;
        for (let i = 0; i < 2; i++) {
          const walk = alive && !frozen ? swing * (i ? 1 : -1) : 0;
          b.legs[i].leg.rotation.x = walk + fall * (i ? -0.10 : 0.23);
          b.legs[i].knee.rotation.x = Math.max(0, -walk * 0.83);
          b.arms[i].arm.rotation.x = actor.kind === 'ally'
            ? 0.96 + walk * 0.17
            : (attacking ? 1.31 : 0.43) + walk * 0.62;
          b.arms[i].elbow.rotation.x = actor.kind === 'ally' ? 0.48 : 0.24;
        }
      }
      const current = new Set([...game.walls, ...game.devices]);
      for (const obj of current) {
        if (!things.has(obj)) things.set(obj, obj.type ? deviceMesh(obj) : wallMesh(obj));
        if (obj.type) {
          const g = things.get(obj).group;
          g.position.set(obj.x, obj.y, obj.z);
          if (obj.type === 'grenade') g.rotation.x += dt * 9;
        }
      }
      for (const [obj, v] of things) {
        if (current.has(obj)) continue;
        scene.remove(v.group); v.dispose?.(); things.delete(obj);
      }
      for (let i = transients.length - 1; i >= 0; i--) {
        const fx = transients[i];
        if (game.time < fx.life) { fx.tick?.(fx.life - game.time); continue; }
        scene.remove(fx.obj); fx.dispose?.(); transients.splice(i, 1);
      }
      if (game.time >= glowUntil) flash.intensity = 0;
      rifle.visible = active;
      recoil *= Math.max(0, 1 - 10 * dt);
      sway += dt * (2 + 1.9 * p.speed);
      zoom = T.MathUtils.lerp(zoom, aim ? 1 : 0, Math.min(1, 11 * dt));
      const reload = p.reloadUntil ? Math.sin(Math.max(0, Math.min(1, (p.reloadUntil - game.time) / 1.42)) * Math.PI) : 0;
      rifle.position.set(0.30 * (1 - zoom) + Math.sin(sway) * p.speed * 0.0014,
        -0.28 + zoom * 0.105 + Math.cos(sway * 2) * p.speed * 0.0011 - reload * 0.24,
        0.03 + recoil * 0.08);
      rifle.rotation.set(0.018 + recoil * 0.125 - reload * 0.34, -0.08 * (1 - zoom), -0.035 - reload * 0.45);
      return zoom;
    },
  };
}
