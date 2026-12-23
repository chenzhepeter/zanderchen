// The 56vmin reticle spans 16 degrees. Match its original focal length
// with a single full-canvas projection, including on a portrait display.
export function scopeFov(width,height){
  const diameter=.56*Math.max(1,Math.min(width,height));
  return 360/Math.PI*Math.atan(Math.tan(8*Math.PI/180)*Math.max(1,height)/diameter);
}

// Physical pixel budgets also bound fill cost on high-DPI screens.
export const profiles={
  low:{key:'low',name:'流畅',aa:false,dpr:.94,pixels:1550000,min:.70,target:90,
    shadows:false,shadowSize:0,dynamicShadows:false,shafts:false,dust:false,details:false},
  balanced:{key:'balanced',name:'均衡',aa:true,dpr:1.2,pixels:2350000,min:.75,target:60,
    shadows:true,shadowSize:1024,dynamicShadows:false,shafts:true,dust:false,details:true},
  high:{key:'high',name:'精细',aa:true,dpr:1.55,pixels:3500000,min:.8,target:60,
    shadows:true,shadowSize:1536,dynamicShadows:true,shafts:true,dust:true,details:true},
  ultra:{key:'ultra',name:'极致',aa:true,dpr:2,pixels:5800000,min:.85,target:60,
    shadows:true,shadowSize:2048,dynamicShadows:true,shafts:true,dust:true,details:true},
};

export function pixelDensity(profile,width,height,dpr,scale){
  return Math.min(profile.dpr,dpr,Math.sqrt(profile.pixels/Math.max(1,width*height)))*scale;
}

export function summarize(samples){
  if(!samples.length)return null;
  const sorted=samples.slice().sort((a,b)=>a-b),n=sorted.length;
  const percentile=p=>sorted[Math.ceil(n*p)-1];
  const tail=Math.ceil(n*.01);
  return {
    mean:sorted.reduce((a,b)=>a+b,0)/n,
    median:percentile(.5),p95:percentile(.95),p99:percentile(.99),
    low:1000*tail/sorted.slice(-tail).reduce((a,b)=>a+b,0),
  };
}

// A slow tab switch or a single shader compile must not blur the next room.
// Stop reducing resolution when the simulation dominates, or GPU samples
// show ample headroom. A 60Hz display never needs to chase a 90Hz budget.
export function resolutionControl(){
  let span=0,logicTime=0,gpuTime=0,gpuCount=0,fast=0,slow=0,highRefresh=false;
  const intervals=[];
  function clear(){span=logicTime=gpuTime=gpuCount=intervals.length=0;}
  return {
    reset(){clear();fast=slow=0;highRefresh=false;},
    step(profile,scale,ms,logic,gpu){
      if(!(ms>0))return scale;
      intervals.push(ms);
      span+=ms;logicTime+=logic;
      if(gpu!=null){gpuTime+=gpu;gpuCount++;}
      if(span<1000||intervals.length<6)return scale;
      const {median,p95}=summarize(intervals);
      if(median<13)highRefresh=true;
      const goal=1000/(highRefresh?profile.target:60);
      const cpuBound=logicTime/intervals.length>goal*.64;
      const gpuFree=gpuCount>=2&&gpuTime/gpuCount<goal*.64;
      const over=(median>goal*1.17||p95>goal*1.55)&&!cpuBound&&!gpuFree;
      const headroom=median<=goal*1.04&&p95<goal*1.14&&(!gpuCount||gpuTime/gpuCount<goal*.86);
      clear();
      slow=over?slow+1:0;fast=headroom?fast+1:0;
      if(slow>=2||over&&median>goal*2.1){
        slow=0;
        return Math.max(profile.min,Math.round((scale-(median>goal*1.65?.1:.05))*100)/100);
      }
      if(fast>=4){
        fast=0;
        return Math.min(1,Math.round((scale+.04)*100)/100);
      }
      return scale;
    },
  };
}

// Optional asynchronous WebGL timer. Never wait for a query result on the
// animation thread; unsupported drivers just report frame intervals.
export function gpuTimer(renderer){
  const gl=renderer.getContext(),ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
  let active,pending;
  return {
    start(){
      if(!ext||pending||active||gl.isContextLost())return;
      active=gl.createQuery();
      if(active)gl.beginQuery(ext.TIME_ELAPSED_EXT,active);
    },
    end(){
      if(!active)return;
      gl.endQuery(ext.TIME_ELAPSED_EXT);pending=active;active=null;
    },
    poll(){
      if(!pending||!gl.getQueryParameter(pending,gl.QUERY_RESULT_AVAILABLE))return null;
      const time=gl.getParameter(ext.GPU_DISJOINT_EXT)?null:gl.getQueryParameter(pending,gl.QUERY_RESULT)/1e6;
      this.reset();
      return time>0?time:null;
    },
    reset(){if(pending)gl.deleteQuery(pending);pending=null;},
  };
}

export function performancePanel(panel){
  const graph=panel.querySelector('canvas'),ctx=graph.getContext('2d');
  const timing=panel.querySelector('[data-time]'),draw=panel.querySelector('[data-draw]');
  const quality=panel.querySelector('[data-quality]'),tail=panel.querySelector('[data-tail]');
  const history=[];
  let elapsed=0,refresh=0,latestGPU=null;
  return {
    reset(){history.length=0;elapsed=refresh=0;latestGPU=null;},
    record(ms,renderer,profile,gpu){
      if(panel.hidden||ms<=0)return;
      if(gpu!=null)latestGPU=gpu;
      history.push(ms);elapsed+=ms;
      // A rolling five-second window, bounded even on very fast panels.
      while(history.length>1&&(elapsed-history[0]>=5000||history.length>960))elapsed-=history.shift();
      refresh+=ms;
      if(refresh<250||history.length<2)return;
      refresh=0;
      const stats=summarize(history),{calls,triangles}=renderer.info.render;
      const view=renderer.domElement;
      quality.textContent=profile.name+' · '+view.width+' × '+view.height;
      timing.textContent='均值 '+stats.mean.toFixed(1)+' ms · GPU '+(latestGPU==null?'—':latestGPU.toFixed(1)+' ms');
      tail.textContent='1% Low '+stats.low.toFixed(stats.low<10?1:0)+' FPS · P95 '+stats.p95.toFixed(1)+' ms · P99 '+stats.p99.toFixed(1)+' ms';
      draw.textContent=calls+' 次绘制 · '+triangles.toLocaleString('zh-CN')+' 三角形';
      const w=graph.width,h=graph.height;
      ctx.clearRect(0,0,w,h);
      const limit=Math.max(36,Math.ceil(stats.p95/10)*12);
      ctx.fillStyle='#efc88c77';ctx.fillRect(0,h-16.67*h/limit,w,2);
      ctx.beginPath();
      let t=0;
      for(const v of history){
        t+=v;
        ctx.lineTo(w*(1-(elapsed-t)/5000),h-Math.min(1,v/limit)*(h-2));
      }
      ctx.strokeStyle='#93f1cc';ctx.lineWidth=2.5;ctx.stroke();
    },
  };
}
