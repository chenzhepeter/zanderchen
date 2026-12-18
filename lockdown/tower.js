export const ROUND_TIME = 180;
export const DEFUSE_TIME = 5;
export const UPPER = 4.2;
export const BOUNDS = { x1: -34, x2: 34, z1: -34, z2: 30 };
const spawn=(name,x,z,y=0)=>({name,x,y,z});
export const ATTACK_SPAWNS = [
  spawn('西南入口',-29,28.5),spawn('货梯西侧',-32.5,-18),
  spawn('西北连廊',-32.5,-11.5,UPPER),spawn('西南窗边',-32.5,27.5,UPPER),
];
export const GUARD_SPAWNS = [
  spawn('北侧后勤区',1,-32.5),spawn('东翼北廊',32,-9),
  spawn('中庭南窗',4.5,28.5,UPPER),spawn('东翼外廊',32,-5.5,UPPER),
];
export const ROUTES = [
  { id: 'atrium', name: '中庭主梯', x1: -3.4, x2: 3.4, z1: 6, z2: 18, tag: '01' },
  { id: 'west', name: '西办公梯', x1: -31, x2: -26, z1: 4, z2: 16, tag: '02' },
  { id: 'east', name: '东展厅梯', x1: 26, x2: 31, z1: 4, z2: 16, tag: '03' },
  { id: 'freight', name: '后勤货梯通道', x1: -31, x2: -26, z1: -24, z2: -12, tag: '04' },
  { id: 'archive', name: '档案防火梯', x1: 26, x2: 31, z1: -24, z2: -12, tag: '05' },
  { id: 'plant', name: '设备检修坡道', x1: 6.2, x2: 10, z1: -26, z2: -14, tag: '06' },
];

export const VARIANTS = [
  {id:'server',name:'货运库与会议厅',sites:[
    {call:'A',name:'东北货运库',x:21,y:0,z:-25.5},
    {call:'B',name:'玻璃会议厅',x:18,y:UPPER,z:12},
  ],posts:[[20,-29],[19,10],[25,-25],[22.6,14.8],[17,-20]]},
  {id:'archive',name:'展厅与档案室',sites:[
    {call:'A',name:'东翼展厅',x:21,y:0,z:9},
    {call:'B',name:'东北档案室',x:21.8,y:UPPER,z:-23.2},
  ],posts:[[19,12],[23,-25],[23,5],[17.5,-21],[24,14]],
    attackSpawns:[ATTACK_SPAWNS[0],spawn('西北货区',-27.5,-32.5),ATTACK_SPAWNS[2],spawn('西南办公',-15,26,UPPER)],
    guardSpawns:[spawn('东南大厅',11,27.5),GUARD_SPAWNS[1],spawn('中庭北窗',1,-32.5,UPPER),GUARD_SPAWNS[3]],
    // The exhibition and archive entrances share a direct line down each
    // wing. Split the pairs at the stairs and the north bridge for a flank.
    approaches:[{x:5,z:13,y:0},{x:1,z:-26,y:UPPER},{x:-3,z:.2,y:0},
      {x:-4,z:-10,y:UPPER},{x:6,z:23.5,y:0}]},
];

export const MEDKIT_POINTS = [
  [-21,0,8], [23,0,4.8], [-24.8,0,-10.1], [3.7,0,-14.6], [22,0,-30.8],
  [-23,UPPER,-24], [20,UPPER,-28], [16.2,UPPER,16], [-21,UPPER,22], [-4,UPPER,-10.25], [31.5,UPPER,20.5],
].map(([x,y,z])=>({x,y,z}));

// One supply case per wing and one in the centre on each floor.
export const AMMO_POINTS = [
  [-23.5,0,15.6], [-3.8,0,.5], [17.5,0,-19.5],
  [-22.4,UPPER,-1.75], [4.8,UPPER,-10], [21.6,UPPER,3.5],
].map(([x,y,z])=>({x,y,z}));

export const block = (x, z, w, d, h, y = 0, kind = 'wall') => ({ x, z, w, d, h, y, kind });
export const DOORWAYS = [];
const walls = [
  block(-34, -2, 0.7, 64, 9.7), block(34, -2, 0.7, 64, 9.7),
  block(0, -34, 68, 0.7, 9.7), block(0, 30, 68, 0.7, 9.7),
];

function partition(axis, fixed, min, max, openings, y, kind = 'wall') {
  let last = min;
  const add = (start, end, low, h) => {
    if (end - start < 0.05) return;
    const length = end - start, mid = (start + end) / 2;
    const section = (pos,len,thickness,height,bottom,material) => {
      const dims=axis==='x'?[fixed,pos,thickness,len]:[pos,fixed,len,thickness];
      walls.push(block(...dims,height,bottom,material));
    };
    if(kind!=='glass'){
      section(mid,length,.28,h,low,kind);
      return;
    }
    const cells=Math.ceil(length/2.2), span=length/cells, frame=.08;
    section(mid,length,.14,frame,low,'frame');
    section(mid,length,.14,frame,low+h-frame,'frame');
    for(let i=0;i<cells;i++){
      const offset=start+i*span;
      section(offset+span*.5,span-frame,.055,h-frame*2,low+frame,'glass');
      section(offset,frame,.14,h,low,'frame');
    }
    section(end,frame,.14,h,low,'frame');
  };
  for (const [start, end] of openings) {
    add(last, start, y, 3.85);
    add(start, end, y + 2.55, 1.3);
    const length = end-start, mid = (start+end)/2;
    if(length<=5.5) {
      const dims = axis==='x'?[fixed,mid,.32,length]:[mid,fixed,length,.32];
      DOORWAYS.push({...block(...dims,2.53,y,'brace'),id:DOORWAYS.length});
    }
    last = end;
  }
  add(last, max, y, 3.85);
}

partition('x', -13, -33.6, 29.7, [[-29,-24],[-16,-11],[-4,1],[11,16],[22,27]], 0);
partition('x', 13, -33.6, 29.7, [[-29,-24],[-16,-11],[-4,1],[11,16],[22,27]], 0);
partition('z', -8, -33.65, -13, [[-29,-24],[-19,-15]], 0);
partition('z', -8, 13, 33.65, [[15,19],[24,29]], 0);
partition('z', -20, -13, 5.65, [[-9,-4],[0,5]], 0);
partition('z', -20, 10.6, 13, [], 0);
partition('z', 19, -33.65, -13, [[-31,-26],[-22,-17]], 0);
partition('z', 19, 13, 33.65, [[17,22],[26,31]], 0);

partition('x', -13, -33.6, 29.7, [[-30,-24],[-20,-16],[-11,-8.3],[2.2,5.9],[21,26]], UPPER);
partition('x', 13, -33.6, 29.7, [[-29,-24],[-19,-15],[-11,-8.3],[2.2,5.9],[10,14],[21,26]], UPPER, 'glass');
partition('z', -19, -33.65, -13, [[-31.8,-25.3],[-25,-20],[-17.7,-14]], UPPER);
partition('z', -19, 13, 33.65, [[15,19],[21,25],[25.3,31.8]], UPPER);
partition('z', -7, -33.65, -13, [[-32,-26],[-22,-17]], UPPER);
partition('z', -7, 13, 33.65, [[16,21],[26,31]], UPPER);
partition('z', 7.5, 13, 33.65, [[15,21],[26,31]], UPPER, 'glass');
partition('z', 18, 13, 33.65, [[15,21],[26,31]], UPPER, 'glass');

export const PROPS = [
  block(-8,20,5.4,1.45,1.26,0,'desk'), block(8,20,5.4,1.45,1.26,0,'desk'),
  block(-8,9,2.0,4.8,0.73,0,'sofa'), block(8,8,2,5.2,0.73,0,'sofa'),
  block(-8.2,-5,3.2,2.6,0.73,0,'planter'), block(2,-8,3.5,2.8,0.74,0,'planter'),
  block(9,-5,1.9,3.0,0.75,0,'planter'), block(-6,-16,3.1,1.6,1.2,0,'kiosk'),
  block(-24.5,9,2.7,1.35,1.25,0,'desk'), block(-20,2,4.2,2,1.22,0,'desk'),
  block(-20,11,3.8,1.8,1.22,0,'desk'), block(-17.5,6,1.2,4,1.22,0,'desk'),
  block(17,7,2,6.2,1.1,0,'exhibit'), block(22,0,2.5,2.0,1.2,0,'exhibit'), block(21,14,2.5,1.9,1.0,0,'exhibit'),
  block(-23,-20,3,3,2.15,0,'crate'), block(-18,-25,3.4,2.5,1.9,0,'crate'),
  block(21,-22,3,3.5,1.55,0,'shelf'), block(17,-14,1.2,3.1,1.7,0,'shelf'),
  block(2,-28,3.8,1.3,1.7,0,'crate'), block(7,-30,3.1,2,1.45,0,'crate'),
  block(-30,-29,1.4,5.7,2.55,UPPER,'server'), block(-26.5,-29,1.35,5.6,2.55,UPPER,'server'),
  block(-19.7,-29,1.4,5.7,2.55,UPPER,'server'), block(-24.5,-22,2.6,1.5,0.85,UPPER,'case'),
  block(-21,-13,4.2,2.0,1.25,UPPER,'desk'), block(-18,4,4,2.4,1.28,UPPER,'desk'),
  block(-23.5,9,2.15,4.2,1.28,UPPER,'desk'), block(-17.5,13,2.1,3.4,1.22,UPPER,'desk'),
  block(16.7,-28,1.2,5.6,2.05,UPPER,'shelf'), block(23.6,-29,1.2,4.8,2.05,UPPER,'shelf'),
  block(29.8,-29,1.25,5,2.05,UPPER,'shelf'), block(19.5,-13,3,2,1.26,UPPER,'desk'),
  block(22,12,3.6,4.1,0.94,UPPER,'table'), block(24.2,15.6,2.0,0.95,0.9,UPPER,'sofa'),
  block(18,24,4.6,1.35,0.81,UPPER,'sofa'), block(-19,24,3.5,1.35,0.87,UPPER,'sofa'),
  block(0,24,4.0,2.1,0.74,UPPER,'planter'), block(-6.7,-27,2.6,1.7,0.8,UPPER,'planter'),
];

const atriumHoles = [
  { x1:-10.5,x2:10.5,z1:-20,z2:-12 }, { x1:-10.5,x2:10.5,z1:-8,z2:2 },
  { x1:-10.5,x2:10.5,z1:6,z2:17 },
];
export const holes = [...atriumHoles, ...ROUTES];
function subtract(r, h) {
  const a = Math.max(r.x1,h.x1), b = Math.min(r.x2,h.x2), c = Math.max(r.z1,h.z1), d = Math.min(r.z2,h.z2);
  if (a >= b || c >= d) return [r];
  return [
    { x1:r.x1,x2:a,z1:r.z1,z2:r.z2 }, { x1:b,x2:r.x2,z1:r.z1,z2:r.z2 },
    { x1:a,x2:b,z1:r.z1,z2:c }, { x1:a,x2:b,z1:d,z2:r.z2 },
  ].filter(p => p.x2 - p.x1 > .01 && p.z2 - p.z1 > .01);
}
export const SLABS = holes.reduce((all,h) => all.flatMap(r=>subtract(r,h)), [BOUNDS]);

export const RAILS = [];
for (const h of atriumHoles) {
  for (const x of [h.x1,h.x2]) RAILS.push(block(x,(h.z1+h.z2)/2,.1,h.z2-h.z1,1.12,UPPER,'rail'));
  for (const z of [h.z1,h.z2]) {
    if (z===6 || z===17 || z===-20) {
      RAILS.push(block(-6.98,z,7,.10,1.12,UPPER,'rail'),block(4.8,z,z===-20?2.9:2.8,.1,1.12,UPPER,'rail'));
      if(z!==-20) RAILS.push(block(8.3,z,4.25,.1,1.12,UPPER,'rail'));
    } else RAILS.push(block(0,z,21,.1,1.12,UPPER,'rail'));
  }
}
for (const r of ROUTES.filter(r=>r.id!=='atrium')) {
  for (const x of [r.x1,r.x2]) RAILS.push(block(x,(r.z1+r.z2)/2,.1,r.z2-r.z1,1.12,UPPER,'rail'));
  RAILS.push(block((r.x1+r.x2)/2,r.z2,r.x2-r.x1,.1,1.12,UPPER,'rail'));
}

export const SOLIDS = [...walls,...PROPS,...RAILS];
export const SLAB_SOLIDS = SLABS.map(r=>block((r.x1+r.x2)/2,(r.z1+r.z2)/2,r.x2-r.x1,r.z2-r.z1,.28,UPPER-.28,'slab'));

const inRect = (x,z,r)=>x>=r.x1 && x<=r.x2 && z>=r.z1 && z<=r.z2;
export function stairsAt(x,z) { return ROUTES.find(r=>inRect(x,z,r)); }
export function surfaces(x,z) {
  if (!inRect(x,z,BOUNDS)) return [];
  const stair = stairsAt(x,z);
  if(stair) {
    const y = UPPER*(stair.z2-z)/(stair.z2-stair.z1);
    return [y];
  }
  return holes.some(r=>inRect(x,z,r)) ? [0] : [0,UPPER];
}

export const routePoint = (r, top) => ({x:(r.x1+r.x2)/2,y:top?UPPER:0,z:top?r.z1-.65:r.z2+1.35});
export const upperAt = (x,z) => surfaces(x,z).some(y=>Math.abs(y-UPPER)<.02);
