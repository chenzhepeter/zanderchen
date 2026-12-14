import { BOUNDS, UPPER, ROUTES, SOLIDS, SLABS } from './tower.js';
const T=globalThis.THREE;
export const unitBox=new T.BoxGeometry(1,1,1);
const basic=color=>new T.MeshBasicMaterial({color});
export const surface=(color,roughness=.66,metalness=.1,extra={})=>new T.MeshStandardMaterial({color,roughness,metalness,...extra});
function material(name,color,roughness,meters){
  const mat=surface(color,roughness);
  mat.userData.meters=meters;
  new T.TextureLoader().load(new URL('assets/'+name+'.jpg',import.meta.url).href,tex=>{
    tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=8;
    mat.map=tex;mat.bumpMap=tex;mat.bumpScale=name==='carpet'?.035:.022;mat.needsUpdate=true;
  });
  return mat;
}

function batch(scene,groups){
  const a=unitBox.attributes;
  for(const [mat,boxes] of groups){
    const p=[],n=[],uv=[],indices=[],scale=mat.userData.meters??1;
    for(const [x,y,z,w,h,d] of boxes){
      const base=p.length/3;
      for(let i=0;i<a.position.count;i++){
        const nx=a.normal.getX(i),ny=a.normal.getY(i),nz=a.normal.getZ(i);
        p.push(x+a.position.getX(i)*w,y+a.position.getY(i)*h,z+a.position.getZ(i)*d);
        n.push(nx,ny,nz);
        uv.push((a.uv.getX(i)*(nx?d:w)+(nx?z:x))/scale,(a.uv.getY(i)*(ny?d:h)+(ny?z:y))/scale);
      }
      for(const i of unitBox.index.array)indices.push(base+i);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(n,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);
    const mesh=new T.Mesh(g,mat);
    mesh.castShadow=!mat.transparent;mesh.receiveShadow=!mat.transparent;scene.add(mesh);
  }
}

export function detail(parent,mat,geometry,x,y,z,w,h,d,shadow=false){
  const m=new T.Mesh(geometry,mat);
  m.position.set(x,y,z);m.scale.set(w,h,d);m.castShadow=shadow;m.receiveShadow=shadow;parent.add(m);return m;
}

function label(text,sub,color='#f0ce90'){
  const c=document.createElement('canvas');c.width=768;c.height=192;
  const ctx=c.getContext('2d');
  ctx.fillStyle='#202c33';ctx.fillRect(0,0,768,192);
  ctx.fillStyle='#374750';ctx.fillRect(3,3,762,186);
  ctx.fillStyle='#1d292e';ctx.fillRect(8,8,752,176);
  ctx.fillStyle=color;ctx.fillRect(32,37,8,119);
  ctx.font='bold 47px system-ui,sans-serif';ctx.fillStyle='#f1f3f0';ctx.fillText(text,62,86,670);
  ctx.font='30px system-ui,sans-serif';ctx.fillStyle='#abbec7';ctx.fillText(sub,65,143,660);
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;
  return new T.MeshBasicMaterial({map:tex,side:T.DoubleSide});
}

function worldLight(renderer,scene) {
  const studio=new T.Scene();
  studio.background=new T.Color(0x60788d);
  detail(studio,basic(0xffe4bd),unitBox,-7,2,0,1,8,10);
  detail(studio,basic(0xe0f5ff),unitBox,4,8,-5,16,1,11);
  detail(studio,basic(0x23333e),unitBox,0,-7,0,18,1,18);
  const generator=new T.PMREMGenerator(renderer);
  scene.environment=generator.fromScene(studio,.085).texture;
  scene.environmentIntensity=.46;
  generator.dispose();
  studio.traverse(o=>{if(o.isMesh)o.material.dispose();});
}

export function buildTower(scene,renderer){
  const m={
    stone:material('limestone',0xd7d6cc,.43,3.35), oak:material('oak',0xc8a889,.63,2.0),
    carpet:material('carpet',0x9db0b8,.96,2.5), concrete:material('concrete',0xbdc5c4,.78,3),
    anodized:surface(0x344b54,.39,.56), trim:surface(0x25333a,.48,.43),
    cream:surface(0xe1ddd0,.58), brass:surface(0xc49751,.36,.62), cloth:surface(0x4c666c,.89),
    plant:surface(0x556d44,.88), leaf:surface(0x73854b,.84), soil:surface(0x433933,.9),
    glass:surface(0x83b2c3,.23,.23,{transparent:true,opacity:.24,depthWrite:false}),
    rail:surface(0x83bfce,.17,.25,{transparent:true,opacity:.18,depthWrite:false}),
    led:basic(0xc0edf6), warm:basic(0xffdfaf), green:basic(0x6ce3b1), red:basic(0xe8765c),
  };
  scene.background=new T.Color(0xa2bdcc);scene.fog=new T.FogExp2(0xb4c6cf,.009);
  scene.add(new T.HemisphereLight(0xe8f3fc,0x786958,1.39));
  worldLight(renderer,scene);
  const sun=new T.DirectionalLight(0xffe8cc,2.25);
  sun.position.set(-13,26,8);sun.target.position.set(0,0,-4);sun.castShadow=true;
  sun.shadow.mapSize.set(1536,1536);
  Object.assign(sun.shadow.camera,{left:-27,right:27,top:27,bottom:-27,near:.5,far:72});
  sun.shadow.normalBias=.026;sun.shadow.bias=-.00016;
  scene.add(sun,sun.target);
  const group=new Map(), fixtures=[], windows=new Map();
  const box=(mat,x,y,z,w,h,d)=>{
    if(!group.has(mat))group.set(mat,[]);
    group.get(mat).push([x,y,z,w,h,d]);
  };
  const cylinder=new T.CylinderGeometry(1,1,1,14);
  const leaf=new T.SphereGeometry(1,8,6);
  const light=(x,y,z,w,d,soft=true)=>{
    box(m.trim,x,y+.06,z,w+.17,.12,d+.13);
    box(soft?m.warm:m.led,x,y-.013,z,w,.043,d);
    fixtures.push({x,y:y-.23,z,color:soft?0xffe1b6:0xbceaff,energy:soft?39:52});
  };
  const sign=(text,sub,x,y,z,angle=0,w=5)=>{
    const obj=detail(scene,label(text,sub),new T.PlaneGeometry(1,1),x,y,z,w,w*.25,1);
    obj.rotation.y=angle;return obj;
  };

  box(m.stone,0,-.16,-2,68,.32,64);
  for(const x of [-24,24]){
    box(m.carpet,x,.006,-2,17.8,.012,62.8);
    box(m.concrete,x,8.84,-2,19.0,.32,63.5);
    for(const z of [-28,-19,-9,2,12,23]){
      light(x,8.53,z,3.9,.21,x<0);
      if(!ROUTES.some(r=>x>r.x1&&x<r.x2&&z>r.z1&&z<r.z2)) light(x,3.78,z,3.25,.2,x<0);
    }
  }
  for(const r of SLABS){
    const w=r.x2-r.x1,d=r.z2-r.z1,x=(r.x1+r.x2)/2,z=(r.z1+r.z2)/2;
    box(m.concrete,x,UPPER-.15,z,w,.30,d);
    box(Math.abs(x)>13?m.carpet:m.stone,x,UPPER+.003,z,w,.008,d);
  }
  for(const x of [-10.9,10.9]){
    for(const z of [-29,-16,-5,8,21,27]){
      box(m.stone,x,4.45,z,.84,8.9,.84);
      box(m.brass,x,UPPER+.07,z,.90,.12,.90);
    }
    box(m.trim,x,9.21,-2,.37,.42,63);
    for(const z of [-29,-14,0,17,24]){
      box(m.oak,x*.73,3.08,z+.25,.55,.34,1.62);
      light(x*.73,2.89,z+.25,.27,1.31);
    }
  }
  for(let z=-32;z<=29;z+=3.3){
    box(m.anodized,0,9.52,z,23,.23,.12);
    if(z<25)box(m.glass,0,9.57,z+1.65,21.7,.055,3.18);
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
      box(kind==='case'?m.trim:m.oak,x,y+h*.68,z,w,h*.20,d);
      box(m.anodized,x,y+h*.54,z,w*.95,.049,d*.95);
      for(const side of [-1,1]){
        box(m.trim,x+side*w*.39,y+h*.27,z,w*.11,h*.54,d*.76);
        box(m.brass,x+side*w*.38,y+.11,z,w*.15,.045,d*.8);
      }
      if(kind==='desk'||kind==='kiosk'){
        for(let i=-1;i<=1;i++) {
          if(w<3&&i!==0)continue;
          const xx=x+i*w*.25;
          box(m.trim,xx,y+h*.81,z-.07,.39,.035,.18);
          box(m.trim,xx,y+h*.98,z-.08,.63,.37,.061);
          box(m.anodized,xx,y+h*.98,z-.039,.56,.30,.018);
          box(m.cream,xx,y+h*.805,z+.30,.42,.024,.16);
        }
      }
      if(table)for(const s of [-1,1])for(const q of [-.34,0,.34]){
        box(m.cloth,x+s*(w/2-.34),y+.32,z+d*q,.45,.23,.45);
        box(m.trim,x+s*(w/2-.27),y+.51,z+d*q,.089,.48,.44);
      }
    }else if(kind==='sofa'){
      box(m.cloth,x,y+.35,z,w,h*.62,d);
      box(m.trim,x,y+.11,z,w*.93,.18,d*.88);
      box(m.cloth,x,y+h*.68,z-d*.36,w,h*.4,d*.25);
      for(let i=0;i<4;i++){
        box(m.cloth,x-w*.375+i*w*.25,y+.46,z+d*.07,w*.239,.16,d*.59);
      }
    }else if(kind==='planter'){
      box(m.oak,x,y+.28,z,w,.56,d);
      box(m.soil,x,y+.56,z,w*.92,.045,d*.90);
      for(let i=0;i<7;i++){
        const a=i*2.39;
        const xx=x+Math.sin(a)*w*.34, zz=z+Math.cos(a)*d*.31;
        detail(scene,m.plant,cylinder,xx,y+.73,zz,.035,.49,.035,true);
        const frond=detail(scene,i%2?m.leaf:m.plant,leaf,xx,y+.98+(i%3)*.09,zz,.27,.40,.22,true);
        frond.rotation.z=Math.sin(a)*.69;
      }
    }else if(kind==='server'||kind==='shelf'){
      const server=kind==='server';
      box(m.trim,x,y+h*.5,z,w,.11,d);
      for(const a of [-.46,.46])for(const b of [-.46,.46])box(m.anodized,x+w*a,y+h/2,z+d*b,.095,h,.12);
      for(let i=0;i<(server?10:5);i++){
        const r=(i+.8)/(server?10.6:5.6), yy=y+r*h;
        box(server?m.trim:m.oak,x,yy,z,w*.98,server?.16:.093,d*.96);
        if(server){
          for(let k=0;k<6;k++) {
            const zz=z+(k-2.5)*d/6;
            box(m.anodized,x+w*.503,yy,zz,.022,.112,d*.137);
            box(k%3?m.green:m.led,x+w*.517,yy+.025,zz+.12,.026,.017,.037);
          }
        }else{
          for(let k=0;k<5;k++){
            const zz=z+(k-2)*d*.17;
            box(k%2?m.cream:m.oak,x,yy+.135,zz,w*.76,.25,d*.14);
          }
        }
      }
    }else{
      box(m.oak,x,y+h/2,z,w,h,d);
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
      const long=w>d,l=long?w:d;
      for(let t=-l/2+.1;t<l/2;t+=2.0)box(m.anodized,x+(long?t:0),y+h/2,z+(long?0:t),.065,h,.065);
    }else if(kind==='glass'){
      windows.set(b,detail(scene,m.glass,unitBox,x,y+h/2,z,w,h,d));
    }else if(kind==='frame'){
      box(m.anodized,x,y+h/2,z,w,h,d);
    }else if(kind==='wall'){
      if(Math.abs(x)===34||z===30||z===-34)continue;
      box(h>3?m.oak:m.concrete,x,y+h/2,z,w,h,d);
      box(m.trim,x,y+.10,z,w+.045,.17,d+.045);
      if(h>3)box(m.brass,x,y+2.35,z,w+.022,.045,d+.022);
    }else furniture(b);
  }
  for(const r of ROUTES){
    const w=r.x2-r.x1,c=(r.x1+r.x2)/2,s=(r.z2-r.z1)/16;
    for(let i=0;i<16;i++){
      const y=(i+1)*UPPER/16,z=r.z2-(i+.5)*s;
      box(m.concrete,c,y/2,z,w,y,s+.018);
      box(m.stone,c,y-.015,z,w+.04,.079,s);
      box(m.brass,c,y+.027,z+s*.486,w-.24,.02,.073);
      if(i%3===0)for(const x of [r.x1+.16,r.x2-.16])box(m.anodized,x,y+.43,z,.08,.94,.08);
    }
    for(const x of [r.x1+.16,r.x2-.16]){
      const rail=detail(scene,m.anodized,unitBox,x,UPPER*.5+.94,(r.z1+r.z2)/2,.115,.12,Math.hypot(UPPER,r.z2-r.z1),true);
      rail.rotation.x=Math.atan2(UPPER,r.z2-r.z1);
    }
    sign(r.tag+'  '+r.name,'通往二楼  /  LEVEL 02',c,3.60,r.z2-.58,0,Math.min(w*.96,4.8));
  }

  sign('恒屿中心','疏散大厅  /  HENGYU CENTER',0,6.55,18.55,0,9);
  sign('东北货运库','LOADING BAY',21,2.8,-33.59,0,4.6);
  sign('东翼展厅','EAST GALLERY',19.5,2.92,19.17,0,4.6);
  sign('西翼办公室','WEST OFFICE',-19.5,2.92,19.17,0,4.6);
  sign('机房','NETWORK ROOM',-20.9,6.55,-18.69,0,4.6);
  sign('档案室','ARCHIVE',22.0,6.55,-18.69,0,4.6);
  sign('玻璃会议厅','CONFERENCE',18.5,6.6,18.3,0,4.7);
  sign('北连桥','LEVEL 02  /  NORTH LINK',0,6.6,-11.64,0,4.8);

  for(let i=0;i<30;i++){
    const n=i%10,pos=-55+n*12;
    const ell=(5+(i*13)%15);
    if(i<10)box(m.concrete,pos,ell*.5-5,-52-(i%2)*3,6.5,ell,5.1);
    else box(m.concrete,i<20?-53:53,ell*.5-5,pos,7,ell,6.7);
  }
  batch(scene,group);

  const lights=Array.from({length:5},()=>{
    const l=new T.PointLight(0xffffff,0,13,1.65);
    scene.add(l);return l;
  });
  const devices=Array.from({length:2},()=>{
    const bomb=new T.Group();scene.add(bomb);
    detail(bomb,m.trim,unitBox,0,.185,0,.82,.37,.55,true);
    detail(bomb,m.anodized,unitBox,0,.377,0,.89,.075,.61,true);
    const alarm=detail(bomb,m.red,unitBox,.19,.424,-.02,.16,.04,.13);
    const display=detail(bomb,m.led,unitBox,-.16,.422,-.01,.25,.027,.12);
    const indicator=new T.PointLight(0xf85035,0,5,1.8);bomb.add(indicator);indicator.position.set(0,.58,0);
    const ring=detail(bomb,new T.MeshBasicMaterial({color:0xffaa6c,side:T.DoubleSide,transparent:true,opacity:.60,depthWrite:false}),
      new T.RingGeometry(1.63,1.70,72),0,.016,0,1,1,1);
    ring.rotation.x=-Math.PI/2;
    return {bomb,alarm,display,indicator,ring};
  });
  let last=null;
  return {
    update(game,camera){
      for(const [pane,mesh] of windows)mesh.visible=!game.brokenGlass.has(pane);
      for(const [i,device] of devices.entries()){
        const site=game.sites[i];
        const {bomb,alarm,display,indicator,ring}=device;
        bomb.position.set(site.x,site.y,site.z);
        alarm.visible=!site.secured&&Math.sin(game.time*(game.remaining<15?16:7)+i)>-.30;
        indicator.intensity=alarm.visible?9:0;
        ring.material.color.setHex(site.secured?0x79dfb3:0xffaa6c);
        display.material=site.secured?m.green:m.led;
      }
      if(!last||last.distanceToSquared(camera.position)>6.3){
        last=camera.position.clone();
        const score=f=>(f.x-last.x)**2+(f.z-last.z)**2+(f.y-last.y)**2*2;
        const ordered=[...fixtures].sort((a,b)=>score(a)-score(b));
        for(let i=0;i<lights.length;i++){
          const l=lights[i],f=ordered[i];l.position.set(f.x,f.y,f.z);l.color.setHex(f.color);l.intensity=f.energy;
        }
      }
    },
  };
}
