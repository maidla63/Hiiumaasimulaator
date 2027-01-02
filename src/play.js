// Open-world play: walking, borrowing cars, police, driving missions and the phone.
// ---- On foot ----
let hero, strideTime = 0;
const heroLook = { face: "m1", cut: "neat", coat: 0x17617a, legs: 0x3a5479, hair: 0x33241a, tone: 0xc08a63, beard: 0x33241a, shoes: 0xe6e2d8, top: "print", glasses: true };
let heroHead;
function makeHero() {
  hero = new T.Group();
  avatar.add(hero);
  const head = (heroHead = new T.Group()), extras = new T.Group();
  hero.add(head);
  head.position.set(0, 1.66, -0.015);
  head.add(extras);
  // Figures face +z, the player walks towards -z.
  extras.rotation.y = pi;
  headExtras(extras, heroLook);
  compact(extras);
  const helmet = model(head, round, 0xffbf17, 0, 0.075, 0.012, 0.118, 0.092, 0.138);
  helmet.visible = false;
  helmets.push(helmet);
  const limbs = [];
  for (const f of [-1, 1]) {
    const leg = new T.Group(), shin = new T.Group(), arm = new T.Group(), fore = new T.Group();
    leg.position.set(f * 0.093, 0.94, 0);
    shin.position.y = -0.42;
    arm.position.set(f * 0.212, 1.4, 0);
    arm.rotation.z = f * 0.08;
    fore.position.y = -0.28;
    leg.add(shin);
    arm.add(fore);
    hero.add(leg, arm);
    limbs.push({ f, leg, shin, arm, fore });
  }
  hero.userData.limbs = limbs;
  wearLook(heroRig(), heroLook);
}
function animateHero(dt) {
  const kit = rideKit();
  const seat = carSeat();
  hero.visible = !s.car || !!kit || !!seat;
  for (const h of helmets) h.visible = !!kit;
  if (kit || !hero.visible || intro) crouchAmount = 0;
  else crouchAmount += ((isCrouching() ? 1 : 0) - crouchAmount) * Math.min(1, dt * 13);
  if (kit || !hero.visible || !s.foot || craft || crouchAmount >= 0.001) gait.active = false;
  if (kit || !hero.visible || !s.foot || craft) {
    // A horn heard from the driver's seat must not make us duck on dismount.
    gait.heard = honkAt;
    gait.flinch = 0;
    gait.yaw = null;
    gait.turn = 0;
  }
  if (kit) {
    hero.rotation.y = hero.rotation.z = heroHead.rotation.y = heroHead.rotation.z = 0;
    return seatHero(kit);
  }
  hero.rotation.set(0, 0, 0);
  heroHead.rotation.set(0, 0, 0);
  if (seat) return heroInCar(seat, dt);
  hero.position.x = hero.position.z = 0;
  for (const { f, leg, arm } of hero.userData.limbs) {
    leg.rotation.z = 0;
    arm.rotation.z = f * 0.08;
  }
  if (!hero.visible) return;
  if (s.foot && !craft && crouchAmount < 0.001) {
    strideHero(dt);
    if (boarding.out) heroOutOfCar(dt);
    return;
  }
  const moving = route.length ? 9 : Math.abs(velocity);
  strideTime += dt * (moving ? 3.4 + moving * 0.95 : 0);
  const reach = Math.min(1, moving / 6) * 0.8;
  for (const { f, leg, shin, arm, fore } of hero.userData.limbs) {
    const swing = sin(strideTime + (f > 0 ? pi : 0));
    leg.rotation.x = swing * reach;
    shin.rotation.x = -Math.max(0, cos(strideTime + (f > 0 ? pi : 0))) * reach * 1.3;
    arm.rotation.x = -swing * reach * 0.8;
    fore.rotation.x = reach * 0.9;
  }
  hero.position.y = Math.abs(sin(strideTime)) * reach * 0.05 - 0.08;
  if (crouchAmount > .001) {
    // Fold at the hips and knees, keeping the soles by the walking plane.
    const bend = crouchAmount, lean = .36*bend, thigh = 1.16*bend, shinAngle = -.84*bend;
    hero.rotation.x = -lean;
    heroHead.rotation.x = lean;
    hero.position.y += .94*(1-cos(lean)) - .42*(2-cos(thigh)-cos(shinAngle));
    hero.position.z = .94*sin(lean) + .42*(sin(thigh)+sin(shinAngle));
    for (const {leg,shin,arm,fore} of hero.userData.limbs) {
      leg.rotation.x = thigh + lean + leg.rotation.x * (1-.36*bend);
      shin.rotation.x = shinAngle - thigh + shin.rotation.x * (1-.72*bend);
      arm.rotation.x += .68*bend;
      fore.rotation.x += .39*bend;
    }
  }
}
function mountBike() {
  if (s.car || race) return;
  if (breakingOut()) return say("Vangla hoovist pead jalgsi välja saama.");
  s.scooter = false;
  s.foot = false;
  velocity = 0;
  route = [];
}

// ---- Borrowing cars ----
function parkCar(car, x, z, heading) {
  const size = car.userData.kit?.bike ? 0.4 : 1.1,
    wall = [x, z, size + Math.abs(sin(heading)) * size, size + Math.abs(cos(heading)) * size];
  // A car left on a mission spot must not block the way there.
  if (!places.some(([a, b]) => Math.hypot(a - x, b - z) < 9)) obstacles.push(wall);
  wall.car = true;
  car.userData.wall = wall;
  placeCar(car, x, z, heading);
  car.rotation.z = car.userData.kit?.bike ? 0.15 : 0;
  car.userData.heading = heading;
  parked.push(car);
}
function unpark(car) {
  const i = parked.indexOf(car);
  if (i >= 0) parked.splice(i, 1);
  const j = obstacles.indexOf(car.userData.wall);
  if (j >= 0) obstacles.splice(j, 1);
  car.userData.wall = null;
}
function nearCar() {
  // After driving to a pickup, G should take the requested car, not re-enter ours.
  const step = drive?.steps[drive.step], plate = step?.take || step?.plate;
  if (plate === myCar.userData.look[1] && dist(...s.carAt) < 6)
    return { car: myCar, x: s.carAt[0], z: s.carAt[1], kind: "own" };
  const pickup = plate && parked.find((car) => car.userData.look[1] === plate);
  if (pickup) {
    const { x, z } = pickup.position;
    if (dist(x, z) < 6) return { car: pickup, x, z, kind: "parked" };
  }
  // The closest car you could get into, with its kind.
  let best = null, reach = 6;
  const check = (car, x, z, kind, extra) => {
    const d = dist(x, z);
    if (d < reach) {
      reach = d;
      best = { car, x, z, kind, extra };
    }
  };
  check(myCar, s.carAt[0], s.carAt[1], "own");
  for (const car of parked) if (!car.userData.police) check(car, car.position.x, car.position.z, "parked");
  for (const t of traffic) if (t.car.visible) check(t.car, t.car.position.x, t.car.position.z, "traffic", t);
  return best;
}
function ownedAuto(car) {
  return bmwShop.some(a => car.userData.look[1] === a.plate && s.bmws.includes(a.kind));
}
function takeCar(found) {
  const { car, x, z, kind, extra } = found;
  if (kind !== "own") {
    const heading = -car.rotation.y;
    if (kind === "parked") unpark(car);
    else {
      extra.stolen = clock;
      extra.car = null;
      traffic.splice(traffic.indexOf(extra), 1);
      // The old car takes over the empty traffic slot when it is far away.
      scheduleTraffic(extra);
    }
    parkCar(myCar, ...s.carAt);
    myCar = car;
    s.carAt = [x, z, heading];
    s.carLook = car.userData.look;
    const step = drive?.steps[drive.step];
    const planned = (step?.take || step?.plate) === car.userData.look[1];
    if (!planned && !ownedAuto(car) && !car.userData.kit?.bike) crime(kind === "traffic" ? 2 : 1, kind === "traffic" ? "Juht • Hei! Mu auto!" : "Kellegi auto… politsei sai teate!");
    if (kind === "traffic") robDriver(car, !planned);
  }
  const stood = s.foot && [s.x, s.y];
  s.scooter = false;
  s.car = true;
  resetCarMotion();
  s.foot = false;
  s.ride = false;
  route = [];
  velocity = 0;
  [s.x, s.y] = s.carAt;
  yaw = camYaw = s.carAt[2];
  if (stood) getIn(...stood);
  // G and R can arrive between two simulation ticks. Set the destination now.
  const pickup = drive?.steps[drive.step];
  if (pickup?.take === car.userData.look[1]) {
    if (pickup.say) say(pickup.say);
    nextStep();
  } else if (kind === "own" || car.userData.kit?.bike) say(drivingLabel("accelerate") + " gaas  •  " + drivingLabel("reverse") + " pidur ja tagasikäik  •  G välju");
  save();
}
const pendingTraffic = new Map();
function scheduleTraffic(slot) {
  // Deadlines use the game clock so opening settings also pauses traffic.
  pendingTraffic.set(slot, clock + 25);
}
function refillTraffic(slot) {
  pendingTraffic.delete(slot);
  const spare = parked.filter((c) => !c.userData.police && !ownedAuto(c) && !c.userData.kit?.bike && dist(c.position.x, c.position.z) > 160 && !storyPlates.includes(c.userData.look[1]))[0];
  if (!spare) {
    scheduleTraffic(slot);
    return;
  }
  unpark(spare);
  slot.car = spare;
  Object.assign(slot, { road: 0, side: undefined, turn: null, pass: 0, stall: 0, hit: 0 });
  if (slot.roams) slot.total = 0; // Finds its own road.
  slot.speed = 0;
  // Join the road away from the player.
  slot.at = dist(...smoothRoads[0][0]) > dist(...smoothRoads[0].at(-1)) ? 30 : slot.total - 30;
  traffic.push(slot);
}
const storyPlates = storyDrives.flatMap((d) => d.steps.map((p) => p.take).filter(Boolean));
function findPlate(plate) {
  return [myCar, ...parked, ...traffic.map((t) => t.car)].find((c) => c.userData.look[1] === plate);
}
// Half-extents from the body models, excluding wheel-turn and visual effects.
function vehicleFootprint(car, x = car.position.x, z = car.position.z, heading = -car.rotation.y) {
  const kit = car.userData.kit, size = car.userData.size || kit;
  const [width, length] = kit?.bike ? [.39, kit.base / 2 + kit.wheel + .08] :
    size?.W ? [size.W + .045, size.L + .045] : [.9, 2.23];
  const c = cos(heading), s = sin(heading);
  return { x, z, width, length, side: [c, s], forward: [s, -c] };
}
function vehicleContact(a, b) {
  const dx = a.x - b.x, dz = a.z - b.z;
  let depth = Infinity, nx = 0, nz = 0;
  // Separating-axis test. The shallowest shared projection is the contact
  // normal: a bumper blocks forward travel, while a side swipe can slide.
  for (const [x, z] of [a.side, a.forward, b.side, b.forward]) {
    const radius = (body) =>
      body.width * Math.abs(body.side[0] * x + body.side[1] * z) +
      body.length * Math.abs(body.forward[0] * x + body.forward[1] * z);
    const gap = dx * x + dz * z, overlap = radius(a) + radius(b) - Math.abs(gap);
    if (overlap <= 0) return null;
    if (overlap < depth) {
      depth = overlap;
      const sign = gap < 0 ? -1 : 1;
      nx = x * sign;
      nz = z * sign;
    }
  }
  return { nx, nz, depth };
}
let bumpAt = 0;
function carBumps() {
  if (!s.car) return;
  const body = vehicleFootprint(myCar, s.x, s.y, yaw);
  const contact = (car, moving) => {
    if (!car || car === myCar || Math.abs(body.x - car.position.x) > 5.6 ||
        Math.abs(body.z - car.position.z) > 5.6) return;
    if (ride.air > .2 && myCar.position.y > car.position.y + (car.userData.kit?.roof || 1.4)) return;
    const hit = vehicleContact(body, vehicleFootprint(car));
    if (!hit) return;
    const { nx, nz, depth } = hit;
    const x = s.x + nx * (depth + .025), z = s.y + nz * (depth + .025);
    if (inside(x, z) && !blocked(x, z)) {
      body.x = s.x = myCar.position.x = s.carAt[0] = x;
      body.z = s.y = myCar.position.z = s.carAt[1] = z;
    }
    const forward = nx * body.forward[0] + nz * body.forward[1];
    const lateral = nx * body.side[0] + nz * body.side[1];
    const closing = -(velocity * forward + ride.side * lateral);
    if (closing <= 0) return;
    crashCar(closing, [-lateral, -forward]);
    const impulse = closing * (moving && closing > 6 ? 1.16 : 1);
    velocity += impulse * forward;
    ride.side += impulse * lateral;
    ride.push = -Math.min(16, closing);
    driverHit(car, closing);
    if (moving && clock - bumpAt > 3 && closing > 9) {
      bumpAt = clock;
      bell();
      if (car.userData.police) crime(1, "Politseiauto on mõlkis!");
      else crime(1, "Avarii! Keegi helistas politseisse.");
    }
  };
  for (const { car } of traffic) if (car.visible) contact(car, true);
  for (const patrol of cops) if (patrol.on) contact(patrol.car, true);
  // Mission cars parked on the exact objective retain their existing exception.
  for (const car of parked)
    if (car.userData.wall && obstacles.includes(car.userData.wall)) contact(car, false);
  if (z3Route?.car) contact(z3Route.car, false);
}

// ---- Police ----
const cops = [];
// Officer Liida steps out of the patrol car when you are caught: decades on patrol,
// no bargaining, dry humour. The lines are written for the game. After changing
// them, run make_voices.py and pack.py.
const officerLook = { coat: 0x24406e, legs: 0x161c2b, cap: 0x141c33, hair: 0xb9a27c, tone: 0xd6a283, vest: true, slim: true, long: true, shoes: 0x15171a };
const officerLines = [
  "Liida • Mootor seisma. Dokumendid, palun!",
  "Liida • Saar on väike ja mina tunnen kõiki nägupidi.",
  "Liida • Minuga ei kaubelda. Trahv on trahv.",
  "Liida • Hiiumaa valgusfoor näitab sulle punast.",
  "Liida • Vabandusi olen kuulnud juba neljakümnendat aastat.",
  "Liida • Inimene võib muutuda. Alusta gaasipedaalist.",
];
let officer, officerUntil = 0, officerLine = "", officerTurn = 0;
function showOfficer(patrol) {
  // Stand on free ground next to the player and keep the patrol car in view.
  officerUntil = clock + 9;
  officerLine = officerLines[officerTurn++ % officerLines.length];
  for (const turn of [0.5, -0.5, 1.2, -1.2, 2, -2, 3]) {
    const x = s.x + sin(yaw + turn) * 2.6, z = s.y - cos(yaw + turn) * 2.6;
    if (!inside(x, z) || blocked(x, z)) continue;
    officer.x = x;
    officer.z = z;
    officer.g.position.set(x, ground(x, z), z);
    officer.g.rotation.y = Math.atan2(s.x - x, s.y - z);
    break;
  }
  officer.off = false;
  if (patrol) patrol.car.visible = true;
}
function updateOfficer() {
  if (officer.off) return;
  if (clock > officerUntil || stars || race) {
    officer.off = true;
    cops.forEach((c) => c.on || (c.car.visible = false));
    return;
  }
  bubble = {
    d: 0,
    at: new T.Vector3(officer.g.position.x, officer.g.position.y + 2.05, officer.g.position.z),
    text: officerLine.replace(" •", ":"),
  };
  feel(officer, "angry");
  speak(officerLine, true, officer);
}
let stars = 0, calm = 0, held = 0, siren, copDue = 0;
// Where a patrol last saw the player. Out of sight they search there instead of following.
const lastSeen = { x: 0, z: 0, hidden: false };
function sightBlocked(x, z) {
  // Whether a building or a parked van stands between this point and the player.
  const dx = s.x - x, dz = s.y - z;
  return obstacles.some(([a, b, w, d]) => {
    if (w < 1.5 || d < 1.5) return false;
    let near = 0.02, far = 0.98;
    for (const [from, way, middle, half] of [[x, dx, a, w], [z, dz, b, d]]) {
      if (Math.abs(way) < 1e-6) {
        if (Math.abs(from - middle) > half) return false;
        continue;
      }
      const one = (middle - half - from) / way, two = (middle + half - from) / way;
      near = Math.max(near, Math.min(one, two));
      far = Math.min(far, Math.max(one, two));
    }
    return near < far;
  });
}
const escapeTime = () => 6 + 3 * Math.ceil(stars);
// What the police have seen: the car (if any) and the clothes. Changing either out of sight breaks that lead.
const seenAs = { plate: null, outfit: 0 };
function noteSuspect() {
  Object.assign(seenAs, { plate: s.car ? myCar.userData.look[1] : null, outfit: s.outfit });
}
function brokenLeads() {
  return (seenAs.plate && !(s.car && myCar.userData.look[1] === seenAs.plate) ? 1 : 0) + (s.outfit !== seenAs.outfit ? 1 : 0);
}
function makeCops() {
  for (let i = 0; i < 2; i++) {
    const { car, lights } = makePatrol(i);
    car.visible = false;
    cops.push({ car, lights, on: false, x: 0, z: 0, heading: 0, speed: 0 });
  }
}
function crime(level, text) {
  if (!renderer || race) return;
  // The first patrol needs time to arrive.
  if (!stars) copDue = clock + 9;
  noteSuspect(); // Somebody saw this one.
  stars = Math.min(3, stars + level);
  calm = 0;
  if (text) say(text);
}
function sendCop(cop) {
  // Appear on a road, out of sight, never on top of the player.
  let best = null;
  for (const road of smoothRoads)
    for (let i = 1; i < road.length; i++)
      for (const t of [0.25, 0.75]) {
        const x = road[i - 1][0] + (road[i][0] - road[i - 1][0]) * t,
          z = road[i - 1][1] + (road[i][1] - road[i - 1][1]) * t,
          d = dist(x, z),
          behind = (x - s.x) * sin(camYaw) - (z - s.y) * cos(camYaw) < 0;
        const score = Math.abs(d - 135) + (behind ? 0 : 60);
        // The coastline test is the dear one, so it runs only for a better spot.
        if (d < 105 || (best && score >= best.score) || !inside(x, z) || cops.some((c) => c.on && Math.hypot(c.x - x, c.z - z) < 20)) continue;
        best = { x, z, score };
      }
  if (!best) return;
  calm = 0;
  copDue = clock + 11;
  Object.assign(cop, { on: true, x: best.x, z: best.z, speed: 12, heading: Math.atan2(s.x - best.x, best.z - s.y) });
}
function clearPolice() {
  stars = calm = held = 0;
  for (const cop of cops) cop.stall = 0;
  for (const cop of cops) {
    cop.on = false;
    cop.car.visible = false;
  }
}
function policeFine(level) {
  return economy.fines[Math.min(level, economy.fines.length) - 1] || 0;
}
function busted() {
  const patrol = cops.filter((c) => c.on).sort((a, b) => dist(a.x, a.z) - dist(b.x, b.z))[0];
  const level = Math.ceil(stars), fine = policeFine(level);
  s.money -= fine;
  clearPolice();
  // Keep the current job, vehicle and remaining time. Paying is not an escape.
  if (drive?.steps[drive.step].lose) drive.retryChase = 9;
  if (!drive && s.car) leaveCar();
  velocity = 0;
  ride.side = ride.spin = 0;
  route = [];
  showOfficer(patrol);
  say("Kinni peetud! Trahv " + fine + " €  •  Sul on " + s.money + " €");
  if (level > 1 && !drive && !errand) {
    if (craft) {
      if (craft.obj) sendHome(craft);
      landHero(...craft.home);
    }
    sendToJail(level);
  }
  save();
}
function updatePolice(dt) {
  const wanted = stars > 0 && !race;
  let closest = 1e9;
  cops.forEach((cop, i) => {
    if (!wanted || i >= stars) {
      cop.on = false;
      if (officer.off) cop.car.visible = false;
      return;
    }
    if (cop.on && dist(cop.x, cop.z) > 260) {
      cop.on = false;
      cop.car.visible = false;
    }
    if (!cop.on && clock > copDue) sendCop(cop);
    if (!cop.on) return;
    if (cop.stall > clock) {
      cop.speed = 0;
      closest = Math.min(closest, dist(cop.x, cop.z) + 25);
      return;
    }
    const d = dist(cop.x, cop.z);
    closest = Math.min(closest, d);
    // Aim beside the player so two cars do not drive into the same spot.
    const lead = lastSeen.hidden ? 0 : Math.min(1.2, d / 40) * velocity, goalX = lastSeen.hidden ? lastSeen.x : s.x, goalZ = lastSeen.hidden ? lastSeen.z : s.y;
    const aimX = goalX + sin(yaw) * lead + (i ? 2.6 : -2.6) * cos(yaw),
      aimZ = goalZ - cos(yaw) * lead + (i ? 2.6 : -2.6) * sin(yaw);
    let want = Math.atan2(aimX - cop.x, cop.z - aimZ);
    const clear = (a, far) => {
      const x = cop.x + sin(a) * far, z = cop.z - cos(a) * far;
      return inside(x, z) && !blocked(x, z);
    };
    for (const bend of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4])
      if (clear(want + bend, 7) && clear(want + bend, 3.5)) {
        want += bend;
        break;
      }
    const gap = Math.atan2(sin(want - cop.heading), cos(want - cop.heading));
    cop.heading += Math.max(-1, Math.min(1, gap * 2)) * dt * 2.1;
    const top = d < 8 ? Math.abs(velocity) + 1 : 15.5 + stars * 2.5 + (d > 90 ? 4 : 0);
    const search = lastSeen.hidden && Math.hypot(goalX - cop.x, goalZ - cop.z) < 12;
    const goal = search ? 2 : top * (Math.abs(gap) > 1 ? 0.45 : 1);
    cop.speed += (goal - cop.speed) * Math.min(1, dt * (goal < cop.speed ? 3 : 0.55));
    const x = cop.x + sin(cop.heading) * cop.speed * dt, z = cop.z - cos(cop.heading) * cop.speed * dt;
    if (inside(x, z) && !blocked(x, z) && (d > 3.2 || Math.hypot(x - s.x, z - s.y) > d)) {
      cop.x = x;
      cop.z = z;
    } else cop.speed *= 0.3;
    cop.car.visible = true;
    placeCar(cop.car, cop.x, cop.z, cop.heading, dt);
    turnWheels(cop.car, cop.speed * dt, gap * 0.4);
    const blink = Math.floor(clock * 7) % 2;
    cop.lights.forEach((m, k) => m.material.color.setRGB(0.1, 0.25, k === blink ? 9 : 0.25));
  });
  if (wanted) {
    // Hide far enough for a while, or stop next to a patrol and pay the fine.
    const chased = cops.some((c) => c.on) || clock > copDue; // Nobody able to come also counts.
    const seen = cops.some((c) => c.on && dist(c.x, c.z) < 85 && (dist(c.x, c.z) < 12 || !sightBlocked(c.x, c.z)));
    if (seen || !cops.some((c) => c.on)) Object.assign(lastSeen, { x: s.x, z: s.y });
    if (seen) noteSuspect();
    lastSeen.hidden = !seen;
    calm = chased && !seen ? calm + dt * (1 + brokenLeads()) : Math.max(0, calm - dt * 2);
    if (calm > escapeTime()) {
      clearPolice();
      community.escape();
      say("Politsei kaotas su jälje");
    }
    held = closest < 5.5 && Math.abs(velocity) < 2.5 && !route.length ? held + dt : 0;
    if (held > 3.4) busted();
  }
  sirenSound(Math.max(wanted ? 1 - closest / 90 : 0, breakingOut() && prison.alarm > clock ? 0.6 : 0));
}
function sirenSound(level) {
  if (!level && !siren) return;
  try {
    if (!startAudio()) return;
    if (!siren) {
      const tone = audioCtx.createOscillator(), gain = audioCtx.createGain();
      tone.type = "triangle";
      gain.gain.value = 0;
      tone.connect(gain).connect(audioGroups.effects);
      tone.start();
      siren = { tone, gain };
    }
    siren.tone.frequency.setTargetAtTime(Math.floor(clock * 1.6) % 2 ? 580 : 440, audioCtx.currentTime, 0.02);
    siren.gain.gain.setTargetAtTime(level * 0.03, audioCtx.currentTime, 0.1);
  } catch {}
}

// ---- Missions ----
let drive = null, beam, rider3, giver, messageBottle;
const bottles = [];
let mailbox;
const spotOf = (to) => (typeof to === "number" ? places[to].slice(0, 2) : to);
const giverSpots = {};
function giverSpot() {
  // Where the next story mission starts: on the grass opposite the building.
  const next = nextStoryPlan();
  if (!next) return null;
  if (Array.isArray(next.at)) return next.at;
  const [x, z] = places[next.at];
  return (giverSpots[next.at] ??= clearSpot(x - 6, z + 5, 4.8, 1.2));
}
function makeMissions() {
  const glow = (color, radius, height) => {
    const m = model(
      scene,
      new T.CylinderGeometry(radius, radius, height, 32, 1, true),
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
        uniforms: { tone: { value: new T.Color(color) }, time: windTime },
        vertexShader: "varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
        fragmentShader: "varying vec2 vUv;uniform vec3 tone;uniform float time;void main(){float a=pow(1.-vUv.y,2.2)*(.8+.2*sin(vUv.x*50.+time*3.));gl_FragColor=vec4(tone*a*.9,a);}",
      }),
      0, 0, 0,
    );
    m.visible = false;
    return m;
  };
  mailbox = new T.Group();
  model(mailbox,cube,0x71442d,0,.62,0,.11,1.24,.11);
  model(mailbox,cube,0x24649b,0,1.32,0,.62,.46,.39);
  model(mailbox,cube,0xfbc544,0,1.57,0,.69,.07,.45);
  for (const side of [-1,1]) model(mailbox,cube,0x172339,0,1.39,side*.2,.45,.065,.025);
  mailbox.visible = false;
  scene.add(mailbox);
  beam = glow(0xffc53a, 2.2, 9);
  giver = glow(0xffc53a, 1.1, 0.5);
  const glass = new T.MeshStandardMaterial({ color: 0x3f6b2a, roughness: 0.08, emissive: 0x3f7a22, emissiveIntensity: 0.7 });
  for (let i = 0; i < 8; i++) {
    const b = new T.Group();
    scene.add(b);
    model(b, trunk, glass, 0, 0.2, 0, 0.1, 0.34, 0.1);
    model(b, trunk, glass, 0, 0.45, 0, 0.04, 0.2, 0.04);
    b.visible = false;
    bottles.push(b);
  }
  // Liis's message is examined by hand. Keep it out of the automatic returns.
  messageBottle = bottles[0].clone();
  model(messageBottle, trunk, 0x1669ac, 0, .225, 0, .112, .16, .112);
  model(messageBottle, trunk, 0xd1a066, 0, .56, 0, .038, .074, .038);
  model(messageBottle, cube, 0xf9eccd, 0, .26, .105, .13, .165, .023);
  scene.add(messageBottle);
  rider3 = person(0, 0, { coat: 0x7b2f45, hair: 0xb98a4a, legs: 0x2b2c33 });
  rider3.off = true;
  officer = person(0, 0, officerLook);
  officer.off = true;
}
function startDrive(plan, kind) {
  if (race) {
    say("Lõpeta enne võistlus.");
    return;
  }
  // A failed story goes on from its last checkpoint. A saved number that is not one does nothing.
  const from = kind === "story" && plan.steps[s.checkpoint]?.checkpoint ? s.checkpoint : 0;
  drive = { title: plan.title, pay: plan.pay, steps: plan.steps, kind, charge: 0, step: from - 1, left: null };
  say(plan.offer || plan.title);
  nextStep();
  if (from && drive?.left !== null) {
    // The limit assumes a start from the previous target. Farther away gets more seconds.
    const a = spotOf(plan.steps.slice(0, from).findLast((one) => one.to !== undefined)?.to ?? plan.at), b = spotOf(drive.steps[from].to);
    drive.left = drive.limit = Math.round(drive.left * Math.max(1, dist(...b) / Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1]))));
  }
}
function rewardStory(plan) {
  s.money += plan.pay;
  s.story++;
  s.checkpoint = 0;
  s.realOpening = null;
  s.realPhoto = 0;
  s.realKopu = null;
  s.realTrial = null;
  s.realWrongKey = null;
  s.realFerry = null;
  community.story(plan.title);
  sagaStep(true);
}
function nextStep() {
  drive.step++;
  drive.work = 0;
  drive.ring = null;
  drive.carry = false;
  const next = drive.steps[drive.step];
  drive.spot = next?.hide ? hidingPlace(spotOf(next.to)) : null;
  messageBottle.visible = !!next?.letter;
  if (messageBottle.visible) {
    const [x,z] = drive.spot || spotOf(next.to);
    messageBottle.position.set(x, ground(x,z), z);
  }
  rider3.off = true;
  if (mailbox) mailbox.visible = false;
  bottles.forEach((b) => (b.visible = false));
  if (drive.step === drive.steps.length) {
    if (drive.kind === "trial") return finishTrial();
    const note = jobPay();
    if (drive.kind === "story") rewardStory(drive);
    else {
      s.money += drive.pay;
      s.jobs++;
      community.job(drive.title);
    }
    banner = { top: drive.title + " tehtud", low: "+" + drive.pay + " €" + note, until: clock + 5 };
    drive = null;
    gps = null;
    bell();
    save();
    return;
  }
  sagaStep();
  const step = drive.steps[drive.step];
  if (drive.kind === "story" && step.checkpoint) {
    s.checkpoint = drive.step;
    save();
  }
  const before = drive.steps.slice(0, drive.step).findLast((one) => one.to !== undefined)?.to ?? drive.at;
  if (step.mailbox) {
    const [x,z] = step.to;
    mailbox.position.set(x+4, ground(x+4,z), z);
    mailbox.visible = true;
    if (drive.step === 1) drive.left = drive.limit = 60;
  } else drive.left = drive.limit = stepTime(step, before);
  if (step.stars) stars = Math.max(stars, step.stars);
  if (step.take) {
    // Make sure the wanted car exists and is at its place.
    let car = findPlate(step.take);
    if (car === myCar && !s.car && step.take === surfPlate) {
      s.carAt = surfAt.slice();
      placeCar(car, ...s.carAt);
    }
    if (car && car !== myCar && Math.hypot(car.position.x - step.from[0], car.position.z - step.from[1]) > 60 && dist(car.position.x, car.position.z) > 60) {
      const slot = traffic.findIndex((t) => t.car === car);
      if (slot >= 0) traffic.splice(slot, 1);
      else unpark(car);
      parkCar(car, ...step.from.slice(0, 2), step.from[2] ?? pi);
    }
    if (!car) parkCar(blenderCar(0x0b4a45, step.take, "e36"), ...step.from.slice(0, 2), step.from[2] ?? pi);
  }
  if (step.bottles) {
    const [x, z] = spotOf(step.to);
    for (let i = 0, tries = 0; i < step.bottles && tries < 500; tries++) {
      const a = Math.random() * 2 * pi, r = 5 + Math.random() * 32, u = x + cos(a) * r, v = z + sin(a) * r;
      // A narrow strip behind a coastal building can be dry but cut off from the path grid.
      if (!inside(u, v) || blocked(u, v) || sample(shoreGap, u, v) < 5 || !routePart([u, v], [x, z], false)) continue;
      bottles[i].position.set(u, ground(u, v), v);
      bottles[i++].visible = true;
    }
  }
  if (step.passenger) {
    const [x, z] = spotOf(step.to);
    rider3.off = false;
    rider3.g.position.set(x + 4.6, ground(x + 4.6, z + 1.5), z + 1.5);
  }
  gps = null;
}
function failDrive(reason) {
  if (!drive) return;
  const resume = drive.kind === "story" && drive.steps[s.checkpoint]?.checkpoint ? "  •  P → 1 jätkab kontrollpunktist" : "";
  if (reason) banner = { top: "Ülesanne katkes", low: reason + resume, until: clock + 5, bad: true };
  drive = null;
  gps = null;
  rider3.off = true;
  if (mailbox) mailbox.visible = false;
  messageBottle.visible = false;
  bottles.forEach((b) => (b.visible = false));
}
function driveTarget() {
  // Map position of the current step, or null when there is none.
  if (!drive) return null;
  const step = drive.steps[drive.step];
  if (drive.carry) return s.carAt.slice(0, 2);
  if (step.reportBoat) return giverSpot();
  if (step.take) {
    const car = findPlate(step.take);
    if (!car) return step.from;
    if (car === myCar) return s.carAt.slice(0, 2);
    const { x, z } = car.position;
    // A parked car blocks its own centre. Stop within reach of G instead.
    if (car.userData.wall && blocked(x, z)) {
      for (const turn of [pi / 2, -pi / 2, 0, pi]) {
        const heading = car.userData.heading + turn;
        const a = x + sin(heading) * 2.8, b = z - cos(heading) * 2.8;
        if (inside(a, b) && !blocked(a, b)) return [a, b];
      }
    }
    return [x, z];
  }
  if (step.bottles) {
    const left = bottles.filter((b) => b.visible).sort((a, b) => dist(a.position.x, a.position.z) - dist(b.position.x, b.position.z))[0];
    if (left) return [left.position.x, left.position.z];
  }
  return step.to === undefined ? null : spotOf(step.to);
}
function sideJob(kind) {
  if (drive) {
    failDrive("Loobusid tööst");
    return;
  }
  const free = places.map((p, i) => i).filter((i) => i !== 0 && dist(...places[i]) > 40);
  const place = free[Math.floor(Math.random() * free.length)];
  const near = places.map((p, i) => i).filter((i) => i !== place).sort((a, b) => dist(...places[a]) - dist(...places[b]));
  const start = near[Math.floor(Math.random() * 3)];
  const from = places[kind === "taxi" ? start : 0];
  const far = Math.hypot(places[place][0] - from[0], places[place][1] - from[1]);
  const job = sideDrives[kind];
  startDrive({ title: job.title, offer: job.title + "  •  " + job.note, ...job.build({ place, start, far, name: places[place][2] }) }, "side");
  if (drive && (kind === "taxi" || kind === "courier")) Object.assign(drive, { job: kind, care: 100 });
}
function startStory() {
  const spot = giverSpot();
  if (!spot || drive || race || dist(...spot) > storyRange()) return false;
  startDrive(storyDrives[s.story], "story");
  return true;
}
function atWork() {
  const step = drive?.steps[drive.step];
  return !!step?.work && (!step.shop || inShop()) && dist(...workSpot(step)) < (drive.spot ? 2.5 : 6); // closer, or a hidden object could be taken through a wall
}
function onBicycle() {
  return !s.foot && !s.ride && !s.car && !s.scooter;
}
function inMissionVehicle(step) {
  // A boat or a parked plane may reach a plain meeting point, but nothing counts from the air.
  if (craft) return !craft.air && craft.kind !== "chute" && !step.car && !step.foot && !step.cycle && !step.plate;
  if (step.foot) return s.foot && !s.car && !s.scooter;
  // Loading is done on foot, with the right car waiting beside.
  if (step.plate) return (s.car || !!step.work && s.foot && dist(s.carAt[0], s.carAt[1]) < 15) && myCar.userData.look[1] === step.plate;
  if (step.cycle) return onBicycle();
  return !step.car || s.car;
}
function updateMissions(dt) {
  if (intro) {
    giver.visible = beam.visible = false;
    return;
  }
  carBumps();
  jobTick(dt);
  updatePolice(dt);
  updateOfficer();
  const spot = !drive && giverSpot();
  giver.visible = !!spot && !race && dist(...spot) < 260;
  if (giver.visible) giver.position.set(spot[0], ground(...spot) + 0.28, spot[1]);
  rider3.g.visible = !rider3.off;
  beam.visible = false;
  const step = drive?.steps[drive.step];
  showLostBoat(step?.scopeBoat || step?.reportBoat);
  if (!step) return;
  const goal = driveTarget();
  if (goal && !step.bottles && !(drive.spot && dist(...goal) < searchRange) && !(step.work && atWork()) && !(step.scopeBoat && craft?.kind === "ladder")) {
    beam.visible = true;
    beam.position.set(goal[0], ground(...goal) + 4.5, goal[1]);
  }
  if (drive.left !== null) {
    drive.left -= dt;
    if (drive.left <= 0) {
      failDrive("Aeg sai läbi");
      return;
    }
  }
  bottles.forEach((b) => {
    if (!b.visible) return;
    b.rotation.y = clock * 2;
    if (!craft?.air && craft?.kind !== "chute" && dist(b.position.x, b.position.z) < 2.4) {
      b.visible = false;
      bell();
    }
  });
  let done;
  if (step.scopeBoat) {
    drive.work = craft?.scope && onGallery() && scopeTarget()?.id === "lostBoat" ? drive.work + dt : 0;
    done = drive.work >= 0.65;
  } else if (step.take) done = s.car && myCar.userData.look[1] === step.take;
  else if (step.lose) {
    if (drive.retryChase > 0) {
      drive.retryChase -= dt;
      if (drive.retryChase <= 0) {
        stars = Math.max(stars, step.stars || 1);
        calm = held = 0;
        copDue = clock;
      }
    } else done = stars === 0;
  }
  else if (step.bottles) done = !bottles.some((b) => b.visible);
  else if (step.work) {
    if (drive.carry) done = carryBox();
    else if (drive.work) {
      if (step.fish) drive.work = atWork() && !craft && inMissionVehicle(step) ? drive.work + dt : 0;
      else handWork(dt);
      done = drive.work >= step.work;
      if (done && step.load && carWaits()) done = !(drive.carry = true);
    }
  } else {
    const speed = route.length ? routeSpeed() : Math.abs(velocity);
    done = dist(...goal) < (step.stop ? 9 : 11) && inMissionVehicle(step) &&
      (!step.stop || speed < 3) && (!step.speed || speed * 3.6 >= step.speed);
  }
  if (done) {
    if (step.say) say(step.say);
    nextStep();
  }
}

// ---- GPS and phone ----
let gps = null, waypoint = null, gpsAt = 0, phone = false, banner = null;
function wayGoal() {
  if (drive) {
    const step = drive.steps[drive.step];
    if (!s.car && (step.car || step.plate)) {
      const car = step.plate && findPlate(step.plate);
      if (car && car !== myCar) return [car.position.x, car.position.z];
      return s.carAt.slice(0, 2);
    }
    return driveTarget();
  }
  return waypoint;
}
function followGps(path) {
  // Drop the part already driven. Search again only after leaving the line.
  let near = -1, best = 14;
  for (let i = 0; i < path.length && i < 40; i++) {
    const d = dist(...path[i]);
    if (d < best) [near, best] = [i, d];
  }
  if (near > 0) path.splice(0, near);
  return near >= 0;
}
function updateGps() {
  // Craft use the heading marker. A road route is only useful after disembarking.
  if (craft) return;
  if (waypoint && !drive && dist(...waypoint) < 2) waypoint = null;
  const goal = wayGoal();
  if (!goal || route.length) {
    if (!goal) gps = null;
    return;
  }
  const moved = gps && Math.hypot(gps.goal[0] - goal[0], gps.goal[1] - goal[1]) > 6;
  if (gps && !moved && (followGps(gps.path) || clock - gpsAt < 4)) return;
  gpsAt = clock;
  // Borrow the path finder without starting the automatic ride or its messages.
  const words = [message, until];
  go(...goal);
  gps = { goal: goal.slice(), path: onAsphalt(route.slice().reverse()) };
  route = [];
  [message, until] = words;
}
function setWaypoint(x, z) {
  if (drive) return say("Praegu juhatab GPS töö sihtkohta.");
  if (!inside(x, z)) {
    say("Vali koht saarel.");
    return;
  }
  route = [];
  waypoint = [x, z];
  gps = null;
  gpsAt = 0;
  updateGps();
  if (gps && !gps.path.length) {
    waypoint = gps = null;
    say("Teed ei leitud. Vali kaardil teine koht.");
  } else if (gps && blocked(x,z)) {
    waypoint = gps.goal = gps.path.at(-1).slice();
  }
}
function phoneKey(k) {
  // N answers with the phone closed too.
  if (ringUntil && (k === "n" || phone && !phoneWallet && k === "1")) { answerCall(); return true; }
  if (ringUntil && phone && !phoneWallet && k === "2") { phone = false; endCall("Kõne katkestatud", 90); return true; }
  if (!phone) return false;
  if (k === "r") { phoneWallet = !phoneWallet; return true; }
  if (phoneWallet && (k === "1" || k === "2")) { transferSavings(k === "1"); return true; }
  if (phoneWallet && /^(?:[0-9]|[nuh])$/.test(k)) return true;
  if (k === "n") { phone = false; openSaga(); return true; }
  if (k === "0") { phone=false; community.open(); return true; }
  if (jobPhone(k)) return true;
  if (k === "m") phone = false;
  if (k === "1") {
    const spot = giverSpot();
    if (drive) failDrive("Loobusid tööst");
    else if (callTalk !== null) {} // Already on the line.
    else if (spot && canCall()) answerCall();
    else if (spot && renderer && storyDrives[s.story].steps[s.checkpoint]?.checkpoint && !craft && !s.jail) startDrive(storyDrives[s.story], "story");
    else if (spot) {
      setWaypoint(...spot);
      say("Kaardil !  •  " + storyDrives[s.story].title);
    } else if (voteOpen()) {
      setWaypoint(...squareStop);
      say("Kaardil !  •  Hääletus Keskväljakul");
    }
  } else if (k === "2") sideJob("courier");
  else if (k === "3") sideJob("taxi");
  else if (k === "4") sideJob("bottles");
  else if (k === "5") sideJob("dog");
  else if (k === "6") sideJob("network");
  else if (k === "7") sideJob("catch");
  else if (k === "8") sideJob("backup");
  else if (k === "u" && !tracksPage) sideJob("post");
  else if (k === "h" && !tracksPage) sideJob("firewood");
  else return false;
  phone = false;
  return true;
}

function quiet() {
  // Engine and siren pause while the journal is open.
  engine?.gain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.05);
  siren?.gain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.05);
}
function savedStory(n) {
  return Number.isInteger(n) ? Math.min(Math.max(0, n), storyDrives.length) : 0;
}
function driveSave(g) {
  // Open-world part of a restored backup. Older backups do not have these fields.
  const count = (x, normal, max) => (Number.isInteger(x) && x >= 0 && x <= max ? x : normal);
  const parked = g.carAt, look = g.carLook;
  const validParked = Array.isArray(parked) && parked.length === 3 && parked.every(Number.isFinite) &&
    parked[0] >= MAP.x && parked[0] <= MAP.x + MAP.w && parked[1] >= MAP.z && parked[1] <= MAP.z + MAP.h;
  const validLook = Array.isArray(look) && (typeof look[0] === "string" || Number.isFinite(look[0])) &&
    typeof look[1] === "string" && !!look[1];
  return {
    ...scooterSave(g), scooter: false,
    ...wardrobeSave(g), ...bmwSave(g),
    damage: savedDamage(g.damage), fuel: savedFuel(g.fuel),
    tune: count(g.tune, 0, 4), builds: savedBuilds(g.builds), repairs: count(g.repairs, 0, 1e6),
    islandSeconds: count(Math.floor(g.islandSeconds), 0, 1e9),
    money: (Number.isInteger(g.purse ?? g.money) && Math.abs(g.purse ?? g.money) <= 1e6 ? g.purse ?? g.money : 3) + e92Refund(g),
    savings: savedSavings(g.savings),
    given: count(g.given, 0, 1e6),
    hush: count(g.hush, 0, 1e14),
    drift: count(g.drift, 0, 1e7),
    ammo: count(g.ammo, 0, 1e6),
    jail: count(Math.floor(g.jail), 0, 99), escape: count(g.escape, 0, 99),
    arms: Array.isArray(g.arms) ? g.arms.filter((k) => Object.hasOwn(gadgets, k)) : [],
    explored: savedExploration(g.explored),
    spots: Array.isArray(g.spots) ? g.spots.filter((i) => sights[i]) : [],
    story: savedStory(g.story), checkpoint: count(g.checkpoint, 0, 99), ending: count(g.ending, 0, 2),
    realOpening: savedRealOpening(g.realOpening, g.story),
    realPhoto: savedRealPhoto(g.realPhoto, g.story),
    realKopu: savedRealKopu(g.realKopu, g.story),
    realTrial: savedRealTrial(g.realTrial, g.story),
    realWrongKey: savedRealWrongKey(g.realWrongKey, g.story),
    realFerry: savedRealFerry(g.realFerry, g.story),
    realTaxi: savedRealTaxi(g.realTaxi),
    jobs: count(g.jobs, 0, 1e6),
    trials: savedTrials(g.trials), jumps: savedJumps(g.jumps),
    ...forageSave(g),
    car: false,
    foot: false,
    carAt: validParked ? parked : s.carAt,
    carLook: retiredE92(look) ? null : validLook ? look : s.carLook,
  };
}
