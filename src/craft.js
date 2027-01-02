// Things that leave the road: a small aeroplane, a parachute and motorboats, with a job for each.
// `craft` is what the player is steering now, or null. It is never saved: a reload puts you back on land.
let craft = null, errand = null, craftHide = 0, craftHint = 0;
const crafts = [], drops = [], nets = [];
let wakeMesh, wakeAt = 0, wakeDue = 0, goalRing, canopy, footShade;
const wakes = [], craftPoint = new T.Vector3();
const craftRules = {
  plane: { name: "Lennuk", reach: 7, tone: 1.7, lift: 16, stall: 13.5, ceiling: 140, repair: economy.planeRepair },
  boat: { name: "Mootorpaat", reach: 9, tone: 0.75, top: 17 },
};
const craftSeat = { seat: [0.66, 0.42], feet: [0.15, 0.24, -0.22], hands: [0.17, 1.06, -0.12], lean: 0.02 };
const afloat = (x, z) => x > MAP.x && z > MAP.z && x < MAP.x + MAP.w && z < MAP.z + MAP.h && !dryGround(x, z) && ground(x, z) < SEA - 0.35 && !piers.some(([a, b, t, half]) => Math.abs((x - a) * cos(t) + (z - b) * sin(t)) < half + 1 && Math.abs((z - b) * cos(t) - (x - a) * sin(t)) < 5);

// ---- Models. They face -z and stand on y = 0 like the cars ----
function craftPaint(color, rough = 0.32) {
  return new T.MeshPhysicalMaterial({ color, roughness: rough, clearcoat: 0.8, clearcoatRoughness: 0.12, side: T.DoubleSide });
}
function stickName(parent, name, tone, fn) {
  // Letters on a curved side: fn gives the surface from left to right and bottom to top.
  const map = canvasTexture(512, 96, (g, w) => { g.fillStyle = tone; g.font = "800 86px Arial"; g.textAlign = "center"; g.fillText(name, w / 2, 79, w - 8); });
  const uv = [], sign = patchMesh(parent, new T.MeshStandardMaterial({ map, transparent: true, roughness: 0.4, side: T.DoubleSide }), 20, 6, fn);
  for (let j = 0; j <= 6; j++) for (let i = 0; i <= 20; i++) uv.push(i / 20, j / 6);
  sign.geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
}
function planeModel() {
  // The meshes come from planemesh.js; the moving surfaces are separate groups on their hinges.
  const plane = new T.Group(), parts = {};
  const paints = {
    base: craftPaint(0xd8700c), glass: new T.MeshPhysicalMaterial({ color: 0x10191f, roughness: 0.04, metalness: 0.25, transparent: true, opacity: 0.45, envMapIntensity: 1.6, side: T.DoubleSide }),
    internals_alu: mat(0x9a9fa3), internals_b: mat(0x17191c), mirror: craftPaint(0xc6cbd0, 0.15), prop: craftPaint(0x17191c), tires: mat(0x17181a),
  };
  const bytes = (text, Kind) => new Kind(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer);
  for (const [name, { pivot, mesh }] of Object.entries(planeMesh)) {
    const group = parts[name] = new T.Group();
    group.position.set(...pivot);
    plane.add(group);
    for (const [paint, [p, n, i]] of Object.entries(mesh)) {
      const shape = new T.BufferGeometry();
      shape.setAttribute("position", new T.BufferAttribute(Float32Array.from(bytes(p, Int16Array), (v) => v / 1000), 3));
      shape.setAttribute("normal", new T.BufferAttribute(bytes(n, Int8Array), 3, true));
      shape.setIndex(new T.BufferAttribute(bytes(i, Uint16Array), 1));
      const piece = new T.Mesh(shape, paints[paint] || paints.base);
      piece.castShadow = paint !== "glass";
      group.add(piece);
    }
  }
  const blur = model(plane, new T.CircleGeometry(1.05, 40), new T.MeshBasicMaterial({ color: 0x20262a, transparent: true, opacity: 0.13, depthWrite: false, side: T.DoubleSide }), 0, 1.23, -3.27);
  const beacon = model(plane, round, new T.MeshBasicMaterial({ color: 0xff2a1a }), 0, 2.75, 3.3, 0.05, 0.05, 0.05);
  plane.userData = { ...parts, blur, beacon };
  return plane;
}

function boatModel(tone, name) {
  const boat = new T.Group(), hull = craftPaint(tone), white = craftPaint(0xf0efe8, 0.4), inside = new T.MeshStandardMaterial({ color: 0xcfcabb, roughness: 0.8, side: T.DoubleSide }), dark = mat(0x1b1f22), steel = mat(0xc3c9cb);
  const L = 2.7;
  // Half width, rail height and keel height along the boat; the bow is at -z.
  const line3 = (z) => { const q = Math.max(0, Math.min(1, (-z - 0.1) / 2.6)); return [1.02 * Math.sqrt(Math.max(0, 1 - q ** 2.4)) + 0.02, 0.62 + 0.27 * q * q, -0.34 + 0.72 * q ** 3]; };
  const at3 = (u, z, scale = 1, floor = -9) => { const [w, top, keel] = line3(z), s1 = u * 2 - 1, k = Math.abs(s1); return [Math.sign(s1) * k ** 0.7 * w * scale, Math.max(floor, keel + (top - keel) * k ** 1.7), z]; };
  const along = (v) => 2.5 - (1 - (1 - v) ** 1.4) * (2.5 + L);
  patchMesh(boat, hull, 32, 44, (u, v) => at3(u, along(v)));
  patchMesh(boat, white, 32, 44, (u, v) => { const p = at3(u < 0.5 ? u * 0.12 : 1 - (1 - u) * 0.12, along(v)); return [p[0] * 1.012, p[1], p[2]]; });
  patchMesh(boat, inside, 32, 30, (u, v) => at3(u, 2.46 - v * 3.9, 0.93, 0.16));
  patchMesh(boat, white, 24, 4, (u, v) => { const [x, y] = at3(u, 2.5); return [x, y + (0.52 - y) * v, 2.5]; });
  patchMesh(boat, white, 20, 24, (u, v) => { const z = -1.1 - v * 1.58, [w, top] = line3(z), k = u * 2 - 1; return [k * w * 0.97, top + 0.02 + 0.1 * (1 - k * k) * (1 - v * 0.6), z]; });
  patchMesh(boat, white, 12, 3, (u, v) => { const [w, top, keel] = line3(-1.1), k = u * 2 - 1, y = 0.16 + v * (top - 0.14 + 0.1 * (1 - k * k)); return [k * w * 0.93 * Math.min(1, (y - keel) / (top - keel)) ** (0.7 / 1.7), y, -1.1]; });
  for (const f of [-1, 1]) {
    const rail = [];
    for (let i = 0; i <= 18; i++) { const z = 2.5 - (i / 18) * 5.2, [w, top] = line3(z); rail.push(new T.Vector3(f * (w + 0.01), top, z)); }
    model(boat, new T.TubeGeometry(new T.CatmullRomCurve3(rail), 40, 0.055, 8), dark, 0, 0, 0);
    const bar = [[0.86, 0.72, -0.95], [0.84, 1.02, -1.2], [0.6, 1.14, -1.9], [0.12, 1.2, -2.45]].map(([x, y, z]) => new T.Vector3(f * x, y, z));
    model(boat, new T.TubeGeometry(new T.CatmullRomCurve3(bar), 24, 0.018, 6), steel, 0, 0, 0);
    for (const [x, y, z] of [[0.75, 1.07, -1.5], [0.42, 1.17, -2.15]]) bone(boat, steel, [f * x, 0.7, z], [f * x, y, z], 0.014);
    stickName(boat, name, "#14202b", (u, v) => { const [x, y, z] = at3(f < 0 ? 0.075 - v * 0.055 : 0.925 + v * 0.055, 0.55 + (u - 0.5) * 1.5 * -f); return [x + f * 0.012, y, z]; });
    for (const z of [-0.75, 1.75]) model(boat, new T.CapsuleGeometry(0.09, 0.26, 4, 10), white, f * 1.13, 0.36, z);
  }
  // Helm, windscreen, seats, crates and the outboard engine.
  model(boat, rounded(1.5, 0.5, 0.34, 0.08), white, 0, 0.62, -0.86);
  model(boat, rounded(1.36, 0.12, 0.05, 0.03), dark, 0, 0.78, -0.665);
  patchMesh(boat, clearGlass, 20, 6, (u, v) => { const a = (u * 2 - 1) * 1.15; return [sin(a) * (0.86 - v * 0.05), 0.82 + v * 0.42, -0.55 - cos(a) * 0.5 + v * 0.16]; });
  const wheel = model(boat, new T.TorusGeometry(0.16, 0.017, 8, 24), dark, 0, 0.98, -0.55);
  wheel.rotation.x = -0.5;
  model(boat, rounded(0.5, 0.12, 0.44, 0.05), white, 0, 0.52, 0.42);
  model(boat, rounded(0.48, 0.42, 0.08, 0.05), white, 0, 0.8, 0.68);
  model(boat, rounded(0.3, 0.36, 0.3, 0.05), white, 0, 0.32, 0.45);
  model(boat, rounded(1.5, 0.12, 0.42, 0.05), white, 0, 0.5, 2.05);
  model(boat, rounded(1.4, 0.32, 0.34, 0.05), white, 0, 0.3, 2.08);
  model(boat, rounded(0.6, 0.3, 0.44, 0.03), mat(0x2f6fb3), 0.42, 0.33, 1.35);
  model(boat, new T.TorusGeometry(0.24, 0.07, 10, 26), mat(0xe25a2a), -0.72, 0.52, 1.2).rotation.y = pi / 2;
  model(boat, rounded(0.4, 0.46, 0.46, 0.12), dark, 0, 0.88, 2.8);
  model(boat, rounded(0.41, 0.06, 0.47, 0.02), hull, 0, 0.8, 2.8);
  model(boat, cube, dark, 0, 0.3, 2.78, 0.16, 0.9, 0.24);
  model(boat, round, dark, 0, -0.42, 2.84, 0.1, 0.1, 0.34);
  bone(boat, steel, [0.8, 0.6, 2.4], [0.8, 1.75, 2.55], 0.016);
  [0x1b75bb, 0x17191c, 0xf4f3ee].forEach((c, i) => model(boat, cube, c, 0.8, 1.66 - i * 0.11, 2.83, 0.012, 0.11, 0.52));
  compact(boat);
  return boat;
}
function chuteModel() {
  const g = new T.Group(), tones = [0x1b75bb, 0x1b1d20, 0xf2f1ec].map((color) => new T.MeshStandardMaterial({ color, roughness: 0.85, side: T.DoubleSide }));
  const cloth = (a, z, low) => { const r = 3.1 - low; return [sin(a) * r, 2.35 + cos(a) * r + (low ? 0 : 0.13 * Math.abs(cos(a * 9))), z]; };
  for (let i = 0; i < 9; i++)
    for (const low of [0, 0.24])
      patchMesh(g, tones[i % 3], 8, 6, (u, v) => cloth(-1.02 + ((i + u) / 9) * 2.04, -1.05 + v * 2.1, low * Math.sqrt(1 - v * 0.98)));
  for (const f of [-1, 1])
    for (const k of [0.25, 0.6, 0.98])
      for (const z of [-0.9, 0.7]) {
        const [x, y] = cloth(f * k, z, 0.24);
        bone(g, 0xd8d6cc, [f * 0.2, 1.95, 0], [x, y, z], 0.007);
      }
  compact(g);
  g.visible = false;
  scene.add(g);
  return g;
}

// ---- Where they wait ----
function addCraft(kind, obj, x, z, heading) {
  const one = { kind, obj, x, z, heading, alt: 0, speed: 0, slip: 0, vy: 0, pitch: 0, roll: 0, pitchRate: 0, rollRate: 0, throttle: 0, power: 0, air: 0, start: [x, z, heading], ...craftRules[kind] };
  scene.add(obj);
  if (kind === "plane") obstacles.push((one.wall = [x, z, 3.4, 3.4]));
  crafts.push(one);
  restCraft(one);
  return one;
}
function restCraft(one) {
  // Stand still where it is now.
  one.speed = one.slip = one.vy = one.pitch = one.roll = one.pitchRate = one.rollRate = one.throttle = one.power = one.air = 0;
  one.alt = one.kind === "plane" ? ground(one.x, one.z) + 0.07 : SEA;
  if (one.wall) [one.wall[0], one.wall[1]] = [one.x, one.z];
  poseCraft(one, 0);
}
function sendHome(one) {
  [one.x, one.z, one.heading] = one.start;
  restCraft(one);
}
function mooring(x, z) {
  // Deep enough water next to a bank where people can stand.
  for (let r = 3; r < 70; r += 1.5)
    for (let a = 0; a < 6.28; a += 2 / r) {
      const u = x + cos(a) * r, v = z + sin(a) * r;
      let open = true, bank = false;
      for (let t = 0; t < 6.28; t += 0.52) {
        open &&= afloat(u + cos(t) * 3.4, v + sin(t) * 3.4);
        bank ||= dryGround(u + cos(t) * 8, v + sin(t) * 8) && !blocked(u + cos(t) * 8, v + sin(t) * 8);
      }
      if (open && bank && seaCells(u, v).length > 250) return [u, v];
    }
  return null;
}
function seaCells(x, z, most = 1600) {
  // Every 6-unit square a boat can reach from here, nearest first.
  const seen = new Set(["0:0"]), cells = [[0, 0]];
  for (let i = 0; i < cells.length && cells.length < most; i++)
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const p = cells[i][0] + a, q = cells[i][1] + b, key = p + ":" + q;
      if (seen.has(key)) continue;
      seen.add(key);
      if (afloat(x + p * 6, z + q * 6)) cells.push([p, q]);
    }
  return cells.map(([p, q]) => [x + p * 6, z + q * 6]);
}
function makeCrafts() {
  detailMaterials();
  piers.push([fishingBank[0] + 4.4, fishingBank[1], 0, 3.6]);
  const [rx, rz, w] = runway;
  addCraft("plane", planeModel(), rx - w + 5.5, rz, pi / 2);
  const harbours = [[landmarks.find((one) => one.icon === "⚓").at, 0x1f4e79, "MERIKE"], [places[7], 0xa8322a, "KATARIINA"], [places[6], 0x1f6b52, "LEIGER"]];
  for (const [at, tone, name] of harbours) {
    const spot = mooring(...at);
    if (spot) addCraft("boat", boatModel(tone, name), ...spot, Math.atan2(spot[0] - at[0], at[1] - spot[1]) + pi / 2);
  }
  canopy = chuteModel();
  footShade = avatar.children.find((m) => m.geometry?.type === "PlaneGeometry");
  const foam = canvasTexture(64, 64, (g) => {
    const glow = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    glow.addColorStop(0, "#fff");
    glow.addColorStop(0.55, "#777");
    glow.addColorStop(1, "#000");
    g.fillStyle = glow;
    g.fillRect(0, 0, 64, 64);
  });
  const flat = new T.PlaneGeometry(1, 1).rotateX(-pi / 2);
  wakeMesh = new T.InstancedMesh(flat, new T.MeshBasicMaterial({ map: foam, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false }), 270);
  wakeMesh.frustumCulled = false;
  scene.add(wakeMesh);
  for (let i = 0; i < 270; i++) {
    wakes.push({ x: 0, z: 0, u: 0, v: 0, age: 9, size: 1 });
    wakeMesh.setMatrixAt(i, new T.Matrix4().makeScale(0, 0, 0));
    wakeMesh.setColorAt(i, new T.Color(0));
  }
  // The ring that marks where the mail should land.
  goalRing = new T.Group();
  const glow = new T.MeshBasicMaterial({ color: 0xf2c14e, transparent: true, opacity: 0.85, side: T.DoubleSide });
  for (const r of [6, 14]) model(goalRing, new T.RingGeometry(r - 0.35, r, 48).rotateX(-pi / 2), glow, 0, 0.6, 0);
  model(goalRing, new T.CylinderGeometry(0.5, 0.5, 60, 12, 1, true), new T.MeshBasicMaterial({ color: 0xf2c14e, transparent: true, opacity: 0.3, depthWrite: false, side: T.DoubleSide }), 0, 30, 0);
  goalRing.visible = false;
  scene.add(goalRing);
  for (let i = 0; i < 3; i++) {
    const g = new T.Group();
    model(g, rounded(0.7, 0.5, 0.5, 0.04), 0xb98a52, 0, 0.3, 0);
    model(g, cube, 0xe3b91f, 0, 0.3, 0, 0.74, 0.1, 0.54);
    const sail = new T.Group();
    g.add(sail);
    model(sail, new T.SphereGeometry(1.1, 18, 8, 0, pi * 2, 0, 1.35), new T.MeshStandardMaterial({ color: 0xe25a2a, roughness: 0.9, side: T.DoubleSide }), 0, 1.6, 0);
    for (const f of [-1, 1]) for (const e of [-1, 1]) bone(sail, 0xd8d6cc, [f * 0.25, 0.5, e * 0.2], [f * 0.75, 1.85, e * 0.75], 0.01);
    g.visible = false;
    g.userData = { sail };
    scene.add(g);
    drops.push(g);
  }
  for (let i = 0; i < 4; i++) {
    const g = new T.Group();
    model(g, round, 0xe2562a, 0, 0.1, 0, 0.42, 0.36, 0.42);
    bone(g, 0x2b2f33, [0, 0.2, 0], [0, 2, 0], 0.025);
    model(g, cube, 0xf2c14e, 0.27, 1.8, 0, 0.5, 0.32, 0.02);
    for (let k = 1; k < 7; k++) model(g, round, 0xf4efe2, k * 0.55, 0.02, sin(k) * 0.2, 0.09, 0.09, 0.09);
    compact(g);
    g.visible = false;
    scene.add(g);
    nets.push(g);
  }
}

// ---- Getting in and out ----
function nearCraft() {
  if (!renderer || craft || !s.foot || s.car || s.jail || race) return null;
  return crafts.find((one) => dist(one.x, one.z) < one.reach) || null;
}
function boardCraft(one) {
  craft = one;
  gps = null;
  craft.home = [s.x, s.y];
  if (one.wall) one.wall[0] = -9999;
  route = [];
  keys = {};
  velocity = hop = hopSpeed = craftHide = 0;
  armed = null;
  [s.x, s.y, yaw] = [one.x, one.z, one.heading];
  camYaw = yaw;
  orbitLook.azimuth = orbitLook.pitch = orbitLook.toAzimuth = orbitLook.toPitch = eyeLook.azimuth = eyeLook.pitch = 0;
  craftHint = clock + 16;
}
function landHero(x, z) {
  // Back on foot. Always on dry, open ground.
  craft = null;
  route = [];
  [s.x, s.y] = [x, z];
  s.foot = true;
  velocity = 0;
  hop = hopSpeed = 0;
  keys = {};
  cameraHeight = null;
  loosenHero();
  if (canopy) canopy.visible = false;
  if (footShade) footShade.visible = true;
  heroHead.visible = true;
  save();
}
function footing(x, z, far) {
  for (let r = 2.6; r <= far; r += 0.6)
    for (let a = 0; a < 6.28; a += 0.4) {
      const u = x + cos(a + yaw) * r, v = z + sin(a + yaw) * r;
      if (dryGround(u, v) && !blocked(u, v)) return [u, v];
    }
  return null;
}
function leaveCraft() {
  if (craft.kind === "chute") return;
  if (craft.kind === "plane" && craft.air) return jumpOut();
  if (Math.abs(craft.speed) > 3) return say("Enne peatu, siis saad välja.");
  // Its own wall comes back first, so that you step out beside it.
  if (craft.wall) [craft.wall[0], craft.wall[1]] = [craft.x, craft.z];
  const spot = footing(craft.x, craft.z, craft.reach);
  if (!spot && craft.wall) craft.wall[0] = -9999;
  if (!spot) return say("Siin pole kohta, kuhu astuda. Sõida kaldale lähemale.");
  const one = craft;
  if (errand) endErrand("Töö jäi pooleli");
  restCraft(one);
  landHero(...spot);
}
function jumpOut() {
  if (craft.alt - Math.max(SEA, ground(craft.x, craft.z)) < 28) return say("Liiga madal hüppeks. Tõuse kõrgemale.");
  const one = craft, { x, z, alt, heading, speed } = one;
  if (errand) endErrand("Töö jäi pooleli");
  sendHome(one);
  craft = { kind: "chute", x, z, alt: alt - 1, heading, speed: speed * 0.7, vy: 0, open: 0, home: one.home };
  craftHint = clock + 9;
}
function craftTrouble(text, low) {
  // The camera stays at the wreck while it burns, then you wake up in the bin behind Selver.
  const one = craft;
  if (errand) endErrand("");
  if (one.repair) s.money -= one.repair;
  one.wreck = 4;
  one.speed = one.vy = 0;
  keys = {};
  blast(one.x, one.alt, one.z);
  vehicleSounds.crash(30);
  banner = { top: "Said surma", low: text + "  •  −" + one.repair + " €", until: clock + 4, bad: true };
}
// Comic only: fire, smoke and a dustbin. Nothing bloody.
let flames = null, waking = 0;
function blast(x, y, z) {
  if (!flames) {
    const glow = canvasTexture(64, 64, (g) => {
      const fade = g.createRadialGradient(32, 32, 2, 32, 32, 31);
      fade.addColorStop(0, "#fff");
      fade.addColorStop(0.6, "rgba(255,255,255,.75)");
      fade.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = fade;
      g.fillRect(0, 0, 64, 64);
    });
    flames = Array.from({ length: 22 }, (_, i) => {
      const smoke = i > 11;
      const m = new T.Sprite(new T.SpriteMaterial({ map: glow, color: smoke ? 0x2b2826 : i % 2 ? 0xffb02e : 0xff5a1f,
        transparent: true, depthWrite: false, blending: smoke ? T.NormalBlending : T.AdditiveBlending }));
      scene.add(m);
      return m;
    });
  }
  for (const m of flames) {
    m.visible = true;
    m.position.set(x, y + 0.8, z);
    m.userData = { x: (Math.random() - 0.5) * 7, y: Math.random() * 5, z: (Math.random() - 0.5) * 7, age: 0 };
  }
}
function wreckTick(dt) {
  for (const m of flames || []) {
    if (!m.visible) continue;
    const d = m.userData, smoke = m.material.blending === T.NormalBlending;
    d.age += dt;
    const life = smoke ? 3.8 : 1.4, t = d.age / life, slow = Math.exp(-d.age * 2.2);
    if (t >= 1) { m.visible = false; continue; }
    m.position.x += d.x * slow * dt;
    m.position.z += d.z * slow * dt;
    m.position.y += (d.y * slow + (smoke ? 1.6 : 0.4)) * dt;
    m.scale.setScalar(1 + (smoke ? 7 : 5) * Math.sqrt(t));
    m.material.opacity = (1 - t) * (smoke ? 0.7 : 1);
  }
  const one = craft;
  if (!one?.wreck || (one.wreck -= dt) > 0) return;
  delete one.wreck;
  sendHome(one);
  const [x, z] = trashBin.out;
  landHero(x, z);
  yaw = camYaw = trashBin.face;
  waking = 3.2;
  banner = { top: "Ärkasid Selveri prügikastis", low: "Lennuk viidi remonti lennujaama", until: clock + 4 };
}
function wakeTick(dt) {
  // The saved spot is beside the bin; only the picture is inside it.
  if (!waking) return;
  waking = Math.max(0, waking - dt);
  if (!waking) return;
  const [x, z] = trashBin.at, rise = Math.min(1, Math.max(0, 2.6 - waking));
  hero.visible = avatar.visible = true;
  avatar.position.set(x, ground(x, z) - 0.75 + rise * 0.55, z);
  avatar.rotation.set(0, -trashBin.face, 0, "YXZ");
  trashBin.lid.rotation.x = -1.9 * Math.min(1, rise * 2);
  camera.rotation.order = "XYZ";
  const cx = x + sin(trashBin.face) * 4.2, cz = z - cos(trashBin.face) * 4.2;
  camera.position.set(cx, ground(cx, cz) + 2.4, cz);
  camera.lookAt(x, ground(x, z) + 0.9, z);
  cameraHeight = null;
}

// ---- Steering. Called from update() instead of walking ----
function steerCraft(dt) {
  if (craft.wreck) return;
  const input = +(keys.d || keys.arrowright || 0) - +(keys.a || keys.arrowleft || 0);
  const turn = input * prefs.steering * (prefs.invert ? -1 : 1);
  if (craft.kind === "plane") flyPlane(turn, dt);
  else if (craft.kind === "boat") sailBoat(turn, dt);
  else if (craft.kind === "ladder") climbLadder(dt);
  else glide(turn, dt);
  if (!craft) return;
  // Turn back gently at the edge of the world.
  const x = Math.max(MAP.x + 8, Math.min(MAP.x + MAP.w - 8, craft.x)), z = Math.max(MAP.z + 8, Math.min(MAP.z + MAP.h - 8, craft.z));
  if (x !== craft.x || z !== craft.z) {
    craft.x = x;
    craft.z = z;
    const back = Math.atan2(MAP.x + MAP.w / 2 - x, z - MAP.z - MAP.h / 2);
    craft.heading += Math.atan2(sin(back - craft.heading), cos(back - craft.heading)) * Math.min(1, dt * 1.6);
    if (clock > until) say("Edasi on avameri. Pöörame tagasi saare poole.");
  }
  [s.x, s.y, yaw] = [craft.x, craft.z, craft.heading];
  velocity = craft.speed;
}
function treeAt(x, z, y) {
  const a = Math.floor(x / 24), b = Math.floor(z / 24);
  for (let j = b - 1; j <= b + 1; j++)
    for (let i = a - 1; i <= a + 1; i++)
      for (const t of treeCells.get(i + ":" + j) || []) if (Math.hypot(t.x - x, t.z - z) < 1.3 && y < t.y + t.h * 0.85) return true;
  return false;
}
function flyPlane(turn, dt) {
  // Short equal steps, so that a slow computer flies the same plane. A crash ends the flight halfway.
  const c = craft, steps = Math.ceil(dt * 120 - 1e-6);
  for (let i = 0; i < steps && craft === c && !c.wreck; i++) flyStep(turn, dt / steps);
}
const compactFlightGround={
  ground:(x,z)=>ground(x,z), dryGround:(x,z)=>dryGround(x,z), get level(){return SEA;},
  pavedAt:(x,z)=>Math.abs(x-runway[0])<runway[2]&&Math.abs(z-runway[1])<runway[3],
  obstacle(x,z,y,speed,airborne){
    if(!airborne)return blocked(x,z)||(Math.abs(speed)>6&&treeAt(x,z,y));
    const tall=landmarks.some(one=>one.icon==="A"&&Math.hypot(one.at[0]-x,one.at[1]-z)<5)||
      Math.hypot(places[4][0]-x,places[4][1]-z)<7?18:6.5;
    const over=y-ground(x,z)-.07;
    return (over<tall&&blocked(x,z))||(over<14&&treeAt(x,z,y+.6));
  },
  trouble:craftTrouble,
  landed(c,sink,long){
    const runwayHit=Math.abs(c.x-runway[0])<runway[2]+6&&Math.abs(c.z-runway[1])<runway[3]+3;
    if (runwayHit && long && !errand) {
      const soft = sink > -2.2;
      if (soft) s.money += economy.mail.softLanding;
      banner = { top: soft ? "Sujuv maandumine" : "Maandusid Kärdlas", low: soft ? "Reisijad plaksutavad  •  +" + economy.mail.softLanding + " €" : "Järgmine kord pehmemalt", until: clock + 4 };
    }
  },
};
function flyStep(turn, dt) {
  const up = Number(!!(keys[" "] || keys.arrowup)) - Number(!!(keys.shift || keys.arrowdown));
  navigatePlane(craft,turn,up,!!keys.w,!!keys.s,dt,compactFlightGround);
}
function navigatePlane(c,turn,up,accelerate,brake,dt,surface){
  const {ground,dryGround,level,pavedAt,obstacle,trouble,landed}=surface;
  c.throttle = Math.max(0, Math.min(1, c.throttle + (Number(accelerate) - Number(brake)) * dt * 0.75));
  c.power += (c.throttle - c.power) * (1 - Math.exp(-dt * 1.3));
  // The propeller pulls less the faster it flies. At idle it brakes, which keeps landings short.
  const pull = c.power * (ultralight.thrust / ultralight.mass) * (1 - c.speed * 0.0065), drag = c.speed * c.speed * 0.0008 + 1.5 * (1 - c.power) ** 2;
  const floor = ground(c.x, c.z) + 0.07;
  if (!c.air) {
    // Rolling. S brakes, then backs away slowly from whatever is in the way.
    const paved = pavedAt(c.x,c.z);
    if (brake && !c.throttle && c.speed <= 0) c.speed = Math.max(-2.5, c.speed - dt * 2);
    else {
      const rest = (drag + (paved ? 0.2 : 0.9) + (brake ? 6.5 : 0)) * dt, next = c.speed + pull * dt;
      c.speed = Math.sign(next) * Math.max(0, Math.abs(next) - rest);
    }
    c.heading += turn * dt * Math.min(1.1, Math.abs(c.speed) * 0.22) * (c.speed < 0 ? -1 : 1);
    const x = c.x + sin(c.heading) * c.speed * dt, z = c.z - cos(c.heading) * c.speed * dt;
    if (!dryGround(x, z) || obstacle(x, z, floor + 1, c.speed, false)) {
      if (Math.abs(c.speed) > 13) return trouble("Lendasid vastu takistust");
      c.speed = c.throttle = c.power = 0;
    } else [c.x, c.z] = [x, z];
    c.alt = ground(c.x, c.z) + 0.07;
    c.vy = c.pitchRate = c.rollRate = 0;
    const nose = (ground(c.x + sin(c.heading) * 2, c.z - cos(c.heading) * 2) - ground(c.x - sin(c.heading) * 2, c.z + cos(c.heading) * 2)) / 4;
    c.pitch += (nose + (up > 0 && c.speed > c.lift * 0.8 ? 0.1 : 0) - c.pitch) * (1 - Math.exp(-dt * 6));
    c.roll *= Math.exp(-dt * 6);
    // A little faster it leaves the ground by itself: a light push is enough.
    // Raising the nose without power is the end of a landing, not a new take-off.
    if (c.speed > c.lift && c.throttle > 0.3 && (up > 0 || (c.speed > c.lift + 1 && c.throttle > 0.6 && !up))) {
      c.air = 0.001;
      c.vy = 1.5;
    }
    return;
  }
  c.air += dt;
  // Holding S after the throttle has closed lowers the flaps, but never slows the plane into a stall.
  const flaps = brake && !c.throttle && c.speed > c.lift + 1 ? 3 : 0;
  const stall = Math.min(1, Math.max(0, c.stall - c.speed) / 3);
  // With full throttle and no other key it still climbs clear of the ground.
  // Otherwise a slow plane lowers its own nose and glides, so letting go of the keys is safe.
  const trim = up ? 0 : c.throttle > 0.6 && c.alt - floor < 16 ? 0.12 : Math.min(0, c.speed - 21) * 0.04;
  // Near the ground the air under the wings holds an idling plane up, so Shift can't slam it down.
  const dive = c.throttle < 0.3 ? 0.38 * Math.min(1, 0.25 + (c.alt - floor) / 16) : 0.38;
  // Loops and rolls need room: a key pressed low or slow keeps the gentle limits, so a take-off can't stall.
  const high = c.alt - floor > 20;
  c.loops = up > 0 ? c.loops || (high && c.speed > 24 ? 1 : -1) : 0;
  c.rolls = turn ? c.rolls || (high ? 1 : -1) : 0;
  const nose = up * (up > 0 ? 0.3 * (1 - stall) : dive) + trim * (1 - stall) - stall * 0.45;
  // Flare assist: close to the ground the nose comes up before the wheels hit too hard.
  const sinking = -c.vy - (2 + (c.alt - floor) * 0.3);
  // Hands off, it levels out only when it is nearly level already.
  const upright = Math.cos(c.roll) > 0.5 && Math.abs(c.pitch) < 0.8;
  const pitch = c.loops > 0 ? { rate: 1.3 * (1 - stall) } // Shift keeps the gentle dive, so a descent stays a descent.
    : up || upright ? { angle: sinking > 0 ? Math.max(nose, Math.min(0.28, sinking * 0.15 - 0.05)) : nose }
    : { rate: -stall * 0.4 };
  const roll = c.rolls > 0 ? { rate: turn * 2.8 } : turn ? { angle: turn * 0.85 }
    : Math.abs(c.roll) < 0.2 || Math.abs(c.roll) > 1.35 ? { angle: 0 } : { rate: 0 };
  flyAir(c, { pitch, roll }, c.power, dt);
  if (flaps && c.vel) c.speed = c.was[0] = c.speed - flaps * dt, c.vel.setLength(c.speed), c.vy = c.was[1] = c.vel.y;
  const land = ground(c.x, c.z) + 0.07, over = c.alt - land;
  if (!dryGround(c.x, c.z) && c.alt < level + 0.7) return trouble("Lendasid merre");
  if (obstacle(c.x,c.z,c.alt,c.speed,true))
    return trouble("Lendasid vastu takistust");
  if (over > 0) return;
  // Touchdown. The slope counts: flying into a hillside is not a landing.
  const sink = c.vy - (land - floor) / dt;
  if (sink < -6.5 || Math.abs(c.roll) > 0.6) return trouble("Liiga kõva maandumine");
  const long = c.air > 30;
  c.alt = land;
  c.air = c.vy = 0;
  landed(c,sink,long);
}
function sailBoat(turn, dt) {
  const gas = +!!(keys.w || keys.arrowup) - +!!(keys.s || keys.arrowdown);
  navigateBoat(craft,turn,gas,!!keys.shift,!!keys[" "],dt,afloat,ferryAt);
}
function navigateBoat(c,turn,gas,boost,brake,dt,water,blocked,escapeInvalid=true) {
  const goal = gas > 0 ? c.top * (boost ? 1.35 : 1) : gas < 0 ? -4 : 0;
  c.throttle += ((gas ? 0.75 + 0.25 * boost : 0) - c.throttle) * Math.min(1, dt * 4);
  c.speed += (goal - c.speed) * Math.min(1, dt * (gas < 0 && c.speed > 0 ? 1.6 : gas ? 0.7 : 0.45));
  if (brake) c.speed *= Math.exp(-dt * 1.5);
  const before = c.heading;
  c.heading += turn * dt * 1.25 * Math.min(1, Math.max(Math.abs(c.speed) / 7, gas ? 0.35 : 0)) * (c.speed < 0 ? -1 : 1);
  // The hull keeps sliding the old way for a moment.
  c.slip = (c.slip - (c.heading - before) * c.speed) * Math.exp(-dt * 1.9);
  c.roll += (turn * Math.min(1, Math.abs(c.speed) / 12) * 0.26 - c.roll) * Math.min(1, dt * 3);
  const u = sin(c.heading) * c.speed + cos(c.heading) * c.slip, v = -cos(c.heading) * c.speed + sin(c.heading) * c.slip;
  const free = (x, z) => water(x + sin(c.heading) * 1.5, z - cos(c.heading) * 1.5) && water(x, z) && !blocked(x, z);
  const x = c.x + u * dt, z = c.z + v * dt;
  if (free(x, z) || (escapeInvalid&&!free(c.x, c.z))) {
    if (water(x, z)) [c.x, c.z] = [x, z];
    else c.speed *= -0.2;
  } else if (free(x, c.z)) { c.x = x; c.speed *= Math.exp(-dt * 2); c.slip = 0; }
  else if (free(c.x, z)) { c.z = z; c.speed *= Math.exp(-dt * 2); c.slip = 0; }
  else { c.speed *= -0.25; c.slip = 0; }
}
let ferryList = null;
function insideFerry(a, b, t) {
  return Math.abs(a * cos(t) - b * sin(t)) < 4.6 && Math.abs(a * sin(t) + b * cos(t)) < 13;
}
function ferryAt(x, z) {
  ferryList ??= scene.children.filter((o) => o.name === "Parvlaev");
  return ferryList.some((o) => insideFerry(x - o.position.x, z - o.position.z, o.rotation.y));
}
function glide(turn, dt) {
  const c = craft, floor = Math.max(SEA, ground(c.x, c.z)), over = c.alt - floor;
  if (!c.open && (keys[" "] || over < 24)) c.open = 0.01;
  if (c.open) c.open = Math.min(1, c.open + dt * 1.5);
  const sink = c.open ? -30 + 24.6 * c.open - (keys.s ? 2.5 : 0) : -30;
  c.vy += (sink - c.vy) * Math.min(1, dt * (c.open ? 4 : 0.6));
  c.speed += ((c.open ? (keys.w ? 11 : 6.5) : keys.w ? 15 : 8) - c.speed) * Math.min(1, dt * 1.2);
  c.heading += turn * dt * 1.4;
  c.x += sin(c.heading) * c.speed * dt;
  c.z -= cos(c.heading) * c.speed * dt;
  c.alt = Math.max(floor, c.alt + c.vy * dt);
  if (c.alt > floor + 0.02) return;
  if (dryGround(c.x, c.z)) {
    landHero(...(blocked(c.x, c.z) ? footing(c.x, c.z, 20) || c.home : [c.x, c.z]));
    banner = { top: "Maandusid langevarjuga", low: "F lennuki juures viib uuesti taevasse", until: clock + 4 };
  } else {
    landHero(...(footing(c.x, c.z, 60) || c.home));
    banner = { top: "Märg maandumine", low: "Kaluripaat tõi sind randa", until: clock + 4 };
  }
}

// ---- Jobs: mail from the air and nets at sea ----
function startErrand() {
  if (craft.kind === "plane") {
    const spots = villages.map(([name, x, z]) => ({ name, at: [x, z], d: Math.hypot(x - runway[0], z - runway[1]) })).filter((v) => v.d > 70);
    const stops = [];
    while (stops.length < 3) {
      const near = stops.length ? stops.at(-1).at : [craft.x, craft.z];
      const pick = spots.splice(Math.floor(Math.random() * spots.length), 1)[0];
      if (spots.length < 5 || (Math.hypot(pick.at[0] - near[0], pick.at[1] - near[1]) > 60 && Math.hypot(pick.at[0] - near[0], pick.at[1] - near[1]) < 330 * WORLD_SCALE)) stops.push({ ...pick, at: clearSpot(...pick.at, 5, 3) });
    }
    errand = { kind: "mail", stops, step: 0, earned: 0, fall: null };
    return say("Õhupost  •  Lenda küla kohale ja lase pakk lahti enne rõngast.");
  }
  const cells = seaCells(craft.x, craft.z), stops = [];
  for (let n = 0; n < 900 && stops.length < 4; n++) {
    const at = cells[60 + Math.floor(Math.random() * (cells.length - 60))];
    if (at && !stops.some((one) => Math.hypot(one.at[0] - at[0], one.at[1] - at[1]) < 34)) stops.push({ at, hold: 0 });
  }
  if (stops.length < 4) return say("Siin on vesi võrkude jaoks liiga kitsas.");
  errand = { kind: "nets", stops, step: 0, earned: 0, fish: 0, from: [craft.x, craft.z] };
  stops.forEach(({ at }, i) => { nets[i].position.set(at[0], SEA, at[1]); nets[i].visible = true; });
  say("Võrgud  •  Peatu poi kõrval, kuni võrk on paadis.");
}
function endErrand(reason) {
  if (reason) say(reason + (errand.earned ? "  •  Teenisid " + errand.earned + " €" : ""));
  errand = null;
  goalRing.visible = false;
  for (const g of [...drops, ...nets]) g.visible = false;
}
function dropMail() {
  if (!errand || errand.kind !== "mail" || errand.fall || errand.step > 2) return;
  if (!craft.air) return say("Paki saab lahti lasta õhus.");
  const obj = drops[errand.step];
  obj.visible = obj.userData.sail.visible = true;
  errand.fall = { obj, x: craft.x, z: craft.z, y: craft.alt - 0.6, u: sin(yaw) * craft.speed * 0.7, v: -cos(yaw) * craft.speed * 0.7, vy: 0 };
}
function errandGoal() {
  if (!errand) return null;
  if (errand.kind === "mail") return errand.step < 3 ? errand.stops[errand.step].at : runway;
  const left = errand.stops.filter((one) => one.hold < 1.6).sort((a, b) => dist(...a.at) - dist(...b.at))[0];
  return left ? left.at : errand.from;
}
function updateErrand(dt) {
  if (errand.kind === "mail") {
    const goal = errand.stops[errand.step], f = errand.fall;
    goalRing.visible = !!goal;
    if (goal) goalRing.position.set(goal.at[0], ground(...goal.at), goal.at[1]);
    if (f) {
      f.vy += (-9 - f.vy) * Math.min(1, dt * 1.6);
      f.u *= Math.exp(-dt * 0.9);
      f.v *= Math.exp(-dt * 0.9);
      f.x += f.u * dt;
      f.z += f.v * dt;
      f.y += f.vy * dt;
      const floor = Math.max(SEA, ground(f.x, f.z));
      if (f.y <= floor) {
        f.y = floor;
        f.obj.userData.sail.visible = false;
        errand.fall = null;
        const miss = Math.hypot(f.x - goal.at[0], f.z - goal.at[1]), pay = miss < 6 ? economy.mail.ring : miss < 14 ? economy.mail.edge : 0;
        if (pay) {
          s.money += pay;
          errand.earned += pay;
          errand.step++;
          bell();
          say((pay > economy.mail.edge ? "Täpselt rõngasse" : "Pakk on kohal") + ", " + goal.name + "  •  +" + pay + " €" + (errand.step === 3 ? "  •  Tagasi rajale" : ""));
        } else say("Pakk maandus " + Math.round(miss) + " m kaugusel. Proovi uuesti.");
      }
      f.obj.position.set(f.x, f.y, f.z);
      f.obj.rotation.y += dt;
    }
    if (errand.step === 3 && !craft.air && craft.speed < 4 && Math.abs(craft.x - runway[0]) < runway[2] + 6 && Math.abs(craft.z - runway[1]) < 10) finishErrand(economy.mail.home, "Õhupost toodud");
    return;
  }
  errand.stops.forEach((one, i) => {
    if (one.hold >= 1.6) return;
    nets[i].position.y = SEA + sin(clock * 1.7 + i) * 0.09;
    nets[i].rotation.z = sin(clock * 1.3 + i * 2) * 0.09;
    if (dist(...one.at) > 6.5 || Math.abs(craft.speed) > 5) return;
    one.hold += dt;
    if (one.hold < 1.6) return;
    const fish = 3 + Math.floor(Math.random() * 6);
    errand.fish += fish;
    errand.step++;
    nets[i].visible = false;
    bell();
    say("Võrgus " + fish + " kala" + (errand.step === errand.stops.length ? "  •  Vii saak sadamasse" : ""));
  });
  if (errand.step === errand.stops.length && dist(...errand.from) < 12 && Math.abs(craft.speed) < 4) finishErrand(economy.nets + economy.fish * errand.fish, "Saak maale toodud");
}
function finishErrand(pay, top) {
  s.money += pay;
  s.jobs++;
  banner = { top, low: "+" + pay + " €", until: clock + 5 };
  bell();
  endErrand("");
  save();
}

// ---- Every frame: place the models, the hero and the camera ----
function poseBoat(one, time, level) {
  const {obj}=one;
  obj.rotation.order="YXZ";
  const plane = Math.min(1, Math.abs(one.speed) / 14), chop = 0.02 + plane * 0.035;
  obj.position.set(one.x, level + 0.1 + plane * 0.16 + sin(time * 1.6 + one.start[0]) * 0.05 + sin(time * (4 + plane * 5)) * chop * plane, one.z);
  obj.rotation.set(plane * 0.085 * Math.sign(one.speed) + sin(time * 1.2 + one.start[1]) * 0.018, -one.heading, -one.roll + sin(time * 0.95 + one.start[0]) * 0.03);
}
function poseCraft(one, dt) {
  const { obj } = one;
  obj.rotation.order = "YXZ";
  if (one.kind === "boat") return poseBoat(one,clock,SEA);
  posePlane(one,dt,craft===one,!!keys.s,clock);
}
function posePlane(one,dt,on,braking,time){
  const {obj}=one;
  obj.rotation.order="YXZ";
  obj.position.set(one.x, one.alt, one.z);
  obj.rotation.set(one.pitch, -one.heading, -one.roll);
  const { prop, blur, beacon, aileronL, aileronR, elevator, rudder, flapL, flapR } = obj.userData;
  const move = on && one.air && one.controls || { aileron: 0, elevator: 0, rudder: 0 };
  aileronL.rotation.x = move.aileron * 0.35;
  aileronR.rotation.x = -move.aileron * 0.35;
  elevator.rotation.x = -move.elevator * 0.4;
  rudder.rotation.y = move.rudder * 0.4;
  flapL.rotation.x = flapR.rotation.x = on && braking && !one.throttle ? 0.5 : 0;
  prop.rotation.z += dt * (on ? 9 + one.power * 60 : 0);
  blur.visible = on && one.power > 0.15;
  beacon.visible = on && Math.floor(time * 2.2) % 2 === 0;
}
function updateWake(dt) {
  const c = craft?.kind === "boat" ? craft : null;
  if (c && Math.abs(c.speed) > 2 && (wakeDue -= dt) <= 0) {
    wakeDue = 0.42 / Math.abs(c.speed);
    const fx = sin(c.heading), fz = -cos(c.heading), power = Math.min(1, Math.abs(c.speed) / 15);
    for (const side of [-1, 0, 1]) {
      const back = side ? -0.6 : 2.9;
      Object.assign(wakes[wakeAt++ % wakes.length], { x: c.x - fx * back - fz * side * 0.9, z: c.z - fz * back + fx * side * 0.9, u: -fz * side * 1.7, v: fx * side * 1.7, age: 0, size: side ? 0.75 : 1.3, power });
    }
  }
  if (wakes.every((w) => w.age > 3)) { wakeMesh.visible = false; return; }
  wakeMesh.visible = true;
  const light = Math.min(1, 0.12 + scene.userData.sun.intensity * 0.3), shadeOf = new T.Color();
  wakes.forEach((w, i) => {
    w.age += dt;
    const k = Math.max(0, 1 - w.age / 2.4);
    tmp.position.set(w.x + w.u * w.age, SEA + 0.09 + (i % 7) * 0.003, w.z + w.v * w.age);
    tmp.rotation.set(0, i, 0);
    tmp.scale.setScalar(k ? w.size * (1 + w.age * 1.5) : 0);
    tmp.updateMatrix();
    wakeMesh.setMatrixAt(i, tmp.matrix);
    wakeMesh.setColorAt(i, shadeOf.setScalar(k * k * 0.3 * light * (w.power || 0)));
  });
  wakeMesh.instanceMatrix.needsUpdate = wakeMesh.instanceColor.needsUpdate = true;
}
function craftTick(dt) {
  if (!crafts.length) return;
  wreckTick(dt);
  wakeTick(dt);
  for (const one of crafts) {
    one.obj.visible = dist(one.x, one.z) < (lite ? 220 : 380);
    if (one === craft || (one.obj.visible && one.kind === "boat")) poseCraft(one, dt);
    // A craft left far away returns once nobody is looking.
    if (one !== craft && Math.hypot(one.x - one.start[0], one.z - one.start[1]) > 25 && dist(one.x, one.z) > 150 && dist(...one.start) > 60) sendHome(one);
  }
  updateWake(dt);
  if (!craft) return;
  if (craft.wreck) craft.obj.visible = false;
  if (errand) updateErrand(dt);
  if (!craft) return;
  const c = craft, over = c.kind === "boat" ? 9 : c.alt - ground(c.x, c.z);
  // Patrol cars can neither fly nor swim.
  if (over > 5) {
    held = 0;
    if (stars && (craftHide += dt) > 14) {
      clearPolice();
      say("Politsei jäi kaldale. Sa kadusid silmist.");
    }
  }
  if (!stars) craftHide = 0;
  avatar.visible = hero.visible = c.kind !== "plane";
  for (const h of helmets) h.visible = false;
  if (footShade) footShade.visible = false;
  if (c.kind === "ladder") {
    heroHead.visible = !firstPerson;
    cameraHeight = null;
    ladderHero(dt);
    return ladderCamera(dt);
  }
  let back = wide ? 21 : 12.5, up = wide ? 6.5 : 3.5, base = c.alt + 1.2;
  if (c.kind === "boat") {
    avatar.position.copy(c.obj.position);
    avatar.rotation.set(c.obj.rotation.x, c.obj.rotation.y, c.obj.rotation.z, "YXZ");
    [back, up, base] = [wide ? 15 : 8.2, wide ? 5.5 : 2.9, SEA + 0.7];
  } else if (c.kind === "chute") {
    [back, up] = [wide ? 15 : 9, c.open ? 3.4 : 2.6];
    avatar.position.set(c.x, c.alt, c.z);
    avatar.rotation.set(0, -yaw, 0, "YXZ");
    const falling = 1 - c.open;
    hero.rotation.x = -1.35 * falling;
    hero.position.set(0, falling * 0.9, falling * 0.9);
    for (const { f, leg, shin, arm, fore } of hero.userData.limbs) {
      leg.rotation.set(c.open ? 0.35 : -0.35, 0, falling * f * 0.35);
      shin.rotation.x = c.open ? -0.5 : -0.7;
      arm.rotation.set(c.open * 2.85, 0, f * (0.12 + falling * 1.45));
      fore.rotation.x = c.open ? 0.25 : 0.5 * falling;
    }
    canopy.visible = c.open > 0;
    canopy.position.copy(avatar.position);
    canopy.rotation.y = -yaw;
    canopy.scale.set(0.15 + c.open * 0.85, 0.4 + c.open * 0.6, 0.15 + c.open * 0.85);
  }
  heroHead.visible = !firstPerson;
  if (firstPerson && !c.wreck) {
    // F1: over the engine cover, or through the eyes of the hero.
    const body = c.obj || avatar, eye = c.kind === "plane" ? [0, 1.75, -1.35] : c.kind === "boat" ? [0, 1.42, 0.1] : [0, 1.72, -0.25];
    camera.position.copy(body.localToWorld(craftPoint.set(...eye)));
    const look = c.kind === "plane" ? eyeLook : { azimuth: 0, pitch: 0 };
    camera.rotation.set((c.pitch || 0) - (c.kind === "chute" ? 0.35 : 0.05) + look.pitch, -yaw - look.azimuth, -(c.roll || 0), "YXZ");
    cameraHeight = null;
    return;
  }
  camera.rotation.order = "XYZ";
  back *= prefs.distance;
  // Right mouse swings the camera round the plane; the banking only shows from behind.
  const plane = c.kind === "plane", around = plane ? orbitLook.azimuth : 0, tilt = plane ? orbitLook.pitch : 0;
  // The chase camera leans half way to where the plane really goes, so you feel it slip.
  const slip = plane && c.air && c.vel ? Math.atan2(c.vel.x, -c.vel.z) - c.heading : 0;
  const heading = camYaw + around + Math.atan2(sin(slip), Math.cos(slip)) * 0.5, behind = Math.cos(around), out = back * Math.cos(tilt);
  const x = c.x - sin(heading) * out, z = c.z + cos(heading) * out;
  camera.position.set(x, Math.max(base + up + sin(tilt) * back - (c.pitch || 0) * back * 0.35 * behind, Math.max(SEA, ground(x, z)) + 1.1), z);
  const ahead = around || tilt ? 9 * Math.max(0, 1 - Math.abs(around) - Math.abs(tilt) * 2) : 9;
  camera.lookAt(c.x + sin(heading) * ahead, base + (c.kind === "chute" && c.open ? 1.9 : 0.6) + (c.pitch || 0) * 7 * behind, c.z - cos(heading) * ahead);
  if (plane) camera.rotateZ(-sin(c.roll) * 0.28 * behind); // No jump as a roll passes upside down.
  cameraHeight = null;
}

// ---- Keys and screen ----
function craftKey(k, e) {
  // Returns true when the key is used up here.
  if (waking || craft?.wreck) return !["escape", ","].includes(k);
  if (!craft) {
    if (k !== "g" || e.repeat || phone || mapOpen || intro || shop.open) return false;
    if (nearLadder() && !nearCar()) {
      boardLadder();
      return true;
    }
    const one = nearCraft();
    if (!one || nearCar()) return false;
    boardCraft(one);
    return true;
  }
  if (mapOpen) return false;
  if (k === " " || k.startsWith("arrow")) e.preventDefault();
  if (phone && phoneApps().some(([key]) => key === k)) return false;
  if (k === " " && onGallery()) {
    if (!e.repeat) ladderKey(k);
    return true;
  }
  if (["w", "a", "s", "d", "shift", " ", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
    keys[k] = true;
    return true;
  }
  if (["m", "p", "c", "f", "h", "k", "q", "y", "f1", "tab", "escape"].includes(k)) return false;
  if (e.repeat) return true;
  if (craft.kind === "ladder") {
    ladderKey(k);
    return true;
  }
  if (k === "g") leaveCraft();
  if (k === "x" && errand) endErrand("Töö katkestatud");
  if (k === "e" && craft.kind !== "chute") {
    if (errand?.kind === "mail") dropMail();
    else if (!errand && !craft.air && Math.abs(craft.speed) < 4) startErrand();
  }
  return true;
}
function craftRows() {
  const c = craft, rows = [], help = clock < craftHint;
  if (c.kind === "ladder") return ladderRows();
  if (c.kind === "chute") return c.open ? [["W", "Kiiremini   •   S järsemalt   •   A D pööra"]] : [["␣", "Ava langevari"]];
  if (c.kind === "plane") {
    if (errand?.kind === "mail" && errand.step < 3 && c.air && !errand.fall) rows.push(["E", "Lase pakk lahti"]);
    if (!errand && !c.air && Math.abs(c.speed) < 4) rows.push(["E", "Võta õhupost peale"]);
    if (!c.air && c.speed > c.lift) rows.push(["␣", "Tõuse õhku"]);
    else if (!c.air && Math.abs(c.speed) < 3) rows.push(["F", "Välju"]);
    if (c.air && c.speed < c.stall + 1.5) rows.push(["W", "Liiga aeglane, lisa gaasi"]);
    if (help) rows.push(["🖱", "Parem hiirenupp   Vaata ringi"]);
    if (help) rows.push(["W", "Gaas   •   S vähem   •   Tühik üles   •   Shift alla   •   A D pööra"]);
    return rows;
  }
  if (!errand && Math.abs(c.speed) < 4) rows.push(["E", "Otsi võrke merelt"]);
  if (Math.abs(c.speed) <= 3 && footing(c.x, c.z, c.reach)) rows.push(["F", "Astu kaldale"]);
  if (help) rows.push(["W", "Sõida   •   Shift täiskäik   •   S tagasi"]);
  return rows;
}
function craftLines() {
  if (!craft) return null;
  if (!errand) {
    if (drive) return null;
    if (craft.kind === "chute") return ["Langevari", craft.open ? "Leia maandumiskoht" : "Vabalangemine", craft.open ? "A D   Pööra" : "Tühik   Ava langevari"];
    if (craft.kind === "ladder") return ["Kõpu tuletorn", onGallery() ? "Rõdu" : "Redel", onGallery() ? "Tühik   Hüppa langevarjuga" : "W   Roni üles"];
    if (craft.air) return ["Lennuk", waypoint ? "Lenda sihtmärgi poole" : "Kärdla lennurada", "F   Hüppa vähemalt 28 m kõrguselt"];
    return [craft.name, waypoint ? "Järgi suunamärki" : craft.kind === "boat" ? "Kalavõrgud" : "Õhupost", "Peatu ja vajuta E, et tööd alustada"];
  }
  if (errand.kind === "mail") return ["Õhupost  " + Math.min(3, errand.step + 1) + " / 3", errand.step < 3 ? "Vii pakk: " + errand.stops[errand.step].name : "Maandu Kärdla lennurajale", "X   Katkesta"];
  const left = errand.stops.filter((one) => one.hold < 1.6).length;
  return ["Võrgud  •  " + errand.fish + " kala", left ? "Too välja veel " + left + (left > 1 ? " võrku" : " võrk") : "Vii saak sadamasse", "X   Katkesta"];
}
function craftMarks(mark) {
  for (const one of crafts) if (one !== craft) mark(one.x, one.z, 8, one.kind === "plane" ? "#1d5fa8" : "#2f7fa5", one.kind === "plane" ? "✈" : "⚓", "#fffaf0");
  if (!craft || !errand) return;
  if (errand.kind === "mail") errand.stops.forEach((one, i) => i >= errand.step && mark(...one.at, i === errand.step ? 10 : 6, ui.gold, i === errand.step ? "★" : ""));
  else for (const one of errand.stops) if (one.hold < 1.6) mark(...one.at, 7, "#e2562a", "");
  if (errand.step === errand.stops.length) {
    const [x, z] = errandGoal();
    mark(x, z, 10, ui.gold, "★");
  }
}
function drawInstruments(c, W, H) {
  const x = W - 82, climb = (c.vy >= 0 ? "+" : "") + c.vy.toFixed(1) + " m/s", aoa = Math.round((c.aoa || 0) * 57.3);
  shade(climb + "   α " + aoa + "°", x + 32, H - 134, 16, ui.soft, "right");
  // Artificial horizon: the line stays level with the world.
  ctx.save();
  ctx.translate(W / 2, H * 0.52);
  ctx.rotate(-c.roll);
  const y = Math.max(-150, Math.min(150, c.pitch * 220));
  for (const side of [-1, 1]) box(side < 0 ? -190 : 100, y, 90, 2, "rgba(244,248,250,.55)", 1);
  ctx.restore();
  // Where the plane is actually going, as against where the nose points.
  craftPoint.copy(c.vel).setLength(60).add(c.obj.position).project(camera);
  if (craftPoint.z < 1) {
    const px = (craftPoint.x * 0.5 + 0.5) * W, py = (0.5 - craftPoint.y * 0.5) * H;
    ctx.strokeStyle = "#8ef0b0";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, 8, 0, pi * 2);
    ctx.moveTo(px - 17, py);
    ctx.lineTo(px - 8, py);
    ctx.moveTo(px + 8, py);
    ctx.lineTo(px + 17, py);
    ctx.moveTo(px, py - 8);
    ctx.lineTo(px, py - 14);
    ctx.stroke();
  }
  if ((c.aoa || 0) > 0.24 || c.speed < c.stall) shade("VARISEMINE", W / 2, H * 0.4, 30, ui.red, "center", 900);
}
function drawCraft(W, H) {
  if (!craft) return;
  if (craft.wreck) return box(0, 0, W, H, "rgba(20,4,2," + Math.max(0, Math.min(0.96, (3 - craft.wreck) / 1.8)) + ")");
  const c = craft, x = W - 34;
  if (c.kind === "ladder") {
    shade(Math.round(c.alt - tower.base), x - 34, H - 34, 58, ui.cream, "right", 900);
    return shade("m", x - 26, H - 36, 19, ui.soft);
  }
  shade(Math.round(Math.abs(c.speed) * 3.6), x - 58, H - 34, 58, ui.cream, "right", 900);
  shade("km/h", x - 48, H - 36, 19, ui.soft);
  if (c.kind !== "boat") {
    shade(Math.max(0, Math.round(c.alt - Math.max(SEA, ground(c.x, c.z)))), x - 58, H - 98, 34, ui.cream, "right", 900);
    shade("m", x - 48, H - 98, 19, ui.soft);
  }
  if (c.kind === "plane") {
    box(x + 6, H - 150, 12, 118, "rgba(8,15,18,.75)", 6);
    box(x + 9, H - 35 - c.throttle * 112, 6, Math.max(6, c.throttle * 112), ui.gold, 3);
    shade("Gaas", x + 18, H - 160, 15, ui.soft, "right");
    if (c.air && c.vel) drawInstruments(c, W, H);
  }
  // Point at the next goal, at the edge of the screen when it is out of view.
  const goal = errandGoal() || wayGoal() || (c.kind === "plane" && c.air > 12 ? runway : null);
  if (!goal || dist(goal[0], goal[1]) < 12) return;
  craftPoint.set(goal[0], ground(goal[0], goal[1]) + 4, goal[1]).project(camera);
  const behind = craftPoint.z > 1, px = (behind ? -craftPoint.x : craftPoint.x) * 0.5 + 0.5;
  const gx = Math.max(90, Math.min(W - 90, behind ? (px > 0.5 ? W - 90 : 90) : px * W)), gy = Math.max(190, Math.min(H * 0.62, behind ? H * 0.45 : (0.5 - craftPoint.y * 0.5) * H - 30));
  ctx.save();
  ctx.translate(gx, gy);
  ctx.rotate(pi / 4);
  box(-8, -8, 16, 16, ui.solid, 3);
  box(-5, -5, 10, 10, ui.gold, 2);
  ctx.restore();
  shade((goal === runway ? "Lennurada  " : "") + Math.round(dist(goal[0], goal[1])) + " m", gx, gy - 18, 18, ui.cream, "center");
}
