// How cars pull, change gear, brake and hold the road. Two-wheelers keep the simpler rules in driveCar.
// power kW, mass kg, front: share of the weight on the front axle, drive: driven axle (f, r, a),
// top km/h, first: km/h at the end of first gear, stop: metres from 100 km/h to rest, hold: sideways grip in m/s², soft: how much the body leans.
// Set power and mass for acceleration. Drag follows from the top speed.
const carSpecs = {
  sedan: { power: 43, mass: 1010, front: 0.54, drive: "r", gears: 4, first: 42, top: 130, stop: 48, hold: 9.2, redline: 5600, soft: 1.5 },
  hatch: { power: 49, mass: 960, front: 0.61, drive: "f", gears: 5, first: 44, top: 144, stop: 44, hold: 10, redline: 6200, soft: 1.25 },
  van: { power: 74, mass: 1850, front: 0.56, drive: "f", gears: 5, first: 36, top: 135, stop: 47, hold: 8.8, redline: 4600, soft: 1.5, diesel: true },
  pickup: { power: 105, mass: 1900, front: 0.55, drive: "a", gears: 5, first: 38, top: 148, stop: 46, hold: 9, redline: 4600, soft: 1.5, diesel: true },
  wagon: { power: 85, mass: 1500, front: 0.57, drive: "f", gears: 5, first: 46, top: 162, stop: 43, hold: 10, redline: 6000, soft: 1.3 },
  passat: { power: 75, mass: 1400, front: 0.61, drive: "f", gears: 5, first: 42, top: 171, stop: 42, hold: 10.2, redline: 4700, soft: 1.2, diesel: true },
  superb: { power: 95, mass: 1570, front: 0.61, drive: "f", gears: 6, first: 41, top: 184, stop: 41, hold: 10.4, redline: 4700, soft: 1.25, diesel: true },
  omega: { power: 102, mass: 1500, front: 0.53, drive: "r", gears: 5, first: 50, top: 180, stop: 42, hold: 10.2, redline: 6300, soft: 1.3 },
  e36: { power: 101, mass: 1350, front: 0.51, drive: "r", gears: 5, first: 54, top: 194, stop: 40, hold: 11.2, redline: 6600, soft: 1 },
  z3: { power: 112, mass: 1270, front: 0.5, drive: "r", gears: 5, first: 54, top: 194, stop: 39, hold: 11.6, redline: 6600, soft: 0.9 },
  e46: { power: 150, mass: 1450, front: 0.5, drive: "r", gears: 5, first: 60, top: 212, stop: 38, hold: 11.8, redline: 6700, soft: 0.95 },
  e60: { power: 172, mass: 1620, front: 0.51, drive: "r", gears: 6, first: 56, top: 220, stop: 37, hold: 11.8, redline: 6800, soft: 1 },
  ponyche: { power: 239, mass: 1500, front: 0.47, drive: "r", gears: 6, first: 66, top: 252, stop: 35, hold: 12.6, redline: 7300, soft: 0.75 },
  gls: { power: 430, mass: 2785, front: 0.54, drive: "a", gears: 9, first: 48, top: 225, stop: 42, hold: 10.1, redline: 6200, soft: 1.15 },
};
// Multipliers for parts from the workshop. 1 is the factory car.
const tuning = { power: 1, mass: 1, grip: 1, brake: 1, soft: 1, shift: 0.2 };
const motor = { gear: 0, rev: 0, pedal: 0, change: 0, car: null };
// The latest state of the driven car for sounds and dials. speed is km/h, gear -1 is reverse, slipAngle is in radians.
const telemetry = { speed: 0, rpm: 0, maxRpm: 0, gear: 1, throttle: 0, brake: 0, handbrake: false, surface: "asphalt", slipAngle: 0 };
// grip: share of dry asphalt grip, slow: rolling resistance in m/s², rain: grip lost when soaked, snow: grip lost in winter.
const surfaceTypes = {
  asphalt: { grip: 1, slow: 0.13, rain: 0.28, snow: 0.45 },
  gravel: { grip: 0.6, slow: 0.3, rain: 0.12, snow: 0.3 },
  grass: { grip: 0.45, slow: 0.6, rain: 0.12, snow: 0.25 },
  sand: { grip: 0.35, slow: 1.1, rain: 0.12, snow: 0.2 },
};
const surfaceHere = { name: "asphalt", grip: 1, slow: 0.13, loose: 0 };
const specOf = new Map(); // Found once per kind of car.
function carSpec(car = myCar) {
  const kit = car.userData.kit;
  if (kit?.bike) return null;
  if (car === islandVehicles.car) return carSpecs.wagon;
  if (!kit) return carSpecs.e36;
  let spec = specOf.get(kit);
  if (!spec) specOf.set(kit, (spec = carSpecs[Object.keys(carSpecs).find((k) => fleet[k] === kit || dealerFleet[k] === kit)] || carSpecs.z3));
  return spec;
}
function engineCurve(rev, diesel) {
  // Torque over the rev range, scaled so that peak power is 1. Diesels pull low and fade early.
  return diesel ? (1.9 - 2.4 * (rev - 0.42) ** 2) / 1.263 : (1.25 - 1.1 * (rev - 0.6) ** 2) / 1.084;
}
function gearSpeeds(q) {
  // Speed in m/s at the end of each gear. The last gear reaches a little past the top speed.
  if (!q.speeds) {
    const last = q.top * 1.06;
    q.speeds = Array.from({ length: q.gears }, (_, i) => (q.first * (last / q.first) ** ((i / (q.gears - 1)) ** 0.86)) / 3.6);
    const v = q.top / 3.6, end = q.speeds.at(-1);
    q.drag = Math.max(0, (driveline * q.power * engineCurve(v / end, q.diesel)) / end / q.mass - 0.13) / v ** 2;
  }
  return q.speeds;
}
function getSurfaceAt(x, z, out = surfaceHere) {
  // Blends over a metre or two, so grip never jumps at the edge of the road.
  const off = offRoad(x, z), hard = off >= 4.5 && paved(x, z);
  // Gravel roads and forest tracks are loose, but firmer than grass.
  const gravel = hard ? 0 : smooth(3.8, 6, sample(asphaltGap, x, z)), grass = hard ? 0 : smooth(6.6, 8.6, off) * smooth(1.8, 3.4, onTrack(x, z)),
    sand = gravel * (1 - smooth(7, 11, sample(shoreGap, x, z))) * smooth(1.8, 3.4, onTrack(x, z));
  out.grip = out.slow = 0;
  let most = -1;
  for (const name in surfaceTypes) {
    const share = name === "asphalt" ? 1 - gravel : name === "sand" ? sand : (gravel - sand) * (name === "grass" ? grass : 1 - grass);
    const { grip, slow, rain, snow } = surfaceTypes[name];
    out.grip += share * grip * (1 - (snowNow[0] ? snow : rain * wetness.value));
    out.slow += share * slow;
    if (share > most) [most, out.name] = [share, name];
  }
  out.loose = gravel;
  return out;
}
function changeGear(q, velocity, gas, dt, {car,motor,tuning}) {
  const speed = Math.abs(velocity), speeds = gearSpeeds(q);
  if (motor.car !== car) Object.assign(motor, { gear: 0, rev: 0, pedal: 0, change: 0, car });
  motor.change = Math.max(0, motor.change - dt);
  while (motor.gear > 0 && speed < speeds[motor.gear - 1] * (gas > 0 ? 0.72 : 0.5)) motor.gear--;
  if (!motor.change && motor.gear < speeds.length - 1 && speed > speeds[motor.gear] * (gas > 0 ? 0.96 : 0.8)) {
    motor.gear++;
    motor.change = tuning.shift;
  }
  motor.pedal += (Math.abs(gas) - motor.pedal) * (1 - Math.exp(-dt * 16));
  const wheel = speed / (velocity < 0 ? 8 : speeds[motor.gear]);
  const free = motor.gear ? 0 : 0.3 * motor.pedal; // The clutch slips when pulling away.
  motor.rev += (Math.min(1, Math.max(0.14, free, wheel)) - motor.rev) * (1 - Math.exp(-dt * 16));
}
const driveline = 740; // Watts per kW that reach the road.
const carPush = { drive: 0, brakes: 0, drag: 0 };
function pedalForces(q, velocity, gas, changing, dt, state) {
  const {handbrake,ground,motor,tuning,carPush,health}=state;
  // Accelerations along the car in m/s²: from the engine, from the brakes, and from everything that only slows down.
  const speed = Math.abs(velocity), way = Math.sign(velocity);
  changeGear(q, velocity, changing || handbrake ? 0 : gas, dt, state);
  carPush.drag = way * (ground.slow + (q.drag * speed * speed) / tuning.mass);
  carPush.drive = 0;
  carPush.brakes = changing ? way * (27.78 ** 2 / 2 / q.stop) * tuning.brake * ground.grip : 0;
  if (changing || handbrake) return;
  if (gas > 0) {
    const end = q.speeds[motor.gear], ratio = speed / end;
    const rev = Math.max(0.22, Math.min(1, ratio));
    // Softer limiter: the pull fades over the last three per cent of the revs.
    const limit = 1 - smooth(1, 1.03, ratio);
    // The governor tapers upgraded torque before the car's speed limit.
    const power = 1 + (tuning.power - 1) * (1 - smooth(0.87, 1, speed * 3.6 / q.top));
    if (!motor.change) carPush.drive = (motor.pedal * limit * q.power * power * driveline * health * engineCurve(rev, q.diesel)) / end / q.mass / tuning.mass;
  } else if (gas < 0) carPush.drive = -5 * Math.max(0, 1 - speed / 8);
  else carPush.drag += way * (0.3 + 1.1 * motor.rev * (1 - 0.13 * motor.gear)); // Engine braking, strongest in low gears.
}
// Sideways force of a tyre: grows with the slip angle, peaks near nine degrees and then fades a little.
const tyre = (slip) => Math.sin(1.4 * Math.atan(13 * slip));
function integrateFourWheels(q, turn, gas, dt, state) {
  const {car,ground,tuning,ride,handbrake,carPush}=state;
  let {velocity,yaw,steerNow}=state;
  if (velocity * gas >= 0 && state.empty) gas = 0; // The brakes still work with an empty tank.
  const kit = car.userData.kit, base = kit?.base || 2.7;
  // All-terrain tyres bite better on loose ground.
  const grip = ground.grip * (1 + ((kit?.grip || 1) - 1) * ground.loose);
  // Distances from the centre of mass to the front and rear axle.
  const toFront = base * (1 - q.front), toRear = base * q.front, high = 0.19;
  const mu = (q.hold / 9.81) * 1.1 * grip * tuning.grip, rear = q.drive === "f" ? 0 : q.drive === "a" ? 0.5 : 1;
  // Short equal steps give the same car at 30 and 144 frames per second.
  const steps = Math.max(1, Math.ceil(dt * 120 - 1e-6)), h = dt / steps;
  for (let i = 0; i < steps; i++) {
    const speed = Math.abs(velocity), way = Math.sign(velocity), changing = velocity * gas < 0;
    pedalForces(q, velocity, gas, changing, h, state);
    // Weight moves back under power and forward under braking. In a bend the inner tyres lift and the axle loses some grip.
    const shift = Math.max(-0.16, Math.min(0.16, (ride.push / 9.81) * high)), lateral = Math.min(1.2, Math.abs(velocity * ride.spin) / 9.81);
    const holdFront = mu * 9.81 * (q.front - shift) * (1 - (q.drive === "f" ? 0.13 : 0.11) * lateral),
      // A hard turn under power lets a driven rear axle break grip on snow. Feed it in above parking speed.
      driftMode = gas > 0 && turn && state.drift,
      snowTurn = snowNow[0] && gas > 0 && turn ? rear : 0,
      powerSlide = snowTurn * smooth(2.5, 6, speed) * smooth(0.35, 0.8, Math.abs(steerNow)),
      drifting = driftMode || powerSlide > 0.15,
      loose = driftMode ? (rear ? 0.62 : 0.42) : 1 - 0.12 * snowTurn - 0.25 * powerSlide,
      holdRear = mu * 9.81 * (1 - q.front + shift) * (1 - (q.drive === "f" ? 0.03 : 0.05) * lateral) * loose;
    // What each axle spends on pulling and braking is missing sideways. The brakes never lock; the handbrake locks the rear.
    const pullRear = carPush.drive * rear, pullFront = carPush.drive - pullRear, most = 0.96,
      dig = most * (carPush.drive * way > 0 || !way ? 1 + 0.5 * ground.loose : 1); // Forgiving start on soft ground.
    const roll = Math.min(1, speed * 2);
    let alongFront = Math.max(-dig * holdFront, Math.min(dig * holdFront, pullFront - carPush.brakes * (q.front - shift))),
      alongRear = Math.max(-dig * holdRear, Math.min(dig * holdRear, pullRear - carPush.brakes * (1 - q.front + shift)));
    if (handbrake) alongRear = -way * holdRear * 0.85;
    const leftFront = Math.sqrt(1 - Math.min(0.75, (alongFront / holdFront) ** 2)),
      leftRear = handbrake ? 0.38 : Math.sqrt(1 - Math.min(rear ? 0.72 : 0.6, (alongRear / holdRear) ** 2));
    // At speed the wheels only turn as far as the tyres can use. In a slide they follow the direction of travel.
    steerNow += (turn - steerNow) * Math.min(1, h * (turn ? 5 : 9));
    const drift = speed > 3 ? Math.atan2(ride.side, speed) * way : 0,
      // Full lock is for parking. Pulling away on the throttle with it would scrub off most of the power.
      full = Math.min(0.6 - 0.25 * Math.abs(gas) * smooth(1.5, 5, speed), 0.11 + (base * mu * 9.81) / Math.max(1, speed * speed)),
      // Ease full lock while building speed, before the rear starts sliding.
      snowLock = 1 - 0.5 * snowTurn * smooth(1, 3, speed) * (1 - smooth(5, 8, speed)),
      wheel = Math.max(-0.75, Math.min(0.75, steerNow * full * snowLock + (Math.abs(drift) > 0.09 ? 0.75 * (drift - Math.sign(drift) * 0.09) : 0)));
    const c = cos(wheel), n = sin(wheel), across = ride.side + toFront * ride.spin;
    const slipFront = Math.atan2(across * c - velocity * n, Math.max(1, Math.abs(velocity * c + across * n))),
      slipRear = Math.atan2(ride.side - toRear * ride.spin, Math.max(1, speed));
    const sideFront = -holdFront * leftFront * tyre(slipFront), sideRear = -holdRear * leftRear * tyre(slipRear);
    const along = alongFront * c + alongRear - carPush.drag - sideFront * n;
    const next = velocity + along * h;
    // Brakes and drag stop the car, they never push it the other way.
    velocity = (changing || handbrake || !gas) && next * velocity <= 0 ? 0 : next;
    ride.push += (along - ride.push) * (1 - Math.exp(-h * 7));
    ride.side += (sideFront * c + sideRear) * h * roll;
    ride.spin += ((toFront * sideFront * c - toRear * sideRear) / (toFront * toRear * 1.1)) * h * roll;
    // A light helping hand: it calms the turn unless the driver holds the slide with the handbrake or the throttle.
    const sliding = Math.abs(drift) > 0.09, against = steerNow * ride.side > 0.05;
    const calm = handbrake ? 0.2 : sliding && against ? 3.2 : sliding && drifting ? 0.35 : sliding && gas > 0 && rear && (turn || !snowNow[0]) ? (snowNow[0] ? 0.35 : 0.7) : 2.2;
    // Give the driven rear axle a moment of rotation to start the slide, then fade out.
    if (powerSlide && !handbrake && (!against || Math.abs(drift) < 0.3)) {
      const sideways = -Math.sign(steerNow) * drift;
      ride.spin += steerNow * 2 * h * powerSlide * (1 - smooth(0.24, 0.55, sideways));
    }
    ride.spin *= Math.exp(-h * calm);
    // A Shift or drift-kit slide turns at a pace that keeps its speed, instead of winding into a standing donut.
    if (sliding && drifting && !handbrake) ride.spin = Math.max(-0.7, Math.min(0.7, ride.spin));
    // With the wheel let go the car straightens itself, even with the throttle open.
    const straighten = !turn && !handbrake && sliding;
    if (Math.abs(drift) > 0.6 || straighten) {
      // Turn the direction of travel back towards the nose, keeping most of the speed.
      const total = Math.hypot(velocity, ride.side);
      ride.side *= Math.exp(-h * (straighten ? 2 : 3));
      if (straighten) ride.spin *= Math.exp(-h * 2);
      velocity *= 1 + 0.8 * (total / Math.hypot(velocity, ride.side) - 1);
    }
    // Real tyres scrub off speed quickly in a slide. Give back part of it while the driver stays on the throttle.
    if (sliding && gas > 0 && !handbrake && !changing) {
      const total = Math.hypot(velocity, ride.side), lost = -(sideFront * c + sideRear) * ride.side / total - along * velocity / total;
      if (lost > 0) {
        velocity += (velocity / total) * lost * h * 0.6;
        ride.side += (ride.side / total) * lost * h * 0.6;
      }
    }
    // Tyre slip means nothing at parking speed. There the car simply follows its front wheels.
    const crawl = 1 - smooth(1.5, 4, speed);
    if (crawl > 0 && !(handbrake && speed > 2.5)) {
      const rate = (velocity / base) * Math.tan(wheel), ease = crawl * (1 - Math.exp(-h * 40));
      ride.spin += (rate - ride.spin) * ease;
      ride.side += (rate * toRear - ride.side) * ease;
    }
    const d = ride.spin * h, v = velocity;
    yaw += d;
    velocity = v * cos(d) + ride.side * sin(d);
    ride.side = ride.side * cos(d) - v * sin(d);
  }
  if ((!gas || handbrake) && Math.abs(velocity) < 0.08) velocity = 0;
  if (!velocity && Math.abs(ride.side) < 0.3) ride.side = ride.spin = 0;
  Object.assign(state,{velocity,yaw,steerNow,gas});
}
function driveFourWheels(q, turn, gas, dt) {
  const handbrake=!!keys[" "],ground=getSurfaceAt(s.x,s.y);
  fitParts();
  const state={car:myCar,ground,tuning,ride,handbrake,carPush,motor,velocity,yaw,steerNow,
    health:1-carDamage()*.007,empty:outOfFuel(),drift:keys.shift||buildOf(myCar)?.diff};
  integrateFourWheels(q,turn,gas,dt,state);
  ({velocity,yaw,steerNow,gas}=state);
  const changing = velocity * gas < 0;
  telemetry.speed = Math.hypot(velocity, ride.side) * 3.6;
  telemetry.rpm = motorRevs();
  telemetry.maxRpm = q.redline;
  telemetry.gear = velocity < -0.1 ? -1 : motor.gear + 1;
  telemetry.throttle = changing || handbrake ? 0 : Math.abs(gas);
  telemetry.brake = changing ? Math.abs(gas) : 0;
  telemetry.handbrake = handbrake;
  telemetry.surface = ground.name;
  telemetry.slipAngle = Math.abs(velocity) > 1 ? Math.atan2(ride.side, Math.abs(velocity)) : 0;
  settleSlide(dt);
}
function motorRevs() {
  // On autopilot nobody works the carPush, so the revs follow the road speed.
  const q = carSpec();
  if (outOfFuel()) return 0;
  if (!route.length) return Math.max(820, motor.rev * q.redline);
  const v = routeSpeed(), end = gearSpeeds(q).find((x) => x > v * 1.4) || q.speeds.at(-1);
  return Math.max(820, (v / end) * q.redline);
}
