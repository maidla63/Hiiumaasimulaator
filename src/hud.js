// Screen texts and minimap. The full-screen map is in maps.js.
// Colours and lettering follow the settings menu.
const ui = { dark: "rgba(13,28,41,.8)", solid: "#101c29", cream: "#fff9ed", soft: "#c2d1d6", gold: "#ffd66b", peach: "#ff976e", green: "#7be3b1", red: "#ff7a5c", line: "#b57bff" };
const pinTone = ["#cf2b36", "#d59a2b", "#4f8f5b", "#8a5a3a", "#c96b3b", "#c96b3b", "#2f7fa5", "#2f7fa5", "#c96b3b", "#5c7f3f"];
const pinSign = ["S", "K", "P", "T", "M", "M", "⚓", "⚓", "M", "♣"];
function shade(text, x, y, size, color, align = "left", weight = 800) {
  // Text that stays readable over any scenery without a box behind it.
  ctx.font = weight + " " + size + "px " + uiFont;
  ctx.textAlign = align;
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(3, size * 0.17);
  ctx.strokeStyle = "rgba(6,12,15,.68)";
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}
// ---- Conversation text: no panel, soft shadow, the speaker in an accent colour. ----
function speakerLine(text) {
  // "Name • words". Status lines use wider gaps around their dots.
  const said = /^(\p{Lu}[\p{L} .-]{0,22}?) • (?! )(.+)$/u.exec(text);
  return said && !said[1].endsWith(" ") ? [said[1], said[2]] : ["", text];
}
function textRows(text, width, size) {
  ctx.font = "600 " + size + "px " + uiFont;
  const rows = [""];
  for (const word of text.split(" ")) {
    if (rows.at(-1) && ctx.measureText(rows.at(-1) + " " + word).width > width) rows.push(word);
    else rows[rows.length - 1] += (rows.at(-1) && " ") + word;
  }
  return rows;
}
function softText(text, x, y, size, color, weight = 600) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,.95)";
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 1.5;
  txt(text, x, y, size, color, "center", weight, uiFont);
  // A second pass deepens the shadow, so white letters also read against a bright sky.
  ctx.fillText(text, x, y);
  ctx.restore();
}
function subtitle(name, rows, x, bottom, size) {
  const step = size * 1.28, top = bottom - (rows.length - 1) * step - (name ? size * 1.15 : 0);
  ctx.font = "600 " + size + "px " + uiFont;
  const half = Math.max(...rows.map((row) => ctx.measureText(row).width)) / 2 + 90, high = bottom - top + size * 2.4;
  ctx.save();
  ctx.translate(x, (top + bottom) / 2 - size * 0.35);
  ctx.scale(half, high / 2);
  const dim = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  dim.addColorStop(0, "rgba(4,8,12,.5)");
  dim.addColorStop(0.65, "rgba(4,8,12,.32)");
  dim.addColorStop(1, "rgba(4,8,12,0)");
  ctx.fillStyle = dim;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
  if (name) softText(name, x, top, size * 0.72, ui.gold, 800);
  rows.forEach((row, i) => softText(row, x, bottom - (rows.length - 1 - i) * step, size, "#ffffff"));
}
function keycap(key, x, y, size = 17) {
  // A key drawn like a real one. Returns where the text after it starts.
  ctx.font = "800 " + size + "px " + uiFont;
  const w = Math.max(size * 1.6, ctx.measureText(key).width + size * 0.8), h = size * 1.55;
  box(x, y - h * 0.72 + 2.5, w, h, "rgba(4,10,16,.6)", 6);
  box(x, y - h * 0.72, w, h, ui.cream, 6);
  txt(key, x + w / 2, y, size, ui.solid, "center", 800, uiFont);
  return x + w + size * 0.55;
}
function title(text, x, y, size, align = "left", color = ui.cream) {
  // Heavy slanted heading with the peach full stop of the settings menu.
  ctx.font = "italic 900 " + size + "px " + uiTitle;
  const w = ctx.measureText(text).width, from = align === "center" ? x - w / 2 : x;
  ctx.textAlign = "left";
  ctx.lineJoin = "round";
  ctx.lineWidth = size * 0.12;
  ctx.strokeStyle = "rgba(6,14,22,.6)";
  ctx.strokeText(text + ".", from, y);
  ctx.fillStyle = color;
  ctx.fillText(text, from, y);
  ctx.fillStyle = ui.peach;
  ctx.fillText(".", from + w, y);
}
function showHudGoal() {
  const cruising = s.car && Math.abs(velocity) > 2;
  return !s.jail && !phone && (!cruising || drive || race || craft || roadside.tracking() || prefs.tips === 1);
}
function goalCard([kicker, text, hint]) {
  const key = /^(\S)   (?=\S)/.exec(hint);
  shade(kicker, 28, 37, 12, "#a9e3ce", "left", 650);
  shade(text, 28, 57, 17, ui.cream, "left", 750);
  if (hint) {
    const x = key ? keycap(key[1], 28, 78, 11) : 28;
    shade(key ? hint.slice(4) : hint, x, 78, 13, ui.soft, "left", 600);
  }
}
function trail(points, width, color) {
  if (points.length > 1) line(points, color, width);
}
// On foot the screen stays clean until the map has something to guide.
function guiding() {
  return !prefs.mapAuto || !!(s.car || s.ride || s.scooter || craft || race || waypoint || route.length || drive || stars);
}
function miniShown() {
  return prefs.map < 2 && guiding();
}
function drawCompass(W, heading) {
  const place = (bearing) => Math.atan2(sin(bearing - heading), cos(bearing - heading));
  box(W / 2 - 170, 12, 340, 26, "rgba(13,28,41,.62)", 8);
  box(W / 2 - 1, 34, 2, 6, ui.gold);
  ["N", "NE", "E", "SE", "S", "SW", "W", "NW"].forEach((name, i) => {
    const off = place((i * pi) / 4);
    if (Math.abs(off) < 1.35) txt(name, W / 2 + off * 118, 30, i % 2 ? 11 : 15, i % 2 ? ui.soft : ui.cream, "center", 800, uiFont);
  });
  for (const cop of cops) {
    if (!cop.on || dist(cop.x, cop.z) > 250) continue;
    const off = place(Math.atan2(cop.x - s.x, s.y - cop.z));
    box(W / 2 + Math.max(-1.35, Math.min(1.35, off)) * 118 - 7, 38, 14, 5, "#e0323c", 2);
  }
}
function mapMarks(k, turn = 0) {
  // Everything that moves on the map, drawn at the same screen size at any zoom.
  if (gps && !route.length) {
    trail([[s.x, s.y], ...gps.path], 7 / k, "#2b1746");
    // The player's own pin is cyan, the way to a mission is pink.
    trail([[s.x, s.y], ...gps.path], 4.4 / k, waypoint && !drive ? "#46d9d0" : "#ff6fb5");
  }
  if (route.length) {
    const line = rideLine();
    trail(line, 7 / k, "#5a2415");
    trail(line, 4.4 / k, "#ff8a57");
  }
  const mark = (x, z, size, tone, sign, dark = ui.solid) =>
    at(x, z, 0.82 / k, () => {
      dot(0, 0, size + 2.5, "#fffaf0");
      dot(0, 0, size, tone);
      ctx.rotate(turn);
      if (sign) txt(sign, 0, size * 0.38, size * 1.15, dark, "center", 800);
    });
  const details = !s.car || prefs.tips === 1;
  if (details) {
    places.forEach(([x, z], i) => mark(x, z, 9, pinTone[i], pinSign[i], "#fffaf0"));
    if (!s.car) mark(s.carAt[0], s.carAt[1], 7, "#d8303a");
    if (!classicMode) roadside.map(mark);
    sights.forEach((one) => mark(one.at[0], one.at[1], 8, one.tone, one.icon, "#fffaf0"));
    for (const [kind, one] of Object.entries(gadgets)) if (!s.arms.includes(kind)) mark(one.at[0], one.at[1], 8, "#2b2f33", "✦", ui.gold);
    mark(...clothingStop, 8, "#c95287", "8");
    mark(...dealer, 8, "#25c8af", "O");
    mark(...jailhouse, 8, "#4b5960", "V", "#fffaf0");
  }
  jobMarks(mark, details);
  for (const end of roadEnds) if (end.closed) mark(end.x,end.z,7,"#c43428","−","#fff");
  const needsFuel = s.car && carSpec() && fuelLeft() / carClass().tank <= 0.2;
  if (details || needsFuel) for (const one of stations) mark(...one.at, 7, "#1f6f8b", "+", "#fffaf0");
  craftMarks(mark);
  const start = !drive && (details || !gps) && giverSpot();
  if (start) mark(start[0], start[1], 10, ui.green, "!");
  const goal = wayGoal();
  if (goal) mark(goal[0], goal[1], 10, drive || race ? ui.gold : ui.line, drive || race ? "★" : "");
  const quest = target();
  if (quest >= 0) at(places[quest][0], places[quest][1], 1 / k, () => {
    ctx.beginPath();
    ctx.arc(0, 0, 15 + sin(clock * 4) * 1.5, 0, 7);
    ctx.strokeStyle = ui.gold;
    ctx.lineWidth = 3.5;
    ctx.stroke();
  });
  // No dot per officer: the area they are searching flashes around where they last saw the player.
  if (stars > 0) {
    ctx.beginPath();
    ctx.arc(lastSeen.x, lastSeen.z, 85, 0, 7);
    ctx.fillStyle = Math.floor(clock * 3) % 2 ? "rgba(47,107,255,.28)" : "rgba(224,50,60,.28)";
    ctx.fill();
  }
}
function playerArrow(k, angle) {
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.scale(0.82 / k, 0.82 / k);
  ctx.rotate(angle);
  const arrow = [[0, -14], [10, 11], [0, 6], [-10, 11], [0, -14]];
  line(arrow, ui.solid, 5);
  line(arrow, "#ffffff", 0, true);
  ctx.restore();
}
function tripLeft() {
  // Distance along the GPS line, or nothing while there is none.
  const trip = directions();
  if (!trip) return "";
  const first = gps.path[0];
  return km(Math.max(0, trip.total + dist(...first) - Math.hypot(trip.x - first[0], trip.y - first[1])));
}
function taskLines() {
  // The most urgent goal first: race, mission, then the original quest.
  const job = craftLines();
  if (job) return job;
  if (race) return ["Heltermaa sprint", ["Värav " + race.next + " / 4", tripLeft()].filter(Boolean).join("  •  "), "T   Katkesta"];
  if (drive) {
    const step = drive.steps[drive.step];
    const title = drive.kind === "story" ? (s.story + 1) + "/" + storyDrives.length + "  •  " + drive.title : drive.title;
    let hint = driveTarget() ? "Järgi kaardil joont" : "Hoia politseist eemale";
    if (craft) hint = craft.kind === "ladder" ? "Tule tornist alla" : craft.air || craft.kind === "chute" ? "Maandu kõigepealt" : inMissionVehicle(step) && !step.work ? "Järgi suunamärki" : "F   Välju kõigepealt";
    else if (step.take && !s.car && nearCar()?.car.userData.look[1] === step.take) hint = "F   Istu rooli";
    else if (drive.carry) hint = "Vii kast auto pakiruumi juurde";
    else if (drive.work && !step.fish && step.work) hint = drive.ring ? "E   Taba rohelist" : "Töö käib…";
    else if (!inMissionVehicle(step)) {
      if (step.foot) hint = "F   Astu maha ja jätka jalgsi";
      else if (step.cycle) hint = s.car ? "F   Välju autost, siis B rattale" : "B   Võta jalgratas";
      else if (s.car || s.scooter) hint = "F   Välju sõidukist";
      else if (nearCar() && (!step.plate || nearCar().car.userData.look[1] === step.plate)) hint = "F   Istu rooli";
      else hint = "Mine auto juurde, seejärel F";
    } else if (atWork()) hint = route.length || Math.abs(velocity) >= 1 ? "Peatu tähise juures" : step.shop ? "E   Ava kassa töölaud" : s.car ? "E   Astu välja ja tee töö ära" : "E   Tee töö ära";
    else if (drive.spot && dist(...driveTarget()) < searchRange) hint = searchHint();
    if (step.speed && s.foot && !craft) hint = "F   Istu autosse, ratas ei jõua nii kiiresti";
    if (step.fish && drive.work) hint = "Näkkas!   •   Kerin sisse…";
    if (step.full && drive.charge < 100 && onBicycle()) hint = "Vänta veel " + Math.ceil((100-drive.charge)*3.3) + " m";
    if (drive.kind === "trial") hint = s.car ? "P → 1   Katkesta" : "F   Istu rooli";
    const status = step.charge ? "   •   Aku " + Math.floor(drive.charge) + "%" : jobStatus();
    let text = step.text;
    const goal = (drive.job || drive.kind === "trial") && driveTarget();
    if (goal) {
      text = [text, tripLeft()].filter(Boolean).join("  •  ");
      if (drive.job && s.car && dist(...goal) < 9) hint = "Peatu siin";
    }
    return [title + status, text, hint];
  }
  if (mission()) return ["Reisipäevik  " + (progress().task + 1) + " / " + total, mission()[2] + ": " + places[target()][2], nearest() === target() ? "E   Alusta ülesannet" : "R   Näita teed"];
  const quest = ["Räägi Joonas Telleriga", "Too koolist dünamo", "Otsi üles Pompsud", "Vänta aku täis rattaga", "Vii aku Selverisse", ""][s.stage];
  if (!classicMode && roadside.tracking()) return ["TEEABI", "Peatu suitseva auto kõrval", "F   Välju   •   E   Paranda mootor"];
  if (quest) return ["Külmikute päästmine", quest, "R   Näita teed"];
  if (!classicMode && giverSpot()) return [roman(chapterOf(s.story)) + " peatükk  •  " + saga[chapterOf(s.story)].title, saga[chapterOf(s.story)].goal, "P → 1   Järgmine: " + storyDrives[s.story].title];
  if (!classicMode && voteOpen()) return ["Viimane otsus", "Mine jalgsi Keskväljakule ja anna oma hääl", "P → 1   Märgi kaardile"];
  return null;
}
function clockText(t) {
  return Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
}
// ---- Vehicle condition and fuel, beside the navigation display. ----
function rideStatusBar(icon, label, share, x, y, width, accent, warn) {
  const fraction = Math.max(0, Math.min(1, share));
  drawIcon(icon, x + 7, y + 7, 14);
  const fill = warn ? ui.red : accent;
  if (warn) {
    shade(label, x + 18, y - 5, 11, ui.soft, "left", 650);
    shade(Math.round(fraction * 100) + "%", x + width, y - 5, 11, fill, "right", 750);
  }
  box(x + 18, y + 5, width - 18, 4, "rgba(228,243,243,.22)", 2);
  if (fraction) box(x + 18, y + 5, (width - 18) * fraction, 4, fill, 2);
}
function drawRideStatus(mapY) {
  if (!s.car || craft || s.jail || phoneSlide >= 0.02) return;
  const spec = carSpec(), damage = carDamage();
  if (!spec && !damage) return;
  const fuel = spec ? fuelLeft() / carClass().tank : 0;
  const width = (mini.w - 24) / 2, x = mini.x, y = mapY - (s.stage === 3 || s.stage === 4 ? 72 : 32);
  box(x, y - 4, mini.w, 24, "rgba(10,26,39,.63)", 7);
  rideStatusBar("condition", "Kere", 1 - damage / 100, x + 7, y, width, "#e4b7a5", damage >= 70);
  if (spec) rideStatusBar("fuel", "Kütus", fuel, x + 17 + width, y, width, "#8ce1d2", fuel <= .12);
}
const mini = { x: 26, w: 222, h: 136 };
function phoneHudButton(H) {
  return [mini.x + (miniShown() ? mini.w + 9 : 0), H - 55, 30];
}
function drawPhoneShortcut(H) {
  const [x, y, size] = phoneHudButton(H);
  box(x, y, size, size, phone ? "#265963" : "rgba(10,26,39,.7)", 8);
  drawIcon("mobile", x + size / 2, y + size / 2, 17);
}
function hud() {
  const W = hudWidth, H = hudHeight;
  ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (intro) {
    drawIntro(W, H);
    return;
  }
  if (shopping) return shopHud(W,H);
  if (keysOpen) return drawKeys(W, H);
  // Binoculars cover everything but their own keys.
  if (craft?.scope && !phone) {
    drawScope(W, H);
    return prompts(W, H);
  }
  // Goal, top left.
  const lines = showHudGoal() ? taskLines() : null;
  if (lines) {
    goalCard(lines);
  }
  ringHud(W, H);
  if (atWork()) {
    box(31, 132, 245, 7, ui.dark, 3);
    if (drive.work) box(31, 132, 245 * drive.work / drive.steps[drive.step].work, 6, ui.gold, 3);
  }
  jobHud(W);
  const left = drive?.left ?? null;
  if (race || left !== null) {
    const t = race ? (performance.now() - race.start) / 1000 : left;
    shade(race ? t.toFixed(2) : clockText(t), W / 2, 62, 40, !race && t < 15 ? ui.red : ui.cream, "center", 900);
  }
  // The upper right is reserved for police warnings.
  if (stars) {
    const fade = calm > 0 && Math.floor(clock * 4) % 2, y = 39;
    for (let i = 0; i < 3; i++)
      shade("★", W - 30 - (2 - i) * 23, y, 21, i < Math.ceil(stars) ? (fade ? ui.soft : "#ff9d87") : "rgba(255,255,255,.32)", "right");
  }
  if (!race && !s.jail) {
    if (prefs.tips === 1 && clock < 60) shade("P  telefon   ·   M  kaart   ·   Tab  klahvid", W - 31, stars ? 63 : 37, 13, ui.soft, "right", 650);
    if (!classicMode) roadside.hud(W,H, prefs.tips === 1);
    if (!window.chrome?.webview && clock < 15 && !isMouseLookLocked() && lookInputMode() && !(banner && clock < banner.until)) {
      const hint = mouseLookFallback || typeof canvas.requestPointerLock !== "function" ?
        "Ringivaatamine  ·  Parem hiir" : "Ringivaatamine  ·  F2";
      shade(hint, W - 30, H - 19, 13, ui.soft, "right", 600);
    }
  }
  // On foot, align the map with the camera-relative movement controls.
  const miniYaw = camYaw + (onOwnFeet() && useOrbitView() ? orbitLook.azimuth : 0);
  const shown = miniShown(), y = H - (shown ? mini.h : 0) - 26, k = craft ? 0.5 : s.car ? 0.76 : 1.08;
  if (prefs.compass && guiding()) drawCompass(W, miniYaw);
  if (shown) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(mini.x, y, mini.w, mini.h, 14);
    ctx.fillStyle = "rgba(22,41,57,.86)";
    ctx.fill();
    ctx.clip();
    ctx.translate(mini.x + mini.w / 2, y + mini.h * 0.66);
    ctx.scale(k, k);
    ctx.rotate(-miniYaw);
    ctx.translate(-s.x, -s.y);
    ctx.save();
    ctx.globalAlpha = 0.72;
    drawSheet(ctx, bg);
    roadLines(ctx, k, false, 0.55);
    ctx.restore();
    // A veil mutes the sheet; a canvas filter on every stroke cost most of the HUD.
    ctx.fillStyle = "rgba(24,34,40,.2)";
    ctx.fillRect(s.x - 4000, s.y - 4000, 8000, 8000);
    mapMarks(k, miniYaw);
    playerArrow(k, yaw);
    ctx.restore();
    ctx.beginPath();
    ctx.roundRect(mini.x, y, mini.w, mini.h, 14);
    const hour = islandHour();
    if (hour < 6 || hour > 21) {
      ctx.fillStyle = "rgba(8,14,44,.38)";
      ctx.fill();
    }
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = "rgba(206,237,236,.68)";
    ctx.stroke();
    // Intersect the true north ray from the rider with the inset map border.
    const nx = -sin(miniYaw), ny = -cos(miniYaw), riderY = mini.h * 0.66;
    const radius = Math.min((mini.w / 2 - 15) / Math.abs(nx),
      ((ny > 0 ? mini.h - riderY : riderY) - 15) / Math.abs(ny));
    shade("N", mini.x + mini.w / 2 + nx * radius, y + riderY + ny * radius + 5, 13, ui.cream, "center");
    const left = tripLeft();
    if (left) shade(left, mini.x + 12, y + 25, 14, ui.cream);
  }
  if (!race && !s.jail) drawPhoneShortcut(H);
  // Quest battery and counters above the minimap.
  if (s.stage === 3 || s.stage === 4) {
    box(mini.x, y - 20, mini.w, 11, "rgba(8,15,18,.8)", 5);
    if (s.power) box(mini.x, y - 20, (mini.w * s.power) / 100, 11, ui.gold, 5);
    shade("Aku " + Math.floor(s.power) + "%", mini.x, y - 30, 17, ui.cream);
  }
  if (prefs.counters && (!s.car || prefs.tips === 1)) shade("◆ " + (s.gems?.length || 0) + "/" + tokens.length + "    ⚑ " + s.seen.length + "/10", shown ? mini.x + mini.w + 48 : mini.x + 39, H - 35, 13, ui.soft);
  if (s.car && ride.points > 60) {
    shade(String(Math.round(ride.points)), W / 2, 118, 46, ui.gold, "center", 900);
    shade("Triiv  ×" + ride.times, W / 2, 146, 19, ui.cream, "center");
  }
  drawRideStatus(y);
  wildlife.hud(W,H);
  drawCraft(W, H);
  // The spoken or status line, measured first so the key prompts can make room for it.
  let line = null;
  if (clock < until || clock < boost) {
    const words = clock < until ? message : "Kiirendus  " + Math.ceil(boost - clock) + " s";
    const [name, said] = speakerLine(words);
    // Beside the dashboard the line has less room.
    const side = craft || s.car ? mini.x + mini.w + 12 : 40;
    // With a large HUD scale there is no room beside it, so the line goes above the map instead.
    const beside = W - 2 * side >= 420, rows = textRows(said, Math.min(760, beside ? W - 2 * side : W - 80), 24);
    line = [name, rows, W / 2, beside ? H - (craft ? 52 : 36) : H - mini.h - 90, 24];
  }
  promptLift = line ? Math.max(0, H - line[3] - 36 + (line[1].length - 1) * 31 + (line[0] ? 28 : 0) - 6) : 0;
  if (!s.jail) prompts(W, H);
  drawJail(W, H);
  drawBubble(W, H);
  if (line) subtitle(...line);
  if (banner && clock < banner.until) {
    const t = Math.min(1, (banner.until - clock) * 1.5);
    ctx.globalAlpha = t;
    title(banner.top.replace(/[.!]$/, ""), W / 2, H * 0.3, 58, "center", banner.bad ? ui.red : ui.cream);
    shade(banner.low, W / 2, H * 0.3 + 46, 26, ui.gold, "center", 700);
    ctx.globalAlpha = 1;
  }
  if (stars) {
    const leads = [seenAs.plate && ["AUTO", !(s.car && myCar.userData.look[1] === seenAs.plate)], ["RIIDED", s.outfit !== seenAs.outfit]].filter(Boolean);
    leads.forEach(([name, broken], i) => shade(broken ? name + " ✓" : name, W - 120 - (leads.length - 1 - i) * 74, 108, 12, broken ? ui.green : ui.soft, "right", 800));
  }
  if (stars && lastSeen.hidden && calm > 0.5) shade("Sind ei nähta  •  püsi peidus " + Math.ceil(escapeTime() - calm) + " s", W / 2, 118, 22, ui.gold, "center");
  if (ride.tip > 0.35) shade("Liiga järsk kalle – lase pöördest lahti!", W / 2, 150, 24, ui.gold, "center");
  if (held > 0.3) shade("Politsei peab su kinni – sõida minema!", W / 2, 118, 24, ui.red, "center");
  drawPhone(W, H);
  drawShop(W, H);
  drawAid();
}
function prompts(W, H) {
  if (waking || craft?.wreck) return;
  if (craft && !race && !phone) return promptRows(craftRows(), W, H);
  if (race || phone || shop.open || aid.open || atWork()) return;
  const b = nearBeggar(), n = nearest(), found = !s.car && !s.scooter && nearCar(), spot = !drive && giverSpot(), rows = [];
  if (ringUntil) rows.push(["N", "Vasta: " + caller() + " helistab"]);
  if (s.car && Math.abs(ride.stuck) > 0.4 && Math.abs(ride.stuck) < 2.4)
    rows.push(ride.stuck > 0 ? [drivingLabel("reverse"), "Tagurda või pööra kõrvale"] : [drivingLabel("accelerate"), "Sõida edasi või pööra kõrvale"]);
  if ((drivingGls() || nearParkedGls()) && (glsRecovery.left || canGlsRecover()))
    rows.push(["5", glsRecovery.left ? "Lülita taastumisrežiim välja" : "Taastumisrežiim"]);
  if (!classicMode && s.car && !myCar.userData.kit?.bike && inGarageBay())
    rows.push(["J", inGarage() ? "Töökoda • osad, veljed ja värv" : "Sõida garaaži sisse, et tuunida"]);
  if (s.car && carSpec() && atPump() && fuelLeft() < carClass().tank - 1) rows.push(["9", "Tangi"]);
  else if (s.car && carSpec() && (outOfFuel() || carDamage() === 100)) rows.push(["9", "Teeabi"]);
  else if (s.car && inGarageBay() && carDamage()) rows.push(["9", "Remont • " + repairPrice() + " €"]);
  if (activityPrompt()) rows.push(["E", activityPrompt()]);
  if (jobPrompt()) rows.push(["E", jobPrompt()]);
  if (nearDealerDoor()) rows.push(["E", salon.wanted ? "Sulge uks" : "Ava autopoe uks"]);
  else if (nearDesk()) rows.push(["E", "Autode müügilett"]);
  else if (!shopping && !race && !s.jail && !s.car && dist(...dealer) <= 5) rows.push(["O", "Kärdla rolleripood"]);
  if (s.foot && s.chosen!=null) rows.push(["L", scooters[s.chosen].name]);
  if (spot && dist(...spot) < storyRange()) rows.push(["N", storyDrives[s.story].title]);
  const ship = nearCraft();
  if (nearLadder() && !found) rows.push(["F", "Roni tuletorni otsa"]);
  if (ship && !found) rows.push(["F", ship.kind === "plane" ? "Istu lennukisse" : "Mine paati"]);
  if (found) rows.push(["F", found.kind === "own" || ownedAuto(found.car) || drive?.steps[drive.step]?.take === found.car.userData.look[1] ? "Istu rooli" : found.car.userData.kit?.bike ? found.car.userData.kit.name + " · võti on ees" : "Võta " + (found.car.userData.kit?.name.toLowerCase() || "auto") + " (politsei!)"]);
  if (nearWardrobe() && !drive && !stars) rows.push(["E", "Samaaria • Proovi riideid"]);
  else if (inShop() && !s.car) rows.push(["E", "Osta poest"]);
  else if (b) rows.push(["E", "Anna 1 €: " + b.name]);
  else if (n >= 0) rows.push(["E", mission() && n === target() ? "Alusta ülesannet" : n === 3 ? "Vaheta hobust ja ratast" : "Räägi: " + places[n][3]]);
  if (nearRestStopEgg()) rows.push(["E", "Uuri lähemalt"]);
  if (s.foot && !s.car && s.stage === 3) rows.push(["B", "Võta ratas, aku tahab laadimist"]);
  if (!s.car && dist(...places[0]) < 16) rows.push(["T", "Heltermaa sprint"]);
  promptRows(rows, W, H);
}
function promptRows(rows, W, H) {
  rows.slice(0, 3).forEach(([key, text], i) => {
    // Beside the hero on foot, in the middle of the road when driving.
    ctx.font = "700 19px " + uiFont;
    const w = ctx.measureText(text).width + 62;
    promptRow(key, text, onOwnFeet() ? W / 2 + 84 : W / 2 - w / 2, H - 118 - promptLift - i * 42, w, !i);
  });
}
function promptRow(key, text, x, y, w, first = true) {
  box(x, y, w, 36, first ? "rgba(8,14,20,.66)" : "rgba(8,14,20,.46)", 18);
  txt(text, keycap(key, x + 13, y + 23.5, 15), y + 24.5, 18, first ? ui.cream : ui.soft, "left", 650, uiFont);
}
let promptLift = 0;
let keysOpen = false;
function sheet(x, y, w, h) {
  box(x, y, w, h, "rgba(13,28,41,.95)", 12);
  box(x, y + 18, 4, h - 36, ui.peach, 2);
}
function drawKeys(W, H) {
  const groups = [
    ["Liikumine", [movementLabel("walk"), "Liigu jalgsi"], [movementLabel("car"), "Juhi autot"], [bindingLabel(prefs.bindings.walk.sprint), "Jookse"], [bindingLabel(prefs.bindings.walk.jump), "Hüppa"], [bindingLabel(prefs.bindings.car.handbrake), "Käsipidur"], ["⇧", "Drift rooliga"], [bindingLabel(prefs.bindings.walk.crouch), "Hoia kükitamiseks"], ["F", "Auto, lennuk või paat"], ["B", "Ratas, talli järel ka hobune"], ["R", "Sõida ise sihini"], ["X", "Peata automaatsõit"]],
    ["Tegevused", ["E", "Räägi või anna raha"], ["N", "Alusta lugu tegelase juures"], ["P", "Telefon ja tööd"], ["M", "Saarekaart"], ["J", classicMode ? "Reisipäevik" : "Pompsude garaaž"], [classicMode ? "V" : "0", classicMode ? "11 minimängu" : "Teeabi GPS"], ["I", "Võta relv"], ["Z", "Lase või löö"], ["8", "Samaaria riidepood"], ["Ä", "Autopoe GPS"], ["O", "Kärdla rolleripood"], ["L", "Oma roller"], ["9", "Teeabi: kütus, puksiir, remont"]],
    ["Vaade ja mäng", ["V", "Esimene / kolmas isik"], ["F2", "Vaba hiirevaade"], ["Parem hiir", "Hoia ja vaata ringi"], ["C", "Kaamera kaugus"], ["Q", "Graafika"], ["F11", "Täisekraan"], ["H", "Kell"], ["K", "Hääled sisse või välja"], ["Y", "Ilm"], ["Esc", "Vabasta hiir või ava seaded"], ["T", "Heltermaa sprint Selveri juures"], ["5", "GLS taastumisrežiim"], ["␣ / ⇧", "Lennuk üles / alla"]],
  ];
  box(0, 0, W, H, "rgba(8,21,32,.86)");
  const x = W * 0.055, gap = (W - 2 * x) / 3, row = Math.min(44, (H - 330) / 13);
  title("KLAHVID", x, 128, 74);
  groups.forEach(([name, ...keys], i) => {
    const left = x + i * gap;
    txt(name, left, 196, 21, ui.gold, "left", 700, uiFont);
    box(left, 210, gap - 44, 2, "rgba(213,250,255,.28)");
    box(left, 209, 64, 4, ui.peach, 2);
    keys.forEach(([key, text], j) => {
      const y = 250 + j * row;
      keycap(key, left, y, 16);
      txt(text, left + Math.min(118, gap * 0.3), y, Math.min(18, gap * 0.047), ui.cream, "left", 600, uiFont);
    });
  });
  txt("Sulge", keycap("Tab", x, H - 42, 16), H - 42, 18, ui.soft, "left", 600, uiFont);
}

function newGame() {
  if (craft) {
    if (errand) endErrand("");
    if (craft.obj) sendHome(craft);
    landHero(s.x, s.y);
  }
  failDrive("");
  clearPolice();
  if (myCar) resetCars();
  selection=0;
  s = state();
  if (liida) liida.next = liida.speed = liida.chat = 0;
  if (renderer) wearOutfit();
  restorePrison();
  finder.pick = finder.goal = null;
  roadside.reset();
  applyHelmet();
  yaw = velocity = boost = 0;
  Object.assign(view, { zoom: 1, ...sheetCentre });
  route = [];
  waypoint = gps = null;
  until = 0;
  save();
}
