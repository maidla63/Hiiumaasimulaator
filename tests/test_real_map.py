"""Check the packed offline island, including the actual keyboard path."""
import base64
import gzip
import json
import math
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
encoded = (root / "src/real-data.js").read_text().split('"')[1]
data = json.loads(gzip.decompress(base64.b64decode(encoded)))
# Catch a compressed or exaggerated island even when individual buildings still fit.
land_x = [x for polygon in data["land"] for ring in polygon for x in ring[::2]]
land_z = [z for polygon in data["land"] for ring in polygon for z in ring[1::2]]
assert 64_000 < max(land_x) - min(land_x) < 66_000
assert 44_000 < max(land_z) - min(land_z) < 46_000
assert 32_500 < math.hypot(*data["names"]["Kõpu tuletorn"]) < 33_000

houses = data["buildings"]
assert len(houses) == 17558 and sum(b[1] > 0 for b in houses) == 4226
assert all(h and all(len(r) >= 6 and len(r) % 2 == 0 for r in rings)
           for _, h, *rings in houses)
by_id = {i: (h, ring[:2]) for i, h, ring, *_ in houses}
assert by_id[31299699] == (13, [-23.19, -108.46])
assert by_id[251781723] == (14, [967.2, 884.17])
assert by_id[1304839791] == (5, [-16.72, -12.58])

# Check every exported Blender eave against the four original, unrotated
# corners (the modeller can start on either short side).
blob = (root / "src/real-roofs.js").read_text().split('"')[1]
roofs = json.loads(gzip.decompress(base64.b64decode(blob)))
assert len(roofs) == 13458
for fid, height, ring, *_ in houses:
    if str(fid) not in roofs:
        continue
    xyz, triangles = roofs[str(fid)]
    corners = {(round(ring[0] + xyz[i], 2), round(ring[1] + xyz[i+2], 2))
               for i in range(0, 12, 3)}
    assert corners == set(zip(ring[::2], ring[1::2])), fid
    assert 0 < xyz[1] < xyz[13] and abs(xyz[13] - abs(height)) <= .001, fid
    assert len(triangles) % 4 == 0 and all(0 <= i < len(xyz)//3
                                          for n, i in enumerate(triangles) if n % 4), fid

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),
                                 args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width": 1280, "height": 800})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.add_init_script("""window.requestAnimationFrame=()=>0;
        localStorage.hiiuSettings=JSON.stringify({opening:false,menu:false,quality:2})""")
    page.route("http://localhost/game", lambda r: r.fulfill(
        path=root / "Hiiumaa.html", content_type="text/html; charset=utf-8"))
    page.goto("http://localhost/game", timeout=300000)
    press = page.keyboard.press
    page.evaluate("""() => {
      const write=ctx.fillText.bind(ctx);
      ctx.fillText=(text,...args)=>{window.labels.push(text);write(text,...args)};
    }""")

    def check_phone(photo):
        # A key can toggle the logical flag even if the screen never rises.
        press("p")
        assert page.evaluate("""() => {
          window.labels=[];
          renderWorld(.1);
          return phone && phoneSlide > .8 && labels.includes('Kuller') &&
            phoneProp.visible === s.foot;
        }""")
        if os.getenv("MAP_PHOTOS"):
            page.screenshot(path=Path(os.environ["MAP_PHOTOS"]) / (photo + ".jpg"), timeout=180000)
        press("p")
        assert page.evaluate("() => {renderWorld(.1); return !phone && phoneSlide < .1 && !phoneProp.visible}")

    check_phone("telefon")
    press("m")
    before = page.evaluate("[s.x,s.y,s.story]")
    press("1")
    assert page.evaluate("mapOpen && realIsland.active")
    page.evaluate("realIsland.enter()")
    assert page.evaluate("realIsland.ready"), errors

    def draw(expected, photo=None):
        labels = page.evaluate("()=>{window.labels=[];drawIsland();return labels.join(' ')}")
        print(labels, flush=True)
        assert expected in labels, labels
        if photo and os.getenv("MAP_PHOTOS"):
            page.screenshot(path=Path(os.environ["MAP_PHOTOS"]) / (photo + ".jpg"))

    # The map has a separate dome so travel cannot move the campaign sky.
    assert page.evaluate("""() => {
      const render=renderer.render, original=scene.userData.sky;
      const pos=original.position.clone();
      let valid=false;
      renderer.render=function(area,eye){
        const dome=area.children.find(m=>m.material?.uniforms?.clouds);
        valid=dome && dome!==original && dome.position.equals(eye.position) &&
          dome.material.uniforms.clouds.value===original.material.uniforms.clouds.value &&
          dome.material.uniforms.clouds.value.isCubeTexture && dome.renderOrder < -30;
        return render.call(this,area,eye);
      };
      try { window.labels=[]; drawIsland(); } finally { renderer.render=render; }
      return valid && original.position.equals(pos);
    }""")
    draw("Kärdla Keskväljak", "keskvaljak")
    assert page.evaluate("""() => {
      const area=new T.Group(), square=detailKardla(area,T);
      const bus=area.getObjectByName("Keskväljak · peatused");
      const zebra=area.getObjectByName("Kärdla · ülekäigurajad");
      if(!bus || bus.count!==4 || !zebra || zebra.count!==32)return false;
      const front=new T.Matrix4(),back=new T.Matrix4();
      for(const signs of [bus,zebra]) for(let i=0;i<signs.count;i+=2){
        signs.getMatrixAt(i,front); signs.getMatrixAt(i+1,back);
        const a=new T.Vector3(0,0,1).transformDirection(front);
        const b=new T.Vector3(0,0,1).transformDirection(back);
        if(a.dot(b)>-.999 || front.determinant()<=0 || back.determinant()<=0)return false;
      }
      return square.blocked(-21.3,33.6) && square.blocked(-39.8,31.9) &&
        !square.blocked(-29.82,7.74,1.18) && !square.blocked(-30.13,62.37,1.18);
    }""")
    for term, expected in [("rookopli", "Rookopli"), ("idapeatus", "Keskväljak · idapeatus"),
                           ("laanepeatus", "Keskväljak · läänepeatus")]:
        press("/")
        page.keyboard.type(term)
        press("Enter")
        draw("1:1   /   " + expected, term)
    press("Home")
    draw("1:1   /   Kärdla Keskväljak")
    assert page.evaluate("""() => {
      const t=postiSlot*120+35;
      return z3Route.parked && !!z3Route.clerk &&
        postiWalkTime(t,postiSlot,true)===35 && postiWalkTime(t,postiSlot,false)===-1 &&
        postiWalkTime(t+120,postiSlot,true)===-1 && postiWalkTime(t+71,postiSlot,true)===-1;
    }""")
    press("/")
    page.keyboard.type("posti tn 1")
    press("Enter")
    page.evaluate("clock=postiSlot*120+35.5")
    # Near trees reuse the campaign geometries. Distant trees must use
    # the rendered atlas, not just another low-poly version of the crown.
    assert page.evaluate("""() => {
      const render=renderer.render;
      let valid=false;
      renderer.render=function(area,eye){
        const close=area.children.filter(m=>m.isInstancedMesh && m.visible &&
          nearTrees.some(pair=>pair.some(model=>model.geometry===m.geometry)));
        valid=close.some(m=>m.count>0 && m.count<=m.instanceMatrix.count) &&
          area.children.some(m=>m.geometry?.attributes.spot && m.geometry.attributes.kind &&
            m.material.map?.isRenderTargetTexture && m.geometry.instanceCount>0);
        return render.call(this,area,eye);
      };
      try { drawIsland(); } finally { renderer.render=render; }
      return valid;
    }""")
    draw("Posti tn 1", "posti")
    page.evaluate("clock+=120")
    draw("Posti tn 1")
    press("Home")
    press("g")
    draw("km/h")
    press("g")
    draw("Jalgsi")
    for term, expected in [("kardla kool","Kärdla Kool"), ("kardla pohikool","Kärdla Põhikool"),
                           ("selver", "Selver"), ("hiiu konsum", "Coop Hiiu Konsum"),
                           ("kaina", "Käina"), ("ristna tuletorn", "Ristna tuletorn"),
                           ("tahkuna tuletorn", "Tahkuna tuletorn"), ("kopu tuletorn", "Kõpu tuletorn")]:
        press("/")
        page.keyboard.type(term)
        press("Enter")
        draw("1:1   /   " + expected, term)
        if term == "kopu tuletorn":
            # Cast against the actual 3D terrain, not just the input height data.
            press("F1")
            relief = page.evaluate("""() => {
              const render=renderer.render;
              let sample;
              renderer.render=function(area,eye){
                const terrain=area.getObjectByName("Hiiumaa 1:1 · maapind");
                area.updateMatrixWorld(true);
                const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0),0,160);
                function ground(x,z){
                  ray.ray.origin.set(x,150,z);
                  return ray.intersectObjects(terrain.children,false)[0]?.point.y;
                }
                const {x,y,z}=eye.position, road=[], tower=area.getObjectByName("Kõpu tuletorn");
                area.traverse(mesh=>{
                  if(mesh.name!=="Hiiumaa 1:1 · sõiduteed"||road.length>=16)return;
                  const {position,paintHeight}=mesh.geometry.attributes, indices=mesh.geometry.index.array;
                  for(let i=0;i<indices.length && road.length<16;i+=3){
                    const a=indices[i],b=indices[i+1],c=indices[i+2];
                    const px=(position.getX(a)+position.getX(b)+position.getX(c))/3;
                    const pz=(position.getZ(a)+position.getZ(b)+position.getZ(c))/3;
                    if(Math.hypot(px-x,pz-z)>180)continue;
                    const py=(position.getY(a)+position.getY(b)+position.getY(c))/3;
                    const lift=(paintHeight.getX(a)+paintHeight.getX(b)+paintHeight.getX(c))/3;
                    const surface=ground(px,pz);
                    if(Number.isFinite(surface))road.push(py-surface-lift);
                  }
                });
                sample={eye:y, ground:ground(x,z), tower:tower.position.y,
                  lower:ground(x+160,z), road, tiles:terrain.children.length};
                return render.call(this,area,eye);
              };
              try { window.labels=[];drawIsland(); } finally { renderer.render=render; }
              return sample;
            }""")
            assert 59 < relief["ground"] < 66 and 64 < relief["tower"] < 68, relief
            assert abs(relief["eye"] - relief["ground"] - 1.69) < .02, relief
            assert relief["ground"] - relief["lower"] > 2 and 0 < relief["tiles"] <= 121, relief
            assert len(relief["road"]) == 16 and max(map(abs, relief["road"])) < .015, relief
            press("F1")
        if term in ("selver","kardla kool","kardla pohikool","hiiu konsum"):
            fid = {"selver":251781723,"hiiu konsum":31299699}.get(term,220617690)
            press("h")
            draw(str(fid))
            # First person puts the camera exactly at the player's feet in x,z.
            press("F1")
            x,z = page.evaluate("""() => {
              const render=renderer.render;
              let point;
              renderer.render=function(area,eye){
                point=[eye.position.x,eye.position.z];
                return render.call(this,area,eye);
              };
              try { drawIsland(); } finally { renderer.render=render; }
              return point;
            }""")
            for _,_,*rings in houses:
                for ring in rings:
                    if not min(ring[::2])-12<x<max(ring[::2])+12 or not min(ring[1::2])-12<z<max(ring[1::2])+12:
                        continue
                    for i in range(0,len(ring),2):
                        a,b=ring[i-2],ring[i-1]
                        dx,dz=ring[i]-a,ring[i+1]-b
                        t=max(0,min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz or 1)))
                        assert (x-a-t*dx)**2+(z-b-t*dz)**2>=144, (term,x,z,a,b)
            press("F1")
    for term, expected in [("heltermaa", "Heltermaa sadam"), ("soru", "Sõru sadam"),
                           ("kaina kirik", "Käina kirik"), ("tuuletorn", "Elamuskeskus Tuuletorn"),
                           ("orjaku sadam", "Orjaku sadam"), ("kardla sadam", "Kärdla sadam"),
                           ("kalana sadam", "Kalana sadam"), ("soru piletikassa", "Sõru piletikassa"),
                           ("heltermaa piletikassa", "Heltermaa piletikassa")]:
        press("/")
        page.keyboard.type(term)
        press("Enter")
        draw("1:1   /   " + expected, term)
        if term == "soru":
            assert page.evaluate("""() => {
              const render=renderer.render;
              let valid=false;
              renderer.render=function(area,eye){
                area.traverse(m=>{
                  if(m.renderOrder!==-30 || !m.visible || !m.material?.isMeshStandardMaterial)return;
                  const sh={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,
                    fragmentShader:T.ShaderLib.standard.fragmentShader};
                  m.material.onBeforeCompile(sh,this);
                  const pixels=sh.uniforms.depths.value.image.data;
                  valid=!!sh.uniforms.ripples.value && sh.fragmentShader.includes("float foam=") &&
                    pixels.some(v=>v<65) && pixels.some(v=>v===255);
                });
                return render.call(this,area,eye);
              };
              try { drawIsland(); } finally { renderer.render=render; }
              return valid;
            }""")
        if term.endswith("piletikassa"):
            press("g")
            draw("km/h")
            press("g")
    press("Home")
    draw("Kärdla Keskväljak")
    press("Escape")
    assert page.evaluate("mapOpen && !realIsland.active")
    assert before == page.evaluate("[s.x,s.y,s.story]")
    press("m")
    assert page.evaluate("!mapOpen")
    page.evaluate("s.foot=true")
    check_phone("telefon-parast-kaarti")
    # Test the rendered reveals and walking collision separately. The church
    # floor follows all 12 corners, including the small northern room.
    assert page.evaluate("""data => {
      const room=new T.Group();
      const site=detailKaina(room,T,{},data);
      room.updateMatrixWorld();
      function hit(x,y,z,dx,dy,dz,range) {
        const ray=new T.Raycaster(new T.Vector3(x,y,z),new T.Vector3(dx,dy,dz),0,range);
        return ray.intersectObjects(room.children).length>0;
      }
      return !site.blocked(1673.65,18805.35) && !site.blocked(1657.78,18783.7) &&
        site.blocked(1669.6,18805.3) && site.blocked(1693.2,18815.6) &&
        !hit(1673.65,1.65,18807,0,0,-1,3) && !hit(1669.6,3,18807,0,0,-1,3) &&
        hit(1669.6,1,18807,0,0,-1,3) && hit(1686,1,18774,0,-1,0,1);
    }""", [b for b in houses if b[0] in {1123673924, 1124458195, 215388991, 215390004, 1123423126}])
    # Exact same-segment distances and no driving shortcuts over water or footpaths.
    page.evaluate("""() => {
      const network = buildRealRoutes([
        ["residential",0,0,100,0,200,0],["stream",200,0,300,0],
        ["footway",200,0,300,0],["residential",300,0,400,0],
        ["service",150,15,160,15],
      ]);
      if (network.find([20,0],[50,0])?.metres!==30 ||
          network.find([20,0],[160,0])?.metres!==140 ||
          network.find([20,0],[160,15])?.metres!==140 ||
          network.find([50,0],[350,0])!==null) throw Error("Street graph topology");
    }""")
    route_lengths = [
        ("kaina", 19_000, 22_000), ("kopu tuletorn", 39_000, 43_000),
        ("heltermaa sadam", 24_000, 28_000), ("soru sadam", 42_000, 47_000),
    ]
    page.evaluate("mapOpen=true;realIsland.enter()")
    press("/")
    page.keyboard.type("Rookopli")
    press("Enter")
    for destination, low, high in route_lengths:
        press("/")
        page.keyboard.type(destination)
        press("Shift+Enter")
        actual = page.evaluate("""() => {
          const render=renderer.render;
          let geometry;
          renderer.render=area=>{geometry=area.getObjectByName("Hiiumaa 1:1 · GPS")?.geometry;};
          try { window.labels=[];drawIsland(); } finally { renderer.render=render; }
          return {labels, segments:(geometry?.getIndex().count || 0)/6};
        }""")
        assert actual["segments"] > 100, actual
        label = next(line for line in actual["labels"] if "km teed mööda" in line)
        km_number = label.split(" km ")[0].replace(",",".").replace("\u00a0","")
        assert low < 1000*float(km_number) < high, (destination, actual)
        draw("1:1   /   Rookopli")  # choosing GPS never moves the player
    press("x")
    assert page.evaluate("""() => {
      const render=renderer.render;
      let cleared=false;
      renderer.render=area=>{cleared=!area.getObjectByName("Hiiumaa 1:1 · GPS");};
      try { window.labels=[];drawIsland(); } finally {renderer.render=render;}
      return cleared;
    }""")
    press("Escape")
    press("m")
    assert page.evaluate("!realIsland.active && !mapOpen")
    # Traffic has real map actors and yields without changing campaign traffic.
    assert page.evaluate("""() => {
      const area=new T.Group(), source=new T.Group();
      const network={nearbyTraffic:()=>[[[0,-200],[0,0],[0,250]]]};
      const cars=makeRealTraffic(area,network,[source],()=>new T.Group());
      const original=JSON.stringify(traffic.map(t=>[t.at,t.speed]));
      cars.tick(0,0,0,false);
      const car=area.children[0];
      if(!car || Math.abs(car.position.x+1.35)>.001 || car.position.z!==-200)
        throw Error("Cars did not enter the right lane on the scale map");
      if(cars.blocks(1.12,car.position.z,1.18))
        throw Error("A car blocked the opposite lane without touching it");
      for(let i=0;i<320;i++)cars.tick(.1,0,0,false);
      if(car.position.z < -8 || car.position.z > -3.299 || !cars.blocks(car.position.x,car.position.z,.38))
        throw Error("A metre-scale car failed to stop for a walker: " + car.position.z);
      for(let i=0;i<140;i++)cars.tick(.1,10,0,false);
      if(car.position.z<22)throw Error("Traffic did not resume after the player moved");
      cars.tick(.1,900,900,false);
      if(area.children.includes(car))throw Error("Far traffic was not removed");
      const endArea=new T.Group();
      let starts=0;
      const endNetwork={nearbyTraffic:()=>starts++===0 ? [[[0,-180],[0,-40],[0,130]]] : []};
      const endTraffic=makeRealTraffic(endArea,endNetwork,[source],()=>new T.Group());
      for(let i=0;i<800;i++)endTraffic.tick(.1,10,110,true);
      if(endArea.children.length||endTraffic.blocks(-1.35,129.99,1.18))
        throw Error("Traffic abandoned a car in the lane at the end of its route");
      return original===JSON.stringify(traffic.map(t=>[t.at,t.speed]));
    }""")
    # Elevation keeps the official data in the same east/south metre grid.
    heights = page.evaluate("""async () => {
      const sample=new ArrayBuffer(8), view=new DataView(sample);
      [0,20,40,60].forEach((value,i)=>view.setInt16(i*2,value,true));
      const synthetic=makeRealElevation({x:0,z:0,step:50,width:2,height:2},sample);
      if(synthetic.at(25,25)!==3 || synthetic.at(-1,25)!==null)
        throw Error("Elevation grid interpolation");
      const bytes=Uint8Array.from(atob(realElevationData),c=>c.charCodeAt(0));
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
      const actual=makeRealElevation(realElevationGrid,await new Response(stream).arrayBuffer());
      return [actual.at(0,0),actual.at(-31457.5,9083.9),actual.at(-35000,-9500)];
    }""")
    assert 2 < heights[0] < 6 and 64 < heights[1] < 69 and heights[2] is None, heights
    page.evaluate("mapOpen=true;realIsland.enter()")
    press("/")
    page.keyboard.type("Rookopli")
    press("Enter")
    press("/")
    page.keyboard.type("kopu tuletorn")
    press("Shift+Enter")
    press("l")
    draw("Tee kõrgusprofiil")
    draw("Maapind · Maa- ja Ruumiamet 2021–2024")
    press("l")
    labels = page.evaluate("()=>{window.labels=[];drawIsland();return labels}")
    assert "Tee kõrgusprofiil" not in labels, labels
    press("x")
    press("Escape")
    press("m")
    # The full-scale mode is reachable on startup and saves separately.
    def open_real_menu():
        page.evaluate("prefs.menu=true;beginMenu();menuFrame(performance.now())")
        page.locator('#start [data-do="real"]').click()
        assert page.evaluate("mapOpen && realIsland.active && !startPanel.open")
        page.evaluate("realIsland.enter()")

    campaign = page.evaluate("() => {save();return [localStorage.hiiu1,s.x,s.y,s.story,clock];}")
    open_real_menu()
    assert page.evaluate("""() => {
      const render=renderer.render;
      let count=0;
      renderer.render=area=>{count=area.children.filter(c=>c.name==="Hiiumaa 1:1 · liiklus").length;};
      try { window.labels=[];drawIsland(); } finally {renderer.render=render;}
      return count>0 && count<=4;
    }""")
    assert page.evaluate("""() => {
      const render=renderer.render;
      renderer.render=()=>{};
      try { window.labels=[];frame(performance.now()+60000); }
      finally { renderer.render=render; }
      return realIsland.active;
    }""")
    after = page.evaluate("() => [localStorage.hiiu1 || null,s.x,s.y,s.story,clock]")
    assert after == campaign, (after[0] == campaign[0], after[1:], campaign[1:])
    press("/")
    page.keyboard.type("Rookopli")
    press("Enter")
    draw("Rookopli")
    press("Escape")
    assert page.evaluate("startPanel.open && !mapOpen && !realIsland.active")
    initial = page.evaluate("JSON.parse(localStorage.hiiuRealIsland)")
    assert initial["distance"] == 0
    page.locator('#start [data-do="real"]').click()
    page.keyboard.down("w")
    page.evaluate("""() => {
      let now=performance.now();
      const original=performance.now,render=renderer.render;
      performance.now=()=>now;
      renderer.render=()=>{};
      try {
        for(let i=0;i<20;i++){now+=50;drawIsland();}
      } finally {performance.now=original;renderer.render=render;}
    }""")
    page.keyboard.up("w")
    press("Escape")
    travelled = page.evaluate("JSON.parse(localStorage.hiiuRealIsland)")
    assert 0.5 < travelled["distance"] < 3, travelled
    assert math.isclose(travelled["distance"],
                        math.hypot(travelled["x"]-initial["x"], travelled["z"]-initial["z"]),
                        abs_tol=.001), travelled
    after = page.evaluate("() => [localStorage.hiiu1 || null,s.x,s.y,s.story,clock]")
    assert after == campaign, (after[0] == campaign[0], after[1:], campaign[1:])
    page.reload(timeout=300000)
    open_real_menu()
    restored = page.evaluate("""() => {
      const render=renderer.render, write=ctx.fillText;
      const labels=[];
      let position;
      renderer.render=(area,eye)=>{position=[eye.position.x,eye.position.z];};
      ctx.fillText=(label,...args)=>{labels.push(label);write.call(ctx,label,...args);};
      try { drawIsland(); } finally { renderer.render=render;ctx.fillText=write; }
      return {position,labels};
    }""")
    assert restored["position"] == [travelled["x"], travelled["z"]], (restored, travelled)
    assert "1:1   /   Rookopli" in restored["labels"], restored
    assert "Läbitud 0,002 km  ·  Maapind 3,2 m" in restored["labels"], restored
    # The first campaign job uses the real buildings, the designated car,
    # and the very same story index and money as the compact campaign.
    money = page.evaluate("s.money")
    press("/")
    page.keyboard.type("selver")
    press("Enter")
    press("e")
    offer = page.evaluate("s.realOpening")
    assert offer and offer["step"] == 0 and offer["parked"][:2] == [947, 927], offer
    assert page.evaluate("s.story === 0 && !drive")
    press("Home")
    assert page.evaluate("s.realOpening.at") == offer["at"]
    press("Escape")
    assert page.evaluate("JSON.parse(localStorage.hiiu1).realOpening.step === 0")
    # Use a saved on-foot checkpoint in the car park. No teleport should
    # occur while the quest is running through the user-facing controls.
    page.evaluate("s.realOpening.at=s.realOpening.parked.slice();save()")
    page.reload(timeout=300000)
    open_real_menu()
    assert page.evaluate("s.realOpening.step === 0")
    press("f")
    running = page.evaluate("s.realOpening")
    assert running["step"] == 1 and running["driving"] and 180 < running["left"] < 280, running
    assert page.evaluate("""() => {
      const probe=driveSave(s).realOpening;
      const invalid=savedRealOpening({...s.realOpening,left:-1},0);
      return probe.left===s.realOpening.left && probe.parked[0]===947 && invalid===null;
    }""")
    press("Escape")
    # An arrival on foot is not enough. Resume the car next to the school
    # and complete only after getting in and stopping at the marked spot.
    page.evaluate("""() => {
      Object.assign(s.realOpening,{at:[264,-90,0],parked:[264,-90,0],driving:false});
      save();
    }""")
    page.locator('#start [data-do="real"]').click()
    page.evaluate("realIsland.enter()")
    page.evaluate("drawIsland()")
    assert page.evaluate("s.story === 0 && s.realOpening.step === 1")
    press("g")
    page.evaluate("drawIsland()")
    assert page.evaluate("s.story === 1 && s.realOpening === null && !drive"), page.evaluate("s.realOpening")
    assert page.evaluate("s.money") == money + page.evaluate("storyDrives[0].pay")
    assert page.evaluate("JSON.parse(localStorage.hiiu1).story === 1")
    press("e")
    page.evaluate("drawIsland()")
    assert page.evaluate("s.money") == money + page.evaluate("storyDrives[0].pay")
    # Load from recorded checkpoints on the measured museum plot and quay.
    def photo_checkpoint(i):
        press("Escape")
        page.evaluate("""i => {
          const [x,z]=realPhotoStops[i].point;
          localStorage.hiiuRealIsland=JSON.stringify({x,z,angle:0,zoom:0,
              focus:"Pikk Maja",distance:0});
        }""", i)
        page.reload(timeout=300000)
        open_real_menu()
        return page.evaluate("""() => {
          const render=renderer.render;
          let at;
          renderer.render=(area,eye)=>{at=[eye.position.x,eye.position.z];};
          try {drawIsland();} finally {renderer.render=render;}
          return at;
        }""")

    first_at = photo_checkpoint(0)
    assert first_at == page.evaluate("realPhotoStops[0].point"), first_at
    press("e")
    assert page.evaluate("s.realPhoto === 1 && s.story === 1 && !drive")
    press("Home")
    assert page.evaluate("driveSave(s).realPhoto === 1")
    second_at = photo_checkpoint(1)
    assert second_at == page.evaluate("realPhotoStops[1].point"), second_at
    press("g")
    press("e")
    assert page.evaluate("s.realPhoto === 1"), "A driver could inspect the facade"
    press("g")
    press("e")
    assert page.evaluate("s.realPhoto === 2")
    quay_at = photo_checkpoint(2)
    assert quay_at == page.evaluate("realPhotoStops[2].point"), quay_at
    press("e")
    assert page.evaluate("s.realPhoto === 3")
    photo_checkpoint(0)
    press("e")
    assert page.evaluate("s.story === 2 && s.realPhoto === 0")
    assert page.evaluate("s.money") == money + page.evaluate("storyDrives[0].pay + storyDrives[1].pay")
    press("e")
    assert page.evaluate("s.story === 2"), "The photo story rewarded the player twice"
    # A full-scale round trip has separate deadlines and retains its leg on reload.
    def kopu_checkpoint(i):
        press("Escape")
        page.evaluate("""i => {
          const [x,z]=realKopuStops[i].point;
          localStorage.hiiuRealIsland=JSON.stringify({x,z,angle:0,zoom:0,
              focus:realKopuStops[i].name,distance:0});
        }""", i)
        page.reload(timeout=300000)
        open_real_menu()

    kopu_checkpoint(0)
    press("e")
    assert page.evaluate("s.realKopu?.leg === 0 && s.realKopu.left > 2500"), page.evaluate("s.realKopu")
    kopu_checkpoint(1)
    assert page.evaluate("s.realKopu.leg === 0 && driveSave(s).realKopu.left > 2500")
    page.evaluate("drawIsland()")
    assert page.evaluate("s.realKopu.leg === 0"), "On foot advanced the driving leg"
    press("g")
    page.evaluate("drawIsland()")
    assert page.evaluate("s.realKopu?.leg === 1 && s.realKopu.left > 2500"), page.evaluate("s.realKopu")
    kopu_checkpoint(0)
    page.evaluate("drawIsland()")
    assert page.evaluate("s.story === 3 && s.realKopu === null"), page.evaluate("s.realKopu")
    assert page.evaluate("s.money") == money + page.evaluate("storyDrives.slice(0,3).reduce((a,p)=>a+p.pay,0)")
    # The test drive reuses the real-road campaign checkpoints and fails cleanly on time.
    kopu_checkpoint(0)
    press("e")
    trial = page.evaluate("s.realTrial")
    assert trial and trial["leg"] == 0 and 230 < trial["left"] < 340, trial
    assert page.evaluate("driveSave(s).realTrial.leg === 0")
    page.evaluate("s.realTrial.left=.001")
    page.wait_for_timeout(20)
    page.evaluate("drawIsland()")
    assert page.evaluate("s.realTrial === null && s.story === 3")
    press("e")
    press("g")
    for leg in range(4):
        press("Escape")
        page.evaluate("""leg => {
          const {name,point:[x,z]}=realTrialStops[leg];
          localStorage.hiiuRealIsland=JSON.stringify({x,z,angle:0,zoom:0,focus:name,distance:0});
        }""", leg)
        page.reload(timeout=300000)
        open_real_menu()
        page.evaluate("drawIsland()")
        if leg < 3:
            assert page.evaluate("s.realTrial?.leg") == leg + 1
    assert page.evaluate("s.story === 4 && s.realTrial === null")
    assert page.evaluate("s.money") == money + page.evaluate("storyDrives.slice(0,4).reduce((a,p)=>a+p.pay,0)")
    # Real-scale patrols reach a stopped player and give up after losing sight.
    assert page.evaluate("""() => {
      const area=new T.Group(), original=sirenSound;
      sirenSound=()=>{};
      const road={
        nearbyTraffic:()=>[[[0,-165],[0,-60],[0,20]]],
        find:(at,to)=>({points:[at,to]}),
      };
      try {
        const patrol=makeRealPolice(area,road,()=>0,()=>true);
        let result;
        for(let i=0;i<800&&!result;i++)result=patrol.tick(.05,0,0,0,2);
        if(result!=="fine"||area.children.length)throw Error("A real-scale patrol did not fine the stopped driver");
        const absent=makeRealPolice(area,{nearbyTraffic:()=>[]},()=>0,()=>true);
        result=null;
        for(let i=0;i<600&&!result;i++)result=absent.tick(.05,i*1.6,0,32,2);
        if(result!=="escaped")throw Error("Real-scale police did not give up when out of range");
        return true;
      }finally{sirenSound=original;}
    }""")
    def key_checkpoint(index):
        press("Escape")
        page.evaluate("""index => {
          const {name,point:[x,z]}=realWrongKeyStops[index];
          localStorage.hiiuRealIsland=JSON.stringify({x,z,angle:0,zoom:0,focus:name,distance:0});
        }""", index)
        page.reload(timeout=300000)
        open_real_menu()

    key_checkpoint(0)
    press("e")
    assert page.evaluate("s.realWrongKey?.step") == 0
    key_checkpoint(1)
    press("g")
    assert page.evaluate("s.realWrongKey?.step") == 1
    assert page.evaluate("""() => {
      const render=renderer.render;
      let patrols=0;
      renderer.render=area=>{patrols=area.children.filter(c=>c.name==="Hiiumaa 1:1 · politseipatrull").length;};
      try {drawIsland();} finally {renderer.render=render;}
      return patrols>0;
    }""")
    assert page.evaluate("driveSave(s).realWrongKey.step === 1 && policeFine(2) > 0")
    # The ferry deadline uses the same minute-scale highway distances after restore.
    press("Escape")
    page.evaluate("""() => {
      s.story=5;
      save();
      const {name,point:[x,z]}=realFerryStart;
      localStorage.hiiuRealIsland=JSON.stringify({x,z,angle:0,zoom:0,focus:name,distance:0});
    }""")
    page.reload(timeout=300000)
    open_real_menu()
    press("e")
    assert page.evaluate("s.realFerry?.leg === 0 && s.realFerry.left >= 3300")
    press("g")
    for leg in range(3):
        press("Escape")
        page.evaluate("""leg => {
          const {name,point:[x,z]}=realFerryStops[leg];
          localStorage.hiiuRealIsland=JSON.stringify({x,z,angle:0,zoom:0,focus:name,distance:0});
        }""", leg)
        page.reload(timeout=300000)
        open_real_menu()
        page.evaluate("drawIsland()")
        if leg==0:
            assert page.evaluate("s.realFerry?.leg === 1 && s.realFerry.left >= 4450")
        elif leg==1:
            assert page.evaluate("s.realFerry?.leg === 2 && s.realFerry.left >= 44")
    assert page.evaluate("s.story === 6 && s.realFerry === null")
    # First launch from a legacy save starts near the closest real landmark.
    press("Escape")
    legacy = page.evaluate("""() => {
      [s.x,s.y]=places[6].slice(0,2);
      s.money=77;
      save();
      localStorage.removeItem("hiiuRealIsland");
      return JSON.parse(localStorage.hiiu1);
    }""")
    page.reload(timeout=300000)
    open_real_menu()
    migrated = page.evaluate("JSON.parse(localStorage.hiiuRealIsland)")
    assert migrated["focus"] == "Sõru sadam" and migrated["distance"] == 0, migrated
    assert math.hypot(migrated["x"]+12919.7,migrated["z"]-33947.5) < 280, migrated
    assert page.evaluate("JSON.parse(localStorage.hiiu1)") == legacy
    press("Escape")
    page.evaluate("[s.x,s.y]=places[4].slice(0,2);save()")
    page.reload(timeout=300000)
    open_real_menu()
    assert page.evaluate("JSON.parse(localStorage.hiiuRealIsland)") == migrated
    assert page.evaluate("s.money===77 && s.story===6")
    # A repeatable fare uses the shared job counter and preserves its timer.
    press("Escape")
    page.evaluate("""() => {
      const {name,point:[x,z]}=realTaxiStart;
      s.jobs=0;
      save();
      localStorage.hiiuRealIsland=JSON.stringify({x,z,angle:0,zoom:0,focus:name,distance:0});
    }""")
    page.reload(timeout=300000)
    open_real_menu()
    press("e")
    assert page.evaluate("s.realTaxi === null")
    press("g")
    press("e")
    fare = page.evaluate("s.realTaxi")
    assert fare and fare["destination"] == 0 and 430 < fare["metres"] < 460 and fare["limit"] == 75
    press("Escape")
    page.evaluate("""() => {
      const {name,point:[x,z]}=realTaxiStops[0];
      localStorage.hiiuRealIsland=JSON.stringify({x,z,angle:0,zoom:0,focus:name,distance:0});
    }""")
    page.reload(timeout=300000)
    open_real_menu()
    payout = page.evaluate("economy.taxi(s.realTaxi.metres)+realTaxiTip(economy.taxi(s.realTaxi.metres),s.realTaxi)")
    page.evaluate("drawIsland()")
    assert page.evaluate("[s.money,s.jobs,s.story,s.realTaxi]") == [77+payout, 1, 6, None]
    page.evaluate("drawIsland()")
    assert page.evaluate("s.money") == 77+payout
    # The 1:1 shops use the same purse, basket and prices as the compact map.
    press("Escape")
    page.evaluate("""() => {
      s.money=0;
      save();
      localStorage.hiiuRealIsland=JSON.stringify({x:970.88,z:889.286,angle:0,zoom:0,
          focus:"Selver",distance:0});
    }""")
    page.reload(timeout=300000)
    open_real_menu()
    press("e")
    assert page.evaluate("s.money===0")
    page.evaluate("s.money=18")
    press("e")
    assert page.evaluate("s.money===18-economy.coffee")
    page.evaluate("s.basket=3")
    press("e")
    assert page.evaluate("s.basket===0 && s.money===18-economy.coffee+3*economy.forage")
    press("Escape")
    assert page.evaluate("JSON.parse(localStorage.hiiu1).basket===0")
    # The 1:1 renderer shares the campaign's night lighting and two kinds of precipitation.
    press("Escape")
    open_real_menu()
    assert page.evaluate("""() => {
      const render=renderer.render, old=s.islandSeconds, weather=prefs.weather, season=prefs.season;
      let area;
      renderer.render=scene=>{area=scene;};
      try{
        s.islandSeconds=(23-15-1/3)*120;
        setWeatherMode(2);
        atmosphereTick(0);
        drawIsland();
        const sun=area.children.find(c=>c.isDirectionalLight);
        if(sun.intensity>=.65)throw Error("The measured map kept daylight-strength lighting at night");
        s.islandSeconds=20;
        setWeatherMode(1);
        for(const [winter,kind] of [[0,"isLineSegments"],[1,"isPoints"]]){
          prefs.season=winter;
          atmosphereTick(0);
          drawIsland();
          if(!area.children.some(c=>c[kind]&&c.visible&&c.material.uniforms?.power))
            throw Error("The measured map is missing "+(winter?"snow":"rain"));
        }
        return true;
      }finally {
        renderer.render=render;
        s.islandSeconds=old;setWeatherMode(weather);prefs.season=season;
        atmosphereTick(0);
      }
    }""")
    # Export and import the actual version-one JSON file through the backup UI.
    press("Escape")
    snapshot = page.evaluate("realIsland.backupView()")
    money = page.evaluate("s.money")
    page.evaluate("startPanel.close();backupHome()")
    with page.expect_download() as downloaded:
        page.get_by_text("Laadi varukoopia alla", exact=True).click()
    exported=Path(downloaded.value.path()).read_bytes()
    assert json.loads(exported)["realMap"] == snapshot
    page.evaluate("localStorage.removeItem('hiiuRealIsland');s.money=0")
    with page.expect_file_chooser() as picker:
        page.get_by_text("Taasta failist", exact=True).click()
    picker.value.set_files({"name":"varukoopia.json","mimeType":"application/json","buffer":exported})
    page.get_by_role("heading", name="Asenda praegune mänguseis?").wait_for()
    page.locator("#book footer").get_by_text("Taasta failist", exact=True).click()
    assert page.evaluate("realIsland.backupView()") == snapshot
    assert page.evaluate("s.money") == money
    # Custom keys still work when opening the measured map after a reload.
    press("Escape")
    page.evaluate("""() => {
      prefs.bindings.walk.forward="]";
      prefs.bindings.car.accelerate=".";
      savePrefs();
      localStorage.hiiuRealIsland=JSON.stringify({x:-29.58,z:-6.34,angle:0,zoom:0,
          focus:"Kärdla taksopeatus",distance:0});
    }""")
    page.reload(timeout=300000)
    open_real_menu()

    def real_controls(key, frames):
        page.keyboard.down(key)
        result=page.evaluate("""frames => {
          const now=performance.now,render=renderer.render;let time=Math.max(now.call(performance),window.fakeTime||0),pos; // Never behind the last call: dt must not go negative.
          performance.now=()=>time;
          renderer.render=(area,eye)=>{pos=[eye.position.x,eye.position.z];};
          try{
            window.labels=[];
            for(let i=0;i<frames;i++){time+=50;drawIsland();}
            return {pos,label:labels.find(line=>line.includes("Liigu"))};
          }finally{renderer.render=render;performance.now=now;window.fakeTime=time;}
        }""",frames)
        page.keyboard.up(key)
        return result

    ignored=real_controls("w",20)
    walked=real_controls("]",20)
    assert ignored["pos"]==[-29.58,-6.34] and walked["pos"][1]<-8.3 and "] A S D" in walked["label"], (ignored, walked)
    press("g")
    ignored=real_controls("w",20)
    drove=real_controls(".",34)
    assert ignored["label"].startswith("0 km/h") and drove["pos"][1]<ignored["pos"][1]-2 and ". A S D" in drove["label"]
    assert page.evaluate("""() => {
      const render=renderer.render;
      let car;
      renderer.render=area=>{car=area.children.find(c=>c.visible&&c.userData.wheels?.length===4&&
        c.name!=="Hiiumaa 1:1 · liiklus");};
      try{drawIsland();}finally{renderer.render=render;}
      return !!car?.userData.kit && !!carSpec(car);
    }""")

    # The same engine bus should make a sound on the real map and go quiet when leaving.
    page.evaluate("""() => {
      const write=AudioParam.prototype.setTargetAtTime;
      window.engineGains=[];
      AudioParam.prototype.setTargetAtTime=function(value,...args){
        if(this===engine?.gain.gain)engineGains.push(value);
        return write.call(this,value,...args);
      };
      drawIsland();
    }""")
    assert page.evaluate("engineGains.at(-1)>0")
    press("Escape")
    assert page.evaluate("engineGains.at(-1)===0")

    # The aeroplane takes off from the mapped Kärdla runway and cannot be left in the air.
    open_real_menu()
    press("/")
    page.keyboard.type("Lennuk")
    press("Enter")
    press("f")
    page.keyboard.down("Space")
    real_controls("w", 200)
    page.keyboard.up("Space")
    height = "Number(labels.filter(l=>l.startsWith('Lennuk ·')).at(-1).split('·')[2].trim().split(' ')[0])"
    assert page.evaluate(height) > 10, page.evaluate("labels.slice(-12)")
    press("f")
    real_controls("w", 2)
    assert page.evaluate(height) > 10
    press("Escape")
    # The real petrol station fills the same tank and charges the same purse.
    page.evaluate("""() => {
      s.money=54;
      setFuel(0);
      save();
      localStorage.hiiuRealIsland=JSON.stringify({x:1037,z:915.3,angle:-1.24,zoom:0,
          focus:"Neste",distance:0});
    }""")
    page.reload(timeout=300000)
    open_real_menu()
    press("g")
    press("9")
    assert page.evaluate("s.money===0 && fuelLeft()===54/economy.fuel")
    press("Escape")
    assert page.evaluate("JSON.parse(localStorage.hiiu1).fuel[myCar.userData.look[1]]===54/economy.fuel")
    # All three boats can be found by name, boarded and driven, and leave the
    # last shore position in the save when the metre-scale view closes.
    for name in ("Merike","Katariina","Leiger"):
        open_real_menu()
        press("/")
        page.keyboard.type(name)
        press("Enter")
        press("f")
        press("f")
        press("f")
        key=page.evaluate("prefs.bindings.car.accelerate")
        page.keyboard.down(key)
        boat_trip=page.evaluate("""name=>{
          const now=performance.now,render=renderer.render;
          let t=now.call(performance), boat, start;
          performance.now=()=>t;renderer.render=area=>{boat=area.getObjectByName("Hiiumaa 1:1 · "+name);};
          try{
            drawIsland();start=boat.position.clone();
            for(let i=0;i<100;i++){t+=50;drawIsland();}
            return {distance:boat.position.distanceTo(start),visible:boat.visible};
          }finally {performance.now=now;renderer.render=render;}
        }""",name)
        page.keyboard.up(key)
        assert boat_trip["visible"] and boat_trip["distance"]>10, (name,boat_trip)
        press("Escape")
        assert page.evaluate("JSON.parse(localStorage.hiiuRealIsland).focus").endswith("· "+name)
    assert not errors, errors
    browser.close()
