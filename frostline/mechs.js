(() => {
  const F=Frost,T=THREE;
  const cube=new T.BoxGeometry(1,1,1), sphere=new T.SphereGeometry(1,12,8);
  const tube=new T.CylinderGeometry(1,1,1,12), cap=new T.CylinderGeometry(1,.8,1,8);
  const profile=new T.Shape();
  profile.moveTo(-.36,-.48);profile.lineTo(.36,-.48);profile.lineTo(.48,-.31);profile.lineTo(.48,.30);
  profile.lineTo(.31,.48);profile.lineTo(-.31,.48);profile.lineTo(-.48,.29);profile.lineTo(-.48,-.28);profile.closePath();
  const plate=new T.ExtrudeGeometry(profile,{depth:.88,bevelEnabled:true,bevelSize:.018,bevelThickness:.05,bevelSegments:1,curveSegments:1});
  plate.translate(0,0,-.44);
  const palette=new Map(), paintMap=makeMetal();
  function makeMetal(){
    const c=document.createElement('canvas');c.width=c.height=128;
    const ctx=c.getContext('2d'),rand=F.rng(4873);
    ctx.fillStyle='#a8b2b8';ctx.fillRect(0,0,128,128);
    for(let i=0;i<2300;i++){
      const x=rand()*128,y=rand()*128,alpha=.025+rand()*.16;
      ctx.fillStyle=i%3?'rgba(20,28,35,'+alpha+')':'rgba(245,250,254,'+alpha+')';
      ctx.fillRect(x,y,1+rand()*15,i%31?.6:2.2);
    }
    const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;
    texture.wrapS=texture.wrapT=T.RepeatWrapping;return texture;
  }
  function material(color,type='armor'){
    const key=color+type;
    if(!palette.has(key)){
      const luminous=type==='lit';
      palette.set(key,new T.MeshStandardMaterial({color,map:luminous?null:paintMap,
        roughness:luminous?.39:type==='joint'?.72:.52,metalness:luminous?0:.35,
        bumpMap:luminous?null:paintMap,bumpScale:.09,emissive:luminous?color:'#000000',emissiveIntensity:luminous?2.7:0}));
    }
    return palette.get(key);
  }
  const black=material('#29343c','joint'),seal=material('#404b4c','joint'),steel=material('#9caeb5'),rim=material('#3b505d');
  function part(parent,geo,mat,x,y,z,w,h,d){
    const mesh=new T.Mesh(geo,mat);
    mesh.position.set(x,y,z);mesh.scale.set(w,h,d);mesh.castShadow=mesh.receiveShadow=true;
    parent.add(mesh);return mesh;
  }
  function block(parent,mat,x,y,z,w,h,d){return part(parent,cube,mat,x,y,z,w,h,d);}
  function armor(parent,mat,x,y,z,w,h,d){return part(parent,plate,mat,x,y,z,w,h,d);}
  function joint(parent,x,y,z,r,width){
    const m=part(parent,tube,black,x,y,z,r,width,r);m.rotation.z=Math.PI/2;return m;
  }

  const round=new T.TorusGeometry(1,.15,5,15);
  const jointScratch=new T.Vector3(), rodAxis=new T.Vector3(0,1,0);
  const profiles={
    sniper:{body:1.42,pad:.29,torso:1.06,leg:.39,foot:.49,paint:'#597fa2'},
    tech:{body:1.65,pad:.38,torso:.98,leg:.43,foot:.53,paint:'#509697'},
    assault:{body:1.91,pad:.54,torso:.94,leg:.52,foot:.64,paint:'#567598'},
    shield:{body:1.90,pad:.49,torso:.98,leg:.49,foot:.60,paint:'#ae5348'},
    ram:{body:1.80,pad:.53,torso:.77,leg:.46,foot:.57,paint:'#b75148'},
    mortar:{body:1.71,pad:.43,torso:.91,leg:.47,foot:.53,paint:'#9d4950'},
    boss:{body:1.93,pad:.60,torso:1,leg:.56,foot:.67,paint:'#874749'},
    light:{body:1.35,pad:.27,torso:.87,leg:.35,foot:.45,paint:'#aa4b51'},
    guard:{body:1.66,pad:.41,torso:.92,leg:.43,foot:.54,paint:'#9e5043'},
  };

  function lengthRod(parent,mat,radius){
    return part(parent,tube,mat,0,0,0,radius,1,radius);
  }
  function stretch(mesh,ax,ay,az,bx,by,bz){
    mesh.position.set((ax+bx)*.5,(ay+by)*.5,(az+bz)*.5);
    jointScratch.set(bx-ax,by-ay,bz-az);
    mesh.scale.y=jointScratch.length();
    mesh.quaternion.setFromUnitVectors(rodAxis,jointScratch.normalize());
  }
  function vents(parent,mat,x,y,z,w,count){
    for(let i=0;i<count;i++)block(parent,mat,x,y+i*.071,z,w,.024,.042);
  }

  function drone(accent,scale){
    const root=new T.Group(),body=new T.Group(),rotors=[];
    root.add(body);root.scale.setScalar(scale);
    const paint=material('#a34b56'), lit=material(F.teamSignal.enemy,'lit');
    const panels=material(accent);
    armor(body,paint,0,.73,.06,1.46,.61,1.35);
    armor(body,black,0,.51,-.23,.88,.43,.63);
    const sensor=part(body,sphere,lit,0,.49,-.55,.19,.14,.16);
    for(const s of [-1,1]){
      armor(body,panels,s*.68,.72,.21,.65,.23,1.42).rotation.y=s*.24;
      for(const p of [-1,1]){
        const pod=new T.Group();pod.position.set(s*.91,.69,p*.61);body.add(pod);
        part(pod,tube,paint,0,0,0,.35,.20,.35);
        const guard=part(pod,round,steel,0,.086,0,.29,.29,.24);guard.rotation.x=Math.PI/2;
        const rotor=new T.Group();rotor.position.y=.12;pod.add(rotor);
        block(rotor,black,0,0,0,.51,.022,.08);
        block(rotor,black,0,0,0,.08,.022,.51);
        rotors.push(rotor);
      }
      block(body,lit,s*.46,.77,-.56,.17,.056,.034);
      block(body,lit,s*.48,.77,.72,.19,.056,.05);
    }
    return {root,body,rotors,sensor,scale,flight:true};
  }

  function mech(kind,accent,scale=1){
    if(kind==='drone')return drone(accent,scale);
    const root=new T.Group(),hips=new T.Group(),upper=new T.Group(),rows=[];
    const boss=kind==='boss',cfg=profiles[kind]??profiles.light;
    const faction=F.roles.some(role=>role.id===kind)?'ally':'enemy';
    const signal=F.teamSignal[faction];
    const skin=material(cfg.paint),marking=material(accent),eyes=material(signal,'lit');
    const flankMat=material('#7e8990'),hydraulic=material('#a3b0b3');
    root.scale.setScalar(scale);
    hips.position.y=1.62;root.add(hips);
    upper.position.y=.63;hips.add(upper);
    armor(hips,skin,0,.03,.09,cfg.body*.79,.53,.93);
    part(hips,tube,steel,0,.21,0,.39,.27,.39);
    armor(upper,skin,0,.21,.01,cfg.body,cfg.torso,.96);
    armor(upper,rim,0,.41,-.41,cfg.body*.82,.50,.35);
    armor(upper,black,0,.62,-.20,.94,.53,.86);
    armor(upper,skin,0,.92,-.05,kind==='sniper'?.72:1.05,.41,.93);
    block(upper,eyes,0,.79,-.516,kind==='sniper'?.43:.69,.075,.036);
    vents(upper,flankMat,0,-.04,-.489,.57,4);
    if(kind==='sniper'){
      const viewfinder=part(upper,tube,steel,.19,.88,-.55,.18,.39,.18);
      viewfinder.rotation.x=Math.PI/2;
      part(upper,sphere,eyes,.19,.88,-.75,.104,.104,.035);
      part(upper,tube,steel,-.38,.99,.36,.039,1.03,.039);
      part(upper,sphere,eyes,-.38,1.51,.36,.075,.072,.075);
    }
    for(const sign of [-1,1]){
      const side=sign*(cfg.body*.46+.09);
      armor(upper,skin,side,.32,.09,cfg.pad,.75,.97).rotation.z=sign*.19;
      armor(upper,marking,side,.54,-.39,cfg.pad*.84,.25,.071);
      block(upper,eyes,side,.38,-.423,cfg.pad*.68,.062,.044);
      block(upper,eyes,side,.32,.55,cfg.pad*.69,.071,.05);
      block(upper,eyes,side+sign*cfg.pad*.39,.28,.18,.051,.075,.51);
      armor(upper,flankMat,sign*cfg.body*.35,.085,.51,.32,.59,.29);
      vents(upper,black,sign*cfg.body*.35,-.10,.67,.33,5);

      const thigh=new T.Group(),knee=new T.Group(),foot=new T.Group();
      thigh.position.set(sign*cfg.body*.275,-.07,0);
      knee.position.y=-.75;foot.position.set(0,-.68,-.042);
      hips.add(thigh);thigh.add(knee);knee.add(foot);
      joint(thigh,0,0,0,.23,cfg.leg+.12);
      armor(thigh,skin,sign*.055,-.37,.015,cfg.leg,.68,.59);
      armor(thigh,flankMat,sign*.075,-.33,-.285,cfg.leg*.67,.52,.087);
      const kneeCap=joint(knee,0,.026,0,.205,cfg.leg+.09);
      const stop=part(knee,tube,marking,sign*(cfg.leg*.5+.055),.015,-.008,.12,.028,.12);
      stop.rotation.z=Math.PI/2;
      armor(knee,skin,sign*.028,-.32,-.014,cfg.leg*.88,.59,.55);
      armor(knee,rim,sign*.02,-.18,-.29,cfg.leg*.65,.23,.10);
      const sleeve=lengthRod(thigh,black,.073), piston=lengthRod(thigh,hydraulic,.045);
      const shinBar=lengthRod(knee,steel,.052);
      stretch(shinBar,sign*.18,-.11,.22,sign*.18,-.56,.15);
      armor(foot,seal,0,-.034,-.086,cfg.foot,.28,.78);
      armor(foot,skin,0,.087,.19,cfg.foot*.75,.26,.22);
      const toe=new T.Group();toe.position.set(0,-.065,-.29);foot.add(toe);
      for(const t of [-1,1]){
        armor(toe,rim,t*cfg.foot*.26,-.04,-.13,cfg.foot*.39,.16,.34);
        block(toe,steel,t*cfg.foot*.26,-.05,-.26,cfg.foot*.29,.085,.027);
      }
      rows.push({thigh,knee,foot,toe,sleeve,piston,sign,kneeCap});
    }

    const arm=new T.Group(),elbow=new T.Group(),wrist=new T.Group();
    arm.position.set(cfg.body*.54+.21,.31,-.03);elbow.position.set(.09,-.39,-.06);
    wrist.position.set(0,-.20,-.22);upper.add(arm);arm.add(elbow);elbow.add(wrist);
    joint(arm,.02,.018,0,.19,.45);
    armor(arm,skin,.08,-.17,-.04,.32,.44,.44);
    joint(elbow,0,.01,0,.152,.33);
    armor(elbow,rim,.039,-.10,-.12,.30,.26,.53);
    const barrelGroup=new T.Group();wrist.add(barrelGroup);
    const sniper=kind==='sniper', gunSize=sniper?1.07:.65;
    armor(wrist,skin,.02,0,-.05,sniper?.30:.40,.38,.73);
    armor(wrist,black,.02,.073,-.332,.33,.23,.41);
    const barrel=part(barrelGroup,tube,steel,.02,.032,-.54-gunSize*.36,.069,gunSize,.074);
    barrel.rotation.x=Math.PI/2;
    const cuff=part(barrelGroup,cap,black,.02,.032,-.54-gunSize*.87,.116,.22,.116);
    cuff.rotation.x=Math.PI/2;
    block(wrist,eyes,0,.135,-.16,.13,.040,.29);
    armor(upper,skin,-cfg.body*.56-.12,-.18,-.13,.35,.53,.58);
    joint(upper,-cfg.body*.57-.15,-.34,-.24,.17,.36);
    armor(upper,rim,-cfg.body*.57-.19,-.49,-.46,.36,.32,.61);

    const rig={root,hips,upper,rows,arm,elbow,wrist,barrelGroup,scale};
    if(kind==='tech'){
      armor(upper,skin,0,.32,.66,1.13,.95,.47);
      const array=new T.Group();array.position.set(0,.89,.62);upper.add(array);
      const dish=armor(array,marking,0,.29,.02,.86,.14,.65);dish.rotation.x=.28;
      for(const sign of [-1,1]){
        const mast=part(array,tube,steel,sign*.33,.4,.16,.045,.86,.043);mast.rotation.z=sign*.26;
        part(array,sphere,eyes,sign*.44,.84,.16,.071,.069,.071);
        block(upper,eyes,sign*.44,.44,.91,.093,.43,.055);
      }
      rig.array=array;
    }
    if(kind==='assault'||kind==='shield'){
      const guard=new T.Group();
      guard.position.set(kind==='assault'?-.98:-.48,.03,-.42);
      upper.add(guard);
      armor(guard,marking,0,.06,0,kind==='shield'?1.38:.86,1.27,.28);
      armor(guard,black,0,.06,-.15,kind==='shield'?1.10:.61,1.05,.094);
      block(guard,eyes,0,.27,-.217,kind==='shield'?.82:.42,.055,.04);
      for(const side of [-1,1])armor(guard,skin,side*.27,-.28,-.193,.15,.43,.08);
      const barrier=part(guard,sphere,new T.MeshBasicMaterial({color:signal,wireframe:true,transparent:true,
        opacity:.30,depthWrite:false}),0,.16,-.35,1.08,1.00,.38);
      barrier.castShadow=false;barrier.visible=false;
      rig.guard=guard;rig.barrier=barrier;
    }
    if(kind==='ram'){
      armor(upper,skin,0,.04,-.69,1.84,.52,.59).rotation.x=-.19;
      for(const s of [-1,1])armor(upper,marking,s*.59,.0,-.97,.36,.18,.35);
      armor(hips,black,0,.02,-.58,1.34,.29,.42);
    }
    if(kind==='mortar'){
      const rack=new T.Group();rack.position.set(0,.49,.61);upper.add(rack);
      for(const side of [-1,0,1]){
        part(rack,tube,rim,side*.25,.32,0,.129,.97,.135).rotation.x=.26;
        part(rack,tube,steel,side*.25,.72,.105,.154,.17,.156).rotation.x=.26;
      }
      armor(rack,skin,0,-.14,0,1.10,.38,.62);
      rig.rack=rack;
    }
    if(boss){
      const hot=material('#ff9e59','lit');
      const heart=armor(upper,hot,0,.20,-.55,.63,.52,.27);heart.visible=false;
      armor(upper,skin,0,.43,.38,2.18,1.31,.93);
      rig.plates=[];rig.ports=[];rig.heart=heart;
      for(const side of [-1,1]){
        armor(upper,skin,side*1.18,.37,.18,.72,1.10,1.09);
        rig.plates.push(armor(upper,hot,side*1.12,.39,-.38,.36,.39,.075));
        rig.ports.push(armor(upper,hot,side*.91,.16,-.402,.30,.48,.17));
        for(let i=0;i<3;i++){
          const cannon=part(upper,tube,steel,side*1.23,.73+i*.18,-.60,.107,1.22,.108);
          cannon.rotation.x=Math.PI/2;
          const shell=part(upper,cap,black,side*1.23,.73+i*.18,-1.12,.136,.23,.136);
          shell.rotation.x=Math.PI/2;
        }
      }
    }
    return rig;
  }

  function planted(phase,stride,lift,stance){
    const t=(phase%1+1)%1;
    if(t<stance)return {reach:stride*(.5-t/stance),lift:0};
    const swing=(t-stance)/(1-stance);
    return {reach:stride*(F.smooth(0,1,swing)-.5),lift:Math.sin(swing*Math.PI)*lift};
  }

  function pose(unit,dt,time){
    const m=unit.model,ruined=unit.hp<=0;
    const blend=1-Math.exp(-dt*9);
    const dx=unit.x-(unit.drawX??unit.x),ds=unit.s-(unit.drawS??unit.s);
    const travel=Math.min(.78,Math.hypot(dx,ds));
    unit.drawX=unit.x;unit.drawS=unit.s;
    const speed=unit.speedNow||0,base=F.floor(unit.x,unit.s);
    m.root.rotation.y=unit.yaw;
    unit.recoil=Math.max(0,(unit.recoil||0)-dt*6.6);
    if(m.flight){
      const height=ruined?F.mix(unit.hover??0,0,blend):unit.hover??0;
      if(ruined)unit.hover=height;
      m.root.position.set(unit.x,base+height,-unit.s);
      m.body.rotation.x=F.mix(m.body.rotation.x,-speed*.031+unit.recoil*.17,blend);
      m.body.rotation.z=F.mix(m.body.rotation.z,ruined?.83:Math.sin(time*3.4+unit.id)*.075,blend);
      m.sensor.visible=!ruined;
      for(let i=0;i<m.rotors.length;i++)m.rotors[i].rotation.y+=dt*(i%2?1:-1)*(ruined?9:63);
      return;
    }
    m.root.position.set(unit.x,base-(ruined?.2:0),-unit.s);
    const yawChange=F.wrap(unit.yaw-(unit.drawYaw??unit.yaw));
    unit.drawYaw=unit.yaw;
    const moving=F.smooth(.10,1.18,dt?travel/dt:0);
    unit.walk=F.mix(unit.walk??0,moving,blend);
    const stride=F.mix(.79,1.67,F.smooth(1,7.5,speed));
    unit.gait=(unit.gait??0)+travel/(stride*m.scale);
    const swing=unit.gait*Math.PI*2,look=unit.walk;
    const fall=ruined?(unit.down>0?.86:1.26):0;
    m.root.rotation.z=F.mix(m.root.rotation.z,fall,blend);
    const crouch=unit.duck??0;
    m.hips.position.y=F.mix(m.hips.position.y,(ruined?1.05:1.63-crouch*.32)+Math.cos(swing*2)*.055*look,blend);
    m.upper.rotation.set(-.063*look-crouch*.15+unit.recoil*.19-(unit.chargeGoal?.19:0),.08*Math.sin(swing)*look,
      .051*Math.sin(swing)*look+yawChange*.55);
    const aim=unit.target&&unit.hp>0?.29:0;
    m.arm.rotation.x=F.mix(m.arm.rotation.x,aim-look*.24*Math.sin(swing),blend);
    m.elbow.rotation.x=F.mix(m.elbow.rotation.x,-.18-look*.09+unit.recoil*.21,blend);
    m.barrelGroup.position.z=unit.recoil*.15;
    const cos=Math.cos(unit.yaw),sin=Math.sin(unit.yaw);
    const forward=travel>.001?F.clamp((ds*cos-dx*sin)/travel,-1,1):1;
    const lateral=travel>.001?F.clamp((dx*cos+ds*sin)/travel,-1,1):0;
    m.rows.forEach(({thigh,knee,foot,toe,sleeve,piston,sign},i)=>{
      const part=planted(unit.gait+i*.5,stride*.82,.16+speed*.022,.66-speed*.012);
      const reach=part.reach*forward*look;
      const offset=sign*.44+F.clamp(part.reach*lateral*look,-.15,.15);
      const footX=unit.x+(offset*cos-reach*sin)*m.scale;
      const footS=unit.s+(offset*sin+reach*cos)*m.scale;
      const slope=F.clamp((F.floor(footX,footS)-base)/m.scale,-.27,.30);
      const drop=m.hips.position.y-.24-part.lift*look-slope;
      const span=F.clamp(Math.hypot(reach,drop),.2,1.42);
      const hip=Math.atan2(reach,drop)+Math.acos(F.clamp((.75*.75+span*span-.68*.68)/(2*.75*span),-1,1));
      const bend=Math.acos(F.clamp((.75*.75+.68*.68-span*span)/(2*.75*.68),-1,1))-Math.PI;
      thigh.rotation.set(hip,lateral*.13,sign*.054+.15*lateral*look);
      knee.rotation.x=bend;
      foot.rotation.x=-hip-bend+part.lift*look*.55;
      toe.rotation.x=part.lift*look*1.4;
      const anchorX=sign*.215, tipY=-.75-.31*Math.cos(bend)+.19*Math.sin(bend);
      const tipZ=-.31*Math.sin(bend)+.19*Math.cos(bend);
      stretch(sleeve,anchorX,-.10,.20,anchorX,(-.10+tipY)*.53,(.20+tipZ)*.51);
      stretch(piston,anchorX,-.25,.20,anchorX,tipY,tipZ);
    });
    if(m.guard){
      m.guard.rotation.y=F.mix(m.guard.rotation.y,unit.shield>0?.36:unit.kind==='shield'?.18:-.53,blend);
      m.guard.rotation.z=F.mix(m.guard.rotation.z,unit.shield>0?-.14:.14,blend);
      m.barrier.visible=!ruined&&(unit.shield>0||unit.kind==='shield'&&time>=(unit.disruptedUntil??0));
    }
    if(m.array)m.array.rotation.y=time*(unit.fx>time?4.1:.75);
    if(m.rack)m.rack.rotation.x=F.mix(m.rack.rotation.x,(unit.windup??0)>time?-.32:.49,blend);
    if(m.heart){
      m.heart.visible=unit.stage===3&&unit.vulnerable&&!ruined;
      m.plates.forEach((plate,i)=>{plate.visible=unit.stage===1&&unit.activeModule===i&&time<unit.moduleUntil&&unit.parts[i]>0&&!ruined;});
      m.ports.forEach((port,i)=>{port.visible=unit.stage===2&&unit.vulnerable&&unit.ventSide===(i?1:-1)&&!ruined;});
    }
  }

  function playerView(camera){
    const root=new T.Group();camera.add(root);
    const paint=material('#657680'),stripe=material('#d99e66'),cool=material('#81d5ee','lit'),violet=material('#b996f8','lit');
    armor(root,paint,0,-.075,-.07,.26,.31,.65);
    armor(root,black,0,-.114,.20,.34,.35,.46);
    armor(root,paint,0,-.021,-.37,.23,.28,.47);
    block(root,stripe,0,.112,-.20,.17,.041,.21);
    block(root,rim,.137,-.025,.05,.052,.18,.40);
    const bar=part(root,tube,steel,0,.025,-.60,.067,.47,.071);bar.rotation.x=Math.PI/2;
    const end=part(root,cap,black,0,.025,-.825,.1,.145,.105);end.rotation.x=Math.PI/2;
    for(let i=0;i<7;i++)block(root,black,0,.129,-.11-i*.037,.12,.03,.016);
    block(root,rim,0,.17,.008,.18,.047,.17);
    block(root,rim,-.083,.219,-.005,.033,.10,.095);
    block(root,rim,.083,.219,-.005,.033,.10,.095);
    block(root,cool,0,.235,-.006,.034,.022,.018);
    for(const side of [-1,1]){
      ventSide(root,side);
      armor(root,rim,side*.147,-.04,.19,.065,.21,.27);
      for(const offset of [-.37,.02,.16]){
        const bolt=part(root,tube,steel,side*.151,.054,offset,.029,.017,.029);
        bolt.rotation.z=Math.PI/2;
      }
    }
    function ventSide(parent,side){
      for(let i=0;i<7;i++)block(parent,black,side*.127,-.015,-.42+i*.030,.03,.066,.018);
    }
    const arm=new T.Group(), fore=new T.Group();
    arm.position.set(.17,-.24,.20);fore.position.set(-.18,-.22,-.28);root.add(arm,fore);
    for(const [hand,len] of [[arm,.57],[fore,.68]]){
      armor(hand,rim,0,0,.16,.24,.24,len);
      armor(hand,paint,0,.024,.29,.28,.27,len*.62);
      joint(hand,0,.01,-.072,.13,.31);
      armor(hand,paint,0,.024,-.176,.22,.19,.32);
      for(let i=0;i<4;i++){
        armor(hand,seal,(i-1.5)*.052,.082,-.294,.042,.085,.13);
        armor(hand,steel,(i-1.5)*.052,.107,-.32,.038,.045,.083);
      }
      const actuator=lengthRod(hand,steel,.026);
      stretch(actuator,.11,-.08,.32,.074,.062,-.14);
    }
    const chamber=new T.Group();chamber.position.set(0,.09,.14);root.add(chamber);
    armor(chamber,steel,0,0,0,.18,.11,.24);
    block(chamber,cool,0,.062,-.05,.10,.018,.16);
    const modules={rail:new T.Group(),arc:new T.Group()};
    for(const m of Object.values(modules)){root.add(m);m.visible=false;}
    for(const side of [-1,1]){
      armor(modules.rail,steel,side*.13,.042,-.60,.056,.24,.67);
      block(modules.rail,cool,side*.069,.099,-.62,.023,.035,.64);
      for(let i=0;i<4;i++)block(modules.rail,rim,side*.151,.052,-.37-i*.12,.04,.23,.048);
      armor(modules.arc,rim,side*.18,.02,-.37,.16,.28,.59);
      part(modules.arc,tube,violet,side*.178,.047,-.39,.068,.54,.069).rotation.x=Math.PI/2;
      for(let i=0;i<3;i++)part(modules.arc,tube,steel,side*.178,.047,-.21-i*.14,.086,.035,.086).rotation.x=Math.PI/2;
    }
    root.userData={arm,fore,modules,chamber};
    root.traverse(part=>{
      if(!part.isMesh)return;
      part.castShadow=false;part.receiveShadow=false;part.frustumCulled=false;
      part.material=part.material.clone();part.material.fog=false;
    });
    return root;
  }

  function poseView(root,weapon,phase,swing,recoil,power){
    const {arm,fore,modules,chamber}=root.userData;
    arm.rotation.set(.04+swing*.27-recoil*.09,.13-power*.05,-.22);
    fore.rotation.set(.17-swing*.61-recoil*.12,-.57+swing*.16,.30+.023*Math.sin(phase));
    chamber.position.z=.14+recoil*.106;
    for(const [kind,part] of Object.entries(modules))part.visible=kind===weapon;
  }

  function createEffects(scene) {
    const traces=[],bits=[];
    const streak=new T.BoxGeometry(1,1,1),spark=new T.IcosahedronGeometry(1,0);
    const instances=new T.InstancedMesh(spark,new T.MeshBasicMaterial({color:0xffffff}),240);
    instances.frustumCulled=false;instances.count=0;scene.add(instances);
    const pivot=new T.Object3D(),tint=new T.Color(),up=new T.Vector3(0,0,1),vector=new T.Vector3(), rand=F.rng(340);
    const colors={player:'#ffe0a2',ally:F.teamSignal.ally,enemy:F.teamSignal.enemy,enemyBeam:'#ff585d',boss:'#ffac6f',repair:'#5dedd2',
      rail:'#75dcff',pulse:'#77ffdb',arc:'#c6adff'};
    function trail(a,b,type){
      if(traces.length>36)return;
      const dist=F.distance(a,b);
      if(dist<.08)return;
      const color=new T.Color(colors[type]).multiplyScalar(type==='boss'?3.4:2.2);
      const m=new T.Mesh(streak,new T.MeshBasicMaterial({color,transparent:true,depthWrite:false}));
      m.position.set((a.x+b.x)*.5,(a.y+b.y)*.5,-(a.s+b.s)*.5);
      vector.set(b.x-a.x,b.y-a.y,a.s-b.s);
      const width=type==='boss'||type==='enemyBeam'?.087:type==='rail'?.055:type==='arc'?.059:type==='pulse'?.043:type==='repair'?.049:.028;
      m.scale.set(width,width,vector.length());
      m.quaternion.setFromUnitVectors(up,vector.normalize());scene.add(m);
      traces.push({m,life:.12,total:.12});
    }
    function burst(x,y,s,kind,strength=1){
      const count=Math.floor(9*strength);
      for(let i=0;i<count&&bits.length<instances.instanceMatrix.count;i++){
        const angle=rand()*Math.PI*2,scale=.03+rand()*.095*strength;
        bits.push({x,y,s,vx:Math.cos(angle)*(1+rand()*8),vs:Math.sin(angle)*(1+rand()*8),
          vy:2+rand()*5.8,scale,age:0,life:.16+rand()*.55,color:colors[kind]});
      }
    }
    function clear(){
      for(const {m} of traces){scene.remove(m);m.material.dispose();}
      traces.length=bits.length=instances.count=0;
    }
    function step(dt){
      for(let i=traces.length-1;i>=0;i--){
        const t=traces[i];t.life-=dt;
        if(t.life>0)t.m.material.opacity=t.life/t.total;
        else{scene.remove(t.m);t.m.material.dispose();traces.splice(i,1);}
      }
      for(let i=bits.length-1;i>=0;i--){
        const b=bits[i];b.age+=dt;b.x+=b.vx*dt;b.s+=b.vs*dt;b.y+=b.vy*dt;b.vy-=17*dt;
        if(b.age>=b.life||b.y<F.floor(b.x,b.s))bits.splice(i,1);
      }
      for(const [i,b] of bits.entries()){
        pivot.position.set(b.x,b.y,-b.s);pivot.scale.setScalar(b.scale*(1-b.age/b.life*.8));pivot.updateMatrix();
        instances.setMatrixAt(i,pivot.matrix);instances.setColorAt(i,tint.set(b.color).multiplyScalar(4.1));
      }
      instances.count=bits.length;
      if(bits.length)instances.instanceMatrix.needsUpdate=instances.instanceColor.needsUpdate=true;
    }
    return {trail,burst,step,clear};
  }

  function createSound(){
    let ctx,master,buffer,level=.62,ambience,filter;
    function start(){
      const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
      if(!Audio)return;
      if(!ctx){
        ctx=new Audio();master=ctx.createGain();master.gain.value=level*.34;master.connect(ctx.destination);
        buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
        const samples=buffer.getChannelData(0),rand=F.rng(77);
        for(let i=0;i<samples.length;i++)samples[i]=rand()*2-1;
        const loop=ctx.createBufferSource();loop.buffer=buffer;loop.loop=true;
        filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=420;
        ambience=ctx.createGain();ambience.gain.value=.045;
        loop.connect(filter).connect(ambience).connect(master);loop.start();
      }
      ctx.resume().catch(()=>{});
    }
    function tone(hz,to,duration,volume,kind='sine',pan=0){
      if(!ctx||ctx.state!=='running')return;
      const now=ctx.currentTime,osc=ctx.createOscillator(),gain=ctx.createGain(),spatial=ctx.createStereoPanner();
      osc.type=kind;osc.frequency.setValueAtTime(hz,now);osc.frequency.exponentialRampToValueAtTime(to,now+duration);
      gain.gain.setValueAtTime(volume,now);gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
      spatial.pan.value=pan;osc.connect(gain).connect(spatial).connect(master);
      osc.start(now);osc.stop(now+duration+.01);
    }
    function noise(duration,hertz,volume,pan=0){
      if(!ctx||ctx.state!=='running')return;
      const now=ctx.currentTime,b=ctx.createBufferSource(),l=ctx.createBiquadFilter(),g=ctx.createGain(),p=ctx.createStereoPanner();
      b.buffer=buffer;l.type='lowpass';l.frequency.setValueAtTime(hertz,now);l.frequency.exponentialRampToValueAtTime(170,now+duration);
      p.pan.value=pan;g.gain.value=volume;g.gain.exponentialRampToValueAtTime(.0001,now+duration);
      b.connect(l).connect(g).connect(p).connect(master);b.start(now,Math.random());b.stop(now+duration+.01);
    }
    return {start,volume(v){level=v;if(master)master.gain.value=v*.34;},
      scene(inside,live){if(ambience){ambience.gain.setTargetAtTime(live?(inside?.029:.063):.001,ctx.currentTime,.3);filter.frequency.setTargetAtTime(inside?280:530,ctx.currentTime,.36);}},
      shot(type,pan=0,v=1){const heavy=type==='boss';noise(heavy?.56:.18,heavy?2900:4600,(heavy?.73:.51)*v,pan);tone(heavy?102:166,heavy?39:88,heavy?.48:.14,.17*v,'triangle',pan);},
      foot(power){noise(.18,540,.095*power);tone(73,43,.12,.075*power,'sine');},
      warn(pan){tone(542,361,.29,.14,'triangle',pan);},
      click(){tone(592,404,.11,.14,'sine');},
      heal(){tone(370,701,.28,.14,'sine');}};
  }
  Object.assign(F,{mech,pose,playerView,poseView,createEffects,createSound});
})();
