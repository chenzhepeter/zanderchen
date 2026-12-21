// The garden is a landmark from both wards. A single cutout texture contains
// an airy spray of birch leaves, with real tapering trunks and lateral branches.
const T=globalThis.THREE,pi=Math.PI;
function spray(random){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=384;
  const c=canvas.getContext('2d');
  for(let j=0;j<23;j++){
    const a=j*.106-1.18,len=135+random()*162;
    const dx=len*.7*Math.sin(a),dy=-len*Math.cos(a);
    c.strokeStyle='#6a563d';c.lineWidth=2;c.beginPath();c.moveTo(192,375);
    c.quadraticCurveTo(192+dx*.33,375+dy*.7,192+dx,375+dy);c.stroke();
    for(let i=0;i<38;i++){
      const t=.22+random()*.78;
      const x=192+dx*t*(.66+.34*t),y=375+dy*t*(1.4-.4*t);
      c.save();c.translate(x,y);
      c.rotate(a+(i%2?-1:1)*(.27+random()*1.2));
      const l=10+random()*31;
      for(const s of [-1,1]){
        const u=(69+random()*45+83*t)*(s===1?.76:1);
        c.fillStyle='rgb('+Math.floor(.85*u)+','+Math.floor(u)+','+Math.floor(.38*u)+')';
        c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(s*l*.55,-l*.2,0,-l);
        c.closePath();c.fill();
      }
      c.restore();
    }
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;
  return map;
}

export function plantCourts({map,scene,body},random){
  const p=[],uv=[],normals=[],index=[];
  function leaves(x,y,z,a,width,height,reach){
    const c=Math.cos(a),s=Math.sin(a),base=p.length/3;
    for(let k=0;k<4;k++){
      const u=k%2,v=k>>1;
      p.push(x+c*(u-.5)*width+s*v*reach,y+v*height,z-s*(u-.5)*width+c*v*reach);
      normals.push(s*.42,.91,c*.42);uv.push(u,v);
    }
    index.push(base,base+1,base+2,base+1,base+3,base+2);
  }
  function tree(x,y,z,h){
    const r=h*.018;
    body.tube(0xe0ddc9,x,y+h*.42,z,r,h*.84,r);
    for(let j=0;j<25;j++){
      const a=6.28*random(),d=(.96+random()*.08)*r;
      body.box(0x3d423b,x+d*Math.sin(a),y+random()*h*.79,z+d*Math.cos(a),
        r*(.5+random()),.025+random()*.065,.026,0,a);
    }
    for(let j=0;j<18;j++){
      const u=j/18,a=j*2.4,base=y+h*(.34+.5*u);
      const dx=Math.sin(a),dz=Math.cos(a),l=(1-.64*u)*h*.21;
      const length=l/Math.sin(.91);
      body.tube(0xbbb7a2,x+l*.5*dx,base+.5*length*Math.cos(.91),z+l*.5*dz,.053,length,.053,
        Math.atan2(l*dz,length*Math.cos(.91)),0,-Math.asin(l*dx/length));
      for(const side of [-1,1]){
        const v=side<0?.61:.95;
        leaves(x+l*dx*v,base+length*Math.cos(.91)*v,z+l*dz*v,a+.69*side,
          h*(.29-.08*u),h*(.12+random()*.13),l*.67);
      }
    }
  }
  for(const b of map.blocks.filter(b=>b.kind==='birch')){
    for(let i=0;i<25;i++){
      const u=(random()-.5)*(b.w-.6),v=(random()-.5)*(b.d-.6);
      leaves(b.x+u*b.c+v*b.s,.75,b.z-u*b.s+v*b.c,i*2.4,.94,.4+random()*.56,.29);
    }
    if(!map.upperAt(b.x,b.z))tree(b.x,.75,b.z,6.6+random()*2.8);
  }
  for(const [x,z] of [[26.8,28],[30.4,28],[55.5,26.7]])tree(x,.75,z,5.5+random()*2.9);
  for(let i=0;i<9;i++)tree(4+9*i,-.1,i%3===1?-3:58,6+random()*5);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);
  const m=new T.Mesh(g,new T.MeshLambertMaterial({map:spray(random),alphaTest:.38,side:T.DoubleSide}));
  m.castShadow=m.receiveShadow=true;m.renderOrder=1;scene.add(m);
}
