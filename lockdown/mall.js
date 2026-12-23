// Meridian Galleria. One plan supplies collision, navigation, shop fronts
// and the tactical maps. Metres from the north-west corner, +Z south.
import { UPPER } from './tower.js';
import { district } from './district.js';
import { oriented, segment } from './castle-shell.js';
import { CONTROL_TIME } from './control.js';

const blocks=[],doors=[],shops=[],kits=[],ammo=[];
const lowCeiling=UPPER-.24;
const height=y=>y?11-UPPER:lowCeiling;
function wall(a,b,y=0){
  blocks.push(segment(a,b,.36,height(y),y,'wall'));
}
function prop(kind,x,z,w,d,h,y=0,yaw=0){
  blocks.push(oriented(x,z,w,d,h,y,kind,yaw));
}

// Crossed chords fill the complete 24-sided footprints. A hollow wall
// would leave an unreachable island of navigation nodes in the water.
function disk(kind,x,z,r,h){
  const w=2*r*Math.cos(Math.PI/24),d=2*r*Math.sin(Math.PI/24);
  for(let i=0;i<12;i++)prop(kind,x,z,w,d,h,0,i*Math.PI/12);
}
disk('fountain',66,42,5.4,.8);
disk('coffee',52.5,38,3.5,3.25);
prop('roof',66,41,132,82,.3,11);
const corners=[[0,10],[10,0],[122,0],[132,10],[132,72],[122,82],[10,82],[0,72]];
corners.forEach((a,i)=>blocks.push(segment(a,corners[(i+1)%corners.length],.42,11,0,'shell')));

// 1F market. Three approaches, including two braceable loading doors.
wall([43,20],[61,20]);wall([71,20],[89,20]);
prop('fascia',66,20,10,.36,1,2.96);
for(const x of [43,89]){
  wall([x,.21],[x,12]);wall([x,16],[x,19.82]);
  doors.push([x,14,.36,4]);
}
for(const x of [47.5,52.3,57,75,79.7,84.5])prop('shelf',x,8,2,9,2.14);
for(const x of [62.7,69.3]){
  prop('produce',x,15.1,4.6,2.5,1.04);
  prop('produce',x,5,4.8,2,1.04);
}

// Alternate open fronts and internal cross-passages so a shop can be
// approached from the neighbouring storefront as well as the concourse.
function row(start,z,side,y,names){
  const w=9,back=z-side*(y?7:8.09);
  for(let i=0;i<=names.length;i++){
    const x=start+w*i;
    const section=(a,b)=>wall([x,a],[x,b],y);
    if(i&&i<names.length){
      section(back,z-side*5);
      section(z-side*2,z);
    }else section(back,z);
    if(i===names.length)break;
    const mid=x+w/2;
    shops.push({x:mid,y,z,w,yaw:side===1?0:Math.PI,name:names[i]});
    prop('fascia',mid,z,4.3,.34,height(y)-2.91,y+2.91);
    wall([x+.18,z],[mid-2.15,z],y);
    wall([mid+2.15,z],[x+w-.18,z],y);
    prop('counter',mid,back+side*1.85,4.8,1.45,1.05,y);
  }
  if(y)wall([start-.18,back],[start+names.length*w+.18,back],y);
}
row(13,8.3,1,0,['街机厅','电玩铺','唱片行']);
row(92,8.3,1,0,['甜品店','轻食坊','面包房']);
row(13,73.7,-1,0,['运动店','户外装备','球鞋店']);
row(92,73.7,-1,0,['香氛店','生活馆','花艺店']);
row(21,9.3,1,UPPER,['西餐厅','茶室']);
row(93,9.3,1,UPPER,['书店','东餐厅']);

// Each gate has one exit into the concourse and a second along the shop
// fronts. The dogleg shields the whole three-person opening formation.
for(const side of [-1,1]){
  const x=u=>66+side*u;
  function partition(points,y=0){
    for(let i=1;i<points.length;i++){
      const [u,v]=points[i-1],[p,q]=points[i];
      wall([x(u),41+v],[x(p),41+q],y);
    }
  }
  function cover(kind,u,v,w,d,h,angle=0,y=0){
    prop(kind,x(u),41+v,w,d,h,y,angle*side*Math.PI/180);
  }
  partition([[50,-5],[51.8,-2.6],[51.8,2.6],[50,5]]);
  for(const s of [-1,1]){
    partition([[47.5,6.7*s],[52,10.4*s],[52,16.5*s],[55,19.5*s],[55,21*s]]);
    partition([[55,25*s],[55,30*s]]);
    cover('counter',60,21*s,4,1.85,1.1,27*s);
    cover('pillar',49,22*s,1.2,1.2,11);
    cover('tree',40,13*s,2.5,2.5,1.05);
    cover('counter',42,3.7*s,5.6,2,1.12,-18*s);
    partition([[25,7*s],[30,4*s],[35,4*s]]);
    cover('tree',32,7.4*s,2.4,2.4,1.05);
    cover('pillar',24.7,13.5*s,1.2,1.2,lowCeiling);
    cover('kiosk',34,21.5*s,7.4,4,2.65,-20*s);
    cover('tree',28,27*s,2.5,2.5,1.05);
    cover('planter',38,29.5*s,6,1.4,1.14);
    // 2F outer passage behind the shops and staggered balcony furniture.
    partition([[42,11*s],[42,16*s],[38,16*s],[38,21*s]],UPPER);
    cover('kiosk',37,6*s,6,4.4,2.8,0,UPPER);
    cover('tree',32,11.8*s,2.5,2.5,1.05,0,UPPER);
    cover('sofa',29,5*s,4,1.6,.98,90,UPPER);
    cover('counter',34.7,25.2*s,4.8,1.9,1.08,-20*s,UPPER);
    cover('tree',25,16*s,2.7,2.7,1.05,0,UPPER);
  }
  // Flank the exhibition through angled openings behind the cinema
  // stairs, or cross the open atrium to the wide central entrance.
  cover('planter',12,-14.6,7,2,1.14,8);
  cover('tree',18,-13,2.9,2.9,1.05);
  cover('tree',19.1,15.4,2.9,2.9,1.05);
  partition([[5,18],[13,18],[14,18.8]]);
  partition([[17,21.2],[18,22],[22,26],[22,32]]);
  partition([[22,36],[22,40.79]]);
  doors.push([x(22),75,.36,4]);
  cover('kiosk',17,30,5.6,2.4,2.3,90);
  cover('counter',10,34,6,2,1.2);

  // 2F garden bridge. Offset planters keep two lanes across the bridge
  // while leaving the escalator exits open to runners on either side.
  cover('planter',10,-14.9,8,1.7,1.1,0,UPPER);
  cover('planter',5.6,-20.7,6,1.4,1.15,0,UPPER);
  cover('counter',15,-20,5.6,1.7,1.06,0,UPPER);
  cover('table',30,-28.6,2.1,2.1,.93,0,UPPER);
  cover('table',38,-28.6,2.1,2.1,.93,0,UPPER);

  // Cinema lobby. Two closable fire doors flank a wide open central
  // entrance. The ticket desks stop short of the active zone.
  partition([[4,22],[13,22],[19,23.5],[24,28]],UPPER);
  partition([[24,28],[24,29.5]],UPPER);
  partition([[24,33.5],[24,39.8]],UPPER);
  doors.push([x(24),72.5,.36,4,UPPER]);
  cover('counter',8.3,24,8.6,1.8,1.16,0,UPPER);
  cover('sofa',15,32.6,7,1.85,1.14,0,UPPER);
  cover('sofa',19.1,30.8,3,1.6,1.14,60,UPPER);
  cover('table',15,29.8,1.7,1.7,.83,0,UPPER);
  cover('tree',27,30.8,2.4,2.4,1.05,0,UPPER);
  cover('kiosk',38,34.6,8,3,2.5,0,UPPER);

  kits.push([x(46),33],[x(37),57],[x(20),23],[x(12),67],
    [x(35),21,UPPER],[x(27),64,UPPER]);
  ammo.push([x(35),28],[x(23),60],[x(26),39,UPPER]);
}
prop('planter',79.5,38.5,6.7,2.3,1.16,0,-1.1);
prop('tree',66,69,3,3,1.05);
prop('counter',66,74,6.7,1.85,1.08);
prop('fascia',66,63,8,.36,3.76,UPPER+3.04);

const stairs=[
  ['西扶梯',45.5,38.75,'-z',12.5,3.6],['东扶梯',86.5,38.75,'-z',12.5,3.6],
  ['西北侧梯',21,23,'-z',12,4.2],['东北侧梯',111,23,'-z',12,4.2],
  ['西南侧梯',21,59,'+z',12,4.2],['东南侧梯',111,59,'+z',12,4.2],
  ['西影院梯',52.5,52,'+z',10,3.4],['东影院梯',79.5,52,'+z',10,3.4],
];
const decks=[
  [16,1,43,81],[89,1,116,81], // side galleries
  [43,19,89,28.5],[43,58.5,89,81], // bridge and cinema
  [43,28.5,50,32.5],[82,28.5,89,32.5], // escalator landings
  [49.5,57,55.5,58.5],[76.5,57,82.5,58.5], // cinema stair landings
];
function areaAt({x,z},level){
  const west=x<66,central=Math.abs(x-66)<23;
  if(level){
    if(central)return z<41?'花园连桥':'影院前厅';
    return west?'西回廊':'东回廊';
  }
  if(central)return z<20?'北翼超市':z>59?'南侧展区':'喷泉中庭';
  if(z<17)return west?'街机厅':'餐饮区';
  if(z>65)return west?'运动店':'生活馆';
  return west?'西翼':'东翼';
}

export const mall=district({
  id:'mall',name:'日晷广场',size:[132,82],areaAt,blocks,stairs,decks,doors,kits,ammo,
  attack:[['西北门',7,27],['西南门',7,55]],
  guard:[['东北门',125,27],['东南门',125,55]],layouts:[],
});
mall.shops=shops;
mall.ROUND_TIME=CONTROL_TIME;
mall.POINTS=[
  {call:'A',name:'喷泉中庭',x:66,z:42,y:0,radius:9.6},
  {call:'B',name:'北翼超市',x:66,z:12,y:0,radius:6},
  {call:'C',name:'花园连桥',x:66,z:24,y:UPPER,radius:4.2},
  {call:'D',name:'影院前厅',x:66,z:71,y:UPPER,radius:6},
  {call:'E',name:'南展厅',x:66,z:68,y:0,radius:6.5},
  {call:'F',name:'超市外廊',x:66,z:26,y:0,radius:5.5},
  {call:'G',name:'街机街口',x:39,z:14,y:0,radius:5.1},
  {call:'H',name:'甜品街口',x:93,z:14,y:0,radius:5.1},
  {call:'I',name:'西翼通廊',x:36.5,z:41,y:0,radius:4.85},
  {call:'J',name:'东翼通廊',x:95.5,z:41,y:0,radius:4.85},
  {call:'K',name:'运动街口',x:38.3,z:68.3,y:0,radius:5.2},
  {call:'L',name:'花艺街口',x:93.7,z:68.3,y:0,radius:5.2},
  {call:'M',name:'花桥西端',x:50,z:23.8,y:UPPER,radius:4.35},
  {call:'N',name:'花桥东端',x:82,z:23.8,y:UPPER,radius:4.35},
  {call:'O',name:'西观景廊',x:36.5,z:41,y:UPPER,radius:5.4},
  {call:'P',name:'东观景廊',x:95.5,z:41,y:UPPER,radius:5.4},
  {call:'Q',name:'茶室外廊',x:36.7,z:14.8,y:UPPER,radius:5},
  {call:'R',name:'书店外廊',x:95.3,z:14.8,y:UPPER,radius:5},
  {call:'S',name:'影院西座',x:51.7,z:70,y:UPPER,radius:5.4},
  {call:'T',name:'影院东座',x:80.3,z:70,y:UPPER,radius:5.4},
];
mall.outside=(x,y,z,r)=>Math.min(x,132-x)+Math.min(z,82-z)<10+r*Math.SQRT2;
