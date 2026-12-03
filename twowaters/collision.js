(() => {
  const C = Songgufeng;

  // The projected convex hull keeps the visible corners and sloping faces of solid props.
  function footprint(points) {
    const sorted=points.slice().sort((a,b)=>a.x-b.x || a.s-b.s);
    const cross=(a,b,c)=>(b.x-a.x)*(c.s-a.s)-(b.s-a.s)*(c.x-a.x);
    function chain(list) {
      const hull=[];
      for(const p of list) {
        while(hull.length>1 && cross(hull.at(-2),hull.at(-1),p)<=1e-7) hull.pop();
        hull.push(p);
      }
      return hull.slice(0,-1);
    }
    const hull=[...chain(sorted),...chain(sorted.slice().reverse())];
    const edges=hull.map((a,i)=>{
      const b=hull[(i+1)%hull.length], length=Math.hypot(b.x-a.x,b.s-a.s);
      const nx=(a.s-b.s)/length, ns=(b.x-a.x)/length;
      return {nx,ns,offset:a.x*nx+a.s*ns};
    });
    return {
      edges,
      minX:sorted[0].x,maxX:sorted.at(-1).x,
      minS:Math.min(...sorted.map(p=>p.s)),maxS:Math.max(...sorted.map(p=>p.s)),
    };
  }

  function footprintEntry(shape,x,s,toX,toS,padding=0) {
    if(Math.max(x,toX)<shape.minX-padding || Math.min(x,toX)>shape.maxX+padding ||
      Math.max(s,toS)<shape.minS-padding || Math.min(s,toS)>shape.maxS+padding) return Infinity;
    let enter=0, exit=1;
    for(const {nx,ns,offset} of shape.edges) {
      const start=x*nx+s*ns-offset+padding;
      const end=toX*nx+toS*ns-offset+padding;
      if(start<0 && end<0) return Infinity;
      if(start<0) enter=Math.max(enter,start/(start-end));
      else if(end<0) exit=Math.min(exit,start/(start-end));
      if(enter>exit) return Infinity;
    }
    return enter;
  }

  Object.assign(C,{footprint,footprintEntry,bodyRadius:.38});
})();
