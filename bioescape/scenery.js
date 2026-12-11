import { BOUNDS, CHECKPOINTS, ROOMS, YARDS, WALLS, GATES, GANTRY, PROPS, CRATES, NORTH_ENTRY, TRAPS, TRAP_WALLS, floorAt } from './factory.js';

const T = globalThis.THREE;
const asset = name => new URL('assets/' + name + '.jpg', import.meta.url).href;
const standard = (color, roughness = 0.7, metalness = 0.12, extra = {}) =>
  new T.MeshStandardMaterial({ color, roughness, metalness, ...extra });
const boxGeom = new T.BoxGeometry(1, 1, 1);
const cylinderGeom = new T.CylinderGeometry(1, 1, 1, 24);
const cylinders = new WeakMap();
const orange = 0xffa352;
const blue = 0x89b8ff;
const white = 0xd4e8fb;

function rng(seed = 43) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function textured(color, roughness, metalness, name, scale) {
  const result = standard(color, roughness, metalness);
  result.userData.meters = scale;
  new T.TextureLoader().load(asset(name), tex => {
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.anisotropy = 8;
    result.map = tex;
    result.bumpMap = tex;
    result.bumpScale = name === 'metal' ? 0.025 : 0.075;
    result.needsUpdate = true;
  });
  return result;
}

function envMap(renderer) {
  const room = new T.Scene();
  room.background = new T.Color(0x526076);
  const panels = [
    [0, 8, 0, 0xb8d7ff, 13, 2, 18], [0, -7, 0, 0x333139, 19, 1, 19],
    [-8, 2, 2, 0x88b4ee, 1, 8, 3], [8, 2, -3, 0xffb676, 1, 4, 7],
  ];
  for (const [x, y, z, color, w, h, d] of panels) {
    const m = new T.Mesh(boxGeom, new T.MeshBasicMaterial({ color }));
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    room.add(m);
  }
  const pmrem = new T.PMREMGenerator(renderer);
  const result = pmrem.fromScene(room, 0.06);
  pmrem.dispose();
  room.traverse(obj => { if (obj.isMesh) obj.material.dispose(); });
  return result;
}

function sign(text, sub, color = '#e1e7e9') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#181f23';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#677079';
  ctx.fillRect(2, 2, 508, 124);
  ctx.fillStyle = '#21282b';
  ctx.fillRect(5, 5, 502, 118);
  ctx.fillStyle = color;
  ctx.fillRect(23, 21, 6, 86);
  ctx.font = 'bold 36px Arial, sans-serif';
  ctx.fillText(text, 47, 54, 441);
  ctx.fillStyle = '#b4c0c9';
  ctx.font = '22px Arial, sans-serif';
  ctx.fillText(sub, 48, 92, 433);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 8;
  return new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide });
}

function batchBoxes(scene, entries) {
  const source = boxGeom.attributes;
  for (const [material, boxes] of entries) {
    const positions = [], normals = [], uvs = [], indices = [];
    for (const [x, y, z, w, h, d] of boxes) {
      const base = positions.length / 3;
      const scale = material.userData.meters ?? 1e6;
      for (let i = 0; i < source.position.count; i++) {
        positions.push(x + source.position.getX(i) * w, y + source.position.getY(i) * h, z + source.position.getZ(i) * d);
        const nx = source.normal.getX(i), ny = source.normal.getY(i), nz = source.normal.getZ(i);
        normals.push(nx, ny, nz);
        const u = nx ? d : w;
        const v = ny ? d : h;
        uvs.push(source.uv.getX(i) * u / scale + x / scale, source.uv.getY(i) * v / scale + z / scale);
      }
      for (const i of boxGeom.index.array) indices.push(base + i);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    const mesh = new T.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
}

function cylinder(scene, x, y, z, radius, height, mat, axis = 'y') {
  if (!cylinders.has(scene)) cylinders.set(scene, new Map());
  const groups = cylinders.get(scene);
  if (!groups.has(mat)) groups.set(mat, []);
  groups.get(mat).push([x, y, z, radius, height, axis]);
}

function batchCylinders(scene) {
  const temp = new T.Object3D();
  for (const [mat, entries] of cylinders.get(scene)) {
    const mesh = new T.InstancedMesh(cylinderGeom, mat, entries.length);
    for (const [i, [x, y, z, radius, height, axis]] of entries.entries()) {
      temp.position.set(x, y, z);
      temp.rotation.set(axis === 'z' ? Math.PI / 2 : 0, 0, axis === 'x' ? Math.PI / 2 : 0);
      temp.scale.set(radius, height, radius);
      temp.updateMatrix();
      mesh.setMatrixAt(i, temp.matrix);
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  cylinders.delete(scene);
}

function slopedSurface(scene, span, mat) {
  const { x1, x2, z1, z2, south, north } = span;
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute([x1, south, z1, x2, south, z1, x1, north, z2, x2, north, z2], 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute([0,0, (x2-x1)/2.4,0, 0,(z2-z1)/2.4,(x2-x1)/2.4,(z2-z1)/2.4], 2));
  geo.setIndex([0, 2, 1, 1, 2, 3]);
  geo.computeVertexNormals();
  const mesh = new T.Mesh(geo, mat);
  mesh.receiveShadow = true;
  scene.add(mesh);
}

function beamMaterial(color) {
  return new T.ShaderMaterial({
    uniforms: { tint: { value: new T.Color(color) } },
    vertexShader: 'varying vec3 pos; void main(){pos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: 'uniform vec3 tint; varying vec3 pos; void main(){float band=clamp(0.51+pos.y,0.0,1.0);gl_FragColor=vec4(tint,0.042*band*band);}',
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
  });
}

export function buildScenery(scene, renderer) {
  const random = rng();
  const mats = {
    concrete: textured(0xa9aeb0, 0.88, 0.03, 'concrete', 4.5),
    sheet: textured(0x87949c, 0.66, 0.36, 'sheet', 3.7),
    metal: textured(0x9da5a8, 0.56, 0.60, 'metal', 2.4),
    brick: textured(0xaca39d, 0.94, 0.03, 'brick', 2.3),
    asphalt: textured(0x747778, 0.86, 0.08, 'concrete', 5.7),
    dark: standard(0x2b353b, 0.67, 0.53),
    worn: standard(0x53626c, 0.64, 0.62),
    rust: standard(0x794d37, 0.85, 0.29),
    ochre: standard(0xbe8e3e, 0.64, 0.27),
    warmPaint: standard(0x753a2d, 0.67, 0.37),
    crate: standard(0x625b49, 0.91, 0.08),
    olive: standard(0x566758, 0.69, 0.38),
    trim: standard(0x151e24, 0.7, 0.5),
    glass: standard(0x406170, 0.24, 0.4),
    window: standard(0x5e7c95, 0.36, 0.24, { emissive: 0x33495f, emissiveIntensity: 0.32 }),
    puddle: standard(0x39444b, 0.16, 0.69, { transparent: true, opacity: 0.52, depthWrite: false }),
    water: standard(0x213d3b, 0.2, 0.7),
    lamp: new T.MeshBasicMaterial({ color: 0xf2f7ff }),
    amber: new T.MeshBasicMaterial({ color: 0xffb778 }),
    green: new T.MeshBasicMaterial({ color: 0xa4f2cc }),
    red: new T.MeshBasicMaterial({ color: 0xf27962 }),
  };
  scene.background = new T.Color(0x354457);
  scene.fog = new T.FogExp2(0x38495a, 0.010);
  const environment = envMap(renderer);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.44;
  scene.add(new T.HemisphereLight(0xc2e0ff, 0x665041, 0.88));
  const sun = new T.DirectionalLight(0xb0c9e8, 1.65);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -29, right: 29, top: 29, bottom: -29, near: 0.5, far: 100 });
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.025;
  scene.add(sun, sun.target);
  const lights = Array.from({ length: 6 }, () => {
    const l = new T.PointLight(white, 0, 24, 1.75);
    scene.add(l);
    return l;
  });
  const lightSources = [];
  const batches = new Map();
  const box = (x, y, z, w, h, d, mat) => {
    if (!batches.has(mat)) batches.set(mat, []);
    batches.get(mat).push([x, y, z, w, h, d]);
  };
  const beamGeom = new T.ConeGeometry(1, 1, 12, 1, true);
  const amberBeam = beamMaterial(orange);
  const blueBeam = beamMaterial(blue);
  const puddleGeo = new T.CircleGeometry(1, 34);
  const puddleOutline = puddleGeo.getAttribute('position');
  for (let i = 1; i < puddleOutline.count; i++) {
    const angle = (i - 1) * Math.PI * 2 / 34;
    const radius = 0.82 + 0.12 * Math.cos(angle * 3) + 0.06 * Math.sin(angle * 7);
    puddleOutline.setXY(i, radius * Math.cos(angle), radius * Math.sin(angle));
  }

  function lamp(x, y, z, color, energy = 105, shaft = false) {
    lightSources.push({ x, y: y - 0.25, z, color, energy });
    box(x, y, z, 1.75, 0.21, 0.57, mats.trim);
    box(x, y - 0.125, z, 1.51, 0.058, 0.38, color === orange ? mats.amber : mats.lamp);
    if (shaft) {
      const beam = new T.Mesh(beamGeom, color === orange ? amberBeam : blueBeam);
      beam.position.set(x, y - 3.35, z);
      beam.scale.set(2.25, 6.7, 2.25);
      scene.add(beam);
    }
  }

  for (const [x, z, w, d, roof] of ROOMS) {
    box(x, -0.19, z, w, 0.36, d, mats.concrete);
    if (roof) {
      box(x, roof, z, w, 0.28, d, mats.sheet);
      for (const dz of [-15, -5, 5, 15]) {
        box(x, roof - 0.55, z + dz, w, 0.44, 0.30, mats.dark);
        box(x, roof - 1.10, z + dz, w, 0.12, 0.16, mats.worn);
        for (const dx of [-14, 3, 16]) {
          box(x + dx, roof - 0.25, z + dz, 0.45, 0.08, 0.8, mats.ochre);
          if (dz === -5 || dz === 15) lamp(x + dx, roof - 1.5, z + dz, dx === 16 ? orange : white, 139, dz === -5);
        }
      }
      for (const dx of [-19, 14]) {
        cylinder(scene, x + dx, roof - 1.66, z, 0.21, d, mats.rust, 'z');
        cylinder(scene, x + dx + 0.53, roof - 1.72, z, 0.13, d, mats.worn, 'z');
        for (const dz of [-13, 0, 13]) cylinder(scene, x + dx, roof - 1.66, z + dz, 0.29, 0.24, mats.dark, 'z');
      }
    } else {
      for (const dx of [-14, 14]) {
        box(x + dx, 3.2, z + 9, 0.27, 6.4, 0.27, mats.worn);
        lamp(x + dx, 6.6, z + 9, orange, 142, true);
      }
    }
    for (let i = 0; i < 18; i++) {
      const px = x + (random() - 0.5) * (w - 3), pz = z + (random() - 0.5) * (d - 3);
      if (floorAt(px, pz) > 0.04) continue;
      const patch = new T.Mesh(puddleGeo, mats.puddle);
      patch.rotation.x = -Math.PI / 2;
      patch.rotation.z = random() * 6.28;
      patch.scale.set(0.45 + 2.3 * random(), 0.26 + 1.2 * random(), 1);
      patch.position.set(px, 0.009, pz);
      patch.receiveShadow = true;
      scene.add(patch);
    }
    for (let i = 0; i < 11; i++) {
      const px = x - w / 2 + 5 + i * 3.75;
      if (floorAt(px, z + 12) === 0) box(px, 0.016, z + 12, 1.6, 0.012, 0.13, mats.ochre);
    }
  }

  for (const [x, z, w, d] of YARDS) {
    box(x, -0.21, z, w, 0.39, d, mats.asphalt);
    const alongX = w > d;
    const len = alongX ? w : d;
    for (let i = -len * 0.47; i < len * 0.47; i += 4.4) {
      box(x + (alongX ? i : 0), 0.006, z + (alongX ? 0 : i), alongX ? 2.25 : 0.15, 0.016, alongX ? 0.15 : 2.25, mats.ochre);
    }
  }

  const floodLights = [[-67, 4], [-6, 9], [54, 10], [-80, -18], [-81, -65], [-78, -113],
    [80, -26], [80, -58], [80, -109], [80, -146], [-42, -144], [-6, -158], [62, -167]];
  for (const [x, z] of floodLights) {
    cylinder(scene, x, 3.65, z, 0.16, 7.3, mats.worn);
    box(x, 0.23, z, 0.95, 0.46, 0.95, mats.concrete);
    box(x, 7.12, z, 2.02, 0.16, 0.23, mats.worn);
    lamp(x, 7.15, z, orange, 164, true);
  }

  const redSignal = new T.MeshBasicMaterial({ color: 0xe45136 });
  for (const [x, z] of [[NORTH_ENTRY.left, 0], [NORTH_ENTRY.right, 0]]) {
    box(x, 3.86, z, 0.45, 0.29, 0.52, mats.trim);
    box(x, 4.05, z, 0.34, 0.16, 0.42, redSignal);
    lightSources.push({ x, y: 3.9, z, color: 0xf25d50, energy: 40 });
  }

  for (const fence of TRAP_WALLS) {
    const alongX = fence.w > fence.d;
    const length = alongX ? fence.w : fence.d;
    for (const y of [0.18, 1.33, 2.65]) box(fence.x, y, fence.z, fence.w, 0.12, fence.d, mats.worn);
    for (let x = -length / 2 + 0.03; x < length / 2 + 0.06; x += 0.33) {
      box(fence.x + (alongX ? x : 0), 1.36, fence.z + (alongX ? 0 : x), 0.055, 2.6, 0.055, mats.dark);
    }
  }

  const traps = TRAPS.map(trap => {
    const gateX = trap.x + trap.mouth * trap.w / 2;
    const amber = new T.MeshBasicMaterial({ color: 0xedb45b });
    const active = new T.MeshBasicMaterial({ color: 0x6edecc, transparent: true, opacity: 0.24, depthWrite: false });
    const field = new T.Mesh(boxGeom, active);
    field.position.set(gateX, 1.32, trap.z);
    field.scale.set(0.055, 2.59, trap.d - 0.31);
    field.visible = false;
    scene.add(field);
    const led = new T.Mesh(boxGeom, amber);
    led.position.set(trap.control.x, 1.23, trap.control.z);
    led.scale.set(0.32, 0.14, 0.29);
    scene.add(led);
    const plaque = new T.Mesh(new T.PlaneGeometry(4.6, 1.15), sign('TRAP ' + (trap.index + 1), '诱捕道    E 启动', '#f0b76c'));
    plaque.position.set(gateX + trap.mouth * 0.12, 3.01, trap.z);
    plaque.rotation.y = trap.mouth * Math.PI / 2;
    scene.add(plaque);
    for (const side of [-1, 1]) box(gateX, 1.48, trap.z + side * (trap.d / 2 - 0.06), 0.27, 3.0, 0.29, mats.ochre);
    box(gateX, 2.54, trap.z, 0.25, 0.20, trap.d + 0.13, mats.dark);
    box(gateX, 0.019, trap.z, 0.62, 0.035, trap.d - 0.1, mats.dark);
    for (let n = -trap.d / 2 + 0.22; n < trap.d / 2 - 0.23; n += 0.52) {
      box(gateX, 0.043, trap.z + n, 0.59, 0.019, 0.23, mats.ochre);
    }
    box(trap.control.x, 0.5, trap.control.z, 0.22, 1, 0.27, mats.dark);
    box(trap.control.x, 1.09, trap.control.z, 0.36, 0.28, 0.36, mats.ochre);
    lamp(gateX, 3.63, trap.z, orange, 60);
    return { field, led };
  });

  for (const b of WALLS) {
    const horizontal = b.w > b.d;
    const lower = Math.min(b.h, 1.15);
    box(b.x, b.y + lower / 2, b.z, b.w, lower, b.d, mats.concrete);
    if (b.h > lower) box(b.x, b.y + (lower + b.h) / 2, b.z, b.w, b.h - lower, b.d, b.h > 5 ? mats.sheet : mats.metal);
    const length = horizontal ? b.w : b.d;
    if (b.h < 5) continue;
    for (let s = -length / 2 + 2.4; s < length / 2 - 1; s += 5.8) {
      const x = b.x + (horizontal ? s : 0), z = b.z + (horizontal ? 0 : s);
      box(x, b.y + b.h / 2, z, horizontal ? 0.22 : b.w + 0.16, b.h, horizontal ? b.d + 0.16 : 0.22, mats.dark);
      box(x, 4.8, z, horizontal ? 3.5 : b.w + 0.045, 1.28, horizontal ? b.d + 0.045 : 3.5, mats.window);
      for (const offset of [-1.62, 0, 1.62]) {
        box(x + (horizontal ? offset : 0), 4.8, z + (horizontal ? 0 : offset),
          horizontal ? 0.07 : b.w + 0.07, 1.25, horizontal ? b.d + 0.07 : 0.07, mats.dark);
      }
    }
  }

  for (const span of GANTRY) {
    slopedSurface(scene, span, mats.metal);
    for (const x of [span.x1 + 0.15, span.x2 - 0.15]) {
      for (let z = span.z1 + 0.4; z < span.z2 - 0.3; z += 1.65) {
        const y = floorAt(x, z);
        box(x, y + 0.56, z, 0.12, 1.13, 0.12, mats.ochre);
        const rail = new T.Mesh(boxGeom, mats.ochre);
        rail.position.set(x, y + 1.10, z + 0.6);
        rail.scale.set(0.12, 0.11, Math.min(1.67, span.z2 - z));
        rail.rotation.x = -Math.atan2(span.north - span.south, span.z2 - span.z1);
        scene.add(rail);
      }
    }
    for (let z = span.z1 + 2; z < span.z2; z += 3.7) {
      const mid = (span.x1 + span.x2) / 2;
      const h = floorAt(mid, z);
      if (h < 0.2) continue;
      for (const x of [span.x1 + 0.3, span.x2 - 0.3]) box(x, h / 2, z, 0.35, h, 0.35, mats.dark);
      box(mid, h - 0.16, z, span.x2 - span.x1, 0.28, 0.39, mats.dark);
    }
  }

  // Overhead crane, cable tray and suspended hoist in the receiving bay.
  for (const x of [-65, -34]) {
    for (const z of [-6, -18, -30, -39]) {
      box(x, 5.83, z, 0.44, 3.2, 0.39, mats.dark);
      box(x, 4.31, z, 0.73, 0.19, 0.67, mats.worn);
    }
    box(x, 4.54, -24, 0.40, 0.29, 39, mats.ochre);
    box(x, 4.72, -24, 0.22, 0.075, 39, mats.dark);
  }
  for (const z of [-26, -27.1]) {
    box(-49.5, 4.84, z, 31.8, 0.43, 0.34, mats.ochre);
    box(-49.5, 5.08, z, 31.8, 0.11, 0.52, mats.rust);
  }
  box(-56, 4.64, -26.55, 1.82, 0.82, 1.76, mats.worn);
  cylinder(scene, -56, 3.78, -26.55, 0.039, 1.38, mats.dark);
  cylinder(scene, -56, 2.96, -26.55, 0.22, 0.27, mats.ochre);

  function crates(p) {
    const rows = p.w > 4 ? 2 : 1;
    for (let i = 0; i < rows; i++) {
      const x = p.x + (i - (rows - 1) / 2) * p.w / rows;
      const w = p.w / rows - 0.12;
      box(x, p.h / 2, p.z, w, p.h, p.d - 0.1, i % 2 ? mats.olive : mats.crate);
      for (const dx of [-0.4, 0.4]) {
        box(x + w * dx, p.h / 2, p.z, 0.15, p.h + 0.06, p.d, mats.dark);
        for (const dz of [-0.47, 0.47]) box(x + w * dx, p.h / 2, p.z + p.d * dz, 0.18, p.h, 0.2, mats.worn);
      }
      box(x, 0.18, p.z, w + 0.02, 0.12, p.d, mats.dark);
    }
  }

  for (const p of PROPS) {
    const { x, z, w, d, h, kind } = p;
    if (kind === 'tank' || kind === 'boiler') {
      cylinder(scene, x, h / 2, z, w / 2, h, kind === 'tank' ? mats.metal : mats.worn);
      for (const y of [0.25, h * 0.36, h * 0.71, h - 0.15]) cylinder(scene, x, y, z, w / 2 + 0.08, 0.12, mats.rust);
      cylinder(scene, x - w * 0.39, h - 0.18, z, 0.50, 1.05, mats.rust);
      cylinder(scene, x - w * 0.27, h + 0.36, z, 0.50, 1.85, mats.rust, 'x');
      for (let y = 0.5; y < h; y += 0.39) box(x, y, z + w / 2 + 0.08, 0.6, 0.076, 0.12, mats.ochre);
      box(x - 0.3, h / 2, z + w / 2 + 0.08, 0.08, h, 0.14, mats.ochre);
      box(x + 0.3, h / 2, z + w / 2 + 0.08, 0.08, h, 0.14, mats.ochre);
    } else if (kind === 'turbine' || kind === 'pipe') {
      const r = h * 0.34;
      box(x, 0.44, z, w, 0.88, d, mats.concrete);
      cylinder(scene, x, h / 2 + 0.45, z, r, w - 0.4, mats.worn, 'x');
      for (let s = -w / 2 + 0.5; s < w / 2; s += 1.3) cylinder(scene, x + s, h / 2 + 0.45, z, r + 0.16, 0.20, mats.dark, 'x');
      cylinder(scene, x + w * 0.16, 1.6, z + d * 0.39, 0.74, 2.05, mats.rust, 'z');
      cylinder(scene, x - w * 0.29, 1.52, z + d * 0.40, 0.44, 2.25, mats.rust, 'z');
    } else if (kind === 'rack') {
      for (const dx of [-w / 2, w / 2]) for (const dz of [-d / 2, 0, d / 2]) box(x + dx, h / 2, z + dz, 0.13, h, 0.14, mats.ochre);
      for (let y = 0.36; y < h; y += 1.25) {
        box(x, y, z, w, 0.14, d, mats.dark);
        for (let s = -d * 0.38; s < d * 0.44; s += 2.4) {
          const width = 1.6 + random();
          box(x - w * 0.09, y + 0.44, z + s, width, 0.76, 1.68, random() > 0.5 ? mats.crate : mats.worn);
          box(x, y + 0.53, z + s + 0.858, 0.43, 0.18, 0.025, mats.ochre);
        }
      }
    } else if (kind === 'truck' || kind === 'forklift') {
      const truck = kind === 'truck';
      box(x, 0.85, z, w * 0.82, 0.27, d, mats.trim);
      if (truck) {
        box(x, h * 0.6, z - d * 0.34, w * 0.86, h * 0.6, d * 0.32, mats.ochre);
        box(x, h * 0.69, z - d * 0.51, w * 0.74, h * 0.24, 0.06, mats.glass);
        box(x, h * 0.6, z + d * 0.13, w, h * 0.76, d * 0.72, mats.sheet);
        for (let offset = -0.16; offset < 0.48; offset += 0.055) {
          box(x, h * 0.6, z + d * offset, w + 0.065, h * 0.75, 0.072, mats.worn);
        }
        box(x, 0.78, z - d * 0.52, w * 0.94, 0.22, 0.15, mats.trim);
      } else {
        box(x, 0.85, z + 0.85, w, 0.86, 1.79, mats.ochre);
        box(x, 1.24, z + 0.45, 0.68, 0.12, 0.64, mats.trim);
        box(x, 1.44, z + 0.67, 0.63, 0.62, 0.14, mats.trim);
        box(x, 2.09, z + 0.3, w * 0.80, 0.13, 1.75, mats.ochre);
        for (const dx of [-0.36, 0.36]) {
          for (const dz of [-0.1, 0.22]) box(x + w * dx, 1.43, z + d * dz, 0.108, 1.36, 0.113, mats.dark);
          box(x + w * dx * 0.78, 1.33, z - 1.4, 0.16, 2.46, 0.19, mats.worn);
          box(x + w * dx * 0.72, 0.25, z - 1.91, 0.14, 0.097, 1.05, mats.dark);
        }
        box(x, 0.65, z - 1.39, w * 0.69, 0.17, 0.26, mats.dark);
        box(x, 1.14, z - 1.36, w * 0.69, 0.11, 0.23, mats.dark);
      }
      for (const dx of [-0.45, 0.45]) for (const dz of [-0.34, 0.34]) {
        cylinder(scene, x + w * dx, 0.49, z + d * dz, 0.51, 0.32, mats.trim, 'x');
        cylinder(scene, x + w * dx * 1.11, 0.49, z + d * dz, 0.27, 0.09, mats.worn, 'x');
      }
      for (const dx of [-0.37, 0.37]) box(x + w * dx, 1.16, z - d * 0.522, 0.32, 0.18, 0.055, mats.amber);
    } else if (kind === 'conveyor') {
      box(x, h - 0.19, z, w, 0.35, d, mats.trim);
      for (let s = -w / 2 + 0.21; s < w / 2; s += 0.38) cylinder(scene, x + s, h, z, 0.11, d * 0.92, mats.worn, 'z');
      for (let s = -w / 2 + 0.5; s < w / 2; s += 2.9) {
        for (const dz of [-0.43, 0.43]) box(x + s, h / 2, z + d * dz, 0.15, h, 0.14, mats.ochre);
      }
    } else if (kind === 'basin') {
      for (const dx of [-0.5, 0.5]) box(x + w * dx, h / 2, z, 0.35, h, d, mats.concrete);
      for (const dz of [-0.5, 0.5]) box(x, h / 2, z + d * dz, w, h, 0.35, mats.concrete);
      box(x, h - 0.36, z, w, 0.07, d, mats.water);
      cylinder(scene, x + w * 0.32, h * 0.5, z, 0.24, d + 0.7, mats.rust, 'z');
    } else if (kind === 'barrels') {
      for (let i = 0; i < 6; i++) {
        const bx = x + ((i % 3) - 1) * w / 3;
        const bz = z + (i < 3 ? -0.25 : 0.25) * d;
        cylinder(scene, bx, h / 2, bz, 0.47, h, i % 3 ? mats.olive : mats.warmPaint);
        for (const y of [0.13, 0.49, 0.9]) cylinder(scene, bx, y, bz, 0.494, 0.065, mats.dark);
      }
    } else if (kind === 'office' || kind === 'partition') {
      box(x, h / 2, z, w, h, d, kind === 'office' ? mats.brick : mats.sheet);
      const horizontal = w > d;
      for (const offset of [-0.27, 0.05, 0.35]) {
        box(x + (horizontal ? w * offset : 0), h * 0.65, z + (horizontal ? 0 : d * offset),
          horizontal ? w * 0.22 : w + 0.035, 0.92, horizontal ? d + 0.035 : d * 0.23, mats.glass);
      }
      box(x, h, z, w + 0.25, 0.23, d + 0.25, mats.dark);
    } else if (kind === 'machine' || kind === 'pump') {
      box(x, 0.45, z, w, 0.9, d, mats.dark);
      box(x, h * 0.59, z, w * 0.97, h * 0.82, d * 0.88, mats.olive);
      box(x + w * 0.12, h * 0.62, z + d * 0.453, w * 0.51, h * 0.52, 0.092, mats.trim);
      box(x + w * 0.12, h * 0.69, z + d * 0.467, w * 0.22, h * 0.15, 0.072, mats.glass);
      for (let i = 0; i < 4; i++) box(x + i * 0.17, h * 0.49, z + d * 0.467, 0.076, 0.075, 0.08, i ? mats.red : mats.green);
      cylinder(scene, x - w * 0.32, h * 0.95, z, 0.47, d * 0.98, mats.worn, 'z');
    } else if (kind === 'barrier') {
      const alongX = w > d;
      box(x, h * 0.16, z, w, h * 0.32, d, mats.concrete);
      box(x, h * 0.48, z, alongX ? w : w * 0.70, h * 0.43, alongX ? d * 0.70 : d, mats.concrete);
      box(x, h * 0.79, z, alongX ? w : w * 0.46, h * 0.42, alongX ? d * 0.46 : d, mats.concrete);
      for (const side of [-1, 1]) {
        const bx = x + (alongX ? 0 : side * w * 0.365), bz = z + (alongX ? side * d * 0.365 : 0);
        box(bx, h * 0.52, bz, alongX ? w * 0.96 : 0.04, 0.17, alongX ? 0.04 : d * 0.96, mats.dark);
        const length = (alongX ? w : d) * 0.9;
        for (let along = -length / 2 + 0.25; along < length / 2; along += 0.55) {
          box(bx + (alongX ? along : side * 0.022), h * 0.52, bz + (alongX ? side * 0.022 : along),
            alongX ? 0.24 : 0.019, 0.155, alongX ? 0.019 : 0.24, mats.ochre);
        }
      }
    } else if (kind === 'container') {
      box(x, h / 2, z, w, h, d, mats.sheet);
      for (let s = -d / 2; s <= d / 2 + 0.01; s += 0.65) box(x, h / 2, z + s, w + 0.13, h, 0.09, mats.rust);
      for (const dz of [-0.5, 0.5]) box(x, h / 2, z + d * dz, w, h, 0.13, mats.worn);
      for (const dy of [0.1, h - 0.1]) box(x, dy, z, w + 0.18, 0.11, d + 0.18, mats.dark);
    } else crates(p);
  }

  for (const [i, cp] of CHECKPOINTS.entries()) {
    const y = floorAt(cp.x, cp.z);
    const mark = new T.Mesh(new T.PlaneGeometry(5.0, 1.25), sign(String(i + 1).padStart(2, '0') + '  /  ' + cp.zone, 'EVACUATION ROUTE', '#f7b564'));
    mark.position.set(cp.x, y + 3.25, cp.z - 4.6);
    scene.add(mark);
    lamp(cp.x, y + 4.55, cp.z - 4.55, i % 3 ? white : orange, 72, true);
    for (const side of [-1, 1]) box(cp.x + 2.56 * side, y + 1.45, cp.z - 4.6, 0.14, 2.9, 0.17, mats.dark);
  }
  batchBoxes(scene, batches);
  batchCylinders(scene);

  const gates = GATES.map(gate => {
    const group = new T.Group();
    group.position.set(gate.x, gate.y, gate.z);
    for (let i = 0; i < 9; i++) {
      const slat = new T.Mesh(boxGeom, i % 2 ? mats.metal : mats.worn);
      slat.position.y = 0.19 + 0.4 * i;
      slat.scale.set(gate.w, 0.38, gate.d);
      slat.castShadow = true;
      slat.receiveShadow = true;
      group.add(slat);
    }
    const strip = new T.Mesh(boxGeom, mats.ochre);
    strip.position.y = 0.12;
    strip.scale.set(gate.w + 0.08, 0.17, gate.d + 0.08);
    group.add(strip);
    scene.add(group);
    return { group, gate };
  });

  const ammo = CRATES.map(point => {
    const group = new T.Group();
    const y = floorAt(point.x, point.z);
    group.position.set(point.x, y, point.z);
    const add = (mat, x, y2, z, w, h, d) => {
      const m = new T.Mesh(boxGeom, mat);
      m.position.set(x, y2, z);
      m.scale.set(w, h, d);
      m.castShadow = true;
      group.add(m);
      return m;
    };
    add(mats.dark, 0, 0.36, 0, 1.42, 0.72, 0.73);
    add(mats.olive, 0, 0.55, 0, 1.46, 0.47, 0.76);
    add(mats.worn, 0, 0.79, 0, 1.48, 0.13, 0.785);
    add(mats.ochre, -0.52, 0.52, 0, 0.11, 0.7, 0.8);
    add(mats.ochre, 0.52, 0.52, 0, 0.11, 0.7, 0.8);
    const led = add(mats.green, 0, 0.59, 0.397, 0.43, 0.075, 0.026);
    scene.add(group);
    return { led, group };
  });

  const dustPositions = new Float32Array(1200 * 3);
  for (let i = 0; i < dustPositions.length; i += 3) {
    dustPositions[i] = BOUNDS.left + random() * (BOUNDS.right - BOUNDS.left);
    dustPositions[i + 1] = random() * 9;
    dustPositions[i + 2] = BOUNDS.far + random() * (BOUNDS.near - BOUNDS.far);
  }
  const dustGeo = new T.BufferGeometry();
  dustGeo.setAttribute('position', new T.BufferAttribute(dustPositions, 3));
  const dust = new T.Points(dustGeo, new T.PointsMaterial({
    color: 0xcabdaa, size: 0.027, transparent: true, opacity: 0.36, depthWrite: false,
  }));
  scene.add(dust);
  const ordered = [...lightSources];
  let lightX = Infinity, lightZ = Infinity;

  return {
    sun,
    update(game, dt) {
      const p = game.player;
      if (Math.hypot(lightX - p.x, lightZ - p.z) > 2) {
        lightX = p.x; lightZ = p.z;
        const dist = q => (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
        ordered.sort((a, b) => dist(a) - dist(b));
        for (const [i, l] of lights.entries()) {
          const q = ordered[i];
          l.position.set(q.x, q.y, q.z);
          l.color.setHex(q.color);
          l.intensity = q.energy;
        }
        sun.target.position.set(Math.round(p.x), 0, Math.round(p.z));
        sun.position.copy(sun.target.position).add(new T.Vector3(-24, 45, 17));
      }
      for (const { group, gate } of gates) {
        const target = gate.y + (game.stage > gate.after ? 3.9 : 0);
        group.position.y = T.MathUtils.lerp(group.position.y, target, Math.min(1, dt * 6));
        group.visible = group.position.y < gate.y + 3.76;
      }
      for (const [i, a] of ammo.entries()) a.led.visible = !game.crates[i].taken;
      for (const [i, trap] of game.traps.entries()) {
        const { field, led } = traps[i];
        field.visible = trap.count > 0;
        field.material.opacity = trap.count >= trap.capacity ? 0.24 : 0.13 + 0.06 * Math.sin(game.time * 5);
        led.material.color.setHex(!trap.armed ? 0xedb45b : trap.count >= trap.capacity ? 0xe96d53 : 0x70e7c6);
      }
      dust.position.x = 0.6 * Math.sin(game.time * 0.4);
      dust.position.z = 0.6 * Math.cos(game.time * 0.36);
    },
  };
}
