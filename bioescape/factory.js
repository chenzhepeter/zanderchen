export const CHECKPOINT_SECONDS = 10;
export const PLAYER_RADIUS = 0.37;
export const DELAY_SECONDS = 9;
export const START = { x: -52, z: -5 };
export const BOUNDS = { left: -90, right: 90, near: 18, far: -174 };
export const NORTH_ENTRY = { x: -52, z: 11, left: -60, right: -44 };
export const CHECKPOINTS = [
  { name: '卸货车间', x: -52, z: -18, zone: 'RECEIVING' },
  { name: '机加工车间', x: 2, z: -20, zone: 'MACHINE SHOP' },
  { name: '锅炉房', x: 51, z: -28, zone: 'BOILER HOUSE' },
  { name: '罐区堆场', x: 55, z: -63, zone: 'TANK YARD' },
  { name: '涡轮机大厅', x: 0, z: -66, zone: 'TURBINE HALL' },
  { name: '备件仓库', x: -50, z: -68, zone: 'PARTS STORAGE' },
  { name: '废水处理站', x: -52, z: -105, zone: 'WATER TREATMENT' },
  { name: '总装车间', x: 0, z: -110, zone: 'ASSEMBLY' },
  { name: '高架检修台', x: 51, z: -125, zone: 'SERVICE GANTRY' },
  { name: '撤离码头', x: 52, z: -151, zone: 'EVACUATION' },
].map((point, index) => ({ ...point, index, radius: index === 8 ? 3.2 : 4.5 }));

export const ROOMS = [
  [-48, -22, 48, 44, 8.4], [0, -22, 48, 44, 10], [48, -22, 48, 44, 10],
  [48, -66, 48, 44, 0], [0, -66, 48, 44, 12], [-48, -66, 48, 44, 8],
  [-48, -110, 48, 44, 0], [0, -110, 48, 44, 11], [48, -110, 48, 44, 9],
  [49, -145, 46, 26, 0],
];
export const YARDS = [
  [0, 9, 180, 18], [-81, -66, 18, 132], [81, -79, 18, 158],
  [-32, -145, 116, 26], [0, -166, 180, 16],
];

const wall = (x, z, w, d, h = 7, y = 0) => ({ x, z, w, d, h, y });
export const WALLS = [
  wall(0, 18, 180, 1, 2.35), wall(0, -174, 180, 1, 2.35),
  wall(-90, -78, 1, 192, 2.35), wall(90, -78, 1, 192, 2.35),
  wall(65, -132, 14, 1), wall(26, -145, 1, 26),
  wall(-72, -66, 0.95, 132), wall(72, -79, 0.95, 158),
  wall(-13, -132, 118, 0.95), wall(49, -158, 46, 0.95),
];
export const GATES = [];

WALLS.push(
  wall((-72 + NORTH_ENTRY.left) / 2, 0, NORTH_ENTRY.left + 72, 0.95),
  wall((NORTH_ENTRY.right + 72) / 2, 0, 72 - NORTH_ENTRY.right, 0.95),
  wall(NORTH_ENTRY.x, 0, NORTH_ENTRY.right - NORTH_ENTRY.left, 0.95, 2.7, 4.3),
);

function divider(axis, fixed, min, max, opening, width, after, base = 0) {
  const low = opening - width / 2;
  const high = opening + width / 2;
  const strip = (a, b, height = 7, y = 0) => axis === 'x'
    ? wall(fixed, (a + b) / 2, 0.85, b - a, height, y)
    : wall((a + b) / 2, fixed, b - a, 0.85, height, y);
  WALLS.push(strip(min, low), strip(high, max));
  if (base) WALLS.push(strip(low, high, base));
  WALLS.push(strip(low, high, 1.3, base + 3.6));
  GATES.push({ ...strip(low, high, 3.6, base), axis, after });
}

divider('x', -24, -44, 0, -23, 7, 0);
divider('x', 24, -44, 0, -23, 7, 1);
divider('z', -44, -72, 72, 55, 8, 2);
divider('x', 24, -88, -44, -67, 7, 3);
divider('x', -24, -88, -44, -67, 7, 4);
divider('z', -88, -72, 72, -52, 8, 5);
divider('x', -24, -132, -88, -109, 7, 6);
divider('x', 24, -132, -88, -109, 7, 7);
GATES.push({ ...wall(52, -132, 12, 0.85, 3.6, 3.6), axis: 'z', after: 8 });

// Platforms and their ramps use the same surface for rendering and movement.
export const GANTRY = [
  { x1: 46, x2: 58, z1: -119, z2: -106, south: 3.6, north: 0 },
  { x1: 46, x2: 58, z1: -138, z2: -119, south: 3.6, north: 3.6 },
  { x1: 46, x2: 58, z1: -147, z2: -138, south: 0, north: 3.6 },
  { x1: 43, x2: 47, z1: -66, z2: -60, south: 2.05, north: 0 },
  { x1: 43, x2: 47, z1: -73, z2: -66, south: 2.05, north: 2.05 },
  { x1: 43, x2: 47, z1: -79, z2: -73, south: 0, north: 2.05 },
  { x1: -54, x2: -46, z1: -61, z2: -54, south: 2.18, north: 2.18 },
  { x1: -54, x2: -46, z1: -67, z2: -61, south: 0, north: 2.18 },
  { x1: -54, x2: -46, z1: -54, z2: -48, south: 2.18, north: 0 },
];

export function floorAt(x, z) {
  const span = GANTRY.find(p => x >= p.x1 && x <= p.x2 && z >= p.z1 && z <= p.z2);
  if (!span) return 0;
  return span.south + (span.north - span.south) * (z - span.z1) / (span.z2 - span.z1);
}

const prop = (kind, x, z, w, d, h) => ({ kind, ...wall(x, z, w, d, h) });
export const PROPS = [
  prop('truck', -64, -16, 4.2, 11, 4), prop('forklift', -40, -13, 2.8, 4.6, 2.2),
  prop('crates', -64, -28, 5, 4, 2.7), prop('container', -38, -34, 4, 10, 3),
  prop('crates', -46, -32, 5, 3, 1.35), prop('office', -32, -7.5, 10, 8, 3.5),
  prop('machine', -12, -11, 8, 4, 2.8), prop('machine', 9, -11, 8, 4, 2.8),
  prop('conveyor', -5, -32, 21, 3, 1.15), prop('crates', 17, -36, 5, 4, 1.2),
  prop('partition', 12, -29, 1, 9, 3), prop('rack', -18, -32, 3, 10, 4.8),
  prop('boiler', 37, -11, 7, 7, 6.5), prop('boiler', 49, -11, 7, 7, 6.5),
  prop('boiler', 62, -11, 7, 7, 6.5), prop('conveyor', 38, -34, 9, 3, 1.3),
  prop('partition', 62, -26, 1, 10, 3.3),
  prop('tank', 35, -53, 9, 9, 10), prop('tank', 38, -77, 9, 9, 10),
  prop('container', 65, -57, 4, 12, 3), prop('crates', 56, -80, 8, 3, 1.4),
  prop('barrels', 45, -58, 4, 3, 1.1), prop('barrels', 66, -69, 5, 3, 1.1),
  prop('turbine', -3, -54, 18, 6, 4.3), prop('turbine', 3, -77, 18, 6, 4.3),
  prop('machine', 17, -55, 5, 5, 2.5), prop('machine', -18, -78, 5, 5, 2.5),
  prop('rack', -61, -56, 4, 15, 5), prop('rack', -41, -55, 4, 14, 5),
  prop('rack', -61, -76, 4, 12, 5), prop('rack', -34, -77, 4, 12, 5),
  prop('crates', -37, -64, 5, 3, 1.5), prop('office', -29, -51, 6, 8, 3.6),
  prop('basin', -62, -108, 8, 11, 1.1), prop('basin', -41, -102, 8, 12, 1.1),
  prop('basin', -47, -121, 11, 8, 1.1), prop('pump', -31, -120, 5, 5, 2.8),
  prop('container', -33, -96, 4, 9, 3),
  prop('machine', -11, -98, 9, 5, 2.8), prop('machine', 11, -98, 9, 5, 2.8),
  prop('conveyor', -2, -121, 25, 3, 1.4), prop('partition', 15, -118, 1, 10, 3.3),
  prop('crates', -15, -112, 5, 3, 1.1), prop('barrels', 17, -104, 5, 2, 1.1),
  prop('turbine', 35, -118, 12, 6, 3.6), prop('crates', 35, -100, 7, 5, 1.8),
  prop('pump', 65, -114, 5, 6, 3), prop('pipe', 65, -125, 5, 8, 1.8),
  prop('container', 32, -148, 4, 11, 3), prop('truck', 64, -143, 4.2, 10, 4),
  prop('crates', 40, -152, 5, 3, 1.5),
  // Concrete chicanes and exposed equipment make the exterior service roads defensible.
  prop('barrier', -56, 3.8, 8, 1.2, 1.12), prop('barrier', -45, 7.4, 6.2, 1.2, 1.12),
  prop('container', -27, 10, 5, 11, 3.05), prop('truck', 20, 9, 4.3, 11, 4),
  prop('barrier', 0, 4, 5.8, 1.2, 1.12), prop('barrier', 59, 7, 5.8, 1.2, 1.12),
  prop('container', -81, -37, 4.5, 12, 3.1), prop('barrier', -77.5, -22, 1.2, 4.6, 1.12),
  prop('barrier', -77.5, -65, 1.2, 5.4, 1.12), prop('tank', -83, -82, 6, 6, 8),
  prop('barrier', -77, -108, 1.2, 4.9, 1.12), prop('container', -77, -127, 4.5, 10, 3.1),
  prop('barrier', 77, -28, 1.2, 5.3, 1.12), prop('rack', 81, -42, 4.2, 9, 3.9),
  prop('barrier', 77, -56, 1.2, 4.4, 1.12), prop('container', 83, -72, 4.4, 12, 3.1),
  prop('truck', 82, -92, 4.1, 11, 4), prop('barrier', 77, -111, 1.2, 5.2, 1.12),
  prop('tank', 83, -133, 6, 6, 8), prop('barrier', 76, -148, 1.2, 4.5, 1.12),
  prop('container', -34, -147, 4.2, 12, 3.2), prop('barrier', -53, -138, 6.4, 1.2, 1.12),
  prop('barrier', 0, -139, 6.4, 1.2, 1.12), prop('tank', 15, -153, 6, 6, 7),
  prop('barrier', 58, -163, 6.0, 1.2, 1.12), prop('truck', 41, -166, 4.1, 10, 4),
  prop('barrier', -46, -22, 1.05, 4.2, 1.0), prop('barrier', -58, -25, 5.2, 1.05, 1.0),
  prop('barrier', 60.8, -64, 1.05, 5.2, 1.05), prop('barrier', 50, -69, 5.2, 1.05, 1.0),
  prop('barrier', -4, -104, 5.8, 1.07, 1.1), prop('barrier', 5, -115, 1.07, 4.0, 1.1),
  prop('barrier', 57.5, -151, 1.08, 5.4, 1.14), prop('barrier', 48, -155.4, 5.8, 1.08, 1.12),
];

export const PICKUP_KINDS = {
  grenade: { name: '手榴弹', color: '#ffbb6e' },
  tnt: { name: 'TNT', color: '#f07970' },
  delay: { name: '延迟方块', color: '#7cdbf6' },
  medkit: { name: '医疗包', color: '#8debb8' },
};

export const PICKUPS = CHECKPOINTS.flatMap((cp, index) => {
  const direction = index === 8 ? -1 : 1;
  const type = ['grenade', 'delay', 'tnt'][index % 3];
  return [
    { x: cp.x + 1.3 * direction, z: cp.z + 2.4, type },
    { x: cp.x - 1.3 * direction, z: cp.z + 2.4, type: index % 2 ? 'medkit' : 'grenade' },
  ];
});

export const CRATES = CHECKPOINTS.map(cp => ({ x: cp.x, z: cp.z - 2.4 }));
export const INITIAL_ZOMBIES = [
  [-58, 8], [-55, 10], [-51, 11], [-49, 5],
  [-59, 12], [-54, 14], [-48, 12], [-52, 7.9],
];
export const inNorthApproach = (x, z) => x >= NORTH_ENTRY.left - 2 && x <= NORTH_ENTRY.right + 2 && z > 3 && z < 17;

export const TRAPS = [
  { x: -63, z: -5.5, w: 9, d: 7.2, mouth: 1, control: { x: -57, z: -9.1 }, capacity: 6 },
  { x: 65.5, z: -76.5, w: 7, d: 7.2, mouth: -1, control: { x: 60.8, z: -73.4 }, capacity: 7 },
  { x: 18.5, z: -110, w: 7, d: 7.2, mouth: -1, control: { x: 13.7, z: -112.7 }, capacity: 7 },
  { x: 64.2, z: -153, w: 7, d: 7.1, mouth: -1, control: { x: 59.7, z: -150.4 }, capacity: 8 },
].map((trap, index) => ({ ...trap, index }));

export const TRAP_WALLS = TRAPS.flatMap(t => [
  wall(t.x - t.mouth * t.w / 2, t.z, 0.3, t.d, 2.7),
  wall(t.x, t.z - t.d / 2, t.w, 0.3, 2.7),
  wall(t.x, t.z + t.d / 2, t.w, 0.3, 2.7),
]);
export const BLOCKERS = [...WALLS, ...PROPS, ...TRAP_WALLS, wall(52, -132, 12, 0.85, 3.59)];
