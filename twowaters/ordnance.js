(() => {
  const C = Songgufeng;

  function createOrdnance(scene, world, signals, reduced) {
    const T = THREE, rng = C.random(24209);
    const impacts = [], thrown = [], planes = [], debris = [];
    const directions = Array.from({length:48}, (_,i)=>i/48*Math.PI*2);
    const sparkShape = new T.IcosahedronGeometry(1,0);
    const sparkMat = new T.MeshBasicMaterial({color:'#c58248'});
    const flecks = new T.InstancedMesh(sparkShape,sparkMat,148);
    const temp = new T.Object3D(), color = new T.Color(), prev = new T.Vector3();
    const shellGeo = new T.SphereGeometry(.086,12,8);
    const shellMat = new T.MeshStandardMaterial({color:'#505547',roughness:.71,metalness:.1});
    flecks.frustumCulled=false;
    flecks.count=0;
    scene.add(flecks);

    function warningRing(x,s,radius) {
      const points=directions.map(angle=>{
        const px=x+Math.cos(angle)*radius, ps=s+Math.sin(angle)*radius;
        return new T.Vector3(px,C.ground(px,ps)+.21,-ps);
      });
      const mesh=new T.LineLoop(new T.BufferGeometry().setFromPoints(points),
        new T.LineBasicMaterial({color:'#d99b69',transparent:true,opacity:.29,depthWrite:false}));
      scene.add(mesh);
      return mesh;
    }

    function queue(x,s,radius,delay,kind) {
      impacts.push({x,s,radius,total:delay,remaining:delay,kind,ring:warningRing(x,s,radius)});
      if(kind==='shell') signals.incoming(x,s);
    }

    function aircraft() {
      const craft=new T.Group();
      const steel=new T.MeshStandardMaterial({color:'#535953',roughness:.63,metalness:.16});
      const box=(x,y,z,w,h,d,turn=0)=>{
        const m=new T.Mesh(new T.BoxGeometry(w,h,d),steel);
        m.rotation.y=turn;
        m.position.set(x,y,z);
        craft.add(m);
      };
      const body=new T.Mesh(new T.CapsuleGeometry(.41,4.65,5,12),steel);
      body.rotation.x=Math.PI/2;
      craft.add(body);
      const cockpit=new T.Mesh(new T.SphereGeometry(.39,10,8),
        new T.MeshStandardMaterial({color:'#627076',roughness:.49,metalness:.1}));
      cockpit.scale.set(.88,.69,1.91);
      cockpit.position.set(0,.33,-.39);
      craft.add(cockpit);
      for(const side of [-1,1]) {
        box(side*1.63,-.12,.13,3.8,.155,1.30,.12*side);
        box(side*1.04,.03,2.13,1.91,.11,.57,.12*side);
      }
      box(0,.42,2.13,.12,.86,.71);
      const prop=new T.Mesh(new T.BoxGeometry(1.61,.07,.085),new T.MeshStandardMaterial({color:'#4e4940'}));
      prop.position.z=-2.82;
      craft.add(prop);
      scene.add(craft);
      return {craft,prop};
    }

    function raid(x,s) {
      const flight=aircraft();
      const offset=(rng()-.5)*9;
      Object.assign(flight,{age:0,x,s:s+offset,life:8.1});
      planes.push(flight);
      queue(x-7,s-4,5.0,3.55,'air');
      queue(x+3,s+1,5.7,4.27,'air');
      queue(x+12,s+6,5.4,5.16,'air');
      signals.air(x,s);
    }

    function toss(position,direction) {
      const marker=new T.Mesh(shellGeo,shellMat);
      marker.position.copy(position);
      marker.castShadow=true;
      scene.add(marker);
      const vx=direction.x, vz=direction.z, width=Math.hypot(vx,vz) || 1;
      const strength=13*C.mix(.75,1,C.clamp(width,0,1));
      const velocity=new T.Vector3(vx/width*strength,6.7 + C.clamp(direction.y,-.35,.66)*5.0,vz/width*strength);
      thrown.push({marker,velocity,remaining:2.06,rolling:false});
    }

    function dustAndFlecks(x,y,s,radius,source) {
      world.addDust(x,y+.08,s,radius*1.44,!reduced);
      world.addDust(x+.58,y+.14,s+1.4,radius*.83);
      if(reduced) return;
      const amount=source==='player'?20:29;
      for(let i=0; i<amount && debris.length<flecks.instanceMatrix.count; i++) {
        const angle=rng()*Math.PI*2, speed=radius*(.38+rng()*1.6);
        const duration=.27+rng()*.79;
        debris.push({x,y:y+.26,s,vx:Math.cos(angle)*speed,vs:Math.sin(angle)*speed,vy:2+rng()*8.8,
          duration,t:0,width:.02+rng()*.063,ember:i%3===0});
      }
    }

    function blow(x,s,radius,source) {
      const y=C.ground(x,s);
      dustAndFlecks(x,y,s,radius,source);
      signals.blast(x,s,radius,source);
      if(source!=='player') world.impactTerrain(x,s,radius*.98,source==='air'?1.28:.94);
    }

    function cleanRing(item) {
      scene.remove(item.ring);
      item.ring.geometry.dispose();
      item.ring.material.dispose();
    }

    function cleanPlane(item) {
      scene.remove(item.craft);
      const mats=new Set();
      item.craft.traverse(o=>{
        if(!o.isMesh) return;
        o.geometry.dispose();
        mats.add(o.material);
      });
      for(const m of mats) m.dispose();
    }

    function step(dt) {
      for(let i=impacts.length-1;i>=0;i--) {
        const pending=impacts[i];
        pending.remaining-=dt;
        pending.ring.material.opacity=.16+.42*(1-pending.remaining/pending.total);
        if(pending.remaining>0) continue;
        cleanRing(pending);
        impacts.splice(i,1);
        blow(pending.x,pending.s,pending.radius,pending.kind);
      }
      for(let i=thrown.length-1;i>=0;i--) {
        const item=thrown[i], p=item.marker.position;
        item.remaining-=dt;
        prev.copy(p);
        item.velocity.y-=13.8*dt;
        p.addScaledVector(item.velocity,dt);
        const floor=C.ground(p.x,-p.z)+.09;
        if(p.y<floor) {
          p.y=floor;
          item.velocity.y=Math.abs(item.velocity.y)*.27;
          item.velocity.x*=.62;
          item.velocity.z*=.62;
          if(!item.rolling) signals.land(p.x,-p.z);
          item.rolling=true;
        } else if(world.occludes(prev,p)) {
          p.copy(prev);
          item.velocity.x*=-.34;
          item.velocity.z*=-.34;
        }
        item.marker.rotation.x+=dt*9.4;
        if(item.remaining>0) continue;
        scene.remove(item.marker);
        thrown.splice(i,1);
        blow(p.x,-p.z,5.25,'player');
      }
      for(let i=planes.length-1;i>=0;i--) {
        const item=planes[i];
        item.age+=dt;
        if(item.age>item.life) {
          cleanPlane(item);
          planes.splice(i,1);
          continue;
        }
        const offset=item.age-4.1;
        item.craft.position.set(item.x+offset*31.5, 49+offset*offset*.47, -item.s+offset*13);
        item.craft.rotation.set(-.11, -1.19, -.19 + Math.sin(offset*.41)*.16,'YXZ');
        item.prop.rotation.z+=dt*59;
      }
      for(let i=debris.length-1;i>=0;i--) {
        const d=debris[i];
        d.t+=dt;
        d.vy-=16.2*dt;
        d.x+=d.vx*dt;
        d.y+=d.vy*dt;
        d.s+=d.vs*dt;
        if(d.t>d.duration || d.y<C.ground(d.x,d.s)-.05) debris.splice(i,1);
      }
      for(const [i,d] of debris.entries()) {
        const size=d.width*(1-d.t/d.duration*.68);
        temp.position.set(d.x,d.y,-d.s);
        temp.scale.set(size,size*(d.ember?1.65:.77),size);
        temp.rotation.set(d.t*9,d.t*11,d.t*7);
        temp.updateMatrix();
        flecks.setMatrixAt(i,temp.matrix);
        flecks.setColorAt(i,color.set(d.ember?'#ffedac':'#7f7163').multiplyScalar(d.ember?5.1:1));
      }
      flecks.count=debris.length;
      if(debris.length) flecks.instanceMatrix.needsUpdate=flecks.instanceColor.needsUpdate=true;
    }

    function nearest(x,s) {
      let item=null, best=Infinity;
      for(const pending of impacts) {
        const distance=Math.hypot(x-pending.x,s-pending.s);
        if(distance<17 && distance<best) { item=pending; best=distance; }
      }
      return item;
    }

    function clear() {
      for(const item of impacts) cleanRing(item);
      for(const item of planes) cleanPlane(item);
      for(const item of thrown) scene.remove(item.marker);
      impacts.length=planes.length=thrown.length=debris.length=0;
      flecks.count=0;
    }

    return {queue,raid,toss,step,nearest,clear};
  }

  C.createOrdnance=createOrdnance;
})();
