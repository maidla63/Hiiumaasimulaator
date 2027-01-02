// Driving jobs: taxi tips, fragile courier loads, time trials and stunt jumps.
// The jobs run as ordinary `drive` missions, so GPS and P → 1 (cancel) work as usual. Nothing is drawn
// on the road for them: the way is shown on the minimap.
// Medal limits are seconds: gold, silver, bronze. tests/test_jobs.py drives every route in an E36.
const trialRoutes = [
  { id: "kopu", name: "Kõpu maantee", limits: [33, 40, 52], way: [[548, 306], [480, 321], [404, 354], [311, 366], [232, 385]] },
  { id: "emmaste", name: "Emmaste metsatee", limits: [42, 50, 64], way: [[488, 452], [520, 552], [511, 675], [531, 738], [590, 780]] },
  { id: "heltermaa", name: "Heltermaa lõpp", limits: [41, 49, 63], way: [[866, 283], [919, 340], [947, 424], [975, 474]] },
];
for (const route of trialRoutes) route.way = route.way.map((at) => roadSpot(...worldAt(...at)));
// Where a job starts with E, sitting in a car.
const jobSpots = [
  { kind: "taxi", name: "Takso peatus", text: "Takso • võta sõit", at: roadSpot(...worldAt(728, 247)), tone: "#e3b91f", sign: "T" },
  { kind: "courier", name: "Kulleri punkt", text: "Kuller • õrn kaup", at: roadSpot(...worldAt(790, 265)), tone: "#3a7bd5", sign: "K" },
  ...trialRoutes.map((route) => ({ kind: "trial", route, name: route.name, text: "Ajavõtt: " + route.name, at: route.way[0], tone: "#e0562f", sign: "⚑" })),
];
let taxiNext = 0, jobHitAt = -9, tracksPage = false, jobGate, jobGateStep = -1, jumpFrom = -1, jumpX = 0, jumpZ = 0;
const trialLast = [0, 0];
// Taxi, courier, time trial or sprint: the road stays clear of markers and crystals.
const onTheClock = () => !!(race || drive?.job || drive?.kind === "trial");

function savedTrials(data) {
  // Best time and medal per route. Older saves have neither.
  const out = {};
  for (const id of ["kopu", "emmaste", "heltermaa"]) {
    const one = data?.[id];
    if (one && Number.isFinite(one.time) && one.time > 0 && one.time < 1e5 && [0, 1, 2, 3].includes(one.medal)) out[id] = { time: one.time, medal: one.medal };
  }
  return out;
}
function savedJumps(data) {
  // Best airborne length in metres by ramp number.
  return Object.fromEntries(Object.entries(data && typeof data === "object" ? data : {})
    .filter(([i, v]) => /^\d$/.test(i) && Number.isFinite(v) && v > 0 && v < 1000));
}

// ---- Taxi and courier ----
function courierRun(first) {
  // Two or three different places, the nearest one first.
  const left = places.map((p, i) => i).filter((i) => i !== 0 && i !== first), drops = [first];
  for (let n = Math.random() < 0.5 ? 1 : 2; n > 0; n--) drops.push(left.splice(Math.floor(Math.random() * left.length), 1)[0]);
  const order = [];
  let at = jobSpots[1].at, far = 0;
  while (drops.length) {
    drops.sort((a, b) => Math.hypot(places[a][0] - at[0], places[a][1] - at[1]) - Math.hypot(places[b][0] - at[0], places[b][1] - at[1]));
    const place = drops.shift(), leg = Math.hypot(places[place][0] - at[0], places[place][1] - at[1]);
    order.push({ place, leg });
    far += leg;
    at = places[place];
  }
  return {
    pay: economy.courier(far),
    steps: [
      { text: "Võta õrn kaup kulleri punktist", to: jobSpots[1].at, car: true, stop: true, say: "Munad ja klaaspurgid. Sõida ettevaatlikult!" },
      ...order.map(({ place, leg }, i) => ({
        text: "Kaup " + (i + 1) + "/" + order.length + ": " + places[place][2], to: place, car: true, stop: true,
        time: Math.round(45 + leg / (7 * WORLD_SCALE)), say: i + 1 < order.length ? "Klient • Aitäh! Järgmine ootab." : "Klient • Viimane saadetis käes!",
      })),
    ],
  };
}
function jobShock(loss) {
  if (!drive?.job || drive.step < 1 || loss < 1 || clock - jobHitAt < 1.2) return;
  jobHitAt = clock;
  drive.care = Math.max(0, drive.care - loss);
  say((drive.job === "taxi" ? "Klient • Ai! Vaata, kuhu sõidad!" : "Kaup põrutas!") + "  " + Math.round(drive.care) + "%");
}
// speed: metres per second into an obstacle, or downwards at a landing.
const jobImpact = (speed) => { if (s.car && speed >= 4) jobShock(Math.min(45, Math.round((speed - 3) * 4))); };
const jobLanding = (speed) => { if (speed > 3) jobShock(Math.min(40, Math.round((speed - 3) * 8))); };
function jobStatus() {
  if (drive.kind === "trial") {
    const [gold, silver, bronze] = drive.route.limits;
    return "   •   kuld " + gold + "  hõbe " + silver + "  pronks " + bronze + " s";
  }
  return drive.job ? "   •   " + (drive.job === "taxi" ? "Sõitja rahul " : "Kaup terve ") + Math.round(drive.care) + "%" : "";
}
function jobPay() {
  // Called once, when a taxi or courier job is finished. Returns the note for the banner.
  if (drive.job === "taxi") {
    const last = drive.steps.at(-1), spare = last.time && drive.left !== null ? Math.min(1, (2 * drive.left) / drive.limit) : 0;
    const fare = drive.pay, tip = Math.round((fare * 0.5 * Math.max(0, spare) * drive.care) / 100);
    drive.pay = fare + tip;
    taxiNext = clock + 25;
    return "   •   jootraha " + tip + " €   •   E järgmine klient";
  }
  if (drive.job === "courier") {
    drive.pay = Math.round(drive.pay * (0.2 + (0.8 * drive.care) / 100));
    return "   •   kaup " + Math.round(drive.care) + "% terve";
  }
  return "";
}

// ---- Time trials ----
function startTrial(route) {
  if (!s.car || !carSpec()) return say("Ajavõtuks istu auto rooli.");
  startDrive({
    title: route.name, offer: "Ajavõtt: " + route.name + ". Kell käivitub, kui liikuma hakkad.", pay: 0,
    steps: route.way.slice(1).map((to, i) => ({ text: i + 2 < route.way.length ? "Värav " + (i + 1) + " / " + (route.way.length - 1) : "Finiš!", to, car: true })),
  }, "trial");
  if (drive?.kind !== "trial") return;
  drive.route = route;
  drive.time = 0;
  jobGateStep = -1;
  trialLast[0] = s.x;
  trialLast[1] = s.y;
}
function finishTrial() {
  const { route, time } = drive, [gold, silver, bronze] = route.limits;
  const medal = time <= gold ? 3 : time <= silver ? 2 : time <= bronze ? 1 : 0;
  const old = (s.trials ??= {})[route.id] || { time: Infinity, medal: 0 };
  const pay = economy.trial.slice(old.medal, medal).reduce((a, b) => a + b, 0);
  s.trials[route.id] = { time: Math.min(old.time, Math.round(time * 100) / 100), medal: Math.max(old.medal, medal) };
  if(s.trials[route.id].time<old.time)community.record(route.name,time.toFixed(2)+" s");
  s.money += pay;
  banner = {
    top: ["Finiš", "Pronks", "Hõbe", "Kuld"][medal],
    low: time.toFixed(2) + " s   •   " + (time < old.time ? "uus rekord" : "rekord " + old.time.toFixed(2) + " s") + (pay ? "   •   +" + pay + " €" : ""),
    until: clock + 6,
  };
  drive = null;
  gps = null;
  bell();
  save();
}

// ---- Stunt jumps ----
function jumpRoom(x, z) {
  // Room for one of the extra ramps: away from places, mission spots and job starts.
  const near = (a, b, r) => Math.hypot(a - x, b - z) < r;
  const spots = [...places, ...jobSpots.map((one) => one.at), ...trialRoutes.flatMap((route) => route.way), ...stations.map((one) => one.at),
    ...sights.map((one) => one.at), ...Object.values(gadgets).map((one) => one.at), squareStop, fishingBank,
    ...storyDrives.flatMap((story) => story.steps.flatMap((step) => [step.to, step.from]).filter(Array.isArray))];
  return !spots.some((at) => near(at[0], at[1], 40)) && !ramps.some((r) => near(r.x, r.z, 90)) && onTrack(x, z) > 8 &&
    !(Math.abs(x - runway[0]) < runway[2] + 60 && Math.abs(z - runway[1]) < runway[3] + 30);
}
function stuntStart(x, z) {
  const r = rampAt(x, z);
  // Only leaving over the high end counts, not a fall off the side.
  if (!r || route.length || (x - r.x) * r.fx + (z - r.z) * r.fz < 3) return;
  jumpFrom = ramps.indexOf(r);
  jumpX = x;
  jumpZ = z;
}
function stuntLand(x, z) {
  if (jumpFrom < 0) return;
  const i = jumpFrom, far = Math.round(Math.hypot(x - jumpX, z - jumpZ) * 10) / 10;
  jumpFrom = -1;
  if (far < 8) return;
  const best = (s.jumps ??= {})[i] || 0, first = best < 12 && far >= 12;
  if (far > best) s.jumps[i] = far;
  if (far >= 12 && far > best) community.record("Hüpe nr "+(i+1),far.toFixed(1)+" m");
  if (first) s.money += economy.jump;
  banner = {
    top: "Hüpe " + far.toFixed(1).replace(".", ",") + " m",
    low: first ? "+" + economy.jump + " €" : far < 12 ? "Arvesse läheb alates 12 m" : far > best ? "Uus rekord" : "Rekord " + best.toFixed(1).replace(".", ",") + " m",
    until: clock + 3,
  };
  bell();
  save();
}

// ---- Keys, phone and screen ----
function jobHere() {
  if (!s.car || drive || race || s.jail || craft || !carSpec()) return null;
  return jobSpots.find((one) => dist(one.at[0], one.at[1]) < 8) || null;
}
const taxiWaiting = () => s.car && !drive && !race && !s.jail && !craft && clock < taxiNext;
function jobPrompt() {
  return jobHere()?.text || (taxiWaiting() ? "Takso • järgmine klient" : "");
}
function jobKey() {
  if (nearest() >= 0 && nearest() === target()) return false;
  const here = jobHere();
  if (!here && !taxiWaiting()) return false;
  taxiNext = 0;
  if (here?.kind === "trial") startTrial(here.route);
  else sideJob(here ? here.kind : "taxi");
  return true;
}
function trackApps() {
  const medal = ["", " ●", " ●●", " ●●●"];
  return [
    ...trialRoutes.map((route, i) => [String(i + 1), route.name.split(" ")[0] + medal[s.trials?.[route.id]?.medal || 0], "flag", "#e0562f"]),
    ["4", "Hüpe " + Object.values(s.jumps || {}).filter((far) => far >= 12).length + "/" + ramps.length, "bolt", "#b98545"],
    ["9", "Tagasi", "cross", "#4b5a5e"],
  ];
}
function jumpGoal() {
  // The closest jump that has not paid yet, or the closest one. The mark is where the run-up starts.
  let best = null, score = Infinity;
  ramps.forEach((r, i) => {
    const d = dist(r.x, r.z) + (s.jumps?.[i] >= 12 ? 1e6 : 0);
    if (d < score) [best, score] = [r, d];
  });
  return best && [best.x - best.fx * 20, best.z - best.fz * 20];
}
function jobPhone(k) {
  if (k === "9" && !drive) {
    tracksPage = !tracksPage;
    return true;
  }
  if (!tracksPage || drive || !["1", "2", "3", "4"].includes(k)) return false;
  phone = tracksPage = false;
  if (k === "4") {
    const at = jumpGoal();
    if (at) {
      setWaypoint(...at);
      say("Kaardil on hüppe hoovõtukoht. Kiiruta üle rambi!");
    }
    return true;
  }
  const route = trialRoutes[+k - 1];
  if (s.car && dist(...route.way[0]) < 8) startTrial(route);
  else {
    setWaypoint(...route.way[0]);
    say("Kaardil: " + route.name + ". Sõida starti ja vajuta E.");
  }
  return true;
}
function jobMarks(mark, details = true) {
  // Job starts stay on the map while driving: nothing on the road marks them.
  if (details || s.car && !drive) for (const one of jobSpots) mark(one.at[0], one.at[1], 8, one.tone, one.sign);
  if (details) ramps.forEach((r, i) => mark(r.x, r.z, 6, s.jumps?.[i] >= 12 ? "#3f9a57" : "#b98545", "↗"));
}
function setupJobs() {
  // One gate is moved from checkpoint to checkpoint.
  jobGate = new T.Group();
  for (const side of [-1, 1]) model(jobGate, cube, 0xe0562f, side * 5, 2.2, 0, 0.3, 4.4, 0.3);
  model(jobGate, cube, 0xfff3d0, 0, 4.6, 0, 10.3, 0.6, 0.25);
  jobGate.visible = false;
  scene.add(jobGate);
}
function jobTick(dt) {
  if (!phone) tracksPage = false;
  const trial = drive?.kind === "trial";
  if (jobGate) jobGate.visible = trial;
  if (!trial) return;
  // The clock only trusts your own driving.
  if (route.length) return failDrive("Automaatsõiduga aeg ei loe");
  if (Math.hypot(s.x - trialLast[0], s.y - trialLast[1]) > 30) return failDrive("Rajalt lahkuti");
  trialLast[0] = s.x;
  trialLast[1] = s.y;
  if (drive.time > 0 || Math.abs(velocity) > 0.5) drive.time += dt;
  if (jobGate && jobGateStep !== drive.step) {
    jobGateStep = drive.step;
    const [x, z] = drive.route.way[drive.step + 1], [a, b] = drive.route.way[drive.step];
    jobGate.position.set(x, ground(x, z), z);
    jobGate.rotation.y = Math.atan2(x - a, z - b);
  }
}
function jobHud(W) {
  if (drive?.kind === "trial") shade(drive.time.toFixed(1) + " s", W / 2, 62, 40, ui.cream, "center", 900);
  else if (drive?.job && drive.step > 0) {
    box(31, 132, 245, 7, ui.dark, 3);
    if (drive.care > 0) box(31, 132, (245 * drive.care) / 100, 6, drive.care < 40 ? ui.red : ui.green, 3);
  }
}
