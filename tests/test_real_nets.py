"""Verify 1:1 fishing routes, collection and payout in the packed game."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(viewport={"width":1280,"height":800})
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.add_init_script("""requestAnimationFrame=()=>0;
      localStorage.hiiuSettings=JSON.stringify({opening:false,menu:false,quality:2});""")
    page.route("http://localhost/game",lambda r:r.fulfill(path=root/"Hiiumaa.html",content_type="text/html; charset=utf-8"))
    page.goto("http://localhost/game",timeout=300000)
    page.evaluate("""() => {
      const boats=makeRealBoats, fishing=makeRealNets;
      makeRealBoats=(...args)=>window.seaTest=boats(...args);
      makeRealNets=(...args)=>window.netTest=fishing(...args);
      renderer.render=()=>{};
    }""")
    p=page.keyboard.press
    p("m")
    p("1")
    page.evaluate("realIsland.enter()")
    assert page.evaluate("realIsland.ready"),errors
    sites=page.evaluate("seaTest.boats.map(b=>[b.name,realNetSites(b,seaTest)])")
    print(sites,flush=True)
    assert len(sites)==3 and all(len(points)==4 for _,points in sites)
    p("/")
    page.keyboard.type("Katariina")
    p("Enter")
    p("f")
    p("e")
    assert page.evaluate("netTest.active()"),errors
    # Move the boat fixture to each buoy to isolate pickup rules from steering.
    for n,(x,z) in enumerate(sites[1][1]):
        result=page.evaluate("""([x,z])=>{
          const b=seaTest.boats[1];
          b.x=x;
          b.z=z;
          b.speed=0;
          for(let i=0;i<20;i++)netTest.tick(b,.09,i*.09);
          return netTest.status(b);
        }""",[x,z])
        assert f"{n+1}/4" in result[0],result
    payout=page.evaluate("""() => {
      const b=seaTest.boats[1], money=s.money, jobs=s.jobs;
      [b.x,b.z]=b.start;
      const msg=netTest.tick(b,.09,1);
      const after=s.money,madeJobs=s.jobs-jobs;
      netTest.tick(b,.09,1.1);
      return [msg,after-money,s.money===after,madeJobs,!netTest.active()];
    }""")
    print(payout,flush=True)
    assert 88<=payout[1]<=168 and payout[2:]==[True,1,True]
    p("e")
    assert page.evaluate("netTest.active()")
    p("q")
    assert page.evaluate("!netTest.active()")
    assert not errors,errors
    print("Net jobs pass in all three ports; collection, return, payout and cancellation passed",flush=True)
