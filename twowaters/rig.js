(() => {
  const T = THREE, C = Songgufeng;
  const geometryCache = new Map();
  const crouchPoses = {peek:.62,sidestep:.46,evade:.31,crouch:1,crouchAim:1,seated:1};
  const gunOrigin=new T.Vector3(), gunEnd=new T.Vector3();
  let weaponGeometry;
  const color = new T.Color();

  function wovenMaterial(fog) {
    const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: .87, fog });
    material.onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec3 restPosition;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        restPosition = position;
      `);
      shader.fragmentShader = 'varying vec3 restPosition;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        vec2 fibres = restPosition.xy * vec2(530., 720.) + restPosition.zz * vec2(360., -300.);
        vec2 footprint = fwidth(fibres);
        float pattern = sin(fibres.x)*sin(fibres.y)*(1.-smoothstep(.65,2.8,max(footprint.x,footprint.y)));
        float clothWeight = 1.-smoothstep(1.51,1.62,restPosition.y);
        diffuseColor.rgb *= 1.+pattern*.10*clothWeight;
      `);
    };
    return material;
  }

  const cloth = wovenMaterial(true), firstPersonCloth = wovenMaterial(false);

  function meshBuilder(rolls = 24) {
    const positions = [], shades = [], indices = [], joints = [], weights = [];

    function vertex(x,y,z,paint,light,[joint,adjacent,weight]) {
      positions.push(x,y,z);
      color.set(paint).multiplyScalar(light);
      shades.push(color.r,color.g,color.b);
      joints.push(joint,adjacent,0,0);
      weights.push(weight,1-weight,0,0);
    }

    function connect(first,row,n,segments) {
      const a=first+row*segments+n, b=first+row*segments+(n+1)%segments;
      indices.push(a,b,a+segments,b,b+segments,a+segments);
    }

    function loft(rows, palette, binding, shape = null) {
      const first = positions.length / 3;
      rows.forEach(([x, y, z, rx, rz], row) => {
        const selected = Array.isArray(palette) ? palette[row % palette.length] : palette;
        const jointWeights=binding(y);
        for (let n = 0; n < rolls; n++) {
          const angle = 2 * Math.PI * n / rolls;
          const u = Math.cos(angle), v = Math.sin(angle);
          const wrinkling = 1 + Math.sin(row * 2.8 + n * .72) * .035 + Math.sin(n * 2.1 - row) * .021;
          const offset = shape ? shape(u, v, y) : 0;
          vertex(x+u*rx*wrinkling,y,z+v*rz*wrinkling+offset,selected,
            .97+u*.045+Math.sin(n*4.12+row*8.3)*.052,jointWeights);
          if(row<rows.length-1) connect(first,row,n,rolls);
        }
      });
    }

    function ribbon(rows, paint, binding) {
      const first=positions.length/3, sides=8;
      for(const [i,[x,y,z,width,depth]] of rows.entries()) {
        const previous=rows[Math.max(0,i-1)], next=rows[Math.min(rows.length-1,i+1)];
        const dx=previous[0]-next[0], dy=previous[1]-next[1];
        const scale=Math.hypot(dx,dy)||1;
        const jointWeights=binding(y);
        for(let n=0;n<sides;n++) {
          const angle=n/sides*Math.PI*2;
          const across=Math.cos(angle)*width, raised=Math.sin(angle)*depth;
          vertex(x+dy/scale*across,y-dx/scale*across,z+raised,paint,.94+.1*Math.cos(angle),jointWeights);
          if(i<rows.length-1) connect(first,i,n,sides);
        }
      }
    }

    function ellipsoid(x, y, z, w, h, d, paint, bone, rings = 8) {
      const rows = Array.from({ length: rings + 1 }, (_, i) => {
        const angle = i / rings * Math.PI;
        const radius = Math.max(.007, Math.sin(angle));
        return [x, y + Math.cos(angle) * h, z, w * radius, d * radius];
      });
      loft(rows, paint, () => [bone, bone, 1]);
    }

    function createGeometry() {
      const geo = new T.BufferGeometry();
      geo.setIndex(indices);
      geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
      geo.setAttribute('color', new T.Float32BufferAttribute(shades, 3));
      geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(joints, 4));
      geo.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4));
      geo.computeVertexNormals();
      geo.boundingSphere = new T.Sphere(new T.Vector3(0, .85, 0), 1.28);
      return geo;
    }

    return { loft, ellipsoid, ribbon, createGeometry };
  }

  function skeleton() {
    const bones = [];
    function add(name, parent, x, y, z) {
      const bone = new T.Bone();
      bone.name = name;
      bone.position.set(x, y, z);
      parent?.add(bone);
      bones.push(bone);
      return bone;
    }
    const pelvis = add('pelvis', null, 0, .92, 0);
    const chest = add('spine', pelvis, 0, .23, 0);
    const head = add('neck', chest, 0, .34, -.01);
    const legs = [], arms = [];
    for (const side of [-1, 1]) {
      const thigh = add('thigh', pelvis, side * .106, -.018, 0);
      const shin = add('knee', thigh, 0, -.43, -.006);
      const foot = add('ankle', shin, 0, -.383, .015);
      legs.push({ thigh, shin, foot });
    }
    for (const side of [-1, 1]) {
      const shoulder = add('shoulder', chest, side * .194, .217, 0);
      const elbow = add('elbow', shoulder, side * .032, -.282, .012);
      const wrist = add('wrist', elbow, side * .006, -.24, -.015);
      arms.push({ shoulder, elbow, wrist });
    }
    return { bones, pelvis, chest, head, legs, arms };
  }

  function soldierGeometry(kind, variation, detail = false) {
    const enemy = kind === 'enemy';
    const officer = kind === 'captain';
    const key = (enemy ? 'enemy' : officer && detail ? 'captain' : 'ally') + variation + (detail?'near':'far');
    if (geometryCache.has(key)) return geometryCache.get(key);
    const b = meshBuilder(detail ? 32 : 24), { loft, ellipsoid, ribbon } = b;
    const coat = (enemy ? ['#515449','#54574b','#56584b','#4e5147'] :
      ['#6f6954','#665e49','#777055','#655f4b'])[variation];
    const pants = enemy ? '#515245' : '#635b48', wrap = enemy ? '#555545' : '#706651';
    const leather = '#514638', trim = enemy ? '#414438' : '#615843';
    const skin = ['#a58169','#a58874','#9d7961','#ab8977'][variation];
    const skinShade = ['#9f7e66','#9d806a','#907259','#a48572'][variation];
    const fade = (y, at, width, upper, lower) => [upper, lower, C.smooth(at - width, at + width, y)];
    const using = n => () => [n,n,1];
    const spineBind=y=>fade(y,1.124,.19,1,0);
    loft([
      [0,1.53,-.005,.075,.076], [0,1.48,.001,.151,.105],[0,1.405,.004,.208,.129],
      [0,1.34,.012,.214,.132],[0,1.27,.012,.195,.126],[0,1.21,.006,.182,.120],
      [0,1.16,.002,.170,.120],[0,1.105,.005,.163,.112],[0,1.02,.002,.178,.120],
      [0,.97,.008,.189,.127],[0,.877,.010,.208,.128],[0,.854,.013,.197,.121],
    ], coat, spineBind, detail ? (u,v,y)=>.006*Math.sin(y*69+u*3.8)*(.35+Math.abs(u)) : null);
    loft([
      [0,1.14,0,.174,.124],[0,1.116,0,.170,.127],[0,1.073,0,.173,.128],[0,1.066,0,.172,.124],
    ], trim, spineBind);
    ellipsoid(.017,1.10,-.127,.03,.025,.011,'#98866a',1);
    loft([[0,1.56,-.01,.077,.071],[0,1.518,-.014,.084,.072],[0,1.489,-.014,.099,.092]], trim, using(1));

    const headWidth = 1 + (variation - 1.5) * (detail ? .047 : .023);
    const bump=(v,at,width)=>Math.exp(-(((v-at)/width)**2));
    const profile=(u,v,y)=> {
      if(v>=-.55) return 0;
      const center=bump(u,0,.20);
      if(!detail) return -center*.026*bump(y,1.640,.020);
      const features=-center*(.024*bump(y,1.651,.028)+.013*bump(y,1.630,.014))
        +.009*bump(Math.abs(u),.42,.22)*bump(y,1.665,.012)
        -.008*bump(Math.abs(u),.55,.27)*bump(y,1.638,.019)
        -.005*bump(Math.abs(u),.39,.27)*bump(y,1.688,.012)
        -.006*bump(u,0,.44)*bump(y,1.582,.015);
      return features * C.smooth(.55,.93,-v);
    };
    const faceRows=detail ? [
      [0,1.78,.005,.008,.011],[0,1.764,.005,.051,.054],[0,1.743,.008,.077,.077],
      [0,1.719,.009,.085,.087],[0,1.699,.008,.086,.087],[0,1.686,.004,.088,.092],
      [0,1.676,.002,.089,.091],[0,1.665,-.002,.090,.092],[0,1.654,-.003,.091,.091],
      [0,1.641,-.006,.090,.088],[0,1.629,-.009,.089,.086],[0,1.618,-.015,.084,.082],
      [0,1.605,-.017,.075,.083],[0,1.591,-.019,.068,.076],[0,1.579,-.016,.057,.071],
      [0,1.567,-.012,.043,.059],[0,1.551,-.010,.020,.034],
    ] : [
      [0,1.771,.002,.005,.006],[0,1.755,.004,.060,.060],[0,1.726,.009,.083,.085],
      [0,1.692,.005,.086,.091],[0,1.663,-.003,.089,.094],[0,1.636,-.010,.087,.084],
      [0,1.614,-.019,.079,.083],[0,1.586,-.019,.067,.078],[0,1.566,-.016,.046,.064],
      [0,1.552,-.013,.023,.042],
    ];
    loft(faceRows.map(([x,y,z,w,d])=>[x,y,z,w*headWidth,d]),skin,using(2),profile);

    for (const side of [-1,1]) {
      ellipsoid(side*.085*headWidth,1.643,-.003,.013,.024,.014,skinShade,2,5);
      if(detail) {
        const eye=side*.037*headWidth;
        ellipsoid(side*.091*headWidth,1.651,-.006,.011,.017,.009,'#947059',2,6);
        ellipsoid(eye,1.667,-.086,.015,.0040,.006,'#65584d',2,6);
        ellipsoid(eye,1.667,-.091,.009,.0027,.003,'#a09683',2,5);
        ellipsoid(eye+side*.0008,1.667,-.094,.0032,.003,.0019,'#4b483e',2,5);
        ellipsoid(eye,1.681,-.089,.016,.0038,.004,'#574a3e',2,5);
        ellipsoid(side*.009,1.629,-.107,.005,.0026,.003,skinShade,2,5);
      } else ellipsoid(side*.035,1.662,-.098,.013,.004,.004,'#65564a',2,5);
    }
    ellipsoid(0,1.604,-.096,.021,.0043,.0044,'#816653',2,5);
    if(detail) ellipsoid(0,1.598,-.093,.017,.0036,.005,'#9b7867',2,6);
    const helmet = enemy ? '#4d5046' : '#645e48';
    const brim = enemy ? '#474b42' : '#514d3e';
    const headgear=enemy ? [
      [0,1.845,.017,.006,.008],[0,1.833,.017,.067,.075],
      [0,1.811,.017,.094,.101],[0,1.778,.012,.112,.116],
      [0,1.743,.004,.118,.123],[0,1.725,-.004,.116,.124],
    ] : [
      [0,1.824,.012,.006,.008],[0,1.813,.012,.070,.078],
      [0,1.787,.009,.095,.104],[0,1.746,-.002,.107,.113],[0,1.724,-.010,.105,.116],
    ];
    loft(headgear,helmet,using(2));
    if (!enemy) ellipsoid(0,1.731,-.100,.093,.013,.086,brim,2,6);
    if(detail) {
      loft([[0,1.751,.001,enemy ? .118 : .106,enemy ? .125 : .113],
        [0,1.743,-.002,enemy ? .122 : .112,enemy ? .128 : .120],
        [0,1.731,-.005,enemy ? .121 : .113,enemy ? .128 : .121],
        [0,1.724,-.004,enemy ? .116 : .108,enemy ? .123 : .115]], [helmet,brim,brim,helmet],using(2));
      for(const side of [-1,1]) {
        if(enemy) ribbon([[side*.101,1.743,.012,.008,.006],[side*.093,1.669,.020,.009,.006],
          [side*.067,1.590,-.034,.008,.007],[side*.028,1.572,-.066,.006,.005]],trim,using(2));
        else ellipsoid(side*.087,1.714,.034,.024,.065,.072,helmet,2,8);
      }
    }

    for (const [i,side] of [-1,1].entries()) {
      const x = side*.106, thigh = 3+i*3, shin = thigh+1, foot = shin+1;
      loft([
        [x,.94,0,.085,.088],[x,.871,0,.111,.106],[x,.782,.004,.106,.099],[x,.694,.007,.090,.093],
        [x,.591,-.005,.080,.077],[x,.536,-.012,.077,.072],[x,.475,-.010,.076,.074],
        [x,.427,-.006,.083,.073],[x,.361,.004,.079,.071],[x,.277,.001,.064,.058],
        [x,.214,.009,.056,.051],[x,.13,.012,.049,.046],
      ], [pants,pants,pants,pants,pants,pants,pants,wrap,wrap,wrap,trim,trim], y=>fade(y,.474,.082,thigh,shin));
      loft([
        [x,.19,.015,.048,.045],[x,.143,.000,.054,.052],[x,.101,-.028,.067,.080],
        [x,.057,-.038,.071,.112],[x,.032,-.044,.070,.116],[x,.014,-.049,.066,.103],
        [x,.011,-.051,.009,.017],
      ], ['#514738','#514738','#484137','#453d32','#483f36','#38342d','#38342d'], using(foot));
      const arm = 9+i*3, elbow = arm+1, wrist = elbow+1;
      loft([
        [side*.196,1.443,.002,.015,.027],[side*.202,1.408,.004,.075,.081],
        [side*.213,1.36,.005,.085,.088],[side*.224,1.282,.005,.075,.080],
        [side*.226,1.174,.012,.059,.065],[side*.230,1.108,.015,.058,.061],
        [side*.232,1.056,.008,.058,.057],[side*.232,1.005,-.001,.052,.050],
        [side*.232,.929,-.007,.046,.049],[side*.232,.866,-.006,.043,.045],
      ], [coat,coat,coat,coat,coat,coat,coat,coat,coat,trim], y=>fade(y,1.094,.076,arm,elbow));
      ellipsoid(side*.233,.825,-.017,.043,.054,.038,skinShade,wrist,7);
      ellipsoid(side*.204,.845,-.049,.026,.028,.026,skin,wrist,6);
      if(!detail) {
        ellipsoid(side*.132,1.288,-.100,.039,.115,.038,leather,1);
        ellipsoid(side*.116,1.124,-.126,.065,.048,.033,trim,1,7);
      } else {
        ribbon([[side*.145,1.466,-.034,.022,.010],[side*.161,1.409,-.089,.023,.011],
          [side*.150,1.349,-.116,.022,.010],[side*.121,1.25,-.132,.021,.010],
          [side*.091,1.127,-.129,.023,.011]],leather,spineBind);
        ribbon([[side*.087,1.519,-.067,.026,.011],[side*.071,1.482,-.101,.036,.012],
          [side*.046,1.423,-.129,.025,.010],[side*.030,1.397,-.135,.013,.007]],trim,using(1));
        loft([[side*.103,1.338,-.122,.036,.013],[side*.107,1.325,-.129,.044,.019],
          [side*.107,1.291,-.135,.047,.023],[side*.111,1.249,-.132,.042,.022],
          [side*.112,1.237,-.129,.031,.016]], [trim,coat,coat,coat,trim],using(1));
        ellipsoid(side*.108,1.322,-.149,.043,.015,.013,trim,1,5);
        ellipsoid(side*.105,1.307,-.153,.007,.007,.004,'#8a816b',1,5);
        loft([[side*.115,1.141,-.112,.043,.022],[side*.118,1.118,-.141,.054,.025],
          [side*.121,1.075,-.137,.052,.028],[side*.124,1.048,-.128,.043,.021]],trim,spineBind);
        ellipsoid(side*.117,1.121,-.158,.050,.015,.010,leather,1,5);
        for(let n=0;n<3;n++) {
          const y=.330-n*.045, width=.070-n*.006;
          loft([[x,y+.013,.003,width,.064],[x,y,.003,width+.004,.066],[x,y-.009,.004,width,.064]],
            n%2 ? wrap : trim,using(shin));
        }
      }
    }
    ellipsoid(0,1.285,.155,.162,.204,.091,enemy?'#4a5043':'#5b5545',1);
    ellipsoid(0,1.415,.171,.172,.049,.071,enemy?'#666253':'#79705a',1);
    if(detail) {
      ribbon([[0,1.474,-.108,.012,.006],[.008,1.379,-.129,.011,.007],
        [.011,1.305,-.139,.012,.008],[.012,1.217,-.129,.012,.007],
        [.009,1.15,-.123,.012,.006]],trim,spineBind);
      for(const y of [1.42,1.352,1.281,1.209]) ellipsoid(.009,y,-.139,.007,.0067,.0044,'#746a52',1,5);
      for(const side of [-1,1]) {
        ribbon([[side*.112,1.466,.177,.023,.008],[side*.126,1.415,.228,.022,.010],
          [side*.123,1.335,.221,.020,.008],[side*.113,1.22,.222,.017,.006]],leather,using(1));
        ellipsoid(side*.133,1.273,.192,.034,.108,.043,trim,1,7);
      }
      ribbon([[-.104,1.419,.244,.016,.010],[-.079,1.417,.251,.017,.011],
        [0,1.415,.256,.016,.010],[.079,1.412,.250,.017,.011],[.104,1.409,.241,.015,.008]],
      '#85745c',using(1));
      for(const [i,side] of [-1,1].entries()) {
        const elbow=10+i*3, foot=5+i*3;
        loft([[side*.233,.939,-.003,.049,.050],[side*.233,.928,-.004,.051,.052],
          [side*.233,.905,-.005,.045,.049]],trim,using(elbow));
        for(let stitch=0;stitch<3;stitch++) {
          const y=.113-stitch*.013, z=-.067-stitch*.015;
          ellipsoid(side*.106,y,z,.030,.0041,.0058,'#8a795e',foot,4);
        }
        ellipsoid(side*.072,1.112,-.132,.010,.036,.011,'#897862',1,5);
      }
      if(officer) ellipsoid(-.073,1.421,-.128,.024,.011,.010,'#92825a',1,6);
    }
    const geometry = b.createGeometry();
    geometryCache.set(key, geometry);
    return geometry;
  }

  function actor(scene, kind, x, s, yaw = 0, appearance = 0, world = null) {
    const root = new T.Group(), body = new T.Group(), rig = skeleton();
    root.add(body);
    const mesh = new T.SkinnedMesh(soldierGeometry(kind, appearance % 4), cloth);
    mesh.add(rig.pelvis);
    body.add(mesh);
    mesh.updateMatrixWorld(true);
    mesh.bind(new T.Skeleton(rig.bones));
    mesh.boundingSphere = mesh.geometry.boundingSphere;
    mesh.castShadow = mesh.receiveShadow = true;

    // An original silhouette attached to the spine, with equipment sharing one draw call.
    if(!weaponGeometry) {
      const kit = meshBuilder();
      const rigid = () => [0,0,1];
      kit.loft([[0,.04,.14,.033,.25],[0,.015,.14,.035,.26],[0,-.035,.14,.035,.24],[0,-.043,.14,.010,.19]], '#65503c',rigid);
      kit.ellipsoid(0,.036,-.199,.015,.016,.32,'#353b37',0,6);
      kit.ellipsoid(0,.051,.057,.032,.040,.113,'#313934',0,5);
      weaponGeometry = kit.createGeometry();
    }
    const weapon = new T.Mesh(weaponGeometry, cloth);
    weapon.castShadow = true;
    rig.chest.add(weapon);
    root.position.set(x,C.ground(x,s),-s);
    root.rotation.y = yaw;
    scene.add(root);
    return { root,body,rig,mesh,weapon,kind,world,appearance:appearance%4,detailed:false,x,s,yaw,step:appearance+.13,moving:0,height:1.28,
      crouchAmount: 0, aimAmount: 0, health: 2, death: null, flinch: 0, fire: 0 };
  }

  function detailActor(actor,distance) {
    const detailed=distance<(actor.detailed?32:25);
    if(detailed===actor.detailed) return;
    actor.detailed=detailed;
    actor.mesh.geometry=soldierGeometry(actor.kind,actor.appearance,detailed);
    actor.mesh.boundingSphere=actor.mesh.geometry.boundingSphere;
  }

  function plantedFoot(phase, stride, lift, stance) {
    const fraction=(phase%1+1)%1;
    if(fraction<stance) return { reach:stride*(.5-fraction/stance), lift:0 };
    const swing=(fraction-stance)/(1-stance);
    return { reach:stride*(C.smooth(0,1,swing)-.5), lift:Math.sin(Math.PI*swing)*lift };
  }

  function bendLeg(reach,below) {
    const upper=.43, lower=.383;
    const distance=C.clamp(Math.hypot(reach,below),.18,upper+lower-.003);
    const knee=Math.acos(C.clamp((upper*upper+lower*lower-distance*distance)/(2*upper*lower),-1,1))-Math.PI;
    const hip=Math.atan2(reach,below)+Math.acos(C.clamp((upper*upper+distance*distance-lower*lower)/(2*upper*distance),-1,1));
    return { hip,knee };
  }

  function pose(a, dt, state) {
    const crouching = crouchPoses[state]??0;
    const aiming = state === 'aim' || state === 'peek' || state === 'crouchAim';
    const blend = dt ? 1 - Math.exp(-dt * 10.5) : 1;
    a.crouchAmount = C.mix(a.crouchAmount, crouching, blend);
    a.aimAmount = C.mix(a.aimAmount, aiming ? 1 : 0, blend);
    a.flinch = Math.max(0, a.flinch - dt * 5);
    a.fire = Math.max(0, a.fire - dt * 8);
    const ground=C.ground(a.x,a.s);
    const nearCover=a.world && !a.world.canWalk(a.x,a.s,.97,true);
    const dx=a.x-(a.poseX??a.x), ds=a.s-(a.poseS??a.s);
    const motion=Math.hypot(dx,ds);
    const travel=dt?Math.min(.40,motion):0;
    const cos=Math.cos(a.yaw),sin=Math.sin(a.yaw);
    const flying=state==='evade'?1:0;
    const facingChange=a.yaw-(a.poseYaw??a.yaw);
    const twist=dt?C.clamp(Math.atan2(Math.sin(facingChange),Math.cos(facingChange))/dt,-5,5):0;
    a.poseYaw=a.yaw;
    a.poseX=a.x;
    a.poseS=a.s;
    a.gaitBlend=C.mix(a.gaitBlend||0,C.smooth(.08,1.15,dt?travel/dt:0),blend);
    a.sideMotion=C.mix(a.sideMotion||0,travel>.001?(dx*cos+ds*sin)/motion:0,blend);
    a.forwardMotion=C.mix(a.forwardMotion??1,travel>.001?(ds*cos-dx*sin)/motion:1,blend);
    a.bank=C.mix(a.bank||0,(-a.sideMotion*.20+twist*.023)*a.gaitBlend,blend);
    a.visualClock=(a.visualClock??a.step)+dt;
    const low=a.crouchAmount, ready=a.aimAmount;
    const speed=C.smooth(.6,4.9,a.moving);
    const cycleLength=C.mix(.88,2.17,speed)*(1-low*.23)*(1-Math.abs(a.sideMotion)*.28);
    a.step += travel/cycleLength;
    a.root.position.set(a.x,ground,-a.s);
    a.root.rotation.y = a.yaw;
    const { pelvis, chest, head, legs, arms } = a.rig;
    const rhythm=a.step*Math.PI*2;
    const stride=Math.sin(rhythm)*a.gaitBlend;
    const limp=state==='limp'?a.gaitBlend:0;
    const drop = state === 'seated' ? .545 : .37 * low;
    const breath=Math.sin(a.visualClock*2.65)*.011*(1-a.gaitBlend*.65);
    a.body.rotation.set(-.15*speed*a.gaitBlend+.032*stride,0,a.bank+.027*stride);
    a.body.position.y = 0;
    pelvis.position.y=.887-drop-Math.cos(rhythm*2)*(.022+.03*speed)*a.gaitBlend+breath*.40;
    pelvis.position.x=stride*.032+a.sideMotion*.026;
    chest.rotation.set(-.025-.11*low-.08*flying*a.gaitBlend+a.fire*.16+breath,
      stride*.135-a.sideMotion*.22,-.14*a.flinch+.036*stride-.083*limp-a.bank*.48);
    let look=Math.sin(a.visualClock*1.05)*.19;
    if(a.attention) {
      const difference=Math.atan2(a.x-a.attention.x,a.attention.s-a.s)-a.yaw;
      look=C.clamp(Math.atan2(Math.sin(difference),Math.cos(difference)),-.62,.62);
    }
    a.headLook=C.mix(a.headLook||0,look*(1-ready*.82),dt?1-Math.exp(-dt*6):1);
    head.rotation.set(.022+.10*low+.13*speed*a.gaitBlend+breath,a.headLook,-a.bank*.45-.023*stride);
    a.height = C.mix(1.30,.89,low) + ready*.06;
    for (let i=0; i<2; i++) {
      const phase = i ? -stride : stride*(1-limp*.48), side = i ? 1 : -1;
      const { thigh, shin, foot } = legs[i], { shoulder, elbow, wrist } = arms[i];
      const part=plantedFoot(a.step+i*.5,cycleLength*.64*(i===0?1-limp*.48:1),.10+.18*speed,.62-.13*speed);
      let reach=part.reach*a.gaitBlend*a.forwardMotion+.105*low;
      let lateral=C.clamp(part.reach*a.gaitBlend*a.sideMotion,-.18,.18);
      let width=side*(.106+.065*Math.abs(a.sideMotion))+lateral;
      let footX=a.x+width*cos-reach*sin, footS=a.s+width*sin+reach*cos;
      if(nearCover && !a.world.canWalk(footX,footS,.07,true)) {
        reach*=.26;
        lateral=0;
        width=side*.106;
        footX=a.x+width*cos-reach*sin;
        footS=a.s+width*sin+reach*cos;
      }
      const sole=state==='seated'?0:C.clamp(C.ground(footX,footS)-ground,-.23,.28);
      const below=pelvis.position.y-.107-sole-part.lift*a.gaitBlend;
      const bend=state==='seated'?{hip:.91,knee:-1.52}:bendLeg(reach,below);
      const tilt=Math.atan2(lateral,Math.max(.26,below));
      thigh.rotation.set(bend.hip,a.sideMotion*.19,side*(.035+.07*low)+tilt);
      shin.rotation.x=bend.knee;
      foot.rotation.x=-(bend.hip+bend.knee)*.93+part.lift*a.gaitBlend*.63;
      foot.rotation.z=-tilt*.68;
      shoulder.rotation.set(.34+.92*ready-phase*(.54+.22*speed)*(1-ready)+breath,
        side*.12,side*(.17-.09*ready+flying*.10));
      elbow.rotation.x = .64 + .57*ready + flying*.28;
      wrist.rotation.x = -.24 - .24*ready;
    }
    a.weapon.visible = state !== 'seated';
    a.weapon.position.set(C.mix(.14,.115,ready), C.mix(.005+flying*.055,.25,ready), C.mix(-.24,-.36,ready) + a.fire*.09);
    a.weapon.rotation.set(C.mix(-.23,.02,ready) + a.fire*.13, C.mix(-.67,.02,ready), -.19*(1-ready));
    a.weapon.scale.setScalar(1);
    if(nearCover && a.weapon.visible) {
      chest.getWorldPosition(gunOrigin);
      a.weapon.localToWorld(gunEnd.set(0,.036,-.55));
      const room=a.world.clearance(gunOrigin,gunEnd,.17);
      if(room<1) {
        const fit=Math.max(.15,room*.87);
        a.weapon.position.multiplyScalar(fit);
        a.weapon.scale.setScalar(fit);
      }
    }
  }

  function fall(a, dt) {
    if (a.death?.settled) return;
    if (!a.death) {
      const { pelvis, chest, head, legs, arms }=a.rig;
      const lean = (a.id ?? 0) % 2 ? -.17 : .21;
      const rest = [
        [chest,-.035,lean*.35,lean*.4], [head,-.10,lean,lean*.5],
        [legs[0].thigh,.14,.05,-.12], [legs[1].thigh,.03,-.11,.14],
        [legs[0].shin,-.22,0,0], [legs[1].shin,-.09,0,0],
        [legs[0].foot,.09,0,0], [legs[1].foot,.02,0,0],
        [arms[0].shoulder,.32,-.20,-.35], [arms[1].shoulder,.12,.39,.58],
        [arms[0].elbow,.38,0,0], [arms[1].elbow,.21,0,0],
        [arms[0].wrist,-.05,0,0], [arms[1].wrist,-.13,0,0],
      ];
      const heading=a.deathHeading??a.yaw, fx=-Math.sin(heading), fs=Math.cos(heading), base=C.ground(a.x,a.s);
      const headSlope=C.ground(a.x-fx*1.5,a.s-fs*1.5)-base;
      a.root.position.set(a.x,base,-a.s);
      a.root.rotation.y=a.yaw;
      a.death = {
        elapsed:0, settled:false, rest:rest.map(([bone,x,y,z])=>({bone,start:bone.rotation.clone(),x,y,z})),
        hip:pelvis.position.clone(), bodyStart:a.body.rotation.clone(), lift:a.body.position.y, lean, heading,
        pitch:1.56-C.clamp(Math.atan2(headSlope,1.5),-.31,.31),
      };
    }
    const d=a.death;
    d.elapsed=Math.min(.31,d.elapsed+dt);
    const t=(d.elapsed/.31)**1.48;
    a.root.rotation.y=C.mix(a.yaw,d.heading,t);
    a.body.rotation.set(C.mix(d.bodyStart.x,d.pitch,t),0,C.mix(d.bodyStart.z,d.lean,t));
    a.body.position.y=C.mix(d.lift,.17,t);
    a.rig.pelvis.position.set(C.mix(d.hip.x,0,t),C.mix(d.hip.y,.92,t),d.hip.z);
    for(const {bone,start,x,y,z} of d.rest) {
      bone.rotation.set(C.mix(start.x,x,t),C.mix(start.y,y,t),C.mix(start.z,z,t));
    }
    d.settled=d.elapsed>=.31;
  }

  function viewArms(parent) {
    const b = meshBuilder(), root = new T.Bone(), left = new T.Bone(), right = new T.Bone();
    left.position.set(-.10,-.11,-.19);
    right.position.set(.064,-.095,.17);
    root.add(left,right);
    const fixed = n => () => [n,n,1];
    const shape = (side, joint, x, z) => {
      const coat = '#77705a', skin = '#967662';
      b.loft([
        [x,-.081,z,.042,.038], [x,-.095,z+.028,.046,.053], [x+side*.014,-.12,z+.082,.058,.075],
        [x+side*.039,-.167,z+.135,.073,.094], [x+side*.072,-.226,z+.189,.081,.105],
        [x+side*.088,-.29,z+.24,.075,.093],
      ], [coat,coat,coat,'#6c6551',coat,coat], fixed(joint));
      const grip = x-side*.047;
      b.ellipsoid(grip,-.071,z-.045,.036,.032,.071,skin,joint,10);
      b.ellipsoid(grip+side*.011,-.034,z-.035,.018,.017,.046,'#a58470',joint,8);
      for (let i=0;i<4;i++) {
        b.ellipsoid(grip-side*.018,-.045+i*.002,z-.101+i*.027,.022-i*.0013,.024,.012,'#9a7d67',joint,7);
      }
    };
    shape(-1,1,-.10,-.19);
    shape(1,2,.064,.17);
    const m = new T.SkinnedMesh(b.createGeometry(),firstPersonCloth);
    m.frustumCulled = false;
    m.add(root);
    parent.add(m);
    m.updateMatrixWorld(true);
    m.bind(new T.Skeleton([root,left,right]));
    return (reload, throwing) => {
      left.rotation.x = reload*.25 - throwing*.16;
      right.rotation.set(-Math.sin(throwing*Math.PI)*1.65, -throwing*.35, reload*.14);
    };
  }

  C.actor = actor;
  C.detailActor = detailActor;
  C.pose = pose;
  C.fall = fall;
  C.viewArms = viewArms;
})();
