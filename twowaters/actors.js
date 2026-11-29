(() => {
  const T = THREE, C = Songgufeng;
  const cube = new T.BoxGeometry(1, 1, 1, 6, 6, 6);
  const sphere = new T.SphereGeometry(1, 12, 8);
  const tube = new T.CylinderGeometry(1, 1, 1, 10);
  const cloth = new Map();
  const position = cube.attributes.position, normal = cube.attributes.normal;
  const point = new T.Vector3(), core = new T.Vector3(), round = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    core.set(C.clamp(point.x, -.39, .39), C.clamp(point.y, -.39, .39), C.clamp(point.z, -.39, .39));
    round.subVectors(point, core).normalize();
    core.addScaledVector(round, .11);
    position.setXYZ(i, core.x, core.y, core.z);
    normal.setXYZ(i, round.x, round.y, round.z);
  }

  function grain() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d'), image = ctx.createImageData(128, 128), rng = C.random(862);
    for (let y = 0; y < 128; y++) {
      for (let x = 0; x < 128; x++) {
        const bend = x + Math.sin(y * .026 + Math.sin(x * .08)) * 4.7;
        const rings = Math.cos(bend * .44) * .53 + Math.cos(bend * 1.49 + y * .019) * .31;
        const shade = 213 + 28 * rings + 18 * (rng() - .5);
        image.data.set([shade + 8, shade, shade - 9, 255], (y * 128 + x) * 4);
      }
    }
    ctx.putImageData(image, 0, 0);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    return map;
  }
  const grainMap = grain(), woodColors = new Set(['#5e452f', '#724f31', '#60422b']);
  const steelColors = new Set(['#282d2c', '#222724', '#333834', '#3b4037', '#48504c']);
  const wornSteel = (() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d'), image = ctx.createImageData(128, 128), rng = C.random(8430);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
      const rub = 188 + 51 * Math.sin(x / 128 * Math.PI) + 6 * Math.sin(y * 1.7) + rng() * 9;
      image.data.set([rub, rub + 3, rub + 4, 255], (y * 128 + x) * 4);
    }
    ctx.putImageData(image, 0, 0);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    return map;
  })();

  function material(color, roughness = .89) {
    const key = color + roughness;
    if (!cloth.has(key)) {
      const wood = woodColors.has(color);
      const steel = steelColors.has(color);
      const map = wood ? grainMap : steel ? wornSteel : null;
      cloth.set(key, new T.MeshStandardMaterial({ color, roughness: steel ? .37 : wood ? .71 : roughness,
        metalness: steel ? .16 : 0, map, bumpMap: map, bumpScale: steel ? .0015 : wood ? .007 : .005 }));
    }
    return cloth.get(key);
  }

  function part(group, shape, color, x, y, z, w, h, d, roughness) {
    const mesh = new T.Mesh(shape, material(color, roughness));
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  const block = (g, c, x, y, z, w, h, d) => part(g, cube, c, x, y, z, w, h, d);
  const oval = (g, c, x, y, z, w, h, d) => part(g, sphere, c, x, y, z, w, h, d);

  function rifle(parent) {
    const group = new T.Group();
    const stock = '#5e452f', receiver = '#282d2c', dark = '#222724';
    block(group, stock, 0, -.048, .34, .101, .124, .39).rotation.x = -.16;
    block(group, '#724f31', 0, .008, -.046, .083, .091, .57);
    block(group, '#60422b', 0, -.023, .19, .085, .11, .18);
    block(group, receiver, 0, .065, .036, .082, .055, .23);
    block(group, '#48504c', 0, .087, .033, .075, .009, .184);
    block(group, receiver, -.012, .090, -.016, .039, .008, .115);
    for (const side of [-1, 1]) {
      oval(group, '#48504c', side * .041, .047, .108, .0079, .0081, .0081);
      oval(group, '#48504c', side * .041, .046, -.046, .0079, .0081, .0081);
    }
    block(group, '#333834', 0, -.037, .051, .067, .077, .114);
    part(group, tube, receiver, 0, .055, -.389, .022, .392, .022, .42).rotation.x = Math.PI / 2;
    part(group, tube, dark, 0, .055, -.576, .026, .047, .026, .42).rotation.x = Math.PI / 2;
    block(group, dark, 0, .083, -.523, .016, .033, .019);
    block(group, dark, 0, .094, .019, .052, .030, .024);
    block(group, '#3b4037', 0, -.018, .528, .107, .112, .023).rotation.x = -.16;
    parent.add(group);
    return group;
  }

  function viewWeapon(camera) {
    const group = new T.Group(), firstPerson = rifle(group);
    const setArms = C.viewArms(group);
    // The view model needs its own stable shading and should not cast shadows into the world.
    group.traverse(o => {
      if (o.isMesh) {
        o.castShadow = o.receiveShadow = false;
        o.frustumCulled = false;
        if (o.material.fog) {
          o.material = o.material.clone();
          o.material.fog = false;
        }
      }
    });
    camera.add(group);
    const palm = new T.Group();
    oval(palm,'#967662',.006,-.030,.025,.046,.041,.067);
    oval(palm,'#4e5344',-.013,.011,-.016,.047,.061,.045);
    oval(palm,'#5a5d51',-.005,.060,-.014,.026,.017,.026);
    palm.traverse(o => { if(o.isMesh) o.castShadow=o.receiveShadow=false; });
    palm.visible=false;
    camera.add(palm);
    return { group, rifle: firstPerson, setArms, palm };
  }

  function createAudio() {
    let ctx, master, traffic, air, noise, volume = .65;

    function channel(gain, type, hz) {
      const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), level = ctx.createGain();
      const pan = ctx.createStereoPanner();
      source.buffer = noise;
      source.loop = true;
      filter.type = type;
      filter.frequency.value = hz;
      level.gain.value = gain;
      source.connect(filter).connect(level).connect(pan).connect(master);
      source.start();
      return { level: level.gain, pan: pan.pan };
    }

    function unlock() {
      if (ctx) {
        ctx.resume().catch(() => {});
        return;
      }
      const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Context) return;
      ctx = new Context();
      master = ctx.createGain();
      master.gain.value = volume;
      master.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      air = channel(.055, 'lowpass', 380);
      traffic = channel(.0, 'bandpass', 175);
      ctx.resume().catch(() => {});
    }

    function setVolume(n) {
      volume = n;
      if (master) master.gain.setTargetAtTime(n, ctx.currentTime, .09);
    }

    function ambience(distance, smoky, playing, pan = 0) {
      if (!ctx) return;
      const now = ctx.currentTime;
      air.level.setTargetAtTime(playing ? (smoky ? .14 : .094) : .019, now, .22);
      traffic.level.setTargetAtTime(playing ? .44 * (1 - C.smooth(16, 128, distance)) * (smoky ? .35 : 1) : 0, now, .26);
      traffic.pan.setTargetAtTime(pan * .75, now, .15);
    }

    function burst({ gain, duration, pitch, type = 'lowpass', pan = 0, offset = Math.random() * 1.6 }) {
      if (!ctx || ctx.state !== 'running') return;
      const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), amp = ctx.createGain();
      const panNode = ctx.createStereoPanner();
      const now = ctx.currentTime;
      source.buffer = noise;
      filter.type = type;
      filter.frequency.setValueAtTime(pitch, now);
      filter.frequency.exponentialRampToValueAtTime(Math.max(70, pitch * .39), now + duration);
      amp.gain.setValueAtTime(gain, now);
      amp.gain.exponentialRampToValueAtTime(.0001, now + duration);
      panNode.pan.value = C.clamp(pan, -1, 1);
      source.connect(filter).connect(amp).connect(panNode).connect(master);
      source.start(now, offset);
      source.stop(now + duration + .015);
    }

    function shot(distance, pan, indoors = false) {
      const strength = 1 / (1 + distance * .11);
      burst({ gain: .80 * strength, pitch: distance < 2 ? 3100 : 1320, duration: indoors ? .39 : .26, pan });
      burst({ gain: .67 * strength, pitch: 305, duration: .41, pan });
    }

    function boom(distance, pan) {
      const attenuation = 1 / (1 + distance * .024);
      burst({ gain: .93 * attenuation, pitch: 220, duration: 1.09, pan });
      burst({ gain: .52 * attenuation, pitch: 1590, duration: .34, pan });
      burst({ gain: .36 * attenuation, pitch: 105, duration: 1.32, pan: pan * .54 });
    }

    function incoming(distance, pan) {
      burst({ gain: .25/(1+distance*.031), pitch: 2750, duration: .74, pan, type: 'bandpass' });
    }

    function airPass(pan) {
      burst({ gain:.36, pitch:605, duration:2.1, pan });
      burst({ gain:.58, pitch:190, duration:2.4, pan:pan*.68 });
    }

    function footstep(surface, pace) {
      const preset = surface === 'wood' ? { pitch: 375, duration: .21 } :
        surface === 'indoors' ? { pitch: 460, duration: .16 } : { pitch: 1050, duration: .18 };
      burst({ ...preset, gain: (.14 + Math.random() * .07) * pace, pan: (Math.random() - .5) * .28 });
    }

    let activeSpeech = null, speechEnabled = true;
    function voice(lines, distance, pan=0, urgent=false) {
      if (!volume || !speechEnabled || activeSpeech && !urgent) return;
      if (activeSpeech) stopSpeech();
      const engine=globalThis.speechSynthesis;
      const list=engine?.getVoices().filter(candidate=>candidate.localService) || [];
      const preferred=lines.lang||'zh';
      const available=list.find(candidate=>candidate.lang.toLowerCase().startsWith(preferred)) ||
        list.find(candidate=>Object.keys(lines).some(key=>key!=='lang' && candidate.lang.toLowerCase().startsWith(key)));
      if(!available || !globalThis.SpeechSynthesisUtterance) {
        burst({gain:.095/(1+distance*.045),duration:.20,pitch:1750,type:'bandpass',pan,offset:.41});
        return;
      }
      const text=lines[available.lang.toLowerCase().slice(0,2)];
      if(!text) return;
      const utterance=new SpeechSynthesisUtterance(text);
      utterance.voice=available;
      utterance.lang=available.lang;
      utterance.rate=preferred==='en'?1.06:1.00;
      utterance.pitch=preferred==='en'?.88:.86;
      utterance.volume=volume*(1-C.smooth(4,60,distance)*.61);
      activeSpeech=utterance;
      utterance.onend=utterance.onerror=()=>{if(activeSpeech===utterance) activeSpeech=null;};
      engine.speak(utterance);
    }

    function stopSpeech() {
      if(activeSpeech) globalThis.speechSynthesis.cancel();
      activeSpeech=null;
    }

    function setSpeechEnabled(enabled) { speechEnabled=enabled; if(!enabled) stopSpeech(); }
    const call=(text,distance)=>voice({zh:text},distance,0,true);

    const metal = (gain = .19) => burst({ gain, pitch: 2650, duration: .13, type: 'bandpass' });
    const cloth = pan => burst({ gain: .10, pitch: 470, duration: .36, pan, type: 'bandpass' });
    return { unlock, setVolume, ambience, shot, boom, incoming, airPass, footstep, call, voice, setSpeechEnabled, stopSpeech, metal, cloth };
  }

  C.viewWeapon = viewWeapon;
  C.createAudio = createAudio;
})();
