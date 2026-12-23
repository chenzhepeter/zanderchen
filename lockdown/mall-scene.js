// Meridian Galleria. The slab cut-outs, walkable escalators, furniture and
// door headers all come from the same plan used for shots and navigation.
import { Model } from './model.js';
import { finish } from './finishes.js';

const T=globalThis.THREE;
const pi=Math.PI, gold=0xc89749,lightGold=0xefd396,bronze=0x775534;
const ivory=0xeedfc7,stone=0xcebaa0,walnut=0x79442c,ink=0x282329;
const pine=0x194a40,wine=0x852536,lamp=0xffedc8;
const shopColors=[0x213957,0x682b4b,0x413840,0x965348,0x216054,0x7f502d];
const leafColors=[0x1a5531,0x59843d,0x3a6a31,0x236139,0x789649];
const toCSS=n=>'#'+n.toString(16).padStart(6,'0');

// One atlas holds the bilingual fasciae, shelf stock, lightboxes and film
// posters. Reusing the tiles keeps hundreds of product labels in one draw.
function signage(scene,random){
  const canvas=document.createElement('canvas'),size=2048;
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d'),tiles=new Map();
  const positions=[],uv=[],indices=[];
  let slots=0;
  function tile(key,rows,paint){
    if(tiles.has(key))return tiles.get(key);
    // Column-major allocation permits both square posters and long shop signs.
    if(slots%16+rows>16)slots+=16-slots%16;
    const x=Math.floor(slots/16)*512,y=slots%16*128,w=512,h=rows*128;
    slots+=rows;
    ctx.save();ctx.translate(x,y);ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();
    paint(w,h);
    ctx.restore();
    tiles.set(key,{x,y,w,h});return tiles.get(key);
  }
  function face(t,x,y,z,w,h,yaw=0){
    const c=Math.cos(yaw),s=Math.sin(yaw),base=positions.length/3;
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
      positions.push(x+(u-.5)*w*c,y+(v-.5)*h,z-(u-.5)*w*s);
      uv.push((t.x+4+u*(t.w-8))/size,1-(t.y+4+(1-v)*(t.h-8))/size);
    }
    indices.push(base,base+1,base+2,base,base+2,base+3);
  }
  function sign(text,color,...args){
    const t=tile(text+color,1,(w,h)=>{
      const grad=ctx.createLinearGradient(0,0,0,h);
      grad.addColorStop(0,toCSS(color));grad.addColorStop(1,'#151316');
      ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
      ctx.fillStyle='#d7ae66';
      for(const y of [11,h-14])ctx.fillRect(13,y,w-26,3);
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='600 62px "PingFang SC",system-ui,sans-serif';
      ctx.shadowColor='#ff9d46';ctx.shadowBlur=6;
      ctx.fillStyle='#fff5d7';ctx.fillText(text,w/2,h*.52,w-55);
    });
    face(t,...args);
  }
  function stock(...args){
    const t=tile('stock',2,(w,h)=>{
      ctx.fillStyle='#302118';ctx.fillRect(0,0,w,h);
      const colors=['#ad4734','#d1aa4e','#5e9671','#e4cf9d','#4090a6'];
      for(let j=1;j<=4;j++){
        const y=h*j/4-4;
        for(let i=0;i<23;i++){
          const x=i*22+6,hh=30+random()*19;
          ctx.fillStyle=colors[(j+Math.floor(i/3))%5];
          ctx.fillRect(x,y-hh,19,hh);
          ctx.fillStyle='#fff1bf';ctx.fillRect(x+1,y-hh+5,17,8);
          ctx.fillStyle='#40291e';ctx.fillRect(x+4,y-hh+8,10,2);
          ctx.fillRect(x,y-5,19,5);
        }
        ctx.fillStyle='#ffc973';ctx.fillRect(0,y,w,3);
      }
    });
    face(t,...args);
  }
  function poster(i,...args){
    const t=tile('poster'+i,4,(w,h)=>{
      const hue=['#bb392e','#2e6d93','#04897d'][i];
      const grad=ctx.createLinearGradient(0,0,0,h);
      grad.addColorStop(0,'#101022');grad.addColorStop(.55,hue);grad.addColorStop(1,'#090c18');
      ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
      ctx.fillStyle='#ffeda8';
      for(let j=0;j<120;j++)ctx.fillRect(random()*w,random()*260,1+random()*2,1.8);
      ctx.shadowColor='#ffcc76';ctx.shadowBlur=36;
      ctx.beginPath();ctx.arc(255,203,88,0,pi*2);ctx.fill();ctx.shadowBlur=0;
      for(let k=0;k<3;k++){
        ctx.fillStyle=['#432c41','#29233a','#100f20'][k];
        ctx.beginPath();ctx.moveTo(0,h);
        for(let j=0;j<=22;j++)ctx.lineTo(j*24,225+k*68+Math.sin(j*.42+k*3)*46+random()*63);
        ctx.lineTo(w,h);ctx.fill();
      }
      ctx.textAlign='center';ctx.fillStyle='#ffe9bb';ctx.font='italic bold 47px serif';
      ctx.fillText(['L U M E N','S O L S T I C E','N O C T U R N E'][i],256,424,456);
      ctx.font='bold 24px sans-serif';ctx.fillText('C I N E M A    /    0'+(i+1),256,470);
    });
    face(t,...args);
  }
  function finishAtlas(){
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);
    scene.add(new T.Mesh(g,new T.MeshBasicMaterial({map,toneMapped:false})));
  }
  return {sign,stock,poster,finishAtlas};
}

// Soft contact shading stays under the furniture even without live shadows.
// Both levels share one texture, with separate UVs from the repeating stone.
function surfaces({scene,map,metal,body,glow}){
  const {UPPER:H,BOUNDS:{x2:w,z2:d}}=map;
  const canvas=document.createElement('canvas');
  canvas.width=w*10;canvas.height=d*20;
  const ctx=canvas.getContext('2d');
  ctx.scale(10,10);
  for(const y of [0,H]){
    ctx.save();if(y)ctx.translate(0,d);
    ctx.beginPath();ctx.rect(0,0,w,d);ctx.clip();
    ctx.fillStyle='#e2e2e2';ctx.fillRect(0,0,w,d);
    if(!y){
      ctx.fillStyle='#a8a8a8';
      for(const r of map.SLABS)ctx.fillRect(r.x1,r.z1,r.x2-r.x1,r.z2-r.z1);
    }
    const shade=(x,z,width,depth,yaw=0,round=false)=>{
      ctx.save();ctx.translate(x,z);ctx.rotate(-yaw);
      for(const [r,a] of [[1,.08],[.63,.12],[.36,.21],[.18,.32],[.07,.48]]){
        ctx.fillStyle='rgba(0,0,0,'+a+')';
        if(round){ctx.beginPath();ctx.arc(0,0,width/2+r,0,pi*2);ctx.fill();}
        else ctx.fillRect(-width/2-r,-depth/2-r,width+2*r,depth+2*r);
      }
      ctx.restore();
    };
    for(const b of map.blocks){
      if(b.y>y+.1||b.y+b.h<y+.1||b.kind==='coffee'||b.kind==='fountain')continue;
      shade(b.x,b.z,b.w,b.d,b.yaw,b.kind==='tree'||b.kind==='pillar');
    }
    if(!y){
      shade(66,42,10.8,10.8,0,true);shade(52.5,38,7,7,0,true);
      for(const r of map.ROUTES)shade(r.x,r.z,r.width,r.length);
    }
    ctx.restore();
  }
  const ao=new T.CanvasTexture(canvas);ao.channel=1;
  function mesh(rectangles,material,y=0){
    const points=[],uv=[],uv1=[],faces=[];
    for(const [x1,z1,x2,z2,h] of rectangles){
      const n=points.length/3;
      for(const [x,z] of [[x1,z1],[x1,z2],[x2,z2],[x2,z1]]){
        points.push(x,h+y,z);
        uv.push(x/material.userData.meters,z/material.userData.meters);
        uv1.push(x/w,1-((h?d:0)+z)/(2*d));
      }
      faces.push(n,n+1,n+2,n,n+2,n+3);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(points,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setAttribute('uv1',new T.Float32BufferAttribute(uv1,2));
    g.setIndex(faces);g.computeVertexNormals();
    material.aoMap=ao;
    const m=new T.Mesh(g,material);m.receiveShadow=true;scene.add(m);
  }
  const limestone=finish('limestone',0xf5dfce,.4,4.3);
  mesh([[0,0,w,d,0],...map.SLABS.map(r=>[r.x1,r.z1,r.x2,r.z2,H])],limestone);
  mesh([[43,63,89,81,H],[36,29,41,57,H],[91,29,96,57,H]],finish('carpet',0xea4052,.98,3.6),.012);
  for(const x of [36.18,40.82,91.18,95.82,43.3,88.7]){
    const hall=x===43.3||x===88.7;
    metal.box(gold,x,H+.019,hall?72:43,.072,.01,hall?17.8:27.8);
  }
  const spot=new T.CircleGeometry(1,8);
  for(const b of map.SLAB_SOLIDS){
    body.box(0xcdbeab,b.x,H-.126,b.z,b.w,.228,b.d);
    // Recessed pin spots on the underside of the upper concourse.
    if(b.w<2)continue;
    for(let x=b.x-b.w/2+1.5;x<b.x+b.w/2-.5;x+=4.5)
      for(let z=b.z-b.d/2+1;z<b.z+b.d/2-.5;z+=4.5)
        glow.add(spot,lamp,x,H-.252,z,.123,.123,1,pi/2);
  }
  const shape=new T.Shape([new T.Vector2(0,0),new T.Vector2(w,0),new T.Vector2(w,d),new T.Vector2(0,d)]);
  const opening=new T.Path();opening.absarc(66,42,18,0,pi*2,true);shape.holes.push(opening);
  const roof=new T.ShapeGeometry(shape,64);
  const uv=roof.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/7,uv.getY(i)/7);
  const ceiling=new T.Mesh(roof,new T.MeshStandardMaterial({map:limestone.map,color:0xfff0da}));
  ceiling.rotation.x=pi/2;ceiling.position.y=11;
  scene.add(ceiling);
  const rim=new T.RingGeometry(18.28,19.76,96);
  body.add(rim,ivory,66,10.92,42,1,1,1,pi/2);
  for(const [r,t] of [[18.34,.063],[19.72,.089]]){
    metal.add(new T.TorusGeometry(r,t,6,96),gold,66,10.9,42,1,1,1,pi/2);
  }
  for(let i=0;i<48;i++){
    const a=2*pi*i/48;
    glow.add(spot,lamp,66+19*Math.cos(a),10.89,42+19*Math.sin(a),.123,.123,1,pi/2);
  }
  // The roof never casts into the projected light of the glass rotunda.
  for(const x of [8,25,39,93,107,124]){
    metal.box(bronze,x,10.91,41,.52,.16,76);
    glow.box(0xffe1a5,x,10.813,41,.26,.032,75.95);
  }
  for(const z of [9,73]){
    metal.box(bronze,66,10.91,z,45,.16,.52);
    glow.box(0xffe1a5,66,10.813,z,44.95,.032,.26);
  }
  return limestone;
}

function stairs({map,metal,body,glass,glow,sign}){
  const H=map.UPPER;
  for(const r of map.RAILS){
    const vertical=r.d>r.w,yaw=vertical?pi/2:0,l=Math.max(r.w,r.d);
    const n=Math.ceil(l/2.4),dy=vertical?.008:0;
    body.box(ivory,r.x,H-.15+dy,r.z,l,.39,.2,0,yaw);
    metal.box(gold,r.x,H-.318+dy,r.z,l,.064,.225,0,yaw);
    glow.box(0xffdb8e,r.x,H-.362+dy,r.z,l,.022,.185,0,yaw);
    metal.box(bronze,r.x,H+.093+dy,r.z,l,.107,.13,0,yaw);
    metal.box(gold,r.x,H+1.03+dy,r.z,l,.08,.132,0,yaw);
    glass.box(0xb4d9de,r.x,H+.568,r.z,l-.04,.84,.026,0,yaw);
    for(let i=0;i<n;i++){
      const p=l*((i+.5)/n-.5);
      metal.box(bronze,r.x+(vertical?0:p),H+.57,r.z+(vertical?p:0),.054,.93,.058);
    }
  }
  for(const [index,r] of map.ROUTES.entries()){
    const escalator=index<2,cinema=index>=6,{width:w,length:l,dz}=r;
    const run=l/r.steps.length,slope=-dz*Math.atan2(H,l),length=Math.hypot(l,H);
    // The approach chevrons match the destination fascia. Keep the paint
    // in the existing static batches and leave the whole flight walkable.
    const tint=cinema?wine:escalator?pine:ink;
    if(escalator||cinema){
      const z=r.at(0)[1]-dz*.92;
      body.box(tint,r.x,.009,z,w-.22,.016,1.62);
      for(const s of [-1,1]){
        metal.box(gold,r.x+s*(w/2-.19),.021,z,.052,.008,1.61);
        for(const d of [-.33,.33])glow.box(lamp,r.x+s*.33,.021,z+d,.74,.008,.115,0,dz*s*.45);
      }
    }
    for(const [i,b] of r.steps.entries()){
      const {x,h,z}=b;
      body.box(escalator?0x303538:cinema?wine:stone,x,(h-.05)/2,z,w,h-.05,run);
      metal.box(escalator?0x555a5d:ivory,x,h-.025,z,w,.05,run);
      metal.box(escalator?gold:bronze,x,h+.006,z-dz*(run/2-.05),w-.062,.011,.056);
      for(const s of [-1,1]){
        if(escalator)metal.box(0xd5ad46,x+s*(w/2-.096),h+.005,z,.058,.009,run-.18);
        else if(i%3===0)glow.box(lamp,x+s*(w/2-.29),h-.11,z-dz*(run/2+.009),.31,.05,.018);
      }
    }
    for(const s of [-1,1]){
      const x=r.x+s*w/2;
      // A transparent balustrade with a separate black moving-belt profile.
      glass.box(0x8ba7ae,x,H/2+.64,r.z,.054,.97,length,slope);
      metal.box(escalator?0xb9b8b0:gold,x,H/2+.185,r.z,.18,.27,length,slope);
      metal.box(escalator?ink:bronze,x,H/2+1.121,r.z,.143,.098,length,slope);
      if(escalator){
        glow.box(0xffebbe,x,H/2+.327,r.z,.138,.027,length,slope);
        for(const end of [0,1]){
          const z=r.at(end)[1];
          metal.box(0x555c61,x,H*end+.38,z,.235,.76,.34);
          metal.add(new T.TorusGeometry(.21,.055,6,16,pi),ink,x,H*end+.932,z,1,1,1,0,pi/2,(end?1:-1)*dz*pi/2);
          glow.box(0x65ffe0,x,H*end+.632,z+(end?dz:-dz)*.181,.126,.063,.024);
        }
      }else for(let i=0;i<=6;i++)
        metal.box(bronze,x,H*i/6+.64,r.at(i/6)[1],.084,1,.084);
    }
    for(const side of [-1,1]){
      const x=r.x+side*(w/2+.028),z=r.at(.768)[1];
      metal.box(gold,x,1.58,z,.055,.874,3.56);
      sign(r.tag+'   '+r.name,tint,x+side*.048,1.58,z,3.45,.79,side*pi/2);
    }
  }
}

// Leaves are tapered pairs of folded triangles. Their undersides share
// the same draw; no alpha-sorted billboard layers obscure stair sightlines.
function foliage({leaf,random,body,metal,map}){
  const blade=new T.BufferGeometry();
  blade.setAttribute('position',new T.Float32BufferAttribute([
    0,0,0,-.45,.12,.48,0,.25,.53,.45,.12,.48,0,0,1,
  ],3));
  blade.setIndex([0,1,2,0,2,3,1,4,2,2,4,3]);blade.computeVertexNormals();
  function spray(x,y,z,scale,count,trail=false){
    for(let i=0;i<count;i++){
      const a=i*2.4+random()*.65,r=scale*(.52+random()*.61);
      const pitch=trail?.2+random():-.92+random()*1.34;
      const tint=leafColors[Math.floor(random()*leafColors.length)];
      leaf.add(blade,tint,x,y,z,r*.41,r*.83,r,pitch,a,random()-.5);
    }
  }
  function planter({x,y,z,w,d,h,yaw,kind}){
    if(kind==='tree'){
      const r=w*.49;
      body.tube(walnut,x,y+h*.5,z,r,h,r);
      for(const j of [.12,.93])metal.tube(gold,x,y+h*j,z,r*(1.03-j*.07),.064,r*(1.03-j*.07));
      body.tube(0x392b22,x,y+h+.014,z,r*.85,.025,r*.85);
      body.tube(0x4b2c1d,x,y+h+.71,z,.105,1.45,.105);
      spray(x,y+h+.02,z,r*.82,22);
      for(let i=0;i<7;i++){
        const a=i*2.4,r=i*.094,j=2.99-i*.127;
        const u=x+Math.sin(a)*r,v=z+Math.cos(a)*r;
        leaf.tube(0x573621,(x+u)/2,y+(j+1.87)/2,(z+v)/2,.052,Math.hypot(j-1.87,r),.052,0,a-pi/2,-Math.atan2(r,j-1.87));
        // Solid inner tufts lend shade to the sparser outer silhouette.
        leaf.add(crown,0x2d602e,u,y+j,v,.65,.51,.67,a,a,0);
        spray(u,y+j,v,.9,16);
      }
      return;
    }
    body.box(stone,x,y+(h-.126)/2,z,w,h-.126,d,0,yaw);
    metal.box(gold,x,y+h-.102,z,w+.04,.051,d+.04,0,yaw);
    body.box(ivory,x,y+h-.038,z,w+.055,.076,d+.055,0,yaw);
    body.box(0x332719,x,y+h+.01,z,w-.2,.02,d-.2,0,yaw);
    for(let i=.4;i<w;i+=.58){
      const p=i-w/2,q=(random()-.5)*d*.44;
      spray(x+p*Math.cos(yaw)+q*Math.sin(yaw),y+h,z-p*Math.sin(yaw)+q*Math.cos(yaw),.53+random()*.27,14);
    }
  }
  const crown=new T.IcosahedronGeometry(1);
  for(const b of map.blocks)if(b.kind==='tree'||b.kind==='planter')planter(b);
  const H=map.UPPER;
  for(const side of [-1,1]){
    body.box(walnut,66+side*9,H+.166,28.6,11.9,.29,.32);
    for(let j=3;j<15;j+=.328){
      const x=66+side*j,drop=.32+Math.pow(.5+.5*Math.sin(x*1.39),3)*1.27;
      for(let y=-.31;y<drop;y+=.3)spray(x,H-y,28.77,.49,7,true);
    }
  }
}

// Bake the sconces' soft elliptical falloff into a shared texture. The
// quads follow each wall face, so the spill ends at doors and shop corners.
function wallSpill(scene){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d'),grad=ctx.createRadialGradient(32,32,0,32,32,32);
  grad.addColorStop(0,'#ffcb7b87');grad.addColorStop(.36,'#ffd49d43');grad.addColorStop(1,'#ffb65500');
  ctx.fillStyle=grad;ctx.fillRect(0,0,64,64);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  const p=[],uv=[],faces=[];
  function add(x,y,z,c,s,w,h,d){
    for(const side of [-1,1]){
      const n=p.length/3;
      for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
        p.push(x+side*(c*w*(u-.5)+s*d),y+h*(v-.5),z+side*(c*d-s*w*(u-.5)));
        uv.push(u,v);
      }
      faces.push(n,n+1,n+2,n,n+2,n+3);
    }
  }
  function bake(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(faces);
    const mat=new T.MeshBasicMaterial({map,blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false});
    scene.add(new T.Mesh(g,mat));
  }
  return {add,bake};
}

function shops({scene,map,body,oak,metal,glow,sign,poster}){
  const H=map.UPPER;
  const spill=wallSpill(scene);
  for(const b of map.shell){
    if(!['wall','shell','lintel'].includes(b.kind))continue;
    const {x,y,z,h}=b;
    const yaw=b.yaw??(b.d>b.w?pi/2:0),w=Math.max(b.w,b.d),d=Math.min(b.w,b.d);
    const c=Math.cos(yaw),s=Math.sin(yaw),lobby=y===H&&z>=62&&x>=41&&x<=91;
    const finish=lobby?oak:body;
    finish.box(lobby?walnut:ivory,x,y+h/2,z,w,h,d,0,yaw);
    if(b.kind==='lintel'){
      metal.box(gold,x,y+.09,z,w-.04,.18,d+.071,0,yaw);
      glow.box(lamp,x,y-.018,z,w-.46,.034,.055,0,yaw);
      continue;
    }
    // Recess the ends to avoid duplicate coplanar caps at wall joints.
    metal.box(bronze,x,y+.102,z,w-.04,.2,d+.05,0,yaw);
    metal.box(gold,x,y+h-.21,z,w-.05,.1,d+.052,0,yaw);
    const n=Math.ceil(w/6.4);
    for(let i=0;i<n;i++){
      const offset=w*((i+.5)/n-.5);
      const a=x+offset*c,v=z-offset*s;
      if(w<2.8||h>7&&Math.abs(a-66)<9&&v<1)continue;
      const trim=h>7?.55:.15;
      body.box(stone,a,y+h/2,v,trim,h-.17,d+.085,0,yaw);
      if(w<4)continue;
      metal.box(bronze,a,y+2.69,v,.205,1.29,d+.124,0,yaw);
      glow.box(lamp,a,y+2.69,v,.114,.973,d+.165,0,yaw);
      spill.add(a,y+2.54,v,c,s,Math.min(w/n,2.94),2.81,d/2+.056);
      if(h>7){
        metal.box(gold,a,7.5,v,.395,4.94,d+.096,0,yaw);
        glow.box(0xffdfab,a,7.55,v,.123,3.9,d+.145,0,yaw);
        spill.add(a,7.5,v,c,s,Math.min(w/n,3.7),6.6,d/2+.056);
      }
    }
  }
  spill.bake();
  for(const [i,{x,y,z,w,yaw,name}] of map.shops.entries()){
    const side=Math.cos(yaw),color=shopColors[i%shopColors.length];
    const h=y?11-H:3.96;
    body.box(color,x,y+(h+2.91)/2,z,4.3,h-2.91,.34);
    metal.box(gold,x,y+3.31,z+side*.198,w-.21,.99,.12);
    sign(name,color,x,y+3.31,z+side*.269,w-.26,.898,yaw);
    for(const s of [-1,1]){
      const u=x+s*3.32;
      body.box(color,u,y+1.51,z+side*.223,2.08,2.6,.07);
      poster(i%3,u,y+1.51,z+side*.274,1.71,2.25,yaw);
      metal.box(gold,x+s*2.202,y+1.43,z,.104,2.86,.48);
    }
    if(y){
      for(let j=-4;j<=4;j++)oak.box(walnut,x+j*.66,y+5.18,z+side*.232,.21,2.53,.142);
      metal.box(gold,x,y+4,z+side*.252,w-.1,.076,.177);
    }
  }
  // Match the number on the map, the entrance awning and the inside of
  // each blast screen so a player facing the concourse can read it too.
  for(const side of [-1,1]){
    const x=66+side*65.69,yaw=-side*pi/2,tint=side<0?0x235c91:0xd36823;
    const gates=side<0?map.ATTACK_SPAWNS:map.GUARD_SPAWNS;
    for(const [index,gate] of gates.entries()){
      const label=gate.name+'   '+(side<0?'W':'E')+(index+1);
      for(let i=-2;i<=2;i++){
        const z=gate.z+i*2.3;
        body.box(0x344854,x,2,z,.105,3.91,2.23);
        metal.box(gold,x-side*.09,2,z+1.13,.115,4,.056);
        metal.box(bronze,x-side*.116,2.53,z,.09,.09,2.21);
        body.box(tint,x-side*1.11,4.53,z,2.58,.136,2.28,0,0,side*.31);
      }
      sign(label,tint,x-side*.23,3.29,gate.z,8.42,1.13,yaw);
      const sx=66+side*52,sz=gate.z+(index?-.55:.55);
      metal.box(gold,sx+side*.264,1.43,sz,.094,1.03,4.46);
      sign(label,tint,sx+side*.33,1.43,sz,4.33,.93,-yaw);
    }
    const wallX=66+side*51.8;
    for(const face of [-1,1]){
      const dir=face*side;
      metal.box(bronze,wallX+dir*.29,1.99,41,.117,2.83,4.53);
      const ux=wallX+dir*.377,angle=dir*pi/2;
      sign(side<0?'西翼   WEST':'东翼   EAST',tint,ux,2.88,41,4.4,.87,angle);
      sign(dir<0?'← B 超市   C 花桥':'B 超市   C 花桥 →',pine,ux,1.99,41,4.4,.87,angle);
      sign(dir<0?'A 喷泉   D 影院 →':'← A 喷泉   D 影院',wine,ux,1.1,41,4.4,.87,angle);
    }
  }
  // The northern clerestory is visible across both the bridge and atrium.
  body.box(pine,66,3.46,20,10,1,.36);
  sign('B   M A R K E T',pine,66,3.46,20.21,9.88,.91);
  sign('北翼超市   /   B',pine,66,3.46,19.79,9.88,.91,pi);
  for(const x of [54,78]){
    for(let j=-3;j<=3;j++)metal.box(gold,x+j*.54,7.59,.4,.26,6.65,.23);
    sign(x<66?'01   /   西扶梯':'02   /   东扶梯',pine,x,7.3,.54,6.32,1.42);
  }
  metal.box(gold,66,8.15,.293,16.15,2.96,.153);
  metal.box(gold,66,5.97,.293,12.15,1.52,.153);
  sign('M E R I D I A N',bronze,66,8.15,.405,16,2.83);
  sign('G A L L E R I A',bronze,66,5.97,.405,12,1.41);
  metal.box(gold,66,H+.026,28.643,5.65,.879,.13);
  sign('C    花园连桥',pine,66,H+.026,28.742,5.52,.776);
  body.box(wine,66,H+4.92,63,8,3.76,.36);
  for(const side of [-1,1]){
    sign('D    光影影院',wine,66,H+3.93,63+side*.23,7.93,1.59,side===1?0:pi);
    // Marquee lightboxes face the bridge, clear of the doorway.
    for(const dx of [6.2,10.65]){
      metal.box(gold,66+side*dx,H+3.41,62.682,3.39,4.94,.204);
      poster(dx===6.2?0:side===1?1:2,66+side*dx,H+3.41,62.54,3.21,4.73,pi);
    }
    for(let i=0;i<3;i++){
      const x=66+side*(5.8+i*5.88);
      metal.box(gold,x,H+3.31,81.611,4.41,5.36,.179);
      poster(i,x,H+3.31,81.503,4.16,5.15,pi);
    }
    for(let i=0;i<=10;i++){
      glow.tube(lamp,62.26+i*.75,H+3.055,63+side*.273,.076,.14,.076);
    }
  }
  body.box(ink,66,H+1.6,81.66,6.24,3.2,.22);
  for(const x of [65.91,66.09])metal.box(gold,x,H+1.45,81.51,.057,1.2,.084);
  sign('S C R E E N    0 1',wine,66,H+3.79,81.535,6.27,1.13,pi);
}

function furniture({body,oak,metal,glow,stock,sign,map,random}){
  const itemColors=[0xcc5445,0xd6a54d,0x2f736c,0xd4bd88,0x51373f];
  const fruitColors=[0xdf3d24,0xff9836,0xe3cd57,0x79a42c];
  const round=new T.CylinderGeometry(1,1,1,18),fruit=new T.IcosahedronGeometry(1);
  for(const b of map.blocks){
    const {x,y,z,h,w,d,yaw=0,kind}=b,c=Math.cos(yaw),s=Math.sin(yaw);
    const at=(u,v)=>[x+u*c+v*s,z-u*s+v*c];
    const piece=(batch,tint,u,k,v,width,height,depth)=>{
      const [a,r]=at(u,v);
      batch.box(tint,a,y+k,r,width,height,depth,0,yaw);
    };
    if(kind==='pillar'){
      body.add(round,ivory,x,y+h/2,z,w/2,h,w/2);
      for(const at of [.2,h-.21])metal.add(round,gold,x,y+at,z,w*.55,.24,w*.55);
    }else if(kind==='kiosk'||kind==='counter'||kind==='produce'){
      const kiosk=kind==='kiosk',produce=kind==='produce',top=kiosk?h-.38:h-.12;
      const color=kiosk?shopColors[Math.floor((x+z)%6)]:walnut;
      piece(metal,bronze,0,.085,0,w-.17,.17,d-.17);
      piece(oak,color,0,(top+.17)/2,0,w-.075,top-.17,d-.075);
      piece(body,ivory,0,top+.06,0,w,.12,d);
      piece(glow,0xffcf84,0,top-.029,0,w-.01,.046,d-.012);
      if(kiosk){
        piece(metal,color,0,h-.13,0,w,.26,d);
        for(const side of [-1,1]){
          const [u,v]=at(0,side*d/2);
          stock(u,y+1.32,v,w-.38,1.61,yaw+(side<0?pi:0));
          for(const k of [.46,1.336,2.148])piece(metal,bronze,0,k,side*(d/2-.027),w-.23,.055,.157);
        }
      }else if(produce){
        for(let i=0;i<6;i++)for(let j=0;j<3;j++){
          const [a,v]=at((i-2.5)*w/6,(j-1)*d/3);
          const tint=fruitColors[(Math.floor(i/2)+Math.floor(z/3)+Math.floor(x))%4];
          piece(body,bronze,(i-2.5)*w/6,h+.052,(j-1)*d/3,w/6-.046,.13,d/3-.04);
          for(let k=-1;k<=1;k+=2)body.add(fruit,tint,a+k*.14,y+h+.126,v,.193,.134,.24);
        }
      }else{
        for(let i=0;i<4;i++){
          const height=.084+random()*.118;
          piece(body,itemColors[Math.floor(random()*5)],(i-1.5)*w*.156,h+height/2,0,w*.138,height,d*.41);
        }
        piece(metal,ink,w*.38,h+.137,0,.285,.271,.142);
        piece(glow,0x9dcccf,w*.38,h+.172,.085,.247,.138,.034);
      }
    }else if(kind==='shelf'){
      piece(body,pine,0,h/2,0,w-.12,h,d);
      for(const side of [-1,1]){
        for(let i=0;i<2;i++)stock(x+side*(w/2-.043),y+1.086,z+(i-.5)*d/2,d/2-.035,1.88,side*pi/2);
        for(let i=0;i<=4;i++)piece(metal,bronze,side*(w/2-.036),.127+i*.475,0,.103,.058,d-.05);
        sign('F R E S H',pine,x,y+1.64,z+side*(d/2+.018),w-.19,.49,side<0?pi:0);
      }
    }else if(kind==='sofa'){
      piece(oak,bronze,0,.22,0,w-.076,.44,d-.076);
      piece(body,wine,0,(h+.4)/2,d*.411,w,h-.4,d*.178);
      const seats=Math.round(w/.9);
      for(let j=0;j<seats;j++){
        const u=w*((j+.5)/seats-.5);
        piece(body,0x9d3442,u,.534,-d*.077,w/seats-.025,.188,d*.845);
      }
      for(const side of [-1,1])piece(body,wine,(w/2-.09)*side,.61,-d*.098,.18,.315,d*.8);
    }else if(kind==='table'){
      metal.tube(bronze,x,y+h/2,z,.13,h,.13);
      metal.add(round,gold,x,y+.044,z,w*.29,.088,w*.29);
      oak.add(round,walnut,x,y+h-.048,z,w*.5,.096,w*.5);
      glow.tube(lamp,x,y+h+.139,z,.1,.282,.1);
    }
  }
}

function cafe({body,oak,metal,glow,stock,sign}){
  const x=52.5,z=38;
  const profile=new T.CylinderGeometry(1,1,1,48);
  function round(batch,tint,y,h,r){batch.add(profile,tint,x,y,z,r,h,r);}
  round(oak,walnut,.57,1.14,3.42);
  round(metal,gold,.079,.141,3.47);
  round(body,ivory,1.2,.12,3.5);
  round(metal,gold,1.117,.059,3.47);
  round(oak,walnut,3.073,.354,3.48);
  round(glow,0xffdc96,2.885,.034,3.37);
  round(metal,gold,3.187,.078,3.5);
  for(let i=0;i<64;i++){
    const a=i*pi/32;
    metal.box(bronze,x+3.415*Math.sin(a),.62,z+3.415*Math.cos(a),.048,.92,.051,0,a);
    if(i%8===0)metal.tube(gold,x+3.18*Math.sin(a),2.084,z+3.18*Math.cos(a),.067,1.66,.067);
  }
  oak.box(walnut,x,2.06,z,4.9,1.61,2.6);
  stock(x,1.981,z+1.32,4.54,1.31);
  stock(x,1.981,z-1.32,4.54,1.31,pi);
  metal.box(bronze,x,2.75,z+3.38,3.32,.65,.12);
  sign('CAFÉ   SOL',walnut,x,2.75,z+3.46,3.22,.59);
  for(const s of [-1,1]){
    metal.tube(gold,x+s*1.32,2.62,z+2.24,.018,.54,.018);
    glow.ball(lamp,x+s*1.32,2.34,z+2.24,.145,.145,.145);
    body.box(ink,x+s*1.66,1.494,z+2.277,.57,.459,.525);
    metal.box(lightGold,x+s*1.66,1.568,z+2.554,.5,.102,.046);
  }
}

export function buildMall(scene,map){
  let seed=1940;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const {sign,poster,stock,finishAtlas}=signage(scene,random);
  const batches={body:new Model(),metal:new Model(),glow:new Model(),oak:new Model(),leaf:new Model(),glass:new Model()};
  const ctx={scene,map,...batches,sign,poster,stock,random};
  const marble=surfaces(ctx);
  stairs(ctx);shops(ctx);furniture(ctx);foliage(ctx);cafe(ctx);finishAtlas();
  const material={
    body:new T.MeshStandardMaterial({map:marble.map,roughness:.68,normalMap:marble.normalMap,normalScale:new T.Vector2(.31,.31)}),
    metal:new T.MeshStandardMaterial({metalness:.58,roughness:.35}),
    glow:new T.MeshBasicMaterial({toneMapped:false}),
    oak:finish('oak',0xffeee3,.61,2.6),
    leaf:new T.MeshStandardMaterial({roughness:.91,side:T.DoubleSide}),
    glass:new T.MeshBasicMaterial({transparent:true,opacity:.24,depthWrite:false}),
  };
  // The store trim is colored timber, already tinted in the vertex buffer.
  material.oak.color.multiplyScalar(2.4);
  for(const [name,batch] of Object.entries(batches)){
    const g=batch.geometry(),mat=material[name];
    mat.vertexColors=true;
    if(name==='body'||name==='oak'){
      const {position,normal,uv}=g.attributes,size=mat.userData.meters??3.8;
      for(let i=0;i<position.count;i++){
        const vertical=Math.abs(normal.getY(i))<.7;
        uv.setXY(i,(vertical&&Math.abs(normal.getX(i))>.7?position.getZ(i):position.getX(i))/size,
          (vertical?position.getY(i):position.getZ(i))/size);
      }
    }
    const mesh=new T.Mesh(g,mat);
    mesh.name='Meridian · '+name;
    mesh.castShadow=mesh.receiveShadow=name!=='glow'&&name!=='glass';
    scene.add(mesh);
  }
}
