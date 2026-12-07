/* x is east and s is advance into the city, rendered as negative z. */
globalThis.Frost = (() => {
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  const mix=(a,b,t)=>a+(b-a)*t;
  const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.s-b.s);
  const heading=(a,b)=>Math.atan2(a.x-b.x,b.s-a.s);
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  const rng=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const armor=150, rescueWindow=34, magazine=24;
  const armorRecovery={cap:.70,delay:4.8,rate:.024};
  const teamSignal={ally:'#76e7ff',enemy:'#ff5b58'};
  const roles=[
    {id:'sniper',name:'钟摆',label:'狙击手',hp:110,reach:70,damage:43,interval:1.48,speed:6.55,color:'#7ac9fa',scale:1.13},
    {id:'tech',name:'回声',label:'电子战兵',hp:120,reach:40,damage:19,interval:.90,speed:6.8,color:'#70eed0',scale:1.03},
    {id:'assault',name:'楔石',label:'突击兵',hp:158,reach:44,damage:25,interval:.78,speed:6.05,color:'#9fbfff',scale:1.12},
  ];
  const deployments=[
    {start:0,end:60,lanes:[-14,11,-4]}, {start:48,end:141,lanes:[-18,10,-4]},
    {start:136,end:225,lanes:[-12,12,1]}, {start:218,end:298,lanes:[17,-13,6]},
    {start:290,end:345,lanes:[-23,12,3]}, {start:338,end:377,lanes:[-11,10,4]},
  ];
  function squadPost(phase,index,furthest){
    const {start,end,lanes}=deployments[phase];
    const front=Math.max(0,Math.floor((furthest-start)/8))*8+start;
    const advance=[0,5,9][index];
    return {x:lanes[index],s:clamp(front+advance,start,end)};
  }
  function recoverArmor(hp,max,quiet,dt){
    const cap=max*armorRecovery.cap;
    if(hp<=0||hp>=cap||quiet<=armorRecovery.delay)return hp;
    const charging=Math.min(dt,quiet-armorRecovery.delay);
    return Math.min(cap,hp+charging*max*armorRecovery.rate);
  }
  function shotClearance(start,end,at){
    const dx=end.x-start.x,dy=end.y-start.y,ds=end.s-start.s;
    const length=dx*dx+dy*dy+ds*ds;
    if(length<.01)return Infinity;
    const t=((at.x-start.x)*dx+(at.y-start.y)*dy+(at.s-start.s)*ds)/length;
    if(t<.015||t>1.055)return Infinity;
    return Math.hypot(at.x-start.x-dx*t,at.y-start.y-dy*t,at.s-start.s-ds*t);
  }
  const enemyTypes={
    light:{name:'轻机兵',hp:84,reach:39,damage:9,interval:1.46,speed:5.3,radius:.82,scale:.70,color:'#fb7650'},
    guard:{name:'据点卫士',hp:127,reach:51,damage:12,interval:1.88,speed:4.15,radius:1.02,scale:.91,color:'#f09858'},
    mortar:{name:'曲射机',hp:123,reach:62,damage:30,interval:8.9,speed:3.25,radius:1.12,scale:.92,color:'#ffaa69'},
    drone:{name:'猎隼无人机',hp:72,reach:53,damage:18,interval:5.3,speed:7.1,radius:1.03,scale:1.02,color:'#d7aaff',air:true},
    ram:{name:'撞锤机',hp:132,reach:29,damage:27,interval:6.5,speed:6.2,radius:1.10,scale:.97,color:'#ff6e4c'},
    shield:{name:'重盾机',hp:150,reach:39,damage:14,interval:1.95,speed:3.95,radius:1.17,scale:1.12,color:'#f5b86d'},
  };
  const weapons={
    rifle:{name:'线圈步枪',interval:.165,damage:34,color:'#ffe0a2'},
    rail:{name:'穿甲磁轨',interval:.66,damage:105,color:'#68d0ff'},
    arc:{name:'电弧投射器',interval:.44,damage:61,color:'#ad9cff'},
  };
  const supplies=[
    ['gear-start','med',-4,10,48],['gear-platform','rail',-18,103,10],
    ['gear-depot','med',4.8,123,58],['gear-pump-entry','med',-2,145,62],
    ['gear-pump','arc',0,195,15],['gear-pump-med','med',6,204,58],
    ['gear-garage','rail',18,263,10],['gear-civic','med',-10,277,62],
    ['gear-plaza','arc',4,301,13],['gear-staging-med','med',-5.5,301,76],
    ['gear-west','med',-17,332,58],['gear-east','med',18.8,357,58],
  ].map(([id,kind,x,s,amount])=>({id,kind,x,s,amount}));
  const points={
    entry:{x:0,s:51,label:'电车桥口'},
    depot:{x:0,s:126,label:'调度台'},
    pumpControl:{x:-5.5,s:184,label:'排水阀'},
    pump:{x:-3,s:218,label:'泵房出口'},
    power:{x:5,s:282,label:'配电台'},
    boss:{x:0,s:348,label:'封炉'},
    syncLeft:{x:-19,s:334,label:'左终端'},
    syncRight:{x:19,s:334,label:'右终端'},
    breaker:{x:0,s:379,label:'换热站开关'},
  };
  const stages=[
    {place:'电车桥下',title:'打开进城通道',detail:'清除守军，前往桥口。靠近队友长按 E 可维修。',point:'entry',intro:['钟摆','我认得那对脚。封炉还是市政机甲时，我在桥上见过它。']},
    {place:'旧电车站',title:'夺回调度台',detail:'沿左侧坡道上站台，或走街面维修道。清掉守军，长按 E 接入。',point:'depot',intro:['楔石','上层是旧站台，能看到侧门。地面那条维修道更隐蔽。你选路。']},
    {place:'地下检修通道',title:'穿过泵房',detail:'重启排水阀，击退巡防机兵，再前往泵房出口。',point:'pump',intro:['避难区','这里是白环地下避难区。换热站还在运行，有人能听见吗？']},
    {place:'市政街口',title:'夺回配电站',detail:'右侧车道通往停车楼上层。清掉守军，长按 E 接通配电站。',point:'power',intro:['回声','我读到改装记录了。封锁军把封炉的肩部换热器接进了武器电源。']},
    {place:'中央换热广场',title:'击毁重型机甲「封炉」',detail:'利用广场掩体换位，注意传感器和前方地面的攻击预警。',point:'boss',intro:['楔石','闸门动了。那东西又回来了！']},
    {place:'中央换热站',title:'恢复民用供热',detail:'靠近换热站开关，按 E 合闸。',point:'breaker',intro:['回声','封炉停下来了。民用回路要在门边手动合闸。还是老规矩。']},
  ];
  // Waves enter from authored street and service entrances.
  const waves=[
    [[0,[[-11,28,'light'],[12,35,'light']]], [13,[[-9,63,'light'],[11,65,'guard']]],
     [29,[[-19,64,'light'],[20,68,'drone']]]],
    [[0,[[-15,79,'guard'],[12,91,'light'],[19,103,'shield'],[-17,99,'light'],[7,115,'mortar']]],
     [22,[[-17,130,'drone'],[-16,136,'guard'],[16,127,'light'],[18,133,'ram']]],
     [48,[[-15,111,'guard'],[15,132,'drone'],[2,136,'shield']]],
     [71,[[-22,135,'light'],[-13,140,'mortar'],[16,139,'ram'],[20,136,'guard']]]],
    [[0,[[4,156,'light'],[-10,165,'ram'],[12,174,'guard'],[-15,182,'light']]],
     [19,[[-13,190,'light'],[10,199,'shield'],[14,195,'light'],[-12,210,'ram']]],
     [45,[[8,215,'mortar'],[15,220,'drone'],[-13,221,'guard']]],
     [64,[[-9,224,'guard'],[6,225,'ram'],[19,223,'light']]]],
    [[0,[[-16,238,'guard'],[14,244,'light'],[17,255,'drone'],[-21,260,'light'],[-13,272,'mortar']]],
     [25,[[20,283,'ram'],[-19,281,'light'],[21,288,'guard'],[-15,289,'shield'],[2,287,'drone']]],
     [51,[[-23,286,'light'],[20,294,'ram'],[5,295,'mortar'],[-10,295,'guard']]],
     [78,[[-23,289,'drone'],[17,297,'shield'],[-12,296,'guard'],[21,292,'ram'],[7,291,'light']]]],
  ];
  const gates=[{x:0,s:145,w:58,d:2,h:6,unlock:2},{x:0,s:230,w:58,d:2,h:6,unlock:3},{x:0,s:303,w:58,d:2,h:7.3,unlock:4}];

  function ground(s) {return -5.4*smooth(145,173,s)+5.4*smooth(209,231,s);}
  const decks=[
    {x:-18,w:9,start:77,up:91,down:115,end:131,h:4.4,label:'电车站高台'},
    {x:0,w:7.5,start:169,up:180,down:197,end:211,h:2.4,label:'泵房吊桥'},
    {x:18,w:10,start:245,up:260,down:276,end:292,h:5.6,label:'停车楼上层'},
    {x:-24,w:7,start:310,up:324,down:347,end:361,h:3.8,label:'换热广场外台'},
  ];
  function deckRise(deck,s){
    return deck.h*clamp(Math.min((s-deck.start)/(deck.up-deck.start),(deck.end-s)/(deck.end-deck.down)),0,1);
  }
  function floor(x,s){
    for(const deck of decks)if(s>deck.start&&s<deck.end&&Math.abs(x-deck.x)<=deck.w/2) return ground(s)+deckRise(deck,s);
    return ground(s);
  }
  const entrances=[36.8,61.2,85.6,110,134.4,171,195.4,219.8,244.2,268.6,293]
    .flatMap((s,i)=>[-1,1].map(side=>({id:i+':'+side,s,side,x:side*28.1,phase:i<2?0:i<5?1:i<8?2:3})));
  function entranceFor(phase,x,s){
    const side=x<0?-1:1;
    return entrances.filter(e=>e.phase===phase&&e.side===side).reduce((a,b)=>
      !a||Math.abs(b.s-s)<Math.abs(a.s-s)?b:a,null);
  }
  const blocks=[
    [-13,17,6,8,3.7,'tram'],[11,26,5.5,10,3.85,'tram'],[-4,35,4,3,2.9,'barrier'],[13,48,5,4,3.05,'barrier'],
    [-11,51,3,6,3.2,'column'],[13,64,3.5,5,3.4,'column'],
    [0,79,6,15,3.5,'tram'],[-10,94,5,15,4.5,'station'],[7,103,5,17,3.15,'barrier'],
    [-21.4,111,1.3,5,2.38,'barrier'],[17,118,5,9,3.4,'tram'],[-5,117,4,3,2.75,'barrier'],[7,132,4,4,3.5,'column'],
    [0,158,3.5,7,3.25,'column'],[-14,172,5,5,3.15,'barrier'],[12,180,4.2,6,3.7,'pump'],
    [8,186,5.3,10,4,'pump'],[-9,195,3.8,4.4,3,'column'],[10,204,6,6,3.8,'pump'],[-17,212,6,4,2.9,'barrier'],
    [-11,234,6,7,3.5,'tram'],[13,241,5,4,3.5,'column'],[0,251,9,11,4,'station'],[-16,257,5,4,2.9,'barrier'],
    [12,268,2.2,7,4.2,'column'],[-11,272,5,6,3.7,'pump'],[21.7,283,1.2,5,2.1,'barrier'],[-8,288,5,4,3.2,'barrier'],
    [0,315,8,3,3,'barrier'],[-12,324,5,7,3.9,'pump'],[12,324,5,7,3.9,'pump'],
    [-19,340,2.4,4,3.3,'barrier'],[20,340,5,4,3.3,'barrier'],[-6,342,4,5,2.9,'barrier'],[6,342,4,5,2.9,'barrier'],
    [-14,357,6,5,3.55,'pump'],[14,357,6,5,3.55,'pump'],[-8,370,4,5,3.1,'column'],[8,370,4,5,3.1,'column'],
  ].map(([x,s,w,d,h,kind])=>({x,s,w,d,h,kind}));
  const solids=[...blocks,...gates];
  const covers=blocks.flatMap(o=>[
    {x:o.x-o.w/2-1.55,s:o.s},{x:o.x+o.w/2+1.55,s:o.s},
    {x:o.x,s:o.s-o.d/2-1.55},{x:o.x,s:o.s+o.d/2+1.55},
  ]);
  const side=s=>s>303?32:27;
  const storageKey='frostline-white-ring-v1';
  const checkpoints={0:{x:0,s:2},2:{x:-3,s:138},4:{x:1,s:295}};

  function segmentBox(x,s,tx,ts,box,pad=0) {
    let enter=0,exit=1;
    const clip=(start,delta,low,high)=>{
      if(Math.abs(delta)<1e-7) return start>=low && start<=high;
      const a=(low-start)/delta,b=(high-start)/delta;
      enter=Math.max(enter,Math.min(a,b));
      exit=Math.min(exit,Math.max(a,b));
      return enter<=exit;
    };
    const w=box.w/2+pad,d=box.d/2+pad;
    return clip(x,tx-x,box.x-w,box.x+w)&&clip(s,ts-s,box.s-d,box.s+d)?[enter,exit]:null;
  }

  function walk(a,b,radius,phase) {
    if(b.s<-5||b.s>390||Math.abs(b.x)>side(b.s)-radius) return false;
    for(const o of solids) {
      if(o.unlock!==undefined && phase>=o.unlock) continue;
      if(Math.max(a.s,b.s)<o.s-o.d/2-radius||Math.min(a.s,b.s)>o.s+o.d/2+radius) continue;
      if(segmentBox(a.x,a.s,b.x,b.s,o,radius)) return false;
    }
    if(decks.some(deck=>segmentBox(a.x,a.s,b.x,b.s,{x:deck.x,s:(deck.start+deck.end)/2,w:deck.w,d:deck.end-deck.start}))){
      const count=Math.ceil(distance(a,b)/.55);
      let y=floor(a.x,a.s);
      for(let i=1;i<=count;i++){
        const next=floor(mix(a.x,b.x,i/count),mix(a.s,b.s,i/count));
        if(Math.abs(next-y)>.65)return false;
        y=next;
      }
    }
    return true;
  }

  function trace(a,b,phase) {
    let hit=1;
    for(const o of solids) {
      if(o.unlock!==undefined && phase>=o.unlock) continue;
      if(Math.max(a.s,b.s)<o.s-o.d/2||Math.min(a.s,b.s)>o.s+o.d/2) continue;
      const segment=segmentBox(a.x,a.s,b.x,b.s,o);
      if(!segment||segment[0]>=hit) continue;
      const bottom=floor(o.x,o.s)-.15,top=bottom+o.h+.15;
      const ay=mix(a.y,b.y,segment[0]),by=mix(a.y,b.y,segment[1]);
      if(Math.max(ay,by)<bottom||Math.min(ay,by)>top) continue;
      const dy=b.y-a.y;
      const ratio=ay>=bottom&&ay<=top?segment[0]:(ay>top?top-a.y:bottom-a.y)/dy;
      hit=Math.min(hit,ratio);
    }
    const scans=Math.ceil(distance(a,b)/1.5);
    for(let i=1;i<=scans && i/scans<hit;i++) {
      const t=i/scans;
      if(mix(a.y,b.y,t)<floor(mix(a.x,b.x,t),mix(a.s,b.s,t))+.01) return t;
    }
    return hit;
  }

  function nearestOpen(x,s,radius,phase,limit=13) {
    const target={x,s};
    if(walk(target,target,radius,phase)) return target;
    for(let r=1;r<=limit;r++) for(let i=0;i<12;i++) {
      const angle=i*Math.PI/6;
      const p={x:x+Math.cos(angle)*r,s:s+Math.sin(angle)*r};
      if(walk(p,p,radius,phase)) return p;
    }
    return null;
  }

  function pathfind(start,goal,radius,phase) {
    if(walk(start,goal,radius,phase)) return [goal];
    const spacing=3.0, cols=23, rows=133;
    const point=id=>({x:(id%cols-11)*spacing,s:(Math.floor(id/cols)-1)*spacing});
    const coords=(p)=>({col:clamp(Math.round(p.x/spacing)+11,0,cols-1),row:clamp(Math.round(p.s/spacing)+1,0,rows-1)});
    function gridPoint(p,allowance) {
      const {col,row}=coords(p);
      let best=-1,score=Infinity;
      for(let ds=-3;ds<=3;ds++) for(let dx=-3;dx<=3;dx++){
        if(col+dx<0||col+dx>=cols||row+ds<0||row+ds>=rows)continue;
        const i=(row+ds)*cols+col+dx, cell=point(i), span=distance(p,cell);
        if(span<score&&span<=allowance&&walk(p,cell,radius,phase)){best=i;score=span;}
      }
      return best;
    }
    const from=gridPoint(start,10),to=gridPoint(goal,10);
    if(from<0||to<0)return [];
    const open=[{id:from,score:distance(point(from),goal),cost:0}], cost=new Map([[from,0]]), parent=new Map();
    for(let steps=0;steps<1050&&open.length;steps++){
      let best=0;
      for(let i=1;i<open.length;i++)if(open[i].score<open[best].score)best=i;
      const active=open[best];open[best]=open.at(-1);open.pop();
      if(active.cost!==cost.get(active.id))continue;
      if(active.id===to){
        const result=[goal];
        for(let at=to;at!==from;at=parent.get(at))result.push(point(at));
        result.push(point(from));
        result.reverse();
        let cursor=start,i=0;
        while(i<result.length-1&&walk(cursor,result[i+1],radius,phase))i++;
        return result.slice(i);
      }
      const p=point(active.id),col=active.id%cols,row=Math.floor(active.id/cols);
      for(const [dx,ds,edge] of neighbors){
        if(col+dx<0||col+dx>=cols||row+ds<0||row+ds>=rows)continue;
        const id=(row+ds)*cols+col+dx;
        const nextCost=active.cost+edge;
        if(nextCost>=(cost.get(id)??Infinity))continue;
        const n=point(id);
        if(!walk(p,n,radius,phase))continue;
        parent.set(id,active.id);cost.set(id,nextCost);
        open.push({id,score:nextCost+distance(n,goal)/spacing,cost:nextCost});
      }
    }
    return [];
  }
  const neighbors=[[-1,0,1],[1,0,1],[0,-1,1],[0,1,1],[-1,-1,1.414],[1,-1,1.414],[-1,1,1.414],[1,1,1.414]];

  function hazardSource(h,p){
    if(!h.end)return h;
    const dx=h.end.x-h.x,ds=h.end.s-h.s;
    const t=clamp(((p.x-h.x)*dx+(p.s-h.s)*ds)/Math.max(dx*dx+ds*ds,.001),0,1);
    return {x:h.x+dx*t,s:h.s+ds*t,y:mix(h.y,h.end.y,t)};
  }
  function hazardClearance(h,p){
    const gap=distance(hazardSource(h,p),p);
    if(h.shape==='wave')return Math.max(h.inner-gap,gap-h.radius);
    return gap-h.radius;
  }
  function forwardArmor(unit,from){
    return unit.kind==='shield' && Math.abs(wrap(heading(unit,from)-unit.yaw))<1.01;
  }
  function capacity(allies) {return allies.filter(a=>a.hp>0||a.down>0).length;}
  function readSave(raw) {
    try{
      const value=JSON.parse(raw);
      if(!value||![2,4].includes(value.phase)||!Number.isFinite(value.time)||value.time<0||
        !Number.isFinite(value.hp)||!Array.isArray(value.squad)||value.squad.length!==3||
        !value.squad.every(Number.isFinite)||value.squad.filter(hp=>hp>0).length<2)return null;
      const spent=Array.isArray(value.spent)?[...new Set(value.spent.filter(id=>supplies.some(stock=>stock.id===id)))]:[];
      const special={};
      for(const key of ['rail','arc'])if(Number.isInteger(value.special?.[key]))special[key]=clamp(value.special[key],0,28);
      return {phase:value.phase,time:value.time,hp:clamp(value.hp,1,armor),
        squad:value.squad.map((hp,i)=>clamp(hp,0,roles[i].hp)),
        rescues:Number.isInteger(value.rescues)?Math.max(0,value.rescues):0,
        ...(spent.length?{spent}:{}),...(Object.keys(special).length?{special}:{})};
    }catch{return null;}
  }

  return {clamp,mix,smooth,distance,heading,wrap,rng,armor,rescueWindow,magazine,armorRecovery,teamSignal,squadPost,recoverArmor,shotClearance,roles,enemyTypes,points,stages,waves,
    gates,ground,floor,decks,deckRise,entrances,entranceFor,weapons,supplies,hazardSource,hazardClearance,forwardArmor,
    blocks,covers,walk,trace,nearestOpen,pathfind,capacity,readSave,storageKey,checkpoints};
})();
