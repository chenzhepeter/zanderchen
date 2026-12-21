// Moon Bay. The parade road wraps around the carousel, with a seaside
// promenade on the south edge and a connected second circuit on the roofs.
import { district } from './district.js';
import { UPPER as H } from './tower.js';
import { oriented, segment } from './castle-shell.js';

const decks=[
  // Hotel terrace, west pier, cinema roof and the east end of the screen.
  [1,7,26,19],[4,16,13,44],[9,33,19,41],[8,38,28,45],
  [23,9,34,17],[30,5,50,19],[45,4,64,16],
  // Coaster boarding and the viewing gallery over the whale stage.
  [60,4,86,15],[54,12,81,21],[78,14,85,38],[73,30,92,45],
  [71,39,83,48],[50,39,75,45],[26,40,52,50],
  // A lighting gantry links the two circuits. Leave the parade road open.
  [52,19,58.5,40],[45,15,58,20],
];
const stairs=[
  ['旅馆外梯',19.6,22.3,'-z'],['海堤坡道',33.9,41.9,'+z'],
  ['放映屋梯',47.2,12.4,'-z'],['彩车斜梯',55.9,32,'-z'],
  ['飞车棚梯',76,21.8,'-z'],['剧场看台阶',74.3,46.7,'-z'],
];
const blocks=[],doors=[];
function prop(kind,x,z,w,d,h,y=0,angle=0){
  blocks.push({...oriented(x,z,w,d,h,y,kind,angle*Math.PI/180),custom:true});
}

// The ride has a low skirt that stops movement, a full-height mirrored
// centre drum, and a broad canopy. Keep the gaps between horses shootable.
for(const [r,y,h] of [[5.85,0,.82],[3.5,.82,3.7],[6.1,4.52,.43]]){
  for(let i=0;i<6;i++){
    const a=i*Math.PI/6;
    prop('carousel',37,28,2*r,2*r*Math.tan(Math.PI/12),h,y,a*180/Math.PI);
  }
}
prop('float',55.8,23.8,10.4,3.05,3.5,0,7);
prop('whale',70,39.6,5.6,3.8,3.45,0,14);
for(const [x,z,w,d,angle] of [
  [14,23.7,4.3,2.4,12],[14,34.7,4.3,2.4,-12],[24,25.5,3.5,2.1,29],
  [26,38.6,5.4,2.5,-13],[44,39.7,4.5,2.3,22],[49,31.5,2.9,2.1,-16],
  [67.8,29.8,4.2,2.3,15],[81,41.3,3,5.5,14],[65,13,3.3,5.2,-17],
  [27.8,5.9,5.5,2.9,0],[38,12,5,2,9],[88,15,4,2.2,-8],
])prop('stall',x,z,w,d,3.05,0,angle);
for(const [x,z,y,angle] of [
  [39.5,42,0,-12],[82,28,0,80],[79,32.2,0,104],[58,43,0,-24],
  [30,15.1,H,74],[40,10.2,H,98],[36,45,H,75],[51,8.6,H,82],
  [71.3,9.9,H,80],[68,14.9,H,104],[64,12.6,H,0],[78.9,26,H,74],
  [84.5,37,H,15],[24,39.2,H,0],[12.3,38.2,H,83],[26,32,0,-17],
])prop('board',x,z,3.4,.45,2.65,y,angle);
for(const [x,z,y,angle] of [
  [9,18,0,75],[22,14,0,20],[32,18,0,0],[46,20,0,35],
  [46,51,0,-15],[15,48,0,10],[61,33,0,32],[64,48,0,29],[71,19,0,75],
  [90,35,0,-32],[36,5,0,-7],[53,8,0,-35],[59,14,0,56],[75,6,0,5],
  [10,11,H,0],[14,17,H,0],[34,16,H,0],[20,42,H,0],[9,28,H,68],
  [46,46,H,-20],[52,44,H,-5],[67,42,H,0],[77,35,H,35],[82,18,H,0],
  [57,13,H,-20],[66,5.9,H,0],[72,19,H,0],
])prop('planter',x,z,3.5,1.12,1.08,y,angle);

// Short wings and open arches divide the room fronts without closing off
// the whole promenade when a team braces a doorway.
function arch(x,z,w,side,y=0){
  const span=3.6;
  doors.push([x,z,side?.42:span,side?span:.42,y]);
  for(const s of [-1,1]){
    const shift=s*(span+w)/2;
    prop('arch',x+(side?0:shift),z+(side?shift:0),w,.42,y?3.6:3.92,y,side?90:0);
  }
}
arch(24,9,2.5,false);
arch(54,16,2.1,false);
arch(63.2,31.4,1.4,true);
arch(71,34.5,2,false);
arch(86,24,1.6,false);
arch(37,13,1.6,true,H);
arch(66,17.5,1.37,true,H);
arch(82,34,2.4,false,H);

// Backstage walls, midway service buildings and the cinema projection booth.
for(const [x,z,w,d,h,y=0] of [
  [9,8,11,4,3.95],[34,5,8,4,3.95],[60,5.5,8,3.3,3.95],
  [90,25,6,2,3.95],[85,39,2.6,7,3.95],[6,40.5,5.5,2.8,3.95],
  [25,42.4,5.5,2.4,3.95],[51,44,6,2.3,3.95],[73,11.5,3.1,4,3.95],
  [16,9,6,3,3.7,H],[33.8,7.4,6.2,3.4,3.7,H],[87.6,36.5,3,7,3.7,H],
])prop('booth',x,z,w,d,h,y);
for(const [a,b] of [
  [[2,36.5],[6,34.3]],[[23,19.1],[28,16]],[[53,37.8],[48,41.6]],
  [[61,41],[63,44.6]],[[69.8,44.2],[66,45.6]],[[82,48.8],[87,51.5]],
  [[78,7.8],[86,5.4]],[[66,19.6],[68.5,23.8]],[[43,23],[44.8,26]],
])blocks.push(segment(a,b,.48,1.28,0,'stone'));

export default district({
  id:'park',name:'月湾乐园',size:[96,58],
  attack:[['检票街',6.5,29],['海滨',5.9,45.5],['西露台',6.9,14],['西栈桥',6.3,41.1]],
  guard:[['花车库',88.8,28.7],['剧场后门',88.8,45],['剧场楼座',82.1,28.9],['飞车棚',80.5,9.8]],
  decks,stairs,blocks,doors,colors:{wall:0x125265,stone:0xcaa474},
  kits:[
    [14,29],[10,43],[23,5],[31,35],[42,18],[60,31],[50,49],[79,35],[88,19],
    [14,14,H],[35,11,H],[56,18,H],[72,7,H],[42,43,H],[80,41,H],
  ],
  ammo:[[19,37],[30,9],[52,28],[72,31],[81,49],[24,13,H],[52,12,H],[62,42,H]],
  layouts:[
    {name:'花车巡游',sites:[['彩车东尾',61.3,26.6,2.35],['飞车月台',60.8,17.3,2.35]],
      posts:[[58,26.8],[63.6,17.4],[65.8,25.9],[60,15.2],[61,30]],
      approaches:[[34,20],[34,14,H],[28,35],[42,8,H],[49,27]]},
    {name:'散场以后',sites:[['鲸口剧场侧台',63.5,37.3,2.70],['放映露台东端',58,8.7,2.65]],
      posts:[[67,36.4],[61.9,10.5],[61,39.8],[54.5,9],[60.2,35.6]],
      approaches:[[30,35],[40,14,H],[36,49],[46,6,H],[48,27]]},
  ],
  areaAt({x,z},level){
    if(level){
      if(z>28)return x>70?'剧场楼座':x>28?'海岸长廊':'西栈桥';
      if(x<28)return '西露台';
      if(x>70)return '飞车棚';
      return z<12?'放映露台':x>50?'飞车月台':'放映屋';
    }
    if(z>46)return '海滨';
    if(x<26)return '检票街';
    if(x<47)return '旋转木马';
    if(z>34)return '鲸口剧场';
    return x<72?'彩车':'花车库';
  },
});
