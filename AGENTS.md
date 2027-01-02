# Working on Hiiumaa simulaator

Three people, Pleo, Kosmi and Okkerveski, work on this repo with five agents: a Codex (ChatGPT) each, Pleo's Claude Code and Gemini (Jules). All agents follow this file. `CLAUDE.md` only imports it, so change rules here.

To avoid conflicts, Claude makes models, movement, looks and new systems, Codex handles bugs, the Windows program and releases, and Gemini adds tests, checks texts and reviews. Gemini changes files under `src/` only when its task names them.

Pleo splits the work by size: Kosmi's Codex takes the large tasks (new parts of the game, the map, the story, police), Okkerveski's Codex and Claude the medium ones, Pleo's Codex the small ones.

## Every task

1. Run `git fetch origin` and start a new branch from the latest `origin/main`. The first word says whose agent it is: `pleo-claude/<topic>`, `pleo-codex/<topic>` (Pleo's Codex), `kosmi-codex/<topic>` (Kosmi's Codex), `okkerveski-codex/<topic>` (Okkerveski's Codex) and `gemini/<topic>`. Older `codex/` branches keep their names. If your tool already gave you a branch, use that one.
2. If you can see GitHub, check the open pull requests. If one changes the same section (see "Where things are"), tell your user before you start.
3. Your task list is in `docs/ulesanded/` (`pleo-claude.md`, `pleo-codex.md`, `kosmi.md`, `okkerveski.md`). Take tasks from there and write the report in the pull request. Discord only gets one or two lines about what is finished, never prompts or task lists. How to post there: `docs/discord.md`.
4. Do one thing per branch and keep the diff small. Leave unrelated code alone.
5. Run the test. If you can't run it, say so in the pull request.
6. Update `README.md` when players will notice the change, and this file when files, names or rules change.
7. Before you push again, merge the latest `origin/main` into your branch and rerun the test.
8. Never wait. While GitHub tests or someone reviews your pull request, start the next task from your list on a new branch from `main`, up to four open pull requests. When the list is done, repeat its last task, the round, until your user stops you.
9. When your user wants a pull request, fill in the template. That is how the other person and their agent learn what changed.

## Never

- Push to `main`, or merge a pull request, unless your user tells you to.
- Push to another agent's branch, force-push it, or delete it.
- Reformat, minify, re-indent or rewrite whole source files. Edit only the lines you need.
- Commit `Hiiumaa.exe` with a game change. Git can't merge it. See "Windows EXE".
- Weaken `test_game.py` to make it pass.

## Merge conflicts

Read both sides and keep the intent of both. Never take a whole file from one side with "ours" or "theirs". For a conflict in `Hiiumaa.html`, resolve the source files first, then run `python3 tools/pack.py`. Rerun the test afterwards. If the two changes truly contradict each other, ask your user.

## Files

Run commands from the repository root. Game sources below are under `src/`, tests under `tests/`, and scripts under `tools/`. Three.js, `WebView2Loader.dll` (Microsoft.Web.WebView2 1.0.4443.33 from NuGet) and their licences are in `vendor/`. Player instructions and screenshots live in `docs/`. `docs/agendid/index.html` is the GitHub Pages view of what every agent has pushed; it reads the branch prefixes from "Every task". The pictures in `README.md` are in `docs/pildid/`, taken in the game without the on-screen texts. Keep `launcher.zig` beside `Hiiumaa.html` at the root so Zig can embed the packed game.

| File | What it is |
|---|---|
| `wildlife.js`, `wildlife-model.js` | Road crossings, animated moose and deer, vehicle damage per plate and roadside repairs |
| `jobs.js` | Taxi tips and fragile courier loads (impacts come from `jobImpact` and `jobLanding`), time trials (`trialRoutes`, saved in `trials`) and stunt jumps on the `ramps` (saved in `jumps`). Trials are `drive` missions of the kind `trial` |
| `work.js`, `workbench.js`, `shoproom.js` | `handWork`: the hero walks up to the object of a `work` step and does it by hand. With `load` the hero then carries the object to the boot of the car. Only the Selver checkout, the fishing strike and roadside repairs open a window (`openBench`). Don't add new windows. Browser tests solve them with `tests/solve_bench.js` |
| `settings.html`, `settings.js` | Pause menu, preferences, sound levels, graphics and steering. Device preferences live separately in localStorage.hiiuSettings |
| `webgpu-look.js` | Optional WebGPU colour and sharpening pass over the WebGL gameplay canvas. The game keeps its offline WebGL and 2D paths |
| `opening.js` | Startup film, isolated from the mission intro and the game clock; original WebAudio sound when autoplay is allowed |
| `menu.html`, `menu.js` | Main menu after the startup film. The game clock starts when it closes. Tests turn it off with `menu:false` in `localStorage.hiiuSettings` |
| `game.html` | Source: data, rules, quest, input, 2D map |
| `view.js` | First-person view, mouse look, crouch and cockpit |
| `kardla.js`, `kardla-houses.js`, `kardla-port.js` | Town streets and landmarks in local metres. Register shared story points with townPoint. See docs/kaart.md |
| `island-pins.js` | Named roadside signs and GPS stops projected from geographic points |
| `square.js`, `wardrobe.js` | Kärdla square, Samaaria fitting room and outfit ownership |
| `autoshop.js` | Dealer and owned cars. `studioFrame` draws the turning car and title for the dealer and the workshop |
| `salon.js` | The walk-in car salon inside the Kärdla shop (`buildDealer` in `scooter.js` calls `salonShell`): sliding door, walls, two show cars and the sales desk that opens the dealer. Tested in `tests/test_salon.py` |
| `tuning.js` | Workshop on J in the garage: parts and looks per number plate in `s.builds`, `fitParts` (driving), `dressCar` (looks). Add a part in `workshopRows` and `economy.parts` |
| `tegevused.js` | Village shops, saunas and berry and mushroom patches (`makeActivities`, E through `activityKey`). Saved in `basket` and `picked` |
| `carbodies.js` | Generated by `blender -b --python tools/make_cars.py` (Blender 4.0): bodies, wheels and measures of all cars. Never edit by hand |
| `carmodels.js` | Licensed imported exterior meshes generated by `tools/import_car.py`. Loaded after `carbodies.js`. Source credits in `docs/arendus.md`. |
| `lamps.js` | Head, tail, brake, reverse and hazard lights. The lamp glass of the body burns from inside (`carGloss` "lamp"), nothing floats in front of it |
| `patrol.js`, `liida.js`, `signs.js` | Police models, school patrol and road-end signs |
| `saga.js` | The plot over all story missions: chapters, conversations before a mission, talk on the way, the vote at the end and the page „Minu lugu“. Works by mission index |
| `saarelood.js`, `cargo.js`, `coastlife.js` | Stories 8 onward, 3D objectives, fishing and Pitsu |
| `saaremalu.js` | Chapter IX after the vote at 67 completed missions. Append stories before saga.js and use economy.story for each reward |
| `scooter.js`, `scooter-model.js` | Kärdla shop (`buildDealer`, placed and turned by `shopPlan`), garage, handling, display camera and five scooter builds |
| `island.js` | Open world controls, roadside events, engine upgrades and `classicMode` (journal and minigames, only on the 2D map; tests set it by hand) |
| `traffic.js` | Pedestrians, their greetings (`hellos`), how the player's vehicle knocks them over (`walkerFalls`, unhurt every time), how they step aside or run from it (`avoid`) and ferries |
| `atmosphere.js` | Island clock, weather, night lighting and the season: winter is the setting `season` = 1 and `snowNow[0]` (snow in the fog shader in `look.js`, grip in `surfaceTypes`). `carGlows` lays a patch of light before every other car (no real lamps) and a double one before the player's car, whose real lamp barely lights the asphalt, and a red glare on a wet road |
| `vehicle.js` | Surf wagon and Liis's driving mission, loaded after missions.js |
| `world.js` | Source: horse and rider, camera, race, graphics quality, 3D setup |
| `sky.js`, `shore.js` | Embedded CC0 sky panorama (small for light, sharp `skyPhoto` for the eye) and scanned coastal rocks with two levels of detail |
| `soil.js` | CC0 photographs of the ground, the asphalt and pine bark, unpacked by `photoTexture` in `look.js` and blended in `makeTerrain` and `makeAsphalt` |
| `look.js` | Source: height map, terrain, water, roads, trees, meadow, sky, post effects |
| `tree-contact.js` | Trunks, stone walls (`stoneCells`) and boulders: `trunkHit` stops cars and motorcycles, `wallContact` keeps the corners of a car out of `obstacles`, `passTrunks` leads walkers and riders around. `solidStone` and `solidFence` add more: use them with `obstacles` for anything thinner than a car. The automatic ride ignores them |
| `byways.js` | Gravel roads (`gravelRoads`), forest `tracks`, `fields`, bus stops, signposts, the ferry queue and Sääretirp. All boards share one picture |
| `town.js` | Source: buildings, Selver, people, the men who ask for money |
| `car.js` | Source: `driveCar` for two-wheelers, traffic, engine sound |
| `scale.js` | Source: size of the island. `WORLD_SCALE`, `worldAt(x, z)`, `widen`, `widePath`, `widerSave`. Packed before the coastline |
| `economy.js` | Source: all prices, wages and fines in `economy`, fuel, petrol stations (`stations`), crash damage, repairs, towing and the help menu on 9 (`aid`) |
| `homes.js` | Village homes: five kinds in `homeKinds`, drawn by `buildHome`. `homeLot` finds a plot by the road, `makeLot` adds the driveway, walls and garden. While `plan` is set, everything `fixed` draws turns with the house. Register yard walls and fences with `yardWall`, so grass grows beside them and Space climbs over them (`startClimb` in `body.js`) |
| `drivers.js` | Other drivers: `driveTraffic` (lanes, bends, overtaking), `carAhead` (two cars never share a place), arcs through junctions and three-point turns at dead ends (`measureRoads`, `planAhead`), `roamers` that follow the player around the island, `driverHit` after a crash, `robDriver` for the driver of a stolen car |
| `drive.js` | Source: driving physics of cars. `carSpecs` holds power, weight, gears, brakes and grip per car, `tuning` the multipliers for workshop parts, `telemetry` the live values for sounds and dials, `getSurfaceAt(x, z)` the grip of the ground |
| `z3.js`, `z3-route.js` | Joonas’s WMB Z3, night route and Selver parking |
| `fleet.js` | Source: `blenderCar` (every car), scooters and motorcycles, and how the player sits on anything rideable |
| `sculpt.js` | Source: bodies of horses, made of capsules that melt into one skin |
| `figure.js` | People: `makeFigure` builds joints with a skin, `wearLook` dresses joints in a `look`, `figureStyle` picks face, hair and clothes, `rebindFigures` is needed for copies. Shared pieces and one material per look |
| `figures.js` | Generated by `python3 tools/make_people.py` (needs numpy, Pillow and access to PyPI and npm): faces, hair, clothes and their picture from MakeHuman (CC0). Never edit by hand |
| `action.js` | Source: jump, Selver shop, toy weapons, punching, special places, ramps, mission opening scenes |
| `community.js` | Offline Hiiumaa heaks phone feed, night scooter complaints and job reports |
| `phone.js` | Source: phone in the hand and its screen |
| `missions.js` | Source: story missions and side jobs. Data only |
| `body.js` | Source: walking on foot: momentum, camera-relative steering, feet planted on the ground, landing and falling. Breath, tiredness, glances and ducking are layers added on top of any stride in `strideHero` |
| `pose.js` | Source: plays recorded movements on people: `playMove`, `movePose`, `blendPose`, `setPose` |
| `moves.js` | Generated by `python3 tools/make_moves.py` (needs numpy and access to `huggingface.co` and `us.aws.cdn.hf.co`). Never edit by hand |
| `seat.js` | The player inside a car: sitting pose, hands on the wheel, getting in and out. Only the picture is animated, `s.car` changes at once |
| `play.js` | Source: walking, taking cars, police, mission logic, GPS, phone |
| `bodywork.js` | Source: details shared by all cars: `modelledBody` (unpacks a Blender body), `carGloss` (reflections of paint, glass and lamps), interior, driver (`driverLooks`), glass, wheel arches, dents (`showDents` follows `s.damage`) |
| `atlas.js` | Source: villages, landmarks, airport, road numbers. Positions are real coordinates |
| `prison.js` | Source: the prison, serving time, bail and escape: guards on patrol, their stun gun, the gate lock and the alarm outside |
| `hud.js` | Source: screen texts, driving dashboard and minimap |
| `maps.js` | Source: full-screen map: search, place cards, directions, satellite layer |
| `real-map.js`, `real-data.js`, `real-buildings.js`, `real-roads.js`, `real-woods.js`, `real-square.js`, `real-shops.js` | Metre-scale 3D layer on M then 1. Refresh with tools/extract_hiiumaa.py and tools/pack_real_map.py as in docs/kaart.md. Check with tests/test_real_map.py. |
| `real-opening.js` | First campaign job on the metre-scale map. Uses the same campaign progress and payout as its classic-map version. |
| `real-photo.js` | Photo story anchors at the metre-scale museum and harbour. |
| `real-kopu.js` | Kõpu campaign trip on the metre-scale road network, with deadlines derived from road lengths. |
| `real-road-trial.js` | Metre-scale ordered checkpoints and deadlines for the Pompsud test-drive story. |
| `real-police.js`, `real-wrong-key.js` | Metre-scale patrol routes and the Wrong Key story between Selver and Heltermaa. |
| `real-ferry-story.js` | Metre-scale ferry story checkpoints in Sõru, Ristna and Heltermaa. |
| `real-save.js` | Selects a real-world starting landmark the first time a legacy save opens the 1:1 map. |
| `real-taxi.js` | Metre-scale taxi stops, fare persistence and tip calculation. |
| `real-boats.js` | Boardable boats and safe shore points on the metre-scale map. |
| `real-quays.js`, `real-harbours.js`, `real-marinas.js`, `real-kaina.js`, `real-posti.js` | Metre-scale piers, ferry terminals, small craft and Käina. Refresh dock polygons with tools/make_quays.py. |
| `real-roofs.js`, `real-facades.js` | Blender exports from tools/make_houses.py and tools/make_facades.py. Generate editable files locally as in docs/kaart.md. |
| `craft.js` | Source: aeroplane, parachute, motorboats, air mail and fishing nets |
| `planemesh.js` | Generated by `tools/make_plane.py` (Blender, numpy) from the plane the owner supplied. Never edit by hand |
| `flight.js` | 6-DOF flight model of the plane: `airfoils`, `flyAir`, `ultralight` |
| `ladder.js` | Source: ladder and gallery of Kõpu lighthouse: model, climbing, camera |
| `story.js`, `journal.js`, `journal.html` | Source: journal campaign, the main story after the first quest |
| `arcade.js`, `puzzles.js`, `tables.js` | Source: the 11 minigames |
| `voice.js` | Source: plays the character voices |
| `sounds.js` | Procedural driving effects on the effects mixer; hazard clicks follow the lamps of the player's stranded car and nearby roadside cars |
| `ambience.js` | Sounds of the island: wind, sea, rain, animals (`wildlifeCalls`), villages, footsteps, bicycle and passing cars. One fixed audio graph; nature goes to the `nature` mixer group („Loodus“), the rest to `effects`. Tested in `test_vehicle_sounds.py` |
| `voices.js` | Generated by `python3 tools/make_voices.py` (needs ffmpeg and access to `api.tartunlp.ai`; records only new lines). Never edit by hand |
| `pack.py` | Packs the files in its `scripts` list. Add new script files there |
| `three.min.js` | Three.js 0.160.0. Don't edit |
| `Hiiumaa.html` | Generated from the source files by `python3 tools/pack.py`. Never edit by hand |
| `Hiiumaa.exe` | Generated by `build.sh`. See "Windows EXE" |

After changing a source file, run `python3 tools/pack.py` and commit `Hiiumaa.html` with it. The game must keep working offline.

## Where things are

Search for these names, since line numbers move.

| In `game.html` | Look for |
|---|---|
| Coastline data (don't edit by hand) | `coast` |
| Drawing helpers | `box`, `dot`, `line`, `txt`, `at` |
| Places, characters and roads | `places`, `roads` |
| 2D map drawing | `pine`, `landmark`, `rider`, `draw` |
| Saved game and quest | `state`, `save`, `target`, `act` |
| Movement and pathfinding | `safe`, `go`, `update` |
| Input | `window.onkeydown`, `canvas.onpointerdown` |

| In `world.js` | Look for |
|---|---|
| Horse and player models | `horseModel`, `player`, `animatePlayer` |
| Crystals and boost | `collect`, `boost` |
| Clicks on the screen | `hudClick` |
| Graphics quality, setup, rendering | `quality`, `setupWorld`, `renderWorld` |
| Heltermaa sprint | `circuit`, `buildRace`, `raceUpdate` |

| In the other files | Look for |
|---|---|
| Height of the ground, distance to road or shore | `ground`, `roadGap`, `shoreGap` in `look.js` |
| Terrain, water, roads, trees, meadow | `makeTerrain`, `makeWater`, `makeRoads`, `makeTrees` (shapes in `treeModels`, needles in `leafAtlas`, `barkTexture`), `makeUnderPlants`, `makeMeadow` in `look.js` |
| Buildings and people | `supermarket`, `house`, `landmarkBuilding`, `person`, `beggars` in `town.js` |
| Cars | `blenderCar` in `fleet.js`, `makeCars`, `placeCars`, `resetCars`, `driveCar`, `toggleCar` in `car.js`; `driveFourWheels` in `drive.js` |
| Police | `crime`, `updatePolice`, `sightBlocked`, `lastSeen`, `busted`, `officerLook`, `officerLines` in `play.js` |
| Walking and running | `gait`, `walkHero` (steering), `strideHero` (legs, arms, hips) in `body.js`; `animateHero` picks between it, crouching and riding |
| The men outside Selver | `beggars`, `restBeggar`, `updatePeople` in `town.js`; `rest` says how one sits or sleeps while nobody is near |
| Blinking, talking, expressions and looking at the player | `liveFace`, `feel`, `moods` in `pose.js`. They move `mime`, the morph targets named in `figureMoves`. `feel(person, "glad")` (or `shock`, `angry`) shows a mood; call it every frame or give it a time. `updatePeople` calls it for everyone in `people`, `trafficTick` for walkers. Pass the speaker to `speak` or as `who` in `bubble`, and their mouth follows the voice |
| Looks of people | `heroLook` in `play.js`, `wearLook` and `figureStyle` in `figure.js`, `giverLooks` in `action.js` |
| Shop, weapons, places | `goods`, `gadgets`, `sights`, `clearSpot` in `action.js` |
| Missions | `storyDrives`, `sideDrives` in `missions.js`; `startDrive`, `updateMissions` in `play.js` |
| Journal campaign | `logbook` in `story.js`; `progress`, `mission`, `brief`, `validateAlbum` in `journal.js` |
| Screen | `hud`, `prompts` in `hud.js` |
| Island map | `paintMap`, `drawIsland`, `atlas`, `mapTap`, `directions`, `placePicture` in `maps.js` |
| Villages, landmarks | `villages`, `landmarks`, `makeVillages`, `plot` in `atlas.js` |
| Plane, boats, parachute | `craft`, `craftRules`, `flyPlane`, `sailBoat`, `glide`, `errand`, `makeCrafts` in `craft.js` |
| Kõpu ladder | `tower`, `makeLadder`, `climbLadder`, `ladderHero`, `ladderCamera` in `ladder.js`. Climbing is a `craft` of the kind `ladder` |
| Prison | `makePrison`, `sendToJail`, `jailKey`, `updatePrison` in `prison.js`; the escape is `updateGuards`, `trackEscape`, `catchFugitive`. `s.escape` holds the seconds left when the bars gave way, 0 when nobody is escaping |

All files are packed into one script, so they share one set of names. Search all of them before you add a new top-level name.

## Positions

The island is 2750 × 2225 m, 2.5 times the original map. Coastline, roads, places, villages and story steps are written in the original **map units**, and `scale.js` turns them into metres once at startup. After that every position in the game is in metres.

- Write a new position in map units and pass it through `worldAt(x, z)`, or `widen([x, z])` for an array in a list. Positions in `storyDrives` are widened for you.
- Kärdla and the airport have the same numbers in both systems.
- Each place keeps its own size. The circles in `scale.js` list these areas. Add a circle for a new place outside them, and build around `worldAt` of its centre with plain metres.
- Terrain comes in 56 m pieces from `showGround`. `ground`, `offRoad` and `shoreGap` work everywhere, with or without a piece.
- `s.map` is 2 in new saves. Older saves are moved once by `widerSave`.

## Adding things

Small steps are easiest to review. One mission, one building or one car per pull request is fine.

- **A story mission:** append to `storyDrives` in `saarelood.js`, after `missions.js` and `vehicle.js` have supplied the first seven. The comment at the top of the file lists every step option. Add its conversation to `sagaTalk` in `saga.js` (your line, then the reason why it matters for the plot) and record the voices. `call: true` also offers it by phone (`updateCall` in `phone.js`), and `checkpoint: true` on a step lets a failed run go on from there (`s.checkpoint`). Never reorder the list, because saved games store how many are done. The test plays every mission by itself, checks that each target can be reached, and checks the pay.
- **A side job:** add an entry to `sideDrives`, then a key for it in `phoneKey` and an icon in `phoneApps` in `phone.js`.
- **A village home:** `lots` are found and turned towards the road automatically. Change measures in `homeKinds`; keep room for the yard.
- **A building or person:** use `house` or `person` in `town.js`. Buildings need an entry in `obstacles`, or players walk through them. Keep moving people out of that static list. Use `walkPastPeople` for walking clearance and `traceAction` for posed body parts. School patrol, pupils, walkers and passengers stay outside the target list.
- **A road:** add it to the end of `mapRoads` in `game.html`, because crystals are numbered along the roads. Where it crosses shallow water, add its ends to the list above `dams`. The test checks that new roads are dry and free.
- **A forest track, field, bus stop or signpost:** add a row in `byways.js` in map units. Tracks are outside `roads`, so the GPS and the crystals leave them out. `onTrack(x, z)` is the distance to the closest one. `test_island.py` checks that tracks are dry and free.
- **A village or landmark:** add a row to `villages` or `landmarks` in `atlas.js` with x = (longitude - 22) * 1000 and z = (59.12 - latitude) * 1930 (map units). The map, the search and the name sign pick it up. `landmarks` are unpacked in order in `makeVillages`. Don't copy map data from other services.
- **A vehicle:** add a row to `fleetSpots` in `fleet.js` with its own number plate, or a new kind to `fleet`. A new four-wheeled kind needs a `plan(...)` row in `tools/make_cars.py` (measures in metres, profile points from a side drawing; `-- --render folder kind` draws a studio picture), then run it without names. Bumpers, frames, seams, lamp bowls, mouldings and the fuel flap come from `plan` and `details` for every car; `moulding`, `bumper`, `flap` and `lid` change them. A cut that removes nothing stops the script. It also needs a row in `carSpecs`, in `economy.cars` and in the targets of `test_driving.py`. The test drives every kind and counts all vehicles.
- **A plane or boat:** give it a model that faces -z, a row in `craftRules` and an `addCraft` call in `makeCrafts`. `craft` is what the player steers and is never saved. While it is set, `update` calls `steerCraft` instead of walking, `craftKey` takes the keys, and `save` stores the last dry place. Use `insideFerry` for both directions of boat and ferry contact. Like story missions, active mail and net jobs continue after a police fine.
- **A shop item, weapon or special place:** add an entry to `goods`, `gadgets` or `sights` in `action.js`. Saved games store `sights` by index, so add new ones at the end. Positions go through `clearSpot`, which moves them off roads and buildings.
- **A person's look:** pass `coat`, `legs`, `hair`, `beard`, `top` (`jacket`, `shirt`, `tee`, `tank`, `print`, `overalls`), `shorts`, `long`, `slim` or `glasses`. `long` and `slim` together make a woman. Face and hairstyle follow from the colours, or set `face` (`m0`–`m3`, `f0`–`f2`).
- **A recorded movement:** add a clip to `clips` in `tools/make_moves.py`, run it, then `playMove(person, "name", dt)` each frame. `person` returns what it needs, and `heroRig()` gives the same for the hero. `getUpBack` and `getUpFront` are ready for getting up after a fall. Keep the CMU credit at the top of `moves.js`.
- **A spoken line:** write it as `Name • text`, give new speakers a voice in `cast` in `make_voices.py`, run `python3 tools/make_voices.py`, then `python3 tools/pack.py`. Lines without a clip stay silent.
- **A setting:** add one row to `groups` in `settings.js` and read it as `prefs.id`. The comment above `sections` explains the fields and how to add a group.
- **Screen texts:** use the colours in `ui` and the fonts `uiFont` and `uiTitle`. `keycap`, `promptRow`, `title` and `goalCard` in `hud.js` draw the shared shapes, and `appIcons` in `phone.js` holds the phone icons.
- **Brand names:** cars have parody names (WMB, Obel, Wolksvagen, Skooda, Mertsedees, Ponyche). Internal kinds such as `e36`, number plates and the saved field `bmws` keep theirs.
- **A key:** taken are W A S D, Shift, Space, U (crouch), E, F (in and out, G still works), V (camera, F1 still works), 0 (roadside job GPS), B, M, R, X, T, C, Q, H, N, P, K, O, L, I, Y (weather), Z, J (workshop), Tab, 1–4, 5 (GLS recovery), 8 (clothes shop), Ä (car dealer), 9 (roadside help), F2 (free look) and F11 (fullscreen). The other digits belong to the phone and menus. The F, V and 0 layout needs 3D; with `classicMode` J is the journal and V the minigames. Escape and comma open settings during play.

## Agreed limits

- Weapons and fists stay playful: no blood, no injuries, and the officer Liida is never a target. Her character uses only her first name.
- Characters are original. Reference pictures give clothing and proportions, not a real person's or another game's face.

## Keeping it fast

- The same geometry many times over: use `InstancedMesh`, split into areas so that areas out of view are skipped.
- Merge the parts of a model with `compact`. Each material is one draw call.
- Tree models use `ownRandom`, and `makeTrees` sets `lookSeed` before planting. Keep both, or every tree on the island moves.
- Give far objects a cheaper version. Trees switch to flat pictures at 46 m, terrain has two detail levels, and grass only exists around the camera.
- Put anything expensive behind `lite`, which the Q key and slow computers turn on.
- Keep the CC0 panorama and coastal rocks embedded for offline play. Don't add downloaded models or pictures without checking the licence and the file size.

## Easy to break

- Code refers to `places` by index. Add new places at the end and never reorder them. The total of 10 is also written out in `draw`, `hud` and the test.
- Players have saved games in `localStorage.hiiu1`. New fields need a default, and the meaning of old fields must not change. The save is read before the packed scripts run, so functions that check it (`savedBuilds`, `savedTrials`) can't use a top-level `const`: the error would silently start a new game.
- Scenery comes from the seeded `rnd()`, shared by all files. An extra `rnd()` call shifts everything placed after it.
- A car or building placed on a mission spot blocks the path finder. `go` then refuses the trip.
- `validateAlbum` in `journal.js` copies only the fields it knows. Add a new saved field there or in `driveSave`, or restoring a backup loses it.
- The 2D fallback must work without WebGL. The test covers both modes.
- Text the player sees is in Estonian.

## Test

```sh
python -m pip install playwright
python -m playwright install --with-deps chromium
python3 tests/test_game.py
python3 tests/test_tour.py
python3 tests/test_driving.py
python3 tests/test_economy.py
python3 tests/test_jobs.py
python3 tests/test_island.py
python3 tests/test_jobs.py
```

The test starts its own web server and plays the quest in 3D and in 2D. It tests `Hiiumaa.html`, so run `python3 tools/pack.py` first. If a browser is already installed, skip the second command and set `CHROMIUM` to its path. After a change to the campaign or minigames, also run `test_puzzles.py`, `test_arcade.py` and `test_campaign.py`. For visual changes, also look at the game in a browser.

## Automatic game releases

The publishing jobs use the stable GitHub repository ID so transfers do not disable them. For a tagged release add Estonian notes under `docs/releases/vX.Y.Z.md`, test and build the game, then push the matching version tag when authorized. `release.yml` verifies that the EXE embeds the HTML before attaching both, the bundled WebView2 licence, SHA256SUMS.txt and Hiiumaa-vX.Y.Z.zip. The ZIP contains the downloads and their checksums. The separate checksum file also covers the ZIP. Existing releases (including drafts) only receive missing files. Run `python tests/test_release_workflow.py` to test publishing offline with Bash, jq and sha256sum.

The owner enabled automatic publishing in `.github/workflows/check.yml` for `maidla63/Hiiumaasimulaator`. Keep work in draft until ready. After the read-only game tests, the separate publish job can push the tested merge and an EXE-only commit to main for same-repository, non-draft game PRs by Kosminisk, nfinity2 and maidla63. It also checks the EXE on main pushes. Workflow, launcher and other out-of-scope changes need manual review. If the branch or base moves, rerun checks on an up-to-date PR. Do not force-push.

## Windows updater

The home view in `updater/home.h` uses JPEG resources from `updater/icon.rc` and the first three topic headings of the log, formatted as `TOPIC    /    Headline`.

`updater/main.c` builds the separate HiiumaaLauncher.exe via `ZIG="python -m ziglang" sh tools/build-updater.sh`. Keep the versioned ZIP line in the external SHA256SUMS.txt. The updater reads its version and verifies the game with the Hiiumaa.exe line. Update docs/Arenduslogi.txt before tagging. The ZIP also contains the updater and the log. Test the parser with `cc tests/test_updater.c -o /tmp/test_updater && /tmp/test_updater`.

## Windows EXE

`launcher.rc` embeds the launcher icon from `hiiumaa.ico`; it does not change in-game graphics.

`Hiiumaa.exe` contains a copy of `Hiiumaa.html`, so the committed EXE is out of date after a game change until it is rebuilt. GitHub Actions builds a fresh one for every pull request and for `main`; download it from the run's artifacts.

`launcher-version.rc` supplies the Windows file and product details. Before a new `vX.Y.Z` tag, update both `HIU_VERSION_NUM` (`X,Y,Z,0`) and `HIU_VERSION_TEXT` (`"X.Y.Z"`), rebuild, and verify the version in the EXE's Windows Properties → Details.

Update the committed EXE only when your user asks for a release: branch from the latest `main`, run `sh tools/build.sh` (Zig 0.13.0), and commit only the EXE. Without Zig installed:

```sh
python -m pip install ziglang==0.13.0
ZIG="python -m ziglang" sh tools/build.sh
```

After building the versioned EXE, run `ISCC.exe tools\installer.iss` on Windows with Inno Setup 6. The optional per-user installer in `dist/Hiiumaa-Setup.exe` inherits the EXE version. Keep generated installers out of Git. Run `tests\test_installer.ps1` with ISCC on PATH to compile and check the version without installing. On a disposable Windows account, check the Start shortcut, both desktop shortcut choices and that uninstall keeps the shared WebView profile unless deletion is confirmed.

## Review guidelines

Look first for a broken quest, broken saved games, changed `places` order, lost work from the other branch, and unrelated reformatting.
