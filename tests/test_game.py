"""Play through the packed game in 3D and in the 2D fallback."""
import os
import sys
import threading
import traceback
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def annotate_failure(kind, value, frames):
    # Keep browser failure details visible in the Checks view as well as the raw log.
    if os.environ.get("GITHUB_ACTIONS"):
        detail = "".join(traceback.format_exception(kind, value, frames))[-6000:]
        detail = detail.replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")
        print("::error file=tests/test_game.py,title=Game test failed::" + detail, flush=True)
    sys.__excepthook__(kind, value, frames)


sys.excepthook = annotate_failure


root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=root))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/Hiiumaa.html"
with sync_playwright() as pw:
    for mode in ("--enable-unsafe-swiftshader", "--disable-webgl"):
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"), args=[mode])
        # Fresh launches play the opening, including reloads. Skip cannot move the player.
        opening = browser.new_page(viewport={"width": 720, "height": 440})
        # A slow machine needs over 30 s to load or first draw the 40 MB game.
        opening.set_default_timeout(120000)
        opening_errors = []
        opening.on("pageerror", lambda error: opening_errors.append(str(error)))
        opening.goto(url, timeout=120000)
        if mode == "--enable-unsafe-swiftshader":
            print("Standing and walking people, walls and headwear:", opening.evaluate("""() => {
                if (!renderer || !people.length || !walkers.length) throw Error('Missing 3D people');
                const problems = [], inventory = {people: people.length, walkers: walkers.length,
                    standing: 0, walking: 0, caps: 0, glasses: 0, resting: 0};
                const v = new T.Vector3(), shoe = figurePieces.shoes.slot;
                const point = (mesh, i) => mesh.localToWorld(mesh.getVertexPosition(i, v));
                const soleGaps = p => {
                    p.g.updateMatrixWorld(true);
                    const mesh = p.skins[0].levels[0].object, {position, slot} = mesh.geometry.attributes;
                    mesh.skeleton.update();
                    const sole = [Infinity, Infinity];
                    for (let i = 0; i < position.count; i++) if (slot.getX(i) === shoe) {
                        const side = +(position.getX(i) > 0), at = point(mesh, i);
                        sole[side] = Math.min(sole[side], at.y - ground(at.x, at.z));
                    }
                    return sole;
                };
                for (const [i, p] of [...people, ...walkers].entries()) {
                    p.g.updateMatrixWorld(true);
                    const label = (i < people.length ? 'Person ' : 'Walker ') + i +
                        ' (' + p.g.position.x.toFixed(2) + ', ' + p.g.position.z.toFixed(2) + ')';
                    const {x, z} = p.g.position;
                    if (obstacles.some(([a, b, w, d]) => Math.abs(a-x) < w && Math.abs(b-z) < d))
                        problems.push(label + ' anchor in obstacle');
                    if (p.move || p.still || p.fall) {
                        inventory.resting++;
                    } else if (i < people.length) {
                        inventory.standing++;
                        const feet = soleGaps(p);
                        if (feet.some(gap => Math.abs(gap) > .06))
                            problems.push(label + ' standing soles ' + feet.join(', '));
                    } else {
                        // Same recorded gait as trafficTick at normal walking pace. Keep
                        // the real spawn and scale; only one foot is planted during swing.
                        inventory.walking++;
                        const joints = [p.frame, p.head, ...p.limbs.flatMap(l => [l.leg,l.shin,l.arm,l.fore])];
                        const before = joints.map(o => [o.position.clone(),o.quaternion.clone()]);
                        try {
                            for (const phase of [0,.25,.5,.75]) {
                                setPose(p, movePose('walk', phase * moves.walk.seconds));
                                const feet = soleGaps(p), planted = Math.min(...feet);
                                if (!feet.every(Number.isFinite) || Math.abs(planted) > .06)
                                    problems.push(label + ' walking sole, phase ' + phase + ': ' + feet.join(', '));
                            }
                        } finally {
                            joints.forEach((o,j) => { o.position.copy(before[j][0]); o.quaternion.copy(before[j][1]); });
                            p.g.updateMatrixWorld(true);
                        }
                    }
                    if (!p.look.cap && !p.look.glasses) continue;
                    // Inspect mesh vertices in the accessory group's local frame, also
                    // when the walker accessories have been merged with compact().
                    const frame = p.away ? p.head.children.find(c => !c.isMesh && !c.isLOD) : p.head;
                    const glass = [false,false];
                    let cap = false;
                    frame?.traverse(o => {
                        if (!o.isMesh || o.isSkinnedMesh || !o.geometry?.attributes.position) return;
                        const xyz = o.geometry.attributes.position;
                        for (let j = 0; j < xyz.count; j++) {
                            frame.worldToLocal(o.localToWorld(v.fromBufferAttribute(xyz,j)));
                            if (Math.abs(v.x) > .018 && Math.abs(v.x) < .068 &&
                                Math.abs(v.y) < .028 && v.z > .10 && v.z < .14) glass[+(v.x > 0)] = true;
                            if (Math.abs(v.x) < .09 && v.y > .09 && v.y < .16 && Math.abs(v.z) < .10) cap = true;
                        }
                    });
                    if (p.look.cap) {
                        inventory.caps++;
                        if (!cap) problems.push(label + ' cap not over crown');
                    }
                    if (p.look.glasses) {
                        inventory.glasses++;
                        if (!glass.every(Boolean)) problems.push(label + ' lenses not at both eyes');
                    }
                }
                if (!inventory.standing || !inventory.walking || !inventory.caps || !inventory.glasses)
                    problems.push('Missing fixture coverage');
                if (problems.length) throw Error(JSON.stringify(inventory) + ': ' + problems.slice(0,20).join('; '));
                return inventory;
            }"""), flush=True)
        assert opening.evaluate("""() => {
            const snap = () => JSON.stringify([localStorage.hiiu1,s,seed,clock,stars,drive,keys,weatherSnapshot()]);
            const before = snap();
            if (!prefs.opening || !openingActive) throw Error('Opening was not enabled by default');
            if (renderer) setQualityChoice(1);
            // Exercise every camera cut in software; also exercise the static title-only fallback.
            for (const t of [0,.9,3.8,7.2,9.7,11,12,13,14.4,15.7,18.8,20]) {
                try { paintOpening(t); } catch (e) { throw Error('Opening cut '+t+' s: '+e.message); }
            }
            if (snap() !== before) throw Error('Drawing the opening changed game state');
            const key = new KeyboardEvent("keydown",{key:"w",bubbles:true,cancelable:true});
            window.dispatchEvent(key);
            if (!key.defaultPrevented || !openingSkipped || !openingActive) throw Error('Opening did not consume the skip key');
            if (openingFrame(performance.now()) || openingActive || snap() !== before) throw Error('Skipping changed game state or did not resume');
            if (keys.w) throw Error('Skip key leaked into gameplay');
            const repeat = new KeyboardEvent("keydown",{key:"w",repeat:true,bubbles:true,cancelable:true});
            window.dispatchEvent(repeat);
            if (!repeat.defaultPrevented || keys.w) return false;
            window.dispatchEvent(new KeyboardEvent("keyup",{key:"w"}));
            window.dispatchEvent(new KeyboardEvent("keydown",{key:"w"}));
            if (!keys.w) return false;
            window.dispatchEvent(new KeyboardEvent("keyup",{key:"w"}));
            return !keys.w;
            function weatherSnapshot() { return [s.islandSeconds,prefs.weather,typeof islandTime === 'function' ? islandTime() : null]; }
        }""")
        opening.evaluate("Object.assign(s, {story:3, money:77}); save()")
        opening.reload(timeout=120000)
        assert opening.evaluate("""() => {
            if (!openingActive) return false;
            canvas.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,cancelable:true}));
            return openingSkipped;
        }""")
        # The main menu follows the film. It keeps its keys, holds the clock and asks before erasing.
        opening.wait_for_function("startPanel.open")
        play = opening.locator('#start [data-do="play"]')
        assert play.inner_text().startswith("Jätka mängu")
        at = opening.evaluate("[clock,s.x,s.y,s.money]")
        opening.keyboard.press("w")
        opening.keyboard.press("p")
        opening.locator('#start [data-do="settings"]').click()
        assert opening.evaluate("optionsPanel.open && !phone")
        opening.wait_for_function("getComputedStyle(startPanel).visibility === 'hidden'")
        # Observe the real Escape in the same event, before a queued close event or a frame.
        opening.evaluate("""() => window.addEventListener("keydown", () => {
            window.menuReturn = [startPanel.open && !optionsPanel.open,
                getComputedStyle(startPanel).visibility, document.activeElement.dataset.do];
        }, {once:true})""")
        opening.keyboard.press("Escape")
        assert opening.evaluate("window.menuReturn") == [True, "visible", "settings"]
        assert opening.evaluate("[clock,s.x,s.y,s.money]") == at
        # The focused button also reopens settings; the on-screen Back takes the same route.
        opening.keyboard.press("Enter")
        assert opening.evaluate("optionsPanel.open")
        opening.locator("#options .resume").click()
        assert opening.evaluate("!optionsPanel.open && document.activeElement.dataset.do === 'settings'")
        opening.keyboard.press("ArrowUp")
        opening.keyboard.press("ArrowUp")
        assert play.evaluate("button => document.activeElement === button")
        opening.keyboard.press("Enter")
        assert opening.evaluate("!startPanel.open"), "Enter did not close the startup menu"
        assert opening.evaluate("[s.story,s.money]") == [3, 77], "Continue changed the loaded save"
        assert opening.evaluate("[JSON.parse(localStorage.hiiu1).story,JSON.parse(localStorage.hiiu1).money]") == [3, 77]
        opening.wait_for_function("clock > 0", timeout=60000)
        opening.reload(timeout=120000)
        opening.keyboard.press("Enter")
        opening.wait_for_function("startPanel.open")
        fresh = opening.locator('#start [data-do="fresh"]')
        fresh.click()
        assert opening.evaluate("startPanel.open && s.story === 3")
        fresh.click()
        assert opening.evaluate("!startPanel.open && s.story === 0 && s.stage === 0")
        assert not opening_errors, opening_errors
        opening.close()
        page = browser.new_context(viewport={"width": 960, "height": 627}).new_page()
        page.set_default_timeout(120000)
        # These scenarios test gameplay, not the startup film.
        page.add_init_script("localStorage.hiiuSettings = JSON.stringify({...JSON.parse(localStorage.hiiuSettings || '{}'), opening:false, menu:false})")
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.add_init_script(path=os.path.join(root,"tests","solve_bench.js"))
        page.goto(url, timeout=120000)
        assert page.evaluate("!!renderer") == ("disable" not in mode), errors
        # On the enlarged island, old settings without a view override keep the stock lens.
        assert page.evaluate("""WORLD_SCALE > 1 && prefs.viewDistance === 620 && (!renderer ||
            (camera.far === 620 && camera.zoom === 1 && Math.abs(camera.getEffectiveFOV()-camera.fov)<1e-6))""")
        # The pause dialog owns the keyboard and leaves movement and game time alone.
        page.keyboard.press("Escape")
        assert page.evaluate("optionsPanel.open")
        paused = page.evaluate("[clock,s.x,s.y,s.money]")
        page.keyboard.press("w")
        page.keyboard.press("2")
        page.locator('[data-option="engine"] input').press("ArrowLeft")
        assert page.evaluate("prefs.engine===.95 && audioLevels.engine===.95 && prefs.master===1")
        assert page.evaluate("prefs.nature===.7 && audioLevels.nature===.7") # Missing in settings saved before.
        assert page.evaluate("[clock,s.x,s.y,s.money]") == paused
        assert page.evaluate("JSON.parse(localStorage.hiiuSettings).engine===.95")
        page.locator("#options .reset").click()
        assert page.evaluate("prefs.engine===.95")
        page.locator("#options .reset").click()
        assert page.evaluate("prefs.engine===1")
        # The interface group resizes the screen texts and the minimap, and reset restores them.
        if "disable" not in mode:
            page.keyboard.press("4")
            wide = page.evaluate("hudWidth")
            page.locator('[data-option="hud"] input').press("ArrowRight")
            page.locator('[data-option="map"] .next').click()
            assert page.evaluate("prefs.hud===1.05 && prefs.map===1 && mini.w===308 && mini.h===192")
            # The police lose a lead when the car or the clothes change out of their sight.
            assert page.evaluate("""()=>{const saved=s;s={...s,car:true,outfit:0};noteSuspect();const none=brokenLeads();
                s.car=false;const left=brokenLeads();s.outfit=1;const both=brokenLeads();s=saved;return none===0&&left===1&&both===2}""")
            # On foot with nothing to guide the minimap hides; the compass does not depend on its size.
            assert page.evaluate("""()=>{const saved={s,waypoint,map:prefs.map,route,drive};s={...s,car:false,ride:false,scooter:false};
                waypoint=drive=null;route=[];const hidden=!miniShown()&&!guiding();waypoint=[0,0];const shown=miniShown();prefs.map=2;
                const compass=guiding()&&!miniShown();({s,waypoint,route,drive}=saved);prefs.map=saved.map;return hidden&&shown&&compass}""")
            assert abs(page.evaluate("hudWidth") - wide / 1.05) < .01
            page.locator("#options .reset").click()
            page.locator("#options .reset").click()
            assert page.evaluate("prefs.hud===1 && mini.w===222 && mini.h===136 && hudWidth") == wide
        page.keyboard.press("Escape")
        assert page.evaluate("!optionsPanel.open && !keys.w")
        page.keyboard.press("Escape")
        # Rebinding is modal, detects conflicts within each set, and is shared by the packed game.
        page.keyboard.press("5")
        bind = lambda name: page.locator(f'[data-option="{name}"] .binding')
        bind("walk.forward").click()
        assert "Vajuta uut klahvi" in bind("walk.forward").inner_text()
        page.keyboard.press("a")
        assert "juba kasutusel" in page.locator("#options .note").inner_text()
        page.keyboard.press("F1")
        assert "varutud" in page.locator("#options .note").inner_text()
        page.keyboard.press("Escape")
        assert page.evaluate("optionsPanel.open && prefs.bindings.walk.forward==='w'")
        bind("walk.forward").click()
        page.keyboard.press(".")
        bind("car.accelerate").click()
        page.keyboard.press("/")
        bind("car.accelerate").click()
        page.keyboard.press("a")
        assert "juba kasutusel: Pööra vasakule" in page.locator("#options .note").inner_text()
        page.keyboard.press("Shift")
        assert "Shift on autos drift" in page.locator("#options .note").inner_text()
        page.keyboard.press("Escape")
        bind("car.handbrake").click()
        page.keyboard.press("u")
        assert page.evaluate("""() => {
            const saved = JSON.parse(localStorage.hiiuSettings);
            const labels = [], original = keycap;
            try {
                keycap = (key, ...args) => { labels.push(key); return original(key, ...args) };
                drawKeys(1440,900);
            } finally { keycap = original }
            if (!labels.includes(". A S D") || !labels.includes("/ A S D") || !labels.includes("U")) return false;
            return saved.bindings.walk.forward === "." && saved.bindings.car.accelerate === "/" && saved.bindings.car.handbrake === "u" &&
                loadBindings({walk:{forward:".",back:"."}}).walk.forward === "w" &&
                loadBindings({car:{accelerate:"shift",reverse:"."}}).car.accelerate === "w" &&
                loadBindings({car:{accelerate:"shift",reverse:"."}}).car.reverse === "." &&
                loadBindings().car.handbrake === " ";
        }""")
        if "disable" not in mode:
            page.keyboard.press("3")
            steering = page.locator('[data-option="steering"] input')
            assert steering.get_attribute("min") == "0" and steering.get_attribute("max") == "100"
            steering.press("Home")
            assert page.evaluate("prefs.steering===.7")
            steering.press("End")
            assert page.evaluate("prefs.steering===1.3")
            steering.evaluate("el => { el.value = 50; el.dispatchEvent(new Event('input')) }")
            assert abs(page.evaluate("prefs.steering") - 1) < 1e-8
            page.locator('[data-option="fov"] input').press("Home")
            page.locator('[data-option="invertY"] .switch').click()
            page.locator('[data-option="viewDistance"] input').press("Home")
            assert page.evaluate("""() => {
                const fov = camera.fov, oldCraft = craft;
                const view = [...Object.values(orbitLook), eyeLook.azimuth, eyeLook.pitch];
                try {
                    camera.fov = 57;
                    applyCameraPrefs();
                    if (Math.abs(camera.getEffectiveFOV() - 55) > 1e-6 || camera.far !== 160) return false;
                    orbitLook.toPitch = eyeLook.pitch = 0;
                    moveLook("orbit",0,10,true);
                    moveLook("eyes",0,10,false);
                    if (orbitLook.toPitch >= 0 || eyeLook.pitch <= 0) return false;
                    craft = {scope:{}};
                    camera.fov = 14;
                    applyCameraPrefs();
                    return Math.abs(camera.getEffectiveFOV() - 14) < 1e-6 && camera.far === 620;
                } finally {
                    craft = oldCraft;
                    camera.fov = fov;
                    [orbitLook.azimuth, orbitLook.pitch, orbitLook.toAzimuth, orbitLook.toPitch,
                       eyeLook.azimuth, eyeLook.pitch] = view;
                    camera.updateProjectionMatrix();
                    applyCameraPrefs();
                }
            }""")
            page.locator('[data-option="fov"] input').press("End")
            assert page.evaluate("prefs.fov===100 && Math.abs(camera.getEffectiveFOV()-100)<1e-6")
            page.locator('[data-option="viewDistance"] input').press("End")
            assert page.evaluate("prefs.viewDistance===1000 && camera.far===1000")
        page.keyboard.press("Escape")
        if "disable" not in mode:
            # Isolate real key presses from the later first-encounter tests.
            controls = page.context.new_page()
            controls.add_init_script("""window.requestAnimationFrame = () => 0;
                localStorage.hiiuSettings = JSON.stringify({...JSON.parse(localStorage.hiiuSettings), opening:false, menu:false})""")
            controls.goto(url, timeout=120000)
            controls.reload(timeout=120000)
            assert controls.evaluate("prefs.fov===100 && prefs.invertY && prefs.viewDistance===1000")
            controls.evaluate("s.foot = true")
            controls.keyboard.down(".")
            assert controls.evaluate("keys.w && movementLabel('walk')==='. A S D'")
            controls.keyboard.up(".")
            controls.evaluate("s.foot = false; s.car = true")
            controls.keyboard.down("Shift")
            assert controls.evaluate("!keys.w && keys.shift && drivingLabel('accelerate')==='/'")
            controls.keyboard.up("Shift")
            controls.keyboard.down("/")
            assert controls.evaluate("keys.w")
            controls.keyboard.up("/")
            assert controls.evaluate("!keys.w")
            controls.close()
            page.bring_to_front()
            assert page.evaluate("""() => {
                const previous = {...s}, oldMap = mapOpen, oldRace = race;
                const key = (type,key,code,repeat=false) => window.dispatchEvent(new KeyboardEvent(type,{key,code,repeat}));
                try {
                    Object.assign(s,{foot:true,car:false,scooter:false,ride:false});
                    mapOpen = false;
                    key("keydown","w","KeyW");
                    if (keys.w) return false;
                    key("keyup","w","KeyW");
                    key("keydown",".","Period");
                    if (!keys.w) return false;
                    key("keyup",">","Period"); // Shift/case changed before release.
                    if (keys.w) return false;
                    key("keydown","ArrowUp","ArrowUp");
                    if (!keys.arrowup) return false;
                    key("keyup","ArrowUp","ArrowUp");
                    key("keydown",".","Period");
                    s.car = true;
                    syncHeldGameKeys();
                    if (keys.w) return false;
                    key("keydown",".","Period",true);
                    if (keys.w) return false;
                    race = {start:performance.now()};
                    key("keydown","/","Slash");
                    if (!keys.w) return false;
                    key("keyup","/","Slash");
                    if (keys.w) return false;
                    key("keydown"," ","Space");
                    if (keys[" "]) return false;
                    key("keyup"," ","Space");
                    key("keydown","u","KeyU");
                    if (!keys[" "]) return false;
                    key("keyup","U","KeyU");
                    return !keys[" "];
                } finally {
                    Object.assign(s,previous);
                    mapOpen = oldMap;
                    race = oldRace;
                    keys = {};
                    syncHeldGameKeys();
                }
            }""")
        page.keyboard.press("Escape")
        assert page.evaluate("optionsPanel.open")
        page.locator("#options .reset").click()
        page.locator("#options .reset").click()
        assert page.evaluate("""prefs.bindings.walk.forward==='w' && prefs.bindings.car.accelerate==='w' &&
            prefs.fov===57 && prefs.viewDistance===620 && !prefs.invertY &&
            (!renderer || (camera.far===620 && camera.zoom===1))""")
        page.keyboard.press("Escape")
        if "disable" not in mode:
            assert page.evaluate("!classicMode && !book.open")
            page.keyboard.press("F9")
            assert page.evaluate("!classicMode"), "The album opened in the open world"
            # Its save still travels between computers.
            page.evaluate("openSaga()")
            page.get_by_text("Varukoopia", exact=True).click()
            with page.expect_download() as saved:
                page.get_by_text("Laadi varukoopia alla", exact=True).click()
            with page.expect_file_chooser() as chooser:
                page.get_by_text("Taasta failist", exact=True).click()
            chooser.value.set_files(saved.value.path())
            page.get_by_text("Asenda praegune mänguseis?").wait_for()
            page.locator("#book footer").get_by_text("Taasta failist", exact=True).click()
            page.get_by_text("Mängu varukoopia", exact=True).wait_for()
            page.keyboard.press("Escape")
            page.evaluate("classicMode = true")
        # Free play must be available on a clean save, before the first quest.
        page.keyboard.press("v")
        assert page.locator("#trips button").count() == 11
        page.evaluate("""() => {
            for (const level of [0,1,2]) {
                for (let i=0;i<11;i++) {
                    book.querySelectorAll('#modes button')[level].click()
                    book.querySelectorAll('#trips button')[i].click()
                    if (!book.querySelector('#playfield').childElementCount ||
                        !book.querySelector('#guide').textContent) throw Error('Game '+i)
                    if (book.querySelector('#playfield > canvas') &&
                        book.scrollHeight > book.clientHeight) throw Error('Clipped arcade game '+i)
                    book.querySelector('footer button').click()
                }
            }
        }""")
        if "disable" in mode:
            # The boat and the horse sit near the bottom of a non-scrolling touch canvas.
            page.set_viewport_size({"width": 667, "height": 375})
            for i in range(4):
                page.locator("#trips button").nth(i).click()
                assert page.evaluate("book.scrollHeight <= book.clientHeight")
                page.locator("#book footer button").first.click()
            page.set_viewport_size({"width": 960, "height": 627})
        page.keyboard.press("Escape")
        assert page.evaluate("!book.open && s.stage===0 && progress().task===0")
        if "disable" not in mode:
            page.evaluate("classicMode = false")
            page.wait_for_function("renderer.info.render.frame > 1")
            print("Draw stats", page.evaluate("renderer.info.render"))
            # Manual weather must leave wet roads, then return to the forecast.
            page.keyboard.press("y")
            assert page.evaluate("() => {atmosphereTick(0);return rainAmount.value===1 && wetness.value===1}")
            page.keyboard.press("y")
            assert page.evaluate("() => {atmosphereTick(0);return !rainAmount.value && wetness.value>0.5}")
            page.keyboard.press("y")
            assert page.evaluate("""() => {
                const t=s.islandSeconds
                s.islandSeconds=82;atmosphereTick(0)
                const rain=rainAmount.value
                s.islandSeconds=t;wetness.value=0;atmosphereTick(0)
                return rain>.95 && !renderer.getContext().getError()
            }""")
            page.keyboard.press("m")
            assert page.evaluate("mapOpen")
            page.evaluate("""() => {
                const {k,cx,cy}=mapFrame()
                for(const [x,z] of coast){
                    const px=cx+(x-view.x)*k,py=cy+(z-view.y)*k
                    const [a,b]=toLand(px,py)
                    if(px<0||px>2*cx||py<0||py>2*cy||Math.hypot(a-x,b-z)>.01)throw Error('Coast '+x+','+z)
                }
                for(const l of islandLabels()){
                    const [x,z]=mapDestination(l.sx,l.sy)
                    if(x!==l.x||z!==l.z)throw Error('Map label '+l.name)
                }
            }""")
            assert page.evaluate("(()=>{const x=s.x;keys.d=true;update(.1);keys={};return s.x===x})()"), "Map must pause the world"
            page.keyboard.press("m")
            # A scooter and open overlays must not carry into the bicycle sprint.
            page.evaluate("s.garage=[4];s.chosen=4")
            page.keyboard.press("l")
            page.keyboard.press("p")
            assert page.evaluate("!!ridingScooter() && phone")
            page.keyboard.press("t")
            assert page.evaluate("!!race && !phone && !s.scooter && !s.ride && !s.car && !s.foot")
            assert page.evaluate("s.garage.includes(4) && s.chosen===4")
            # Drive each leg with the same acceleration and steering as WASD.
            page.evaluate("""() => {
                keys.w = true
                for(const [a,b] of circuit.slice(1)){
                    let n=0
                    // The road bends between the gates, so steer along the way the GPS finds.
                    const way=onAsphalt(routePart([s.x,s.y],[a,b],false))
                    while(dist(a,b)>1 && ++n<1800){
                        while(way.length>1&&dist(...way.at(-1))<4)way.pop()
                        const [u,v]=way.at(-1)
                        yaw=Math.atan2(u-s.x,s.y-v)
                        update(.02);raceUpdate()
                    }
                    if(n>=1800)throw Error('Blocked at '+s.x+','+s.y)
                }
                keys={};velocity=0
                if(race || !s.best)throw Error('Finish failed')
                s.x=754;s.y=270
                // The car: get in, drive, get out. Riding a car must not charge the battery.
                s.x=s.carAt[0];s.y=s.carAt[1]
                toggleCar()
                if(!s.car)throw Error('car')
                // Each rendered frame runs three physics steps. Small inputs must build speed.
                for(const hz of [30,60,144])for(const key of ['s','arrowdown']){
                    keys={[key]:true}
                    for(let n=0;n<3*hz;n++)update(1/(3*hz))
                    if(velocity>=0||s.y>=s.carAt[1]-1)throw Error('Reverse '+key+' at '+hz+' fps')
                    s.y=s.carAt[1];velocity=0
                }
                velocity=5
                for(let n=0;n<36;n++)update(1/180)
                if(velocity<=0||velocity>=5)throw Error('Brake before reversing')
                for(let n=0;n<270;n++)update(1/180)
                if(velocity>=0)throw Error('Reverse after braking')
                keys={};s.y=s.carAt[1];velocity=.04
                update(1/180)
                if(velocity)throw Error('Coasting to a stop')
                // On level pavement a stock BMW needs time to build speed; the four regular upgrades shorten that time.
                for(const tune of [0,4]){
                    s.tune=tune;keys={shift:true};velocity=0
                    let hundred=0,topTime=0
                    for(let n=1;n<=80*180;n++){
                        driveCar(0,1,1/180)
                        if(!hundred&&velocity*3.6>=100)hundred=n/180
                        if(velocity*3.6>=180){topTime=n/180;break}
                    }
                    const [quick,slow,early,late]=tune?[7,8,21,55]:[10,12,35,75]
                    if(hundred<quick||hundred>slow||topTime<early||topTime>late)throw Error('BMW acceleration '+tune+' '+hundred+' '+topTime)
                }
                s.tune=0;velocity=0;keys={}
                // Uneven stretching once sent the main road 125 m back towards Kärdla.
                for(const road of smoothRoads)for(let i=2;i<road.length;i++){
                    const [p,q,r]=[road[i-2],road[i-1],road[i]],a=Math.hypot(q[0]-p[0],q[1]-p[1]),b=Math.hypot(r[0]-q[0],r[1]-q[1])
                    if(Math.min(a,b)>.5&&(q[0]-p[0])*(r[0]-q[0])+(q[1]-p[1])*(r[1]-q[1])<-.5*a*b)throw Error('Road doubles back at '+q)
                }
                // Both edges and the centre of every asphalt ribbon must be drivable.
                for(const road of smoothRoads)for(let i=1;i<road.length;i++){
                    const [x,z]=road[i-1],[a,b]=road[i],dx=a-x,dz=b-z,L=Math.hypot(dx,dz)
                    for(let m=0;m<L;m+=.5)for(const edge of [-3.3,0,3.3]){
                        const u=x+(m*dx-edge*dz)/L,v=z+(m*dz+edge*dx)/L
                        if(!dryGround(u,v)||blocked(u,v))throw Error('Closed road '+u+','+v)
                    }
                }
                // Follow the raised road and the grass verge across the coastal inlet.
                for(const edge of [0,-4.3]){
                    const inlet=roads[0].filter(p=>p.map[0]>=364&&p.map[0]<=398)
                    ;[s.x,s.y]=inlet[0];s.y+=edge
                    velocity=10;keys={w:true}
                    for(let n=0,k=1;n<1500&&k<inlet.length;n++){
                        const [a,b]=[inlet[k][0],inlet[k][1]+edge]
                        if(dist(a,b)<3){k++;continue}
                        yaw=Math.atan2(a-s.x,s.y-b);velocity=Math.min(velocity,15)
                        update(.02)
                        if(ride.stuck||message.includes('Tee on kinni'))throw Error('False road warning')
                    }
                    if(dist(inlet.at(-1)[0],inlet.at(-1)[1]+edge)>4)throw Error('Inlet '+edge)
                }
                // The car can wade, but must stop before reaching open water.
                const verge=worldAt(378,357.35);[s.x,s.y]=verge;yaw=0;velocity=10
                let waded=false, stopped=false
                for(let n=0;n<180;n++){
                    update(.02)
                    const depth=SEA-ground(s.x,s.y)
                    if(depth>.66)throw Error('Drove into sea at depth '+depth)
                    if(depth>.2)waded=true
                    if(waded&&!velocity&&ride.stuck>=.2){stopped=true;break}
                }
                if(!stopped)throw Error('Car did not stop in shallow water under throttle')
                const shore=[s.x,s.y]
                for(let n=0;n<50;n++){
                    update(.02)
                    if(SEA-ground(s.x,s.y)>.66||dist(...shore)>.02)throw Error('Car crept into open water')
                }
                if(velocity||ride.stuck<1)throw Error('Throttle did not leave the car stopped at the shore')
                // A parked car stops either direction without overwriting dialogue.
                for(const key of ['w','s']){
                    s.x=767.5;s.y=251;yaw=key==='w'?0:Math.PI
                    keys={[key]:true};resetCarMotion()
                    const text=message
                    for(let n=0;n<70;n++)update(.02)
                    if(velocity||blocked(s.x,s.y)||Math.abs(ride.stuck)<.4||message!==text)throw Error('Parked car stop')
                    for(let n=0;n<300;n++)update(.02)
                    if(Math.abs(ride.stuck)<6||message!==text)throw Error('Repeated warning')
                    keys={[key==='w'?'s':'w']:true};update(.02)
                    if(ride.stuck||!velocity)throw Error('Stale warning')
                    velocity=0
                }
                // Steer around a parked car while keeping forward throttle.
                s.x=767.5;s.y=251;yaw=0;keys={w:true}
                for(let n=0;n<75;n++)update(.02)
                keys.a=true
                for(let n=0;n<100;n++){
                    update(.02)
                    if(blocked(s.x,s.y))throw Error('Drove through parked car')
                    if(dist(767.5,250.1)>2.5)break // the wall of a house is next
                }
                if(ride.stuck||dist(767.5,250.1)<2.5)throw Error('Stuck against parked car')
                resetCarMotion();velocity=0
                // At the two forest houses, even a head-on stop must allow steering away.
                for(const [x,z] of obstacles.filter(o=>o[2]===3.8&&o[3]===3.2&&Math.hypot(o[0]-places[9][0],o[1]-places[9][1])<60).map(o=>[o[0],o[1]-5.5]).filter(p=>inside(...p)&&!blocked(...p)).slice(0,2)){
                    s.x=x;s.y=z;yaw=Math.PI;keys={w:true}
                    for(let n=0;n<360;n++)update(1/180) // Grass gives little grip, so allow two seconds.
                    if(velocity||blocked(s.x,s.y))throw Error('Wall contact '+x)
                    keys.d=true
                    for(let n=0;n<540;n++){
                        update(1/180)
                        if(blocked(s.x,s.y))throw Error('Drove through cabin')
                    }
                    if(dist(x,z)<2)throw Error('Stuck on grass '+x)
                    steerNow=ride.side=ride.spin=velocity=0
                }
                yaw=s.carAt[2]
                // Drive over a real crest at three render rates, without a ramp.
                const originalYaw=yaw
                for(const hz of [30,60,144]){
                    // At 15 m/s the car must roll over a natural crest but fly off a ramp.
                    if(!ramps.length)throw Error('Missing ramps')
                    for(const ramp of [null,...ramps]){
                        yaw=ramp ? ramp.heading : Math.atan2(.3115,-.9503)
                        ride.y=null
                        let peak=0
                        for(let f=0;f<=3*hz;f++){
                            const d=f*15/hz-(ramp ? 9 : 0)
                            s.x=(ramp ? ramp.x : 1230)+sin(yaw)*d
                            s.y=(ramp ? ramp.z : 586)-cos(yaw)*d
                            carHeight(1/hz)
                            peak=Math.max(peak,ride.air)
                        }
                        if(ride.air || (ramp ? peak<1.6 : peak>0))throw Error('Low-speed lift '+hz+' '+peak)
                    }
                    s.x=1230;s.y=586;yaw=Math.atan2(.3115,-.9503);ride.y=null;ride.spin=0;velocity=45
                    keys={w:true,shift:true}
                    let flight=0,peak=0
                    for(let frame=0;frame<5*hz;frame++){
                        for(let i=0;i<3;i++)update(1/(3*hz))
                        carHeight(1/hz)
                        if(ride.air>.05){flight+=1/hz;peak=Math.max(peak,ride.air)}
                        else if(flight&&ride.air===0)break
                    }
                    if(peak<5||flight<1.6||flight>2.5||ride.air)throw Error('Hill jump '+hz+' '+peak+' '+flight)
                    const before=velocity,angle=yaw
                    driveCar(1,-1,.03)
                    if(velocity>=before||yaw===angle)throw Error('Landing controls')
                    steerNow=ride.side=ride.spin=0
                }
                ;[s.x,s.y]=s.carAt;yaw=originalYaw;ride.y=null;velocity=0;keys={}
                // The shore no longer dents the car, a wall still does.
                ;[s.x,s.y]=[1230,586];yaw=0;velocity=25;clock+=2;keys={w:true}
                const barrier=[1230,572,3,.3],spotless=carDamage();obstacles.push(barrier)
                for(let i=0;i<120;i++)update(1/60)
                obstacles.splice(obstacles.indexOf(barrier),1)
                if(carDamage()<=spotless)throw Error('Walls and parked cars cost nothing')
                ;[s.x,s.y]=s.carAt;yaw=originalYaw;velocity=0;keys={};ride.y=null;steerNow=ride.side=ride.spin=0
                s.damage={}
                // Straight ahead from the parking space must lead to the road, not into the sea.
                if(!s.car)throw Error('car')
                keys.w=true
                for(let i=0;i<60;i++)update(.02)
                if(offRoad(s.x,s.y)>8&&!paved(s.x,s.y))throw Error('Car faces the wrong way')
                if(velocity<4||velocity>4.9||s.power)throw Error('stock drive '+velocity)
                keys={s:true}
                for(let i=0;i<100;i++)update(.02)
                const atZ=s.y
                for(let i=0;i<8;i++)update(.02)
                if(velocity>=0||s.y>=atZ)throw Error('BMW reverse '+velocity)
                keys={};toggleCar()
                if(s.car||Math.hypot(s.x-s.carAt[0],s.y-s.carAt[1])>4)throw Error('exit')
                // A man outside the shop takes one euro and never more than you have.
                const man=beggars[0],before=s.money
                s.x=man.body.g.position.x+1;s.y=man.body.g.position.z+1
                act()
                if(s.money!==before-1)throw Error('coin')
                if(!hushed()||nearBeggar())throw Error('still begging')
                s.money=0;act()
                if(s.money!==0||s.stage!==0)throw Error('empty pocket')
                // Hitting a wall at an angle slides along it instead of sticking.
                mountBike();s.foot=true;[s.x,s.y]=[773.6,226];yaw=camYaw=.9;keys.w=true
                const from=s.x
                for(let i=0;i<60;i++)update(.02)
                keys={};velocity=0
                if(s.x-from<1)throw Error('Stuck on the shore')
                // Leaving the car puts you on foot; the bike comes back with B.
                if(!s.foot)throw Error('foot')
                mountBike()
                s.x=754;s.y=270
                quality(true)
            }""")
            # Every story mission can be finished and pays what it promises.
            page.evaluate("""() => {
                const real=s
                // Precollect crystals so pickup routes cannot add money to the mission payout.
                s={...state(),carAt:s.carAt.slice(),gems:tokens.map((_,i)=>i)}
                const open=(x,z)=>inside(x,z)&&!blocked(x,z)
                if(storyDrives.length!==68||new Set(storyDrives.map(p=>p.title)).size!==storyDrives.length)throw Error('Missing stories')
                const memory=storyDrives[67]
                if(storyDrives[66].title!=='Saar, mis jäi koju'||memory.title!=='Kivi taevast'||!memory.offer.startsWith('Mari • '))throw Error('Story order at vote')
                if(!memory.steps.some(step=>step.hide&&step.work&&step.prop==='box'))throw Error('Missing hidden drill core')
                if(saga[8]?.from!==67||saga[8].title!=='Saare mälu'||roman(8)!=='IX'||!sagaTalk[67]?.length)throw Error('Chapter IX')
                if(storyDrives.some(plan=>plan.steps.some(step=>step.bottles)))throw Error('Mandatory bottle collection')
                const letter=storyDrives[7].steps[0]
                if(!letter.hide||!letter.letter||letter.work!==2)throw Error('Missing hidden message')
                for(const [i,pay] of [[1,10],[7,70],[18,170]]){
                    const plan=storyDrives[i]
                    if(plan.pay!==economy.story(pay))throw Error('Reward '+plan.title)
                    for(const step of plan.steps)if(step.foot && offRoad(...spotOf(step.to))<4.8)throw Error('Roadside clue '+step.text)
                    for(const line of [plan.offer,...plan.steps.map(step=>step.say)].filter(Boolean))
                        if(line.includes(" • ") && !Object.hasOwn(voiceClips,line.split(" • ")[1]))throw Error('Missing recording '+line)
                }
                // Every later story is spoken from the offer to the ending.
                for(const {title,offer,steps} of storyDrives.slice(28))for(const line of [offer,steps.at(-1).say])
                    if(!Object.hasOwn(voiceClips,line.replace(/^[^•]* • /,'')))throw Error('No voice: '+title)
                // The plot: every mission belongs to a chapter, has a conversation, and every line is spoken.
                saga.forEach((one,i)=>{if(!one.title||!one.goal||!one.story||one.open.length<1||(i<saga.length-1&&!one.close))throw Error('Chapter '+i)})
                storyDrives.forEach((plan,i)=>{if(sagaLines(plan).length<3)throw Error('No conversation: '+plan.title)})
                for(const [i,steps] of Object.entries(sagaRide))for(const step in steps)if(!storyDrives[i]?.steps[step])throw Error('Ride talk '+i)
                for(const line of [...saga.flatMap(one=>[...one.open,...(one.close||[])]),...Object.values(sagaTalk).flat(),...Object.values(sagaRide).flatMap(o=>Object.values(o).flat()),...Object.values(sagaChoices).flatMap(c=>[c.ask,...c.later,...c.options.flatMap(o=>o[1])]),...sagaVote,...sagaEnds.flatMap(end=>end[1])])
                    if(!Object.hasOwn(voiceClips,line.replace(/^[^•]* • /,'')))throw Error('No voice: '+line)
                {
                    // The vote opens on the square, cannot be skipped, and both answers end the story once.
                    const before=s
                    for(const n of [1,2]){
                        s={...before,story:67,ending:0,car:false,foot:true,money:5};[s.x,s.y]=squareStop
                        if(!voteOpen()||giverSpot()||startStory())throw Error('Chapter IX before vote')
                        openSaga()
                        if(sagaPage.querySelectorAll('h3').length!==8||!sagaPage.textContent.includes('anna oma hääl'))throw Error('Missing vote reminder')
                        sagaPage.close()
                        progress()
                        updateSaga()
                        if(!intro?.vote)throw Error('Vote')
                        introCamera(1);introKey(' ');introKey(' ')
                        if(!intro?.vote||s.ending)throw Error('Vote skipped')
                        introKey(String(n));introCamera(1);introKey(' ')
                        if(intro||s.ending!==n||s.money!==(n===2?5+economy.share:5)||voteOpen())throw Error('Ending '+n)
                        updateSaga()
                        if(intro)throw Error('Second vote')
                        // A completed 67-story save resumes at Mari, with the original vote and share.
                        const saved=readLocalState(localStorage.hiiu1)
                        for(const restored of [saved,validateAlbum({version:1,game:saved})]){
                            s=restored
                            if(s.story!==67||s.ending!==n||s.money!==(n===2?5+economy.share:5)||voteOpen())throw Error('Lost ending '+n)
                            openSaga()
                            const chapter=sagaPage.querySelector('div h3:last-of-type')?.textContent
                            sagaPage.close()
                            if(!sagaPage.textContent.includes(n===1?'Hääletasin müügi vastu':'Müüsin oma osa'))throw Error('Missing decision on phone')
                            if(!chapter?.startsWith('IX')||!chapter.includes('Saare mälu'))throw Error('Chapter IX missing from phone')
                            const start=giverSpot()
                            if(!start)throw Error('Missing Mari after ending '+n)
                            ;[s.x,s.y]=start
                            if(!startStory()||drive.title!==memory.title)throw Error('Cannot continue after ending '+n)
                            failDrive()
                        }
                    }
                    s=before;save()
                }
                if(storyDrives[27].title!=='Kadunud paat'||storyDrives[28].title!=='Meretähe hommik')throw Error('Original chapter order changed')
                const fresh=s
                progress()
                const old=validateAlbum({version:1,game:{...s,story:28,money:491,stage:5}})
                if(old?.story!==28||old.money!==491||old.stage!==5)throw Error('Old story save lost progress')
                s=old
                const oldSpot=giverSpot()
                ;[s.x,s.y]=oldSpot
                if(!startStory()||drive.title!=='Meretähe hommik')throw Error('Old story save did not open chapter 29')
                failDrive()
                s=fresh
                let loaded=0
                for(const plan of storyDrives){
                    if(s.car)leaveCar()
                    if(plan===memory){
                        if(s.story!==67||s.ending||!voteOpen()||giverSpot())throw Error('Vote not offered after story 67')
                        updateSaga()
                        if(!intro?.vote)throw Error('Vote missing on return to the square')
                        introCamera(1);introKey(' ');introKey('1');introCamera(1);introKey(' ')
                        if(intro||s.ending!==1||voteOpen())throw Error('Cannot continue the campaign after voting')
                    }else if(voteOpen())throw Error('Early vote at '+plan.title)
                    const spot=giverSpot(),before=s.money
                    if(!open(...spot))throw Error('Start '+plan.title)
                    ;[s.x,s.y]=spot
                    if(!startStory())throw Error('No start '+plan.title)
                    for(let n=0;drive&&n<60;n++){
                        const step=drive.steps[drive.step],goal=driveTarget()
                        if(messageBottle.visible!==!!step.letter)throw Error('Message visible at the wrong step')
                        if(step.letter&&(!drive.spot||Math.hypot(messageBottle.position.x-drive.spot[0],messageBottle.position.z-drive.spot[1])>.01))throw Error('Message outside hiding place')
                        if(step.take){
                            // Drive to the green BMW, then switch without re-entering our car.
                            if(step.take==='325 KRD')s.car=true
                            go(...wayGoal())
                            if(!route.length)throw Error('No route to '+step.take)
                            for(let i=0;route.length&&i<5000;i++)update(.03)
                            if(s.car)toggleCar()
                            if(route.length||nearCar()?.car.userData.look[1]!==step.take)throw Error('Wrong pickup '+step.take)
                            toggleCar()
                        }else if(goal){
                            if(!open(...goal))throw Error('Blocked goal: '+step.text)
                            go(...goal)
                            if(!route.length&&dist(...goal)>6)throw Error('No way to: '+step.text)
                            route=[]
                            ;[s.x,s.y]=goal
                        }
                        if(step.hide){
                            // Out of reach at the mark, but close by, open and on dry land.
                            if(!drive.spot||atWork()||dist(...drive.spot)>24||!open(...drive.spot))throw Error('Badly hidden: '+step.text)
                            go(...drive.spot)
                            if(!route.length)throw Error('No way to the hidden object: '+step.text)
                            route=[]
                            ;[s.x,s.y]=[drive.spot[0]+3,drive.spot[1]]
                            if(atWork())throw Error('Taken from afar: '+step.text)
                            ;[s.x,s.y]=drive.spot
                        }
                        if(step.car&&!s.car){
                            s.carAt=[s.x,s.y,0]
                            takeCar({car:myCar,x:s.x,z:s.y,kind:'own'})
                        }
                        if(step.lose){
                            if(stars<step.stars)throw Error('stars')
                            clearPolice()
                        }
                        if(step.cycle){
                            if(s.car)leaveCar()
                            s.ride=false;mountBike()
                        }
                        if(step.foot){
                            if(s.car)leaveCar()
                            s.scooter=s.ride=false;s.foot=true
                        }
                        // The hero got out to work, so the same car is waiting beside.
                        if(step.plate&&!s.car)takeCar({car:myCar,x:s.x,z:s.y,kind:'own'})
                        if(step.plate&&(!s.car||myCar.userData.look[1]!==step.plate))throw Error('Wrong car '+step.text)
                        if(step.speed){
                            velocity=0;updateMissions(.02)
                            if(drive?.steps[drive.step]!==step)throw Error('Stopped at speed gate')
                        }
                        velocity=(step.speed||0)/3.6
                        if(step.scopeBoat){
                            const [x,z]=lostBoatSpot() || [];
                            if(!afloat(x,z))throw Error('Missing boat is not afloat');
                            updateMissions(1);
                            if(drive?.steps[drive.step]!==step)throw Error('Boat found without binoculars');
                            craft={kind:'ladder',over:1,alt:tower.base+tower.top,scope:{aim:0,zoom:16}};
                            const aim=Math.atan2(x-s.x,s.y-z);
                            craft.scope.aim=aim+pi;
                            updateMissions(1);
                            if(drive?.steps[drive.step]!==step || scopeTarget()?.id==='lostBoat')throw Error('Boat found facing away');
                            craft.scope.aim=aim;
                            if(scopeTarget()?.id!=='lostBoat'||!lostBoatModel?.visible)throw Error('Boat missing from binocular view');
                            updateMissions(.4);
                            if(drive?.steps[drive.step]!==step)throw Error('Boat did not require a steady look');
                            updateMissions(.3);
                            craft=null;
                            if(drive?.steps[drive.step]===step)throw Error('The binocular view did not find the boat');
                            const report=drive?.steps[drive.step];
                            if(!report?.reportBoat)throw Error('Missing boat report');
                            if(s.car)leaveCar();
                            s.ride=s.scooter=false;s.foot=true;
                            boardLadder();craft.up=.01;keys={s:true};climbLadder(.02);keys={};
                            if(craft||dist(tower.x+tower.stand+.1,tower.z)>.001)throw Error('Did not return to the ladder foot');
                            updateMissions(.02);
                            if(drive?.steps[drive.step]!==report||s.money!==before)throw Error('Boat report completed at the ladder foot');
                        }else if(step.work){
                            // Not every story brings a car, so park one beside the box.
                            if(step.load&&!s.car)s.carAt=[s.x+6,s.y,0]
                            updateMissions(.02)
                            if(drive?.steps[drive.step]!==step)throw Error('Work without E')
                            keys.e=true;updateMissions(10)
                            if(drive?.steps[drive.step]!==step)throw Error('Holding E skipped task')
                            startWork()
                            if(!workPanel!==!(step.shop||step.fish))throw Error('Window or hands: '+step.text)
                            if(workPanel)solveBench()
                            else {
                                // Moving away stops the work; starting again finishes it.
                                updateMissions(.1);velocity=5;updateMissions(.1)
                                if(drive.work)throw Error('Worked while moving: '+step.text)
                                velocity=0;startWork();updateMissions(.1)
                                if(s.car||drive.steps[drive.step]!==step)throw Error('Instant work: '+step.text)
                            }
                            if(drive?.ring){
                                // The lamp or the radio waits for well-timed presses; a miss costs nothing.
                                for(let t=0;t<100;t++)updateMissions(.1)
                                while(ringReady())clock+=.05
                                startWork()
                                if(drive?.steps[drive.step]!==step||drive.ring.hits)throw Error('Ring: '+step.text)
                                while(!ringReady())clock+=.05
                                startWork()
                                const first=drive.ring.hits
                                while(ringReady())clock+=.05
                                startWork()
                                if(first!==1||drive.ring.hits)throw Error('A miss is free: '+step.text)
                            }
                            for(let t=0;t<step.work*10+150&&drive?.steps[drive.step]===step;t++){
                                clock+=.05
                                if(drive.ring&&ringReady())startWork()
                                updateMissions(.1)
                                if(drive?.carry){
                                    // The box stays in the hands until the boot, and is back at its place when left far away.
                                    loaded++
                                    if(!step.load||drive.steps[drive.step]!==step)throw Error('Carry: '+step.text)
                                    const [a,b,h]=s.carAt,back=heroTrafficRoom(myCar)[1]+.6
                                    ;[s.x,s.y]=[a-sin(h)*back,b+cos(h)*back]
                                    updateMissions(.1)
                                }
                            }
                            keys.e=false
                            if(drive?.steps[drive.step]===step)throw Error('Cannot work '+step.text)
                        }else updateMissions(.02)
                    }
                    if(drive||s.money!==before+plan.pay)throw Error('Unfinished: '+plan.title)
                    clearPolice()
                }
                if(s.story!==storyDrives.length||giverSpot()||voteOpen()||s.ending!==1||loaded!==storyDrives.flatMap(p=>p.steps).filter(p=>p.load).length)throw Error('Story end '+loaded)
                // A journal backup keeps the money and the stories.
                progress()
                const copy=validateAlbum({version:1,game:{...s}})
                if(copy.money!==s.money||copy.story!==s.story||copy.ending!==s.ending)throw Error('Backup')
                // Side jobs pick random places: every target must be reachable, and time can run out.
                for(const kind of Object.keys(sideDrives))for(let n=0;n<10;n++){
                    sideJob(kind)
                    for(const step of drive.steps)if(!open(...(step.take?driveTarget():spotOf(step.to))))throw Error(kind+' '+step.text)
                    drive.left=.01
                    ;[s.x,s.y]=places[9]
                    updateMissions(.02)
                    if(drive)throw Error('Time limit')
                }
                // Stopping beside a patrol costs a fine; hiding far away clears the stars.
                if(s.car)leaveCar()
                stars=1;s.money=95;velocity=0
                Object.assign(cops[0],{on:true,x:s.x+5,z:s.y,speed:0})
                for(let n=0;n<200&&stars;n++)updatePolice(.02)
                if(stars||s.money!==15)throw Error('Fine '+s.money)
                if(officer.off||!inside(officer.x,officer.z)||blocked(officer.x,officer.z))throw Error('Officer')
                stars=1;copDue=0 // The clock stands still here, so skip the wait for the patrol.
                for(let n=0;n<600&&stars;n++){
                    if(cops[0].on)Object.assign(cops[0],{x:s.x+100,z:s.y})
                    updatePolice(.02)
                }
                if(stars||s.money!==15)throw Error('Escape')
                // A building hides the player, open ground does not.
                const [bx,bz,bw,bd]=obstacles.reduce((a,b)=>Math.min(b[2],b[3])>Math.min(a[2],a[3])?b:a),was=[s.x,s.y]
                ;[s.x,s.y]=[bx,bz+bd+3]
                if(!sightBlocked(bx,bz-bd-9)||sightBlocked(s.x+1,s.y+4))throw Error('Line of sight')
                ;[s.x,s.y]=was
                // A fine keeps the timed delivery active and the player at the wheel.
                newGame()
                s.car=true;[s.x,s.y]=s.carAt
                startDrive(storyDrives[0],"story")
                updateMissions(.02)
                drive.left=21;stars=1;ride.side=3;ride.spin=.5
                busted();updateMissions(.1)
                if(!s.car||stars||ride.side||ride.spin||s.money!==3-80||drive?.step!==1||Math.abs(drive.left-20.9)>.001)throw Error('Interrupted delivery')
                ;[s.x,s.y]=driveTarget()
                updateMissions(.02)
                if(drive||s.story!==1||s.money!==3-80+storyDrives[0].pay)throw Error('Delivery after fine')
                // During the escape objective, a fine grants a head start, never a free pass.
                s.story=4
                startDrive(storyDrives[s.story],"story")
                nextStep()
                busted()
                for(let i=0;i<80;i++)updateMissions(.1)
                if(stars||drive?.step!==1||s.money!==3-80+storyDrives[0].pay-250)throw Error('Chase grace period')
                for(let i=0;i<12;i++)updateMissions(.1)
                if(stars!==2||drive?.step!==1||s.money!==3-80+storyDrives[0].pay-250)throw Error('Chase restart')
                clearPolice();updateMissions(.02)
                if(drive?.step!==2)throw Error('Escape after fine')
                newGame()
                // Higher wanted levels also keep an active job and its vehicle.
                for(const level of [2,3]){
                    s.car=true;[s.x,s.y]=s.carAt
                    startDrive(storyDrives[0],"story")
                    updateMissions(.02)
                    const job=drive, balance=s.money
                    stars=level;busted();updateMissions(.1)
                    if(s.jail||stars||!s.car||!job||drive!==job||s.money!==balance-economy.fines[level-1])throw Error('Jailed on a job')
                    newGame()
                }
                // Police charge the full fine even with an empty wallet or debt.
                for (const [balance,wanted,expected] of [[0,1,-80],[-10,2,-260],[3,3,-597]]) {
                    s.money=balance;stars=wanted
                    Object.assign(cops[0],{on:true,x:s.x+5,z:s.y,speed:0})
                    busted()
                    if(s.money!==expected||JSON.parse(localStorage.hiiu1).money!==expected)throw Error('Debt')
                    if(validateAlbum({version:1,game:{...s}}).money!==expected)throw Error('Debt backup')
                }
                if(s.jail!==65||clockText(Math.ceil(s.jail))!=='1:05')throw Error('Three-star timer')
                hudClick(1400,40)
                if(phone)throw Error('Phone available from prison')
                // Two or more stars also lead to prison. Bail, time and the saw all open the cell.
                const openGate=[jailhouse[0],jailhouse[1]+20]
                if(!(s.jail>0)||dist(...myCell)>1)throw Error('Not in the cell')
                if(validateAlbum({version:1,game:{...s}}).jail!==Math.floor(s.jail))throw Error('Jail backup')
                s.money=bail-1;jailKey('1',{})
                if(!s.jail)throw Error('Bail without money')
                s.money=bail+4;jailKey('1',{})
                if(s.jail||s.money!==4||dist(...openGate)>1||!open(s.x,s.y))throw Error('Bail')
                go(...places[0])
                if(!route.length)throw Error('No way home from prison')
                route=[]
                sendToJail(2)
                for(let n=0;n<900&&s.jail;n++)updatePrison(.1)
                if(s.jail||stars||dist(...openGate)>1)throw Error('Sentence')
                // The sentence and sawing can finish on the same frame.
                sendToJail(2);s.jail=.01;prison.saw=6;keys={e:true}
                updatePrison(.02);keys={}
                if(s.jail||s.escape||stars||dist(...openGate)>1)throw Error('Served sentence treated as escape')
                sendToJail(2);keys={e:true}
                for(let n=0;n<80&&s.jail;n++)updatePrison(.1)
                keys={}
                if(s.jail||stars!==2)throw Error('Escape from prison')
                // Guards that look elsewhere from a far corner do not notice anyone.
                const away=()=>prison.guards.forEach(g=>{
                    resetGuard(g);g.wait=99
                    g.p.g.position.set(jailhouse[0]-20,g.p.g.position.y,jailhouse[1]-5);g.p.g.rotation.y=-Math.PI/2
                })
                // Walk out through the cage and the gate, whose lock has to be picked first.
                clearPolice();s.foot=true;s.car=false;yaw=camYaw=Math.PI;keys={w:true};away()
                for(let n=0;n<600&&s.y<openGate[1];n++)update(.02)
                if(s.y>jailhouse[1]+17||!atPrisonGate())throw Error('Locked gate '+s.y)
                keys={e:true};velocity=0
                for(let n=0;n<30;n++)updatePrison(.1)
                keys={w:true}
                if(!s.escape||s.jail||prison.alarm>clock)throw Error('Unseen player was noticed')
                for(let n=0;n<1500&&s.y<openGate[1];n++)update(.02)
                keys={};velocity=0
                if(s.y<openGate[1])throw Error('Stuck in the yard '+s.x+','+s.y)
                // Outside the alarm calls the patrols, and hiding does not count at first.
                updatePrison(.02)
                if(stars!==3||!s.escape)throw Error('No alarm outside the prison')
                calm=99;updatePrison(.02);updatePolice(.02)
                if(stars!==3)throw Error('Escape forgiven at once')
                // The rest of the sentence survives a backup, and a loaded fugitive is still wanted.
                for(const [escape,kept] of [[41,41],[undefined,0],['x',0],[-3,0],[400,0]])
                    if(validateAlbum({version:1,game:{...s,escape}}).escape!==kept)throw Error('Escape backup '+escape)
                clearPolice();restorePrison();updatePrison(.02)
                if(stars!==3)throw Error('Loading a save ends the chase')
                clearPolice();updatePrison(.02)
                if(s.escape||stars)throw Error('The chase never ends')
                // A guard who sees the fugitive raises the alarm, locks the gate and brings him back for longer.
                const breakOut=()=>{sendToJail(2);prison.saw=6;keys={e:true};updatePrison(.05);keys={}}
                breakOut();away()
                const [watch]=prison.guards,left=s.escape
                ;[s.x,s.y]=[jailhouse[0],jailhouse[1]+12];velocity=0
                watch.p.g.position.set(s.x+6,watch.p.g.position.y,s.y);watch.p.g.rotation.y=Math.PI/2
                updatePrison(.05)
                if(watch.wary)throw Error('A guard sees behind his back')
                watch.p.g.rotation.y=-Math.PI/2
                let warned=0,fell=false
                for(let n=0;n<200&&!s.jail;n++){
                    clock+=.05;updatePrison(.05);stepHeroFall(.05)
                    if(watch.aim)warned++
                    if(heroControlsLocked())fell=true
                    if(!s.jail&&prison.alarm>clock&&prison.gate[2]<0)throw Error('Gate open during the alarm')
                }
                if(warned<18||!fell)throw Error('Stun gun '+warned+' '+fell)
                if(s.jail!==left+15||s.escape||stars||dist(...myCell)>1||heroControlsLocked())throw Error('Not caught '+s.jail)
                // Crates between them hide the player.
                breakOut();away()
                ;[s.x,s.y]=[jailhouse[0]+6.5,jailhouse[1]+5.5]
                watch.p.g.position.set(s.x,watch.p.g.position.y,jailhouse[1]);watch.p.g.rotation.y=0
                for(let n=0;n<20;n++){watch.p.g.rotation.y=0;updatePrison(.05)}
                if(watch.wary||prison.alarm>clock||s.jail)throw Error('Seen through the crates')
                // Someone who served the time or paid may walk away, also past the guards.
                for(const free of [()=>{s.jail=.01;updatePrison(.05)},()=>{s.money=bail;jailKey('1',{})}]){
                    clearPolice();sendToJail(2);free();updatePrison(.05)
                    ;[s.x,s.y]=[watch.p.g.position.x+2,watch.p.g.position.z]
                    for(let n=0;n<40;n++)updatePrison(.05)
                    if(s.jail||stars||s.escape||watch.wary||prison.alarm>clock)throw Error('Released player hunted')
                }
                ;[s.x,s.y]=openGate
                // Older backups may be on the new church site or the dry coastal road.
                for(const [x,y] of [[925,432],[376,357.6]]){
                    const restored=validateAlbum({version:1,game:{...s,map:undefined,x,y,money:147,story:3,gems:[10,11]}})
                    if(blocked(restored.x,restored.y)||Math.hypot(restored.x-worldAt(x,y)[0],restored.y-worldAt(x,y)[1])>30||restored.money!==147||restored.story!==3||restored.gems.join()!=='10,11')throw Error('Old save position')
                }
                let seaRejected=false
                try{validateAlbum({version:1,game:{...s,x:1,y:1}})}catch{seaRejected=true}
                if(!seaRejected)throw Error('Sea save')
                for(const [text,width,size,weight] of [['W'.repeat(24)+'|',PANEL-124,18,500],['Rudolf Tobiase majamuuseum',PANEL-44,25,800],['Kõpu',PANEL-44,25,800]]){
                    const fitted=mapLabelSize(text,width,size,weight)
                    ctx.font=weight+' '+fitted+'px '+uiFont
                    if(fitted<=0||ctx.measureText(text).width>width||(text==='Kõpu'&&fitted!==size))throw Error('Map label '+text)
                }
                // Every place on the map can be found, reached and measured.
                for(const p of atlas()){
                    finder.text=p.name
                    if(!results().some(q=>q.name===p.name))throw Error('Search '+p.name)
                    [s.x,s.y]=[754,270]
                    routeTo(p)
                    const trip=directions()
                    if(trip&&Math.abs(trip.steps.reduce((sum,[length])=>sum+length,0)-trip.total)>.0001)throw Error('Missing turn distance '+p.name)
                    if(!(directions()?.total>0)&&dist(...p.at)>8)throw Error('Directions '+p.name)
                }
                // In the shortest HUD panel, the first route instruction must still be visible.
                {
                    const ristna=atlas().find(p=>p.name==='Ristna')
                    pickPlace(ristna,false); routeTo(ristna)
                    const first=directions().steps[0][1], labels=[], fill=ctx.fillText
                    ctx.fillText=function(text,...args){labels.push(text);return fill.call(this,text,...args)}
                    try{placeCard(ristna,22,134,328,680)}finally{ctx.fillText=fill}
                    if(!labels.includes(first))throw Error('Directions clipped with 125% HUD: '+labels.join(', '))
                }
                finder.text='';waypoint=gps=finder.goal=finder.pick=null
                for(const [i,road] of smoothRoads.entries())if(i>4)for(const [x,z] of road)
                    if(!open(x,z))throw Error('New road '+i+' '+x+','+z)
                // Map clicks land where they are drawn at any zoom, and the way is found.
                Object.assign(view,{zoom:3,x:700,y:300})
                const {k,cx,cy}=mapFrame(),[u,v]=toLand(cx+(754-700)*k,cy+(258-300)*k)
                if(Math.hypot(u-754,v-258)>.01)throw Error('Map')
                view.zoom=1;moveView(0,0)
                setWaypoint(...worldAt(210,398))
                if(!gps?.path.length)throw Error('GPS')
                newGame()
                if(myCar.userData.look[1]!=='036 HIU'||s.story||waypoint)throw Error('New game')
                for(const occupied of [true,false]){
                    s.car=occupied;showDrivers()
                    if(myCar.userData.driver.visible!==occupied||myCar.userData.driver.parent!==myCar.userData.shell)throw Error('BMW driver')
                    if(parked.some(c=>c.userData.driver?.visible)||traffic.some(t=>!t.car.userData.driver?.visible))throw Error('Driver in wrong car')
                }
                if(classicMode)throw Error('Expected open world')
                {
                    // Every car kind has a seat: the head stays under the roof and the hands reach the rim.
                    const own=myCar,look=s.carLook,at=s.carAt
                    for(const kind of Object.keys(carBodies)){
                        if(!carBodies[kind].at||['z3','superb','vito'].includes(kind))continue
                        myCar=blenderCar(0,'ISTE',kind);[s.x,s.y]=at;s.car=true;s.foot=false;steerNow=.3
                        placeCar(myCar,...at,.016)
                        for(let i=0;i<9;i++)animatePlayer(.05)
                        const v=new T.Vector3(),seat=myCar.userData.seat;heroHead.getWorldPosition(v)
                        const gap=myCar.userData.size.roof-(v.y-myCar.position.y)
                        if(!avatar.visible||gap<.12||gap>.5)throw Error('Head in '+kind+' '+gap)
                        for(const {f,fore} of hero.userData.limbs){
                            const a=(f>0?.25:pi-.25)+wheelTurn(),up=seat.rim*sin(a),hand=new T.Vector3(0,-.3,0)
                            myCar.worldToLocal(fore.localToWorld(hand))
                            const off=Math.hypot(hand.x-seat.x-seat.rim*cos(a),hand.y-seat.wheel[0]-up*cos(seat.tilt),hand.z-seat.wheel[1]-up*sin(seat.tilt))
                            if(off>.06)throw Error('Hand off the wheel in '+kind+' '+off)
                        }
                        scene.remove(myCar)
                    }
                    myCar=own;s.carLook=look;s.carAt=at;steerNow=0
                    // Getting in is shown, but never makes the player wait. Getting out ends standing.
                    s.car=false;s.foot=true;[s.x,s.y]=[at[0]+3,at[1]]
                    takeCar({car:myCar,x:at[0],z:at[1],kind:'own'})
                    if(!s.car||!boarding.path)throw Error('Getting in')
                    velocity=3;animatePlayer(.016)
                    if(boarding.path)throw Error('Driving off waits for the door')
                    velocity=0;leaveCar()
                    for(let i=0;i<40;i++)animatePlayer(.02)
                    if(boarding.out||!s.foot||Math.abs(hero.position.x)>.01||hero.position.y>.1)throw Error('Getting out')
                }
                s.foot=true
                const funds=s.money
                let verge, cycleStop
                const helped=funds+10*economy.jobs.roadside
                for(let i=0;i<10;i++){
                    islandKey('v')
                    const [x,z]=waypoint
                    go(x,z)
                    if(i===2)cycleStop=[x,z]
                    if(i===3)verge=[x,z]
                    if(!route.length)throw Error('No route to repair '+i)
                    route=[];s.x=x;s.y=z;keys.e=true;roadside.fix();solveBench()
                    for(let j=0;j<30;j++)roadside.tick(.1)
                    if(s.repairs!==i+1||s.money!==funds+economy.jobs.roadside*(i+1))throw Error('Repair '+i)
                    keys={};roadside.tick(9)
                }
                ;[s.x,s.y]=cycleStop
                if(!roadside.nearCyclist())throw Error('Missing cyclist')
                roadside.pumpTyre()
                if(roadside.nearCyclist()||workPanel||s.money!==helped||banner.top!=='Rehv täis')throw Error('Tyre repair')
                ;[s.x,s.y]=verge
                roadside.tick(.02)
                if(!roadside.nearStray())throw Error('Missing sheep')
                roadside.reportStray()
                if(roadside.nearStray()||workPanel||s.money!==helped||banner.top!=='Kadunud lammas leitud')throw Error('Sheep call')
                s.foot=false;s.car=true
                // Both the J key and phone workshop must use the marked garage bays.
                const shopApp=()=>{
                    phone=true
                    const [u,v]=appSpot(phoneApps().findIndex(([key])=>key==='j'))
                    if(!phoneClick(u+24,v+24)||phone)throw Error('Workshop app')
                }
                ;[s.x,s.y]=places[2];velocity=ride.side=ride.air=0;route=[]
                islandKey('j');shopApp()
                if(s.tune||s.money!==helped)throw Error('Tuned outside garage')
                const bay=atlas().find(p=>p.name==='Pompsude garaaž')
                if(!bay || blocked(...bay.at))throw Error('Garage inaccessible')
                ;[s.x,s.y]=bay.at;velocity=0
                islandKey('j')
                if(workshop.open||bmwOpen)throw Error('Workshop opened outside the door')
                // The car drives in through the doorway and back out without a scratch.
                const driveIn=(key,done)=>{for(let i=0;i<900&&!done();i++){keys={[key]:Math.abs(velocity)<3};update(1/60)}
                    keys={};velocity=ride.side=0;route=[]}
                const dented=carDamage();yaw=camYaw=0
                driveIn('w',()=>s.y<garageRoom.z+.5)
                if(!inGarage()||carDamage()!==dented)throw Error('Could not drive into the garage')
                driveIn('s',()=>s.y>garageRoom.z+9)
                if(inGarage()||carDamage()!==dented)throw Error('Could not reverse out of the garage')
                // The whole room counts as inside, and a car at full speed does not get through its walls.
                if(!inGarage(garageRoom.x+7,garageRoom.z))throw Error('Right half of the garage')
                for(const hz of [30,60])for(const speed of [28,70])for(const [dx,dz,heading] of [[3,-14,Math.PI],[-16,0,Math.PI/2],[3,14,0]]){
                    ;[s.x,s.y]=[garageRoom.x+dx,garageRoom.z+dz];yaw=camYaw=heading;s.damage={}
                    velocity=speed;keys={w:true};for(let i=0;i<hz&&velocity>0;i++)update(1/hz)
                    keys={};velocity=ride.side=0
                    const u=Math.abs(s.x-garageRoom.x),v=Math.abs(s.y-garageRoom.z),where=' '+[hz,speed,dx,dz,u,v]
                    if(u<8&&v<4)throw Error('Drove through the garage wall'+where)
                    if(u>13||v>9)throw Error('Never reached the garage wall'+where)
                }
                s.damage={}
                ;[s.x,s.y]=[garageRoom.x-3.1,garageRoom.z];velocity=3
                islandKey('j');velocity=0
                if(s.tune||s.money!==helped)throw Error('Tuned while moving')
                s.money=90000;shopApp()
                if(!workshop.open||!bmwOpen||s.money!==90000)throw Error('Workshop app in garage')
                for(let i=0;i<5;i++)bmwAction('enter')
                if(s.tune!==4||s.money!==90000-economy.tune.reduce((a,b)=>a+b))throw Error('Upgrade limit')
                {
                    // Every part can be bought once, only for this car, and changes how it drives.
                    let cash=s.money
                    const before={...tuning},plate=myCar.userData.look[1],sum=a=>a.reduce((x,y)=>x+y)
                    for(const row of workshopRows.slice(1)){
                        bmwAction('arrowdown')
                        if(row.levels){for(let i=0;i<5;i++)bmwAction('enter');cash-=sum(economy.parts[row.id])}
                        else{
                            bmwAction('arrowright')
                            if(s.money!==cash)throw Error('Paid for trying '+row.id)
                            bmwAction('enter');bmwAction('enter');cash-=economy.parts[row.id]
                        }
                        drawBMW()
                        if(s.money!==cash||!s.builds[plate][row.id])throw Error('Part '+row.id+' '+s.money+' '+cash)
                    }
                    // An unpaid choice is gone after closing.
                    bmwAction('arrowleft');bmwAction('escape')
                    if(workshop.open||bmwOpen||s.builds[plate].paint!==1)throw Error('Workshop close')
                    showDrivers();fitParts()
                    const u=myCar.userData
                    if(!u.drop||!u.wing||u.rims!=='five'||u.paint.color.getHex()!==paints[1][1]||u.panes[0].material===clearGlass)throw Error('Look of the car')
                    if(parked.some(c=>c.userData.wing))throw Error('Parts on another car')
                    if(!(tuning.grip>1&&tuning.brake>1&&tuning.mass<1&&tuning.soft<1&&tuning.power>1))throw Error('Parts do nothing')
                    if(JSON.stringify(savedBuilds(JSON.parse(JSON.stringify(s.builds))))!==JSON.stringify(s.builds))throw Error('Saved parts')
                    const best=Object.fromEntries(workshopRows.slice(1).map(({id,levels,choices})=>[id,levels||choices.length-1])), more=Object.fromEntries(Object.entries(best).map(([id,v])=>[id,v+1]));
                    if(JSON.stringify(savedBuilds({best,more}))!==JSON.stringify({best,more:{}}))throw Error('Part levels in saves');
                    if(JSON.stringify(savedBuilds({a:{tyres:9,wing:'x',low:2},b:3}))!=='{"a":{"low":2}}'||JSON.stringify(savedBuilds())!=='{}')throw Error('Broken parts')
                    s.builds={};showDrivers();fitParts()
                    if(u.drop||u.wing||u.panes[0].material!==clearGlass||tuning.grip!==1)throw Error('Factory car')
                    s.money=20000
                }
                s.car=false
                // Vehicle bodies use oriented outlines, not a circle around the centre.
                const ownHull=vehicleFootprint(myCar,754,270,0)
                const van=findPlate('612 KAU')
                const vanNose=vehicleFootprint(van,754,265.45,0)
                const nose=vehicleContact(ownHull,vanNose)
                if(!nose||nose.nz<.99||nose.depth<=0)throw Error('Van nose overlap missed')
                if(vehicleContact(ownHull,vehicleFootprint(van,756.27,270,0)))throw Error('False hit next to the van')
                const turnVan=vehicleContact(ownHull,vehicleFootprint(van,756.27,270,pi/2))
                if(!turnVan||turnVan.nx>-.99)throw Error('Rotated van not detected')
                const separated={...ownHull,x:ownHull.x+turnVan.nx*(turnVan.depth+.025),z:ownHull.z+turnVan.nz*(turnVan.depth+.025)}
                if(vehicleContact(separated,vehicleFootprint(van,756.27,270,pi/2)))throw Error('Vehicle separation left an overlap')
                // No building or parked car stands on the asphalt.
                for(const [x,z,w,d] of obstacles)for(const a of [-1,0,1])for(const b of [-1,0,1])
                    if(offRoad(x+a*w,z+b*d)<3)throw Error('On the road: '+x+' '+z)
                // Jumping lifts the player and lands again.
                s.foot=true;[s.x,s.y]=[754,270];keys={}
                jump()
                let high=0
                for(let i=0;i<80;i++){updateHop(.02);high=Math.max(high,hop)}
                if(high<.6||hop)throw Error('Jump '+high)
                // Walk in through the shop door and buy something.
                ;[s.x,s.y]=shop.at(0,8)
                go(...shop.at(0,3))
                for(let i=0;i<600&&route.length;i++)update(.03)
                if(!inShop()||!shopUse())throw Error('Shop door '+s.x+' '+s.y)
                s.money=5;shopKey('3')
                if(s.money!==1||s.ammo!==10)throw Error('Shop')
                shopKey('3')
                if(s.money!==1)throw Error('Credit')
                shopKey('e')
                ;[s.x,s.y]=[shop.x,shop.z]
                go(...places[0])
                for(let i=0;i<600&&route.length;i++)update(.03)
                if(dist(...places[0])>.1)throw Error('GPS through Selver doorway')
                for(const goal of [sights[3].at,sights[4].at,...parked.map(c=>[c.position.x,c.position.z])]){
                    go(...goal)
                    if(!route.length||!open(...route[0])||Math.hypot(route[0][0]-goal[0],route[0][1]-goal[1])>=6)
                        throw Error('GPS approach '+goal)
                }
                setWaypoint(...dealer)
                if(route.length||!gps?.path.length)throw Error('Retarget')
                waypoint=gps=null
                // Every gadget and place can be reached; a potato stalls the patrol.
                for(const {at} of [...Object.values(gadgets),...sights]){
                    ;[s.x,s.y]=[at[0],at[1]+9]
                    if(!inside(...at)||offRoad(...at)<5)throw Error('Place '+at)
                }
                for(const {at} of Object.values(gadgets)){;[s.x,s.y]=at;updateGadgets(.02)}
                if(s.arms.length!==3)throw Error('Gadgets')
                ;[s.x,s.y]=[754,270];camYaw=0;armed='potato'
                Object.assign(cops[0],{on:true,stall:0});cops[0].car.position.set(754,ground(754,262),262)
                fireGadget()
                for(let i=0;i<60;i++)updateGadgets(.02)
                if(!(cops[0].stall>clock))throw Error('Potato')
                clearPolice();armed=null
                // A punch makes a bystander stumble, never the officer.
                const one=people.find(p=>p!==officer&&!p.off)
                // They live 65 m away and are only drawn up close, whichever frame came last.
                camYaw=0;one.g.visible=true;one.g.position.set(s.x,0,s.y-1);clock+=1;punch()
                if(!one.push||!stars)throw Error('Punch')
                clearPolice();one.push=null
                {
                    const [far,near]=people.filter(p=>p!==officer&&p!==rider3&&!p.off)
                    const before=[far,near].map(p=>[p.g.position.clone(),p.g.scale.clone(),p.ouch,p.g.visible])
                    const start=new T.Vector3(754,ground(754,270)+1.3,270),end=start.clone()
                    end.z-=4.6
                    const oldOfficer=officer.g.position.clone(),wasOff=officer.off
                    const trace=()=>traceAction(start,end,.05,true)?.person
                    try{
                        for(const [p,z] of [[far,267],[near,269]])p.g.position.set(754,ground(754,z),z)
                        far.g.visible=near.g.visible=true
                        if(trace()!==near)throw Error('Nearest toy hit')
                        near.g.visible=false
                        if(trace()!==far)throw Error('Invisible target')
                        near.g.visible=true
                        officer.off=false;officer.g.position.set(754,start.y-1.3,269.5)
                        if(trace()!==near||traceAction(start,end,.13,false)?.person!==near)throw Error('Officer targeted')
                        const toy={kind:'water',m:new T.Group()}
                        toy.m.scale.setScalar(.05);toy.m.position.copy(end)
                        if(!shotHits(toy,start)||near.ouch!==clock+2.5)throw Error('Swept water')
                        near.g.scale.setScalar(.55)
                        if(trace()!==far)throw Error('Toy above small person')
                        near.g.scale.setScalar(1)
                        obstacles.push([754,269.5,.4,.01])
                        try{
                            if(trace()||traceAction(start,end,.13,false)?.person)throw Error('Hit through thin wall')
                        }finally{obstacles.pop()}
                        start.y=end.y=ground(754,270)+2.4
                        if(trace())throw Error('Toy above heads')
                    }finally{
                        officer.g.position.copy(oldOfficer);officer.off=wasOff
                        ;[far,near].forEach((p,i)=>{p.g.position.copy(before[i][0]);p.g.scale.copy(before[i][1]);p.ouch=before[i][2];p.g.visible=before[i][3]})
                    }
                }
                // New Game must return a borrowed BMW without blocking the red car.
                newGame()
                const green=findPlate('325 KRD')
                takeCar({car:green,x:green.position.x,z:green.position.z,kind:'parked'})
                newGame()
                if(blocked(...s.carAt)||green.position.x!==767.5||green.position.z!==247.9)throw Error('Overlapping cars')
                const original=parked.map(c=>[c,c.position.x,c.position.z])
                // Each vehicle drives off and is saved with its kind.
                for(const kind of Object.keys(fleet)){
                    const car=parked.find(c=>c.userData.look[2]===kind)
                    s.foot=true;[s.x,s.y]=[car.position.x,car.position.z]
                    // Enter before the next render clears the previous car's jump.
                    steerNow=1;ride.air=.4;ride.vy=2;ride.side=3;ride.spin=.2
                    takeCar({car,x:s.x,z:s.y,kind:'parked'})
                    if(s.carLook[2]!==kind||!s.car)throw Error('Vehicle '+kind)
                    if(velocity||steerNow||ride.air||ride.vy||ride.side||ride.spin)throw Error('Inherited motion '+kind)
                    for(let i=0;i<150;i++)driveCar(0,1,.02)
                    if(velocity<6)throw Error('Slow '+kind+' '+velocity)
                    if(kind==='moto'){
                        const saved={x:s.x,y:s.y,tune:s.tune},cash=s.money
                        ;[s.x,s.y]=[garageRoom.x-3.1,garageRoom.z];s.tune=0;s.money=1000;velocity=0
                        islandKey('j')
                        if(s.money!==1000)throw Error('Car upgrade charged on a bike')
                        ;[s.x,s.y]=carStart
                        s.money=cash;s.tune=4
                        for(const shift of [false,true]){
                            velocity=0;keys={shift}
                            for(let i=0;i<180;i++)driveCar(0,1,1/180)
                            if(velocity*3.6>20)throw Error('Motorcycle launch')
                            for(let i=0;i<2000;i++)driveCar(0,1,.02)
                            const limit=125 // Shift adds nothing.
                            if(Math.abs(velocity*3.6-limit)>1)throw Error('Motorcycle top speed')
                        }
                        Object.assign(s,saved)
                    }
                    velocity=8;keys={' ':true,shift:true}
                    // Some of these cars stand on grass, where stopping takes about twice as long as on asphalt.
                    for(let i=0;i<200;i++)driveCar(0,1,.02)
                    if(velocity!==0)throw Error('Throttle overrode handbrake '+kind)
                    keys={shift:true};driveCar(0,1,.02)
                    if(velocity<=0)throw Error('Handbrake release '+kind)
                    velocity=12;keys={}
                    for(let i=0;i<220;i++)driveCar(0,-1,.02)
                    if(velocity>=-1)throw Error('Reverse '+kind)
                    const heading=yaw
                    for(let i=0;i<25;i++)driveCar(1,-1,.02)
                    if(yaw>=heading)throw Error('Reverse steering '+kind)
                    keys={' ':true}
                    for(let i=0;i<200;i++)driveCar(0,-1,.02)
                    if(velocity!==0)throw Error('Brake '+kind)
                    keys={};steerNow=ride.side=ride.spin=0
                    velocity=0;leaveCar();clearPolice()
                }
                // Returning a traffic car must also cancel the delayed replacement.
                const slot=traffic[0],borrowed=slot.car
                takeCar({car:borrowed,x:borrowed.position.x,z:borrowed.position.z,kind:'traffic',extra:slot})
                if(!pendingTraffic.has(slot))throw Error('Missing replacement')
                if(pendingTraffic.get(slot)!==clock+25)throw Error('Traffic must use game time')
                // The driver gets out on the left, runs off the road and later leaves. He is nobody's target.
                {
                    const p=robbed.g?.position,a=-borrowed.rotation.y,crowd=people.length
                    if(!robbed.on||!robbed.g.visible||people.includes(robbed))throw Error('Driver vanished')
                    if(Math.abs((p.x-borrowed.position.x)*cos(a)+(p.z-borrowed.position.z)*sin(a))>2)throw Error('Driver beside the car')
                    for(let i=0;i<300;i++){clock+=.02;updateRobbed(.02)}
                    if(!robbed.on||robbed.mood!=='angry'||offRoad(p.x,p.z)<3||people.length!==crowd)throw Error('Driver on the road')
                }
                newGame()
                if(pendingTraffic.size||traffic.length!==3+roamers.length||traffic[0].car!==borrowed)throw Error('Traffic reset')
                if(robbed.on||robbed.g.visible)throw Error('Driver after a new game')
                if(parked.length!==original.length||original.some(([c,x,z])=>!parked.includes(c)||c.position.x!==x||c.position.z!==z))throw Error('Parking reset')
                // Full gas in a bend slides and scores, steering against it recovers, and straight driving stays straight.
                ;[s.x,s.y]=[754,270];s.car=true;yaw=0;keys={}
                Object.assign(ride,{air:0,side:0,spin:0,points:0,held:0});s.drift=0;velocity=18
                for(let i=0;i<150;i++)driveCar(0,1,.02)
                if(yaw||ride.side)throw Error('Straight '+yaw)
                velocity=18
                // The handbrake starts the slide and the throttle holds it.
                keys={' ':true}
                for(let i=0;i<40;i++)driveCar(1,1,.02)
                keys={}
                for(let i=0;i<50;i++)driveCar(1,1,.02)
                if(ride.side>-2.4||ride.points<100)throw Error('Slide '+ride.side+' '+ride.points)
                if(Math.abs(ride.side)>25||yaw>6.3)throw Error('Spin '+ride.side+' '+yaw)
                keys={}
                for(let i=0;i<30;i++)driveCar(-1,0,.02)
                for(let i=0;i<100;i++)driveCar(0,0,.02)
                if(Math.abs(ride.side)>.3||ride.points||!s.drift)throw Error('Recover '+ride.side)
                newGame()
                // The opening scene can be skipped and leaves the story running.
                ;{const spot=giverSpot(),plan=storyDrives[0];[s.x,s.y]=spot;startStory();openMission(spot,plan);introCamera(1);skipIntro()}
                if(intro||!drive)throw Error('Opening')
                newGame()
                if(s.tune||s.repairs||s.arms.length||s.ammo)throw Error('Reset')
                // Driving to the dealer leaves the car in front of the shop camera.
                ;[s.x,s.y]=s.carAt
                toggleCar()
                scooterKey('o')
                if(route.length||!waypoint)throw Error('Dealer key must show the way, not drive')
                go(...dealer)
                for(let n=0;route.length&&n<500;n++)update(.03)
                if(!s.car||dist(...dealer)>.01)throw Error('Drive to dealer')
                toggleCar()
                scooterKey('o')
                updateCars(.03)
                if(!shopping||myCar.visible)throw Error('Car blocking scooter preview')
                scooterKey('escape')
                updateCars(.03)
                if(!myCar.visible||nearCar()?.car!==myCar)throw Error('Missing car after shopping')
                newGame()
                scooterKey('o')
                if(!waypoint||!gps?.path.length)throw Error('Dealer GPS')
                go(...dealer)
                for(let n=0;route.length&&n<500;n++)update(.03)
                scooterKey('o')
                if(!shopping)throw Error('Dealer unreachable')
                s.money=0
                scooterKey('enter')
                if(!shopping||s.garage.length)throw Error('Free scooter')
                s.money=10000
                for(const spec of scooters){
                    selection=spec.style
                    const before=s.money
                    scooterKey('enter')
                    if(ridingScooter()!==spec||s.money!==before-spec.price)throw Error(spec.name)
                    scooterKey('o')
                    scooterKey('enter')
                    if(s.money!==before-spec.price)throw Error('Duplicate charge')
                    scooterKey('o')
                }
                scooterKey('escape')
                if(driveSave(s).garage.length!==5||driveSave(s).chosen!==4)throw Error('Garage backup')
                s.stage=3;keys={w:true,shift:true};yaw=Math.PI
                for(let i=0;i<20;i++)update(.03)
                if(velocity<5||s.power)throw Error('Scooter throttle or dynamo')
                keys={' ':true}
                for(let i=0;i<20;i++)update(.03)
                if(velocity)throw Error('Scooter brake')
                keys={s:true,d:true}
                const beforeTurn=yaw
                for(let i=0;i<12;i++)update(.03)
                if(velocity>=0||yaw>=beforeTurn)throw Error('Scooter reverse')
                keys={};scooterKey('l');scooterKey('l')
                if(!ridingScooter())throw Error('Recall')
                newGame()
                if(s.garage.length||s.scooter)throw Error('Garage reset')
                s=real;s.carLook=null;s.x=754;s.y=270
            }""")
        result = page.evaluate("""() => {
            const visit=i=>{
                go(...places[i])
                let n=0
                while(route.length&&n++<6000)update(.03)
                if(nearest()!==i||n>=6000) throw Error("failed "+i+" "+s.x+" "+s.y)
                act()
            }
            for(let i of [0,1,2,4,8,5,9,3])visit(i)
            if(!s.ride)throw Error('horse')
            visit(6);visit(7);visit(0)
            return s
        }""")
        if "disable" not in mode:
            assert len(result["gems"]) >= 5
        if "disable" not in mode:
            page.evaluate("""() => {
                const real=structuredClone(s),stop=text=>{throw Error('Craft '+text)}
                const press=k=>onkeydown({key:k,repeat:false,preventDefault(){}})
                const sim=(sec,held={},each)=>{for(let i=0;i<sec*60&&craft;i++){keys={...held,...each?.()};update(1/60);if(craft)craftTick(1/60)}keys={}}
                const board=one=>{s.car=s.ride=s.scooter=false;s.foot=true;[s.x,s.y]=footing(one.x,one.z,11);press('g');if(craft!==one)stop('board '+one.kind)}
                const plane=crafts[0]
                if(crafts.length!==4)stop('count')
                // This draw used to put a bottle between a Ristna building and the sea.
                const random=Math.random
                let seed=3481316843
                try {
                    Math.random=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296)
                    // The reusable bottle mechanic remains in the phone jobs.
                    // Preserve the original six-item regression fixture at Ristna.
                    startDrive({title:'Ristna',steps:[{to:8,bottles:6}]},'side')
                } finally { Math.random=random }
                const placed=bottles.filter(b=>b.visible)
                if(placed.length!==6||placed.some(b=>!routePart(spotOf(8),[b.position.x,b.position.z],false)))stop('Ristna bottle route')
                failDrive('')
                // Holding W alone must take off before the runway ends.
                board(plane)
                press('p');press('5')
                if(phone || drive?.title!==sideDrives.dog.title)stop('phone app shortcut')
                press('p');press('1')
                if(drive || phone)stop('cancel phone job')
                press('y')
                if(prefs.weather!==1)stop('rain control')
                press('y');press('y')
                sim(6,{w:true})
                if(craft!==plane||!craft.air)stop('take-off')
                // It gathers speed slowly: far from cruising after 6 s, and over the first 30 m of runway.
                if(craft.speed>25||craft.x<835)stop('sudden take-off')
                sim(6,{w:true,' ':true})
                if(craft!==plane||craft.alt<25)stop('climb')
                press('f1');craftTick(0)
                const eye=camera.position.clone(),altitude=craft.alt
                press(',')
                if(!optionsPanel.open)stop('pause')
                press('3')
                const control=optionsPanel.querySelector('[data-option="distance"] input')
                if(!control)stop('camera distance slider')
                const previous=control.value
                control.value=control.min;control.dispatchEvent(new Event('input'))
                control.value=previous;control.dispatchEvent(new Event('input'))
                if(eye.distanceTo(camera.position)>.001||craft.alt!==altitude)stop('moved camera on pause')
                press('Escape');press('f1')
                if(optionsPanel.open||firstPerson)stop('resume')
                save()
                const kept=JSON.parse(localStorage.hiiu1)
                if(!dryGround(kept.x,kept.y)||blocked(kept.x,kept.y))stop('saved in the air')
                stars=3;sim(16,{},()=>({a:craft.roll>-.8})) // A held key now rolls: bank into the turn, then let go.
                if(stars||craft!==plane)stop('police in the air')
                // Land from the sea, then stop on the runway and step out.
                Object.assign(craft,{x:1000,z:246,heading:-pi/2,alt:45,speed:28,pitch:0,roll:0,vy:0,throttle:.4})
                for(let i=0;i<3000&&craft?.air;i++){
                    const far=craft.x-852,want=Math.max(.3,far*.36),over=craft.alt-ground(craft.x,craft.z)
                    sim(1/60,{shift:over>want+1,' ':over<want-1,w:craft.speed<17,s:craft.speed>18.5||far<3})
                }
                if(craft!==plane)stop('landing')
                sim(3,{},()=>({s:craft.speed>.5}));press('g')
                if(craft||!s.foot||blocked(s.x,s.y))stop('step out')
                // Mail: a parcel in the ring pays, a miss does not.
                sendHome(plane);board(plane);press('e')
                if(errand?.kind!=='mail'||errand.stops.length!==3)stop('mail')
                Object.assign(craft,{air:9,alt:60,speed:25})
                for(const step of [0,1,2]){
                    const [x,z]=errand.stops[step].at,before=s.money
                    Object.assign(craft,{x:x+60,z,alt:60});press('e');errand.fall.u=errand.fall.v=0
                    for(let i=0;i<900&&errand.fall;i++)updateErrand(1/60)
                    if(errand.step!==step||s.money!==before)stop('missed parcel')
                    Object.assign(craft,{x,z});press('e');errand.fall.u=errand.fall.v=0
                    for(let i=0;i<900&&errand.fall;i++)updateErrand(1/60)
                    if(errand.step!==step+1||s.money!==before+economy.mail.ring)stop('parcel')
                }
                const marks=[]
                craftMarks((x,z,r,tone,sign)=>{if(sign==='★')marks.push([x,z])})
                if(!marks.some(([x,z])=>x===runway[0]&&z===runway[1]))stop('return marker')
                sendHome(plane);sim(.1)
                if(errand)stop('mail end')
                press('e');stars=2
                const funds=s.money
                busted()
                if(s.jail||craft!==plane||errand?.kind!=='mail'||s.money!==funds-economy.fines[1])stop('mail fine')
                Object.assign(craft,{x:997,z:179,alt:SEA+26,air:9,speed:30})
                press('e');press('x')
                if(errand||drops.some(d=>d.visible)||goalRing.visible)stop('cancel mail')
                press('g')
                if(craft!==plane)stop('jump height above sea')
                press('p');press('5')
                if(phone||drive?.title!==sideDrives.dog.title)stop('phone job')
                failDrive('')
                press('p');press('4')
                const bottle=bottles.find(b=>b.visible)
                s.x=craft.x=bottle.position.x;s.y=craft.z=bottle.position.z
                updateMissions(.016)
                if(!bottle.visible)stop('bottle from the air')
                failDrive('')
                // Jump: the canopy opens by itself and the plane goes home.
                Object.assign(craft,{x:worldAt(640,430)[0],z:worldAt(640,430)[1],alt:110,air:9,speed:30});press('g')
                if(craft?.kind!=='chute'||plane.x!==plane.start[0])stop('jump')
                sim(60)
                if(craft||!dryGround(s.x,s.y)||blocked(s.x,s.y))stop('chute landing')
                // The sea and a hard landing cost a repair, never the player.
                for(const place of [{x:worldAt(900,200)[0],z:worldAt(900,200)[1],alt:1},{x:829,z:246,alt:.2}]){
                    const before=s.money
                    board(plane);Object.assign(craft,{...place,air:9,speed:30,vy:-20,pitch:-.4});sim(.3,{shift:true})
                    // The wreck burns with the camera on it, then you wake in the bin.
                    if(!craft?.wreck||banner.top!=='Said surma')stop('wreck')
                    press('g');for(let i=0;i<900&&(craft||waking);i++)craftTick(1/60)
                    if(waking||dist(...trashBin.out)>.01)stop('wake up')
                    if(craft||s.money!==before-economy.planeRepair||!dryGround(s.x,s.y)||blocked(s.x,s.y))stop('repair')
                }
                board(plane)
                s.money=100+economy.fines[1]+bail;stars=2;busted()
                if(craft||!s.jail||plane.wall[0]!==plane.start[0]||JSON.parse(localStorage.hiiu1).x!==myCell[0])stop('jail from runway')
                press('1')
                if(s.jail||s.money!==100)stop('bail after flight')
                for(const boat of crafts.slice(1)){
                    board(boat)
                    for(const key of ['w','s','w']){sim(5,{[key]:true,d:true});if(!afloat(craft.x,craft.z))stop('boat on land')}
                    sendHome(boat);press('e')
                    if(errand?.stops.length!==4)stop('nets')
                    for(const one of errand.stops){
                        [craft.x,craft.z]=one.at;craft.speed=0;sim(2)
                        if(message.includes('Vii saak sadamasse')!==(errand.step===4))stop('early return hint')
                    }
                    const before=s.money
                    sendHome(boat);sim(.1)
                    if(errand||s.money<=before)stop('catch')
                    press('e');press('x')
                    if(errand||nets.some(m=>m.visible))stop('cancel nets')
                    toggleMap();navigate();toggleMap()
                    if(route.length)stop('boat started a road route')
                    press('g')
                    if(craft||!dryGround(s.x,s.y)||blocked(s.x,s.y))stop('step ashore')
                    if(nearCraft()!==boat)stop('unreachable boat')
                }
                // Kõpu ladder: hands and feet stay on their rungs, then the gallery, the parachute and the way back down.
                {
                    [s.x,s.y]=[tower.x+3.6,tower.z];press('g')
                    if(craft?.kind!=='ladder')stop('ladder')
                    let last=null,slips=0,held=0
                    sim(2,{shift:true,w:true});sim(4,{w:true},()=>{
                        if(craft.over||craft.up>tower.top-2)return {}
                        avatar.updateMatrixWorld(true)
                        const at=hero.userData.limbs.flatMap(l=>[l.shin.localToWorld(new T.Vector3(0,-.42,0)),l.fore.localToWorld(new T.Vector3(0,-.3,0))])
                        if(at.some(p=>p.x<tower.x+2.7))stop('limb in the wall')
                        const still=last?at.filter((p,i)=>p.distanceTo(last[i])<.004).length:2
                        held++;if(still<2)slips++
                        last=at;return {}
                    })
                    if(held<100||slips>held*.1)stop('climb slips '+slips+' of '+held)
                    save()
                    const kept=JSON.parse(localStorage.hiiu1)
                    if(blocked(kept.x,kept.y)||!dryGround(kept.x,kept.y))stop('saved on the ladder')
                    sim(6,{shift:true,w:true});sim(1)
                    if(!onGallery()||Math.abs(craft.alt-tower.base-tower.top)>.01)stop('gallery')
                    for(let i=0;i<40;i++){sim(.2,{d:true});if(Math.abs(Math.hypot(craft.x-tower.x,craft.z-tower.z)-tower.ring)>.01)stop('off the gallery')}
                    // Binoculars: they stay in front of the rail, name a place, and the first key only puts them away.
                    press('e');let named=0
                    for(let i=0;i<60;i++){sim(.2,{d:i<30,a:i>=30,w:i<9});named+=!!scopeTarget()}
                    if(!craft.scope||!named||craft.scope.zoom<6||camera.fov!==craft.scope.zoom||Math.abs(craft.scope.aim-craft.angle-pi/2)>1.26)stop('binoculars')
                    press(' ');if(craft.scope||craft.kind!=='ladder')stop('binoculars away')
                    sim(2);press(' ')
                    if(craft?.kind!=='chute')stop('gallery jump')
                    sim(20)
                    if(craft||!dryGround(s.x,s.y)||blocked(s.x,s.y))stop('gallery landing')
                    ;[s.x,s.y]=[tower.x+3.6,tower.z];press('g');sim(9,{shift:true,w:true})
                    for(let i=0;i<200&&!byLadder();i++)sim(.05,{d:true})
                    press('g');sim(1.2);if(craft.over)stop('back onto the ladder')
                    sim(12,{s:true})
                    if(craft||blocked(s.x,s.y)||hero.userData.limbs.some(l=>l.arm.rotation.y))stop('down the ladder')
                }
                board(crafts[1])
                ;[craft.x,craft.z]=[s.x,s.y]=worldAt(770.54627,659.41288)
                if(craftRows().some(([k])=>k==='G'))stop('offshore exit prompt')
                press('g')
                if(!craft)stop('stranded boat')
                sendHome(craft);press('g')
                // A stopped boat in the Sõru ferry lane must stay afloat while the ferry turns back.
                {
                    const boat=crafts[3], ship=scene.children.find(o=>o.name==='Parvlaev'&&o.position.z>places[6][1])
                    const [x,z]=ship.position.x>places[6][0]+35?[places[6][0]+15,places[6][1]+141]:[places[6][0]+55,places[6][1]+139]
                    const old=[boat.x,boat.z]
                    boat.x=x;boat.z=z
                    let nearest=Infinity,retreated=false
                    for(let n=0;n<800;n++){
                        trafficTick(.1)
                        const d=Math.hypot(ship.position.x-x,ship.position.z-z)
                        if(ferryAt(x,z)||boat.x!==x||boat.z!==z||!afloat(x,z))throw Error('Ferry crossed boat')
                        nearest=Math.min(nearest,d)
                        if(nearest<14&&d>20)retreated=true
                    }
                    ;[boat.x,boat.z]=old
                    if(!retreated)throw Error('Ferry did not approach and reverse')
                }
                s=real;keys={};until=0;banner=null
            }""")
            page.evaluate("""() => {
                // Recorded movements: whole numbers, seamless loops, feet on the ground, elbows and knees folding the right way.
                const stop=text=>{throw Error('Movement '+text)}
                for(const [name,move] of Object.entries(moves)){
                    if(moveFrames(move).length!==move.frames*poseSize)stop(name+' size')
                    if(move.loop){
                        const a=movePose(name,move.seconds-1e-4),b=movePose(name,0)
                        if(a.some((v,i)=>Math.abs(v-b[i])>.02))stop(name+' loop')
                        for(let t=0;t<move.seconds;t+=.1){const p=movePose(name,t);if(Math.hypot(p[0],p[2])>.45)stop(name+' is off centre')}
                    }
                    for(const rig of [beggars[0].body]){
                        for(let t=0;t<move.seconds;t+=.05){
                            const p=movePose(name,t)
                            setPose(rig,p);rig.g.updateMatrixWorld(true)
                            rig.limbs.forEach(({f,shin,fore},i)=>{
                                const foot=rig.g.worldToLocal(shin.localToWorld(new T.Vector3(0,-.42,0))),a=f>0?14:11
                                if(!Number.isFinite(foot.x+fore.rotation.x))stop(name+' broken')
                                if(foot.distanceTo(new T.Vector3(p[a],p[a+1],p[a+2]))>.07)stop(name+' foot off by '+foot.distanceTo(new T.Vector3(p[a],p[a+1],p[a+2])))
                                if(p[a+1]<.04)stop(name+' foot in the ground')
                                if(shin.rotation.x<-1e-6||fore.rotation.x>1e-6)stop(name+' joint')
                            })
                        }
                    }
                }
                const angleTo=(a,b)=>Math.atan2(sin(a-b),cos(a-b))
                // While drinking, the neck of the bottle is at the lips. Otherwise the bottle stands upright.
                {
                    const rig=beggars[1].body,lips=()=>rig.head.localToWorld(new T.Vector3(0,-.055,.112)),neck=()=>rig.bottle.localToWorld(new T.Vector3(0,.157,0))
                    let closest=9
                    for(let t=0;t<moves.drink.seconds;t+=.1){setPose(rig,movePose('drink',t));rig.g.updateMatrixWorld(true);closest=Math.min(closest,neck().distanceTo(lips()))}
                    if(closest>.04)stop('bottle misses the mouth by '+closest)
                    setPose(rig,movePose('sit',1));rig.g.updateMatrixWorld(true)
                    if(neck().sub(rig.bottle.getWorldPosition(new T.Vector3())).normalize().y<.95)stop('bottle spills')
                }
                // The skin follows the joints: hands hang from the forearms, shoes stand on the ground, eyes look out of the face.
                for(const p of [beggars[1].body,people.find(q=>isWoman(q.look))]){
                    const [body,head]=p.skins.map(l=>l.levels[0].object),v=new T.Vector3(),was=[p.frame,p.head,...p.limbs.flatMap(l=>[l.leg,l.shin,l.arm,l.fore])].map(o=>[o,o.position.clone(),o.quaternion.clone()])
                    const spread=mesh=>{p.g.updateMatrixWorld(true);mesh.skeleton.update();const b=new T.Box3();for(let i=0;i<mesh.geometry.attributes.position.count;i++)b.expandByPoint(p.g.worldToLocal(mesh.localToWorld(mesh.getVertexPosition(i,v))));return b}
                    for(const [o] of was)o.quaternion.identity()
                    p.frame.position.set(0,0,0)
                    const stand=spread(body),face=spread(head)
                    if(Math.abs(stand.min.y)>.05||face.max.y<1.7||face.max.y>1.95||stand.max.x-stand.min.x>.75)stop('figure size '+JSON.stringify([stand,face]))
                    for(const l of p.limbs)l.arm.rotation.z=l.f*pi/2
                    const wide=spread(body)
                    if(wide.max.x-wide.min.x<1.4)stop('arms do not carry the skin '+JSON.stringify(wide))
                    p.g.updateMatrixWorld(true);head.skeleton.update()
                    const from=p.head.localToWorld(new T.Vector3(.032,0,.4)),seen=new T.Raycaster(from,p.head.localToWorld(new T.Vector3(.032,0,0)).sub(from).normalize()).intersectObject(head)[0]
                    if(!seen||head.geometry.attributes.slot.getX(seen.face.a)!==7)stop('eyes inside the head')
                    for(const [o,at,turn] of was){o.position.copy(at);o.quaternion.copy(turn)}
                }
                // People blink and turn their heads to the player, and a sleeper keeps the eyes shut.
                {
                    const p=people.find(q=>!q.look.bottle&&!q.off&&!q.still),keep=[s.x,s.y,p.g.rotation.y,p.move];let shut=0
                    ;[s.x,s.y]=[p.g.position.x+4,p.g.position.z]
                    for(let i=0;i<600;i++){clock+=1/30;p.g.rotation.y=pi/2-.7;p.head.rotation.set(0,0,0);liveFace(p,4,1/30);shut+=p.mime[0]}
                    if(shut<8||shut>90)stop('blinks '+shut)
                    if(Math.abs(p.glance-.7)>.05)stop('looks past the player by '+p.glance)
                    // Only the speaker's mouth opens, and it closes when the voice stops.
                    const meter=voiceLevel,other=people.find(q=>q!==p&&!q.off)
                    voiceLevel=()=>.8;voiceWho=p;voiceNow={stop(){}}
                    for(let i=0;i<10;i++){liveFace(p,4,1/30);liveFace(other,30,1/30)}
                    if(p.mime[1]<.4||other.mime[1])stop('mouth')
                    voiceWho=other
                    liveFace(p,4,1/30);if(p.mime[1])stop('two mouths after a change of speaker')
                    for(let i=0;i<5;i++)liveFace(other,30,1/30)
                    if(!other.mime[1])stop('second speaker')
                    voiceNow=null;liveFace(other,30,1/30)
                    if(other.mime[1])stop('mouth stays open')
                    voiceLevel=meter;voiceWho=null
                    // Expressions come and go.
                    const shown=mood=>{feel(p,mood,9);for(let i=0;i<40;i++)liveFace(p,4,1/30);return [...p.mime]}
                    const glad=shown('glad'),angry=shown('angry'),shock=shown('shock')
                    // blink, talk, smile, frown, lift, scowl
                    if(!(glad[2]>.8&&glad[3]<.1&&angry[3]>.7&&angry[5]>.9&&angry[2]<.1&&shock[1]&&shock[4]>glad[4]&&glad[4]>angry[4]))stop('moods '+JSON.stringify([glad,angry,shock]))
                    clock+=10;for(let i=0;i<60;i++)liveFace(p,4,1/30)
                    if(Math.max(...p.mime.slice(1))>.01)stop('mood stays')
                    // Pedestrians have eyes of their own and look at someone beside them.
                    const w=walkers[0],there=w.obj.position;let blinks=0
                    ;[s.x,s.y]=[there.x+2,there.z+2]
                    for(let i=0;i<400;i++){clock+=1/30;w.head.rotation.set(0,0,0);w.obj.rotation.y=pi+.4;liveFace(w,2.8,1/30);blinks+=w.mime[0]}
                    if(blinks<4||blinks>70)stop('pedestrian blinks '+blinks)
                    const nose=new T.Vector3()
                    w.obj.updateMatrixWorld(true);nose.set(0,0,1).transformDirection(w.head.children.find(c=>!c.isMesh).matrixWorld)
                    if(Math.abs(w.glance)>=.95||Math.abs(nose.x-nose.z)>.12)stop('pedestrian looks away '+nose.toArray())
                    // A walker greets once per meeting, waves, and leaves the next line to another time.
                    {
                        const was=[s.foot,s.ride,s.car,stars,bubble];[s.foot,s.ride,s.car,stars]=[true,false,false,0]
                        for(const o of walkers)o.ready=o===w?0:1e9
                        let said=0,up=0
                        for(let i=0;i<240;i++){clock+=1/30;[s.x,s.y]=[w.obj.position.x+2,w.obj.position.z+2];bubble=null;trafficTick(1/30);if(bubble){said++;if(bubble.who!==w||bubble.text!==w.hello[0])stop('greeting')}up=Math.max(up,w.wave)}
                        if(said<60||said>85||up<.95||w.wave>.05)stop('greeting '+[said,up,w.wave])
                        for(const t of hellos.flat())if(!Object.hasOwn(voiceClips,t.replace(/^[^•]* • /,'')))stop('no voice: '+t)
                        for(const o of walkers)o.ready=0
                        ;[s.foot,s.ride,s.car,stars,bubble]=was
                    }
                    // A slow car makes a walker stagger, a faster one rolls them aside. They get up, scold and walk on.
                    {
                        const was=[s.foot,s.ride,s.car,stars,bubble,velocity,yaw,s.x,s.y,ride.air,craft],at=w.obj.position
                        for(const o of walkers)o.ready=1e9
                        for(const [speed,kind] of [[1,''],[3,'stumble>back'],[8,'tumble>rise>back']]){
                            ;[s.foot,s.ride,s.car,stars,yaw,ride.air,craft]=[true,false,false,0,0,0,null];w.fall=w.dodge=null
                            ;[s.x,s.y]=[w.x+20,w.z];trafficTick(.001)
                            ;[s.foot,s.car,s.x,s.y,velocity]=[false,true,at.x-.5,at.z+2.4,speed]
                            const seen=[],from=at.clone();let far=0,scold=0
                            for(let i=0;i<900;i++){
                                clock+=1/30;s.y-=velocity/30;velocity=Math.max(0,velocity-.3);bubble=null;trafficTick(1/30)
                                if(!w.fall)break
                                if(seen.at(-1)!==w.fall.phase)seen.push(w.fall.phase)
                                far=Math.max(far,at.distanceTo(from));scold+=!!bubble
                                if(blocked(at.x,at.z)||!dryGround(at.x,at.z))stop('fell into a wall')
                                if(['tumble','rise'].includes(w.fall.phase)&&Math.abs(at.x-s.x)<.7&&Math.abs(at.z-s.y)<1.8&&velocity>1.5)stop('under the car')
                            }
                            if(seen.join('>')!==kind||w.fall||far>5||(kind&&!scold)||stars!==(speed===8?1:0))stop('knocked over '+[speed,seen,far,scold,stars])
                        }
                        // They run from a speeding car in time, and only step aside for a slow one.
                        for(const speed of [6,25]){
                            w.fall=w.dodge=null;w.hurry=0;velocity=0;[s.x,s.y]=[w.x+20,w.z];trafficTick(.001)
                            ;[s.x,s.y,velocity]=[at.x-.5,at.z+speed*2,speed]
                            const from=at.clone();let hurry=0,far=0
                            for(let i=0;i<75;i++){clock+=1/30;s.y-=speed/30;trafficTick(1/30);if(w.fall)stop('run over at '+speed);hurry=Math.max(hurry,w.hurry);far=Math.max(far,Math.abs(at.x-from.x))}
                            if(speed===25?hurry<.8||far<2.5:hurry||far>2.5)stop('running away '+[speed,hurry,far])
                        }
                        for(const t of scolds)if(!Object.hasOwn(voiceClips,t.replace(/^[^•]* • /,'')))stop('no voice: '+t)
                        for(const o of walkers)o.ready=0
                        ;[s.foot,s.ride,s.car,stars,bubble,velocity,yaw,s.x,s.y,ride.air,craft]=was
                    }
                    p.move='sleep';liveFace(p,4,1/30);if(!p.mime[0])stop('sleeps with open eyes')
                    ;[s.x,s.y,p.g.rotation.y,p.move]=keep
                }
                // The men wait, drink with the bottle hand near the mouth, stagger to the player and ask.
                const real=structuredClone(s),b=beggars[1],rig=b.body,seen=new Set()
                // An earlier check paid them, and a paid man does not ask.
                s.hush=0;s.car=s.ride=s.scooter=false;s.foot=true
                ;[s.x,s.y]=[b.x+12,b.z+12]
                let near=9
                for(let i=0;i<900;i++){
                    clock+=1/30;updatePeople(1/30);seen.add(rig.move)
                    if(rig.move==='drink'){
                        rig.g.updateMatrixWorld(true)
                        near=Math.min(near,rig.arms[0].fore.localToWorld(new T.Vector3(0,-.3,.05)).distanceTo(rig.head.getWorldPosition(new T.Vector3())))
                    }
                }
                if(!seen.has('drunkWait')||!seen.has('drink')||near>.32)stop('sip '+[...seen]+' '+near)
                ;[s.x,s.y]=[b.x+3.4,b.z+3.4]
                for(let i=0;i<60;i++){clock+=1/30;updatePeople(1/30);seen.add(rig.move)}
                if(!seen.has('drunkWalk')||b.reach<.8)stop('asking')
                // Left alone, Vello sits down on his bench again and Uudo goes back to sleep. Both get up when someone comes.
                for(const [i,b] of beggars.entries()){
                    if(!b.rest)continue
                    const {loop,down,up,face}=b.rest,body=b.body,seen=new Set()
                    const run=(sec,x,z)=>{[s.x,s.y]=[x,z];for(let k=0;k<sec*30;k++){clock+=1/30;updatePeople(1/30);seen.add(body.move)}}
                    run(4,b.x+2,b.z+3);run(30,b.x+10,b.z+20)
                    if(body.move!==loop||!seen.has(down))stop(b.name+' rests '+body.move)
                    const seat=[b.x+b.rest.seat[0],b.z+b.rest.seat[1]],off=Math.hypot(body.g.position.x-seat[0],body.g.position.z-seat[1])
                    if(off>.25)stop(b.name+' misses the seat by '+off)
                    if(Math.abs(angleTo(body.g.rotation.y,face))>.1)stop(b.name+' faces the wrong way')
                    run(12,b.x+2,b.z+3)
                    if(!seen.has(up)||body.still||b.reach<.8)stop(b.name+' does not get up')
                    if(Math.hypot(body.g.position.x-b.home[0],body.g.position.z-b.home[1])>2.6)stop(b.name+' wanders off')
                }
                // The hero can use the same movements, for getting up after a fall.
                for(const name of ['getUpBack','getUpFront']){
                    const r=heroRig();r.move=r.pose=null
                    playMove(r,name,.01);hero.updateMatrixWorld(true)
                    const low=heroHead.getWorldPosition(new T.Vector3()).y
                    while(!moveDone(r))playMove(r,name,1/30)
                    hero.updateMatrixWorld(true)
                    if(heroHead.getWorldPosition(new T.Vector3()).y-low<.9)stop('hero '+name)
                }
                animateHero(.01)
                s=real;rig.g.position.set(b.x,ground(b.x,b.z),b.z)
            }""")
            page.evaluate("""() => {
                const real=structuredClone(s),stop=text=>{throw Error('Walk '+text)}
                const walk=(sec,held,each)=>{for(let i=0;i<sec*60;i++){keys={...held};for(let n=0;n<3;n++)update(1/180);updateHop(1/60);animatePlayer(1/60);each?.()}keys={}}
                const start=(heading=pi/2, orbit=0)=>{
                    s.car=s.ride=s.scooter=false;s.foot=true;[s.x,s.y]=[822,246]
                    yaw=camYaw=heading;gait.yaw=null;velocity=hop=0
                    Object.assign(orbitLook,{azimuth:orbit,toAzimuth:orbit,pitch:0,toPitch:0})
                    walk(.5,{})
                }
                if(firstPerson)toggleFirstPerson()
                // W follows the camera, S runs towards it, A and D go sideways first.
                start();walk(1,{w:true});if(s.x<825||Math.abs(s.y-246)>.1)stop('forward')
                start();walk(1,{s:true});if(s.x>820||velocity<=0||Math.abs(angleGap(camYaw,pi/2))>.6)stop('towards the camera')
                start();walk(.5,{d:true});if(s.y<246.8)stop('right')
                start();walk(.5,{a:true});if(s.y>245.2)stop('left')
                // Sustained sideways input must not steer the camera in a circle.
                start();[s.x,s.y]=[750,272];yaw=camYaw=0;walk(.1,{})
                walk(4,{d:true})
                if(s.x<765||Math.abs(angleGap(camYaw,0))>.12)stop('strafe drift')
                // At a settled east-facing orbit, every key uses the visible camera axes.
                // Turning the hero must not move that frame of reference.
                for(const [key,dx,dz] of [['w',1,0],['s',-1,0],['a',0,-1],['d',0,1]]){
                    start(0,pi/2);walk(1.05,{[key]:true})
                    const x=s.x-822,z=s.y-246,look=camera.getWorldDirection(new T.Vector3())
                    if(x*dx+z*dz<2.6||Math.abs(x*dz-z*dx)>.7)stop('orbit direction '+key)
                    if(Math.abs(angleGap(yaw,Math.atan2(dx,-dz)))>.26||look.x<.75)stop('orbit facing '+key)
                }
                start(0,pi/2);walk(.85,{w:true})
                const straight=velocity
                start(0,pi/2);walk(.85,{w:true,d:true})
                const dx=s.x-822,dz=s.y-246
                if(Math.min(dx,dz)<1.5||Math.abs(dx-dz)>.45||Math.abs(velocity-straight)>.35)stop('diagonal pace')
                // A fast direction reversal keeps a little forward momentum before moving back.
                start(0,pi/2);walk(.8,{w:true})
                const turnAt=s.x
                walk(1/60,{s:true});if(s.x<turnAt)stop('instant reversal')
                walk(.9,{s:true});if(s.x>turnAt-1||Math.abs(angleGap(yaw,-pi/2))>.3)stop('reverse direction')
                // Jog diagonally into a wall: keep sliding along its face, never through it.
                start(0,pi/2);obstacles.push([824,246,.3,7])
                try {
                    walk(1.3,{w:true,d:true},()=>{if(blocked(s.x,s.y))stop('wall penetration')})
                    if(s.x>823.701||s.y<248.5)stop('wall slide')
                } finally { obstacles.pop() }
                // A sprint builds up, and stopping takes a few steps.
                start();walk(.4,{w:true,shift:true});if(velocity>7)stop('sprint starts too fast')
                walk(1,{w:true,shift:true});if(velocity<8.5)stop('sprint '+velocity)
                const from=s.x;walk(1,{});if(velocity||s.x-from<1||s.x-from>3.5)stop('braking '+(s.x-from))
                // A planted foot stays put, walking, running and turning.
                for(const held of [{w:true},{w:true,shift:true},{w:true,shift:true,d:true}]){
                    start();walk(.8,held)
                    let steps=0,last=[false,false]
                    walk(1.2,held,()=>{
                        avatar.updateMatrixWorld(true)
                        hero.userData.limbs.forEach(({shin},i)=>{
                            const foot=gait.feet[i],p=shin.localToWorld(new T.Vector3(0,-.42,0))
                            if(![p.x,p.y,p.z].every(Number.isFinite))stop('broken pose')
                            if(foot.held&&Math.hypot(p.x-foot.at[0],p.z-foot.at[1])>.15)stop('foot slides')
                            if(p.y<ground(p.x,p.z)+.03)stop('foot in the ground')
                            if(foot.held&&!last[i])steps++
                            last[i]=foot.held
                        })
                    })
                    if(steps<3||steps>9)stop('steps '+steps)
                }
                // Starting uphill from idle must not drag the planted ankle behind the hip.
                start();[s.x,s.y]=[-753,627];yaw=camYaw=pi/2;gait.phase=0;walk(.7,{})
                if(ground(-735,627)-ground(-753,627)<3)stop('missing incline')
                let contact=0
                walk(2.4,{w:true,shift:true},()=>{
                    avatar.updateMatrixWorld(true)
                    hero.userData.limbs.forEach(({shin},i)=>{
                        const foot=gait.feet[i],p=shin.localToWorld(new T.Vector3(0,-.42,0))
                        if(!foot.held)return
                        contact++
                        if(Math.hypot(p.x-foot.at[0],p.z-foot.at[1])>.15)stop('uphill slide')
                    })
                })
                if(contact<20||s.x<-736)stop('uphill sprint')
                // Back against Selver: keep the camera outside the wall and the hero in frame.
                start()
                ;[s.x,s.y]=shop.at(-7,4.76);yaw=camYaw=pi-shop.turn
                if(blocked(s.x,s.y))stop('wall extends onto Selver pavement')
                walk(.5,{})
                camera.updateMatrixWorld()
                if(blocked(camera.position.x,camera.position.z))stop('camera in wall')
                for(const y of [1,1.75]){
                    const point=new T.Vector3(s.x,ground(s.x,s.y)+y,s.y).project(camera)
                    if(Math.abs(point.y)>.9||point.z>1)stop('hero off screen')
                }
                // Landing bends the knees and then settles.
                start();jump();let deepest=0;walk(1.6,{},()=>deepest=Math.min(deepest,gait.sink))
                if(deepest>-.05||Math.abs(gait.sink)>.02||hop)stop('landing '+deepest)
                // Turning the hero from outside also turns the camera, and first person steers as before.
                yaw=0;walk(.1,{w:true});if(Math.abs(yaw)>.01)stop('outside turn')
                walk(.6,{});toggleFirstPerson();const before=yaw;walk(.5,{d:true});if(yaw-before<.9||velocity)stop('first person')
                toggleFirstPerson()
                start();walk(.6,{s:true});walk(.6,{})
                toggleFirstPerson();walk(.9,{})
                const heading=camYaw
                toggleFirstPerson();walk(.3,{w:true})
                if(Math.abs(angleGap(yaw,heading))>.12)stop('F1 reversed heading')
                start();jump();walk(.28,{})
                s.car=true;s.foot=false;hop=hopSpeed=0
                walk(.5,{})
                s.car=false;s.foot=true;s.x+=.9
                walk(1/60,{})
                if(gait.speed>.1||gait.wasUp||Math.abs(gait.sink)>.001)stop('false stride after driving')
                s=real;keys={};until=0;velocity=hop=0
            }""")
            page.evaluate("""()=>{
                const saved = {s, keys, route, velocity, yaw, camYaw, hop}, x=754, z=270;
                const walker = scene.children.find(o=>o.name==='Jalutaja');
                // The walk of one of them crosses this spot, so only the person under test is there.
                for(const w of walkers)w.obj.visible=false;
                for(const g of [officer.g, liida.person.g, walker, rider3.g]){
                  const pos=g.position.clone(), visible=g.visible, off=officer.off;
                  g.position.set(x,ground(x,z),z);
                  officer.off=false;
                  const run=(offset=0,show=true,height=0)=>{
                    s={...saved.s,foot:true,ride:false,car:false,scooter:false,x:x+offset,y:z+1.6};
                    velocity=yaw=camYaw=0;gait.yaw=null;hop=height;keys={w:true,shift:true};route=[];g.visible=show;
                    for(let n=0;n<36;n++)update(.03);
                  }
                  run();
                  if(g===rider3.g){
                    if(s.y>=z)throw Error('Passenger blocked walking')
                  }else{
                    if(Math.abs(dist(x,z)-.32*(1+g.scale.x))>.01)throw Error('Walked into pedestrian')
                    if(Math.abs(velocity)>.01)throw Error('Stored sprint speed on contact')
                    keys={s:true}
                    for(let n=0;n<30;n++)update(.03)
                    if(s.y<z+1)throw Error('Could not back away')
                    run(.15)
                    if(s.y>=z || s.x<x+.5)throw Error('Could not slide around NPC')
                    run(0,false)
                    if(s.y>=z)throw Error('Invisible NPC blocked walking')
                    run(0,true,2.1)
                    if(s.y>=z)throw Error('NPC blocked above head')
                    run();keys={};route=[[x,z-2],[x,z]]
                    for(let n=0;route.length&&n<80;n++)update(.03)
                    if(route.length||dist(x,z-2)>.01)throw Error('Pedestrian blocked GPS')
                  }
                  g.position.copy(pos);g.visible=visible;officer.off=off;
                }
                ;({s,keys,route,velocity,yaw,camYaw,hop}=saved)
              }""")
            page.evaluate("""() => {
                const saved = {s, keys, route, velocity, yaw, camYaw, firstPerson, hop, hopSpeed, heroFall};
                const x = 822, z = 246, car = traffic[0].car;
                const start = () => {
                    s = {...saved.s, foot:true, car:false, scooter:false, ride:false, jail:0, x, y:z};
                    heroFall = null; route = []; keys = {};
                    heroRig().move = heroRig().pose = null;
                    velocity = yaw = camYaw = hop = hopSpeed = 0;
                    firstPerson = false;
                };
                const frame = (count, onFrame = () => {}) => {
                    for (let n = 0; n < count; n++) {
                        update(1/60);
                        updateHop(1/60);
                        animatePlayer(1/60);
                        onFrame();
                    }
                };
                const hit = (forward, speed) =>
                    trafficHitsHero(car, x, z + forward * 2.5, forward > 0 ? 0 : pi, speed / 30, speed);
                try {
                    start();
                    if (!hit(1, 3) || heroFall?.phase !== 'stumble') throw Error('Light bump did not stagger');
                    frame(25);
                    if (heroControlsLocked() || heroRig().move?.startsWith('getUp')) throw Error('Stagger turned into fall');

                    for (const [direction, name] of [[1,'getUpFront'], [-1,'getUpBack']]) {
                        start();
                        const wall = [x, z - direction * 2.15, 1, .2];
                        obstacles.push(wall);
                        try {
                            if (!hit(direction, 10) || heroFall?.phase !== 'tumble') throw Error('Hard bump did not fall');
                            const before = yaw;
                            keys = {d:true, w:true};
                            frame(58, () => {
                                if (blocked(s.x, s.y) || yaw !== before) throw Error('Position or controls escaped during fall');
                            });
                            if (heroRig().move !== name) throw Error('Wrong get-up clip: ' + heroRig().move);
                            frame(400);
                            if (heroControlsLocked()) throw Error('Controls did not return');
                        } finally { obstacles.pop(); }
                    }
                    start();
                    // A long frame after a hard impact cannot skip a thin signpost.
                    obstacles.push([x + .175, z, .154, .154]);
                    try {
                        if (!startHeroFall(1, 0, 11, true)) throw Error('Could not start signpost test');
                        stepHeroFall(.1 / 3);
                        if (s.x > x + .04) throw Error('Fall skipped a signpost');
                    } finally { obstacles.pop(); }
                    start(); firstPerson = true;
                    hop = 3.8;
                    let landed = false;
                    frame(85, () => { landed ||= heroFall?.phase === 'tumble'; });
                    if (!landed || !useEyeView() || camera.position.y <= ground(camera.position.x, camera.position.z))
                        throw Error('High landing or F1 view failed');
                } finally {
                    ({s, keys, route, velocity, yaw, camYaw, firstPerson, hop, hopSpeed, heroFall} = saved);
                    heroRig().move = heroRig().pose = null;
                    gait.active = false;
                }
            }""")
            # A borrowed car survives a reload, exists once, and the red one is not lost.
            page.evaluate("s.money=-10;s.carLook=[0x20242b,'777 EST'];s.carAt=[773.6,247.8,0];save()")
        page.reload()
        if "disable" not in mode:
            assert page.evaluate("s.money===-10")
            plates = page.evaluate("[myCar,...parked,...traffic.map(t=>t.car)].map(c=>c.userData.look[1])")
            assert plates[0] == "777 EST" and "217 HII" in plates and len(plates) == len(set(plates)) == 24, plates
        assert page.evaluate("s.stage===5&&s.seen.length===10&&s.power===100")
        if "disable" not in mode:
            assert page.evaluate("() => {newGame();return traffic.length===3+roamers.length&&traffic[0].car.userData.look[1]==='777 EST'&&!blocked(...s.carAt)}")
        # Resume a prison save before accepting clicks or steering.
        page.evaluate("s.jail=51;s.money=bail+11;s.foot=true;[s.x,s.y]=myCell;save()")
        page.reload(timeout=120000)
        assert page.evaluate("s.jail>0 && s.jail<=51 && prison.bars[2]>0 && dist(...myCell)<.1")
        if "disable" not in mode:
            assert page.evaluate("s.foot && yaw===pi && camYaw===pi")
        page.keyboard.press("1")
        assert page.evaluate("!s.jail && s.money===11 && prison.bars[2]<0 && dist(jailhouse[0],jailhouse[1]+20)<.1")
        # A partial, valid-JSON save must boot without discarding healthy progress.
        page.add_init_script("""if (sessionStorage.nextSave != null) {
            localStorage.hiiu1=sessionStorage.nextSave;
            delete sessionStorage.nextSave;
        }""")
        page.evaluate("""sessionStorage.nextSave=JSON.stringify({
            x:null, y:9999, stage:999, car:true, carAt:[null,247.8,0], carLook:{plate:'broken'},
            seen:null, gems:{}, times:1, money:"cash", story:6,
            bmws:["e46"], outfits:[0,2], outfit:2, tune:3,
            journal:{task:12,round:0,seconds:0,finished:[],paint:999}
        })""")
        page.reload(timeout=120000)
        assert page.evaluate("""() => {
            const p=progress();
            return !s.car && s.carAt.length===3 && s.carAt[0]===773.6 && s.carAt[1]===247.8 &&
                dist(754,270)<4 && s.stage===0 && s.seen.length===0 && s.money===3 &&
                !s.carLook && !s.gems?.length && !s.times && p.task===0 && p.paint===0 &&
                s.story===6 && s.bmws.includes("e46") && s.outfits.includes(2) &&
                s.outfit===2 && s.tune===3;
        }""")
        # Keep the exact broken text, including invalid JSON.
        page.evaluate("sessionStorage.nextSave=' { broken '")
        page.reload(timeout=120000)
        assert page.evaluate("localStorage.hiiu1backup===' { broken ' && s.money===3 && s.story===0")

        # A newer story count and a bad colour must not erase the diary.
        original = page.evaluate("""sessionStorage.nextSave=JSON.stringify({
            stage:5, story:999, money:487, bmws:["e46"], outfits:[0,2], outfit:2,
            damage:{"036 HIU":34, broken:101},
            journal:{task:6,round:2,seconds:190,finished:[10,20,30,40,50,60],pins:6,paint:999}
        }, null, 2)""")
        page.reload(timeout=120000)
        assert page.evaluate("localStorage.hiiu1backup") == original
        assert page.evaluate("""() => {
            const p=progress();
            const copy=validateAlbum({version:1,game:{...s,story:999,journal:{...p,paint:-1}}});
            return p.paint===0 && p.seconds>=190 && p.task===6 && p.round===2 &&
                s.story===storyDrives.length && copy.story===s.story &&
                copy.journal.paint===0 && copy.journal.task===6;
        }""")
        page.evaluate("progress().paint=1; journal()")
        with page.expect_download() as downloaded:
            page.get_by_text("Laadi varukoopia alla", exact=True).click()
        page.evaluate("sessionStorage.nextSave=JSON.stringify({map:2,money:10,story:1})")
        page.reload(timeout=120000)
        assert page.evaluate("s.money===10 && s.story===1 && progress().task===0")
        page.evaluate("journal()")
        restore = page.get_by_text("Taasta failist", exact=True)
        with page.expect_file_chooser() as picker:
            restore.click()
        picker.value.set_files(downloaded.value.path())
        page.get_by_text("Asenda praegune mänguseis?", exact=True).wait_for()
        restore.click()
        page.reload(timeout=120000)
        assert page.evaluate("""() => {
            const p=progress();
            return s.story===storyDrives.length && s.money===487 && s.bmws.includes("e46") &&
                s.outfits.includes(2) && s.outfit===2 && s.damage["036 HIU"]===34 &&
                !("broken" in s.damage) && p.task===6 && p.round===2 && p.paint===1 &&
                p.seconds>=190 && p.finished.join()==="10,20,30,40,50,60";
        }""")
        assert page.evaluate("localStorage.hiiu1backup") == original
        assert not errors, errors
        print("OK", mode)
        browser.close()
