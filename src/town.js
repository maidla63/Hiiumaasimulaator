// Buildings, townspeople and the men outside Hiiu Konsum who ask for change.
const lot = [770.5, 249, 8.2, 4.6]; // Selver car park: centre and half size.
let selverAccess, trashBin;
function selverRoadZ(x, near) {
  let z = near, gap = Infinity;
  for (const [a, b, u, v] of segments) {
    if (Math.abs(u) <= Math.abs(v) * 1.8) continue;
    const t = (x - a) / u;
    if (t < 0 || t > 1) continue;
    const candidate = b + t * v, distance = Math.abs(candidate - near);
    if (distance < gap) { z = candidate; gap = distance; }
  }
  return z;
}
// Driveways by 40 m squares, because the terrain asks about every spot of the island.
const drives = new Map(), driveKey = (x, z) => Math.floor(x / 40) + ":" + Math.floor(z / 40);
function paved(x, z) {
  return (
    drives.get(driveKey(x, z))?.some(([a, b, w, d]) => Math.abs(x - a) < w && Math.abs(z - b) < d) || stationPad(x, z) || [lot, ...pavements].some(([a, b, w, d]) => Math.abs(x - a) < w + 0.4 && Math.abs(z - b) < d + 0.4)
  );
}
const gable = (() => {
  // Unit roof: ridge along x, one wide, one deep, one high.
  const g = new T.CylinderGeometry(0.5, 0.5, 1, 3, 1).toNonIndexed();
  const a = [-0.5, 0, 0.5], b = [0.5, 0, 0.5], c = [0.5, 0, -0.5], d = [-0.5, 0, -0.5], e = [-0.5, 1, 0], f = [0.5, 1, 0];
  const p = [a, b, f, a, f, e, c, d, e, c, e, f, b, c, f, d, a, e, a, d, c, a, c, b].flat();
  g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
  g.deleteAttribute("uv");
  g.computeVertexNormals();
  return g;
})();
let glassMaterial, paneMaterial, lampMaterial;
const kardlaPhotoMaterials = {};
function kardlaFacade(x, z, kind) {
  return x >= 598 && x <= 799 && z >= 21 && z <= 282 && kardlaPhotoMaterials[kind] || surfaces[kind];
}
function setupKardlaFacades() {
  for (const [kind, source] of Object.entries(kardlaFacadePhotos)) {
    const base = surfaces[kind], material = base.clone(), surfaceMap = { value: null };
    const photo = new T.TextureLoader().load(source, (texture) => { surfaceMap.value = texture; });
    photo.wrapS = photo.wrapT = T.RepeatWrapping;
    photo.colorSpace = T.NoColorSpace;
    material.onBeforeCompile = (shader) => {
      base.onBeforeCompile(shader);
      surfaceMap.value ??= shader.uniforms.surfaceMap.value;
      shader.uniforms.surfaceMap = surfaceMap;
    };
    material.customProgramCacheKey = base.customProgramCacheKey;
    kardlaPhotoMaterials[kind] = material;
  }
}
function windowAt(x, y, z, w, h, frame = 0xf1eee4, bars = 1) {
  // A window on a wall that faces the road.
  block(frame, x, y, z, w + 0.22, h + 0.22, 0.12);
  fixed(cube, 0xffffff, x, y, z + 0.03, w, h, 0.09, 0, paneMaterial);
  for (let i = 1; i <= bars; i++)
    block(frame, x - w / 2 + (w * i) / (bars + 1), y, z + 0.06, 0.06, h, 0.06);
  block(frame, x, y + h * 0.18, z + 0.06, w, 0.05, 0.06);
  block(0xc9c5b8, x, y - h / 2 - 0.14, z + 0.09, w + 0.34, 0.07, 0.24);
}
function doorAt(x, z, w, h, col) {
  block(0xeae6da, x, h / 2, z, w + 0.24, h + 0.14, 0.12);
  fixed(cube, col, x, h / 2, z + 0.04, w, h, 0.1, 0, kardlaFacade(x,z,"planks"));
  block(0x3a3a3a, x + w * 0.36, h * 0.47, z + 0.12, 0.05, 0.16, 0.06);
  fixed(cube, 0xb5b2a8, x, 0.07, z + 0.55, w + 0.7, 0.14, 1.1, 0, surfaces.concrete);
}
function house(x, z, w, d, h, wall, look, roof, roofLook = "tiles", hollow = false) {
  const cladding = kardlaFacade(x,z,look), covering = kardlaFacade(x,z,roofLook);
  if (!hollow) {
    fixed(cube, 0x9a968c, x, 0.2, z, w + 0.14, 0.44, d + 0.14, 0, surfaces.concrete);
    fixed(cube, wall, x, h / 2 + 0.2, z, w, h, d, 0, cladding);
  }
  // The gable wall and a slightly larger roof above it.
  fixed(gable, wall, x, h + 0.2, z, w, d * 0.42, d, 0, cladding);
  fixed(gable, roof, x, h + 0.32, z, w + 0.9, d * 0.42 + 0.12, d + 1.1, 0, covering);
  for (const side of [-1, 1]) {
    fixed(cube, 0xf1eee4, x + (side * w) / 2, h / 2 + 0.2, z + d / 2, 0.18, h, 0.18);
    block(0x5b5d5e, x + side * (w / 2 - 0.25), h / 2, z + d / 2 + 0.14, 0.09, h, 0.09);
  }
  block(0x5b5d5e, x, h + 0.22, z + d / 2 + 0.6, w + 0.9, 0.11, 0.13);
  if (covering !== surfaces[roofLook]) {
    const pipe = x + w / 2 - 0.25, face = z + d / 2;
    block(0x5b5d5e, pipe, h + 0.08, face + 0.37, 0.1, 0.12, 0.47);
    block(0x5b5d5e, pipe, h / 2, face + 0.17, 0.09, h - 0.28, 0.09);
    for (const y of [0.85, h - 0.35]) block(0x47494b, pipe, y, face + 0.16, 0.115, 0.035, 0.15);
  }
}
// A hollow house: wall panels, a lit lining and one wide rolling door the car fits through.
function garageShell(x, z, front) {
  Object.assign(garageRoom, { x, z });
  const brick = kardlaFacade(x, z, "brick"),
    lining = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, emissive: 0x4a463f }),
    glow = new T.MeshBasicMaterial({ color: new T.Color(1.6, 1.55, 1.4) });
  // [middle x, middle y, middle z, width, height, depth]
  for (const [u, y, v, w, h, d] of [[0, 2.15, -3.9, 16, 3.9, 0.2], [-7.9, 2.15, 0, 0.2, 3.9, 7.6], [7.9, 2.15, 0, 0.2, 3.9, 7.6],
    [-7.25, 2.15, 3.9, 1.5, 3.9, 0.2], [4.15, 2.15, 3.9, 7.7, 3.9, 0.2], [-3.1, 3.55, 3.9, 6.8, 1.1, 0.2]])
    fixed(cube, 0xb5644a, x + u, y, z + v, w, h, d, 0, brick);
  fixed(cube, 0xcfcabd, x, 2.05, z - 3.78, 15.6, 3.7, 0.04, 0, lining);
  for (const f of [-1, 1]) fixed(cube, 0xcfcabd, x + f * 7.78, 2.05, z, 0.04, 3.7, 7.5, 0, lining);
  for (const [u, y, w, h] of [[-7.25, 2.05, 1.4, 3.7], [4.15, 2.05, 7.6, 3.7], [-3.1, 3.55, 6.8, 0.9]]) fixed(cube, 0xcfcabd, x + u, y, z + 3.78, w, h, 0.04, 0, lining);
  const floor = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0x1c1c1e });
  fixed(cube, 0x6f7072, x, 0.02, z, 15.6, 0.08, 7.8, 0, floor);
  garageRoom.lit = [lining, floor];
  garageInterior(x, z);
  fixed(cube, 0xb9b5aa, x, 4.08, z, 15.8, 0.06, 7.8, 0, lining);
  for (const u of [-5, -1.2, 4]) fixed(cube, 0xffffff, x + u, 4.02, z, 0.24, 0.04, 4, 0, glow);
  block(0x2f3335, x - 3.1, 3.06, front + 0.12, 7.1, 0.14, 0.16);
  pavements.push([x, z, 8, 4]); // No grass inside.
  const door = new T.Group();
  door.position.set(x - 3.1, ground(x - 3.1, front) + 3, front + 0.05);
  model(door, cube, 0x6c777c, 0, -1.5, 0, 6.8, 3, 0.08);
  for (let y = -0.25; y > -3; y -= 0.5) model(door, cube, 0x545c60, 0, y, 0.05, 6.8, 0.05, 0.03);
  compact(door);
  scene.add(door);
  garageRoom.door = door;
}
function garageInterior(x, z) {
  const blue = 0x236b9e, yellow = 0xe9b747, steel = 0x42494d, red = 0xa82d31;
  const paint = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0x34322d, roughness: 0.72 });
  garageRoom.lit.push(paint);
  const piece = (color, u, y, v, w, h, d, geo = cube) => fixed(geo, color, x + u, y, z + v, w, h, d, 0, paint);
  const obstacle = (u, v, w, d) => {
    obstacles.push([x + u, z + v, w, d]);
    solidFence(x + u, z + v - d, w, 0);
    solidFence(x + u, z + v + d, w, 0);
    solidFence(x + u - w, z + v, 0, d);
    solidFence(x + u + w, z + v, 0, d);
  };
  // Two-post lift. Its arms are parked against the posts, clear of the driving lane.
  for (const [u, side] of [[-5.6, -1], [-0.6, 1]]) {
    piece(steel, u, 0.09, -0.75, 0.63, 0.12, 0.7);
    piece(blue, u, 1.53, -0.75, 0.35, 2.92, 0.39);
    piece(steel, u - side * 0.18, 1.56, -0.75, 0.025, 2.75, 0.16);
    piece(yellow, u - side * 0.16, 0.19, -0.22, 0.19, 0.13, 1.16);
    piece(yellow, u - side * 0.16, 0.19, -1.32, 0.19, 0.13, 1.03);
    piece(steel, u - side * 0.16, 0.28, 0.26, 0.12, 0.04, 0.12);
    piece(steel, u - side * 0.16, 0.28, -1.76, 0.12, 0.04, 0.12);
    piece(yellow, u, 1.22, -0.54, 0.18, 0.3, 0.03);
    obstacle(u, -0.74, 0.31, 1.1);
  }
  for (const u of [-4.6, -1.6]) {
    piece(yellow, u, 0.066, 0, 0.055, 0.008, 5.35);
    piece(0x515459, u, 0.065, -0.6, 0.22, 0.006, 3.8);
  }
  for (const v of [-2.4, 2.4]) piece(steel, 0, 3.9, v, 15.5, 0.2, 0.22);
  for (const u of [-6.4, -2.4, 1.6, 5.6]) piece(0x5c635f, u, 0.76, -3.72, 4, 0.10, 0.08);

  // The service bench and tool chest face into the open floor.
  piece(steel, 2.55, 0.55, -3.19, 2.55, 0.95, 0.71);
  piece(0x9d7751, 2.55, 1.07, -3.17, 2.72, 0.10, 0.83);
  piece(0x81694e, 2.55, 1.65, -3.61, 2.53, 1.03, 0.10);
  for (let i = 0; i < 7; i++) {
    const u = 1.62 + i * 0.29, h = 0.27 + (i % 3) * 0.06;
    piece(0xc8cdcd, u, 1.64, -3.54, 0.055, h, 0.045);
    piece(i % 2 ? red : steel, u, 1.64 - h / 2, -3.53, 0.075, 0.095, 0.05);
  }
  piece(blue, 3.3, 1.22, -3.04, 0.37, 0.23, 0.26);
  piece(steel, 3.3, 1.35, -3.05, 0.21, 0.07, 0.28);
  obstacle(2.55, -3.17, 1.35, 0.42);
  piece(red, 4.65, 0.59, -3.21, 0.87, 0.95, 0.68);
  piece(steel, 4.65, 1.08, -3.2, 0.92, 0.07, 0.73);
  for (const y of [0.28, 0.43, 0.58, 0.73, 0.88]) {
    piece(0x7d2227, 4.65, y, -2.855, 0.8, 0.135, 0.035);
    piece(0xc3c6c7, 4.65, y + 0.04, -2.83, 0.59, 0.029, 0.025);
  }
  obstacle(4.65, -3.21, 0.47, 0.37);

  for (const u of [5.4, 7.3]) for (const v of [-3.61, -2.93])
    piece(steel, u, 1.13, v, 0.08, 2.14, 0.08);
  for (const y of [0.27, 0.86, 1.46, 2.05]) {
    piece(steel, 6.35, y, -3.27, 1.98, 0.06, 0.74);
    for (let i = 0; i < 4; i++) {
      const u = 5.64 + i * 0.43, color = [red, blue, 0xcbb78c, 0x627055][i];
      piece(color, u, y + 0.18, -3.19, 0.26, 0.29, 0.27);
      piece(0xd2c6a9, u, y + 0.17, -3.05, 0.15, 0.085, 0.01);
      piece(steel, u - 0.06, y + 0.34, -3.17, 0.11, 0.04, 0.13);
    }
  }
  obstacle(6.35, -3.27, 1, 0.39);

  const tyre = new T.TorusGeometry(0.26, 0.09, 8, 24).rotateX(Math.PI / 2);
  for (const v of [-1.25, -0.44]) for (const y of [0.15, 0.33, 0.51, 0.69])
    piece(0x26282a, 7.25, y, v, 1, 1, 1, tyre);
  obstacle(7.25, -0.85, 0.35, 0.76);
  board(x + 2.55, ground(x + 2.55, z - 3.69) + 2.68, z - 3.69, 3.55, 0.55,
    lettering("POMPSUDE TÖÖKODA", "#263745", "#f7e0a6"));
}
function shelfPicture() {
  return canvasTexture(1024, 256, (g) => {
    g.fillStyle = "#d8d5ca";
    g.fillRect(0, 0, 1024, 256);
    const colours = ["#b5302b", "#d99a26", "#3d6f39", "#26547e", "#e3ddcb", "#6d3b67", "#d8662c", "#8fb7c3"];
    for (let row = 0; row < 4; row++) {
      const y = 12 + row * 62;
      for (let x = 4; x < 1020; ) {
        const colour = colours[Math.floor(lrnd() * 8)],
          w = 8 + lrnd() * 13,
          h = 28 + lrnd() * 20,
          n = 2 + Math.floor(lrnd() * 5);
        for (let i = 0; i < n && x < 1020; i++, x += w + 1) {
          g.fillStyle = colour;
          g.fillRect(x, y + 50 - h, w, h);
          g.fillStyle = "rgba(255,255,255,.55)";
          g.fillRect(x + 2, y + 50 - h * 0.65, w - 4, h * 0.25);
        }
      }
      g.fillStyle = "#77756e";
      g.fillRect(0, y + 50, 1024, 5);
      g.fillStyle = "#f3efe0";
      for (let x = 10; x < 1000; x += 46) g.fillRect(x, y + 51, 20, 8);
    }
  });
}
function board(x, y, z, w, h, paint, glow = 0.25, turn = 0) {
  const map = canvasTexture(1024, Math.max(64, Math.round((1024 * h) / w)), paint);
  const obj = model(
    scene,
    new T.PlaneGeometry(w, h),
    new T.MeshStandardMaterial({ map, roughness: 0.6, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: glow }),
    x,
    y,
    z,
  );
  obj.rotation.y = turn;
  return obj;
}
function lettering(label, back, fore = "#fff") {
  return (g, w, h) => {
    g.fillStyle = back;
    g.fillRect(0, 0, w, h);
    g.fillStyle = fore;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `900 ${h * 0.68}px Arial`;
    g.fillText(label, w / 2, h * 0.54, w * 0.92);
  };
}
function supermarket(x, b) {
  const front = b + 4, road = b + 16;
  const turn = -Math.atan2(selverRoadZ(x + 7, road) - selverRoadZ(x - 7, road), 14);
  const c = cos(turn), t = sin(turn), level = ground(x, b);
  plan = { x, z: b, turn, level, at: (u, v) => [x + c * u + t * v, b - t * u + c * v] };
  shopWalls(plan);
  const room = new T.Group();
  scene.add(room);
  room.position.set(x, level, b);
  room.rotation.y = turn;
  const shopBoard = (u, y, v, w, h, paint, glow) => {
    const [a, d] = shop.at(u, v);
    return board(a, y + level, d, w, h, paint, glow, turn);
  };
  // Hollow shop: walls, roof, lit shelves and glass, so the inside has real depth.
  fixed(cube, 0xb9b6ad, x, 0.06, b, 16, 0.16, 8, 0, surfaces.concrete);
  fixed(cube, 0xd5d2c8, x, 2.6, b - 3.9, 16, 5.2, 0.24, 0, surfaces.metal);
  for (const side of [-1, 1])
    fixed(cube, 0xd5d2c8, x + side * 7.9, 2.6, b, 0.24, 5.2, 8, 0, surfaces.metal);
  block(0xe9e6dc, x, 3.75, b, 15.7, 0.1, 7.8);
  fixed(cube, 0x4d4f50, x, 5.45, b, 16.3, 0.3, 8.3, 0, surfaces.concrete);
  const goods = new T.MeshStandardMaterial({ map: shelfPicture(), roughness: 0.7, emissive: 0xfff1dd, emissiveIntensity: 0.34 });
  goods.emissiveMap = goods.map;
  model(room, new T.PlaneGeometry(15.4, 2.9), goods, 0, 1.6, -3.7);
  for (const dx of [-6, -3.6, 3.4, 5.8]) {
    const shelf = model(room, new T.BoxGeometry(1.1, 1.75, 4.4), goods, dx, 1, -0.7);
    shelf.receiveShadow = false;
  }
  for (const dx of [-1.6, 1.2]) {
    block(0x58595b, x + dx, 0.55, b + 1.6, 0.75, 0.95, 1.9);
    block(scarlet, x + dx, 1.06, b + 1.6, 0.8, 0.08, 1.95);
    block(0x1f2225, x + dx, 1.35, b + 1.1, 0.42, 0.32, 0.08);
  }
  for (let i = -3; i <= 3; i++)
    fixed(cube, 0xffffff, x + i * 2.1, 3.66, b, 0.22, 0.06, 6.6, 0, lampMaterial);
  // Cladding, fascia and entrance canopy.
  fixed(cube, 0x8f9394, x, 4.5, front - 0.05, 16.1, 1.7, 0.35, 0, surfaces.metal);
  block(0xb91824, x, 4.45, front + 0.16, 16.3, 1.3, 0.16);
  shopBoard(0, 4.45, 4.27, 16.3, 1.3, lettering("SELVER", "#c41f2b"), 0.22);
  fixed(cube, 0x3c3f41, x, 3.45, front + 0.95, 4.6, 0.2, 2, 0, surfaces.metal);
  fixed(cube, 0xffffff, x, 3.33, front + 0.95, 3.8, 0.04, 0.2, 0, lampMaterial);
  for (const side of [-1, 1]) {
    fixed(trunk, 0x55585a, x + side * 2.1, 1.7, front + 1.75, 0.07, 3.4, 0.07);
    fixed(cube, 0x9d9a92, x + side * 4.7, 0.28, front, 6.5, 0.56, 0.3, 0, surfaces.concrete);
    fixed(cube, 0x26292b, x + side * 1.45, 1.75, front + 0.02, 0.1, 3.5, 0.16);
  }
  for (let j = -8; j <= 8; j += 1.6)
    if (Math.abs(j) > 1.5) block(0x2c2f31, x + j, 2.05, front + 0.02, 0.09, 3.1, 0.14);
  block(0x2c2f31, x, 2.85, front + 0.02, 15.8, 0.09, 0.14);
  // Fixed panes on both sides and two doors that slide open.
  for (const side of [-1, 1]) {
    model(room, new T.PlaneGeometry(6.4, 3.5), glassMaterial, side * 4.65, 1.85, 4).castShadow = false;
    const door = new T.Group();
    room.add(door);
    door.position.set(side * 0.7, 0, 3.92);
    model(door, new T.PlaneGeometry(1.4, 2.45), glassMaterial, 0, 1.25, 0).castShadow = false;
    for (const f of [-0.68, 0.68]) model(door, cube, 0x33373a, f, 1.25, 0, 0.05, 2.5, 0.06);
    model(door, cube, 0x33373a, 0, 2.47, 0, 1.4, 0.07, 0.06);
    shop.doors.push(door);
  }
  block(0x33373a, x, 2.5, front + 0.03, 2.8, 0.14, 0.16);
  // Offers in the windows, opening hours by the door.
  const offer = (line1, price, tone) => (g, w, h) => {
    g.fillStyle = tone;
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#fff";
    g.textAlign = "center";
    g.font = `800 ${w * 0.15}px Arial`;
    g.fillText(line1, w / 2, h * 0.24, w * 0.9);
    g.font = `900 ${w * 0.36}px Arial`;
    g.fillText(price, w / 2, h * 0.68, w * 0.92);
  };
  shopBoard(-6.4, 1.75, 4.1, 1.15, 1.5, offer("KOHUKE", "0,59", "#c8202c"), 0.12);
  shopBoard(-3.2, 1.75, 4.1, 1.15, 1.5, offer("HAPUKOOR", "1,29", "#d08a1d"), 0.12);
  shopBoard(6.4, 1.75, 4.1, 1.15, 1.5, offer("RÄIM KG", "3,49", "#1f5b7d"), 0.12);
  shopBoard(1.75, 1.6, 4.12, 0.42, 0.6, offer("AVATUD", "8–22", "#2f3437"), 0.12);
  // Pavement, trolleys, bins and bollards.
  fixed(cube, 0xa5a29a, x, 0.05, front + 2, 17, 0.12, 3.8, 0, surfaces.concrete);
  fixed(cube, 0x9d9a92, x, 0.1, front + 3.95, 17, 0.22, 0.2, 0, surfaces.concrete);
  // Narrow paved strips follow the turned forecourt without covering the road.
  const half = 8.5, segments = 17;
  for (let i = 0; i < segments; i++) {
    const at = shop.at(-half + i + 0.5, 6);
    pave(...at, Math.abs(c) * 0.5 + Math.abs(t) * 2, Math.abs(t) * 0.5 + Math.abs(c) * 2);
  }
  for (let i = 0; i < 6; i++) {
    const tx = x - 7.6 + i * 0.3,
      tz = front + 0.9;
    for (const y of [0.55, 0.78, 1])
      for (const side of [-0.27, 0.27])
        block(0xb9bdc0, tx, y, tz + side, 0.72, 0.025, 0.025);
    for (const end of [-0.34, 0.34]) block(0xb9bdc0, tx + end, 0.77, tz, 0.025, 0.46, 0.54);
    block(scarlet, tx - 0.42, 1.06, tz, 0.05, 0.05, 0.56);
    for (const end of [-0.28, 0.28]) block(0x26292b, tx + end, 0.17, tz + 0.2, 0.09, 0.13, 0.04);
  }
  for (const dx of [-3.1, 3]) {
    fixed(trunk, 0x3d4346, x + dx, 0.5, front + 0.7, 0.25, 0.9, 0.25);
    fixed(trunk, 0x1d2022, x + dx, 0.98, front + 0.7, 0.27, 0.08, 0.27);
  }
  // The bin a pilot wakes up in, beside the shop.
  const bin = new T.Group(), [bx, bz] = shop.at(9.6, 2.4);
  bin.position.set(bx, ground(bx, bz), bz);
  bin.rotation.y = turn;
  scene.add(bin);
  const green = mat(0x2f6b45);
  for (const side of [-1, 1]) {
    model(bin, cube, green, side * 0.74, 0.6, 0, 0.08, 1, 1.1);
    model(bin, cube, green, 0, 0.6, side * 0.54, 1.48, 1, 0.08);
  }
  model(bin, cube, mat(0x17201a), 0, 0.14, 0, 1.4, 0.08, 1);
  const lid = new T.Group();
  lid.position.set(0, 1.12, -0.58);
  bin.add(lid);
  model(lid, cube, mat(0x255538), 0, 0, 0.58, 1.58, 0.07, 1.18);
  obstacles.push([bx, bz, 0.85, 0.7]);
  trashBin = { at: [bx, bz], out: shop.at(9.6, 4.6), face: Math.PI - turn, lid };

  // Car park with painted bays and a gap in the row of cars for the access.
  plan = null;
  const [px, pz, pw, pd] = lot, accessX = px + 1.4;
  const from = [accessX, pz + pd], to = [accessX, selverRoadZ(accessX, road) - 1.2], width = 2.8;
  selverAccess = { from, to, width };
  pave(accessX, (from[1] + to[1]) / 2, width, (to[1] - from[1]) / 2);

  for (let i = 0; i <= 5; i++)
    block(0xe6e3d8, px - pw + 0.5 + i * 3.05, 0.08, pz - 1.3, 0.1, 0.02, 5.4);
  fixed(cube, 0x9d9a92, px, 0.1, pz - pd, pw * 2, 0.22, 0.24, 0, surfaces.concrete);
  streetLamp(px - pw + 0.2, pz - pd - 0.3);
  streetLamp(px + pw - 0.2, pz - pd - 0.3);
}
function streetLamp(x, z) {
  fixed(trunk, 0x6f7476, x, 2.6, z, 0.07, 5.2, 0.07);
  block(0x6f7476, x, 5.2, z + 0.45, 0.08, 0.08, 1);
  fixed(cube, 0xffffff, x, 5.14, z + 0.9, 0.2, 0.05, 0.4, 0, lampMaterial);
}
function bench(x, z) {
  for (const j of [0, 0.16, 0.32])
    fixed(cube, 0x8a5a35, x, 0.47, z + j - 0.16, 1.9, 0.05, 0.13, 0, surfaces.planks);
  for (const j of [0.7, 0.88])
    fixed(cube, 0x8a5a35, x, j, z - 0.26, 1.9, 0.13, 0.05, 0, surfaces.planks);
  for (const j of [-0.75, 0.75]) {
    block(0x33373a, x + j, 0.24, z, 0.07, 0.46, 0.4);
    block(0x33373a, x + j, 0.68, z - 0.3, 0.07, 0.6, 0.06);
  }
}
function lighthouse(x, b, i) {
  const wall = i === 4 ? 0xe9e4d8 : i === 5 ? 0xf2efe6 : 0xb23a30;
  obstacles.push([x, b, 3, 3]);
  if (i === 4) {
    // Kõpu is a massive square tower with buttresses.
    for (const [w, h] of [[5.4, 3.2], [4.4, 8.4], [3.5, 13]])
      fixed(cube, wall, x, h / 2, b, w, h, w, 0, surfaces.plaster);
    windowAt(x, 9.7, b + 1.76, 0.6, 0.9);
    doorAt(x, b + 2.7, 1.1, 2.1, 0x5a3d28);
  } else {
    fixed(new T.CylinderGeometry(1.35, 2.5, 13, 28), wall, x, 6.5, b, 1, 1, 1, 0, surfaces.plaster);
    for (const y of [4, 7.5, 10.6]) {
      const r = 2.5 - (y / 13) * 1.15;
      fixed(new T.CylinderGeometry(r - 0.08, r + 0.05, 1.3, 28), i === 5 ? 0xb23a30 : 0xf2efe6, x, y, b, 1.02, 1, 1.02, 0, surfaces.plaster);
    }
    doorAt(x, b + 2.46, 1, 2.1, 0x5a3d28);
  }
  fixed(trunk, 0x33373a, x, 13.1, b, 2.1, 0.22, 2.1);
  // Kõpu has an opening in the railing, where the ladder comes up.
  for (let k = i === 4 ? 1 : 0; k < 14; k++) {
    const a = (k / 14) * 6.283;
    block(0x33373a, x + cos(a) * 1.95, 13.65, b + sin(a) * 1.95, 0.05, 1, 0.05);
  }
  const ring = model(scene, new T.TorusGeometry(1.95, 0.04, 6, 32, i === 4 ? pi * 2 * 6 / 7 : pi * 2), mat(0x33373a), x, 14.15, b);
  ring.rotation.x = pi / 2;
  if (i === 4) {
    ring.rotation.z = pi / 7;
    makeLadder(x, b);
  }
  fixed(trunk, 0xffffff, x, 14.2, b, 0.55, 1.5, 0.55, 0, lampMaterial);
  model(scene, new T.CylinderGeometry(1.15, 1.15, 1.8, 14, 1, true), glassMaterial, x, 14.1, b);
  fixed(new T.ConeGeometry(1.5, 1.2, 20), 0x8f2d26, x, 15.55, b, 1, 1, 1);
  fixed(round, 0x33373a, x, 16.3, b, 0.18, 0.18, 0.18);
}
function landmarkBuilding(i, x, b, label) {
  const front = b + 4;
  if (i === 0) return supermarket(x, b);
  // Half a metre on either side keeps the outer edge of the asphalt clear.
  obstacles.push([x, b, 8.5, 4.7]);
  if (i === 2) garageRoom.box = obstacles.at(-1);
  if (i === 1) {
    // School: two plastered storeys with rows of tall windows.
    house(x, b, 16, 8, 6.4, 0xe3c784, "plaster", 0x6e3a2d);
    for (const y of [1.9, 5])
      for (const dx of [-6.6, -4.4, -2.2, 2.2, 4.4, 6.6]) windowAt(x + dx, y, front, 1.25, 1.75);
    windowAt(x, 5, front, 1.6, 1.75);
    doorAt(x, front + 0.05, 1.7, 2.6, 0x4d2f22);
    board(x, 3.5, front + 0.14, 6.2, 0.62, lettering("KÄRDLA PÕHIKOOL", "#31493c", "#f3eedd"), 0.1);
    fixed(trunk, 0xe9e7df, x - 7.6, 4, front + 1.2, 0.05, 8, 0.05);
    [0x2a6fb5, 0x1d1d1f, 0xf0efe9].forEach((col, k) => block(col, x - 6.75, 7.65 - k * 0.32, front + 1.2, 1.6, 0.32, 0.03));
  } else if (i === 2) {
    // Place the marked tuning bays directly in front of the two rolling doors.
    garageStop[0] = x - 3.1;
    garageStop[1] = front + 3.5;
    const [gx, gz] = garageStop;
    pavements.push([gx, gz, 3.8, 2.7]);
    fixed(cube, 0x686966, gx, 0.01, gz, 7.6, 0.04, 5.4, 0, surfaces.concrete);
    for (const dx of [-3.75, 0, 3.75]) block(0xffcb45, gx + dx, 0.038, gz, 0.1, 0.016, 5.4);
    block(0xffcb45, gx, 0.038, gz - 2.65, 7.6, 0.016, 0.1);
    house(x, b, 16, 8, 3.9, 0xb5644a, "brick", 0x54595c, "metal", true);
    garageShell(x, b, front);
    doorAt(x + 2.6, front, 1.05, 2.2, 0x2f5a4e);
    windowAt(x + 5.6, 1.9, front, 2.6, 1.5, 0x2f5a4e, 3);
    board(x, 3.65, front + 0.16, 7, 0.75, lettering("POMPSUDE GARAAŽ", "#2f5a4e", "#f3e7c4"), 0.12);
    const tyre = new T.TorusGeometry(0.33, 0.1, 8, 20);
    for (let k = 0; k < 5; k++) {
      const m = model(scene, tyre, mat(0x202224), x + 7.4, 0.12 + k * 0.2, front + 0.75);
      m.rotation.x = pi / 2;
    }
  } else if (i === 3) {
    house(x, b, 16, 8, 3.6, 0x9d4130, "planks", 0x5a5f61, "metal");
    fixed(cube, 0x6f2d22, x - 3, 1.6, front + 0.05, 3.4, 3.2, 0.12, 0, surfaces.planks);
    for (const dx of [-4.65, -3, -1.35]) block(0xf1eee4, x + dx, 1.6, front + 0.13, 0.12, 3.2, 0.06);
    for (const dx of [2, 4.4, 6.6]) windowAt(x + dx, 2.1, front, 1.1, 1);
    board(x + 1, 3.55, front + 0.16, 5, 0.62, lettering("KÄINA TALL", "#f1ead6", "#6f2d22"), 0.1);
    for (const [dx, dz, y] of [[-6.8, 1.5, 0.5], [-5.5, 1.6, 0.5], [-6.2, 1.5, 1.45]]) {
      const bale = model(scene, baleShape(), surfaces.straw, x + dx, y, front + dz, 0.55, 1.05, 0.55);
      bale.rotation.x = pi / 2;
      bale.castShadow = true;
    }
    for (let k = 0; k < 7; k++) {
      fixed(trunk, 0x7d5b3c, x - 17 + k * 1.4, 0.6, front + 5, 0.07, 1.3, 0.07);
      if (k) for (const y of [0.55, 1]) fixed(cube, 0x8a6847, x - 17.7 + k * 1.4, y, front + 5, 1.4, 0.1, 0.06, 0, surfaces.planks);
    }
    const stableFence = [x - 12.8, front + 5, 4.27, 0.1];
    stableFence.low = true;
    obstacles.push(stableFence);
    solidFence(x - 12.8, front + 5, 4.2, 0);
  } else if (i === 6 || i === 7) {
    // Harbour terminal with a wide waiting-room window.
    house(x, b, 16, 8, 4, 0xe8e6de, "planks", 0x2f4d61, "metal");
    for (const dx of [-5.8, -2.9, 2.9, 5.8]) windowAt(x + dx, 2.1, front, 2.3, 1.9, 0x2f4d61, 2);
    doorAt(x, front, 1.6, 2.5, 0x2f4d61);
    board(x, 3.75, front + 0.16, 7.4, 0.8, lettering(label.toUpperCase() + " SADAM", "#1f4860"), 0.16);
    const buoy = new T.TorusGeometry(0.34, 0.09, 10, 24);
    model(scene, buoy, mat(0xd8542a), x + 1.55, 1.7, front + 0.2);
    bench(x - 4.4, front + 1);
  } else {
    // Forest cabin.
    house(x, b, 16, 8, 3.4, 0x8a6442, "planks", 0x4c5a3a, "metal");
    for (const dx of [-5, 5]) windowAt(x + dx, 2, front, 1.8, 1.4, 0xe9e1cd, 2);
    doorAt(x, front, 1.2, 2.2, 0x4a3323);
    board(x, 3.2, front + 0.16, 5, 0.6, lettering("METSKOND", "#3d4a2c", "#f0e6c8"), 0.1);
    for (let k = 0; k < 24; k++) {
      const log = model(scene, trunk, mat([0x9b7650, 0x86643f][k % 2]), x - 8.4 + (k % 8) * 0.3 - 0.3, 0.2 + Math.floor(k / 8) * 0.27, front + 0.6, 0.14, 0.9, 0.14);
      log.rotation.x = pi / 2;
    }
  }
}
function besideRoad(x, b) {
  // Slide a building sideways until its whole footprint is off the asphalt.
  const clear = (u) => {
    for (let a = -8.7; a <= 8.7; a += 1.45)
      for (let c = -4.7; c <= 4.7; c += 1.55) if (!inside(u + a, b + c) || offRoad(u + a, b + c) < 4.6) return false;
    return !obstacles.some(([p, q, w, d]) => Math.abs(p - u) < w + 9 && Math.abs(q - b) < d + 5);
  };
  for (let d = 0; d < 34; d += 0.5) for (const f of [1, -1]) if (clear(x + d * f)) return x + d * f;
  return x;
}
// Wound straw: the lower half of the picture wraps around a bale, the round end is in the upper left.
function strawPicture() {
  return canvasTexture(512, 512, (g) => {
    const straws = (n, draw) => {
      for (let i = 0; i < n; i++) {
        g.strokeStyle = `hsl(${38 + (i % 7)}, ${38 + (i % 5) * 5}%, ${34 + ((i * 7) % 34)}%)`;
        g.beginPath();
        draw(Math.random(), Math.random());
        g.stroke();
      }
    };
    g.fillStyle = "#a98746";
    g.fillRect(0, 0, 512, 512);
    g.lineWidth = 1.3;
    straws(5200, (a, b) => {
      const x = a * 512, y = 256 + b * 256;
      g.moveTo(x, y);
      g.lineTo(x + 14 + (y % 22), y + Math.random() * 7 - 3.5);
    });
    g.save();
    g.beginPath();
    g.rect(0, 0, 256, 256);
    g.clip();
    straws(3800, (a, b) => {
      const r = 128 * Math.sqrt(a), t = b * 6.283;
      g.arc(128, 128, r, t, t + 9 / (r + 6));
    });
    g.strokeStyle = "rgba(70, 48, 18, .5)";
    g.lineWidth = 2;
    g.beginPath();
    for (let t = 0; t < 50; t += 0.15) g.lineTo(128 + Math.cos(t) * t * 2.5, 128 + Math.sin(t) * t * 2.5);
    g.stroke();
    g.restore();
  });
}
let baleGeo;
function baleShape() {
  if (baleGeo) return baleGeo;
  baleGeo = new T.CylinderGeometry(1, 1, 1, 32);
  const { normal, uv } = baleGeo.attributes;
  for (let i = 0; i < uv.count; i++)
    if (Math.abs(normal.getY(i)) > 0.5) uv.setXY(i, uv.getX(i) / 2, 0.5 + uv.getY(i) / 2);
    else uv.setY(i, uv.getY(i) / 2);
  return baleGeo;
}
function town() {
  setupKardlaFacades();
  paneMaterial = new T.MeshStandardMaterial({ color: 0x1b262b, roughness: 0.06, metalness: 0.35, envMapIntensity: 1.5 });
  glassMaterial = new T.MeshStandardMaterial({ color: 0xa9c4c6, roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.2, envMapIntensity: 1.6, side: T.DoubleSide, depthWrite: false });
  lampMaterial = new T.MeshBasicMaterial({ color: new T.Color(1.9, 1.7, 1.35) });
  surfaces.straw = new T.MeshStandardMaterial({ map: strawPicture(), roughness: 1 });
  const homes = [
    [0xd9a94e, "planks", 0x7a3b2b],
    [0xe6e0cf, "plaster", 0x54412f],
    [0x5f7f78, "planks", 0x3f4548],
  ];
  places.forEach(([x, z, label], i) => {
    const b = z - (i === 0 ? 16 : 10); // Selver stands back from the road.
    if (i === 7) x += 11;
    const homeX = x;
    if (![0, 4, 5, 7, 8].includes(i)) x = besideRoad(x, b);
    if ([4, 5, 8].includes(i)) lighthouse(x, b, i);
    else landmarkBuilding(i, x, b, label);
    const [px, pz] = clearSpot(x + 2, i ? z - 3 : z - 5.4, i ? 5 : 0, 0.6);
    local(px, pz, i === 0 ? scarlet : 0x2c5a68, i);
    if (i === 2) local(px + 1.4, pz, 0x6b3f62, 11);
    if (i === 3)
      for (let j of [-6, -3]) {
        const h = new T.Group();
        scene.add(h);
        h.position.set(x + j, 0.05, z - 4.3);
        h.rotation.y = 1.1;
        horseModel(h, false, j < -4 ? "chestnut" : "grey");
      }
    for (let j of [-1, 1])
      for (let n = 0; n < 3; n++) {
        let a = homeX + j * (14 + n * 9),
          d = b + 1 + rnd() * 3;
        if (
          i === 1 ||
          !inside(a, d) ||
          sample(shoreGap, a, d) < 9 ||
          offRoad(a, d) < 8 ||
          obstacles.some(([p, q, w, h]) => Math.abs(p - a) < w + 4.5 && Math.abs(q - d) < h + 4) ||
          (i === 0 && (j === 1 ? n < 2 : !n)) || // No house against Selver.
          places.some(([u, v]) => Math.hypot(a - u, d - v) < 12)
        )
          continue;
        const [wall, look, roof] = homes[(n + i) % 3];
        plan = homestead(a, d, 6.6, 5.4);
        house(a, d, 6.6, 5.4, 2.9, wall, look, roof, n === 2 ? "metal" : "tiles");
        fixed(cube, 0x8d5040, a + 1.6, 5.3, d - 0.4, 0.62, 1.7, 0.62, 0, surfaces.brick);
        for (const dx of [-2, 1.1]) windowAt(a + dx, 1.85, d + 2.7, 1.15, 1.25);
        doorAt(a - 0.45, d + 2.72, 0.9, 2.05, [0x3f5e4b, 0x6b2f25, 0x33505f][n]);
        obstacles.push([a, d, ...(plan.odd ? [3.2, 3.8] : [3.8, 3.2])]);
        plan = null;
      }
  });
  bench(beggars[0].x + 0.4, beggars[0].z - 0.9);
  makeVillages();
  makeActivities();
}

// ---- People ----
const people = [];
// Keep the school patrol and walkers separate from gadget targets.
function forEachPedestrian(visit) {
  const local = p => {
    if (!p.off && p.g.visible && p !== rider3) visit(p.g, p);
  };
  for (const p of people) local(p);
  if (liida) {
    local(liida.person);
    liida.pupils.forEach(local);
  }
  for (const { obj } of walkers) if (obj.visible) visit(obj, null);
}
const pedestrianRadius = 0.32, pedestrianHeight = 1.8;
let passingGoal, passingSide;
function walkPastPeople(x, z, free, reached) {
  const dx = x - s.x, dz = z - s.y, step = Math.hypot(dx, dz), near = [], goal = route.at(-1);
  const feet = ground(s.x, s.y) + rampHeight(s.x, s.y) + hop,
    head = feet + (isCrouching() ? 1.35 : pedestrianHeight);
  forEachPedestrian(({ position: p, scale }) => {
    const dx = s.x - p.x, dz = s.y - p.z, r = pedestrianRadius * (1 + scale.x);
    if (Math.abs(dx) > r + step || Math.abs(dz) > r + step ||
        feet >= p.y + pedestrianHeight * scale.y || head <= p.y) return;
    const d = Math.hypot(dx, dz);
    if (d && d < r + step) near.push({ nx: dx / d, nz: dz / d, gap: Math.max(0, d - r), p, r });
  });
  // Clip only inward motion against each tangent. A player already overlapping
  // someone can always move out, even when both were at the same position.
  for (const { nx, nz, gap, p, r } of near) {
    if (nx * dx + nz * dz >= -gap) continue;
    let slide = nx * dz - nz * dx;
    if (Math.abs(slide) < 1e-8) slide = 0;
    if (goal) {
      const [a, b] = goal;
      // Stop within reach of a person, or steer around them on longer trips.
      if (Math.hypot(a - p.x, b - p.z) <= r + 0.01 && dist(a, b) <= r + 0.2) return [s.x, s.y, true];
      // Remember the chosen side until the next waypoint, even in a crowd.
      const sign = passingGoal === goal ? passingSide : slide < 0 ? -1 : 1;
      slide = sign * Math.sqrt(Math.max(0, step * step - gap * gap));
    }
    // In a narrow gap the first tangent can lead into a wall or a neighbour.
    const fits = (a, b) => near.every(o => o.nx * a + o.nz * b >= -o.gap - 1e-8) && free(s.x + a, s.y + b);
    for (const side of goal ? [slide, -slide] : [slide]) {
      const a = -nx * gap - nz * side, b = -nz * gap + nx * side;
      if (fits(a, b)) {
        if (goal) {
          passingGoal = goal;
          passingSide = Math.sign(side) || 1;
        }
        return [s.x + a, s.y + b, false];
      }
    }
    return [s.x, s.y, false];
  }
  return [x, z, reached];
}
const capsule = new T.CapsuleGeometry(1, 1, 5, 12);
function bone(parent, col, a, b, r) {
  const v = new T.Vector3(...a),
    w = new T.Vector3(...b);
  const m = model(parent, capsule, col, 0, 0, 0, r, v.distanceTo(w) / 2.2, r);
  m.position.lerpVectors(v, w, 0.5);
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), w.sub(v).normalize());
  return m;
}
function person(x, z, look) {
  const g = new T.Group();
  scene.add(g);
  g.position.set(x, ground(x, z), z);
  const rig = makeFigure(look), { frame, head, limbs } = rig, still = new T.Group();
  g.add(frame);
  frame.add(still);
  for (const { f, leg, shin, arm, fore } of limbs) {
    leg.rotation.set(-0.03, f * 0.14, f * 0.045);
    shin.rotation.x = 0.05;
    arm.rotation.z = f * 0.09;
    fore.rotation.x = -0.12;
  }
  if (look.badge) model(still, cube, 0xf2efe6, 0.09, 1.31, 0.128, 0.08, 0.035, 0.012);
  const arms = limbs.map(({ arm, fore }) => ({ arm, fore }));
  let bottle = null;
  if (look.bottle) {
    // The hand holds it at the origin, with the neck along +y.
    bottle = new T.Group();
    arms[0].fore.add(bottle);
    bottle.position.set(0, -0.3, 0.078);
    const glass = new T.MeshStandardMaterial({ color: 0x3c5a26, roughness: 0.1, metalness: 0.1 });
    const outline = [[0, -0.1], [0.03, -0.1], [0.034, -0.094], [0.034, 0.03], [0.03, 0.052], [0.016, 0.082], [0.0125, 0.1], [0.012, 0.142], [0.0145, 0.144], [0.0145, 0.156], [0.01, 0.157]];
    model(bottle, new T.LatheGeometry(outline.map(([r, y]) => new T.Vector2(r, y)), 18), glass, 0, 0, 0);
    model(bottle, new T.CylinderGeometry(0.0347, 0.0347, 0.062, 18, 1, true), 0xe8dfc6, 0, -0.025, 0);
    compact(bottle);
  }
  if (look.vest) {
    // The vest itself is painted on the jacket. Radio and the band of the cap.
    model(still, cube, 0x15181b, -0.12, 1.36, 0.13, 0.05, 0.09, 0.035);
    model(head, trunk, 0xf2efe6, 0, 0.052, 0.005, 0.0925, 0.012, 0.1145);
  }
  compact(still);
  compact(head);
  contact(g, 0.95, 0.8, 0.6);
  const one = Object.assign(rig, { g, arms, bottle, x, z, phase: lrnd() * 6 });
  people.push(one);
  return one;
}
function local(x, z, coat, i) {
  const looks = [
    { cap: 0xb3202b, badge: true, top: "tee", legs: 0x26303f },
    { hair: 0x8a5f33, legs: 0x4a4038, long: true, slim: true, top: "jacket" },
    { cap: 0x2a2d30, beard: 0x5d432e, top: "tank", glasses: true, legs: 0x35507a },
    { cap: 0x6b5b40, beard: 0x9c9385, hair: 0x9c9385 },
    { cap: 0x20303c, hair: 0x7d7468 },
    { cap: 0x20303c, beard: 0xb7b0a4, hair: 0xb7b0a4 },
    { cap: 0xe8e4d8, hair: 0xa8783f, top: "print", legs: 0xb8a888 },
    { cap: 0x1c2b3a, beard: 0x6e5b47, top: "overalls", legs: 0x4a6a92 },
    { hair: 0xd0a85c, tone: 0xb97f58, long: true, slim: true, top: "tank", shorts: true, legs: 0x4f76a8, glasses: true },
    { cap: 0x46532f, beard: 0x6e4a2c },
  ];
  person(x, z, { coat, ...(looks[i] || { hair: 0x6b3a22, beard: 0x6b3a22 }) });
}

// ---- Men asking for change outside Hiiu Konsum ----
const beggars = [
  {
    x: 630, z: 133, name: "Vello",
    // Sits on his bench until somebody comes by. The seat is given from x and z.
    rest: { loop: "sit", down: "sitDown", up: "standUp", face: 0, seat: [0.4, -0.94] },
    look: { coat: 0x4d4a35, legs: 0x3a3630, hair: 0x7c7263, beard: 0x8d8475, cap: 0x3b2f2b, tone: 0xbd7d62, worn: true, bottle: true },
    ask: ["Kuule, sul paar senti ei oleks?", "Bussiraha on puudu… aus sõna!", "Üks euro, sõber. Ainult üks."],
  },
  {
    x: 633, z: 134, name: "Kalju",
    look: { coat: 0x33475a, legs: 0x4a4335, hair: 0x4a3b2e, beard: 0x5b4636, tone: 0xc08568, worn: true, bottle: true },
    ask: ["Tere-tere! Leiba tahaks osta.", "Leib… noh, vedel leib.", "Ega sul eurot üle ei ole?"],
  },
  {
    x: 635.5, z: 133.6, name: "Uudo",
    rest: { loop: "sleep", down: "lieDown", up: "getUpBack", face: 2.6, seat: [0, 0] },
    look: { coat: 0x6a3a32, legs: 0x2f3133, hair: 0x9b9487, cap: 0x55603f, tone: 0xc48a6c, worn: true, bottle: true },
    ask: ["Noormees, anna taara jaoks raha!", "Praam läks ära, raha ka läks…", "Ma maksan esmaspäeval tagasi!"],
  },
];
let bubble = null;
// Talking distance from the person of a place, or from the mark itself. A driver talks through the window.
const placePeople = [];
function withinTalk(i) {
  const [x, z] = places[i], far = s.car ? 7 : 4.5;
  const p = (placePeople[i] ??= people.find((q) => !q.look.bottle && Math.hypot(q.x - x, q.z - z) < 14));
  return dist(x, z) < far || (!!p && dist(p.g.position.x, p.g.position.z) < far);
}
// Real time, so the promise also holds after a break. A clock that was set back never silences them for longer.
const hushTime = 30 * 60e3;
const hushed = () => s.hush > Date.now() && s.hush <= Date.now() + hushTime;
function nearBeggar() {
  if (!renderer || mapOpen || race || s.car || hushed()) return null;
  return beggars.find((b) => b.body && !b.body.off && dist(b.body.g.position.x, b.body.g.position.z) < 2.9) || null;
}
function giveCoin(b) {
  route = [];
  velocity = 0;
  if (s.money < 1) {
    say(b.name + " • Pole hullu, mul ka ei ole.");
    return;
  }
  s.money--;
  s.given++;
  s.hush = Date.now() + hushTime;
  b.thanks = clock + 6;
  const thanks = ["Oled kuldne inimene!", "Terviseks! Ma mõtlen, aitäh.", "Kõpu tuletornist näeb Rootsit. Peaaegu.", "Lauluga maksan: oi, Hiiumaa…"];
  b.line = thanks[s.given % thanks.length];
  say(b.name + " sai 1 €  •  Sul on " + s.money + " €");
  save();
}
function turnPerson(g, to, dt) {
  const gap = Math.atan2(sin(to - g.rotation.y), cos(to - g.rotation.y));
  g.rotation.y += gap * Math.min(1, dt * 3);
  return Math.abs(gap);
}
// Sitting or sleeping while nobody is near. Returns true while the man is not on his feet.
function restBeggar(b, d, asks, dt) {
  const { rest, body } = b, { g } = body;
  if (!rest) return false;
  const { loop, down, up } = rest, done = moveDone(body);
  let next = null;
  if (body.move === up) next = done ? null : up;
  else if (body.move === loop) next = asks ? up : loop;
  else if (body.move === down) next = !done ? down : asks ? up : loop;
  else if (asks || dist(...b.home) < 8 || Math.hypot(g.position.x - b.home[0], g.position.z - b.home[1]) > 0.8) b.alone = 0;
  else if ((b.alone = (b.alone || 0) + dt) > 6 && turnPerson(g, rest.face, dt) < 0.05) next = down;
  body.still = !!next;
  if (!next) return false;
  if (next === down) {
    // Get to the exact spot, so that he meets the seat.
    g.position.x += (b.home[0] - g.position.x) * Math.min(1, dt * 3);
    g.position.z += (b.home[1] - g.position.z) * Math.min(1, dt * 3);
    g.rotation.y = rest.face;
    b.alone = 0;
  }
  playMove(body, next, dt);
  g.position.y = ground(g.position.x, g.position.z) + 0.06;
  b.reach = 0;
  if (asks && !bubble) bubble = { d, who: b.body, at: new T.Vector3(g.position.x, g.position.y + (loop === "sleep" ? 1.5 : 1.9), g.position.z), text: loop === "sleep" ? "Mhh… kes seal on?" : "Oota-oota, ma tõusen!" };
  return true;
}
// One shout per visit. A wider exit radius prevents repeats at the edge of the lot.
const admireCar = (() => {
  const praise = [
    [
      "Vello • Oi heldus, kus on alles vinge pill!",
      "Vello • Mo vana paat tegi ka sihukest häält. Siis läks põhja!",
      "Vello • See oo ju lennuk! Kus sa tiivad jätsid?",
      "Vello • Kena auto! Kas sa mo ka ühe tiiru viid?",
    ],
    [
      "Kalju • Vaata, Vello! See oo alles vägev masin!",
      "Kalju • Küll müriseb kenasti! Nagu Sõru praam!",
      "Kalju • No on äge auto! Poes käisid või rallil?",
      "Kalju • Sihukse pilliga jõuad enne praami Saaremaale!",
    ],
    [
      "Uudo • Mo uni läks ära, aga pill oo uhke!",
      "Uudo • Ohoo! See võtab ju kadakal okkad maha!",
      "Uudo • Nii kena hääl, et pane või raadio kinni!",
      "Uudo • Oi poiss! Mitu hobust sa Käinast ära tõid?",
    ],
  ];
  let game, visit, ready, speaker, lines;
  return function () {
    if (game !== s) {
      game = s;
      visit = null;
      ready = 0;
      speaker = 0;
      lines = praise.map(group => Math.floor(Math.random()*group.length));
    }
    const distance = dist(beggars[1].x,beggars[1].z);
    if (distance > 24) visit = null;
    if (!s.car || s.tune !== 4 || myCar.userData.kit?.bike || carDamage() === 100 || race || intro || s.jail) return false;
    if (!visit && distance < 16 && clock >= ready && bubble?.d !== 0) {
      for (let n = 0; n < beggars.length; n++) {
        const i = (speaker+n)%beggars.length, who = beggars[i].body;
        if (!who.g.visible || ["sleep","lieDown","getUpBack","drink"].includes(who.move)) continue;
        const text = praise[i][lines[i]++ % praise[i].length];
        speaker = (i+1)%beggars.length;
        visit = { who, text, until: clock+4.5 };
        ready = clock+16;
        break;
      }
    }
    if (visit && clock < visit.until && bubble?.d !== 0) {
      const {who,text} = visit, at = who.g.position.clone();
      at.y += who.move === "sit" ? 1.65 : 2.05;
      feel(who, "glad", 1.5);
      bubble = {who, text, at, d:distance, shout:true};
    }
    return distance < 16;
  };
})();
function updatePeople(dt) {
  bubble = null;
  for (const p of people) {
    if (p.off) {
      p.g.visible = false;
      continue;
    }
    const d = dist(p.g.position.x, p.g.position.z);
    p.g.visible = d < (lite ? 45 : 80);
    if (!p.g.visible) continue;
    p.head.rotation.set(sin(clock * 0.9 + p.phase) * 0.05, 0, 0);
    const turn = Math.atan2(s.x - p.g.position.x, s.y - p.g.position.z);
    if (p.ouch > clock) feel(p, p.ouch - clock > 1.6 ? "shock" : "angry");
    if (p.ouch > clock) bubble = { d: 0, at: new T.Vector3(p.g.position.x, p.g.position.y + 2, p.g.position.z), text: "Ai! Kes seda tegi?", who: p };
    if (s.car && d < 4.5 && Math.abs(velocity) > 5) {
      // Everyone hops out of the way of a moving car.
      const side = (p.g.position.x - s.x) * cos(yaw) + (p.g.position.z - s.y) * sin(yaw) < 0 ? -1 : 1;
      p.g.position.x += cos(yaw) * side * dt * 7;
      p.g.position.z += sin(yaw) * side * dt * 7;
      feel(p, "angry", 2);
      bubble = { d: 0, at: new T.Vector3(p.g.position.x, p.g.position.y + 2, p.g.position.z), text: "Hei! Vaata, kuhu sõidad!", who: p };
    } else if (!p.look.bottle && p !== rider3) {
      const x = p.g.position.x + (p.x - p.g.position.x) * Math.min(1, dt),
        z = p.g.position.z + (p.z - p.g.position.z) * Math.min(1, dt);
      // Wait if the player now stands in the way back to our usual spot.
      if (!s.foot || dist(x, z) >= Math.min(d, pedestrianRadius * (1 + p.g.scale.x))) {
        p.g.position.x = x;
        p.g.position.z = z;
      }
    }
    if (d < 9 && !p.still) {
      const gap = turn - p.g.rotation.y;
      p.g.rotation.y += Math.atan2(sin(gap), cos(gap)) * Math.min(1, dt * 3);
    }
    if (!p.look.bottle)
      p.arms.forEach(({ arm }, i) => (arm.rotation.x = sin(clock + p.phase + i * 2) * 0.05));
  }
  const admiring = admireCar();
  for (const b of beggars) {
    const { g, arms, phase } = b.body;
    if (!g.visible) continue;
    if (clock < (b.thanks || 0)) feel(b.body, "glad");
    // Recorded movement: wait unsteadily, take a sip now and then, and stagger towards someone close by.
    const d = dist(g.position.x, g.position.z),
      asks = d < 8 && !race && (!hushed() || clock < (b.thanks || 0));
    if (restBeggar(b, d, asks, dt)) continue;
    const [hx, hz] = b.home, home = Math.hypot(g.position.x - hx, g.position.z - hz);
    let step = [0, 0];
    // Swaying shifts his feet a little, so he only sets off when he is clearly away from his place.
    b.walks = asks ? d > (b.walks ? 2.2 : 2.8) : home > (b.walks ? 0.12 : 0.8);
    if (b.walks && asks && home < 1.6 && !s.car)
      step = [(s.x - g.position.x) / d, (s.y - g.position.z) / d];
    else if (b.walks && !asks)
      step = [(hx - g.position.x) / home, (hz - g.position.z) / home];
    if (!asks && home > 0.3) turnPerson(g, Math.atan2(step[0], step[1]), dt);
    const pace = moves.drunkWalk.speed;
    g.position.x += step[0] * dt * pace;
    g.position.z += step[1] * dt * pace;
    g.position.y = ground(g.position.x, g.position.z) + 0.06;
    const sip = !asks && sin(clock * 0.37 + phase) > 0.8 ? 1 : 0;
    const going = step[0] || step[1];
    playMove(b.body, going ? "drunkWalk" : sip || (b.body.move === "drink" && !moveDone(b.body)) ? "drink" : "drunkWait", dt);
    // The free hand asks for money.
    b.reach = (b.reach || 0) + ((asks ? 1 : 0) - (b.reach || 0)) * Math.min(1, dt * 4);
    const hand = arms[1];
    hand.arm.quaternion.slerp(askArm, b.reach);
    hand.fore.rotation.x += (-0.8 - hand.fore.rotation.x) * b.reach;
    if (asks && !admiring && (!bubble || d < bubble.d))
      bubble = {
        d,
        at: new T.Vector3(g.position.x, g.position.y + 2.02, g.position.z),
        text: clock < (b.thanks || 0) ? b.line : b.ask[Math.floor(clock / 4 + phase) % b.ask.length],
        who: b.body,
      };
  }
  for (const p of people) if (p.g.visible) liveFace(p, dist(p.g.position.x, p.g.position.z), dt);
  if (bubble) speak(bubble.text, true, bubble.who, bubble.shout);
}
function drawBubble(W, H) {
  if (!bubble) return;
  const p = bubble.at.clone().project(camera);
  if (p.z > 1 || Math.abs(p.x) > 0.95) {
    if (bubble.shout) {
      const [name, words] = speakerLine(bubble.text);
      subtitle(name, textRows(words, Math.min(760, W - 80), 21), W / 2, H * 0.71, 21);
    }
    return;
  }
  const [name, words] = speakerLine(bubble.text.replace(/^Liida:/, "Liida •")), rows = textRows(words, 360, 18);
  const w = Math.max(...rows.map((row) => ctx.measureText(row).width)) + 30, h = rows.length * 23 + (name ? 19 : 0) + 14,
    x = Math.max(w / 2 + 12, Math.min(W - w / 2 - 12, ((p.x + 1) / 2) * W)),
    top = Math.max(150, ((1 - p.y) / 2) * H - 10 - h);
  box(x - w / 2, top, w, h, "rgba(8,14,20,.6)", 12);
  if (name) softText(name, x, top + 20, 14, ui.gold, 800);
  rows.forEach((row, i) => softText(row, x, top + (name ? 19 : 0) + 24 + i * 23, 18, "#ffffff"));
}
function makeBeggars() {
  for (const b of beggars) {
    const { g } = (b.body = person(b.x, b.z, b.look)), rest = b.rest;
    b.home = [b.x, b.z];
    if (!rest) continue;
    // Lying or sitting down carries the hips away from where the feet stood.
    const [x, , z] = movePose(rest.down, moves[rest.down].seconds), c = cos(rest.face), n = sin(rest.face);
    g.position.x += rest.seat[0];
    g.position.z += rest.seat[1];
    b.home = [g.position.x - x * c - z * n, g.position.z - z * c + x * n];
    g.rotation.y = rest.face;
    b.body.move = rest.loop;
    b.body.moveTime = b.body.fade = 0;
  }
}
