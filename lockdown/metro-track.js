// Echo Station, B2. Both passenger platforms and the old local train are
// stationary. Only the express on the fenced-off through line is animated.
import { Model } from './model.js';
import { PLATFORM, TRAIN, EXPRESS_WALLS, DOOR_LINTELS, ROUTES, UPPER } from './metro.js';

const T=globalThis.THREE,half=Math.PI*.5;
const both=[-1,1],yaw=s=>s>0?0:Math.PI;
const ink=0x14212d,black=0x0d161e,steel=0x596d78,rail=0x93a7ae,silver=0xc1d0d2,ivory=0xe5e9e5;
const green=0x007772,mint=0x43c9ae,amber=0xf2ad32,scarlet=0xb94224,indigo=0x234d65;
const cool=0xd7f7ff,warm=0xffe5a8;

function batch(group,name,geometry,material){
  const mesh=new T.Mesh(geometry,material);
  mesh.name=name;
  mesh.matrixAutoUpdate=false;
  group.add(mesh);
  return mesh;
}

function texture(canvas){
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

// One print run for every overhead sign, transfer map, destination display
// and enamel plaque. The margin around each image prevents mipmap bleed.
function printing(group){
  const sheet=document.createElement('canvas'),w=512,h=144,pad=8;
  sheet.width=2*w;sheet.height=8*h;
  const ctx=sheet.getContext('2d');
  const dark='#0b202d',chalk='#e8f4f0',jade='#41dfc2',yellow='#ffbd49';
  function box(x,y,width,height,fill){
    ctx.fillStyle=fill;ctx.fillRect(x,y,width,height);
  }
  function panel(i,bg=dark){
    ctx.setTransform(1,0,0,1,i%2*w,Math.floor(i/2)*h);
    box(0,0,w,h,bg);
  }
  function text(msg,x,y,size,tint,max=w-x-18){
    ctx.fillStyle=tint;
    ctx.font='bold '+size+'px "PingFang SC","Microsoft YaHei",Arial,sans-serif';
    ctx.fillText(msg,x,y,max);
  }
  function ring(x,y,r,color,thickness){
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.strokeStyle=color;ctx.lineWidth=thickness;ctx.stroke();
  }
  for(const [i,title,sub] of [[0,'回 声 站','ECHO STATION'],[1,'北检修库','NORTH DEPOT'],[2,'站厅　↑','CONCOURSE'],[3,'老线站台','LOCAL TRAINS']]){
    panel(i);
    ring(74,72,43,jade,8);text('04',50,86,41,chalk);
    text(title,148,78,59,chalk);text(sub,150,117,25,jade);
    box(423,9,68,126,'#1c4655');text('B2',432,85,38,chalk);
  }
  panel(4);
  box(12,10,109,124,yellow);text('»',40,102,101,dark);
  text('快车通过',148,76,54,yellow);text('EXPRESS   /   08',150,117,26,chalk);
  panel(5,'#102027');
  text('停 运',30,97,69,yellow);text('NOT IN',270,61,31,yellow);text('SERVICE',270,101,31,yellow);
  for(let x=8;x<504;x+=5)box(x,10,1,123,'#0b151961');
  for(let y=9;y<136;y+=5)box(10,y,492,1,'#0b151964');
  panel(6,'#e1eae4');
  box(8,9,496,34,'#006961');text('04  海岸线     COASTAL LINE',20,36,22,chalk);
  box(20,73,w-40,7,'#007671');
  for(const [i,stop] of ['中心大厦','西堤','旧港','回声站','潮汐港','船坞'].entries()){
    const x=53+81*i;
    ring(x,76,10,i===3?'#db4129':dark,5);
    text(stop,x-30,117,18,i===3?'#b32c17':dark,70);
  }
  panel(7,'#005b51');
  text('↑',23,105,92,chalk);text('安全出口',132,74,49,chalk);text('EMERGENCY EXIT',134,114,24,chalk);
  panel(8,yellow);
  text('⚠',22,103,82,dark);text('高压危险',145,73,49,dark);text('HIGH VOLTAGE',147,111,23,dark);
  panel(9,'#273946');
  for(let i=0;i<9;i++){
    ctx.save();ctx.translate(6+64*i,8);ctx.transform(1,0,-.45,1,0,0);box(0,0,32,128,yellow);ctx.restore();
  }
  for(let i=0;i<3;i++){
    panel(10+i,'#00625d');
    text('0'+(i+1),25,107,95,chalk);box(157,27,4,88,jade);
    text('海 岸 线',189,71,43,chalk);text('COASTAL   /   04',191,112,24,chalk);
  }
  panel(13,'#e4eae6');
  text('回声站',30,80,59,dark);text('ECHO STATION',32,118,23,'#166359');
  box(291,26,5,92,'#01685a');text('04',333,105,94,'#00645c');
  panel(14,'#253c4b');
  const sky=ctx.createLinearGradient(0,10,0,134);
  sky.addColorStop(0,'#cd7880');sky.addColorStop(.78,'#f4c98b');sky.addColorStop(1,'#1e6377');
  box(253,8,252,128,sky);
  ctx.fillStyle='#fff1b2';ctx.beginPath();ctx.arc(433,70,34,0,Math.PI*2);ctx.fill();
  for(let k=0;k<4;k++)box(298+17*k,107-10*k,171-36*k,10,dark);
  box(346,65,17,14,dark);box(293,118,195,3,chalk);
  text('星 澜 号',24,74,43,chalk);text('A U R O R A',27,112,22,yellow);
  panel(15,dark);
  text('站 台',26,84,61,chalk);text('PLATFORM',30,117,22,jade);
  text('B2',310,107,105,jade);

  const pos=[],uv=[],idx=[];
  function sign(i,x,y,z,width,height,angle=0){
    const c=Math.cos(angle),s=Math.sin(angle),n=pos.length/3;
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
      const dx=(u-.5)*width;
      pos.push(x+c*dx,y+(v-.5)*height,z-s*dx);
      uv.push((i%2+(pad+u*(w-2*pad))/w)/2,1-(Math.floor(i/2)+(pad+(1-v)*(h-2*pad))/h)/8);
    }
    idx.push(n,n+1,n+2,n,n+2,n+3);
  }
  function finish(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);
    batch(group,'B2 · 站名、方向与线路图',g,new T.MeshBasicMaterial({map:texture(sheet)}));
  }
  return {sign,finish};
}

// Rectangular glazed ceramic tiles, bevels and dark grout. Project in metres
// so the coursing stays straight across the whole platform and its niches.
function ceramic(group,model){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#66727d';ctx.fillRect(0,0,512,512);
  for(let row=0;row<16;row++)for(let col=-1;col<8;col++){
    const x=col*64+row%2*32,y=row*32;
    const value=211+(row*43+col*71+row*col*13)%24;
    ctx.fillStyle='rgb('+value+','+(value+3)+','+(value+4)+')';ctx.fillRect(x+1,y+1,62,30);
    ctx.fillStyle='#ffffff8c';ctx.fillRect(x+2,y+2,60,2);
    ctx.fillStyle='#28383c40';ctx.fillRect(x+2,y+28,60,3);
  }
  const map=texture(canvas);map.wrapS=map.wrapT=T.RepeatWrapping;
  const g=model.geometry(),{position:p,normal:n,uv}=g.attributes;
  for(let i=0;i<p.count;i++){
    uv.setXY(i,(Math.abs(n.getX(i))>.5?p.getZ(i):p.getX(i))/2.56,
      (Math.abs(n.getY(i))>.5?p.getZ(i):p.getY(i))/2.56);
  }
  batch(group,'B2 · 釉面砖',g,new T.MeshStandardMaterial({vertexColors:true,map,metalness:.09,roughness:.51}));
}

// Bolt-on details use local X along the longest face of the obstacle.
function frame(b){
  const turned=b.d>b.w;
  const at=(x,y,z)=>[b.x+(turned?z:x),y,b.z+(turned?-x:z)];
  const box=(model,color,x,y,z,w,h,d)=>model.box(color,...at(x,y,z),w,h,d,0,turned?half:0);
  const face=s=>yaw(s)+(turned?half:0);
  return {at,box,face,l:Math.max(b.w,b.d),d:Math.min(b.w,b.d)};
}

function furniture({matte,metal,tiles,lit,detail,sign},b,i){
  const {at,box,l,d,face}=frame(b),h=b.h;
  const high=h>3.5,low=h<1.6;
  const service=b.z<8||b.x>85;
  if(high){
    box(tiles,service?0x98aeae:0xd4dcd7,0,h/2,0,l,h,d);
    box(metal,ink,0,.145,0,l+.055,.29,d+.055);
    box(matte,service?indigo:green,0,2.35,0,l+.039,.43,d+.039);
    box(metal,silver,0,2.07,0,l+.058,.059,d+.058);
    box(metal,steel,0,h-.18,0,l+.049,.36,d+.049);
    for(const s of both){
      box(metal,steel,s*(l*.5-.055),1.79,0,.13,3.58,d+.081);
      if(l<2.7)continue;
      const span=Math.min(3.45,l-.58);
      const board=service?1:i%3===1?14:13;
      box(metal,ink,0,1.42,s*(d*.5+.033),span+.077,.87,.082);
      sign(board,...at(0,1.42,s*(d*.5+.081)),span,.8,face(s));
      box(lit,cool,0,1.9,s*(d*.5+.071),span,.045,.068);
    }
    return;
  }
  // Low cable trunks and tall switchboards share the same box collision.
  const body=low?[0x536979,0x4e7571,0x806a46][i%3]:0x91a5ad;
  box(metal,body,0,h*.5,0,l,h,d);
  box(matte,ink,0,.085,0,l+.025,.17,d+.025);
  box(metal,low?steel:silver,0,h-.056,0,l+.047,.116,d+.047);
  const count=Math.max(1,Math.round(l/(low?1.65:1.15))),panel=l/count;
  for(const s of both){
    const z=s*(d/2+.02);
    for(let j=0;j<count;j++){
      const x=(j-(count-1)*.5)*panel;
      box(metal,ink,x,h/2,z,panel-.054,h-.39,.05);
      box(metal,body,x,h/2,z+s*.023,panel-.098,h-.445,.041);
      if(low){
        box(detail,ink,x,h-.39,z+s*.054,panel*.26,.092,.054);
        box(detail,silver,x,h-.371,z+s*.083,panel*.18,.03,.03);
      }else{
        for(let k=0;k<5;k++)box(detail,steel,x,.37+k*.059,z+s*.053,panel*.71,.025,.024);
        box(detail,steel,x+panel*.33,h*.55,z+s*.077,.035,.247,.066);
        if(j===0)sign(8,...at(x,h*.67,z+s*.052),panel*.56,.165,face(s));
        else box(lit,mint,x,h-.37,z+s*.042,.1,.04,.022);
      }
    }
    box(metal,low?amber:ink,s*(l/2-.09),h*.5,0,.087,h+.013,d+.059);
    if(d>1.14)sign(9,...at(s*(l/2+.018),.39,0),Math.min(d*.7,1),.15,face(s)+half);
  }
}

function station(models){
  const {matte,tiles,metal,lit,detail,sign}=models;
  // End walls close the west and east map edges left open by the stair plan.
  for(const x of [-.13,116.13]){
    tiles.box(0xbfc9cb,x,1.98,17,.26,3.96,34);
    metal.box(steel,x,.2,17,.31,.4,34);
    matte.box(green,x,2.25,17,.3,.41,34);
    const s=x<0?1:-1;
    for(const z of [6,16,26]){
      metal.box(ink,x+s*.151,1.5,z,.076,.95,3.3);
      sign(z===16?0:7,x+s*.196,1.5,z,3.21,.85,s*half);
    }
  }
  for(const b of PLATFORM.outer){
    tiles.box(0xc4d2d4,b.x,b.h/2,b.z,b.w,b.h,b.d);
    metal.box(ink,b.x,.18,b.z,b.w+.054,.36,b.d+.054);
    matte.box(indigo,b.x,2.32,b.z,b.w+.026,.38,b.d+.026);
    metal.box(steel,b.x,3.74,b.z,b.w+.17,.42,b.d+.17);
  }
  for(const [x,z,i] of [[6,1,3],[25,1,13],[36,3,6],[53,1,14],[61,3,7],[77,1,1],[93,1,14],[111,3,0]]){
    metal.box(steel,x,1.45,z+.043,3.6,1,.1);
    sign(i,x,1.45,z+.1,3.51,.9);
  }
  for(const [x,i] of [[21,4],[45,0],[65,14],[84,4]]){
    metal.box(steel,x,1.55,51.46,3.55,1,.1);
    sign(i,x,1.55,51.4,3.48,.91,Math.PI);
  }
  for(const [i,b] of [...PLATFORM.hard,...PLATFORM.minor].entries())furniture(models,b,i);
  for(const b of DOOR_LINTELS){
    if(b.y>=UPPER)continue;
    const {box,l,d,at,face}=frame(b);
    box(metal,ink,0,b.y+b.h/2,0,l,b.h,d);
    for(const s of both){
      box(metal,steel,s*(l/2-.046),b.y/2,0,.092,b.y,d);
      box(metal,amber,s*(l/2-.046),.44,0,.098,.11,d+.028);
      box(lit,mint,0,b.y+.056,s*d/2,l*.75,.036,.035);
      sign(b.x<80?1:3,...at(0,b.y+.201,s*(d/2+.008)),1.05,.239,face(s));
    }
  }

  // A vault of shallow curved segments over the old line. Leave the full
  // width of each stair opening clear, including headroom on the top steps.
  for(const [a,b] of [[0,10.9],[15.1,88.9],[93.1,116]]){
    const mid=(a+b)/2,span=b-a;
    for(let i=-6;i<6;i++){
      const p=i*.94,q=p+.94,low=3.871-.029*p*p,high=3.871-.029*q*q;
      const y=(low+high)*.5,z=15.5+(p+q)/2,d=Math.hypot(.94,high-low);
      const angle=-Math.atan2(high-low,.94);
      matte.box(0x75878b,mid,y,z,span,.121,d+.013,angle);
      const bays=Math.ceil(span/5.7);
      for(let j=0;j<=bays;j++){
        const x=a+.08+(span-.16)*j/bays;
        metal.box(steel,x,y-.088,z,.174,.17,d+.033,angle);
      }
    }
    for(const s of both){
      const z=15.5+s*5.55;
      metal.box(ink,mid,2.87,z,span,.15,.34);
      metal.box(steel,mid,3.42,15.5+s*3.07,span,.106,.38);
      lit.box(cool,mid,3.358,15.5+s*3.07,span-.094,.038,.21);
      lit.box(mint,mid,2.802,z,span-.094,.036,.064);
    }
  }
  // Suspended twin tubes and service trunking flank the vaulted train shed.
  for(const z of [5,22.8,31.75,44.5]){
    const start=z>39?18:0,finish=z>39?93:116;
    for(let x=start+3;x<finish-2;x+=6){
      if(ROUTES.some(r=>x+2.95>r.x1&&x-2.95<r.x2&&z>r.z1-.75&&z<r.z2+.75))continue;
      metal.box(steel,x,3.81,z,5.96,.21,.46);
      metal.box(ink,x,3.659,z,4.65,.1,.54);
      for(const s of both)lit.box(z===5?warm:cool,x,3.592,z+s*.115,4.4,.054,.123);
      detail.box(black,x,3.61,z-.55,5.96,.17,.17);
      detail.box(rail,x,3.662,z-.55,.096,.39,.225);
    }
  }
  for(const [x,z,i] of [[17.4,18.85,0],[26,11.7,3],[46.5,11.7,0],[56,18.85,2],
    [73,19.2,0],[83.5,14.8,1],[99.5,14.5,3],[22,30,2],[58,31,4],[50,41.5,4],[64,46.5,7]]){
    const h=z>21?3.1:2.57;
    metal.box(ink,x,h,z,.111,.75,2.85);
    for(const s of both){
      sign(i,x+s*.065,h,z,2.735,.649,s*half);
      metal.box(steel,x,(h+4)*.5,z+s, .033,4-h,.033);
    }
    metal.box(i===4?amber:mint,x,h-.386,z,.117,.043,2.84);
  }
}

function seat({matte,metal,detail},b){
  const side=b.z<15.5?-1:1;
  if(b.h<1){
    matte.box(ink,b.x,.25,b.z,b.w,.36,b.d);
    for(let i=-2;i<=2;i++){
      matte.box(indigo,b.x+i*.59,.467,b.z,.57,.107,.51);
      matte.box(green,b.x+i*.59,.72,b.z+side*.18,.57,.48,.085,side*.12);
    }
  }else{
    // High-backed seats face in both directions at each carriage partition.
    matte.box(ink,b.x,.236,b.z,b.w,.46,b.d);
    metal.box(steel,b.x,.88,b.z,.15,.86,b.d);
    for(const s of both)for(let j=-1;j<=1;j++){
      const z=b.z+j*.659;
      matte.box(indigo,b.x+s*.405,.483,z,.68,.12,.632);
      matte.box(green,b.x+s*.15,.898,z,.115,.8,.629,0,0,s*.122);
      detail.box(silver,b.x+s*.126,1.18,z,.134,.038,.327);
    }
    metal.box(rail,b.x,1.312,b.z,.197,.049,b.d);
  }
}

function carriageEnds({metal,lit,detail,sign}){
  for(const s of both){
    const front=s<0,x=front?20:71;
    const fascia=(m,color,offset,y,z,w,h,d)=>m.box(color,x+s*offset,y,15.5+z,w,h,d);
    fascia(metal,ink,.012,1.95,0,.1,2.03,4.73);
    fascia(metal,green,.031,.64,0,.14,.6,4.76);
    fascia(metal,steel,.04,.213,0,.155,.235,4.76);
    fascia(metal,black,.13,.24,0,.136,.245,.78);
    for(const side of both){
      fascia(metal,0x264557,.068,1.737,side*1.045,.057,1.235,1.97);
      fascia(metal,0x385d6a,.102,2.135,side*1.045,.025,.25,1.97);
      fascia(metal,black,.1,.696,side*1.69,.093,.36,.826);
      for(const offset of [1.53,1.848]){
        const z=15.5+side*offset;
        metal.tube(silver,x+s*.15,.694,z,.148,.045,.148,0,0,half);
        lit.tube(front?warm:0xff4931,x+s*.18,.694,z,.105,.038,.105,0,0,half);
      }
      detail.box(ink,x+s*.13,1.448,15.5+side*.9,.03,.029,1.43,side*.145);
      detail.box(ink,x+s*.12,1.276,15.5+side*.52,.025,.034,.98,-side*.706);
      fascia(metal,ivory,.038,1.752,side*2.324,.1,1.59,.17);
      fascia(lit,front?cool:0xf94433,.094,1.476,side*2.315,.035,.81,.049);
    }
    sign(5,x+s*.08,2.637,15.5,1.96,.49,s*half);
    const inner=x-s*.5;
    metal.box(steel,inner,1.3,15.5,.06,2.6,1.58);
    sign(6,inner-s*.043,1.52,15.5,1.48,.46,-s*half);
    for(const side of both)metal.box(ink,inner,1.31,15.5+side*.81,.08,2.62,.042);
  }
}

function localTrain(models){
  const {metal,matte,lit,detail,sign}=models;
  for(const b of TRAIN){
    if(b.kind==='car-seat')seat(models,b);
    else metal.box(b.kind==='car-roof'?silver:ivory,b.x,b.y+b.h/2,b.z,b.w,b.h,b.d);
  }
  carriageEnds(models);
  matte.box(0x36475a,45.5,.005,15.5,50,.01,3.99);
  for(const s of both){
    const z=15.5+s*2.5;
    metal.box(steel,45.5,2.971,z,50.98,.39,.06);
    matte.box(green,45.5,2.72,z,50.98,.287,.05);
    lit.box(mint,45.5,2.48,z,50.98,.036,.04);
    matte.box(amber,45.5,.007,z+s*.71,51.04,.014,.24);
    matte.box(ink,45.5,.006,z+s*.93,51.05,.012,.054);
    for(let x=20;x<71;x+=.6)detail.box(0xffce57,x,.014,z+s*.706,.36,.006,.092);
    metal.box(ink,45.5,2.801,15.5+s*1.29,49.94,.111,.31);
    metal.box(rail,45.5,2.47,15.5+s*1.14,49.99,.048,.049);
    for(let x=21;x<70;x+=2.08){
      detail.box(steel,x,2.65,15.5+s*1.14,.045,.398,.052);
      for(const k of both){
        const gripX=x+k*.52;
        detail.box(ink,gripX,2.358,15.5+s*1.14,.061,.24,.034);
        for(const j of both)detail.box(amber,gripX+j*.046,2.173,15.5+s*1.14,.023,.175,.033,0,0,j*.54);
        detail.box(amber,gripX,2.101,15.5+s*1.14,.174,.028,.033);
      }
    }
    for(const [i,x] of [20,37,54].entries()){
      const inner=z-s*.5;
      lit.box(cool,x+8.5,2.739,15.5+s*1.29,16.58,.041,.18);
      for(const [pos,w] of [[1,2],[8,6],[15.5,3]]){
        metal.box(ink,x+pos,.19,z,w-.02,.354,.044);
        matte.box(green,x+pos,.757,z,w-.013,.376,.038);
        matte.box(mint,x+pos,.47,z,w-.036,.082,.045);
        metal.box(steel,x+pos,.17,inner,w-.013,.303,.029);
      }
      sign(10+i,x+1,1.62,z+s*.021,1.58,.464,yaw(s));
      sign(10+i,x+1,1.62,inner-s*.027,1.46,.42,yaw(-s));
      for(const [offset,w] of [[8,5.2],[15.4,2]]){
        const wx=x+offset;
        for(const face of [z,inner]){
          for(const y of [1.125,2.05])metal.box(ink,wx,y,face,w+.22,.082,.09);
          for(const end of both)metal.box(ink,wx+end*w/2,1.587,face,.073,.951,.089);
        }
        // Keep the full window aperture clear to match projectile traces.
        detail.box(rail,wx,1.11,z-s*.25,w,.053,.632);
      }
      for(const offset of [3.5,12.5]){
        const door=x+offset;
        for(const k of both){
          const post=door+k*1.53;
          metal.box(black,post,1.19,z-s*.25,.095,2.38,.613);
          detail.box(amber,post,1.32,z-s*.25,.112,1.31,.635);
          lit.box(warm,post,2.31,z+s*.068,.079,.084,.067);
        }
        metal.box(rail,door,.008,z-s*.19,2.946,.016,.749);
        metal.box(ink,door,2.367,z-s*.25,3.07,.116,.631);
        sign(6,door,2.608,inner-s*.018,2.1,.377,yaw(-s));
        lit.box(warm,door,2.412,z+s*.064,2.778,.036,.043);
        detail.box(amber,door,.011,inner-s*.11,2.98,.01,.104);
      }
      if(!i)continue;
      metal.box(ink,x,1.14,z-s*.25,.296,2.264,.573);
      for(const k of both)detail.box(rail,x+k*.085,1.195,z-s*.25,.051,2.355,.603);
      metal.box(steel,x,2.484,15.5+s*1.42,.192,.729,1.237);
      metal.box(rail,x,1.138,15.5+s*1.9,.063,2.263,.071);
    }
  }
  for(const x of [37,54]){
    metal.box(ink,x,2.75,15.5,.36,.229,4);
    metal.box(steel,x,.012,15.5,.39,.012,4);
  }
}

function expressLine({matte,metal,tiles,detail,lit,sign}){
  matte.box(black,58,-.59,36.5,116,.164,5.05);
  for(let x=.32;x<116;x+=.68)metal.box(steel,x,-.43,36.5,.224,.171,2.68);
  for(const s of both){
    const z=36.5+s*2.5;
    metal.box(ink,58,-.261,z,116,.576,.484);
    metal.box(steel,58,-.288,36.5+s*.81,116,.207,.17);
    metal.box(silver,58,-.18,36.5+s*.81,116,.033,.181);
    matte.box(amber,58,.007,z+s*.451,115.9,.014,.268);
    matte.box(black,58,.006,z+s*.661,115.9,.012,.086);
    for(let k=0;k<20;k++){
      const x=2.65+k*5.79;
      metal.box(ink,x,3.827,36.5+s*1.15,5.69,.179,.39);
      lit.box(warm,x,3.723,36.5+s*1.15,3.02,.057,.194);
    }
  }
  for(const {kind,x,y,z,w,h,d} of EXPRESS_WALLS){
    const s=z<36.5?-1:1,front=z+s*d*.5;
    tiles.box(0x849daa,x,y+h/2,z,w,h,d);
    if(kind==='track-wall'){
      const n=Math.ceil(w/5.6);
      for(let i=0;i<n;i++){
        const px=x+((i+.5)/n-.5)*w;
        metal.box(ink,px,1.81,front,.991*w/n,2.525,.083);
        metal.box(0x314251,px,1.765,front+s*.046,.974*w/n,2.37,.047);
        matte.box(amber,px,.975,front+s*.073,.976*w/n,.17,.022);
        if(i%2===0){
          sign(i%4?4:14,px,1.897,front+s*.079,3.22,.84,yaw(s));
        }else for(let j=0;j<8;j++)detail.box(steel,px,1.43+.149*j,front+s*.079,.826*w/n,.069,.05);
      }
    }else if(kind==='track-sill'){
      metal.box(ink,x,.964,z,w,.092,.34);
      matte.box(amber,x,.817,z,w,.16,.273);
      for(const side of both){
        const px=x+side*(w*.5-.037);
        metal.box(steel,px,1.892,z,.126,2.15,.377);
        lit.box(amber,px,1.875,front+s*.074,.069,1.59,.028);
      }
      for(let j=0;j<Math.round(w/.57);j++)detail.box(ink,x-w/2+.32+j*.56,.822,front+s*.023,.237,.139,.023,0,0,.29);
    }else{
      metal.box(ink,x,2.953,z,w,.281,d+.084);
      sign(4,x,3.514,front+s*.021,2.491,.621,yaw(s));
    }
  }
}

export function buildMetroTrack(group,materials){
  const models={matte:new Model(),metal:new Model(),detail:new Model(),lit:new Model(),tiles:new Model(),...printing(group)};
  station(models);
  localTrain(models);
  expressLine(models);
  models.finish();
  ceramic(group,models.tiles);
  batch(group,'B2 · 隧道与车站',models.matte.geometry(),materials.matte);
  batch(group,'B2 · 车辆、轨道与站台',models.metal.geometry(),materials.metal);
  batch(group,'B2 · 车灯与站台照明',models.lit.geometry(),materials.lit);
  const detail=batch(group,'B2 · 扶手与机械零件',models.detail.geometry(),materials.metal);
  detail.layers.set(1);
  group.userData.trackDetail=detail;
}

// Four bodies baked once in train-local coordinates. The express never
// changes the walking mesh. Its 80 x 3.5 metre silhouette follows one box.
export function buildExpressTrain(materials){
  const group=new T.Group(),shell=new Model(),lit=new Model();
  group.name='08 · 过站快车';
  shell.box(black,0,1.617,0,79.54,3.212,3.23);
  for(const x of [-30,-10,10,30]){
    shell.box(ivory,x,1.811,0,19.679,3.287,3.427);
    shell.box(steel,x,3.411,0,19.516,.172,2.783);
    for(const s of both){
      const z=s*1.706;
      shell.box(ink,x,2.03,z,19.629,1.646,.057);
      shell.box(scarlet,x,1.075,z,19.631,.35,.042);
      shell.box(steel,x,.36,z,19.64,.36,.059);
      lit.box(amber,x,2.957,z,19.56,.071,.06);
      for(let j=0;j<10;j++){
        const px=x+(j-4.5)*1.921;
        if(j===1||j===8){
          shell.box(steel,px,1.681,z,1.79,2.852,.076);
          for(const k of both){
            shell.box(ink,px+k*.448,2.031,z+s*.033,.664,.901,.019);
            lit.box(warm,px+k*.448,2.283,z+s*.039,.543,.23,.009);
          }
          shell.box(ink,px,1.66,z+s*.04,.046,2.775,.01);
        }else{
          const tint=j%3===0?0x586974:0x384d5e;
          shell.box(tint,px,2.07,z+s*.022,1.666,1.168,.033);
          lit.box(j%3?warm:cool,px,2.437,z+s*.04,1.565,.17,.006);
          shell.box(ink,px+.406,2.065,z+s*.041,.069,1.18,.005);
        }
      }
    }
  }
  for(const s of both){
    shell.box(ink,s*39.854,2.119,0,.174,1.963,3.393);
    shell.box(scarlet,s*39.867,.764,0,.178,.672,3.387);
    for(const k of both){
      shell.box(0x293c49,s*39.943,2.011,k*.78,.044,1.147,1.394);
      lit.box(s>0?cool:0xff2614,s*39.978,.885,k*1.188,.044,.232,.719);
    }
  }
  batch(group,'08 · 流线车身',shell.geometry(),materials.metal);
  batch(group,'08 · 车窗灯影',lit.geometry(),materials.lit);
  return group;
}
