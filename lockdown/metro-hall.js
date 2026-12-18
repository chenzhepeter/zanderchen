// Echo Station · public concourse. Local heights in this file start at B1.
import { Model } from './model.js';
import { HALL, DOOR_LINTELS, ROUTES, UPPER } from './metro.js';

const T=globalThis.THREE,half=Math.PI/2;
const ink=0x152733,graphite=0x354952,green=0x137769,brass=0xbc8141,steel=0x9fadb0;
const ivory=0xeee3ca,clay=0xa4442d,warm=0xffdd9d,ice=0xbcecff,amber=0xff913a;
const sheet=size=>{
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  return canvas.getContext('2d');
};
function texture(ctx){
  const map=new T.CanvasTexture(ctx.canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map;
}
function batch(group,name,g,mat){
  const mesh=new T.Mesh(g,mat);
  mesh.name=name;mesh.matrixAutoUpdate=false;
  mesh.receiveShadow=!mat.isMeshBasicMaterial;
  group.add(mesh);
}

// Subway tiles repeat in metres on all four faces. The bevel line, uneven
// glaze and mortar are baked once, without modelling individual tiles.
function ceramics(group,model,random){
  const c=sheet(512);
  c.fillStyle='#92979a';c.fillRect(0,0,512,512);
  for(let i=0;i<16;i++)for(let j=-1;j<8;j++){
    const x=64*j+(i%2)*32,y=32*i,v=215+random()*34;
    const glaze=c.createLinearGradient(0,y,0,y+32);
    glaze.addColorStop(0,'#ffffff');
    glaze.addColorStop(.09,'rgb('+v+','+v+','+v+')');
    glaze.addColorStop(.84,'#e5e5e5');glaze.addColorStop(1,'#bcbab8');
    c.fillStyle=glaze;c.fillRect(x+1,y+1,63,31);
    c.fillStyle='#fffc';c.fillRect(x+1,y+2,1,27);
  }
  for(let i=0;i<6500;i++){
    c.fillStyle=i%2?'#19212719':'#ffffff85';c.fillRect(random()*512,random()*512,1,1.4);
  }
  const map=texture(c);map.wrapS=map.wrapT=T.RepeatWrapping;
  const g=model.geometry(),{position:p,normal:n,uv,color}=g.attributes;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    uv.setXY(i,(n.getX(i)?z:x)/3,(n.getY(i)?z:y)/3);
    const gain=y<.2?.46:y>4.8?.68:1;
    color.setXYZ(i,color.getX(i)*gain,color.getY(i)*gain,color.getZ(i)*gain);
  }
  batch(group,'回声站 · 釉面陶砖',g,new T.MeshStandardMaterial({map,vertexColors:true,roughness:.42}));
}

// One bilinear-filtered atlas for all lit faces, including the mechanical
// clock, route maps, station names, ticket machines and shopfronts.
function artwork(random){
  const c=sheet(2048),regions={},p=[],uv=[],indices=[];
  const rect=(s,x,y,w,h)=>{c.fillStyle=s;c.fillRect(x,y,w,h);};
  const text=(s,x,y,size,color='#fff3ce',width=450,align='left')=>{
    c.fillStyle=color;c.textAlign=align;c.font='700 '+size+'px "PingFang SC", "Microsoft YaHei", sans-serif';
    c.fillText(s,x,y,width);
  };
  const disc=(x,y,r,s)=>{c.fillStyle=s;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();};
  const region=(id,col,row,h,draw)=>{
    const x=col*512,y=row*128;
    c.save();c.translate(x,y);c.beginPath();c.rect(0,0,512,h);c.clip();
    regions[id]=[x,y,h];draw();c.restore();
  };
  const signs=[
    ['回 声 站','ECHO STATION','04'],['站 台','PLATFORM','04'],
    ['快 线','EXPRESS','08'],['站务中心','STATION OFFICE','i'],
    ['售 票','TICKETS','¥'],['南街夜市','NIGHT MARKET','→'],
    ['出 口','EXIT  •  WEST SQUARE','↗'],['换乘大厅','TRANSFER HALL','⇄'],
    ['西广场','WEST SQUARE','01'],['西侧梯','EXPRESS WEST','02'],
    ['西闸机','WEST GATES','03'],['时钟票厅','CLOCK HALL','04'],
    ['东侧梯','EXPRESS EAST','05'],['站务梯','SERVICE STAIRS','06'],
    ['末班列车','LAST DEPARTURE','23'],['安全出口','EMERGENCY EXIT','↗'],
  ];
  signs.forEach(([name,en,code],i)=>region(i,i%4,Math.floor(i/4),128,()=>{
    const express=[2,9,12].includes(i),tint=express?'#ffb13f':'#43c6a5';
    rect(i===15?'#00665a':'#102735',0,0,512,128);rect(tint,0,118,512,6);
    if(express){
      for(const x of [12,36]){
        c.strokeStyle=tint;c.lineWidth=9;c.beginPath();c.moveTo(x,35);c.lineTo(x+19,59);c.lineTo(x,83);c.stroke();
      }
      text(code,93,76,37,tint,50,'center');
    }else{
      disc(65,60,44,tint);disc(65,60,37,'#102735');text(code,65,75,40,'#defef5',61,'center');
    }
    text(name,130,64,49,'#f4eee0',358);
    text(en,132,101,24,'#b9dedb',352);
  }));
  const shops=[
    ['月　见　面　屋','TSUKIMI  /  RAMEN','#9e2f20'],['南　街　茶　档','SOUTH ST. TEA','#245e50'],
    ['春　山　书　报','BOOKS & PRESS','#293c5d'],['老　城　小　吃','OLD TOWN SNACKS','#b24828'],
    ['深　夜　食　堂','MIDNIGHT DINER','#692330'],['青　叶　花　店','AOBA FLOWERS','#1c5d56'],
    ['开　往　海　岸','NIGHT EXPRESS','#123e53'],['银　海　剧　院','SILVER SCREEN','#792e42'],
  ];
  shops.forEach(([name,en,col],i)=>region(16+i,i%4,4+Math.floor(i/4),128,()=>{
    rect(col,0,0,512,128);c.strokeStyle='#f8c675';c.lineWidth=3;c.strokeRect(10,10,492,108);
    c.shadowColor='#ffa554';c.shadowBlur=8;
    text(name,256,70,51,'#fff2bd',456,'center');text(en,256,101,23,'#f5d497',450,'center');
  }));
  for(const [i,name] of ['北海公园','回声站','新港码头','星光大道'].entries()){
    region(24+i,i,6,256,()=>{
      rect('#15242b',0,0,512,256);rect('#f6ae53',10,9,492,45);
      text('列车到站     ARRIVALS',21,42,27,'#23242a');
      for(let j=0;j<4;j++){
        const y=96+j*46,active=j===0;
        rect('#2a3b40',10,y+9,490,2);
        text(j%2?'08':'04',21,y,30,j%2?'#ffc861':'#82ddc2');
        text([name,'南街','银海大道','望江桥'][j],106,y,29);
        text(active?'过站不停':'23 : '+(54+j),482,y,26,active?'#ff8952':'#c7dfc6',147,'right');
      }
    });
  }
  region('clock',0,8,512,()=>{
    rect('#172a32',0,0,512,512);
    for(const [r,color] of [[250,'#784a25'],[241,'#f1c175'],[229,'#482c1d'],[220,'#feebbc']])disc(256,256,r,color);
    c.translate(256,256);
    for(let i=0;i<60;i++){
      c.save();c.rotate(i*Math.PI/30);
      if(i%5===0)rect('#253636',-6,-208,12,30);else rect('#865f36',-2,-208,4,12);
      c.restore();
    }
    text('E C H O',0,93,21,'#97501b',180,'center');
    for(const [a,w,l] of [[-.55,16,119],[-.86,10,166],[2.21,4,184]]){
      c.save();c.rotate(a);rect(w===4?'#b54026':'#1c3031',-w/2,-l,w,l+21);c.restore();
    }
    disc(0,0,13,'#94371b');
  });
  region('map',1,8,512,()=>{
    rect('#d9d4bd',0,0,512,512);rect('#15384a',0,0,512,64);
    text('线网图   /   NETWORK',25,44,34);
    for(const [tone,pts] of [
      ['#ca6e20',[[33,390],[284,390],[441,233],[441,95]]],
      ['#5572a1',[[128,102],[128,285],[312,469]]],
      ['#147c70',[[34,273],[177,273],[265,185],[467,185]]],
      ['#b04942',[[38,129],[197,129],[334,266],[334,446]]],
    ]){
      c.strokeStyle=tone;c.lineWidth=13;c.beginPath();
      for(const [x,y] of pts)c.lineTo(x,y);
      c.stroke();
      for(const [x,y] of pts){disc(x,y,13,tone);disc(x,y,7,'#f8edd5');}
    }
    rect('#223140',181,300,147,44);text('回声站',254,333,28,'#fff2cd',138,'center');
    text('04   08    /   ECHO STATION',25,495,19,'#283640');
  });
  region('shutter',2,8,512,()=>{
    const g=c.createLinearGradient(0,0,0,512);
    for(const [h,col] of [[0,'#937657'],[.27,'#505456'],[.84,'#303f43'],[1,'#1b2930']])g.addColorStop(h,col);
    rect(g,0,0,512,512);
    for(let y=0;y<512;y+=17){rect('#e6d0ab3d',0,y,512,3);rect('#12212db0',0,y+13,512,4);}
    for(let j=0;j<250;j++)rect('#130e1021',random()*512,random()*512,1+random()*3,random()*128);
    rect('#161d20',210,440,92,20);rect('#918b7e',213,443,86,5);
  });
  region('machine',3,8,512,()=>{
    rect('#485761',0,0,512,512);rect('#29644f',7,8,498,59);text('自助购票    TICKETS',29,49,32);
    rect('#12212c',20,84,351,252);rect('#9dafaa',32,97,328,221);rect('#396072',32,97,328,46);
    text('选择目的地',49,131,24);
    for(let i=0;i<3;i++)for(let j=0;j<3;j++)rect(i===2?'#e4a041':'#ebe7cf',48+i*101,156+51*j,91,42);
    rect('#16282b',387,94,103,105);rect('#39ccac',406,137,67,9);rect('#253239',388,223,104,104);
    for(let j=0;j<5;j++)rect('#0f252d',398,240+13*j,83,5);
    text('取票口    COLLECT',49,390,24);rect('#101417',40,405,284,72);rect('#38b396',37,404,289,7);
    text('04',438,458,66,'#ccd2cb',95,'center');
  });
  region('city',0,12,512,()=>{
    rect('#162234',0,0,512,512);
    for(let y=1;y<512;y+=32)for(let x=4;x<512;x+=32){
      rect(random()<.18?random()>.4?'#5e879e':'#af8963':'#0c1725',x,y,22,20);
      rect('#081526',x+11,y,2,20);
    }
  });
  region('poster',1,12,512,()=>{
    const g=c.createLinearGradient(0,35,0,450);
    g.addColorStop(0,'#124655');g.addColorStop(1,'#e3a656');rect(g,0,0,512,512);
    disc(332,252,102,'#ffe09e');
    for(let i=0;i<19;i++){
      const h=42+random()*125;
      rect('#235164',i*29,392-h,26,h);rect('#143140',i*29+7,349+random()*37,29,77);
    }
    rect('#123644',0,412,512,100);
    text('漫 游 海 岸',30,81,58);text('M I D N I G H T    C I T Y',33,127,23);
    text('08    夜行快线',34,471,34,'#f8b560');
  });
  region('cafe',2,12,512,()=>{
    rect('#312621',0,0,512,512);
    for(let j=0;j<3;j++){
      for(let i=0;i<11;i++){
        const x=i*45+11,y=j*145+124,h=39+random()*56;
        rect(['#955f38','#cda251','#70513c','#70887a'][i%4],x,y-h,31,h);rect('#d9be8c',x,y-h,31,7);
        rect('#431f19',x+7,y-37,17,16);
      }
      rect('#ab7440',0,j*145+124,512,16);rect('#ffce75',0,j*145+140,512,5);
    }
    rect('#714d34',0,436,512,76);text('OPEN   17.00  —  24.00',25,488,28);
  });
  region('ticket',3,12,512,()=>{
    rect('#19313d',0,0,512,512);
    for(let i=0;i<5;i++)rect('#315563',i*117,35,90,165);
    rect('#121d21',291,268,174,130);rect('#303c40',303,280,150,105);
    rect('#b5ad8f',35,225,95,127);for(let i=0;i<6;i++)rect('#6d6c5d',47,240+i*15,69,4);
    rect('#09171e',0,416,512,96);disc(220,302,46,'#b3bbb8');disc(220,302,41,'#2b3a40');
    for(let j=0;j<5;j++)for(let i=0;i<5;i++)disc(200+i*10,282+j*10,2.8,'#a0a4a4');
    c.fillStyle='#d8e0ee1a';c.beginPath();c.moveTo(30,0);c.lineTo(186,0);c.lineTo(512,332);c.lineTo(512,484);c.fill();
  });
  function face(key,x,y,z,w,h,yaw=0){
    const [u,v,height]=regions[key],base=p.length/3;
    for(const [a,b] of [[-1,1],[-1,-1],[1,-1],[1,1]]){
      p.push(x+a*w*.5*Math.cos(yaw),y+b*h*.5,z-a*w*.5*Math.sin(yaw));
      uv.push((u+(a>0?508:4))/2048,1-(v+(b>0?4:height-4))/2048);
    }
    indices.push(base,base+1,base+2,base,base+2,base+3);
  }
  function finish(group){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);
    batch(group,'回声站 · 站名与沿街灯箱',g,new T.MeshBasicMaterial({map:texture(c),toneMapped:false}));
  }
  return {face,finish};
}

// The three shallow vaults are continuous above the main passage. Ribs,
// conduits and old brass light trays give scale when facing down a long lane.
function vaults({body,trim,lit}){
  for(const [k,z] of [10,26,42].entries()){
    for(let j=-4;j<4;j++){
      const a=j*2,b=a+2,ya=5.38-.013*a*a,yb=5.38-.013*b*b;
      const tilt=Math.atan2(ya-yb,2),mid=(ya+yb)/2,len=Math.hypot(2,ya-yb);
      body.box(k===2?0x544033:0x687377,69,mid,z+a+1,94,.14,len+.018,tilt);
      for(let x=22.1;x<116;x+=7.8){
        trim.box(graphite,x,mid-.15,z+a+1,.22,.25,len+.034,tilt);
      }
    }
    body.box(ink,69,4.46,z-8,94,.34,.36);
    for(const side of [-1,1]){
      trim.box(brass,69,4.57,z+side*6.07,94,.085,.13);
      trim.box(ink,69,4.93,z+side*2.6,94,.29,.6);
      for(let x=26;x<116;x+=7.8){
        trim.box(steel,x,4.73,z+side*2.6,5.5,.11,.62);
        lit.box(k===2?0xffc487:0xfff0d5,x,4.66,z+side*2.6,5.36,.044,.48);
      }
    }
  }
  body.box(ink,69,4.96,50.8,94,.97,1.64);
  for(let x=22;x<116;x+=7.8){
    for(const z of [2.2,18,34,49.8])trim.box(0x4e595a,x+.08,4.25,z,.36,.58,.75);
  }
}

function plaza({body,trim,lit,face,random}){
  // The entry is open to the night. Build the distant facades outside the
  // world bounds, then a close parapet, lamps and the suspended station fascia.
  for(const [x,z,yaw] of [[-9,25,half],[6,-6,0],[6,57,Math.PI]]){
    for(let j=-2;j<=2;j++){
      const a=x+Math.cos(yaw)*j*13,b=z-Math.sin(yaw)*j*13,h=12+random()*18;
      const px=a-4*Math.sin(yaw),pz=b-4*Math.cos(yaw);
      body.box(ink,px,h/2,pz,12.6,h,8,0,yaw);
      face('city',a+Math.sin(yaw)*.04,h/2,b+Math.cos(yaw)*.04,12.3,h-.13,yaw);
      trim.box(graphite,px,h+1,pz,8,2,6,0,yaw);
      lit.box(j%2?0x59ddd7:0xe35e48,a,h-.16,b,10,.09,.13,0,yaw);
    }
  }
  for(const [x,z,w,d] of [[-.15,26,.3,52],[9,3,18,2],[5.5,47.75,11,3.5]]){
    body.box(0x536376,x,2.7,z,w,5.4,d);
    trim.box(ink,x,5.47,z,w+.16,.14,d+.16);
    trim.box(steel,x,5.96,z,w+.065,.12,d+.065);
  }
  for(let z=5;z<46;z+=6){
    trim.box(ink,.08,2.9,z,.19,5.8,.19);
    trim.box(steel,.24,3.34,z,.48,.25,.65);
    lit.box(warm,.3,3.2,z,.35,.05,.52);
  }
  for(const [z,key] of [[9,'poster'],[21,'map'],[35,'poster'],[41,'map']]){
    trim.box(ink,.1,1.72,z,.14,2.14,1.75);face(key,.19,1.72,z,1.62,2,half);
  }
  body.box(graphite,21.96,4.83,26,.46,1.75,51.8);
  trim.box(ink,21.3,3.95,26,1.87,.23,51.9);
  lit.box(ice,20.4,3.9,26,.06,.1,51.72);
  trim.box(brass,21.65,5.68,26,.25,.12,51.9);
  for(const [z,id] of [[10,1],[24,0],[34,0],[43,5]])face(id,21.68,4.87,z,6.65,1.46,-half);
  for(const z of [6,18,30,39,48]){
    trim.box(ink,21.1,4.07,z,2.2,.12,.17);
    lit.box(warm,21.24,3.82,z,1.32,.055,.56);
  }
  for(const [x,z,yaw,id] of [[-1,15,half,22],[9,-.4,0,23],[8,52,Math.PI,19]]){
    trim.box(ink,x,7.61,z,7.1,1.86,.32,0,yaw);
    face(id,x+.18*Math.sin(yaw),7.61,z+.18*Math.cos(yaw),6.86,1.64,yaw);
  }
}

function wayfinding({trim,lit,face}){
  function board(x,y,z,w,yaw,front,back){
    const h=w*.245;
    trim.box(ink,x,y,z,w+.16,h+.12,.16,0,yaw);
    trim.box(brass,x,y-h/2-.067,z,w+.19,.043,.19,0,yaw);
    for(const sign of [-1,1]){
      face(sign===1?front:back,x+sign*.094*Math.sin(yaw),y,z+sign*.094*Math.cos(yaw),
        w,h,yaw+(sign===1?0:Math.PI));
      const top=y+h*.5;
      trim.box(ink,x+sign*w*.36*Math.cos(yaw),(5.4+top)/2,z-sign*w*.36*Math.sin(yaw),.055,5.4-top,.055);
    }
  }
  // The west flight is outdoors and has a free-standing sign over its rails.
  trim.box(ink,13,3.08,7.1,4.1,1,.165);
  face(8,13,3.08,7.2,3.9,.9);
  face(1,13,3.08,7,3.9,.9,Math.PI);
  for(const x of [11.1,14.9])trim.box(steel,x,1.3,7.1,.075,2.6,.075);
  for(let i=1;i<ROUTES.length;i++){
    const stair=ROUTES[i];
    board((stair.x1+stair.x2)/2,3.26,stair.top,3.57,0,8+i,8+i);
  }
  for(const [x,z,key] of [[31,16,7],[32,35,5],[43,27.5,1],[59,15,11],[63,43.6,5],[85,15,3],[99,32,0]]){
    board(x,3.35,z,3.86,-half,key,6);
  }
  for(const b of DOOR_LINTELS){
    if(b.y<UPPER)continue;
    const {x,z,w,d}=b,tall=d>w,h=b.y-UPPER;
    trim.box(ink,x,h+b.h/2,z,w,b.h,d);
    for(const side of [-1,1]){
      const cx=x+(tall?0:side*(w/2-.04)),cz=z+(tall?side*(d/2-.04):0);
      trim.box(graphite,cx,h/2,cz,tall?w:.09,h,tall?.09:d);
      trim.box(brass,cx,.44,cz,tall?w+.02:.1,.072,tall?.1:d+.02);
    }
    lit.box(0x7bdbbd,x,h+b.h/2,z,w*(tall?1.06:.74),.035,d*(tall?.74:1.06));
  }
}

function pier({tile,trim,lit,face},b,i){
  const {x,z,w,h,d}=b;
  tile.box(z>34?0xd3bb9d:ivory,x,h/2,z,w,h,d);
  trim.box(ink,x,.21,z,w+.035,.42,d+.035);
  trim.box(z>34?clay:green,x,2.29,z,w+.04,.45,d+.04);
  trim.box(brass,x,2.56,z,w+.034,.05,d+.034);
  trim.box(graphite,x,4.32,z,w+.12,.22,d+.12);
  if(i<0)return;
  // Flush advertising and narrow uplights stay inside the player clearance.
  const angle=w>d?Math.PI:-half,length=Math.max(w,d),depth=Math.min(w,d);
  for(const side of [-1,1]){
    const yaw=angle+(side===1?0:Math.PI),nx=Math.sin(yaw),nz=Math.cos(yaw);
    const panel=(id,y,width,height)=>{
      trim.box(ink,x+nx*(depth/2+.06),y,z+nz*(depth/2+.06),width+.12,height+.12,.08,0,yaw);
      face(id,x+nx*(depth/2+.112),y,z+nz*(depth/2+.112),width,height,yaw);
    };
    panel(i%3===1?'poster':'map',1.36,1.53,1.46);
    if(length>3.65)panel(i%2?0:3,3.13,3.2,.77);
    for(const end of [-1,1]){
      const a=x+nx*(depth*.5+.037)+nz*end*(length*.5-.19);
      const c=z+nz*(depth*.5+.037)-nx*end*(length*.5-.19);
      trim.box(brass,a,1.37,c,.093,2.6,.083,0,yaw);
      lit.box(warm,a+nx*.05,1.46,c+nz*.05,.047,1.72,.025,0,yaw);
    }
  }
}

function perimeter(models){
  const {tile,trim,lit,face}=models;
  for(const [i,b] of HALL.outer.entries()){
    if(i===2||i===3)continue;
    // Some long boundary boxes overlap at their ends. Draw a continuous
    // narrow strip only on exposed faces, never a second coplanar plate.
    const {x,w,d,h,z}=b;
    tile.box(z>35?0xc8ae93:0xd0d9d5,x,h/2,z,w,h,d);
    const s=z<26?1:-1;
    if(w<=d)continue;
    for(const [y,ht,tone] of [[.17,.34,ink],[2.45,.4,z>35?clay:green],[2.74,.062,brass]]){
      trim.box(tone,x,y,z+s*d/2,w-.03,ht,.056);
    }
  }
  tile.box(0xc2cec8,116.15,2.7,26,.3,5.4,52);
  for(const [x,z,w] of [[30,6,16],[56,6,16],[97.5,6,13]]){
    trim.box(ink,x,1.61,z+.058,w-1,2.6,.09);
    for(const side of [-1,1])face('poster',x+w*.31*side,1.62,z+.129,2.83,2.33);
    face(24,x,1.62,z+.129,3.82,2.33);
    lit.box(warm,x,2.97,z+.1,w-1,.081,.19);
  }
  for(const z of [15,24,33,42]){
    trim.box(ink,115.91,1.75,z,.17,2.21,4.06);
    face(27,115.81,1.75,z,3.9,2.07,-half);
  }
}

// Local +X follows the long side, +Z is the visible face of a kiosk.
function mount({x,z,w,d},m){
  const turn=w<d,angle=turn?-half:0;
  const at=(u,y,v)=>[x+(turn?-v:u),y,z+(turn?u:v)];
  return {
    l:Math.max(w,d),t:Math.min(w,d)/2,
    box:(part,tint,u,y,v,a,b,c,tilt=0)=>m[part].box(tint,...at(u,y,v),turn?c:a,b,turn?a:c,turn?0:tilt,0,turn?tilt:0),
    face:(key,u,y,v,a,b,s=1)=>m.face(key,...at(u,y,v),a,b,angle+(s<0?Math.PI:0)),
  };
}

function gates(m,b){
  const {l,t,box}=mount(b,m);
  box('body',graphite,0,b.h/2,0,l-.14,b.h-.2,2*t-.07);
  box('trim',steel,0,b.h-.13,0,l,.26,2*t);
  box('trim',ink,0,b.h+.002,0,l-.17,.035,2*t-.18);
  box('trim',ink,0,.09,0,l,.18,2*t);
  for(const s of [-1,1]){
    box('trim',steel,s*(l/2-.044),.51,0,.085,.7,2*t-.12);
    box('lit',s<0?0x65ecc8:0xf59254,s*(l/2+.009),b.h-.13,0,.022,.082,t*1.23);
    box('trim',graphite,s*(l/2-.28),b.h+.019,0,.31,.035,.39);
    box('lit',0x60d3cc,s*(l/2-.28),b.h+.041,0,.2,.015,.25);
    box('trim',green,0,.73,s*(t-.025),l-.31,.19,.04);
  }
}

function benches(m,b,plants){
  const {l,t,box}=mount(b,m);
  box('body',graphite,0,.08,0,l-.16,.16,2*t-.13);
  box('body',plants?0x676e70:0x81502c,0,.6,0,l,b.h-.17,2*t);
  box('trim',brass,0,b.h-.14,0,l+.018,.068,2*t+.018);
  box('trim',steel,0,b.h-.03,0,l+.053,.088,2*t+.053);
  if(plants){
    box('body',0x2f443c,0,b.h+.021,0,l-.21,.036,2*t-.2);
    for(let dx=.32;dx<l-.1;dx+=.25){
      const a=dx-l/2,h=.12+m.random()*.35;
      for(const s of [-1,1]){
        box('body',s<0?0x4b7562:0x72905f,a,b.h+.03,s*.34*t,.24,h,.26,s*.6);
      }
    }
  }else for(const s of [-1,1]){
    for(let i=0;i<4;i++)box('trim',0xb9855c,0,.28+i*.19,s*(t+.012),l-.08,.146,.04);
  }
}

function ticketBooth(m,b,i){
  const {l,t,box,face}=mount(b,m);
  const machines=i===10,n=Math.max(2,Math.floor(l/(machines?1.45:2.11)));
  box('body',ink,0,b.h*.5,0,l,b.h,2*t);
  box('trim',brass,0,b.h-.04,0,l+.13,.085,2*t+.13);
  for(const s of [-1,1]){
    const v=s*(t+.027),span=(l-.28)/n;
    box('trim',steel,0,.17,v,l,.34,.046);
    if(!machines){
      box('body',green,0,.62,v,l-.035,.53,.042);
      box('trim',steel,0,.925,s*(t+.055),l+.022,.08,.17);
      box('lit',warm,0,2.16,v,l-.16,.055,.14);
    }
    for(let j=0;j<n;j++){
      const x=(j-(n-1)/2)*span;
      face(machines?'machine':'ticket',x,machines?1.09:1.55,v,span-.085,machines?1.46:1.155,s);
      box('trim',steel,x+span*.5,1.33,v,.042,1.58,.08);
    }
    face(4,0,b.h-.264,v,1.83,.395,s);
  }
  for(const sign of [-1,1]){
    m.face(i===10?'map':'poster',b.x+sign*(l/2+.017),1.37,b.z,b.d-.16,1.77,sign*half);
  }
}

function clocks({trim,lit,face}){
  const x=73.5,z=21.5;
  trim.box(ink,x,3.58,z,1.73,1.73,1.73);
  for(const yaw of [0,half,Math.PI,-half]){
    const nx=Math.sin(yaw),nz=Math.cos(yaw);
    face('clock',x+nx*.879,3.58,z+nz*.879,1.66,1.66,yaw);
  }
  for(const y of [2.71,4.46]){
    trim.box(brass,x,y,z,1.91,.11,1.91);
    lit.box(amber,x,y+.068,z,1.79,.033,1.79);
  }
  trim.tube(brass,x,4.89,z,.17,.76,.17);
}

function shop(m,b,num,wall=false){
  const {l,t,box,face}=mount(b,m),tone=[clay,green,0x344e68,0x923434][num%4];
  if(!wall){
    box('body',tone,0,b.h/2,0,l,b.h,2*t);
    box('trim',ink,0,.14,0,l+.08,.28,2*t+.08);
    box('trim',brass,0,b.h-.065,0,l+.16,.113,2*t+.16);
  }
  const count=Math.max(1,Math.round(l/4.7)),span=l/count;
  for(const s of (wall?[-1]:[-1,1])){
    const v=s*(t+.057);
    for(let j=0;j<count;j++){
      const pos=(j-(count-1)/2)*span,style=(num+j)%6;
      const open=!wall&&j%2===0&&s===(num%2?-1:1);
      face(open?'cafe':'shutter',pos,1.23,v,span-.18,1.83,s);
      box('trim',graphite,pos,2.405,v,span-.135,.48,.18);
      face(16+style,pos,2.407,s*(t+.16),Math.min(2.45,span-.23),.445,s);
      for(const end of [-1,1])box('trim',steel,pos+end*(span/2-.074),1.24,v,.1,2.04,.118);
      if(open){
        box('trim',steel,pos,.86,s*(t+.111),span-.05,.094,.27);
        box('body',0x875137,pos,.49,s*(t+.05),span-.12,.7,.15);
        box('lit',amber,pos,.735,s*(t+.134),span-.2,.03,.015);
      }
      // Low ridged awnings over the pedestrian side, clear of the door frames.
      if(wall){
        for(let k=0;k<9;k++)box('body',k%2?ivory:tone,pos+(k-4)*span/9,2.81,s*(t+.56),span/9,.067,1.18,s*.23);
        box('lit',warm,pos,2.668,s*(t+1.09),span-.07,.063,.048);
      }
    }
  }
}

function marketLights({lit,trim}){
  for(const [x0,x1,z] of [[24,94,39],[32,86,45.6]]){
    trim.box(ink,(x0+x1)/2,4.1,z,x1-x0,.04,.04);
    for(let x=x0,i=0;x<x1;x+=3.5,i++){
      if(Math.abs(x-28)<2.5||Math.abs(x-82)<2.5||z>43&&x>68&&x<72)continue;
      const y=3.51+Math.sin(i*1.25)*.16;
      trim.box(ink,x,(y+4.1)/2,z,.032,4.1-y,.032);
      lit.ball(i%3?0xf96733:warm,x,y,z,.225,.32,.225);
      for(const s of [-1,1])trim.tube(0x592511,x,y+s*.288,z,.11,.069,.11);
      lit.box(0xffaa4e,x,y-.408,z,.025,.174,.025);
    }
  }
}

export function buildMetroHall(group,materials){
  // Five opaque batches for the entire upper level. No per-fixture light,
  // per-frame canvas draw, dynamic shadow caster or separate material per sign.
  let seed=23768;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const atlas=artwork(random);
  const m={body:new Model(),trim:new Model(),lit:new Model(),tile:new Model(),face:atlas.face,random};
  const hall=new T.Group();hall.position.y=UPPER;group.add(hall);
  vaults(m);plaza(m);perimeter(m);
  for(const [i,b] of HALL.hard.entries()){
    if([24,25,26,30].includes(i))shop(m,b,i%6);
    else if([10,11,15].includes(i))ticketBooth(m,b,i);
    else if(b.h<1.4)benches(m,b,i===2||i===3);
    else if(b.h===2){
      m.body.box(graphite,b.x,1,b.z,b.w,2,b.d);
      for(const sign of [-1,1])m.face(24+i,b.x,1,b.z+sign*(b.d/2+.028),3.25,1.62,sign>0?0:Math.PI);
    }else pier(m,b,i);
  }
  for(const [i,b] of HALL.minor.entries()){
    if(i<3)benches(m,b,true);
    else gates(m,b);
  }
  for(const i of [7,8,9])shop(m,HALL.outer[i],i-7,true);
  wayfinding(m);clocks(m);marketLights(m);
  ceramics(hall,m.tile,random);
  batch(hall,'回声站 · 雨棚与拱顶',m.body.geometry(),materials.matte);
  batch(hall,'回声站 · 闸机与金属件',m.trim.geometry(),materials.metal);
  batch(hall,'回声站 · 站厅灯具',m.lit.geometry(),materials.lit);
  atlas.finish(hall);
}
