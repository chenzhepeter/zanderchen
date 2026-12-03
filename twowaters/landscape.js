(() => {
  const T = THREE, C = Songgufeng;
  const { clamp, mix, smooth, random, ground } = C;
  const dawn = new T.Vector3(.50, .20, -.84).normalize();
  const fogColor = new T.Color('#91999f');
  const haze = { value: .006 };
  const noise = `
    float hash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
    float noise(vec2 p) {
      vec2 i=floor(p), u=fract(p); u=u*u*(3.-2.*u);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),u.x),u.y);
    }
    float fbm(vec2 p) { return noise(p)*.56+noise(p*2.03)*.25+noise(p*4.13)*.13+noise(p*8.41)*.06; }
  `;

  function atmospheric(material, surface = 'atmosphere') {
    const terrain = surface === 'terrain';
    material.customProgramCacheKey = () => 'ridge-' + surface;
    material.onBeforeCompile = shader => {
      shader.uniforms.ridgeHaze = haze;
      const vertex = 'varying vec3 ridgeWorld;\n' + (terrain ? 'attribute vec4 groundWeights; varying vec4 weights;\n' : '');
      shader.vertexShader = vertex + shader.vertexShader.replace('#include <project_vertex>', `
        vec4 ridgePosition = vec4(transformed,1.);
        #ifdef USE_INSTANCING
          ridgePosition = instanceMatrix * ridgePosition;
        #endif
        ridgeWorld = (modelMatrix * ridgePosition).xyz;
        ${terrain ? 'weights = groundWeights;' : ''}
        #include <project_vertex>
      `);
      shader.fragmentShader = 'varying vec3 ridgeWorld; uniform float ridgeHaze;\n' + shader.fragmentShader;
      if (terrain) {
        shader.fragmentShader = shader.fragmentShader.replace('#include <map_pars_fragment>', `
          #include <map_pars_fragment>
          varying vec4 weights;
          vec3 sampleGround(vec2 uv, vec2 tile) {
            float scale = .4921875;
            vec2 point = fract(uv)*scale+tile+vec2(.00390625);
            return textureGrad(map,point,dFdx(uv)*scale,dFdy(uv)*scale).rgb;
          }
        `).replace('#include <map_fragment>', `
          vec2 p = vMapUv;
          vec3 soil = sampleGround(p,vec2(0.,.5));
          vec3 frost = sampleGround(p*1.19,vec2(.5,.5));
          vec3 slate = sampleGround(p*.71,vec2(0.));
          float aggregate = smoothstep(.23,.74,weights.x+(frost.r-soil.r)*.52);
          vec3 surface = mix(soil, frost, aggregate*(1.-weights.z));
          surface = mix(surface,slate,weights.y);
          vec3 churned = mix(soil*vec3(.66,.55,.47),slate*.62,smoothstep(.17,.49,slate.r));
          surface = mix(surface,churned,weights.w);
          diffuseColor.rgb *= surface*(.94+.17*weights.z);
          float relief = dot(surface,vec3(.42,.44,.14))*(.11+.10*weights.w);
        `).replace('#include <normal_fragment_maps>', `
          #ifdef USE_BUMPMAP
            normal=perturbNormalArb(-vViewPosition,normal,vec2(dFdx(relief),dFdy(relief)),faceDirection);
          #endif
        `);
      } else if (surface === 'foliage') {
        shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', `
          #include <alphatest_fragment>
          float clearance = length(vViewPosition);
          if (clearance < .82) {
            float stipple = fract(52.9829189 * fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
            if (stipple >= smoothstep(.29,.82,clearance)) discard;
          }
        `);
      } else if (surface === 'rock') {
        shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
          vec3 worldNormal = normalize(cross(dFdx(ridgeWorld),dFdy(ridgeWorld)));
          vec3 facing = pow(abs(worldNormal),vec3(4.));
          facing /= (facing.x+facing.y+facing.z);
          vec3 position = ridgeWorld*.74;
          vec3 slate = texture2D(map,position.yz).rgb*facing.x +
            texture2D(map,position.xz).rgb*facing.y + texture2D(map,position.xy).rgb*facing.z;
          diffuseColor.rgb *= slate;
          float relief = dot(slate,vec3(.34,.47,.19))*.098;
        `).replace('#include <normal_fragment_maps>', `
          #ifdef USE_BUMPMAP
            normal=perturbNormalArb(-vViewPosition,normal,vec2(dFdx(relief),dFdy(relief)),faceDirection);
          #endif
        `);
      }
      shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', `
        #ifdef USE_FOG
          float altitude = mix(1.33,.65,smoothstep(3.,38.,ridgeWorld.y));
          float visibility = exp(-max(min(vFogDepth,700.)-11.0,0.)*ridgeHaze*altitude);
          gl_FragColor.rgb = mix(fogColor, gl_FragColor.rgb, visibility);
        #endif
      `);
    };
    return material;
  }

  function boughTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 128;
    const ctx = canvas.getContext('2d'), rng = random(6773);
    function stroke(color, width, ax, ay, bx, by) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }
    stroke('#887f5b', 4, 0, 64, 245, 63);
    for (let u = 0; u < 104; u++) {
      const x = 18 + rng() * 218;
      const fan = (1 - x / 250) ** .65;
      const flip = u % 2 ? 1 : -1;
      const tipX = Math.min(255, x + (rng() * 35 + 11) * fan + 3);
      const tipY = clamp(64 + flip * (10 + rng() * 57) * fan, 2, 125);
      stroke('#81835a', 1.5, x, 64, tipX, tipY);
      for (let j = 0; j < 20; j++) {
        const n = rng(), px = mix(x, tipX, n), py = mix(64, tipY, n);
        const needle = (3 + rng() * 13) * (1 - .58 * n);
        const palette = ['#7b8460', '#92976b', '#b0aa77', '#aab48a', '#636e51'];
        stroke(palette[Math.floor(rng() * palette.length)], .75 + rng() * 1.25,
          px, py, px + needle * (.25 + rng()), py + (j % 2 ? -1 : 1) * needle * .72);
      }
    }
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }

  function distantTreeTexture(bough) {
    const canvas = document.createElement('canvas');
    canvas.width = 128; canvas.height = 256;
    const ctx = canvas.getContext('2d'), rng = random(5751);
    ctx.fillStyle = '#80765f';
    ctx.fillRect(61, 16, 6, 240);
    for (let i = 0; i < 38; i++) {
      const fraction = i / 38;
      const side = i % 2 ? 1 : -1;
      ctx.save();
      ctx.translate(64, mix(213, 25, fraction));
      ctx.scale(side, 1);
      ctx.rotate(mix(.11, -.81, fraction) + (rng() - .5) * .23);
      ctx.drawImage(bough.image, 0, -15, mix(68, 8, fraction) * (.74 + rng() * .27), mix(40, 15, fraction));
      ctx.restore();
    }
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    return texture;
  }

  function surfaceMaps() {
    const colors = ['#63584d', '#b5b9b8', '#6c6b65', '#62574b'];
    const cuts = [...colors.map((_, i) => i), -1];
    return cuts.map(i => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = (i === -1 ? 1024 : 512);
      const ctx = canvas.getContext('2d'), rng = random(853 + i);
      ctx.fillStyle = colors[Math.max(i, 0)];
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      if (i === -1) for (let q = 0; q < 4; q++) {
        ctx.fillStyle = colors[q];
        ctx.fillRect(q % 2 * 512, Math.floor(q / 2) * 512, 512, 512);
      }
      for (let n = 0; n < 24000; n++) {
        ctx.fillStyle = n % 2 ? '#10141818' : '#e0d9cf26';
        ctx.fillRect(rng() * canvas.width, rng() * canvas.height, 1 + rng() * 6, 1 + rng() * 3);
      }
      const map = new T.CanvasTexture(canvas);
      map.colorSpace = T.SRGBColorSpace;
      map.wrapS = map.wrapT = T.RepeatWrapping;
      map.anisotropy = 8;
      if (globalThis.SonggufengAtlas) {
        const image = new Image();
        image.onload = () => {
          if (i < 0) ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
          else ctx.drawImage(image, i % 2 * (image.width / 2), Math.floor(i / 2) * (image.height / 2),
            image.width / 2, image.height / 2, 0, 0, canvas.width, canvas.height);
          map.needsUpdate = true;
        };
        image.src = SonggufengAtlas;
      }
      return map;
    });
  }

  function buildLandscape(scene) {
    scene.fog = new T.FogExp2(fogColor, .007);
    const [soil, , slate, wood, atlas] = surfaceMaps();
    const rng = random(296117), colliders = [], collisionTiles = new Map(), materials = new Map(), cover = [];
    const tileSize=8, collisionRay=new T.Raycaster(), collisionDirection=new T.Vector3(), intersections=[];
    const sun = new T.DirectionalLight(0xffd2a4, 3.35);
    const skyLight = new T.HemisphereLight(0xa8c5f4, 0x615447, 1.29);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { near: .7, far: 258, left: -73, right: 73, top: 73, bottom: -73 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = .065;
    sun.shadow.bias = -.00037;
    sun.shadow.radius = 3.5;
    sun.shadow.mapSize.set(3072, 3072);
    scene.add(sun, sun.target, skyLight);
    const flash = new T.PointLight(0xffa654, 0, 14, 2);
    const blasts = Array.from({length:2},()=>({light:new T.PointLight(0xff984d,0,42,2),life:0,weight:0}));
    scene.add(flash,...blasts.map(blast=>blast.light));
    const cloudTime = { value: 0 }, dawnColor = { value: 0 };
    const sky = new T.Mesh(new T.SphereGeometry(900, 36, 24), new T.ShaderMaterial({
      uniforms: { sunDir: { value: dawn }, seconds: cloudTime, dawnColor },
      side: T.BackSide, depthWrite: false,
      vertexShader: `varying vec3 ray;
        void main(){ray=position; vec4 clip=projectionMatrix*vec4((viewMatrix*vec4(position,0.)).xyz,1.);
        gl_Position=clip.xyww;}`,
      fragmentShader: `varying vec3 ray; uniform vec3 sunDir; uniform float seconds,dawnColor;
        ${noise}
        void main() {
          vec3 d=normalize(ray); float y=max(d.y,0.0), alignment=max(dot(d,sunDir),0.);
          vec3 horizon=mix(vec3(.36,.38,.43),vec3(.66,.43,.26),pow(alignment,3.));
          vec3 sky=mix(horizon,vec3(.115,.185,.274),smoothstep(0.,.8,y));
          vec2 p=d.xz/(y+.115)*2.1+vec2(seconds*.007,seconds*.003);
          float clouds=fbm(p)+.24*noise(p*.58)-.10*noise(p*3.2);
          float thickness=smoothstep(.34,.62,clouds)*smoothstep(.0,.12,y);
          float edge=smoothstep(.022,.12,clouds-fbm(p+.07)-.135);
          vec3 tint=mix(vec3(.217,.25,.317),vec3(.56,.48,.39),pow(alignment,11.));
          sky=mix(sky,tint,thickness*.87)+edge*vec3(.35,.21,.12)*pow(alignment,17.);
          sky+=vec3(1.17,.57,.23)*(pow(alignment,73.)*.54+
             5.25*smoothstep(.99954,.99986,alignment))*mix(1.0,.75,thickness);
          gl_FragColor=vec4(sky*(.89+dawnColor*.27),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    sky.frustumCulled = false;
    sky.renderOrder = -10;
    scene.add(sky);

    // A denser play area makes blast lips continuous without subdividing the far hills.
    function terrainAxis(min, near, far, max) {
      const values=[];
      for(let i=min;i<near;i+=4) values.push(i);
      for(let i=near;i<far;i++) values.push(i);
      for(let i=far;i<max;i+=4) values.push(i);
      return [...values,max];
    }
    const columns=terrainAxis(-320,-96,96,320);
    const rows=terrainAxis(-142,-18,270,558).reverse();
    const terrain = new T.PlaneGeometry(640,700,columns.length-1,rows.length-1).rotateX(-Math.PI/2);
    const pos = terrain.attributes.position, uv = terrain.attributes.uv;
    const weights = new Float32Array(pos.count * 4);
    const earthMarks = new Float32Array(pos.count);
    const terrainCuts = new Map(), terrainObjects = [];
    for (let i = 0; i < pos.count; i++) {
      const x=columns[i%columns.length], s=rows[Math.floor(i/columns.length)];
      const track = C.pathDistance(x, s), road = Math.abs(x - C.roadX(s));
      const frost = clamp(.52 + Math.sin(x * .082 + s * .075) * .18 +
        Math.cos(s * .183 - x * .096) * .23 + Math.sin(x * .52 + s * .47) * .12, 0, 1);
      const stony = smooth(.12, .65, Math.abs(ground(x + .6, s) - ground(x - .6, s))) * .65;
      pos.setXYZ(i,x,ground(x,s),-s);
      uv.setXY(i, x * .47, s * .47);
      earthMarks[i] = Math.max(.68 * (1 - smooth(1.6, 4.9, track)), 1 - smooth(2.8, 5.0, road));
      weights.set([frost,stony,Math.max(earthMarks[i],smooth(.06,.70,Math.abs(C.craterOffset(x,s)))),0],i*4);
    }
    terrain.computeVertexNormals();
    terrain.setAttribute('groundWeights', new T.BufferAttribute(weights, 4).setUsage(T.DynamicDrawUsage));
    pos.setUsage(T.DynamicDrawUsage);
    terrain.attributes.normal.setUsage(T.DynamicDrawUsage);
    function refreshArea(x, s, radius) {
      const extent=radius+1.5;
      const startX=columns.findIndex(px=>px>=x-extent);
      const startS=rows.findIndex(ps=>ps<=s+extent);
      const normals = terrain.attributes.normal, tint = terrain.attributes.groundWeights;
      if(startX<0 || startS<0) return;
      for(let j=startS;j<rows.length && rows[j]>=s-extent;j++) {
        for(let i=startX;i<columns.length && columns[i]<=x+extent;i++) {
          const vertex=j*columns.length+i, px=columns[i], ps=rows[j];
          pos.setY(vertex,ground(px,ps));
          const soil=Math.abs(C.craterOffset(px,ps));
          tint.setZ(vertex,Math.max(earthMarks[vertex],smooth(.06,.70,soil)));
          let burn=0;
          for(const [cx,cs,r,depth] of terrainCuts.keys()) {
            const distance=Math.hypot(px-cx,ps-cs);
            burn=Math.max(burn,(1-smooth(r*.47,r*1.12,distance))*(.32+depth*.23));
          }
          tint.setW(vertex,burn);
          const nx=ground(px-.55,ps)-ground(px+.55,ps), nz=ground(px,ps+.55)-ground(px,ps-.55);
          const len=Math.hypot(nx,1.1,nz);
          normals.setXYZ(vertex,nx/len,1.1/len,nz/len);
        }
      }
      for(const {mesh,base} of terrainObjects) {
        const {x:px,z}=mesh.position;
        if(Math.abs(px-x)<extent && Math.abs(-z-s)<extent) {
          mesh.position.y=ground(px,-z)+base;
          mesh.updateMatrixWorld(true);
        }
      }
      refreshInstances(x,s,extent);
      pos.needsUpdate = normals.needsUpdate = tint.needsUpdate = true;
    }
    const land = new T.Mesh(terrain, atmospheric(new T.MeshStandardMaterial({
      color: 0xffffff, roughness: .86, map: atlas, bumpMap: atlas,
    }), 'terrain'));
    land.castShadow = land.receiveShadow = true;
    scene.add(land);

    const cube = new T.BoxGeometry(1, 1, 1);
    const rockShape = new T.IcosahedronGeometry(.63, 2);
    const points = rockShape.attributes.position;
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i), y = points.getY(i), z = points.getZ(i);
      const f = 1 + Math.sin(x * 12.1 + z * 16.3) * .095 + Math.sin(y * 24.4 + z * 11.4) * .057;
      points.setXYZ(i, x * f + y * .12, y * f, z * f - x * .12);
    }
    rockShape.computeVertexNormals();
    // Blend matching facet normals before applying the small slate relief in the shader.
    const rockNormals=rockShape.attributes.normal, rockFacets=new Map();
    const rockKeys=Array.from({length:points.count},(_,i)=>
      [points.getX(i),points.getY(i),points.getZ(i)].map(value=>Math.round(value*10000)).join('/'));
    const facet=new T.Vector3(), rockNormal=new T.Vector3();
    for(const [i,key] of rockKeys.entries()) {
      if(!rockFacets.has(key)) rockFacets.set(key,new T.Vector3());
      rockFacets.get(key).add(facet.fromBufferAttribute(rockNormals,i));
    }
    for(const [i,key] of rockKeys.entries()) {
      rockNormal.copy(rockFacets.get(key)).normalize().lerp(facet.fromBufferAttribute(rockNormals,i),.37).normalize();
      rockNormals.setXYZ(i,rockNormal.x,rockNormal.y,rockNormal.z);
    }
    rockShape.setAttribute('uv', new T.Float32BufferAttribute(Array.from({ length: points.count * 2 }, (_, i) => {
      const k = i >> 1;
      return i % 2 ? points.getY(k) * .70 + points.getZ(k) * .41 : points.getX(k) * .68 + points.getZ(k) * .42;
    }), 2));

    function material(color, map = null) {
      const key = color + (map?.uuid || '');
      if (!materials.has(key)) {
        materials.set(key, atmospheric(new T.MeshStandardMaterial({
          color, map, bumpMap: map, bumpScale: map === slate ? .066 : .032, roughness: .94,
        }), map === slate ? 'rock' : 'atmosphere'));
      }
      return materials.get(key);
    }

    function obstacle(mesh) {
      mesh.updateMatrixWorld(true);
      const vertices=mesh.geometry.attributes.position;
      const projected=[], vertex=new T.Vector3();
      let bottom=Infinity, top=-Infinity;
      for(let i=0;i<vertices.count;i++) {
        vertex.fromBufferAttribute(vertices,i).applyMatrix4(mesh.matrixWorld);
        projected.push({x:vertex.x,s:-vertex.z});
        bottom=Math.min(bottom,vertex.y);
        top=Math.max(top,vertex.y);
      }
      const shape=C.footprint(projected);
      const collider={...shape,mesh,bottom:bottom-mesh.position.y,top:top-mesh.position.y};
      colliders.push(collider);
      for(let i=Math.floor(shape.minX/tileSize);i<=Math.floor(shape.maxX/tileSize);i++) {
        for(let j=Math.floor(shape.minS/tileSize);j<=Math.floor(shape.maxS/tileSize);j++) {
          const key=i+':'+j;
          if(!collisionTiles.has(key)) collisionTiles.set(key,[]);
          collisionTiles.get(key).push(collider);
        }
      }
      return collider;
    }

    function nearbyObstacles(x,s,toX,toS,padding=0) {
      const left=Math.floor((Math.min(x,toX)-padding)/tileSize);
      const right=Math.floor((Math.max(x,toX)+padding)/tileSize);
      const start=Math.floor((Math.min(s,toS)-padding)/tileSize);
      const end=Math.floor((Math.max(s,toS)+padding)/tileSize);
      if(left===right && start===end) return collisionTiles.get(left+':'+start)??[];
      if((right-left+1)*(end-start+1)>24) return colliders;
      const result=new Set();
      for(let i=left;i<=right;i++) for(let j=start;j<=end;j++) {
        for(const item of collisionTiles.get(i+':'+j)??[]) result.add(item);
      }
      return result;
    }

    function attachToGround(mesh) {
      terrainObjects.push({mesh,base:mesh.position.y-ground(mesh.position.x,-mesh.position.z)});
    }

    function coverAround(x, s, w, d, angle, quality) {
      const cos=Math.cos(angle), sin=Math.sin(angle);
      for (const [dx,ds] of [[w,0],[-w,0],[0,d],[0,-d],[w*.86,d*.82],[-w*.86,-d*.82]]) {
        cover.push({ x:x+dx*cos-ds*sin, s:s+dx*sin+ds*cos, quality });
      }
    }

    function craterCover(x, s, radius) {
      const start = cover.length;
      for(const angle of [0,2.09,4.19]) {
        cover.push({ x:x+Math.cos(angle)*radius*.41, s:s+Math.sin(angle)*radius*.41, quality:1.15 });
      }
      return cover.slice(start);
    }

    for(const [x,s,radius] of C.craters) craterCover(x,s,radius);

    function impactTerrain(x,s,radius,depth) {
      if(!C.addCrater(x,s,radius,depth)) return;
      const crater=C.craters.findLast(entry=>entry[0]===x && entry[1]===s && entry[3]===depth);
      const replaced=[...terrainCuts.keys()].find(entry=>!C.craters.includes(entry));
      terrainCuts.set(crater,craterCover(x,s,radius));
      if(replaced) {
        removeCraterCover(replaced);
        refreshArea(...replaced);
      }
      refreshArea(...crater);
    }

    function removeCraterCover(crater) {
      for(const spot of terrainCuts.get(crater)) cover.splice(cover.indexOf(spot),1);
      terrainCuts.delete(crater);
    }

    function resetTerrain() {
      C.resetCraters();
      const cuts=[...terrainCuts.keys()];
      for(const crater of cuts) removeCraterCover(crater);
      for(const crater of cuts) refreshArea(...crater);
    }

    function rock(x, s, width, height, depth, angle, cover = true) {
      const m = new T.Mesh(rockShape, material('#a6a6a2', slate));
      m.position.set(x, ground(x, s) + height * .15, -s);
      m.scale.set(width, height, depth);
      m.rotation.set(.14, angle, -.09);
      m.castShadow = m.receiveShadow = true;
      scene.add(m);
      attachToGround(m);
      const shape=obstacle(m);
      if (cover) {
        coverAround(x,s,(shape.maxX-shape.minX)*.5+.59,(shape.maxS-shape.minS)*.5+.59,0,1.3);
      }
    }

    function box(parent, x, y, z, w, h, d, color, map = null) {
      const m = new T.Mesh(cube, material(color, map));
      m.position.set(x, y, z);
      m.scale.set(w, h, d);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
      return m;
    }

    const shelter = [
      [-15.8, 41.7, 5.4, 2.8, 3.2, .18], [-8.5, 45.5, 3.5, 2.3, 2.9, -.9],
      [-17.1, 52.8, 4, 1.9, 4.4, -.2], [-26, 76, 2.7, 1.9, 3.7, .1],
      [-34, 105, 7.5, 5.2, 6, .9], [-48, 132, 6, 4.8, 6, -.5],
      [17, 114, 4.2, 2.7, 3.8, -.5], [15, 138, 6, 3.3, 4.2, -.1],
      [-9.4, 156.8, 2.9, 2.1, 2.6, .5], [1.5, 158, 5, 3.2, 4, 1.1],
      [-20.5, 193, 4.6, 2.5, 4.7, .7], [-32, 201, 6, 4.4, 4.5, -.3],
      [-9.5, 214, 5, 2.8, 4.3, .3], [-7.6, 220, 5.2, 3.4, 4.4, .85],
      [-19.8, 222, 5, 2.6, 4.6, .27], [-3, 232.7, 3.7, 2.2, 3.2, .22],
    ];
    for (const [x, s, w, h, d, angle] of shelter) rock(x, s, w, h, d, angle);
    // Low cover leaves sight lines above a crouched silhouette.
    const packedBag = new T.SphereGeometry(1, 14, 9);
    const bagVertices = packedBag.attributes.position;
    for (let i=0; i<bagVertices.count; i++) {
      const x=bagVertices.getX(i), y=bagVertices.getY(i), z=bagVertices.getZ(i);
      const broad = (v, power) => Math.sign(v)*Math.abs(v)**power;
      bagVertices.setXYZ(i,broad(x,.56),broad(y,.84)*(1-.11*x),broad(z,.57));
    }
    packedBag.computeVertexNormals();
    for (const [x,s,length,yaw] of [[-4,39,3.9,.42],[-20,47,4.1,-.18],[11,54,3.5,.21],[-22,91,3.6,.47],
      [5,146,3.7,-.42],[-28,204,3.4,.18],[-13,207,3.8,.59],[-23.8,216.9,3.3,.26],
      [-12,227,4.1,-.25],[2,218,3.8,.42],[-33,230,4.45,-.07]]) {
      const pad=box(scene,x,ground(x,s)+.30,-s,length,.68,.66,'#716c5b',soil);
      attachToGround(pad);
      pad.rotation.y=yaw;
      obstacle(pad);
      coverAround(x,s,length/2+.63,1.06,yaw,1.6);
      for (const row of [0,1]) for(let j=0;j<Math.ceil(length/.52);j++) {
        const at=(j+.5)/Math.ceil(length/.52)*length-length/2+(row?.065:0);
        const ax=x+at*Math.cos(yaw), as=s+at*Math.sin(yaw), base=ground(ax,as);
        const bag=new T.Mesh(packedBag,material(row?'#a9a18f':'#928a77',soil));
        bag.position.set(ax,base+.20+row*.29,-as);
        bag.scale.set(.31,.17,.40-row*.06);
        bag.rotation.y=yaw+(rng()-.5)*.29;
        bag.castShadow=bag.receiveShadow=true;
        scene.add(bag);
        attachToGround(bag);
        obstacle(bag);
      }
    }
    const crates = [
      [-16.9, 43, 1.1, .48], [-16.5, 44.5, .90, .61], [-25.2, 197.7, 1.16, .52],
      [-22.8, 221, 1.21, .60], [-21.3, 221, .99, .50], [-1.9, 231, .89, .55],
    ];
    for (const [x, s, w, h] of crates) {
      const y = ground(x, s);
      const m = box(scene, x, y + .40 * h, -s, w, h, .84, '#aa9f92', wood);
      attachToGround(m);
      obstacle(m);
      for (const dx of [-.34,.34]) attachToGround(box(scene,x+dx,y+.42*h,-s,.13,h+.05,.88,'#817f73',wood));
    }
    const medkitPouches=new Map();
    for(const {id,x,s} of C.medkits) {
      const pouch=new T.Group();
      pouch.position.set(x,ground(x,s),-s);
      pouch.rotation.y=.16+Math.sin(s)*.55;
      box(pouch,0,.18,0,.62,.37,.43,'#737e60',soil);
      box(pouch,0,.35,0,.59,.06,.42,'#929978',soil);
      for(const offset of [-.23,.23]) box(pouch,offset,.24,.22,.05,.30,.03,'#535b45');
      box(pouch,0,.235,.221,.24,.19,.022,'#dfd4ad');
      box(pouch,0,.232,.235,.035,.128,.013,'#657956');
      box(pouch,0,.232,.236,.123,.035,.013,'#657956');
      scene.add(pouch);
      medkitPouches.set(id,pouch);
    }

    function showMedkit(id,available) { medkitPouches.get(id).visible=available; }
    // Scenery at the road gives scale to the scene during the first beats.
    function vehicle() {
      const group = new T.Group();
      scene.add(group);
      box(group, 0, .93, 0, 2.12, .53, 5.84, '#3b413e');
      box(group, 0, 1.76, -.73, 2.14, 1.63, 1.49, '#53594b');
      box(group, 0, 1.39, -2.05, 1.98, .73, 1.27, '#4c5348');
      box(group, 0, 2.07, 1.33, 2.08, 1.60, 2.94, '#5d6050', soil);
      box(group, 0, 2.16, -1.49, 1.71, .47, .025, '#364345');
      for (const side of [-1,1]) {
        box(group, side * .76, 1.43, -2.71, .24, .15, .025, '#999475').material =
          new T.MeshBasicMaterial({ color: '#d3b376' });
        for (const wheel of [-1.6,1.3,2.14]) {
          const tire = new T.Mesh(new T.CylinderGeometry(.48,.48,.28,12), material('#272b2a'));
          tire.position.set(side * 1.01, .52, wheel);
          tire.rotation.z = Math.PI / 2;
          tire.castShadow = true;
          group.add(tire);
        }
      }
      return group;
    }
    const trucks = Array.from({ length: 5 }, vehicle);

    const temp = new T.Object3D(), tint = new T.Color(), instanceMatrix=new T.Matrix4();
    const groundedBatches=[];
    function batch(items, shape, mat, shadow = false, grounded = false) {
      const buckets = new Map();
      for (const o of items) {
        const key = Math.floor(o.x / 54) + ':' + Math.floor(o.s / 58);
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(o);
      }
      for (const items of buckets.values()) {
        const mesh = new T.InstancedMesh(shape, mat, items.length);
        items.forEach((item, i) => {
          temp.position.set(item.x, item.y, -item.s);
          temp.rotation.set(item.pitch || 0, item.angle, item.roll || 0);
          temp.scale.set(item.w, item.h, item.d);
          temp.updateMatrix();
          mesh.setMatrixAt(i, temp.matrix);
          mesh.setColorAt(i, tint.set(item.tint));
          if(item.solid) {
            const proxy=new T.Mesh(shape,mat);
            proxy.position.copy(temp.position);
            proxy.rotation.copy(temp.rotation);
            proxy.scale.copy(temp.scale);
            obstacle(proxy);
            item.proxy=proxy;
          }
          if(grounded) {
            item.baseX??=item.x;
            item.baseS??=item.s;
            item.lift=item.y-ground(item.baseX,item.baseS);
          }
        });
        mesh.castShadow = shadow;
        mesh.receiveShadow = true;
        mesh.computeBoundingSphere();
        scene.add(mesh);
        if(grounded) {
          const xs=items.map(item=>item.baseX), ss=items.map(item=>item.baseS);
          groundedBatches.push({mesh,items,minX:Math.min(...xs),maxX:Math.max(...xs),minS:Math.min(...ss),maxS:Math.max(...ss)});
        }
      }
    }

    function refreshInstances(x,s,extent) {
      for(const {mesh,items,minX,maxX,minS,maxS} of groundedBatches) {
        if(x+extent<minX || x-extent>maxX || s+extent<minS || s-extent>maxS) continue;
        let dirty=false;
        for(const [i,item] of items.entries()) {
          if(Math.abs(item.baseX-x)>=extent || Math.abs(item.baseS-s)>=extent) continue;
          const height=ground(item.baseX,item.baseS)+item.lift;
          if(height===item.y) continue;
          item.y=height;
          mesh.getMatrixAt(i,instanceMatrix);
          instanceMatrix.elements[13]=height;
          mesh.setMatrixAt(i,instanceMatrix);
          if(item.proxy) {
            item.proxy.position.y=height;
            item.proxy.updateMatrixWorld(true);
          }
          dirty=true;
        }
        if(dirty) {
          mesh.instanceMatrix.needsUpdate=true;
          mesh.computeBoundingSphere();
        }
      }
    }

    const grit = [], trunks = [], foliage = [], forest = [], scrub = [];
    const lowColor = ['#a59d84','#7e816c','#b5a17a','#929582'];
    const needleColor = ['#72837f','#7c897f','#899580','#6a7771'];
    const bough = new T.BufferGeometry();
    bough.setAttribute('position', new T.Float32BufferAttribute([
      0,.13,-.42, 0,-.08,.42, 1,-.11,.42, 1,-.08,-.42,
      0,-.40,-.18, 0,.38,.18, 1,.13,.19, 1,-.34,-.18,
    ],3));
    bough.setAttribute('uv',new T.Float32BufferAttribute([0,0,0,1,1,1,1,0,0,0,0,1,1,1,1,0],2));
    bough.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]);
    bough.computeVertexNormals();
    const trees = new T.BufferGeometry();
    trees.setAttribute('position', new T.Float32BufferAttribute([
      -.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0,0,-.5,-.5,0,-.5,.5,0,.5,.5,0,.5,-.5,
    ],3));
    trees.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,1,1,0,1,0,0,1,0,1,1,0,1],2));
    trees.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]);
    trees.computeVertexNormals();

    for (let i = 0; i < 2750; i++) {
      const x = rng() * 530 - 265, s = rng() * 595 - 70;
      const dist = C.pathDistance(x, s);
      if (dist < 3.2 || Math.abs(x - C.roadX(s)) < 7 || (s > 18 && s < 73 && x > -16 && x < 31)) continue;
      const field = Math.sin(x * .070 + s * .058) + Math.cos(s * .081);
      if (field < -.25 && rng() < .72) continue;
      const y = ground(x,s), h = 4.2 + rng() * 9.2, w = h * (.22 + rng() * .09), angle = rng() * 6.28;
      const color = needleColor[i % needleColor.length];
      if (dist > 50) { forest.push({ x,s,y:y+h*.5,w:w*2.6,h,d:w*2.6,angle,tint:color }); continue; }
      const bare = s > 75 && s < 148 && x > -22 && x < 21 && rng() < .81;
      const solid=Math.abs(x)<96 && s>-19 && s<269;
      trunks.push({ x,s,y:y+h*.48,w:h*.036,h,d:h*.042,angle,solid,tint:bare?'#444849':'#726c60' });
      if (bare) {
        for (let b = 0; b < 5; b++) trunks.push({ x:x+Math.cos(b*2.4)*w*.26,s:s+Math.sin(b*2.4)*w*.24,y:y+Math.max(2.4,h*(.40+b*.085)),
          w:h*.014,h:h*.21,d:h*.015,angle:(b*2.4),roll:-.88,baseX:x,baseS:s,tint:'#3b403d' });
      } else for (let b = 0; b < 21; b++) {
        const q = b / 21, span = w * (1.69 - q*1.48) * (.84+rng()*.40);
        foliage.push({ x,s,y:y+h*(.26+q*.74),w:span,h:span*.72,d:span*1.1,angle:angle+b*2.393,roll:mix(-.23,.85,q),tint:color });
      }
    }

    const stalks = [];
    for (let i = 0; i < 8; i++) {
      const x = Math.cos(i * 2.4), z = Math.sin(i * 2.4);
      stalks.push(0,0,0, x*.12,0,z*.12, x*(.33+rng()*.16),.38+rng()*.65,z*.59);
    }
    const brush = new T.BufferGeometry();
    brush.setAttribute('position',new T.Float32BufferAttribute(stalks,3));
    brush.computeVertexNormals();
    for(let i = 0; i < 15300; i++) {
      const s = rng()*340 - 35, x = (rng()-.5)*200;
      const dist = C.pathDistance(x,s), road = Math.abs(x-C.roadX(s));
      if (road < 4.8 || (dist > 39 && rng() < .7)) continue;
      const size = .055 + (rng()**2)*(dist < 3 ? .25 : 1.02);
      const y = ground(x,s), angle = rng()*6.28;
      if (rng() < mix(.65,.16,smooth(.4,6,dist))) {
        grit.push({ x,s,y:y+size*.21,w:size*1.44,h:size*.63,d:size,angle,roll:rng()*.52,
          solid:size>.76 && dist<32 && Math.abs(x)<96 && s>-19 && s<269,tint:lowColor[i%4] });
      } else if (dist > 1.35 && rng() < .66) {
        scrub.push({ x,s,y,w:size*.72,h:size*.98,d:size*.74,angle,tint:lowColor[i%4] });
      }
    }
    const needles = boughTexture();
    const foliageMaterial = (map,surface) => atmospheric(new T.MeshStandardMaterial({
      color: 0xe6e8db, map, alphaTest: .43, side: T.DoubleSide, roughness: 1,
    }),surface);
    batch(trunks,new T.CylinderGeometry(.31,.58,1,9),material('#bcb9ae',wood),true,true);
    batch(foliage,bough,foliageMaterial(needles,'foliage'),true,true);
    batch(forest,trees,foliageMaterial(distantTreeTexture(needles)));
    batch(grit,new T.IcosahedronGeometry(.6,0),material('#8d938e',slate),false,true);
    batch(scrub,brush,atmospheric(new T.MeshStandardMaterial({ color:0x958d71, side:T.DoubleSide, roughness:1 }),'foliage'),false,true);

    const cloud = document.createElement('canvas');
    cloud.width = cloud.height = 128;
    const ctx = cloud.getContext('2d');
    for(let i = 0; i < 112; i++) {
      const x = 64+(rng()-.5)*49, y = 64+(rng()-.5)*48, r = 9+rng()*25;
      const gradient = ctx.createRadialGradient(x,y,0,x,y,r);
      gradient.addColorStop(0,'#ffffff38');
      gradient.addColorStop(.48,'#ffffff14');
      gradient.addColorStop(1,'#ffffff00');
      ctx.fillStyle=gradient; ctx.fillRect(x-r,y-r,r*2,r*2);
    }
    const smokeMap = new T.CanvasTexture(cloud);
    function plume(color) {
      const material = new T.SpriteMaterial({ map:smokeMap, color, transparent:true, depthWrite:false });
      const sprite = new T.Sprite(material);
      scene.add(sprite);
      return sprite;
    }
    const smoke = [];
    for (const [x,s,scale] of [[25,54,1.12],[-9,87,.74],[24,126,1.02],[-3,150,.86],[6,208,1.12],[59,187,1.5]]) {
      for (let i = 0; i < 17; i++) smoke.push({ x,s,scale, y:ground(x,s),
        phase:i/17, sprite:plume(i%3 ? '#50535a' : '#77746e') });
    }
    const dust = Array.from({ length:36 }, () => {
      const sprite = plume('#938c7e');
      sprite.visible = false;
      return { sprite, age:0 };
    });
    let dustIndex = 0;

    function addDust(x,y,s,size,weight=0,flare=false) {
      const item = dust[dustIndex++ % dust.length];
      Object.assign(item,{x,y,s,size,age:0,life:.62+size*(weight>1?.92:.66),weight});
      item.sprite.material.color.set(weight>1?'#776d64':weight>0?'#b9937d':'#aca391');
      item.sprite.visible = true;
      if(flare) {
        const blast=blasts[0].life<=blasts[1].life?blasts[0]:blasts[1];
        blast.life=.68+weight*.13;
        blast.weight=weight;
        blast.light.color.set(weight>1?'#ff9660':'#ffcb85');
        blast.light.position.set(x,y+size*.17,-s);
        blast.light.distance=23+weight*13;
      }
    }

    function clearDust() {
      for(const item of dust) item.sprite.visible = false;
      for(const blast of blasts) blast.life=blast.light.intensity=0;
    }

    function canTraverse(x,s,toX,toS,radius=C.bodyRadius,npc=false) {
      if(npc ? toX < -94 || toX > 94 || toS < -17 || toS > 267 : !C.walkable(toX,toS)) return false;
      for(const shape of nearbyObstacles(x,s,toX,toS,radius)) {
        if(C.footprintEntry(shape,x,s,toX,toS,radius)!==Infinity) return false;
      }
      return true;
    }

    function canWalk(x,s,radius=C.bodyRadius,npc=false) {
      return canTraverse(x,s,x,s,radius,npc);
    }

    function openPosition(x,s,radius=C.bodyRadius,npc=false) {
      if(canWalk(x,s,radius,npc)) return {x,s};
      for(let step=.24;step<=3.6;step+=.24) for(let i=0;i<24;i++) {
        const angle=i*Math.PI/12;
        const px=x+Math.cos(angle)*step, ps=s+Math.sin(angle)*step;
        if(canWalk(px,ps,radius,npc)) return {x:px,s:ps};
      }
      return null;
    }

    function obstacleHit(from,to) {
      collisionDirection.subVectors(to,from);
      const distance=collisionDirection.length();
      if(distance<=.02) return null;
      collisionRay.set(from,collisionDirection.multiplyScalar(1/distance));
      collisionRay.near=.012;
      collisionRay.far=distance;
      let nearest=null;
      const low=Math.min(from.y,to.y), high=Math.max(from.y,to.y);
      for(const shape of nearbyObstacles(from.x,-from.z,to.x,-to.z)) {
        const y=shape.mesh.position.y;
        if(y+shape.bottom>high || y+shape.top<low) continue;
        if(C.footprintEntry(shape,from.x,-from.z,to.x,-to.z)*distance>collisionRay.far) continue;
        intersections.length=0;
        collisionRay.intersectObject(shape.mesh,false,intersections);
        if(intersections.length) {
          nearest=intersections[0];
          collisionRay.far=nearest.distance;
        }
      }
      return nearest;
    }

    function clearance(from,to,step=.68) {
      const distance=from.distanceTo(to);
      if(distance<=.02) return 1;
      const solid=obstacleHit(from,to);
      const end=solid?solid.distance/distance:1;
      const samples=Math.ceil(distance/step);
      for(let i=1;i<=samples && i/samples<=end;i++) {
        const t=i/samples;
        if(ground(mix(from.x,to.x,t),-mix(from.z,to.z,t))>mix(from.y,to.y,t)+.025) {
          return Math.max(0,(i-.5)/samples);
        }
      }
      return end;
    }

    function occludes(from,to) {
      return clearance(from,to)<.999;
    }

    function setQuality(quality) {
      const size = quality === 'high' ? 3072 : 1536;
      land.castShadow=quality==='high';
      if(sun.shadow.mapSize.x===size) return;
      sun.shadow.mapSize.set(size,size);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }

    function update(x,s,seconds,dt,stage=-1) {
      cloudTime.value = seconds;
      dawnColor.value = smooth(0,390,seconds);
      for(const {id,x,s} of C.medkits) {
        const pouch=medkitPouches.get(id);
        if(pouch.visible) pouch.position.y=ground(x,s);
      }
      haze.value = stage === 2 ? .0079 : .0058;
      sun.intensity = 2.87 + dawnColor.value*.96;
      const sx = Math.round(x/2)*2, sz = Math.round(s/2)*2;
      sun.target.position.set(sx,ground(sx,sz),-sz);
      sun.position.copy(sun.target.position).addScaledVector(dawn,128);
      trucks.forEach((truck,i) => {
        const along = -70 + (seconds * 6.4 + i*16 + 145)%360;
        const x = C.roadX(along) + (i%2 ? 1.48 : -1.32);
        truck.position.set(x,ground(x,along),-along);
        truck.rotation.y = Math.atan2(C.roadX(along)-C.roadX(along+.7),.7);
        truck.visible = stage < 2 || along > s + 80;
      });
      for(const item of smoke) {
        const age=(seconds*.069+item.phase)%1;
        const width=(2.3+age*17.0)*item.scale;
        item.sprite.position.set(item.x-12*age**1.3*item.scale, item.y+(1.8+age*22)*item.scale,
          -item.s+Math.sin(item.phase*20+age*6)*age*6);
        item.sprite.scale.set(width,width*1.16,1);
        item.sprite.material.opacity=.44*smooth(0,.16,age+.045)*(1-age*.94);
        item.sprite.material.rotation=2*age+item.phase;
      }
      for(const blast of blasts) {
        blast.life=Math.max(0,blast.life-dt);
        blast.light.intensity=blast.life**4*620*blast.weight;
      }
      for(const item of dust) {
        if(!item.sprite.visible) continue;
        item.age+=dt;
        const t=item.age/item.life;
        if(t>=1) { item.sprite.visible=false; continue; }
        const lift=item.weight>1?1.3:.55;
        const size=item.size*(.26+t**.46*1.19);
        item.sprite.position.set(item.x-t*item.size*.72,item.y+size*.36+item.size*Math.sqrt(t)*lift,-item.s+.26*t);
        item.sprite.scale.set(size,size*(.82+item.weight*.19),1);
        item.sprite.material.rotation=t*(item.weight>1?.42:.74);
        item.sprite.material.opacity=(1-t)**(item.weight>1?1.48:1.9)*(item.weight>0?.89:.61);
      }
    }

    return { land, cover, canWalk, canTraverse, openPosition, obstacleHit, clearance, occludes, impactTerrain, resetTerrain, update, flash, setQuality, showMedkit,
      addDust, clearDust };
  }

  function createCinematicPipeline(renderer) {
    const target = new T.WebGLRenderTarget(1,1,{
      type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
      depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),
    });
    const postScene = new T.Scene(), postCamera = new T.Camera();
    const lens = new T.Vector3(), size = new T.Vector2();
    const uniforms = {
      colorMap:{ value: target.texture }, depthMap:{ value:target.depthTexture }, sunPos:{ value:new T.Vector2() },
      px:{ value:new T.Vector2(1,1) }, time:{ value:0 }, light:{ value:0 }, effects:{ value:1 }, grain:{ value:1 },
      clipPlanes:{ value:new T.Vector2() },
    };
    const post = new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      uniforms, depthTest:false, depthWrite:false,
      vertexShader:`varying vec2 screen; void main(){screen=uv; gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:`uniform sampler2D colorMap,depthMap; uniform vec2 px,sunPos,clipPlanes; uniform float time,light,effects,grain;
        varying vec2 screen;
        vec3 hot(vec2 p) { return max(texture2D(colorMap,p).rgb-.95,0.); }
        float viewDepth(vec2 p) {
          float raw=texture2D(depthMap,clamp(p,.001,.999)).r;
          float n=clipPlanes.x, f=clipPlanes.y;
          return n*f/(f-(f-n)*raw);
        }
        float contactShade() {
          float depth=viewDepth(screen);
          if(depth<.75 || depth>70.) return 0.;
          float darken=0.;
          float radius=clamp(190./depth,2.5,21.);
          for(int i=0;i<8;i++) {
            float a=float(i)*.785398+.22;
            vec2 offset=vec2(cos(a),sin(a))*radius*px;
            if(i%2==0) offset*=.55;
            float delta=depth-viewDepth(screen+offset);
            darken+=smoothstep(.03,.16,delta)*(1.-smoothstep(.28,1.05,delta));
          }
          return darken*.035*(1.-smoothstep(35.,70.,depth));
        }
        void main() {
          vec3 color=texture2D(colorMap,screen).rgb;
          if(effects>.5) {
            color*=1.-contactShade();
            vec3 glow=vec3(0.);
            for(int i=0;i<8;i++) {
              float a=float(i)*.785398;
              vec2 off=vec2(cos(a),sin(a))*px;
              glow+=hot(screen+off*3.)*.55+hot(screen+off*11.)*.25;
            }
            color+=min(glow,vec3(3.0))*.083;
            if(light>.005) {
              vec2 stepRay=(sunPos-screen)*.092;
              float scatter=0.;
              for(int i=1;i<=10;i++) {
                vec2 p=screen+stepRay*float(i);
                vec3 aerial=texture2D(colorMap,clamp(p,vec2(.002),vec2(.998))).rgb;
                float depth=texture2D(depthMap,p).r;
                scatter+=smoothstep(.59,1.13,aerial.r)*smoothstep(.9955,1.,depth);
              }
              float falloff=exp(-length((screen-sunPos)*vec2(1.22,.94))*3.1);
              color+=scatter*falloff*light*vec3(.071,.034,.015);
            }
          }
          float luminance=dot(color,vec3(.2126,.7152,.0722));
          vec3 shadow=vec3(.018,.027,.041)*(1.-smoothstep(.065,.68,luminance));
          color=mix(vec3(luminance),color,.84)+shadow;
          color*=1.-.17*smoothstep(.28,.79,length(screen-.5));
          float noise=fract(sin(dot(screen/px+floor(time*30.),vec2(12.9898,78.233)))*43758.5453);
          color+=(noise-.5)*.0047*grain;
          gl_FragColor=vec4(max(color,0.),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    post.frustumCulled = false;
    postScene.add(post);

    function resize() {
      renderer.getDrawingBufferSize(size);
      target.setSize(Math.max(1,size.x),Math.max(1,size.y));
      uniforms.px.value.set(1/target.width,1/target.height);
    }

    function render(scene,camera,seconds,quality,reduced) {
      const samples = quality === 'high' ? Math.min(2,renderer.capabilities.maxSamples) : 0;
      if (target.samples !== samples) {
        target.samples = samples;
        target.dispose();
      }
      camera.updateMatrixWorld();
      lens.copy(camera.position).addScaledVector(dawn,640).project(camera);
      uniforms.sunPos.value.set(lens.x*.5+.5,lens.y*.5+.5);
      uniforms.light.value=lens.z>0 && lens.z<1.04 ?
        1-smooth(.95,1.67,Math.max(Math.abs(lens.x),Math.abs(lens.y))) : 0;
      uniforms.time.value=seconds;
      uniforms.clipPlanes.value.set(camera.near,camera.far);
      uniforms.effects.value=quality==='high' ? 1 : 0;
      uniforms.grain.value=reduced ? 0 : 1;
      renderer.setRenderTarget(target);
      renderer.render(scene,camera);
      renderer.setRenderTarget(null);
      renderer.render(postScene,postCamera);
    }

    return { resize, render };
  }

  C.buildLandscape = buildLandscape;
  C.createCinematicPipeline = createCinematicPipeline;
})();
