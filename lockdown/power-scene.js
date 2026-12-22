// Grey Cape industrial museum. Static parts share the district batches.
const T=globalThis.THREE,pi=Math.PI;
const steel=0x526778,ink=0x162732,silver=0xb6c0c1,rust=0x9e4931,ochre=0xd48b27,
  yellow=0xffba42,ice=0xbceaff,amber=0xffbf61,navy=0x264157;
const barrel=new T.CylinderGeometry(1,1,1,28).rotateZ(pi/2);

function exhibit({body,metal,glow,sign},b){
  const {x,y,z,yaw=0,w,d,h}=b,c=Math.cos(yaw),s=Math.sin(yaw);
  const at=(a,k,t)=>[x+c*a+s*t,y+k,z-s*a+c*t];
  const box=(m,color,a,k,t,l,height,depth)=>m.box(color,...at(a,k,t),l,height,depth,0,yaw);
  const drum=(color,a,k,t,l,r)=>metal.add(barrel,color,...at(a,k,t),l,r,r,0,yaw);
  if(b.kind==='turbine'){
    box(body,0x687581,0,1,0,w,2,d);
    box(metal,ink,0,2.13,0,w+.13,.26,d+.13);
    box(metal,steel,0,2.32,0,w,.26,d);
    for(const dir of [-1,1]){
      for(let j=-10;j<=10;j+=2){
        box(metal,navy,j,.91,dir*d/2,.94,1.74,.22);
        box(metal,ochre,j,1.67,dir*(d/2+.13),.96,.12,.045);
      }
      for(let j=-8;j<=8;j+=4)box(glow,amber,j+1,2.1,dir*(d/2+.08),1.62,.061,.04);
      box(metal,ochre,dir*(w/2+.01),1.64,0,.08,.21,d-.14);
      sign(x<50?'01   /   TURBINE':'02   /   TURBINE',...at(dir*(w/2+.06),1,0),3.9,.82,yaw+dir*pi/2);
    }
  }else if(b.kind==='housing'){
    drum(ink,0,1.04,0,21.5,1.02);
    for(let i=0;i<6;i++){
      const r=1.53+.21*Math.min(i,4),u=(i-2.5)*3.18;
      drum(i%2?0x577d87:0x466a74,u,1.04,0,3.16,r);
      drum(ink,u-1.39,1.04,0,.27,r+.13);
      drum(silver,u-1.45,1.04,0,.075,r+.16);
      for(let n=0;n<12;n++){
        const a=n*pi/12;
        drum(silver,u-1.22,1.04+r*Math.sin(a),r*Math.cos(a),.16,.061);
      }
    }
    for(const dir of [-1,1]){
      drum(rust,0,.46,dir*3,19.7,.29);
      drum(silver,0,.71,dir*3.47,18,.135);
      for(let j=-9;j<=9;j+=3)drum(ink,j,.46,dir*3,.18,.36);
      drum(ochre,dir*9.71,1.04,0,.19,1.4);
      drum(steel,dir*10.2,1.04,0,.72,.82);
    }
  }else if(b.kind==='rotor'){
    const r=w*.47;
    metal.tube(steel,x,.29,z,r*1.06,.58,r*1.06);
    metal.tube(ink,x,.68,z,r*1.018,.28,r*1.018);
    metal.tube(silver,x,1.83,z,r*.42,3.38,r*.42);
    for(let j=0;j<30;j++){
      const a=j*pi/15;
      // Keep neighbouring blades apart at the roots on the smaller rotors.
      metal.box(j%3?0x768a90:steel,x+r*.68*Math.cos(a),1.96,z-r*.68*Math.sin(a),r*.65,2.45,r*.05,0,a+.42);
    }
    metal.tube(ochre,x,3.22,z,r,.17,r);
    metal.tube(ink,x,3.37,z,r*.3,.26,r*.3);
  }else if(b.kind==='tram'){
    // The roof and skirt project past the shell on the end faces too.
    box(body,ink,0,1.85,0,w-.14,3.07,d-.14);
    box(metal,rust,0,1.26,0,w,1.6,d);
    box(metal,0xc2b69e,0,3.48,0,w,.72,d);
    for(const dir of [-1,1]){
      const edge=dir*d/2;
      box(metal,yellow,0,1.86,edge,w-.1,.18,.06);
      for(let i=-4;i<=4;i++){
        const a=i*1.5;
        box(metal,steel,a,2.58,edge,1.38,1.17,.04);
        box(metal,i===-3?0x805539:0x233c4d,a,2.57,edge+dir*.021,1.2,1.01,.04);
        box(metal,ink,a,2.78,edge+dir*.047,1.23,.051,.016);
        if(i%4===0)box(glow,amber,a,2.99,edge+dir*.063,1.03,.045,.025);
      }
      for(const j of [-5,-3,3,5])metal.add(barrel,ink,...at(j,.39,edge-dir*.18),.24,.38,.38,0,pi/2);
      sign('G C   ·   1 9 6 8',...at(0,1.2,edge+dir*.03),3.1,.51,dir<0?pi:0,'#793825','#ffde93');
    }
  }else if(b.kind==='cabinet'){
    box(metal,ink,0,h/2-.012,0,w,h+.024,d);
    const n=Math.max(1,Math.floor(w/.85));
    for(const dir of [-1,1]){
      for(let j=0;j<n;j++){
        const a=w*((j+.5)/n-.5),v=dir*(d/2+.01);
        box(metal,steel,a,h*.5,v,w/n-.046,h-.13,.04);
        for(let k=0;k<4;k++)box(metal,ink,a,h*.25-k*.049,v+dir*.03,w/n*.67,.023,.03);
        box(metal,ochre,a,h*.75,v+dir*.03,w/n*.52,.13,.03);
      }
      box(metal,ochre,dir*w*.5,h*.8,0,.05,.13,d-.12);
    }
  }else if(b.kind==='frame'){
    metal.box(steel,x,h/2,z,.68,h,1.12);
    for(const side of [-1,1])metal.box(navy,x+side*.445,h/2,z,.21,h,1.16);
    metal.box(ochre,x,1.34,z,1.22,.32,1.23);
  }
}

function stacks({body,glow}){
  // Cooling towers on the other side of the river, beyond the hall glazing.
  for(const [x,z] of [[27,-22],[59,-28],[119,11],[127,44]]){
    const sections=[[0,12],[6,10],[14,7.8],[23,6.25],[29,6.1],[35,6.6],[37,7]];
    const geometry=new T.LatheGeometry(sections.map(([h,r])=>new T.Vector2(r,h)),36);
    body.add(geometry,0x82919e,x,-6,z,1,1,1);
    body.tube(rust,x,30,z,7,.76,7);
    for(let j=0;j<7;j++)glow.ball(0xff6744,x+7*Math.cos(j*.898),30.45,z+7*Math.sin(j*.898),.15,.22,.15);
  }
}

export function decorate(ctx){
  const {map,metal,body,glow,sign}=ctx;
  for(const b of map.blocks)if(b.custom)exhibit(ctx,b);
  stacks(ctx);
  // Ribbed soffits and paired work lights beneath the visitor galleries.
  // Leave stair cuts clear and keep the centre of each path unobstructed.
  for(let x=6;x<105;x+=4){
    for(let z=9;z<53;z+=4){
      if(![-1.95,0,1.95].every(dx=>map.upperAt(x+dx,z)))continue;
      metal.box(navy,x,3.865,z,3.98,.25,.18);
      if((x+z)%8===3){
        metal.box(ink,x,3.71,z,2.4,.12,.38);
        for(const s of [-1,1])glow.box(x<56?ice:amber,x,3.64,z+s*.08,2.18,.04,.065);
      }
    }
  }
  // Painted section numbers and guard strips on both faces of the partitions.
  for(const b of map.blocks){
    if(b.kind!=='wall'||b.w<3||b.d>1||b.h<3)continue;
    const yaw=b.yaw??0,c=Math.cos(yaw),s=Math.sin(yaw);
    for(const side of [-1,1]){
      const offset=side*(b.d/2+.021);
      metal.box(ochre,b.x+s*offset,b.y+1.19,b.z+c*offset,b.w-.04,.16,.05,0,yaw);
      metal.box(steel,b.x+s*offset,b.y+.44,b.z+c*offset,b.w-.04,.4,.05,0,yaw);
      sign(b.x<56?'01   /   WEST':'02   /   EAST',b.x+s*offset,b.y+2.17,b.z+c*offset,2.26,.52,
        yaw+(side<0?pi:0),'#213746','#fdbe55');
    }
  }
  // Broken clerestories, sawtooth trusses and three long roof lights.
  for(let x=0;x<=108;x+=6){
    metal.box(steel,x,14.45,30,.31,.9,60);
    metal.box(ink,x,13.15,30,.16,.15,60);
    // Narrow pins alternate with wider gussets at the truss joints.
    for(let k=0;k<15;k++)metal.box(steel,x,13.82,2+k*4,k%2?.14:.11,.13,4.22,(k%2?1:-1)*.325);
    for(const z of [.45,59.55]){
      metal.box(ink,x,10.33,z,.25,9.47,.38);
      for(let j=0;j<4;j++)metal.box(steel,x,6.25+j*2.1,z,6,.13,.16);
      for(let j=0;j<4;j++)metal.box(steel,x,1.16+j*.84,z,5.94,.06,.07);
    }
    for(const z of [9,30,51]){
      metal.box(ink,x,12.78,z,3.5,.32,.61);
      glow.box(x%12?amber:ice,x,12.61,z,3.28,.086,.48);
    }
  }
  for(const z of [5,55]){
    metal.box(ochre,54,10.8,z,108,.55,.62);
    metal.box(ink,54,11.32,z,108,.49,.35);
    for(let i=0;i<3;i++)metal.add(barrel,i===2?rust:steel,54,7.1+i*.67,z,108,.25,.25);
  }
  for(const x of [37,74]){
    metal.box(ink,x,10.69,30,2.54,.1,50);
    metal.box(ochre,x,11.47,30,2.44,1.43,49.8);
    for(const dir of [-1,1]){
      metal.box(yellow,x+dir*1.22,10.78,30,.15,.1,49.56);
      sign('灰 岬    /    '+(x===37?'01':'02')+'    ·    80 t',x+dir*1.244,11.47,30,7.4,1.1,dir*pi/2);
    }
    for(const dir of [-1,1])metal.box(ink,x+dir*.4,9,30,.042,3.6,.042);
    metal.box(ochre,x,7.33,30,1.3,.72,1.3);
    metal.add(new T.TorusGeometry(.38,.094,6,18,pi*1.65),ink,x,6.75,30,1,1,1,0,pi/2,pi*.55);
  }
  for(const z of [7.7,9.9])metal.box(steel,53,.03,z,53,.1,.095);
  for(let x=27;x<80;x+=1.25)body.box(0x493731,x,.01,8.8,.24,.048,3.1);
  for(const z of [5.6,12.1,54])for(let x=2;x<106;x+=2.2)
    body.box(ochre,x,.004,z,1.54,.028,.145);
  for(const r of map.DOORWAYS)for(const s of [-1,1])
    sign(r.y?'行车桥   /   CRANE':'展厅   /   HALL',r.x+s*.23,r.y+3.47,r.z,3.05,.6,s*pi/2);
  for(const [x,z,name] of [[18,8,'机车展廊'],[73,24.6,'叶轮展座'],[61,53,'南灯廊']]){
    metal.box(ink,x,7.5,z,5.4,1.22,.13);
    for(const s of [-1,1]){
      metal.box(steel,x+s*2.16,11.8,z,.05,7.6,.05);
      sign(name+'   /   0'+(z===8?'1':z===53?'3':'2'),x,7.5,z+s*.08,5.25,1.1,s>0?0:pi);
    }
  }
}
