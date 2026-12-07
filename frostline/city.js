(() => {
  const F=Frost,T=THREE;
  const {ground,mix,smooth}=F;
  const unitBox=new T.BoxGeometry(1,1,1);
  const sunDirection=new T.Vector3(-.52,.35,-.77).normalize();

  function texture(seed,base,style) {
    const c=document.createElement('canvas');
    c.width=c.height=256;
    const ctx=c.getContext('2d'), rand=F.rng(seed);
    ctx.fillStyle=base;
    ctx.fillRect(0,0,256,256);
    for(let i=0;i<7200;i++) {
      const g=rand()<.51?255:0;
      ctx.fillStyle='rgba('+g+','+g+','+g+','+(.035+rand()*.17)+')';
      const size=1+rand()*(i<600?10:2.5);
      ctx.fillRect(rand()*256,rand()*256,size,size*(style==='metal'?2:.75));
    }
    if(style==='wall') {
      for(let i=0;i<256;i+=64) {
        ctx.fillStyle='#16212d8a';
        ctx.fillRect(0,i,256,2);
        ctx.fillRect(i,0,2,256);
      }
      for(let i=0;i<45;i++) {
        ctx.fillStyle='#1421393d';
        ctx.fillRect(rand()*256,rand()*256,1+rand()*4,8+rand()*68);
      }
    }
    if(style==='road') for(let i=0;i<22;i++){
      let x=rand()*256,y=rand()*256;
      ctx.beginPath();ctx.moveTo(x,y);
      for(let k=0;k<4;k++){
        x+=rand()*22-11;y+=rand()*14;ctx.lineTo(x,y);
      }
      ctx.strokeStyle=i%2?'#060f18a0':'#8293a241';
      ctx.lineWidth=.6+rand();
      ctx.stroke();
    }
    const t=new T.CanvasTexture(c);
    t.colorSpace=T.SRGBColorSpace;
    t.wrapS=t.wrapT=T.RepeatWrapping;
    t.anisotropy=4;
    return t;
  }

  function facade(seed) {
    const c=document.createElement('canvas'), e=document.createElement('canvas');
    c.width=e.width=128;c.height=e.height=256;
    const a=c.getContext('2d'),b=e.getContext('2d'),rand=F.rng(seed);
    a.fillStyle='#52616e';a.fillRect(0,0,128,256);
    b.fillStyle='#050608';b.fillRect(0,0,128,256);
    for(let i=0;i<720;i++){
      a.fillStyle=i%2?'#7e93a128':'#202b3d2b';a.fillRect(rand()*128,rand()*256,rand()*6,rand()*12);
    }
    for(let y=8;y<251;y+=24)for(let x=6;x<125;x+=24) {
      const warm=rand()>.83, cold=rand()>.82;
      a.fillStyle='#768891';a.fillRect(x-1,y-1,20,16);
      a.fillStyle=warm?'#9e7858':cold?'#5b8598':'#263f51';a.fillRect(x,y,18,13);
      a.fillStyle='#26343e';a.fillRect(x+8,y,2,13);a.fillRect(x,y+9,18,2);
      if(warm||cold) {
        b.fillStyle=warm?'#ff9d55':'#78c9e1';b.fillRect(x,y,18,13);
        b.fillStyle='#1d1d25';b.fillRect(x+8,y,2,13);b.fillRect(x,y+9,18,2);
      }
    }
    const map=new T.CanvasTexture(c),emit=new T.CanvasTexture(e);
    map.colorSpace=emit.colorSpace=T.SRGBColorSpace;
    return new T.MeshStandardMaterial({map,emissiveMap:emit,emissive:'#bcdcef',emissiveIntensity:.52,roughness:.76});
  }

  function createCity(scene) {
    const stoneMap=texture(331,'#828d96','wall'), roadMap=texture(152,'#354653','road');
    const snowMap=texture(771,'#9cabb5','snow'), metalMap=texture(587,'#65747d','metal');
    const mat=(color,map,roughness=.76,metalness=.12)=>new T.MeshStandardMaterial({color,map,bumpMap:map,bumpScale:.19,roughness,metalness});
    const stone=mat('#919ba3',stoneMap,.91), concrete=mat('#697680',stoneMap,.93);
    const metal=mat('#687981',metalMap,.61,.38), trim=mat('#364953',metalMap,.59,.36);
    const rusty=mat('#815e4b',metalMap,.77,.26), snow=mat('#b4c7d1',snowMap,.94,0);
    const glass=mat('#2d465c',null,.26,.38), lines=mat('#b9a17d',null,.83);
    const rail=mat('#5e666c',metalMap,.46,.6), dark=mat('#182630',metalMap,.89);
    const emit=(color,intensity=1)=>new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:intensity,roughness:.46});
    const warm=emit('#ffc17e',3.1), cyan=emit('#6ad3db',2.1), red=emit('#ff543e',2.8), windowMat=emit('#ecbb86',1.65);
    const floorMat=mat('#9aa7b4',roadMap,.49,.23), lights=[], gates=[], cityWindows=[];
    const entrances=new Map(),stocks=new Map();
    const reflectionMatrix=new T.Matrix4(), mirrorColor={value:null};
    const mirrorStrength={value:0}, worldRain={value:0};
    floorMat.onBeforeCompile=shader=>{
      shader.uniforms.reflectionMatrix={value:reflectionMatrix};
      shader.uniforms.planarLight=mirrorColor;shader.uniforms.reflectStrength=mirrorStrength;shader.uniforms.rainClock=worldRain;
      shader.vertexShader='varying vec3 worldRoad;\n'+shader.vertexShader.replace('#include <project_vertex>',
        'worldRoad=(modelMatrix*vec4(transformed,1.)).xyz;\n#include <project_vertex>');
      shader.fragmentShader='varying vec3 worldRoad; uniform mat4 reflectionMatrix; uniform sampler2D planarLight; uniform float reflectStrength,rainClock;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        if(reflectStrength>.01 && abs(worldRoad.y)<.085){
          vec2 ps=worldRoad.xz;
          float water=smoothstep(.56,.79,sin(ps.x*.53+cos(ps.y*.16))*cos(ps.y*.43-sin(ps.x*.26))*.5+.5);
          vec4 clip=reflectionMatrix*vec4(worldRoad.x,0.,worldRoad.z,1.);
          vec2 uv=clip.xy/max(.001,clip.w);
          vec3 V=normalize(cameraPosition-worldRoad);
          float angle=pow(1.-max(0.,V.y),3.);
          vec2 ripple=vec2(sin(ps.x*15.+rainClock*7.),cos(ps.y*19.-rainClock*8.))*.0018;
          vec2 soft=vec2(.007,.013)*(1.-water);
          vec3 reflected=(texture2D(planarLight,clamp(uv+ripple,0.002,.998)).rgb*.56+
            texture2D(planarLight,clamp(uv+soft,.002,.998)).rgb*.22+
            texture2D(planarLight,clamp(uv-soft,.002,.998)).rgb*.22);
          float edge=smoothstep(0.,.07,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
          outgoingLight=mix(outgoingLight,min(reflected,vec3(3.5)),
            (water*.32+.11)*(.35+.65*angle)*edge*reflectStrength);
        }
        #include <opaque_fragment>`);
    };

    const area=new T.Group(), scenery=new T.Group(), rand=F.rng(9012);
    scene.add(area,scenery);
    function box(parent,x,y,s,w,h,d,material,shadow=true) {
      const m=new T.Mesh(unitBox,material);
      m.scale.set(w,h,d);m.position.set(x,y,-s);
      m.castShadow=shadow;m.receiveShadow=true;
      parent.add(m);return m;
    }
    function pipe(x,y,s,r,length,axis='s',material=rail) {
      const m=new T.Mesh(new T.CylinderGeometry(r,r,length,10),material);
      m.position.set(x,y,-s);
      if(axis==='s')m.rotation.x=Math.PI/2;
      if(axis==='x')m.rotation.z=Math.PI/2;
      m.castShadow=m.receiveShadow=true;
      scenery.add(m);return m;
    }
    function floorMesh() {
      const positions=[],uv=[],indices=[];
      const width=38, first=-24,total=445,segments=223;
      for(let i=0;i<=segments;i++){
        const s=first+total*i/segments;
        for(const x of [-width,width]){
          positions.push(x,ground(s),-s);
          uv.push(x/9,s/7.5);
        }
        if(i<segments)indices.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2);
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
      const m=new T.Mesh(g,floorMat);m.receiveShadow=true;area.add(m);return m;
    }
    const floor=floorMesh();

    function lamp(x,s,inside=false,flip=1) {
      const base=ground(s),height=inside?5.35:7.5;
      const litX=x+2.05*flip;
      const color=inside?'#ffad66':s>239&&s<304?'#9aceee':s>303?'#ffc37f':'#ffad66';
      box(scenery,x,base+height*.5,s,.15,height,.16,trim);
      box(scenery,x+flip,base+height,s,2.25,.12,.16,trim);
      box(scenery,litX,base+height-.11,s,.8,.2,.45,trim);
      box(scenery,litX,base+height-.23,s,.66,.065,.33,color==='#9aceee'?cyan:warm,false);
      lights.push({x:litX,y:base+height-.33,s,interior:inside,color});
    }

    function buildEntrance(spec,inside,wall){
      const {x,s,side}=spec,base=ground(s),h=5.25;
      for(const offset of [-5.24,5.24]){
        box(scenery,x+side*5.25,base+3.22,s+offset,13.7,6.45,1.6,concrete);
        box(scenery,x-side*.28,base+2.78,s+offset,.83,5.58,.69,trim);
        box(scenery,x-side*.75,base+1.93,s+offset,.082,1.20,.63,warm,false);
      }
      box(scenery,x+side*5.7,base+6.2,s,12.9,1.25,11.1,concrete);
      box(scenery,x+side*12,base+3.50,s,1.65,7,11.2,wall);
      if(!inside)box(scenery,x+side*6,base+13.8,s,12.7,14.2,11.7,wall);
      const shutter=new T.Group();shutter.position.set(x,base,-s);scenery.add(shutter);
      box(shutter,0,h*.50,0,.56,h,8.68,trim);
      for(let i=0;i<9;i++){
        box(shutter,-side*.312,.36+i*.53,0,.07,.091,8.54,metal);
      }
      const indicator=box(scenery,x-side*.63,base+h+.15,s, .10,.19,3.34,red,false);
      entrances.set(spec.id,{shutter,indicator,base,h});
    }
    const walls=Array.from({length:5},(_,i)=>facade(8112+i*151));
    for(let i=0;i<34;i++){
      const s=-12+i*12.2;
      for(const sign of [-1,1]){
        const inside=s>153&&s<223, inset=s>302?34:29;
        const h=inside?7.1:12+rand()*31,base=ground(s);
        const wall=inside?concrete:walls[(i+(sign+1))%walls.length];
        const entrance=F.entrances.find(e=>e.side===sign&&Math.abs(e.s-s)<.02);
        if(entrance){buildEntrance(entrance,inside,wall);continue;}
        box(scenery,sign*(inset+6),base+h*.49-1,s,13,h,11.7,wall,!inside);
        if(!inside){
          box(scenery,sign*(inset+5.7),base+h-1,s,13.3,.38,12,trim);
          box(scenery,sign*(inset+5.7),base+1.28,s,13.35,.24,12.1,metal);
          if(i%2===0) box(scenery,sign*(inset-.55),base+2.2,s,1.05,4.65,7.4,concrete);
          box(scenery,sign*(inset+rand()*2),base+.075,s,4.25,.15,11.8,snow,false);
          if(s>328 && i%2===0) {
            const glow=box(scenery,sign*(inset-.7),base+4.7,s,.14,1.2,2.6,windowMat,false);
            cityWindows.push(glow);
          }
        }
      }
    }
    for(let i=0;i<32;i++) {
      const side=i%2?1:-1;
      const s=8+i*12;
      if(s>155&&s<224) lamp(side*20.6,s,true,-side);
      else lamp(side*(s>303?28:23.1),s,false,-side);
    }
    for(let i=0;i<31;i++) {
      const s=i*4.3-6;
      const g=ground(s);
      for(const x of [-1.18,1.18])box(scenery,x,g+.044,s,.10,.083,4.34,rail,false);
      box(scenery,0,g+.022,s,3.0,.041,.3,rusty,false);
      if(i%3===0)for(const x of [-5.8,5.8])box(scenery,x,g+.018,s,.095,.025,2.6,lines,false);
    }

    function buildProp(o) {
      const {x,s,w,d,h,kind}=o,b=F.floor(x,s);
      const main=kind==='tram'?rusty:kind==='pump'?metal:kind==='column'?concrete:stone;
      box(scenery,x,b+h*.5,s,w,h,d,main);
      box(scenery,x,b+h-.12,s,w*1.012,.24,d*1.006,trim);
      if(kind==='tram'){
        box(scenery,x,b+.53,s,w*1.02,.77,d*1.004,dark);
        for(const side of [-1,1])for(let i=-2;i<=2;i++) {
          box(scenery,x+side*(w/2+.009),b+h*.69,s+i*d*.17,.045,h*.25,d*.134,glass);
          box(scenery,x+side*(w/2+.04),b+h*.43,s+i*d*.17,.048,.10,d*.16,lines);
        }
        for(const side of [-1,1])box(scenery,x,b+h*.67,s+side*(d/2+.016),w*.68,h*.27,.05,glass);
      } else if(kind==='pump') {
        for(const step of [-1,0,1]){
          box(scenery,x+step*w*.25,b+h*.40,s-d/2-.025,w*.16,h*.57,.10,trim);
          pipe(x+step*w*.25,b+h+.2,s,w*.035,d*.84,'s',rusty);
        }
        box(scenery,x,b+h*.74,s-d/2-.11,w*.5,.10,.20,cyan,false);
      } else if(kind==='station') {
        box(scenery,x,b+h*.74,s-d/2-.04,w*.66,h*.29,.09,glass);
        box(scenery,x,b+h*.38,s+d/2+.025,w*.78,.11,.063,lines);
        for(const side of [-1,1])box(scenery,x+side*(w/2+.09),b+h*.53,s,.22,h*.67,d*.89,trim);
      } else {
        for(const side of [-1,1]){
          box(scenery,x,b+h*.79,s+side*(d/2+.017),w*.84,.12,.037,lines);
          box(scenery,x+side*(w/2+.018),b+h*.24,s,.05,.42,d*.85,trim);
        }
      }
    }
    F.blocks.forEach(buildProp);

    function deckSurface(deck,index){
      const {x,w,start,end}=deck,positions=[],uv=[],indices=[];
      const segments=Math.ceil((end-start)/1.6);
      for(let i=0;i<=segments;i++){
        const s=mix(start,end,i/segments),base=ground(s)+F.deckRise(deck,s);
        for(const px of [x-w/2,x+w/2]){
          positions.push(px,base+.018,-s);uv.push(px*.17,s*.16);
        }
        if(i<segments)indices.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2);
        if(i===segments)continue;
        const next=mix(start,end,(i+1)/segments);
        const y=ground(next)+F.deckRise(deck,next);
        const length=Math.hypot(y-base,next-s);
        for(const side of [-1,1]){
          const edge=x+side*w*.5;
          const skirt=box(scenery,edge,(base+y)*.5-.56,(s+next)*.5,.18,1.1,length,index===2?concrete:trim);
          skirt.rotation.x=Math.atan2(y-base,next-s);
          if(i%2===0&&i>1&&i<segments-2){
            box(scenery,edge,base+.52,s,.085,1.12,.087,metal);
            if(i%6===0)box(scenery,edge,base+.25,s,.15,.17,.30,index===1?cyan:warm,false);
          }
          if(i>1&&i<segments-2){
            const railSegment=box(scenery,edge,(base+y)*.5+1.045,(s+next)*.5,.068,.065,length,rail);
            railSegment.rotation.x=skirt.rotation.x;
          }
        }
        if(i%4===0&&F.deckRise(deck,s)>.65){
          const lift=F.deckRise(deck,s);
          for(const railX of [x-w*.32,x+w*.32])box(scenery,railX,ground(s)+lift*.5,s,.40,lift,.37,concrete);
        }
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      g.setIndex(indices);g.computeVertexNormals();
      const top=new T.Mesh(g,index===1?metal:mat('#838d98',roadMap,.71,.18));top.castShadow=top.receiveShadow=true;
      scenery.add(top);
    }
    F.decks.forEach(deckSurface);
    for(const spec of F.gates){
      const {x,s,w,d,h}=spec, base=ground(s);
      const group=new T.Group();
      group.position.y=base;
      scenery.add(group);
      box(group,x,h/2,s,w,h,d,trim);
      for(let i=-5;i<=5;i++){
        box(group,i*5.1,h*.49,s-1.03,.33,h*.91,.11,metal);
        box(group,i*5.1,h*.11,s-1.08,1.3,.10,.17,lines,false);
      }
      box(group,0,h*.84,s-1.03,7.8,.19,.13,red,false);
      box(scenery,0,base+h+.63,s,w,1.25,2.55,stone);
      gates.push({group,y:base,spec});
    }
    for(const s of [0,15,54,101,150,169,180,191,202,213,222]){
      const indoor=s>140, b=ground(s),h=indoor?7.6:10.5;
      box(scenery,0,b+h,s,56,indoor?1.25:2.9,indoor?11.8:5.6,stone);
      for(const x of [-21.7,21.7])box(scenery,x,b+h*.5,s,.94,h,2,concrete);
      if(indoor){
        box(scenery,0,b+h-.7,s,8,.16,.34,warm,false);
        for(const x of [-14,13])pipe(x,b+6.3,s,.37,12,'s',rusty);
      }else{
        for(let i=-4;i<=4;i++){
          const x=i*6.2;
          box(scenery,x,b+h-1.51,s,.29,.27,5.75,trim);
          box(scenery,x,b+h-1.72,s+1.8,.62,.12,.38,rail,false);
        }
        for(const lane of [-1,1]){
          box(scenery,lane*11,b+h-1.59,s,12,.19,.13,metal);
          pipe(lane*17.5,b+h-1.69,s,.081,6.1,'s',rusty);
        }
      }
    }

    const terminals={};
    for(const id of ['depot','pumpControl','power','syncLeft','syncRight','breaker']){
      const p=F.points[id],y=F.floor(p.x,p.s), machine=new T.Group();
      machine.position.set(p.x,y,-p.s);scenery.add(machine);
      box(machine,0,.74,0,1.22,1.48,.92,trim);
      const coil=box(machine,0,1.55,.05,1.05,.35,.36,cyan,false);
      box(machine,0,1.28,-.49,.63,.17,.02,cyan,false);
      terminals[id]=coil;
    }
    const heatMat=emit('#ffc588',2.9);
    box(scenery,0,ground(386)+5.6,386,43,11.2,10,concrete);
    box(scenery,0,ground(386)+4.35,380.97,4.3,8.5,.08,trim);
    box(scenery,0,ground(386)+8.6,380.9,4.8,.27,.12,heatMat,false);
    for(const x of [-17,17])for(let i=0;i<3;i++)pipe(x,6+i*2.0,379,.29,18,'s',rusty);

    function sign(x,y,s,w,title,code){
      const canvas=document.createElement('canvas');canvas.width=512;canvas.height=120;
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#1a2b36';ctx.fillRect(0,0,512,120);
      ctx.strokeStyle='#76919f';ctx.lineWidth=5;ctx.strokeRect(5,5,502,110);
      ctx.fillStyle='#f5cb9c';ctx.fillRect(24,22,7,77);
      ctx.fillStyle='#e2eced';ctx.font='bold 45px sans-serif';ctx.fillText(title,49,62);
      ctx.fillStyle='#a9c3d0';ctx.font='20px monospace';ctx.fillText(code,51,93);
      const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
      const label=new T.Mesh(new T.PlaneGeometry(w,w*.234),new T.MeshStandardMaterial({map,emissiveMap:map,emissive:'#8699aa',emissiveIntensity:.24}));
      label.position.set(x,y,-s);scenery.add(label);
    }
    sign(-8,9.3,53.9,7.5,'旧电车站','TRANSIT / PLATFORM');
    sign(0,ground(150)+7.05,143.7,7.1,'检修通道','SERVICE ACCESS / P-02');
    sign(0,9.1,380.79,11.2,'白环中央换热站','WHITE RING / DISTRICT HEATING');

    sign(-18,F.floor(-18,88)+4.2,88,6.3,'上层站台','PLATFORM 02');
    sign(18,F.floor(18,256)+4.3,256,7.0,'市政停车楼','MUNICIPAL GARAGE');
    sign(0,F.floor(0,177)+4.2,177,5.45,'泵房吊桥','PUMP GALLERY');
    for(const s of [101,112]){
      const x=-18,base=F.floor(x,s);
      box(scenery,x,base+5.4,s,10.1,.28,10.8,glass);
      for(const side of [-1,1])box(scenery,x+side*4.42,base+2.73,s,.15,5.50,.19,trim);
    }
    for(const s of [253,265,277]){
      const x=18,base=F.floor(x,s);
      box(scenery,x,base+5.11,s,11,.32,5.1,concrete);
      for(const side of [-1,1])box(scenery,x+side*4.72,base+2.68,s,.18,5.04,.34,metal);
      box(scenery,x,base+4.85,s,2.95,.083,.12,cyan,false);
    }
    for(const x of [-24.5,24.5])for(const s of [320,350,368]){
      const y=ground(s);
      pipe(x,y+4.25,s,1.28,8.5,'y',metal);
      pipe(x,y+8.66,s,1.18,.23,'y',trim);
      pipe(x*.82,y+7.4,s,.30,8.5,'x',rusty);
      box(scenery,x,y+4.8,s-1.33,.72,.18,.065,warm,false);
    }
    const poolMat=new T.MeshStandardMaterial({color:'#4d7a85',transparent:true,opacity:.65,roughness:.26,metalness:.45});
    const pool=box(scenery,-16,ground(193)+.042,193,13,.038,29,poolMat,false);
    for(const stock of F.supplies){
      const {x,s,kind}=stock,y=F.floor(x,s),group=new T.Group();
      group.position.set(x,y,-s);scenery.add(group);
      const color=kind==='med'?warm:kind==='rail'?cyan:emit('#bd96fd',2.3);
      box(group,0,.31,0,1.27,.53,.92,trim);
      box(group,0,.61,0,1.31,.15,.95,metal);
      box(group,0,.695,0,.60,.025,.21,color,false);
      if(kind==='med')box(group,0,.70,0,.19,.031,.57,color,false);
      for(const side of [-1,1])box(group,side*.47,.57,.28,.12,.12,.28,color,false);
      stocks.set(stock.id,group);
    }

    const batches=new Map(),windowSet=new Set(cityWindows);
    for(const mesh of scenery.children.slice()){
      if(mesh.geometry!==unitBox||windowSet.has(mesh))continue;
      const id=mesh.material.id+':'+mesh.castShadow+':'+Math.floor(-mesh.position.z/39);
      if(!batches.has(id))batches.set(id,[]);
      batches.get(id).push(mesh);
    }
    for(const pieces of batches.values()){
      if(pieces.length<3)continue;
      const mesh=new T.InstancedMesh(unitBox,pieces[0].material,pieces.length);
      mesh.castShadow=pieces[0].castShadow;mesh.receiveShadow=true;
      pieces.forEach((part,i)=>{part.updateMatrix();mesh.setMatrixAt(i,part.matrix);scenery.remove(part);});
      mesh.computeBoundingSphere();scenery.add(mesh);
    }
    const sky=new T.Mesh(new T.SphereGeometry(620,24,12),new T.ShaderMaterial({
      side:T.BackSide,depthWrite:false,
      uniforms:{sun:{value:sunDirection},clock:worldRain},
      vertexShader:'varying vec3 direction; void main(){direction=position; vec4 p=projectionMatrix*vec4((viewMatrix*vec4(position,0.)).xyz,1.); gl_Position=p.xyww;}',
      fragmentShader:`varying vec3 direction; uniform vec3 sun; uniform float clock;
        float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float noise(vec2 p){vec2 b=floor(p),f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(hash(b),hash(b+vec2(1,0)),f.x),mix(hash(b+vec2(0,1)),hash(b+1.),f.x),f.y);}
        void main(){
          vec3 d=normalize(direction); float h=max(d.y,0.); float l=max(dot(d,sun),0.);
          vec3 dim=mix(vec3(.18,.29,.41),vec3(.028,.068,.127),smoothstep(0.,.81,h));
          vec3 light=vec3(.82,.41,.19)*pow(l,10.)*(1.-smoothstep(.22,.53,h));
          vec2 p=d.xz/(h+.15)*4.+vec2(clock*.013,0.);
          float clouds=noise(p)*.56+noise(p*2.1)*.29+noise(p*4.8)*.15;
          dim*=mix(.48,1.,smoothstep(.25,.74,clouds));
          gl_FragColor=vec4(dim+light+vec3(1.2,.75,.47)*pow(l,490.),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    sky.frustumCulled=false;sky.renderOrder=-8;scene.add(sky);

    scene.fog=new T.FogExp2('#879eaf',.0085);
    const sun=new T.DirectionalLight('#ffdbbb',3.05), fill=new T.HemisphereLight('#a2c8ef','#626476',1.71);
    sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
    Object.assign(sun.shadow.camera,{left:-43,right:43,top:43,bottom:-43,near:1,far:171});
    sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.054;sun.shadow.bias=-.00042;
    scene.add(sun,sun.target,fill);
    const dynamicLights=Array.from({length:4},()=>new T.PointLight('#ffad66',0,34,2));
    scene.add(...dynamicLights);
    const flash=new T.PointLight('#ffa764',0,24,2);scene.add(flash);

    const rainCount=650, streaks=new Float32Array(rainCount*6);
    const raindrops=Array.from({length:rainCount},()=>[rand()*46-23,rand()*17,rand()*48-24,.4+rand()*.6]);
    const rainGeometry=new T.BufferGeometry();
    rainGeometry.setAttribute('position',new T.BufferAttribute(streaks,3).setUsage(T.DynamicDrawUsage));
    const rain=new T.LineSegments(rainGeometry,new T.LineBasicMaterial({color:'#bde4fa',transparent:true,opacity:.24,depthWrite:false}));
    rain.frustumCulled=false;scene.add(rain);

    const mirror=new T.PerspectiveCamera(), mirrorTarget=new T.WebGLRenderTarget(480,270,{type:T.HalfFloatType});
    const direction=new T.Vector3(), look=new T.Vector3();
    const bias=new T.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1);
    const plane=new T.Plane(new T.Vector3(0,1,0),.05);
    mirrorColor.value=mirrorTarget.texture;
    let quality='high', lastReflection=-10, powerOn=false;
    function setQuality(value){
      quality=value;
      const size=quality==='high'?2048:1024;
      if(sun.shadow.mapSize.x!==size){
        sun.shadow.mapSize.set(size,size);sun.shadow.map?.dispose();sun.shadow.map=null;
      }
    }
    function reset(){powerOn=false;lastReflection=-10;}
    function update(camera,time,dt,phase,restored,reduced,activity,spent,pumpAt){
      const s=-camera.position.z,inside=s>155&&s<224;
      worldRain.value=time;
      const depot=phase>=2,power=phase>=4;
      for(const item of gates) {
        const lift=phase>=item.spec.unlock?item.spec.h+1.45:0;
        item.group.position.y=mix(item.group.position.y,item.y+lift,dt>0?1-Math.exp(-dt*4):1);
      }
      for(const [id,item] of entrances){
        const door=activity?.get(id),open=door&&door.until>time;
        item.shutter.position.y=mix(item.shutter.position.y,item.base+(open?item.h+.26:0),dt>0?1-Math.exp(-dt*5):1);
        item.indicator.material=open&&(reduced||Math.sin(time*9)>.08)?warm:red;
      }
      for(const [id,group] of stocks)group.visible=!spent?.has(id);
      const lowered=pumpAt?Math.min(1,Math.max(0,(time-pumpAt+11)/11)):0;
      pool.position.y=ground(193)+.042-lowered*.32;
      pool.visible=lowered<.86;
      terminals.depot.material=depot?cyan:warm;terminals.power.material=power?cyan:warm;
      terminals.pumpControl.material=pumpAt?cyan:warm;
      if(powerOn!==restored){powerOn=restored;for(const w of cityWindows)w.visible=restored;}
      else if(!restored)for(const w of cityWindows)w.visible=false;
      const plaza=s>=303;
      scene.fog.color.set(inside?'#50656d':plaza?'#888d9c':'#829caf');
      scene.fog.density=inside?.019:plaza?.0077:.0085;
      fill.intensity=inside?1.12:1.72;
      sun.intensity=inside?1.91:3.05;
      const centerX=Math.round(camera.position.x/3)*3,centerS=Math.round(s/3)*3+14;
      sun.target.position.set(centerX,ground(centerS),-centerS);
      sun.position.copy(sun.target.position).addScaledVector(sunDirection,88);
      const candidates=lights.filter(l=>Math.abs(l.s-s)<53).sort((a,b)=>
        Math.hypot(a.x-camera.position.x,a.s-s)-Math.hypot(b.x-camera.position.x,b.s-s));
      for(let i=0;i<dynamicLights.length;i++){
        const lamp=candidates[i],light=dynamicLights[i];
        light.intensity=lamp?(lamp.interior?174:280)*(restored?1.22:1):0;
        if(lamp){light.position.set(lamp.x,lamp.y,-lamp.s);light.color.set(lamp.color);}
      }
      rain.visible=!inside&&!reduced;
      if(rain.visible){
        const count=quality==='high'?rainCount:260;
        for(let i=0;i<count;i++){
          const [x,y,z,k]=raindrops[i],offset=i*6,base=((y-time*19*k)%17+17)%17;
          const nearS=s+z;
          const pX=camera.position.x+x+base*.10;
          streaks.set([pX,ground(nearS)+base,-nearS,pX-.10*k,ground(nearS)+base+.86*k,-nearS-.15*k],offset);
        }
        rainGeometry.setDrawRange(0,count*2);rainGeometry.attributes.position.needsUpdate=true;
      }
    }
    function reflection(renderer,camera,time){
      const enabled=quality==='high'&&camera.position.y>.45;
      mirrorStrength.value=enabled?1:0;
      if(!enabled||time-lastReflection<.064)return;
      lastReflection=time;
      if(mirrorTarget.texture.type===T.HalfFloatType&&!renderer.extensions.has('EXT_color_buffer_float')){
        mirrorTarget.texture.type=T.UnsignedByteType;
        mirrorTarget.dispose();
      }
      const target=renderer.getRenderTarget(),clipping=renderer.clippingPlanes,shadow=renderer.shadowMap.autoUpdate;
      mirror.position.copy(camera.position);mirror.position.y*=-1;
      camera.getWorldDirection(direction);direction.y*=-1;
      mirror.up.set(0,1,0);mirror.lookAt(look.copy(mirror.position).add(direction));
      mirror.fov=camera.fov;mirror.aspect=camera.aspect;mirror.near=camera.near;mirror.far=camera.far;mirror.updateProjectionMatrix();mirror.updateMatrixWorld();
      reflectionMatrix.copy(bias).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
      const rainWas=rain.visible;
      rain.visible=false;floor.visible=false;
      renderer.clippingPlanes=[plane];renderer.shadowMap.autoUpdate=false;
      renderer.setRenderTarget(mirrorTarget);renderer.render(scene,mirror);
      renderer.setRenderTarget(target);
      renderer.shadowMap.autoUpdate=shadow;renderer.clippingPlanes=clipping;
      rain.visible=rainWas;floor.visible=true;
    }

    return {update,reflection,setQuality,reset,flash};
  }

  function createDisplay(renderer){
    const halfFloat=renderer.extensions.has('EXT_color_buffer_float');
    const target=new T.WebGLRenderTarget(1,1,{type:halfFloat?T.HalfFloatType:T.UnsignedByteType,depthTexture:new T.DepthTexture()});
    const gl=renderer.getContext();
    const samples=gl.getInternalformatParameter(gl.RENDERBUFFER,halfFloat?gl.RGBA16F:gl.RGBA8,gl.SAMPLES);
    target.samples=samples?.includes(2)?2:0;
    const post=new T.Scene(), shell=new T.Camera(), viewport=new T.Vector2();
    const uniforms={image:{value:target.texture},depth:{value:target.depthTexture},px:{value:new T.Vector2()},
      sunScreen:{value:new T.Vector2()},high:{value:1},beams:{value:0},mist:{value:0}};
    const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      uniforms,depthWrite:false,depthTest:false,
      vertexShader:'varying vec2 screen; void main(){screen=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:`
        varying vec2 screen; uniform sampler2D image,depth; uniform vec2 px,sunScreen; uniform float high,beams,mist;
        vec3 bright(vec2 uv){return max(texture2D(image,clamp(uv,.001,.999)).rgb-.82,0.);}
        float meters(vec2 uv){float d=texture2D(depth,clamp(uv,.001,.999)).r;return 46.4/(580.-579.92*d);}
        void main(){
          vec3 color=texture2D(image,screen).rgb;
          if(high>.5){
            float z=meters(screen);vec3 glow=vec3(0.);float ao=0.;
            for(int i=0;i<6;i++){
              float angle=float(i)*1.0472;
              vec2 dir=vec2(cos(angle),sin(angle))*px;
              glow+=bright(screen+dir*4.)*.65+bright(screen+dir*13.)*.32;
              float d=z-meters(screen+dir*clamp(112./z,3.,15.));
              ao+=smoothstep(.08,.28,d)*(1.-smoothstep(.4,1.25,d));
            }
            color*=1.-ao*.031*(1.-smoothstep(24.,54.,z));
            color+=min(glow,vec3(2.3))*.12;
            float light=0.;
            if(beams>.01){
              vec2 v=(sunScreen-screen)*.085;
              for(int i=1;i<=9;i++){
                vec2 at=screen+v*float(i);
                light+=smoothstep(.42,1.1,texture2D(image,clamp(at,.002,.998)).r)*smoothstep(.992,1.,texture2D(depth,clamp(at,.002,.998)).r);
              }
            }
            color+=min(light*.048,.28)*beams*exp(-length(sunScreen-screen)*2.8)*vec3(1.,.67,.43);
          }
          float value=dot(color,vec3(.2126,.7152,.0722));
          color=mix(vec3(value),color,.87)+vec3(.017,.030,.042)*(1.-smoothstep(.03,.50,value));
          color*=1.-.14*smoothstep(.3,.76,length(screen-.5));
          color=mix(color,color*vec3(.90,.96,1.03),mist);
          gl_FragColor=vec4(max(color,0.),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    quad.frustumCulled=false;post.add(quad);
    const sunPoint=new T.Vector3();
    function resize(){
      renderer.getDrawingBufferSize(viewport);
      target.setSize(viewport.x,viewport.y);uniforms.px.value.set(1/viewport.x,1/viewport.y);
    }
    function render(scene,camera,quality){
      const high=quality==='high';
      if(!high){renderer.render(scene,camera);return;}
      camera.updateMatrixWorld();
      sunPoint.copy(camera.position).addScaledVector(sunDirection,490).project(camera);
      uniforms.sunScreen.value.set(.5+sunPoint.x*.5,.5+sunPoint.y*.5);
      uniforms.beams.value=sunPoint.z>0&&sunPoint.z<1.01?1-smooth(1.,2.1,Math.max(Math.abs(sunPoint.x),Math.abs(sunPoint.y))):0;
      uniforms.high.value=high?1:0;uniforms.mist.value=camera.position.y<0?.52:0;
      renderer.setRenderTarget(target);renderer.render(scene,camera);
      renderer.setRenderTarget(null);renderer.render(post,shell);
    }
    return {resize,render};
  }
  Object.assign(F,{createCity,createDisplay});
})();
