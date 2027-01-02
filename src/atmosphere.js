// One long island summer day takes 48 minutes. The forecast, stars
// and tides of light regenerate from elapsed time on reload.
const rainAmount = { value: 0 }, wetness = { value: 0 };
const { setupAtmosphere, atmosphereTick, islandHour, islandTime, setWeatherMode, cycleWeather } = (() => {
  const smooth = T.MathUtils.smoothstep;
  const hourSeconds = 120; // A whole day takes 48 minutes.
  const hour = () => (15 + 1 / 3 + (s.islandSeconds || 0) / hourSeconds) % 24;
  let seed = 8917;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let weather = "Selge",
    update;
  let front = 0;
  function setWeatherMode(mode) {
    prefs.weather = mode === 1 || mode === 2 ? mode : 0;
  }
  function cycleWeather() {
    setWeatherMode((prefs.weather + 1) % 3);
    savePrefs();
    say(["Ilm muutub automaatselt", prefs.season === 1 ? "Lumine ilm" : "Vihmane ilm", "Selge ilm"][prefs.weather]);
  }
  function islandTime() {
    const min = Math.floor(hour() * 60);
    return (
      [Math.floor(min / 60), min % 60]
        .map((n) => String(n).padStart(2, "0"))
        .join(":") +
      " · " +
      weather
    );
  }

  // Keep the cloud cubemap made by look.js. Sample it in linear space
  // before the existing bloom, filmic tone mapping and color correction.
  function skyDome() {
    const uniforms = {
      clouds: { value: scene.background },
      lunar: { value: new T.Vector3() },
      horizon: { value: scene.fog.color },
      daylight: { value: 1 },
      overcast: { value: 0 },
      sunset: { value: 0 },
      moonPower: { value: 0 },
    };
    const sky = new T.Mesh(
      new T.SphereGeometry(540, 36, 22),
      new T.ShaderMaterial({
        uniforms,
        side: T.BackSide,
        depthWrite: false,
        vertexShader: `
        varying vec3 dir;
        void main(){
          dir=position;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
        fragmentShader: `
      varying vec3 dir;
      uniform samplerCube clouds;
      uniform vec3 lunar,horizon;
      uniform float daylight,overcast,sunset,moonPower;
      void main(){
        vec3 n=normalize(dir);
        vec3 day=textureCube(clouds,n).rgb;
        float h=smoothstep(.01,.6,n.y);
        day*=1.+.45*h;
        float light=dot(day,vec3(.2126,.7152,.0722));
        vec3 night=mix(horizon,vec3(.004,.006,.02),h)*(.87+min(light,1.)*.22);
        vec3 sky=mix(night,day,daylight);
        vec3 dusk=mix(horizon,vec3(.058,.034,.15),sqrt(h))*(.6+min(light,1.));
        sky=mix(sky,dusk,sunset*.94);
        vec3 grey=mix(horizon,vec3(.085,.12,.19)*(.12+daylight),h)*(.63+min(light,1.)*.7);
        sky=mix(sky,grey,overcast);
        float moon=max(0.,dot(n,lunar));
        sky+=moonPower*vec3(.21,.41,.76)*pow(moon,100.)*.33;
        float disc=smoothstep(.9992,.99932,moon);
        float shade=smoothstep(.99916,.99927,dot(n,normalize(lunar+vec3(.03,.012,0.))));
        sky=mix(sky,vec3(2.5,2.1,1.55),moonPower*disc*(1.-shade));
        gl_FragColor=vec4(sky,1.);
      }`,
      }),
    );
    scene.background = null;
    sky.renderOrder = -10;
    scene.add(sky);
    const points = [];
    for (let i = 0; i < 1650; i++) {
      const a = random() * Math.PI * 2,
        y = 0.055 + random() * 0.94,
        r = Math.sqrt(1 - y * y);
      points.push(261 * r * Math.cos(a), 261 * y, 261 * r * Math.sin(a));
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(points, 3));
    const stars = new T.Points(
      geo,
      new T.PointsMaterial({
        color: 0xd9edff,
        size: 1.55,
        sizeAttenuation: false,
        transparent: true,
        depthWrite: false,
        fog: false,
        blending: T.AdditiveBlending,
      }),
    );
    sky.add(stars);
    return { sky, stars, uniforms };
  }

  function lampTexture() {
    const sheet = document.createElement("canvas");
    sheet.width = sheet.height = 128;
    const ctx = sheet.getContext("2d");
    const radial = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, color] of [
      [0, "#fffada"],
      [0.18, "#ffecacaa"],
      [0.55, "#ffca663d"],
      [1, "#ffbd5200"],
    ])
      radial.addColorStop(at, color);
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, 128, 128);
    return new T.CanvasTexture(sheet);
  }

  // Other cars light the road with a patch of glow, not a real lamp: one draw call for all of them,
  // plus one for the red smear their tail lamps leave on a wet road.
  function carGlows(halo) {
    const dummy = new T.Object3D();
    dummy.rotation.order = "YXZ";
    const kind = (color, width, length) => {
      const geometry = new T.PlaneGeometry(width, length).rotateX(-Math.PI / 2);
      const mesh = new T.InstancedMesh(geometry, new T.MeshBasicMaterial({
        map: halo, color, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      }), 32);
      mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
      return mesh;
    };
    const beams = kind(0xffe2b0, 7, 16), glare = kind(0xff2a18, 2.4, 9);
    beams.name = "carBeams";
    glare.name = "carGlare";
    const lay = (mesh, car, from, to, wide = 1, long = 1) => {
      const { x, z } = car.position, h = car.rotation.y, dx = -sin(h), dz = -cos(h), mid = (from + to) / 2;
      const near = ground(x + dx * from, z + dz * from), far = ground(x + dx * to, z + dz * to);
      dummy.position.set(x + dx * mid, (near + far) / 2 + 0.24, z + dz * mid); // Above the asphalt, which lies up to 0.21 up.
      dummy.rotation.set(Math.atan2(far - near, to - from), h, 0);
      dummy.scale.set(wide, 1, long);
      dummy.updateMatrix();
      mesh.setMatrixAt(mesh.count++, dummy.matrix);
    };
    const add = (car) => {
      if (car === myCar || !car.visible || beams.count > 31 || dist(car.position.x, car.position.z) > 150) return;
      lay(beams, car, 1.5, 17.5);
      if (glare.visible) lay(glare, car, -11, -2);
    };
    return (night, reach) => {
      beams.count = glare.count = 0;
      beams.material.opacity = night * 0.42;
      glare.material.opacity = night * wetness.value * 0.5;
      glare.visible = glare.material.opacity > 0.01;
      if (night < 0.05) return;
      // The own lamp grazes the asphalt and hardly lights it, so the player's car gets the patch too.
      // Laid twice: the chase camera hides the near half behind the car, and one layer is too faint further out.
      const end = Math.min(34, reach - 3), own = { position: { x: s.x, z: s.y }, rotation: { y: -yaw } };
      if (end > 5) for (let i = 0; i < 2; i++) lay(beams, own, 2, end, 1.5, (end - 2) / 16);
      for (const t of traffic) add(t.car);
      for (const cop of cops) if (cop.on) add(cop.car);
      beams.instanceMatrix.needsUpdate = glare.instanceMatrix.needsUpdate = true;
    };
  }

  function headlampRange(x, z, dx, dz, near, wide) {
    // Clip the player spotlight against buildings along the centre and the
    // edges of its useful beam. No extra light or shadow map per headlamp.
    let reach = 70 + near;
    for (const [a, b, halfX, halfZ] of obstacles) {
      if (halfX < 1.5 || halfZ < 1.5 || Math.abs(a-x) > reach+halfX || Math.abs(b-z) > reach+halfZ) continue;
      for (const offset of [-wide, 0, wide]) {
        const rx = dx - offset * dz, rz = dz + offset * dx;
        const minX = a - halfX - x, maxX = a + halfX - x, minZ = b - halfZ - z, maxZ = b + halfZ - z;
        if ((!rx && (minX > 0 || maxX < 0)) || (!rz && (minZ > 0 || maxZ < 0))) continue;
        const fromX = rx >= 0 ? minX : maxX, toX = rx >= 0 ? maxX : minX;
        const fromZ = rz >= 0 ? minZ : maxZ, toZ = rz >= 0 ? maxZ : minZ;
        const enter = Math.max(rx ? fromX/rx : -Infinity, rz ? fromZ/rz : -Infinity);
        const exit = Math.min(rx ? toX/rx : Infinity, rz ? toZ/rz : Infinity);
        if (enter > near && enter < exit) reach = Math.min(reach, enter);
      }
    }
    return Math.max(4, reach - near);
  }

  function lights() {
    const additive = {
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    };
    const halo = lampTexture();
    const glows = carGlows(halo);
    // A single unshadowed moving light follows the player across hills,
    // whether on foot, on a bicycle or driving. No extra light per car.
    const headlamp = new T.SpotLight(0xffecd0, 0, 70, 0.32, 0.77, 0.85);
    headlamp.name = "headlamp";
    scene.add(headlamp, headlamp.target);
    paneMaterial.emissive.set(0xffbd63);
    paneMaterial.emissiveIntensity = 0;
    const signs = new Map(),
      reflections = new Map();
    scene.traverse((m) => {
      const mat = m.material;
      if (!mat?.isMeshStandardMaterial) return;
      reflections.set(mat, mat.envMapIntensity);
      if (mat.emissiveMap) signs.set(mat, mat.emissiveIntensity);
    });
    const litShop = new T.MeshBasicMaterial({
      ...additive,
      map: halo,
      color: 0xffcb82,
    });
    const pools = [];
    // Use the actual shop doorway and street lamp positions baked by town.js.
    const matrix = new T.Matrix4(), poolGeometry = new T.PlaneGeometry(10.5, 9.5);
    for (const group of clusters) {
      if (group.material !== lampMaterial || group.geometry !== cube) continue;
      for (let i = 0; i < group.count; i++) {
        group.getMatrixAt(i, matrix);
        const [x, y, z] = matrix.elements.slice(12, 15);
        if (y < 4.9 && matrix.elements[0] < 3) continue;
        const pool = model(
          scene,
          poolGeometry,
          litShop,
          x,
          ground(x, z) + 0.15,
          z + 0.5,
        );
        pool.rotation.x = -Math.PI / 2;
        pools.push(pool);
      }
    }
    const lens = new T.SpriteMaterial({ ...additive, map: halo });
    const beamMaterial = new T.ShaderMaterial({
      ...additive,
      uniforms: { power: { value: 0 } },
      vertexShader: `varying float strength;void main(){
        strength=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `varying float strength;uniform float power;
        void main(){gl_FragColor=vec4(1.,.86,.52,power*strength*strength);}`,
    });
    const beamGeo = new T.CylinderGeometry(0.42, 6, 78, 20, 1, true);
    beamGeo.translate(0, -39, 0);
    beamGeo.rotateZ(Math.PI / 2);
    const towers = [4, 5, 8].map((i) => {
      const [x, z] = places[i];
      const beacon = new T.Group();
      beacon.position.set(x, ground(x, z - 10) + 14.2, z - 10);
      scene.add(beacon);
      const flash = new T.Sprite(lens);
      flash.scale.setScalar(9);
      beacon.add(flash);
      model(beacon, beamGeo, beamMaterial, 0, 0, 0);
      return beacon;
    });
    let lastLight = -1,
      lastNight = -1;
    return (time, night, cover) => {
      nightNow = night;
      glows(night, s.car && !s.foot && !s.ride && headlamp.intensity > 0.1 ? headlamp.distance : 0);
      const light = (1 - night * 0.8) * (1 - cover * 0.28);
      if (Math.abs(light - lastLight) > 0.002) {
        for (const [mat, intensity] of reflections)
          mat.envMapIntensity = intensity * light;
        lastLight = light;
      }
      if (Math.abs(night - lastNight) > 0.002) {
        for (const [mat, intensity] of signs)
          mat.emissiveIntensity = intensity + night * 0.61;
        lastNight = night;
      }
      paneMaterial.emissiveIntensity = night * 0.48;
      litShop.opacity = night * (0.32 + wetness.value * 0.09);
      pools.forEach(
        (m) =>
          (m.visible = night > 0.01 && dist(m.position.x, m.position.z) < 77),
      );
      const a = s.car ? yaw : camYaw,
        dx = sin(a),
        dz = -cos(a),
        near = s.car ? (myCar.userData.size?.L ?? 2) * 0.91 : 0.85,
        far = s.car ? 27 : 8;
      const x = s.x + near * dx,
        z = s.y + near * dz;
      const tx = s.x + far * dx,
        tz = s.y + far * dz;
      const lampY = ground(x, z) + (s.car ? 0.79 : 1.04);
      headlamp.position.set(x, lampY, z);
      headlamp.target.position.set(tx, Math.min(ground(tx, tz) + 0.15, lampY - 0.18), tz);
      // Only vehicles carry a lamp.
      headlamp.intensity = s.foot || s.ride ? 0 : night * (s.car ? 245 : 53);
      if (headlamp.intensity > 0.1) headlamp.distance = headlampRange(s.x, s.y, dx, dz, near, 0.22);
      lens.opacity = night;
      beamMaterial.uniforms.power.value = night * 0.32;
      towers.forEach((b, i) => {
        b.visible = night > 0.01 && dist(b.position.x, b.position.z) < 134;
        if (b.visible) b.rotation.y = time * (0.7 + i * 0.11);
      });
    };
  }

  // Wind moves a field of drops through world space. Wrap both ends together
  // around the viewer and shorten the exposure for the nearest streaks.
  function shower() {
    const points = [], ends = [];
    for (let i = 0; i < 4600; i++) {
      const x = random() * 40, y = random() * 20, z = random() * 40;
      points.push(x, y, z, x, y, z);
      ends.push(0, 1);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(points, 3));
    geo.setAttribute("tail", new T.Float32BufferAttribute(ends, 1));
    const uniforms = {
      time: { value: 0 },
      drift: { value: new T.Vector3() },
      light: { value: 1 },
      power: rainAmount,
    };
    const drops = new T.LineSegments(geo, new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute float tail;
        uniform float time;
        uniform vec3 drift;
        varying float alpha;
        void main(){
          float size=fract(position.z*1.73);
          vec3 fall=vec3(3.2,-10.-6.*size,-1.7);
          vec3 extent=vec3(40.,20.,40.);
          vec3 p=mod(position+time*fall-cameraPosition+.5*extent,extent)-.5*extent;
          p.x+=sin(time*1.8+p.z*.15)*.52;
          float d=length(p);
          float fade=smoothstep(.55,2.4,d)*(1.-smoothstep(10.,20.,d));
          p-=(fall-drift)*tail*(.011+.014*size)*smoothstep(0.,3.5,d);
          alpha=fade*(.16+.31*size)*(1.-.91*tail);
          gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+p,1.);
        }`,
      fragmentShader: `
        uniform float power,light;
        varying float alpha;
        void main(){gl_FragColor=vec4(vec3(.63,.78,.92)*light,alpha*power);}`,
    }));
    drops.frustumCulled = false;
    scene.add(drops);
    // Winter: the same points drift down slowly as flakes.
    const flakes = new T.Points(geo, new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        uniform float time;
        varying float alpha;
        void main(){
          float size=fract(position.z*1.73);
          vec3 extent=vec3(40.,20.,40.);
          vec3 p=mod(position+time*vec3(.6,-1.2-size,-.3)-cameraPosition+.5*extent,extent)-.5*extent;
          p.x+=sin(time*1.3+position.z*3.)*.4;
          float d=length(p);
          alpha=smoothstep(.55,2.4,d)*(1.-smoothstep(10.,20.,d))*(.5+.4*size);
          gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+p,1.);
          gl_PointSize=clamp((18.+14.*size)/gl_Position.w,1.,6.);
        }`,
      fragmentShader: `
        uniform float power,light;
        varying float alpha;
        void main(){gl_FragColor=vec4(vec3(.92,.95,1.)*light,alpha*power*(1.-smoothstep(.25,.5,length(gl_PointCoord-.5))));}`,
    }));
    flakes.frustumCulled = false;
    scene.add(flakes);
    scene.userData.precipitation = [drops, flakes];

    // A few beads kick up together on impact. Sample terrain once per hit,
    // keeping the splash fixed to the ground as the camera moves past it.
    const hits = Array.from({ length: 270 }, () => ({ end: -1 }));
    const sprayGeo = new T.BufferGeometry();
    const beads = new T.BufferAttribute(new Float32Array(hits.length * 9), 3);
    sprayGeo.setAttribute("position", beads);
    const opacity = new T.BufferAttribute(new Float32Array(hits.length * 3), 1);
    sprayGeo.setAttribute("opacity", opacity);
    const spray = new T.Points(sprayGeo, new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute float opacity;
        varying float alpha;
        void main(){
          gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
          gl_PointSize=clamp(23./gl_Position.w,1.,8.);
          alpha=opacity;
        }`,
      fragmentShader: `
        uniform float power,light;
        varying float alpha;
        void main(){
          float bead=1.-smoothstep(.06,.5,length(gl_PointCoord-.5));
          gl_FragColor=vec4(vec3(.65,.78,.9)*light,alpha*power*bead);
        }`,
    }));
    spray.frustumCulled = false;
    scene.add(spray);
    const previous = new T.Vector3();
    return (t, dt, daylight, islandCamera) => {
      const power = rainAmount.value;
      const outside = islandCamera || (!inSalon() && !inGarage());
      const eye = islandCamera || camera;
      flakes.visible = power > 0.01 && !!snowNow[0] && !!outside;
      drops.visible = power > 0.01 && !snowNow[0] && !!outside;
      spray.visible = drops.visible && !lite && !islandCamera;
      if (!drops.visible && !flakes.visible) return;
      uniforms.time.value = t;
      uniforms.light.value = 0.19 + daylight * 0.81;
      uniforms.drift.value.subVectors(eye.position, previous)
        .divideScalar(Math.max(dt, 0.001)).clampLength(0, 32);
      previous.copy(eye.position);
      geo.setDrawRange(0, (lite ? 1150 : 4600) * 2);
      if (!spray.visible) return;
      let i = 0;
      for (const hit of hits) {
        if (hit.end < t || hit.end > t + 0.22) {
          hit.end = hit.end < t - 0.22 || hit.end > t
            ? t + random() * 0.22 : hit.end + 0.22;
          hit.x = camera.position.x + random() * 24 - 12;
          hit.z = camera.position.z + random() * 24 - 12;
          hit.y = Math.max(SEA + 0.04, ground(hit.x, hit.z) +
            (offRoad(hit.x, hit.z) < 3.3 ? 0.09 : 0.01));
          hit.angle = random() * 6.28;
        }
        const age = 0.22 - (hit.end - t);
        for (let j = 0; j < 3; j++) {
          const a = hit.angle + j * 2.094;
          opacity.setX(i, (0.8 - age * 3.5) * (1 - 0.2 * j));
          beads.setXYZ(i++, hit.x + age * cos(a) * 0.55,
            hit.y + age * (1.14 - j * 0.14 - 4.9 * age),
            hit.z + age * sin(a) * 0.55);
        }
      }
      opacity.needsUpdate = beads.needsUpdate = true;
    };
  }

  function setupAtmosphere() {
    if (!renderer || update) return;
    const sun = scene.userData.sun;
    const { sky, stars, uniforms: u } = skyDome();
    const lamps = lights(),
      rain = shower();
    const nightHorizon = new T.Color(0.021, 0.048, 0.105),
      dayHorizon = scene.fog.color.clone();
    const sunset = new T.Color(0.74, 0.33, 0.17),
      overcast = new T.Color(0.32, 0.4, 0.5);
    const moonlight = new T.Color(0xa6c3ef), nightDirection = new T.Vector3(),
      sunlight = sun.color.clone(),
      gold = new T.Color(0xff9a5c);
    const brightness = sun.intensity;
    // Fade look.js's directional golden haze after sunset. Fog color is
    // already a uniform shared by the terrain, trees, water and buildings.
    T.ShaderChunk.fog_fragment = T.ShaderChunk.fog_fragment.replace(
      "vec3(.62,.4,.15)*fogSun",
      "vec3(.62,.4,.15)*fogSun*smoothstep(.06,.48,fogColor.g)",
    );
    update = (dt, islandCamera) => {
      const t = (s.islandSeconds = (s.islandSeconds || 0) + dt);
      const h = hour();
      const daylight = smooth(h, 3.8, 6.8) * (1 - smooth(h, 19.5, 22.5));
      const dusk = 4 * daylight * (1 - daylight);
      const forecast = (1 - Math.cos(t * 0.038)) * 0.5;
      const weatherMode = prefs.weather;
      const target = weatherMode === 1 ? 1 : weatherMode === 2 ? 0 : forecast;
      const approach = (value, goal) =>
        dt ? value + T.MathUtils.clamp(goal - value, -dt, dt) : goal;
      front = approach(front, target);
      const cover = smooth(front, 0.35, 0.95);
      const rainStrength = approach(rainAmount.value, smooth(front, 0.88, 0.995));
      rainAmount.value = rainStrength;
      wetness.value = Math.max(rainStrength, wetness.value - dt * 0.05);
      snowNow[0] = prefs.season === 1 ? 1 : 0;
      // Selver, the cell block and the car salon have floors that no snow reaches.
      if (snowNow[0]) [[shop.x, shop.z, 7.9, 4.3], [jailhouse[0], jailhouse[1] - 11.7, 12.4, 4], [shopPlan.x, shopPlan.z, 5.9, 3.25]].forEach(([x, z, w, d], i) =>
        snowNow.set([x, z, w, d, ground(x, z) + 3], 1 + i * 5));
      if (snowNow[0]) wetness.value = 0; // Snow lies, nothing is wet.
      if (flowerMesh) flowerMesh.visible = !snowNow[0];
      const mist = weatherMode ? 0 : smooth(h, 3.6, 5.7) * (1 - smooth(h, 5.7, 8));
      weather =
        rainStrength > 0.12
          ? snowNow[0] ? "Lumesadu" : "Vihm"
          : mist > 0.35
            ? "Udu"
            : cover > 0.3
              ? "Pilves"
              : "Selge";
      scene.fog.color
        .lerpColors(nightHorizon, dayHorizon, daylight)
        .lerp(sunset, dusk * 0.7) // Short of the full colour, or the island turns red.
        .lerp(
          overcast,
          Math.max(cover * (0.09 + 0.91 * daylight), mist * 0.68),
        );
      scene.fog.density =
        (lite ? 0.0062 : 0.0042) + 0.003 * cover + 0.009 * mist;
      sky.position.copy(camera.position);
      scene.userData.sky = sky;
      u.daylight.value = daylight;
      u.sunset.value = dusk;
      u.overcast.value = Math.max(cover, mist * 0.54);
      u.lunar.value
        .set(0.31 * Math.sin((h * Math.PI) / 12), 0.236, -1)
        .normalize();
      u.moonPower.value = (1 - daylight) * (1 - cover);
      stars.visible = u.moonPower.value > 0.02;
      stars.material.opacity = 0.58 * u.moonPower.value;
      sun.color
        .lerpColors(moonlight, sunlight, daylight)
        .lerp(gold, dusk * 0.8);
      sun.intensity =
        (1.08 + (brightness - 1.08) * daylight) * (1 - cover * 0.78);
      nightDirection.copy(SUN).lerp(u.lunar.value, u.moonPower.value).normalize();
      sun.position.copy(sun.target.position).addScaledVector(nightDirection, 95);
      if(!islandCamera)lamps(t, 1 - daylight, cover);
      rain(t, dt, daylight, islandCamera);
    };
    update(0);
  }
  function atmosphereTick(dt, islandCamera) {
    update?.(dt,islandCamera);
  }
  return { setupAtmosphere, atmosphereTick, islandHour: hour, islandTime, setWeatherMode, cycleWeather };
})();
