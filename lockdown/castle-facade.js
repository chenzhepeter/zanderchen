// Mistpine Keep. All openings come from the same collision blocks as the
// navigation mesh. The late Gothic tracery, clock, ironwork, ivy and arms
// share one cutout atlas, including the sunlit side of the leaded glass.
import { Model } from './model.js';
import { OUTLINE, PORTALS, EXTERIOR, GATES, PERIMETER } from './castle-shell.js';
import { UPPER } from './tower.js';

const T=globalThis.THREE,pi=Math.PI,half=pi/2;
const ash=0xe0d5bf,light=0xcbb895,grey=0x998b74,shadow=0x574f43;
const iron=0x292b2a,brass=0xad8040,gold=0xe4b964,slate=0x435765;
const sides=[-1,1];

function texture(c){
  const t=new T.CanvasTexture(c.canvas);
  t.colorSpace=T.SRGBColorSpace;
  t.anisotropy=4;
  return t;
}

function atlas(random){
  const canvas=document.createElement('canvas');
  const tile=384;
  canvas.width=canvas.height=tile*3;
  const g=canvas.getContext('2d');
  function cell(id,draw){
    g.save();
    g.translate((id%3)*tile,Math.floor(id/3)*tile);
    g.scale(tile/512,tile/512);
    g.beginPath();g.rect(4,4,504,504);g.clip();
    draw();g.restore();
  }
  function path(col,points,w=0){
    g.beginPath();
    for(let i=0;i<points.length;i+=2)g.lineTo(points[i],points[i+1]);
    if(w){g.strokeStyle=col;g.lineWidth=w;g.stroke();}
    else{g.fillStyle=col;g.fill();}
  }
  function ring(x,y,r,col,w){
    g.beginPath();g.arc(x,y,r,0,2*pi);
    if(w){g.lineWidth=w;g.strokeStyle=col;g.stroke();}
    else{g.fillStyle=col;g.fill();}
  }
  // Stone hood around two lancets and a quatrefoil. The interior version
  // diffuses warm light, while outside sky reflections fade towards the sill.
  function lancet(x,base,w,h){
    g.beginPath();g.moveTo(x-w,base);g.lineTo(x-w,base-h+w*.75);
    g.bezierCurveTo(x-w,base-h+.4*w,x-.48*w,base-h+.25*w,x,base-h);
    g.bezierCurveTo(x+.48*w,base-h+.25*w,x+w,base-h+.4*w,x+w,base-h+w*.75);
    g.lineTo(x+w,base);g.closePath();
  }
  for(let i=0;i<4;i++)cell(i,()=>{
    const inside=i===2;
    for(const [off,col] of [[0,'#4b453e'],[5,'#b2a286'],[14,'#d7c7a7'],[23,'#7d715e'],[33,'#a29178'],[41,'#413b34']]){
      lancet(256,504-off*.47,248-off,497-off*1.22);
      g.fillStyle=col;g.fill();
    }
    g.save();g.clip();
    const grad=g.createLinearGradient(100,62,390,447);
    const colours=[['#9baeb5','#415057','#18212a'],['#fed48c','#846038','#48332b'],
      ['#fffce1','#f9e6bc','#baa584'],['#20232c','#252426','#4d3b2b']][i];
    colours.forEach((col,j)=>grad.addColorStop(j/2,col));
    g.fillStyle=grad;g.fillRect(0,0,512,512);
    if(i===3){
      for(let y=70;y<485;y+=24){
        g.fillStyle='#14151a';g.fillRect(36,y,442,10);
        g.fillStyle='#785e43';g.fillRect(36,y+10,442,3);
      }
    }else{
      // Individual tinted glass diamonds and a lead lattice.
      for(let row=0;row<22;row++)for(let j=0;j<6;j++){
        const x=42+86*j+(row%2)*43,y=30+22*row;
        path(random()>.5?'#fffde31b':'#30252422',[x-43,y,x,y-22,x+43,y,x,y+22]);
        path(inside?'#674933b0':'#1c1f1ed6',[x-43,y,x,y-22,x+43,y],3.5);
      }
      for(const x of [156,356]){
        lancet(x,490,97,348);
        g.strokeStyle='#352b23';g.lineWidth=22;g.stroke();
        g.strokeStyle=inside?'#927858':'#bcac90';g.lineWidth=12;g.stroke();
      }
      for(const y of [286,400])path('#252424',[30,y,482,y],7);
      ring(256,119,52,'#312820',17);ring(256,119,52,'#c7b596',10);
      for(const [x,y] of [[256,98],[256,140],[236,119],[276,119]])ring(x,y,20,'#715941',5);
      for(const x of [107,414])path('#bd914c',[x-12,292,x,276,x+12,292,x,309]);
    }
    g.restore();
  });

  cell(4,()=>{
    g.translate(256,256);
    for(const [r,col] of [[250,'#665c4e'],[242,'#cdba94'],[232,'#45342a'],[223,'#b88740'],
      [215,'#242e35'],[158,'#a5783c'],[154,'#253139'],[148,'#3c4849']])ring(0,0,r,col);
    for(let i=0;i<60;i++){
      g.rotate(pi/30);
      path('#dcb267',[-2,150,0,41,2,150]);
      path('#ecc474',[0,212,0,i%5?205:198],i%5?2:5);
    }
    g.font='bold 35px Georgia, serif';g.fillStyle='#f3d084';
    g.textAlign='center';g.textBaseline='middle';
    for(const numeral of ['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI']){
      g.fillText(numeral,0,-181);g.rotate(pi/6);
    }
    for(const [r,a] of [[184,.95],[128,-1.12]]){
      g.save();g.rotate(a);
      path('#edcc82',[-6,58,-8,-76,-18,-r*.7,0,-r,18,-r*.7,8,-76,6,58]);
      g.restore();
    }
    ring(0,0,19,'#795532');ring(0,0,13,'#f4cf88');
  });

  cell(5,()=>{
    const shape=[5,4,507,4,507,433,256,507,5,433];
    path('#76182b',shape);g.clip();
    for(let x=4;x<508;x++){
      const v=15*Math.sin(x*.067)+19*Math.cos(x*.041)+5*random();
      g.fillStyle='rgb('+(128+v)+', '+(22+.4*v)+', '+(38+.5*v)+')';g.fillRect(x,4,1,507);
    }
    const ochre='#edc16d';
    for(const d of [21,34])path(ochre,[d,8,d,433-d*.6,256,507-d,512-d,433-d*.6,512-d,8],d===21?8:3);
    for(const s of sides){
      g.save();g.translate(256,34);g.scale(s,1);
      // Branching stag antlers, gold thread edging and fleurons.
      path(ochre,[0,274,28,227,111,190,173,135,196,58,162,120,124,145,144,101,136,30,125,94,
        96,150,56,183,67,143,56,100,45,155,30,188,0,205]);
      path(ochre,[169,126,194,105,210,79,197,122,169,147]);
      path(ochre,[99,149,91,92,103,60,103,113,113,143]);
      path(ochre,[0,215,35,205,90,224,138,216,105,241,59,239,29,327,0,343]);
      path('#6f2720',[24,261,48,249,38,268]);
      for(let y=20;y<388;y+=28)path(ochre,[204,y-6,214,y,204,y+6,194,y]);
      g.restore();
    }
    for(const y of [99,422]){
      path(ochre,[256,y-32,296,y,256,y+32,216,y]);
      path('#892432',[256,y-17,274,y,256,y+17,238,y]);
    }
    for(let i=0;i<1800;i++){
      g.fillStyle=i%2?'#220f1828':'#ecdcbc22';g.fillRect(random()*512,random()*512,2,1);
    }
  });
  cell(6,()=>{
    const greens=['#283627','#485027','#626b34','#778249','#95924c','#a26731'];
    for(let j=0;j<20;j++){
      const x0=45+random()*420,h=(.34+random()*.62)*(512-Math.abs(x0-256)*.38);
      const p=[];
      for(let y=6;y<h;y+=8)p.push(x0+Math.sin(y*.021+j)*19,y);
      path('#443420',p,3);
      for(let i=0;i<p.length;i+=2){
        const r=9+random()*15;
        g.save();g.translate(p[i],p[i+1]);g.rotate((i%4?1:-1)*(.4+random()));
        path(greens[Math.floor(random()*5.12)],[0,-2,r,-r*.3,r*.72,r*.23,r*.96,r*.74,r*.4,r*.65,0,r*1.45,
          -r*.4,r*.65,-r*.96,r*.74,-r*.72,r*.23,-r,-r*.3]);
        path('#f0dc9073',[0,0,0,r],1.2);g.restore();
      }
    }
  });
  cell(7,()=>{
    for(let i=0;i<7;i++){
      const x=40+i*72;
      path('#26272a',[x,507,x,57],12);
      path('#202225',[x,8,x-18,66,x,94,x+18,66]);
      path('#948068',[x,16,x,82,x-13,63]);
      for(const y of [133,434])ring(x,y,12,'#86683e');
      for(const s of sides)path('#29272a',[x,236,x+s*34,286,x,336],7);
    }
    for(const y of [133,434])path('#24272b',[4,y,508,y],14);
  });
  // Dated bronze cartouche over the garden entrance.
  cell(8,()=>{
    g.fillStyle='#49443a';g.fillRect(4,4,504,504);
    for(let j=0;j<1800;j++){
      g.fillStyle=j%2?'#2b564e88':'#baa57042';
      g.fillRect(random()*512,random()*512,1+random()*3,random()*19);
    }
    g.scale(1,5);
    g.lineWidth=2;g.strokeStyle='#bfa46e';g.strokeRect(11,7,490,89);
    g.font='bold 54px Georgia, serif';g.textAlign='center';
    g.fillStyle='#e8ca8c';g.fillText('M · DC · XLVIII',256,70,392);
    for(const u of [34,478])for(let i=0;i<3;i++)
      ring(u,21+i*30,5,'#c7a562');
  });
  return texture(g);
}

function slateMap(random){
  const c=document.createElement('canvas');
  c.width=c.height=512;
  const g=c.getContext('2d');
  g.fillStyle='#252a2b';g.fillRect(0,0,512,512);
  for(let j=-1;j<16;j++)for(let i=-1;i<16;i++){
    const x=i*32+(j%2)*16,y=j*32,v=132+66*random();
    g.fillStyle='rgb('+v+','+(v+7)+','+(v+12)+')';
    g.fillRect(x,y,31,30);
    g.fillStyle='#ffffff38';g.fillRect(x,y+28,31,2);
    for(let k=0;k<6;k++){
      g.fillStyle='#14152120';g.fillRect(x+random()*31,y,1,random()*30);
    }
  }
  const t=texture(g);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(.24,.24);
  return t;
}

// A single coffer, including the shadow of its mouldings. Keeping the fine
// gilding in the mip chain avoids flicker when looking along the gallery.
function cofferMap(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=512;
  const g=canvas.getContext('2d');
  g.translate(256,256);
  const leaf='#c39046',ivory='#fff4d7';
  // Walnut cross rails with a stepped, whitewashed inner rebate.
  for(const [r,col] of [[256,'#946845'],[250,'#bd956a'],[248,'#7c5539'],
    [244,'#a07956'],[241,'#613f2c'],[237,'#bda888'],[233,ivory],
    [226,'#caba9f'],[221,'#967450'],[218,'#e4bb72'],[215,'#77644c']]){
    g.fillStyle=col;g.fillRect(-r,-r,r*2,r*2);
  }
  g.save();
  g.shadowColor='#513c27a8';g.shadowBlur=16;g.shadowOffsetY=5;
  g.fillStyle='#f5eedc';g.fillRect(-207,-207,414,414);
  g.restore();
  function circle(r,col){
    g.fillStyle=col;g.beginPath();g.arc(0,0,r,0,2*pi);g.fill();
  }
  // Re-entrant corners, pairs of curling leaves and gilded pearl stops.
  for(let i=0;i<4;i++){
    g.rotate(half);
    g.beginPath();g.moveTo(-144,-188);g.lineTo(144,-188);
    g.arc(188,-188,44,pi,half,true);
    g.strokeStyle='#bead8b';g.lineWidth=4;g.stroke();
    g.strokeStyle=ivory;g.lineWidth=1.5;g.stroke();
    g.save();g.translate(178,-178);g.rotate(pi/4);
    for(const s of sides){
      g.scale(-1,1);
      g.beginPath();g.moveTo(0,14);
      g.bezierCurveTo(7,29,29,57,45,38);
      g.bezierCurveTo(54,23,27,22,34,38);
      g.bezierCurveTo(16,44,12,19,0,14);
      g.fillStyle=leaf;g.fill();
    }
    circle(8,leaf);circle(4,ivory);g.restore();
  }
  // A plaster rosette surrounds the chandelier suspension points.
  for(const [r,col] of [[68,'#d9c9a6'],[65,ivory],[60,leaf],[57,'#c7bca4'],
    [53,ivory],[48,'#e3d4b8']])circle(r,col);
  for(let i=0;i<12;i++){
    g.rotate(pi/6);
    g.beginPath();g.moveTo(0,-13);g.quadraticCurveTo(-15,-26,0,-47);
    g.quadraticCurveTo(15,-26,0,-13);g.fillStyle='#bda277';g.fill();
    g.beginPath();g.ellipse(0,-30,5,14,0,0,2*pi);g.fillStyle=ivory;g.fill();
  }
  circle(19,leaf);circle(14,ivory);circle(9,'#aa7731');
  const map=texture(g);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  return map;
}

export function buildFacade(scene,m){
  let seed=12475;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const masonry=new Model(),dress=new Model(),metal=new Model(),lamp=new Model(),tiles=new Model();
  const ornaments=new Model(),glass=new Model(),panes=new Model();
  m.windows=[];
  const ax=new T.Vector3(),ay=new T.Vector3(),normal=new T.Vector3(),tint=new T.Color();
  function quad(model,col,a,b,c,d,uv){
    const base=model.positions.length/3;
    ax.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);ay.set(d[0]-a[0],d[1]-a[1],d[2]-a[2]);
    normal.crossVectors(ax,ay).normalize();tint.setHex(col);
    const corners=c?[a,b,c,d]:[a,b,d];
    for(const pt of corners){
      model.positions.push(...pt);
      model.normals.push(normal.x,normal.y,normal.z);
      model.colours.push(tint.r,tint.g,tint.b);
    }
    model.uv.push(...(uv??(c?[0,0,1,0,1,1,0,1]:[0,0,1,0,0,1])));
    model.triangles.push(base,base+1,base+2);
    if(c)model.triangles.push(base,base+2,base+3);
  }

  const triangle=(model,col,a,b,c)=>quad(model,col,a,b,null,c);

  // Right, up, outward in the reference frame of the wall. The same
  // carving can be used on all four sides and on the inside reveals.
  function face(x,z,yaw,base=0){
    const s=Math.sin(yaw),c=Math.cos(yaw);
    const at=(u,y,v)=>[x+u*c+v*s,y+base,z-u*s+v*c];
    function box(model,col,u,y,v,w,h,d,rz=0){
      model.box(col,...at(u,y,v),w,h,d,0,yaw,rz);
    }
    function panel(tile,u,y,v,w,h,bright=false){
      const a=(tile%3+.01)/3,b=(2-Math.floor(tile/3)+.01)/3,sz=.98/3;
      const folds=tile===5?14:1;
      function edge(i,up){
        const t=i/folds,fold=tile===5?Math.sin(i*1.8)*.047:0;
        return at(u+(t-.5)*w,y+up*h,v+fold*(1-up*.72));
      }
      for(let i=0;i<folds;i++){
        const l=a+sz*i/folds,r=a+sz*(i+1)/folds;
        quad(bright?glass:ornaments,0xffffff,edge(i,0),edge(i+1,0),edge(i+1,1),edge(i,1),
          [l,b,r,b,r,b+sz,l,b+sz]);
      }
    }
    function banner(u,top,w,h,v){
      box(metal,iron,u,top,v,w+.39,.058,.058);
      for(const s of sides){
        box(metal,brass,u+s*(w/2+.15),top,v,.11,.11,.11,pi*.25);
        box(metal,iron,u+s*(w/2+.09),top,v/2,.043,.053,v);
      }
      panel(5,u,top-h,v,w,h);
    }
    function window(u,y,w,h,lighted=false,tile=0,v=0){
      panel(lighted?2:tile,u,y,v+.036,w,h,lighted);
      box(dress,lighted?grey:light,u,y,v+.055,w+.14,.115,.18);
      box(dress,shadow,u,y-.089,v+.035,w-.028,.065,.12);
      // Projecting jambs catch grazing sunlight without filling the panes.
      if(!lighted)for(const s of sides)
        box(dress,grey,u+s*(w*.45),y+h*.312,v+.034,.078,h*.62,.094);
    }
    return {at,box,panel,banner,window};
  }
  function lantern(f,u,y,v){
    f.box(metal,iron,u,y+.42,v/2,.045,.065,v);
    f.box(metal,brass,u,y+.31,v,.054,.18,.06);
    f.box(lamp,0xffcb71,u,y,v,.158,.33,.15);
    for(const side of sides){
      f.box(metal,iron,u,y+side*.19,v,.235,.063,.23);
      f.box(metal,iron,u+side*.082,y,v+.077,.021,.37,.023);
    }
    f.box(metal,brass,u,y+.257,v,.132,.09,.128);
  }
  // Shallow arch carved under each lintel. Even the springers leave more
  // than 2.6 m clear. Individual voussoirs step out at the keystone.
  function portal(f,r,head,depth,outer,french){
    const spring=french?2.5:2.66,rise=head-spring,ring=outer?.36:.22;
    const n=r>2.1?17:13;
    for(let i=0;i<n;i++){
      const a=i*pi/n,b=(i+1)*pi/n,key=i===(n-1)/2;
      const v=(outer?.132:.071)+(key?.073:random()*.015);
      const edge=(theta,t,offset)=>f.at((r+t)*Math.cos(theta),spring+(rise+t)*Math.sin(theta),offset);
      const A=edge(a,0,v),B=edge(b,0,v),C=edge(a,ring,v),D=edge(b,ring,v);
      quad(dress,key?0xe5d1a7:i%2?grey:light,B,A,C,D);
      quad(dress,grey,D,C,edge(a,ring,-.008),edge(b,ring,-.008));
      const back=outer?-depth:0;
      quad(dress,0x948675,edge(b,0,back),edge(a,0,back),A,B);
      quad(dress,grey,edge(b,0,.012),edge(a,0,.012),
        f.at(r*Math.cos(a),head+.017,.012),f.at(r*Math.cos(b),head+.017,.012));
      if(french&&outer){
        // The doors are fully open. Only the fixed glazed fanlight remains.
        const o=f.at(0,spring,-.17),p=edge(a,0,-.17),q=edge(b,0,-.17);
        triangle(panes,i%2?0x76b7c5:0xb9dedd,o,p,q);
        if(i%2===1){
          const u=r*Math.cos(a),dy=rise*Math.sin(a);
          f.box(metal,brass,u/2,spring+dy/2,-.17,Math.hypot(u,dy),.038,.057,Math.atan2(dy,u));
        }
      }
      if(key)for(const theta of [a,b]){
        const l=edge(theta,0,v),h=edge(theta,ring,v);
        quad(dress,grey,l,h,edge(theta,ring,0),edge(theta,0,0));
      }
    }
    if(french&&outer){
      f.box(metal,iron,0,spring,-.17,r*2,.082,.105);
      metal.ball(gold,...f.at(0,spring,-.17),.105,.12,.105);
    }
    for(const side of sides){
      // A continuous stone reveal connects the two wall faces. The carved
      // trim starts on the wall, clear of both the reveal and the floor.
      const pos=side*(r+.215);
      f.box(dress,grey,pos,spring/2,.036,.382,spring-.032,.102);
      for(let j=0;j<5;j++){
        const pitch=(spring-.55)/5;
        f.box(dress,j%3?light:0xb0a389,pos,.37+(j+.5)*pitch,.105,.333,pitch-.014,.105);
      }
      f.box(dress,grey,pos,.19,.081,.429,.352,.196);
      f.box(dress,light,pos,spring-.081,.102,.427,.153,.187);
      if(french){
        f.box(metal,0x4b3325,side*(r+.061),spring/2,.156,.094,spring-.05,.07);
        f.box(metal,brass,side*(r+.071),spring/2,.201,.027,spring-.08,.025);
      }else if(outer)lantern(f,side*(r+.58),2.21,.31);
    }
    if(outer&&r>2.1){
      f.box(metal,brass,0,head+.19,.225,.259,.259,.048,pi*.25);
      f.box(metal,iron,0,head+.19,.255,.163,.163,.031,pi*.25);
    }
  }

  for(const b of [...GATES,...PERIMETER])
    masonry.box(ash,b.x,b.y+b.h/2,b.z,b.w,b.h,b.d,0,b.yaw||0);
  for(const b of PORTALS){
    const nx=b.s*b.d/2,nz=b.c*b.d/2;
    portal(face(b.x+nx,b.z+nz,b.yaw,b.y),b.w/2,b.h,b.d,true,b.y===UPPER);
    portal(face(b.x-nx,b.z-nz,b.yaw+pi,b.y),b.w/2,b.h,b.d,false,b.y===UPPER);
  }

  // Each edge has its own frame. Mitre the two ends along the angle
  // bisectors, including the mouldings and the slate mansard above them.
  const outline=OUTLINE.slice().reverse();
  const edges=outline.map(([x,z],i)=>{
    const [a,b]=outline[(i+1)%outline.length],yaw=Math.atan2(z-b,a-x);
    return {x,z,yaw,len:Math.hypot(a-x,b-z),c:Math.cos(yaw),s:Math.sin(yaw)};
  });
  const crown=[];
  for(const [i,{x,z,yaw,len,c,s}] of edges.entries()){
    const start=Math.tan((edges.at(i-1).yaw-yaw)/2);
    const end=Math.tan((edges[(i+1)%edges.length].yaw-yaw)/2);
    const f=face(x,z,yaw),u=b=>(b.x-x)*c-(b.z-z)*s;
    const here=b=>Math.abs(b.yaw-yaw)<1e-5&&Math.abs((b.x-x)*s+(b.z-z)*c)<.01&&u(b)>0&&u(b)<len;
    const blocks=EXTERIOR.filter(here),doors=PORTALS.filter(here),depth=blocks[0].d/2;
    const front=face(x+s*depth,z+c*depth,yaw),back=face(x-s*depth,z-c*depth,yaw+pi);
    const left=(v,y)=>f.at(start*v,y,v),right=(v,y)=>f.at(len+end*v,y,v);
    for(const b of blocks){
      const a=u(b)-b.w/2,t=u(b)+b.w/2;
      for(const side of sides){
        const v=depth*side;
        const lo=a<=0?start*v:a,hi=t>=len?len+end*v:t;
        const l=side>0?lo:hi,r=side>0?hi:lo;
        quad(masonry,ash,f.at(l,b.y,v),f.at(r,b.y,v),f.at(r,b.y+b.h,v),f.at(l,b.y+b.h,v));
      }
    }
    for(const b of doors)for(const side of sides){
      const jamb=u(b)+side*b.w/2,v=depth*side;
      quad(masonry,grey,f.at(jamb,b.y,-v),f.at(jamb,b.y,v),
        f.at(jamb,b.y+b.h,v),f.at(jamb,b.y+b.h,-v));
    }
    const profile=[[3.88,depth,shadow],[3.95,.51,grey],[4.1,.59,light],[4.175,depth],
      [8.28,depth,grey],[8.43,.49,light],[8.61,.54,shadow],[8.78,.71,light],
      [8.94,.74,shadow],[9,.78,slate],[9.38,.25,0x788b95],[11.7,-1.25]];
    for(let k=0;k<profile.length-1;k++){
      const [a,v,col]=profile[k],[b,t]=profile[k+1];
      if(!col)continue;
      const h=Math.hypot(b-a,t-v);
      quad(a>=9?tiles:dress,col,left(v,a),right(v,a),right(t,b),left(t,b),
        [start*v,0,len+end*v,0,len+end*t,h,start*t,h]);
    }
    crown.push(left(-1.25,11.7));
    // Interior cornice follows the same mitres as the walls. One continuous
    // profile closes against the plaster without a second ceiling plane.
    const cornice=[[8.48,0,0x815b40],[8.54,.075,0xd6b77c],[8.58,.09,0x836445],
      [8.62,.08,0xf1e5c9],[8.74,.154,0xfff6dc],[8.81,.228,0x9b7451],
      [8.85,.223,0xf6ecd5],[8.91,.299,0xc99e5c],[8.95,.308,0xfff3db],[9,.33]];
    for(let j=1;j<cornice.length;j++){
      const [y,u,col]=cornice[j-1],[h,w]=cornice[j];
      const v=-depth-u,t=-depth-w;
      quad(dress,col,right(v,y),left(v,y),left(t,h),right(t,h));
    }
    // Distribute windows over the actual spans between doors. Each light
    // has a matching interior pane and a projection for the shaft of sun.
    for(const level of [0,UPPER]){
      const spans=doors.filter(b=>b.y===level).map(b=>[u(b)-b.w/2,u(b)+b.w/2]).sort((a,b)=>a[0]-b[0]);
      let lo=.26;
      for(const [a,t] of [...spans,[len+.44,len]]){
        const w=a-.7-lo,count=Math.round(w/3.9);
        for(let j=0;j<count;j++){
          const center=lo+w*(j+.5)/count,width=Math.min(level?1.67:1.53,w/count-.66);
          const bottom=level+(level?.82:1),h=level?2.86:2.36;
          front.window(center,bottom,width,h,false,random()<.22?1:0);
          back.window(-center,bottom,width,h,true);
          const [x,y,z]=back.at(-center,bottom+h/2,.036);
          m.windows.push({x,y,z,w:width,h,yaw,level});
        }
        lo=t+.7;
      }
    }
    if(i&&random()<.67){
      const h=1+random()*2.49;
      front.panel(6,.75,8.6-h,.23,1.5,h);
    }
    if(i&&len>4.9){
      front.box(masonry,ash,.58,4.18,.054,.42,8.35,.16);
      for(const y of [.29,3.83,8.16])front.box(dress,grey,.58,y,.095,.51,y<1?.55:.17,.214);
    }
  }
  const west=face(51.23,30,-half);
  for(const s of sides){
    // Carved piers frame the three upper exits, leaving their full width.
    for(const u of [2.56,7.08]){
      const base=u<3?UPPER:0;
      west.box(masonry,ash,u*s,(8.37+base)/2,.094,.612,8.36-base,.23);
      for(const y of [base+.23,8.14])west.box(dress,light,s*u,y,.171,.77,.25,.267);
    }
    west.banner(4.98*s,3.71,1.34,2.54,.29);
    lantern(west,2.56*s,6.22,.49);
  }
  west.box(metal,brass,0,8.076,.092,1.82,.366,.128);
  west.panel(8,0,7.92,.171,1.74,.314);
  for(const z of [28.7,33.2]){
    const shaft=(model,col,profile)=>model.shell(col,profile.map(([y,r])=>[y,r,r,z,47.6]),16);
    shaft(masonry,ash,[[.03,.305],[.57,.304],[3.28,.257],[3.9,.29]]);
    shaft(dress,light,[[.014,.348],[.27,.348],[.33,.316],[.38,.35],[.46,.35],[.54,.305]]);
    shaft(dress,light,[[3.24,.271],[3.29,.314],[3.34,.31],[3.49,.407],[3.57,.41],[3.62,.46],[3.95,.46]]);
    shaft(metal,brass,[[.37,.354],[.413,.354]]);
  }

  // Build roofs as pitched hips, with a kick at the eave and a separate
  // UV run on each pitch so the slate courses follow its true length.
  function hip(x,z,base,w,d,rise,ridgeX,ridgeZ){
    dress.box(shadow,x,base-.07,z,w,.16,d);
    const corners=(y,a,b)=>[[-1,1],[1,1],[1,-1],[-1,-1]].map(([i,j])=>[x+i*a/2,y,z+j*b/2]);
    const lower=corners(base,w,d),upper=corners(base+rise,ridgeX,ridgeZ);
    for(let i=0;i<4;i++){
      const next=(i+1)%4,width=i%2?d:w,ridge=i%2?ridgeZ:ridgeX;
      const dy=Math.hypot(rise,i%2?(w-ridgeX)/2:(d-ridgeZ)/2);
      quad(tiles,0x788b95,lower[i],lower[next],upper[next],upper[i],
        [-width/2,0,width/2,0,ridge/2,dy,-ridge/2,dy]);
    }
    metal.box(slate,x,base+rise,z,ridgeX+.05,.14,ridgeZ+.05);
  }
  function finial(x,z,y,h){
    metal.tube(iron,x,y+h/2,z,.045,h,.045);
    metal.ball(brass,x,y+.24*h,z,.13,.15,.13);
    metal.ball(gold,x,y+.9*h,z,.067,.07,.067);
    metal.box(brass,x,y+.66*h,z,.04,.041,.39*h);
  }
  function turret(x,z,r,y,h,cap){
    const shell=(model,col,rings)=>model.shell(col,rings.map(([t,s])=>[t,s*r,s*r,z,x]),20);
    shell(masonry,ash,[[y,.72],[y+.86,1],[y+h,1]]);
    for(const t of [y+.86,y+h-.53,y+h-.18])
      shell(dress,light,[[t-.09,1.02],[t,1.08],[t+.13,1.08]]);
    for(let j=0;j<10;j++){
      const a=pi*j/5;
      const f=face(x+Math.sin(a)*r,z+Math.cos(a)*r,a);
      f.window(0,y+1.41,r*.34,h-2.32,false,j%3?0:1);
      f.box(dress,grey,0,y+.64,-.013,.29,.42,.245);
    }
    const y0=y+h;
    shell(dress,shadow,[[y0-.13,1.02],[y0+.09,1.2]]);
    // Unroll the slate texture around the circumference of each cone.
    const rings=[[0,1.22],[.085,.99],[.69,.27],[.73,.27],[.75,.22],[1,.015]];
    for(let i=1;i<rings.length;i++){
      const [p,a]=rings[i-1],[q,b]=rings[i];
      function point(j,dy,s){
        const v=pi*j/14;
        return [x+r*s*Math.sin(v),y0+dy*cap,z+r*s*Math.cos(v)];
      }
      for(let j=0;j<28;j++){
        const l=j*r*.22,u=(j+1)*r*.22;
        quad(tiles,0x788b95,point(j,p,a),point(j+1,p,a),point(j+1,q,b),point(j,q,b),
          [l,p*cap,u,p*cap,u,q*cap,l,q*cap]);
      }
    }
    finial(x,z,y0+cap,1.42);
  }

  // A real hole in both the ceiling and roof lets the same baked sun
  // shadow pass draw the dome's tracery over the gallery and stairs.
  const segments=36;
  function oval(i,r,y){
    const a=i*2*pi/segments;
    return [64.6+10.9*r*Math.sin(a),y,30+9.9*r*Math.cos(a)];
  }
  const plaster=new Model();
  function roof(points,height,ceiling){
    const contour=points.map(([x,,z])=>new T.Vector2(x,z));
    const hole=Array.from({length:segments},(_,i)=>{
      const [x,,z]=oval(i,1,height);
      return new T.Vector2(x,z);
    });
    const vertices=[...contour,...hole].map(v=>[v.x,height,v.y]);
    for(const [a,b,c] of T.ShapeUtils.triangulateShape(contour,[hole])){
      if(ceiling)triangle(plaster,0xffffff,vertices[a],vertices[b],vertices[c]);
      else triangle(masonry,slate,vertices[c],vertices[b],vertices[a]);
    }
  }
  roof(outline.map(([x,z])=>[x,9,z]),9,true);
  roof(crown,11.7,false);
  const dome=[[1,11.7],[.92,12.23],[.73,12.76],[.46,13.15],[.21,13.36],[.059,13.42]];
  for(let i=0;i<segments;i++){
    const band=(model,col,r,y,t,h)=>quad(model,col,oval(i+1,r,y),oval(i,r,y),oval(i,t,h),oval(i+1,t,h));
    band(dress,0xad9773,1,9,1,11.7);
    for(const [y,r,col] of [[8.93,.969,light],[9.11,.982,brass],[9.32,.985,shadow],[11.49,.968,brass]]){
      band(dress,col,1.006,y,r,y+.046);
      band(dress,col,r,y+.046,r,y+.143);
      band(dress,col,r,y+.143,1.006,y+.178);
    }
    const [x,,z]=oval(i,.987,0);
    dress.tube(light,x,10.4,z,.141,2.24,.141);
    if(i%2===0){
      const [cx,,cz]=oval(i+.5,.988,0);
      const f=face(cx,cz,Math.atan2(64.6-cx,30-cz));
      f.window(0,9.63,1.12,1.68,true);
    }
    for(let j=1;j<dome.length;j++){
      const [r,y]=dome[j-1],[t,h]=dome[j];
      band(panes,(i+j)%3?0xabe1ec:0xd6c8a5,r,y,t,h);
      // Radial ribs and narrow transverse bars in the main metal batch.
      const v=.005/r,w=.005/t;
      for(const [p,q] of [[i-v,i+v],[i+v,i-v]])
        quad(metal,iron,oval(p,r,y),oval(q,r,y),oval(q>i?i+w:i-w,t,h),oval(p>i?i+w:i-w,t,h));
      band(metal,brass,r,y,r+(t-r)*.046,y+(h-y)*.046);
    }
  }
  metal.tube(brass,64.6,13.435,30,.69,.12,.64);
  finial(64.6,30,13.47,1.6);

  // The two round pavilions follow the projecting wings. A lower, wider
  // clock pediment leaves the balcony and all three fanlights in daylight.
  turret(47.2,10.98,5.23,9.03,5.26,8.3);
  turret(45.2,47.83,5.42,9.04,4.8,7.5);
  turret(76.3,12.27,4.44,9.08,4.88,6.46);
  turret(74.5,46.43,4.73,9.09,4.42,6.13);
  for(const x of [55.8,67.4])for(const z of [10.5,49.1]){
    masonry.box(ash,x,12.92,z,1.15,3.16,1.76);
    for(const y of [14.09,14.45])dress.box(grey,x,y,z,1.45,.22,2);
    for(const offset of [-.44,.44])dress.tube(0x8c5742,x,14.89,z+offset,.27,.77,.27);
  }
  const front=face(50.95,30,-half);
  function pediment(f,base,w,h,d){
    const l=f.at(-w,base,0),r=f.at(w,base,0),t=f.at(0,base+h,0);
    const p=f.at(-w,base,-d),q=f.at(w,base,-d),b=f.at(0,base+h,-d);
    triangle(masonry,ash,l,r,t);triangle(masonry,ash,q,p,b);
    quad(tiles,slate,r,q,b,t);quad(tiles,slate,p,l,t,b);
    for(const s of sides){
      const angle=-s*Math.atan2(h,w),len=Math.hypot(w,h);
      f.box(dress,light,s*w/2,base+h/2,.075,len+.18,.278,.288,angle);
      f.box(metal,brass,s*w*.444,base+h*.444,.066,len*.873,.071,.134,angle);
    }
    f.box(dress,light,0,base,.08,w*2+.52,.25,.43);
  }
  pediment(front,9.04,8.43,4.76,2.11);
  front.panel(4,0,9.39,.105,2.99,2.99);
  for(const s of sides){
    front.banner(s*3.94,10.65,1.35,1.52,.283);
    finial(50.89,30+s*7.97,9.27,1.03);
  }
  finial(50.97,30,13.71,1.36);

  // Space the gatehouse buttresses between the actual gate arches.
  dress.box(grey,15,4.37,30,1.28,.29,60);
  for(let j=0;j<36;j++){
    const z=(j+.5)*60/36;
    masonry.box(ash,15,4.79,z,.88,.72,.94);
    dress.box(light,15,5.17,z,.97,.115,1.03);
  }
  for(const z of [3.36,8.53,17.9,23.16,35,40.71,50.16,56.67]){
    masonry.box(ash,15,2.74,z,1.45,5.43,1.37);
    for(const y of [.29,4.17,5.37])dress.box(grey,15,y,z,1.58,y<1?.52:.22,1.52);
    hip(15,z,5.52,1.82,1.82,1.66,.095,.095);
    finial(15,z,7.17,.7);
  }
  for(const side of sides){
    const f=face(15+side*.5,30,side*half);
    for(const z of [6.1,20.52,38,53.46])f.panel(6,side*(30-z),1.73,.15,2.77,2.62);
    for(const z of [8.53,23.16,35,50.16])f.banner(side*(30-z),5.12,1.08,2.81,.399);
  }
  for(const b of PERIMETER){
    const along=b.w>b.d,length=along?96:60;
    const f=face(b.x,b.z,along?(b.z<30?0:pi):(b.x<46?half:-half));
    f.box(dress,grey,0,2.34,0,length,.15,.68);
    for(let u=-length/2;u<length/2;u+=6){
      f.box(masonry,ash,u,1.78,0,.66,3.56,.66);
      f.box(dress,light,u,3.61,0,.76,.14,.76);
      for(const v of [1,3,5])f.panel(7,u+v,2.4,0,2.01,1.15);
      if(random()<.57)f.panel(6,u+2.74,.63,.36,3.48,1.79);
    }
  }

  // World-aligned stone courses and baked contact darkening at the ground.
  const stone=masonry.geometry();
  const {position:p,normal:n,uv,color}=stone.attributes;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),horizontal=Math.abs(n.getY(i))>.68;
    uv.setXY(i,horizontal?x:x*n.getZ(i)-z*n.getX(i),horizontal?z:y);
    const f=(y<.1?.61:1)*(.961+.039*Math.sin(x+z+y));
    color.setXYZ(i,color.getX(i)*f,color.getY(i)*f,color.getZ(i)*f);
  }
  function batch(name,geometry,material,cast=true){
    const mesh=new T.Mesh(geometry,material);
    mesh.name='雾杉堡 · '+name;mesh.receiveShadow=true;mesh.castShadow=cast;
    mesh.matrixAutoUpdate=false;scene.add(mesh);
  }
  const map=atlas(random);
  // Project once in world space, independent of triangulation. Centre a
  // panel over each of the two main chandeliers in the north/south wings.
  const coffer=cofferMap(),ceiling=plaster.geometry();
  const {position:pos,uv:coords}=ceiling.attributes;
  for(let i=0;i<pos.count;i++)
    coords.setXY(i,.5+(pos.getX(i)-60)/4.125,.5+(pos.getZ(i)-46)/4.34375);
  batch('鎏金花格天花',ceiling,new T.MeshStandardMaterial({
    map:coffer,emissiveMap:coffer,emissive:0xffffff,emissiveIntensity:.3,roughness:.89,
  }));
  batch('城门与外墙',stone,m.stone);
  batch('拱券与石雕',dress.geometry(),m.trim);
  batch('屋脊与尖饰',metal.geometry(),m.metal);
  batch('门灯',lamp.geometry(),m.lit,false);
  batch('塔楼板岩',tiles.geometry(),new T.MeshStandardMaterial({map:slateMap(random),vertexColors:true,roughness:.78}));
  batch('铅花窗与纹章',ornaments.geometry(),new T.MeshStandardMaterial({map,alphaTest:.47,roughness:.81,side:T.DoubleSide}));
  batch('玻璃穹顶与扇窗',panes.geometry(),new T.MeshBasicMaterial({
    vertexColors:true,side:T.DoubleSide,transparent:true,opacity:.29,depthWrite:false,
  }),false);
  batch('透光窗棂',glass.geometry(),new T.MeshBasicMaterial({map,alphaTest:.47,toneMapped:false}),false);
}
