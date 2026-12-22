import { BOUNDS, UPPER, ROUTES, SOLIDS, SLABS, DOORWAYS } from './tower.js';
import { finish, bakeFloor, facade, signs, doorReader, monitor, ceiling, sky } from './finishes.js';
import { wayfinding, safetyGlass, glazing } from './wayfinding.js';
const T=globalThis.THREE;
export const unitBox=new T.BoxGeometry(1,1,1);
const basic=color=>new T.MeshBasicMaterial({color});
export const surface=(color,roughness=.66,metalness=.1,extra={})=>new T.MeshStandardMaterial({color,roughness,metalness,...extra});

// World-locked UVs keep the finish continuous across the slab cutouts. The
// second channel is a top-down projection for baked light and contact shadows.
function batch(scene,groups){
  const a=unitBox.attributes;
  const optional=[];
  for(const [mat,boxes] of groups){
    const p=[],n=[],uv=[],uv1=[],color=[],indices=[],scale=mat.userData.meters??1;
    const shade=!!mat.isMeshStandardMaterial&&!mat.transparent&&!mat.lightMap;
    // Floor coatings and ceilings cover existing solid slabs. Keep only the
    // exposed face (+Y, -Y or monitor +Z) rather than six coplanar sides.
    const face=mat.lightMap?2:mat.userData.face;
    const first=face===undefined?0:face*4,last=face===undefined?a.position.count:first+4;
    const boxIndex=face===undefined?unitBox.index.array:unitBox.index.array.subarray(0,6);
    for(const [x,y,z,w,h,d,bevel,tread] of boxes){
      const base=p.length/3;
      const tall=h>2.8&&h<4.1;
      for(let i=first;i<last;i++){
        const nx=a.normal.getX(i),ny=a.normal.getY(i),nz=a.normal.getZ(i);
        const inset=ny===1?2*bevel:0;
        const vx=x+a.position.getX(i)*(w-inset),vz=z+a.position.getZ(i)*(d-inset);
        const vy=y+a.position.getY(i)*h-(ny===0&&a.position.getY(i)>0?bevel:0);
        p.push(vx,vy,vz);n.push(nx,ny,nz);
        if(mat.userData.unitUV)uv.push(a.uv.getX(i),a.uv.getY(i));
        else uv.push((nx?-nx*vz:nz?nz*vx:vx)/scale,(ny?-ny*vz:vy)/scale);
        if(mat.lightMap)uv1.push((vx-BOUNDS.x1)/(BOUNDS.x2-BOUNDS.x1),(BOUNDS.z2-vz)/(BOUNDS.z2-BOUNDS.z1));
        if(shade){
          // Bounce from the warm panels and cool curtain wall. Vertex lighting
          // interpolates over large flat wall surfaces on every quality tier.
          const level=vy>UPPER-.02?UPPER:0;
          const foot=T.MathUtils.clamp((vy-level)/.83,0,1);
          const top=T.MathUtils.clamp((vy-level)/3.78,0,1);
          const sky=T.MathUtils.clamp((Math.max(Math.abs(vx),Math.abs(vz+2))-21)/12,0,1);
          let value=ny===1?1:ny===-1?.68:.59+.41*foot;
          if(tall&&!ny)value*=.63+top*.74;
          // Occlusion where a tread meets the next riser.
          if(tread&&ny===1&&vz<z)value*=.39;
          const warm=vx<-13?1.08:1;
          color.push(value*warm,value*(1+sky*.095),value*(1+sky*.24));
        }else if(face===3){
          // A continuous cool-to-warm shift over the ceiling slabs.
          color.push(1-vx*.006,1-vx*.001,1+vx*.0045);
        }
      }
      for(const i of boxIndex)indices.push(base+i);
      if(bevel){
        // Join each inset top edge to its vertical side. Eight triangles per
        // selected desk / stair / seat, sharing the parent material and batch.
        const top=y+h*.5;
        for(const [dx,dz] of [[0,1],[1,0],[0,-1],[-1,0]]){
          const k=p.length/3;
          for(const [s,r] of [[-1,0],[1,0],[1,bevel],[-1,bevel]]){
            const vx=x+(dx+s*dz)*(w*.5-r),vz=z+(dz-s*dx)*(d*.5-r);
            p.push(vx,top-bevel+r,vz);
            n.push(dx*Math.SQRT1_2,Math.SQRT1_2,dz*Math.SQRT1_2);
            uv.push(vx/scale,-vz/scale);
            const gain=tread&&dz<0?.5:1.04;
            color.push(gain,gain,gain);
          }
          indices.push(k,k+1,k+2,k,k+2,k+3);
        }
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(n,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    if(uv1.length)g.setAttribute('uv1',new T.Float32BufferAttribute(uv1,2));
    if(color.length)g.setAttribute('color',new T.Float32BufferAttribute(color,3));
    g.setIndex(indices);
    // Devices and instanced rails reuse some finishes without colour attributes.
    const material=color.length?mat.clone():mat;
    if(color.length)material.vertexColors=true;
    const mesh=new T.Mesh(g,material);
    mesh.castShadow=shade&&!mat.userData.decor;
    mesh.receiveShadow=!!mat.isMeshStandardMaterial&&!mat.transparent;
    if(mat.userData.decor)mesh.layers.set(1);
    if(mat.userData.optional)optional.push(mesh);
    scene.add(mesh);
  }
  return optional;
}

function instances(scene,geometry,material,transforms,shadow=true){
  const mesh=new T.InstancedMesh(geometry,material,transforms.length);
  for(const [i,t] of transforms.entries()){
    const [x,y,z,w,h,d,rx=0,ry=0,rz=0]=t;
    const matrix=new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ'));
    matrix.scale(new T.Vector3(w,h,d));matrix.setPosition(x,y,z);mesh.setMatrixAt(i,matrix);
  }
  mesh.castShadow=shadow;mesh.receiveShadow=shadow;
  scene.add(mesh);return mesh;
}

export function detail(parent,mat,geometry,x,y,z,w,h,d,shadow=false){
  const m=new T.Mesh(geometry,mat);
  m.position.set(x,y,z);m.scale.set(w,h,d);m.castShadow=shadow;m.receiveShadow=shadow;parent.add(m);return m;
}

export function worldLight(renderer,scene) {
  const studio=new T.Scene();
  studio.background=new T.Color(0x60788d);
  detail(studio,basic(0xffe4bd),unitBox,-7,2,0,1,8,10);
  detail(studio,basic(0xe0f5ff),unitBox,4,8,-5,16,1,11);
  detail(studio,basic(0x23333e),unitBox,0,-7,0,18,1,18);
  const generator=new T.PMREMGenerator(renderer);
  const environment=generator.fromScene(studio,.033);
  scene.environment=environment.texture;
  scene.environmentIntensity=.59;
  generator.dispose();
  studio.traverse(o=>{if(o.isMesh)o.material.dispose();});
  return environment;
}

export function buildTower(scene,renderer){
  const safe=new T.Color(0x548781),danger=new T.Color(0xb76b46);
  const m={
    stone:finish('limestone',0xb7c7ce,.38,3.35), oak:finish('oak',0xf2d5b5,.54,2.0),
    carpet:finish('carpet',0xb0c6d1,.94,2.5), concrete:finish('concrete',0xc2c9cc,.83,3),
    anodized:surface(0x344b54,.39,.56), trim:surface(0x25333a,.48,.43),
    cream:surface(0xe1ddd0,.58), brass:surface(0xc49751,.36,.62), cloth:surface(0x4c666c,.89),
    plant:surface(0x435d3c,.9), leaf:surface(0x698b4d,.78,0,{side:T.DoubleSide}), soil:surface(0x433933,.9),
    skyline:facade(),ceiling:ceiling(),monitor:monitor(),escape:basic(safe),
    panel:surface(0xbac8cf,.59,.13), fittings:surface(0x82929c,.34,.59),
    rooftop:basic(0x405566),
    glass:glazing(0x96bace,.21),
    rail:safetyGlass(true),
    led:basic(0xc0edf6),warm:basic(0xffdfaf),
  };
  for(const mat of [m.brass,m.fittings,m.rooftop])mat.userData.decor=true;
  for(const mat of [m.fittings,m.rooftop])mat.userData.optional=true;
  const ground=[m.stone.clone(),m.carpet],upper=[m.stone.clone(),m.carpet.clone()];
  const floors=[...ground,...upper];
  scene.background=new T.Color(0xb1ccdf);scene.fog=new T.FogExp2(0x9eb9cd,.0125);
  const dome=sky(scene);
  scene.add(new T.HemisphereLight(0xe3f3ff,0x9a8a76,1.39));
  let environment=worldLight(renderer,scene);
  const sun=new T.DirectionalLight(0xffe4be,2.64);
  sun.position.set(-26,56,22);sun.target.position.set(0,4,-2);sun.castShadow=true;
  sun.shadow.autoUpdate=false;
  renderer.shadowMap.autoUpdate=false;
  Object.assign(sun.shadow.camera,{left:-48,right:48,top:48,bottom:-48,near:.5,far:128});
  sun.shadow.normalBias=.042;sun.shadow.bias=-.00009;
  scene.add(sun,sun.target);
  // This map contains only permanent architecture. Characters, pickups,
  // breakable panes and objective devices are excluded even on the first frame.
  let shadowSize=-1;
  function configureShadows(profile){
    const size=profile.shadows?profile.shadowSize:0;
    if(size===shadowSize)return;
    shadowSize=size;
    // Keep Three's light and shadow sampler counts in sync when switching to
    // the no-shadow profile on an existing WebGL context.
    sun.castShadow=renderer.shadowMap.enabled=size>0;
    sun.intensity=size?2.64:1.26;
    if(sun.shadow.map){
      sun.shadow.map.dispose();
      sun.shadow.map=null;
    }
    if(!size)return;
    sun.shadow.mapSize.set(size,size);
    sun.shadow.needsUpdate=renderer.shadowMap.needsUpdate=true;
  }
  const group=new Map(),fixtures=[],windows=[],labels=[],rails=[],stems=[],leaves=[],readers=[];
  const box=(mat,x,y,z,w,h,d,bevel=0,tread=false)=>{
    if(!group.has(mat))group.set(mat,[]);
    group.get(mat).push([x,y,z,w,h,d,bevel,tread]);
  };
  const light=(x,y,z,w,d,soft=true)=>{
    box(m.trim,x,y+.06,z,w+.17,.12,d+.13);
    box(soft?m.warm:m.led,x,y-.013,z,w,.043,d);
    fixtures.push({x,y:y-.23,z,w,d,warm:soft});
  };
  const sign=(text,sub,x,y,z,width)=>{
    labels.push({text,sub,x,y,z,width});
    box(m.trim,x,y,z,width+.055,width*.25+.05,.09);
    box(m.brass,x,y-width*.125-.016,z,width+.06,.022,.104);
    const top=y+width*.125,ceiling=y>4?(Math.abs(x)>11?8.67:9.55):3.91;
    if(ceiling>9)box(m.anodized,x,9.47,z,21.8,.095,.096);
    if(top<ceiling)for(const side of [-1,1]){
      box(m.anodized,x+side*width*.39,(top+ceiling)/2,z,.032,ceiling-top,.032);
    }
  };

  box(ground[0],0,-.16,-2,30.2,.32,64);
  for(const x of [-24,24]){
    const side=Math.sign(x);
    box(ground[1],x,-.15,-2,17.8,.324,62.8);
    box(ground[0],side*33.45,-.16,-2,1.1,.32,64);
    for(const z of [-33.7,29.7])box(ground[0],x,-.16,z,17.8,.32,.6);
    box(m.concrete,side*22.5,8.84,-2,23,.32,64);
    box(m.ceiling,side*22.5,8.67,-2,23,.035,64);
    box(m.trim,side*11.14,9.05,-2,.4,.87,64);
    box(m.warm,side*10.925,8.83,-2,.034,.048,64);
    for(const y of [3.86,8.6]){
      box(m.anodized,side*15.08,y,-2,.18,.09,63.5);
      box(m.trim,side*32.8,y,-2,.22,.11,63.5);
      for(const z of [-28,-15,-4,6,14,24]){
        box(m.trim,side*15.1,y-.05,z,.4,.12,2.87);
        box(side<0?m.warm:m.led,side*15.1,y-.115,z,.165,.022,2.7);
      }
    }
    for(const z of [-28,-19,-9,2,12,23]){
      light(x,8.53,z,3.9,.21,x<0);
      if(!ROUTES.some(r=>x>r.x1&&x<r.x2&&z>r.z1&&z<r.z2)) light(x,3.78,z,3.25,.2,x<0);
    }
  }
  for(const r of SLABS){
    const w=r.x2-r.x1,d=r.z2-r.z1,x=(r.x1+r.x2)/2,z=(r.z1+r.z2)/2;
    box(m.concrete,x,UPPER-.15,z,w,.30,d);
    box(m.ceiling,x,UPPER-.31,z,w,.035,d);
    // Split only the top finish at corridor boundaries, not the collision slab.
    for(const [left,right,mat] of [[-34,-15.1,1],[-15.1,15.1,0],[15.1,34,1]]){
      const a=Math.max(left,r.x1),b=Math.min(right,r.x2);
      if(b>a)box(upper[mat],(a+b)/2,UPPER+.005,z,b-a,.012,d);
    }
  }
  for(const x of [-10.9,10.9]){
    for(const z of [-29,-16,-5,8,21,27]){
      box(m.stone,x,4.45,z,.84,8.9,.84);
      box(m.brass,x,UPPER+.07,z,.90,.12,.90);
      box(m.anodized,x,.17,z,.91,.34,.91);
      box(m.trim,x,8.61,z,.96,.51,.96);
      for(const floor of [0,UPPER]){
        box(m.trim,x,floor+2.11,z,.88,3.45,.26);
        box(m.warm,x,floor+2.18,z,.90,2.68,.044);
      }
    }
    box(m.trim,x,9.21,-2,.37,.42,63);
    box(m.trim,x*.958,UPPER-.14,-2,.18,.34,63);
    box(m.warm,x*.949,UPPER-.23,-2,.023,.038,63);
    for(const z of [-29,-14,0,17,24]){
      box(m.trim,x*.85,3.71,z+.25,3.05,.23,.16);
      box(m.anodized,x*.73,3.42,z+.25,.14,.53,.14);
      box(m.oak,x*.73,3.08,z+.25,.55,.34,1.62);
      light(x*.73,2.89,z+.25,.27,1.31);
    }
  }
  for(let i=0;i<20;i++){
    const z=-34+i*3.2;
    box(m.anodized,0,9.52,z,23,.23,.12);
    box(m.glass,0,9.57,z+1.6,21.7,.055,3.08);
    if(i%4===2){
      box(m.trim,0,9.04,z,21.7,.14,.21);
      for(const x of [-9,-6,-3,0,3,6,9])box(m.anodized,x,9.29,z,.07,.43,.11);
    }
  }
  for(const x of [-7,-3.5,0,3.5,7])box(m.anodized,x,9.55,-2,.10,.18,63);
  for(const z of [-11.5,2.15,5.87]){
    box(m.brass,0,UPPER-.09,z,20.6,.19,.13);
    box(m.warm,0,UPPER-.20,z,20.4,.03,.05);
  }
  for(let x=-32;x<34;x+=3.1){
    for(const z of [-34,30]){
      box(m.glass,x,4.45,z,3.0,8.9,.045);
      box(m.anodized,x-1.51,4.44,z,.095,8.9,.14);
    }
  }
  for(const x of [-34,34])for(let z=-32;z<30;z+=3.1){
    box(m.glass,x,4.44,z,.04,8.88,3.0);
    box(m.anodized,x,4.44,z-1.5,.16,8.9,.10);
  }
  for(const y of [.22,4.0,8.71]){
    for(const z of [-34,30])box(m.anodized,0,y,z,68,.16,.20);
    for(const x of [-34,34])box(m.anodized,x,y,-2,.20,.16,64);
  }

  function furniture(b){
    const {x,z,w,d,h,y,kind}=b;
    if(kind==='desk'||kind==='table'||kind==='exhibit'||kind==='case'||kind==='kiosk'){
      const table=kind==='table';
      box(kind==='case'?m.trim:m.oak,x,y+h*.68,z,w,h*.20,d,.024);
      box(m.anodized,x,y+h*.54,z,w*.95,.049,d*.95);
      for(const side of [-1,1]){
        box(m.trim,x+side*w*.39,y+h*.27,z,w*.105,h*.54,d*.74);
        box(m.brass,x+side*w*.38,y+.11,z,w*.15,.045,d*.8);
      }
      if(kind==='desk'||kind==='kiosk'){
        for(let i=-1;i<=1;i++) {
          if(w<3&&i!==0)continue;
          const xx=x+i*w*.25;
          box(m.trim,xx,y+h*.81,z-.07,.39,.035,.18);
          box(m.trim,xx,y+h*.98,z-.08,.63,.37,.061);
          box((i+Math.round(x+z))%4===0?m.anodized:m.monitor,xx,y+h*.98,z-.045,.59,.32,.009);
          box(m.fittings,xx,y+h*.84,z-.074,.076,.16,.041);
          box(m.panel,xx,y+h*.795,z+.30,.42,.028,.16);
          for(const offset of [-.05,0,.05])box(m.fittings,xx-.01,y+h*.811,z+.30+offset,.375,.014,.037);
          box(m.fittings,xx+.31,y+h*.80,z+.30,.063,.046,.095,.009);
        }
      }
      if(kind==='desk'||table){
        box(m.cloth,x-w*.19,y+h*.78+.021,z+d*.13,.28,.042,.35);
        box(m.cream,x-w*.19+.03,y+h*.78+.046,z+d*.13,.22,.012,.29);
        box(m.trim,x,y+h*.36,z-d*.33,w*.74,h*.41,.064);
        if(!table&&w>3){
          const xx=x+w*.16,zz=z+d*.36;
          box(m.anodized,xx,y+.24,zz,.065,.44,.065);
          box(m.trim,xx,y+.095,zz,.48,.07,.38);
          box(m.cloth,xx,y+.46,zz,.53,.11,.42);
          box(m.cloth,xx,y+.68,zz+.17,.51,.44,.071);
        }
      }
      if(kind==='exhibit'){
        box(m.trim,x,y+.88*h,z,w*.87,h*.19,d*.87);
        box(m.led,x,y+.958*h,z,w*.88,.025,d*.88);
        box(m.panel,x,y+.995*h,z,w*.82,.055,d*.82);
      }
      if(table)for(const s of [-1,1])for(const q of [-.34,0,.34]){
        box(m.cloth,x+s*(w/2-.34),y+.32,z+d*q,.45,.23,.45,.035);
        box(m.trim,x+s*(w/2-.27),y+.51,z+d*q,.089,.48,.44);
      }
    }else if(kind==='sofa'){
      box(m.cloth,x,y+.35,z,w,h*.62,d);
      box(m.trim,x,y+.11,z,w*.93,.18,d*.88);
      box(m.cloth,x,y+h*.68,z-d*.36,w-.06,h*.4,d*.25,.047);
      for(let i=0;i<4;i++){
        box(m.cloth,x-w*.375+i*w*.25,y+.46,z+d*.07,w*.239,.16,d*.59,.039);
      }
    }else if(kind==='planter'){
      box(m.oak,x,y+.28,z,w,.56,d,.024);
      box(m.fittings,x,y+.061,z,w+.012,.102,d+.012);
      box(m.soil,x,y+.56,z,w*.92,.045,d*.90);
      for(let i=0;i<7;i++){
        const a=i*2.39;
        const xx=x+Math.sin(a)*w*.34, zz=z+Math.cos(a)*d*.31;
        stems.push([xx,y+.73,zz,.018,.43,.018]);
        for(let j=0;j<11;j++){
          const size=.52+.07*((j+i)%5);
          leaves.push([xx,y+.77+j*.017,zz,.13+((i+j)%3)*.03,size,size,
            1.07-j*.081,a+j*2.399,.14*Math.sin(a*j)]);
        }
      }
    }else if(kind==='server'){
      // Vents, indicators and drive bays use a single atlas (wayfinding.js).
      box(m.trim,x,y+h*.5,z,w,h,d);
      for(const end of [-1,1]){
        box(m.anodized,x,y+h*.5,z+end*d*.493,w*.92,h*.94,.13);
        box(m.trim,x,y+h*.52,z+end*d*.504,w*.75,h*.73,.045);
      }
      for(let j=0;j<=3;j++)box(m.anodized,x,y+h/2,z+(j-1.5)*d*.32,w*1.042,h-.08,.042);
    }else if(kind==='shelf'){
      box(m.trim,x,y+h*.5,z,w,.11,d);
      for(const a of [-.46,.46])for(const b of [-.46,.46])box(m.anodized,x+w*a,y+h/2,z+d*b,.095,h,.12);
      for(let i=0;i<5;i++){
        const yy=y+(i+.8)*h/5.6;
        box(m.oak,x,yy,z,w*.98,.093,d*.96);
        for(let k=0;k<5;k++){
          const zz=z+(k-2)*d*.17;
          box(k%2?m.cream:m.oak,x,yy+.135,zz,w*.76,.25,d*.14);
        }
      }
    }else{
      box(m.oak,x,y+h/2,z,w,h,d,.025);
      for(const side of [-1,1]){
        box(m.trim,x+side*w*.38,y+h/2,z,.12,h+.03,d+.03);
        box(m.brass,x,y+.5*h,z+side*d*.505,w*.43,.09,.08);
      }
    }
  }
  for(const b of SOLIDS){
    const {x,z,w,d,h,y,kind}=b;
    if(kind==='rail'){
      box(m.rail,x,y+.56,z,w,h,d);
      box(m.anodized,x,y+h,z,Math.max(.13,w),.085,Math.max(.13,d));
      box(m.fittings,x,y+.048,z,Math.max(.125,w),.084,Math.max(.125,d));
      const long=w>d,l=long?w:d;
      for(let t=-l/2+.1;t<l/2;t+=2.0)box(m.anodized,x+(long?t:0),y+h/2,z+(long?0:t),.065,h,.065);
    }else if(kind==='glass'){
      windows.push(b);
    }else if(kind==='frame'){
      // The glass over a doorway shares its end posts with adjacent panes.
      // Recess the posts into the horizontal rails to keep each face unique.
      if(h>Math.max(w,d)){
        if(y>UPPER&&SOLIDS.some(p=>p.kind==='frame'&&p.x===x&&p.z===z&&
          p.w===w&&p.d===d&&p.y<y&&p.y+p.h>=y+h-.001))continue;
        box(m.anodized,x,y+h/2,z,w>d?w-.02:w,h-.04,d>w?d-.02:d);
      }else box(m.anodized,x,y+h/2,z,w,h,d);
    }else if(kind==='wall'){
      if(Math.abs(x)===34||z===30||z===-34)continue;
      const lining=x<0?m.oak:y===0?m.panel:m.concrete;
      box(h>3?lining:m.concrete,x,y+h/2,z,w,h,d);
      box(m.trim,x,y+.10,z,w+.045,.17,d+.045);
      if(h>3){
        box(x<0?m.brass:m.anodized,x,y+2.35,z,w+.022,.045,d+.022);
        box(m.trim,x,y+3.72,z,w+.04,.25,d+.04);
        const long=w>d,length=Math.max(w,d);
        for(let offset=2.75;offset<length-.9;offset+=3.38){
          const v=offset-length*.5;
          box(m.trim,x+(long?v:0),y+1.27,z+(long?0:v),long?.018:w+.012,2.12,long?d+.012:.018);
        }
      }
    }else furniture(b);
  }
  // The wall ends at span/2 and the lintel starts at 2.55 m. Wrap those
  // faces in metal so the two materials never draw on the same plane.
  // The reveal is visual only. Keep the header above the 2.53 m brace.
  const jambWidth=.15,lip=.016,headerBottom=2.54,headerTop=2.68;
  for(const b of DOORWAYS){
    const long=b.w>b.d,span=Math.max(b.w,b.d);
    const trim=(mat,offset,y,w,h,d)=>box(mat,b.x+(long?offset:0),b.y+y,b.z+(long?0:offset),long?w:d,h,long?d:w);
    trim(m.trim,0,(headerBottom+headerTop)/2,span+.36,headerTop-headerBottom,.41);
    trim(m.escape,0,2.608,span*.72,.036,.422);
    for(const side of [-1,1]){
      const offset=(span/2+jambWidth/2-lip)*side;
      trim(m.anodized,offset,1.275,jambWidth,2.55,.394);
      trim(m.fittings,offset,.115,.154,.225,.398);
      trim(m.brass,offset,.34,.16,.052,.406);
      trim(m.escape,offset,2.12,.055,.55,.407);
      readers.push([b.x+(long?offset:0),b.y+1.32,b.z+(long?0:offset),.123,.26,.445,0,long?0:Math.PI/2]);
    }
  }
  for(const r of ROUTES){
    const w=r.x2-r.x1,c=(r.x1+r.x2)/2,s=(r.z2-r.z1)/16;
    for(let i=0;i<16;i++){
      const y=(i+1)*UPPER/16,z=r.z2-(i+.5)*s;
      // Butt the concrete blocks together and seat each stone tread on top.
      const treadY=y-.015,thickness=.079,riser=treadY-thickness/2;
      box(m.concrete,c,riser/2,z,w,riser,s);
      box(m.stone,c,treadY,z,w+.04,thickness,s,.013,true);
      box(m.brass,c,y+.023,z+s*.412,w-.24,.009,.057);
      if(i%3===0)for(const x of [r.x1+.16,r.x2-.16]){
        box(m.anodized,x,y+.43,z,.08,.94,.08);
        box(m.warm,x+(x<c?.19:-.19),y-.095,z+s*.52,.35,.039,.027);
      }
    }
    for(const x of [r.x1+.16,r.x2-.16]){
      rails.push([x,UPPER*.5+.94,(r.z1+r.z2)/2,.115,.12,Math.hypot(UPPER,r.z2-r.z1),Math.atan2(UPPER,r.z2-r.z1)]);
    }
    sign(r.tag+'  '+r.name,'通往二楼  /  LEVEL 02',c,3.53,r.z2-.06,Math.min(w*.81,3.45));
  }

  sign('恒屿中心','疏散大厅  /  HENGYU CENTER',0,7.13,18.55,6.6);
  sign('东北货运库','LOADING BAY',21,3.13,-33.59,3.5);
  sign('东翼展厅','EAST GALLERY',19.5,3.18,19.26,3.22);
  sign('西翼办公室','WEST OFFICE',-19.5,3.18,19.26,3.22);
  sign('机房','NETWORK ROOM',-20.9,7.35,-18.69,3.7);
  sign('档案室','ARCHIVE',22.0,7.35,-18.69,3.7);
  sign('玻璃会议厅','CONFERENCE',18.5,7.35,18.3,3.7);
  sign('北连桥','LEVEL 02  /  NORTH LINK',0,7.26,-11.64,3.8);

  for(let i=0;i<40;i++){
    const n=i%10,pos=-63+n*14,edge=48+(i*23)%13;
    const x=i<20?pos:i<30?-edge:edge,z=i<10?-edge:i<20?edge:pos;
    const h=10+(i*37)%31,w=8+(i*13)%5,d=8+(i*7)%6;
    box(m.skyline,x,h/2-12,z,w,h,d);
    box(m.rooftop,x,h-11.91,z,w+.25,.22,d+.25);
    box(m.rooftop,x,h-11,z,w*.43,1.9,d*.52);
  }
  bakeFloor(0,fixtures,ground);bakeFloor(UPPER,fixtures,upper);
  const optional=batch(scene,group);
  signs(scene,labels);
  wayfinding(scene);
  // Only the two outward faces show the reader. The other four use its rim.
  const reader=unitBox.clone(),{normal,uv}=reader.attributes;
  for(let i=0;i<normal.count;i++)if(!normal.getZ(i))uv.setXY(i,0,0);
  instances(scene,reader,doorReader(),readers,false).layers.set(1);
  instances(scene,unitBox,m.anodized,rails);
  instances(scene,new T.CylinderGeometry(1,1,1,6),m.plant,stems);
  // A folded, drooping leaf has a small silhouette even close to the player.
  const leaf=new T.BufferGeometry();
  leaf.setAttribute('position',new T.Float32BufferAttribute([
    0,0,0, -.43,.36,.08, 0,.41,.05, .43,.36,.08,
    -.36,.69,.20, 0,.74,.16, .36,.69,.20, 0,.96,.36
  ],3));
  leaf.setIndex([0,1,2,0,2,3,1,4,2,2,4,5,2,5,3,3,5,6,4,7,5,5,7,6]);
  leaf.computeVertexNormals();
  instances(scene,leaf,m.leaf,leaves);
  const updateFixtures=siteFixtures(scene,windows);
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return {
    rebind(nextRenderer){
      environment.dispose();
      sun.shadow.map?.dispose();
      sun.shadow.map=null;
      shadowSize=-1;
      renderer=nextRenderer;
      renderer.shadowMap.autoUpdate=false;
      environment=worldLight(renderer,scene);
    },
    update(game,camera,profile){
      configureShadows(profile);
      for(const mesh of optional)mesh.visible=profile.details;
      dome.position.copy(camera.position);
      updateFixtures(game);
      // Keep narrow strips steady. Only the broad floor wash pulses.
      const alert=T.MathUtils.smoothstep(30-game.remaining,0,6);
      const pulse=reduced?1:.88+.12*Math.sin(game.time*3.6);
      m.escape.color.copy(safe).lerp(danger,alert);
      for(const mat of floors)mat.emissiveIntensity=alert*pulse*.17;
    },
  };
}

// Both maps use the same dynamic panes, site indicators and completion state.
// Only intact panes occupy instance slots, including after a rematch.
export function siteFixtures(scene,windows){
  const m={
    trim:surface(0x25333a,.48,.43),anodized:surface(0x344b54,.39,.56),
    led:basic(0xc0edf6),green:basic(0x6ce3b1),red:basic(0xe8765c),
  };
  const panes=instances(scene,unitBox,safetyGlass(),windows.map(b=>[b.x,b.y+b.h/2,b.z,b.w,b.h,b.d]),false);
  panes.computeBoundingSphere();
  const paneMatrix=new T.Matrix4();
  const devices=Array.from({length:2},()=>{
    const bomb=new T.Group();scene.add(bomb);
    detail(bomb,m.trim,unitBox,0,.185,0,.82,.37,.55).receiveShadow=true;
    detail(bomb,m.anodized,unitBox,0,.377,0,.89,.075,.61).receiveShadow=true;
    const alarm=detail(bomb,m.red,unitBox,.19,.424,-.02,.16,.04,.13);
    const display=detail(bomb,m.led,unitBox,-.16,.422,-.01,.25,.027,.12);
    const indicator=new T.PointLight(0xf85035,0,5,1.8);bomb.add(indicator);indicator.position.set(0,.58,0);
    const ring=detail(bomb,new T.MeshBasicMaterial({color:0xffaa6c,side:T.DoubleSide,transparent:true,opacity:.60,depthWrite:false}),
      new T.RingGeometry(1.63,1.70,72),0,.016,0,1,1,1);
    ring.rotation.x=-Math.PI/2;
    return {bomb,alarm,display,indicator,ring};
  });
  let previousGlass,brokenCount=-1;
  return game=>{
    // Compact only on shatter or round reset. No per-frame matrix uploads.
    if(previousGlass!==game.brokenGlass||brokenCount!==game.brokenGlass.size){
      previousGlass=game.brokenGlass;brokenCount=previousGlass.size;
      panes.count=0;
      for(const pane of windows){
        if(previousGlass.has(pane))continue;
        paneMatrix.makeScale(pane.w,pane.h,pane.d);
        paneMatrix.setPosition(pane.x,pane.y+pane.h/2,pane.z);
        panes.setMatrixAt(panes.count++,paneMatrix);
      }
      panes.instanceMatrix.needsUpdate=true;
    }
    for(const [i,device] of devices.entries()){
      const site=game.sites[i];
      const {bomb,alarm,display,indicator,ring}=device;
      bomb.position.set(site.x,site.y,site.z);
      ring.scale.setScalar((site.ringRadius??1.70)/1.70);
      alarm.visible=!site.secured&&Math.sin(game.time*(game.remaining<15?16:7)+i)>-.30;
      indicator.intensity=alarm.visible?9:0;
      ring.material.color.setHex(site.secured?0x79dfb3:0xffaa6c);
      display.material=site.secured?m.green:m.led;
    }
  };
}
