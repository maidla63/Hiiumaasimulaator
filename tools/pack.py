"""Pack the game sources into Hiiumaa.html. Add new script files to `scripts`."""
from pathlib import Path


root = Path(__file__).resolve().parents[1]


def read(name, folder="src"):
    return (root / folder / name).read_text(encoding="utf-8")


scripts = ["economy.js", "world.js", "view.js", "sculpt.js", "figures.js", "figure.js", "moves.js", "pose.js", "sky.js", "soil.js", "look.js", "tree-contact.js", "byways.js", "shore.js", "town.js", "atlas.js", "homes.js", "tegevused.js", "square-art.js", "square.js", "kardla-houses.js", "kardla-port.js", "island-pins.js", "prison.js", "carbodies.js", "carmodels.js", "car.js", "drivers.js", "drive.js", "z3.js", "z3-route.js", "fleet.js", "bodywork.js", "lamps.js", "patrol.js", "missions.js", "vehicle.js", "saarelood.js", "saaremalu.js", "saga.js", "cargo.js", "coastlife.js", "liida.js", "signs.js", "body.js", "seat.js", "play.js", "wardrobe.js", "action.js", "phone.js", "island.js", "scooter-model.js", "scooter.js", "autoshop.js", "salon.js", "tuning.js", "hud.js", "maps.js", "real-data.js", "real-elevation-data.js", "real-elevation.js", "real-roofs.js", "real-facades.js", "real-buildings.js", "real-terrain.js", "real-roads.js", "real-gps.js", "real-traffic.js", "real-woods.js", "real-square.js", "real-shops.js", "real-quays.js", "real-harbours.js", "real-marinas.js", "real-kaina.js", "real-posti.js", "real-opening.js", "real-photo.js", "real-kopu.js", "real-road-trial.js", "real-police.js", "real-wrong-key.js", "real-ferry-story.js", "real-save.js", "real-taxi.js", "real-boats.js", "real-flight.js", "real-nets.js", "real-map.js", "jobs.js", "planemesh.js", "flight.js", "craft.js", "ladder.js", "voices.js", "voice.js", "sounds.js", "ambience.js",
           "story.js", "tables.js", "puzzles.js", "arcade.js", "journal.js", "traffic.js", "atmosphere.js", "settings.js", "shoproom.js", "workbench.js", "work.js", "wildlife-model.js", "wildlife.js", "community.js", "opening.js", "menu.js", "webgpu-look.js"]
html = read("game.html")
html = html.replace("/* THREE */", read("three.min.js", "vendor") + "\n/*\n" + read("THREE-LICENSE", "vendor") + "\n*/")
html = html.replace("/* KARDLA */", read("kardla.js"))
html = html.replace("/* SCALE */", read("scale.js"))
html = html.replace("<!-- JOURNAL -->", read("journal.html"))
html = html.replace("<!-- SETTINGS -->", read("settings.html") + read("menu.html"))
html = html.replace("/* SCRIPTS */", "\n".join(map(read, scripts)))
(root / "Hiiumaa.html").write_bytes(html.encode("utf-8"))
