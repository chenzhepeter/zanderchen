// Tideport. Physical outlines, glass and stair treads come from the same set
// of rectangles used by the two navigation layers.
import { SLABS, SOLIDS, DOORWAYS, ROUTES, STAIR_RAIL, UPPER } from './port.js';
import { buildHarbor } from './harbor.js';
import { siteFixtures } from './scenery.js';
import { portSurface } from './soundscape.js';
import { Model } from './model.js';
import { containerSkin, metal, tint, wetYard } from './port-materials.js';

const T=globalThis.THREE,half=Math.PI/2;
const ink=0x20292f,slate=0x475c67,steel=0x7f939e,silver=0xb0b7b8,ochre=0xf4aa36,red=0x9f3323;
const warm=0xffe6b0,cool=0xc4e7ff;

function batch(scene,model,material,shadow=true){
  const mesh=new T.Mesh(model.geometry(),material);
  mesh.receiveShadow=true;mesh.castShadow=shadow;
  mesh.matrixAutoUpdate=false;
  scene.add(mesh);
  return mesh;
}

// The long dimension is local X. Use the same fittings on both orientations.
function mount(b,model){
  const turned=b.w<b.d;
  const offset=(x,y,z)=>[b.x+(turned?-z:x),b.y+y,b.z+(turned?x:z)];
  const box=(tone,x,y,z,w,h,d,roll=0,m=model)=>
    m.box(tone,...offset(x,y,z),w,h,d,0,turned?-half:0,roll);
  return {box,offset,length:Math.max(b.w,b.d),depth:Math.min(b.w,b.d),turned};
}

// Rib flanks have actual normals, so an approaching container changes with
// viewpoint. Its flat ends and roof sample a clean area of the same paint.
function cargoGeometry(){
  const g=new T.BoxGeometry(1,1,1,128,1,1);
  const {position:p,normal:n,uv}=g.attributes;
  for(let i=0;i<p.count;i++){
    if(Math.abs(n.getZ(i))>.5){
      const j=Math.round((p.getX(i)+.5)*128);
      if(j%4===1||j%4===2)p.setZ(i,p.getZ(i)*.966);
      uv.setY(i,.25+.75*uv.getY(i));
    }else{
      uv.setY(i,.006+.238*uv.getY(i));
    }
  }
  // Only the two ribbed faces need subdivisions. Collapse each flat
  // face to the first and last corners of the BoxGeometry triangle strip.
  const index=g.index.array,faces=[];
  for(const {start,count} of g.groups){
    if(Math.abs(n.getZ(index[start]))>.5)faces.push(...index.subarray(start,start+count));
    else{
      const a=index[start],b=index[start+1],c=index[start+count-2],d=index[start+count-1];
      faces.push(a,b,d,b,c,d);
    }
  }
  g.clearGroups();g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

function containers(scene,bodies,hardware){
  const groups=new Map(),geometry=cargoGeometry();
  SOLIDS.forEach((b,i)=>{
    const tunnel=b.kind==='tunnel';
    if(!tunnel&&b.kind!=='container'&&b.kind!=='reefer')return;
    const color=tint(b,i);
    if(tunnel&&b.y>0){
      bodies.box(red,b.x,b.y+b.h/2,b.z,b.w,b.h,b.d);
      for(const s of [-1,1]){
        bodies.box(ink,b.x+s*3.92,2.71,0,.17,.19,3.4);
        hardware.box(ochre,b.x+s*4.015,2.71,0,.025,.08,3.1);
      }
      return;
    }
    if(!groups.has(color))groups.set(color,[]);
    groups.get(color).push(b);
    const {box,length:l,depth:d}=mount(b,hardware);
    for(const s of [-1,1]){
      for(const y of [.071,b.h-.071]){
        box(color,0,y,s*d*.5,l,.133,.087);
        box(ink,0,y+(y<1?.074:-.074),s*d*.5,l,.013,.025);
      }
      for(const end of [-1,1]){
        box(color,end*(l/2-.064),b.h/2,s*d*.5,.134,b.h,.095);
        for(const y of [.08,b.h-.08])box(slate,end*(l/2-.064),y,s*d*.5,.15,.145,.118);
      }
      if(tunnel)continue;
      if(b.kind==='reefer'&&s===1){
        box(0x656d70,l/2+.014,1.46,0,.08,2.53,2.35);
        for(let k=0;k<14;k++)box(silver,l/2+.06,1.42+k*.083,0,.07,.042,2.26);
        box(ink,l/2+.065,.76,0,.04,.91,2.04);
        for(let k=0;k<6;k++)box(steel,l/2+.105,.4+k*.13,0,.065,.034,2.02);
        continue;
      }
      const x=s*(l*.5+.025);
      box(ink,x,1.42,0,.05,2.72,.055);
      for(const side of [-1,1]){
        for(let k=0;k<4;k++)box(color,x,.52+k*.61,side*.62,.065,.24,1.09);
        for(const pos of [.24,.96]){
          box(silver,x+s*.065,1.42,side*pos,.046,2.59,.052);
          for(const y of [.32,1.05,2.54])box(slate,x+s*.068,y,side*pos,.075,.08,.127);
          box(steel,x+s*.078,.92,side*(pos+.12),.057,.05,.37);
        }
        for(const y of [.3,1.38,2.55])box(steel,x+s*.064,y,side*1.17,.08,.093,.2);
      }
      box(0xe5dbb1,x+s*.073,1.79,-.56,.02,.23,.39);
      box(ochre,x+s*.07,.43,.54,.02,.21,.28);
    }
  });
  const transform=new T.Object3D();
  for(const [tone,items] of groups){
    const mesh=new T.InstancedMesh(geometry,containerSkin(tone),items.length);
    mesh.name='货柜';mesh.receiveShadow=mesh.castShadow=true;
    items.forEach((b,i)=>{
      transform.rotation.y=b.d>b.w?-half:0;
      transform.position.set(b.x,b.y+b.h*.5,b.z);
      transform.scale.set(Math.max(b.w,b.d),b.h,Math.min(b.w,b.d));
      transform.updateMatrix();mesh.setMatrixAt(i,transform.matrix);
    });
    scene.add(mesh);
  }
}

function machinery(b,model,lights){
  const {box,length:l,depth:d,offset,turned}=mount(b,model);
  const truck=b.kind==='truck',glass=0x263f4e;
  const r=truck?.49:.335,height=truck?2.64:2.18;
  box(ink,0,.46,0,l*.95,.36,d*.82);
  if(truck){
    box(0x465767,-1.17,1.65,0,4.48,1.98,2.52);
    box(0xbec2b7,2.33,1.12,0,2.17,1.05,2.46);
    box(glass,2.34,2.05,0,2.05,.87,2.37);
    box(silver,2.34,2.55,0,2.19,.16,2.51);
    box(ink,3.437,1.17,0,.056,.58,1.48);
    box(slate,3.49,.69,0,.09,.22,2.58);
    for(let i=0;i<6;i++)box(steel,3.475,.97+.079*i,0,.02,.026,1.45);
    for(const side of [-1,1]){
      box(warm,3.45,1.03,side*.97,.06,.21,.37,0,lights);
      box(silver,2.41,2.04,side*1.187,.08,.89,.08);
      box(slate,3.05,2.11,side*1.38,.17,.35,.13);
      for(let i=0;i<9;i++)box(steel,-3.26+i*.52,1.64,side*1.261,.033,1.96,.034);
      box(ochre,-1.17,.84,side*1.28,4.44,.088,.026);
    }
  }else{
    box(ochre,-.31,.79,0,l*.71,.56,d*.92);
    box(ochre,-l*.335,1.17,0,.67,.43,d*.88);
    box(ink,-.24,1.19,0,.44,.24,.77);
    box(ink,-.48,1.43,0,.14,.51,.77);
    box(slate,-.08,height-.07,0,1.59,.14,d*.89);
    for(const side of [-1,1]){
      box(ink,l*.434,1.1,.42*side,.13,2.2,.123);
      box(steel,l*.38,1.09,.42*side,.055,2.14,.045);
      box(ink,.43,1.55,side*d*.4,.07,1.25,.066);
      box(ink,-.7,1.63,side*d*.4,.07,.98,.066);
      box(warm,.72,2,side*.51,.084,.11,.15,0,lights);
    }
    box(steel,l*.44,.32,0,.12,.16,1.22);
    box(ochre,l*.44,.55,0,.12,.15,1.22);
  }
  for(const s of [-1,1])for(const k of truck?[-.365,-.195,.34]:[-.29,.25]){
    const x=l*k;
    const wheel=(tone,z,radius,width)=>model.tube(tone,...offset(x,r,z*s),radius,width,radius,turned?0:half,0,turned?half:0);
    wheel(ink,d*.435,r,.28);wheel(steel,d*.435+.147,r*.57,.029);wheel(slate,d*.435+.17,r*.32,.025);
  }
}

function furnishings(b,model,trim,lights){
  const {box,length:l,depth:d}=mount(b,model),h=b.h;
  if(b.kind==='truck'||b.kind==='forklift')return machinery(b,model,lights);
  if(b.kind==='crate'){
    box(0x947148,0,h/2,0,l,h,d);
    const plank=0xb5976b;
    for(const s of [-1,1]){
      for(const y of [.084,h-.084]){
        box(plank,0,y,s*d/2,l,.16,.064);
        box(plank,s*l*.5,y,0,.064,.16,d);
      }
      for(const x of [-.44,0,.44])box(plank,x*l,h/2,s*d/2,.095,h-.044,.076);
      for(let k=1;k<h/.23;k++)box(0x644a33,0,k*.23,s*d*.5,l,.015,.009);
      box(0xd6ccab,l*.24,h*.65,s*(d/2+.016),.265,.196,.017);
      box(slate,l*.32*s,h/2,0,.05,h+.03,d+.044);
      box(steel,s*l/2,h/2,0,.03,h+.042,.05);
    }
  }else if(b.kind==='barrier'){
    box(0x999993,0,h*.22,0,l,h*.44,d);
    box(0xd7cdb4,0,h*.7,0,l,h*.6,d*.55);
    for(const s of [-1,1]){
      box(ochre,0,h*.76,s*d*.28,l,.37,.038);
      for(let x=.22;x<l-.05;x+=.48)box(ink,x-l/2,h*.76,s*(d*.28+.025),.19,.39,.021,-.42);
    }
  }else if(b.kind==='pillar'){
    box(slate,0,h*.5,0,l,h,d);
    box(ink,0,.17,0,l+.13,.34,d+.13);
    for(const y of [.42,.68,.94,1.2])box(ochre,0,y,0,l+.022,.123,d+.022);
    box(steel,0,h-.17,0,l+.18,.28,d+.18);
  }else if(b.kind==='rail'){
    for(const y of [.15,.57,1.07])box(y>.95?ochre:slate,0,y,0,l,y<.2?.24:.075,d);
    const count=Math.ceil(l/2.15);
    for(let i=0;i<=count;i++)box(ochre,(l-.086)*(i/count-.5),.565,0,.075,1.055,.075);
  }else if(b.kind==='wall'){
    const perimeter=l>40;
    const paint=perimeter?0x647480:0x819196;
    if(h<1.6)return box(paint,0,h/2,0,l,h,d);
    const base=.68,cap=.17;
    box(paint,0,(base+h-cap)/2,0,l,h-base-cap,d);
    box(slate,0,.34,0,l,.68,d+.025);
    box(ink,0,h-cap/2,0,l+.03,cap,d+.09);
    box(ochre,0,.72,0,l+.03,.043,d+.045);
    for(let x=-l/2+.075;x<l/2;x+=perimeter?4:2.7)box(slate,x,(h-cap)/2,0,.105,h-cap,d+.064);
    if(!perimeter)for(let x=-l/2+.16;x<l/2;x+=.18)box(silver,x,h*.58,0,.025,h*.74,d+.018,0,trim);
  }else if(b.kind==='roof'){
    box(slate,0,h/2,0,l,h,d);
    for(let x=-l/2+.32;x<l/2;x+=2.6){
      box(ink,x,-.067,0,.135,.136,d);
      box(cool,x+.15,-.039,0,.135,.06,2.1,0,lights);
      box(steel,x,h+.025,0,.074,.053,d);
    }
  }else if(b.kind==='frame')box(ink,0,h/2,0,l,h,d);
}

function decks(structure,trim,lamps){
  for(const r of SLABS){
    const x=(r.x1+r.x2)/2,z=(r.z1+r.z2)/2,w=r.x2-r.x1,d=r.z2-r.z1;
    structure.box(0x586671,x,UPPER-.14,z,w,.28,d);
    for(let u=r.x1+.23;u<r.x2;u+=2.25){
      structure.box(ink,u,UPPER-.336,z,.148,.115,d);
      trim.box(0x37414a,u,UPPER+.002,z,.019,.005,d);
    }
    for(let v=r.z1+.13;v<r.z2;v+=2.25)trim.box(0x394650,x,UPPER+.004,v,w,.005,.018);
    for(const v of [r.z1+.135,r.z2-.135])trim.box(0xd7b369,x,UPPER+.009,v,w,.007,.063);
  }
  for(const r of ROUTES){
    const x=(r.x1+r.x2)/2,w=r.x2-r.x1,s=(r.z2-r.z1)/16;
    const sides=[r.x1+STAIR_RAIL.inset,r.x2-STAIR_RAIL.inset];
    for(let i=0;i<16;i++){
      const h=(i+1)*UPPER/16,z=r.z2-(i+.5)*s;
      structure.box(0x3d4e59,x,h*.5,z,w,h,s);
      structure.box(steel,x,h-.016,z,w+.023,.068,s+.014);
      trim.box(ochre,x,h+.021,z+s*.42,w-.12,.008,.059);
      if(i%3===0)for(const u of sides){
        structure.box(ochre,u,h+.446,z,.077,.95,.084);
        lamps.box(warm,u+(u<x?.19:-.19),h-.097,z+s*.5+.012,.21,.04,.023);
      }
    }
    for(const u of sides){
      const run=r.z2-r.z1;
      structure.box(slate,u,1.74,r.z2,.086,3.48,.086);
      for(const y of [.1,.62,STAIR_RAIL.top])structure.box(y<.2?ink:ochre,u,UPPER/2+y,(r.z1+r.z2)/2,STAIR_RAIL.width,.107,Math.hypot(UPPER,run),Math.atan2(UPPER,run));
    }
    structure.box(ink,x,3.18,r.z2,w-.06,.58,.12);
    lamps.box(warm,x,2.88,r.z2,w*.68,.022,.087);
  }
  for(const b of DOORWAYS){
    const {box,length:l}=mount(b,structure);
    box(ink,0,2.59,0,l+.27,.14,.36);
    box(0xfdd38e,0,2.565,0,l*.82,.042,.384,0,lamps);
    for(const s of [-1,1]){
      box(ink,s*(l/2+.053),1.27,0,.13,2.55,.36);
      for(const y of [.27,.53,.79,1.05,2.15,2.41])box(ochre,s*(l/2+.053),y,0,.14,.135,.38);
    }
  }
}

function boards(scene){
  // One atlas for all location signs and the berth numbers.
  const list=[];
  function sign(x,y,z,w,h,yaw,title,code,tone='#134652'){
    list.push({x,y,z,w,h,yaw,title,code,tone});
  }
  for(const r of ROUTES){
    const x=(r.x1+r.x2)/2;
    sign(x,3.18,r.z2+.069,r.x2-r.x1-.13,.53,0,r.name,'↑  '+r.tag+'   /   UPPER DECK');
  }
  sign(-19.16,3.12,-19.4,3.62,.74,-half,'检修仓库','MAINTENANCE   /   07');
  sign(5.16,3.12,-19.4,3.62,.74,half,'检修仓库','MAINTENANCE   /   07');
  sign(-7.7,2.44,-13.83,5.44,1.13,0,'潮汐港   07','TIDEPORT    /    REPAIR SHED');
  sign(18,7.1,18.16,7.1,.65,0,'岸桥调度台','07   /   QUAY CONTROL','#92521a');
  sign(12.86,7.1,14,3,.53,-half,'岸桥调度台','07   /   QUAY CONTROL','#92521a');
  sign(18,7.1,9.85,4.63,.49,Math.PI,'岸桥调度台','07   /   QUAY CONTROL','#92521a');
  sign(18,3.22,-23.58,5.47,.75,0,'冷链查验区','07   /   COLD STORAGE');
  sign(-39.87,1.75,0,5,.93,half,'西闸  07','TIDEPORT   /   WEST GATE');
  for(const x of [-14,-2])for(const s of [-1,1]){
    sign(x+s*4.041,2.72,0,2.71,.31,s*half,'穿箱通道','07   /   THROUGH');
  }
  const c=document.createElement('canvas');c.width=1024;c.height=2048;
  const pen=c.getContext('2d'),positions=[],indices=[],uv=[],p=new T.Vector3();
  list.forEach(({x,y,z,w,h,yaw,title,code,tone},i)=>{
    const u=(i%2)*512,v=Math.floor(i/2)*192;
    pen.fillStyle=tone;pen.fillRect(u,v,512,192);
    pen.strokeStyle='#bbcec9';pen.lineWidth=3;pen.strokeRect(u+7,v+7,498,178);
    pen.fillStyle='#ffca6a';pen.fillRect(u+24,v+29,8,133);
    // Rasterise in physical sign proportions even for narrow lintels.
    const sx=512*h/(192*w),span=440/sx;
    pen.save();pen.translate(u+49,v);pen.scale(sx,1);pen.textBaseline='middle';
    pen.fillStyle='#fffcf1';
    if(w/h>=5){
      pen.font='bold 99px sans-serif';pen.fillText(title,0,98,span*.5);
      pen.fillStyle='#ffcf7b';pen.font='bold 47px monospace';pen.fillText(code,span*.54,98,span*.46);
    }else{
      pen.font='bold 81px sans-serif';pen.fillText(title,0,70,span);
      pen.font='bold 40px monospace';pen.fillText(code,0,143,span);
    }
    pen.restore();
    const a=positions.length/3;
    for(const [s,t] of [[0,0],[1,0],[1,1],[0,1]]){
      p.set(x+(s-.5)*w*Math.cos(yaw),y+(t-.5)*h,z-(s-.5)*w*Math.sin(yaw));
      positions.push(...p.toArray());uv.push((u+3+s*506)/1024,1-(v+3+(1-t)*186)/2048);
    }
    indices.push(a,a+1,a+2,a,a+2,a+3);
  });
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  scene.add(new T.Mesh(g,new T.MeshBasicMaterial({map})));
}

// Share the footfall clock and material classification with the audio.
// One fixed buffer covers up to 12 simultaneous splashes.
function wetFootsteps(scene){
  const count=12,perStep=7;
  const g=new T.BufferGeometry(),now={value:0};
  const origin=new T.BufferAttribute(new Float32Array(count*perStep*3),3).setUsage(T.DynamicDrawUsage);
  g.setAttribute('position',origin);
  const spray=new T.Points(g,new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{now},
    vertexShader:`
      uniform float now;
      varying float opacity;
      void main(){
        float age=now-position.y;
        float t=clamp(age/.25,0.,1.);
        float a=float(gl_VertexID)*2.39996;
        float r=.045+t*(.23+.086*sin(a*3.));
        vec3 p=vec3(position.x+cos(a)*r,.016+t*(1.-t)*(.55+.25*cos(a*2.)),position.z+sin(a)*r);
        vec4 v=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(14./max(.1,-v.z),1.,9.);
        opacity=step(0.,age)*(1.-t)*.72;
      }`,
    fragmentShader:`
      varying float opacity;
      void main(){
        gl_FragColor=vec4(.82,.93,1.,opacity*(1.-smoothstep(.22,.5,length(gl_PointCoord-.5))));
      }`
  }));
  spray.frustumCulled=false;spray.layers.set(1);scene.add(spray);
  let current,slot=0,until=-1,enabled=false;
  return {
    step(game,e){
      if(!enabled||game!==current||e.y>.05||portSurface(e)!=='wet')return;
      const a=e.actor,s=Math.floor(a.gaitPhase/Math.PI)%2?.14:-.14;
      const x=e.x+s*Math.cos(a.yaw),z=e.z+s*Math.sin(a.yaw);
      for(let i=0;i<perStep;i++)origin.setXYZ(slot*perStep+i,x,game.time,z);
      origin.needsUpdate=true;slot=(slot+1)%count;until=game.time+.25;
    },
    update(game,time,active){
      if(game!==current){
        current=game;until=-1;slot=0;
        origin.array.fill(-1);origin.needsUpdate=true;
      }
      enabled=active;now.value=time;spray.visible=enabled&&time<until;
    }
  };
}

// A single camera-relative sheet of short streaks. The exposure mask is
// shared with the puddle shader, so drops end at overhead cover.
function weather(scene,mask){
  const rain=new T.BufferGeometry(),seeds=[];
  for(let i=0;i<680;i++){
    const x=Math.random(),y=Math.random(),z=Math.random();
    seeds.push(x,y,z,0,x,y,z,1);
  }
  rain.setAttribute('drop',new T.Float32BufferAttribute(seeds,4));
  rain.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(seeds.length*3/4),3));
  const clock={value:0};
  const mat=new T.ShaderMaterial({
    uniforms:{clock,cover:{value:mask}},transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec4 drop;
      uniform sampler2D cover;
      uniform float clock;
      varying float alpha;
      void main(){
        vec3 p=mod(drop.xyz*vec3(26.,14.,26.)+vec3(-1.2,-10.,.7)*clock-cameraPosition,vec3(26.,14.,26.))
             +cameraPosition-vec3(13.,7.,13.);
        vec2 uv=vec2(.5+p.x/80.,.5-p.z/56.);
        float roof=mix(texture2D(cover,uv).g,1.,step(4.3,p.y));
        if(p.y<7.7&&p.x>=12.8&&p.x<=23.2&&p.z>=9.8&&p.z<=18.2)roof=0.;
        alpha=roof*(1.-smoothstep(6.,13.,distance(cameraPosition,p)))*(.16-.12*drop.w);
        p+=drop.w*vec3(.021,.18,-.012);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying float alpha;
      void main(){gl_FragColor=vec4(.72,.84,.91,alpha);}
    `
  });
  const drops=new T.LineSegments(rain,mat);drops.frustumCulled=false;drops.layers.set(1);scene.add(drops);
  const vapor=new T.BufferGeometry(),puffs=[];
  for(const b of SOLIDS)if(b.kind==='reefer'&&b.y===0){
    const x=b.x+(b.w>b.d?b.w/2+.22:0),z=b.z+(b.w>b.d?0:b.d/2+.22);
    for(let i=0;i<5;i++)puffs.push(x,1.17,z);
  }
  vapor.setAttribute('position',new T.Float32BufferAttribute(puffs,3));
  const haze=new T.Points(vapor,new T.ShaderMaterial({
    uniforms:{clock},transparent:true,depthWrite:false,
    vertexShader:`
      uniform float clock;
      varying float weight;
      void main(){
        float t=fract(clock*.22+float(gl_VertexID%5)*.2);
        vec4 v=modelViewMatrix*vec4(position+vec3(-t*.48,t*.69,.57*t),1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp((.45+t*1.1)*360./max(.1,-v.z),2.,180.);
        weight=.09*sin(t*3.14159)*smoothstep(.65,2.,-v.z);
      }`,
    fragmentShader:`
      varying float weight;
      void main(){
        gl_FragColor=vec4(.84,.91,.95,weight*(1.-smoothstep(.05,.5,length(gl_PointCoord-.5))));
      }`
  }));
  haze.frustumCulled=false;haze.layers.set(1);scene.add(haze);
  return (time,reduced,profile)=>{
    clock.value=time;
    drops.visible=haze.visible=profile.details&&!reduced;
  };
}

export function buildPort(scene,renderer){
  const harbor=buildHarbor(scene,renderer);
  const ground=wetYard(scene,harbor.weatherTexture),rain=weather(scene,ground.mask),splashes=wetFootsteps(scene);
  const structure=new Model(),trim=new Model(),lamps=new Model();
  const paint=new T.MeshStandardMaterial({vertexColors:true,map:metal(),roughness:.58,metalness:.28});
  containers(scene,structure,trim);
  for(const b of SOLIDS)furnishings(b,structure,trim,lamps);
  decks(structure,trim,lamps);
  batch(scene,structure,paint);
  const extras=batch(scene,trim,paint,false);
  extras.layers.set(1);
  batch(scene,lamps,new T.MeshBasicMaterial({vertexColors:true}),false);
  boards(scene);
  const updateSites=siteFixtures(scene,SOLIDS.filter(b=>b.kind==='glass'));
  let last=0;
  return {
    step:splashes.step,
    rebind(next){
      ground.reset();harbor.rebind(next);renderer=next;
    },
    update(game,camera,profile,time,reduced){
      const dt=T.MathUtils.clamp(time-last,0,.1);last=time;
      extras.visible=profile.details;
      updateSites(game);
      rain(time,reduced,profile);
      splashes.update(game,time,profile.details&&!reduced);
      ground.update(renderer,camera,profile,time,reduced);
      harbor.update(game,camera,profile,dt);
      renderer.shadowMap.enabled=profile.shadows;
      if(harbor.sun.shadow.needsUpdate)renderer.shadowMap.needsUpdate=true;
    }
  };
}
