// The clipped garden and tall forest use the same cutout atlas. Close trees
// have real trunks and individual boughs. Only the distant ridge uses whole
// silhouettes. All vegetation is built once, including the sun's shadow pass.
import { Model } from './model.js';
import { inKeep, inside } from './castle-shell.js';
import { BALCONY } from './castle-flights.js';
import { TREES, HEDGES, BEDS, ARCHES, CANOPY, FOUNTAINS, PONDS, WATER_INSET, onPath } from './castle-park.js';

const T=globalThis.THREE,pi=Math.PI,tau=pi*2;
const fir=[0,0,1,3],spruce=[1,0,1,3],bough=[2,0,2,2],beech=[4,0,2,2];
const boxwood=[2,2,2,2],rose=[4,2],lavender=[5,2],herb=[4,3],grass=[5,3],litter=[0,3],shoot=[1,3];

function foliageAtlas(random){
  const canvas=document.createElement('canvas');
  canvas.width=1536;canvas.height=1024;
  const c=canvas.getContext('2d');
  // Quantise repeated greens instead of parsing a new CSS colour per needle.
  const greens=(r,b)=>Array.from({length:64},(_,i)=>
    'rgb('+Math.round(4*i*r)+' '+4*i+' '+Math.round(4*i*b)+')');
  const leaves=greens(.86,.53),pine=greens(.68,.67),needles=greens(.61,.65);
  function cell([x,y,w=1,h=1],paint){
    c.save();c.translate(256*x,256*y);
    c.beginPath();c.rect(2,2,256*w-4,256*h-4);c.clip();
    paint();c.restore();
  }
  function twig(x,y,u,v,width,color){
    c.strokeStyle=color;c.lineWidth=width;
    c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
  }
  // Two sides of a leaf catch the light differently along the midrib.
  function leaf(x,y,a,len,w,value){
    c.save();c.translate(x,y);c.rotate(a);
    for(const side of [-1,1]){
      const v=value*(side===1?.79:1);
      c.fillStyle=leaves[v>>2];
      c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(len*.37,w*side,len,0);
      c.closePath();c.fill();
    }
    c.restore();
  }
  for(const [i,tree] of [fir,spruce].entries())cell(tree,()=>{
    c.fillStyle='#514639';c.beginPath();
    c.moveTo(122,766);c.lineTo(127,4);c.lineTo(134,766);c.fill();
    for(let k=0;k<220;k++){
      const t=random(),y=12+t*(i?515:625),s=random()<.5?1:-1;
      const r=(12+110*t**.81)*(.3+random()*.7),rise=-15+random()*17+t*33;
      twig(128,y,128+s*r,y+rise,1.7,'#33392a');
      for(let j=0;j<36;j++){
        const u=j/36,x=128+s*r*u,v=y+rise*u-6*Math.sin(u*pi);
        const length=(.1+random())*(1-u*.65)*(9+t*27);
        const l=42+random()*44+(1-t)*43+u*37;
        twig(x,v,x+s*(5+length*.27),v+length*(random()>.24?1:-1),
          1+random()*5,pine[l>>2]);
      }
    }
  });
  cell(bough,()=>{
    twig(256,510,251,30,8,'#533f27');
    for(let j=0;j<61;j++){
      const t=j/61,s=j%2?1:-1;
      const w=(190-143*t)*(.5+.64*random()),y=458-402*t;
      const dx=s*w,dy=-w*(.33+.36*random());
      twig(256,y,256+dx,y+dy,3.5,'#453925');
      for(let k=0;k<68;k++){
        const f=random(),x=256+dx*f,v=y+dy*f;
        const d=(14+random()*48)*(1-.42*f),a=(random()-.35)*2.4;
        const light=61+f*35+t*56+55*random();
        twig(x,v,x+s*Math.sin(a)*d,v-Math.cos(a)*d,2+random()*7,
          needles[light>>2]);
      }
    }
  });
  function spray(x,y,a,len,n,size,lum){
    const dx=Math.cos(a)*len,dy=Math.sin(a)*len;
    twig(x,y,x+dx,y+dy,Math.max(1,size*.055),'#524928');
    for(let i=0;i<n;i++){
      const t=(i+1)/n;
      leaf(x+t*dx,y+t*dy,a+(i%2?-1:1)*(.25+random()),size*(.58+random()*.5),
        size*(.23+random()*.44),lum+random()*63+t*34);
    }
  }
  cell(beech,()=>{
    for(let i=0;i<17;i++){
      const a=i/16*2-1-pi/2,len=(230+random()*155)*(1-.29*Math.abs(Math.cos(a)));
      const dx=Math.cos(a)*len,dy=Math.sin(a)*len;
      twig(256,507,256+dx,507+dy,3.8,'#55452c');
      for(let j=0;j<17;j++){
        const u=.18+j*.048;
        spray(256+dx*u,507+dy*u,a+(random()-.5)*2,25+53*random(),10,30,35+u*90);
      }
    }
  });
  cell(boxwood,()=>{
    c.fillStyle='#25321d';c.fillRect(0,0,512,512);
    for(let i=0;i<1020;i++){
      const a=-pi/2+(random()-.5)*3;
      spray(random()*544-16,random()*563,a,20+35*random(),8,16+11*random(),30+random()*64);
    }
  });
  cell(shoot,()=>{
    for(let i=0;i<28;i++){
      const a=-pi/2+(random()-.5)*2;
      spray(128+random()*75-37,251,a,65+125*random(),12,24,67+28*random());
    }
  });
  cell(rose,()=>{
    for(let i=0;i<36;i++){
      const k=1-i/39,r=70*k,a=i*2.4,l=194+58*random();
      c.save();c.translate(128+Math.cos(a)*r,128+Math.sin(a)*r);c.rotate(a);
      const g=c.createLinearGradient(-40*k,0,45*k,0);
      g.addColorStop(0,'#433239');g.addColorStop(.86,'rgb('+l+' '+l+' '+l+')');g.addColorStop(1,'#fff5de');
      c.fillStyle=g;c.beginPath();c.ellipse(0,0,44*k,61*k,0,0,tau);c.fill();c.restore();
    }
    c.fillStyle='#ffcf71';c.fillRect(123,124,8,9);
  });
  cell(lavender,()=>{
    for(let i=0;i<21;i++){
      const x=128+94*(random()*2-1),y=18+random()*112;
      twig(128,253,x,y,2.1,'#627e37');
      for(let j=0;j<16;j++){
        const t=j/90;
        c.fillStyle=['#665598','#9686d2','#cbb3ed'][j%3];
        c.beginPath();c.ellipse(x+(128-x)*t+random()*9-4,y+(253-y)*t,3.9,6.5,0,0,tau);c.fill();
      }
    }
  });
  cell(herb,()=>{
    for(let i=0;i<48;i++)spray(128,254,random()*1.94-2.51,45+140*random(),10,38,45+random()*61);
  });
  cell(grass,()=>{
    for(let i=0;i<130;i++){
      const x=39+180*random(),r=random()*2-1,y=44+153*random();
      c.fillStyle=['#6c782d','#b0a658','#737e35','#586332','#c7bf72'][i%5];
      c.beginPath();c.moveTo(x,256);c.quadraticCurveTo(x+r*8,y+36,x+r*42,y);c.lineTo(x+6,256);c.fill();
      if(i%11===0)twig(x+r*42,y,x+r*46,y-23,4,'#d7b878');
    }
  });
  cell(litter,()=>{
    for(let i=0;i<29;i++)leaf(38+176*random(),38+176*random(),tau*random(),13+random()*25,22,147+random()*96);
  });
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=2;
  return tex;
}

// Build branches as strips extending from their base in the local heading.
// Bend the normals upward to light groups of leaves as a volume.
function foliageBatch(){
  const p=[],uv=[],colors=[],normals=[],index=[],tint=new T.Color();
  function card(tile,color,x,y,z,heading,w,h,reach=0,base=.66,points=null){
    const [tx,ty,tw=1,th=1]=tile;
    const c=Math.cos(heading),s=Math.sin(heading),row=p.length/3;
    tint.setHex(color);
    for(let i=0;i<4;i++){
      const u=i%2,v=i>>1,a=(u-.5)*w,k=v?1:base;
      if(points)p.push(points[i][0],y+v*h,points[i][1]);
      else p.push(x+a*c+v*reach*s,y+v*h,z-a*s+v*reach*c);
      uv.push((tx+(.012+.976*u)*tw)/6,1-(ty+(.988-.976*v)*th)/4);
      colors.push(tint.r*k,tint.g*k,tint.b*k);
      normals.push(s*.36,.93,c*.36);
    }
    if(reach>Math.abs(h))index.push(row,row+2,row+1,row+1,row+2,row+3);
    else index.push(row,row+1,row+2,row+1,row+3,row+2);
  }
  function mesh(scene,map,name,shadows){
    const g=new T.BufferGeometry();
    for(const [key,data,size] of [['position',p,3],['normal',normals,3],['color',colors,3],['uv',uv,2]])
      g.setAttribute(key,new T.Float32BufferAttribute(data,size));
    g.setIndex(index);
    const mat=new T.MeshLambertMaterial({vertexColors:true,map,alphaTest:.41,side:T.DoubleSide});
    const mesh=new T.Mesh(g,mat);
    mesh.name=name;mesh.castShadow=shadows;mesh.receiveShadow=shadows;
    // Let opaque walls and roofs reject the forest fragments first.
    mesh.renderOrder=shadows?1:2;
    scene.add(mesh);return mesh;
  }
  return {card,mesh};
}

function ridges(scene,far,near,rnd){
  const p=[],rgb=[],idx=[],tint=new T.Color();
  const altitude=(x,z,r)=>r*.55*(1+.22*Math.sin(x*.43+z*.09)+.35*Math.cos(z*.23)+.15*Math.sin(x*.16-z*.4));
  const banks=[0,3,10,19,36,61];
  const shades=[0x354025,0x40462a,0x39412c,0x354939,0x435346,0x61726e];
  for(let side=0;side<4;side++){
    // The four mitred bank strips share corner heights.
    function at(t,r){
      const x=t*(96+2*r)-r,z=t*(60+2*r)-r;
      if(side===0)return [x,-r];
      if(side===1)return [96+r,z];
      if(side===2)return [96-x,60+r];
      return [-r,60-z];
    }
    const count=side%2?32:48,heading=-side*pi/2;
    for(let i=0;i<banks.length;i++){
      const r=banks[i];
      for(let j=0;j<=count;j++){
        const [x,z]=at(j/count,r),n=p.length/3;
        p.push(x,altitude(x,z,r)-.055,z);
        tint.setHex(shades[i]).multiplyScalar(.7+.42*rnd());rgb.push(tint.r,tint.g,tint.b);
        if(i&&j)idx.push(n-count-2,n-count-1,n-1,n-1,n-count-1,n);
      }
    }
    for(let layer=0;layer<3;layer++){
      const n=Math.floor(count*(layer? .82:.58));
      for(let i=0;i<n;i++){
        const r=[2.4,8,21][layer]+rnd()*[3,7,8][layer];
        const [x,z]=at((i+rnd())/n,r);
        const y=altitude(x,z,r)-2,h=12+rnd()*11+layer*1.7,w=h*(.29+rnd()*.19);
        const tile=rnd()>.6?fir:spruce;
        const color=[0x9db8a4,0xc0c8ae,0x728b80,0xbac9ba][i%4];
        const a=heading+.52*(rnd()-.5);
        far.card(tile,color,x,y,z,a,w,h);
        if(!layer)far.card(tile,color,x,y,z,a+pi*.5,w,h);
      }
    }
    for(let i=0;i<count*2;i++){
      const [x,z]=at((i+rnd())/(count*2),.55+rnd());
      near.card(i%4?herb:grass,0xadc597,x,.025,z,heading,1.5+rnd(),.6+rnd()*1.4);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));g.setIndex(idx);
  const mountain=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true}));
  mountain.name='雾杉堡 · 山脊';scene.add(mountain);
}

function grove(wood,near,detail,rnd){
  const taper=new T.CylinderGeometry(.24,1,1,6,1,true);
  function branch(x,y,z,dx,dy,dz,width,tint){
    wood.add(taper,tint,x+dx/2,y+dy/2,z+dz/2,width,Math.hypot(dx,dy,dz),width,
      Math.atan2(dz,dy),0,-Math.atan2(dx,Math.hypot(dy,dz)));
  }
  for(const [i,tree] of TREES.entries()){
    const {x,z,w,d}=tree;
    // Keep boughs out of the gallery and stairwells. Use narrower evergreens
    // at the wall, with shorter branches on the side facing the stonework.
    const nearBuilding=(u,v)=>inKeep(u,v)||inside(BALCONY,u,v)||(u>34&&u<48&&v>15.8&&v<27.8);
    const clear=Array.from({length:12},(_,j)=>{
      const a=tau*j/12;
      for(let r=.6;r<=6;r+=.4)if(nearBuilding(x+r*Math.sin(a),z+r*Math.cos(a)))return Math.max(.38,r-.65);
      return 7;
    });
    const deciduous=x>16&&i%3!==1&&Math.min(...clear)>5.6;
    const r=Math.min(w,d)*.49,h=(deciduous?8.4:10.3)+rnd()*5.1;
    const bark=deciduous?0x8d8775:0x726252;
    const crown=deciduous?h*.73:h;
    const sections=[[0,1.4],[.46,1.07],[2,.95],[crown*.64,.66],[crown,.12]];
    wood.shell(bark,sections.map(([y,f])=>[y,r*f,r*f,z,x]),10);
    for(let k=0;k<8;k++){
      const a=k*2.4,len=r*(2.1+rnd());
      branch(x,.44,z,Math.sin(a)*len,-.5,Math.cos(a)*len,r*.59,bark);
      detail.card(litter,k%2?0xeeaf6e:0xde8643,x+Math.sin(a)*1.15,.019+rnd()*.012,
        z+Math.cos(a)*1.15,a,1.47,0,1.42,1);
      near.card(k%4===1?herb:grass,0xc2ce9a,x+Math.sin(a)*.51,.01,z+Math.cos(a)*.51,
        a,.83,.22+rnd()*.44,.25);
    }
    if(deciduous){
      const tint=[0xecce75,0xc8cc96,0xffefb4,0xe6e4a5][i%4];
      for(let j=0;j<17;j++){
        const a=j*2.4+rnd()*.32,t=j/17;
        const y=2.65+t*(h*.56-2.65),spread=(2.8+rnd())*(1-t*.64);
        const dx=Math.sin(a)*spread,dz=Math.cos(a)*spread,dy=1.22+t*1.3+rnd()*.84;
        branch(x,y,z,dx,dy,dz,r*(.46-.25*t),bark);
        for(let k=0;k<4;k++){
          const q=.54+k*.11;
          near.card(beech,tint,x+dx*q,y+dy*q,z+dz*q,a+k*1.69,3.6+rnd(),2.3+rnd()*1.3,1.2);
        }
      }
    }else{
      // A dense inner crown bridges the gaps between the whorls. Short,
      // offset sprays break the flat silhouette of the long outer boughs.
      const phase=i*2.4;
      for(let k=0;k<6;k++){
        const a=k*.53+phase;
        near.card(k%2?fir:spruce,0xbacdb2,x,2.48,z,a,Math.min(3.5,h*.29),h-2.14);
      }
      // Spiral whorls. The lower bare branches sit above the sight line.
      for(let j=0;j<54;j++){
        const t=j/54,a=j*2.4+rnd()*.24,y=3.05+(h-3.26)*t;
        let radius=(.75+.35*rnd())*(.37+3.3*(1-t)**.76);
        const sector=Math.round(12*a/tau)%12;
        radius=Math.min(radius,clear[sector],clear[(sector+11)%12]*1.2,clear[(sector+1)%12]*1.2);
        const rise=(t-.56)*1.08+rnd()*.36+.28*Math.sin(i+j*.82);
        if(j<16)branch(x,y,z,radius*.67*Math.sin(a),rise*.6,radius*.67*Math.cos(a),r*.13,bark);
        near.card(bough,0xd4e8c9,x,y,z,a,radius*.99,rise,radius);
        near.card(bough,0xb7ccbc,x,y+.12,z,a+.22,radius*.64,rise+.73,radius*.81);
        // Weeping secondary sprays give the whorls volume when seen edge-on
        // from the courtyard. Keep the tips above standing head height.
        const fork=.43*radius,hang=Math.min(.44*radius,y-2.18+rise*.4);
        for(const side of [-1,1]){
          const u=a+side*(.48+.22*Math.sin(j+i));
          near.card(bough,side<0?0xbad0b6:0xdeecc0,x+Math.sin(a)*fork,y+rise*.4+.1,
            z+Math.cos(a)*fork,u,.59*radius,-hang,.53*radius,.52);
          if(radius>1.35)near.card(bough,0xb2c8b8,x+Math.sin(a)*fork*.74,y+rise*.32,z+Math.cos(a)*fork*.74,
            u-.34*side,.62*radius,.61*radius,.43*radius,.54);
        }
      }
    }
  }
}

// Mitre adjacent pieces at the bisector. A shared edge avoids overlapping
// coplanar faces, especially conspicuous on the sunlit coping of the beds.
function outline(row,i){
  const {x,z,w,s,c,group}=row[i];
  const scales=[-1,1].map(sign=>{
    const next=row[i+sign];
    if(next?.group!==group)return 0;
    return Math.tan((next.yaw-row[i].yaw)/2);
  });
  return (u,v)=>{
    u+=v*((.5-u/w)*scales[0]+(.5+u/w)*scales[1]);
    return [x+u*c+v*s,z-u*s+v*c];
  };
}

function borders(detail,rnd){
  for(const {x,z,w,d,c,s,yaw} of [...HEDGES,...BEDS]){
    for(let i=0;i<w*5;i++){
      const dx=(rnd()-.5)*w,dz=(d*.5+.04+rnd()*.28)*(i%2?1:-1);
      const u=x+dx*c+dz*s,v=z-dx*s+dz*c;
      if(onPath(u,v))continue;
      const size=.13+rnd()*.23;
      detail.card(grass,0xdede95,u,.01,v,yaw,size*2,size,.09);
      detail.card(grass,0xc6cc88,u,.01,v,yaw+1.57,size*2,size*.83,.12);
    }
  }
}

function parterre(near,detail,rnd){
  for(const [i,b] of HEDGES.entries()){
    const {w,d,h,yaw,group}=b,at=outline(HEDGES,i);
    const a=at(-w/2,d/2),e=at(w/2,d/2),f=at(-w/2,-d/2),g=at(w/2,-d/2);
    function face(a,b,angle){
      near.card(boxwood,0xb6cb99,0,0,0,angle,w,h,0,.28,[a,b,a,b]);
    }
    face(a,e,yaw);face(g,f,yaw+pi);
    if(HEDGES[i-1]?.group!==group)face(f,a,yaw-pi/2);
    if(HEDGES[i+1]?.group!==group)face(e,g,yaw+pi/2);
    near.card(boxwood,0xf2f7bb,0,h,0,yaw,w,0,-d,1,[a,e,f,g]);
    for(let j=0;j<w*8;j++){
      const u=w*(rnd()-.5),side=j%2?1:-1;
      const [cx,cz]=at(u,d*(rnd()-.5)),[sx,sz]=at(u,d*.5*side);
      detail.card(shoot,0xb8cf91,cx,h-.2,cz,tau*rnd(),.46,.24+rnd()*.13,.12);
      detail.card(shoot,0x9dba8c,sx,.15+rnd()*(h-.48),sz,yaw+(side>0?0:pi),.48,.32,.065,.62);
    }
  }
}

function flowers(stone,near,rnd){
  const slab=new T.BoxGeometry(1,1,1),unit=slab.attributes.position.clone();
  const roses=[0xf1214b,0xffe8b6,0xe24c66,0xff8638];
  for(const [i,b] of BEDS.entries()){
    const {w,d,h,group}=b,at=outline(BEDS,i);
    function course(color,y,height,depth,cut=0){
      const pos=slab.attributes.position;
      for(let j=0;j<unit.count;j++){
        const [x,z]=at(unit.getX(j)*(w-cut),unit.getZ(j)*depth);
        pos.setXYZ(j,x,y+unit.getY(j)*height,z);
      }
      slab.computeVertexNormals();
      stone.add(slab,color,0,0,0,1,1,1);
    }
    course(0x74705e,.095,.19,d);
    course(0xc3b9a6,h*.5,h-.15,d-.105);
    course(0x8a806a,h-.152,.052,d-.063);
    course(i%3?0xe4d7bb:0xcec2ac,h-.065,.13,d,.013);
    const nx=Math.max(1,Math.round(w/.34)),nz=Math.max(1,Math.round((d-.22)/.39));
    for(let j=0;j<nx;j++)for(let k=0;k<nz;k++){
      const [cx,cz]=at(w*((j+.35+rnd()*.3)/nx-.5),(d-.25)*((k+.35+rnd()*.3)/nz-.5));
      const a=rnd()*tau,r=.32+rnd()*.2;
      near.card(herb,0xb6daaa,cx,h-.082,cz,a,.83,r,.21);
      near.card(shoot,0xe4f6cd,cx,h-.082,cz,a+pi/2,.61,r+.04,-.15);
      if((group+j+k)%4===0){
        near.card(lavender,0xffefff,cx,h-.06,cz,a,.54,.63,.12);
        near.card(lavender,0xffefff,cx,h-.06,cz,a+pi/2,.54,.65,.03);
      }else{
        const color=roses[group%4];
        for(let n=0;n<4;n++){
          const th=a+n*2.4;
          near.card(rose,n===3?0xffe1b2:color,cx+Math.cos(th)*.16,h+r-.18+rnd()*.07,
            cz+Math.sin(th)*.16,th,.14+rnd()*.08,.13,-.092);
        }
      }
    }
  }
}

// A walk of carved limestone posts and patinated iron. Sparse climbers
// frame the objective; the open centre keeps both approaches visible.
function pergola(stone,metal,near,rnd){
  const iron=0x385549,gold=0xb58b52,petals=[0xd91140,0xff5572,0xffb4a8,0xfdf0ca];
  const rod=new T.CylinderGeometry(1,1,1,6,1,true);
  function rail([x,y,z],[u,v,w],r){
    const dx=u-x,dy=v-y,dz=w-z;
    metal.add(rod,iron,x+dx/2,y+dy/2,z+dz/2,r,Math.hypot(dx,dy,dz)+.024,r,
      Math.atan2(dz,dy),0,-Math.atan2(dx,Math.hypot(dy,dz)));
  }
  function vine(x,y,z,a,scale){
    const tone=petals[Math.floor(rnd()*petals.length)];
    for(let i=0;i<3;i++){
      const heading=a+i*2.4,drop=rnd()*.45*scale;
      near.card(shoot,i?0xdde8ae:0xabb886,x,y+.12,z,heading,.74*scale,-.33*scale-drop,.33*scale);
      if(rnd()>.7)continue;
      const u=x+.25*scale*Math.sin(heading),v=z+.25*scale*Math.cos(heading);
      near.card(rose,tone,u,y-.14-drop,v,heading,.21,.17,.08);
      near.card(rose,tone,u+.055,y-.17-drop,v-.04,heading+1,.15,.12,-.08);
    }
  }
  const {x,z,w,d,h,y,yaw,c,s}=CANOPY;
  for(let i=0;i<18;i++){
    const t=w*((i+.5)/18-.5);
    metal.box(i%2?0x916847:0x815939,x+c*t,y+h/2,z-s*t,w/18-.008,h,d,0,yaw);
  }
  for(const u of [-1,0,1]){
    const t=u*(w/2-.11);
    metal.box(iron,x+c*t,y-.065,z-s*t,.138,.14,d+.1,0,yaw);
  }
  for(const v of [-1,1]){
    const a=x+s*v*d/2,b=z+c*v*d/2;
    metal.box(iron,a,y+h/2,b,w+.08,h+.05,.1,0,yaw);
    metal.box(gold,a,y-.035,b,w+.16,.048,.154,0,yaw);
  }
  for(const [x,z] of ARCHES.flat()){
    const profile=[[0,.37],[.26,.37],[.3,.32],[.42,.28],[.48,.23],[.55,.25],[.6,.21],
      [2.26,.17],[2.31,.21],[2.4,.21],[2.55,.31],[2.61,.31]];
    stone.shell(0xe6d8b7,profile.map(([y,r])=>[y,r,r,z,x]),12);
    stone.box(0xcebe98,x,2.65,z,.64,.1,.64);
    for(const y of [.58,2.34,2.54])metal.tube(gold,x,y,z,y>2.5?.334:.248,.049,y>2.5?.334:.248);
    for(let i=0;i<9;i++){
      const a=i*.64+x;
      vine(x+.21*Math.sin(a),2.63-i*.247,z+.21*Math.cos(a),a,.54);
    }
  }
  const ribs=ARCHES.map(([[x,z],[u,v]])=>Array.from({length:13},(_,i)=>{
    const a=pi*i/12,t=(1-Math.cos(a))/2;
    return [x+(u-x)*t,2.67+1.4*Math.sin(a),z+(v-z)*t];
  }));
  for(const [i,rib] of ribs.entries()){
    for(const [j,p] of rib.entries()){
      if(j)rail(rib[j-1],p,.072);
      if(j%2)continue;
      metal.ball(gold,...p,.094,.094,.094);
      if(!i)continue;
      const q=ribs[i-1][j];
      rail(p,q,.051);
      const n=Math.ceil(Math.hypot(q[0]-p[0],q[2]-p[2])*2.6);
      for(let k=0;k<n;k++){
        if(rnd()<.24&&j>1&&j<11)continue;
        const t=k/n,a=rnd()*tau;
        const x=p[0]+(q[0]-p[0])*t,z=p[2]+(q[2]-p[2])*t;
        // Do not let hanging blossoms poke through the timber ceiling.
        const underRoof=Math.abs((x-CANOPY.x)*c-(z-CANOPY.z)*s)<w/2-.06&&
          Math.abs((x-CANOPY.x)*s+(z-CANOPY.z)*c)<d/2-.06;
        if(!underRoof)vine(x,p[1],z,a,.84+rnd()*.47);
        near.card(beech,0xbdd284,x,p[1]-.05,z,a,1.1,.15+rnd()*.44,.76);
      }
    }
  }
}

// Water follows ballistic arcs from the bronze nozzle. The physical basin's
// lip stays at cover height and the thin streams do not obstruct sight lines.
function fountains(scene,stone,metal){
  const pool=new Model(),jets=new Model(),ripples=new Model();
  const arc=new T.CylinderGeometry(1,1,1,4,1,true);
  const ring=new T.RingGeometry(.934,1,16);
  const brass=0x987243,verdigris=0x426b62;
  const surface=new T.CircleGeometry(1,48);
  for(const b of [...FOUNTAINS,...PONDS]){
    const {x,z,w,d,h,yaw}=b,water=h-WATER_INSET;
    const rx=w*.5,rz=d*.5;
    const profile=[[0,0],[.15,0],[.21,.068],[h-.21,.068],[h-.16,.036],[h-.132,0],
      [h-.032,0],[h,.033],[h,.25],[h-.03,.29],[h-.17,.29]];
    const rim=new Model();
    rim.shell(0xffffff,profile.map(([y,inset])=>[y,rx-inset,rz-inset]),48);
    stone.add(rim.geometry(),0xd8c7a8,x,0,z,1,1,1,0,yaw);
    pool.add(surface,0x408376,x,water,z,rx-.275,rz-.275,1,-pi/2,0,yaw);
    if(!FOUNTAINS.includes(b))continue;
    metal.shell(verdigris,[[0,.46],[.13,.42],[.17,.32],[.28,.24],[.76,.11],[.94,.23],
      [1,.34],[1.05,.64],[1.14,.77],[1.19,.77],[1.21,.73],[1.15,.62],[1.14,.23],
      [1.22,.15],[1.62,.085],[1.65,.17],[1.72,.36],[1.79,.39],[1.84,.39],[1.82,.32],
      [1.82,.09],[1.98,.09]].map(([y,r])=>[water+y,r,r,z,x]),24);
    for(const [dy,r] of [[.12,.45],[.34,.24],[.79,.17],[1.18,.781],[1.38,.17],[1.79,.403],[1.98,.12]])
      metal.tube(brass,x,water+dy,z,r,.045,r);
    metal.ball(brass,x,water+2.08,z,.12,.17,.12);
    for(let i=0;i<8;i++){
      const a=pi*i/4,dx=Math.sin(a),dz=Math.cos(a),r=Math.min(w,d)*.315;
      metal.ball(brass,x+dx*.21,water+.59,z+dz*.21,.032,.26,.032);
      const profile=t=>water+1.145*(1-t)+1.89*t*(1-t);
      for(let j=0;j<10;j++){
        const t=j/10,mid=.76+(r-.76)*(t+.05);
        const dy=profile(t+.1)-profile(t),dr=(r-.76)*.1;
        const width=.022-t*.009;
        jets.add(arc,0xc0f4ec,x+dx*mid,(profile(t)+profile(t+.1))*.5,z+dz*mid,width,
          Math.hypot(dr,dy)+.002,width,Math.atan2(dr*dz,dy),0,-Math.atan2(dr*dx,Math.hypot(dr*dz,dy)));
      }
      for(const rr of [.08,.19,.29])ripples.add(ring,0xccefe7,x+r*dx,water+.012,z+r*dz,rr,rr,rr,-pi/2);
      jets.tube(0xa5d5ce,x+dx*.37,water+1.48,z+dz*.37,.013,.62,.013);
    }
  }
  const mapsize=128,data=new Uint8Array(mapsize*mapsize*4),light=new Uint8Array(data.length);
  for(let y=0;y<mapsize;y++)for(let x=0;x<mapsize;x++){
    const u=tau*x/mapsize,v=tau*y/mapsize;
    const wave=Math.sin(8*u+5*v+2*Math.sin(6*v))+Math.cos(5*u-9*v+Math.sin(5*u));
    const i=(y*mapsize+x)*4;
    const glint=52*Math.pow(Math.max(0,1-Math.abs(wave)),5);
    data.set([128+32*wave,128+24*Math.cos(11*v+wave),255,255],i);
    light.set([184+glint+wave*8,197+glint+wave*9,213+glint*.73,255],i);
  }
  const normalMap=new T.DataTexture(data,mapsize,mapsize),map=new T.DataTexture(light,mapsize,mapsize);
  for(const t of [map,normalMap]){
    t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.setScalar(t===map?.11:.17);
    t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;
    t.generateMipmaps=t.needsUpdate=true;
  }
  batch(scene,pool,new T.MeshStandardMaterial({vertexColors:true,map,normalMap,roughness:.19,metalness:.21}),'铜泉 · 池水',false);
  const flow=new T.MeshStandardMaterial({vertexColors:true,roughness:.12,transparent:true,opacity:.63,depthWrite:false});
  batch(scene,jets,flow,'铜泉 · 落水',false);
  const foam=batch(scene,ripples,flow.clone(),'铜泉 · 涟漪',false);
  return time=>{
    normalMap.offset.x=time*.044;normalMap.offset.y=time*.073;
    map.offset.set(-time*.022,time*.031);
    foam.material.opacity=.44+.21*Math.sin(time*4.7);
  };
}

function batch(scene,model,mat,name,castShadow=true){
  const mesh=new T.Mesh(model.geometry(),mat);
  mesh.name=name;mesh.castShadow=castShadow;mesh.receiveShadow=true;
  mesh.matrixAutoUpdate=false;
  scene.add(mesh);return mesh;
}

function weathered(mesh,bark){
  const {position:p,normal:n,uv,color}=mesh.geometry.attributes;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const u=Math.abs(n.getX(i))>.68?z:x;
    // Upright grain on the trunks, horizontal stone courses on the plinths.
    if(bark)uv.setXY(i,y*.83,u*4.6);
    else uv.setXY(i,u,Math.abs(n.getY(i))>.68?z:y);
    const damp=Math.max(0,1-y*(bark?1.23:3));
    const k=(.92+.08*Math.sin(19*x+13*z+y))*(1-damp*.38);
    color.setXYZ(i,color.getX(i)*k,color.getY(i)*k*(1+.25*damp),color.getZ(i)*k);
  }
}

export function buildGarden(scene,m){
  let seed=44761;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const far=foliageBatch(),near=foliageBatch(),detail=foliageBatch();
  const wood=new Model(),stone=new Model(),metal=new Model();
  const tex=foliageAtlas(rnd);
  ridges(scene,far,near,rnd);
  grove(wood,near,detail,rnd);
  parterre(near,detail,rnd);
  flowers(stone,near,rnd);
  pergola(stone,metal,near,rnd);
  borders(detail,rnd);
  const flow=fountains(scene,stone,metal);
  weathered(batch(scene,stone,m.stone,'花园 · 石砌花池'),false);
  weathered(batch(scene,wood,m.wood,'花园 · 树干与盘根'),true);
  batch(scene,metal,m.metal,'铜泉 · 雕花铜碗');
  far.mesh(scene,tex,'山麓 · 杉林',false);
  near.mesh(scene,tex,'花园 · 林木与花丛',true);
  const accents=detail.mesh(scene,tex,'花园 · 黄叶与嫩梢',false);
  return (time,profile,reduced)=>{
    accents.visible=profile.details;
    if(!reduced)flow(time);
  };
}
