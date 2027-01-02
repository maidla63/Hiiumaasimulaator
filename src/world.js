// All distances use the same local coordinates as the map.
const T = THREE,
  sin = Math.sin,
  cos = Math.cos,
  pi = Math.PI;
let lite = false,
  slowFrames = 0;
let renderer,
  mapOpen = true,
  yaw = 0,
  camYaw = 0,
  velocity = 0,
  wide = false,
  audioCtx;
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(57, 1, 0.12, 620);
const bike = new T.Group(),
  mount = new T.Group(),
  avatar = new T.Group();
const clusters = [],
  obstacles = [],
  tokens = [],
  pedals = [],
  legs = [],
  wheels = [];
const cube = new T.BoxGeometry(),
  round = new T.SphereGeometry(1, 20, 14);
const trunk = new T.CylinderGeometry(1, 1, 1, 14),
  cone = new T.ConeGeometry(1, 1, 8);
const mats = new Map(),
  tmp = new T.Object3D(),
  batches = new Map();
function mat(color) {
  if (!mats.has(color)) mats.set(color, new T.MeshStandardMaterial({ color, roughness: 0.75 }));
  return mats.get(color);
}
function model(parent, geo, color, x, y, z, w = 1, h = 1, d = 1) {
  const obj = new T.Mesh(geo, typeof color === "object" ? color : mat(color));
  obj.position.set(x, y, z);
  obj.scale.set(w, h, d);
  parent.add(obj);
  return obj;
}
// Batch repeated scenery by region to keep the number of draw calls low.
// While a homestead is set, everything fixed is built turned around its middle.
let plan = null;
function fixed(
  geo,
  color,
  x,
  y,
  z,
  w,
  h,
  d,
  rot = 0,
  material = mat(0xffffff),
) {
  if (plan) {
    [x, z] = plan.at(x - plan.x, z - plan.z);
    rot += plan.turn;
  }
  const key =
    geo.id + ":" + material.id + ":" + Math.floor(x / 60) + ":" + Math.floor(z / 60);
  if (!batches.has(key)) batches.set(key, { geo, material, instances: [] });
  tmp.position.set(x, y + (plan?.level ?? ground(x, z)), z);
  tmp.rotation.set(0, rot, 0);
  tmp.scale.set(w, h, d);
  tmp.updateMatrix();
  batches.get(key).instances.push([tmp.matrix.clone(), new T.Color(color)]);
}
function bake() {
  for (const { geo, material, instances } of batches.values()) {
    let obj = new T.InstancedMesh(geo, material, instances.length);
    instances.forEach(([m, color], i) => {
      obj.setMatrixAt(i, m);
      obj.setColorAt(i, color);
    });
    obj.computeBoundingSphere();
    clusters.push(obj);
    scene.add(obj);
  }
  batches.clear();
}
const block = (...a) => fixed(cube, ...a);
function blocked(x, z) {
  // Indexed on purpose: destructuring 1300 obstacles on every call made a heap of garbage each frame.
  return obstacles.some((o) => Math.abs(o[0] - x) < o[2] && Math.abs(o[1] - z) < o[3]) || (s.car && inShop(x, z));
}
// Old saves can predate a building. Move only obstructed land positions.
function savedPosition(x, z) {
  if (dryGround(x, z) && blocked(x, z)) {
    const [a, b] = clearSpot(x, z, 0, 0.6);
    if (!blocked(a, b)) return [a, b];
  }
  return [x, z];
}
const segments = [];
for (const road of roads)
  for (let i = 1; i < road.length; i++) {
    const [x, z] = road[i - 1],
      [a, b] = road[i];
    segments.push([x, z, a - x, b - z, Math.hypot(a - x, b - z)]);
  }
// Coins float over the middle of the road.
function crystals() {
  const gem = new T.OctahedronGeometry(0.4),
    ring = new T.TorusGeometry(0.56, 0.035, 8, 28),
    gold = new T.MeshStandardMaterial({
      color: 0xffb21e,
      emissive: 0xc46a00,
      emissiveIntensity: 0.55,
      roughness: 0.18,
      metalness: 0.7,
    });
  // Counted in map units, so that saved numbers keep pointing at the same crystal.
  for (const road of mapRoads)
    for (let i = 1; i < road.length; i++) {
      const [x, z] = road[i - 1], dx = road[i][0] - x, dz = road[i][1] - z, L = Math.hypot(dx, dz);
      for (let j = 12; j < L; j += 30) {
      const [X, Z] = roadSpot(...worldAt(x + (dx * j) / L, z + (dz * j) / L));
      if (!inside(X, Z) || blocked(X, Z)) continue;
      const coin = model(scene, gem, gold, X, 1, Z);
      model(coin, ring, gold, 0, 0, 0);
      tokens.push(coin);
      }
    }
}
// The closest point in the middle of a road.
function roadSpot(x, z) {
  let best = Infinity, spot = [x, z];
  for (const [a, b, u, v, L] of segments) {
    const t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (L * L || 1))), p = a + u * t, q = b + v * t, d = Math.hypot(p - x, q - z);
    if (d < best) [best, spot] = [d, [p, q]];
  }
  return spot;
}
function nearRoad(x, z, r) {
  return segments.some(([a, b, u, v, L]) => {
    let t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (L * L)));
    return (x - a - u * t) ** 2 + (z - b - v * t) ** 2 < r * r;
  });
}
const navy = 0x203049,
  skin = 0xd09a78,
  scarlet = 0xb3202b;
function rod(parent, col, a, b, r) {
  const v = new T.Vector3(...a),
    w = new T.Vector3(...b);
  const m = model(parent, trunk, col, 0, 0, 0, r, v.distanceTo(w), r);
  m.position.lerpVectors(v, w, 0.5);
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), w.sub(v).normalize());
  return m;
}
const helmets = [];
function player() {
  scene.add(avatar);
  avatar.add(bike, mount);
  contact(avatar, 0.7, 2.2, 0.55);
  horseModel(mount, true);
  const frame = 0xb5231a;
  for (let z of [-0.76, 0.76]) {
    const wheel = new T.Group();
    wheel.position.set(0, 0.46, z);
    bike.add(wheel);
    wheels.push(wheel);
    model(
      wheel,
      new T.TorusGeometry(0.425, 0.026, 10, 48),
      navy,
      0,
      0,
      0,
    ).rotation.y = pi / 2;
    for (let i = 0; i < 14; i++)
      model(wheel, cube, 0xb9bdc0, 0, 0, 0, 0.004, 0.82, 0.004).rotation.x =
        (i * pi) / 14;
  }
  for (let [a, b] of [
    [
      [0.46, 0.76],
      [0.43, 0],
    ],
    [
      [0.46, 0.76],
      [1, 0.17],
    ],
    [
      [1, 0.17],
      [0.43, 0],
    ],
    [
      [1, 0.17],
      [1, -0.65],
    ],
    [
      [0.43, 0],
      [1, -0.65],
    ],
    [
      [0.46, -0.76],
      [1.25, -0.6],
    ],
  ])
    rod(bike, frame, [0, ...a], [0, ...b], 0.021);
  model(bike, cube, navy, 0, 1.04, 0.17, 0.15, 0.06, 0.28);
  model(bike, cube, navy, 0, 1.24, -0.6, 0.78, 0.03, 0.03);
  model(bike, cube, scarlet, 0, 0.88, 0.32, 0.06, 0.07, 0.03);
  for (const f of [-1, 1]) pedals.push([f, model(bike, cube, navy, 0, 0, 0, 0.1, 0.025, 0.09)]);
  pedalParts.push(...bike.children);
}
let cameraHeight = null, footCamera = null;
function trackFootCamera(dt, walking) {
  if (!walking) {
    footCamera = null;
    return null;
  }
  // Do not fly across the island or keep the old arm after a view switch.
  if (!footCamera || footCamera.owner !== s || cameraHeight === null ||
      Math.hypot(s.x - footCamera.x, s.y - footCamera.z) > 4)
    footCamera = { owner: s, x: s.x, z: s.y, sprint: 0, distance: null, targetY: null };
  footCamera.x = s.x;
  footCamera.z = s.y;
  const sprint = T.MathUtils.smoothstep(Math.abs(velocity), 4.5, 9);
  footCamera.sprint += (sprint - footCamera.sprint) * (1 - Math.exp(-dt * 5));
  return footCamera;
}
// Clip the camera arm at the near face of a wall, even when the player
// is closer to it than the first regular camera sample.
function clippedCameraDistance(distance, heading) {
  const dx = -sin(heading), dz = cos(heading);
  for (const { 0: x, 1: z, 2: w, 3: h, under } of obstacles) {
    if (under) continue;
    const a = x - s.x, b = z - s.y;
    if (Math.abs(a) > w + distance || Math.abs(b) > h + distance) continue;
    const nearX = dx ? (a - Math.sign(dx) * w) / dx : -Infinity;
    const nearZ = dz ? (b - Math.sign(dz) * h) / dz : -Infinity;
    const near = Math.max(nearX, nearZ);
    if (near < 0 || near > distance) continue;
    if (Math.abs(a - dx * near) <= w + 1e-8 && Math.abs(b - dz * near) <= h + 1e-8)
      distance = Math.max(0, near - 0.1);
  }
  return distance;
}
function animatePlayer(dt) {
  updateCameraOrbit(dt);
  camYaw +=
    Math.atan2(sin(lookYaw() - camYaw), cos(lookYaw() - camYaw)) * (1 - Math.exp(-dt * 6 * prefs.follow));
  const floor = ground(s.x, s.y);
  const deck = rampDeckLift(dt);
  avatar.position.set(s.x, floor + deck + 0.08 + hop, s.y);
  const kit = rideKit();
  const inCar = !!(s.car && (kit || carSeat()));
  avatar.visible = !s.car || inCar;
  if (inCar) {
    avatar.position.copy(myCar.position);
    avatar.rotation.set(myCar.rotation.x, myCar.rotation.y, myCar.rotation.z, "YXZ");
  } else avatar.rotation.set(deck && !s.foot ? rampPitch(s.x, s.y, camYaw) : 0, -(heroControlsLocked() ? heroFall.turn : heroYaw(dt)), 0, "YXZ");
  bike.visible = !s.ride && !s.foot && !s.car;
  mount.visible = s.ride && !s.foot && !s.car;
  poseWheelie(kit, dt);
  animateHero(dt);
  poseHands();
  poseHeroFall(dt);
  for (let wheel of wheels) wheel.rotation.x = -spin * 1.52;
  for (let [joint, f] of legs) joint.rotation.x = f * sin(spin) * 0.48;
  for (const [f, crank] of pedals) crank.position.set(0.12 * f, 0.44 + cos(spin) * f * 0.19, sin(spin) * f * 0.19);
  const eye = useEyeView(), walking = onOwnFeet(), room = inSalon(), indoors = room || inShop();
  const follow = trackFootCamera(dt, walking && !indoors && !s.jail && !intro);
  const sprint = follow?.sprint ?? 0;
  const lens = (eye ? 76 : 57) + (s.car ? Math.min(14, Math.abs(velocity) * 0.32) : 4 * sprint);
  if (Math.abs(lens - camera.fov) > 0.1) {
    camera.fov += (lens - camera.fov) * Math.min(1, dt * 4);
    camera.updateProjectionMatrix();
  }
  if (eye) {
    cameraHeight = null;
    positionEyes(dt);
    return;
  }
  const orbit = useOrbitView();
  const orbitYaw = orbit ? orbitLook.azimuth : 0, tilt = orbit ? orbitLook.pitch : 0;
  const heading = camYaw + orbitYaw;
  const dx = sin(heading), dz = cos(heading);
  const orbiting = orbitYaw !== 0 || tilt !== 0;
  let distance = (wide ? 12 : indoors ? 2.7 : s.foot ? 4.1 : 5.7) + (s.car ? 0.9 + Math.abs(velocity) * 0.035 : 0);
  distance = (distance + 0.7 * sprint) * prefs.distance * cos(tilt);
  const normalDistance = distance;
  if (walking || orbiting) distance = clippedCameraDistance(distance, heading);
  if (follow) {
    // Pull in instantly at a wall, but ease back out when the ray clears.
    if (follow.distance === null || dt === 0 || distance < follow.distance)
      follow.distance = distance;
    else follow.distance += (distance - follow.distance) * (1 - Math.exp(-dt * 9));
    distance = follow.distance;
  }
  if (!walking) for (let d = 0.8; d < distance; d += 0.3)
    if (blocked(s.x - dx * d, s.y + dz * d)) {
      distance = orbiting ? Math.max(0, d - 0.3) : d;
      break;
    }
  // Facing the player or closing in on a wall brings the focus back to the body.
  const close = walking || orbiting ? 1 - T.MathUtils.smoothstep(distance, 0, Math.min(4.1, normalDistance)) : 0;
  const focus = Math.max(close, Math.min(1, Math.abs(sin(orbitYaw / 2)) + Math.abs(tilt) * 2));
  const cx = s.x - dx * distance, cz = s.y + dz * distance,
    rise = (wide ? 8 : s.car ? 2.05 : indoors ? 2.05 : 2.5) + (s.ride ? 0.75 : 0);
  // Stay above the ground behind the player when riding downhill.
  // Follow the deck on the way up so leaving the ramp does not jerk the camera.
  const lift = s.car ? ride.air + (ride.ramp || 0) : deck + hop;
  const clearance = ground(cx, cz) + 0.9;
  const height = Math.max(floor + lift + rise + close + Math.tan(tilt) * distance, clearance);
  const eased = cameraHeight === null || Math.abs(height - cameraHeight) > 12
    ? height
    : cameraHeight + (height - cameraHeight) * (follow ? 1 - Math.exp(-dt * 9 * prefs.follow) : Math.min(1, dt * 9 * prefs.follow));
  const ceiling = room ? shopPlan.level + 2.7 : Infinity;
  camera.position.set(cx, Math.min(ceiling, follow || orbiting ? Math.max(eased, clearance) : eased), cz);
  cameraHeight = camera.position.y;
  const ahead = 0.3 + 4.7 * (1 - focus) ** 4,
    ax = s.x + dx * ahead,
    az = s.y - dz * ahead;
  let targetY = (floor + ground(ax, az)) / 2 + lift + (wide ? 1.2 : s.car ? 0.85 : 1.3) - close * 0.35;
  if (follow) {
    if (follow.targetY === null || dt === 0) follow.targetY = targetY;
    else follow.targetY += (targetY - follow.targetY) * (1 - Math.exp(-dt * 13));
    targetY = follow.targetY;
  }
  camera.lookAt(ax, targetY, az);
}
function bell() {
  try {
    if (!startAudio()) return;
    const a = audioCtx;
    for (let t of [a.currentTime, a.currentTime + 0.12]) {
      const o = a.createOscillator(),
        g = a.createGain();
      o.frequency.value = 1260;
      g.gain.setValueAtTime(0.065, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);
      o.connect(g).connect(audioGroups.effects);
      o.start(t);
      o.stop(t + 0.5);
    }
  } catch {}
}
function collect() {
  if (onTheClock()) return;
  s.gems ??= [];
  tokens.forEach((m, i) => {
    if (
      Math.hypot(m.position.x - s.x, m.position.z - s.y) < 2.1 &&
      !s.gems.includes(i)
    ) {
      s.gems.push(i);
      s.money++;
      bell();
      if (s.gems.length % 5 === 0) say("Viis kristalli! Kiirendus 10 s");
      if (s.gems.length % 5 === 0) boost = clock + 10;
    }
  });
}
let boost = 0;
function navigate() {
  if (race || s.jail || craft) return;
  if (drive?.kind === "trial") return say("Ajavõtul tuleb ise sõita.");
  const mark = renderer && wayGoal();
  if (mark) {
    if (mapOpen) toggleMap();
    return say("Järgi kaardil joont sihini.");
  }
  let goal = target();
  if (mission() && goal === nearest()) { brief(); return; }
  if (goal < 0)
    goal =
      s.stage === 3
        ? dist(...places[4]) < 50
          ? 0
          : 4
        : places.findIndex((p, i) => !s.seen.includes(i));
  if (goal < 0) {
    say("Kõik templid on käes!");
    return;
  }
  // The player drives alone. Only the flat map of the 2D game still travels by itself.
  if (renderer) setWaypoint(...places[goal]);
  else go(...places[goal]);
  if (route.length || waypoint) {
    if (renderer && mapOpen) toggleMap();
    say("Sihtkoht  •  " + places[goal][2]);
  }
}
function toggleMap() {
  if (!renderer || race) return;
  mapOpen = !mapOpen;
  releaseMouseLook();
  if (mapOpen) quiet();
  grab = null;
  ride.side = ride.spin = steerNow = 0;
  velocity = 0;
  keys = {};
  phone = keysOpen = false;
  renderer.domElement.style.display = mapOpen ? "none" : "block";
}
function fullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else if (window.chrome?.webview) window.chrome.webview.postMessage("toggle-fullscreen");
  else document.documentElement.requestFullscreen().catch(() => {});
}
function hudClick(x, y, mouse = true) {
  // Captured events may carry a stale cursor position over a menu or another action.
  if (isMouseLookLocked() || race || keysOpen) return;
  const px = (x * hudWidth) / 1440,
    py = (y * hudHeight) / 940;
  if (s.jail) {
    if (miniShown() && px < mini.x + mini.w && py > hudHeight - mini.h - 30) toggleMap();
    return;
  }
  if (intro) return introClick(px, py);
  if (shopClick(px, py) || aidClick(px, py)) return;
  if (phone && phoneClick(px, py)) return;
  const [phoneX, phoneY, phoneSize] = phoneHudButton(hudHeight);
  if (px >= phoneX && px <= phoneX + phoneSize && py >= phoneY && py <= phoneY + phoneSize) togglePhone();
  else if (miniShown() && px < mini.x + mini.w && py > hudHeight - mini.h - 30) toggleMap();
  else if (craft) return;
  else if (px < 520 && py < 105 && showHudGoal() && taskLines()) navigate();
  else if (mouseLookRequest && !mouseLookRequest.cancelled) return;
  else if (mouse && Math.abs(px - hudWidth / 2) < hudWidth * .28 &&
           Math.abs(py - hudHeight * .48) < hudHeight * .26 && captureMouseLook()) return;
  else if (fireGadget() || punch()) return;
  else if (px > hudWidth / 2 - 220 && px < hudWidth / 2 + 420 && py > hudHeight - 215) act();
  else wide = !wide;
}
let hudWidth = 1440,
  hudHeight = 900;
function resize() {
  let aspect = innerWidth / innerHeight;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  const scale = lite
    ? Math.min(0.85, 900 / innerWidth)
    : Math.min(1.5, devicePixelRatio, 1680 / innerWidth);
  renderer.setSize(innerWidth * scale, innerHeight * scale, false);
  resizePost(renderer.domElement.width, renderer.domElement.height);
  hudWidth = Math.max(1280, 850 * aspect) / prefs.hud;
  hudHeight = hudWidth / aspect;
  // One canvas dot per dot of the screen. Setting the size also clears it, so only when it changes.
  const wide = Math.round(Math.min(2880, innerWidth * devicePixelRatio)), high = Math.round(wide / aspect);
  if (canvas.width !== wide || canvas.height !== high) Object.assign(canvas, { width: wide, height: high });
}
// Send every model, texture and shader to the graphics card before play, not when it first comes into view.
function warmUp() {
  const before = [], lit = new Set();
  scene.traverseVisible((o) => o.isLight && lit.add(o));
  scene.traverse((o) => before.push([o, o.visible, o.frustumCulled]));
  // The number of lights is part of a shader, so hidden lights stay out.
  for (const [o] of before) Object.assign(o, { visible: !o.isLight || lit.has(o), frustumCulled: false });
  const spot = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType });
  renderer.setRenderTarget(spot);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  spot.dispose();
  for (const [o, visible, frustumCulled] of before) Object.assign(o, { visible, frustumCulled });
}
function quality(low) {
  lite = low;
  // Three.js does not notice this switch by itself: without a rebuild the ground
  // keeps the shaders it had, with no shadows or with frozen ones.
  if (renderer.shadowMap.enabled === lite) {
    renderer.shadowMap.enabled = !lite;
    scene.traverse((o) => o.material && [].concat(o.material).forEach((m) => (m.needsUpdate = true)));
  }
  scene.fog.density = lite ? 0.0062 : 0.0042;
  for (const m of [grassMesh, lawnMesh, flowerMesh])
    m.geometry.instanceCount = m.userData.count * (lite ? 0.25 : 1);
  resize();
}
function renderWorld(dt) {
  if (bmwOpen) return drawBMW();
  if (wardrobeOpen) return drawWardrobe();
  // Steady slowness lowers the graphics. Single hitches fade from the count.
  if (slowFrames >= 0) {
    slowFrames = Math.max(0, slowFrames + (dt > 0.055 ? 1 : -0.2));
    if (slowFrames >= 12) {
      quality(true);
      slowFrames = -1;
    }
  }
  raceUpdate();
  // Move the shadow area in whole steps so shadow edges do not shimmer.
  const sun = scene.userData.sun,
    grid = 4,
    sx = Math.round((s.x + sin(camYaw) * 14) / grid) * grid,
    sz = Math.round((s.y - cos(camYaw) * 14) / grid) * grid,
    sy = Math.round(ground(sx, sz));
  sun.target.position.set(sx, sy, sz);
  sun.position.copy(SUN).multiplyScalar(95).add(sun.target.position);
  updateCars(dt);
  updateZ3Route(dt);
  animatePlayer(dt);
  if (!heroControlsLocked()) posePhoneHands(dt);
  animateScooters(dt);
  updatePeople(dt);
  trafficTick(dt);
  wildlife.tick(dt);
  roadside.tick(dt);
  updateMissions(dt);
  updateLiida(dt);
  updateCompanions(dt);
  updateStoryProps();
  updateSquare(dt);
  updateSigns(dt);
  updateActivities();
  updateAction(dt);
  updatePrison(dt);
  craftTick(dt);
  introCamera(dt);
  updateGps();
  updateLook();
  tokens.forEach((m, i) => {
    m.visible =
      dist(m.position.x, m.position.z) < 110 && !onTheClock() && !s.gems?.includes(i);
    m.rotation.y = clock * 2;
    m.position.y =
      ground(m.position.x, m.position.z) + 1.15 + 0.12 * sin(clock * 3 + i);
  });
  for (let obj of clusters) {
    const b = obj.boundingSphere;
    obj.visible =
      Math.hypot(s.x - b.center.x, s.y - b.center.z) <
      (lite ? 120 : 260) + (craft?.air ? (lite ? 60 : 200) : 0) + b.radius;
  }
  atmosphereTick(dt);
  community.tick(dt);
  // The air is clearer above the trees.
  if (craft && craft.kind !== "boat") scene.fog.density /= 1 + Math.min(lite ? 1 : 1.9, craft.alt / 32);
  farShade();
  reflectSea();
  presentView();
  hud();
}
const onRoad = new Uint8Array(safe.length);
let race = null;
const circuit = [
  [754, 258],
  [863, 279],
  [919, 340],
  [947, 424],
  [985, 490],
].map((at) => roadSpot(...worldAt(...at)));
const gates = [];
function buildRace() {
  for (let [i, [x, z]] of circuit.entries()) {
    const gate = new T.Group();
    scene.add(gate);
    gates.push(gate);
    gate.position.set(x, ground(x, z), z);
    const [a, b] = circuit[Math.max(0, i - 1)];
    gate.rotation.y = Math.atan2(x - a, z - b);
    for (let side of [-1, 1]) {
      model(gate, cube, 0x145377, side * 4, 0.8, 0, 0.4, 1.6, 0.4);
      model(gate, cube, 0xffbd18, side * 4, 3.2, 0, 0.35, 3.4, 0.35);
    }
    model(gate, cube, 0xffbd18, 0, 5, 0, 8.5, 0.75, 0.32);
    for (let j = -5; j <= 5; j++)
      model(
        gate,
        cube,
        0x164151,
        j * 0.76,
        5 + (j % 2 ? 0.18 : -0.18),
        0,
        0.38,
        0.38,
        0.35,
      );
    gate.visible = false;
  }
}
function raceKey() {
  if (!renderer || mapOpen) return;
  if (race) {
    race = null;
    say("Ajavõtt peatatud");
    return;
  }
  if (dist(...places[0]) >= 16) {
    setWaypoint(...places[0]);
    say("Stardiks vajuta Selveri juures T");
    return;
  }
  leaveCar();
  failDrive("");
  clearPolice();
  phone = keysOpen = false;
  mountBike();
  yaw = camYaw = Math.atan2(109, -21);
  s.x = 754;
  s.y = 258;
  s.ride = false;
  boost = 0;
  race = { next: 1, start: performance.now() };
  say("Heltermaa sprint! Läbi neli väravat.");
}
function raceUpdate() {
  if (race) {
    let n = race.next;
    if (dist(...circuit[n]) < 5) {
      bell();
      race.next++;
      if (race.next === circuit.length) {
        let time = (performance.now() - race.start) / 1000;
        s.best = Math.min(s.best || Infinity, time);
        save();
        say(
          "Finiš! " +
            time.toFixed(2) +
            " s   •   Rekord " +
            s.best.toFixed(2) +
            " s",
        );
        race = null;
      }
    }
  }
  gates.forEach((g, i) => (g.visible = race?.next === i));
}
const FAR_SHADE = 150;
let farSpot = null, farPixel = null;
// Draws the wide shadow map again after the player has moved. Only things that
// never move may cast into it, or their shadows would stay behind on the road.
function farShade() {
  const wide = scene.userData.wide;
  if (!renderer.shadowMap.enabled) return (farSpot = null);
  if (farSpot && Math.hypot(s.x - farSpot[0], s.y - farSpot[1]) < 12) return;
  farSpot = [s.x, s.y];
  wide.target.position.set(s.x, ground(s.x, s.y), s.y);
  wide.position.copy(SUN).multiplyScalar(300).add(wide.target.position);
  for (const m of clusters) m.userData.still = true;
  const moving = [];
  scene.traverse((m) => {
    if (m.castShadow && m.isMesh && !m.userData.still) {
      m.castShadow = false;
      moving.push(m);
    }
  });
  farPixel ||= new T.WebGLRenderTarget(1, 1);
  wide.shadow.needsUpdate = true;
  // The meadow casts no far shadow, yet was a million triangles of this pass.
  const meadow = [grassMesh, lawnMesh, flowerMesh].filter((m) => m?.visible);
  for (const m of meadow) m.visible = false;
  // Only the shadow map is wanted: a camera that sees nothing skips the picture
  // itself, and the sharp map is left for the real frame.
  const sun = scene.userData.sun, far = camera.far;
  sun.shadow.autoUpdate = false;
  camera.far = camera.near * 2;
  camera.updateProjectionMatrix();
  renderer.setRenderTarget(farPixel);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  camera.far = far;
  camera.updateProjectionMatrix();
  sun.shadow.autoUpdate = true;
  for (const m of moving) m.castShadow = true;
  for (const m of meadow) m.visible = true;
}

function lighting() {
  const sun = scene.userData.sun;
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -42,
    right: 42,
    bottom: -42,
    top: 42,
    near: 1,
    far: 190,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.045;
  sun.shadow.bias = -0.0004;
  // Added after the sun, so it is the second light the shaders see.
  const wide = new T.DirectionalLight(0x000000, 0);
  wide.castShadow = true;
  wide.shadow.autoUpdate = false;
  wide.shadow.mapSize.set(2048, 2048);
  Object.assign(wide.shadow.camera, { left: -FAR_SHADE, right: FAR_SHADE, bottom: -FAR_SHADE, top: FAR_SHADE, near: 1, far: 600 });
  wide.shadow.camera.updateProjectionMatrix();
  wide.shadow.normalBias = 0.35;
  wide.shadow.bias = -0.0006;
  scene.add(wide, wide.target);
  scene.userData.wide = wide;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  for (const m of clusters) m.castShadow = m.receiveShadow = true;
  avatar.traverse((m) => {
    if (m.isMesh) m.castShadow = m.receiveShadow = true;
  });
}

function setupWorld() {
  widenStories();
  makeHeights();
  paintMap();
  const surface = document.createElement("canvas");
  const gl = surface.getContext("webgl2", { antialias: true });
  if (!gl) {
    canvas.style.width = "min(100vw,153.19dvh)";
    canvas.style.height = "auto";
    return;
  }
  renderer = new T.WebGLRenderer({
    canvas: surface,
    context: gl,
    antialias: true,
  });
  canvas.before(surface);
  const gpuInfo = gl.getExtension("WEBGL_debug_renderer_info");
  lite = !!gpuInfo && /swiftshader|llvmpipe|software/i.test(gl.getParameter(gpuInfo.UNMASKED_RENDERER_WEBGL));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  makeSky();
  makeSurfaces();
  town();
  setupSquare();
  makeKardla();
  makeStations();
  makeCars();
  setupSigns();
  pickSights();
  makeByways();
  makeIslandPins();
  makeTerrain();
  makeRoads();
  makeTrees();
  bake();
  makeMeadow();
  makeWater();
  makeShore();
  makeGulls();
  makeBeggars();
  crystals();
  player();
  buildRace();
  setupJobs();
  makeHero();
  makeCops();
  makeMissions();
  setupZ3Route();
  setupLiida();
  setupAngling();
  makePhone();
  makeCrafts();
  makeSights();
  makePost();
  lighting();
  for (let k = 0; k < safe.length; k++) {
    const [x, z] = navAt(k);
    // Where the coast cuts into a road, the asphalt still counts.
    if (!safe[k] && offRoad(x, z) < 3.8 && dryGround(x, z)) safe[k] = 1;
    if (!safe[k]) continue;
    onRoad[k] = offRoad(x, z) < 3.8 ? 1 : 0;
  }
  for (const [x, z, w, d] of obstacles)
    for (let j = Math.ceil((z - d - MAP.z) / 5); j * 5 + MAP.z < z + d; j++)
      for (let i = Math.ceil((x - w - MAP.x) / 5); i * 5 + MAP.x < x + w; i++)
        if (Math.abs(i * 5 + MAP.x - x) < w && Math.abs(j * 5 + MAP.z - z) < d) safe[j * navWide + i] = 0;
  [s.x, s.y] = savedPosition(s.x, s.y);
  if (blocked(s.x, s.y) || !shallow(s.x, s.y)) {
    s.x = 754;
    s.y = 270;
  }
  quality(lite);
  window.addEventListener("resize", resize);
  toggleMap();
}
