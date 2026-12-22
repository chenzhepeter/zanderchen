import { piers, ring } from './observatory.js';

const T=globalThis.THREE,pi=Math.PI,tau=pi*2;
const ink=0x152638,steel=0x455d71,pearl=0xd9e3eb,sky=0x91abc1;
const bronze=0xb87439,brass=0xe1ab68,ice=0x95ebfa,honey=0xffc06a;
const barrel=new T.CylinderGeometry(1,1,1,28);

function beam(batch,color,[x,y,z],[u,v,w],width,depth=width){
  const a=u-x,b=v-y,c=w-z,length=Math.hypot(a,b,c);
  if(length<1e-6)return; // Dome ribs converge at the poles.
  batch.box(color,(x+u)/2,(y+v)/2,(z+w)/2,width,length,depth,
    Math.atan2(c,b),0,-Math.asin(a/length));
}

// An open shutter shell, not a sphere placed over the telescope. Parametrise
// the panels across the shutter rails so the opening stays a constant width.
function dome({body,metal,glow},cx,cy,cz,r,azimuth,main){
  const c=Math.cos(azimuth),s=Math.sin(azimuth),gap=.172;
  function local(x,y,z){return [cx+r*(c*x+s*z),cy+r*y,cz+r*(c*z-s*x)]}
  const point=(u,t,radius=1)=>local(radius*Math.sin(u),
    radius*Math.cos(u)*Math.sin(t),-radius*Math.cos(u)*Math.cos(t));
  const faces=[[],[],[]];
  function quad(p,q,v,w,tint){
    faces[tint].push(...p,...w,...v,...v,...q,...p);
  }
  const n=main?32:16,m=main?10:6;
  function strip(u,v,start,index){
    for(let k=start;k<n;k++){
      const a=pi*k/n,b=pi*(k+1)/n;
      const tint=(index+k*7)%9===0?1:0;
      quad(point(u,a),point(v,a),point(v,b),point(u,b),tint);
      quad(point(u,a,.987),point(u,b,.987),point(v,b,.987),point(v,a,.987),2);
      if(index%3===0)beam(metal,steel,point(u,a,.984),point(u,b,.984),r*.011);
      // The lower ring already covers the rib at the foot of each panel.
      if(k>0&&k%4===0)beam(metal,sky,point(u,a),point(v,a),r*.006);
    }
  }
  for(let i=0;i<m;i++){
    const u=gap+(pi/2-gap)*i/m,v=gap+(pi/2-gap)*(i+1)/m;
    strip(u,v,0,i);strip(-v,-u,0,i);
  }
  strip(-gap,gap,n*5/8,m);
  for(const side of [-1,1])for(let k=0;k<n*5/8;k++){
    const a=pi*k/n,b=pi*(k+1)/n;
    beam(metal,ink,point(gap*side,a),point(gap*side,b),r*.031);
    beam(metal,bronze,point(gap*side,a,1.015),point(gap*side,b,1.015),r*.013);
    if(k%3===0)beam(glow,honey,point(gap*side,a,.981),point(gap*side,b,.981),r*.007);
  }
  faces.forEach((positions,i)=>{
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.computeVertexNormals();
    body.add(geo,[pearl,0xb9c9d4,0x34495c][i],0,0,0,1,1,1);
  });
  for(let j=0;j<48;j++){
    const a=tau*j/48;
    const at=(t,y,scale)=>[cx+Math.cos(t)*r*scale,cy+y,cz+Math.sin(t)*r*scale];
    const b=a+tau/48;
    beam(metal,ink,at(a,-r*.038,1),at(b,-r*.038,1),r*.082);
    beam(metal,bronze,at(a,-r*.078,1.016),at(b,-r*.078,1.016),r*.017);
    if(j%2===0)beam(glow,ice,at(a,-r*.04,1.042),at(b,-r*.04,1.042),r*.008);
  }
  const lift=.68,dx=-s*Math.cos(lift),dy=Math.sin(lift),dz=-c*Math.cos(lift);
  const along=(k,u=0,v=0)=>local(u,k*dy+v*Math.cos(lift),-k*Math.cos(lift)+v*dy);
  function tube(color,k,len,radius,target=metal){
    target.add(barrel,color,...along(k),radius*r,len*r,radius*r,Math.atan2(dz,dy),0,-Math.asin(dx));
  }
  tube(steel,.03,.38,.155);
  tube(pearl,.4,.46,.12);
  tube(ink,.83,.53,.075);
  tube(steel,1.086,.14,.113);
  tube(ink,1.162,.05,.136);
  tube(0x226280,1.19,.009,.107);
  tube(0x75bfdb,1.196,.005,.073,glow);
  for(const k of [.23,.51,.65,.84,1.03,1.15])tube(brass,k,.024,.133);
  for(let k=0;k<8;k++){
    const a=tau*k/8,b=tau*(k+1)/8;
    const truss=(d,t)=>along(d,.12*Math.cos(t),.12*Math.sin(t));
    beam(metal,pearl,truss(.62,a),truss(1.045,a),r*.012);
    beam(metal,brass,truss(.65,a),truss(.84,b),r*.007);
    beam(metal,brass,truss(.84,b),truss(1.03,a),r*.007);
  }
  for(const side of [-1,1]){
    metal.box(bronze,...local(side*.165,-.103,0),r*.04,r*.26,r*.13,0,azimuth);
    metal.add(barrel,steel,...local(side*.18,0,0),r*.086,r*.075,r*.086,0,azimuth,pi/2);
  }
}

function instruments(ctx){
  const {body,metal,glow,sign}=ctx;
  for(const a of piers){
    const [x,z]=ring(a),yaw=(90-a)*pi/180;
    metal.box(steel,x,5,z,.91,10,.91,0,yaw);
    for(const h of [.19,3.8,4.4,8.8])metal.box(ink,x,h,z,1.04,.33,1.04,0,yaw);
    for(const h of [2.4,6.8]){
      metal.box(bronze,x,h,z,.95,.14,.95,0,yaw);
      glow.box(ice,x,h+.14,z,.96,.055,.96,0,yaw);
    }
    for(const side of [-1,1]){
      const [p,q]=ring(a+side*8);
      beam(metal,steel,[x,7.4,z],[p,9.72,q],.27);
    }
  }
  // The plinth follows the square collision base at shoulder height. The
  // rotating slewing ring and bearing housings sit above player's reach.
  for(const [x,z,w,h] of [[51,31,7.2,7.3],[22.6,15.8,5.8,9.4]]){
    const main=x===51;
    body.box(steel,x,h/2,z,w,h,w);
    for(const y of [.26,3.65,4.51,h-.3]){
      metal.box(ink,x,y,z,w+.085,.33,w+.085);
      glow.box(y===3.65?honey:ice,x,y+.22,z,w+.05,.052,w+.05);
    }
    for(let f=0;f<4;f++){
      const t=f*pi/2,a=Math.sin(t),b=Math.cos(t);
      const side=(u,y,d)=>[x+b*u+a*d,y,z-a*u+b*d];
      for(const y of [1.7,5.95]){
        metal.box(ink,...side(0,y,w/2+.02),w*.69,1.32,.08,0,t);
        sign(main?'主镜  /  MERIDIAN':'西塔  /  WEST',...side(0,y+.12,w/2+.069),w*.63,.72,t,'#132734','#f4dbaf');
        for(let k=0;k<12;k++)glow.box(k%3?honey:ice,...side((k-5.5)*.23,y-.45,w/2+.065),.052,k%3?.11:.22,.012,0,t);
      }
      for(const q of [-1,1])metal.box(sky,...side(q*w*.415,h/2,w/2+.03),.19,h-.16,.115,0,t);
    }
    for(const [dy,rad,col] of [[0,.57,ink],[.19,.566,bronze],[.37,.54,steel],[.6,.52,sky]])
      metal.add(barrel,col,x,h+dy,z,w*rad,.21,w*rad);
    if(main)metal.add(barrel,ink,x,8.54,z,2.98,1.7,2.98);
  }
  dome(ctx,51,10.45,31,14.55,.76,true);
  dome(ctx,22.6,10.06,15.8,4.38,-.56,false);
  // Survey marks and a brass inlaid azimuth scale visible between the
  // curved partitions. End each mark before the next tread opening.
  for(let i=0;i<180;i++){
    const a=i*2,[x,z]=ring(a,12.6);
    metal.box(i%5?steel:bronze,x,.012,z,i%5?.27:.73,.015,.065,0,-a*pi/180);
  }
}

function fittings({map,body,metal,glow,sign}){
  for(const b of map.blocks){
    const {x,z,y,h,w,d,yaw:t}=b,c=Math.cos(t),s=Math.sin(t);
    const at=(u,v,r)=>[x+c*u+s*r,y+v,z-s*u+c*r];
    if(b.kind==='console'){
      metal.box(ink,...at(0,.15,0),w-.12,.3,d-.13,0,t);
      body.box(sky,...at(0,h/2,0),w-.04,h-.22,d-.05,0,t);
      metal.box(steel,...at(0,h-.09,0),w,.18,d,0,t);
      for(const side of [-1,1]){
        metal.box(ink,...at(0,.66,side*d/2),w-.24,.52,.07,0,t);
        for(let i=0;i<6;i++)glow.box(i>3?honey:ice,...at((i-2.5)*.18,.68,side*(d/2+.04)),.115,.07,.018,0,t);
        metal.box(bronze,...at(side*(w/2-.1),h/2,0),.09,h-.36,d+.03,0,t);
      }
    }else if(b.kind==='drum'||b.kind==='wall'){
      const drum=b.kind==='drum';
      // Wrap both ends of the wall. The bronze rim steps above the pearl
      // cap where a curved section meets the straight portal at the south.
      metal.box(steel,...at(0,.14,0),w+.046,.24,d+.062,0,t);
      metal.box(ink,...at(0,h-.143,0),w+.036,.19,d+.055,0,t);
      metal.box(drum?bronze:pearl,...at(0,h-(drum?.008:.028),0),w+.082,.13,d+.103,0,t);
      if(h>2){
        glow.box(drum?honey:ice,...at(0,h-(drum?.31:.28),0),w*.86,.038,d+.029,0,t);
        for(const u of [-1,1])metal.box(steel,...at(u*(w*.5-.09),h*.5,0),.074,h-.5,d+.058,0,t);
      }
    }
  }
  const names=['陨石展廊  /  METEORITES','南环  /  SOUTH RING','观测席  /  TELESCOPE','南崖  /  SOUTH RIM','星图室  /  ATLAS','西门  /  WEST GATE'];
  map.DOORWAYS.forEach(({x,z,y},i)=>{
    for(const s of [-1,1])sign(names[i],x+s*.251,y+3.37,z,3.22,.62,s*pi/2,'#142935',i%2?'#ffe2a9':'#a8ecff');
  });
}

// Each rock face is a triangle in the existing scenery batch. The lighter
// facets follow an irregular snow line, broken on the steepest spurs.
function skyline({body,metal,glow}){
  let seed=91234;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let layer=0;layer<2;layer++){
    const n=174,rows=[],faces=[[],[],[],[]];
    for(let i=0;i<n;i++){
      const a=tau*i/n;
      const altitude=(1-.53*Math.max(0,Math.sin(a)))*(
        8+9*Math.sin(a*7-layer*1.3)**4+4*Math.sin(a*19+.5)+random()*8+layer*13);
      const r=62+layer*26+6*Math.cos(a*5)+random()*4;
      const ridge=[];
      for(let j=0;j<=6;j++){
        const b=a+.016*(random()-.5)+.02*Math.sin(j*.7+a*12);
        const distance=r+j*2.2+random()*2;
        ridge.push([45+distance*Math.cos(b),-11+(altitude+11)*j/6+random()*1.4,32+distance*Math.sin(b)]);
      }
      rows.push(ridge);
    }
    for(let i=0;i<n;i++)for(let j=0;j<6;j++){
      const a=rows[i],b=rows[(i+1)%n];
      const snow=j+random()*1.8+Math.cos(i*.51)>.5*layer+4.4;
      faces[(snow?2:0)+(i%2)].push(...a[j],...b[j],...b[j+1]);
      faces[(snow||j===5?2:0)+((i+1)%2)].push(...a[j],...b[j+1],...a[j+1]);
    }
    const colors=layer?[0x8496ad,0x8599b4,0xd7e4ec,0xcfdde4]:[0x5c6a7c,0x687583,0xc1d3de,0xd6e0e3];
    faces.forEach((raw,i)=>{
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(raw,3));
      g.computeVertexNormals();
      body.add(g,colors[i],0,0,0,1,1,1);
    });
  }
  // The south edge is open to a sea of clouds, with evergreens confined to
  // the north and west ridgelines so silhouettes stay easy to read.
  body.box(0xc7d6e2,45,-10,32,240,1,240);
  const pine=new T.ConeGeometry(1,1,7);
  const rock=new T.DodecahedronGeometry(1,0);
  for(let i=0;i<86;i++){
    const x=i<48?random()*110-10:i<70?-3-random()*8:94+random()*6;
    const z=i<48?-3-random()*8:random()*62;
    const h=4+random()*9;
    body.add(rock,0x687e8a,x,-1.8,z,3.5+random(),3.7,3+random(),0,random()*2);
    body.add(rock,pearl,x,.28,z,3,.92,2.6,.1,random()*2);
    if(i%3===0)continue;
    body.tube(0x493d32,x,h*.34,z,.18,h*.65,.18);
    for(let k=0;k<4;k++){
      const radius=h*(.18-k*.021),y=h*(.4+k*.155);
      body.add(pine,0x214443,x,y,z,radius,h*.46,radius,0,k*1.5);
      body.add(pine,0xd0dfe7,x,y+h*.064,z,radius*.9,h*.35,radius*.9,0,k*1.5);
    }
  }
  for(const [x,z,h] of [[97,10,17],[-6,34,14],[40,-7,18]]){
    for(let k=0;k<3;k++){
      const at=(t,side=k)=>[x+Math.cos(tau*side/3)*(1.4-t),t*h,z+Math.sin(tau*side/3)*(1.4-t)];
      beam(metal,steel,at(0),at(1),.16);
      for(let n=0;n<8;n++)beam(metal,n%2?bronze:pearl,at(n/8),at((n+1)/8,k+1),.1);
    }
    metal.tube(steel,x,h,z,.089,5,.089);
    glow.ball(0xff6541,x,h+2.53,z,.23,.23,.23);
  }
}

export function decorate(ctx){
  skyline(ctx);
  instruments(ctx);
  fittings(ctx);
}
