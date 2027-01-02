// Pompsu garage: performance parts and looks for each car, kept by number plate in s.builds.
// The engine level stays in s.tune, as in older saves, and helps every car.
const rimStyles = [["Tehase veljed", null], ["Viis kodarat", "five"], ["Topeltkodarad", "double"], ["Mitu kodarat", "multi"], ["Terasveljed", "steel"]];
const paints = [["Tehase värv", null], ["Süsimust", 0x121417], ["Lumivalge", 0xe9edf0], ["Tulipunane", 0xb3141b], ["Merisinine", 0x0d4f9e], ["Metsaroheline", 0x14532d],
  ["Päikesekollane", 0xe9b417], ["Oranž", 0xd9560f], ["Sirel", 0x6b3fa0], ["Türkiis", 0x0b8a8f], ["Hõbe", 0xa9b0b6]];
// Levels are bought one after another. Choices are tried on with ← → and paid once.
const workshopRows = [
  { id: "engine", name: "Mootor", levels: 4 },
  { id: "tyres", name: "Rehvid", levels: 3 },
  { id: "brakes", name: "Pidurid", levels: 3 },
  { id: "weight", name: "Kergendus", levels: 3 },
  { id: "springs", name: "Vedrustus", levels: 3 },
  { id: "gearbox", name: "Käigukast", levels: 2 },
  { id: "diff", name: "Drifti komplekt", choices: ["Pole", "Peal"] },
  { id: "low", name: "Madaldus", choices: ["Tehase kõrgus", "−25 mm", "−50 mm"] },
  { id: "rims", name: "Veljed", choices: rimStyles.map(([name]) => name) },
  { id: "tint", name: "Klaasid", choices: ["Heledad", "Toonitud", "Tumedad", "Limusiin"] },
  { id: "wing", name: "Tagatiib", choices: ["Ilma tiivata", "Tiib"] },
  { id: "paint", name: "Värv", choices: paints.map(([name]) => name) },
  { id: "exhaust", name: "Väljalase", choices: ["Tehase summuti", "Straight pipe", "Straight pipe + leegid"] },
];
const workshop = { open: false, row: 0, tried: null, note: "", car: null, was: null };
function savedBuilds(data) {
  // The save is read before workshopRows exists, so the highest levels are written out here.
  const most = { tyres: 3, brakes: 3, weight: 3, springs: 3, gearbox: 2, diff: 1, low: 2, rims: 4, tint: 3, wing: 1, paint: 10, exhaust: 2 };
  const clean = (b) => Object.fromEntries(Object.keys(most).filter((id) => Number.isInteger(b[id]) && b[id] > 0 && b[id] <= most[id]).map((id) => [id, b[id]]));
  return Object.fromEntries(Object.entries(data && typeof data === "object" ? data : {})
    .filter(([plate, b]) => plate.length <= 24 && b && typeof b === "object").slice(-60).map(([plate, b]) => [plate, clean(b)]));
}
const buildOf = (car) => s.builds?.[car.userData.look?.[1]];
const partLevel = (id) => (id === "engine" ? s.tune : buildOf(myCar)?.[id]) || 0;
function fitParts(b = buildOf(myCar) || {}, engine = s.tune || 0, parts = tuning) {
  // Read by driveFourWheels before every step.
  // Each level adds 10% to the previous level's power.
  parts.power = 1.1 ** Math.max(0, Math.min(4, engine));
  parts.shift = 0.2 - 0.07 * (b.gearbox || 0);
  parts.grip = 1 + 0.035 * (b.tyres || 0) + 0.01 * (b.springs || 0);
  parts.brake = 1 + 0.07 * (b.brakes || 0);
  parts.mass = 1 - 0.035 * (b.weight || 0);
  parts.soft = 1 - 0.17 * (b.springs || 0);
}
const darkGlass = [];
function dressCar(car, build = {}) {
  // Puts the bought look on a car from blenderCar. Without a build it is the factory car again.
  const u = car.userData;
  u.dressed = build;
  if (!u.rim) return;
  const { at } = carBodies[u.look[2] in carBodies ? u.look[2] : "e36"], paint = (u.paint ??= u.shell.children.map((m) => m.material).find((m) => m?.clearcoat === 1 && !m.transparent));
  u.drop = (build.low || 0) * 0.025;
  u.shell.position.y = -u.drop;
  u.colour ??= paint.color.getHex();
  paint.color.setHex(paints[build.paint || 0][1] ?? u.colour);
  if (build.tint && !darkGlass[build.tint]) {
    const glass = (darkGlass[build.tint] = clearGlass.clone());
    glass.opacity = [0, 0.7, 0.86, 0.96][build.tint];
    glass.color.setHex(0x07090a);
  }
  u.panes ??= u.shell.children.filter((m) => m.material === clearGlass || m.userData.originalGlass);
  u.factoryGlass ??= u.panes[0]?.material || clearGlass;
  for (const pane of u.panes) pane.material = darkGlass[build.tint] || u.factoryGlass;
  const rim = rimStyles[build.rims || 0][1] || at.rim;
  if ((u.rims || at.rim) !== rim) for (const { wheel } of u.wheels) {
    wheel.clear();
    modelledBody(wheel, rim, paint);
    if (wheel.parent.position.x < 0) wheel.children.forEach((m) => (m.rotation.y = pi));
  }
  u.rims = rim;
  if (u.wing) u.shell.remove(u.wing);
  u.wing = null;
  if (build.wing) {
    // On the roof of a hatchback, on the boot of anything else.
    const hatch = !!at.roofSpoiler || at.glass[3] > at.L - 0.45, wing = (u.wing = new T.Group());
    const [y, z] = at.roofSpoiler ?? (hatch ? [at.roof - 0.02, at.glass[2] + 0.1] : [at.belt + 0.2, at.L - 0.22]);
    const w = at.W * (hatch ? 1.35 : 1.55);
    model(wing, rounded(w, 0.03, 0.24, 0.012), paint, 0, y, z).rotation.x = 0.1;
    for (const f of [-1, 1]) {
      if (!hatch) model(wing, cube, carParts.dark, f * w * 0.32, y - 0.12, z - 0.02, 0.03, 0.24, 0.1);
      model(wing, cube, paint, f * w * 0.5, y + 0.01, z, 0.02, 0.1, 0.25);
    }
    u.shell.add(wing);
  }
}
function openWorkshop() {
  const w = workshop;
  if (!myCar.userData.rim) return say("Selle auto jaoks siin osi pole.");
  Object.assign(w, { open: bmwOpen = true, row: 0, tried: { ...buildOf(myCar) }, note: "" });
  bmwStudio.room ??= bmwRoom();
  bmwStudio.turn = 0.86;
  for (const { preview } of bmwStudio.cars.values()) preview.visible = false;
  // A twin of the car on the stand, so the real one keeps its place and state.
  w.car = vehicle(myCar.userData.look);
  scene.remove(w.car);
  w.car.position.set(0, 0, 0);
  w.car.rotation.set(0, 0, 0);
  w.car.userData.driver.visible = false;
  bmwStudio.room.plinth.add(w.car);
  dressCar(w.car, w.tried);
  keysOpen = false;
  keys = {};
  quiet();
}
function closeWorkshop() {
  bmwStudio.room.plinth.remove(workshop.car);
  Object.assign(workshop, { open: false, car: null, tried: null });
}
function workshopPrice(row = workshopRows[workshop.row]) {
  // Null: nothing to buy in this row.
  const own = partLevel(row.id);
  if (row.levels) return own >= row.levels ? null : row.id === "engine" ? economy.tune[own] : economy.parts[row.id][own];
  const want = workshop.tried[row.id] || 0;
  return want === own ? null : want ? economy.parts[row.id] : 0;
}
function buyPart() {
  const w = workshop, row = workshopRows[w.row], price = workshopPrice(row);
  if (price === null) return (w.note = row.levels ? "Kõrgeim tase on olemas" : "Vali ← → teine variant");
  if (s.money < price) return (w.note = "Puudub " + (price - s.money) + " €");
  s.money -= price;
  if (row.id === "engine") s.tune = (s.tune || 0) + 1;
  else {
    const plate = myCar.userData.look[1], next = row.levels ? partLevel(row.id) + 1 : w.tried[row.id] || 0;
    s.builds = { ...s.builds, [plate]: { ...s.builds?.[plate], [row.id]: next } };
    w.tried[row.id] = next;
  }
  w.note = "";
  bell();
  save();
}
function pickRow(i) {
  // An unpaid choice goes back when another row is picked.
  const w = workshop, left = workshopRows[w.row];
  if (left.choices) w.tried[left.id] = partLevel(left.id);
  w.row = (i + workshopRows.length) % workshopRows.length;
  w.note = "";
  dressCar(w.car, w.tried);
}
function workshopAction(k) {
  const w = workshop, row = workshopRows[w.row];
  if (typeof k === "number") return pickRow(k);
  if (k === "arrowup" || k === "arrowdown") pickRow(w.row + (k === "arrowup" ? -1 : 1));
  else if ((k === "arrowleft" || k === "arrowright") && row.choices) {
    w.tried[row.id] = ((w.tried[row.id] || 0) + (k === "arrowleft" ? row.choices.length - 1 : 1)) % row.choices.length;
    w.note = "";
    dressCar(w.car, w.tried);
  } else if (k === "a" || k === "d") bmwStudio.turn += k === "a" ? -0.38 : 0.38;
  else if (k === "enter") buyPart();
  else if (k === "escape" || k === "j") {
    closeWorkshop();
    bmwOpen = false;
  }
}
function drawWorkshop() {
  const w = workshop, { x, y, sky, white, muted, dark, button } = studioFrame("T Ö Ö K O D A", myCar.userData.kit?.name || carSpec().title || "WMB E36", myCar.userData.look[1], w.car);
  const top = y + 46, step = Math.min(39, Math.floor(480 / workshopRows.length)), height = step - 4;
  workshopRows.forEach((row, i) => {
    const b = top + i * step, sel = w.row === i, own = partLevel(row.id), price = workshopPrice(row);
    box(x, b, 406, height, sel ? white : "#1b3148", 10);
    txt(row.name, x + 16, b + 24, 17, sel ? dark : white);
    if (row.levels) for (let n = 0; n < row.levels; n++) box(x + 150 + n * 26, b + 13, 21, 9, n < own ? "#2fa36b" : sel ? "#c3d0dc" : "#35506b", 4);
    else txt((sel ? "‹ " : "") + row.choices[(sel ? w.tried[row.id] : own) || 0] + (sel ? " ›" : ""), x + 150, b + 24, 16, sel ? dark : muted);
    if (row.levels || sel) txt(price === null ? (row.levels ? "Valmis" : "Peal") : price ? price + " €" : "Tasuta", x + 392, b + 24, 16, sel ? dark : sky, "right");
    button(x, b, 406, height, i);
  });
  // What the picked part does, before and after.
  const spec = carSpec(), row = workshopRows[w.row], own = buildOf(myCar) || {}, up = row.levels && partLevel(row.id) < row.levels ? 1 : 0;
  const read = (b, engine) => {
    fitParts(b, engine);
    return [Math.round(spec.power * tuning.power), Math.round(spec.mass * tuning.mass), Math.round((spec.hold * tuning.grip / 9.81) * 100) / 100, Math.round(spec.stop / tuning.brake)];
  };
  const now = read(own, s.tune || 0), then = read(row.id === "engine" ? own : { ...own, [row.id]: partLevel(row.id) + up }, (s.tune || 0) + (row.id === "engine" ? up : 0));
  fitParts();
  [["Võimsus", " kW"], ["Kaal", " kg"], ["Külgpidamine", " g"], ["Pidurdus 100–0", " m"]].forEach(([name, unit], i) => {
    const c = x + (i % 2) * 208, r = y + 540 + Math.floor(i / 2) * 25, changed = up && now[i] !== then[i];
    txt(name, c, r, 15, muted);
    txt(changed ? now[i] + " › " + then[i] + unit : now[i] + unit, c + 198, r, 15, changed ? "#7ff0b0" : white, "right");
  });
  const price = workshopPrice(), text = w.note || (price === null ? "Olemas" : price ? "Osta  ·  " + price + " €" : "Pane tagasi  ·  tasuta");
  box(x, y + 590, 406, 60, w.note ? "#ffb58a" : sky, 13);
  txt("Enter    " + text, x + 203, y + 628, 21, dark, "center", 900);
  button(x, y + 590, 406, 60, "enter");
  txt("↑ ↓ Osa    ← → Variant", x, y + 709, 19, white);
  txt("Esc    Valmis", x + 406, y + 709, 19, white, "right");
  button(x + 246, y + 666, 160, 63, "escape");
  if (row.choices) {
    button(x + 120, top + w.row * step, 90, height, "arrowleft");
    button(x + 210, top + w.row * step, 110, height, "arrowright");
  }
}
