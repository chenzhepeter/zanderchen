(() => {
  const C = Songgufeng;
  const bombardment = {
    mortar:{label:'迫击炮', delay:2.7, craterRadius:.78, depth:.72, damage:30, color:'#f2c58b', weight:1},
    heavy:{label:'重炮', delay:3.8, craterRadius:1, depth:2.30, damage:59, color:'#ff8956', weight:1.55},
    air:{label:'空袭', delay:4.1, craterRadius:.94, depth:1.55, damage:40, color:'#f0a85d', weight:1.25},
  };

  function createStationPressure() {
    let anchor, dwell, lockout, shots;
    function reset() {
      anchor=null;
      dwell=lockout=shots=0;
    }
    function check(player, dt, stage, eligible, nearby) {
      lockout=Math.max(0,lockout-dt);
      if(!eligible || !anchor || Math.hypot(player.x-anchor.x,player.s-anchor.s)>5.2) {
        anchor=eligible?{x:player.x,s:player.s}:null;
        dwell=0;
        return null;
      }
      dwell+=dt;
      if(nearby || lockout>0 || dwell<(stage===4?11.2:13.2)) return null;
      const kind=stage===4 || shots%2===1?'heavy':'mortar';
      shots++;
      lockout=kind==='heavy'?15:13;
      dwell=0;
      return {x:player.x,s:player.s,kind,radius:kind==='heavy'?7.2:5.5,delay:bombardment[kind].delay};
    }
    reset();
    return {check,reset};
  }

  function nearestStrike(impacts,x,s) {
    let item=null, best=Infinity;
    for(const pending of impacts) {
      const distance=Math.hypot(x-pending.x,s-pending.s);
      if(distance>34) continue;
      const score=distance<=pending.radius ? pending.remaining*.85 :
        10+(distance-pending.radius)*.38+pending.remaining*.72;
      if(score<best) { item=pending; best=score; }
    }
    return item;
  }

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
    const streakShape = new T.CylinderGeometry(.024,.115,1,5);
    const streakMats = Object.fromEntries(Object.entries(bombardment).map(([kind,spec])=>[kind,
      new T.MeshBasicMaterial({color:new T.Color(spec.color).multiplyScalar(3.6),fog:false})]));
    const up = new T.Vector3(0,1,0), flight = new T.Vector3();
    flecks.frustumCulled=false;
    flecks.count=0;
    scene.add(flecks);

    function warningRing(x,s,radius,spec) {
      const points=directions.map(angle=>{
        const px=x+Math.cos(angle)*radius, ps=s+Math.sin(angle)*radius;
        return new T.Vector3(px,C.ground(px,ps)+.21,-ps);
      });
      const mesh=new T.LineLoop(new T.BufferGeometry().setFromPoints(points),
        new T.LineBasicMaterial({color:spec.color,transparent:true,opacity:.29,depthWrite:false}));
      scene.add(mesh);
      return mesh;
    }

    function queue(x,s,radius,kind,delay=bombardment[kind].delay) {
      const spec=bombardment[kind];
      const streak=reduced?null:new T.Mesh(streakShape,streakMats[kind]);
      if(streak) {
        streak.visible=false;
        scene.add(streak);
      }
      impacts.push({x,s,radius,total:delay,remaining:delay,kind,
        ring:warningRing(x,s,radius,spec),streak});
      if(kind!=='air') signals.incoming(x,s);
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
      queue(x-7,s-4,5.0,'air',3.55);
      queue(x+3,s+1,5.7,'air',4.27);
      queue(x+12,s+6,5.4,'air',5.16);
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
      const weight=bombardment[source]?.weight??.72;
      world.addDust(x,y+.08,s,radius*1.44,weight,!reduced);
      world.addDust(x+.58,y+.14,s+1.4,radius*.83);
      if(weight>1) world.addDust(x-1.0,y+.90,s-.72,radius*1.08,weight);
      if(reduced) return;
      const amount=Math.round(25*weight);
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
      const spec=bombardment[source];
      if(spec) world.impactTerrain(x,s,radius*spec.craterRadius,spec.depth);
    }

    function cleanRing(item) {
      scene.remove(item.ring);
      if(item.streak) scene.remove(item.streak);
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
        if(pending.remaining>0) {
          const ramp=1-pending.remaining/pending.total;
          pending.ring.material.opacity=.23+.52*ramp;
          if(pending.streak && pending.remaining<.57) {
            const {x,s,kind,streak,remaining}=pending;
            flight.set(kind==='air'?-.82:.33,1,kind==='heavy'?-.46:.17).normalize();
            streak.visible=true;
            streak.scale.y=kind==='heavy'?7.4:4.0;
            streak.position.set(x,C.ground(x,s)+.22,-s).addScaledVector(flight,remaining*122+streak.scale.y*.5);
            streak.quaternion.setFromUnitVectors(up,flight);
          }
          continue;
        }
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

    function clear() {
      for(const item of impacts) cleanRing(item);
      for(const item of planes) cleanPlane(item);
      for(const item of thrown) scene.remove(item.marker);
      impacts.length=planes.length=thrown.length=debris.length=0;
      flecks.count=0;
    }

    return {queue,raid,toss,step,clear,nearest:(x,s)=>nearestStrike(impacts,x,s),pending:impacts};
  }

  Object.assign(C,{createOrdnance,createStationPressure,nearestStrike,bombardment});
})();
