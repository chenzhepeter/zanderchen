// Opaque or cut-out printed details share a single atlas. All placements are
// flush to existing walls, desks or floors, with no extra collision objects.
import { UPPER, PROPS } from './tower.js';
const T=globalThis.THREE;
const W=288,H=384,pad=8,tileW=W+2*pad,tileH=H+2*pad;

function artwork(){
  const sheet=document.createElement('canvas');
  sheet.width=tileW*3;sheet.height=tileH*3;
  const ctx=sheet.getContext('2d');
  const box=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h);};
  const text=(s,x,y,size,color)=>{
    ctx.fillStyle=color;ctx.font='bold '+size+'px system-ui,sans-serif';
    ctx.fillText(s,x,y,W-x-15);
  };
  const white='#f4f2ea',amber='#eab66c',mint='#7cdbb8',ink='#19333b';
  function cell(i,color){
    // Gutters keep neighbouring text and high-contrast cutouts apart in mips.
    ctx.setTransform(1,0,0,1,i%3*tileW+pad,Math.floor(i/3)*tileH+pad);
    if(color)box(-pad,-pad,tileW,tileH,color);
  }
  function plan(color){
    for(const [x,y,w,h] of [[0,0,225,5],[0,131,225,5],[0,0,5,132],[220,0,5,132],
      [78,0,5,53],[78,82,5,51],[144,0,5,54],[144,82,5,50],[100,42,28,52],
      [0,37,48,4],[0,102,43,4],[179,28,42,4],[169,96,54,4],[50,0,4,22]]){
      box(31+x,106+y,w,h,color);
    }
  }
  cell(0,ink);
  box(6,6,W-12,H-12,'#314c55');box(10,10,W-20,H-20,'#193039');
  text('恒屿中心',26,49,24,white);text('HENGYU   /   DIRECTORY',27,76,14,amber);
  plan('#859faa');
  box(43,185,14,14,amber);
  for(const [i,name] of ['1F     大厅    /    Lobby','1F     办公    /    Offices','2F     连桥    /    Skybridge'].entries()){
    text(name,29,279+i*31,15,white);
    box(30,287+i*31,221,1,'#67808a');
  }
  cell(1,'#cecaba');
  const sky=ctx.createLinearGradient(0,0,0,H);
  sky.addColorStop(0,'#2c555f');sky.addColorStop(.7,'#e9c998');
  box(8,8,W-16,H-16,sky);
  ctx.fillStyle='#f0b25b';ctx.beginPath();ctx.arc(182,131,72,0,Math.PI*2);ctx.fill();
  for(let i=0;i<15;i++){
    const y=125+Math.sin(i*1.37)*47+(i*73)%118;
    box(9+i*18,y,18,H-y-9,i%2===0?'#11313c':'#1f444e');
    for(let k=y+9;k<300;k+=8)box(12+i*18,k,9,1,'#55808a');
  }
  box(9,281,W-18,94,ink);text('城 市 之 上',25,322,25,white);text('ABOVE  /  THE CITY',26,353,14,amber);
  cell(2,white);
  box(0,0,W,65,'#227d67');text('紧急疏散图',24,43,26,white);text('EVACUATION PLAN',29,89,15,ink);
  plan('#577177');
  box(44,169,151,8,'#46a977');box(188,155,29,36,'#229976');text('→',192,179,20,white);
  box(38,163,18,18,'#d77853');
  for(let i=0;i<5;i++)box(30,276+i*12,209-i*7,3,'#809392');
  box(0,352,W,32,'#227d67');text('EMERGENCY EXIT    →',24,372,13,white);
  for(const i of [3,4]){
    cell(i,i===3?'#e2e6df':'#ece6d7');
    text(i===3?'HENGYU    GROUP':'QUARTERLY REPORT',21,41,17,ink);
    box(21,56,W-42,3,'#3d858e');
    for(let k=0;k<19;k++){
      const y=78+14*k;
      if(i===3||k>7)box(21,y,171+k*29%70,4,'#798385');
      else box(27+k*29,166-k*9,18,15+k*9,k>5?'#b3814b':'#36818f');
    }
    box(20,356,49,5,ink);
  }
  for(const [i,num] of [[5,'01'],[8,'02']]){
    cell(i);
    const c='#6c7779';
    for(const x of [18,264])box(x,20,5,344,c);
    text('↑',103,132,113,c);text(num,65,275,132,c);
    text('H E N G Y U',74,328,24,c);
  }
  cell(6,'#23303a');
  for(let j=0;j<10;j++){
    const y=5+j*38;
    box(3,y,282,34,'#0e1a22');
    for(let x=12;x<209;x+=9)box(x,y+6,4,21,'#2f404a');
    box(222,y+6,24,6,'#718490');box(256,y+9,6,6,j===4?amber:mint);
    box(256,y+20,6,6,j%3?mint:'#476879');
  }
  cell(7);
  for(const y of [45,283])for(let x=8;x<276;x+=26){
    ctx.save();ctx.translate(x,y);ctx.transform(1,0,.4,1,0,0);
    box(0,0,11,42,'#e6c16d');ctx.restore();
  }
  text('LOADING',32,176,46,'#ebdebc');text('装  卸  区',59,236,35,'#ebdebc');
  const map=new T.CanvasTexture(sheet);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map;
}

export function wayfinding(scene){
  const p=[],n=[],uv=[],index=[];
  function print(i,x,y,z,w,h,yaw=0,flat=false){
    const c=Math.cos(yaw),s=Math.sin(yaw),k=p.length/3;
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
      const a=(u-.5)*w,b=(v-.5)*h;
      if(flat){p.push(x+c*a-s*b,y,z-s*a-c*b);n.push(0,1,0);}
      else{p.push(x+c*a,y+b,z-s*a);n.push(s,0,c);}
      uv.push((i%3+(pad+u*W)/tileW)/3,1-(Math.floor(i/3)+(pad+(1-v)*H)/tileH)/3);
    }
    index.push(k,k+1,k+2,k,k+2,k+3);
  }
  for(const [x,i] of [[-23.55,0],[-15.7,1],[15.4,2],[23.8,1]]){
    print(i,x,1.51,19.152,.86,1.16);
    print((i+2)%3,x,1.51,18.848,.72,.98,Math.PI);
  }
  for(const s of [-1,1]){
    for(const [z,i] of [[18.2,1],[7.3,0],[-6.7,2],[-21.6,1]]){
      print(i,s*12.848,1.41,z,1.03,1.39,-s*Math.PI/2);
    }
  }
  print(1,-12.848,5.71,16.4,1.04,1.39,Math.PI/2);
  print(0,-12.848,5.71,-4.5,.89,1.21,Math.PI/2);
  print(5,0,.009,20.8,1.55,2.24,0,true);
  print(8,0,UPPER+.021,21.2,1.55,2.24,0,true);
  print(7,21,.021,-28,2.48,1.6,0,true);
  for(const [i,b] of PROPS.entries()){
    const {kind,x,y,z,w,h,d}=b;
    if(kind==='server'){
      for(let j=0;j<3;j++)for(const side of [-1,1]){
        print(6,x+side*w*.519,y+h*.51,z+(j-1)*d*.32,d*.31,h*.946,side*Math.PI/2);
      }
    }
    if(kind!=='desk'&&kind!=='table'&&kind!=='shelf')continue;
    if(kind!=='shelf')print(3+i%2,x+w*.15,y+h*.78+.005,z-d*.25,.21,.30,.23*Math.sin(i),true);
    for(let j=0;j<2+i%4;j++){
      const angle=i*76+j*2.11;
      const px=x+Math.sin(angle)*w*.34,pz=z+d*.5+.62+Math.cos(angle)*.35;
      print(3+j%2,px,y+(Math.abs(px)>15.1||y===UPPER?.021:.009)+j*.002,pz,.216,.304,angle,true);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(n,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(index);
  const map=artwork();
  const mat=new T.MeshStandardMaterial({map,alphaTest:.48,roughness:.83,emissiveMap:map,emissive:0x555555});
  const mesh=new T.Mesh(geometry,mat);mesh.receiveShadow=true;
  scene.add(mesh);
}

// A sky reflection and a grazing edge for the window layers. These surfaces
// often stack across the whole atrium. Avoid running the full opaque lighting
// and environment lookup for every layer of the glass.
export function glazing(color,opacity,map=null){
  const mat=new T.MeshBasicMaterial({color,map,transparent:true,opacity,depthWrite:false});
  mat.onBeforeCompile=shader=>{
    const varyings='varying vec3 panelEye, panelNormal;\n';
    shader.vertexShader=varyings+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      panelEye=-mvPosition.xyz;
      panelNormal=normalize(normalMatrix*normal);
    `);
    shader.fragmentShader=varyings+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 eye=normalize(panelEye);
      float edge=1.-clamp(abs(dot(eye,panelNormal)),0.,1.);
      float sheen=edge*edge*edge;
      vec3 reflection=reflect(-eye,panelNormal);
      float sky=smoothstep(-.35,.6,dot(reflection,viewMatrix[1].xyz));
      vec3 tint=mix(vec3(.15,.23,.27),vec3(.56,.73,.82),sky);
      outgoingLight=mix(outgoingLight*.72,tint,.24+.52*sheen);
      diffuseColor.a*=.89+.56*sheen;
      #include <opaque_fragment>
    `);
  };
  return mat;
}

export function safetyGlass(rail=false){
  const sheet=document.createElement('canvas');
  sheet.width=128;sheet.height=256;
  const ctx=sheet.getContext('2d');
  const g=ctx.createLinearGradient(0,0,0,256);
  g.addColorStop(0,'rgba(136,191,212,.53)');
  g.addColorStop(.65,'rgba(137,190,209,.33)');
  g.addColorStop(1,'rgba(158,190,200,.60)');
  ctx.fillStyle=g;ctx.fillRect(0,0,128,256);
  // A softly tinted edge catches the thickness of the laminate. Keep the
  // centre clear and attach every marking to the breakable pane itself.
  const edge=ctx.createLinearGradient(0,0,128,0);
  edge.addColorStop(0,'rgba(73,130,144,.69)');
  edge.addColorStop(.05,'rgba(90,145,160,0)');
  edge.addColorStop(.95,'rgba(90,145,160,0)');
  edge.addColorStop(1,'rgba(83,143,156,.65)');
  ctx.fillStyle=edge;ctx.fillRect(0,0,128,256);
  ctx.fillStyle='rgba(212,238,232,.78)';
  if(rail){
    ctx.fillRect(0,17,128,4);ctx.fillRect(0,23,128,2);
  }else{
    ctx.fillRect(0,168,128,2);ctx.fillRect(0,178,128,1);
    for(let x=5;x<128;x+=13)ctx.fillRect(x,172,5,4);
  }
  const map=new T.CanvasTexture(sheet);map.colorSpace=T.SRGBColorSpace;
  const mat=glazing(0xffffff,rail?.42:.51,map);
  mat.userData.unitUV=true;
  return mat;
}
