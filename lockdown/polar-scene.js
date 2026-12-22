// Antarctic field station. Terrain, equipment and buildings are baked into the
// district batches. The same oriented footprints drive the models and cover.
import { groundHeight, lakeRadius } from './polar-terrain.js';
import { decorateStation } from './polar-station-scene.js';
import { decoratePerches } from './polar-perches-scene.js';
const T=globalThis.THREE,pi=Math.PI,tau=2*pi;
const snow=0xebf5ff,ceramic=0xd1dfeb,slate=0x405772,ink=0x1a2c3c,steel=0x778ca1;
const glass=0x28516b,blue=0x1979ac,red=0xd43624,amber=0xff9e1f,lamp=0xffdf9a;
const sides=[-1,1];
function randomStream(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

// A wind-scoured periodic height field. Normal and colour share the same
// ridges, without a separate layer of transparent blowing snow over the view.
export function snowMaterial(){
  const n=384,heights=new Float32Array(n*n),rand=randomStream(3512);
  const shade=new Uint8Array(n*n*4),normal=new Uint8Array(n*n*4);
  for(let i=0;i<n*n;i++){
    const x=tau*(i%n)/n,z=tau*Math.floor(i/n)/n;
    const wave=z*5-x+1.5*Math.cos(x+z)+.5*Math.sin(x*3-z);
    const crust=Math.pow(.5+.5*Math.cos(wave),4);
    const h=crust+.2*Math.sin(3*wave+Math.sin(5*x))+.43*Math.sin(x+2*z)+.72*(rand()-.5);
    heights[i]=h;
    const c=Math.min(255,Math.round(222+16*h+rand()*11));
    shade.set([c,c+Math.min(255-c,3),c+Math.min(255-c,8),255],i*4);
  }
  for(let i=0;i<n*n;i++){
    const col=i%n,base=i-col;
    const u=heights[base+(col+n-1)%n]-heights[base+(col+1)%n];
    const v=heights[(i+n*n-n)%(n*n)]-heights[(i+n)%(n*n)];
    normal.set([128+u*47,128+v*47,250,255],i*4);
  }
  function tile(bytes){
    const t=new T.DataTexture(bytes,n,n);
    t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;
    t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;
    t.generateMipmaps=t.needsUpdate=true;
    return t;
  }
  const m=new T.MeshStandardMaterial({map:tile(shade),normalMap:tile(normal),roughness:.87});
  m.normalScale.setScalar(.53);m.userData.meters=10.2;
  return m;
}

// Fade the snow to blue ice on the lake and glacier. The airframe has a
// gouge behind it and parallel snowcat ruts wind across the outpost.
export function snowTint(tint,x,z){
  const lake=lakeRadius(x,z)+Math.sin(x*1.1-z*.87)*.045+.023*Math.sin(z*3.4+x*2.2);
  if(lake<1.12){
    const value=Math.min(1,(1.12-lake)*3.33);
    tint.r*=1-.86*value;tint.g*=1-.54*value;tint.b*=1-.29*value;
  }else if(x>=32&&x<=48&&z>=54&&z<=62){
    tint.setHex(0x868e97);
    const windows=Math.pow(Math.max(0,Math.cos((x-40)*.785)),2)*Math.max(0,1-Math.abs(z-58)*.21);
    tint.r+=.29*windows;tint.g+=.17*windows;tint.b+=.07*windows;
  }else if(z>87&&Math.abs(x-96)<35){
    const stripe=Math.abs(z-101-3*Math.sin(x*.31)-Math.cos(x*.76));
    const ice=Math.max(0,1-stripe/8)*Math.min(1,(35-Math.abs(x-96))/8);
    tint.r*=1-ice*.82;tint.g*=1-ice*.41;tint.b*=1-ice*.12;
  }else{
    const lane=63+7*Math.sin(x*.099)+2*Math.sin(x*.24);
    const rut=Math.abs(Math.abs(z-lane)-1.35);
    const tracks=Math.max(0,1-rut/1.24)*Math.max(0,1-Math.abs(x-40)/40);
    const gouge=Math.max(0,1-Math.abs(z-45-(x-145)*.29)/3)*Math.max(0,1-Math.abs(x-140)/14);
    tint.multiplyScalar(1-.39*tracks-.54*gouge);
  }
}

function beam(model,tint,[x,y,z],[a,b,c],size){
  const u=a-x,v=b-y,w=c-z,len=Math.hypot(u,v,w);
  model.box(tint,(x+a)/2,(y+b)/2,(z+c)/2,size,len,size,Math.atan2(w,v),0,-Math.asin(u/len));
}

function triangles(model,points,color){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.computeVertexNormals();
  model.add(g,color,0,0,0,1,1,1);
}

// Continue each edge of the collision field past the last route marker so a
// summit never ends in a floating cliff. Sample one vertex per terrain cell.
function skyline({body,metal,glow,map}){
  const rand=randomStream(292301),n=264;
  const {x2:w,z2:d}=map.BOUNDS;
  const skirts=[];
  for(const [x,z,dx,dz,count] of [[0,0,1,0,w],[w,0,0,1,d],[w,d,-1,0,w],[0,d,0,-1,d]]){
    let previous;
    for(let i=0;i<=count;i++){
      const u=x+dx*i,v=z+dz*i,h=groundHeight(u,v);
      const start=[u,h,v],end=[w*.5+(u-w*.5)*1.45,-1,d*.5+(v-d*.5)*1.45];
      if(previous)skirts.push(...previous[0],...start,...end,...previous[0],...end,...previous[1]);
      previous=[start,end];
      if(i%12===5){
        const a=u+dz*.3,b=v-dx*.3;
        metal.box(red,a,h+1,b,.114,2.18,.114);
        for(const y of [1.32,1.76])metal.box(ceramic,a,h+y,b,.127,.228,.127);
        glow.box(lamp,a,h+2.1,b,.14,.104,.14);
      }
    }
  }
  triangles(body,skirts,snow);
  for(const layer of [0,1]){
    const ring=[],faces=[[],[],[],[]];
    for(let i=0;i<n;i++){
      const a=tau*i/n;
      const peak=Math.pow(.5+.5*Math.sin(a*7+layer)*Math.cos(a*2),2);
      const shoulder=Math.pow(.5+.5*Math.cos(a*17+layer*7),2);
      const height=layer?16+34*peak+7*shoulder+rand()*5:2+4*peak+4*shoulder+rand()*1.5;
      const row=[];
      for(let j=0;j<=8;j++){
        const b=a+.012*(rand()-.5)+.016*Math.sin(j*.58+a*16);
        const rise=layer*25+j*2.72+rand()*2;
        row.push([w/2+(134+rise)*Math.cos(b),-4+(height+4)*j/8+rand()*(layer?2:.6),d/2+(88+rise)*Math.sin(b)]);
      }
      ring.push(row);
    }
    for(let i=0;i<n;i++)for(let j=0;j<8;j++){
      const a=ring[i],b=ring[(i+1)%n];
      const rock=layer&&j>1&&j<7&&Math.cos(i*.47)+rand()>j*.43-1.03;
      faces[(rock?0:2)+i%2].push(...a[j],...b[j],...b[j+1]);
      faces[(rock?0:2)+(i+1)%2].push(...a[j],...b[j+1],...a[j+1]);
    }
    const colors=[0x617996,0x495f74,0xd4e6f6,snow];
    faces.forEach((points,i)=>triangles(body,points,colors[i]));
  }
  body.box(0xe8f5ff,w/2,-1.24,d/2,390,.4,318);
  // The end of the glacier follows the south route. Its tall, tilted
  // silhouettes make C recognisable across the station from the ridge.
  for(let j=0;j<20;j++){
    const x=46+j*5.25+rand()*2,core=1-Math.abs(x-96)/55;
    bank({body},{kind:'ice',x,z:d+12+rand()*7,y:0,w:5+rand()*6,d:5+rand()*5,
      h:2+(5+10*rand())*core,yaw:rand()-.5},rand,true);
  }
}

// Build props in their local frame. The positive X axis points to the cab.
function local({x,y,z,yaw=0}){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  return (u,v,t)=>[x+c*u+s*t,y+v,z-s*u+c*t];
}

// The radome is assembled from individually inset geodesic panels. All seams
// are solid backing rather than wireframe lines, so they filter at a distance.
function radar({body,metal,glow,sign},{x,y,z,w,d,h}){
  const r=Math.min(w,d)*.5,base=h-1.56*r;
  body.box(red,x,y+base*.5,z,w,base,d);
  const drum=new T.CylinderGeometry(1,1,1,32);
  for(const [height,radius,tint] of [[-.12,.995,ink],[.15,.92,steel],[.42,.89,ink]])
    metal.add(drum,tint,x,y+base+height,z,r*radius,.26,r*radius);
  for(let i=0;i<4;i++){
    const yaw=pi*i/2,at=local({x,y,z,yaw});
    metal.box(ink,...at(0,base*.51,r+.015),w*.91,1.36,.09,0,yaw);
    sign('B    风脊雷达   /   RADAR',...at(0,base*.51,r+.07),4.36,.98,yaw,'#142938');
    for(const side of sides){
      metal.box(steel,...at(side*(r-.25),base/2,r+.02),.19,base-.04,.14,0,yaw);
      for(let k=0;k<4;k++)
        glow.box(k?lamp:0xff5d2a,...at(side*(r-1.2+.14*k),base*.51,r+.072),.087,.46,.02,0,yaw);
    }
  }
  const shell=new T.IcosahedronGeometry(1,3),points=shell.attributes.position;
  metal.add(shell,steel,x,y+h-r,z,r,r,r);
  const faces=[[],[],[]];
  for(let i=0;i<points.count;i+=3){
    const tri=[0,1,2].map(k=>new T.Vector3().fromBufferAttribute(points,i+k));
    const mid=new T.Vector3().add(tri[0]).add(tri[1]).add(tri[2]).multiplyScalar(1/3);
    const group=i%17===0?1:i%13===0?2:0;
    for(const p of tri){
      p.lerp(mid,.055).multiplyScalar(r+.012);
      faces[group].push(x+p.x,y+h-r+p.y,z+p.z);
    }
  }
  faces.forEach((f,i)=>triangles(body,f,[snow,ceramic,0xc8dcec][i]));
}

function mast({body,metal,glow},{x,y,z,w,h,d}){
  const base=Math.min(2.2,h*.3);
  body.box(red,x,y+base*.5,z,w,base,d);
  for(const at of [.09,.73,.96])metal.box(ink,x,y+base*at,z,w+.04,.13,d+.04);
  glow.box(lamp,x,y+base*.81,z,w+.03,.035,d+.03);
  for(let i=0;i<4;i++){
    const leg=(k,t)=>{
      const angle=pi*(.25+.5*k),width=(.58-.45*t)*Math.min(w,d);
      return [x+width*Math.cos(angle),y+base+(h-base)*t,z+width*Math.sin(angle)];
    };
    for(let j=0;j<6;j++){
      const a=j/6,b=(j+1)/6;
      beam(metal,j%2?snow:red,leg(i,a),leg(i,b),.102);
      beam(metal,steel,leg(i,a),leg(i+1,b),.062);
      beam(metal,slate,leg(i,b),leg(i+1,b),.048);
    }
  }
  const top=y+h;
  // Cross-arm weather probes, anemometer cups and a red obstruction light.
  metal.box(ink,x,top-.4,z,3.32,.086,.086);
  metal.tube(steel,x,top,z,.057,1.45,.057);
  glow.ball(0xff441d,x,top+.68,z,.142,.205,.142);
  for(const s of sides){
    metal.tube(steel,x+s*1.53,top,z,.052,.89,.052);
    for(let j=0;j<3;j++){
      const a=tau*j/3,point=[x+1.53*s+Math.cos(a)*.4,top+.32,z+Math.sin(a)*.4];
      beam(metal,ink,[x+1.53*s,top+.32,z],point,.047);
      metal.ball(snow,...point,.14,.124,.12);
    }
  }
}

// Three silhouettes use the same oriented collision hulls. The toe of each
// section follows the actual ground to avoid floating rocks across slopes.
function bank({body},b,rand,distant=false){
  const at=local(b),ice=b.kind==='ice',rock=b.kind==='rock';
  const colours=ice?[0x2e7896,0x418fa9,0x53b3d4,0x83cee4,0xb0e5f8,snow]
    :rock?[0x303c48,0x405160,0x55636f,0x647580,0xc5d7e2,snow]
    :[0xb1cada,0xbdd7e9,0xd3e6f8,0xdbebf9,snow,0xf5fcff];
  const faces=colours.map(()=>[]),rings=[];
  const lean=distant?(rand()-.5)*b.h*.68:0;
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]];
  for(let i=0;i<4;i++){
    const [u,v]=corners[i],[p,q]=corners[(i+1)%4];
    const count=Math.max(3,Math.ceil((i%2?b.d:b.w)/1.2));
    for(let k=0;k<count;k++){
      const t=k?(k+.41*(rand()-.5))/count:0;
      const x=(u+(p-u)*t)*b.w*.5,z=(v+(q-v)*t)*b.d*.5;
      const [wx,,wz]=at(x,0,z),base=distant?-2:Math.min(groundHeight(wx,wz)-b.y-.27,b.h-.54);
      const crown=b.h-(distant?rand()*b.h*.28:ice?.08+rand()*.24:.04+rand()*.14);
      const cut=base+(crown-base)*(.23+rand()*.34),cut2=crown-(crown-cut)*(.06+.22*rand());
      const curve=k?1:ice?.98:.91,offset=()=>(rand()-.5)*(ice?.16:.32);
      const middle=ice?.99:.94,upper=distant?.65:ice?.91:.69;
      rings.push([at(x*curve*1.04,base,z*curve*1.04),
        at(x*curve+offset()+lean*.28,cut,z*curve+offset()),
        at(x*curve*middle+offset()+lean*.86,cut2,z*curve*middle+offset()),
        at(x*curve*upper+lean,crown,z*curve*upper)]);
    }
  }
  rings.forEach((a,i)=>{
    const v=rings[(i+1)%rings.length];
    for(let k=0;k<3;k++){
      const shade=k*2+(rand()>.5?1:0);
      faces[shade].push(...a[k],...a[k+1],...v[k+1],...a[k],...v[k+1],...v[k]);
    }
    faces[5].push(...v[3],...a[3],...at(lean,b.h,0));
  });
  faces.forEach((points,i)=>triangles(body,points,colours[i]));
}

// Fracture paths and white pressure seams on the level part of the ice lake.
function stressCracks({body},rand){
  const light=[],dark=[];
  function trace(x,z,angle,length,wide){
    for(let i=0;i<length;i++){
      angle+=(rand()-.5)*.68;
      const c=Math.cos(angle),s=Math.sin(angle);
      const size=.46+rand();
      const nx=x+c*size,nz=z+s*size;
      if(lakeRadius(nx,nz)>.91)break;
      if(Math.abs(x-92)<8.1&&Math.abs(z-58)<7.1){x=nx;z=nz;continue;}
      const w=wide*(1-i/length);
      const a=[x,.51,z],b=[nx,.51,nz];
      const side=(p,t)=>[p[0]-s*t,p[1],p[2]+c*t];
      light.push(...a,...side(a,w),...b,...side(a,w),...side(b,w*.83),...b);
      // Fractures cross one another. Keep the white ridge above the dark seam.
      a[1]=b[1]=.502;
      dark.push(...a,...b,...side(a,-w*.65),...side(a,-w*.65),...b,...side(b,-w*.35));
      if(wide>.04&&rand()<.24)trace(nx,nz,angle+1.24,4,.029);
      x=nx;z=nz;
    }
  }
  for(let i=0;i<13;i++)trace(92+13*(rand()-.5),58+16*(rand()-.5),tau*rand(),16,.054+.071*rand());
  triangles(body,light,0xa5ddec);triangles(body,dark,0x4f96b5);
}

function crawler({body,metal,glow,sign},b){
  const {w,h,d,yaw}=b,at=local(b),paint=b.z>56?red:amber;
  const box=(m,c,u,v,t,W,H,D)=>m.box(c,...at(u,v,t),W,H,D,0,yaw);
  box(metal,ink,0,.61,0,w-.22,1.05,d-.16);
  // The dark belt caps the chassis. Keep the paint below its top face.
  box(body,paint,0,1.305,0,w,.4,d-.09);
  box(body,paint,-1.3,2.19,0,w-2.9,1.34,d-.34);
  box(metal,ink,2.55,2.16,0,2.8,1.49,d-.18);
  box(metal,glass,2.57,2.26,0,2.82,1,d-.12);
  box(body,snow,0,h-.12,0,w-.03,.23,d-.04);
  box(metal,ink,3.98,2.17,0,.08,1.33,.14);
  box(metal,slate,4,.89,0,.17,.25,d-.1);
  box(metal,ink,0,1.52,0,w+.04,.11,d+.025);
  for(const side of sides){
    const f=side*d/2;
    box(metal,ink,0,.54,f*.81,w-.12,1,d*.19);
    for(let j=0;j<8;j++){
      const u=(j-3.5)*.94;
      metal.tube(slate,...at(u,.53,f),.392,.08,.392,pi/2,0,-yaw);
      metal.tube(ink,...at(u,.53,f+side*.062),.211,.06,.211,pi/2,0,-yaw);
    }
    for(let j=0;j<18;j++)box(metal,slate,(j-8.5)*.43,.12,f*.81,.11,.24,d*.19+.04);
    for(const u of [1.23,2.46,3.88])box(metal,paint,u,2.25,f, .135,1.28,.14);
    for(const u of [-3.74,-3.06,.67])box(metal,slate,u,2.2,f*.93,.09,1.34,.11);
    for(let j=0;j<5;j++)box(metal,ink,-2.45,1.95+j*.14,f*.925,.78,.064,.09);
    box(glow,lamp,4.03,1.27,f*.76,.078,.19,.51);
    box(glow,0xff6531,-4.03,1.28,f*.79,.078,.16,.26);
    sign('南极科考    '+Math.round(b.x),...at(-.76,2.19,f*.95),2.16,.5,yaw+(side<0?pi:0),'#233f52');
  }
  metal.tube(ink,...at(.55,h,0),.14,.16,.14);
  glow.tube(0xffa310,...at(.55,h+.15,0),.109,.2,.109);
}

// Orient repeated fittings toward the long side of each solid.
function broadside(b){
  return b.d>b.w?{...b,w:b.d,d:b.w,yaw:(b.yaw??0)+pi/2}:b;
}

function freight({body,metal,sign},b){
  const o=broadside(b),{w,h,d,yaw,x}=o,at=local(o);
  const tint=x<92?blue:0xee6626;
  body.box(tint,...at(0,h/2,0),w,h-.46,d-.1,0,yaw);
  for(const y of [.115,h-.115])metal.box(ink,...at(0,y,0),w+.015,.23,d+.014,0,yaw);
  for(const s of sides){
    metal.box(slate,...at(s*(w*.5-.11),h*.5,0),.16,h-.29,d+.03,0,yaw);
    for(const u of sides)metal.box(steel,...at(s*w*.5,h*.5,u*d*.27),.084,h-.51,.088,0,yaw);
  }
  const n=Math.round(w/.43);
  for(let j=1;j<n;j++)body.box(tint,...at(w*(j/n-.5),h*.5,0),.12,h-.54,d,0,yaw);
  for(const s of sides){
    const label=x<92?'越冬补给   /   01':'航空货运   /   09';
    sign(label,...at(0,h*.52,s*(d*.5+.036)),3.61,.74,yaw+(s<0?pi:0),'#1c3442');
  }
}

function moduleBlock({body,metal,glow,sign},b){
  const o=broadside(b),{w,h,d,yaw}=o,at=local(o);
  body.box(red,...at(0,(h+.48-.42)/2,0),w,h-.48-.42,d,0,yaw);
  for(const [v,t,c] of [[.24,.48,ink],[h-.28,.28,slate],[h-.07,.14,ceramic]])
    metal.box(c,...at(0,v,0),w+.035,t,d+.035,0,yaw);
  // Banded inset windows on both facades. Frame surfaces are offset in
  // depth so that far windows and mullions never compete for the same pixel.
  metal.box(ink,...at(0,h*.57,0),w+.05,1.17,d+.05,0,yaw);
  metal.box(glass,...at(0,h*.57,0),w-.62,.91,d+.086,0,yaw);
  const n=Math.ceil(w/1.8);
  for(let j=1;j<n;j++)metal.box(slate,...at(w*(j/n-.5),h*.57,0),.105,1.11,d+.12,0,yaw);
  for(const side of sides){
    metal.box(steel,...at(side*(w*.5-.17),h*.5,0),.09,h-.46,d+.125,0,yaw);
    glow.box(lamp,...at(w*.25,h*.57+.4,side*(d*.5+.06)),1.04,.064,.04,0,yaw);
    sign('野外实验室    LAB',...at(0,.94,side*(d*.5+.039)),3.52,.66,yaw+(side<0?pi:0),'#1e3443');
  }
}

function supply({body,metal},b){
  const {w,h,d,yaw}=b;
  const tint=b.y?(h>1.6?0x385973:0xe18c28):(h>1.6?0x9a5935:0x7b9499);
  const at=local(b);
  body.box(tint,...at(0,h*.5,0),w-.044,h-.32,d-.044,0,yaw);
  for(const t of [.08,h-.08])metal.box(slate,...at(0,t,0),w,.16,d,0,yaw);
  for(const s of sides){
    metal.box(ink,...at(w*.36*s,h*.5,0),.116,h+.021,d+.019,0,yaw);
    metal.box(ceramic,...at(0,h*.71,d*.499*s),.48,.22,.036,0,yaw);
  }
}

// Build the wreck in the four real cover volumes. Rings run along the
// forward axis of the cabin and taper independently at either broken end.
function aircraft({body,metal,glow,sign},b){
  const {w,h,d,yaw,kind}=b,at=local(b);
  const box=(m,c,u,v,t,W,H,D)=>m.box(c,...at(u,v,t),W,H,D,0,yaw);
  if(kind==='engine'){
    const drum=new T.CylinderGeometry(1,1,1,24);
    function cylinder(u,r,l,c){
      metal.add(drum,c,...at(u,h*.43,0),r,l,r,0,yaw,-pi/2);
    }
    cylinder(0,d*.49,w-.3,steel);
    cylinder(0,d*.5,w*.62,red);
    cylinder(w*.5-.14,d*.5,.26,ceramic);
    cylinder(w*.5-.008,d*.44,.035,ink);
    cylinder(-w*.5+.12,d*.42,.23,ink);
    cylinder(w*.5+.016,d*.115,.21,steel);
    const fan=[];
    for(let i=0;i<17;i++){
      const a=tau*i/17;
      const p=(r,t)=>at(w*.5+.032,h*.43+r*Math.sin(a+t),r*Math.cos(a+t));
      fan.push(...p(.2,0),...p(.95,.36),...p(.95,.15));
    }
    triangles(metal,fan,0x687781);
    return;
  }
  if(kind==='wing'){
    const shell=[],top=[],flap=[];
    const left=-w/2,right=w/2,front=-d/2,back=d/2;
    const p=at(left,.68*h,front),q=at(right,h,front);
    const r=at(right-.72,.36*h,back),s=at(left+.1,.1*h,back);
    top.push(...p,...s,...r,...p,...r,...q);
    for(const [a,b] of [[p,q],[q,r],[r,s],[s,p]]){
      const down=v=>[v[0],v[1]-1.32,v[2]];
      shell.push(...a,...b,...down(a),...down(a),...b,...down(b));
    }
    triangles(body,shell,slate);
    triangles(body,top,snow);
    for(const f of [.15,.24,.71,.76,.95]){
      const node=(a,b,t)=>a.map((v,i)=>v+t*(b[i]-v)+(i===1?.027:0));
      const a=node(p,s,f),c=node(p,s,f+.032),e=node(q,r,f),g=node(q,r,f+.032);
      flap.push(...a,...c,...g,...a,...g,...e);
    }
    triangles(metal,flap,0xd64624);
    for(let i=0;i<7;i++)box(metal,ink,.49*i-1.5,.34,front-.025,.1,.62,.09);
    return;
  }
  const tail=kind==='tail';
  const sections=tail?
    [[-.50,.22,.86],[-.36,.26,.85],[-.14,.34,.72],[.26,.47,.47],[.5,.49,.39]]:
    [[-.50,.48,.41],[-.45,.495,.415],[-.32,.5,.42],[.19,.5,.43],[.29,.484,.42],
      [.35,.466,.38],[.42,.37,.33],[.47,.26,.31],[.497,.13,.305],[.505,0,.305]];
  const n=28,rows=sections.map(([u,r,y])=>Array.from({length:n},(_,i)=>{
    const a=tau*i/n;
    return at(w*u,y*4.25+r*d*1.08*Math.sin(a),r*d*Math.cos(a));
  }));
  const faces=[[],[],[],[],[],[],[]];
  for(let j=1;j<rows.length;j++){
    const p=rows[j-1],q=rows[j];
    for(let i=0;i<n;i++){
      const k=(i+1)%n,az=tau*(i+.5)/n;
      const y=Math.sin(az);
      let c=y<-.32?1:y<-.12?2:0;
      if(tail&&j<3||!tail&&(j===2||j>=8))c=2;
      if(y>.87)c=3;
      if(!tail&&(j===5||j===6)&&y>.21&&y<(j===5?.69:.91))c=i%4===0?5:4;
      faces[c].push(...p[i],...q[i],...q[k],...p[i],...q[k],...p[k]);
    }
  }
  for(const j of tail?[0,rows.length-1]:[0]){
    const row=rows[j];
    for(let i=1;i<n-1;i++){
      const [a,c]=j?[i+1,i]:[i,i+1];
      faces[j?6:1].push(...row[0],...row[a],...row[c]);
    }
  }
  faces.forEach((points,i)=>triangles(body,points,[ceramic,slate,red,snow,0x152b42,glass,ink][i]));
  // Exposed longitudinal ribs, emergency hatch and offset tail fin.
  const broken=tail?rows.at(-1):rows[0];
  for(let i=0;i<n;i++){
    beam(metal,steel,broken[i],broken[(i+1)%n],.11);
    if(i%3===0)beam(metal,slate,broken[i],broken[(i+1)%n].map((v,j)=>v+(j===0?(tail?.19:-.19):0)),.055);
  }
  if(tail){
    // Crumpled fairing and a buried axle beneath the raised section.
    body.ball(0xb1c4cd,...at(-1.63,.05,0),2.51,2.3,1.87,0,yaw);
    box(metal,ink,-2.42,.92,0,1.14,1.03,3.28);
    for(const s of sides){
      metal.tube(slate,...at(-2.42,.65,s*1.68),.78,.39,.78,pi/2,0,-yaw);
      metal.tube(steel,...at(-2.42,.65,s*1.9),.27,.12,.27,pi/2,0,-yaw);
    }
    const fin=new T.Shape();
    fin.moveTo(-3.65,3.2);fin.lineTo(-3.79,h);fin.lineTo(-2.04,h-.04);
    fin.lineTo(1.39,3.2);fin.lineTo(1.39,2.52);fin.closePath();
    const tailplane=new T.ExtrudeGeometry(fin,{depth:.25,bevelEnabled:false});
    body.add(tailplane,red,...at(0,0,-.125),1,1,1,0,yaw);
    for(const s of sides){
      box(metal,ceramic,-2.6,5.25,.14*s,2.05,.24,.04);
      sign('D   09',...at(-2.08,4.58,s*.155),2.58,.68,yaw+(s<0?pi:0),'#a0391d');
    }
    glow.ball(0xff5d25,...at(-3.44,h+.05,0),.084,.072,.084);
  }else{
    for(const s of sides){
      const z=d*.5*s;
      for(let j=0;j<8;j++){
        box(metal,ink,j*.84-4.06,2.35,z*.95,.52,.61,.216);
        box(metal,glass,j*.84-4.06,2.35,z,.398,.46,.079);
      }
      box(metal,slate,2.97,1.74,z*.94,1.17,2.26,.279);
      box(body,ceramic,2.97,1.74,z*.995,1.02,2.14,.111);
      box(metal,glass,2.97,2.34,z*1.025,.42,.44,.04);
      sign('极地运输   •   09',...at(-.94,3.04,z*.94),3.88,.56,yaw+(s<0?pi:0),'#17496a');
    }
  }
}

function winterCamp({map,body,metal,glow,sign}){
  const roof=map.blocks.find(b=>b.kind==='roof');
  if(!roof)return;
  const {x,z,w,d}=roof,base=groundHeight(x,z),top=roof.y+roof.h;
  for(const b of map.blocks){
    if(b.kind!=='wall')continue;
    const wall=broadside(b),{w,h,d,yaw}=wall,at=local(wall);
    metal.box(ink,...at(0,.56,0),w-.035,.44,d+.087,0,yaw);
    metal.box(ceramic,...at(0,2.75,0),w-.024,.15,d+.061,0,yaw);
    const n=Math.ceil(w/2.35);
    for(let j=0;j<n;j++){
      const u=w*((j+.5)/n-.5);
      if(j)metal.box(steel,...at(u-w/(2*n),h*.5,0),.074,h-.49,d+.09,0,yaw);
      for(const s of sides){
        const t=s*d*.5;
        const width=w/n-.48;
        metal.box(ink,...at(u,1.86,t),width+.15,1.38,.13,0,yaw);
        metal.box(glass,...at(u,1.86,t+.065*s),width,1.18,.047,0,yaw);
        metal.box(steel,...at(u,1.86,t+.082*s),.043,1.2,.046,0,yaw);
        glow.box(lamp,...at(u,2.37,t+.1*s),width-.15,.071,.033,0,yaw);
        body.box(snow,...at(u,1.22,t+.088*s),width+.17,.058,.19,0,yaw);
      }
    }
  }
  for(const door of map.DOORWAYS){
    const {x,z,y,w,d}=door,yaw=w>d?0:pi/2,at=local({x,y,z,yaw});
    const length=Math.max(w,d),depth=Math.min(w,d);
    for(const s of sides){
      sign('A    越冬营地   /   CAMP',...at(0,3.46,s*(depth*.5+.027)),length-.14,.76,yaw+(s<0?pi:0),'#123343');
      metal.box(ink,...at((length*.5-.015)*s,1.465,0),.145,2.95,depth+.11,0,yaw);
      for(let j=0;j<4;j++)
        body.box(amber,...at((length*.5-.015)*s,.26+.32*j,0),.161,.165,depth+.14,0,yaw);
    }
  }
  for(let i=-2;i<=2;i++){
    const u=x+i*3.14;
    metal.box(slate,u,roof.y-.12,z,.19,.25,d-.3);
    for(const side of sides){
      glow.box(lamp,u,roof.y-.264,z+side*1.83,.176,.045,2.22);
      beam(metal,ink,[u,roof.y-.47,z+side*3.91],[u,base+3.95,z+side*2.7],.089);
    }
  }
  metal.box(ink,x,roof.y+.061,z,w+.038,.15,d+.038);
  for(const side of sides){
    const u=x+(w*.5-.6)*side;
    metal.box(ink,u,top+.22,z,1.14,.45,1.25);
    metal.tube(steel,u,top+.86,z,.29,1.41,.29);
    metal.tube(red,u,top+1.63,z,.39,.16,.39);
    glow.tube(lamp,u,top+1.75,z,.22,.09,.22);
  }
}

// The wind farm silhouettes flank the two camps. The rotor assemblies
// sit outside the playing surface and never hide an objective or a route.
function turbines({body,metal,glow}){
  for(const [x,z,h,a] of [[-18,20,23,.3],[-14,45,18,-.23],[-10,71,15,.8],
    [164,-14,22,-.38],[141,-20,18,.96],[119,-17,16,.02]]){
    const yaw=x<0?1.14:0,at=local({x,y:h,z,yaw});
    const tower=new T.CylinderGeometry(.32,.81,h+1,12);
    body.add(tower,snow,x,(h-1)*.5,z,1,1,1);
    metal.box(ceramic,...at(0,0,-.5),1.33,1.13,3,0,yaw);
    glow.box(0xff6232,...at(0,.64,-1),.2,.26,.2);
    for(let j=0;j<3;j++){
      const angle=a+tau*j/3;
      const point=(r,s)=>at(h*r*Math.sin(angle)+s*Math.cos(angle),h*r*Math.cos(angle)-s*Math.sin(angle),1.13);
      const vertices=[];
      const section=[point(.025,-.08),point(.1,-.43),point(.45,-.08),point(.45,.07),point(.12,.36),point(.03,.08)];
      // The western turbines can be viewed from behind as well as head-on.
      for(let i=1;i<5;i++)vertices.push(...section[0],...section[i+1],...section[i],
        ...section[0],...section[i],...section[i+1]);
      triangles(body,vertices,snow);
      beam(body,red,point(.401,0),point(.45,0),.172);
    }
    body.ball(ceramic,...at(0,0,1.25),.68,.68,.84,0,yaw);
  }
}

// A camera-centred volume with world-anchored flakes. Animate on the GPU and
// fade before wrapping so fast turns never drag the snow across the screen.
function driftingSnow(scene){
  const random=randomStream(620),geometry=new T.BufferGeometry();
  const vertices=new Float32Array(2500*3);
  for(let i=0;i<vertices.length;i++)vertices[i]=random()*(i%3===1?19:54);
  geometry.setAttribute('position',new T.BufferAttribute(vertices,3));
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,uniforms:{clock:{value:0}},
    vertexShader:`
      uniform float clock;
      varying float opacity;
      void main(){
        const vec3 size=vec3(54.,19.,54.);
        vec3 wind=vec3(2.45,-.84,.2)*clock;
        wind.z+=.48*sin(position.y*4.+clock*.91);
        vec3 delta=mod(position+wind-cameraPosition+.5*size,size)-.5*size;
        vec3 p=delta+cameraPosition;
        vec4 mv=viewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(26./max(.1,-mv.z),1.3,4.);
        opacity=.49*(1.-smoothstep(14.,26.,length(delta)))*smoothstep(1.,3.,-mv.z)
          *(1.-smoothstep(7.,9.5,abs(delta.y)));
        if(p.y<6.&&abs(p.x-40.)<8.&&abs(p.z-58.)<4.)opacity=0.;
        if(p.y<8.53&&abs(p.x-92.)<8.&&abs(p.z-58.)<7.)opacity=0.;
      }`,
    fragmentShader:`
      varying float opacity;
      void main(){
        float a=1.-smoothstep(.1,.5,length(gl_PointCoord-.5));
        gl_FragColor=vec4(.94,.99,1.,opacity*a);
      }`
  });
  const flakes=new T.Points(geometry,material);
  flakes.frustumCulled=false;
  scene.add(flakes);
  return (time,reduced,profile)=>{
    flakes.visible=!reduced&&profile.key!=='low';
    material.uniforms.clock.value=time;
  };
}

export function decorate(ctx){
  skyline(ctx);
  winterCamp(ctx);
  decorateStation(ctx);
  decoratePerches(ctx);
  turbines(ctx);
  const rand=randomStream(326);
  stressCracks(ctx,rand);
  for(const b of ctx.map.blocks){
    if(['ice','drift','rock'].includes(b.kind))bank(ctx,b,rand);
    if(['fuselage','tail','wing','engine'].includes(b.kind))aircraft(ctx,b);
    if(b.kind==='crawler')crawler(ctx,b);
    if(b.kind==='radar')radar(ctx,b);
    if(b.kind==='antenna')mast(ctx,b);
    if(b.kind==='module')moduleBlock(ctx,b);
    if(b.kind==='container')freight(ctx,b);
    if(b.kind==='crate')supply(ctx,b);
  }
  return driftingSnow(ctx.scene);
}
