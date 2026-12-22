// A single tactical chart for both storeys and the snow. The menu and both in-game
// maps use the same contours, sampled once from the playable snow surface.
import { routeBetween } from './match.js';
import { FLAG_RADIUS } from './conquest.js';
import polar from './polar.js';

const {x2:widthM,z2:depthM}=polar.BOUNDS;
let relief;
function contours(){
  if(relief)return relief;
  const cells=[];
  for(let z=-2;z<=depthM+2;z+=2){
    const row=[];
    for(let x=-2;x<=widthM+2;x+=2)
      row.push({x,z,h:polar.onDeck(x,z)?polar.groundHeight(x,z):0});
    cells.push(row);
  }
  // Each crossing belongs to two adjacent triangles. Join their segments
  // into closed rings so both Canvas and SVG can fill them without seams.
  relief=[1,2,3,4,5,6].map(level=>{
    const edges=new Map();
    function triangle(a,b,c){
      if(Math.min(a.h,b.h,c.h)>=level||Math.max(a.h,b.h,c.h)<level)return;
      const cross=(u,v)=>{
        const t=(level-u.h)/(v.h-u.h);
        return [(u.x+(v.x-u.x)*t).toFixed(3),(u.z+(v.z-u.z)*t).toFixed(3)].join(' ');
      };
      let start,end;
      for(const [u,v] of [[a,b],[b,c],[c,a]]){
        if(u.h<level&&v.h>=level)start=cross(u,v);
        if(u.h>=level&&v.h<level)end=cross(u,v);
      }
      if(start!==end)edges.set(start,end);
    }
    for(let j=1;j<cells.length;j++)for(let i=1;i<cells[j].length;i++){
      const a=cells[j-1][i-1],b=cells[j-1][i],c=cells[j][i-1],d=cells[j][i];
      triangle(a,b,c);triangle(c,b,d);
    }
    let path='';
    while(edges.size){
      let p=edges.keys().next().value;
      path+='M';
      while(edges.has(p)){
        path+=p+' ';
        const next=edges.get(p);
        edges.delete(p);p=next;
      }
      path+='Z';
    }
    return path;
  });
  return relief;
}

export function drawRelief(ctx,x,y,scale){
  ctx.save();
  ctx.translate(x(0),y(0));ctx.scale(scale,scale);
  ctx.beginPath();ctx.rect(0,0,widthM,depthM);ctx.clip();
  ctx.fillStyle='#233945';ctx.fill();
  ctx.fillStyle='#badce322';ctx.strokeStyle='#c4edff36';ctx.lineWidth=.35;
  for(const d of contours()){
    const path=new Path2D(d);
    ctx.fill(path,'evenodd');ctx.stroke(path);
  }
  ctx.fillStyle='#256482';
  ctx.beginPath();ctx.ellipse(92,58,10,12,0,0,2*Math.PI);ctx.fill();
  ctx.fillStyle='#183043';
  for(const s of polar.station.SLABS)ctx.fillRect(s.x1,s.z1,s.x2-s.x1,s.z2-s.z1);
  ctx.restore();
}

// Keep the climbs legible at the compact HUD scale. The two exterior
// flights point in opposite directions and the rock climbs face inwards.
export function drawClimbs(ctx,x,y,scale){
  ctx.save();
  ctx.translate(x(0),y(0));ctx.scale(scale,scale);
  ctx.lineCap=ctx.lineJoin='round';
  for(const r of polar.station.ROUTES){
    ctx.save();ctx.translate(r.x,r.z);ctx.rotate(Math.atan2(r.dx,-r.dz));
    const w=Math.max(r.width,6/scale),d=r.length;
    ctx.fillStyle='#123748';ctx.fillRect(-w/2,-d/2,w,d);
    ctx.strokeStyle='#9fedfa';ctx.lineWidth=Math.max(.56,1.25/scale);
    ctx.beginPath();
    for(const z of [-1,2]){
      ctx.moveTo(-w*.36,z);ctx.lineTo(0,z-2);ctx.lineTo(w*.36,z);
    }
    ctx.stroke();ctx.restore();
  }
  for(const p of polar.perches){
    const r=Math.max(2.5,5/scale);
    ctx.beginPath();ctx.moveTo(p.start.x,p.start.z);ctx.lineTo(p.x,p.z);
    ctx.strokeStyle='#162c38';ctx.lineWidth=2;ctx.stroke();
    ctx.strokeStyle='#c2dfeb';ctx.lineWidth=.75;ctx.stroke();
    ctx.beginPath();ctx.moveTo(p.x,p.z-r);ctx.lineTo(p.x+r,p.z+r*.8);ctx.lineTo(p.x-r,p.z+r*.8);ctx.closePath();
    ctx.lineWidth=1.35;ctx.strokeStyle='#162c38';ctx.stroke();ctx.fillStyle='#edfaff';ctx.fill();
  }
  ctx.restore();
}

export function planData(game){
  const map=game.map;
  const round=n=>Math.round(n*100)/100;
  const bases=[map.ATTACK_SPAWNS,map.GUARD_SPAWNS];
  function path(start,end){
    return routeBetween(game,start,end).filter((p,k,list)=>!k||k===list.length-1||
      Math.abs(p.x*2-list[k-1].x-list[k+1].x)>.01||Math.abs(p.z*2-list[k-1].z-list[k+1].z)>.01)
      .map(p=>[round(p.x),round(p.z)]);
  }
  const flags=map.FLAGS,byCall=new Map(flags.map(f=>[f.call,f]));
  // Both teams have a northern and a southern base. Show each base's
  // approach to the flank and its nearest objective in the centre.
  const approaches=[[['B','E'],['C','A']],[['B','D'],['C','E']]];
  const routes=bases.flatMap((points,i)=>points.flatMap((start,j)=>
    approaches[i][j].map(call=>[i,path(start,byCall.get(call))])));
  const transfers=flags.flatMap((a,i)=>flags.slice(i+1).map(b=>path(a,b)));
  const {SLABS,ROUTES}=map.station;
  return {flags,radius:FLAG_RADIUS,bases,routes,transfers,slabs:SLABS,stairs:ROUTES,perches:map.perches,
    props:map.blocks.filter(b=>b.kind!=='roof').map(b=>[b.kind,...[b.x,b.z,b.w,b.d,-(b.yaw??0)*180/Math.PI].map(round)])};
}

export const descriptions={
  all:'蓝队从西、橙队从东出发。占领中央站 1F 的 E 点，队伍可在 2F 复活。双箭头指示外梯上行方向，▲ 标记可登上的狙击岩台。',
  routes:'虚线是两队的进场路线。可从南北入口直取 E 点，或走东西两侧外梯抢占二楼。四座岩台都能从靠近营地的一侧登顶。',
  transfers:'虚线连接五处旗点，取自实际寻路。横穿中央站可快速转向，绕行外围可避开二楼窗口，沿途留意岩台上的狙击手。',
};

export function planSVG(data,level='all',width=900,mini=false){
  const {flags,bases,props,radius,routes,transfers,slabs,stairs,perches}=data;
  const scale=width/widthM,height=depthM*scale;
  const c=name=>'var(--plan-'+name+')';
  const ink=c('ink'),paper=c('snow'),deck=c('deck'),sky=c('sky'),ice=c('ice'),lamp=c('lamp');
  const teams=[c('west'),c('east')];
  const tiny=width<475;

  const rect=(x,z,w,d,fill,extra='')=>'<rect x="'+x+'" y="'+z+'" width="'+w+'" height="'+d+'" fill="'+fill+'" '+extra+'/>';
  const dot=(x,z,r,fill)=>'<circle cx="'+x+'" cy="'+z+'" r="'+r+'" fill="'+fill+'"/>';
  const line=(d,color,w,extra='')=>'<path d="'+d+'" stroke="'+color+'" stroke-width="'+w+'" fill="none" '+extra+'/>';
  const poly=(vertices,fill)=>'<polygon fill="'+fill+'" points="'+vertices.map(pair=>pair.join(',')).join(' ')+'"/>';
  const text=(x,z,msg,size,color)=>'<text x="'+x+'" y="'+z+'" fill="'+color+'" font-weight="700" font-size="'+size+'" text-anchor="middle" dy=".35em">'+msg+'</text>';
  const at=(x,z,a,str)=>'<g transform="translate('+x+' '+z+') rotate('+a+')">'+str+'</g>';
  const title=flags.map(f=>f.call+' '+f.name).join('、');
  let out='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+width+' '+height+'" role="img" aria-label="南极研究所，西蓝东橙。'+title+'"><g transform="scale('+scale+')" stroke-linejoin="round" stroke-linecap="round">';
  out+=rect(0,0,widthM,depthM,paper);
  for(const d of contours())out+='<path d="'+d+'" stroke="'+sky+'" fill="'+sky+'" stroke-width=".19" fill-rule="evenodd" fill-opacity=".09" stroke-opacity=".45"/>';
  out+='<ellipse cx="92" cy="58" rx="10" ry="12" fill="'+ice+'" opacity=".45"/>';
  for(const b of slabs)out+=rect(b.x1,b.z1,b.x2-b.x1,b.z2-b.z1,deck,'stroke="'+ink+'" stroke-width=".55"');
  for(const i of [0,1]){
    out+=rect(i?widthM-14:0,0,14,depthM,teams[i],'opacity=".18"');
    out+=rect(i?widthM-1:0,0,1,depthM,teams[i]);
  }
  for(const [kind,x,z,w,d,angle] of props){
    const l=-w/2,t=-d/2;
    let shape='';
    if(kind==='ice'||kind==='rock'||kind==='drift'){
      const verts=[[l,0],[l*.68,t],[w*.23,t],[w*.5,t*.4],[w*.43,d*.44],[l*.85,d*.5]];
      shape=poly(verts,kind==='ice'?ice:kind==='rock'?sky:deck)+poly([verts[0],verts[1],verts[2],[.18,.3]],kind==='drift'?paper:sky)
        +poly([verts[2],verts[3],verts[4],[.18,.3]],deck);
    }else if(kind==='radar'){
      shape=dot(0,0,4.6,ink)+dot(0,0,4.1,paper)+line('M-4 0h8M0 -4v8M-3 -3Q1 0 -3 3M3 -3Q-1 0 3 3',sky,.33);
    }else if(kind==='antenna'){
      shape=dot(0,0,2.7,sky)+dot(0,0,1.75,paper)+dot(0,0,1,ink);
    }else{
      const wall=kind==='wall',vehicle=kind==='crawler';
      const fill=wall?'#bd4334':['fuselage','wing','tail','engine','crawler'].includes(kind)?lamp:sky;
      shape=rect(l+.36,t+.48,w,d,ink,'opacity=".22"')+rect(l,t,w,d,fill);
      if(kind==='module')shape+=rect(l+.35,t+.35,w-.7,d-.7,deck)+rect(l+.55,t+.55,w*.38,.6,paper);
      if(vehicle)shape+=rect(l+.55,t+.55,w-1.1,d-1.1,ink)+rect(l+.8,t+.8,w*.4,d-1.6,lamp);
    }
    out+=at(x,z,angle,shape);
  }
  for(const {x,z,start} of perches){
    const d='M'+start.x+' '+start.z+'L'+x+' '+z;
    out+=line(d,sky,3.8)+line(d,paper,.55,'stroke-dasharray="1 1"');
  }
  if(level!=='all'){
    const paths=level==='routes'?routes:transfers.map(points=>[2,points]);
    for(const [i,points] of paths){
      const d='M'+points.map(p=>p.join(' ')).join('L');
      out+=line(d,paper,1.65)+line(d,teams[i]??ink,1.05,'stroke-dasharray="1.8 1.2"');
    }
  }
  for(const {x,z} of perches){
    const r=tiny?3.5:2.6;
    out+=at(x,z,0,poly([[0,-r],[r,.8*r],[-r,.8*r]],ink)+poly([[0,-r*.51],[r*.52,.5*r],[-r*.52,.5*r]],paper));
  }
  for(const {x,z,dx,dz,width:w,length:d} of stairs){
    const size=tiny?4:w;
    out+=at(x,z,Math.atan2(dx,-dz)*180/Math.PI,rect(-size/2,-d/2,size,d,ink)
      +line('M-1 -1L0 -3 1 -1M-1 2L0 0 1 2',paper,tiny?.75:.46));
  }
  for(const [i,points] of bases.entries()){
    for(const [j,p] of points.entries()){
      out+=dot(p.x,p.z,2.45,paper)+dot(p.x,p.z,2,teams[i]);
      if(!tiny)out+=text(p.x,p.z,j+1,2.85,paper);
    }
    if(!mini){
      const size=Math.max(3.1,12/scale),w=size*2.85,x=i?widthM-1-w/2:1+w/2;
      out+=rect(x-w/2,58-size*.87,w,size*1.74,teams[i],'rx=".72"')+text(x,58,i?'橙队':'蓝队',size,paper);
    }
  }
  for(const f of flags){
    const {x,z,call,name}=f;
    const size=mini?9:Math.min(6,Math.max(3.6,15/scale));
    out+=at(x,z,0,'<circle r="'+(f.radius??radius)+'" fill="'+lamp+'" fill-opacity=".23" stroke="'+ink+'" stroke-width=".33" stroke-dasharray=".95 .72"/>'
      +rect(-size*.8,-size*.8,size*1.6,size*1.6,ink,'rx=".8" transform="rotate(45)"')
      +text(0,0,call,size*1.08,paper));
    if(!mini){
      const h=Math.min(6,Math.max(3,12/scale)),w=(name.length+(f.spawn?2.45:.85))*h;
      const bottom=Math.min(depthM-h,z+(f.spawn?9+h*.8:Math.max(8.7,size*1.48)));
      out+=rect(x-w/2,bottom-.78*h,w,h*1.56,ink,'rx=".8"')+text(x,bottom,name+(f.spawn?' 1F':''),h,paper);
      if(f.spawn){
        const top=z-9-h*.8;
        out+=rect(x-3.1*h,top-.78*h,6.2*h,h*1.56,lamp,'rx=".8"')+text(x,top,'2F 复活点 3',h,ink);
      }
    }
  }
  if(!tiny){
    out+=line('M16 111v1h20v-1',ink,.4)+text(26,109,'20 m',2.85,ink);
    out+=at(164,6,0,poly([[-1.55,2],[0,-2.5],[1.55,2],[0,1]],ink)+text(0,4.2,'N',2.6,ink));
  }
  return out+'</g></svg>';
}

export function setupPlan(){
  const $=id=>document.getElementById(id);
  const dialog=$('plan-dialog'),host=$('plan-image');
  let data,level='all';
  function render(){
    if(!dialog.open)return;
    const width=host.clientWidth;
    if(!width)return;
    host.innerHTML=planSVG(data,level,width);
    $('plan-caption').textContent=descriptions[level];
  }
  function open(){dialog.showModal();render();dialog.scrollTop=0;}
  $('plan-open').addEventListener('click',open);
  dialog.addEventListener('close',()=>{
    if(location.hash==='#plan')history.replaceState(history.state,'',location.pathname+location.search);
  });
  window.addEventListener('resize',render);
  const buttons=$('plan-controls').querySelectorAll('button');
  for(const b of buttons)b.addEventListener('click',()=>{
    level=b.dataset.level;
    for(const other of buttons)other.setAttribute('aria-pressed',String(b===other));
    render();
  });
  return game=>{
    if(data)return;
    data=planData(game);
    $('plan-thumb').innerHTML=planSVG(data,'all',177,true);
    if(location.hash==='#plan')open();
  };
}
