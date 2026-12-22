import { ridges } from './polar-perches.js';
import { groundHeight } from './polar-terrain.js';

// Keep the snow and fractured rock in the station's static, vertex-coloured
// batch. The collision shelves are samples of the snow-covered climbing line.
export function decoratePerches({body,metal}){
  const T=globalThis.THREE;
  const tones=[0x30414e,0x405360,0x566976,0x6a808e,0x92adbc,0xc0d5e4,0xdbeaf6,0xeaf5ff];
  const faces=tones.map(()=>[]);
  let seed=93642;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  function quad(a,b,c,d,tone){
    faces[tone].push(...a,...b,...c,...a,...c,...d);
  }

  function outcrop(samples,base){
    const lip=base!==undefined;
    const rows=samples.map(({x,h,z,d},i)=>{
      const end=!i||i===samples.length-1;
      const cut=end?(lip?.22:.32):0;
      return [-1,-.82,-.42,0,.42,.82,1].map(u=>{
        const rim=Math.abs(u)===1;
        const drop=rim?.08+.12*rand():end?.065:lip?.035*rand():.014*rand();
        return [x,h-drop,z+u*(d*.5-cut)];
      });
    });
    for(let i=1;i<rows.length;i++){
      const a=rows[i-1],b=rows[i];
      for(let j=1;j<b.length;j++){
        const edge=j===1||j===b.length-1;
        quad(a[j-1],a[j],b[j],b[j-1],edge?(rand()<.22?4:6):7);
      }
    }

    // Both meshes share a rim, so snow and rock meet even at the turns.
    const rim=[...rows.map(r=>r[0]),...rows.at(-1).slice(1,-1),
      ...rows.map(r=>r.at(-1)).reverse(),...rows[0].slice(1,-1).reverse()];
    const walls=rim.map(([x,y,z],i)=>{
      const next=rim[(i+1)%rim.length],prev=rim[(i+rim.length-1)%rim.length];
      const dx=next[0]-prev[0],dz=next[2]-prev[2],len=Math.hypot(dx,dz);
      const low=Math.min(y-.25,(base??groundHeight(x,z))-.32);
      const at=(t,w)=>[x+w*dz/len,low+(y-low)*t,z-w*dx/len];
      const k=lip?.4:1;
      return [at(0,.12*k),at(.24+rand()*.32,(rand()-.34)*.32*k),
        at(.7+rand()*.17,(rand()-.48)*.24*k),[x,y,z]];
    });
    walls.forEach((a,i)=>{
      const b=walls[(i+1)%walls.length];
      for(let j=0;j<3;j++)quad(a[j],a[j+1],b[j+1],b[j],2*j+(rand()<.52?1:0));
    });
  }

  for(const {tread,cover,dir} of ridges){
    const crown=tread.at(-1),first=tread[0];
    // The feet contact the leading edge before the centre passes over a
    // shelf. Blend the snow halfway between those two contact positions.
    const samples=[{...first,x:first.x-dir*first.w,h:first.h-.18}];
    for(const b of tread.slice(0,-1))samples.push({...b,x:b.x-dir*.18});
    samples.push({...crown,x:crown.x-dir*(crown.w*.5+.18)});
    for(const offset of [-.29,0,.29,.5])samples.push({...crown,x:crown.x+dir*crown.w*offset});
    outcrop(dir===1?samples:samples.reverse());
    for(const b of cover){
      outcrop([-.5,-.28,.13,.5].map(t=>({...b,x:b.x+t*b.w,h:b.y+b.h})),b.y);
    }
    // Striped snow stakes mark the easy ascent from the spawn side.
    for(const i of [4,Math.floor(tread.length*.61)])for(const side of [-1,1]){
      const b=tread[i],z=b.z+side*(b.d*.5-.19);
      metal.box(0x263e50,b.x,b.h+.31,z,.06,1.14,.06);
      for(const h of [.48,.75])body.box(0xff9a18,b.x,b.h+h,z,.086,.15,.086);
    }
  }
  faces.forEach((vertices,tone)=>{
    const mesh=new T.BufferGeometry();
    mesh.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    mesh.computeVertexNormals();
    body.add(mesh,tones[tone],0,0,0,1,1,1);
  });
}
