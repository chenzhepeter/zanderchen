// Echo Station • B1. Heights below are measured from the transfer floor.
import { Model } from './model.js';
import { textureURL } from './finishes.js';
import { CUTOUTS, HALL, DOOR_LINTELS, ROUTES, UPPER } from './metro.js';

const T=globalThis.THREE,half=Math.PI/2;
const ink=0x101c24,steel=0x69777b,rust=0x80563b,slate=0x33424b;
const amber=0xff9c46,ice=0xb2e4ec;
const band=z=>z>28?0xaf6130:0x167477;
function canvas(size){
  const image=document.createElement('canvas');
  image.width=image.height=size;
  return image.getContext('2d');
}
function texture(ctx){
  const map=new T.CanvasTexture(ctx.canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map;
}
function batch(group,name,geometry,material){
  const mesh=new T.Mesh(geometry,material);
  mesh.name='回声站 · '+name;mesh.matrixAutoUpdate=false;
  group.add(mesh);
}

// Battered glazed tiles. Mortar, missing faces, leaking joints and bullet
// scars live in the same mipmapped diffuse map as the surviving glaze.
function porcelain(random){
  const c=canvas(768);
  c.fillStyle='#535958';c.fillRect(0,0,768,768);
  for(let i=0;i<32;i++)for(let j=-1;j<16;j++){
    const x=48*j+(i%2)*24,y=24*i,v=188+random()*54;
    if(random()<.027)continue;
    c.fillStyle='rgb('+v+','+v+','+v+')';c.fillRect(x+1,y+1,47,23);
    c.fillStyle='#ffffff87';c.fillRect(x+2,y+2,44,1);
    c.fillStyle='#1a241e55';c.fillRect(x+1,y+22,46,2);
    if(random()<.1){
      c.beginPath();c.moveTo(x,y);c.lineTo(x+random()*30,y);
      c.lineTo(x+random()*9,y+random()*14);c.lineTo(x,y+random()*23);
      c.fillStyle='#5d554a';c.fill();
    }
  }
  for(let i=0;i<90;i++){
    const x=random()*768,y=random()*768,r=10+random()*106;
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'#1c1a173d');g.addColorStop(1,'#29211b00');
    c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
    c.fillStyle='#50351b24';
    for(let j=0;j<4;j++)c.fillRect(x+random()*28,y,random()*4+1,random()*170);
  }
  for(let i=0;i<18;i++){
    const x=20+random()*728,y=20+random()*728;
    for(const [r,tint] of [[7,'#c1b6a3'],[5,'#55514c'],[3,'#1f2122']]){
      c.fillStyle=tint;c.beginPath();c.arc(x,y,r,0,4.9+random()*1.4);c.fill();
    }
    c.beginPath();
    for(let j=0;j<6;j++){
      c.moveTo(x,y);
      for(let k=1;k<=4;k++)c.lineTo(x+Math.sin(j)*k*5+random()*4,y+Math.cos(j)*k*6);
    }
    c.strokeStyle='#453d37ad';c.stroke();
  }
  const pixels=c.getImageData(0,0,768,768);
  for(let i=0;i<pixels.data.length;i+=4){
    const delta=random()*32-16;
    for(let j=0;j<3;j++)pixels.data[i+j]+=delta;
  }
  c.putImageData(pixels,0,0);
  return texture(c);
}

// The fixed light sources are baked into the large surfaces. The ragged
// skylights and emergency bulkheads use distinct colour temperatures.
export const SHAFTS=[[60,22],[88,25]];
export const BEACONS=[[72,12],[63,40],[105,34]];
export const STRIPS=[];
for(const [i,z] of [8,17,33,44].entries()){
  for(let j=0;j<9;j++)STRIPS.push([49+8*j,z,(j+i)%4!==2]);
}
function masonry(group,name,model,map,scale,tile){
  map.wrapS=map.wrapT=T.RepeatWrapping;
  const g=model.geometry(),{position:p,normal:n,uv,color}=g.attributes;
  function falloff(x,z,lights,r2){
    let value=0;
    for(const light of lights)value+=Math.max(0,1-((x-light[0])**2+(z-light[1])**2)/r2)**2;
    return value;
  }
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const flat=Math.abs(n.getY(i))>.65;
    uv.setXY(i,(!flat&&Math.abs(n.getX(i))>.65?z:x)/scale,(flat?z:y)/scale);
    const cold=falloff(x,z,SHAFTS,113),warm=falloff(x,z,BEACONS,46);
    const shade=(y<.25?.48:y>5?.57:1)*(.83+.17*Math.sin(.81*x+.35*z));
    color.setXYZ(i,color.getX(i)*(shade+cold*.63+warm*1.5),
      color.getY(i)*(shade+cold*1.21+warm*.47),color.getZ(i)*(shade+cold*1.56+warm*.16));
  }
  batch(group,name,g,new T.MeshStandardMaterial({map,vertexColors:true,roughness:tile?.52:.95}));
}

// One atlas for overhead wayfinding, old posters, the dispatch panel and
// the emergency shelter. Only signs and indicator lamps are self-lit.
function artwork(random){
  const c=canvas(1024),regions={},p=[],uv=[],indices=[];
  const rect=(s,x,y,w,h)=>{c.fillStyle=s;c.fillRect(x,y,w,h);};
  const text=(s,x,y,size,color,width=220)=>{
    c.fillStyle=color;c.font='700 '+size+'px "PingFang SC", "Microsoft YaHei", sans-serif';
    c.fillText(s,x,y,width);
  };
  function region(id,x,y,w,h,draw){
    regions[id]=[x,y,w,h];
    c.save();c.translate(x,y);c.beginPath();c.rect(0,0,w,h);c.clip();
    draw();
    for(let i=0;i<120;i++)rect(i%2?'#faf9eb19':'#0b0c0dab',random()*w,random()*h,random()*5,random()*2);
    c.restore();
  }
  const signs=[
    ['回 声 站','ECHO STATION','04'],['换乘天桥','TRANSFER BRIDGE','B1'],
    ['北侧调度室','NORTH DISPATCH','N'],['南端避难所','SOUTH SHELTER','S'],
    ['禁止通行','ACCESS CLOSED','×'],['应急电源','BACKUP POWER','!'],
    ['西连廊','WEST LINK','W'],['东连廊','EAST LINK','E'],
    ...ROUTES.map((r,i)=>[r.name,'↓  B2   PLATFORM',String(i+1).padStart(2,'0')]),
    ['列车停运','SERVICE SUSPENDED','!'],
  ];
  signs.forEach(([name,en,code],i)=>region(i,i%4*256,Math.floor(i/4)*64,256,64,()=>{
    const southern=i===3||i===5||ROUTES[i-8]?.bottom>28;
    const tint=i===4||i===15?'#ec8259':southern?'#f5b368':'#8fd9da';
    rect('#0c1c23',0,0,256,64);rect(tint,3,59,250,3);
    rect(tint,9,8,43,43);text(code,code.length===1?21:15,39,25,'#152534',34);
    text(name,65,33,26,'#e4ebdf',181);text(en,66,51,13,tint,180);
  }));
  for(let i=0;i<4;i++)region('map'+i,i*256,256,256,256,()=>{
    rect('#a8a99d',0,0,256,256);rect('#173749',0,0,256,38);
    text(['回声站  ECHO','北   /   NORTH','04   换乘指南','南   /   SOUTH'][i],12,27,20,'#cedcd7');
    for(const [tint,path] of [
      ['#92432e',[[28,58],[96,58],[153,115],[153,216]]],
      ['#34516b',[[62,46],[62,126],[129,193],[232,193]]],
      ['#256b64',[[18,161],[81,161],[166,76],[236,76]]]
    ]){
      c.strokeStyle=tint;c.lineWidth=7;c.beginPath();
      for(const [x,y] of path)c.lineTo(x,y);
      c.stroke();
      for(const [x,y] of path){
        c.fillStyle='#efdbb6';c.beginPath();c.arc(x,y,5,0,Math.PI*2);c.fill();c.stroke();
      }
    }
    rect('#233340',90,113,75,23);text('回声站',100,130,16,'#dfd6b9');
    text('04   /   ECHO STATION',15,240,13,'#283640');
  });
  region('shutter',0,512,256,256,()=>{
    const g=c.createLinearGradient(0,0,0,256);
    g.addColorStop(0,'#1e2930');g.addColorStop(.4,'#435359');g.addColorStop(1,'#161c20');
    rect(g,0,0,256,256);
    for(let y=0;y<256;y+=9){
      rect('#d5d7c538',0,y,256,1);rect('#111921ac',0,y+7,256,2);
    }
    for(let j=0;j<250;j++)rect('#25160931',random()*256,random()*256,1+random()*2,random()*65);
    rect('#461e19',68,99,120,46);text('封 闭',89,132,28,'#c59e78');
    rect('#11181d',105,224,46,12);rect('#7d7c74',108,225,40,3);
  });
  region('relay',256,512,256,256,()=>{
    rect('#202827',0,0,256,256);rect('#7e532a',0,0,256,37);
    text('信号控制   /   04',14,26,17,'#dfc592');
    for(let i=0;i<5;i++){
      const y=49+i*39;
      rect('#0b1419',9,y,238,34);text('0'+(i+1),15,y+22,16,'#8e9e9c');
      for(let j=0;j<16;j++){
        rect(random()>.74?'#ce682e':'#607374',43+j*12,y+7,7,5);
        rect(random()>.8?'#89d6ac':'#344448',43+j*12,y+18,7,7);
      }
    }
  });
  for(let i=0;i<2;i++)region('poster'+i,512+i*256,512,256,512,()=>{
    const g=c.createLinearGradient(0,0,0,512);
    g.addColorStop(0,i?'#274550':'#664537');g.addColorStop(1,i?'#dd9563':'#828165');
    rect(g,0,0,256,512);
    c.fillStyle='#d4af7b';c.beginPath();c.arc(158,220,66,0,Math.PI*2);c.fill();
    for(let j=0;j<24;j++){
      const h=120+random()*130;
      rect('#274355',j*12,503-h,13,h);rect('#172f3d',j*12+4,376+random()*35,21,119);
    }
    text(i?'漫 游 海 岸':'北 线 开 通',17,54,34,'#ddd6b2');
    text(i?'THE COASTLINE':'NEW HORIZONS',18,84,16,'#ddd6b2');
    text('04    ECHO',20,473,23,'#d59a61');
    for(let j=0;j<8;j++){
      c.lineWidth=1+random()*8;c.strokeStyle='#233034a5';
      c.beginPath();c.moveTo(0,j*73);c.lineTo(random()*211,j*73+random()*50);c.stroke();
    }
  });
  // The lower-left quarter of the old-poster atlas also holds two
  // irregular scorch marks. The transparent rim is discarded, not blended.
  for(let i=0;i<2;i++)region('scar'+i,i*256,768,256,256,()=>{
    c.translate(128,128);
    for(const [r,tint] of [[94,'#494139'],[72,'#272624'],[36,'#15191a']]){
      c.beginPath();
      for(let j=0;j<72;j++){
        const a=j*Math.PI/36,d=r*(.65+random()*.61);
        c.lineTo(Math.sin(a)*d,Math.cos(a)*d);
      }
      c.fillStyle=tint;c.fill();
    }
    for(let j=0;j<380;j++){
      const a=random()*Math.PI*2,d=random()*121;
      rect(j%4?'#2c2926':'#6b6056',Math.sin(a)*d,Math.cos(a)*d,1+random()*4,1+random()*6);
    }
    for(let j=0;j<19;j++){
      const a=random()*Math.PI*2;
      c.beginPath();c.moveTo(0,0);
      for(let k=1;k<6;k++)c.lineTo(Math.sin(a)*k*23+random()*7,Math.cos(a)*k*23);
      c.strokeStyle='#232626';c.lineWidth=1+random();c.stroke();
    }
  });
  function face(key,x,y,z,w,h,yaw=0){
    const [u,v,width,height]=regions[key],base=p.length/3;
    for(const [a,b] of [[-1,1],[-1,-1],[1,-1],[1,1]]){
      p.push(x+a*w*.5*Math.cos(yaw),y+b*h*.5,z-a*w*.5*Math.sin(yaw));
      uv.push((u+(a>0?width-2:2))/1024,1-(v+(b>0?2:height-2))/1024);
    }
    indices.push(base,base+1,base+2,base,base+2,base+3);
  }
  function finish(group){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);
    batch(group,'楼层导视与旧广告',g,new T.MeshBasicMaterial({map:texture(c),toneMapped:false,alphaTest:.5}));
  }
  return {face,finish};
}

// Sagging cables are short connected runs instead of high-poly tubes.
function cable(trim,x,z,span,drop,alongX=true,y=4.75){
  const h=u=>y-drop*(1-u*u);
  for(let i=0;i<10;i++){
    const a=i/5-1,b=(i+1)/5-1,mid=(a+b)*span/4;
    const dy=h(b)-h(a),len=Math.hypot(dy,span/10)+.026,ang=Math.atan2(dy,span/10);
    trim.box(ink,x+(alongX?mid:0),(h(a)+h(b))/2,z+(alongX?0:mid),
      alongX?len:.035,.035,alongX?.035:len,alongX?0:-ang,0,alongX?ang:0);
  }
}

function ceiling({stone,lit,trim,random}){
  // Two actual gaps edged with fractured slabs and exposed reinforcing.
  let left=44;
  function slab(a,b,c,d){
    stone.box(0x999fa1,(a+b)/2,5.63,(c+d)/2,b-a,.46,d-c);
  }
  for(const [x,z] of SHAFTS){
    slab(left,x-4,0,52);slab(x-4,x+4,0,z-3.5);slab(x-4,x+4,z+3.5,52);
    left=x+4;
    lit.box(0xa4ccda,x,6.36,z,10,.12,9);
    for(let j=0;j<38;j++){
      const a=j*Math.PI/19,dx=Math.cos(a),dz=Math.sin(a);
      const r=1/Math.max(Math.abs(dx),Math.abs(dz));
      const u=x+3.95*dx*r,v=z+3.4*dz*r;
      stone.box(j%3?0xadb7b9:0x7c8182,u,5.32+random()*.26,v,
        1.3+random(),.48+random()*.75,.8+random()*1.5,random()*.64,-a,random()*.61);
      if(j%3===1)trim.box(rust,u-dx,5.21,v-dz,2+random()*2.2,.05,.05,0,-a,.62-random());
    }
    for(const side of [-1,1]){
      trim.box(ink,x+side*2.6,4.93,z,3.2,.17,.27,0,side*.24,side*.3);
      trim.box(rust,x+side*2.6,4.81,z,3.3,.06,.38,0,side*.24,side*.3);
      cable(trim,x+side*2.04,z,9,1.44+random()*.8,false,5.42);
    }
  }
  slab(left,120,0,52);
  for(let x=45;x<120;x+=8){
    const breach=SHAFTS.find(([u])=>Math.abs(x-u)<4.15);
    for(const [a,b] of breach?[[0,breach[1]-3],[breach[1]+3,52]]:[[0,52]]){
      trim.box(slate,x,5.16,(a+b)/2,.22,.55,b-a);
      trim.box(ink,x,4.87,(a+b)/2,.51,.08,b-a);
    }
    for(const z of [2,14,36,49])trim.box(steel,x,4.66,z,.69,.45,.62);
  }
  for(const z of [2,14,36,49]){
    trim.box(slate,82,4.8,z,76,.45,.66);
    trim.box(ink,82,4.52,z,76,.14,.72);
    for(const offset of [-.21,0,.21])
      trim.box(offset?slate:rust,82,4.4,z+offset,76,.12,.12);
    for(let x=53;x<120;x+=16)cable(trim,x,z+.17,Math.min(16,2*(120-x)),.4+random()*1.16,true,4.4);
  }
  for(const [x,z,on] of STRIPS){
    const tilt=on?0:-.24,y=on?4.8:4.31;
    trim.box(ink,x,y,z,4,.14,.56,0,0,tilt);
    for(const dir of [-1,1]){
      const height=5.4-y-dir*1.65*Math.sin(tilt);
      trim.box(steel,x+dir*1.65,5.4-height/2,z,.047,height,.047);
      if(on)lit.box(ice,x,y-.091,z+dir*.134,3.77,.04,.079);
      else trim.box(steel,x,y-.091,z+dir*.134,3.73,.04,.079,0,0,tilt);
    }
    if(!on)cable(trim,x+.32,z+.13,4.8,1.83,true,5.4);
  }
  for(const [x,z] of BEACONS){
    trim.box(ink,x,4.45,z,.083,1.89,.083);
    trim.box(steel,x,3.58,z,.73,.15,.41);
    lit.box(amber,x,3.44,z,.54,.16,.29);
    for(const d of [-.16,0,.16])trim.box(ink,x+d,3.44,z,.022,.19,.32);
  }
}

function signs({trim,lit,face}){
  function board(x,z,key,yaw=0){
    const w=3.42,h=.83,y=3.25;
    trim.box(ink,x,y,z,w+.13,h+.11,.16,0,yaw);
    for(const d of [-1,1]){
      face(key,x+d*.094*Math.sin(yaw),y,z+d*.094*Math.cos(yaw),w,h,yaw+(d<0?Math.PI:0));
      trim.box(ink,x+d*1.36*Math.cos(yaw),4.51,z-d*1.36*Math.sin(yaw),.054,1.78,.054);
    }
  }
  ROUTES.forEach((r,i)=>board((r.x1+r.x2)/2,r.top,8+i));
  board(71,24,1);board(52,27,6);board(100,21,7);
  board(72,15.9,2);board(64,38,3);
  board(115,12,0,half);board(111,40,0,half);
  for(const b of DOOR_LINTELS){
    if(b.y<UPPER)continue;
    const {x,z,w,d}=b,tall=d>w,h=b.y-UPPER;
    trim.box(ink,x,h+b.h/2,z,w,b.h,d);
    for(const side of [-1,1]){
      const cx=x+(tall?0:side*(w/2-.04)),cz=z+(tall?side*(d/2-.04):0);
      trim.box(slate,cx,h/2,cz,tall?w:.09,h,tall?.09:d);
      for(let j=0;j<3;j++)trim.box(rust,cx,.39+.12*j,cz,tall?w+.02:.1,.052,tall?.1:d+.02);
    }
    lit.box(0x78cec4,x,h+b.h/2,z,w*(tall?1.06:.74),.035,d*(tall?.74:1.06));
  }
}

// Fixture coordinates follow the long side (u) and depth (v) of the
// simulation collider so a new wall or a rotated cabinet needs no reauthoring.
function mount({x,z,w,d},m){
  const turn=w<d,angle=turn?-half:0;
  const at=(u,y,v)=>[x+(turn?-v:u),y,z+(turn?u:v)];
  return {
    l:Math.max(w,d),t:Math.min(w,d)/2,
    box:(part,tint,u,y,v,a,b,c)=>m[part].box(tint,...at(u,y,v),turn?c:a,b,turn?a:c),
    face:(key,u,y,v,a,b,s=1)=>m.face(key,...at(u,y,v),a,b,angle+(s<0?Math.PI:0)),
  };
}
function wall(m,b,outer=false){
  const {x,z,w,d,h}=b,{l,t,box,face}=mount(b,m);
  const top=Math.min(3.67,h);
  // Break up long faces to keep the baked local colours visible.
  const n=Math.ceil(l/4);
  for(let i=0;i<n;i++){
    const u=((i+.5)/n-.5)*l;
    box('tile',0xb9c4c2,u,(top+.28)/2,0,l/n,top-.28,t*2);
    if(h>top)box('stone',0xb5baba,u,(h+top)/2,0,l/n,h-top,t*2);
  }
  for(const [y,height,tint] of [[.14,.28,ink],[2.39,.34,band(z)],[2.66,.055,steel],[3.62,.13,slate]]){
    if(y>h)continue;
    m.trim.box(tint,x,y,z,w+.037,height,d+.037);
  }
  if(!outer){
    if(l<1.45)return;
    for(const side of [-1,1]){
      const key=Math.floor(x+z+side);
      const poster=key%4===1,width=poster?1:Math.min(1.56,l-.32),height=poster?1.81:1.45;
      box('trim',ink,0,1.29,side*(t+.03),width+.08,height+.08,.05);
      face(poster?'poster'+(side===1?1:0):'map'+key%4,0,1.29,side*(t+.073),width,height,side);
      if(l>=3.5){
        const id=Math.abs(x-73)<6&&z<16?2:Math.abs(x-64)<6&&z>35?3:key%2?0:15;
        face(id,0,3.11,side*(t+.026),3.13,.75,side);
      }
    }
    return;
  }
  const side=w>d?(z<26?1:-1):(x<82?-1:1);
  const count=Math.floor(l/14);
  for(let i=0;i<count;i++){
    const u=((i+.5)/count-.5)*l,v=side*(t+.05);
    box('trim',ink,u,1.63,v,4.27,3.26,.07);
    face('shutter',u,1.38,side*(t+.109),4.03,2.62,side);
    face(i%2?4:15,u,2.99,side*(t+.11),2,.45,side);
    box('trim',slate,u,3.31,v,4.41,.15,.24);
    for(const end of [-1,1]){
      box('trim',steel,u+end*2.07,1.59,side*(t+.096),.11,3.18,.13);
      box('trim',slate,u+end*3.61,1.25,v,1.13,1.87,.061);
      face('poster'+(i%2),u+end*3.61,1.25,side*(t+.10),1.01,1.77,side);
    }
    face(0,u,4.03,side*(t+.064),4.02,.97,side);
    if(i<count-1)face('scar'+i%2,u+.49*l/count,1.31,side*(t+.015),2.9,2.12,side);
  }
}

function cabinet(m,b,i){
  const {l,t,box,face}=mount(b,m),h=b.h;
  const relay=h>1.86,count=Math.max(1,Math.round(l/(relay?1.55:2.1))),span=l/count;
  box('trim',ink,0,h/2,0,l-.05,h-.06,2*t-.06);
  box('trim',slate,0,h-.064,0,l,.128,2*t);
  box('trim',ink,0,.083,0,l,.166,2*t);
  for(let j=0;j<count;j++){
    const u=(j-(count-1)*.5)*span;
    box('trim',i%3===1?0x4a5450:0x52636a,u,h/2,0,span-.082,h-.17,2*t-.024);
    for(const side of [-1,1]){
      const v=side*(t+.006);
      if(relay){
        face('relay',u,h*.52,v,span-.22,h*.63,side);
        box('trim',steel,u,h*.177,v,span-.16,.041,.1);
      }else{
        box('trim',band(b.z),u,h*.32,v,span-.09,.11,.04);
        for(const du of [-.34,.34])box('trim',steel,u+du*span,h*.62,v,.063,h*.68,.05);
        box('trim',ink,u,h*.69,v,.35,.094,.028);
      }
    }
  }
  if(relay&&l>3.35)for(const side of [-1,1])face(5,0,h-.22,side*(t+.017),1.41,.32,side);
}

function wreckage({stone,trim,random},mark){
  // Low chips and resting metal stay below ankle height on walkable
  // surfaces. The larger chunks cling to the underside of each broken lip.
  const shard=new T.OctahedronGeometry(1);
  const openings=[...ROUTES,...CUTOUTS];
  const inOpening=(x,z)=>openings.some(r=>
    x>r.x1-.15&&x<r.x2+.15&&z>r.z1-.15&&z<r.z2+.15);
  function scatter(x,z,r,count,burnt=false){
    for(let j=0;j<count;j++){
      const a=random()*2*Math.PI,k=random()**.68;
      const u=x+r*k*Math.sin(a),v=z+r*k*Math.cos(a);
      if(inOpening(u,v))continue;
      const w=.065+.39*random()*(1-k),light=Math.floor(110+random()*130);
      if(w>.11&&!openings.some(r=>u>r.x1-w*2&&u<r.x2+w*2&&v>r.z1-w*2&&v<r.z2+w*2))
        mark(0,u,UPPER+.008,v,w*3.5,w*3);
      stone.add(shard,burnt?0x655b4e:light*0x10101,u,.009,v,w,.01+w*.31,w*.85,0,a);
      if(j%13===0)trim.box(j%3?rust:ink,u,.029,v,w*3.4,.037,.076,0,a+.4);
      if(!burnt&&j%9===0)trim.box(0x898c7d,u,.015,v,.19,.012,.29,0,a-.2);
    }
  }
  for(const [i,r] of CUTOUTS.entries()){
    for(const z of [r.z1,r.z2]){
      for(let j=0;j<17;j++){
        const x=r.x1+random()*(r.x2-r.x1);
        stone.add(shard,0x95999b,x,-.155,z,.17+random()*.47,.16+random()*.17,
          .23+random()*.27,0,random()*2);
        if(j%3===1)trim.box(rust,x,-.27,z,.04,.043,1.1,.46-random(),random()-.5);
      }
      scatter(r.x1+(z===r.z1?2:7),z,3.2,48);
    }
    scatter(i?r.x2:r.x1,(r.z1+r.z2)/2,3.6,57);
  }
  for(const [x,z] of [[80,25.2],[102.4,37],[94.5,2.4],[69,16.9],[54,36],[86,32.8],[62,42.8]]){
    mark(1+Math.floor(random()*3),x,UPPER+.007,z,4.7,3.4);
    scatter(x,z,2.5,53,true);
  }
  for(const [x,z] of [[51,6],[59,15],[64,45],[90,8],[109,14],[77,12],[108,33],[82,46]])
    scatter(x,z,2.7,24);
  shard.dispose();
}

export function buildMetroHall(group,materials,mark){
  let seed=23768;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const atlas=artwork(random);
  const hall=new T.Group();hall.position.y=UPPER;group.add(hall);
  const m={stone:new Model(),tile:new Model(),trim:new Model(),lit:new Model(),face:atlas.face,random};
  ceiling(m);wreckage(m,mark);
  for(const b of HALL.outer)wall(m,b,true);
  for(const [i,b] of [...HALL.hard,...HALL.minor].entries()){
    if(b.h<3.3)cabinet(m,b,i);
    else wall(m,b);
  }
  signs(m);
  const concrete=new T.TextureLoader().load(textureURL('concrete'));
  concrete.colorSpace=T.SRGBColorSpace;concrete.anisotropy=2;
  masonry(hall,'断拱混凝土',m.stone,concrete,3.6,false);
  masonry(hall,'剥落的釉面墙',m.tile,porcelain(random),5.4,true);
  batch(hall,'电缆、闸门与设备柜',m.trim.geometry(),materials.metal);
  batch(hall,'应急照明',m.lit.geometry(),materials.lit);
  atlas.finish(hall);
}
