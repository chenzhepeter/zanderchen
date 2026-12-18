// Echo Station · B2. The west tunnel opens onto a fixed, traversable train.
// All actionable openings and seat partitions are shared with the raycast model.
import { Model } from './model.js';
import { TRAIN, CARS } from './metro.js';

function sequence(seed=7183){
  return ()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
}

const T=globalThis.THREE,half=Math.PI*.5;
const both=[-1,1],yaw=s=>s>0?0:Math.PI;
const ink=0x14212d,black=0x0d161e,steel=0x51636a,rail=0x93a7ae,silver=0xa3b2ac,ivory=0xc0c2ad;
const green=0x226763,mint=0x508c83,amber=0xd59441,indigo=0x234d65;
const cool=0xb6e7ff,warm=0xffb66c;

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
  for(const [i,title,sub] of [[0,'回 声 站','ECHO STATION'],[1,'北台信号室','SIGNAL CONTROL'],[2,'站厅　↑','CONCOURSE'],[3,'应急通道','SERVICE ACCESS']]){
    panel(i);
    ring(74,72,43,jade,8);text('04',50,86,41,chalk);
    text(title,148,78,59,chalk,260);text(sub,150,117,25,jade,260);
    box(423,9,68,126,'#1c4655');text('B2',432,85,38,chalk);
  }
  panel(4);
  box(12,10,109,124,yellow);text('»',40,102,101,dark);
  text('严禁通行',148,76,54,yellow);text('NO ENTRY',150,117,26,chalk);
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
    text('回 声 站',189,71,43,chalk);text('ECHO   /   04',191,112,24,chalk);
  }

  for(const [n,label,sub] of [[13,'北站台','NORTH'],[14,'南站台','SOUTH'],[15,'应急道','SERVICE']]){
    panel(n);
    text(label,29,83,61,chalk);text(sub,30,116,25,jade);
    text('B2',307,107,103,n===15?yellow:jade);
  }
  // Abrasion and broken paint on old enamel, shared across all LODs.
  ctx.resetTransform();
  const rnd=sequence();
  for(let i=0;i<5800;i++)box(rnd()*sheet.width,rnd()*sheet.height,
    1+rnd()**5*17,rnd()*3,'#11131648');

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
    batch(group,'B2 · 站名、方向与线路图',g,new T.MeshBasicMaterial({map:texture(sheet),color:0xc1c5bc}));
  }
  return {sign,finish};
}

function seat({matte,metal,detail},b){
  const side=b.z<18.5?-1:1;
  if(b.h<1&&b.w>1){
    matte.box(ink,b.x,.25,b.z,b.w,.36,b.d);
    for(let i=-2;i<=2;i++){
      matte.box(indigo,b.x+i*.59,.467,b.z,.57,.107,.41);
      matte.box(green,b.x+i*.59,.72,b.z+side*.13,.57,.48,.085,side*.12);
    }
  }else if(b.w<1){
    // Both partitions sit against the wall of car 02, clear of the objective.
    const end=b.x<71?-1:1;
    metal.box(steel,b.x,b.h/2,b.z,b.w-.06,b.h,b.d);
    for(const z of [-.65,0,.65]){
      matte.box(indigo,b.x-end*.385,b.h*.42,b.z+z,.052,b.h*.82,.631);
      matte.box(green,b.x+end*.385,b.h*.52,b.z+z,.052,b.h*.9,.631);
      detail.box(ink,b.x+end*.39,b.h-.13,b.z+z,.087,.08,.36);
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
    const front=s<0,x=front?46:97;
    const fascia=(m,color,offset,y,z,w,h,d)=>m.box(color,x+s*offset,y,18.5+z,w,h,d);
    fascia(metal,ink,.012,1.95,0,.1,2.03,4.73);
    fascia(metal,green,.031,.64,0,.14,.6,4.76);
    fascia(metal,steel,.04,.213,0,.155,.235,4.76);
    fascia(metal,black,.13,.24,0,.136,.245,.78);
    for(const side of both){
      fascia(metal,0x264557,.068,1.737,side*1.045,.057,1.235,1.97);
      fascia(metal,0x385d6a,.102,2.135,side*1.045,.025,.25,1.97);
      fascia(metal,black,.1,.696,side*1.69,.093,.36,.826);
      for(const offset of [1.53,1.848]){
        const z=18.5+side*offset;
        metal.tube(silver,x+s*.15,.694,z,.148,.045,.148,0,0,half);
        if(offset===1.53||side===1)lit.tube(front?warm:0xff4931,x+s*.18,.694,z,.105,.038,.105,0,0,half);
      }
      detail.box(ink,x+s*.13,1.448,18.5+side*.9,.03,.029,1.43,side*.145);
      detail.box(ink,x+s*.12,1.276,18.5+side*.52,.025,.034,.98,-side*.706);
      fascia(metal,ivory,.038,1.752,side*2.324,.1,1.59,.17);
      fascia(lit,front?cool:0xf94433,.094,1.476,side*2.315,.035,.81,.049);
    }
    sign(5,x+s*.08,2.637,18.5,1.96,.49,s*half);
    const inner=x-s*.5;
    metal.box(steel,inner,1.3,18.5,.06,2.6,1.58);
    sign(6,inner-s*.043,1.52,18.5,1.48,.46,-s*half);
    for(const side of both)metal.box(ink,inner,1.31,18.5+side*.81,.08,2.62,.042);
  }
}

function localTrain(models){
  const {metal,matte,lit,detail,sign}=models;
  for(const b of TRAIN){
    if(b.kind==='car-seat')seat(models,b);
    else metal.box(b.kind==='car-roof'?steel:ivory,b.x,b.y+b.h/2,b.z,b.w,b.h,b.d);
  }
  carriageEnds(models);
  // Rusted fans and bent grilles are visible from the broken decks above.
  for(const x of CARS){
    metal.box(0x384142,x+8.5,3.273,18.5,15.74,.04,3.56);
    for(const s of both){
      metal.box(ink,x+8.5,3.325,18.5+s*1.67,15.53,.08,.103);
      metal.box(0x6a5443,x+8.5,3.304,18.5+s*1.42,15.24,.078,.111);
    }
    for(const u of [4,12]){
      metal.box(0x596062,x+u,3.35,18.5,3.62,.16,2.49);
      for(const offset of [-.87,.87]){
        metal.tube(ink,x+u+offset,3.425,18.5,.76,.039,.76);
        for(let j=0;j<6;j++)detail.box(steel,x+u+offset,3.464,18.5,1.37,.035,.148,0,j*Math.PI/6);
        detail.tube(0x6c5146,x+u+offset,3.49,18.5,.16,.09,.16);
      }
    }
    for(let j=0;j<10;j++){
      const u=x+8.5+(j-4.5)*1.64;
      matte.box(j%3===1?0x444d50:0x3e484c,u,.004,18.5,1.64,.008,3.99);
      detail.box(steel,u+.82,.009,18.5,.024,.006,3.96);
    }
  }
  for(const s of both){
    const z=18.5+s*2.5;
    metal.box(steel,71.5,3.057,z,50.98,.342,.06);
    matte.box(green,71.5,2.72,z,50.98,.287,.05);
    matte.box(mint,71.5,2.48,z,50.98,.036,.04);
    metal.box(ink,71.5,2.801,18.5+s*1.29,49.94,.111,.31);
    metal.box(rail,71.5,2.47,18.5+s*1.14,49.99,.048,.049);
    for(let x=47;x<96;x+=2.08){
      detail.box(steel,x,2.65,18.5+s*1.14,.045,.398,.052);
      for(const k of both){
        const gripX=x+k*.52;
        detail.box(ink,gripX,2.358,18.5+s*1.14,.061,.24,.034);
        for(const j of both)detail.box(amber,gripX+j*.046,2.173,18.5+s*1.14,.023,.175,.033,0,0,j*.54);
        detail.box(amber,gripX,2.101,18.5+s*1.14,.174,.028,.033);
      }
    }
    for(const [i,x] of CARS.entries()){
      const inner=z-s*.5;
      for(let j=0;j<5;j++){
        const lamp=x+1.7+j*3.4;
        const damaged=(i*7+j+s)%4===0;
        if(!damaged)lit.box(i===2?warm:cool,lamp,2.739,18.5+s*1.29,2.98,.041,.16);
        else metal.box(ink,lamp,2.73,18.5+s*1.29,2.98,.08,.16,0,0,.08);
      }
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
        if(i===1&&offset===8){
          // The central compartment has welded sheets in place of windows.
          metal.box(steel,wx,1.59,z,5.53,1.04,.065);
          for(let n=-3;n<=3;n++){
            const u=wx+n*.756;
            metal.box(n%2?0x67574e:0x635b50,u,1.59,z+s*.04,.735,.96,.024);
            for(const v of [1.18,2])detail.box(black,u,v,z+s*.06,.059,.059,.029);
          }
          sign(0,wx,1.62,z+s*.077,1.9,.49,yaw(s));
          sign(0,wx,1.55,inner-s*.02,2.53,.66,yaw(-s));
          continue;
        }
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
      // Gouged paint along the side stripe, clear of the open windows.
      const rnd=sequence(1+7*i+s+4);
      for(let k=0;k<15;k++){
        const u=x+5.4+5.2*rnd(),v=.55+1.91*rnd();
        if(v>1.09&&v<2.12)continue;
        detail.box(0x593c31,u,v,z+s*.03,.08+rnd()*.38,.013+rnd()*.052,.008,0,0,rnd()*.6-.3);
      }
      if(!i)continue;
      metal.box(ink,x,1.14,z-s*.25,.296,2.264,.573);
      for(const k of both)detail.box(rail,x+k*.085,1.195,z-s*.25,.051,2.355,.603);
      metal.box(steel,x,2.637,18.5+s*1.42,.192,.415,1.121);
      metal.box(rail,x,1.138,18.5+s*1.9,.063,2.263,.071);
    }
  }
  for(const x of CARS.slice(1)){
    metal.box(ink,x,2.75,18.5,.36,.229,4);
    metal.box(steel,x,.012,18.5,.39,.012,4);
    for(let j=-3;j<=3;j++)detail.box(ink,x+j*.05,.02,18.5,.022,.012,3.89);
  }
}

// Broken glass and scattered tickets collect under the open windows.
// Keep the centre of car 02 and the six pairs of doorways clear.
function carriageDebris({detail},mark){
  const random=sequence(1743),shard=new T.OctahedronGeometry(1);
  for(const [x,side] of [[52,1],[56,-1],[61,1],[77.7,-1],[86,-1],[90,1],[94.8,-1]]){
    const z=18.5+side*1.18;
    mark(1+Math.floor(random()*3),x,.015,z,2.4,1.45);
    for(let i=0;i<32;i++){
      const u=x+(random()-.5)*2.7,v=z+side*(random()-.7)*1.8;
      if(i%7===0){
        const a=random()*5;
        detail.box(i%2?0xb1a88d:0x838778,u,.024,v,.16,.009,.24,0,a);
        detail.box(i%2?green:0x975238,u,.031,v,.13,.006,.042,0,a);
      }else{
        const r=.018+random()*.064;
        detail.add(shard,i%3?0x73989c:0x262d34,u,.022,v,r,.012,r*.62,0,random()*6);
      }
    }
  }
  shard.dispose();
}

// Two ruptured sections in the concrete lining, viewed from the rail beds.
const breaches=[[12,15],[28,31]];
const lamps=[[5,16],[21,16],[37,16],[13,30],[37,30]];
const amberLamps=[7,24,40];
const archY=(center,z)=>3.22+3.04*Math.sqrt(Math.max(0,1-((z-center)/5.75)**2));

// Dirt is generated once at map load. Separate layers of mineral flecks,
// run-off and fine cracks keep the paneling readable from both ends of a car.
function patina(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d'),rnd=sequence(5162),image=ctx.createImageData(512,512);
  for(let y=0;y<512;y++)for(let x=0;x<512;x++){
    const dirt=Math.sin(x*.098+Math.cos(y*.025))*8+Math.sin(y*.05+x*.02454)*7;
    const shade=212+dirt+rnd()*38;
    const pos=(y*512+x)*4;
    image.data[pos]=image.data[pos+1]=image.data[pos+2]=shade;
    image.data[pos+3]=255;
  }
  ctx.putImageData(image,0,0);
  for(let i=0;i<22;i++){
    const x=75+rnd()*362,y=75+rnd()*362,r=27+rnd()*48;
    const stain=ctx.createRadialGradient(x,y,0,x,y,r);
    stain.addColorStop(0,i%3?'#3f32288e':'#442b169c');
    stain.addColorStop(1,'#181b1e00');
    ctx.fillStyle=stain;
    ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  for(let i=0;i<600;i++){
    const x=rnd()*512,y=rnd()*512,height=18+rnd()**2*164;
    ctx.fillStyle=i%5?'#2a261e0d':'#581a0a21';
    ctx.fillRect(x,y,1+rnd()**4*9,height);
    if(y+height>512)ctx.fillRect(x,0,1,y+height-512);
  }
  ctx.strokeStyle='#181b20ad';
  for(let i=0;i<16;i++){
    let x=80+rnd()*320,y=25+rnd()*319;
    ctx.beginPath();ctx.moveTo(x,y);
    for(let p=0;p<13;p++){
      x+=rnd()*13-5;y+=rnd()*9;
      ctx.lineTo(x,y);
    }
    ctx.stroke();
  }
  const map=texture(canvas);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  return map;
}

// A world-space light wash is baked into the lining and ribs. No point lights
// follow the camera. Large faces are subdivided at approximately 2m intervals.
function weathered(model){
  const g=model.geometry(),{position:p,normal:n,uv}=g.attributes;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const ax=Math.abs(n.getX(i)),ay=Math.abs(n.getY(i));
    uv.setXY(i,(ax>.6?z:x)/4,(ay>.6?z:y)/4);
  }
  return g;
}

function bake(group,concrete,map){
  const g=weathered(concrete),{position:p,color:c}=g.attributes;
  const pool=(x,z)=>Math.max(0,1-(x*x+z*z)/30)**2;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    let cold=0,hot=0;
    for(const [u,v] of lamps)cold+=pool(x-u,z-v)*.65;
    for(const [u,v] of breaches)cold+=pool(x-u,z-v)*3;
    for(const u of amberLamps)hot+=pool(x-u,z-33);
    if(z>44){
      cold+=pool(x-5,z-48)+pool(x-23,z-48)+pool(x-41,z-48);
      hot+=pool(x-14,z-48)+pool(x-32,z-48);
    }
    const fill=.34+Math.min(y,2)*.24;
    c.setXYZ(i,c.getX(i)*(fill+cold*.45+hot*2.5),c.getY(i)*(fill+cold+hot),
      c.getZ(i)*(fill+cold*1.5+hot*.16));
  }
  batch(group,'B2 · 断拱与管廊',g,new T.MeshStandardMaterial({
    vertexColors:true,map,roughness:.86,metalness:.03,
  }));
}

// Two independent vaults meet at the real central piers. Skip individual
// voussoirs at the breaches and expose rough aggregate, rebar and loose wires.
function vaults({metal,concrete,lit,detail}){
  const rnd=sequence(2053);
  for(const center of [16.75,28.25]){
    const [hx,hz]=breaches[center<22?0:1];
    const height=z=>archY(center,z);
    for(let j=0;j<18;j++){
      const z0=center+5.75*Math.sin(j*Math.PI/18-half);
      const z1=center+5.75*Math.sin((j+1)*Math.PI/18-half);
      const h0=height(z0),h1=height(z1);
      const depth=Math.hypot(z1-z0,h1-h0),angle=-Math.atan2(h1-h0,z1-z0);
      const y=(h1+h0)*.5,z=(z1+z0)*.5;
      for(let x=1;x<44;x+=2){
        if(Math.hypot((x-hx)*.75,z-hz)<1.85)continue;
        concrete.box(j%3?0x737977:0x646e6e,x,y,z,2,.23,depth+.079,angle);
      }
      for(let x=5;x<44;x+=8){
        if(Math.hypot((x-hx)*.75,z-hz)<1.7)continue;
        const drop=.17;
        concrete.box(0x8b9795,x,y-drop*Math.cos(angle),z-drop*Math.sin(angle),.56,.35,depth+.04,angle);
        detail.box(steel,x-.254,y-.36*Math.cos(angle),z-.36*Math.sin(angle),.054,.046,depth+.04,angle);
      }
    }
    for(let j=0;j<42;j++){
      const a=j*Math.PI/21,x=hx+2.12*Math.cos(a),z=hz+1.79*Math.sin(a);
      concrete.box(j%3?0x77807b:0x586664,x,height(z)-rnd()*.31,z,
        .42+rnd()*.84,.64+rnd()*.53,.61+rnd()*.7,rnd()*.82,rnd()*1.5,rnd()*.69);
    }
    lit.box(0xb9e8fa,hx,7.05,hz,6,.14,6);
    for(let j=0;j<9;j++){
      const z=hz+1.66-j*.39;
      const x=hx-1.59+rnd();
      metal.box(0x503b30,x,height(z)-.32,z,1.9+rnd()*1.6,.035,.035,0,0,-rnd()*.59);
    }
    for(const s of both){
      const x=hx+s*1.62;
      // Conduit left dangling at a snapped bracket. All ends above head level.
      metal.tube(ink,x,4.48,hz,.041,3.21,.041,0,0,s*.19);
      metal.box(0x825637,x+s*.3,2.84,hz,.05,.22,.05,0,0,s*.19);
    }
  }
  for(let x=5;x<44;x+=8){
    concrete.box(0x5b6664,x,3.49,22.5,2.06,.75,1.97);
    metal.box(ink,x,3.13,22.5,2.09,.116,2.0);
  }
  for(const [x,z] of lamps){
    for(const s of both)metal.tube(steel,x+s*1.06,5.25,z,.024,2,.024);
    metal.box(steel,x,4.25,z,2.96,.155,.58);
    for(const s of both)lit.box(cool,x,4.141,z+s*.13,2.8,.066,.083);
  }
}

function tunnel({metal,concrete,matte,detail,lit,sign}){
  const shell=0x828987;
  // Straight strips terminate exactly at the two cross tunnels. The arch
  // linings, emergency roof and west bulkheads lie outside the movement mesh.
  for(const [z,side] of [[11,1],[34,-1],[45,1],[52,-1]]){
    const spans=z===34||z===45?[[0,11],[15,26],[30,44]]:[[0,44]];
    for(const [a,b] of spans){
      const center=(a+b)*.5,w=b-a;
      for(let x=a;x<b;x+=2){
        const size=Math.min(2,b-x);
        concrete.box(shell,x+size/2,1.87,z-side*.17,size,3.74,.34);
      }
      metal.box(ink,center,.205,z,w,.41,.14);
      matte.box(z>34?amber:green,center,1.31,z,w,.2,.045);
      for(const y of [2.33,2.68,2.87]){
        const r=y<2.4?.115:.077;
        metal.tube(y<2.4?0x744939:steel,center,y,z+side*.153,r,w,r,0,0,half);
      }
      for(let x=a+.5;x<b;x+=3.95){
        detail.box(ink,x,2.63,z+side*.155,.081,.81,.293);
        detail.box(steel,x,2.63,z+side*.32,.112,.88,.058);
      }
    }
  }
  for(const z of [18.5,29.5,48.5]){
    const tunnel=z<34;
    concrete.box(shell,-.19,tunnel?3.36:1.84,z===18.5?16.75:tunnel?28.25:z,.38,tunnel?6.72:3.68,tunnel?11.5:7);
    metal.box(ink,.044,1.5,z,.087,3,4.1);
    for(let j=0;j<17;j++)metal.box(steel,.095,.084+.166*j,z,.046,.115,3.82);
    sign(4,.124,1.58,z,2.52,.61,half);
  }
  // Emergency run: rusting ducts, broken grilles, industrial warning stripes.
  for(let x=1;x<44;x+=2)concrete.box(0x696f70,x,3.59,48.5,2,.21,7.18);
  for(const s of both){
    metal.box(steel,22,3.265,48.5+s*1.83,44,.39,.79);
    for(let x=2;x<44;x+=4)metal.box(ink,x,3.221,48.5+s*1.83,.13,.45,.82);
  }
  for(let x=5;x<44;x+=9){
    metal.box(ink,x,3.298,48.5,2.9,.39,.68);
    for(const s of both)lit.box(x%18===5?cool:warm,x,3.077,48.5+s*.14,2.61,.049,.095);
  }
  for(const x of amberLamps){
    metal.box(black,x,1.875,33.92,.45,.637,.18);
    lit.box(warm,x,1.875,33.82,.26,.46,.061);
    for(let j=-1;j<2;j++)detail.box(ink,x,1.875+j*.17,33.78,.28,.027,.03);
  }
  for(const x of [13,28])for(const side of both){
    const z=side===1?45:34;
    metal.box(ink,x,3.066,z,4.08,.68,.148);
    sign(side===1?14:15,x,3.066,z+side*.081,2.37,.55,yaw(side));
    for(const s of both){
      metal.box(steel,x+s*2.047,1.375,z,.19,2.75,.214);
      sign(9,x+s*2.047,1.5,z+side*.12,.17,.112,yaw(side));
    }
  }
  for(const [x,z,n] of [[8,18.5,13],[24,29.5,14],[40,18.5,13],[40,29.5,14],[19,48.5,15],[40,48.5,15]]){
    const height=z>34?2.86:3.18;
    metal.box(ink,x,height,z,.106,.635,2.69);
    for(const s of both){
      sign(n,x+s*.062,height,z,2.55,.56,s*half);
      metal.box(steel,x,height+(z>34?.36:1.69),z+s*.91,.053,z>34?.65:3.23,.05);
    }
  }
  for(const x of [4,19,35]){
    sign(8,x,1.84,11.04,1.51,.37);
    sign(7,x,1.84,51.96,1.86,.44,Math.PI);
  }
}

// One translucent, feathered ballast layer preserves baked floor lighting.
// The stopped train interrupts the rail bed to keep the aisle completely flat.
function tracks(group,{metal,detail,matte}){
  const sheet=document.createElement('canvas');sheet.width=sheet.height=512;
  const ctx=sheet.getContext('2d'),rnd=sequence(452);
  ctx.fillStyle='#141b22';ctx.fillRect(0,0,512,512);
  for(let k=0;k<11500;k++){
    const x=rnd()*512,y=rnd()*512,r=rnd()*5+1;
    ctx.fillStyle=['#515555','#59636a','#697177','#52595b','#343a3f','#373f46'][k%6];
    ctx.beginPath();ctx.moveTo(x-r,y);ctx.lineTo(x,y-r);
    ctx.lineTo(x+r*1.4,y-r*.32);ctx.lineTo(x+r*.47,y+r);
    ctx.closePath();ctx.fill();
    ctx.strokeStyle='#161b1e';ctx.stroke();
  }
  const fade=ctx.createLinearGradient(0,0,0,512);
  for(const [p,c] of [[0,'transparent'],[.19,'black'],[.81,'black'],[1,'transparent']])fade.addColorStop(p,c);
  ctx.globalCompositeOperation='destination-in';ctx.fillStyle=fade;ctx.fillRect(0,0,512,512);
  const ballast=texture(sheet);ballast.wrapS=T.RepeatWrapping;
  const pos=[],uv=[],idx=[];
  for(const [a,b,z] of [[0,46,18.5],[97,108,18.5],[0,108,29.5]]){
    const mid=(a+b)*.5,len=b-a;
    const n=pos.length/3;
    pos.push(a,.004,z-2.15,a,.004,z+2.15,b,.004,z+2.15,b,.004,z-2.15);
    uv.push(0,0,0,1,len/4.3,1,len/4.3,0);
    idx.push(n,n+1,n+2,n,n+2,n+3);
    for(let x=a+.37;x<b-.12;x+=.75){
      matte.box(rnd()>.62?0x504d48:0x46403a,x,.017,z,.239,.06,2.76,0,rnd()*.034-.017);
      for(const s of both){
        detail.box(0x342c29,x,.052,z+s*.86,.2,.036,.36);
        detail.box(steel,x,.083,z+s*.995,.077,.06,.072);
      }
    }
    for(const s of both){
      const v=z+s*.86;
      metal.box(0x684538,mid,.078,v,len,.092,.106);
      metal.box(rail,mid,.132,v,len,.03,.149);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);
  batch(group,'B2 · 道砟',g,new T.MeshBasicMaterial({map:ballast,transparent:true,opacity:.63,depthWrite:false}));
}

// Crossed, feathered shafts beneath the broken lining. Vertex alpha fades
// before floor level; only the primary camera sees the dust in the beams.
function shafts(group){
  const p=[],c=[],indices=[];
  for(const [x,z] of breaches){
    for(const a of [0,half]){
      for(const [dx,w] of [[-.62,.27],[.13,.57],[.94,.19],[0,2.05]]){
        const base=p.length/3;
        for(const h of [0,1]){
          for(const t of [-1,0,1]){
            const offset=dx+t*w*(1.5-.5*h);
            p.push(x+offset*Math.cos(a)+1.55*(h-1),.2+6.2*h,z+offset*Math.sin(a)+(z<20?-1:1)*(h-1));
            c.push(.43,.85,1,t?0:h?.127:.006);
          }
        }
        for(let i=base;i<base+2;i++)indices.push(i,i+1,i+3,i+1,i+4,i+3);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(c,4));g.setIndex(indices);
  const shader=new T.MeshBasicMaterial({vertexColors:true,transparent:true,side:T.DoubleSide,
    depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,forceSinglePass:true});
  const beams=batch(group,'B2 · 拱顶漏光',g,shader);
  beams.layers.set(1);
}

// A dark route diagram and surviving status lamps inside the signal room.
// Flush against the east wall, out of the circulation space around A.
function signalPanel({metal,lit,detail,sign}){
  metal.box(ink,84.966,1.52,6,.068,2.71,3.83);
  sign(1,84.917,2.40,6,3.1,.81,-half);
  for(const [i,z] of [4.94,6,7.06].entries()){
    metal.box(steel,84.91,1.06,z,.066,1.65,1.024);
    metal.box(black,84.867,1.49,z,.037,.54,.87);
    for(let j=0;j<6;j++){
      const v=z+(j-2.5)*.132;
      detail.box(ink,84.855,.78,v,.08,.44,.057);
      detail.box(silver,84.809,.65+.18*((i+j)%2),v,.04,.09,.084);
      if((i+j*2)%5<2)lit.box(i===1?warm:mint,84.838,1.55,v,.026,.045,.088);
    }
    for(let j=0;j<3;j++)detail.box(black,84.866,.32+j*.061,z,.031,.031,.73);
  }
  for(const z of [4.47,4.67,7.34,7.54])metal.box(rail,84.92,3.44,z,.083,1.04,.08);
}

export function buildMetroTrack(group,materials,mark){
  const models={matte:new Model(),metal:new Model(),detail:new Model(),lit:new Model(),concrete:new Model(),...printing(group)};
  // A solid signal-room wall can be identified from either side of the train.
  models.sign(1,82.5,2.77,12.527,3.28,.86);
  models.sign(1,82.5,2.77,10.976,3.28,.86,Math.PI);
  models.sign(2,44.022,2.07,9.23,2.88,.74,half);
  models.sign(3,44.022,2.06,40.32,3.07,.84,half);
  signalPanel(models);
  tracks(group,models);
  vaults(models);
  tunnel(models);
  localTrain(models);
  carriageDebris(models,mark);
  models.finish();
  const metal=materials.metal.clone();
  metal.map=patina();
  bake(group,models.concrete,metal.map);
  batch(group,'B2 · 轨枕与车厢',models.matte.geometry(),materials.matte);
  batch(group,'B2 · 车辆、管线与钢轨',weathered(models.metal),metal);
  batch(group,'B2 · 车灯与隧道照明',models.lit.geometry(),materials.lit);
  const detail=new T.Group();group.add(detail);
  batch(detail,'B2 · 扶手与机械零件',models.detail.geometry(),materials.metal).layers.set(1);
  shafts(detail);
  group.userData.trackDetail=detail;
}
