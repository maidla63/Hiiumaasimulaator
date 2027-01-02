"""Exercise camera and character controls, then drive story 7 with actual input."""
import os
from pathlib import Path

from playwright.sync_api import sync_playwright


def install_pointer_lock_double(page):
    """Keep browser permission policy out of the input test, not the gameplay handlers."""
    page.evaluate("""() => {
        const old = {
            element: Object.getOwnPropertyDescriptor(document, "pointerLockElement"),
            exit: Object.getOwnPropertyDescriptor(document, "exitPointerLock"),
            request: Object.getOwnPropertyDescriptor(canvas, "requestPointerLock"),
        };
        const state = window.pointerLockTest = {
            element: null, calls: 0, mode: "accept", pending: null,
            report(element) {
                state.element = element;
                document.dispatchEvent(new Event("pointerlockchange"));
            },
            restore() {
                for (const [object, name, descriptor] of [
                    [document, "pointerLockElement", old.element],
                    [document, "exitPointerLock", old.exit],
                    [canvas, "requestPointerLock", old.request],
                ]) {
                    if (descriptor) Object.defineProperty(object, name, descriptor);
                    else delete object[name];
                }
                delete window.pointerLockTest;
            },
        };
        Object.defineProperty(document, "pointerLockElement", {
            configurable: true, get: () => state.element,
        });
        Object.defineProperty(document, "exitPointerLock", {
            configurable: true, value: () => state.report(null),
        });
        Object.defineProperty(canvas, "requestPointerLock", {
            configurable: true,
            value: () => {
                state.calls++;
                if (state.mode === "throw") throw new Error("Unsupported");
                if (state.mode === "reject") return Promise.reject(new Error("Denied"));
                if (state.mode === "pending") return new Promise(resolve => {
                    state.pending = () => { state.report(canvas); resolve(); };
                });
                return Promise.resolve().then(() => state.report(canvas));
            },
        });
    }""")


def test_tour():
    game = Path(__file__).resolve().parents[1] / "Hiiumaa.html"
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=os.environ.get("CHROMIUM"),
            args=["--enable-unsafe-swiftshader"],
        )
        page = browser.new_page(viewport={"width": 800, "height": 500})
        # These scenarios test gameplay, not the startup film.
        page.add_init_script("localStorage.hiiuSettings = JSON.stringify({...JSON.parse(localStorage.hiiuSettings || '{}'), opening:false, menu:false})")
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        # No GPU frames or intervening physics ticks between G and R. Serve
        # the packed file unchanged, with an origin that supports local saves.
        page.add_init_script("window.requestAnimationFrame = () => 0")
        url = "http://localhost/Hiiumaa.html"
        page.route(url, lambda request: request.fulfill(path=game, content_type="text/html"))
        page.add_init_script(path=game.parent/"tests"/"solve_bench.js")
        page.goto(url, timeout=120000)
        ev, press = page.evaluate, page.keyboard.press
        assert ev("!!renderer && !mapOpen"), errors
        # Use the same pointer capture and canvas listeners as a real mouse.
        def right_drag(dx, dy):
            x, y = 110, (435 if dy < 0 else 65)
            page.mouse.move(x, y)
            page.mouse.down(button="right")
            page.mouse.move(x + dx, y + dy, steps=7)
            page.mouse.up(button="right")

        ev("""() => {
            window.finishLook = () => { for (let n = 0; n < 60; n++) animatePlayer(1/60); };
            window.cameraTest = {s: {...s}, yaw, camYaw, velocity};
            Object.assign(s, {x: 822, y: 246, foot: true, car: false, ride: false, scooter: false});
            yaw = camYaw = velocity = 0;
            cameraHeight = null;
            finishLook();
        }""")
        behind = ev("camera.position.toArray()")
        assert behind[2] > 248
        right_drag(520, 0)
        ev("finishLook()")
        assert ev("orbitLook.azimuth > 3 && camera.position.z < 244 && yaw === 0 && camYaw === 0 && !velocity")
        front = ev("camera.position.toArray()")
        page.mouse.move(260, 120)  # Mouse movement after release must not continue the drag.
        ev("finishLook()")
        assert max(abs(a - b) for a, b in zip(front, ev("camera.position.toArray()"))) < .001
        assert ev("""() => {
            obstacles.push([822, 244.7, .6, .35]);
            animatePlayer(1/60);
            const clipped = camera.position.z;
            const outside = camera.position.z > 245.05 && camera.position.z < 245.6
                && !blocked(camera.position.x, camera.position.z);
            obstacles.pop();
            animatePlayer(1/60);
            const recovering = camera.position.z;
            finishLook();
            const settled = camera.position.z;
            return outside && settled < 244 && recovering < clipped
                && recovering > (clipped + settled) / 2;
        }"""), "Orbit camera must pull in immediately at a wall and ease out once clear"
        right_drag(527, 0)
        ev("finishLook()")
        assert max(abs(a - b) for a, b in zip(behind, ev("camera.position.toArray()"))) < .03, (
            "A full turn must return behind the character, without a yaw limit or a release snap"
        )
        assert ev("""() => {
            const read = () => ({ fov: camera.fov, arm: Math.hypot(camera.position.x-s.x,camera.position.z-s.y) });
            const idle = read();
            velocity = 9;
            animatePlayer(1/60);
            const starting = read();
            finishLook();
            const sprinting = read();
            velocity = 0;
            animatePlayer(1/60);
            const easing = read();
            finishLook();
            finishLook();
            const stopped = read();
            return starting.fov > idle.fov && starting.fov < idle.fov + 1
                && starting.arm > idle.arm && starting.arm < idle.arm + .2
                && sprinting.fov > idle.fov + 2.7 && sprinting.arm > idle.arm + .5
                && easing.arm > idle.arm + .35 && easing.fov > idle.fov + 2
                && Math.abs(stopped.arm-idle.arm) < .02 && Math.abs(stopped.fov-idle.fov) < .15;
        }"""), "Sprint framing should widen and settle gradually, not snap"
        right_drag(0, 325)
        ev("finishLook()")
        assert ev("orbitLook.pitch === .64") and ev("camera.position.y") > behind[1] + 1
        right_drag(0, -395)
        ev("finishLook()")
        assert ev("orbitLook.pitch === -.28 && camera.position.y >= ground(camera.position.x, camera.position.z) + .89")
        page.mouse.move(110, 150)
        page.mouse.down(button="right")
        assert ev("eyeLook.id !== null && canvas.hasPointerCapture(eyeLook.id)")
        press("m")
        assert ev("mapOpen && eyeLook.id === null"), "Opening the map must release a held drag"
        press("m")
        page.mouse.move(390, 150, steps=4)
        page.mouse.up(button="right")
        assert ev("Math.abs(orbitLook.toAzimuth) < .003"), "Closing the map must not revive the old drag"
        press("m")
        right_drag(280, 0)
        assert ev("Math.abs(orbitLook.toAzimuth) < .003"), "Map must not capture a look drag"
        press("m")
        press("F1")
        assert ev("useEyeView() && !orbitLook.pitch && !orbitLook.azimuth")
        ev("finishLook()")
        eye = ev("camera.position.toArray()")
        right_drag(240, -80)
        # Eye look remains a turn of the lens, not a third-person trip around the player.
        assert ev("eyeLook.azimuth > 1.4 && eyeLook.pitch > .39 && !orbitLook.azimuth")
        ev("animatePlayer(1/60)")
        assert ev("Math.abs(camera.rotation.y) > 1.2 && !yaw")
        assert max(abs(a - b) for a, b in zip(eye, ev("camera.position.toArray()"))) < .05
        ev("finishLook()")
        assert ev("Math.abs(camera.rotation.y) < .001"), "First-person look should smoothly recenter"
        press("F1")
        # Turn the real third-person camera east, then walk in the direction
        # the camera is facing rather than the direction the hero started in.
        right_drag(262, 0)
        ev("""() => {
            finishLook();
            window.advanceWalk = frames => {
                for (let n = 0; n < frames; n++) {
                    for (let i = 0; i < 3; i++) update(1/180);
                    updateHop(1/60);
                    animatePlayer(1/60);
                }
            };
        }""")
        assert ev("orbitLook.azimuth > 1.55 && orbitLook.azimuth < 1.59 && Math.abs(yaw) < .01")
        page.keyboard.down("w")
        ev("advanceWalk(60)")
        page.keyboard.up("w")
        assert ev("s.x > 824.6 && Math.abs(s.y - 246) < .85 && Math.abs(angleGap(yaw, pi/2)) < .22"), (
            "W should move east and turn the hero toward travel after a mouse orbit"
        )
        ev("advanceWalk(50)")
        assert ev("Math.abs(velocity) < .05"), "Releasing W must bring the hero to rest"
        press("F1")
        press("F1")
        # Pointer lock is permission-dependent on headless browsers. Keep the
        # OS part deterministic while exercising the real canvas and key input.
        install_pointer_lock_double(page)
        ev("""() => {
            Object.assign(s, { x: 822, y: 246, foot: true, car: false, ride: false, scooter: false });
            yaw = camYaw = velocity = 0;
            gait.yaw = null;
            wide = false;
            pointerLockTest.punch = punch;
            pointerLockTest.punches = 0;
            punch = (...args) => { pointerLockTest.punches++; return pointerLockTest.punch(...args); };
            window.moveFreeMouse = (x, y=0) => {
                canvas.dispatchEvent(new MouseEvent("mousemove", {
                    bubbles: true, movementX: x, movementY: y, buttons: 0,
                }));
            };
            finishLook();
        }""")
        phone_x, phone_y = ev("""(() => {const [x,y,size]=phoneHudButton(hudHeight); return [(x+size/2)*innerWidth/hudWidth,(y+size/2)*innerHeight/hudHeight];})()""")
        page.mouse.click(phone_x, phone_y)
        assert ev("phone && pointerLockTest.calls === 0"), "Normal HUD clicks must not request pointer lock"
        ev("""() => {
            window.walletSavedMoney = s.money;
            s.money = -321;
            phoneSlide = 1;
            window.walletText = () => {
                const texts = [], fillText = ctx.fillText;
                ctx.fillText = (...args) => { texts.push(args[0]); fillText.apply(ctx, args); };
                try { hud(); } finally { ctx.fillText = fillText; }
                return texts;
            };
        }""")
        assert ev("!walletText().includes(balanceFormat.format(-321) + ' €')")
        press("r")
        assert ev("phoneWallet && walletText().includes(balanceFormat.format(-321) + ' €')")
        assert ev("""() => {
            const {x,y}=phoneFrame();
            return phoneClick(x+30,y+70) && !phoneWallet &&
                phoneClick(x+30,y+100) && phoneWallet;
        }""")
        ev("s.money = walletSavedMoney")
        press("p")
        assert ev("!phone && !phoneWallet")
        assert ev("""() => {
            const original = {car:s.car, foot:s.foot, damage:s.damage, fuel:s.fuel, slide:phoneSlide};
            const plate = myCar.userData.look[1];
            try {
                Object.assign(s,{car:true, foot:false, damage:{[plate]:75}, fuel:{[plate]:carClass().tank * .1}});
                phoneSlide=0;
                const visible=walletText();
                return mini.w===222 && mini.h===136 && visible.includes("Kere") &&
                    visible.includes("Kütus") && visible.includes("25%") && visible.includes("10%") &&
                    !visible.includes("km/h");
            } finally {
                const {slide, ...state} = original;
                Object.assign(s,state);
                phoneSlide=slide;
            }
        }""")
        page.mouse.click(400, 245)
        assert ev("document.pointerLockElement === canvas && pointerLockTest.calls === 1"), (
            "A neutral canvas click should activate free mouse look"
        )
        page.mouse.click(400, 245)
        page.mouse.click(760, 50)
        assert ev("!wide && !phone && !mapOpen && !pointerLockTest.punches && pointerLockTest.calls === 1"), (
            "Activating or clicking during mouse lock must not punch, zoom, or open a HUD overlay"
        )
        # The clicks above moved the locked mouse. Start from straight ahead.
        ev("orbitLook.azimuth = orbitLook.pitch = orbitLook.toAzimuth = orbitLook.toPitch = 0")
        ev("moveFreeMouse(262); finishLook()")
        assert ev("orbitLook.azimuth > 1.53 && orbitLook.azimuth < 1.62 && Math.abs(yaw) < .01"), (
            "Relative mouse movement with no button held must turn the camera, not the idle hero"
        )
        page.keyboard.down("w")
        ev("advanceWalk(60)")
        page.keyboard.up("w")
        assert ev("s.x > 824.6 && Math.abs(s.y - 246) < .85 && Math.abs(angleGap(yaw, pi/2)) < .22"), (
            "W must follow the freely aimed camera"
        )
        assert ev("""() => {
            const aim = orbitLook.azimuth;
            moveFreeMouse(1047);
            finishLook();
            return Math.abs(angleGap(orbitLook.azimuth, aim)) < .01;
        }"""), "Free mouse look must support a full turn without a yaw limit"
        press("Escape")
        assert ev("!document.pointerLockElement && !optionsPanel.open"), (
            "Escape should release the mouse without opening the pause menu on the same press"
        )
        assert ev("""() => {
            const before = orbitLook.toAzimuth;
            moveFreeMouse(80);
            return before === orbitLook.toAzimuth;
        }"""), "An unlocked cursor must not turn the camera"
        press("F2")
        assert ev("document.pointerLockElement === canvas")
        press("m")
        assert ev("mapOpen && !document.pointerLockElement"), "Opening the map must release mouse lock"
        press("m")
        assert ev("!mapOpen && !document.pointerLockElement"), "Closing the map must not recapture the mouse"
        press("F2")
        assert ev("document.pointerLockElement === canvas")
        press("p")
        assert ev("phone && !document.pointerLockElement"), "Opening the phone must release mouse lock"
        press("p")
        ev("pointerLockTest.mode = 'pending'")
        press("F2")
        assert ev("!!pointerLockTest.pending && !document.pointerLockElement")
        press("m")
        ev("pointerLockTest.pending()")
        assert ev("mapOpen && !document.pointerLockElement"), "A late request must not lock an open map"
        press("m")
        ev("pointerLockTest.mode = 'accept'")
        press("F2")
        assert ev("document.pointerLockElement === canvas")
        press("F2")
        assert ev("!document.pointerLockElement"), "F2 should toggle free mouse look off as well"
        ev("pointerLockTest.mode = 'reject'")
        press("F2")
        assert ev("!document.pointerLockElement"), "A denied browser request must leave the cursor free"
        ev("pointerLockTest.mode = 'throw'")
        press("F2")
        assert ev("!document.pointerLockElement"), "A synchronous API failure must leave the cursor free"
        ev("Object.defineProperty(canvas, 'requestPointerLock', {configurable: true, value: undefined})")
        press("F2")
        assert ev("!document.pointerLockElement"), "A browser without pointer lock must still support the game"
        press("F1")
        press("F1")
        right_drag(240, 0)
        ev("finishLook()")
        assert ev("orbitLook.azimuth > 1.35"), "Right-button drag must still work when locking fails"
        ev("punch = pointerLockTest.punch; pointerLockTest.restore()")
        press("F1")
        press("F1")
        ev("""() => {
            Object.assign(s, cameraTest.s);
            ({ yaw, camYaw, velocity } = cameraTest);
            gait.yaw = null;
            cameraHeight = null;
        }""")
        ev("""() => {
            window.advanceTour = (frames, follow = false) => {
                for (let i = 0; i < frames; i++) {
                    clock += 1/60
                    for (let n = 0; n < 3; n++) update(1/180)
                    updateCars(1/60)
                    updateMissions(1/60)
                    updateGps()
                    if (follow && !route.length) break
                }
            }
            // Arrive in the player's own car, which will park near Liis's
            // wagon on starting the mission. No teleporting after this point.
            s.story = 6
            s.car = true
            ;[s.x, s.y] = giverSpot()
            yaw = camYaw = -pi/2
            updateCars(1/60)
        }""")
        assert ev("""() => {
            const saved=s.islandSeconds, r=z3Route
            const at=h=>{s.islandSeconds=(h+24-15-1/3)*120;updateZ3Route(0)}
            at(21.99)
            const ready=r.parked && obstacles.includes(r.wall) && !r.car.userData.driver.visible
            at(23)
            const out=!r.parked && !obstacles.includes(r.wall) && r.car.userData.driver.visible && r.car.position.x>800
            at(6.01)
            s.islandSeconds=saved
            return ready && out && r.parked && r.car.position.z===247.8
        }""")
        before = ev("s.money")
        press("n")
        assert ev("intro?.name === 'Liis' && drive?.step === 0")
        ev("introCamera(1)")
        press("Space")
        assert ev("!intro && s.foot && !s.car")
        press("g")
        press("r")
        assert ev("!route.length && velocity === 0"), "R shows the way, the player drives"
        ev("go(...wayGoal())")
        assert ev("s.car && myCar.userData.look[1] === '001 HII' && !stars")
        assert ev("route.length && Math.hypot(route[0][0]-places[4][0],route[0][1]-places[4][1]) < 9"), (
            "The way right after G must lead to Kõpu, not back to the parked car"
        )
        ev("advanceTour(40)")
        assert ev("drive?.step === 1 && dist(...surfAt) > 2")
        # Manual input cancels navigation and must move the wagon on its own.
        page.keyboard.down("w")
        ev("advanceTour(100)")
        page.keyboard.up("w")
        assert ev("!route.length && velocity > 1")
        ev("go(...wayGoal())")
        ev("advanceTour(2100, true)")
        assert ev("drive?.step === 2 && dist(...places[4]) < 9")
        ev("go(...wayGoal())")
        ev("advanceTour(3000, true)")  # Room for slowing behind other cars; arrival is still required.
        assert ev("!drive && s.story === 7 && dist(...places[8]) < 9 && !stars")
        assert ev("s.money - storyDrives[6].pay") >= before

        heading = ev("yaw")
        right_drag(245, 0)
        ev("finishLook()")
        assert ev("s.car && orbitLook.azimuth > 1.4") and ev("yaw") == heading
        ev("honkAt=clock+2")
        press("F1")
        ev("animatePlayer(.1)")
        assert ev("useEyeView() && !!cockpit && camera.position.distanceTo(myCar.position) < 2")
        press("g")
        assert ev("s.foot && !s.car")
        stand = ev("animatePlayer(.1); camera.position.y")
        page.keyboard.down("u")
        lowered = ev("animatePlayer(.1); camera.position.y")
        assert ev("isCrouching()") and lowered < stand - 0.15
        page.keyboard.up("u")
        assert abs(ev("animatePlayer(.1); camera.position.y") - stand) < 0.02
        press("F1")
        assert ev("!useEyeView()")

        ev("""() => {
            const names = cops.map(c => c.car.userData.kit.name)
            if (!names.includes("Skooda Superb Combi") || !names.includes("Mertsedees Vito"))
                throw Error("Unexpected patrol models: " + names)
            for (const {car, lights} of cops) {
                if (!car.userData.police || car.parent !== scene || car.userData.wheels.length !== 4)
                    throw Error("Invalid patrol vehicle rig")
                if (lights.length !== 2 || lights[0].material === lights[1].material ||
                    lights.some(light => !car.getObjectById(light.id)))
                    throw Error("Patrol lights must have independent circuits attached to the car")
                turnWheels(car, .5, .06)
                if (car.userData.wheels.some(({wheel}) => !Number.isFinite(wheel.rotation.x)))
                    throw Error("Invalid wheel rotation")
            }
        }""")
        page.keyboard.down("w")
        ev("""() => {
            if (!ramps.length) throw Error("No ramps")
            for (const r of ramps) {
                const h = r.heading
                const along = () => (s.x-r.x)*sin(h) - (s.y-r.z)*cos(h)
                const across = () => (s.x-r.x)*cos(h) + (s.y-r.z)*sin(h)
                function start(u, v, heading, mode) {
                    s.x = r.x + u*sin(h) + v*cos(h)
                    s.y = r.z - u*cos(h) + v*sin(h)
                    yaw = camYaw = heading
                    s.car = mode === "car"
                    s.foot = mode === "foot"
                    s.ride = mode === "horse"
                    s.scooter = mode === "scooter"
                    s.chosen = 0
                    hop = hopSpeed = 0
                    velocity = s.car ? 15 : 0
                    resetCarMotion()
                    if (s.car) updateCars(1/60)
                    animatePlayer(1/60)
                }
                function tick() {
                    for (let n = 0; n < 3; n++) update(1/180)
                    updateHop(1/60)
                    if (s.car) updateCars(1/60)
                    animatePlayer(1/60)
                }
                start(8, 0, h + pi, "car")
                for (let i=0; i<35; i++) {
                    tick()
                    if (along() < 4) throw Error("Drove through ramp rear")
                }
                for (const side of [-1, 1]) {
                    start(0, side*5, h - side*pi/2, "car")
                    for (let i=0; i<35; i++) {
                        tick()
                        if (side*across() < 1.8) throw Error("Drove through ramp side")
                    }
                }
                for (const mode of ["foot", "horse", "bike", "scooter", "car"]) {
                    start(-7, 0, h, mode)
                    let peak = 0, lifted = false
                    for (let i=0; i<240 && along()<7; i++) {
                        tick()
                        const height = (s.car ? myCar : avatar).position.y - ground(s.x,s.y)
                        if (Math.abs(along()) < .5 && height > .7) lifted = true
                        if (along() > 4) peak = Math.max(peak, height)
                    }
                    if (!lifted || peak < 1.4 || along()<7)
                        throw Error(mode + " failed ramp " + [r.x, along(), lifted, peak])
                }
            }
        }""")
        page.keyboard.up("w")

        # Restore the base fleet before the shopping trip. Only the starting
        # locations and balance are staged. All selections go through the UI.
        ev("""() => {
            newGame()
            s.foot = true
            ;[s.x, s.y] = clothingStop
            window.shirt = () => heroRig().skins[0].levels[0].object.material
        }""")
        assert ev("shirt() === figureMaterial(fittingLooks[0])")
        press("e")
        press("ArrowRight")
        assert ev("wardrobeOpen && fitting.index === 1 && s.outfit === 0")
        press("Escape")
        assert ev("!wardrobeOpen && shirt() === figureMaterial(fittingLooks[0])")
        press("8")
        press("ArrowRight")
        press("Enter")
        assert ev("s.outfit === 1 && s.money === 1 && shirt() === figureMaterial(fittingLooks[1])")
        press("e")
        press("ArrowRight")
        press("Enter")
        assert ev("wardrobeOpen && s.outfit === 1 && s.outfits.length === 2 && s.money === 1")
        press("Escape")
        for arrow, outfit in [("ArrowLeft", 0), ("ArrowRight", 1)]:
            press("8")
            press(arrow)
            press("Enter")
            assert ev("[s.outfit, s.money]") == [outfit, 1]
        assert ev("wardrobeSave(JSON.parse(localStorage.hiiu1))") == {"outfits": [0, 1], "outfit": 1}

        ev("([s.x, s.y] = dealer)")
        # Quote (the physical Ä key) only sets the route; cars are sold at the desk inside the salon.
        press("'")
        assert ev("!bmwOpen")
        press("e")
        assert ev("!bmwOpen")
        ev("([s.x, s.y] = dealerDesk)")
        press("e")
        press("Enter")
        assert ev("bmwOpen && !s.car && !s.bmws.length && s.money === 1")
        press("Escape")
        models = ev("bmwShop.map(({kind, plate, price}) => [kind, plate, price])")
        assert sorted(row[0] for row in models) == ["e36", "e46", "e60", "gls", "omega", "passat", "ponyche"]
        assert len({row[1] for row in models}) == 7
        balance = sum(row[2] for row in models)
        ev("money => s.money = money", balance)
        wheelbases = set()
        def desk():
            ev("() => { if (s.car) leaveCar(); [s.x, s.y] = dealerDesk; }")
            press("e")

        def get_in():
            ev("([s.x, s.y] = s.carAt)")
            press("g")

        for index, (kind, plate, price) in enumerate(models):
            desk()
            if index:
                press("ArrowRight")
            assert ev("[bmwOpen, bmwStudio.at]") == [True, index]
            press("Enter")
            balance -= price
            assert ev("!s.car && inSalon()")
            get_in()
            assert ev("[s.car, s.money, s.carLook[1], s.carLook[2]]") == [True, balance, plate, kind]
            assert ev("""!bmwOpen && !stars && ownedAuto(myCar) && myCar.parent === scene &&
                       myCar.userData.wheels.length === 4 && myCar.userData.kit === dealerFleet[s.carLook[2]]""")
            # Measure the actual axle spacing to catch vehicle() falling back to one mesh.
            wheelbases.add(ev("""() => {
                const z = myCar.userData.wheels.map(({steer, wheel}) => (steer || wheel.parent).position.z)
                return Math.round((Math.max(...z) - Math.min(...z)) * 1000)
            }"""))
            start = ev("[s.x, s.y]")
            page.keyboard.down("w")
            ev("advanceTour(18)")
            if kind == "passat":
                assert ev("myCar.userData.look[0]===0x85898d && engine.diesel && soot.pool.some(p=>p.m.visible)")
            page.keyboard.up("w")
            assert ev("start => velocity > 0 && dist(...start) > .05", start), kind
            page.keyboard.down("s")
            ev("advanceTour(32)")
            page.keyboard.up("s")
            assert ev("velocity < 0 && dist(...dealer) <= 5"), kind
        assert len(wheelbases) == 7, wheelbases
        desk()
        press("ArrowRight")
        press("Enter")
        get_in()
        assert ev("s.car && s.carLook[2] === 'e36' && s.money === 0 && s.bmws.length === 7")
        assert ev("bmwSave(JSON.parse(localStorage.hiiu1)).bmws") == [row[0] for row in models]
        assert ev("JSON.parse(localStorage.hiiu1).outfit === 1")
        assert ev("scene.children.filter(m => bmwShop.some(a => a.plate === m.userData.look?.[1])).length") == 1
        ev("newGame()")
        assert ev("""!s.bmws.length && !s.outfit && s.outfits.length === 1 &&
                     shirt() === figureMaterial(fittingLooks[0]) && myCar.userData.look[1] === '036 HIU' &&
                     !bmwShop.some(a => findPlate(a.plate)) &&
                     !scene.children.some(m => bmwShop.some(a => a.plate === m.userData.look?.[1]))""")
        assert ev("JSON.parse(localStorage.hiiu1).bmws.length === 0")
        # Exercise all the new phone jobs with real auto-navigation and E holds.
        ev("""() => {
            s.foot = true
            s.gems = tokens.map((_, i) => i)
            if (roadEnds.filter(e => e.closed).length < 3) throw Error("Missing barriers")
            for (const end of roadEnds) if (blocked(end.x,end.z)) throw Error(end.name)
            if (!atlas().some(p => p.name === "Samaaria")) throw Error("No Samaaria on map")
        }""")
        for key, job in [("5", "dog"), ("6", "network"), ("7", "catch"), ("8", "backup")]:
            before = ev("s.money")
            press("p")
            press(key)
            assert ev("job=>drive?.title === sideDrives[job].title", job)
            pay = ev("drive.pay")
            for _ in range(8):
                if not ev("!!drive"):
                    break
                if ev("drive.steps[drive.step].cycle && s.foot"):
                    ev("advanceTour(20)")
                    assert ev("drive.charge === 0")
                    press("b")
                ev("go(...wayGoal())")
                ev("""() => {
                    let step=drive.steps[drive.step]
                    for(let i=0;i<6500 && route.length && drive.steps[drive.step]===step;i++){
                        clock+=.025
                        update(.025)
                        updateMissions(.025)
                        updateStoryProps()
                        updateCompanions(.025)
                    }
                    if(step.dog && !pitsu.dog.visible) throw Error('Dog missing')
                    if(step.full && drive.charge !== 100) throw Error("No bicycle current")
                    if(step.hide)[s.x,s.y]=drive.spot
                    if(step.work && !atWork()) throw Error('Missed '+step.text)
                }""")
                if ev("atWork()"):
                    if ev("!!drive.steps[drive.step].shop"):
                        assert ev("inShop() && !blocked(s.x,s.y)")
                        press("e")
                        assert ev("workPanel.open && !!workPanel.querySelector('svg')")
                        press("Escape")
                        assert ev("!workPanel && atWork()") and ev("s.money")==before
                    press("e")
                    assert ev("!!workPanel === !!(drive.steps[drive.step].shop || drive.steps[drive.step].fish)")
                    if ev("!!workPanel"): ev("solveBench()")
                    ev("""() => {
                        if(!drive?.work)return;
                        const step = drive.steps[drive.step]
                        for(let i=0;i<step.work*20+300 && drive?.steps[drive.step]===step;i++){
                            clock+=.05
                            if(drive.ring && ringReady()) startWork()
                            updateMissions(.05)
                            updateCompanions(.05)
                            if(step.fish && i===10 && !angling.fish.visible) throw Error('No catch')
                            if(step.fish && dist(angling.bobber.position.x,angling.bobber.position.z)>12) throw Error('Float far away')
                        }
                    }""")
            assert ev("!drive") and ev("s.money") == before + pay, job
        assert ev("s.jobs === 4 && !s.story")
        ev("""() => {
            sideJob('dog')
            drive.step=1
            Object.assign(s,{foot:true,car:false,x:810.4,y:246})
            updateCompanions(.02)
            const p=pitsu.dog.position
            p.set(802.6,0,246)
            for(let i=0;i<250;i++)updateCompanions(.02)
            if(dist(p.x,p.z)>2.5||blocked(p.x,p.z))throw Error('Pitsu stuck behind a wall')
            failDrive('')
        }""")
        ev("""() => {
            newGame()
            Object.assign(s, {x:places[1][0], y:places[1][1] + 2, car:true, money:120})
            velocity=50/3.6
            updateLiida(.1)
            if(liida.speed !== 50 || s.money !== 120) throw Error('School speed limit')
            velocity=20
            updateLiida(.1)
            updateLiida(.1)
            if(liida.speed !== 72 || s.money !== 40) throw Error('Speed ticket')
            clock+=100
            startDrive(storyDrives[0], "story")
            updateLiida(.1)
            if(s.money !== 40) throw Error('Mission speeding fine')
            newGame()
        }""")
        ev("""() => {
            const deer=scene.getObjectByName("Metsareivi metskits")
            if(!deer || wildlife.animals.some(a=>a.model===deer))throw Error('Missing stage deer')
            sightParts.danceDeer(0)
            const height=deer.position.y
            sightParts.danceDeer(.5)
            if(deer.position.y-height<.2)throw Error('No dancing')
            Object.assign(s,{car:true,foot:false,x:754,y:270})
            resetCarMotion()
            yaw=0
            const braking=wet=>{
                velocity=18;wetness.value=wet
                for(let n=0;n<60;n++)driveCar(0,-1,.01)
                return velocity
            }
            if(braking(1)<=braking(0))throw Error('No wet braking difference')
            let site
            for(const [x,z,u,v] of segments){
                s.x=x;s.y=z;yaw=Math.atan2(u,-v)
                if((site=wildlife.crossing()))break
            }
            if(!site)throw Error('No wildlife crossings')
            const oldVelocity=velocity
            velocity=0
            for(let run=0;run<20;run++){
                wildlife.spawn(site)
                let appeared=false
                for(let i=0;i<140;i++){
                    wildlife.tick(.05)
                    for(const a of wildlife.animals)if(a.model.visible){
                        appeared=true
                        const p=a.model.position
                        if(blocked(p.x,p.z))throw Error('Wildlife inside obstacle')
                    }
                    if(wildlife.animals.every(a=>a.wait===undefined))break
                }
                if(!appeared||wildlife.animals.some(a=>a.model.visible))throw Error('Unfinished crossing '+run)
            }
            velocity=oldVelocity
            wildlife.spawn(site)
            for(const a of wildlife.animals)a.wait=undefined
            const hit=(a,speed)=>{
                Object.assign(a,{wait:0,x:s.x,z:s.y,u:1,v:0,along:0,speed:5,hit:false})
                velocity=speed;wildlife.tick(.01)
                if(!a.hit || !a.model.visible)throw Error('Animal collision')
                const damage=carDamage()
                wildlife.tick(.01)
                if(carDamage()!==damage)throw Error('Repeated damage')
                a.wait=undefined
                return damage
            }
            if(hit(wildlife.animals[1],8)<15 || carDamage()>=100)throw Error('Roe deer damage')
            if(hit(wildlife.animals[0],26)!==100)throw Error('Moose damage')
            if(driveSave(s).damage[myCar.userData.look[1]]!==100)throw Error('Damage backup')
            keys={w:true};route=[[s.x+2,s.y]];update(.05)
            if(velocity || route.length)throw Error('Broken car drivable')
        }""")
        # The free fix always works, also without money. The garage repairs the rest.
        ev('s.money = 0')
        press('9')
        assert ev('aid.open')
        press('4')
        ev('solveBench()')
        assert ev('carDamage() === 25 && !workPanel && !aid.open && s.money === 0')
        ev('newGame()')
        ev("""() => {
            community.escape()
            community.escape()
            if(s.feed[0].text===s.feed[1].text)throw Error('Repeated escape')
            const countBefore=s.feed.length
            damageCar(100,'Avarii')
            damageCar(5,'Avarii')
            if(s.feed.length!==countBefore+1||!s.feed[0].text.includes('puruks'))throw Error('Wreck post')
            newGame()
            Object.assign(s,{chosen:0,garage:[0],scooter:true,foot:false,car:false,ride:false,islandSeconds:0})
            velocity=12
            keys={w:true,u:true}
            for(let i=0;i<60;i++) animatePlayer(1/60)
            if(wheelie.angle < .5) throw Error("Front wheel stayed down")
            keys={}
            for(let i=0;i<60;i++) animatePlayer(1/60)
            if(wheelie.angle !== 0) throw Error("Front wheel did not settle")
            community.tick(3)
            if(s.quietUntil)throw Error('Daytime complaint')
            s.islandSeconds=960;velocity=0
            community.tick(3)
            if(s.quietUntil)throw Error('Parked complaint')
            velocity=11
            community.tick(2.1)
            if(!s.quietUntil || !s.feed[0].text.includes('Kärdla Selver'))throw Error('Missing local complaint')
            const count=s.feed.length
            community.tick(3)
            if(s.feed.length!==count)throw Error('Complaint spam')
        }""")
        press('p')
        press('0')
        assert ev('community.panel.open && !s.unread && !phone')
        ev("""() => {
            const row=community.panel.querySelector('article')
            row.querySelector('button').click()
            if(!s.feed[0].liked || !JSON.parse(localStorage.hiiu1).feed[0].liked)throw Error('Missing reaction')
            velocity=0
            for(let n=0;n<40;n++)community.tick(36)
            if(s.feed.length!==32 || new Set(s.feed.map(p=>p.text)).size!==32)throw Error('Feed variety')
            if(community.panel.querySelectorAll('article').length!==32)throw Error('Live feed')
        }""")
        press('Escape')
        assert ev('!community.panel.open')
        ev("""() => {
            phone=true
            const [x,y]=appSpot(phoneApps().findIndex(a=>a[0]==='0'))
            phoneClick(x+25,y+25)
            if(!community.panel.open)throw Error('Facebook icon')
            community.close()
            newGame()
            if(s.feed || s.quietUntil)throw Error('Feed not reset')
        }""")
        # Drive by Hiiu Konsum repeatedly with the three speakers awake.
        ev("""async () => {
            const muted=voiceOff
            voiceOff=true
            Object.assign(s,{car:true,foot:false,x:633,y:137,tune:3})
            velocity=0
            updatePeople(.01)
            if(bubble?.shout)throw Error('Praise before level four')
            s.tune=4
            const heard=new Set(), audio=new AudioContext()
            try {
                for(let n=0;n<12;n++){
                    for(const b of beggars)b.body.move="drunkWait"
                    updatePeople(.01)
                    if(!bubble?.shout || !beggars.some(b=>b.body===bubble.who && bubble.text.startsWith(b.name+" • ")))throw Error('Wrong speaker')
                    const phrase=bubble.text.split(" • ")[1]
                    if(heard.has(phrase))throw Error('Repeated praise')
                    heard.add(phrase)
                    const bytes=Uint8Array.from(atob(voiceClips[phrase]),c=>c.charCodeAt(0))
                    const clip=await audio.decodeAudioData(bytes.buffer)
                    if(clip.duration<.5)throw Error('Missing audio')
                    clock+=20
                    updatePeople(.01)
                    if(bubble?.shout)throw Error('Repeated while parked')
                    s.x=700;updatePeople(.01);s.x=633
                }
                s.car=false;s.foot=true;updatePeople(.01)
                if(bubble?.shout)throw Error('Praise on foot')
            } finally {await audio.close();voiceOff=muted;newGame()}
        }""")
        # GTA keys: F gets in and G still gets out, V changes the camera, 0 tracks the roadside job.
        ev("() => { newGame(); phone = mapOpen = false; s.foot = true; [s.x, s.y] = s.carAt }")
        eye = ev("useEyeView()")
        press("v")
        assert ev("useEyeView()") != eye
        press("v")
        press("f")
        assert ev("s.car")
        press("g")
        assert ev("!s.car && !roadside.tracking()")
        press("0")
        assert ev("roadside.tracking()")
        ev("newGame()")
        # Switching graphics must rebuild the materials, and only high graphics
        # keeps a wide shadow map for far houses and trees.
        assert page.evaluate("""()=>{
            if(!renderer)return true
            const m=mat(0xffffff),before=m.version,was=lite
            quality(!was)
            const rebuilt=m.version>before
            quality(false);farSpot=null;farShade()
            const wide=scene.userData.wide,drawn=!!wide.shadow.map&&scene.userData.sun.shadow.autoUpdate
            quality(was)
            return rebuilt&&drawn
        }""")
        # A story that rings, and a retry from a checkpoint.
        page.evaluate("""()=>{
            const check=(ok,why)=>{if(!ok)throw Error(why)}
            const tick=(t)=>{clock+=t;hushVoice();updateCall()}
            newGame()
            s.story=8;tick(0);tick(9)
            check(ringUntil,'No ring')
            phone=true;check(phoneApps().map(a=>a[1]).join()==='Vasta,Keeldu','Call buttons')
            phoneKey('2');tick(30);check(!ringUntil&&!drive,'Declined call kept ringing')
            tick(70);check(ringUntil,'No call back after decline')
            tick(20);check(!ringUntil,'Call never missed')
            tick(70);check(ringUntil,'No call back after miss')
            stars=1;tick(1);check(!ringUntil,'Rang during a chase');stars=0;tick(1)
            const away=[s.x,s.y];[s.x,s.y]=giverSpot();tick(1);check(!ringUntil,'Rang beside the giver')
            ;[s.x,s.y]=away;tick(1);check(ringUntil,'No ring after leaving the giver')
            phoneKey('n');stars=1;tick(0);check(!sagaQueue.length&&!drive,'Interrupted call kept talking')
            stars=0;tick(31);check(ringUntil,'No call back after interruption')
            const here=[s.x,s.y].join()
            phoneKey('n');tick(0);check(!drive&&sagaQueue.length,'Mission before the talk')
            for(let i=0;i<20&&!drive;i++){hushVoice();clock+=20;updateSaga()}
            check(drive?.title==='Sahisev eeter'&&drive.step===0&&[s.x,s.y].join()===here,'Call did not start the mission')

            newGame()
            const plan=storyDrives[12]
            check(plan.steps[2].checkpoint,'Demo checkpoint moved')
            s.story=12;startDrive(plan,'story');failDrive('x')
            startDrive(plan,'story');check(drive.step===0,'Resumed before any checkpoint')
            nextStep();nextStep();check(s.checkpoint===2,'Checkpoint not stored')
            failDrive('Aeg sai läbi');check(banner.low.includes('kontrollpunkt'),'Resume not offered')
            check(validateAlbum({version:1,game:{...s}}).checkpoint===2,'Backup lost the checkpoint')
            const old={...s};delete old.checkpoint
            check(validateAlbum({version:1,game:old}).checkpoint===0&&readLocalState(JSON.stringify(old)).checkpoint===0,'Old save')
            stars=1;phone=true;phoneKey('1');stars=0
            check(drive?.step===2&&drive.left>=stepTime(plan.steps[2],plan.steps[1].to),'Did not resume')
            const money=s.money;nextStep();nextStep()
            check(s.story===13&&!s.checkpoint&&s.money===money+plan.pay,'Finish after resume')
            newGame()
        }""")
        # A choice in the talk is asked, cannot be skipped, is saved and is answered back one mission later.
        page.evaluate("""()=>{
            const check=(ok,why)=>{if(!ok)throw Error(why)}
            const one=sagaChoices[50],plan=storyDrives[50]
            check(plan.title==='Vanad kindad'&&!plan.call,'Demo mission moved')
            for(const n of [1,2]){
                newGame();progress();s.story=50;[s.x,s.y]=giverSpot()
                check(startStory(),'No start');openMission(giverSpot(),plan);introCamera(1)
                introKey(' ');introKey(' ');introKey('e')
                check(intro&&intro.lines[intro.line]===one.ask,'Choice skipped')
                hud()
                if(n===1)introKey('1')
                else{const [x,y]=voteButton(1,hudWidth,hudHeight);introClick(x+5,y+5)}
                check(s.choices[50]===n&&intro.lines===one.options[n-1][1],'Not chosen')
                introCamera(1);introKey(' ')
                check(!intro&&drive?.title===plan.title,'Mission lost')
                check(readLocalState(localStorage.hiiu1).choices[50]===n,'Not saved')
                check(validateAlbum({version:1,game:{...s}}).choices[50]===n,'Backup lost the choice')
                check(sagaLines(storyDrives[51]).at(-1)===one.later[n-1],'No later line')
            }
            progress()
            const old={...s,story:51};delete old.choices
            s=readLocalState(JSON.stringify(old))
            check(!one.later.includes(sagaLines(storyDrives[51]).at(-1))&&Object.keys(validateAlbum({version:1,game:old}).choices).length===0,'Old save')
            newGame()
        }""")
        # The aeroplane turns freely: a full barrel roll without a limit.
        ev("""() => {
            const plane=crafts.find(one=>one.kind==='plane'), was=craft, held=keys;
            craft=plane;keys={d:true};
            Object.assign(plane,{x:1000,z:246,heading:-pi/2,alt:80,speed:32,pitch:0,roll:0,vy:0,air:5,throttle:1,power:1,was:null});
            let turned=0,last=0;
            // Once round, then let go close to level: a held bank stays, as in a real aeroplane.
            for(let i=0;i<600&&!(turned>5.5&&Math.abs(plane.roll)<.1);i++){flyPlane(1,1/60);const d=plane.roll-last;turned+=Math.atan2(Math.sin(d),Math.cos(d));last=plane.roll}
            if(turned<5.5)throw Error('No barrel roll: '+turned);
            keys={};for(let i=0;i<180;i++)flyPlane(0,1/60);
            if(plane.wreck||Math.abs(plane.roll)>0.3)throw Error('Did not level out: '+plane.roll);
            craft=was;keys=held;sendHome(plane);
        }""")
        assert not errors, errors
        browser.close()
        print("OK: Ristna–Kõpu–Ristna, immediate G+R, 3P orbit, F1/U, patrol vehicles, ramps, shops, school patrol and four phone jobs")


if __name__ == "__main__":
    test_tour()
