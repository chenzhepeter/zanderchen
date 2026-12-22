// Aurora • Sunset deck. Opaque geometry is grouped by finish. The sky and
// the water share the same sun direction and respect reduced-motion mode.
import { Model } from './model.js';
import { buildSunset } from './cruise-sunset.js';
import { buildWater } from './cruise-water.js';
import { furnishCruise } from './cruise-furniture.js';
import { siteFixtures } from './scenery.js';
import { SLABS, WINTER_GARDEN, GARDEN_ROOF, PROPS, RAILS, ROUTES, ROOMS, WALLS, UPPER, DOORWAYS, BRIDGE, SKYWALK,
  deckEdge, groundHeight, upperHeight, stageLevel, poolDepth, bridgeX, rampY } from './cruise.js';

const T=globalThis.THREE;
const bone=0xf6efe1,navy=0x163544,paint=0xe0e8e5,steel=0x92aaaf,amber=0xd3944e;
const glowing=0xffe4a4,bronze=0x935225,cyan=0x92f4ec,half=Math.PI/2;
const axes=[-1,1];
const xyz=(x,y,z)=>new T.Vector3(x,y,z);
function batch(scene,geometry,material,name,shadow=true){
  const mesh=new T.Mesh(geometry,material);
  mesh.name=name;mesh.castShadow=shadow;mesh.receiveShadow=true;
  mesh.matrixAutoUpdate=false;scene.add(mesh);return mesh;
}

// Stagger caulked seams and bake grain at different scales, so the deck
// remains readable at grazing angles without per-pixel random noise.
function teak(){
  const c=document.createElement('canvas');c.width=c.height=1024;
  const ctx=c.getContext('2d');
  let seed=639;
  const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  ctx.fillStyle='#675644';ctx.fillRect(0,0,1024,1024);
  for(let i=0;i<32;i++){
    const y=i*32,offset=Math.floor(rand()*512);
    for(let j=-1;j<2;j++){
      const x=j*512+offset,t=rand()*20;
      ctx.fillStyle='rgb('+(211+t)+' '+(157+t)+' '+(104+t)+')';
      ctx.fillRect(x,y,510,30);
      ctx.fillStyle='#f3d8b6';ctx.fillRect(x,y,510,1);
      for(let k=0;k<100;k++){
        ctx.fillStyle=k%2?'rgba(79,37,16,.082)':'rgba(255,237,202,.11)';
        const start=rand()*460;
        ctx.fillRect(x+start,y+rand()*29,rand()*(510-start),.4+rand());
      }
    }
  }
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4;
  return map;
}

function decking(scene,structure,trim,glass,lit){
  const map=teak(),v=[],colors=[],indices=[],uv=[];
  const tileColor=new T.Color(),base=new T.Color(0xe8d8bf);
  // Keep the planking straight in world space even on curved sections.
  // Only the central pool, stage and lookout need a fine mesh.
  function patch(nx,nz,coords,upper){
    const start=v.length/3;
    for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++){
      const [x,z]=coords(i/nx,j/nz),y=upper?upperHeight(x,z):groundHeight(x,z);
      v.push(x,y,z);uv.push(x/7.6,z/6.4);
      tileColor.copy(base);
      if(!upper&&stageLevel(x,z)>.01)tileColor.setHex(0x343044);
      else if(!upper&&poolDepth(x,z)>.005)tileColor.setHex(0x1598b2);
      else if(!upper&&y<-.04)tileColor.setHex(0x926653);
      else if(upper)tileColor.setHex(0xf8eee6);
      colors.push(tileColor.r,tileColor.g,tileColor.b);
      if(i<nx&&j<nz){
        const a=start+i*(nz+1)+j,b=a+nz+1;
        indices.push(a,a+1,b,b,a+1,b+1);
      }
    }
  }
  const breaks=[-54,-51,-49,-46,-33,3,7,22,26,29,36,43,49,54];
  for(let i=1;i<breaks.length;i++){
    const a=breaks[i-1],b=breaks[i],fine=b>-33&&b<=26||b<=-49;
    patch(Math.ceil((b-a)*(fine?4:1)),fine?200:40,(u,t)=>{
      const x=a+(b-a)*u,left=deckEdge(x,-1);
      return [x,(deckEdge(x,1)+left)*t-left];
    },false);
  }
  for(const slab of SLABS){
    const {x1,x2,z1,z2}=slab,w=x2-x1,d=z2-z1;
    if(slab===SKYWALK){
      glass.box(0x93deec,(x1+x2)/2,UPPER-.095,(z1+z2)/2,w,.19,d);
      for(let x=x1;x<=x2;x+=1.5)structure.box(steel,x,UPPER-.12,(z1+z2)/2,.07,.2,d);
      lit.box(cyan,(x1+x2)/2,UPPER-.035,z1+.025,w,.04,.05);
    }else if(slab===BRIDGE){
      // Clear floor with a structural grid and a non-slip centre stripe.
      glass.box(0x84dbea,-7,UPPER-.095,0,4,.19,28);
      for(let i=-14;i<=14;i+=2)structure.box(steel,-7,UPPER-.17,i,4,.22,.10);
      for(const x of [-8.91,-5.09]){
        structure.box(navy,x,UPPER-.16,0,.2,.32,28);
        lit.box(cyan,x,UPPER+.006,0,.061,.012,28);
      }
      for(let i=-13;i<=13;i++)trim.box(bone,-7,UPPER+.006,i,.11,.01,.52);
    }else{
      patch(Math.ceil(w*1.8),Math.ceil(d*1.8),(u,t)=>[x1+w*u,z1+d*t],true);
      structure.box(bone,(x1+x2)/2,UPPER-.156,(z1+z2)/2,w,.25,d);
    }
  }
  const mesh=new T.BufferGeometry();
  mesh.setIndex(indices);
  for(const [name,data,size] of [['position',v,3],['uv',uv,2],['color',colors,3]])mesh.setAttribute(name,new T.Float32BufferAttribute(data,size));
  mesh.computeVertexNormals();
  batch(scene,mesh,new T.MeshStandardMaterial({map,roughness:.64,metalness:.065,vertexColors:true}),'柚木主甲板与观景台');

  // Edge caps, risers and railings share an evaluated centre line.
  const orientation=new T.Matrix4(),rotation=new T.Euler(),up=xyz(0,1,0);
  function beam(model,tone,p,q,width,h,overlap=.006){
    rotation.setFromRotationMatrix(orientation.lookAt(q,p,up));
    model.box(tone,(p.x+q.x)/2,(p.y+q.y)/2,(p.z+q.z)/2,width,h,p.distanceTo(q)+overlap,
      rotation.x,rotation.y,rotation.z);
  }
  const posts=new Set();
  function railing(at,length,upper){
    const count=Math.max(1,Math.ceil(length/1.9));
    for(let i=0;i<=count;i++){
      const p=at(i/count);
      const id=[p.x,p.y,p.z].join('/');
      if(!posts.has(id)){
        posts.add(id);
        structure.box(steel,p.x,p.y+.557,p.z,.074,1.11,.074);
        trim.box(navy,p.x,p.y+.08,p.z,.15,.16,.15);
      }
      if(!i)continue;
      const q=at((i-1)/count);
      function line(model,color,width,height,offset,overlap){
        beam(model,color,xyz(p.x,p.y+offset,p.z),xyz(q.x,q.y+offset,q.z),width,height,overlap);
      }
      line(structure,upper?bronze:bone,.122,.109,1.106);
      if(upper){
        line(glass,0x81cddd,.035,.91,.58);
        line(structure,navy,.16,.14,.035);
        line(lit,cyan,.175,.027,-.055,.036);
        line(structure,bone,.16,.285,-.21);
        if(p.y>4.22||q.y>4.22){
          const h=Math.max(p.y,q.y)-UPPER;
          structure.box(paint,(p.x+q.x)/2,UPPER+h*.5-.18,(p.z+q.z)/2,
            Math.max(.12,Math.abs(p.x-q.x)),h+.14,Math.max(.12,Math.abs(p.z-q.z)));
        }
      }else{
        for(const drop of [.35,.61,.87])line(structure,steel,.036,.038,drop);
        // Tuck the hull below the teak deck and let the trim wrap its end faces.
        line(structure,paint,.28,.28,.08,.036);
        line(structure,bone,.25,9.96,-5.02);
        line(structure,navy,.3,1.64,-2.74,.036);
        line(structure,amber,.32,.08,-1.7,.036);
      }
    }
  }
  for(const dir of axes){
    for(let j=1;j<breaks.length;j++){
      const x=breaks[j-1],length=breaks[j]-x;
      railing(t=>xyz(x+t*length,0,dir*deckEdge(x+t*length,dir)),length,false);
    }
    const end=dir*54,z=deckEdge(end,1);
    railing(t=>xyz(end,0,(t*2-1)*z),z*2,false);
  }
  for(const r of RAILS){
    const dx=r.w>r.d?r.w:0,dz=dx?0:r.d;
    railing(t=>{
      const x=r.x+(t-.5)*dx,z=r.z+(t-.5)*dz;
      return xyz(x,upperHeight(x,z),z);
    },dx+dz,true);
  }

  // Contrasting ceramic coping and brass edge strips outline the pool and
  // the dogleg crossing. The water surface is always below the walking deck.
  function trimCurve(sample,n,tone,w,h){
    let prior;
    for(let i=0;i<=n;i++){
      const p=sample(i/n);
      if(i)beam(trim,tone,prior,p,w,h);
      prior=p;
    }
  }
  for(const dir of axes){
    const sweep=Math.acos(-6/8.67);
    trimCurve(t=>{
      const a=sweep*(2*t-1),x=dir*(6+8.67*Math.cos(a)),z=8.67*Math.sin(a);
      return xyz(x,groundHeight(x,z)+.025,z);
    },80,bone,.26,.054);
    trimCurve(t=>{const z=-8.6+17.2*t;return xyz(bridgeX(z)+dir*1.4,.034,z);},36,bronze,.135,.07);
    for(const z of [-3.6,3.6])trim.box(amber,bridgeX(z)+dir*1.26,.04,z,.18,.09,.8);
  }
  trimCurve(t=>xyz(-20+3.19*Math.sin(t*2*Math.PI),.025,9+3.19*Math.cos(t*2*Math.PI)),46,bone,.22,.05);
  for(const z of [-9,9])structure.box(0xf0dcc3,-51.4,.035,z,4.8,.07,.25);
  for(const dir of axes){
    trimCurve(t=>{const x=8+t*8,z=-3.5+dir*1.62;return xyz(x,groundHeight(x,z)+.024,z);},30,amber,.085,.046);
  }
  // The stepped apron follows the same gradient used by the movement solver.
  // Leave the eastern sector open where the runway joins the main stage.
  for(let k=0;k<6;k++){
    const radius=5.22-k*.375,top=.108+k*.133;
    const edge=t=>xyz(10+radius*Math.cos(.73+4.82*t),top,-3.5+radius*Math.sin(.73+4.82*t));
    trimCurve(edge,52,0x242735,.38,.12);
    trimCurve(t=>edge(t).add(xyz(0,.063,0)),52,k%2?glowing:bronze,.055,.015);
  }
  for(const r of ROUTES){
    const x=(r.x1+r.x2)/2,w=r.x2-r.x1,d=(r.top-r.bottom)/16,sign=Math.sign(d);
    for(let j=0;j<16;j++){
      const z=r.bottom+(j+.5)*d,y=UPPER*(j+1)/16;
      structure.box(paint,x,y/2-.038,z,w-.026,y-.032,Math.abs(d)+.008);
      structure.box(0xc49061,x,y-.022,z,w,.065,Math.abs(d));
      trim.box(bronze,x,y+.016,z-sign*.22,w-.12,.014,.061);
      if(j%2===0)for(const edge of [r.x1+.11,r.x2-.11]){
        structure.box(steel,edge,y+.48,z,.063,1.03,.063);
        lit.box(glowing,edge+(x-edge)*.18,y-.11,z-sign*(Math.abs(d)/2+.008),.35,.047,.034);
      }
    }
    for(const edge of [r.x1+.11,r.x2-.11]){
      for(const y of [.48,1.055]){
        const p=z=>xyz(edge,rampY(r,z)+y,z);
        beam(structure,y<1?steel:bronze,p(r.bottom),p(r.top),.103,.103);
      }
    }
  }
}

// The garden shares the static hull, glazing and lamp batches. Only the
// full-height windows below the eaves are handled by breakable site fixtures.
function winterGarden(body,trim,lights,glass){
  const {x,z,run,depth,eave,ridge}=GARDEN_ROOF;
  const foam=0x87dee3,brass=0xaa7943,rise=ridge-eave;
  const slope=Math.atan2(rise,run),length=Math.hypot(run,rise);
  const gable=new T.BufferGeometry();
  gable.setAttribute('position',new T.Float32BufferAttribute([-run,0,0,run,0,0,0,rise,0],3));
  gable.computeVertexNormals();
  for(const side of axes){
    const edge=x+run*side,mid=x+run*.5*side,end=z+side*(depth/2-.2);
    body.box(navy,edge,3.58,z,.2,.27,depth+.1);
    trim.box(brass,edge,3.63,z,.216,.055,depth+.12);
    glass.box(foam,mid,eave+rise*.5,z,length,.05,depth,0,0,-side*slope);
    for(let i=0;i<=8;i++){
      body.box(navy,mid,eave+rise*.5,z+depth*(i/8-.5),length+.06,.12,.1,0,0,-side*slope);
    }
    body.box(navy,x,3.55,end,2*run,.2,.16);
    trim.box(brass,x,3.59,end,2*run,.038,.19);
    for(const face of axes)glass.add(gable,foam,x,eave,end,1,1,1,0,face>0?0:Math.PI);
    for(let j=-5;j<=5;j++){
      const height=rise*(1-Math.abs(j)/6);
      trim.box(brass,x+run*j/6,eave+height/2,end,.045,height,.057);
    }
    for(const corner of axes)body.box(navy,x+corner*(run-.1),1.73,end,.2,3.46,.22);
  }
  body.box(navy,x,ridge,z,.15,.16,depth+.2);
  for(const offset of [-4.1,0,4.1]){
    trim.tube(brass,x,(ridge+3.5)/2,z+offset,.025,ridge-3.5,.025);
    lights.ball(0xffd383,x,3.28,z+offset,.235,.235,.235);
    trim.tube(navy,x,3.5,z+offset,.34,.08,.34);
  }
}

function architecture(scene,body,trim,lights){
  const signs=[];
  function sign(x,y,z,w,angle,top,sub,hanging=false){signs.push({x,y,z,w,angle,top,sub,hanging});}
  for(const b of [...WALLS,...PROPS.filter(b=>b.kind==='pillar')]){
    const {kind,x,y,z,w,d,h}=b;
    if(kind==='glass'||kind==='skylight')continue;
    body.box(kind==='frame'?navy:kind==='pillar'?paint:bone,x,y+h/2,z,w,h,d);
    if(kind==='roof'){
      body.box(navy,x,y+.03,z,w+.12,.08,d+.12);
      for(const side of axes)lights.box(glowing,x,y-.021,z+side*(d/2-.7),w-1.4,.018,.078);
    }else if(kind==='pillar'){
      for(const h of [.12,3.62])body.box(navy,x,h,z,w+.06,.19,d+.06);
      trim.box(amber,x,.27,z,w+.08,.059,d+.08);
    }else if(h>2.6){
      for(const h of [.23,2.8])trim.box(amber,x,y+h,z,w+.022,.055,d+.023);
      body.box(navy,x,y+.08,z,w+.042,.15,d+.042);
    }
  }
  for(const d of DOORWAYS){
    const across=d.w>d.d;
    const span=Math.max(d.w,d.d);
    for(const s of axes){
      const x=d.x+(across?s*span/2:0),z=d.z+(across?0:s*span/2);
      body.box(navy,x,d.y+1.28,z,across?.14:.34,2.56,across?.34:.14);
      lights.box(glowing,x,d.y+1.8,z,across?.055:.355,1.05,across?.355:.055);
    }
    body.box(navy,d.x,d.y+2.57,d.z,across?span+.14:.34,.21,across?.34:span+.14);
  }
  const names=[['海景餐厅','OCEAN  /  DINING'],['悬海酒吧','HORIZON  /  SKY BAR'],['驾驶舱','BRIDGE  /  CREW']];
  for(const [i,r] of ROOMS.entries()){
    if(r===WINTER_GARDEN){
      sign(r.x1-.14,3.05,-3.15,3.28,-half,'玻璃冬园','WINTER GARDEN');
      sign(r.x2+.14,3.05,1.65,3.28,half,'玻璃冬园','WINTER GARDEN');
      continue;
    }
    sign(r.x1-.113,r.y+3.02,i===2?0:15.5,3.7,-half,...names[i]);
    sign((r.x1+r.x2)/2,r.y+3.02,r.z1-.115,4,Math.PI,...names[i]);
    for(let x=r.x1+2;x<r.x2;x+=3){
      for(const z of [r.z1+1,r.z2-1]){
        body.tube(navy,x,r.y+3.3,z,.07,.34,.07);
        lights.tube(glowing,x,r.y+3.08,z,.54,.22,.54);
      }
    }
  }
  sign(-37.81,3.39,0,4.25,-half,'星 澜 号','A U R O R A     /     0 3',true);
  sign(-19.35,3.49,-12,3.2,-half,'玻璃冬园','WINTER GARDEN',true);
  sign(-18.92,3.48,17,3.4,-half,'天际步道','SKY WALK',true);
  sign(23.3,3.24,-7.5,4,half,'水上剧场','STAGE');
  // Ship's signal mast rises from the outboard face of the upper console.
  // Leave the walking lanes around the helm clear.
  const mast=PROPS.find(b=>b.kind==='radar'&&b.y>UPPER);
  const mx=mast.x+.57,my=mast.y+mast.h;
  body.tube(bone,mx,my+2.38,0,.18,5.48,.18);
  body.tube(steel,mx,my+5.82,0,.046,1.47,.046);
  lights.ball(0xfc664c,mx,my+6.58,0,.088,.115,.088);
  for(const side of axes){
    body.tube(paint,mx,my+1.4,side*1.38,.106,3.42,.106,side*.94);
    body.box(navy,mx,my+2.47,side*2.78,1.03,.17,1.05);
    body.ball(bone,mx,my+3.06,side*2.78,.61,.74,.61);
    lights.box(side>0?cyan:0xff5435,mx,my+2.51,side*3.32,.42,.1,.074);
    trim.tube(steel,mx,my+4.8,side*1.02,.036,1.68,.036);
  }
  body.box(bone,mx,my+4,0,.43,.19,3.18);
  body.box(navy,mx,my+4.5,0,.35,.29,2.8);
  // A single atlas for bilingual lettering, inset into the dark sign blades.
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=1024;
  const ctx=canvas.getContext('2d'),rows=8;
  const verts=[],tex=[],ndx=[];
  for(const [i,{x,y,z,w,angle,top,sub,hanging}] of signs.entries()){
    const u=i%2*512,v=Math.floor(i/2)*128;
    ctx.fillStyle='#102f40';ctx.fillRect(u,v,512,128);
    ctx.fillStyle='#dfac65';ctx.fillRect(u+14,v+14,6,100);
    ctx.fillStyle='#fff0cf';ctx.font='600 51px sans-serif';ctx.fillText(top,u+40,v+65);
    ctx.fillStyle='#8cd7db';ctx.font='500 25px sans-serif';ctx.fillText(sub,u+42,v+106);
    const h=w*.202;
    for(const face of (hanging?[1,-1]:[1])){
      const base=verts.length/3;
      for(const [dx,dy] of [[-1,1],[-1,-1],[1,-1],[1,1]]){
        verts.push(x+face*dx*Math.cos(angle)*w/2+(face-1)*.05*Math.sin(angle),y+dy*h/2,
          z-face*dx*Math.sin(angle)*w/2+(face-1)*.05*Math.cos(angle));
        tex.push((u+(dx>0?509:3))/1024,1-(v+(dy>0?3:125))/(128*rows));
      }
      ndx.push(base,base+1,base+2,base,base+2,base+3);
    }
    body.box(navy,x-Math.sin(angle)*.05,y,z-Math.cos(angle)*.05,w+.07,h+.06,.075,0,angle);
    if(hanging)for(const end of axes)body.box(steel,x,y+(3.92-y)/2,z+end*w*.35,.059,3.92-y,.059);
  }
  const signGeo=new T.BufferGeometry(),map=new T.CanvasTexture(canvas);
  map.anisotropy=4;map.colorSpace=T.SRGBColorSpace;
  signGeo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  signGeo.setAttribute('uv',new T.Float32BufferAttribute(tex,2));signGeo.setIndex(ndx);
  batch(scene,signGeo,new T.MeshBasicMaterial({map}),'星澜号 · 导览牌',false);
}

export function buildCruise(scene,renderer){
  const sunset=buildSunset(scene,renderer);
  const body=new Model(),trim=new Model(),light=new Model(),glass=new Model();
  decking(scene,body,trim,glass,light);
  architecture(scene,body,trim,light);
  winterGarden(body,trim,light,glass);
  const water=buildWater(scene);
  const fittings=furnishCruise(scene,PROPS);
  const paintFinish=new T.MeshStandardMaterial({vertexColors:true,metalness:.24,roughness:.43});
  batch(scene,body.geometry(),paintFinish,'星澜号 · 船舷与舱室');
  batch(scene,trim.geometry(),paintFinish,'星澜号 · 甲板镶边',false);
  batch(scene,glass.geometry(),new T.MeshStandardMaterial({vertexColors:true,transparent:true,opacity:.29,depthWrite:false,roughness:.15,metalness:.18}),'星澜号 · 冬园斜顶、玻璃步道与护栏',false);
  batch(scene,light.geometry(),new T.MeshBasicMaterial({vertexColors:true}),'星澜号 · 引导灯',false);
  const fixtures=siteFixtures(scene,WALLS.filter(b=>b.kind==='glass'));
  return {
    step:water.step,splash:water.step,
    rebind:next=>sunset.rebind(next),
    update(game,camera,profile,time,reduced){
      sunset.update(game,camera,profile,time,reduced);
      fittings(game,camera,profile,time,reduced);
      fixtures(game);
      water.update(game,time,profile,reduced);
    }
  };
}
