// Surface detail and the two floors' static irradiance are built once at load.
// The simulation owns all dimensions, including the furniture footprints.
import { BOUNDS, UPPER, SOLIDS, ROUTES, DOORWAYS, holes } from './tower.js';
const T=globalThis.THREE;

// The offline build injects these JPEGs as data URLs. Web games fetch
// only the textures used by the selected map.
export function textureURL(name){
  return typeof LOCKDOWN_JPEG==='undefined'?'assets/'+name+'.jpg':LOCKDOWN_JPEG[name];
}

function canvas(w,h){
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  return c.getContext('2d');
}

function tile(texture){
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.anisotropy=4;
  return texture;
}

// Derive the microrelief from the actual stone, grain and weave, so the normal
// and roughness respond to the same pores that are visible in the colour map.
export function finish(name,color,roughness,meters){
  const size=288,stone=name==='limestone',oak=name==='oak',cloth=name==='carpet';
  const data=()=>{
    const t=tile(new T.DataTexture(new Uint8Array(size*size*4),size,size));
    t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;
    t.generateMipmaps=true;t.flipY=true;
    return t;
  };
  const normal=data(),wear=data();
  // Keep the shader stable even if the image is still downloading.
  new Uint32Array(normal.image.data.buffer).fill(0xffff8080);
  wear.image.data.fill(255);normal.needsUpdate=wear.needsUpdate=true;
  const map=tile(new T.TextureLoader().load(textureURL(name),texture=>{
    const ctx=canvas(size,size);
    ctx.drawImage(texture.image,0,0,size,size);
    const pixels=ctx.getImageData(0,0,size,size).data;
    const heights=new Float32Array(size*size);
    const strength=cloth?1.25:oak?.65:stone?.62:1.16;
    const reference=cloth?90:oak?92:stone?197:144;
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const p=y*size+x;
      const luma=pixels[4*p]*.3+pixels[4*p+1]*.6+pixels[4*p+2]*.1;
      const joint=stone?(x%96===0||y%96===0):oak&&(x%72===0);
      heights[p]=luma*strength/255-(joint?.44:0);
      // Honed tile centres polish unevenly, while joints stay matt. A broad
      // periodic variation breaks up reflections independently of the grain.
      const base=stone?204+11*Math.cos(x*.06545)*Math.cos(y*.06545):oak?226:236;
      wear.image.data[4*p+1]=joint?255:Math.max(134,Math.min(255,base+(reference-luma)*(stone?2.2:.95)));
    }
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const p=y*size+x, i=p*4;
      // Sample cyclically to avoid introducing a seam at the edge of a tile.
      const u=heights[y*size+(x+size-1)%size]-heights[y*size+(x+1)%size];
      const v=heights[((y+1)%size)*size+x]-heights[((y+size-1)%size)*size+x];
      const f=127/Math.sqrt(1+u*u+v*v);
      normal.image.data[i]=128+f*u;normal.image.data[i+1]=128+f*v;normal.image.data[i+2]=128+f;
    }
    if(cloth){
      // Tame the repeated high-contrast thread pattern before generating mips.
      // This keeps a single albedo fetch even when viewing the floor edge-on.
      const image=canvas(texture.image.width,texture.image.height);
      image.drawImage(texture.image,0,0);
      image.fillStyle='rgba(92,99,107,.48)';
      image.fillRect(0,0,image.canvas.width,image.canvas.height);
      texture.image=image.canvas;
    }else if(stone||oak){
      const image=canvas(texture.image.width,texture.image.height);
      image.drawImage(texture.image,0,0);
      const n=stone?3:4;
      for(let k=0;k<n;k++){
        const offset=k*image.canvas.width/n;
        image.fillStyle=stone?'rgba(66,63,62,.41)':'rgba(25,19,15,.43)';
        image.fillRect(offset,0,2,image.canvas.height);
        if(stone)image.fillRect(0,offset,image.canvas.width,2);
        image.fillStyle='rgba(255,242,208,.23)';
        image.fillRect(offset+2,0,1,image.canvas.height);
        if(stone)image.fillRect(0,offset+2,image.canvas.width,1);
      }
      texture.image=image.canvas;
    }
    normal.needsUpdate=wear.needsUpdate=true;
  }));
  map.colorSpace=T.SRGBColorSpace;
  const m=new T.MeshStandardMaterial({color,map,normalMap:normal,roughnessMap:wear,roughness,metalness:0});
  m.normalScale.setScalar(cloth?.32:oak?.46:stone?.54:.6);
  m.userData.meters=meters;
  return m;
}

const width=BOUNDS.x2-BOUNDS.x1,depth=BOUNDS.z2-BOUNDS.z1;
function floorCanvas(base,resolution){
  const ctx=canvas(width*resolution,depth*resolution);
  ctx.fillStyle=base;
  ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);
  ctx.scale(resolution,resolution);
  ctx.translate(-BOUNDS.x1,-BOUNDS.z1);
  return ctx;
}
function lightTexture(ctx){
  const texture=new T.CanvasTexture(ctx.canvas);
  texture.channel=1;
  texture.anisotropy=2;
  return texture;
}
function pool(ctx,x,z,rx,rz,rgb){
  ctx.save();ctx.translate(x,z);ctx.scale(rx,rz);
  const grad=ctx.createRadialGradient(0,0,0,0,0,1);
  grad.addColorStop(0,'rgba('+rgb+',1)');
  grad.addColorStop(.4,'rgba('+rgb+',.62)');
  grad.addColorStop(1,'rgba('+rgb+',0)');
  ctx.fillStyle=grad;ctx.fillRect(-1,-1,2,2);
  ctx.restore();
}
function occlude(ctx,x,z,w,d,amount=1){
  // Several nested penumbrae yield both tight contact and broad soft occlusion.
  for(const [r,a] of [[.74,.08],[.49,.12],[.3,.18],[.16,.24],[.075,.31],[.02,.36]]){
    ctx.fillStyle='rgba(0,0,0,'+a*amount+')';
    ctx.fillRect(x-w/2-r,z-d/2-r,w+2*r,d+2*r);
  }
}

export function bakeFloor(level,fixtures,floors){
  const ao=floorCanvas('#fff',10),light=floorCanvas('#080c10',10);
  const alert=floorCanvas('#000',3);
  light.globalCompositeOperation='lighter';
  for(const lamp of fixtures){
    if((lamp.y>UPPER)!==Boolean(level))continue;
    const r=lamp.y-level;
    pool(light,lamp.x,lamp.z,r*1.32+lamp.w*.4,r*1.32+lamp.d*.4,
      lamp.warm?'174,127,73':'85,139,186');
  }
  // Diffuse sky reaches the outer curtain wall and the atrium through its roof.
  for(let z=-32;z<30;z+=6.2)for(const x of [-34,34])pool(light,x,z,7.5,6.2,'68,107,146');
  for(let x=-32;x<34;x+=6.2)for(const z of [-34,30])pool(light,x,z,6.2,7.5,'72,108,139');
  // Reflected daylight in the window bays and grazing light beside each lobby.
  // Both are integrated into the existing map, including on the low preset.
  for(const side of [-1,1]){
    for(let z=-31;z<30;z+=6.2)pool(light,side*30,z,7,3.4,'62,89,124');
    for(const z of [-28,-15,-4,6,14,24]){
      pool(light,side*15.4,z,5.6,3.1,side<0?'104,71,39':'58,84,96');
    }
  }
  if(level){
    for(let z=-32;z<30;z+=10)pool(light,0,z,15,12,'73,93,110');
  }else{
    for(const h of holes){
      pool(light,(h.x1+h.x2)/2,(h.z1+h.z2)/2,(h.x2-h.x1)*.75+1,(h.z2-h.z1)*.85+1,'83,114,141');
    }
    for(const r of ROUTES)occlude(ao,(r.x1+r.x2)/2,(r.z1+r.z2)/2,r.x2-r.x1,r.z2-r.z1);
  }
  for(const b of SOLIDS){
    if(b.y>level+.13 || b.y+b.h<level+.02 || b.kind==='glass')continue;
    const thin=b.kind==='rail'||b.kind==='frame';
    const table=b.kind==='desk'||b.kind==='table'||b.kind==='kiosk';
    occlude(ao,b.x,b.z,b.w,b.d,thin?.34:table?.45:1);
    if(table){
      // Separate the two feet from the softer shadow of the tabletop.
      for(const s of [-1,1])occlude(ao,b.x+s*b.w*.39,b.z,b.w*.12,b.d*.75,.64);
    }
  }
  for(const x of [-10.9,10.9])for(const z of [-29,-16,-5,8,21,27]){
    occlude(ao,x,z,.86,.86);
  }
  for(const b of DOORWAYS)if(b.y===level){
    pool(light,b.x,b.z,2+b.w*.42,2+b.d*.42,'51,57,58');
    pool(alert,b.x,b.z,2.5+b.w*.5,2.5+b.d*.5,'236,236,236');
  }
  const maps={aoMap:lightTexture(ao),lightMap:lightTexture(light),lightMapIntensity:2.67,
    emissiveMap:lightTexture(alert),emissive:new T.Color(0xff3e1f),emissiveIntensity:0};
  for(const mat of floors)Object.assign(mat,maps);
  floors[0].aoMapIntensity=1.13;
}

// Windows on the neighbouring office towers. One repeating façade serves the
// whole skyline, with variation from the world-locked UVs and setbacks.
export function facade(){
  const ctx=canvas(512,512);
  ctx.fillStyle='#2c3a42';ctx.fillRect(0,0,512,512);
  for(let y=0;y<8;y++)for(let x=0;x<16;x++){
    const seed=((x+1)*831+y*3749+x*y*491)%31,lit=seed<5;
    const u=32*x,v=64*y,shade=seed*1.5;
    const g=ctx.createLinearGradient(u,v,u+5,v+54);
    g.addColorStop(0,lit?'#b69e7f':'rgb('+(76+shade)+','+(103+shade)+','+(124+shade)+')');
    g.addColorStop(1,lit?'#5d5248':'#314350');
    ctx.fillStyle=g;ctx.fillRect(u+1,v+2,30,51);
    ctx.fillStyle='#263741';ctx.fillRect(u,v+9,32,1);
    ctx.fillStyle='#6f818e';ctx.fillRect(u,v+54,32,2);
    ctx.fillStyle='rgba(23,32,39,.61)';
    ctx.fillRect(u+4,v+43-seed%9,4+seed%19,10+seed%9);
    if(seed%3===0)ctx.fillRect(u+1,v+1,30,seed+2);
  }
  const map=tile(new T.CanvasTexture(ctx.canvas));map.colorSpace=T.SRGBColorSpace;
  const m=new T.MeshBasicMaterial({map});m.userData.meters=25;
  return m;
}

// One atlas and one mesh for all signs. Opposing faces are both readable.
export function signs(scene,items){
  const cols=2,w=640,h=160,rows=Math.ceil(items.length/cols);
  const ctx=canvas(cols*w,rows*h);
  const positions=[],uv=[],index=[];
  for(const [i,{text,sub,x,y,z,width}] of items.entries()){
    const col=i%cols,row=Math.floor(i/cols);
    ctx.save();ctx.translate(col*w,row*h);
    const finish=ctx.createLinearGradient(0,0,0,h);
    finish.addColorStop(0,'#34454f');finish.addColorStop(.8,'#202c34');
    ctx.fillStyle=finish;ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#47606a';ctx.fillRect(7,7,w-14,2);
    ctx.fillStyle='#36474e';ctx.fillRect(7,h-10,w-14,2);
    ctx.fillStyle=y>4?'#86d7ea':'#ebb96c';ctx.fillRect(23,30,6,98);
    ctx.font='bold 42px system-ui,sans-serif';ctx.fillStyle='#eff5f5';ctx.fillText(text,51,74,469);
    ctx.font='24px system-ui,sans-serif';ctx.fillStyle='#abc3cb';ctx.fillText(sub,53,120,460);
    ctx.font='bold 55px system-ui,sans-serif';ctx.fillStyle=y>4?'#86d7ea':'#ebb96c';ctx.fillText(sub.includes('通往')?'↗':y>4?'2F':'1F',529,98);
    ctx.restore();
    for(const dir of [-1,1]){
      const k=positions.length/3;
      for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
        positions.push(x+dir*(u-.5)*width,y+(v-.5)*width/4,z+dir*.055);
        uv.push((col+.005+u*.99)/cols,1-(row+.98-v*.96)/rows);
      }
      index.push(k,k+1,k+2,k,k+2,k+3);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.setIndex(index);
  const map=new T.CanvasTexture(ctx.canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  scene.add(new T.Mesh(geometry,new T.MeshBasicMaterial({map})));
}

// Repeating suspended ceiling with recessed fixtures. The lens and its soft
// halo share the ceiling map, avoiding a light and blended sprite per panel.
export function ceiling(){
  const ctx=canvas(768,768);
  ctx.fillStyle='#313a41';ctx.fillRect(0,0,768,768);
  for(let r=0;r<8;r++)for(let c=0;c<8;c++){
    const l=67+(c*7+r*13)%5;
    ctx.fillStyle='rgb('+l+','+(l+10)+','+(l+14)+')';
    ctx.fillRect(c*96+1,r*96+1,94,94);
    ctx.fillStyle='#5d686f';ctx.fillRect(c*96+1,r*96+1,93,1);
  }
  for(const x of [192,576]){
    const y=x===192?234:534;
    pool(ctx,x,y,193,220,'112,127,130');
    ctx.fillStyle='#26323a';ctx.fillRect(x-104,y-14,208,28);
    ctx.fillStyle='#bccbd3';ctx.fillRect(x-97,y-9,194,18);
    ctx.fillStyle='#fbf2df';ctx.fillRect(x-93,y-6,186,12);
  }
  for(const x of [36,420]){
    ctx.fillStyle='#232d33';ctx.fillRect(x,295,27,176);
    ctx.fillStyle='#687277';
    for(let i=0;i<27;i++)ctx.fillRect(x+1,302+i*6,25,2);
  }
  const map=tile(new T.CanvasTexture(ctx.canvas));map.colorSpace=T.SRGBColorSpace;
  const m=new T.MeshBasicMaterial({map});m.userData.meters=8;m.userData.face=3;
  return m;
}

// The whole face is one mipmapped texture. At a distance the status icon
// blends into the panel instead of flickering like a subpixel LED mesh.
export function doorReader(){
  const ctx=canvas(64,128);
  ctx.fillStyle='#141e24';ctx.fillRect(0,0,64,128);
  ctx.fillStyle='#25323a';ctx.fillRect(3,3,58,122);
  ctx.fillStyle='#14232b';ctx.fillRect(7,10,50,49);
  ctx.fillStyle='#344d54';ctx.fillRect(10,13,44,43);
  ctx.strokeStyle='#79a99e';ctx.lineWidth=3;
  for(const r of [6,13,20]){
    ctx.beginPath();ctx.arc(18,34,r,-.76,.76);ctx.stroke();
  }
  ctx.fillStyle='#567e79';ctx.fillRect(18,67,28,4);
  ctx.fillStyle='#152128';
  for(const y of [96,102,108])ctx.fillRect(13,y,38,3);
  const map=new T.CanvasTexture(ctx.canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return new T.MeshBasicMaterial({map});
}

export function monitor(){
  const ctx=canvas(384,192);
  const g=ctx.createLinearGradient(0,0,0,192);
  g.addColorStop(0,'#37576d');g.addColorStop(1,'#0e1f2e');
  ctx.fillStyle=g;ctx.fillRect(0,0,384,192);
  ctx.fillStyle='#132c3d';ctx.fillRect(0,0,384,28);ctx.fillRect(0,28,54,164);
  ctx.fillStyle='#67c7e2';ctx.fillRect(0,41,4,15);
  ctx.fillStyle='#e8f6fa';ctx.font='bold 14px sans-serif';ctx.fillText('HY    /    MANAGEMENT',12,19);
  for(let j=0;j<6;j++){
    ctx.fillStyle='#85afc3';ctx.fillRect(12,46+j*23,28,3);
    ctx.fillStyle='#aec9d7';ctx.fillRect(256,48+j*22,53+j%3*18,3);
    ctx.fillStyle=j===3?'#f7ae56':'#63d6b5';ctx.fillRect(354,46+j*22,7,7);
  }
  ctx.fillStyle='#1d3445';ctx.fillRect(72,45,162,85);
  for(let i=0;i<22;i++){
    const h=(i*13)%41+9+Math.sin(i*.55)*8;
    ctx.fillStyle=i>17?'#dbb16b':'#65bbce';ctx.fillRect(79+i*7,122-h,4,h);
  }
  ctx.fillStyle='#6e99aa';ctx.fillRect(72,149,145,4);ctx.fillRect(72,162,92,4);
  const map=new T.CanvasTexture(ctx.canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;
  const m=new T.MeshBasicMaterial({map});m.userData.unitUV=true;m.userData.face=4;
  return m;
}

export function sky(scene){
  const geometry=new T.SphereGeometry(106,16,14);
  const vertex=geometry.attributes.position,colors=[];
  const horizon=new T.Color(0xe6dbca),blue=new T.Color(0x548fc1);
  const sun=new T.Vector3(-13,26,12).normalize(),v=new T.Vector3();
  for(let i=0;i<vertex.count;i++){
    v.fromBufferAttribute(vertex,i).normalize();
    const c=horizon.clone().lerp(blue,Math.sqrt(Math.max(0,v.y)));
    const glow=Math.pow(Math.max(0,v.dot(sun)),18);
    colors.push(c.r+1.16*glow,c.g+.83*glow,c.b+.52*glow);
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.BackSide,depthWrite:false,fog:false});
  const dome=new T.Mesh(geometry,material);
  dome.renderOrder=10;
  scene.add(dome);
  return dome;
}
