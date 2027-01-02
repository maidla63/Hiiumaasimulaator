"""Plays the driving jobs through: taxi, fragile courier, time trials in an E36 and stunt jumps."""
import json
import os
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parent.parent


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


# Under load Chromium can show a reloaded file:// page an empty localStorage for a moment.
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=root))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/Hiiumaa.html"
old_save = {"map": 2, "x": 754, "y": 270, "stage": 5, "money": 500, "story": 2}
check = """() => {
    const moveMailCar = update
    update = () => {}; renderWorld = () => {}
    const stop = (...text) => { throw Error(text.join(' ')) }
    if (s.money !== 500 || s.story !== 2 || JSON.stringify([s.trials, s.jumps]) !== '[{},{}]') stop('Old save')
    const sit = (at, heading = 0) => {
        ;[s.x, s.y] = at; Object.assign(s, {car: true, foot: false, ride: false, scooter: false, damage: {}, fuel: {}, carAt: [...at, heading]})
        resetCarMotion(); velocity = 0; yaw = heading; keys = {}; route = []; stars = 0; phone = false; mapOpen = false; wetness.value = 0
    }
    const reach = (name, goal) => {
        ;[s.x, s.y] = places[0]; route = []; const car = s.car; s.car = true; go(...goal); s.car = car
        if (!route.length) stop('No way to', name)
        route = []
    }
    const arrive = () => { const goal = driveTarget(); sit([goal[0], goal[1]]); clock += 2; updateMissions(.02) }
    for (const one of jobSpots) {
        if (blocked(...one.at) || !dryGround(...one.at) || offRoad(...one.at) > 3) stop('Job start', one.name)
        if (places.some(([x, z]) => Math.hypot(x - one.at[0], z - one.at[1]) < 16)) stop('Job start too near a place', one.name)
        reach(one.name, one.at)
    }
    places.forEach(([x, z, name], i) => { if (i) reach(name, [x, z]) })
    for (const route of trialRoutes) route.way.forEach((at, i) => { if (blocked(...at)) stop('Checkpoint', route.name, i); reach(route.name + ' ' + i, at) })

    // Finish the bottle run with an empty wallet, then cancel every side job.
    s.money = 0
    sit(places[0]); leaveCar()
    const jobsBefore = s.jobs
    sideJob('bottles')
    const reward = drive.pay, batch = bottles.filter(b => b.visible)
    if (batch.length !== 8) stop('Bottle count', batch.length)
    for (const b of batch) {
        s.x = b.position.x; s.y = b.position.z; updateMissions(.02)
    }
    if (drive?.step !== 1 || s.money) stop('Bottle collection')
    ;[s.x, s.y] = places[0]; updateMissions(.02)
    if (drive || s.money !== reward || s.jobs !== jobsBefore + 1) stop('Bottle return')
    for (const kind of Object.keys(sideDrives)) {
        sideJob(kind)
        if (!drive) stop('Start', kind)
        phone = true; phoneKey('1')
        if (drive || bottles.some(b => b.visible) || s.money !== reward || s.jobs !== jobsBefore + 1) stop('Cancel', kind)
    }

    // Only "Name • words" has a speaker; status lines use two spaces around the dot.
    const speakers = ['Klient • Aitäh!', 'Sihtkoht  •  Kõpu', 'Vello sai 1 €  •  Sul on 5 €'].map(text => speakerLine(text)[0])
    if (speakers.join() !== 'Klient,,') stop('Speaker', speakers)

    // Taxi: E at the stand, pay with tip, the next fare on E, cancel from the phone.
    const taxiSpot = jobSpots[0].at, fares = []
    for (const shocks of [0, 3]) {
        sit(taxiSpot); taxiNext = 0
        if (!jobKey() || drive?.job !== 'taxi') stop('Taxi start')
        updateMissions(.02); if (beam.visible) stop('Marker on the road in a taxi job')
        const fare = drive.pay, money = s.money
        arrive(); if (drive.step !== 1) stop('Pickup')
        for (let i = 0; i < shocks; i++) { clock += 2; crashCar(14) }
        if (shocks ? drive.care >= 50 : drive.care !== 100) stop('Comfort', drive.care)
        arrive()
        const got = s.money - money
        if (drive || got < fare || got > fare * 1.5 + 1) stop('Taxi pay', got, fare)
        fares.push((got - fare) / fare)
    }
    if (!(fares[0] > .4 && fares[1] < fares[0] / 2)) stop('Tip', fares)
    sit(taxiSpot); if (jobPrompt() !== jobSpots[0].text) stop('Prompt')
    sit(places[4]); if (!jobPrompt() || !jobKey() || drive?.job !== 'taxi') stop('Next fare')
    let money = s.money; phone = true; phoneKey('1'); if (drive || s.money !== money) stop('Cancel taxi')
    clock += 60; sit(places[4]); if (jobPrompt() || jobKey()) stop('Offer stays')

    // Courier: two or three drops, pay follows the condition of the load.
    const stops = new Set()
    for (let n = 0; n < 30; n++) {
        sit(jobSpots[1].at); sideJob('courier')
        const drops = drive.steps.slice(1).map(step => step.to)
        if (drops.length < 2 || drops.length > 3 || new Set(drops).size !== drops.length || drops.includes(0)) stop('Drops', drops)
        stops.add(drops.length); failDrive('')
    }
    if (stops.size !== 2) stop('Drop counts')
    const courier = shake => {
        sit(jobSpots[1].at); if (!jobKey() || drive.job !== 'courier') stop('Courier start')
        const full = drive.pay, before = s.money
        crashCar(20); if (drive.care !== 100) stop('Nothing aboard yet')
        arrive(); clock += 2; shake()
        const care = drive.care
        while (drive) { drive.care = care; arrive() }
        return [s.money - before, full, care]
    }
    const whole = courier(() => {}), broken = courier(() => { crashCar(12); crashCar(12); clock += 2; jobLanding(7) })
    if (whole[0] !== whole[1]) stop('Whole load', whole)
    if (broken[2] !== 100 - 36 - 32 || broken[0] !== Math.round(broken[1] * (.2 + .8 * broken[2] / 100))) stop('Broken load', broken)
    sit(jobSpots[1].at); sideJob('courier'); arrive(); money = s.money; drive.left = .01; updateMissions(.02)
    if (drive || s.money !== money) stop('Late courier costs nothing')

    // Time trials, driven by the physics of the E36 along the road.
    const dt = 1 / 60, times = {}
    const polyline = route => {
        const pts = []
        ;[s.x, s.y] = route.way[0]
        for (let k = 1; k < route.way.length; k++) {
            const part = routePart(route.way[k - 1], route.way[k], false)
            if (!part) stop('Route', route.name)
            const line = [route.way[k - 1], ...part.reverse()]
            // Follow the asphalt itself rather than the five metre grid.
            for (let i = 1; i < line.length; i++) {
                const [a, b] = line[i - 1], [c, d] = line[i], n = Math.ceil(Math.hypot(c - a, d - b) / 2)
                for (let j = 0; j < n; j++) { const p = [a + (c - a) * j / n, b + (d - b) * j / n]; pts.push(offRoad(...p) < 8 ? roadSpot(...p) : p) }
            }
        }
        pts.push(route.way.at(-1))
        return pts.map((p, i) => i < 2 || i > pts.length - 3 ? p : [0, 1].map(c => (pts[i-2][c] + pts[i-1][c] + p[c] + pts[i+1][c] + pts[i+2][c]) / 5))
    }
    const race = (route, lat) => {
        const pts = polyline(route)
        sit(route.way[0], Math.atan2(pts[6][0] - pts[0][0], -(pts[6][1] - pts[0][1])))
        if (!jobKey() || drive?.kind !== 'trial') stop('Trial start', route.name)
        const run = drive
        let at = 0, t = 0
        motor.car = null
        while (drive === run && t < 200) {
            while (at < pts.length - 2 && Math.hypot(pts[at+1][0] - s.x, pts[at+1][1] - s.y) <= Math.hypot(pts[at][0] - s.x, pts[at][1] - s.y)) at++
            const v = Math.abs(velocity), aim = pts[Math.min(pts.length - 1, at + Math.round((5 + v * .5) / 2))]
            let err = Math.atan2(aim[0] - s.x, -(aim[1] - s.y)) - yaw; err = Math.atan2(Math.sin(err), Math.cos(err))
            let target = 70
            const way = a => Math.atan2(pts[a+6][0] - pts[a][0], -(pts[a+6][1] - pts[a][1]))
            for (let k = at; k < Math.min(pts.length - 12, at + 90); k += 3) {
                let bend = way(k + 6) - way(k); bend = Math.abs(Math.atan2(Math.sin(bend), Math.cos(bend))) / 12
                const corner = bend > .001 ? Math.sqrt(lat / bend) : 70
                target = Math.min(target, Math.sqrt(corner * corner + 12 * Math.max(0, (k - at) * 2)))
            }
            driveCar(Math.max(-1, Math.min(1, err * 3.5)), v < target ? 1 : v > target + 2 ? -1 : 0, dt)
            s.x += (Math.sin(yaw) * velocity + Math.cos(yaw) * ride.side) * dt
            s.y += (-Math.cos(yaw) * velocity + Math.sin(yaw) * ride.side) * dt
            clock += dt; t += dt
            updateMissions(dt)
        }
        if (drive) stop('Trial not finished', route.name, drive.step, Math.round(s.x), Math.round(s.y))
        return s.trials[route.id].time
    }
    s.tune = 0
    for (const route of trialRoutes) {
        const [gold, silver, bronze] = route.limits
        if (!(gold < silver && silver < bronze)) stop('Limits', route.name)
        // An obstacle course is not what is measured here: parked cars may be passed.
        const walls = obstacles.splice(0)
        money = s.money
        economy.drift.most = 0 // Pay for sliding is not part of the medal.
        const time = race(route, 7)
        obstacles.push(...walls)
        times[route.id] = time
        const medal = s.trials[route.id].medal
        if (time > silver || time < gold * .8) stop('Medal limits', route.name, time, route.limits)
        if (s.money - money !== economy.trial.slice(0, medal).reduce((a, b) => a + b, 0)) stop('Medal pay', s.money - money)
    }
    // Each medal pays once, a slower run costs nothing and keeps the record.
    const kopu = trialRoutes[0], finish = time => {
        sit(kopu.way[0]); startTrial(kopu); const before = s.money
        drive.time = time; drive.step = drive.steps.length - 1; nextStep()
        return s.money - before
    }
    s.trials = {}
    const [gold, silver, bronze] = kopu.limits
    const paid = [finish(bronze + 5), finish(bronze), finish(bronze), finish(gold), finish(silver), finish(bronze + 9)]
    if (paid.join() !== [0, 60, 0, 340, 0, 0].join() || s.trials.kopu.time !== gold || s.trials.kopu.medal !== 3) stop('Medals', paid, s.trials.kopu.time)
    sit(kopu.way[0]); jobKey(); navigate(); if (!drive || route.length) stop('R during a trial')
    updateMissions(dt); if (drive.time) stop('Clock runs while standing')
    if (beam.visible) stop('Marker on the road in a trial')
    route = [[s.x + 30, s.y]]; updateMissions(dt); if (drive) stop('Autopilot')
    route = []; jobKey(); s.x += 100; updateMissions(dt); if (drive) stop('Teleport')
    sit(kopu.way[0]); jobKey(); money = s.money; phone = true; phoneKey('1'); if (drive || s.money !== money) stop('Cancel trial')
    // The phone lists the routes: far away it sets the GPS, at the start it starts.
    sit(places[0]); phone = true; phoneKey('9'); if (phoneApps().length !== 5) stop('Track page')
    phoneKey('2'); if (phone || drive || !waypoint) stop('Phone waypoint')
    sit(trialRoutes[1].way[0]); phone = true; phoneKey('9'); phoneKey('2'); if (drive?.route !== trialRoutes[1]) stop('Phone start')
    failDrive(''); waypoint = null
    phone = true; updateMissions(dt); if (phoneApps().length !== 15) stop('Apps')
    if (phoneKey('t') || !phone) stop('Phone intercepted bike sprint')
    if (!phoneApps().some(([k,n]) => k === 'u' && n === 'Postiring') || !phoneApps().some(([k,n]) => k === 'h' && n === 'Küttepuud')) stop('Job shortcuts')
    phoneKey('h')
    if(drive?.title!==sideDrives.firewood.title || !drive.steps[1].load || drive.steps[0].take!=='880 MAA')stop('Firewood pickup')
    const [,,firstHouse,secondHouse]=drive.steps
    updateMissions(.02); if(!beam.visible)stop('Side job marker')
    if(!firstHouse.stop||!secondHouse.stop||Math.hypot(firstHouse.to[0]-secondHouse.to[0],firstHouse.to[1]-secondHouse.to[1])<=60)stop('Firewood houses')
    phone=true;phoneKey('1');phone=true
    for (let i = 0; i < phoneApps().length; i++) { const [, v, size] = appSpot(i); if (v + size + 20 > phoneFrame().y + phoneFrame().h - 12) stop('Icons leave the phone') }
    phone = false

    // Follow the road to all five boxes, starting the shared clock at the first one.
    s.gems = tokens.map((_,i) => i) // Road crystals would add money unrelated to the job.
    traffic.length = 0 // This ride can't steer, so nose to nose with an oncoming car both would wait forever.
    for (let run = 0; run < 10; run++) {
        sit(places[0]); phone = true; window.onkeydown(new KeyboardEvent('keydown', {key: 'u', code: 'KeyU'}))
        if (keys.u) stop('Phone key keeps the player crouching')
        const before = s.money, count = s.jobs
        if (drive?.title !== sideDrives.post.title || drive.steps.length !== 5 || drive.left !== null) stop('Post start')
        for (let i = 0; i < 5; i++) {
            if (drive?.step !== i || s.money !== before || !mailbox.visible) stop('Post stop', i, drive?.step, s.money, before, mailbox.visible, s.x, s.y)
            const [x,z] = driveTarget()
            if (blocked(x,z) || !dryGround(x,z)) stop('Post access', i)
            go(x,z)
            if (!route.length) stop('Post route', i)
            for (let n=0; n<3000 && drive?.step===i; n++) {
                clock+=.025; moveMailCar(.025); updateMissions(.025)
            }
            if (i===0 && drive?.left!==60) stop('Post clock')
        }
        if (drive || mailbox.visible || s.money!==before+economy.jobs.post || s.jobs!==count+1) stop('Post pay', run)
    }
    phone = true; phoneKey('u'); arrive()
    const balance = s.money
    updateMissions(61)
    if (drive || mailbox.visible || s.money!==balance) stop('Post timeout')

    // Stunt jumps.
    if (ramps.length < 5) stop('Ramps', ramps.length)
    const lengths = []
    s.jumps = {}
    ramps.forEach((r, i) => {
        if (i >= 4 && (places.some(([x, z]) => Math.hypot(x - r.x, z - r.z) < 30) || onTrack(r.x, r.z) < 6)) stop('Ramp on a spot', i)
        const leap = speed => {
            sit([r.x - r.fx * 14, r.z - r.fz * 14], r.heading); carHeight(dt); velocity = speed
            for (let n = 0; n < 240; n++) {
                s.x += r.fx * speed * dt; s.y += r.fz * speed * dt
                carHeight(dt)
            }
        }
        if (blocked(r.x - r.fx * 20, r.z - r.fz * 20)) stop('No run-up', i)
        money = s.money; leap(19)
        const far = s.jumps[i]
        if (!(far >= 12) || s.money - money !== economy.jump) stop('Jump', i, far, s.money - money)
        leap(24); if (!(s.jumps[i] > far) || s.money - money !== economy.jump) stop('Jump paid twice', i)
        lengths.push(s.jumps[i])
    })
    // Markers on both maps.
    const marks = []
    jobMarks((x, z, r, tone, sign) => marks.push(sign))
    if (marks.length !== jobSpots.length + ramps.length) stop('Marks')
    sit(jobSpots[0].at); hud(); toggleMap(); drawIsland(); toggleMap()
    // Save, backup and junk.
    const copy = validateAlbum({version: 1, game: {...s, journal: progress()}})
    if (JSON.stringify([copy.trials, copy.jumps]) !== JSON.stringify([s.trials, s.jumps])) stop('Backup')
    if (Object.keys(savedTrials({kopu: {time: -1, medal: 1}, x: {time: 1, medal: 1}})).length || Object.keys(savedJumps({0: 'a', 99: 5})).length) stop('Junk')
    // A passenger cannot be delivered on foot. Reloading must not award a fare.
    sit(taxiSpot); sideJob('taxi'); arrive()
    const destination = driveTarget()
    leaveCar()
    ;[s.x, s.y] = destination; updateMissions(.02)
    if (s.car || drive?.step !== 1) stop('Taxi without car')
    save()
    return {money: s.money, jobs: s.jobs, times, lengths, ramps: ramps.length, saved: JSON.stringify([s.trials, s.jumps])}
}"""

with sync_playwright() as p:
    for flags in (["--use-gl=swiftshader", "--enable-unsafe-swiftshader"], ["--disable-webgl", "--disable-webgl2"]):
        browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM"), args=flags)
        page = browser.new_page(viewport={"width": 960, "height": 627})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.add_init_script("if(!localStorage.hiiu1){localStorage.hiiuSettings=JSON.stringify({opening:false,menu:false,quality:2});"
                             "localStorage.hiiu1=" + json.dumps(json.dumps(old_save)) + "}")
        page.goto(url, timeout=200000)
        page.set_default_timeout(600000)
        if page.evaluate("!!renderer"):
            result = page.evaluate(check)
            page.reload(timeout=200000)
            again, kept = page.evaluate("JSON.stringify([s.trials, s.jumps])"), result.pop("saved")
            assert page.evaluate("[s.money, s.jobs]") == [result["money"], result["jobs"]]
            assert again == kept, ("Reload lost the records", kept, again)
            print(result)
        else:
            page.wait_for_timeout(1500)
            assert page.evaluate("!renderer && JSON.stringify([s.trials, s.jumps]) === '[{},{}]'")
            page.keyboard.press("e")
            page.keyboard.press("p")
            page.keyboard.press("9")
            page.wait_for_timeout(500)
        assert not errors, errors
        browser.close()
print("OK: taxi, courier, trials and jumps")
