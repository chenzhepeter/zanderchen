/* Fictional level coordinates. s is forward distance, rendered as negative z. */
globalThis.Songgufeng = (() => {
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, n) => {
    const t = clamp((n - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };

  function random(seed) {
    return () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  const entry = [[7, 0], [1, 14], [-6, 27], [-12, 42], [-13, 59], [-20, 78]];
  const crest = [[-20, 78], [-4, 99], [12, 117], [7, 142], [-4, 155]];
  const gully = [[-20, 78], [-40, 98], [-48, 116], [-38, 138], [-20, 149], [-4, 155]];
  const returnPath = [[-4, 155], [-16, 176], [-25, 194], [-15, 219], [-4, 230], [2, 243]];
  const routes = [entry, crest, gully, returnPath];

  const points = {
    firstHold: { x: -12, s: 42, radius: 24, duration: 77 },
    fork: { x: -20, s: 78 },
    ally: { x: -7.25, s: 157.2 },
    aid: { x: -25, s: 194 },
    lastHold: { x: -15, s: 219, radius: 30, duration: 150 },
    lastShelter: { x: -23.2, s: 215.7, radius: 4.8 },
    report: { x: -4, s: 230 },
  };
  const shelterChangeAt = 66;
  const vitalRules = { maximum: 100, recoveryCap: 65, quietDelay: 4.5, recoveryPerSecond: 3, lowHealth: 36, medkitHeal: 42 };
  const medkits = [
    { id:'ridge', x:-11.1, s:43.1 },
    { id:'fork', x:-20.9, s:77.6 },
    { id:'gully', x:-44.6, s:123.1 },
    { id:'crest', x:10.1, s:125.7 },
    { id:'aid', x:-24.2, s:196.0 },
    { id:'shelter', x:-24.25, s:214.9 },
  ];
  const medkitIds = new Set(medkits.map(kit=>kit.id));
  const oldCraters = [[-7,35,4.5,.85],[1,49,5.7,1.18],[16,46,5.2,1.12],[-29,57,4.6,.89],
    [-28,86,4.5,1.15],[-43,111,5.2,1.12],[3,114,5.1,.88],[11,135,4.8,1.08],
    [-17,167,4.2,.90],[-29,184,4.9,1.16],[-19,209,5.2,1.22],[0,217,6.1,1.3],[-34,222,5.4,1.18],[-8,236,4.3,.83]];
  const craters = oldCraters.slice();

  const stages = [
    { title: '赶到石脊', detail: '沿石坡到前面的班长身边。', target: 'firstHold' },
    { title: '守住石脊', detail: '在阵地范围内守住前沿，留意两侧的枪火。', target: 'firstHold' },
    { title: '在烟带中找到小周', detail: '可沿右侧焦木岭，或从左侧石沟绕行。', target: 'ally' },
    { title: '带小周到背坡', detail: '沿山脊背面走，避开落石和烟尘。', target: 'aid' },
    { title: '坚守背坡', detail: '留在阵地范围内，给救护员争取时间。', target: 'lastHold' },
    { title: '确认交接', detail: '到坡顶向班长报告。', target: 'report' },
  ];

  const checkpoints = {
    start: { x: 7, s: 0, yaw: .41, stage: 0 },
    first: { x: -10.5, s: 38.5, yaw: -.92, stage: 1 },
    search: { x: -13.2, s: 60.5, yaw: .33, stage: 2 },
    last: { x: -23.8, s: 197, yaw: -.48, stage: 4 },
  };

  const storageKey = 'songgufeng-ep01-save-v1';

  function decodeSave(value) {
    let save;
    try { save = JSON.parse(value); } catch { return null; }
    if (!save || typeof save !== 'object' || !Object.hasOwn(checkpoints, save.checkpoint) ||
      !Number.isFinite(save.time) || save.time < 0) return null;
    return {
      checkpoint: save.checkpoint, time: save.time, complete: save.complete === true,
      shots: Number.isInteger(save.shots) && save.shots > 0 ? save.shots : 0,
      route: save.route === 'crest' || save.route === 'gully' ? save.route : '',
      ...(Number.isInteger(save.grenades) ? { grenades: clamp(save.grenades,0,6) } : {}),
      ...(Number.isFinite(save.health) ? { health: clamp(save.health,1,vitalRules.maximum) } : {}),
      ...(Array.isArray(save.spentMedkits) ? {
        spentMedkits:[...new Set(save.spentMedkits.filter(id=>medkitIds.has(id)))],
      } : {}),
    };
  }

  function recoverHealth(health, sinceHit, dt) {
    const { recoveryCap, quietDelay, recoveryPerSecond }=vitalRules;
    if(health<=0 || health>=recoveryCap || sinceHit<=quietDelay) return health;
    const quietTime=Math.min(dt,sinceHit-quietDelay);
    return Math.min(recoveryCap,health+quietTime*recoveryPerSecond);
  }

  function applyMedkit(health) {
    return Math.min(vitalRules.maximum,health+vitalRules.medkitHeal);
  }

  function routeX(path, s) {
    for (let i = 1; i < path.length; i++) {
      const [x0, s0] = path[i - 1], [x1, s1] = path[i];
      if (s <= s1) return mix(x0, x1, clamp((s - s0) / (s1 - s0), 0, 1));
    }
    return path.at(-1)[0];
  }

  function routeDistance(x, s, path) {
    let squared = Infinity;
    for (let i = 1; i < path.length; i++) {
      const [x0, s0] = path[i - 1];
      const dx = path[i][0] - x0, ds = path[i][1] - s0;
      const t = clamp(((x - x0) * dx + (s - s0) * ds) / (dx * dx + ds * ds), 0, 1);
      squared = Math.min(squared, (x - x0 - dx * t) ** 2 + (s - s0 - ds * t) ** 2);
    }
    return Math.sqrt(squared);
  }

  function pathDistance(x, s) {
    return Math.min(...routes.map(route => routeDistance(x, s, route)));
  }

  function roadX(s) {
    return 65 + Math.sin(s * .013) * 11 + Math.sin(s * .037) * 3;
  }

  function craterOffset(x, s) {
    let basin = 0, rim = 0;
    for (const [cx, cs, radius, depth] of craters) {
      const dx = x - cx, ds = s - cs;
      if (Math.abs(dx) >= radius || Math.abs(ds) >= radius) continue;
      const d = Math.hypot(dx, ds) / radius;
      basin = Math.max(basin, depth * (1 - smooth(.12, .75, d)));
      rim = Math.max(rim, depth * .19 * smooth(.62,.80,d) * (1 - smooth(.82,1,d)));
    }
    return rim - basin;
  }

  function addCrater(x, s, radius, depth) {
    const existing = craters.findLastIndex(([cx, cs]) => Math.hypot(x - cx, s - cs) < 1.8);
    if (existing !== -1 && craters[existing][3] >= depth) return false;
    if (existing >= oldCraters.length) craters.splice(existing, 1, [x,s,radius,depth]);
    else craters.push([x,s,radius,depth]);
    return true;
  }

  function resetCraters() { craters.splice(0, craters.length, ...oldCraters); }

  function ground(x, s) {
    const ridge = 11.8 * Math.exp(-(((x + 17 + 11 * Math.sin(s * .023)) / 38) ** 2));
    const shoulder = 8.5 * Math.exp(-(((s - 215) / 64) ** 2));
    const cut = (3.9 + 1.8 * Math.sin(s * .053)) * Math.exp(-(((x + 43) / 12) ** 2)) *
      smooth(72, 100, s) * (1 - smooth(132, 161, s));
    const wobble = 1.15 * Math.sin(x * .091 + s * .067) + .46 * Math.cos(x * .17 - s * .128) +
      .19 * Math.sin(x * .61 + s * .55);
    const hills = smooth(72, 244, Math.abs(x + 20)) *
      (45 + 21 * Math.sin(x * .014 + s * .012) + 17 * Math.cos(x * .009 - s * .021));
    const north = smooth(249, 470, s) * (23 + 9 * Math.cos(x * .023 + s * .018));
    const road = 1 - smooth(3, 7.5, Math.abs(x - roadX(s)));
    return mix(2 + ridge + shoulder + wobble + hills + north - cut, 1.9 + s * .009 + Math.sin(s * .039) * .28, road) +
      craterOffset(x,s);
  }

  function walkable(x, s) {
    return s > -12 && s < 249 && x < 54 && pathDistance(x, s) < 30;
  }

  function holdFraction(point, seconds) {
    return clamp(seconds / point.duration, 0, 1);
  }

  function withinHold(point, x, s) { return Math.hypot(x - point.x, s - point.s) < point.radius; }

  return { clamp, mix, smooth, random, entry, crest, gully, returnPath, routes, points, shelterChangeAt, stages, checkpoints, storageKey,
    decodeSave, routeX, routeDistance, pathDistance, roadX, ground, walkHeight: ground, walkable, holdFraction, withinHold,
    craterOffset, addCrater, resetCraters, craters, medkits, vitalRules, recoverHealth, applyMedkit };
})();
