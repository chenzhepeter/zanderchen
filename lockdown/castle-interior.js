// Mistpine Keep. The colliders determine the footprints of the furnishings,
// the door reveals, the oval gallery and each open stair flight.
import { Model } from './model.js';
import { EXTERIOR, PARTITIONS, FURNITURE, RAILS, ROUTES, UPPER, LANDING, inKeep, upperAt, KEEP } from './castle.js';

const T=globalThis.THREE;
const stone=0xe8dcca,ivory=0xe2ceac,oak=0x92593a,dark=0x4c2a22,walnut=0x724130;
const iron=0x443730,brass=0xc2883f,gold=0xe9b963,claret=0x8c2030,half=Math.PI/2;
const sides=[-1,1];

// One atlas for the oil paintings, heraldic fabrics, book spines and raised
// oak panelling. The long gallery's two landscapes share the same mountain.
function gallery(random){
  const canvas=document.createElement('canvas');
  canvas.width=1536;canvas.height=1024;
  const c=canvas.getContext('2d');
  function rect(t,x,y,w,h){c.fillStyle=t;c.fillRect(x,y,w,h);}
  function polygon(t,...p){
    c.fillStyle=t;c.beginPath();
    for(let i=0;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);
    c.closePath();c.fill();
  }
  function frame(t,inset,w){
    c.strokeStyle=t;c.lineWidth=w;
    c.strokeRect(inset,inset,512-2*inset,512-2*inset);
  }
  function gradient(x,y,dx,dy,...stops){
    const g=c.createLinearGradient(x,y,dx,dy);
    stops.forEach((v,i)=>g.addColorStop(i/(stops.length-1),v));
    return g;
  }
  function tile(id,draw){
    c.save();c.translate(id%3*512,Math.floor(id/3)*512);
    c.beginPath();c.rect(0,0,512,512);c.clip();
    draw();
    const edge=c.createRadialGradient(256,260,154,256,260,367);
    edge.addColorStop(0,'#19141100');edge.addColorStop(1,'#120e0da8');
    rect(edge,0,0,512,512);c.restore();
  }
  for(const i of [0,1])tile(i,()=>{
    rect(gradient(0,0,0,512,i?'#285464':'#485e77',i?'#f2d593':'#f4b678','#84614a'),0,0,512,512);
    c.fillStyle='#ffe9b0';c.beginPath();c.arc(352,155,45,0,Math.PI*2);c.fill();
    for(let j=0;j<280;j++){
      const x=random()*460,y=28+random()*180;
      rect(j%2?'#f9e5bc1a':'#fffdd62f',x,y,12+random()*129,random()*9);
    }
    for(const [j,t] of ['#838385','#686970','#454d51','#313e3e','#172927'].entries()){
      const ground=x=>207+j*57+Math.sin(x*.019+i+j*1.41)*53+
        Math.sin(x*.051+j)*12+j*12*Math.cos(x*.01);
      for(let x=0;x<512;x++){
        const y=ground(x)+random()*7;rect(t,x,y,1,512-y);
        if(j>1&&random()<.2){
          const h=8+random()*(j-1)*47;
          for(let k=0;k<5;k++){
            const d=h*(.04+.024*k),z=y-h+h*k*.17;
            polygon(t,x-d,z+h*.4,x,z,x+d,z+h*.39);
          }
        }
      }
      if(j===1){
        for(const [x,w,h] of [[142,80,51],[137,21,79],[173,26,100],[207,16,60]]){
          const y=ground(175);
          rect('#584542',x,y-h,w,h+40);
          polygon('#36333a',x-2,y-h,x+w*.5,y-h-w*.94,x+w+2,y-h);
          for(let k=x+4;k<x+w-1;k+=7)rect('#fdc670',k,y-h+8,2,5);
        }
      }
    }
    for(let j=0;j<4000;j++)rect('#ffc68920',random()*512,random()*512,random()*6,2);
    frame('#dfad66',4,7);
  });
  // Embroidered medallions on the red and blue hangings.
  for(const i of [2,3])tile(i,()=>{
    const base=i===2?'#80202b':'#20464d',silk='#edbf69';
    rect(base,0,0,512,512);
    for(let x=0;x<512;x++){
      rect('rgba(15,5,10,'+(.17+.14*Math.sin(x*.092)+random()*.06)+')',x,0,1,512);
      if(x%2===0)rect('#f9cca81b',0,x,512,1);
    }
    for(const [p,w] of [[8,4],[20,7],[41,3],[49,1]])frame(silk,p,w);
    c.translate(256,256);
    for(let j=0;j<4;j++){
      for(let x=-210;x<216;x+=20)
        polygon(silk,x,-230,x+6,-224,x,-218,x-6,-224);
      for(const x of [0,188,-188]){
        polygon(silk,x,-204,x+12,-175,x,-149,x-12,-175);
        polygon(silk,x-24,-184,x,-168,x+24,-184,x,-155);
      }
      c.rotate(half);
    }
    c.save();c.rotate(Math.PI/4);c.strokeStyle=silk;
    c.lineWidth=8;c.strokeRect(-102,-102,204,204);
    c.lineWidth=2;c.strokeRect(-112,-112,224,224);c.restore();
    for(const side of sides){
      c.save();c.scale(side,1);
      polygon(silk,0,-80,16,-57,0,-36,-16,-57);
      polygon(silk,0,-22,26,-16,16,45,0,78,-5,67);
      polygon(silk,12,-8,65,-20,46,-2,16,7);
      polygon(silk,8,-11,33,-42,34,-89,41,-53,55,-67,61,-92,64,-70,
        83,-77,66,-60,81,-57,55,-49,40,-33,62,-37,30,-24,18,-5);
      polygon(base,4,2,21,8,13,12);
      c.restore();
    }
    for(let r=0;r<32;r++){
      c.rotate(Math.PI/16);
      polygon('#edbf6980',0,84,4,96,0,101,-4,96);
    }
  });
  tile(4,()=>{
    const bindings=['#805030','#345251','#644226','#863931','#292f35','#61583d','#604039','#333f4c'];
    rect('#211615',0,0,512,512);
    for(let y=0;y<512;y+=128){
      for(let x=0;x<500;){
        const w=12+Math.floor(random()*19),h=72+random()*45,v=y+121-h;
        const tint=bindings[Math.floor(random()*bindings.length)];
        rect(gradient(x,0,x+w,0,'#281812',tint,tint,'#181210'),x,v,w-1,h);
        for(const dy of [5,8,33,h-11,h-6])
          rect('#dfb567b0',x+3,v+dy,w-6,random()*2+.7);
        rect('#251714a8',x+3,v+13,w-6,16);
        for(let a=0;a<3;a++)rect('#ddae64b0',x+5,v+16+4*a,w-11,1);
        if(w>18)polygon('#c78a44',x+w/2,v+41,x+w-6,v+51,x+w/2,v+61,x+6,v+51);
        x+=w;
      }
      rect(gradient(0,y+120,0,y+128,'#cea470','#583524','#31221f'),0,y+120,512,8);
    }
  });
  tile(5,()=>{
    rect('#71442f',0,0,512,512);
    for(const [p,w,t] of [[9,16,'#432919'],[32,29,'#996041'],[52,9,'#d69e64'],[75,34,'#513325'],
      [95,6,'#ad7549'],[102,7,'#c4874d'],[107,6,'#472416']])frame(t,p,w);
    for(let j=0;j<750;j++)rect(j%3?'#1b090518':'#fad7a617',random()*512,random()*360,random()*4,random()*390);
  });
  const image=c.getImageData(0,0,1536,1024);
  for(let i=0;i<image.data.length;i+=4){
    const d=random()*19-9.5;
    for(let j=0;j<3;j++)image.data[i+j]+=d;
  }
  c.putImageData(image,0,0);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map;
}

// Aligned with a collider's long axis. Local +v is the front of the object.
function mount(b,models){
  const turn=b.w<b.d&&!['rail','wall','lintel'].includes(b.kind),length=turn?b.d:b.w,depth=turn?b.w:b.d;
  const yaw=(b.yaw||0)-(turn?half:0),cos=Math.cos(yaw),sin=Math.sin(yaw);
  const at=(u,y,v)=>[b.x+u*cos+v*sin,b.y+y,b.z-u*sin+v*cos];
  const box=(id,tint,u,y,v,w,h,d)=>models[id].box(tint,...at(u,y,v),w,h,d,0,yaw);
  function art(id,u,y,v,w,h,side=1){
    const m=models.art,start=m.positions.length/3;
    for(const [s,t] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      m.positions.push(...at(u+s*side*w/2,y+t*h/2,v));
      m.normals.push(side*sin,0,side*cos);
      m.colours.push(1,1,1);
      m.uv.push((id%3+.5+s*.494)/3,1-(Math.floor(id/3)+.5-t*.494)/2);
    }
    m.triangles.push(start,start+1,start+2,start,start+2,start+3);
  }
  return {length,depth,at,box,art};
}

function wall(m,b,index,outer=false){
  const {length:l,depth:d,art,box,at}=mount(b,m);
  const h=b.h,t=d/2;
  if(!outer){
    box('stone',stone,0,h/2,0,l,h,d);
    if(b.kind==='lintel'){
      const top=b.y>UPPER?UPPER:0,height=b.y-top;
      // Extend the reveal 3 cm into the opening. Its inner face and soffit
      // must stand proud of the adjacent stone, including at oblique angles.
      for(const s of sides){
        box('wood',walnut,s*(l/2+.06),-height/2,0,.18,height,d+.24);
        box('trim',ivory,s*(l/2+.06),-.345,0,.27,.151,d+.305);
        box('trim',ivory,s*(l/2+.06),.066-height,0,.29,.132,d+.34);
      }
      // A shallow segmental arch has a single continuous soffit. Build
      // the curved reveal and its gilt bead from the same profile.
      const radius=l/2-.03,depth=t+.137;
      const rise=u=>-.041-.257*u*u;
      const edge=(u,offset,v)=>at(u*radius,rise(u)+offset,v);
      for(let j=0;j<12;j++){
        const u=j/6-1,v=(j+1)/6-1;
        face(m.wood,dark,[edge(u,0,depth),edge(v,0,depth),edge(v,0,-depth),edge(u,0,-depth)],[0,-1,0]);
        for(const s of sides){
          const n=[s*Math.sin(b.yaw||0),0,s*Math.cos(b.yaw||0)],z=depth*s;
          face(m.wood,walnut,[edge(u,0,z),edge(v,0,z),at(v*radius,.147,z),at(u*radius,.147,z)],n);
          face(m.metal,gold,[edge(u,.043,z+s*.007),edge(v,.043,z+s*.007),
            edge(v,.071,z+s*.007),edge(u,.071,z+s*.007)],n);
        }
      }
      box('wood',dark,0,.157,0,l+.49,.087,d+.309);
      box('metal',brass,0,.216,0,l+.51,.035,d+.32);
      box('trim',ivory,0,.102,0,.226,.276,d+.38);
      return;
    }
    box('wood',walnut,0,h-.12,0,l,.23,d+.078);
    box('metal',brass,0,h-.26,0,l,.041,d+.1);
  }
  for(const side of outer?[-1]:sides){
    const v=side*t,scale=outer?(b.y?.695:.86):1;
    box('wood',dark,0,.48*scale,v,l-.016,.94*scale,.084);
    const n=Math.ceil(l/1.1);
    for(let j=0;j<n;j++){
      const u=((j+.5)/n-.5)*l;
      art(5,u,.49*scale,v+side*.05,l/n-.024,.7*scale,side);
    }
    for(const [dy,height,offset,tint] of [[.069,.138,.165,walnut],[.897,.066,.143,walnut],[.968,.063,.19,oak]])
      box('wood',tint,0,dy*scale,v,l-.012,height*scale,offset);
    box('metal',brass,0,.848*scale,v,l-.01,.021,.14);
    if(outer||l<1.54)continue;
    const atSide=side*(t+.04);
    const hanging=(index+(side>0?1:0))%3===0;
    const w=Math.min(l-.4,hanging?1.36:2.42),height=hanging?2.28:1.36;
    const y=hanging?2.30:2.14;
    if(hanging){
      box('metal',brass,0,y+height/2+.02,atSide,w+.31,.069,.1);
      art(b.z<30?3:2,0,y,atSide+side*.019,w,height,side);
      for(let j=0;j<7;j++)box('trim',gold,(j-3)*w/7,y-height/2-.02,atSide,w/36,.08,.018);
    }else if(l>2.1){
      box('wood',dark,0,y,atSide,w+.24,height+.24,.094);
      box('metal',brass,0,y,v+side*.092,w+.18,height+.18,.035);
      box('wood',walnut,0,y,v+side*.111,w+.1,height+.1,.026);
      art((index+(side>0?1:0))%2,0,y,v+side*.134,w,height,side);
      box('metal',gold,0,y-.89,atSide,.34,.086,.094);
    }
    if(l>5.4){
      const u=l/2-.87;
      box('metal',iron,u,2,v,.14,.63,.11);
      box('metal',brass,u,1.93,v+side*.1,.065,.055,.26);
      const [x,py,z]=at(u,2,v+side*.215);
      candle(m,x,py,z);
    }
  }
}

function furnish(m,b,index){
  const {length:l,depth:d,box,at,art}=mount(b,m),h=b.h,t=d/2;
  if(b.kind==='pillar'){
    // The plinth and capital own the two ends of the column.
    box('stone',stone,0,(.36+h-.48)/2,0,l,h-.36-.48,d);
    for(const [y,a,w] of [[.1,.2,.18],[.28,.16,.093],[h-.12,.24,.24],[h-.30,.12,.16],[h-.42,.12,.08]])
      box('trim',ivory,0,y,0,l+w,a,d+w);
    for(const s of sides){
      box('metal',brass,0,.72,s*t,l,.045,.052);
      box('metal',brass,0,h-.51,s*t,l,.045,.052);
    }
    return;
  }
  const book=b.kind==='bookcase',boxTop=b.kind==='chest',table=b.kind==='table';
  const inset=table?.14:.057;
  // Aprons and solid recessed panels keep the visible extent of cover
  // consistent with the shot test, even from crouched eye height.
  box('wood',table?walnut:dark,0,h/2,0,l-inset,h-.02,d-inset);
  box('wood',oak,0,h-.064,0,l,.128,d);
  box('wood',walnut,0,.086,0,l,.172,d);
  const count=Math.max(1,Math.round(l/(book?1.72:1.17))),span=l/count;
  for(const s of sides){
    box('metal',brass,0,h-.16,s*(t-.02),l-.01,.036,.045);
    for(let j=0;j<=count;j++){
      const u=(j/count-.5)*(l-.10);
      box('wood',oak,u,h/2,s*(t-.05),.086,h-.042,.12);
      if(!j||j===count)box('metal',brass,u,h-.21,s*(t-.043),.093,.073,.126);
      if(j===count)continue;
      const center=(j+.5-count/2)*span;
      art(book?4:5,center,h*.495,s*(t-inset/2+.015),span-.11,h-.35,s);
      if(!book){
        box('metal',brass,center,h*.62,s*(t-.007),.18,.063,.029);
        if(boxTop)box('metal',iron,center,h-.19,s*t,.106,.29,.02);
        if(!table&&!boxTop)box('wood',walnut,center,h/2,s*(t-.02),.038,h-.27,.048);
      }
    }
    if(book)for(let j=1;j<4;j++)
      box('wood',walnut,0,.17+j*(h-.35)/4,s*(t-.04),l-.05,.041,.109);
    if(boxTop||table){
      const u=s*l*.28;
      box('metal',boxTop?iron:brass,u,h,0,boxTop?.092:.026,.018,d);
      if(boxTop)for(const k of sides)box('metal',iron,u,h/2,k*t,.092,h,.021);
    }
  }
  if(table){
    box('trim',index%2?claret:0x27464d,0,h+.008,0,l*.39,.016,d+.01);
    for(const s of sides){
      box('trim',gold,s*l*.184,h+.019,0,.018,.007,d);
      box('trim',claret,0,h-.195,s*t,l*.39,.39,.018);
      box('trim',gold,0,h-.34,s*(t+.012),l*.39,.025,.012);
    }
    for(const s of sides){
      const [x,y,z]=at(s*l*.341,h+.022,0);
      m.metal.tube(brass,x,y,z,.116,.035,.116);
      candle(m,x,y+.044,z);
      for(let j=0;j<2;j++){
        const u=s*(l*.24-j*.05);
        box('trim',j?0xd7be91:0x7e452b,u,h+.035+j*.05,d*.18,.29,.04,.21);
      }
    }
  }
}

// Each wedge uses its own two surveyed cross-sections. Sharing the endpoints
// keeps both edges closed even where the inside radius changes abruptly.
const up=[0,1,0];
function face(model,tint,points,toward,uvWidth=1,uvStart=0){
  const base=model.positions.length/3;
  const [a,b,c]=points.map(p=>new T.Vector3(...p));
  const n=b.sub(a).cross(c.sub(a)).normalize();
  const flip=n.dot(new T.Vector3(...toward))<0;
  if(flip)n.negate();
  const col=new T.Color(tint);
  for(const p of points){
    model.positions.push(...p);model.normals.push(n.x,n.y,n.z);
    model.colours.push(col.r,col.g,col.b);
  }
  const u=uvStart+uvWidth;
  model.uv.push(uvStart,0,u,0,u,1,uvStart,1);
  for(const i of flip?[0,2,1,0,3,2]:[0,1,2,0,2,3])model.triangles.push(base+i);
}

function rod(m,tint,a,b,r){
  const [dx,dy,dz]=b.map((v,i)=>v-a[i]);
  m.metal.add(m.bar,tint,a[0]+dx/2,a[1]+dy/2,a[2]+dz/2,r,Math.hypot(dx,dy,dz),r,
    Math.atan2(dz,dy),0,-Math.atan2(dx,Math.hypot(dy,dz)));
}

// One repeating cutout for all of the balustrades. The handrails, posts
// and gilt collars are solid so their silhouette holds up from above.
function scrollwork(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const c=canvas.getContext('2d');
  c.lineCap='round';c.lineJoin='round';
  c.strokeStyle='#382d29';c.lineWidth=11;
  c.beginPath();c.moveTo(128,0);c.lineTo(128,256);c.stroke();
  for(const s of sides){
    c.save();c.translate(128,0);c.scale(s,1);
    c.beginPath();c.moveTo(86,0);c.lineTo(86,256);
    c.moveTo(127,5);c.bezierCurveTo(4,54,6,100,39,101);
    c.bezierCurveTo(71,102,57,54,41,83);
    c.moveTo(128,250);c.bezierCurveTo(6,221,1,142,40,142);
    c.bezierCurveTo(64,142,55,181,39,165);c.stroke();c.restore();
  }
  c.lineWidth=10;c.strokeStyle='#d69e4c';
  c.beginPath();c.moveTo(128,52);c.lineTo(182,128);c.lineTo(128,198);c.lineTo(74,128);c.closePath();c.stroke();
  c.beginPath();c.arc(128,128,14,0,Math.PI*2);c.fillStyle='#e7b65e';c.fill();
  const map=new T.CanvasTexture(canvas);map.wrapS=T.RepeatWrapping;
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return new T.MeshStandardMaterial({map,alphaTest:.34,side:T.DoubleSide,roughness:.64});
}

function newel(m,p,large){
  const [x,y,z]=p,spacing=large?.21:.66;
  if(m.posts.some(q=>Math.hypot(x-q[0],y-q[1],z-q[2])<spacing))return;
  m.posts.push(p);
  const r=large?.135:.062;
  m.metal.add(m.bar,iron,x,y+.55,z,r,1.1,r);
  for(const dy of [.13,.97])m.metal.add(m.bar,brass,x,y+dy,z,r*1.4,.096,r*1.4);
  if(large)m.metal.add(m.flame,gold,x,y+1.175,z,.116,.172,.116);
}

function railing(m,a,b,u=0,v=1){
  const lift=(p,h)=>[p[0],p[1]+h,p[2]];
  const dx=b[0]-a[0],dz=b[2]-a[2];
  face(m.scroll,iron,[lift(a,.12),lift(b,.12),lift(b,1.06),lift(a,1.06)],[-dz,0,dx],v-u,u);
  rod(m,iron,lift(a,.12),lift(b,.12),.042);
  rod(m,brass,lift(a,1.011),lift(b,1.011),.034);
  rod(m,iron,lift(a,1.072),lift(b,1.072),.058);
}

function galleryRail(m,b,phase){
  const {at}=mount(b,m);
  const n=Math.max(1,Math.round(b.w/1.7));
  for(let i=0;i<n;i++){
    const a=at((i/n-.5)*b.w,0,0),end=at(((i+1)/n-.5)*b.w,0,0);
    const next=phase+b.w/n/.77;
    railing(m,a,end,phase,next);phase=next;
    newel(m,a,false);newel(m,end,false);
  }
  return phase;
}

function flight(m,{id,width,points}){
  const grand=['grand','left','right'].includes(id);
  const r=width/2,at=(p,u,y=p.y)=>[p.x+p.nx*u,y,p.z+p.nz*u];
  const phase=[0,0];
  const bands=[[-r,r,stone],[-r*.68,r*.68,claret]];
  for(const s of sides)bands.push([s*r*.598,s*r*.623,gold],[s*r*.546,s*r*.554,brass]);
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],back=[a.x-b.x,0,a.z-b.z];
    const stride=Math.hypot(...back);
    for(const [u,v,tint] of grand?bands:bands.slice(0,1)){
      const layer=tint===stone?0:tint===claret?.009:.016;
      const y=b.y+layer;
      const front=(k,alt)=>[a.x+k*a.nx+layer*back[0]/stride,alt,a.z+k*a.nz+layer*back[2]/stride];
      const model=layer?m.trim:m.stone;
      face(model,tint,[front(u,y),front(v,y),at(b,v,y),at(b,u,y)],up);
      face(model,layer?tint:0xc1ab91,[front(u,a.y),front(v,a.y),front(v,y),front(u,y)],back);
    }
    for(const s of sides){
      const u=s*r;
      face(m.stone,ivory,[at(a,u,0),at(b,u,0),at(b,u,b.y),at(a,u,b.y)],[s*a.nx,0,s*a.nz]);
      // Follow both curved fascias with cut stone courses. Use a separate
      // edge offset per moulding instead of laying decals on the side wall.
      const p=at(a,u),q=at(b,u);
      if(grand&&a.y>.28){
        for(const [lo,hi,depth,color] of [[.03,.29,.012,0xbd9a71],[.07,.095,.018,gold],[.25,.28,.018,walnut]]){
          const start=at(a,u+s*depth,Math.max(0,a.y-lo)),end=at(b,u+s*depth,Math.max(0,b.y-lo));
          const bottom=at(b,u+s*depth,Math.max(0,b.y-hi));
          if(end[1]>0)face(m.trim,color,[start,end,bottom,at(a,u+s*depth,Math.max(0,a.y-hi))],[s*a.nx,0,s*a.nz]);
        }
      }
      const side=+(s>0),next=phase[side]+Math.hypot(p[0]-q[0],p[2]-q[2])/.74;
      railing(m,p,q,phase[side],next);phase[side]=next;
      if(i%3===1)newel(m,p,i===1);
      if(id==='grand'&&i===1)candle(m,p[0],p[1]+1.321,p[2]);
      if(i===points.length-1)newel(m,q,true);
    }
  }
  const end=points.at(-1),prev=points.at(-2);
  // Stop just below the floor slab to avoid overlapping its exposed edge.
  const top=end.y===UPPER?UPPER-.24:end.y;
  face(m.stone,ivory,[at(end,-r,0),at(end,r,0),at(end,r,top),at(end,-r,top)],[end.x-prev.x,0,end.z-prev.z]);
}

function balconies(m){
  for(const b of ROUTES)flight(m,b);
  let phase=0;
  for(const b of RAILS)phase=galleryRail(m,b,phase);
  const {x,z,w,d,h}=LANDING;
  m.stone.box(stone,x,h/2,z,w,h,d);
  m.trim.box(claret,x,h+.006,z,w-.08,.012,d-.08);
  for(const s of sides){
    m.trim.box(gold,x,h+.016,z+s*(d/2-.235),w-.43,.006,.046);
    m.trim.box(gold,x+s*(w/2-.235),h+.016,z,.046,.006,d-.51);
  }
  m.metal.add(m.ring,gold,x,h+.019,z,.88,.88,.108,half);
}

function candle(m,x,y,z){
  m.metal.add(m.socket,brass,x,y,z,.068,.075,.068);
  m.trim.add(m.socket,0xffdda4,x,y+.13,z,.043,.21,.043);
  m.lit.add(m.flame,0xffe5ad,x,y+.294,z,.037,.093,.037);
  m.halos.push([x,y+.291,z]);
}

// Brass hoop with suspended arms. Bottoms remain well above a standing
// player. Ceiling anchor and candle positions are in world coordinates.
function chandelier(m,x,z,y){
  const top=y?9:UPPER-.24,r=.73,h=y+(y?3.06:2.75),dy=top-h;
  m.metal.tube(iron,x,top-.11,z,.206,.224,.206);
  m.metal.tube(iron,x,h+dy/2,z,.04,dy,.04);
  m.metal.tube(brass,x,h+.07,z,.1,.34,.1);
  m.metal.add(m.ring,iron,x,h,z,r,r,r,half);
  m.metal.add(m.ring,brass,x,h+.042,z,r,r,r*.58,half);
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,dx=Math.sin(a)*r,dz=Math.cos(a)*r;
    if(i%2===0){
      const up=dy*.72,angle=Math.atan2(up,r);
      const rx=i%4?half:dz>0?angle:Math.PI-angle;
      const ry=i%4?Math.sign(dx)*(half-angle):0;
      m.metal.box(iron,x+dx*.5,h+up*.5,z+dz*.5,.022,.024,Math.hypot(r,up),rx,ry);
    }
    candle(m,x+dx,h+.051,z+dz);
  }
  m.lamps.push([x,z,y]);
}

// Two linked candle rings hang from the glass dome. Open centres preserve
// the sightline between opposite ends of the second-floor gallery.
function crown(m){
  const x=64.6,z=30;
  rod(m,iron,[x,8.4,z],[x,13.42,z],.086);
  for(const [h,r,n] of [[7.36,2.05,16],[8.57,1.24,12]]){
    m.metal.add(m.ring,iron,x,h,z,r,r,1.28,half);
    m.metal.add(m.ring,brass,x,h+.135,z,r+.032,r+.032,.85,half);
    m.metal.add(m.ring,brass,x,h-.11,z,r-.06,r-.06,.54,half);
    const spot=(i,radius,dy)=>[x+Math.sin(i*2*Math.PI/n)*radius,h+dy,z+Math.cos(i*2*Math.PI/n)*radius];
    for(let i=0;i<n;i++){
      if(i%2===0)rod(m,brass,spot(i,r,0),spot(i,.068,2.24),.032);
      rod(m,brass,spot(i,r,0),spot(i,r+.32,.19),.046);
      candle(m,...spot(i,r+.31,.21));
      const low=spot(i+.5,r*.95,-.39);
      rod(m,brass,spot(i,r,-.08),low,.018);
      rod(m,brass,low,spot(i+1,r,-.08),.018);
      m.trim.add(m.flame,0xffedcd,...low,.066,.162,.066);
    }
  }
  // Warm bounce on the central marble landing and its curved stringers.
  m.lamps.push([x,z,UPPER],[LANDING.x,LANDING.z,0]);
}

function batch(scene,geo,material,name,solid=false){
  const mesh=new T.Mesh(geo,material);
  mesh.name='雾杉堡 · '+name;
  mesh.matrixAutoUpdate=false;
  mesh.castShadow=mesh.receiveShadow=solid;
  scene.add(mesh);
  return mesh;
}

// Restrict floor spill to the solid parts of each storey.
function candlelight(scene,m){
  const p=[],uv=[],idx=[];
  for(const [x,z,y] of m.lamps){
    const r=3.24;
    for(let u=-3;u<3;u++)for(let v=-3;v<3;v++){
      const corners=[[u,v],[u,v+1],[u+1,v+1],[u+1,v]];
      if(corners.some(([i,j])=>!(y?upperAt:inKeep)(x+i*r/3,z+j*r/3)))continue;
      const base=p.length/3;
      for(const [i,j] of corners){
        p.push(x+i*r/3,y+.026,z+j*r/3);uv.push(i/3,j/3);
      }
      idx.push(base,base+1,base+2,base,base+2,base+3);
    }
  }
  const floorCount=idx.length;
  for(const [x,y,z] of m.halos){
    const base=p.length/3;
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      p.push(x,y,z);uv.push(u,v);
    }
    idx.push(base,base+1,base+2,base,base+2,base+3);
  }
  const g=new T.BufferGeometry();
  g.setIndex(idx);
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.addGroup(0,floorCount,0);g.addGroup(floorCount,idx.length-floorCount,1);
  const materials=[false,true].map(halo=>new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    defines:halo?{LANTERN:1}:{},
    vertexShader:`
      varying vec2 coord;
      varying float fade;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        #ifdef LANTERN
          v.xy+=uv*.37;
        #endif
        fade=1.-smoothstep(18.,49.,-v.z);
        coord=uv;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying vec2 coord;
      varying float fade;
      void main(){
        float strength=max(0.,1.-length(coord));
        #ifdef LANTERN
          float light=.64*strength*strength*strength;
        #else
          float light=.137*strength*strength;
        #endif
        gl_FragColor=vec4(1.,.5,.16,fade*light);
      }`,
  }));
  batch(scene,g,materials,'烛晕与地面余光').layers.set(1);
}

// The opaque lancets on the west and south walls imply sunlight that the
// shadow map cannot admit. Bake the leadwork and projected object silhouettes
// once into one small atlas. Only two triangles per pane reach the renderer.
function tracery(scene,sun,windows){
  const dx=-sun.x/sun.y,dz=sun.z/sun.y;
  const atlas=document.createElement('canvas'),pane=document.createElement('canvas');
  const cols=8,rows=5,w=128,h=224;
  atlas.width=w*cols;atlas.height=h*rows;
  pane.width=w;pane.height=h;
  const c=pane.getContext('2d'),a=atlas.getContext('2d');
  const light=c.createLinearGradient(0,0,0,h);
  light.addColorStop(0,'#ffca7496');light.addColorStop(.5,'#ffe0a5c8');light.addColorStop(1,'#ffd28477');
  c.beginPath();c.moveTo(12,211);c.lineTo(12,100);
  c.quadraticCurveTo(12,51,64,21);c.quadraticCurveTo(116,51,116,100);
  c.lineTo(116,211);c.closePath();c.fillStyle=light;c.fill();
  c.globalCompositeOperation='destination-out';
  c.strokeStyle='#0006';c.lineWidth=1;c.beginPath();
  for(let i=-128;i<384;i+=24){
    c.moveTo(0,i);c.lineTo(128,i+128);c.moveTo(128,i);c.lineTo(0,i+128);
  }
  c.stroke();
  c.strokeStyle='#000d';c.lineWidth=6;c.beginPath();
  for(const x of [38,90]){
    c.moveTo(x-24,214);c.lineTo(x-24,113);
    c.quadraticCurveTo(x-24,84,x,69);c.quadraticCurveTo(x+24,84,x+24,113);
    c.lineTo(x+24,214);
  }
  c.stroke();c.beginPath();c.arc(64,56,16,0,Math.PI*2);c.stroke();
  for(const y of [123,174])c.clearRect(4,y,120,4);
  const p=[],uv=[],index=[];
  const blockers=[...PARTITIONS,...FURNITURE,...RAILS];
  for(const win of windows){
    const {x,z,w:span,h:rise,y,yaw,level}=win;
    const c=Math.cos(yaw),s=Math.sin(yaw),det=s*dx-c*dz;
    if(det>-.23||p.length/12>=cols*rows)continue;
    const sill=y-level-rise/2;
    function point(u,v){
      const height=sill+v*rise,offset=(u-.5)*span;
      return [x+c*offset+dx*height,z-s*offset-dz*height];
    }
    // Omit projections that might bridge the two levels of the atrium.
    if(level&&[0,.25,.5,.75,1].some(u=>[0,.25,.5,.75,1].some(v=>!upperAt(...point(u,v)))))continue;
    const base=p.length/3,cell=base/4,col=cell%cols,row=Math.floor(cell/cols);
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
      const [px,pz]=point(u,v);
      p.push(px,level+.018,pz);
      uv.push((col+u)/cols,1-(row+1-v)/rows);
    }
    index.push(base,base+1,base+2,base,base+2,base+3);
    a.save();a.translate(col*w,row*h);
    a.beginPath();a.rect(0,0,w,h);a.clip();
    a.drawImage(pane,0,0);
    a.globalCompositeOperation='destination-out';
    // Invert the projection to erase each oriented object's shadow from
    // its pane in the atlas. No extra shadow lights or per-frame raycasts.
    function project([px,pz],alt){
      const height=(s*(px-x)+c*(pz-z))/det;
      const across=c*(px-x-dx*height)-s*(pz-z+dz*height);
      a.lineTo((across/span+.5)*w,(1-(height+alt-sill)/rise)*h);
    }
    for(const b of blockers){
      const low=Math.max(0,b.y-level),high=Math.min(sill+rise,b.y+b.h-level);
      if(low>=high||Math.hypot(x-b.x,z-b.z)>6+(b.w+b.d)/2)continue;
      const cb=Math.cos(b.yaw||0),sb=Math.sin(b.yaw||0);
      const corners=[[-1,-1],[-1,1],[1,1],[1,-1]].map(([u,v])=>[
        b.x+(cb*u*b.w+sb*v*b.d)/2,b.z+(-sb*u*b.w+cb*v*b.d)/2]);
      a.beginPath();
      for(const corner of corners)project(corner,low);
      a.closePath();a.fill();
      for(let j=0;j<4;j++){
        const l=corners[j],r=corners[(j+1)%4];
        a.beginPath();project(l,low);project(r,low);project(r,high);project(l,high);a.closePath();a.fill();
      }
    }
    a.restore();
  }
  if(!p.length)return;
  const g=new T.BufferGeometry();g.setIndex(index);
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const map=new T.CanvasTexture(atlas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;
  batch(scene,g,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,opacity:.43,
    toneMapped:false,blending:T.AdditiveBlending}),'西南窗投影').layers.set(1);
}

export function buildInterior(scene,m,sun){
  let state=281;
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const groups=['stone','wood','metal','trim','art','lit'];
  const parts=Object.fromEntries(groups.map(id=>[id,new Model()]));
  parts.ring=new T.TorusGeometry(1,.063,4,24);
  parts.bar=new T.CylinderGeometry(1,1,1,5,1,true);
  parts.posts=[];parts.scroll=new Model();
  parts.socket=new T.CylinderGeometry(.94,1,1,5);
  parts.flame=new T.OctahedronGeometry(1);
  parts.halos=[];parts.lamps=[];
  for(const [i,b] of PARTITIONS.entries())wall(parts,b,i);
  for(const b of EXTERIOR)for(const y of [0,UPPER]){
    if(b.y<=y&&b.y+b.h>=y+1&&b.w>.2)wall(parts,{...b,y},0,true);
  }
  for(const [i,b] of FURNITURE.entries())furnish(parts,b,i);
  balconies(parts);
  crown(parts);
  for(const y of [0,UPPER]){
    for(const [x,z] of [[68.25,11.25],[60,46],[80.5,27.75],[53.8,11],[48.5,44.75],[70,41.5],[75.5,18]]){
      if(inKeep(x,z)&&upperAt(x,z))chandelier(parts,x,z,y);
    }
  }
  batch(scene,parts.scroll.geometry(),scrollwork(),'锻铁卷花').receiveShadow=true;
  parts.bar.dispose();
  parts.ring.dispose();parts.flame.dispose();parts.socket.dispose();
  const art=new T.MeshStandardMaterial({vertexColors:true,map:gallery(random),roughness:.88});
  const bins=[0,UPPER].map(y=>Array.from({length:Math.ceil(KEEP.x2)+1},(_,i)=>
    parts.lamps.filter(([x,,base])=>y===base&&Math.abs(x-i)<7)));
  for(const key of groups){
    const g=parts[key].geometry();
    const {color:c,position:p,normal:n,uv}=g.attributes;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      if(key==='wood'||key==='stone'){
        const floor=Math.abs(n.getY(i))>.62;
        uv.setXY(i,!floor&&Math.abs(n.getX(i))>.62?z:x,floor?z:y);
      }
      if(key==='lit')continue;
      let glow=0;
      const neighbors=bins[+(y>=UPPER)][Math.floor(x)]||[];
      for(const lamp of neighbors){
        const k=1-((x-lamp[0])**2+(z-lamp[1])**2+(y-lamp[2]-2.9)**2)/35;
        if(k>0)glow+=k*k;
      }
      const shade=y<.15||y>=UPPER&&y<UPPER+.15?.62:1;
      c.setXYZ(i,c.getX(i)*(1.12+glow*1.39)*shade,c.getY(i)*(1.02+glow*.69)*shade,
        c.getZ(i)*(.93+glow*.17)*shade);
    }
    batch(scene,g,key==='art'?art:m[key],'大礼堂 '+key,key!=='lit');
  }
  candlelight(scene,parts);
  if(m.windows?.length)tracery(scene,sun,m.windows);
}
