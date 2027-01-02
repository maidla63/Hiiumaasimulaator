// Jumping, the shop inside Selver, gadgets, special places and mission openings.

// ---- Free ground ----
function clearSpot(x, z, gap = 5, room = 1) {
  // Nearest dry place off the asphalt with nothing built on it.
  for (let r = 0; r < 60; r += 1)
    for (let a = 0; a < 6.28; a += r ? 0.7 / Math.sqrt(r) : 7) {
      const u = x + cos(a) * r, v = z + sin(a) * r;
      if (!inside(u, v) || offRoad(u, v) < gap || onTrack(u, v) < 3 || sample(shoreGap, u, v) < 6) continue;
      if (paved(u, v) || obstacles.some(([p, q, w, d]) => Math.abs(p - u) < w + room && Math.abs(q - v) < d + room)) continue;
      return [u, v];
    }
  return [x, z];
}

// ---- Jump ----
let hop = 0, hopSpeed = 0;
function jump() {
  if (s.car || s.scooter || hop > 0 || mapOpen || intro || heroControlsLocked() || startClimb()) return;
  hopSpeed = s.foot ? 5 : s.ride ? 5.6 : 4.4;
  hop = 0.001;
  route = [];
}
function updateHop(dt) {
  if (hop <= 0) return;
  hopSpeed -= 13 * dt;
  hop = Math.max(0, hop + hopSpeed * dt);
  if (!hop && hopSpeed < -8.7) startHeroFall(sin(yaw), -cos(yaw), Math.min(7, 2 + Math.abs(velocity) * 0.5), true);
}

// ---- Selver inside ----
const shop = { x: 754, z: 242, open: false, doors: [] };
const goods = [
  ["Kohuke", 1, "10 s kiirendus", () => (boost = clock + 10)],
  ["Kohv", 3, "30 s kiirendus", () => (boost = clock + 30)],
  ["Kott kartuleid", 4, "10 lasku kartulipüssile", () => (s.ammo += 10)],
  ["Parkimiskell", 5, "Üks politseitäht vähem", () => (stars = Math.max(0, stars - 1))],
];
function inShop(x = s.x, z = s.y) {
  const turn = shop.turn || 0, dx = x - shop.x, dz = z - shop.z;
  return Math.abs(dx * cos(turn) - dz * sin(turn)) < 7.6 && Math.abs(dx * sin(turn) + dz * cos(turn)) < 4.1;
}
function shopWalls(frame) {
  // Thin overlapping boxes follow the tilted walls and keep the doorway open.
  Object.assign(shop, frame);
  const bound = (u, v, w, d) => {
    const along = w >= d, count = Math.ceil(2 * Math.max(w, d) / 0.5);
    const cw = along ? w / count : w, cd = along ? d : d / count;
    const c = Math.abs(cos(frame.turn)), t = Math.abs(sin(frame.turn));
    for (let i = 0; i < count; i++) {
      const centre = 2 * i + 1 - count;
      obstacles.push([...frame.at(u + (along ? centre * cw : 0), v + (along ? 0 : centre * cd)),
        c * cw + t * cd, t * cw + c * cd]);
    }
  };
  bound(0, -4.3, 8.7, 0.6);
  for (const side of [-1, 1]) {
    bound(side * 8.2, 0, 0.6, 4.7);
    bound(side * 4.95, 4.18, 3.7, 0.4);
  }
  for (const dx of [-6, -3.6, 3.4, 5.8]) bound(dx, -0.7, 0.8, 2.45);
  for (const dx of [-1.6, 1.2]) bound(dx, 1.6, 0.55, 1.1);
}
function shopKey(k) {
  if (!shop.open) return false;
  const item = goods[+k - 1];
  if (item) {
    if (s.money < item[1]) say("Joonas • Raha jääb puudu!");
    else if (item[0] === "Parkimiskell" && !stars) say("Joonas • Seda sul praegu vaja ei ole.");
    else {
      s.money -= item[1];
      item[3]();
      say("Joonas • Palun väga, head isu!");
      bell();
      save();
    }
    return true;
  }
  if (["e", "escape"].includes(k)) {
    shop.open = false;
    return true;
  }
  return false;
}
function shopUse() {
  // E inside the shop opens the till.
  if (!renderer || s.car || !inShop()) return false;
  shop.open = true;
  phone = false;
  return true;
}
function updateShop(dt) {
  if (shop.open && !inShop()) shop.open = false;
  if (!shop.doors.length) return;
  const near = !s.car && dist(...shop.at(0, 4)) < 4.5;
  shop.doors.forEach((d, i) => {
    const goal = (i ? 1 : -1) * (near ? 2.05 : 0.7);
    d.position.x += (goal - d.position.x) * Math.min(1, dt * 7);
  });
}
function drawShop(W, H) {
  if (!shop.open) return;
  const w = 460, h = 110 + goods.length * 62, x = W / 2 - w / 2, y = H / 2 - h / 2;
  sheet(x, y, w, h);
  box(x, y, w, 56, "#c41f2b", 18);
  txt("SELVER", x + 24, y + 38, 26, "#fff", "left", 900);
  txt(s.money + " €", x + w - 24, y + 38, 24, "#fff", "right", 800);
  goods.forEach(([name, price, note], i) => {
    const v = y + 68 + i * 62;
    box(x + 16, v, w - 32, 54, "#1e2d33", 10);
    box(x + 28, v + 13, 28, 28, s.money >= price ? ui.cream : "#4b5a5e", 7);
    txt(String(i + 1), x + 42, v + 34, 18, ui.solid, "center", 900);
    txt(name, x + 70, v + 24, 19, ui.cream);
    txt(note, x + 70, v + 44, 15, ui.soft, "left", 500);
    txt(price + " €", x + w - 34, v + 34, 20, ui.gold, "right", 800);
  });
  txt("E   Sulge", x + w / 2, y + h - 16, 16, ui.soft, "center");
}
function shopClick(px, py) {
  if (!shop.open) return false;
  const h = 110 + goods.length * 62, x = hudWidth / 2 - 230, y = hudHeight / 2 - h / 2;
  const row = Math.floor((py - y - 68) / 62);
  if (px < x || px > x + 460 || py < y || py > y + h) shop.open = false;
  else if (goods[row]) shopKey(String(row + 1));
  else if (row >= goods.length) shop.open = false;
  return true;
}

// ---- Gadgets ----
// Toy weapons lie on the map. They stall cars and startle people; nobody is hurt.
const gadgets = {
  sling: { name: "Ragulka", at: [640, 122], speed: 30, wait: 0.5, tone: 0x8a5a35 },
  potato: { name: "Kartulipüss", at: [585, 760], speed: 46, wait: 0.8, tone: 0xc9a36a, uses: true },
  water: { name: "Veepüstol", at: [100, 368], speed: 17, wait: 0.12, tone: 0x7fd0ff },
};
Object.values(gadgets).forEach(({ at }) => widen(at));
const shots = [], gadgetProps = {};
let armed = null, shotAt = 0, handheld = {};
function gadgetModel(kind) {
  const g = new T.Group();
  if (kind === "sling") {
    model(g, trunk, 0x7a4c28, 0, 0, 0, 0.018, 0.17, 0.018);
    for (const f of [-1, 1]) bone(g, 0x7a4c28, [0, 0.08, 0], [f * 0.07, 0.19, 0], 0.014);
    bone(g, 0x1d1d1f, [-0.07, 0.19, 0], [0.07, 0.19, 0.03], 0.006);
  } else if (kind === "potato") {
    const barrel = model(g, trunk, 0xd8d6cc, 0, 0.03, -0.22, 0.045, 0.75, 0.045);
    barrel.rotation.x = pi / 2;
    const tank = model(g, trunk, 0x4d6b3a, 0, 0.03, 0.2, 0.075, 0.28, 0.075);
    tank.rotation.x = pi / 2;
    model(g, cube, 0x23262b, 0, -0.07, 0.08, 0.04, 0.16, 0.06);
  } else {
    model(g, cube, 0x23b5d8, 0, 0.04, -0.08, 0.05, 0.08, 0.28);
    model(g, round, 0xf29a2e, 0, 0.11, 0, 0.045, 0.05, 0.08);
    model(g, cube, 0xf29a2e, 0, -0.05, 0.02, 0.045, 0.14, 0.06);
  }
  g.traverse((m) => m.isMesh && (m.castShadow = true));
  return g;
}
function drawGadget() {
  // I walks through what you own, then puts it away.
  if (!s.arms.length) return say("Relvad on kaardil märgitud: ✦");
  if (!s.foot || s.car) return say("Relva saad võtta jalgsi.");
  const next = s.arms.indexOf(armed) + 1;
  armed = s.arms[next] || null;
  phone = false;
  if (armed) say(gadgets[armed].name + (armed === "potato" ? "  •  " + s.ammo + " kartulit" : "") + "  •  Z või klõps laseb");
}
function fireGadget() {
  if (!armed || !s.foot || s.car || mapOpen || race || intro || shop.open || aid.open) return false;
  const kind = gadgets[armed];
  if (clock < shotAt) return true;
  if (kind.uses && s.ammo < 1) {
    say("Kartulid otsas. Selveris on kott 4 €.");
    return true;
  }
  shotAt = clock + kind.wait;
  if (kind.uses) s.ammo--;
  const free = shots.find((p) => !p.m.visible);
  if (!free) return true;
  yaw = camYaw;
  free.kind = armed;
  free.m.material = mat(kind.tone);
  free.m.scale.setScalar(armed === "potato" ? 0.075 : armed === "water" ? 0.05 : 0.035);
  const start = new T.Vector3(s.x, handHeight(), s.y);
  free.m.position.set(s.x + cos(camYaw) * 0.3 + sin(camYaw) * 0.6, start.y, s.y + sin(camYaw) * 0.3 - cos(camYaw) * 0.6);
  free.v.set(sin(camYaw) * kind.speed, armed === "water" ? 2.6 : 1.6, -cos(camYaw) * kind.speed);
  // The barrel can already be on the other side of a thin wall.
  free.m.visible = !shotHits(free, start);
  free.life = 2.5;
  gadgetSound(armed);
  return true;
}
// Fists: Z or a click on foot with nothing in hand. People stumble back and complain.
let punchAt = -9, punchSide = 0;
function punch() {
  if (!renderer || !s.foot || s.car || armed || phone || mapOpen || race || intro || shop.open || aid.open) return false;
  if (clock - punchAt < 0.38) return true;
  punchAt = clock;
  punchSide = 1 - punchSide;
  yaw = camYaw;
  const start = new T.Vector3(s.x, handHeight(), s.y);
  const end = new T.Vector3(s.x + sin(yaw) * 0.91, start.y, s.y - cos(yaw) * 0.91);
  const hit = traceAction(start, end, 0.13, false)?.person;
  if (hit) {
    hit.ouch = clock + 2.5;
    hit.push = [sin(camYaw), -cos(camYaw), clock + 0.35];
    gadgetSound("potato");
    crime(1);
  }
  return true;
}
function gadgetSound(kind) {
  try {
    if (!startAudio()) return;
    const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t = audioCtx.currentTime;
    o.type = kind === "potato" ? "square" : "sine";
    o.frequency.setValueAtTime(kind === "potato" ? 150 : 620, t);
    o.frequency.exponentialRampToValueAtTime(kind === "potato" ? 40 : 240, t + 0.14);
    g.gain.setValueAtTime(kind === "water" ? 0.02 : 0.07, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.18);
    o.connect(g).connect(audioGroups.effects);
    o.start();
    o.stop(t + 0.2);
  } catch {}
}
function handHeight() {
  return ground(s.x, s.y) + rampHeight(s.x, s.y) + hop + 1.42 - 0.47 * crouchAmount;
}
// A segment ends at its first contact. Test the posed body parts in their
// own coordinates so a raised arm, a short figure and a jump all matter.
const actionTrace = {
  ray: new T.Ray(), local: new T.Ray(), inverse: new T.Matrix4(),
  box: new T.Box3(), point: new T.Vector3(), padding: new T.Vector3(),
};
// Space that each part of a body takes around its joint: lowest and highest corner.
const bodyBoxes = {
  frame: [[-0.2, 0.86, -0.13], [0.2, 1.5, 0.14]], head: [[-0.09, -0.14, -0.12], [0.09, 0.16, 0.13]],
  leg: [[-0.09, -0.42, -0.1], [0.09, 0.06, 0.1]], shin: [[-0.06, -0.52, -0.1], [0.06, 0, 0.2]],
  arm: [[-0.06, -0.28, -0.07], [0.06, 0.06, 0.07]], fore: [[-0.05, -0.42, -0.06], [0.05, 0, 0.08]],
};
function traceAction(start, end, radius, toy) {
  const { ray, local, inverse, box, point, padding } = actionTrace;
  const length = start.distanceTo(end);
  ray.origin.copy(start);
  ray.direction.subVectors(end, start).normalize();
  let nearest = length + 1e-8, hit = null;
  function test(kind, target, matrix) {
    const path = matrix ? local.copy(ray).applyMatrix4(inverse.copy(matrix).invert()) : ray;
    if (box.containsPoint(path.origin)) point.copy(path.origin);
    else if (!path.intersectBox(box, point)) return;
    if (matrix) point.applyMatrix4(matrix);
    const d = start.distanceTo(point);
    if (d < nearest) {
      nearest = d;
      hit = kind ? { [kind]: target } : {};
    }
  }
  for (const [x, z, w, h] of obstacles) {
    if (Math.abs(x - start.x) > w + length + radius || Math.abs(z - start.z) > h + length + radius) continue;
    box.min.set(x - w, -Infinity, z - h);
    box.max.set(x + w, Infinity, z + h);
    box.expandByScalar(radius);
    test();
  }
  for (const p of people) {
    if (p.off || !p.g.visible || p === rider3 || p === officer || p === liida?.person || liida?.pupils.includes(p)) continue;
    const g = p.g;
    if (Math.hypot(g.position.x - start.x, g.position.z - start.z) > length + radius + g.scale.length()) continue;
    g.updateWorldMatrix(true, true);
    const hit = (joint, [low, high]) => {
      padding.setFromMatrixScale(joint.matrixWorld);
      padding.set(radius / padding.x, radius / padding.y, radius / padding.z);
      box.min.set(...low);
      box.max.set(...high);
      box.expandByVector(padding);
      test("person", p, joint.matrixWorld);
    };
    hit(p.frame, bodyBoxes.frame);
    hit(p.head, bodyBoxes.head);
    for (const limb of p.limbs) for (const name of ["leg", "shin", "arm", "fore"]) hit(limb[name], bodyBoxes[name]);
  }
  if (toy) {
    function carHit(one, kind) {
      if (one.car.position.distanceTo(start) > length + 3) return;
      one.car.updateWorldMatrix(true, false);
      box.min.set(-0.96, 0, -2);
      box.max.set(0.96, 2, 2);
      box.expandByScalar(radius);
      test(kind, one, one.car.matrixWorld);
    }
    for (const cop of cops) if (cop.on) carHit(cop, "cop");
    for (const driver of traffic) carHit(driver, "driver");
    for (const bottle of bottles) if (bottle.visible) {
      box.min.copy(bottle.position).addScalar(-0.1);
      box.max.copy(bottle.position).addScalar(0.1);
      box.min.y = bottle.position.y;
      box.max.y = bottle.position.y + 0.55;
      box.expandByScalar(radius);
      test("bottle", bottle);
    }
  }
  // Check terrain only as far as the nearest solid hit.
  const steps = Math.max(1, Math.ceil(nearest / 0.25));
  for (let i = 0; i <= steps; i++) {
    const { x, y, z } = ray.at(nearest * i / steps, point);
    if (y - radius <= ground(x, z) + rampHeight(x, z)) return {};
  }
  return hit;
}
function shotHits(p, start = p.m.position) {
  const hit = traceAction(start, p.m.position, p.m.scale.x, true);
  if (!hit) return false;
  const { cop, driver, person, bottle } = hit;
  if (cop) {
    if (p.kind !== "water") cop.stall = clock + 7;
    if (p.kind === "potato") say("Politseiauto summuti on kartulit täis!");
  } else if (driver && p.kind !== "water") {
    driver.stall = clock + 5;
    crime(1, "Juht • Kes siin loobib?!");
  } else if (person) {
    person.ouch = clock + 2.5;
    if (p.kind !== "water") crime(1);
  } else if (bottle) {
    bottle.visible = false;
    bell();
  }
  return true;
}
function updateGadgets(dt) {
  for (const p of shots) {
    if (!p.m.visible) continue;
    const start = new T.Vector3();
    for (let i = 0; i < 4 && p.m.visible; i++) {
      p.v.y -= (9.8 * dt) / 4;
      start.copy(p.m.position);
      p.m.position.addScaledVector(p.v, dt / 4);
      if (shotHits(p, start)) p.m.visible = false;
    }
    p.life -= dt;
    if (p.life < 0) p.m.visible = false;
  }
  for (const [kind, { at, name }] of Object.entries(gadgets)) {
    const prop = gadgetProps[kind], [x, z] = at;
    prop.visible = !s.arms.includes(kind) && dist(x, z) < 120;
    if (!prop.visible) continue;
    prop.rotation.y = clock * 1.4;
    prop.position.y = ground(x, z) + 1 + sin(clock * 2) * 0.08;
    if (dist(x, z) < 2.4 && !race && !craft?.air && craft?.kind !== "chute") {
      s.arms.push(kind);
      if (kind === "potato") s.ammo += 6;
      banner = { top: name, low: "I võtab välja, Z laseb", until: clock + 5 };
      bell();
      save();
    }
  }
  if (!s.foot || s.car) armed = null;
  for (const kind in handheld) handheld[kind].visible = armed === kind && !phone;
}

// ---- Places worth finding ----
const sights = [
  { name: "Metsareiv", at: [452, 470], icon: "♪", tone: "#d94fd0" },
  { name: "Jaanilõke", at: [600, 135], icon: "▲", tone: "#e8702a" },
  { name: "Suitsusaun", at: [735, 580], icon: "≈", tone: "#8a6442" },
  { name: "Laevavrakk", at: [566, 770], icon: "⛵", tone: "#4d6b7d" },
  { name: "Hiiumaa silt", at: [955, 500], icon: "H", tone: "#1d7a8c" },
];
sights.forEach(({ at }) => widen(at));
// Wooden jump ramps beside straight pieces of road: x, z and heading are set in makeSights.
const ramps = [];
const sightParts = {};
// Project into the same local axes as the plank mesh. Turning on the
// platform must never make the surface disappear from under the player.
function rampAt(x, z) {
  return ramps.find(r => {
    const dx = x - r.x, dz = z - r.z;
    return Math.abs(dx * r.fx + dz * r.fz) <= 4 && Math.abs(dz * r.fx - dx * r.fz) <= 1.8;
  });
}
function rampHeight(x, z) {
  const r = rampAt(x, z);
  // Door steps are a deck for people only, never for wheels.
  return r ? (4 + (x - r.x) * r.fx + (z - r.z) * r.fz) * 1.7 / 8 : s.car || s.ride ? 0 : stairLift(x, z);
}
function rampPitch(x, z, heading) {
  const r = rampAt(x, z);
  return r ? Math.atan(r.grade * cos(heading - r.heading)) : 0;
}
// Test the whole movement segment against the three closed faces, including
// long GPS edges. The low end is open, and leaving the deck is always legal.
function rampBlocks(x, z, a, b, margin = 0) {
  for (const r of ramps) {
    if (Math.min(x,a) > r.x + 7 || Math.max(x,a) < r.x - 7 ||
        Math.min(z,b) > r.z + 7 || Math.max(z,b) < r.z - 7) continue;
    const u = (x - r.x) * r.fx + (z - r.z) * r.fz,
      v = (z - r.z) * r.fx - (x - r.x) * r.fz,
      du = (a - x) * r.fx + (b - z) * r.fz,
      dv = (b - z) * r.fx - (a - x) * r.fz;
    if (u >= 4 && du < 0 && u + du <= 4 + margin &&
        Math.abs(v + dv * Math.max(0, (4 + margin - u) / du)) <= 1.8 + margin) return true;
    if (Math.abs(v) >= 1.8 && v * dv < 0 && Math.abs(v) - Math.abs(dv) <= 1.8 + margin) {
      const along = u + du * Math.max(0, (Math.abs(v) - 1.8 - margin) / Math.abs(dv));
      if (along >= -4 && along <= 4 + margin) return true;
    }
  }
  return false;
}
let lastDeck = 0, deckX, deckZ;
function rampDeckLift(dt) {
  const lift = s.car ? 0 : rampHeight(s.x, s.y);
  if (!s.car && lastDeck > 0 && !lift && dt > 0 && Math.hypot(s.x - deckX, s.y - deckZ) < 4) {
    // Preserve height and uphill velocity when a rider goes over the lip.
    if (!hop) hopSpeed = Math.max(0, Math.min(8, velocity * rampPitch(deckX, deckZ, yaw)));
    hop += lastDeck;
  }
  lastDeck = lift;
  deckX = s.x;
  deckZ = s.y;
  return lift;
}
function pickSights() {
  // Runs before the trees are planted, so that nothing grows in the way.
  for (const one of [...sights, ...Object.values(gadgets)]) one.at = clearSpot(...one.at, 9, 5);
  // Ramps stand on open grass, parallel to the road.
  // The first four stand where they always did. The rest keep clear of places and job spots.
  for (const [road, share] of [[0, 0.3], [0, 0.72], [1, 0.5], [2, 0.45], [3, 0.2], [3, 0.6], [0, 0.55], [2, 0.75], [4, 0.5], [0, 0.15]]) {
    if (ramps.length >= 7) break;
    const path = smoothRoads[road % smoothRoads.length], n = Math.floor(path.length * share), [x, z] = path[n], [a, b] = path[n + 1];
    const heading = Math.atan2(a - x, z - b);
    for (const side of [8.5, -8.5, 11, -11]) {
      const u = x + cos(heading) * side, v = z + sin(heading) * side;
      const open = [-22, -12, 0, 12, 25].every((d) => {
        const p = u + sin(heading) * d, q = v - cos(heading) * d;
        return inside(p, q) && !blocked(p, q) && offRoad(p, q) > 5.5;
      });
      if (!open || (ramps.length >= 4 && !jumpRoom(u, v))) continue;
      const fx = sin(heading), fz = -cos(heading);
      const low = ground(u - 4 * fx, v - 4 * fz);
      const high = ground(u + 4 * fx, v + 4 * fz) + 1.7;
      ramps.push({ x: u, z: v, heading, fx, fz, low, high, grade: (high - low) / 8 });
      break;
    }
  }
}
function clearing(x, z) {
  return (
    sights.some(({ at }) => Math.hypot(at[0] - x, at[1] - z) < 15) ||
    ramps.some((r) => {
      const dx = x - r.x, dz = z - r.z;
      return Math.abs(dx * cos(r.heading) + dz * sin(r.heading)) < 6 && Math.abs(dx * sin(r.heading) - dz * cos(r.heading)) < 34;
    })
  );
}
function makeSights() {
  const wood = surfaces.planks.clone(), put = (m) => (m.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true)), m);
  wood.color.set(0x9a7650);
  const group = ({ at: [x, z] }) => {
    const g = new T.Group();
    g.position.set(x, ground(x, z), z);
    scene.add(g);
    return g;
  };
  // Rave: stage, speakers, coloured beams and dancers.
  const rave = group(sights[0]);
  sightParts.danceDeer = raveDeer(rave);
  model(rave, cube, wood, 0, 0.3, -5, 8, 0.6, 3.4);
  for (const f of [-1, 1]) {
    for (const y of [1.2, 2.5]) {
      model(rave, cube, 0x141618, f * 4.6, y, -4.6, 1.3, 1.25, 1);
      model(rave, trunk, 0x34383c, f * 4.6, y, -4.08, 0.48, 0.06, 0.48).rotation.x = pi / 2;
    }
    bone(rave, 0x2b2f33, [f * 3.7, 0, -5.6], [f * 3.7, 4.6, -5.6], 0.07);
  }
  bone(rave, 0x2b2f33, [-3.7, 4.6, -5.6], [3.7, 4.6, -5.6], 0.07);
  model(rave, cube, 0x23262b, 0, 1.05, -4.7, 2.4, 0.9, 0.7);
  sightParts.beams = [0xff2fa0, 0x2fd8ff, 0xffd02f, 0x7a4dff].map((tone, i) => {
    const m = new T.Mesh(new T.ConeGeometry(0.9, 7, 14, 1, true), new T.MeshBasicMaterial({ color: tone, transparent: true, opacity: 0.2, blending: T.AdditiveBlending, side: T.DoubleSide, depthWrite: false }));
    m.geometry.translate(0, -3.5, 0);
    m.position.set(-2.7 + i * 1.8, 4.5, -5.5);
    rave.add(m);
    return m;
  });
  put(rave);
  sightParts.beams.forEach((m) => (m.castShadow = m.receiveShadow = false));
  const [rx, rz] = sights[0].at;
  obstacles.push([rx, rz - 5, 5.6, 2.2]);
  sightParts.dancers = [[-2.4, -1], [-0.7, 0.6], [1.2, -0.8], [2.8, 0.9], [0.2, 2.4]].map(([a, b], i) =>
    person(rx + a, rz + b, { coat: [0xd2368a, 0x2aa7b8, 0xe0a22c, 0x7446b8, 0x3f8f4f][i], top: ["tank", "print", "tee", "tank", "print"][i], legs: [0x35507a, 0x23262b, 0x4f76a8, 0x2b3340, 0xa89878][i], glasses: i % 2 === 0, long: i === 1 || i === 3, slim: i === 1 || i === 3, hair: [0x2a2320, 0xc99a55, 0x7a3b24, 0x4a3424, 0xd9d2c2][i] }));
  // Midsummer bonfire.
  const fire = group(sights[1]);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.28;
    bone(fire, 0x5b412c, [cos(a) * 1.3, 0.05, sin(a) * 1.3], [cos(a) * 0.12, 2.1, sin(a) * 0.12], 0.09);
    model(fire, round, 0x77736a, cos(a) * 1.9, 0.12, sin(a) * 1.9, 0.28, 0.2, 0.24);
  }
  put(fire);
  sightParts.flames = [0xff7a1c, 0xffb52e, 0xfff0a0].map((tone, i) =>
    model(fire, new T.ConeGeometry(1, 1, 9), new T.MeshBasicMaterial({ color: new T.Color(tone).multiplyScalar(1.7), transparent: true, opacity: 0.8 }), 0, 1.2, 0, 1 - i * 0.28, 2.6 - i * 0.6, 1 - i * 0.28));
  // Smoke sauna.
  const [ax, az] = sights[2].at;
  obstacles.push([ax, az - 4, 2.9, 2.5]);
  const steam = group(sights[2]), hut = new T.Group();
  steam.add(hut);
  hut.position.z = -4;
  for (let i = 0; i < 9; i++) {
    // Round logs that cross at the corners.
    const y = 0.14 + i * 0.25;
    for (const f of [-1, 1]) {
      if (f < 0 || i > 7) bone(hut, 0x4b3625, [-2.5, y, f * 1.85], [2.5, y, f * 1.85], 0.135);
      else for (const [a, b] of [[-2.5, -0.5], [0.5, 2.5]]) bone(hut, 0x4b3625, [a, y, 1.85], [b, y, 1.85], 0.135);
      bone(hut, 0x54402c, [f * 2.25, y + 0.12, -2.1], [f * 2.25, y + 0.12, 2.1], 0.135);
    }
  }
  for (const f of [-1, 1]) {
    const slab = model(hut, cube, 0x55613f, 0, 3.02, f * 1.22, 5.5, 0.16, 2.95);
    slab.rotation.x = f * 0.6;
    for (let i = 0; i < 4; i++) bone(hut, 0x4b3625, [f * 2.25, 2.35 + i * 0.3, -1.75 + i * 0.44], [f * 2.25, 2.35 + i * 0.3, 1.75 - i * 0.44], 0.14);
  }
  model(hut, cube, 0x2f2118, 0, 1, 1.8, 1, 1.95, 0.08);
  model(hut, cube, wood, 1.6, 0.42, 2.5, 1.5, 0.08, 0.4);
  for (const f of [1, 2.2]) model(hut, cube, 0x3a2a1c, f, 0.2, 2.5, 0.08, 0.4, 0.35);
  put(hut);
  sightParts.steam = Array.from({ length: 7 }, () =>
    model(steam, round, new T.MeshBasicMaterial({ color: 0xcfd3d4, transparent: true, opacity: 0.3, depthWrite: false }), 0.8, 3, -4, 0.4, 0.4, 0.4));
  // Old fishing boat on its side.
  const wreck = group(sights[3]), hull = new T.Group();
  wreck.add(hull);
  hull.rotation.set(0.04, 0.5, 0.36);
  hull.position.y = -0.25;
  const beam = (u) => 1.35 * Math.pow(sin(Math.min(1, 0.02 + u * 1.25) * pi * 0.5), 0.8) * (1 - 0.25 * u * u);
  const sheer = (u) => 1.45 + 0.65 * (1 - u) ** 3;
  const worn = (colour) => new T.MeshStandardMaterial({ color: colour, roughness: 0.95, side: T.DoubleSide, map: wood.map || null });
  for (const [tone, from, to] of [[0x7d3a2c, 0, 0.45], [0x3f7488, 0.45, 0.88], [0xd8d2c2, 0.88, 1]]) {
    const coat = worn(tone);
    for (const f of [-1, 1])
      patchMesh(hull, coat, 28, 6, (u, v) => {
        const h = from + (to - from) * v;
        return [f * beam(u) * Math.pow(h, 0.55), 0.1 + (1 - u) ** 4 * 0.5 * (1 - h) + sheer(u) * h, -3.6 + u * 7.2];
      });
    patchMesh(hull, coat, 10, 4, (u, v) => {
      const h = from + (to - from) * v;
      return [(u * 2 - 1) * beam(1) * Math.pow(h, 0.55), 0.1 + sheer(1) * h, 3.6];
    });
  }
  patchMesh(hull, worn(0x8a7658), 20, 4, (u, v) => [(v * 2 - 1) * beam(u) * 0.93, sheer(u) - 0.18, -3.6 + u * 7.2]);
  model(hull, cube, worn(0xd8d2c2), 0, 1.95, 1.2, 1.5, 1.3, 1.7);
  model(hull, cube, worn(0x7d3a2c), 0, 2.65, 1.15, 1.75, 0.1, 2.05);
  for (const f of [-0.4, 0.4]) model(hull, cube, 0x11181c, f, 2.2, 0.34, 0.5, 0.45, 0.03);
  for (const f of [-1, 1]) model(hull, cube, 0x11181c, f * 0.76, 2.2, 1.1, 0.03, 0.45, 0.8);
  bone(hull, 0x5b412c, [0, 1.3, -0.9], [0.1, 4.3, -0.7], 0.05);
  bone(hull, 0x5b412c, [-0.5, 3.6, -0.75], [0.7, 3.6, -0.75], 0.035);
  put(wreck);
  obstacles.push([...sights[3].at, 1.8, 3.4]);
  // Big letters.
  const [hx, hz] = sights[4].at, sign = new T.Group();
  scene.add(sign);
  sign.position.set(hx, ground(hx, hz), hz);
  const words = board(0, 0, 0, 12, 2.5, (g, w, h) => {
    g.fillStyle = "#10525f";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#fff6df";
    g.textAlign = "center";
    g.font = `900 ${h * 0.72}px Arial`;
    g.fillText("♥ HIIUMAA", w / 2, h * 0.77, w * 0.94);
  }, 0.15);
  sign.add(words);
  words.position.set(0, 2.1, 0.12);
  model(sign, cube, wood, 0, 2.1, 0, 12.3, 2.8, 0.16);
  for (const f of [-4.6, 0, 4.6]) bone(sign, 0x5b412c, [f, 0, -0.1], [f, 3, -0.1], 0.11);
  put(sign);
  obstacles.push([hx, hz, 6.6, 0.8]);
  for (const { x: u, z: v, heading, low, high, grade } of ramps) {
    const g = new T.Group();
    g.position.set(u, ground(u, v), v);
    g.rotation.y = -heading;
    scene.add(g);
    const deck = new T.Group(), length = Math.hypot(high - low, 8);
    deck.position.y = (high + low) / 2 - g.position.y;
    deck.rotation.x = Math.atan(grade);
    g.add(deck);
    model(deck, cube, wood, 0, -0.06, 0, 3.6, 0.12, length);
    for (const side of [-1, 1]) {
      model(deck, cube, 0xffc634, side * 1.72, 0.005, 0, 0.14, 0.01, length);
      for (const z of [-2, 0, 2])
        model(deck, cube, 0xffefbf, side * 0.57, 0.006, z, 1.45, 0.012, 0.23).rotation.y = -side * 0.63;
      for (let i = 0; i < 8; i++) {
        const height = 0.22 * (i + 1);
        model(g, cube, 0x68472f, side * 1.7, deck.position.y + (i - 3.5) * grade - height / 2,
          3.5 - i, 0.14, height, 1);
      }
    }
    const top = high - g.position.y;
    model(g, cube, 0x513927, 0, top - 0.96, -3.9, 3.6, 1.88, 0.18);
    model(g, cube, 0x222528, 0, top - 0.36, -4, 3.6, 0.56, 0.04);
    for (let i = -3; i <= 3; i++)
      model(g, cube, 0xffc634, i * 0.5, top - 0.36, -4.025, 0.23, 0.53, 0.02).rotation.z = 0.48;
    put(g);
  }
  // Pick-ups, hand-held copies and a pool of projectiles.
  for (const [kind, { at }] of Object.entries(gadgets)) {
    const prop = gadgetModel(kind);
    prop.scale.setScalar(2.6);
    prop.position.set(at[0], 0, at[1]);
    scene.add(prop);
    gadgetProps[kind] = prop;
    const hand = (handheld[kind] = gadgetModel(kind));
    hero.userData.limbs[1].fore.add(hand);
    hand.position.set(0.02, -0.33, -0.02);
    hand.rotation.x = -pi / 2;
    hand.visible = false;
  }
  for (let i = 0; i < 24; i++) {
    const m = model(scene, round, 0xffffff, 0, 0, 0);
    m.visible = false;
    shots.push({ m, v: new T.Vector3(), life: 0 });
  }
}
let beatAt = 0;
function updateSights(dt) {
  const beat = clock * 2.1;
  if (dist(...sights[0].at) < 130) {
    sightParts.danceDeer(beat);
    sightParts.beams.forEach((m, i) => {
      m.rotation.set(-0.7 + sin(beat * 0.9 + i) * 0.5, 0, sin(beat * 0.7 + i * 1.7) * 0.7);
      m.material.opacity = 0.1 + 0.2 * Math.abs(sin(beat * pi + i));
    });
    sightParts.dancers.forEach((p, i) => {
      p.g.position.y = ground(p.g.position.x, p.g.position.z) + Math.abs(sin(beat * pi + i * 0.2)) * 0.14;
      p.g.rotation.y = i * 1.3 + sin(beat * 0.8 + i) * 0.8;
      p.arms.forEach(({ arm }, k) => (arm.rotation.x = -2.2 + sin(beat * pi + k + i) * 0.7));
    });
    if (clock > beatAt) {
      beatAt = clock + 0.476;
      raveBeat(Math.max(0, 1 - dist(...sights[0].at) / 75));
    }
  }
  if (dist(...sights[1].at) < 160)
    sightParts.flames.forEach((m, i) => {
      m.scale.y = 2.6 - i * 0.6 + sin(clock * 11 + i * 2) * 0.35;
      m.position.y = 0.25 + m.scale.y / 2;
      m.rotation.y = clock * (2 + i);
    });
  if (dist(...sights[2].at) < 160)
    sightParts.steam.forEach((m, i) => {
      const t = (clock * 0.22 + i / 7) % 1;
      m.position.set(0.8 + t * t * 1.5, 3 + t * 3.6, -4);
      m.scale.setScalar(0.25 + t * 0.7);
      m.material.opacity = (1 - t) * 0.32;
    });
  for (const [i, one] of sights.entries())
    if (!s.spots.includes(i) && dist(...one.at) < 14 && !race) {
      s.spots.push(i);
      s.money += economy.sight;
      banner = { top: one.name, low: "Leitud! +" + economy.sight + " €  ·  " + s.spots.length + " / " + sights.length, until: clock + 4 };
      bell();
      save();
    }
}
function raveBeat(level) {
  if (!level || navigator.userActivation?.hasBeenActive === false) return;
  try {
    if (!startAudio()) return;
    const t = audioCtx.currentTime, step = Math.round(clock / 0.476) % 8;
    const note = (type, from, to, gain, wait, length) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(from, t + wait);
      o.frequency.exponentialRampToValueAtTime(to, t + wait + length);
      g.gain.setValueAtTime(gain * level, t + wait);
      g.gain.exponentialRampToValueAtTime(0.0004, t + wait + length);
      o.connect(g).connect(audioGroups.effects);
      o.start(t + wait);
      o.stop(t + wait + length + 0.02);
    };
    note("sine", 130, 42, 0.22, 0, 0.2);
    const bass = [55, 55, 65.4, 55, 73.4, 65.4, 49, 55][step];
    note("sawtooth", bass, bass * 0.99, 0.035, 0.238, 0.16);
    if (step % 2) note("square", bass * 8, bass * 7.9, 0.012, 0.12, 0.1);
  } catch {}
}

// ---- Mission openings ----
let intro = null, giverMan = null;
const giverLooks = {
  Joonas: { coat: 0xb3202b, cap: 0xb3202b, badge: true, top: "tee", legs: 0x26303f },
  Vello: { coat: 0x4d4a35, legs: 0x3a3630, hair: 0x7c7263, beard: 0x8d8475, cap: 0x3b2f2b, worn: true },
  Volli: { coat: 0xd8d3c6, cap: 0x2a2d30, beard: 0x5d432e, top: "tank", glasses: true, legs: 0x35507a },
  Sass: { coat: 0x7a2f4f, hair: 0x6b3a22, beard: 0x6b3a22, top: "print", legs: 0x2b3340 },
  Rein: { coat: 0x24455c, cap: 0x1c2b3a, beard: 0x6e5b47, top: "overalls", legs: 0x4a6a92 },
  Leida: { coat: 0x2d5f73, cap: 0x20303c, hair: 0xb7b0a4 },
  Liis: { coat: 0xe07a3a, hair: 0xd0a85c, tone: 0xb97f58, long: true, slim: true, top: "tank", shorts: true, legs: 0x4f76a8, glasses: true },
  Mari: { coat: 0x785385, hair: 0x8a5f33, legs: 0x4a4038, long: true, slim: true, badge: true },
  Metsaülem: { coat: 0x476841, cap: 0x46532f, beard: 0x6e4a2c, legs: 0x433d2e },
  Aadu: { coat: 0x9c5e33, cap: 0x6b5b40, beard: 0x9c9385, hair: 0x9c9385, legs: 0x35507a },
  Majakavaht: { coat: 0xe0a12d, cap: 0x20303c, beard: 0xb7b0a4, hair: 0xb7b0a4, legs: 0x20303c },
  Raivo: { coat: 0x2a3038, hair: 0x2b2420, slim: true, legs: 0x20242b, glasses: true },
  Uudo: { ...beggars.find((b) => b.name === "Uudo").look, bottle: false },
};
function placeGiver() {
  // The person who gives the next story waits at the start and waves you over.
  const next = storyDrives[s.story], spot = !drive && !race && giverSpot();
  const name = next?.offer.split(" • ")[0];
  if (intro) return;
  // A mission speaker takes the place of the same local at the shop.
  for (const b of beggars) b.body.off = !!spot && name === b.name && Math.hypot(spot[0]-b.x,spot[1]-b.z)<12;
  if (!spot || dist(...spot) > 200) {
    if (giverMan) giverMan.off = true;
    return;
  }
  showGiver(name, spot);
  const wave = dist(...spot) < 45 && dist(...spot) > 4;
  giverMan.arms[1].arm.rotation.z = wave ? 2.5 + sin(clock * 7) * 0.25 : 0;
}
function showGiver(name, spot) {
  if (giverMan?.called !== name) {
    if (giverMan) {
      scene.remove(giverMan.g);
      people.splice(people.indexOf(giverMan), 1);
    }
    giverMan = person(...spot, giverLooks[name] || { coat: 0x2c5a68 });
    giverMan.called = name;
  }
  giverMan.off = false;
  [giverMan.x, giverMan.z] = spot;
  giverMan.g.position.set(spot[0], ground(...spot), spot[1]);
}
function openMission(spot, plan, lines = sagaLines(plan)) {
  // Stand face to face, then cut between cameras while the two talk. A new chapter starts with its title.
  s.car && leaveCar();
  const name = plan.offer.split(" • ")[0];
  // A retry can start before placeGiver has run since the last mission.
  showGiver(name, spot);
  giverMan.g.visible = true;
  giverMan.push = null;
  giverMan.g.rotation.x = 0;
  let angle = Math.atan2(s.x - spot[0], s.y - spot[1]);
  for (const turn of [0, 0.6, -0.6, 1.3, -1.3, 2.2, 3.1]) {
    const x = spot[0] + sin(angle + turn) * 1.7, z = spot[1] + cos(angle + turn) * 1.7;
    if (!inside(x, z) || blocked(x, z)) continue;
    angle += turn;
    s.x = x;
    s.y = z;
    break;
  }
  s.foot = true;
  s.scooter = s.ride = false;
  route = [];
  velocity = 0;
  keys = {};
  phone = false;
  armed = null;
  yaw = camYaw = Math.atan2(spot[0] - s.x, s.y - spot[1]);
  const chapter = saga.findIndex((one) => storyDrives[one.from] === plan);
  const mission = storyDrives.indexOf(plan), choice = sagaChoices[mission];
  if (choice) lines = [...lines, choice.ask];
  intro = { at: 0, spot, angle, name, lines, choice: mission, options: choice?.options, line: -1, since: 0, card: chapter < 0 ? 0 : 3.4, chapter, title: plan.title, pay: plan.pay };
  until = 0;
  hushVoice();
  sagaQueue = [];
  if (!intro.card) nextLine();
}
function nextLine() {
  // The next line of the conversation, then the title of the mission.
  intro.card = 0;
  intro.line++;
  intro.since = 0;
  const text = intro.lines[intro.line];
  if (!text) return hushVoice();
  const name = text.split(" • ")[0];
  if (giverLooks[name]) showGiver(name, intro.spot);
  intro.speaker = name;
  speak(text, false, name === "Sina" ? null : giverMan);
}
function introChoice(n) {
  if (intro?.options?.[n - 1] && intro.line >= intro.lines.length - 1) intro.vote ? endSaga(n) : answerChoice(n);
}
function skipIntro() {
  if (!intro || intro.at < 0.5) return !!intro;
  if (intro.options) {
    // The decision itself cannot be skipped.
    if (intro.line < intro.lines.length - 1) {
      intro.line = intro.lines.length - 2;
      nextLine();
    }
    return true;
  }
  intro = null;
  hushVoice();
  cameraHeight = null;
  banner = null;
  say(drive?.steps[drive.step].text || "");
  return true;
}
function introCamera(dt) {
  if (!intro) return;
  intro.at += dt;
  intro.since += dt;
  const { at, spot, angle, since, line, lines } = intro, text = lines[line], base = ground(...spot), slow = since * 0.05;
  const from = (turn, far, high, x, z, look) => {
    let r = far;
    while (r > 1.2 && blocked(x + sin(turn) * r, z + cos(turn) * r)) r -= 0.3;
    const u = x + sin(turn) * r, v = z + cos(turn) * r;
    camera.position.set(u, Math.max(base + high, ground(u, v) + 0.4), v);
    camera.lookAt(x, base + look, z);
  };
  const mid = [(spot[0] + s.x) / 2, (spot[1] + s.y) / 2], mine = intro.speaker === "Sina";
  if (intro.card || !text) from(angle + 0.9 + slow * 2, 6.5 + since * 0.6, 2.6, ...mid, 1.3); // Pull back for the title.
  else if (line % 4 === 3) from(angle + pi / 2 + slow, 3.6, 1.5, ...mid, 1.25); // Both from the side.
  else if (mine) from(angle + pi - 0.5 + slow, 2.1, 1.65, s.x, s.y, 1.55); // Over the other's shoulder.
  else from(angle + 0.5 - slow, 2.1, 1.65, ...spot, 1.55); // Over your shoulder.
  if (giverMan) {
    giverMan.g.rotation.y = angle;
    feel(giverMan, "glad");
    giverMan.arms[1].arm.rotation.z = 0;
    giverMan.arms[1].arm.rotation.x = mine ? -0.1 : -0.5 - Math.max(0, sin(at * 3.2)) * 0.5;
    giverMan.arms[1].fore.rotation.x = mine ? -0.2 : -0.8;
    giverMan.head.rotation.x = mine ? 0 : sin(at * 6) * 0.05;
  }
  if (intro.card) {
    if (since > intro.card) nextLine();
  } else if (text) {
    // Stay on the line until it has been said, or read when voices are off.
    if (since > 1 + text.length * 0.06 && !voiceNow && !(intro.options && line === lines.length - 1)) nextLine();
  } else if (since > 2.4) skipIntro();
}
function drawIntro(W, H) {
  const { at, lines, line, since, title, pay, card, chapter, options } = intro, bar = H * 0.115 * Math.min(1, at * 3);
  ctx.fillStyle = "#050708";
  if (card) {
    ctx.globalAlpha = Math.min(1, (card - since) * 1.6);
    ctx.fillRect(0, 0, W, H);
    shade(roman(chapter) + " PEATÜKK", W / 2, H / 2 - 34, 22, ui.gold, "center");
    shade(saga[chapter].title, W / 2, H / 2 + 26, Math.min(64, W / 11), ui.cream, "center", 900);
    ctx.globalAlpha = 1;
    return;
  }
  ctx.fillRect(0, 0, W, bar);
  ctx.fillRect(0, H - bar, W, bar);
  const text = lines[line];
  if (text) {
    const [name, words] = text.split(" • ");
    // Two rows at most, broken between words.
    ctx.font = "700 27px " + uiFont;
    const rows = [""];
    for (const word of words.split(" ")) {
      if (rows.at(-1) && ctx.measureText(rows.at(-1) + " " + word).width > W * 0.78) rows.push("");
      rows[rows.length - 1] += (rows.at(-1) && " ") + word;
    }
    shade(name, W / 2, H - bar - 26 - rows.length * 34, 18, ui.gold, "center");
    rows.forEach((row, i) => shade(row, W / 2, H - bar - 26 - (rows.length - 1 - i) * 34, 27, ui.cream, "center", 700));
    if (line === lines.length - 1) options?.forEach(([name], i) => {
      const [x, y, w, h] = voteButton(i, W, H);
      box(x, y, w, h, "rgba(8,18,24,.86)", 12);
      keycap(String(i + 1), x + 16, y + 34);
      txt(name + (i && options === sagaEnds ? "  ·  +" + economy.share + " €" : ""), x + 54, y + 35, 20, "#fff9ed", "left", 700);
    });
  } else {
    ctx.globalAlpha = Math.min(1, since * 3);
    shade(title.toUpperCase(), W - 60, H - bar - 66, 58, ui.cream, "right", 900);
    shade(pay ? "Tasu " + pay + " €" : "Aitäh, et tulid. Saar jääb sulle lahti.", W - 60, H - bar - 28, 24, ui.gold, "right");
    ctx.globalAlpha = 1;
  }
  shade(options ? "E   Edasi" : "E   Edasi     Tühik   Jäta vahele", W - 40, bar / 2 + 6, 16, ui.soft, "right");
}
const voteButton = (i, W, H) => [W / 2 - 230, H * 0.42 + i * 68, 460, 54];
function introClick(x, y) {
  if (intro.options && intro.line === intro.lines.length - 1) {
    const at = intro.options.findIndex((_, i) => {
      const [u, v, w, h] = voteButton(i, hudWidth, hudHeight);
      return x > u && x < u + w && y > v && y < v + h;
    });
    introChoice(at + 1);
  } else if (intro.at > 0.5) introKey("e");
  return true;
}
function introKey(k) {
  if (k === "1" || k === "2") introChoice(+k);
  else if (k === "e") {
    if (intro.at > 0.5 && !(intro.options && intro.line === intro.lines.length - 1)) intro.card || intro.lines[intro.line] ? nextLine() : skipIntro();
  } else if ([" ", "enter", "escape"].includes(k)) skipIntro();
}
function updateAction(dt) {
  for (const p of people) {
    if (!p.push) continue;
    const left = p.push[2] - clock;
    p.g.rotation.x = -Math.max(0, left) * 0.9;
    if (left > 0) {
      const x = p.g.position.x + p.push[0] * dt * 3.4, z = p.g.position.z + p.push[1] * dt * 3.4;
      if (inside(x, z) && !blocked(x, z)) p.g.position.set(x, ground(x, z), z);
    } else p.push = null;
  }
  updateHop(dt);
  updateShop(dt);
  updateGadgets(dt);
  updateSights(dt);
  placeGiver();
  updateSaga();
}
