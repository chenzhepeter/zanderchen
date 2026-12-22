// White Birch. Dark teal guides patients along the wards. The ochre band is
// reserved for the two garden crossings and the entrance to hydrotherapy.
import { UPPER as U } from './tower.js';
import { buildDeck } from './district.js';
import { plantCourts } from './hospital-garden.js';

const T=globalThis.THREE,pi=Math.PI;
const white=0xe9eeeb,blue=0x437686,teal=0x1f6469,ink=0x173b45,wood=0xbe8d5a,
  gold=0xd69342,aluminium=0xb0c3c6,dark=0x27363e,led=0xdafff3,red=0xc33f41;

// Use the physical object's frame for all fittings, including the cabinets
// and seats placed at oblique angles along the outside of the garden.
function mount({x,y,z,yaw=0}){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  return (m,t,u,h,v,w,a,d,turn=0)=>{
    m.box(t,x+c*u+s*v,y+h,z-s*u+c*v,w,a,d,0,yaw+turn);
  };
}

function fittings({body,metal,glow},b){
  const box=mount(b),{w,d}=b;
  if(b.kind==='locker'){
    const n=Math.ceil(w/.65),size=(w-.1)/n;
    box(metal,dark,0,1.17,0,w,2.34,d-.08);
    box(metal,aluminium,0,2.34,0,w+.04,.06,d);
    for(let i=0;i<n;i++){
      const u=size*(i-(n-1)/2);
      box(body,i%4===1?0x9ebfc1:0xb9cfcc,u,1.21,d/2-.035,size-.025,2.16,.055);
      box(metal,ink,u-size*.34,1.1,d/2,.074,.19,.035);
      box(metal,aluminium,u-size*.34,1.08,d/2+.024,.041,.12,.028);
      box(body,teal,u,1.85,d/2,.17,.067,.015);
      for(const h of [.32,.39,2.03,2.1])box(metal,blue,u,h,d/2,size*.55,.024,.013);
      box(body,blue,u,1.21,-d/2+.03,size-.025,2.16,.046);
    }
  }else if(b.kind==='bench'){
    const n=Math.floor(w/.59),size=(w-.15)/n;
    box(metal,ink,0,.36,0,w-.15,.11,.11);
    for(const u of [-.37*w,.37*w]){
      box(metal,aluminium,u,.23,0,.09,.3,.09);
      box(metal,ink,u,.04,0,.15,.08,.63);
    }
    for(let i=0;i<n;i++){
      const u=size*(i-(n-1)/2),tone=i===0?0xc08948:blue;
      box(body,tone,u,.48,0,size-.052,.12,.57);
      box(body,tone,u,.7765,-.25,size-.052,.473,.123);
      box(body,ink,u,.65,-.32,size*.74,.28,.04);
      if(i%2===0){
        box(metal,aluminium,u-size/2,.54,0,.036,.34,.048);
        box(metal,dark,u-size/2,.704,-.019,.05,.049,.43);
      }
    }
  }else if(b.kind==='bed'){
    box(metal,ink,0,.32,0,1.77,.15,.62);
    box(metal,aluminium,0,.6,0,1.55,.51,.36);
    box(body,white,0,.8,0,2.18,.14,.98);
    box(body,0xbad6e4,0,.935,0,2.05,.14,.93);
    box(body,0xd8e7e3,-.68,1.041,.04,.44,.105,.62,-.12);
    box(body,0x729cac,.3,1.027,0,1.06,.08,.94);
    for(const side of [-1,1]){
      box(metal,teal,side*1.065,1.03,0,.092,.34,.95);
      box(metal,aluminium,0,1.1,side*.47,1.34,.044,.041);
      for(const u of [-.62,.1,.62])box(metal,aluminium,u,.974,side*.47,.042,.208,.041);
      for(const u of [-.76,.76]){
        box(metal,aluminium,u,.24,.33*side,.095,.27,.1);
        box(body,dark,u,.105,.33*side,.194,.21,.117);
      }
    }
  }else if(b.kind==='desk'){
    box(body,ink,0,.07,0,w-.19,.14,d-.18);
    box(body,wood,0,.59,0,w-.1,.95,d-.09);
    box(body,white,0,1.09,0,w,.18,d);
    box(body,teal,0,.86,d/2-.03,w-.18,.2,.055);
    for(let u=-w/2+.2;u<w/2-.12;u+=.153)
      box(body,0x966844,u,.425,d/2-.03,.018,.59,.036);
    for(const side of [-1,1]){
      box(body,0xd9e6e1,w*.28*side,1.207,0,.41,.055,.29,.16*side);
      box(metal,dark,w*.28*side,1.237,0,.225,.017,.12,.16*side);
    }
  }else if(b.kind==='birch'){
    box(body,0x998c73,0,.37,0,w,.74,d);
    box(body,0x473f32,0,.752,0,w-.35,.052,d-.35);
    for(const side of [-1,1]){
      box(body,wood,0,.74,(d/2-.1)*side,w+.02,.13,.22);
      box(body,wood,(w/2-.1)*side,.74,0,.22,.13,d-.42);
    }
  }else if(b.kind==='wall'){
    const painted=(b.z>33||b.x>60)?gold:teal;
    for(const side of [-1,1]){
      // The shared wall already has a kick plate. Stop each stripe short
      // of the return wall so its two colours cannot overlap in corners.
      box(body,painted,0,1.014,(d/2+.008)*side,w-.39,.24,.023);
      box(body,wood,0,1.13,(d/2+.05)*side,w-.51,.065,.074);
      box(body,0xa6c0bd,0,b.h-.294,(d/2+.01)*side,w-.39,.15,.032);
      if(w>4.45){
        const u=.23*w;
        box(metal,ink,u,1.995,side*(d/2+.027),1.01,1.27,.048);
        box(body,0xf7f1e2,u,1.995,side*(d/2+.057),.95,1.21,.019);
        box(body,painted,u,2.45,side*(d/2+.075),.85,.19,.015);
        for(let j=0;j<6;j++)box(body,j===2?blue:aluminium,u-.061*(j%3),2.246-.14*j,
          side*(d/2+.074),.78-.122*(j%3),.036,.015);
      }
    }
  }else if(b.kind==='roof'){
    // Soffit lights and ventilation baffles under the overhang.
    for(let u=-w/2+2;u<w/2-.9;u+=4.4){
      for(let v=-d/2+2;v<d/2-.9;v+=5.2){
        box(metal,ink,u,-.069,v,1.78,.18,.52);
        box(glow,led,u,-.179,v,1.56,.042,.36);
        for(let j=0;j<3;j++)box(metal,dark,u,-.021,v+.69+j*.111,1.3,.06,.062);
      }
    }
  }
}

// Trace only the perimeter, with no stair openings or doubled inner seams.
function parapets({metal,map}){
  const roofs=map.blocks.filter(b=>b.kind==='roof');
  const footprint=roofs.map(({x,z,w,d})=>[x-w/2,z-d/2,x+w/2,z+d/2]);
  const {rails}=buildDeck(footprint,[]);
  for(const {x,z,w,d} of rails){
    // Horizontal runs close the ends of the perpendicular ones.
    metal.box(blue,x,roofs[0].y+.11,z,w>d?w+.17:.17,.36,w>d?.17:d-.17);
  }
}

// Coloured panels and deeply recessed glazing make the neighbouring wards
// readable even on the no-shadow tier. All of them are beyond the play area.
function campus({body,metal,glow,sign},random){
  body.box(0x566566,42,-.39,28,146,.54,114);
  function facade(x,z,yaw,width,floors,title){
    const wall=mount({x,y:0,z,yaw}),h=floors*3.9;
    wall(body,0xabbcbe,0,h/2-.19,-4,width,h+.4,8);
    wall(metal,ink,0,h,-4,width+.65,.42,8.9);
    wall(metal,white,0,h+.21,-4,width+.35,.11,8.5);
    const n=Math.floor(width/3.34),size=width/n;
    for(let level=0;level<floors;level++){
      const y=level*3.9;
      wall(metal,ink,0,y+1.94,.13,width-.3,2.45,.31);
      wall(body,white,0,y+3.42,.26,width+.14,.41,.87);
      wall(body,level===1?teal:0xd9e1dc,0,y+.45,.15,width-.1,.34,.4);
      for(let i=0;i<n;i++){
        const u=(i-(n-1)/2)*size;
        const tint=[0x648b9f,0x3f586a,0x7e9aa0,0x33475c,0x506777][Math.floor(random()*5)];
        wall(metal,tint,u,y+1.935,.304,size-.18,2.16,.07);
        wall(metal,ink,u,y+1.935,.384,.055,2.21,.064);
        wall(metal,0xacc0c6,u,y+2.505,.374,size-.19,.065,.06);
        if(i%4===0)wall(body,white,u-size/2,y+2,.36,.36,3.8,.56);
        else if(random()<.15)wall(glow,0xffeacf,u,y+2.73,.369,size-.21,.27,.025);
      }
    }
    for(let u=-width*.36;u<width*.4;u+=8){
      wall(metal,aluminium,u,h+1,-3,3.3,1.62,2.35);
      for(let i=0;i<6;i++)wall(metal,ink,u,h+.58+i*.134,-1.81,2.97,.065,.061);
    }
    if(!title)return;
    wall(body,white,0,h-3.8,.9,21.4,4.1,.57);
    wall(metal,teal,0,h-5.8,.97,21.7,.28,.89);
    wall(glow,red,-8,h-3.7,1.23,2.93,1,.13);
    wall(glow,red,-8,h-3.7,1.24,1,2.87,.14);
    sign(title,x+2*Math.cos(yaw)+1.23*Math.sin(yaw),h-3.7,z-2*Math.sin(yaw)+1.23*Math.cos(yaw),
      15.5,3.53,yaw,'#e7eee9','#184b51');
  }
  facade(49,-7,0,62,5,'白桦  ·  康复医院');
  facade(92,28,-pi/2,47,4,'康复医学中心');
  facade(-9,19,pi/2,33,3,'住院部  WARDS');
  facade(34,71,pi,52,3,'水疗中心  HYDRO');
  for(const [x,z,yaw] of [[21,61,.12],[28,64,-.27],[90,54,-1.4]]){
    const car=mount({x,y:-.12,z,yaw});
    car(body,white,0,1.44,0,5.1,2.04,2.16);
    car(body,white,2.89,.92,0,.93,1.01,2.04);
    car(metal,ink,2.55,1.86,0,.11,.84,1.95);
    for(const s of [-1,1]){
      car(body,red,0,1.06,1.084*s,5.03,.27,.025);
      car(metal,ink,1.89,1.85,1.084*s,1.1,.87,.025);
      car(body,red,-1.28,1.85,1.09*s,.69,.23,.034);
      car(body,red,-1.28,1.85,1.101*s,.23,.69,.036);
      for(const u of [-1.7,2.1])car(body,dark,u,.43,1.01*s,.78,.84,.28);
      car(glow,s===1?0xb81c25:0x5195f0,1.98,2.54,.41*s,.32,.18,.77);
    }
  }
}

function wayfinding({body,metal,glow,sign}){
  // A pitched glass canopy above the east sun room projects strips of light.
  for(let i=0;i<12;i++){
    metal.box(i%4?aluminium:teal,43.3+i*1.57,8.34,11,.157,.37,6.9,.09);
  }
  for(const z of [8,14])metal.box(ink,52,8.15,z,18.4,.48,.27);
  for(const x of [44,53,60.4])for(const z of [8,14])
    glow.box(0xffe7b5,x,7.79,z,1.8,.055,.14);
  // The bridge canopy is carried by its two edge beams. No posts interrupt
  // the walking strip, and the open centre reveals the garden from above.
  for(const x of [49.3,55.8,61.36]){
    metal.box(ink,x,7.9,19.72,.21,.24,7.6);
    for(const z of [16.06,23.34]){
      metal.box(blue,x,6.04,z,.17,3.72,.17);
      metal.box(aluminium,x,7.5,z+(z<20?.38:-.38),.11,1.03,.11,z<20?.81:-.81);
    }
  }
  for(const z of [16.06,23.34])metal.box(blue,55.33,7.88,z,12.31,.39,.27);
  for(let i=0;i<12;i++)metal.box(white,49.74+i,7.96,19.7,.16,.17,7.18);
  for(const [x,z,y,w,d] of [
    [11,37,U,17,10],[11,15,U,16,11],[30,12.8,U,15,13],[44,18.8,U,10,5],
    [56,20,U,11,5],[56,39.9,U,14,6],[74.8,21,U,10,14],[74,38,U,10,12],
  ]){
    for(let u=-w/2+1;u<w/2;u+=4.6)for(let v=-d/2+1.8;v<d/2;v+=5.7){
      metal.box(ink,x+u,y-.307,z+v,2.8,.174,.38);
      glow.box(led,x+u,y-.405,z+v,2.63,.034,.24);
    }
  }
  function placard(text,x,y,z,w,yaw=0,accent=false){
    const board=mount({x,y,z,yaw});
    board(metal,ink,0,0,0,w+.15,.84,.12);
    for(const s of [-1,1])board(metal,aluminium,s*(w/2-.38),.683,0,.051,.66,.051);
    board(glow,accent?0xffbc69:0x6de2c8,0,-.405,.077,w,.043,.047);
    sign(text,x+Math.sin(yaw)*.071,y,z+Math.cos(yaw)*.071,w,.72,yaw,
      accent?'#75451f':'#144f59','#f6fbff');
  }
  placard('↑  白桦庭   GARDEN',12.6,3.025,38.2,4.6,-pi/2);
  placard('康复大厅    REHAB',19.72,3.025,14.7,3.9,-pi/2);
  placard('浅水庭   COURT  →',45.8,3.025,36.9,4.3,0,true);
  placard('水疗馆   HYDRO',52.7,3.025,36.31,3.9,pi,true);
  placard('←  中庭   ATRIUM',71.35,3.025,25.7,4.3,pi/2);
  placard('北桥   SKYBRIDGE',49.3,U+2.78,20.2,4.4,-pi/2);
  placard('日光室   SUN ROOM',47,U+2.78,12.2,3.9,-pi/2,true);
  placard('西病区   WARD   02',10.5,U+2.78,14.1,4.2,-pi/2);
  placard('东病区   WARD   03',73.4,U+2.78,23.75,4.3,pi);
  for(const [x,z,level] of [[12,31,0],[65,44,0],[71,10,U]]){
    // Coloured directional strips are safely lifted off the floor coating.
    for(let i=0;i<3;i++)body.box(i===2?gold:teal,x+.18*i,level+.012,z,.105,.013,4.3);
  }
}

function pools(scene){
  // Both pools are walk-in, drained to a film of rainwater. Bake tile joints,
  // guide lines and ripple normals into one repeating surface for both courts.
  const n=256,pixels=new Uint8Array(n*n*4),normals=new Uint8Array(n*n*4);
  const wave=(x,y)=>Math.sin(x*3+Math.cos(y*4))+Math.sin(y*11+Math.sin(x*7))*.51
    +.23*Math.sin(17*x+Math.sin(y*23));
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const u=i*2*pi/n,v=j*2*pi/n,val=wave(u,v);
    const dx=(wave(u+.024,v)-val)*98,dy=(wave(u,v+.024)-val)*98;
    const light=10*Math.sin(val*1.3)+(i%16===0||j%16===0?19:0);
    const c=(j>117&&j<137?.58:1),k=(j*n+i)*4;
    pixels.set([(56+light)*c,(152+light)*c,(163+light)*c,255],k);
    normals.set([128+dx,128+dy,253,255],k);
  }
  function texture(data){
    const t=new T.DataTexture(data,n,n);
    t.wrapS=t.wrapT=T.RepeatWrapping;
    t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;
    t.generateMipmaps=t.needsUpdate=true;t.anisotropy=4;
    return t;
  }
  const map=texture(pixels);map.colorSpace=T.SRGBColorSpace;
  const material=new T.MeshStandardMaterial({map,normalMap:texture(normals),
    roughness:.29,metalness:.21,normalScale:new T.Vector2(.78,.78)});
  for(const [x,z,w,d] of [[55.6,48,14.1,4.7],[57.5,26.4,9.4,6.1]]){
    const geom=new T.PlaneGeometry(w,d);
    const uv=geom.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*w/2.35,uv.getY(i)*d/2.35);
    const mesh=new T.Mesh(geom,material);
    mesh.rotation.x=-pi/2;mesh.position.set(x,.023,z);mesh.receiveShadow=true;
    scene.add(mesh);
  }
}

export function decorate(parts){
  let seed=839157;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(const b of parts.map.blocks)fittings(parts,b);
  parapets(parts);
  campus(parts,random);
  wayfinding(parts);
  pools(parts.scene);
  plantCourts(parts,random);
}
