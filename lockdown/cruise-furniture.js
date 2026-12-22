// The ship's fittings share five static batches. Local +Z faces the guest
// and local X follows the long edge, except for the stage speaker stacks.
import { Model, bevel, cloth, enamel } from './model.js';
import { groundHeight, upperAt } from './cruise.js';

const T=globalThis.THREE,pi=Math.PI,half=pi/2;
const ivory=0xf4ead8,linen=0xd5c7ae,stone=0xb19e82,teak=0x9b5c36,mahogany=0x583626;
const brass=0xc99651,chrome=0xb4c0c1,ink=0x15212c,black=0x0d131a,slate=0x394855;
const navy=0x164054,sea=0x167f86,foam=0x8ed6cc,coral=0xe96a44,warm=0xffce7c;
const pair=[-1,1];
const pebble=new T.IcosahedronGeometry(1);

// A folded leaf has a ridge, a bowed tip and tapered edges. The gaps between
// palm leaflets are geometry, so they also appear in the cached sun shadow.
function leaf(palm){
  const verts=[],indices=[],rows=palm?11:4;
  for(let i=0;i<=rows;i++){
    const u=i/rows,v=Math.sin(u*pi),a=verts.length/3;
    const spread=palm?.17*v+.012:.25*v+.005;
    const y=palm?.49*v-.2*u:.24*v+.74*u;
    verts.push(u,y,0);
    for(const s of pair){
      if(palm)verts.push(u+.042,y-.105*v,spread*s,u+.10,y-.14*v,spread*s);
      else verts.push(u,y-.095*v,spread*s);
    }
    if(!i)continue;
    if(palm){
      indices.push(a-5,a,a-3,a,a+1,a-3,a-5,a-1,a,a,a-1,a+3);
    }else indices.push(a-3,a,a+1,a-3,a+1,a-2,a-3,a+2,a,a-3,a-1,a+2);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  g.setIndex(indices);g.computeVertexNormals();
  return g;
}
const frond=leaf(true),broadleaf=leaf(false);
const greens=[0x336341,0x628c45,0x2c724d,0x899540,0x477545];

function garden({l,d,h,body,trim,foliage,light,seed,b}){
  const tall=b.kind==='palm',lip=Math.min(.115,d*.12);
  body.box(ink,0,.07,0,l-.11,.14,d-.11);
  body.box(tall?ivory:stone,0,h*.5+.045,0,l-.06,h-.13,d-.06);
  body.box(mahogany,0,h-.036,0,l-.08,.042,d-.08);
  for(const s of pair){
    body.box(ivory,0,h-.038,s*(d-lip)/2,l,.076,lip);
    body.box(ivory,s*(l-lip)/2,h-.038,0,lip,.076,d-2*lip);
    trim.box(brass,0,h-.145,s*(d*.5-.026),l-.055,.028,.021);
    light.box(warm,0,.104,s*(d*.5-.049),l-.16,.023,.026);
  }
  const n=Math.max(2,Math.round(l/.55));
  for(let i=0;i<n;i++){
    const x=(i+.5-n*.5)*(l-.18)/n;
    for(let k=0;k<6;k++){
      const a=k*2.4+i*1.31+seed,v=.39+.28*Math.cos(a)**2;
      foliage.add(broadleaf,greens[(i+k)%5],x,h-.047,Math.sin(i*3)*d*.16,v,v*.81,v,0,a,.36-k*.1);
    }
  }
  // The flower beds use the same local footprint and rim height as cover.
  if(b.flowers){
    for(let i=0;i<14;i++){
      const a=seed+i*2.4,x=(i/13-.5)*(l-.48),z=(d-.42)*.45*Math.cos(a);
      const height=.55+.56*Math.abs(Math.sin(a*2.3));
      foliage.tube(0x468139,x,h-.035+height*.5,z,.018,height,.018);
      for(let j=0;j<3;j++){
        foliage.add(broadleaf,greens[(i+j)%5],x,h+.18*height*(j+1),z,.34,.53,.41,0,a+j*2.4,.34);
      }
      const y=h+height-.04;
      for(let j=0;j<3;j++){
        const angle=a+j*pi*2/3;
        foliage.add(pebble,i%3?0xe96537:0xffbb3c,x+.05*Math.cos(angle),y,z-.05*Math.sin(angle),
          .083,.16,.065,0,angle,-.4);
      }
      foliage.add(pebble,0xffd464,x,y+.11,z,.051,.084,.051);
    }
  }
  if(!tall)return;
  const y=5.18+.32*Math.sin(seed),lean=.41*Math.cos(seed);
  // The first palm stands at the edge of the upper aft terrace. Keep the
  // trunk on its open side rather than growing through the slab and rail.
  const start=!b.y&&upperAt(b.x,b.z) ? .69 : 0;
  const rings=[[h-.04,.24,.24,0,start]],bands=15;
  for(let i=1;i<=bands;i++){
    const u=i/bands,r=.18-.074*u+.022*Math.sin(u*7);
    const pos=h+u*(y-h);
    rings.push([pos-.04,r,r,0,start+lean*u*u],[pos,r*.9,r*.9,0,start+lean*u*u]);
  }
  body.shell(0x84563c,rings,8);
  for(let i=0;i<14;i++){
    const a=seed+i*2.4,k=2.45+.41*Math.cos(3*a);
    foliage.add(frond,greens[i%5],start+lean,y-.1,0,k,k*.83,k,0,a,i*.075-.39);
  }
  for(let i=0;i<5;i++)trim.add(pebble,i%2?0x79652e:0x667536,start+lean+.18*Math.cos(i*2.5),y-.16,.18*Math.sin(i*2.5),.124,.15,.124);
}

// Alternating sectors include the short valance and the curved lower edge.
function sector(){
  const g=new T.BufferGeometry(),p=[0,.61,0],faces=[];
  for(let i=0;i<=4;i++){
    const a=i*pi/24,x=1.8*Math.sin(a),z=1.8*Math.cos(a),sag=Math.sin(i*pi/4);
    p.push(x,0,z,x,-.086-.052*sag,z);
    if(i){
      const n=i*2+1;
      faces.push(0,n-2,n,n-2,n-1,n,n-1,n+1,n);
    }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setIndex(faces);g.computeVertexNormals();
  return g;
}
const shade=sector();
function parasol({body,trim,foliage,seed}){
  body.tube(slate,0,.062,0,.38,.124,.38);
  body.tube(teak,0,1.39,0,.046,2.78,.046);
  body.tube(brass,0,2.806,0,.08,.117,.08);
  const accent=Math.cos(seed)<0?sea:coral;
  for(let i=0;i<12;i++){
    const a=i*pi/6;
    foliage.add(shade,i%2?ivory:accent,0,2.18,0,1,1,1,0,a);
    trim.box(teak,.89*Math.sin(a),2.46,.89*Math.cos(a),1.88,.031,.026,0,a-half,-.328);
  }
}

// Tie the curtain back at hip height so the opening remains visible from
// across the pool. Folds have real normals for the low-angle sunlight.
function drape(){
  const g=new T.BufferGeometry(),p=[],faces=[];
  for(const [y,w,x] of [[0,.46,.02],[.24,.38,.03],[1.18,.16,.05],[2,.48,.02],[2.83,.64,0]]){
    for(let i=0;i<=10;i++){
      const n=p.length/3;
      p.push(x+w*i/10,y,.068*Math.cos(i*1.8));
      if(n>10&&i)faces.push(n-12,n-11,n,n-12,n,n-1);
    }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setIndex(faces);g.computeVertexNormals();return g;
}
const curtain=drape();
function lounge({l,d,h,body,trim,fabric,foliage,b,seed}){
  const hut=b.kind==='cabana',accent=hut?foam:Math.sin(seed)>.25?coral:sea;
  const length=l-(hut?.48:.06),depth=d-(hut?.48:.04),height=h*.49;
  body.box(mahogany,0,height*.37,0,length,.74*height,depth-.03);
  trim.box(teak,0,height*.53,depth*.5,length,.048,.035);
  const count=Math.max(1,Math.round(length/.85)),span=(length-.2)/count;
  for(let i=0;i<count;i++){
    const x=(i-(count-1)*.5)*span;
    fabric.add(bevel,hut?ivory:foam,x,height*.9,0,span-.012,.48*height,depth);
    fabric.add(bevel,hut?linen:navy,x,.70*h,-depth*.5+.147,span-.016,h*.59,.266,-.14);
  }
  for(const s of pair){
    fabric.add(bevel,hut?teak:navy,s*(length/2-.055),.49*h,0,.124,h*.51,depth);
    fabric.add(bevel,accent,s*(length/2-.405),.72*h,-depth*.5+.377,.43,.43,.19,-.19,.32*s,.21*s);
  }
  if(!hut)return;
  body.box(ivory,0,2.97,0,l,.11,d);
  for(const s of pair){
    body.box(teak,0,2.825,s*(d*.5-.085),l,.18,.17);
    body.box(teak,s*(l*.5-.085),2.825,0,.17,.18,d-.34);
    for(const t of pair){
      const x=s*(l*.5-.11),z=t*(d*.5-.115);
      body.box(mahogany,x,1.37,z,.123,2.74,.123);
      foliage.add(curtain,ivory,x,0,z+t*.118,1,1,1,0,s===1?pi:0);
      trim.box(brass,x-s*.13,1.18,z+t*.118,.206,.049,.156);
    }
  }
  for(let x=-l/2+.37;x<l/2-.25;x+=.42)trim.box(teak,x,2.868,0,.068,.078,d-.31);
}

function sunbed({body,trim,fabric,l,d,h,seed}){
  const rise=h*.46,tilt=Math.atan2(h-rise,l*.34),length=Math.hypot(h-rise,l*.34);
  const color=Math.sin(seed)>.1?coral:sea;
  for(const s of pair){
    body.box(teak,0,rise-.117,s*d*.405,l,.082,.092);
    for(const x of [-.36,.39])body.box(mahogany,l*x,(rise-.11)/2,s*d*.406,.08,rise-.11,.08);
  }
  fabric.add(bevel,ivory,l*.165,rise-.048,0,l*.65,.11,d*.94);
  fabric.add(bevel,ivory,-l*.329,(rise+h)*.5-.047,0,length,.116,d*.94,0,0,-tilt);
  fabric.add(bevel,color,l*.2,rise+.021,0,l*.255,.034,d*.97);
  for(const s of pair)trim.box(ivory,l*(.2+s*.084),rise+.041,0,.032,.009,d*.93);
  fabric.tube(color,-l*.39,(rise+h)*.5+.129,0,.083,d*.66,.083,half);
}

function seats({body,trim,fabric,l,d,b}){
  const h=.94,rise=b.h-h;
  const n=Math.max(1,Math.round(l/.61)),w=l/n;
  if(rise>0){
    body.box(slate,0,rise/2,0,l,rise,d);
    trim.box(teak,0,rise,0,l+.025,.054,d+.025);
    trim.box(brass,0,rise-.075,d*.5,l-.12,.04,.02);
  }
  body.box(slate,0,rise+.32*h,0,l-.05,.14,d*.58);
  for(let i=0;i<n;i++){
    const x=(i+.5)*w-l*.5,z=d*(.15*(2*x/l)**2-.03);
    body.box(ink,x,rise+.18*h,z,.12,.36*h,d*.36);
    fabric.add(bevel,navy,x,rise+.45*h,z,w-.063,.14,d*.77);
    fabric.add(bevel,sea,x,rise+.7*h,z-d*.34,w-.065,.59*h,.12,-.11);
    trim.box(brass,x,rise+.89*h,z-d*.34+.042,.116,.047,.022);
  }
}

const flask=new T.LatheGeometry([[.05,0],[.05,.2],[.021,.24],[.021,.33],[.013,.33]]
  .map(([r,y])=>new T.Vector2(r,y)),6);
const label=new T.PlaneGeometry(.063,.092);
const bottleColors=[0x255e48,0x684224,0x247581,0x5d3128,0x91b8b1];
function bottle(model,x,y,z,k){
  model.add(flask,bottleColors[k%5],x,y,z,1,1,1);
  model.add(label,k%3?linen:coral,x,y+.113,z+.051,1,1,1);
}

function drinks({b,body,trim,light,l,d,h}){
  if(b.kind==='shelf'){
    // The back panel fits between the uprights. Each shelf starts at its front face.
    const inside=l-.21,back=d*.44;
    body.box(mahogany,0,h*.5,(back-d)*.5,inside,h,back);
    for(const s of pair)body.box(teak,s*(l-.105)*.5,h*.5,0,.105,h,d);
    const rows=Math.max(2,Math.floor((h-.56)/.51)),step=(h-.55)/rows;
    for(let i=0;i<=rows;i++){
      const y=h-.05-i*step;
      body.box(teak,0,y,back*.5,inside,.087,d-back);
      light.box(warm,0,y-.048,d*.39,l-.24,.025,.053);
      if(!i)continue;
      const count=Math.floor((l-.23)/.23);
      for(let k=0;k<count;k++)if((k+i)%4)bottle(trim,(k-(count-1)*.5)*.23,y+.044,d*.28,k+3*i);
    }
    body.box(navy,0,.26,back*.5,l-.215,.52,d-back-.02);
    return;
  }
  const serve=b.kind==='kitchen',depth=serve?d:d-.65,z=(depth-d)/2;
  body.box(ink,0,.085,z,l-.14,.17,depth-.12);
  body.box(serve?slate:teak,0,h*.52,z,l-.12,h-.24,depth-.15);
  body.add(bevel,ivory,0,h-.06,z,l,.12,depth);
  for(const side of pair){
    const edge=z+side*(depth*.5-.064);
    light.box(warm,0,h-.153,edge,l-.158,.034,.029);
    for(let x=.16-l/2;x<l/2-.1;x+=serve?.69:.132)trim.box(serve?chrome:mahogany,x,h*.5,edge,.027,h-.35,.028);
  }
  if(serve){
    for(let x=.48-l/2;x<l/2-.31;x+=.82){
      trim.box(chrome,x,h+.029,0,.684,.058,depth*.69);
      trim.add(bevel,slate,x,h+.106,0,.632,.128,depth*.62);
      trim.box(chrome,x,h+.188,0,.18,.037,.04);
    }
    return;
  }
  const n=Math.max(1,Math.floor(l/.89));
  for(let i=0;i<n;i++){
    const x=(i+.5)*l/n-l/2;
    body.tube(ink,x,.032,d*.5-.264,.233,.064,.233);
    body.tube(brass,x,.396,d*.5-.264,.035,.745,.035);
    body.tube(sea,x,.74,d*.5-.264,.229,.113,.229);
    trim.tube(brass,x,.697,d*.5-.264,.236,.023,.236);
    if(i%3===0){
      bottle(trim,x,h,z,i);bottle(trim,x+.136,h,z-.06,i+1);
      trim.tube(foam,x+.275,h+.085,z+.07,.047,.17,.047);
    }
  }
}

function dining({l,d,h,body,trim,fabric}){
  const n=Math.max(1,Math.floor(l/.72)),depth=d*.56,top=h*.84;
  body.add(bevel,ivory,0,top-.057,0,l,.114,depth);
  for(const s of pair){
    body.box(mahogany,s*l*.349,top*.48,0,.12,top*.96,depth*.63);
    for(let i=0;i<n;i++){
      const x=(i+.5)*l/n-l*.5;
      body.box(teak,x,.38,s*d*.36,.46,.108,.424);
      body.box(teak,x,.228,s*d*.36,.133,.456,.28);
      fabric.add(bevel,navy,x,(h+.4)/2,s*(d*.5-.061),.44,h-.4,.122);
      trim.tube(stone,x,top+.01,s*depth*.26,.158,.023,.158);
      trim.tube(ivory,x,top+.021,s*depth*.26,.136,.017,.136);
      trim.tube(foam,x+.224,top+.066,s*depth*.14,.044,.133,.044);
    }
  }
}

// Broadcast artwork stays still and uses mip filtering instead of a grid of
// luminous LED dots, which would shimmer through a scope at a distance.
function showPoster(){
  const canvas=document.createElement('canvas');
  canvas.width=1024;canvas.height=512;
  const ctx=canvas.getContext('2d');
  const sky=ctx.createLinearGradient(0,0,0,512);
  for(const [t,color] of [[0,'#142647'],[.46,'#884767'],[.6,'#d26c58'],[.605,'#634463'],[1,'#122d46']])sky.addColorStop(t,color);
  ctx.fillStyle=sky;ctx.fillRect(0,0,1024,512);
  ctx.lineWidth=2;
  for(const r of [130,158,172]){
    ctx.beginPath();ctx.arc(758,272,r,0,pi*2);
    if(r===130){ctx.fillStyle='#ffb066';ctx.fill()}
    else {ctx.strokeStyle='#fdba7755';ctx.stroke()}
  }
  for(let i=0;i<14;i++){
    const y=275+7*i;
    ctx.fillStyle='#97475d';ctx.fillRect(620,y,276,1+i*.41);
  }
  for(let i=0;i<6;i++){
    ctx.fillStyle=['#813d59','#653955','#473655','#303154','#1a354b','#10283e'][i];
    ctx.beginPath();ctx.moveTo(0,512);
    for(let x=0;x<=1024;x+=8){
      ctx.lineTo(x,343+i*24+38*Math.sin(.007*x+i)+8*Math.cos(.014*x+i*.8));
    }
    ctx.lineTo(1024,512);ctx.fill();
  }
  ctx.fillStyle='#f8d5a2';ctx.font='600 24px sans-serif';
  ctx.fillText('星 澜 号     /     水 上 剧 场',65,93);
  ctx.font='italic 88px Georgia, serif';ctx.fillStyle='#fff1ce';
  ctx.fillText('Golden',65,203);ctx.fillText('Hour',160,284);
  ctx.strokeStyle='#d99269';ctx.strokeRect(22,22,980,468);
  for(const [x,y,r] of [[521,128,12],[567,104,6],[897,114,10],[620,193,6],[437,79,5]]){
    ctx.fillStyle='#f6d6a6';ctx.beginPath();ctx.moveTo(x,y-r);
    for(let i=1;i<8;i++){
      const a=i*pi/4,k=i%2?.28:1;
      ctx.lineTo(x+Math.sin(a)*r*k,y-Math.cos(a)*r*k);
    }
    ctx.fill();
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return new T.MeshBasicMaterial({map,toneMapped:false});
}

function stage({scene,body,trim,light,l,d,h}){
  body.box(black,0,h*.5,0,l-.08,h-.02,d-.11);
  const art=new T.Mesh(new T.PlaneGeometry(l-.62,h-.67),showPoster());
  art.applyMatrix4(body.bind.clone().multiply(new T.Matrix4().makeTranslation(0,h*.5-.06,d/2-.04)));
  art.name='星澜号 · 水上剧场';scene.add(art);
  for(const s of pair){
    const x=s*(l*.5-.151);
    body.box(ink,x,h*.5,0,.302,h,d);
    light.box(foam,x,h*.5,d/2+.012,.041,h-.2,.022);
    for(const z of pair)body.box(slate,x,h*.5,z*(d/2+.024),.099,h,.062);
  }
  for(const y of [h-.33,h-.061])body.box(slate,0,y,d/2,l-.33,.063,.072);
  const count=Math.round(l/.32),span=(l-.35)/count;
  for(let i=0;i<count;i++){
    const x=(i+.5)*span-(l-.35)/2;
    trim.box(chrome,x,h-.19,d/2,.036,Math.hypot(.28,span),.041,0,0,(i%2?1:-1)*Math.atan2(span,.28));
  }
  for(let i=0;i<8;i++){
    const x=(i-3.5)*l*.114;
    body.tube(black,x,h-.307,d/2+.091,.125,.225,.125,half+.49);
    light.tube(i%3?warm:foam,x,h-.37,d/2+.197,.097,.027,.097,half+.49);
  }
  light.box(warm,0,.125,d/2,l-.71,.032,.018);
}

function loudspeaker({body,trim,l,d,h}){
  body.add(bevel,ink,0,h/2,0,l,h,d);
  const n=Math.max(1,Math.round(h/l)),step=h/n;
  for(let i=0;i<n;i++){
    const r=Math.min(l,step)*.341,y=(i+.5)*step;
    body.tube(slate,0,y,d/2,r,.041,r,half);
    body.tube(black,0,y,d/2+.029,.86*r,.037,.86*r,half);
    trim.tube(ink,0,y,d/2+.057,.31*r,.03,.31*r,half);
    trim.box(brass,.34*l,y-.35*step,d/2+.02,.1*l,.047,.026);
  }
}

function serviceBox({b,l,d,h,body,trim}){
  const ac=b.kind==='vent',tint=ac?linen:slate;
  body.box(tint,0,h/2,0,l-.04,h-.035,d-.04);
  for(const y of [.051,h-.051])body.box(ac?stone:chrome,0,y,0,l,.102,d);
  for(const s of pair){
    const z=s*(d*.5-.014);
    if(ac){
      body.box(slate,0,h*.5,z,l*.87,h*.61,.019);
      for(let y=h*.22;y<h*.81;y+=.085)trim.box(stone,0,y,z+s*.016,l*.85,.027,.043,-s*.3);
    }else for(const x of pair){
      body.box(chrome,x*(l/2-.044),h*.5,z,.072,h-.17,.074);
      trim.box(ink,x*l*.31,h*.79,z+s*.014,.132,.22,.028);
      trim.box(chrome,x*l*.31,h*.79,z+s*.038,.082,.12,.024);
      trim.box(chrome,x*l*.31,h*.834,z+s*.042,.096,.033,.035);
    }
  }
}

function lifeboat({l,d,h,body,light}){
  const a=l*.49,r=d*.491;
  body.shell(0xe74d19,[[.07,.71*a,.41*r],[.21*h,.93*a,.81*r],[.45*h,a,r],[.56*h,a,.98*r]],16);
  body.shell(0xff821e,[[.54*h,.99*a,.98*r],[.72*h,.87*a,.79*r],[.9*h,.51*a,.57*r]],16);
  body.shell(ink,[[h*.444,a+.034,r+.04],[h*.5,a+.034,r+.04]],16);
  body.add(bevel,ivory,0,h*.89,0,l*.39,h*.13,d*.43);
  body.box(ink,0,h*.95,0,l*.33,h*.07,d*.394);
  body.box(ivory,0,h*.992,0,l*.356,h*.027,d*.42);
  for(const s of pair){
    for(let i=-2;i<=2;i++){
      const z=(.878-.03*i*i)*r*s;
      body.box(slate,i*l*.104,h*.667,z,.075*l,h*.125,.062,-s*.58,i*.114*s);
    }
    const x=a*.68;
    body.box(ivory,x,h*.46,-r+.047,.136,h*.92,.163);
    body.box(chrome,x,h*.864,-r*.52,.122,.119,r*1.2,-.31);
    body.box(ink,x,h*.873,0,.054,h*.284,.05);
    light.box(warm,x,h*.53,r*.684,.24,.087,.073);
  }
}

function controls({l,d,h,body,trim,light}){
  body.box(navy,0,h*.375,0,l-.1,h*.75,d-.07);
  body.box(slate,0,h*.748,0,l,.11,d);
  const count=Math.max(1,Math.floor(l/.8)),span=l/count;
  for(let i=0;i<count;i++){
    const x=(i+.5)*span-l*.5,y=h*.889;
    body.box(black,x,y,-d*.15,span*.895,h*.254,.12,-.18);
    light.box(navy,x,y,-d*.15+.068,span*.83,h*.212,.012,-.18);
    for(let j=0;j<5;j++){
      const dx=(j-2)*.059;
      trim.box(j%3?chrome:coral,x+dx,h*.751+.064,d*.234,.048,.048,.047);
      const dy=.039*j-.078;
      light.box(j%4?foam:warm,x-.09,y+dy,-d*.15+.084-.18*dy,.15+.076*Math.sin(i+j),.017,.01);
    }
    light.tube(foam,x+.21,y,-d*.15+.088,.084,.014,.084,half-.18);
    light.tube(sea,x+.21,y,-d*.15+.099,.074,.017,.074,half-.18);
  }
}

const flame=new T.ConeGeometry(1,1,5);
function hearth({l,d,h,body,trim,light}){
  body.box(ink,0,h*.45,0,l-.11,h*.90,d-.11);
  body.add(bevel,stone,0,h-.062,0,l,.124,d);
  body.box(black,0,h+.009,0,l-.23,.018,d*.54);
  light.box(0xf57222,0,h+.019,0,l-.31,.014,d*.31);
  for(let x=.23-l/2;x<l/2-.21;x+=.086){
    const v=.13+.06*Math.cos(x*89);
    light.add(flame,warm,x,h+.022+v*.5,0,.047,v,.036,0,0,.24*Math.sin(x*4));
    for(const s of pair)trim.add(pebble,slate,x,h+.035,s*d*.227,.05,.047,.067);
  }
}

const fittings={
  palm:garden,planter:garden,sofa:lounge,cabana:lounge,seat:seats,lounger:sunbed,umbrella:parasol,
  dining,counter:drinks,kitchen:drinks,shelf:drinks,screen:stage,speaker:loudspeaker,
  lifeboat,radar:controls,firepit:hearth,vent:serviceBox,case:serviceBox,
};

export function furnishCruise(scene,props){
  const body=new Model(),trim=new Model(),light=new Model(),fabric=new Model(),foliage=new Model();
  const frame=new T.Matrix4();
  // Model.add bakes this local transform into positions, normals and UVs.
  for(const m of [body,trim,light,fabric,foliage])m.bind=frame;
  for(const b of props){
    const build=fittings[b.kind];
    if(!build)continue;
    const onStage=b.kind==='screen'||b.kind==='speaker',alongZ=onStage||b.d>b.w;
    const yaw=onStage?-half:(alongZ?half:0)+(b.flip?pi:0);
    frame.makeRotationY(yaw).setPosition(b.x,b.y,b.z);
    const l=alongZ?b.d:b.w,d=alongZ?b.w:b.d;
    // Fill the narrow shadow gap below a seat or a flight case on a slope.
    if(b.y<2){
      let gap=0;
      for(const sx of pair)for(const sz of pair){
        gap=Math.max(gap,b.y-groundHeight(b.x+sx*b.w/2,b.z+sz*b.d/2));
      }
      if(gap>.02)body.box(ink,0,-gap*.5,0,l-.12,gap+.02,d-.12);
    }
    build({b,scene,body,trim,light,fabric,foliage,seed:b.x*4.12+b.z*6.32,
      l,d,h:b.h});
  }
  function mesh(data,material,name,shadow=true){
    const item=new T.Mesh(data.geometry(),material);
    item.name=name;item.matrixAutoUpdate=false;
    item.castShadow=shadow;item.receiveShadow=material.isMeshStandardMaterial===true;
    scene.add(item);return item;
  }
  const finish=new T.MeshStandardMaterial({map:enamel.map,vertexColors:true,roughness:.52,metalness:.19});
  const leaves=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.84,metalness:0});
  mesh(body,finish,'星澜号 · 甲板设施');
  mesh(fabric,cloth,'星澜号 · 软装');
  mesh(foliage,leaves,'星澜号 · 植被与遮阳帘');
  mesh(light,new T.MeshBasicMaterial({vertexColors:true}),'星澜号 · 灯带',false);
  const details=mesh(trim,finish,'星澜号 · 五金与餐具',false);
  details.layers.set(1);
  return (game,camera,profile)=>{details.visible=profile.details;};
}
