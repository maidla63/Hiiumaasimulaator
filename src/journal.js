// The first five stages of hiiu1 are the original dynamo quest.
const book = document.getElementById("book");
const gameNames = {
  pairs: "Pildipaarid",
  net: "Vooluring",
  photo: "Linnuvaatlus",
  boat: "Poid merel",
  fish: "Kalapüük",
  signal: "Märgutuled",
  cafe: "Kohvik",
  mosaic: "Kaardikillud",
  horse: "Takistussõit",
  knit: "Hiiu muster",
  ferry: "Laadimiskai",
};
const companion = {
  pairs: "mosaic",
  net: "signal",
  photo: "pairs",
  boat: "signal",
  fish: "boat",
  signal: "net",
  cafe: "pairs",
  mosaic: "knit",
  horse: "photo",
  knit: "mosaic",
  ferry: "boat",
};
const chapters = logbook.length,
  perPage = 6,
  rounds = 4,
  total = chapters * perPage;
function progress() {
  return (s.journal ??= {
    task: 0,
    round: 0,
    seconds: 0,
    finished: [],
    pins: 0,
    paint: 0,
  });
}
function mission() {
  if (renderer && !classicMode) return null;
  const { task } = progress();
  return s.stage === 5 && task < total
    ? logbook[Math.floor(task / perPage)][4][task % perPage]
    : null;
}
function chapter() {
  return Math.min(chapters - 1, Math.floor(progress().task / perPage));
}
function decimal(n) {
  return String(n).padStart(2, "0");
}
function duration(t) {
  return Math.floor(t / 60) + " min " + decimal(Math.floor(t % 60)) + " s";
}
function action(name, fn, primary = false) {
  const button = document.createElement("button");
  button.className = "action" + (primary ? " primary" : "");
  button.textContent = name;
  button.onclick = fn;
  return button;
}
let release,
  activeRound = false,
  pageTime = 0;
function stopGame() {
  activeRound = false;
  release?.();
  release = null;
  keys = {};
}
function leaveBook() {
  stopGame();
  book.close();
  book.replaceChildren();
  save();
}
book.oncancel = (e) => {
  e.preventDefault();
  leaveBook();
};
function panel(label, content) {
  stopGame();
  velocity = 0;
  route = [];
  book.innerHTML =
    "<header><span>HIIUMAA　 /　 " +
    label +
    "</span></header><main>" +
    content +
    "</main>";
  book.querySelector("header").append(action("✕　Sulge", leaveBook));
  if (!book.open) book.showModal();
  book.scrollTop = 0;
  return book.querySelector("main");
}
function poster(node, index) {
  // A postcard with each chapter's route drawn over the same map used for travel.
  const g = node.getContext("2d"),
    stops = logbook[index][4].map(([i]) => onSheet(places[i]));
  g.drawImage(bg, 0, 0, 660, 564);
  g.save();
  g.scale(0.6, 0.6);
  g.translate(0, 45);
  g.strokeStyle = "#9e3529";
  g.lineWidth = 7;
  g.setLineDash([12, 10]);
  g.beginPath();
  for (const [x, y] of stops) g.lineTo(x, y);
  g.stroke();
  for (const [x, y] of stops) {
    g.beginPath();
    g.arc(x, y, 16, 0, 7);
    g.fillStyle = "#15394b";
    g.fill();
    g.beginPath();
    g.arc(x, y, 10, 0, 7);
    g.fillStyle = "#ffcf57";
    g.fill();
  }
  g.restore();
  g.fillStyle = "#fff3d4";
  g.fillRect(0, 564, 660, 78);
  g.fillStyle = "#163849";
  g.font = "bold 27px Georgia";
  g.fillText(
    index < Math.floor(progress().task / perPage)
      ? "✓  " + logbook[index][2]
      : "Hiiumaa    •    " + decimal(index + 1) + " / 10",
    26,
    612,
  );
}
function journal(index = chapter()) {
  if (race) return;
  const p = progress(),
    page = logbook[index],
    job = mission(),
    done = p.task === total,
    unlocked = index < Math.floor(p.task / perPage);
  const main = panel(
    "REISIPÄEVIK",
    `
 <div class="logrow"><span class="tag">Saare album　·　${p.task} / ${total}</span><b>${duration(p.seconds)}</b></div>
 <div class="strip"></div>
 <div class="page"><canvas class="poster" width="660" height="642"></canvas>
 <div><h1>${page[0]}</h1><p>${unlocked ? page[3] : page[1]}</p><div class="stops"></div></div></div>
 <footer><span></span></footer>`,
  );
  poster(main.querySelector("canvas"), index);
  const files = document.createElement("footer");
  files.append(action("Vaba mäng", activities),
    action("Laadi varukoopia alla", exportAlbum),
    action("Taasta failist", importAlbum),
  );
  if (!save()) files.prepend("Brauser ei salvesta. Tee varukoopia.");
  main.append(files);
  logbook.forEach(([title], i) => {
    const btn = action(
      (i < Math.floor(p.task / perPage) ? "✓ " : "") + decimal(i + 1),
      () => journal(i),
      i === index,
    );
    btn.title = title;
    main.querySelector(".strip").append(btn);
  });
  page[4].forEach(([place, kind, title], i) => {
    const n = perPage * index + i;
    const row = document.createElement("div");
    row.className = "stop " + (n < p.task ? "past" : n === p.task ? "now" : "");
    row.innerHTML =
      "<span>" +
      (n < p.task ? "✓ " : decimal(i + 1) + "  ") +
      title +
      "</span><span>" +
      places[place][2] +
      "</span>";
    row.title = gameNames[kind];
    main.querySelector(".stops").append(row);
  });
  const foot = main.querySelector("footer"),
    info = foot.firstElementChild;
  if (done) {
    info.textContent = "Näituse avamine • 10 / 10 mälestust";
    foot.append(action("Lõpusõna", ending, true));
  } else if (!job) {
    info.textContent = "Esmalt päästa Joonase jäätis.";
    foot.append(action("Tagasi sõitma", leaveBook, true));
  } else if (index !== chapter()) {
    info.textContent = unlocked
      ? "Mälestus • " + page[2]
      : "Ava eelnevad peatükid.";
    foot.append(action("Praegune ülesanne", () => journal(), true));
  } else {
    const here = job[0] === nearest();
    info.textContent = job[2] + "  ·  " + p.round + " / 4 vooru";
    foot.append(
      action(
        here ? "Alusta vooru" : "Sõida • " + places[job[0]][2],
        here
          ? brief
          : () => {
              leaveBook();
              navigate();
            },
        true,
      ),
    );
  }
  if (p.task >= 6)
    foot.append(
      action("Kiiver • " + helmetColors[p.paint][0], () => {
        p.paint =
          (p.paint + 1) %
          Math.min(helmetColors.length, 1 + Math.floor(p.task / 6));
        applyHelmet();
        save();
        journal(index);
      }),
    );
}
const helmetColors = [
  ["Päike", 0xffbf17],
  ["Kadakas", 0x26956a],
  ["Pohl", 0xd72e54],
  ["Meri", 0x1c8bde],
  ["Kanarbik", 0xb76be4],
  ["Liiv", 0xf4dec0],
  ["Pihlakas", 0xff7336],
  ["Udu", 0xa2bdca],
  ["Mustikas", 0x393d99],
  ["Laim", 0xc6f539],
  ["Koit", 0xff92ae],
];
function applyHelmet() {
  if (!renderer) return;
  for (const h of helmets) h.material = mat(helmetColors[progress().paint][1]);
}
function roundKind(job, round) {
  return round === 2 ? companion[job[1]] : job[1];
}
function brief() {
  const p = progress(),
    job = mission();
  if (!job || nearest() !== job[0]) return journal();
  const main = panel(
    places[job[0]][2].toUpperCase(),
    `
 <div class="tag">Peatükk ${chapter() + 1}　/　${logbook[chapter()][0]}</div>
 <h1>${job[2]}</h1><p><strong>${places[job[0]][3]}</strong>　${job[3]}</p>
 <div class="stops">${Array.from({ length: rounds }, (_, i) => '<div class="stop ' + (i === p.round ? "now" : i < p.round ? "past" : "") + '">' + (i < p.round ? "✓ " : decimal(i + 1) + "　") + gameNames[roundKind(job, i)] + "</div>").join("")}</div>
 <footer></footer>`,
  );
  main.querySelector("footer").append(
    action("Päevik", () => journal()),
    action("Alusta • " + gameNames[roundKind(job, p.round)], playRound, true),
  );
}
function ending() {
  const main = panel(
    "NÄITUS ON AVATUD",
    `<div class="tag">10 peatükki · 60 ülesannet · 240 vooru</div>
 <h1>Üks saar, kümme lugu</h1>
 <p>Mari avab Kärdla Põhikooli saali uksed. Kõpu vaht tunneb ära oma lambi, Aadu näitab lastele ratsarada. Kõige viimasel fotol oled sina, kiiver viltu, dünamo porine.</p>
 <p>Joonas tõstab letti jäätisekasti. „Selle võib nüüd rahulikult lahti teha. Sass ja Volli väntavad vahetustega.”</p>
 <div class="receipt">${duration(progress().seconds)}　·　${s.seen.length} templit　·　${s.gems?.length || 0} kristalli</div>
 <footer></footer>`,
  );
  main.querySelector("footer").append(
    action("Vaata albumit", () => journal()),
    action("Vaba sõit", leaveBook, true),
  );
}
function roundRandom(task, round) {
  let value = 20261 + task * 563 + round * 37;
  return () =>
    (value = (Math.imul(value, 1664525) + 1013904223) >>> 0) / 4294967296;
}
function playRound() {
  const p = progress(),
    job = mission(),
    round = p.round,
    level = chapter();
  if (!job || nearest() !== job[0]) return journal();
  const kind = roundKind(job, round);
  const main = panel(
    "VOOR " + (round + 1) + " / 4　·　" + places[job[0]][2].toUpperCase(),
    `
 <div class="logrow"><h1>${gameNames[kind]}</h1><b class="tag" id="roundScore"></b></div>
 <p id="guide"></p><div id="playfield"></div>
 <footer><span>${job[2]}</span></footer>`,
  );
  main.querySelector("footer").append(action("Alusta vooru uuesti", playRound));
  const root = main.querySelector("#playfield");
  const start = performance.now();
  let awarded = false;
  const win = () => {
    if (awarded || !root.isConnected) return;
    awarded = true;
    bell();
    p.round++;
    const time = Math.round((performance.now() - start) / 1000);
    if (p.round === rounds) {
      p.task++;
      p.round = 0;
      p.finished.push(Math.round(p.seconds));
      p.pins++;
    }
    const saved = save();
    if (p.task === total) return ending();
    const pageDone = !p.round && p.task % perPage === 0;
    const title = pageDone
      ? logbook[level][2]
      : p.round
        ? "Voor tehtud!"
        : job[2] + " ✓";
    const note = pageDone
      ? logbook[level][3] + " Uus kiivrivärv on päevikus."
      : p.round
        ? "Järgmine voor • " + gameNames[roundKind(job, p.round)]
        : "Järgmine peatus • " + places[mission()[0]][2];
    const complete = panel(
      (saved ? "SALVESTATUD" : "TEE PÄEVIKUS VARUKOOPIA") +
        "　·　" +
        duration(time),
      `<div class="tag">${pageDone ? "Uus mälestus" : p.task + " / 60 ülesannet"}</div><h1>${title}</h1><p>${note}</p><footer></footer>`,
    );
    const foot = complete.querySelector("footer");
    foot.append(action("Päevik", () => journal()));
    if (p.round)
      foot.append(action("Jätka • " + (p.round + 1) + " / 4", playRound, true));
    else if (pageDone)
      foot.append(action("Järgmine peatükk", () => journal(), true));
    else if (nearest() === mission()[0])
      foot.append(action("Järgmine ülesanne", brief, true));
    else
      foot.append(
        action(
          "Sõida edasi",
          () => {
            leaveBook();
            navigate();
          },
          true,
        ),
      );
  };
  const api = {
    kind,
    root,
    round,
    level,
    rand: roundRandom(p.task, round),
    win,
    help: (v) => (main.querySelector("#guide").textContent = v),
    report: (v) => (main.querySelector("#roundScore").textContent = v),
  };
  activeRound = true;
  launchGame(api);
}
function launchGame(api) {
  const {kind} = api;
  const game = ["photo", "boat", "fish", "horse"].includes(kind)
    ? arcadeGame
    : ["knit", "net", "ferry", "mosaic"].includes(kind)
      ? puzzleGame
      : tableGame;
  release = game(api);
}

// A downloaded HTML file may have a different storage origin after an update.
function exportAlbum() {
  const link = document.createElement("a");
  const view=realIsland.backupView();
  const data={version:1,game:s};
  if(view)data.realMap=view;
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data)], {
      type: "application/json",
    }),
  );
  link.href = url;
  link.download =
    "Hiiumaa-" + progress().task + "-" + progress().round + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function savedPaint({paint, task}) {
  return Number.isInteger(paint) && helmetColors[paint] && paint <= Math.floor(task / perPage) ? paint : 0;
}
function validateAlbum(data) {
  const g = widerSave(data.game),
    p = g.journal;
  const number = (x, max) => Number.isFinite(x) && x >= 0 && x <= max;
  const integer = (x, max) => number(x, max) && Number.isInteger(x);
  const list = (a, max) => Array.isArray(a) && a.every((n) => integer(n, max));
  if (
    data.version !== 1 ||
    !Number.isFinite(g.x) || Math.abs(g.x - MAP.x - MAP.w / 2) > MAP.w / 2 ||
    !Number.isFinite(g.y) || Math.abs(g.y - MAP.z - MAP.h / 2) > MAP.h / 2 ||
    !dryGround(g.x, g.y) ||
    !integer(g.stage, 5) ||
    !number(g.power, 100) ||
    typeof g.ride !== "boolean" ||
    !list(g.seen, places.length - 1) ||
    !list(g.gems ?? [], 1000) ||
    !number(g.distance, 1e9) ||
    !integer(p.task, total) ||
    !integer(p.round, rounds - 1) ||
    !number(p.seconds, 1e9) ||
    !list(p.finished, 1e9) ||
    p.finished.length !== p.task ||
    (p.task === total && p.round !== 0) ||
    (g.stage !== 5 && (p.task || p.round))
  )
    throw Error();
  const [x, y] = savedPosition(g.x, g.y);
  if (blocked(x, y)) throw Error();
  const { stage, power, ride, distance, seen, gems } = g;
  const { task, round, seconds, finished } = p;
  return {
    map: 2,
    x,
    y,
    stage,
    power,
    ride,
    distance,
    seen,
    gems,
    times: Array.from({length: excursions.length * 3}, (_, i) =>
      number(g.times?.[i], 1e9) ? g.times[i] : null),
    best: number(g.best, 1e9) ? g.best : undefined,
    ...driveSave(g),
    journal: { task, round, seconds, finished, paint: savedPaint(p), pins: task },
  };
}
// The open world has no journal, but its saves still need a way to another computer.
function backupHome() {
  if (!renderer || classicMode) return journal();
  panel("VARUKOOPIA", "<h1>Mängu varukoopia</h1><p>Salvesta mänguseis faili või too see teisest arvutist.</p><footer></footer>")
    .querySelector("footer").append(action("Laadi varukoopia alla", exportAlbum), action("Taasta failist", importAlbum));
}
function importAlbum() {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json";
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    try {
      if (file.size > 50000) throw Error();
      const data=JSON.parse(await file.text());
      const candidate=validateAlbum(data);
      const realView=savedRealMapView(data.realMap);
      if(data.realMap!=null&&!realView)throw Error();
      if (!book.open) return;
      const main = panel(
        "VARUKOOPIA",
        `<h1>Asenda praegune mänguseis?</h1><p>Failis on tehtud ${candidate.story} saarelugu ja ${candidate.journal.task} päeviku ülesannet. Praeguses mängus on tehtud ${s.story} saarelugu ja ${progress().task} päeviku ülesannet.</p><footer></footer>`,
      );
      main.querySelector("footer").append(
        action("Loobu", () => backupHome()),
        action(
          "Taasta failist",
          () => {
            failDrive("");
            clearPolice();
            s = candidate;
            realIsland.replaceBackupView(realView);
            if (renderer) wearOutfit();
            restorePrison();
            boost = 0;
            until = 0;
            applyHelmet();
            save();
            backupHome();
          },
          true,
        ),
      );
    } catch {
      if (book.open)
        panel(
          "VARUKOOPIA",
          "<h1>See fail ei sobi.</h1><p>Mänguseis jäi alles.</p>",
        ).append(action("Tagasi", () => backupHome()));
    }
  };
  input.click();
}

// Free play shares the campaign's games, but never changes its checkpoints.
const excursions = [
  ["fish", "Sõru kalapüük", "🎣"],
  ["horse", "Käina ratsarada", "🐎"],
  ["boat", "Ristna regatt", "⛵"],
  ["photo", "Käina lahe linnud", "📷"],
  ["cafe", "Kärdla kohvik", "☕"],
  ["signal", "Tahkuna tuled", "🔦"],
  ["ferry", "Heltermaa kaubakai", "⚓"],
  ["net", "Kõpu vooluring", "💡"],
  ["knit", "Hiiu muster", "🧶"],
  ["mosaic", "Saarekaardi pusle", "🗺️"],
  ["pairs", "Vabrikulinna fotod", "🖼️"],
];
let difficulty = 0;
const modes = ["Rahulik", "Tavaline", "Raske"];
function activities() {
  if (race) return;
  const main = panel("VABA MÄNG", `
    <div class="logrow"><h1>11 tegevust Hiiumaal</h1><div id="modes"></div></div>
    <p>Vali mäng ja alusta kohe. Rekordid on iga raskusastme jaoks eraldi.</p>
    <div id="trips"></div><footer><span>Kampaania järg jääb alles.</span></footer>`);
  modes.forEach((name, i) => main.querySelector("#modes").append(
    action(name, () => { difficulty = i; activities(); }, difficulty === i)
  ));
  excursions.forEach(([kind, name, icon], i) => {
    const best = s.times?.[i * 3 + difficulty];
    const btn = action(icon + "  " + name, () => practice(i));
    const label = document.createElement("small");
    label.textContent = best ? "Rekord  " + best.toFixed(1) + " s" : "Mängi  →";
    btn.append(label);
    main.querySelector("#trips").append(btn);
  });
  main.querySelector("footer").append(action("Ava reisipäevik", () => journal()));
}
function practice(i, seed = Math.floor(Math.random() * 1000000)) {
  const [kind, name] = excursions[i];
  const main = panel("VABA MÄNG　·　" + modes[difficulty].toUpperCase(), `
    <div class="logrow"><h1>${name}</h1><b class="tag" id="roundScore"></b></div>
    <p id="guide"></p><div id="playfield"></div><footer></footer>`);
  main.querySelector("footer").append(action("← Tegevused", activities),
    action("Alusta uuesti", () => practice(i, seed)));
  const start = performance.now();
  const root = main.querySelector("#playfield");
  launchGame({
    kind, root, level: [0,4,9][difficulty], round: [0,2,3][difficulty],
    rand: roundRandom(seed, i),
    help: text => main.querySelector("#guide").textContent = text,
    report: text => main.querySelector("#roundScore").textContent = text,
    win() {
      if (!root.isConnected) return;
      bell();
      const elapsed = Math.max(.1, Math.round((performance.now()-start)/100)/10);
      const key = i*3+difficulty;
      s.times ??= [];
      const record = !s.times[key] || elapsed < s.times[key];
      if (record) s.times[key] = elapsed;
      save();
      const result = panel(record ? "UUS REKORD" : "TEHTUD", `
        <h1>${name}</h1><p>Aeg ${elapsed.toFixed(1)} s　·　Rekord ${s.times[key].toFixed(1)} s</p><footer></footer>`);
      result.querySelector("footer").append(action("← Tegevused", activities),
        action("Mängi uuesti", () => practice(i), true));
    }
  });
}
