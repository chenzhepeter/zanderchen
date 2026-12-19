import { Model } from './model.js';
import { worldLight, siteFixtures } from './scenery.js';
import { buildFacade } from './castle-facade.js';
import { buildGarden } from './castle-garden.js';
import { buildInterior } from './castle-interior.js';
import { UPPER, SOLIDS } from './castle.js';
import { OUTLINE, BOUNDS, PORTALS, inKeep } from './castle-shell.js';
import { CUTOUTS, BALCONY } from './castle-flights.js';
import { TREES, onPath } from './castle-park.js';

const T=globalThis.THREE;
const unit=t=>Math.min(1,Math.max(0,t));
const sunVector=new T.Vector3(-.86,.91,.54).normalize();

function tile(texture,repeat=1){
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.repeat.setScalar(repeat);
  texture.anisotropy=4;
  texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;
  texture.generateMipmaps=texture.needsUpdate=true;
  return texture;
}

// Seeded periodic noise. Heights also drive the normal map, so joints and
// chipped stone edges catch the sun along the same lines as the mortar.
function surface(kind,meters){
  const n=512,masonry=kind==='stone',wood=kind==='wood',grass=kind==='grass';
  const pixels=new Uint8ClampedArray(n*n*4),relief=new Float32Array(n*n);
  let state=871;
  const random=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
  const table=Float32Array.from({length:256*256},()=>random()-.5);
  const sample=(x,y,wrap)=>table[((y&wrap)<<8)+(x&wrap)];
  function noise(x,y,freq){
    x*=freq;y*=freq;
    const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j,w=freq-1;
    return (1-b)*((1-a)*sample(i,j,w)+a*sample(i+1,j,w))+b*((1-a)*sample(i,j+1,w)+a*sample(i+1,j+1,w));
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const u=i/n,v=j/n,k=i+j*n;
    const grain=random()-.5,coarse=noise(u,v,8),fine=noise(u,v,64),speck=noise(u,v,128);
    let c,height,r=1,g=1,b=1;
    if(grass){
      const blades=noise(u,v*.5,256);
      c=137+64*coarse+33*fine+40*speck+65*blades+grain*58;
      r=.81+coarse*.28;b=.48+fine*.24;height=c*.005;
    }else if(wood){
      const f=v*12,joint=Math.min(f%1,1-f%1);
      const plank=sample(1,f|0,255),a=(v+coarse*.008)*460;
      c=200+plank*42+grain*17+noise(u,v*24,8)*41+12*Math.sin(a+Math.sin(a*.44+fine))+fine*14;
      height=c*.002+.32*unit(joint*55);
      if(joint<.025)c*=.55;
      r=1.04;g=.93;b=.81;
    }else{
      const rows=masonry?11:14;
      const row=Math.floor(v*rows),w=4+(row%3);
      const ax=u*w+sample(row,11,255),az=v*rows;
      const joint=Math.min((.5-Math.abs(ax-Math.floor(ax)-.5))*n/w,
        (.5-Math.abs(az-row-.5))*n/rows);
      const edge=unit((joint+fine*1.45+speck*1.8+grain*.54-.6)*.39);
      const tint=sample((Math.floor(ax)+w)%w,row,255);
      const wear=noise(u,v,16)*26+coarse*36+fine*22+speck*32+grain*31;
      c=(masonry?214:183)+tint*48+wear-(1-edge)*63;
      r=1+tint*.04;b=1-tint*.12;
      height=edge*.77+wear*.003+tint*.12;
    }
    relief[k]=height;
    pixels[4*k]=c*r;pixels[4*k+1]=c*g;pixels[4*k+2]=c*b;pixels[4*k+3]=255;
  }
  const normals=new Uint8Array(n*n*4);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const a=i+j*n;
    const dx=relief[(i+n-1)%n+j*n]-relief[(i+1)%n+j*n];
    const dy=relief[i+((j+n-1)%n)*n]-relief[i+((j+1)%n)*n];
    const s=127/Math.hypot(dx,dy,1);
    normals[a*4]=128+dx*s;normals[a*4+1]=128+dy*s;normals[a*4+2]=128+s;normals[a*4+3]=255;
  }
  const map=tile(new T.DataTexture(new Uint8Array(pixels.buffer),n,n),1/meters);
  map.colorSpace=T.SRGBColorSpace;
  const normalMap=tile(new T.DataTexture(normals,n,n),1/meters);
  return new T.MeshStandardMaterial({map,normalMap,vertexColors:true,roughness:wood?.61:grass?.98:.84});
}

function sky(scene){
  const sky=new T.Mesh(new T.SphereGeometry(120,32,16),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{sun:{value:sunVector}},
    vertexShader:`varying vec3 ray;
      void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 ray;
      uniform vec3 sun;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.54);}
      float haze(vec2 p){
        vec2 q=floor(p),r=fract(p);r=r*r*(3.-2.*r);
        return mix(mix(hash(q),hash(q+vec2(1.,0.)),r.x),
          mix(hash(q+vec2(0.,1.)),hash(q+1.),r.x),r.y);
      }
      void main(){
        vec3 v=normalize(ray);float t=max(v.y,0.);
        vec3 col=mix(vec3(.96,.89,.69),vec3(.128,.34,.57),smoothstep(0.,.87,t));
        vec2 st=v.xz*3.2/(.14+t);
        float linen=.54*haze(st)+.28*haze(st*2.3)+.13*haze(st*6.1)+.05*haze(st*19.);
        col=mix(col,vec3(1.3,1.24,1.14),smoothstep(.45,.77,linen)*.79);
        float h=max(dot(v,sun),0.);
        col+=vec3(1.,.72,.39)*(.44*pow(h,5.)+2.*pow(h,94.)+18.*smoothstep(.9997,.99988,h));
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sky.renderOrder=2;sky.name='西斜日光与山云';scene.add(sky);
  return sky;
}

// Bake occlusion along the true local axes of each wall and planting bed.
// Bin by metre so the ground only samples nearby pieces of the curved borders.
function floorLight(y){
  const bins=Array.from({length:BOUNDS.x2+1},()=>[]);
  for(const b of SOLIDS){
    if(b.y>y||b.y+b.h<=y+.3)continue;
    const extent=(b.ex??b.w*.5)+1.3;
    for(let i=Math.max(0,Math.floor(b.x-extent));i<=Math.min(BOUNDS.x2,b.x+extent);i++)bins[i].push(b);
  }
  const portals=PORTALS.filter(p=>p.y===y);
  const tint=new T.Color();
  return (x,z,inside)=>{
    let ao=1;
    for(const b of bins[Math.floor(x)]){
      const v=z-b.z;
      if(Math.abs(v)>(b.ez??b.d*.5)+1.3)continue;
      const u=x-b.x;
      const dx=Math.max(0,Math.abs(b.yaw?u*b.c-v*b.s:u)-b.w*.5);
      const dz=Math.max(0,Math.abs(b.yaw?u*b.s+v*b.c:v)-b.d*.5);
      const depth=b.kind==='rail'?.23:.58;
      ao=Math.min(ao,1-depth*unit(1-Math.sqrt(dx*dx+dz*dz)*.91));
    }
    const dapple=.05*Math.sin(z*2+x*1.8)+.04*Math.cos(x*4-z*2)+.08*Math.sin(x*.71+z*.6);
    if(inside){
      let spill=0;
      for(const p of portals){
        const dx=x-p.x,dz=z-p.z;
        const across=(dx*p.c-dz*p.s)/(p.w*.84),inward=(dx*p.s+dz*p.c)/7;
        spill=Math.max(spill,1-across*across-inward*inward);
      }
      // Soft skylight underneath the oval glass roof.
      const sky=unit(1-((x-65)/12)**2-((z-30)/13)**2);
      tint.setHex(y?0xb78b66:0xbda98c).multiplyScalar(1.02+spill*.47+sky*.33+dapple*.3);
    }else{
      let canopy=0;
      for(const b of TREES){
        const r=(b.x+2-x)**2+(b.z-1-z)**2;
        canopy=Math.max(canopy,unit(1-r/24));
      }
      tint.setHex(0xe1d8bc).multiplyScalar(1+dapple-canopy*.34);
    }
    return tint.multiplyScalar(ao);
  };
}

function floorMesh(scene,name,p,uv,colors,indices,materials,castShadow){
  const g=new T.BufferGeometry();
  for(const [key,data,n] of [['position',p,3],['uv',uv,2],['color',colors,3]])g.setAttribute(key,new T.Float32BufferAttribute(data,n));
  let offset=0;
  indices.forEach((arr,i)=>{g.addGroup(offset,arr.length,i);offset+=arr.length;});
  g.setIndex(indices.flat());g.computeVertexNormals();
  const mesh=new T.Mesh(g,materials);
  mesh.name=name;mesh.receiveShadow=true;mesh.castShadow=castShadow;
  scene.add(mesh);
}

// Split only triangles straddling a change of surface. Every shared edge
// gets one crossing, so stone and grass fit without seams or stacked planes.
function ground(scene){
  const p=[],uv=[],colors=[],indices=[[],[]],mode=[],cuts=new Map(),light=floorLight(0);
  const nx=BOUNDS.x2*2,nz=BOUNDS.z2*2;
  function vertex(x,z){
    const tint=light(x,z,inKeep(x,z));
    p.push(x,0,z);uv.push(x,z);colors.push(tint.r,tint.g,tint.b);
    return p.length/3-1;
  }
  for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++){
    vertex(i/2,j/2);
    mode.push(onPath(i/2,j/2)?0:1);
  }
  function cut(a,b){
    const key=Math.min(a,b)*mode.length+Math.max(a,b);
    if(cuts.has(key))return cuts.get(key);
    let x=p[3*a],z=p[3*a+2],u=p[3*b],v=p[3*b+2];
    for(let i=0;i<6;i++){
      const mx=(x+u)/2,mz=(z+v)/2;
      if(onPath(mx,mz)===(mode[a]===0)){x=mx;z=mz;}
      else{u=mx;v=mz;}
    }
    const id=vertex((x+u)/2,(z+v)/2);
    cuts.set(key,id);
    return id;
  }
  function triangle(a,b,c){
    if(mode[a]===mode[b]&&mode[b]===mode[c]){
      indices[mode[a]].push(a,b,c);return;
    }
    if(mode[a]===mode[b])[a,b,c]=[c,a,b];
    else if(mode[a]===mode[c])[a,b,c]=[b,c,a];
    const u=cut(a,b),v=cut(a,c);
    indices[mode[a]].push(a,u,v);
    indices[mode[b]].push(u,b,c,u,c,v);
  }
  for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
    const a=i*(nz+1)+j,b=a+nz+1;
    triangle(a,a+1,b);triangle(a+1,b+1,b);
  }
  floorMesh(scene,'林径与石铺庭院',p,uv,colors,indices,[surface('pavers',3.5),surface('grass',3)],false);
}

// Triangulate the actual footprints and the three stair voids together.
// Subdivide long edges for ambient shading, reusing the same midpoint from
// both sides. The soffit faces down and is kept separate from the top.
function gallery(scene,m){
  const p=[],uv=[],colors=[],indices=[[],[]],light=floorLight(UPPER);
  const lower=UPPER-.24,carvings=new Model(),tint=new T.Color();
  function vertex(x,y,z,u,v,color){
    p.push(x,y,z);uv.push(u,v);colors.push(color.r,color.g,color.b);
    return p.length/3-1;
  }
  function deck(outline,holes,stone){
    const vectors=poly=>poly.map(([x,z])=>new T.Vector2(x,z));
    const triangles=T.ShapeUtils.triangulateShape(vectors(outline),holes.map(vectors));
    const tops=[],bottoms=[],midpoints=new Map(),faces=indices[stone?1:0];
    function point(x,z){
      tops.push(vertex(x,UPPER,z,x,z,light(x,z,!stone)));
      bottoms.push(vertex(x,lower,z,x,z,tint.setHex(stone?0xb5a17e:0xa48a6b)));
      return tops.length-1;
    }
    for(const [x,z] of [outline,...holes].flat())point(x,z);
    function length2(a,b){
      const i=3*tops[a],j=3*tops[b];
      return (p[i]-p[j])**2+(p[i+2]-p[j+2])**2;
    }
    function triangle(a,b,c){
      const ab=length2(a,b),bc=length2(b,c),ca=length2(c,a);
      if(Math.max(ab,bc,ca)<=4){
        faces.push(tops[a],tops[c],tops[b],bottoms[a],bottoms[b],bottoms[c]);
        return;
      }
      if(bc>ab&&bc>=ca)[a,b,c]=[b,c,a];
      else if(ca>ab&&ca>bc)[a,b,c]=[c,a,b];
      const key=Math.min(a,b)*65536+Math.max(a,b);
      if(!midpoints.has(key)){
        const i=3*tops[a],j=3*tops[b];
        midpoints.set(key,point((p[i]+p[j])/2,(p[i+2]+p[j+2])/2));
      }
      const mid=midpoints.get(key);
      triangle(a,mid,c);triangle(mid,b,c);
    }
    for(const tri of triangles)triangle(...tri);
  }

  // Continuous mouldings project from mitred corners along the underside.
  // The balcony has a carved limestone cornice, the hall a gilded oak lip.
  function edge(poly,hole,stone){
    const pts=poly.slice(),n=pts.length;
    if(T.ShapeUtils.isClockWise(pts.map(([x,z])=>new T.Vector2(x,z)))!==hole)pts.reverse();
    const sides=pts.map(([x,z],i)=>{
      const [u,v]=pts[(i+1)%n],len=Math.hypot(u-x,v-z);
      return {x,z,nx:(v-z)/len,nz:(x-u)/len,len};
    });
    for(const [i,s] of sides.entries()){
      const prev=sides[(i+n-1)%n];
      const k=1+s.nx*prev.nx+s.nz*prev.nz;
      s.dx=(s.nx+prev.nx)/k;s.dz=(s.nz+prev.nz)/k;
    }
    const profile=stone?
      [[0,0],[.045,.055],[.085,.055],[.105,.01],[.178,.01],[.195,.06],[.221,.06],[.24,0]]:
      [[0,0],[.042,.028],[.067,.028],[.083,0],[.194,0],[.211,.027],[.24,0]];
    const palette=stone?[0xeedbb4,0xc5ac87,0xaa9272,0x9f8560,0xe6d2ae,0xcdb891,0x8b7054]:
      [0x9a6744,0xffcf77,0x674128,0x955734,0xd8a856,0x674128];
    for(const [i,s] of sides.entries()){
      const next=sides[(i+1)%n];
      // Leave the balcony flush where it joins the wall of the gallery.
      if(stone&&s.x===BALCONY[0][0]&&next.x===BALCONY[0][0])continue;
      function corner(a,j,u){
        const [depth,offset]=profile[j];
        return vertex(a.x+offset*a.dx,UPPER-depth,a.z+offset*a.dz,u,depth,tint);
      }
      for(let j=0;j<profile.length-1;j++){
        tint.setHex(palette[j]);
        const a=corner(s,j,0),b=corner(next,j,s.len),c=corner(s,j+1,0),d=corner(next,j+1,s.len);
        indices[stone?1:0].push(a,b,c,b,d,c);
      }
      if(stone){
        const count=Math.ceil(s.len/.24);
        for(let j=0;j<count;j++){
          const t=(j+.5)/count,x=s.x+(next.x-s.x)*t,z=s.z+(next.z-s.z)*t;
          carvings.box(0xe2cda2,x+s.nx*.042,UPPER-.141,z+s.nz*.042,.104,.078,.072,0,Math.atan2(s.nx,s.nz));
        }
      }
    }
  }
  deck(OUTLINE,CUTOUTS,false);
  deck(BALCONY,[],true);
  edge(OUTLINE,false,false);
  for(const poly of CUTOUTS)edge(poly,true,false);
  edge(BALCONY,false,true);
  floorMesh(scene,'挑空回廊与花园阳台',p,uv,colors,indices,[m.wood,m.stone],true);
  const trim=new T.Mesh(carvings.geometry(),m.trim);
  trim.name='阳台 · 石雕齿饰';trim.castShadow=trim.receiveShadow=true;
  scene.add(trim);
}

function pollen(scene){
  const g=new T.BufferGeometry(),p=[];
  for(let i=1;i<=380;i++)p.push(1+44*((i*.618034)%1),.25+((i*17.871)%7),60*((i*.4117657)%1));
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  const particles=new T.Points(g,new T.PointsMaterial({size:.027,color:0xffe2a2,transparent:true,opacity:.48,
    depthWrite:false,blending:T.AdditiveBlending}));
  particles.layers.set(1);scene.add(particles);
  return (time,visible)=>{
    particles.visible=visible;
    if(visible)particles.position.set(.45*Math.sin(time*.54),.2*Math.cos(time*.81),Math.sin(time*.41));
  };
}

export function buildCastle(scene,renderer){
  scene.fog=new T.FogExp2(0xc1c8b4,.0128);
  const dome=sky(scene);
  const m={
    stone:surface('stone',4),wood:surface('wood',2),
    trim:new T.MeshStandardMaterial({vertexColors:true,roughness:.77}),
    metal:new T.MeshStandardMaterial({vertexColors:true,roughness:.47,metalness:.46}),
    lit:new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}),
  };
  const sun=new T.DirectionalLight(0xffdeb0,3.32);
  sun.target.position.set(48,3,30);
  sun.position.copy(sunVector).multiplyScalar(92).add(sun.target.position);
  Object.assign(sun.shadow.camera,{left:-55,right:55,top:49,bottom:-49,near:1,far:186});
  sun.shadow.normalBias=.056;sun.shadow.bias=-.000095;sun.shadow.autoUpdate=false;
  scene.add(sun,sun.target,new T.HemisphereLight(0xe2ecfa,0xbb9265,1.19));
  ground(scene);
  gallery(scene,m);
  buildFacade(scene,m);
  buildInterior(scene,m,sunVector);
  const garden=buildGarden(scene,m),dust=pollen(scene);
  const fixtures=siteFixtures(scene,[]);
  let reflection,shadowSize=-1;
  function rebind(next){
    renderer=next;
    reflection?.dispose();
    reflection=worldLight(renderer,scene);scene.environmentIntensity=.37;
    sun.shadow.map?.dispose();sun.shadow.map=null;shadowSize=-1;
  }
  rebind(renderer);
  return {
    rebind,
    update(game,camera,profile,time,reduced){
      const size=profile.shadows?profile.shadowSize:0;
      if(size!==shadowSize){
        shadowSize=size;
        sun.shadow.map?.dispose();sun.shadow.map=null;
        sun.castShadow=size>0;sun.intensity=size?3.32:1.35;
        if(size)sun.shadow.mapSize.set(size,size);
        sun.shadow.needsUpdate=size>0;
      }
      renderer.shadowMap.enabled=profile.shadows;
      if(sun.shadow.needsUpdate)renderer.shadowMap.needsUpdate=true;
      dome.position.copy(camera.position);
      fixtures(game);
      garden(time,profile,reduced);
      dust(time,profile.dust&&!reduced&&camera.position.x<50);
    },
  };
}
