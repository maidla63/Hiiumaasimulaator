// Every price, wage and fine in one place, plus fuel, petrol stations, repairs and towing.
const economy = {
  share: 20000, // Raivo's last offer for the boat house.
  story: (base) => Math.max(80, base * 5), // Stories keep their old proportions: 80 to 1500 €.
  courier: (far) => Math.round(40 + far / (9 * WORLD_SCALE)), taxi: (far) => Math.round(45 + far / (8 * WORLD_SCALE)),
  jobs: { dog: 80, network: 120, backup: 130, catch: 95, bottles: 40, roadside: 90, post: 85, firewood: 120 },
  mail: { ring: 45, edge: 28, home: 40, softLanding: 20 }, nets: 40, fish: 4, // Euros per fish.
  trial: [60, 120, 220], jump: 60, // Bronze, silver and gold are each paid once.
  sight: 25, forage: 4, coffee: 3, sauna: 12, drift: { points: 600, most: 40 },
  fines: [80, 250, 600], schoolFine: 80, bail: 250, planeRepair: 150,
  tune: [300, 900, 2400, 6000],
  parts: { tyres: [250, 700, 1800], brakes: [200, 600, 1500], weight: [400, 1200, 3000], springs: [300, 800, 2000], gearbox: [600, 1800], diff: 1500, low: 250, rims: 400, tint: 150, wing: 350, paint: 200, exhaust: 300 },
  fuel: 1.8, canister: { litres: 10, price: 40 }, tow: 150,
  burn: 8, // Fuel goes this many times faster than in a real car, because the island is small.
  // price: at the dealer, tank: litres, value: cost of repairing a complete wreck.
  cars: {
    sedan: { tank: 39, value: 400 }, hatch: { tank: 42, value: 500 }, van: { tank: 70, value: 900 }, pickup: { tank: 75, value: 1100 },
    wagon: { tank: 55, value: 700 }, omega: { price: 1200, tank: 75, value: 600 }, e36: { price: 2400, tank: 62, value: 800 },
    passat: { price: 3200, tank: 62, value: 900 }, z3: { tank: 51, value: 1200 }, e46: { price: 7500, tank: 63, value: 1300 },
    superb: { tank: 60, value: 1100 },
    e60: { price: 12000, tank: 70, value: 1800 },
    ponyche: { price: 52000, tank: 64, value: 3800 }, gls: { price: 88000, tank: 90, value: 6100 },
  },
};

// ---- Fuel ----
function savedFuel(data) {
  // Litres left per number plate. A car without an entry has a full tank, so older saves start full.
  return Object.fromEntries(Object.entries(data && typeof data === "object" ? data : {})
    .filter(([plate, v]) => plate.length <= 24 && Number.isFinite(v) && v >= 0 && v <= 120).slice(-80));
}
function carClass(car = myCar) {
  const spec = carSpec(car);
  if (!spec) return null;
  spec.name ??= Object.keys(carSpecs).find((k) => carSpecs[k] === spec);
  return economy.cars[spec.name];
}
function fuelLeft(car = myCar) {
  const kind = carClass(car);
  return kind ? Math.min(kind.tank, s.fuel?.[car.userData.look?.[1]] ?? kind.tank) : 1;
}
const outOfFuel = () => fuelLeft() <= 0;
function setFuel(litres, car = myCar) {
  (s.fuel ??= {})[car.userData.look[1]] = Math.max(0, Math.min(carClass(car).tank, litres));
}
function fuelUsed(spec, load, dt, scale = 1) {
  // A petrol engine drinks about a third of a litre per kilowatt-hour, a diesel a quarter less.
  return dt * scale * (0.0003 + spec.power * load * 0.000094) * (spec.diesel ? 0.75 : 1);
}
function fuelTick(dt) {
  if (!s.car || craft || !carSpec()) return;
  const spec = carSpec(), before = fuelLeft();
  if (before <= 0) {
    if (route.length) route = [];
    return;
  }
  const load = route.length ? 0.18 : Math.abs(telemetry.throttle) * motor.rev;
  const left = before - fuelUsed(spec, load, dt, economy.burn);
  setFuel(left);
  const low = carClass().tank * 0.12;
  if (left <= 0) {
    route = [];
    banner = { top: "Paak on tühi", low: "Peatu ja vajuta 9", until: clock + 5, bad: true };
    bell();
    save();
  } else if (before > low && left <= low) say("Kütus hakkab otsa saama. 9 näitab lähimat tanklat.");
}

// ---- Petrol stations ----
// A point on the road, the direction of the road and the side the station stands on.
const stations = [
  { name: "Hiiu Kütus Kärdla", road: [653, 260.9], turn: -0.47, side: -1 },
  { name: "Hiiu Kütus Luidja", road: [319.9, 364.8], turn: -0.13, side: -1 },
  { name: "Hiiu Kütus Suuremõisa", road: [912.1, 451], turn: 1.39, side: 1 },
  { name: "Hiiu Kütus Emmaste", road: [513.7, 683.6], turn: 1.27, side: 1 },
];
for (const one of stations) {
  const { turn, side } = one, [x, z] = (one.road = worldAt(...one.road)), c = Math.cos(turn), n = Math.sin(turn);
  one.spot = (along, out) => [x + c * along - n * side * out, z + n * along + c * side * out];
  one.at = one.spot(0, 5.9);
  one.pumps = [one.spot(-3, 8.4), one.spot(3, 8.4)];
}
function stationPad(x, z) {
  for (const { road, turn, side } of stations) {
    const dx = x - road[0], dz = z - road[1];
    if (Math.abs(dx) > 18 || Math.abs(dz) > 18) continue;
    const along = dx * Math.cos(turn) + dz * Math.sin(turn), out = (dz * Math.cos(turn) - dx * Math.sin(turn)) * side;
    if (Math.abs(along) < 7.6 && out > 2.5 && out < 14.4) return true;
  }
  return false;
}
function makeStations() {
  // Called while the village is built: the parts join its batches and the pad keeps trees and grass away.
  for (const one of stations) {
    const turn = -one.turn, put = (color, along, out, y, w, h, d, material) => {
      const [x, z] = one.spot(along, out);
      fixed(cube, color, x, y, z, w, h, d, turn, material);
    };
    put(0xf2efe6, 0, 8.4, 4.5, 11, 0.34, 6.4);
    put(0x1f6f8b, 0, 8.4, 4.52, 11.1, 0.16, 6.5);
    for (const along of [-3, 3]) {
      put(0xc9cdca, along, 8.4, 1.9, 0.24, 5.2, 0.24);
      put(0xa8aaa5, along, 8.4, 0.02, 2.3, 0.24, 1, surfaces.concrete);
      put(0xf2efe6, along - 0.6, 8.4, 0.86, 0.72, 1.5, 0.5);
      put(0x1f6f8b, along - 0.6, 8.4, 1.66, 0.74, 0.2, 0.52);
      put(0x14202a, along - 0.6, 8.4, 1.3, 0.5, 0.3, 0.54);
      put(0x202326, along - 0.15, 8.4, 0.95, 0.1, 0.5, 0.2);
    }
    put(0xe9e4d6, 0, 12.8, 1.35, 5.4, 3.1, 2.8);
    put(0x1f6f8b, 0, 12.8, 2.98, 5.8, 0.24, 3.2);
    put(0x22323a, -1, 11.38, 1.45, 2.6, 1.3, 0.08);
    put(0x4b5a5e, 1.7, 11.38, 1.1, 1, 2.2, 0.08);
    // The price sign faces both ways along the road.
    put(0x1f6f8b, -6.6, 5.2, 1.7, 0.24, 3.9, 1.5);
    for (const face of [1, -1]) {
      const [x, z] = one.spot(-6.6 + face * 0.14, 5.2);
      board(x, 2.55, z, 1.3, 1.9, (g, w, h) => {
        g.fillStyle = "#f8f4e8";
        g.fillRect(0, 0, w, h);
        g.fillStyle = "#1f6f8b";
        g.textAlign = "center";
        g.font = `900 ${w * 0.27}px sans-serif`;
        g.fillText("HIIU", w / 2, h * 0.24);
        g.fillText("KÜTUS", w / 2, h * 0.44, w * 0.9);
        g.fillStyle = "#c9393f";
        g.fillText(economy.fuel.toFixed(2).replace(".", ","), w / 2, h * 0.78, w * 0.9);
      }, 0.35, turn + face * pi / 2);
    }
    for (const [x, z] of one.pumps) obstacles.push([x, z, 0.75, 0.75]);
    for (const along of [-1.6, 1.6]) obstacles.push([...one.spot(along, 12.8), 1.6, 1.6]);
  }
}
const atPump = () => stations.find((one) => one.pumps.some(([x, z]) => dist(x, z) < 4.6));
const nearestStation = () => stations.reduce((a, b) => (dist(...a.at) < dist(...b.at) ? a : b));

// ---- Roadside help: 9 ----
const aid = { open: false };
const purse = () => Math.max(0, s.money);
function spend(price) {
  // Help never depends on money: whoever is short pays what is left.
  const paid = Math.min(purse(), Math.round(price));
  s.money -= paid;
  return paid;
}
const repairPrice = () => (carDamage() ? Math.max(50, Math.round((carDamage() / 100) * carClass().value)) : 0);
function openAid() {
  if (!renderer || craft || race || s.jail || intro || mapOpen) return;
  phone = false;
  if (s.car) {
    if (!carSpec()) return say("Teeabi tegeleb autodega.");
    if (route.length || Math.hypot(velocity, ride.side) > 1 || ride.air > 0.1) return say("Peatu enne teeabi kutsumist.");
  } else if (s.scooter || s.ride) return say("Astu maha, siis saad auto juurde tellida.");
  aid.open = true;
}
function aidRows() {
  // text, note, price, what it does. A row without an action is grey.
  const tow = Math.min(economy.tow, purse());
  if (!s.car) return [
    ["Too minu auto siia", drive ? "Töö ajal ei saa" : "Puksiir jätab selle lähimale teele", tow, drive ? null : bringCar],
  ];
  const need = carClass().tank - fuelLeft(), pump = atPump(), broken = carDamage();
  const litres = Math.min(need, purse() / economy.fuel);
  return [
    pump
      ? ["Tangi", need < 1 ? "Paak on täis" : Math.round(litres) + " l  ·  " + economy.fuel.toFixed(2).replace(".", ",") + " €/l", Math.round(litres * economy.fuel), need < 1 || litres < 0.6 ? null : () => refuel(litres)]
      : ["Kanister 10 l", need < 1 ? "Paak on täis" : "Tuuakse kohale", Math.min(economy.canister.price, purse()), need < 1 ? null : canister],
    ["Puksiir garaaži", stars ? "Politsei on kannul" : inGarageBay() ? "Oled juba garaažis" : "Pompsude garaaž, paagis vähemalt 5 l", tow, stars || inGarageBay() ? null : towCar],
    ["Töökoja remont", !broken ? "Auto on korras" : inGarageBay() ? "Kahju " + broken + "%" : "Ainult Pompsude garaažis", repairPrice(), broken && inGarageBay() && purse() ? repairAtGarage : null],
    ["Paranda ise", !broken ? "Auto on korras" : broken <= 25 ? "Peenema töö teeb garaaž" : "Tasuta, kahju jääb 25%", 0, broken > 25 ? repairCar : null],
    ["Näita lähimat tanklat", nearestStation().name, 0, () => { setWaypoint(...nearestStation().at); say(nearestStation().name + "  •  R viib kohale"); }],
    ["Auto teele tagasi", stars ? "Politsei on kannul" : "Kinni jäänud? Lähim vaba koht teel", 0, stars ? null : backToRoad],
  ];
}
function done(top, paid, note = "") {
  banner = { top, low: (paid ? "−" + paid + " €" : "Tasuta") + (note ? "   •   " + note : ""), until: clock + 4 };
  bell();
  save();
}
function refuel(litres) {
  const paid = spend(litres * economy.fuel);
  setFuel(fuelLeft() + litres);
  done("Tangitud", paid, Math.round(litres) + " l");
}
function canister() {
  const paid = spend(economy.canister.price);
  setFuel(fuelLeft() + economy.canister.litres);
  done("Kütus toodi kohale", paid, "10 l");
}
function towCar() {
  const paid = spend(economy.tow);
  resetCarMotion();
  velocity = 0;
  [s.x, s.y] = garageStop;
  yaw = camYaw = pi;
  s.carAt = [s.x, s.y, yaw];
  placeCar(myCar, ...s.carAt);
  if (fuelLeft() < 5) setFuel(5);
  done("Auto on garaažis", paid);
}
function freeRoadSpot(min) {
  // The nearest free place at the edge of a road, at least min metres from the player.
  let best = null;
  for (const road of smoothRoads)
    for (let i = 1; i < road.length; i++) {
      const [a, b] = road[i], [p, q] = road[i - 1], heading = Math.atan2(a - p, q - b);
      const x = a + Math.cos(heading) * 1.9, z = b + Math.sin(heading) * 1.9, d = dist(x, z);
      if (d < min || (best && d >= best.d) || blocked(x, z) || !dryGround(x, z)) continue;
      if (traffic.some(({ car }) => Math.hypot(car.position.x - x, car.position.z - z) < 7)) continue;
      best = { d, at: [x, z, heading] };
    }
  return best;
}
function backToRoad() {
  const best = freeRoadSpot(0);
  if (!best) return say("Vaba kohta ei leidnud.");
  resetCarMotion();
  velocity = 0;
  [s.x, s.y, yaw] = best.at;
  camYaw = yaw;
  s.carAt = best.at;
  placeCar(myCar, ...s.carAt);
  done("Auto on teel", 0);
}
function bringCar() {
  const best = freeRoadSpot(5); // Not on top of the player.
  if (!best) return say("Puksiir ei leidnud vaba kohta.");
  const paid = spend(economy.tow);
  s.carAt = best.at;
  placeCar(myCar, ...s.carAt);
  if (fuelLeft() < 5) setFuel(5);
  done("Auto on teel", paid, Math.round(best.d) + " m kaugusel");
}
function repairAtGarage() {
  // Short of money the workshop repairs as much as the player can pay for.
  const price = repairPrice(), plate = myCar.userData.look[1], paid = spend(price);
  const left = Math.ceil(carDamage() * (1 - paid / price));
  if (left) s.damage[plate] = left;
  else delete s.damage[plate];
  done(left ? "Osa kahjust parandatud" : "Auto on korras", paid, left ? "Kahju " + left + "%" : "");
}
function aidKey(k) {
  if (!aid.open) return false;
  const row = aidRows()[+k - 1];
  if (row?.[3]) {
    aid.open = false;
    row[3]();
  } else if (["9", "e", "escape", "p"].includes(k)) aid.open = false;
  return true;
}
function aidFrame() {
  const h = 110 + aidRows().length * 62;
  return { w: 500, h, x: hudWidth / 2 - 250, y: hudHeight / 2 - h / 2 };
}
function drawAid() {
  if (!aid.open) return;
  const { x, y, w, h } = aidFrame();
  sheet(x, y, w, h);
  txt("Teeabi", x + 24, y + 39, 27, ui.cream, "left", 900);
  txt(s.money + " €", x + w - 24, y + 38, 24, s.money < 0 ? ui.red : ui.green, "right", 800);
  aidRows().forEach(([name, note, price, run], i) => {
    const v = y + 60 + i * 62;
    ctx.globalAlpha = run ? 1 : 0.45;
    box(x + 16, v, w - 32, 54, "#1e2d33", 10);
    box(x + 28, v + 13, 28, 28, ui.cream, 7);
    txt(String(i + 1), x + 42, v + 34, 18, ui.solid, "center", 900);
    txt(name, x + 70, v + 24, 19, ui.cream);
    txt(note, x + 70, v + 44, 15, ui.soft, "left", 500);
    txt(price ? price + " €" : "0 €", x + w - 34, v + 34, 20, ui.gold, "right", 800);
  });
  ctx.globalAlpha = 1;
  txt("9   Sulge", x + w / 2, y + h - 18, 16, ui.soft, "center");
}
function aidClick(px, py) {
  if (!aid.open) return false;
  const { x, y, w, h } = aidFrame(), row = Math.floor((py - y - 60) / 62);
  if (px < x || px > x + w || py < y || py > y + h || row >= aidRows().length) aid.open = false;
  else if (row >= 0) aidKey(String(row + 1));
  return true;
}
// ---- Crashes ----
let crashAt = -9;
function crashCar(speed, towards = [ride.side, velocity]) {
  // speed: metres per second into the obstacle. Parking bumps are free and one crash counts once.
  jobImpact(speed);
  if (!s.car || speed < 7 || !carSpec() || clock - crashAt < 1.2) return;
  crashAt = clock;
  struck = towards;
  vehicleSounds.crash(speed);
  const loss = Math.min(55, Math.round((speed - 5) ** 2 * 0.16));
  if (loss >= 10 || carDamage()+loss >= 100) return damageCar(loss, "Avarii");
  (s.damage ??= {})[myCar.userData.look[1]] = Math.min(100, carDamage() + loss);
}
