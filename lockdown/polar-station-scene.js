// E · A heated observation post assembled on the frozen lake. Everything
// uses the existing district batches, including the lights and roof aerial.
import { station } from './polar-station.js';

const T=globalThis.THREE,pi=Math.PI,sides=[-1,1];
const frost=0xeaf5ff,white=0xbfd1da,steel=0x7890a0,slate=0x3c566a,ink=0x152939;
const orange=0xee5421,rust=0xa13218,yellow=0xffb025,light=0xffe6b5,cyan=0x72e6f3;

// The positive local Z axis points out of each wall.
function mount({x,y,z,yaw=0}){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  return (batch,tint,u,v,t,w,h,d)=>batch.box(tint,x+u*c+t*s,y+v,z-u*s+t*c,w,h,d,0,yaw);
}

function wall({body,metal,glow,sign},b){
  const {w,h,y,yaw,kind}=b,box=mount(b);
  const high=y>=station.spawn.y;
  const entry=kind==='station-entry',sill=kind==='station-sill';
  // The liners and the outside rainscreen sit on opposite sides of the
  // structural core. Window heads stop exactly at the clear opening.
  box(body,ink,0,h/2,0,w,h,b.d);
  if(entry){
    const text=high?'02    观测层   OBSERVATORY':'E    中央站    ICE  LAB';
    const at=(u,v,t)=>[b.x+u*b.c+t*b.s,y+v,b.z-u*b.s+t*b.c];
    for(const s of sides){
      box(metal,ink,0,h*.5,s*.208,w-.09,h-.035,.095);
      sign(s>0?text:(high?'↓   外梯    EXIT':'出口    EXIT'),...at(0,h*.5,s*.274),
        w-.24,Math.min(.77,h-.14),yaw+(s<0?pi:0),'#142932',s<0?'#99ece4':'#f6dfb1');
      box(metal,orange,s*(w/2-.069),-1.44,0,.138,2.88,.47);
      box(glow,light,s*(w/2-.069),-.71,.244,.065,1.18,.024);
      for(let j=0;j<3;j++)box(metal,yellow,s*(w/2-.069),-2.61+j*.23,0,.16,.12,.49);
    }
    box(glow,light,0,-.026,0,w-.4,.058,.24);
    return;
  }
  const panels=Math.max(1,Math.round(w/1.49));
  for(let i=0;i<panels;i++){
    const u=w*((i+.5)/panels-.5),size=w/panels;
    box(body,high?orange:white,u,h/2,.196,size-.045,h-.085,.066);
    box(body,high?white:0x8ba5b0,u,h/2,-.192,size-.088,h-.075,.046);
    if(kind==='station-panel'){
      // Recessed service panels on the lee side.
      box(metal,slate,u,.71,-.223,size-.22,.79,.048);
      if(i%2===0)for(let k=0;k<4;k++)
        box(metal,ink,u,.55+k*.098,-.251,size-.41,.041,.018);
    }
  }
  if(kind==='station-panel'){
    box(metal,high?rust:slate,0,.366,.239,w-.035,.54,.07);
    box(metal,high?white:orange,0,h-.51,.236,w-.056,.32,.052);
    box(metal,ink,0,.174,-.23,w-.18,.228,.066);
    for(const s of sides)box(metal,slate,s*(w/2-.11),h/2,.252,.132,h-.13,.078);
  }else if(sill){
    box(metal,ink,0,h-.024,0,w-.068,.088,.58);
    box(body,frost,0,h+.029,.18,w-.11,.048,.29);
  }else{
    box(metal,slate,0,.09,.26,w-.07,.165,.86);
    box(body,frost,0,.188,.42,w-.12,.056,.61);
    box(glow,light,0,-.007,.339,w-.39,.039,.127);
  }
}

// Warm instrument displays face the sheltered spawn. The backs double as
// armour; both sides of each rack can be read while circling the room.
function equipment({body,metal,glow},b){
  const {w,h,d}=b,box=mount(b),rack=b.kind==='station-rack';
  box(body,slate,0,(h-.096)/2,0,w,h-.096,d);
  box(metal,ink,0,h-.048,0,w+.022,.096,d+.054);
  box(metal,ink,0,.104,0,w+.038,.146,d+.038);
  for(const s of sides){
    box(metal,rack?white:orange,s*(w*.5-.16),h/2,0,.119,h-.15,d+.087);
    box(metal,ink,0,h*.56,s*d/2,w-.56,h*.59,.088);
    if(!rack){
      for(let j=-2;j<=2;j++)box(body,steel,j*.31,.64,s*(d/2+.047),.2,.51,.069);
      box(metal,yellow,0,h-.18,s*(d/2+.076),.81,.1,.041);
    }
  }
  if(!rack)return;
  box(body,0x174354,0,1.49,-d/2-.054,w-.81,.85,.047);
  for(let i=0;i<15;i++){
    const h=.12+.21*(1+Math.cos(i*.95));
    box(glow,i>11?yellow:cyan,(i-7)*(w-.97)/15,1.18+h/2,-d/2-.089,.068,h,.031);
  }
  for(let i=0;i<7;i++)box(metal,steel,0,.79+i*.168,d/2+.051,w-.88,.079,.049);
  box(metal,orange,0,.598,-d/2-.041,w-.7,.122,.067);
  box(glow,light,0,2.115,-d/2-.018,w-.82,.069,.076);
}

function interior({body,metal,glow}){
  const floor=station.spawn.y;
  // Panel tint bakes the strip-light falloff into the floor without a new
  // light or a transparent quad. The upper tiles finish at walking height.
  for(const high of [false,true]){
    const y=high?floor:.496,ceiling=high?8.23:floor-.28;
    if(!high)body.box(ink,92,.454,58,15.36,.064,13.36);
    for(let i=0;i<10;i++)for(let j=0;j<8;j++){
      const x=92+(i-4.5)*1.53,z=58+(j-3.5)*1.66;
      const shade=i===0||i===9||j===0||j===7?0x40525e:
        j===1||j===6||i===2||i===7?0x84959c:0x607886;
      body.box(shade,x,y-.012,z,1.512,.024,1.641);
    }
    for(const side of sides){
      const z=58+side*5;
      metal.box(ink,92,ceiling-.08,z,15.46,.163,.42);
      for(const x of [87.6,92,96.4]){
        metal.box(steel,x,ceiling-.18,z,3.8,.089,.37);
        glow.box(light,x,ceiling-.232,z,3.61,.047,.236);
      }
      for(const x of [85.3,98.7]){
        metal.box(slate,x,ceiling-.55,z,.21,2.46,.25,0,0,x<92?-.96:.96);
      }
      // Parallel insulated cable runs above each side aisle.
      for(const lane of [-1,1]){
        const x=92+side*4.84+lane*.123;
        metal.tube(lane<0?orange:steel,x,ceiling-.133,58,.077,13.32,.077,pi/2);
      }
      for(let i=0;i<5;i++){
        const x=92+side*(4.08+.7*i);
        body.box(yellow,x,y+.007,58-side*3.65,.43,.015,.11);
      }
      if(!high)for(const u of [-1,1])
        body.box(yellow,92+u*1.89,y+.008,58+side*5.45,.072,.018,2.23);
    }
  }
}

function stairs({body,metal,glow,sign}){
  for(const {x,z,dz,width,length,steps} of station.ROUTES){
    const base=steps[0].y,rise=steps.at(-1).h;
    for(const [i,t] of steps.entries()){
      const y=t.y+t.h,span=width-.24;
      body.box(ink,x,t.y+(t.h-.055)/2,t.z,span,t.h-.055,t.d);
      metal.box(steel,x,y-.0275,t.z,span,.055,t.d);
      body.box(i%3?slate:yellow,x,y+.006,t.z-dz*.16,span-.052,.012,.076);
      if(i%3===0)for(const s of sides)
        glow.box(light,x+s*.936,y-.091,t.z-dz*(t.d/2+.004),.34,.044,.023);
    }
    const slope=-dz*Math.atan2(rise,length),run=Math.hypot(length,rise);
    for(const s of sides){
      metal.box(orange,x+s*1.34,base+rise/2+1.068,z,.174,.26,run,slope);
      metal.box(yellow,x+s*1.34,base+rise/2+1.206,z,.139,.064,run,slope);
    }
    // Cantilevered landing: braces tuck against the underside so the
    // ground-floor entrance remains clear all the way to its lintel.
    const landing=z+dz*(length/2+2.7);
    for(const s of sides)
      metal.box(slate,x,base+rise-.48,landing+s*2.23,2.73,.46,.191);
    sign('02   观测层    ↑',x-dz*1.416,base+rise+.55,landing,3.25,.69,-dz*pi/2,'#183547');
  }
}

function rooftop({body,metal,glow},b){
  const {x,y,z,w,d,h}=b,top=y+h;
  body.box(ink,x,y+.065,z,w,.13,d);
  metal.box(orange,x,y+.176,z,w-.058,.092,d-.058);
  body.box(frost,x,y+.261,z,w+.055,.078,d+.055);
  for(const s of sides){
    for(const t of sides){
      const u=x+7.82*s,v=z+6.85*t;
      metal.tube(slate,u,top+.26,v,.117,.59,.117);
      glow.tube(0xff5e2e,u,top+.63,v,.122,.17,.122);
    }
    const u=x+5.32*s;
    metal.box(slate,u,top+.4,z,2.38,.8,4.55);
    body.box(frost,u,top+.85,z,2.51,.1,4.69);
    for(const t of sides){
      metal.tube(ink,u,top+1,z+t*1.21,.63,.24,.63);
      for(let i=-2;i<=2;i++)metal.box(steel,u+i*.2,top+1.13,z+t*1.21,.086,.057,1.15);
    }
  }
  // An upward-tilted communications dish makes the post visible from the
  // surrounding ridgelines. Its two shells have opposite winding.
  const tilt=.79,center=top+2.12;
  metal.tube(ink,x,top+.72,z,.71,1.47,.71);
  metal.tube(orange,x,top+.64,z,.737,.27,.737);
  const shell=new T.SphereGeometry(1,28,8,0,2*pi,0,pi*.5);
  const lining=shell.clone();
  for(let i=0;i<lining.index.count;i+=3){
    const a=lining.index.getX(i);
    lining.index.setX(i,lining.index.getX(i+1));
    lining.index.setX(i+1,a);
  }
  const normals=lining.attributes.normal;
  for(let i=0;i<normals.count;i++)normals.setXYZ(i,-normals.getX(i),-normals.getY(i),-normals.getZ(i));
  body.add(shell,slate,x,center,z,2.44,1.31,2.44,pi+tilt);
  body.add(lining,white,x,center,z,2.39,1.24,2.39,pi+tilt);
  const focus=t=>[x,center+t*Math.cos(tilt),z+t*Math.sin(tilt)];
  metal.tube(steel,...focus(.07),.078,2.75,.078,tilt);
  metal.tube(orange,...focus(1.42),.223,.59,.223,tilt);
  glow.tube(light,...focus(1.751),.162,.097,.162,tilt);
}

export function decorateStation(ctx){
  const {body,metal}=ctx;
  for(const b of station.blocks){
    const {x,y,z,w,h,d,kind}=b;
    if(kind==='slab'){
      const depth=w>5?h-.023:h;
      body.box(ink,x,y+depth/2,z,w,depth,d);
    }else if(kind==='rail'){
      metal.box(slate,x,y+(h-.14)/2,z,w,h-.14,d);
      metal.box(orange,x,y+h-.07,z,w,.14,d);
    }else if(kind==='stringer')metal.box(slate,x,y+h/2,z,w,h,d);
    else if(kind==='station-roof')rooftop(ctx,b);
    else if(kind==='station-rack'||kind==='station-case')equipment(ctx,b);
    else if(kind.startsWith('station-'))wall(ctx,b);
  }
  interior(ctx);
  stairs(ctx);
}
