// Driving of two-wheelers, parked cars, light traffic and engine sound.
function compact(group) {
  // Merge parts that share a material, so one model needs only a few draw calls.
  group.updateMatrixWorld(true);
  const inverse = group.matrixWorld.clone().invert(),
    sets = new Map(),
    old = [];
  group.traverse((m) => {
    if (!m.isMesh || m.material.map) return;
    let geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    geo.applyMatrix4(m.matrixWorld.clone().premultiply(inverse));
    for (const name of Object.keys(geo.attributes))
      if (name !== "position" && name !== "normal") geo.deleteAttribute(name);
    if (!sets.has(m.material)) sets.set(m.material, []);
    sets.get(m.material).push(geo);
    old.push(m);
  });
  old.forEach((m) => m.parent.remove(m));
  for (const [material, parts] of sets) {
    const m = new T.Mesh(join(parts), material);
    m.castShadow = true;
    group.add(m);
  }
}
let contactMap;
function contact(parent, w, d, strength) {
  // Soft dark patch where something touches the ground; sun shadows alone look floaty.
  contactMap ??= canvasTexture(128, 128, (g) => {
    const fade = g.createRadialGradient(64, 64, 8, 64, 64, 64);
    fade.addColorStop(0, "rgba(0,0,0,1)");
    fade.addColorStop(0.55, "rgba(0,0,0,.75)");
    fade.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = fade;
    g.fillRect(0, 0, 128, 128);
  });
  const m = model(
    parent,
    new T.PlaneGeometry(w, d),
    new T.MeshBasicMaterial({ map: contactMap, transparent: true, opacity: strength, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    0,
    0.025,
    0,
  );
  m.rotation.x = -pi / 2;
  return m;
}
function patchMesh(parent, material, nu, nv, fn) {
  // A smooth surface from a function; both sides are drawn.
  const pos = [],
    idx = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      pos.push(...fn(i / nu, j / nv));
      if (i && j) {
        const k = j * (nu + 1) + i;
        idx.push(k - nu - 2, k - nu - 1, k - 1, k - 1, k - nu - 1, k);
      }
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // Turn normals away from the middle of the car.
  const p = geo.attributes.position,
    n = geo.attributes.normal;
  let sum = 0;
  for (let i = 0; i < p.count; i++)
    sum += p.getX(i) * n.getX(i) + (p.getY(i) - 0.6) * n.getY(i) + p.getZ(i) * n.getZ(i) * 0.4;
  if (sum < 0) {
    geo.setIndex(idx.reverse());
    geo.computeVertexNormals();
  }
  const m = new T.Mesh(geo, material);
  parent.add(m);
  return m;
}
function rounded(w, h, d, r) {
  const shape = new T.Shape(),
    a = w / 2 - r,
    b = h / 2 - r;
  shape.absarc(a, b, r, 0, pi / 2);
  shape.absarc(-a, b, r, pi / 2, pi);
  shape.absarc(-a, -b, r, pi, pi * 1.5);
  shape.absarc(a, -b, r, pi * 1.5, pi * 2);
  const g = new T.ExtrudeGeometry(shape, { depth: d, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 5 });
  g.translate(0, 0, -d / 2);
  return g;
}
let carParts;
function carMaterials() {
  const make = (color, roughness, metalness = 0, extra = {}) =>
    new T.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  carParts = {
    glass: make(0x0c1215, 0.05, 0.4, { envMapIntensity: 1.6 }),
    trim: make(0x17181a, 0.65),
    dark: make(0x08090a, 0.95),
    chrome: carGloss(make(0xd8dadc, 0.16, 1), "chrome"),
    alloy: make(0xb9bdc1, 0.3, 0.85),
    tyre: carGloss(make(0x17171a, 0.88), "rubber"),
    amber: carGloss(make(0xd9780f, 0.12, 0, { emissive: 0x6b2c00, emissiveIntensity: 0.15 }), "lamp"),
    red: carGloss(make(0x8d0c10, 0.12, 0, { emissive: 0xa00808, emissiveIntensity: 0.15 }), "lamp"),
    lamp: make(0xf5f3ea, 0.1, 0.1, { emissive: 0xfff0cf, emissiveIntensity: 1.5 }),
    white: make(0xeceae2, 0.4),
    blue: make(0x2a6fb5, 0.4),
  };
}
const carStart = [773.6, 247.8, pi]; // Nose towards the road, not the sea.
let myCar,
  engine,
  steerNow = 0;
const parked = [],
  traffic = [];
function makeCars() {
  carMaterials();
  setupVehicles();
  placeCars();
}
function resetCars() {
  resetBMW();
  clearRobbed();
  // Reuse every model by plate, including cars swapped into traffic.
  const cars = [myCar, ...parked, ...traffic.map((t) => t.car)];
  const byPlate = new Map(cars.map((car) => [car.userData.look[1], car]));
  for (const car of [...parked]) unpark(car);
  pendingTraffic.clear();
  traffic.length = 0;
  for (const car of cars) {
    settleBody(car);
    turnWheels(car, 0, 0);
  }
  resetCarMotion();
  myCar = byPlate.get("036 HIU");
  placeCar(myCar, ...carStart);
  parkCar(islandVehicles.car, ...surfAt);
  placeCars(byPlate);
}
function placeCars(byPlate = new Map()) {
  const mine = myCar.userData.look[1];
  // Estoril blue, Boston green and arctic silver outside the shop and at the harbour.
  for (const [colour, plate, x, z, a] of [
    [0x123c86, "318 BMW", 764.4, 247.6, pi],
    [0x0b4a45, "325 KRD", 767.5, 247.9, pi],
    [0xb4b9bd, "320 HEL", ...clearSpot(...worldAt(980, 484), 6, 2.5), 1.9],
  ]) {
    if (mine !== plate) parkCar(byPlate.get(plate) || blenderCar(colour, plate, "e36"), x, z, a);
  }
  placeFleet(mine, byPlate);
  // A few cars keep to the right-hand lane of the main road.
  const path = smoothRoads[0],
    total = path.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]) : 0), 0);
  [0x20242b, 0xd8d6cc, 0xc7a01b].forEach((colour, i) => {
    const plate = ["777 EST", "101 KDL", "246 KPU"][i];
    if (mine !== plate) traffic.push({ car: byPlate.get(plate) || vehicle([colour, plate, ["", "van", "sedan"][i]]), at: (total * (i + 0.6)) / 3, way: i % 2 ? -1 : 1, total, speed: 0 });
  });
  addRoamers(byPlate, mine);
}
function along(path, d) {
  for (let i = 1; i < path.length; i++) {
    const [x, z] = path[i - 1],
      [a, b] = path[i],
      L = Math.hypot(a - x, b - z);
    if (d <= L) return [x + ((a - x) * d) / L, z + ((b - z) * d) / L, (a - x) / L, (b - z) / L];
    d -= L;
  }
  const [x, z] = path.at(-1);
  return [x, z, 0, 1];
}
function placeCar(car, x, z, heading, dt = 1) {
  // Tilt with the slope under the axles.
  const base = car.userData.kit?.base || 2.7,
    fx = (sin(heading) * base) / 2,
    fz = (-cos(heading) * base) / 2,
    a = ground(x + fx, z + fz),
    b = ground(x - fx, z - fz),
    lift = offRoad(x, z) < 3.4 || paved(x, z) ? 0.075 : 0.02;
  car.position.set(x, (a + b) / 2 + lift, z);
  car.rotation.order = "YXZ";
  car.rotation.y = -heading;
  car.rotation.x += (Math.atan2(a - b, base) - car.rotation.x) * Math.min(1, dt * 8);
}
function turnWheels(car, travel, angle) {
  for (const { steer, wheel } of car.userData.wheels) {
    wheel.rotation.x -= travel / (car.userData.kit?.wheel || 0.31);
    if (steer) steer.rotation.y = -angle;
  }
}
function toggleCar() {
  if (!renderer || mapOpen || race) return;
  if (s.car) {
    const speed = velocity, car = !myCar.userData.kit?.bike;
    leaveCar();
    if (car && Math.abs(speed) > 1.5) {
      Object.assign(runaway, { v: speed, at: s.carAt });
      // Jumping out faster than reversing speed ends in a tumble.
      if (Math.abs(speed) > 8.5) startHeroFall(sin(yaw) * Math.sign(speed), -cos(yaw) * Math.sign(speed), Math.min(7, 2 + Math.abs(speed) * 0.25), true);
    }
    return;
  }
  if (!s.foot && (drive?.steps[drive.step]?.foot || nearWardrobe())) {
    s.foot = true;
    s.ride = false;
    velocity = 0;
    route = [];
    return;
  }
  const found = nearCar();
  if (found) takeCar(found);
  else if (s.foot && inSalon()) say("Auto ootab maja ees  •  Mine uksest välja");
  else if (s.foot) {
    // Lead the way instead of only saying that the car is far.
    if (!drive) setWaypoint(s.carAt[0], s.carAt[1]);
    say("Auto on " + Math.round(dist(s.carAt[0], s.carAt[1])) + " m kaugusel  •  " + (drive ? "punane täpp kaardil" : "R viib kohale"));
  }
  else {
    // Step off the bike or the horse and walk.
    s.foot = true;
    velocity = 0;
    route = [];
  }
}
// A car that was jumped out of rolls on until drag, water or something solid stops it.
const runaway = { v: 0, at: null };
function rollCar(dt) {
  if (!runaway.v) return;
  const at = runaway.at;
  // Taken again, towed, swapped or a new game: the parked place is no longer ours to move.
  if (s.car || s.carAt !== at) return void (runaway.v = 0);
  const [x, z, heading] = at, way = Math.sign(runaway.v), step = runaway.v * dt,
    nx = x + sin(heading) * step, nz = z - cos(heading) * step,
    nose = [nx + sin(heading) * 2.2 * way, nz - cos(heading) * 2.2 * way];
  // shortcut: only the nose and the trunks are checked, so a corner can clip a wall; use wallContact if it shows.
  if (!shallow(...nose) || blocked(...nose) || trunkHit(x, z, nx, nz, heading, 1.04, 2.2)) runaway.v = 0;
  else {
    at[0] = nx;
    at[1] = nz;
    turnWheels(myCar, step, 0);
    // Engine braking with nobody on the pedals, plus what the ground takes.
    runaway.v -= way * (0.9 + getSurfaceAt(nx, nz).slow) * dt;
    if (runaway.v * way < 0.3) runaway.v = 0;
  }
  if (!runaway.v) save();
}
function leaveCar(fall = 0) {
  if (!s.car) return;
  settleBody(myCar);
  clearWheelie();
  glsRecovery.left = glsRecovery.blend = 0;
  s.car = false;
  s.foot = true;
  s.carAt = [s.x, s.y, yaw];
  velocity = 0;
  route = [];
  getOut();
  // The driver's side first: squeeze out beside a neighbour or step past it before using the other door.
  for (const [side, back] of fall ? [[fall * 1.2, 0], [-fall * 1.2, 0]] : [[-1.9, 0], [-1.5, 0], [-1.25, 0], [-1.5, 3], [-1.5, -3], [1.9, 0], [3, 0]]) {
    const x = s.x + cos(yaw) * side - sin(yaw) * back,
      z = s.y + sin(yaw) * side + cos(yaw) * back;
    if (shallow(x, z) && !blocked(x, z)) {
      s.x = x;
      s.y = z;
      break;
    }
  }
  save();
}
function dropBike(speed) {
  // The bike stays on its side. The rider tumbles, gets up and can ride on.
  const side = Math.sign(ride.lean) || 1;
  leaveCar(side);
  ride.down = side;
  ride.tip = 0;
  startHeroFall(sin(yaw), -cos(yaw), Math.min(7, 2 + speed * 0.25), true);
}
// Sideways speed of the car, its height above the ground and what the tyres are doing.
const ride = { burnout: false, tip: 0, down: 0, free: 0, stuck: 0, side: 0, y: null, vy: 0, air: 0, pitch: 0, impact: 0, rebound: 0, push: 0, spin: 0, points: 0, held: 0, times: 1, rest: 0, practice: false };
function resetCarMotion() {
  glsRecovery.left = glsRecovery.blend = 0;
  clearWheelie();
  steerNow = ride.stuck = 0;
  lastSpot = null;
  Object.assign(ride, { burnout: false, tip: 0, down: 0, free: 0, side: 0, y: null, vy: 0, air: 0, ramp: 0, pitch: 0, impact: 0, rebound: 0, push: 0, lean: 0, spin: 0, points: 0, held: 0, times: 1, rest: 0, practice: false });
}
function drivenWheel(spec, steer) {
  return spec.drive === "a" || (spec.drive === "f" ? !!steer : !steer);
}
function driveCar(turn, gas, dt, burnout = false) {
  // Forces along the car, then a turn that leaves some of the old direction as a slide.
  const spec = carSpec();
  ride.burnout = false;
  if (ride.air > 0.12) return spinFree(spec, gas, dt); // No grip in the air.
  ride.free *= Math.exp(-dt * 8);
  if (spec) {
    if (burnout) {
      gas = -Math.sign(velocity);
      if (Math.hypot(velocity, ride.side) < 0.45 && ride.air < 0.05 && !roadEngineCutoff()) {
        ride.burnout = true;
        velocity = ride.side = ride.spin = 0;
        motor.car = myCar;
        motor.gear = motor.change = 0;
        motor.rev += (0.86 - motor.rev) * (1 - Math.exp(-dt * 8));
        Object.assign(telemetry, { speed: 0, rpm: motorRevs(), maxRpm: spec.redline, gear: 1,
          throttle: 1, brake: 1, handbrake: false, surface: getSurfaceAt(s.x, s.y).name, slipAngle: 0 });
        return;
      }
    }
    const braking = velocity * gas < 0;
    const recovering = gas && !braking && glsPulling();
    const pedal = recovering ? gas * Math.min(1, Math.max(0, (glsCrawlSpeed - Math.abs(velocity)) / 0.9)) : gas;
    driveFourWheels(spec, turn, pedal, dt);
    if (recovering) assistGlsRecovery(pedal, dt);
    return;
  }
  const kit = myCar.userData.kit,
    rough = offRoad(s.x, s.y) > 4.5 && onTrack(s.x, s.y) > 2.4 && !paved(s.x, s.y),
    brake = keys[" "],
    top = kit.top * (rough ? 0.62 * (kit.grip || 1) : 1),
    speed = Math.abs(velocity),
    pull = kit.pull;
  // Opposite throttle brakes to a full stop before engaging the other
  // direction. A held handbrake must never pull a stopped vehicle backwards.
  const changing = velocity * gas < 0;
  if (brake && !changing) gas = 0;
  let force = 0;
  if (changing) force = gas * 15;
  else if (gas > 0) force = pull * Math.max(-0.6, 1 - (velocity / top) ** 2);
  else if (gas < 0) {
    // Push two-wheelers back at walking pace.
    force = -4 * (1 - speed / 3);
  }
  if (!gas) force -= Math.sign(velocity) * (rough ? 3 : 1.4);
  if (brake) force -= Math.sign(velocity) * 9;
  force *= rough ? 0.8 : 1;
  // Damping independent of the number of physics updates in a frame.
  ride.push += (force - ride.push) * (1 - Math.exp(-dt * 7));
  const next = velocity + force * dt;
  velocity = (changing || brake || !gas) && next * velocity <= 0 ? 0 : next;
  if ((!gas || brake) && Math.abs(velocity) < 0.08) velocity = 0;
  if (kit.bike) turn *= wheelieSteering();
  steerNow += (turn - steerNow) * Math.min(1, dt * (turn ? 5 : 9));
  const wheel = (steerNow * 0.42) / (1 + speed * 0.045), hold = (rough ? 9 : 13) * (brake ? 1.7 : 1) * (snowNow[0] ? 0.65 : 1);
  let rate = (velocity / kit.base) * Math.tan(wheel);
  if (speed > 1) rate = Math.max(-hold / speed, Math.min(hold / speed, rate));
  // The bike first has to lean, and at speed it turns only as much as it leans.
  const aim = within(Math.atan((velocity * rate) / 9.8), 0.75);
  ride.lean += within(aim - ride.lean, dt * 1.5);
  if (speed > 4) rate += (Math.tan(ride.lean) * 9.8 / velocity - rate) * smooth(4, 8, speed);
  // Holding a full lean at speed ends on the side, sooner on loose or wet ground.
  if (speed > 14 && Math.abs(ride.lean) > 0.7 && turn * ride.lean * velocity > 0) ride.tip += dt * (rough || wetness.value > 0.4 || snowNow[0] ? 1.5 : 1);
  else ride.tip = Math.max(0, ride.tip - dt * 2);
  ride.spin += (rate - ride.spin) * Math.min(1, dt * 12);
  if (speed < 1) ride.spin = rate;
  slideBody(dt);
  ride.side *= Math.exp(-dt * (brake ? 3 : 11));
  settleSlide(dt);
  if (ride.tip > 1.6) dropBike(speed);
}
function spinFree(spec, gas, dt) {
  // Without load the engine races to the limiter within moments, and drops just as fast off the throttle.
  const pull = gas && !outOfFuel() && !keys[" "] ? 1 : 0;
  ride.free += (pull - ride.free) * (1 - Math.exp(-dt * (pull ? 7 : 4)));
  if (!spec || motor.car !== myCar) return;
  motor.rev = pull ? Math.max(motor.rev, ride.free) : Math.max(0.14, motor.rev * Math.exp(-dt * 2));
  telemetry.rpm = motorRevs();
}
function slideBody(dt) {
  // Turning leaves some of the old direction as a slide.
  const d = ride.spin * dt, v = velocity;
  yaw += d;
  velocity = v * cos(d) + ride.side * sin(d);
  ride.side = ride.side * cos(d) - v * sin(d);
}
function settleSlide(dt) {
  if (Math.abs(ride.side) < 0.02 && Math.abs(ride.spin) < 0.01) ride.side = 0;
  driftScore(dt);
}
function driftScore(dt) {
  // Points for angle and speed. Linked slides raise the multiplier; the total pays out when the car is straight again.
  const side = Math.abs(ride.side), speed = Math.hypot(velocity, side), practice = onDriftPad(s.x, s.y);
  if (!myCar.userData.kit?.bike && side > 2.4 && speed > 7) {
    ride.held += dt;
    ride.times = Math.min(5, 1 + Math.floor(ride.held / 1.5));
    const rate = practice ? 25 * Math.atan2(side, Math.abs(velocity)) : 2 * side;
    ride.points += rate * speed * dt * ride.times;
    ride.rest = 1.4;
    ride.practice ||= practice;
  } else if (ride.points && (ride.rest -= dt) < 0) {
    const points = Math.round(ride.points), pay = Math.min(economy.drift.most, Math.floor(points / economy.drift.points) * 4);
    if (points >= (ride.practice ? 100 : 300)) {
      const best = points > s.drift;
      s.drift = Math.max(s.drift, points);
      s.money += pay;
      banner = { top: (ride.practice ? "Driftiplats  •  " : "Triiv ") + points, low: (best ? "Uus rekord" : "Rekord " + s.drift) + (pay ? "  ·  +" + pay + " €" : ""), until: clock + 3 };
      save();
    }
    ride.points = ride.held = 0;
    ride.practice = false;
  }
}
const puffs = [], tyreMarks = { mesh: null, next: 0, count: 0, last: [] };
let tyrePuffWait = 0, nextTyrePuff = 0, tyreHaze, tyreSnow;
const tyreWeather = {
  snow: { colour: 0xe9f9ff, life: 0.62, size: 0.50, growth: 1.05, opacity: 0.82, rise: 1.1, fall: 3.8 },
  smoke: { colour: 0xcac9c7, life: 0.9, size: 0.64, growth: 2.3, opacity: 0.49, rise: 1.15, fall: 0 },
  spray: { colour: 0xc7d7e2, life: 0.5, size: 0.34, growth: 1.6, opacity: 0.45, rise: 0.9, fall: 2.6 },
  dust: { colour: 0xbbab92, life: 0.75, size: 0.48, growth: 2.0, opacity: 0.46, rise: 1.0, fall: 0 },
};
function tyreSmoke(dt) {
  if (!puffs.length) {
    tyreHaze = canvasTexture(64, 64, (g) => {
      const haze = g.createRadialGradient(32, 32, 2, 32, 32, 32);
      haze.addColorStop(0, "rgba(255,255,255,1)");
      haze.addColorStop(0.45, "rgba(255,255,255,.45)");
      haze.addColorStop(1, "rgba(255,255,255,0)");
      g.clearRect(0, 0, 64, 64);
      g.fillStyle = haze;
      g.fillRect(0, 0, 64, 64);
    });
    tyreSnow = canvasTexture(48, 48, (g) => {
      for (const [x, y, r] of [[11, 33, 2], [18, 19, 3.2], [24, 29, 4], [27, 11, 2.4], [29, 37, 2], [35, 23, 3.4], [42, 30, 1.4]]) {
        const flake = g.createRadialGradient(x, y, 0, x, y, r);
        flake.addColorStop(0.35, "#fff");
        flake.addColorStop(1, "transparent");
        g.fillStyle = flake;
        g.fillRect(x - r, y - r, 2 * r, 2 * r);
      }
    });
    for (let i = 0; i < 26; i++) {
      const m = new T.Sprite(new T.SpriteMaterial({ map: tyreHaze, transparent: true, depthWrite: false, rotation: i }));
      scene.add(m);
      m.visible = false;
      puffs.push({ m, age: 0 });
    }
  }
  for (const p of puffs) {
    if (!p.m.visible) continue;
    const { life, size, growth, opacity, rise, fall } = p.style;
    p.age += dt;
    if (p.age >= life) { p.m.visible = false; continue; }
    p.m.position.x += p.dx * dt;
    p.m.position.z += p.dz * dt;
    p.m.position.y += (rise - fall * p.age) * dt;
    p.m.scale.setScalar(size + p.age * growth);
    p.m.material.opacity = opacity * (1 - p.age / life);
  }
  const sliding = s.car && !myCar.userData.kit?.bike && !route.length && ride.air < 0.05 &&
    (ride.burnout || (Math.hypot(velocity, ride.side) > 5 && Math.abs(ride.side) > 1.65));
  if (tyreMarks.mesh) tyreMarks.mesh.visible = !snowNow[0];
  if (!sliding) {
    tyrePuffWait = 0;
    tyreMarks.last.length = 0;
    return;
  }
  const surface = getSurfaceAt(s.x, s.y).name;
  const style = snowNow[0] ? tyreWeather.snow : wetness.value > 0.35 ? tyreWeather.spray :
    surface === "asphalt" ? tyreWeather.smoke : tyreWeather.dust;
  const mark = style === tyreWeather.smoke && ride.ramp < 0.05;
  tyrePuffWait = Math.max(0, tyrePuffWait - dt);
  if (!mark) tyreMarks.last.length = 0;
  if (tyrePuffWait && !mark) return;
  const wheels = ride.burnout ? myCar.userData.wheels.filter(({ steer }) => drivenWheel(carSpec(), steer)) : myCar.userData.wheels.slice(-2);
  if (!lastSpot) tyreMarks.last.length = 0;
  wheels.forEach(({ wheel }, side) => {
    const pivot = wheel.parent.position;
    const x = s.x - sin(yaw) * pivot.z + cos(yaw) * pivot.x;
    const z = s.y + cos(yaw) * pivot.z + sin(yaw) * pivot.x;
    if (!tyrePuffWait) {
      const p = puffs[nextTyrePuff];
      nextTyrePuff = (nextTyrePuff + 1) % puffs.length;
      p.age = 0;
      p.style = style;
      p.dx = (Math.random() - 0.5) * 1.2 - ride.side * cos(yaw) * 0.12;
      p.dz = (Math.random() - 0.5) * 1.2 - ride.side * sin(yaw) * 0.12;
      p.m.position.set(x, ground(x, z) + ride.ramp + 0.17, z);
      p.m.scale.setScalar(style.size);
      p.m.material.map = style === tyreWeather.snow ? tyreSnow : tyreHaze;
      p.m.material.color.setHex(style.colour);
      p.m.material.opacity = style.opacity;
      p.m.visible = true;
    }
    if (mark && getSurfaceAt(x, z).name === "asphalt") layTyreMark(side, x, z);
    else tyreMarks.last[side] = null;
  });
  if (!tyrePuffWait) tyrePuffWait = lite ? 0.124 : style === tyreWeather.snow ? 0.043 : 0.066;
}
const tyreMarkLimit = 1024;
function layTyreMark(side, x, z) {
  const last = tyreMarks.last[side];
  if (last) {
    const dx = x - last.x, dz = z - last.z, dist = Math.hypot(dx, dz);
    if (dist < 0.36) return;
    if (dist < 2.6) {
      const mesh = tyreMarks.mesh ??= makeTyreMarks();
      const p = mesh.geometry.attributes.position;
      const nx = -dz * 0.105 / dist, nz = dx * 0.105 / dist;
      const a = last.edge || markEdge(last.x, last.z, nx, nz);
      const b = markEdge(x, z, nx, nz);
      p.array.set([...a, ...b], tyreMarks.next * 12);
      tyreMarks.next = (tyreMarks.next + 1) % tyreMarkLimit;
      tyreMarks.count = Math.min(tyreMarkLimit, tyreMarks.count + 1);
      mesh.geometry.setDrawRange(0, tyreMarks.count * 6);
      p.needsUpdate = true;
      tyreMarks.last[side] = { x, z, edge: b };
      return;
    }
  }
  tyreMarks.last[side] = { x, z };
}
function markEdge(x, z, nx, nz) {
  const y = ground(x, z), ray = tyreMarks.ray;
  const hits = tyreMarks.hits;
  hits.length = 0;
  ray.ray.origin.set(x, y + 0.68, z);
  ray.intersectObjects(tyreMarks.roads, false, hits);
  const height = (hits[0]?.point.y ?? y + 0.055) + 0.012;
  return [x + nx, height, z + nz, x - nx, height, z - nz];
}
function makeTyreMarks() {
  const geo = new T.BufferGeometry(), uv = [], indices = [];
  for (let i = 0; i < tyreMarkLimit; i++) {
    const v = i * 4;
    uv.push(0, 0, 1, 0, 0, 1, 1, 1);
    indices.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
  }
  geo.setAttribute("position", new T.BufferAttribute(new Float32Array(tyreMarkLimit * 12), 3).setUsage(T.DynamicDrawUsage));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  const map = canvasTexture(16, 2, (g) => {
    const fade = g.createLinearGradient(0, 0, 16, 0);
    fade.addColorStop(0, "transparent");
    fade.addColorStop(0.2, "#fff");
    fade.addColorStop(0.78, "#fff");
    fade.addColorStop(1, "transparent");
    g.fillStyle = fade;
    g.fillRect(0, 0, 16, 2);
  });
  const mesh = new T.Mesh(geo, new T.MeshBasicMaterial({
    map, color: 0x171719, side: T.DoubleSide, transparent: true, opacity: 0.68, depthWrite: false,
  }));
  mesh.frustumCulled = false;
  tyreMarks.roads = scene.children.filter((piece) => piece.material === asphalt);
  for (const road of tyreMarks.roads) road.geometry.computeBoundingBox();
  tyreMarks.ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0), 0, 0.8);
  tyreMarks.hits = [];
  scene.add(mesh);
  return mesh;
}
// Reuse the exhaust pool and leave the puffs behind in world space.
const soot = { pool: [], next: 0, wait: 0 };
function exhaustThrottle() {
  return s.car && !keys[" "] &&
    ((velocity >= 0 && (keys.w || keys.arrowup)) || (velocity <= 0 && (keys.s || keys.arrowdown)));
}
function dieselThrottle() {
  return myCar.userData.kit?.diesel && exhaustThrottle();
}
function exhaustSmoke(dt) {
  const { kit, shell, outlet, look, size } = myCar.userData;
  const pulling = !kit?.bike && !route.length && exhaustThrottle() && !outOfFuel();
  if (pulling && !soot.pool.length) {
    for (let i = 0; i < 22; i++) {
      const m = new T.Sprite(new T.SpriteMaterial({
        map: tyreHaze, transparent: true, depthWrite: false,
      }));
      m.visible = false;
      scene.add(m);
      soot.pool.push({ m, age: 1 });
    }
  }
  for (const p of soot.pool) {
    if (!p.m.visible) continue;
    p.age += dt;
    if (p.age >= 0.95) { p.m.visible = false; continue; }
    p.m.position.x += dt * p.dx;
    p.m.position.z += dt * p.dz;
    p.m.position.y += dt * (0.32 + p.age * 0.6);
    p.m.scale.setScalar(0.23 + p.age * 1.54);
    p.m.material.opacity = p.density * (1 - p.age / 0.95) ** 2;
  }
  if (!pulling) { soot.wait = 0; return; }
  soot.wait -= dt;
  if (soot.wait > 0) return;
  const p = soot.pool[soot.next], diesel = kit?.diesel || carSpec()?.diesel;
  soot.next = (soot.next + 1) % soot.pool.length;
  soot.wait = diesel ? 0.06 : 0.13;
  p.age = 0;
  p.density = diesel ? 0.72 : 0.39;
  p.dx = -sin(yaw) * 1.8 + Math.random() - 0.5;
  p.dz = cos(yaw) * 1.8 + Math.random() - 0.5;
  if (outlet) p.m.position.copy(outlet);
  else {
    const pipe = carBodies[look[2]]?.at.pipe;
    if (pipe) p.m.position.fromArray(pipe);
    else p.m.position.set(-0.45, 0.27, (size?.L ?? kit?.L ?? 4.3) / 2 + 0.04);
  }
  shell.localToWorld(p.m.position);
  p.m.scale.setScalar(0.23);
  p.m.material.color.setHex(diesel ? 0x161518 : 0x5a5552);
  p.m.material.opacity = p.density;
  p.m.visible = true;
}
function carHeight(dt) {
  // Sample the climb even if a slow frame carries us across a crest or a ramp.
  const dx = s.x - ride.x, dz = s.y - ride.z;
  if (ride.y === null || !Number.isFinite(dx + dz) || Math.hypot(dx, dz) > 12) {
    jumpFrom = -1;
    ride.ramp = rampHeight(s.x, s.y);
    ride.y = ground(s.x, s.y) + ride.ramp;
    ride.vy = ride.air = ride.pitch = ride.impact = ride.rebound = 0;
  } else if (dt > 0) {
    const steps = Math.ceil(dt * 120), h = dt / steps;
    const speed = Math.hypot(dx, dz) / dt;
    for (let i = 1; i <= steps; i++) {
      const x = ride.x + dx * i / steps, z = ride.z + dz * i / steps;
      const ramp = rampHeight(x, z), floor = ground(x, z) + ramp;
      const leftRamp = ride.ramp > 0 && ramp === 0;
      ride.ramp = ramp;
      ride.rebound += h;
      if (leftRamp) stuntStart(x - dx / steps, z - dz / steps);
      const fly = ride.y + ride.vy * h - 4.905 * h * h;
      // The suspension absorbs small bumps at town speeds. Once airborne,
      // keep momentum until contact, even if the road drops more than 9 m.
      if ((leftRamp || ride.air > 0 || speed >= 18) && fly > floor + 0.0001) {
        ride.vy -= 9.81 * h;
        ride.y = fly;
      } else {
        stuntLand(x, z);
        if (ride.air > 0) jobLanding(-ride.vy);
        if (ride.air > 0 && ride.vy < -1.5 && !myCar.userData.kit?.bike) {
          ride.impact = Math.min(0.13, (-ride.vy - 1.5) * 0.022);
          ride.rebound = 0;
        }
        ride.vy = Math.max(-12, Math.min(12, (floor - ride.y) / h));
        ride.y = floor;
      }
      ride.air = ride.y - floor;
    }
  }
  ride.x = s.x;
  ride.z = s.y;
  return ride.y - ground(s.x, s.y);
}
// Two combustion pulses per revolution. The first oscillator supplies the
// exhaust thump, the second the sharp injector clatter, the third the crank.
function dieselSound(rpm, exhaust, pull = dieselThrottle() && !motor.change) {
  const now = audioCtx.currentTime;
  if (!engine.diesel) {
    const real = new Float32Array(33), imag = new Float32Array(33);
    for (let h = 1; h <= 32; h++) {
      real[h] = Math.exp(-h * 0.12);
      imag[h] = Math.sin(h * 0.57) * Math.exp(-h * 0.18);
    }
    engine.pulse ??= audioCtx.createPeriodicWave(real, imag);
    engine.notes[0][0].type = "triangle";
    engine.notes[1][0].setPeriodicWave(engine.pulse);
    engine.notes[2][0].type = "sine";
    engine.diesel = true;
  }
  const load = pull ? 0.9 : 0;
  const firing = rpm / 30;
  for (const [i, ratio] of [1, 2, 0.5].entries())
    engine.notes[i][0].frequency.setTargetAtTime(firing * ratio, now, 0.075);
  engine.filter.frequency.setTargetAtTime((810 + load * 900 + rpm * 0.13) * (exhaust ? 1.24 : 1), now, 0.07);
  engine.gain.gain.setTargetAtTime((0.031 + load * 0.022) * (exhaust ? 1.65 : 1), now, 0.07);
}
function twoWheelRev(scooter, speed = Math.abs(velocity)) {
  // 0 to 1. Motorcycles climb and drop through simple gears, scooters just wind up.
  return scooter ? Math.min(1, speed / scooter.speed) : 0.28 + ((speed / 10) % 1) * 0.72;
}
function roadEngineCutoff() {
  return s.car && !craft && (outOfFuel() || carDamage() >= 100);
}
function roadRevs(scooter, spec, speed = route.length ? routeSpeed() : Math.abs(velocity)) {
  if (roadEngineCutoff()) return 0;
  if (!spec) return Math.max(twoWheelRev(scooter, speed), scooter ? 0 : ride.free);
  if (route.length) return motorRevs();
  // Before the new car gets its first physics tick, the old car still owns motor and telemetry.
  if (motor.car !== myCar) return 820;
  if (telemetry.maxRpm === spec.redline && Number.isFinite(telemetry.rpm) && telemetry.rpm > 0) return telemetry.rpm;
  return motorRevs();
}
const pipeFlash = { car: null, load: 0, left: 0, cooldown: 0, mesh: null };
function tickExhaustFlash(dt) {
  const mesh = pipeFlash.mesh;
  const spec = s.car && !craft && !route.length && motor.car === myCar && partLevel("exhaust") === 2 &&
    !roadEngineCutoff() ? carSpec() : null;
  if (!spec || pipeFlash.car !== myCar) {
    pipeFlash.car = spec ? myCar : null;
    pipeFlash.load = pipeFlash.left = pipeFlash.cooldown = 0;
    if (mesh) mesh.visible = false;
    if (!spec) return;
  }
  pipeFlash.left = Math.max(0, pipeFlash.left - dt);
  pipeFlash.cooldown = Math.max(0, pipeFlash.cooldown - dt);
  const pedal = keys.w || keys.arrowup || keys.s || keys.arrowdown || keys[" "];
  const rpm = roadRevs(null, spec);
  if (!pedal && !telemetry.throttle && pipeFlash.load >= 0.12 && rpm >= spec.redline * 0.53 && !pipeFlash.cooldown) {
    const { shell, outlet, look } = myCar.userData;
    const pipe = outlet || carBodies[look[2]]?.at?.pipe;
    if (pipe) {
      const flame = pipeFlash.mesh ??= makeExhaustFlash();
      if (flame.parent !== shell) shell.add(flame);
      if (outlet) flame.position.copy(outlet);
      else flame.position.fromArray(pipe);
      flame.position.z += 0.015;
      pipeFlash.left = 0.14;
      pipeFlash.cooldown = 0.55;
    }
  }
  const pulling = pedal && telemetry.throttle > 0.7 && rpm >= spec.redline * 0.56 && !motor.change;
  pipeFlash.load = pulling ? Math.min(0.25, pipeFlash.load + dt) : 0;
  if (pipeFlash.mesh) {
    const flame = pipeFlash.mesh;
    flame.visible = pipeFlash.left > 0;
    if (!flame.visible) return;
    const strength = pipeFlash.left / 0.14;
    flame.scale.set(0.55 + strength * 0.45, 0.55 + strength * 0.45, 0.4 + strength * 0.6);
    flame.children[0].material.opacity = strength * 0.82;
    flame.children[1].material.opacity = strength;
  }
}
function makeExhaustFlash() {
  const flame = new T.Group();
  for (const [radius, length, color] of [[0.14, 0.68, 0xff5d13], [0.07, 0.37, 0xffe6a4]]) {
    const geometry = new T.ConeGeometry(radius, length, 8, 1, true);
    geometry.rotateX(Math.PI / 2).translate(0, 0, length / 2);
    const material = new T.MeshBasicMaterial({
      color, side: T.DoubleSide, transparent: true, depthWrite: false, toneMapped: false,
      blending: T.AdditiveBlending,
    });
    flame.add(new T.Mesh(geometry, material));
  }
  return flame;
}
function engineSound(view) {
  const onRealMap=view!==undefined;
  const scooter=onRealMap?null:ridingScooter(), vehicle=onRealMap?view?.car:myCar;
  const airframe=onRealMap?null:craft;
  if (onRealMap ? !vehicle||view.cutoff : ((!s.car && !scooter && !craft?.tone) || roadEngineCutoff())) {
    engine?.gain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.08);
    return;
  }
  try {
    if (!startAudio()) return;
    if (!engine) {
      const gain = audioCtx.createGain(),
        filter = audioCtx.createBiquadFilter(),
        notes = [1, 1.5, 0.5].map((k) => {
          const o = audioCtx.createOscillator();
          o.type = "sawtooth";
          o.connect(filter);
          o.start();
          return [o, k];
        });
      gain.gain.value = 0;
      filter.type = "lowpass";
      filter.connect(gain).connect(audioGroups.engine);
      engine = { gain, filter, notes };
    }
    const spec=onRealMap?view.spec:!craft&&!scooter&&carSpec();
    const rpm=onRealMap?view.rpm:craft?0:roadRevs(scooter,spec);
    const exhaust=spec?(onRealMap?buildOf(vehicle)?.exhaust||0:partLevel("exhaust")):0;
    if(spec&&vehicle.userData.kit?.diesel)return dieselSound(rpm,exhaust,onRealMap?view.pull:undefined);
    if (engine.diesel) {
      for (const [o] of engine.notes) o.type = "sawtooth";
      engine.filter.frequency.cancelScheduledValues(audioCtx.currentTime);
      engine.diesel = false;
    }
    // The note climbs with the revs and drops on each gear change. Motorcycles have five simple gears.
    const rev = airframe ? 0.15 + airframe.throttle * 0.85 : spec ? rpm / 6600 : rpm;
    for (const [o, k] of engine.notes)
      o.frequency.setTargetAtTime((scooter ? 85 + scooter.accel + rev * 175 : (52 + rev * 120) * (view?.tone || airframe?.tone || vehicle.userData.kit?.tone || 1)) * k, audioCtx.currentTime, 0.05);
    engine.filter.frequency.value = (260 + rev * 900) * (exhaust ? 1.24 : 1);
    engine.gain.gain.setTargetAtTime(!onRealMap && s.car && outOfFuel() ? 0 : (0.018 + rev * 0.022) * (exhaust ? 1.65 : 1), audioCtx.currentTime, 0.1);
  } catch {}
}
function settleBody(car) {
  const shell = car.userData.shell;
  shell.rotation.x = shell.rotation.z = 0;
  if (!car.userData.kit?.bike) shell.position.y = -(car.userData.drop || 0);
}
const glsRecovery = { left: 0, blend: 0, phase: 0 };
const glsCrawlSpeed = 3.65, glsRecoveryLimit = 5.2;
function hasGls() {
  return myCar?.userData.look?.[2] === "gls";
}
function drivingGls() {
  return s.car && hasGls();
}
function nearParkedGls() {
  return hasGls() && s.foot && !s.car && !s.scooter && !craft && !s.jail &&
    dist(s.carAt[0], s.carAt[1]) <= 6;
}
function canGlsRecover(maxSpeed = 3.2) {
  if (!hasGls() || craft || mapOpen || phone || race || outOfFuel() || carDamage() >= 100) return false;
  if (!s.car) {
    const [x, z] = s.carAt;
    return !(runaway.at === s.carAt && runaway.v) && !rampHeight(x, z) && ground(x, z) >= SEA;
  }
  return !route.length && ride.air < 0.06 && !(ride.ramp > 0) && ground(s.x, s.y) >= SEA &&
    Math.hypot(velocity, ride.side) < maxSpeed;
}
function toggleGlsRecovery() {
  if (glsRecovery.left) {
    glsRecovery.left = 0;
    return;
  }
  if (!canGlsRecover()) return say("Taastumisrežiim töötab maapinnal paigal või aeglasel sõidul.");
  glsRecovery.left = 8;
  glsRecovery.phase = 0;
}
function tickGlsRecovery(dt) {
  if (!hasGls()) {
    glsRecovery.left = glsRecovery.blend = 0;
    return;
  }
  glsRecovery.left = glsRecovery.left && canGlsRecover(glsRecoveryLimit) ? Math.max(0, glsRecovery.left - dt) : 0;
  glsRecovery.blend += (Number(glsRecovery.left > 0) - glsRecovery.blend) * Math.min(1, dt * 7);
  if (!glsRecovery.left && glsRecovery.blend < 0.001) glsRecovery.blend = 0;
  if (glsRecovery.blend) glsRecovery.phase = (glsRecovery.phase + dt * 2.7 * Math.PI) % (2 * Math.PI);
}
function glsPulling() {
  if (!drivingGls() || !glsRecovery.left || !canGlsRecover(glsRecoveryLimit)) return false;
  const { name } = getSurfaceAt(s.x, s.y);
  return name === "grass" || name === "sand";
}
function assistGlsRecovery(gas, dt) {
  if (!telemetry.throttle) return;
  // Add a small amount of pull during the loading phase on soft ground.
  // Position changes and collisions still go through the normal driving path.
  const room = glsCrawlSpeed - Math.abs(velocity);
  if (room <= 0) return;
  const pull = Math.min(room, dt * Math.abs(gas) * (0.72 + 0.34 * cos(glsRecovery.phase)));
  velocity += Math.sign(gas) * pull;
  telemetry.speed = Math.hypot(velocity, ride.side) * 3.6;
}
function suspendBody(shell, dt) {
  // Signed lateral acceleration also rolls the body correctly in reverse.
  // Route following supplies no tyre forces. Let the body settle on autopilot.
  const loaded = s.car && !route.length && ride.air < 0.1;
  const lateral = loaded ? Math.max(-13, Math.min(13, velocity * ride.spin)) : 0;
  const soft = (carSpec()?.soft || 1) * tuning.soft, pitch = loaded ? ride.push * 0.0042 * soft : 0;
  shell.rotation.z += (lateral * 0.006 * soft - shell.rotation.z) * (1 - Math.exp(-dt * 7));
  const lift = glsRecovery.blend * (1 - cos(glsRecovery.phase));
  // The front and rear rise in succession while the wheels keep their contact points.
  shell.rotation.x += (pitch + lift * 0.036 * sin(glsRecovery.phase + 0.5) - shell.rotation.x) * (1 - Math.exp(-dt * 9));
  // Damped impulse on the sprung mass only. Wheel contact and the ramp
  // trajectory stay independent of frame rate and suspension travel.
  const t = s.car ? ride.rebound : 1;
  shell.position.y = (t < 1 ? -ride.impact * Math.exp(-8 * t) * sin(16 * t) : 0) - (myCar.userData.drop || 0) +
    lift * 0.125;
}
let lastSpot = null;
function updateCars(dt) {
  for (const [slot, due] of pendingTraffic) if (clock >= due) refillTraffic(slot);
  showDrivers();
  fuelTick(dt);
  engineSound();
  tickGlsRecovery(dt);
  if (s.car) {
    const moved = lastSpot ? (s.x - lastSpot[0]) * sin(yaw) - (s.y - lastSpot[1]) * cos(yaw) : 0;
    placeCar(myCar, s.x, s.y, yaw, dt);
    turnWheels(myCar, moved, steerNow * 0.5);
    if (ride.burnout) for (const { steer, wheel } of myCar.userData.wheels)
      if (drivenWheel(carSpec(), steer)) wheel.rotation.x -= dt * (10 + 26 * motor.rev);
    const shell = myCar.userData.shell;
    const lift = carHeight(dt);
    if (!myCar.userData.kit?.bike) suspendBody(shell, dt);
    showDents();
    myCar.position.y += lift;
    const slope = ride.air > 0.1 ? Math.max(-0.3, Math.min(0.3, ride.vy * 0.035)) : rampPitch(s.x, s.y, yaw);
    ride.pitch += (slope - ride.pitch) * Math.min(1, dt * 7);
    if (ride.air > 0.1 || ride.ramp) myCar.rotation.x = ride.pitch;
    // Two-wheelers lean into the corner instead.
    if (myCar.userData.kit?.bike) {
      shell.rotation.z = shell.rotation.x = 0;
      myCar.rotation.z += (-(ride.lean || 0) - myCar.rotation.z) * Math.min(1, dt * 7);
    }
    s.carAt = [s.x, s.y, yaw];
  } else {
    placeCar(myCar, ...s.carAt, dt);
    const lift = rampHeight(s.carAt[0], s.carAt[1]);
    if (lift) {
      myCar.position.y += lift;
      myCar.rotation.x = rampPitch(...s.carAt);
    }
    myCar.rotation.z = myCar.userData.kit?.bike ? (ride.down ? -ride.down * 1.35 : 0.15) : 0;
    if (ride.down) myCar.position.y += 0.2;
    if (hasGls()) suspendBody(myCar.userData.shell, dt);
    ride.y = null;
    ride.air = ride.vy = 0;
    ride.side = 0;
  }
  tyreSmoke(dt);
  exhaustSmoke(dt);
  lastSpot = [s.x, s.y];
  tickExhaustFlash(dt);
  // The dealer's automatic stop is directly in front of the preview camera.
  const inShopView = (car) => shopping && Math.hypot(car.position.x - dealer[0], car.position.z - dealer[1]) < 11; // The turntable stands beside the salon door.
  myCar.visible = s.car || (dist(s.carAt[0], s.carAt[1]) < 260 && !inShopView(myCar));
  for (const car of parked) car.visible = dist(car.position.x, car.position.z) < 200 && !inShopView(car);
  driveTraffic(dt);
  lampTick(dt);
}
