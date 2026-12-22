// Static midway scenery. All small fittings, bulbs and ride parts go into
// the same three batches as the buildings. No moving scenery or per-bulb lights.
const T=globalThis.THREE,pi=Math.PI,tau=2*pi;
const cream=0xffe5b5,brass=0xd89d46,rose=0xa62948,slate=0x224251,teal=0x16737a;
const wood=0x7e4128,ink=0x132b34,mint=0x89f5ec,honey=0xffce75;

function beam(batch,color,[x,y,z],[a,b,c],thickness){
  const u=a-x,v=b-y,w=c-z,len=Math.hypot(u,v,w);
  batch.box(color,(x+a)/2,(y+b)/2,(z+c)/2,thickness,len,thickness,
    Math.atan2(w,v),0,-Math.asin(u/len));
}

// A wheel, a timber pier and distant breakwaters give bearings from either level.
function waterfront({body,metal,glow}){
  const wheel=(a,r,offset=0)=>[103+offset,19+Math.sin(a)*r,17+Math.cos(a)*r];
  for(const side of [-1,1]){
    for(const dz of [-11,11]){
      beam(metal,slate,[103+side*4,-1,17+dz],[103+side*1.2,19,17],.81);
      beam(glow,mint,[103+side*4.44,-1,17+dz],[103+side*1.62,19,17],.094);
    }
    for(let j=0;j<56;j++){
      const a=tau*j/56,b=tau*(j+1)/56;
      const edge=(angle,r)=>wheel(angle,r,1.35*side);
      beam(metal,cream,edge(a,16),edge(b,16),.23);
      beam(metal,teal,edge(a,14.5),edge(b,14.5),.16);
      beam(metal,cream,edge(a,16),edge(b,14.5),.09);
      // Leave a small joint between the coloured lamps on the wheel rim.
      beam(glow,j%8<4?honey:mint,wheel(a+.0008,15.97,1.48*side),wheel(b-.0008,15.97,1.48*side),.11);
      if(j%2===0)beam(metal,brass,edge(a,14.5),edge(a+.1,1.9),.095);
    }
    metal.tube(brass,103+side*1.48,19,17,2.1,.72,2.1,0,0,pi/2);
    glow.tube(honey,103+side*1.86,19,17,1.5,.14,1.5,0,0,pi/2);
  }
  for(let j=0;j<14;j++){
    const [x,y,z]=wheel(j*tau/14,16);
    const paint=[rose,teal,0xe88430,cream][j%4];
    metal.box(ink,x,y,z,2.9,.15,.19);
    body.box(paint,x,y-1.39,z,2.49,.8,2.02);
    metal.box(ink,x,y-.66,z,2.45,.77,1.95);
    body.box(paint,x,y-.27,z,2.61,.19,2.17);
    for(const dx of [-1,1])for(const dz of [-1,1])
      metal.box(cream,x+dx*1.2,y-.66,z+dz*.92,.11,.84,.08);
  }
  body.box(0x254f61,49,-2.37,29,270,.2,240);
  for(let j=0;j<72;j++){
    const x=55+89*Math.cos(j*1.343),z=25+76*Math.sin(j*1.343);
    const h=3+(j*13%16);
    body.box(0x35465c,x,h/2-3,z,6,h,6);
    for(let n=0;n<3;n++)if(h>9)glow.box(0xb78a65,x,h-6-n*1.3,z,6.1,.28,6.1);
  }
  for(let j=0;j<22;j++){
    const x=5*j;
    metal.box(wood,x,-.89,64,.4,4,.4);
    body.box(wood,x,-.12,65,5,.48,3.6);
    if(j%4===0){
      glow.box(honey,x,1.28,64,.35,.63,.35);
      metal.box(slate,x,1.64,64,.48,.12,.48);
    }
    for(let k=0;k<4;k++)body.box(0x53818a,x+Math.cos(3*j+k)*7,-2.24,
      60+2.5*k+Math.sin(j*1.66+k),2.6,.023,.1,0,.2*Math.cos(j),0);
  }
}

function coaster({body,metal,glow}){
  const track=new T.CatmullRomCurve3([
    [-5,5,-10],[6,13,-12],[19,8,-8],[38,22,-6],[56,8,-7],
    [69,9,-7],[87,19,-10],[97,15,-15],[91,8,-21],[68,16,-21],
    [45,10,-19],[25,5,-22],[6,18,-23],[-6,16,-18],
  ].map(p=>new T.Vector3(...p)),true);
  function cross(t,side){
    const p=track.getPointAt(t),v=track.getTangentAt(t),f=side/Math.hypot(v.x,v.z);
    return [p.x-v.z*f,p.y,p.z+v.x*f];
  }
  const n=176;
  for(let j=0;j<n;j++){
    const u=j/n,a=cross(u,-1.2),b=cross(u,1.2),p=cross(u,0);
    beam(metal,slate,a,b,.165);
    for(const s of [-1,1])beam(metal,rose,cross(u,s),cross((j+1)/n,s),.25);
    if(j%3===0){
      for(const [x,y,z] of [a,b]){
        beam(metal,teal,[x,-3,z],[x,y,z],.21);
        beam(metal,teal,[x,y-2.1,z],p,.15);
      }
      if(j<n-3)beam(metal,teal,[a[0],0,a[2]],cross((j+3)/n,-1.2),.125);
    }
    glow.box(honey,p[0],p[1]-.04,p[2],.31,.22,.28);
  }
  for(let i=0;i<4;i++){
    const u=.316+.008*i,[x,y,z]=cross(u,0),v=track.getTangentAt(u);
    const yaw=Math.atan2(-v.z,v.x);
    body.box(0xdd8d34,x,y+.44,z,1.73,.85,1.96,0,yaw);
    body.box(rose,x,y+1,z,1.2,.44,1.86,0,yaw);
    metal.box(ink,x,y+1.28,z,.35,.54,1.68,0,yaw);
  }
}

function carousel({body,metal,glow}){
  const x=37,z=28;
  const drum=(batch,tint,r,bottom,height,top=r)=>{
    const geo=new T.CylinderGeometry(top,r,height,32);
    batch.add(geo,tint,x,bottom+height/2,z,1,1,1);
    geo.dispose();
  };
  drum(body,wood,6.04,0,.82);
  drum(metal,brass,6.09,.64,.13);
  drum(body,rose,3.57,.82,3.7);
  drum(metal,brass,3.6,.86,.18);
  drum(body,rose,6.25,4.52,.45);
  drum(metal,brass,6.29,4.91,.12);
  drum(metal,brass,.75,7.56,.43,.3);
  metal.tube(brass,x,8.82,z,.038,2.4,.038);
  body.box(rose,x+1,9.54,z,2,.93,.064);
  const petal=new T.CylinderGeometry(.6,6.25,2.6,2,1,true,0,tau/24);
  for(let i=0;i<24;i++){
    const a=tau*i/24,s=Math.sin(a),c=Math.cos(a);
    body.add(petal,i%2?cream:rose,x,6.31,z,1,1,1,0,a);
    const at=(r,y,t=0)=>[x+r*s+t*c,y,z+r*c-t*s];
    body.box(i%2?teal:slate,...at(3.56,2.73),.83,2.84,.088,0,a);
    metal.box(brass,...at(3.59,2.73,.435),.06,3.54,.18,0,a);
    glow.box(honey,...at(6.26,4.72),1.22,.077,.07,0,a);
    glow.box(honey,...at(6.25,4.65,.737),.14,.14,.14,0,a);
    beam(metal,brass,at(6.27,5.04),at(.57,7.68),.057);
    if(i%2)continue;
    // Saddled horses stand on alternating heights around the mirror drum.
    const r=4.95,y=2.05+.22*Math.cos(i*pi/2),coat=i%6?cream:0xa65e39;
    metal.tube(brass,...at(r,2.64),.049,3.69,.049);
    body.ball(coat,...at(r,y),.88,.35,.335,0,a);
    body.ball(rose,...at(r,y+.19,-.1),.46,.23,.365,0,a);
    beam(body,coat,at(r,y,.51),at(r,y+.7,.77),.37);
    body.ball(coat,...at(r,y+.66,.93),.4,.23,.2,0,a);
    for(const side of [-1,1]){
      body.box(wood,...at(r+.17*side,y+.73,.91),.062,.06,.054);
      for(const end of [-1,1]){
        const t=end*.59,h=y-.58+.14*side;
        const knee=at(r+.18*side,h,t+.2*end);
        beam(body,coat,at(r+.18*side,y,t),knee,.145);
        beam(body,coat,knee,at(r+.18*side,h-.27,t),.102);
        body.box(wood,...at(r+.18*side,h-.27,t),.18,.12,.14,0,a);
      }
    }
  }
  petal.dispose();
}

// Build facing elements in the same local coordinates as their colliders.
function furnish({body,metal,glow,sign},b,index){
  const {x,y,z,w,d,h,c,s,yaw,kind}=b;
  const pos=(u,v,t)=>[x+c*u+s*t,y+v,z-s*u+c*t];
  const box=(model,color,u,v,t,W,H,D)=>model.box(color,...pos(u,v,t),W,H,D,0,yaw);
  const panel=(side,text,bg,fg='#fff2c9')=>{
    sign(text,...pos(0,h*.55,side*(d/2+.085)),w*.88,h*.67,yaw+(side<0?pi:0),bg,fg);
  };
  const tint=[rose,teal,0x29537b,0xb95929][index%4];
  if(kind==='stall'){
    box(body,tint,0,1.43,0,w,2.86,d);
    box(body,cream,0,1.02,0,w+.13,.15,d+.18);
    box(body,wood,0,.14,0,w+.06,.19,d+.07);
    for(const side of [-1,1]){
      box(metal,ink,0,1.78,side*(d/2+.02),w-.22,1.28,.055);
      box(glow,honey,0,2.37,side*(d/2+.06),w-.29,.045,.052);
      for(let n=0;n<6;n++){
        box(body,n%2?brass:cream,(n-2.5)*(w-.68)/6,1.32,side*(d/2+.07),.19,.39,.08);
      }
    }
    const n=Math.round(w/.38)|1;
    for(let j=0;j<n;j++){
      const u=(w+.38)*((j+.5)/n-.5);
      box(body,j%2?cream:tint,u,2.83,0,(w+.38)/n,.44,d+.49);
    }
    sign(['星糖铺','棉花糖','纪念照','冰沙屋'][index%4],...pos(0,1.89,d/2+.09),w*.72,.57,yaw);
  }else if(kind==='board'){
    box(metal,slate,0,h/2,0,w,h,d);
    box(metal,brass,0,h-.08,0,w+.05,.09,d+.07);
    for(const side of [-1,1]){
      box(glow,side===1?honey:mint,0,.38,side*(d/2+.04),w*.69,.034,.042);
      const captions=['月 湾 之 星','WHALE SHOW','海 岸 奇 遇','MOON BAY'];
      panel(side,captions[index%4],index%2?'#832542':'#12475d');
    }
  }else if(kind==='planter'){
    box(body,0x7b503a,0,.47,0,w,.94,d);
    box(metal,slate,0,.78,0,w+.025,.15,d+.03);
    box(body,cream,0,.97,0,w+.05,.18,d+.06);
    box(body,0x332923,0,1.067,0,w-.17,.036,d-.16);
    for(let i=0;i<16;i++){
      const u=(w-.43)*((i%8)/7-.5),v=i<8?.17:-.18;
      beam(body,i%2?0x365944:0x537c45,pos(u,1.05,v),pos(u+.2*Math.sin(i),1.32+.15*Math.cos(i),1.93*v),.165);
      if(i%3===0)body.box(index%2?0xe8924c:0xc14555,...pos(u,1.45,v),.2,.14,.2,0,yaw+i);
    }
  }else if(kind==='booth'){
    // End the wall inside the roof trim, below the balcony rail.
    box(body,tint,0,(h-.16)/2,0,w,h-.16,d);
    for(const side of [-1,1]){
      box(body,ink,0,h*.56,side*(d/2+.015),w-.35,h*.53,.05);
      box(body,slate,side*(w/2+.015),h*.56,0,.05,h*.53,d-.4);
      for(let j=0;j<w-1;j++){
        box(metal,brass,j+1-w/2,h*.56,side*(d/2+.05),.063,h*.54,.07);
      }
    }
    box(metal,cream,0,h*.25,0,w+.12,.19,d+.14);
    box(metal,slate,0,h-.17,0,w+.24,.3,d+.21);
    box(glow,honey,0,h-.33,0,w+.19,.046,d+.18);
  }else if(kind==='arch'){
    // The plinth closes the base and the teal post owns the entire top face.
    box(body,teal,0,(h+.5)/2,0,w,h-.5,d);
    for(const side of [-1,1])box(metal,brass,side*(w/2-.11),h/2,0,.105,h-.16,d+.065);
    box(body,slate,0,.27,0,w+.04,.54,d+.12);
    box(metal,brass,0,h-.42,0,w+.03,.12,d+.12);
  }else if(kind==='float'){
    box(body,rose,0,.91,0,w,1.36,d);
    box(metal,brass,0,1.46,0,w+.13,.12,d+.13);
    box(body,teal,0,2.43,0,w-.1,1.65,d-.31);
    for(const side of [-1,1]){
      for(let j=0;j<5;j++)metal.tube(ink,...pos((j-2)*1.9,.5,side*1.37),.5,.26,.5,pi/2);
      sign('月 湾 巡 游   ·   MOON BAY',...pos(0,2.35,side*1.43),7.41,1.1,yaw+(side<0?pi:0),'#135a65');
    }
    for(let j=-5;j<=5;j++){
      // The lighting bridge passes above the float. Fit the scalloped
      // garland entirely beneath its soffit, including along the stem.
      const r=.36-.1*Math.abs(j%2),v=3.41+.1*Math.cos(j*.58);
      body.ball(j%2?0xc9455e:brass,...pos(j*.89,v,0),.56,r,.53);
      glow.box(honey,...pos(j*.89,1.49,1.61),.13,.12,.11);
    }
  }else if(kind==='whale'){
    box(body,slate,0,1.72,0,w,3.44,d);
    box(metal,brass,0,.31,0,w+.11,.13,d+.13);
    box(glow,mint,0,3.3,0,w+.12,.12,d+.09);
    for(const side of [-1,1])panel(side,'鲸 口 剧 场','#094c70');
    // Whale marquee stands on the overhanging balcony roof. A sign
    // bracket on the seaward side keeps the playable gallery clear.
    const mast=pos(0,0,0);
    for(const dx of [-1,1]){
      metal.box(slate,mast[0]+dx,6.07,39.06,.12,3.75,.11);
    }
    const at=(u,v,t)=>[mast[0]+u,v+4.01,39.06+t];
    body.ball(teal,...at(-.6,4,0),2.27,1.16,1.26);
    body.ball(cream,...at(-.96,3.59,0),1.91,.68,1.13);
    for(const side of [-1,1]){
      body.ball(ink,...at(-1.47,4.14,side*1.14),.14,.14,.14);
      beam(body,teal,at(1.7,4.64,0),at(2.25,5.1,side*.78),.4);
    }
    beam(body,teal,at(.28,3.91,0),at(1.89,4.77,0),.66);
  }
}

export function decorate(ctx){
  waterfront(ctx);
  coaster(ctx);
  carousel(ctx);
  ctx.map.blocks.forEach((b,index)=>{if(b.custom&&b.kind!=='carousel')furnish(ctx,b,index)});
}
