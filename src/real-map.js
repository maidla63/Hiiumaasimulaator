// A walkable, drivable map in local metres. The campaign keeps its shorter
// distances and save coordinates, and stays paused like it does on the 2D map.
const realIsland = (() => {
  let active=false, loading=null, ready=false, failure="", area, eye, roads, houses, woods, car, names;
  const keysDown=new Set();
  let dome, returnToMenu = null;
  let roadGraph, roadTraffic, course, ribbon, elevation, openingActors, vello, storyMarker, kopuActors, keyActors, realPolice, leida, sea, fishing, boat=null, airfield=null, flight=null;
  const introPlan=storyDrives[0], photoPlan=storyDrives[1];
  const roadJobs={
    2:{field:"realKopu",plan:storyDrives[2],stops:[realKopuStops[1],realKopuStops[0]],
      deadline:realKopuDeadline, offer:"Räägi Volliga Pompsude töökojas"},
    3:{field:"realTrial",plan:storyDrives[3],stops:realTrialStops,
      deadline:realTrialDeadline, offer:"Räägi Sassiga Pompsude töökojas"},
    5:{field:"realFerry",plan:storyDrives[5],start:realFerryStart,stops:realFerryStops,
      deadline:realFerryDeadline, offer:"Räägi Leidaga Sõru sadamas"},
  };
  const wrongKeyPlan=storyDrives[4];
  let showProfile = false, taxiHitAt = -Infinity, coffee = 0, realFuelDirty = false, fuelStations = [];
  const fuelStationNames=["Kärdla Olerex","Jetoil Kärdla tankla","Neste","Käina Olerex","Jetoil Käina tankla","Alexela"];
  const compass = ["põhja", "kirdesse", "itta", "kagusse", "lõunasse", "edelasse", "läände", "loodesse"];
  let travelledMetres = 0, saveAt = 0, changed = false, weatherSaved = 0;
  const saveKey = "hiiuRealIsland";
  const km = new Intl.NumberFormat("et-EE", {maximumFractionDigits: 3});
  const metres = new Intl.NumberFormat("et-EE", {maximumFractionDigits: 1});
  function saveView() {
    if (!ready || !changed) return;
    try {
      weatherSaved=s.islandSeconds||0;
      const [u,v]=boat?boat.point:flight?flight.point:[x,z];
      localStorage[saveKey] = JSON.stringify({x:u,z:v,angle,zoom,focus,distance:travelledMetres,islandSeconds:weatherSaved});
      changed = false;
    } catch {}
  }
  function restore() {
    try {
      weatherSaved=s.islandSeconds||0;
      const legacy = localStorage.getItem(saveKey);
      if(legacy===null){
        for(const name of realSaveLandmarks(s)){
          const row=names.find(row=>row.name===name);
          if(!row)continue;
          jump(row);
          if(!changed)continue;
          notice="Asukoht vanast salvestusest · "+focus;
          return;
        }
        notice="";
        return;
      }
      const stored = JSON.parse(legacy);
      if (!stored) return;
      const {x: u, z: v, angle: heading, zoom: height} = stored;
      if ([u, v].every(Number.isFinite) && canStand(u, v)) {
        x = u; z = v;
        if (Number.isFinite(heading)) angle = heading;
        if (Number.isFinite(height)) zoom = Math.min(170, Math.max(0, height));
        if (typeof stored.focus === "string" && names.some(row => row.name === stored.focus)) focus = stored.focus;
      }
      if (Number.isFinite(stored.distance) && stored.distance >= 0) travelledMetres = stored.distance;
      if(Number.isFinite(stored.islandSeconds)&&stored.islandSeconds>weatherSaved){
        weatherSaved=stored.islandSeconds;
        s.islandSeconds=weatherSaved;
      }
    } catch {}
  }
  function backupView(){
    saveView();
    try {return savedRealMapView(JSON.parse(localStorage.getItem(saveKey)));}catch{return null;}
  }
  function replaceBackupView(view){
    try{
      if(view)localStorage.setItem(saveKey,JSON.stringify(view));
      else localStorage.removeItem(saveKey);
    }catch{}
    if(!ready)return;
    [x,z,angle,zoom]=views["Kärdla Keskväljak"];
    travelledMetres=0;
    focus="Kärdla Keskväljak";
    changed=false;
    driving=false;
    speed=0;
    clearCourse();
    restore();
    saveView();
  }
  addEventListener("visibilitychange",()=>{
    if(active&&document.hidden)engineSound(null);
  });
  addEventListener("pagehide", saveView);
  let x=-10.7,z=-5.8,angle=Math.PI,zoom=30,last=0,speed=0,driving=false;
  let search=false, query="", focus="Kärdla Keskväljak", rows=[], index=0, notice="";
  const driven={ride:{side:0,spin:0,push:0},tuning:{},motor:{},carPush:{},steerNow:0};
  let wheelTravel=0;
  let shops,square,sun,hemisphere,weatherMeshes,lightAt=0,beaconView=false,harbours,kaina,isDeck,posti;
  const views={"Kärdla Keskväljak":[x,z,angle,zoom],
    "Rookopli":[-29.82,18,0,0],"Keskväljak · idapeatus":[-25,38.2,.677,0],
    "Keskväljak · läänepeatus":[-36,27.3,-2.451,0]};
  const heightAt=(x,z)=>isDeck.heightAt(x,z)??roads.heightAt(x,z);
  const canStand=(a,b,r=.38)=>
    (!roads.isWater(a,b)||isDeck(a,b)) && !harbours.blocked(a,b,r) && !kaina.blocked(a,b,r) && !posti.blocked(a,b,r) &&
     !houses.blockedAt(a,b,r) && !woods.blockedAt(a,b,r) && !square.blocked(a,b,r);
  function unpack(payload) {
    const bytes=Uint8Array.from(atob(payload), c=>c.charCodeAt(0));
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    return new Response(stream);
  }
  async function load() {
    const [data,roofMeshes,terrain]=await Promise.all([
      unpack(realMapData).json(),unpack(realRoofs).json(),unpack(realElevationData).arrayBuffer()
    ]);
    elevation=makeRealElevation(realElevationGrid,terrain);
    area=new T.Scene();
    // setupAtmosphere moves makeSky's panorama into the dome's clouds uniform.
    // Share its textures and weather uniforms, but follow the map camera.
    const source=scene.userData.sky;
    dome=source.clone();
    // The map draws directly to the screen. The campaign instead converts
    // linear light to display colour in its final post-processing pass.
    dome.material=new T.ShaderMaterial({
      uniforms:source.material.uniforms,side:T.BackSide,depthWrite:false,
      vertexShader:source.material.vertexShader,
      fragmentShader:source.material.fragmentShader.replace(/}\s*$/, "\n#include <colorspace_fragment>\n}")
    });
    dome.renderOrder=-40; // before the sea (-30) and land, which do not write depth
    area.add(dome);
    area.fog=new T.FogExp2(scene.fog.color,.0029);
    eye=new T.PerspectiveCamera(55,1,.09,1050);
    sun=new T.DirectionalLight(0xffefd7,2.1);
    sun.castShadow=true;
    sun.shadow.mapSize.set(1536,1536);
    Object.assign(sun.shadow.camera,{left:-105,right:105,bottom:-105,top:105,near:1,far:380});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias=.09;
    sun.shadow.bias=-.0002;
    sun.shadow.autoUpdate=false;
    area.add(sun.target);
    hemisphere=new T.HemisphereLight(0xfffaff,0xabad85,1.18);
    area.add(sun,hemisphere);
    weatherMeshes=scene.userData.precipitation.map(source=>{
      const clone=source.clone();
      area.add(clone);
      return {clone,source};
    });
    roadGraph = buildRealRoutes(data.roads);
    // Detailed plazas and harbour aprons already have authored floors, steps
    // and ramps. Grade their immediate plots and join them back into the DTM.
    const sites=[
      [0,20,110,110], [-6,-106,42,37], [978,865,67,81],
      [1554,18626,224,233], [246,-650,115,65],
      [17212,14684,215,240,0],[-12888,33963,100,240,0],
    ].map(([x,z,w,d,y])=>({x,z,w,d,y:y??elevation.at(x,z)??0}));
    function gradedHeight(x,z){
      const site=sites.find(p=>Math.max(Math.abs(x-p.x)-p.w,Math.abs(z-p.z)-p.d)<45);
      const measured=elevation.at(x,z)??0;
      if(!site)return measured;
      const gap=Math.max(Math.abs(x-site.x)-site.w,Math.abs(z-site.z)-site.d);
      return T.MathUtils.lerp(site.y,measured,T.MathUtils.smoothstep(gap,0,45));
    }
    function detailRoot(x,z){
      const root=new T.Group();
      root.position.y=roads.heightAt(x,z);
      area.add(root);
      return root;
    }
    roads=buildRealRoads(area,T,data.roads,data.water,data.land,data.areas,{at:gradedHeight});
    isDeck=buildRealQuays(area,T,roads);
    realBeacons(area,T,data.names,heightAt);
    harbours=detailHarbours(area,T,data.names);
    kaina=detailKaina(detailRoot(1554,18626),T,data.names,data.buildings);
    Object.assign(views,harbours.views,kaina.views);
    houses=buildRealBuildings(area,T,data.buildings,roofMeshes,heightAt);
    woods=buildRealWoods(area,T,data.woods,houses,roads);
    square=detailKardla(detailRoot(0,20),T);
    shops=detailShops(area,T,data.buildings,heightAt);
    posti=detailPosti(detailRoot(246,-650),T,data.names,views,data.roads);
    const docks=addMarinas(area,T,data,roads,isDeck,views,canStand,realBoatHarbours);
    sea=makeRealBoats(area,docks,roads,isDeck,canStand);
    fishing=makeRealNets(area,sea);
    airfield=makeRealPlane(area,data.roads,heightAt,roads.isWater,canStand);
    car=cloneRealCar(myCar);
    area.add(car);
    const localCars=parked.filter(car=>["e36","e46","omega","passat","superb"].includes(car.userData.look?.[2]));
    roadTraffic = makeRealTraffic(area,roadGraph,localCars,cloneRealCar,heightAt);
    openingActors=makeRealOpeningActors(area,heightAt);
    vello=makeRealPhotoActor(area,heightAt);
    kopuActors=makeRealKopuActors(area,heightAt);
    keyActors=makeRealWrongKeyActors(area,heightAt);
    realPolice=makeRealPolice(area,roadGraph,heightAt,canStand);
    leida=makeRealFerryActor(area,heightAt);
    storyMarker=new T.Mesh(new T.RingGeometry(.58,.68,24),
      new T.MeshBasicMaterial({color:0xffce68,side:T.DoubleSide}));
    storyMarker.rotation.x=-Math.PI/2;
    storyMarker.visible=false;
    area.add(storyMarker);
    delete data.names["Kärdla keskväljak"]; // replace the ambiguous stop with both platforms
    for(const key of ["Rookopli","Keskväljak · idapeatus","Keskväljak · läänepeatus"])
      data.names[key]=views[key].slice(0,2);
    data.names["Kärdla Põhikool"]=data.names["Kärdla Kool"];
    data.names["Pikk Maja"]=data.names["Hiiumaa muuseum"];
    for(const one of sea.boats){
      const name=one.port+" · "+one.name;
      data.names[name]=one.point;
      views[name]=[...one.point,Math.atan2(one.x-one.point[0],one.point[1]-one.z),0];
    }
    if(airfield){
      const [u,v,heading]=airfield.start, spot=[u-Math.sin(heading)*5,v+Math.cos(heading)*5];
      data.names["Lennuk · Kärdla lennuväli"]=spot;
      views["Lennuk · Kärdla lennuväli"]=[...spot,heading,0];
    }
    for(const stop of [...realKopuStops,...realTrialStops,...realWrongKeyStops,realFerryStart,...realFerryStops,realTaxiStart,...realTaxiStops])data.names[stop.name]=stop.point;
    // Keep the villages searchable even when a short search picks the ferry.
    const suggested={"Kärdla Keskväljak":[-10.7,-5.8]};
    for(const name of ["Heltermaa sadam","Sõru sadam","Käina","Elamuskeskus Tuuletorn","Orjaku sadam","Kalana sadam"])
      suggested[name]=data.names[name];
    names=Object.entries({...suggested,...data.names})
      .map(([name,point])=>({name,point,key:plain(name)}));
    fuelStations=names.filter(row=>fuelStationNames.includes(row.name));
    restore();
    ready=true;
    saveView();
  }
  function enter(onExit) {
    if (!mapOpen || !renderer) return;
    if (active) return loading;
    returnToMenu = typeof onExit === "function" ? onExit : null;
    active=true;
    last=speed=0;
    grab=null;
    finder.open=false;
    if(ready)resumeRealStory();
    loading??=load().then(()=>{if(active)resumeRealStory();}).catch(error=>{
      failure="Kaarti ei õnnestunud laadida. Vajuta Esc.";
      console.error(error);
    });
    return loading;
  }
  function close(){
    if(boat)leaveRealBoat(true);
    if(flight)leaveRealPlane(true);
    if(s.realOpening&&openingAvailable()){rememberOpening();save();}
    rememberRoadTask();
    rememberWrongKey();
    rememberTaxi();
    saveRealFuel();
    realPolice?.clear();
    engineSound(null);
    vehicleSounds.quiet();
    if((s.islandSeconds||0)>weatherSaved+1)changed=true;
    saveView();
    active=driving=search=false;
    speed=0;
    keysDown.clear();
    renderer.domElement.style.display="none";
    mapButtons=[];
    grab=null;
    const onExit = returnToMenu;
    returnToMenu = null;
    onExit?.();
  }
  function filter(){
    const term=plain(query.trim());
    const preferred=term==="heltermaa"||term==="soru"?term+" sadam":
      term==="tuuletorn"?"elamuskeskus tuuletorn":term;
    rows=names.filter(r=>r.key.includes(term)).sort((a,b)=>
      Number(b.key===preferred)-Number(a.key===preferred) || Number(b.key.startsWith(term))-Number(a.key.startsWith(term)));
    const coords=term.match(/^(5[89]\.\d+)[, ]+\s*(2[23]\.\d+)$/);
    if(coords)rows.unshift({name:query,point:[(+coords[2]-22.74703)*57470,(58.9975-coords[1])*111400]});
    index=0;
  }
  function find(){
    search=true;keysDown.clear();speed=0;query=notice="";filter();
  }
  function clearCourse() {
    course = null;
    if (ribbon) {
      area.remove(ribbon);
      ribbon.geometry.dispose();
      ribbon.material.dispose();
      ribbon = null;
    }
  }
  function guide(row) {
    if (!row) return;
    const trip = roadGraph.find([x,z], row.point);
    if (!trip) {
      notice = "Sihtkohani ei leitud sõiduteed.";
      return;
    }
    clearCourse();
    course = {...trip, name:row.name, index:0, remaining:trip.metres, arrived:false,
      elevation:elevation.profile(trip)};
    search = false;
    notice = "";
    const positions = [], indices = [];
    for(let i=1;i<trip.points.length;i++){
      const [a,b]=trip.points[i-1], [c,d]=trip.points[i], len=trip.cumulative[i]-trip.cumulative[i-1];
      const u=(d-b)*.47/len,v=(c-a)*.47/len;
      onRealTerrain([[a+u,b-v],[a-u,b+v],[c-u,d+v],[c+u,d-v]],corners=>{
        const start=positions.length/3;
        for(const [x,z] of corners)positions.push(x,heightAt(x,z)+.12,z);
        for(let n=1;n+1<corners.length;n++)indices.push(start,start+n,start+n+1);
      });
    }
    if (positions.length) {
      const geometry = new T.BufferGeometry();
      geometry.setAttribute("position",new T.Float32BufferAttribute(positions,3));
      geometry.setIndex(indices);
      ribbon = new T.Mesh(geometry,new T.MeshBasicMaterial({color:0x28d9ef,side:T.DoubleSide}));
      ribbon.name = "Hiiumaa 1:1 · GPS";
      area.add(ribbon);
    }
  }
  function followCourse() {
    if (!course || course.arrived) return;
    const {points,cumulative,metres,index} = course;
    if (points.length === 1) {
      course.arrived = Math.hypot(x-points[0][0],z-points[0][1]) < 12;
      return;
    }
    let gap = Infinity, at = index, remaining = course.remaining;
    for (let i=Math.max(0,index-4);i<Math.min(points.length-1,index+32);i++) {
      const [a,b]=points[i], [c,d]=points[i+1], length=cumulative[i+1]-cumulative[i];
      const t=Math.max(0,Math.min(1,((x-a)*(c-a)+(z-b)*(d-b))/(length*length)));
      const distance=Math.hypot(x-a-t*(c-a),z-b-t*(d-b));
      if (distance >= gap) continue;
      gap=distance; at=i; remaining=metres-cumulative[i]-length*t;
    }
    if (gap <= 12) {
      course.index = at;
      course.remaining = remaining;
      course.arrived = remaining < 12;
    }
    const ahead=points[Math.min(points.length-1,course.index+1)];
    const direction=Math.round(Math.atan2(ahead[0]-x,z-ahead[1])*4/Math.PI);
    course.direction=compass[(direction+8)%8];
    course.offRoute=gap>20;
  }
  function jump(row){
    if(!row)return;
    if(boat){notice="Enne mine kaldale.";return;}
    if(flight){notice="Enne maandu ja välju.";return;}
    if((s.realOpening&&openingAvailable())||(s.realPhoto&&photoAvailable())||roadTask()||wrongKeyTask()||s.realTaxi){
      notice="Ülesande ajal juhatab sihtkohta GPS.";
      return;
    }
    const [a,b]=row.point;
    beaconView=false;
    const entrance=views[row.name] || houses.searchView(row.name,a,b,canStand);
    if(entrance && canStand(entrance[0],entrance[1],1.2)){
      [x,z,angle,zoom]=entrance;
      speed=0;focus=row.name;driving=search=false;notice="";
      changed = true;
      return;
    }
    // A named building's centre is usually inside a wall.
    const beacon=row.name.endsWith("tuletorn");
    for(let d=beacon?32:0;d<=90;d+=2)for(let t=0;t<6.28;t+=.42){
      const u=a+d*Math.sin(t),v=b+d*Math.cos(t);
      if(!canStand(u,v,1.2))continue;
      if((row.name==="Selver" || row.name==="Kärdla Kool" || row.name==="Kärdla Põhikool") &&
        houses.wallDistance(u,v)<12)continue;
      x=u;z=v;angle=d?Math.atan2(a-u,v-b):Math.PI;
      speed=0;beaconView=beacon;zoom=beacon?52:Math.max(22,d+9);
      focus=row.name;
      driving=search=false;
      notice="";
      changed = true;
      return;
    }
    notice="Selles kohas pole käidavat maad.";
  }
  function leaveRealStoryCar(){
    const dx=Math.sin(angle),dz=-Math.cos(angle);
    const offsets=[[-dz*2.35,dx*2.35],[dz*2.35,-dx*2.35],[-dx*3.1,-dz*3.1],[dx*3.1,dz*3.1]];
    const spot=offsets.find(([a,b])=>canStand(x+a,z+b)&&!roadTraffic.blocks(x+a,z+b,.38));
    if(!spot){notice="Auto kõrval pole väljumiseks ruumi.";return null;}
    const parked=[x,z,angle];
    x+=spot[0];z+=spot[1];
    driving=false;speed=0;zoom=0;changed=true;
    return parked;
  }
  function changeVehicle(){
    const stolen=wrongKeyTask();
    if(stolen&&stolen.step>0&&driving){
      const parked=leaveRealStoryCar();
      if(!parked)return;
      stolen.parked=parked;
      rememberWrongKey();
      return;
    }
    const parked=stolen?.parked;
    if(parked&&!driving&&Math.hypot(x-parked[0],z-parked[1])<4.5){
      if(!canStand(parked[0],parked[1],1.18))return;
      [x,z,angle]=parked;
      driving=true;speed=0;zoom=6;changed=true;
      if(stolen.step===0){
        stolen.step=1;
        focus="Selver";
        clearCourse();
        notice=wrongKeyPlan.steps[0].say;
        speak(notice);
      }
      rememberWrongKey();
      rememberTaxi();
      saveRealFuel();
      saveView();
      return;
    }
    if(stolen&&stolen.step>0){
      notice="Mine rohelise WMB juurde.";
      return;
    }
    if(s.realOpening && openingAvailable()){
      const task=s.realOpening;
      if(driving){
        const parked=leaveRealStoryCar();
        if(!parked)return;
        task.parked=parked;
      }else{
        if(Math.hypot(x-task.parked[0],z-task.parked[1])>4.5){
          notice="Mine punase WMB juurde.";
          return;
        }
        if(!canStand(...task.parked.slice(0,2),1.18)){
          notice="Auto ümber pole praegu ruumi.";
          return;
        }
        [x,z,angle]=task.parked;
        driving=true;speed=0;zoom=6;
        if(!task.step){
          const trip=roadGraph.find([x,z],realOpeningStops.school);
          task.step=1;
          task.left=trip ? Math.max(introPlan.steps[1].time,Math.ceil((trip.metres/11+40)/5)*5) : 240;
          guideOpening();
          notice=introPlan.steps[0].say;
          speak(notice);
        }
      }
      rememberOpening();
      changed=true;
      save();
      return;
    }
    if(!driving&&!canStand(x,z,1.5)){notice="Auto jaoks on vaja rohkem ruumi.";return;}
    driving=!driving;speed=0;notice="";zoom=driving?6:0;
  }
  function key(e) {
    if(!active)return;
    e.stopImmediatePropagation();
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    e.preventDefault();
    const k=e.key.toLowerCase();
    if(e.type==="keyup"){keysDown.delete(k);return;}
    if(search){
      if(k==="escape")search=false;
      else if(k==="enter") (e.shiftKey ? guide : jump)(rows[index]);
      else if(k==="arrowdown")index=Math.min(rows.length-1,index+1);
      else if(k==="arrowup")index=Math.max(0,index-1);
      else if(k==="backspace"){query=query.slice(0,-1);filter();}
      else if(e.key.length===1 && query.length<60){query+=e.key;filter();}
      return;
    }
    if(k==="escape"||k==="m"){close();return;}
    if(k==="f11"){if(!e.repeat)fullscreen();return;}
    if(!ready||e.repeat)return;
    if(k==="/"&&boundGameKey(driving||boat?"car":"walk",k)==="/")find();
    else if(k==="h")notice=houses.inspect(x,z,Math.sin(angle),-Math.cos(angle));
    else if(k==="y"){cycleWeather();atmosphereTick(0,eye);notice=islandTime();}
    else if(k==="9")realFuelService();
    else if(k==="f"&&(useRealPlane()||useRealBoat()))return;
    else if(flight)keysDown.add(k);
    else if((k==="g"||k==="f")&&!boat)changeVehicle();
    else if(k==="q"&&boat&&fishing.active()){
      fishing.stop();
      notice="Loobusid võrgupüügist.";
    }
    else if(k==="e"){
      if(boat){if(!fishing.active())notice=fishing.start(boat);return;}
      if(buyRealGoods()||offerTaxi())return;
      if(photoAvailable())photoInteract();
      else if(roadJobAvailable())offerRoadJob();
      else if(wrongKeyAvailable())offerWrongKey();
      else offerOpening();
    }
    else if(k==="r"&&s.realTaxi)guide(realTaxiStops[s.realTaxi.destination]);
    else if(k==="r"&&openingAvailable())guideOpening();
    else if(k==="r"&&photoAvailable())guide(photoTarget());
    else if(k==="r"&&roadJobAvailable())guide(roadTarget());
    else if(k==="r"&&wrongKeyAvailable())guideWrongKey();
    else if(k==="q"&&s.realTaxi)endTaxi("Loobusid taksosõidust.");
    else if(k==="q"&&s.realOpening&&openingAvailable())failOpening("Loobusid ülesandest.");
    else if(k==="q"&&photoAvailable()&&s.realPhoto){
      s.realPhoto=0;
      clearCourse();
      notice="Loobusid ülesandest.";
      save();
    }
    else if(k==="q"&&roadJobAvailable()&&roadTask())failRoadJob("Loobusid ülesandest.");
    else if(k==="q"&&wrongKeyTask())cancelWrongKey();
    else if(k==="f1"){zoom=zoom>0?0:20;changed=true;}
    else if(k==="home")jump(names[0]);
    else if(k==="x")clearCourse();
    else if(k==="l" && course)showProfile=!showProfile;
    else keysDown.add(k);
  }
  for(const name of ["keydown","keyup"])addEventListener(name,key,true);
  addEventListener("blur",()=>{keysDown.clear();speed=0;});
  addEventListener("wheel",e=>{
    if(!active)return;
    e.preventDefault();e.stopImmediatePropagation();
    zoom=Math.min(170,Math.max(0,(zoom+2)*Math.exp(.0016*e.deltaY)-2));
    changed=true;
  },{capture:true,passive:false});
  function realShopHere(){
    return !driving&&shops.entrances.find(({point:[a,b]})=>Math.hypot(x-a,z-b)<3);
  }
  function realShopPrompt(){
    return s.basket ? "Müü korvitäis · "+s.basket*economy.forage+" €" : "Kohv ja pirukas · "+economy.coffee+" €";
  }
  function buyRealGoods(){
    const shop=realShopHere();
    if(!shop)return false;
    if(s.basket){
      const price=s.basket*economy.forage;
      s.money+=price;
      s.basket=0;
      notice=shop.name+" ostis korvitäie ära · "+price+" €.";
    }else if(s.money<economy.coffee){
      notice="Raha jääb puudu.";
      return true;
    }else{
      s.money-=economy.coffee;
      coffee=30;
      notice="Kohv ja pirukas · 30 sekundit kiiremat sammu.";
    }
    bell();
    save();
    return true;
  }
  function taxiNearStop(){
    const [a,b]=realTaxiStart.point;
    return Math.hypot(x-a,z-b)<8;
  }
  function offerTaxi(){
    if(!taxiNearStop()||!driving||Math.abs(speed)>.5||s.realTaxi||
      s.realOpening||s.realPhoto||roadTask()||wrongKeyTask()||drive||s.jail||intro||race||craft)return false;
    const destination=s.jobs%realTaxiStops.length, target=realTaxiStops[destination];
    const trip=roadGraph.find([x,z],target.point);
    if(!trip){notice="Kliendi sihtkohta ei leitud sõiduteed.";return true;}
    const limit=Math.ceil((trip.metres/12+35)/5)*5;
    s.realTaxi={destination,metres:trip.metres,limit,left:limit,care:100,driving};
    taxiHitAt=-Infinity;
    guide(target);
    notice="Klient • "+target.name+", palun.";
    speak(notice);
    changed=true;
    rememberTaxi();
    saveView();
    return true;
  }
  function rememberTaxi(){
    if(!s.realTaxi)return;
    s.realTaxi.driving=driving;
    save();
  }
  function endTaxi(line){
    s.realTaxi=null;
    clearCourse();
    notice=line;
    save();
  }
  function taxiImpact(speed){
    if(!s.realTaxi||speed<4||performance.now()-taxiHitAt<1200)return;
    taxiHitAt=performance.now();
    s.realTaxi.care=Math.max(0,s.realTaxi.care-Math.min(45,Math.round((speed-3)*4)));
    notice="Klient • Ai! Vaata, kuhu sõidad!";
  }
  function checkTaxi(dt){
    const task=s.realTaxi;
    if(!task)return;
    task.left-=dt;
    if(task.left<=0){endTaxi("Taksosõidu aeg sai läbi.");return;}
    const target=realTaxiStops[task.destination], [a,b]=target.point;
    if(!driving||Math.abs(speed)>.5||Math.hypot(x-a,z-b)>8)return;
    const fare=economy.taxi(task.metres),tip=realTaxiTip(fare,task);
    s.money+=fare+tip;
    s.jobs++;
    community.job("Takso");
    focus=target.name;
    endTaxi("Taksosõit tehtud · "+fare+" € ja jootraha "+tip+" €.");
    bell();
  }
  function taxiHud(w,ink,white){
    const task=s.realTaxi,width=Math.min(375,w-36),left=w-width-18,top=73;
    const target=realTaxiStops[task.destination];
    box(left,top,width,95,ink,12);
    txt("Takso",left+15,top+25,17,white,"left",700);
    txt("Vii klient: "+target.name,left+15,top+50,15,white,"left");
    mapButton(left+width-78,top+7,68,31,"GPS  R",()=>guide(target));
    txt(Math.ceil(task.left)+" s jäänud  ·  Rahulolu "+task.care+"%  ·  Q Loobu",left+15,top+76,14,"#afd2dd","left");
  }
  function wrongKeyAvailable(){
    return realStoryAvailable(4);
  }
  function wrongKeyTask(){
    return wrongKeyAvailable()?s.realWrongKey:null;
  }
  function wrongKeyTarget(){
    const task=wrongKeyTask();
    return realWrongKeyStops[task?.step===0?1:0];
  }
  function nearRein(){
    const [a,b]=realWrongKeyStops[0].point;
    return Math.hypot(x-a,z-b)<9;
  }
  function offerWrongKey(){
    if(wrongKeyTask()||driving||!nearRein())return;
    s.realWrongKey={step:0,retry:0,driving:false,parked:[...realWrongKeyStops[1].point,-1.26]};
    guideWrongKey();
    notice=wrongKeyPlan.offer;
    speak(notice);
    changed=true;
    rememberWrongKey();
    saveView();
  }
  function guideWrongKey(){
    if(wrongKeyTask()?.step!==1)guide(wrongKeyTarget());
  }
  function rememberWrongKey(){
    const task=wrongKeyTask();
    if(!task)return;
    task.driving=driving;
    if(driving&&task.step>0)task.parked=[x,z,angle];
    save();
  }
  function cancelWrongKey(){
    if(s.realWrongKey.step>0){driving=false;speed=0;zoom=0;}
    s.realWrongKey=null;
    realPolice.clear();
    clearCourse();
    notice="Loobusid ülesandest.";
    save();
  }
  function checkWrongKey(dt){
    const task=wrongKeyTask();
    if(!task||!task.step)return;
    if(task.step===1){
      task.retry=Math.max(0,task.retry-dt);
      if(task.retry)return;
      const result=realPolice.tick(dt,x,z,speed,wrongKeyPlan.steps[1].stars);
      if(result==="fine"){
        const fine=policeFine(wrongKeyPlan.steps[1].stars);
        s.money-=fine;
        task.retry=9;
        speed=0;
        notice="Kinni peetud! Trahv "+fine+" €.";
        rememberWrongKey();
      }
      if(result==="escaped"){
        task.step=2;
        community.escape();
        guideWrongKey();
        notice=wrongKeyPlan.steps[1].say;
        speak(notice);
        rememberWrongKey();
      }
      return;
    }
    if(!driving||Math.abs(speed)>.5||!nearRein())return;
    area.remove(car);
    car=cloneRealCar(keyActors.car);
    area.add(car);
    keyActors.car.visible=false;
    const line=wrongKeyPlan.steps[2].say;
    rewardStory(wrongKeyPlan);
    clearCourse();
    focus=realWrongKeyStops[0].name;
    notice=line+"  ·  +"+wrongKeyPlan.pay+" €";
    speak(line);
    save();
  }
  function wrongKeyHud(w,ink,white){
    const task=wrongKeyTask(), width=Math.min(375,w-36),left=w-width-18,top=73;
    const next=task?wrongKeyPlan.steps[task.step].text:
      (nearRein()&&!driving?"E  ":"")+"Räägi Reinuga Heltermaa sadamas";
    box(left,top,width,task?95:70,ink,12);
    txt(wrongKeyPlan.title,left+15,top+25,17,white,"left",700);
    txt(next,left+15,top+50,15,white,"left");
    if(task?.step!==1)mapButton(left+width-78,top+7,68,31,"GPS  R",guideWrongKey);
    if(task){
      const label=task.step===1?(task.retry>0?"Pärast trahvi jätkub jälitus":"Politsei otsib sind  ★★"):"";
      txt(label+"  Q Loobu",left+15,top+76,14,"#afd2dd","left");
    }
  }
  function roadJobAvailable(){
    return !!roadJobs[s.story]&&realStoryAvailable(s.story);
  }
  function roadTask(){
    return roadJobAvailable()?s[roadJobs[s.story].field]:null;
  }
  function roadTarget(){
    const task=roadTask();
    const job=roadJobs[s.story];
    return task?job.stops[task.leg]:job.start||realKopuStops[0];
  }
  function roadTargetNearby(){
    const [a,b]=roadTarget().point;
    return Math.hypot(x-a,z-b)<8;
  }
  function offerRoadJob(){
    if(roadTask()||!roadTargetNearby())return;
    if(!startRoadLeg(0))return;
    notice=roadJobs[s.story].plan.offer;
    speak(notice);
  }
  function startRoadLeg(leg){
    const job=roadJobs[s.story], target=job.stops[leg];
    const trip=roadGraph.find([x,z],target.point);
    if(!trip){notice="Sihtkohani ei leitud sõiduteed.";return false;}
    const step=job.plan.steps[leg];
    s[job.field]={leg,left:job.deadline(trip.metres,step.time,leg),driving};
    if(step.stars)Object.assign(s[job.field],{retry:0,evaded:false});
    guide(target);
    changed=true;
    rememberRoadTask();
    saveView();
    return true;
  }
  function rememberRoadTask(){
    const task=roadTask();
    if(!task)return;
    task.driving=driving;
    save();
  }
  function failRoadJob(line){
    s[roadJobs[s.story].field]=null;
    realPolice.clear();
    clearCourse();
    notice=line;
    save();
  }
  function checkRoadJob(dt){
    const task=roadTask();
    if(!task)return;
    task.left-=dt;
    const {plan,stops,start}=roadJobs[s.story], step=plan.steps[task.leg];
    if(task.left<=0){failRoadJob("Aeg sai läbi. Uue katse koht: "+(start||realKopuStops[0]).name+".");return;}
    if(step.stars&&!task.evaded){
      task.retry=Math.max(0,task.retry-dt);
      if(!task.retry){
        const result=realPolice.tick(dt,x,z,speed,step.stars);
        if(result==="fine"){
          const fine=policeFine(step.stars);
          s.money-=fine;
          task.retry=9;
          speed=0;
          notice="Kinni peetud! Trahv "+fine+" €. Sõit jätkub.";
          rememberRoadTask();
        }else if(result==="escaped"){
          task.evaded=true;
          community.escape();
          rememberRoadTask();
        }
      }
    }
    if(!driving||(step.stop&&Math.abs(speed)>.5)||!roadTargetNearby())return;
    focus=stops[task.leg].name;
    if(step.stars)realPolice.clear();
    if(task.leg+1<plan.steps.length){
      if(!startRoadLeg(task.leg+1))return;
      notice=step.say||"Kontrollpunkt läbitud.";
    }else{
      rewardStory(plan);
      clearCourse();
      notice=step.say+"  ·  +"+plan.pay+" €";
      save();
    }
    if(step.say)speak(step.say);
  }
  function roadJobHud(w,ink,white){
    const job=roadJobs[s.story], task=roadTask(), width=Math.min(375,w-36),left=w-width-18,top=73;
    const next=task?job.plan.steps[task.leg].text:(roadTargetNearby()?"E  ":"")+job.offer;
    box(left,top,width,task?95:70,ink,12);
    txt(job.plan.title,left+15,top+25,17,white,"left",700);
    txt(next,left+15,top+50,15,white,"left");
    mapButton(left+width-78,top+7,68,31,"GPS  R",()=>guide(roadTarget()));
    if(task){
      const seconds=Math.ceil(task.left);
      const time=Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
      const pursuit=job.plan.steps[task.leg].stars&&!task.retry&&!task.evaded?"  ·  Politsei ★":"";
      txt(time+" jäänud"+pursuit+"  ·  Q Loobu",left+15,top+76,14,"#afd2dd","left");
    }
  }
  function realStoryAvailable(index){
    return s.story===index && !drive && !s.jail && !intro && !race && !craft && !s.realTaxi && !boat && !flight;
  }
  function openingAvailable(){
    return realStoryAvailable(0);
  }
  function photoAvailable(){
    return realStoryAvailable(1);
  }
  function photoTarget(){
    return realPhotoStops[s.realPhoto%3];
  }
  function photoNearby(){
    const [a,b]=photoTarget().point;
    return !driving&&Math.hypot(x-a,z-b)<5;
  }
  function photoInteract(){
    if(!photoNearby())return;
    const step=s.realPhoto;
    const line=step ? photoPlan.steps[step-1].say : photoPlan.offer;
    if(step===3){
      rewardStory(photoPlan);
      clearCourse();
      notice=line+"  ·  +"+photoPlan.pay+" €";
    }else{
      s.realPhoto=step+1;
      guide(photoTarget());
      notice=line;
    }
    speak(line);
    changed=true;
    saveView();
    save();
  }
  function showStoryActors(){
    const available=photoAvailable(), kopu=roadJobAvailable(), key=wrongKeyAvailable();
    vello.visible=available&&Math.hypot(x-vello.position.x,z-vello.position.z)<120;
    if(vello.visible)vello.rotation.y=Math.atan2(x-vello.position.x,z-vello.position.z);
    kopuActors.update(kopu&&s.story!==5,roadTask(),x,z,s.story);
    leida.visible=kopu&&s.story===5&&Math.hypot(x-leida.position.x,z-leida.position.z)<130;
    if(leida.visible)leida.rotation.y=Math.atan2(x-leida.position.x,z-leida.position.z);
    const task=wrongKeyTask(), parked=task?.parked;
    const rein=keyActors.rein;
    rein.visible=key&&Math.hypot(x-rein.position.x,z-rein.position.z)<130;
    if(rein.visible)rein.rotation.y=Math.atan2(x-rein.position.x,z-rein.position.z);
    keyActors.car.visible=!!parked&&(task.step===0||!driving)&&Math.hypot(x-parked[0],z-parked[1])<200;
    if(keyActors.car.visible){
      const [u,v,heading]=parked;
      keyActors.car.rotation.y=-heading;
      groundRealCar(keyActors.car,u,v,Math.sin(heading),-Math.cos(heading),heightAt,.12);
    }
    const [a,b]=(key?wrongKeyTarget():kopu?roadTarget():photoTarget()).point;
    storyMarker.visible=(available||kopu||(key&&task?.step!==1))&&Math.hypot(x-a,z-b)<145;
    if(storyMarker.visible)storyMarker.position.set(a,heightAt(a,b)+.11,b);
  }
  function rememberOpening(){
    const task=s.realOpening;
    if(!task)return;
    task.at=[x,z,angle];
    task.driving=driving;
    if(driving)task.parked=task.at.slice();
  }
  function resumeRealStory(){
    if(s.realTaxi){
      driving=s.realTaxi.driving&&canStand(x,z,1.18);
      if(driving&&zoom<1)zoom=6;
      guide(realTaxiStops[s.realTaxi.destination]);
      return;
    }
    const stolen=wrongKeyTask();
    if(stolen){
      driving=stolen.driving&&canStand(x,z,1.18);
      if(driving&&zoom<1)zoom=6;
      guideWrongKey();
      return;
    }
    const task=roadTask();
    if(task){
      driving=task.driving&&canStand(x,z,1.18);
      if(driving&&zoom<1)zoom=6;
      guide(roadTarget());
      return;
    }
    if(photoAvailable()&&s.realPhoto){guide(photoTarget());return;}
    resumeOpening();
  }
  function resumeOpening(){
    const task=s.realOpening;
    if(!task||!openingAvailable())return;
    if(!canStand(...task.at.slice(0,2),task.driving?1.18:.38)||
       !canStand(...task.parked.slice(0,2),1.18)){
      failOpening("Auto asukoht ei olnud enam läbitav. Räägi Selveri juures Joonasega.");
      return;
    }
    [x,z,angle]=task.at;
    driving=task.driving;
    if(driving&&zoom<1)zoom=6;
    guideOpening();
  }
  function guideOpening(){
    const task=s.realOpening;
    const goal=task ? task.step ? ["Kärdla kool",realOpeningStops.school] : ["Punane WMB",task.parked] : ["Joonas · Selver",realOpeningStops.giver];
    guide({name:goal[0],point:goal[1].slice(0,2)});
  }
  function offerOpening(){
    if(!openingAvailable()||s.realOpening||driving||Math.hypot(x-realOpeningStops.giver[0],z-realOpeningStops.giver[1])>6)return;
    if(!canStand(...realOpeningStops.parking.slice(0,2),1.18)){
      notice="Parkimiskoht on kinni.";
      return;
    }
    s.realOpening={step:0,left:null,at:[x,z,angle],parked:realOpeningStops.parking.slice(),driving:false};
    guideOpening();
    notice=introPlan.offer;
    speak(notice);
    save();
  }
  function failOpening(line){
    if(!s.realOpening)return;
    s.realOpening=null;
    clearCourse();
    notice=line;
    save();
  }
  function checkOpening(dt){
    if(!openingAvailable())return;
    const task=s.realOpening;
    if(!task)return;
    rememberOpening();
    if(!task.step)return;
    task.left-=dt;
    if(task.left<=0){
      failOpening("Aeg sai läbi. Uue katse jaoks räägi Selveri juures Joonasega.");
      return;
    }
    if(!driving||Math.abs(speed)>.5||Math.hypot(x-realOpeningStops.school[0],z-realOpeningStops.school[1])>=9)return;
    const finished=openingActors.car;
    area.remove(car);
    car=cloneRealCar(finished);
    area.add(car);
    finished.visible=false;
    rewardStory(introPlan);
    focus="Kärdla kool";
    clearCourse();
    notice=introPlan.steps[1].say+"  ·  +"+introPlan.pay+" €";
    speak(introPlan.steps[1].say);
    save();
  }
  function openingHud(w,ink,white){
    if(!openingAvailable())return;
    const task=s.realOpening, width=Math.min(375,w-36), left=w-width-18, top=73;
    const next=task ? introPlan.steps[task.step].text :
      Math.hypot(x-realOpeningStops.giver[0],z-realOpeningStops.giver[1])<=6&&!driving ?
        "E  Räägi Joonasega" : "Räägi Joonasega Selveri juures";
    box(left,top,width,task?95:70,ink,12);
    txt(introPlan.title,left+15,top+25,17,white,"left",700);
    txt(next,left+15,top+51,15,white,"left");
    mapButton(left+width-78,top+7,68,31,"GPS  R",guideOpening);
    if(task){
      const label=task.step ? Math.ceil(task.left)+" s jäänud" : "F või G  Istu autosse";
      txt(label+"  ·  Q Loobu",left+15,top+76,14,"#afd2dd","left");
    }
  }
  function useRealPlane(){
    if(flight){leaveRealPlane();return true;}
    if(boat||driving||drive||s.realOpening||s.realPhoto||roadTask()||wrongKeyTask()||s.realTaxi)return false;
    if(!airfield?.near(x,z))return false;
    flight={...airfield,point:[x,z]};
    zoom=11;
    changed=true;
    notice="W gaas · S pidur · tühik üles · Shift alla · F välju";
    return true;
  }
  function leaveRealPlane(force=false){
    const out=flight.exit();
    if(!out&&!force){notice="Maandu ja peatu enne väljumist.";return;}
    if(out){flight.park();[x,z]=out;}
    else{flight.reset();[x,z]=flight.point;}
    flight=null;
    zoom=0;
    changed=true;
    notice="";
  }
  function moveRealPlane(dt){
    const b=prefs.bindings.car, plane=flight.plane;
    const held=(...keys)=>keys.some(key=>keysDown.has(key));
    const turn=Number(held(b.right,"arrowright"))-Number(held(b.left,"arrowleft"));
    const up=Number(held(" ","arrowup"))-Number(held("shift","arrowdown"));
    const problem=flight.tick(turn,up,held(b.accelerate),held(b.reverse),dt,s.islandSeconds||0);
    if(problem){notice=problem;leaveRealPlane(true);notice=problem;return;}
    travelledMetres+=Math.hypot(x-plane.x,z-plane.z);
    [x,z,angle]=[plane.x,plane.z,plane.heading];
    changed=true;
  }
  function useRealBoat(){
    if(boat){leaveRealBoat();return true;}
    if(driving||drive||s.realOpening||s.realPhoto||roadTask()||wrongKeyTask()||s.realTaxi)return false;
    const candidate=sea.near(x,z);
    if(!candidate)return false;
    boat=candidate;
    [x,z,angle]=[boat.x,boat.z,boat.heading];
    zoom=11;
    changed=true;
    notice=boat.name+" · F kaldale";
    return true;
  }
  function leaveRealBoat(force=false){
    if(!force&&Math.abs(boat.speed)>1.5){notice="Peatu enne kaldale astumist.";return;}
    const shore=sea.shore(boat);
    if(!shore&&!force){notice="Sõida kaldale lähemale.";return;}
    if(shore)boat.point=shore;
    else{
      [boat.x,boat.z,boat.heading]=boat.start;
      boat.point=boat.home.slice();
    }
    [x,z]=boat.point;
    boat.speed=boat.slip=boat.roll=boat.throttle=0;
    fishing.stop();
    boat=null;
    zoom=0;
    changed=true;
    notice="";
  }
  function moveRealBoat(dt){
    const b=prefs.bindings.car;
    const held=(binding,alternate)=>keysDown.has(binding)||keysDown.has(alternate);
    const turn=Number(held(b.right,"arrowright"))-Number(held(b.left,"arrowleft"));
    const gas=Number(held(b.accelerate,"arrowup"))-Number(held(b.reverse,"arrowdown"));
    navigateBoat(boat,turn,gas,keysDown.has("shift"),keysDown.has(b.handbrake),dt,
      sea.water,(a,b)=>sea.blocked(a,b,boat),false);
    const distance=Math.hypot(x-boat.x,z-boat.z);
    if(distance||turn)changed=true;
    travelledMetres+=distance;
    [x,z,angle]=[boat.x,boat.z,boat.heading];
    const result=fishing.tick(boat,dt,s.islandSeconds||0);
    if(result)notice=result;
  }
  function activeCar(){
    if(openingAvailable()&&s.realOpening)return openingActors.car;
    if(wrongKeyTask()?.step>0)return keyActors.car;
    return car;
  }
  function saveRealFuel(){
    if(!realFuelDirty)return;
    realFuelDirty=false;
    save();
  }
  function realFuelStation(){
    let station=null,distance=Infinity;
    for(const row of fuelStations){
      const d=Math.hypot(x-row.point[0],z-row.point[1]);
      if(d<distance){station=row;distance=d;}
    }
    return {station,distance};
  }
  function realFuelService(){
    if(!driving||Math.abs(speed)>.5){notice="Tankimiseks peatu autoga.";return;}
    const vehicle=activeCar(), kind=carClass(vehicle);
    if(!kind)return;
    const before=fuelLeft(vehicle), available=realFuelStation();
    if(available.station&&available.distance<=18){
      const need=kind.tank-before, litres=Math.min(need,purse()/economy.fuel);
      if(need<.3){notice="Paak on täis.";return;}
      if(litres<.3){notice="Tankimiseks jääb raha puudu.";return;}
      const paid=spend(litres*economy.fuel);
      setFuel(before+litres,vehicle);
      notice=available.station.name+" · Tangitud "+metres.format(litres)+" l · "+paid+" €.";
      bell();
      save();
    }else if(before<=0){
      const paid=spend(economy.canister.price);
      setFuel(economy.canister.litres,vehicle);
      notice="Kütusekanister · "+economy.canister.litres+" l · "+paid+" €.";
      bell();
      save();
    }else if(available.station){
      guide(available.station);
      notice="Lähim tankla · "+available.station.name;
    }
  }
  function burnRealFuel(vehicle,spec,dt){
    const before=fuelLeft(vehicle);
    if(!before||!dt)return;
    const load=driven.handbrake||speed*driven.gas<0?0:Math.abs(driven.gas)*driven.motor.rev;
    const left=before-fuelUsed(spec,load,dt);
    setFuel(left,vehicle);
    realFuelDirty=true;
    const low=carClass(vehicle).tank*.12;
    if(left<=0)notice="Paak on tühi. Vajuta 9 kütusekanistri tellimiseks.";
    else if(before>low&&left<=low)notice="Kütus hakkab otsa saama. 9 näitab lähimat tanklat.";
  }
  function realCarAudio(car){
    if(boat&&!search&&!document.hidden){
      engineSound({car:boat.obj,spec:null,rpm:.22+boat.throttle*.68,tone:.75});
      vehicleSounds.quiet();
      return;
    }
    if(search||!driving||document.hidden){
      engineSound(null);
      vehicleSounds.quiet();
      return;
    }
    const spec=carSpec(car), motor=driven.motor;
    const running=spec&&driven.car===car&&motor.car===car;
    const cutoff=(s.damage?.[car.userData.look?.[1]]||0)>=100||fuelLeft(car)<=0;
    const roadSpeed=Math.hypot(speed,running?driven.ride.side:0)*3.6;
    const state={car,spec,cutoff,speed:roadSpeed,
      rpm:spec?(running?Math.max(820,motor.rev*spec.redline):820):twoWheelRev(null,Math.abs(speed)),
      gear:speed<-.1?-1:(running?motor.gear+1:1),
      handbrake:!!(running&&driven.handbrake),brake:running&&speed*driven.gas<0?1:0,
      ground:running?driven.ground:null,
      pull:!!(running&&driven.gas>0&&!motor.change),
      slipAngle:running&&Math.abs(speed)>1?Math.atan2(driven.ride.side,Math.abs(speed)):0};
    engineSound(state);
    vehicleSounds.tick(state);
  }
  function move(dt){
    const bindings=prefs.bindings[driving?"car":"walk"];
    const held=(binding,alternate)=>keysDown.has(binding)||keysDown.has(alternate);
    const turn=Number(held(bindings.right,"arrowright"))-Number(held(bindings.left,"arrowleft"));
    const gas=Number(held(bindings.forward??bindings.accelerate,"arrowup"))-
      Number(held(bindings.back??bindings.reverse,"arrowdown"));
    if(turn||gas){notice="";beaconView=false;}
    let lateral=0;
    if(driving){
      const car=activeCar(),spec=carSpec(car), brake=keysDown.has(bindings.handbrake);
      const steering=turn*prefs.steering*(prefs.invert?-1:1);
      if(spec){
        if(!speed||driven.car!==car){
          Object.assign(driven.ride,{side:0,spin:0,push:0});
          driven.steerNow=0;
        }
        const name=roads.surfaceAt(x,z),type=surfaceTypes[name],parts=buildOf(car)||{};
        const grip=type.grip*(1-(snowNow[0]?type.snow:type.rain*wetness.value));
        fitParts(parts,s.tune,driven.tuning);
        Object.assign(driven,{car,velocity:speed,yaw:angle,handbrake:brake,empty:fuelLeft(car)<=0,
          health:1-(s.damage?.[car.userData.look?.[1]]||0)*.007,drift:keysDown.has("shift")||parts.diff,
          ground:{name,grip,slow:type.slow,loose:1-type.grip}});
        integrateFourWheels(spec,steering,gas,dt,driven);
        speed=driven.velocity;
        angle=driven.yaw;
        lateral=driven.ride.side;
        burnRealFuel(car,spec,dt);
      }else{
        speed=Math.max(-8,Math.min(32,speed+gas*dt*(gas*speed<0?14:6)));
        if(!gas||brake)speed*=Math.exp(-dt*(brake?7:1.2));
        angle+=steering*dt*Math.max(-1,Math.min(1,speed/3))*1.6/(1+.032*Math.abs(speed));
      }
    }else{
      angle+=turn*dt*1.95;
      speed=gas*(keysDown.has(bindings.sprint)?6.2:2.1)*(coffee>0?1.18:1);
    }
    if (turn) changed = true;
    if(!dt||(!speed&&!lateral))return;
    const fromX = x, fromZ = z;
    const n=Math.ceil(Math.hypot(speed,lateral)*dt/.34), h=dt/n;
    const dx=(Math.sin(angle)*speed+Math.cos(angle)*lateral)*h,
      dz=(-Math.cos(angle)*speed+Math.sin(angle)*lateral)*h,r=driving?1.18:.38;
    const parked=openingAvailable()?s.realOpening?.parked:wrongKeyTask()?.parked;
    const free=(a,b)=>canStand(a,b,r)&&!roadTraffic.blocks(a,b,r)&&
      (driving||!parked||Math.hypot(a-parked[0],b-parked[1])>2);
    for(let i=0;i<n;i++){
      if(free(x+dx,z+dz)){x+=dx;z+=dz;}
      else if(!driving&&dx&&free(x+dx,z))x+=dx;
      else if(!driving&&dz&&free(x,z+dz))z+=dz;
      else {if(driving)taxiImpact(Math.abs(speed));speed=0;break;}
    }
    const moved = Math.hypot(x - fromX, z - fromZ);
    wheelTravel=driving&&speed<0?-moved:moved;
    if (moved) {
      travelledMetres += moved;
      changed = true;
    }
  }
  function drawElevation(width,top,ink,white) {
    const series=course.elevation, known=series.filter(h=>h!==null);
    const low=Math.floor(Math.min(...known)), high=Math.ceil(Math.max(...known));
    const plotLeft=36,plotRight=width-3,plotTop=top+41,plotBottom=top+101;
    box(18,top,width,150,ink,12);
    txt("Tee kõrgusprofiil",34,top+26,16,white,"left",700);
    txt(low+"–"+high+" m",plotRight,top+26,14,"#afd2dd","right");
    ctx.beginPath();
    let connected=false;
    for(let i=0;i<series.length;i++){
      const metres=series[i];
      if(metres===null){connected=false;continue;}
      const u=plotLeft+(plotRight-plotLeft)*i/(series.length-1);
      const v=plotBottom-(plotBottom-plotTop)*(metres-low)/Math.max(1,high-low);
      if(connected)ctx.lineTo(u,v);
      else ctx.moveTo(u,v);
      connected=true;
    }
    ctx.lineWidth=2;
    ctx.strokeStyle="#58deed";
    ctx.stroke();
    txt("0 km",plotLeft,top+119,12,white,"left");
    txt(km.format(course.metres/1000)+" km",plotRight,top+119,12,white,"right");
    txt("Maapind · Maa- ja Ruumiamet 2021–2024",plotLeft,top+140,12,"#afd2dd","left");
  }
  function draw(w,h){
    const now=performance.now(),dt=Math.max(0,Math.min(.09,(now-last)/1000));
    last=now;
    ctx.clearRect(0,0,w,h);
    if(!ready){
      box(0,0,w,h,"#102833");
      txt(failure||"Laadin Hiiumaa hooneid…",w/2,h/2,23,"#fff","center",700);
      return;
    }
    if(!search){
      coffee=Math.max(0,coffee-dt);
      if(boat)moveRealBoat(dt);
      else if(flight)moveRealPlane(dt);
      else{
        move(dt);
        roadTraffic.tick(dt,x,z,driving);
        checkOpening(dt);
        checkRoadJob(dt);
        checkWrongKey(dt);
        checkTaxi(dt);
      }
    }
    followCourse();
    if ((s.islandSeconds||0)>weatherSaved+5)changed=true;
    if (now >= saveAt && (changed || roadTask() || wrongKeyTask() || s.realTaxi)) {
      saveAt = now + 5000;
      rememberRoadTask();
      rememberWrongKey();
      rememberTaxi();
      saveRealFuel();
      saveView();
    }
    roads.update(x,z,dt);houses.update(x,z);woods.update(x,z);
    shops.update(x,z,dt);
    posti.tick(x,z);
    if(Math.abs(x)<180 && Math.abs(z)<240)square(dt);
    const dx=Math.sin(angle), dz=-Math.cos(angle);
    const overhead=T.MathUtils.smoothstep(zoom,30,80);
    const distance=zoom*(1-.4*overhead);
    const y=1.69+zoom*(.59+.41*overhead);
    const cameraX=x-dx*distance,cameraZ=z-dz*distance;
    eye.position.set(cameraX,Math.max(heightAt(x,z)+y,heightAt(cameraX,cameraZ)+1.4),cameraZ);
    const raised=T.MathUtils.smoothstep(zoom,0,6);
    const beacon=beaconView?T.MathUtils.smoothstep(zoom,6,16):0;
    const ahead=10+8*raised+14*beacon;
    const targetX=x+dx*ahead,targetZ=z+dz*ahead;
    eye.lookAt(targetX,heightAt(targetX,targetZ)+1.55*(1-raised)+19*beacon,targetZ);
    if(flight){
      const {alt}=flight.plane, back=x-dx*14, side=z-dz*14;
      eye.position.set(back,Math.max(alt+4,heightAt(back,side)+1.4),side);
      eye.lookAt(x+dx*8,alt+1,z+dz*8);
    }
    if(eye.aspect!==w/h){eye.aspect=w/h;eye.updateProjectionMatrix();}
    // The full-size camera uses the same weather and day as the campaign.
    atmosphereTick(search?0:dt,eye);
    const campaignSun=scene.userData.sun;
    sun.color.copy(campaignSun.color);
    sun.intensity=campaignSun.intensity*2.1/4.6;
    hemisphere.intensity=T.MathUtils.lerp(.18,1.18,dome.material.uniforms.daylight.value);
    if(!sun.shadow.map||now>=lightAt||Math.abs(x-sun.target.position.x)>18||Math.abs(z-sun.target.position.z)>18){
      sun.position.subVectors(campaignSun.position,campaignSun.target.position).normalize().multiplyScalar(148);
      sun.target.position.set(x,heightAt(x,z),z);
      sun.position.add(sun.target.position);
      sun.shadow.needsUpdate=true;
      lightAt=now+800;
    }
    for(const {clone,source} of weatherMeshes)clone.visible=source.visible;
    const available=openingAvailable(), story=available?s.realOpening:null;
    openingActors.update(available,story,x,z,driving);
    showStoryActors();
    const playerCar=activeCar();
    car.visible=false;
    if(driving){
      playerCar.visible=zoom>1;
      playerCar.rotation.y=-angle;
      groundRealCar(playerCar,x,z,dx,dz,heightAt,.12);
      turnWheels(playerCar,search?0:wheelTravel,driven.steerNow*.5);
      wheelTravel=0;
    }
    realCarAudio(playerCar);
    renderer.domElement.style.display="block";
    dome.position.copy(eye.position);
    dome.children[0].visible=scene.userData.sky.children[0].visible;
    area.fog.color.copy(scene.fog.color);
    area.fog.density=Math.max(.0029,scene.fog.density-.0013);
    for(const one of sea.boats)poseBoat(one,s.islandSeconds||0,0);
    renderer.render(area,eye);
    const ink="#102b37ed",white="#fff8e9";
    box(18,18,376,124,ink,13);
    txt("1:1   /   "+focus.slice(0,29),34,48,20,white,"left",700);
    txt((58.9975-z/111400).toFixed(5)+"° N   "+(22.74703+x/57470).toFixed(5)+"° E",34,77,16,"#b7d9de","left");
    const height=elevation.at(x,z), altitude=height===null ? "" : "  ·  Maapind " + metres.format(height) + " m";
    txt("Läbitud " + km.format(travelledMetres / 1000) + " km" + altitude,34,102,15,white,"left",600);
    txt(islandTime(),34,124,14,"#afd2dd","left",600);
    const searchKey=boundGameKey(driving||boat?"car":"walk","/")==="/";
    mapButton(w-284,22,126,42,searchKey?"Otsi   /":"Otsi",find);
    mapButton(w-146,22,124,42,returnToMenu ? "Menüü  Esc" : "Kaart  Esc",close);
    box(18,h-86,Math.min(850,w-36),65,ink,12);
    const controls=flight
      ? "Lennuk · "+Math.round(flight.plane.speed*3.6)+" km/h · "+Math.round(flight.plane.alt-heightAt(x,z))+" m    W gaas  S pidur  Tühik üles  Shift alla  F Välju"
      : boat
      ? boat.name+" · "+Math.round(Math.abs(boat.speed)*3.6)+" km/h    "+movementLabel("car")+"  Sõida     F  Kaldale"
      : (driving?Math.round(Math.abs(speed)*3.6)+" km/h":"Jalgsi")+"    "+movementLabel(driving?"car":"walk")+
        "  Liigu     G  "+(driving?"Välju":"Auto")+"     H  Hoone    F1  Vaade    Hiireratas  Kõrgus    Home  Keskväljak";
    txt(controls,32,h-59,16,white,"left",600);
    txt(notice||"© OpenStreetMapi kaastöölised · ODbL 1.0 · Protomaps     Enamiku majade kõrgus on hinnanguline",32,h-35,14,"#afd2dd","left");
    if(!search&&s.realTaxi)taxiHud(w,ink,white);
    else if(!search){
      openingHud(w,ink,white);
      if(roadJobAvailable())roadJobHud(w,ink,white);
      if(wrongKeyAvailable())wrongKeyHud(w,ink,white);
      if(photoAvailable()){
        const width=Math.min(375,w-36), left=w-width-18, top=73;
        const step=s.realPhoto, next=step ? photoPlan.steps[step-1].text : "Räägi Velloga Pika Maja juures";
        box(left,top,width,70,ink,12);
        txt(photoPlan.title,left+14,top+22,16,white,"left",750);
        txt((photoNearby()?"E  ":"")+next,left+14,top+48,14,white,"left",650);
        mapButton(left+width-73,top+6,63,29,"GPS  R",()=>guide(photoTarget()));
      }
      if(boat&&fishing.active()){
        const [title,detail]=fishing.status(boat), left=Math.max(18,w-349);
        box(left,73,331,68,ink,12);
        txt(title,left+14,97,16,white,"left",750);
        txt(detail+"  ·  Q Loobu",left+14,123,14,white,"left",650);
      }
      else if(boat&&Math.hypot(boat.x-boat.start[0],boat.z-boat.start[1])<12)
        txt("E  Mine võrkudele",w/2,h-106,16,white,"center",700);
      const berth=!driving&&!boat&&sea.near(x,z);
      if(berth)txt("F  "+berth.name,w/2,h-106,16,white,"center",700);
      if(!boat&&realShopHere())txt("E  "+realShopPrompt(),w/2,h-106,16,white,"center",700);
      if(driving&&realFuelStation().distance<=18)txt("9  Tangi",w/2,h-106,16,white,"center",700);
      if(driving&&taxiNearStop()&&!s.realOpening&&!s.realPhoto&&!roadTask()&&!wrongKeyTask())
        txt("E  Võta taksoklient peale",w/2,h-106,16,white,"center",700);
    }
    if (course && !search) {
      const top = 152, width = Math.min(430,w-36);
      box(18,top,width,69,ink,12);
      txt(course.name.slice(0,26),34,top+24,16,white,"left",700);
      const next = course.offRoute ? "Leia lähim marsruudijoon" :
        course.direction ? "Suund " + course.direction : "Sõida marsruudile";
      const guidance = course.arrived ? "Kohal · lähim sõidutee" :
        km.format(course.remaining / 1000) + " km teed mööda · " + next;
      txt(guidance,34,top+49,14,white,"left");
      mapButton(18+width-49,top+8,40,36,"×",clearCourse);
      if(course.elevation.some(value=>value!==null)){
        mapButton(18+width-145,top+7,85,32,showProfile?"Peida L":"Reljeef L",()=>{showProfile=!showProfile;});
        if(showProfile)drawElevation(width,top+76,ink,white);
      }
    }
    if(search){
      const start=Math.max(0,index-6), end=Math.min(start+7,rows.length);
      box(18,152,475,104+(end-start)*42,ink,14);
      txt(query+"▏",35,188,21,white,"left",600);
      txt(notice||"Kohanimi või koordinaadid · Enter vaata · Shift+Enter GPS",35,217,14,"#bedee1","left");
      for(let i=start;i<end;i++){
        const row=rows[i], top=232+42*(i-start);
        if(i===index)box(29,top,451,39,"#215a66",6);
        txt(row.name.slice(0,35),40,top+26,17,white,"left",600);
        mapButtons.push([29,top,384,39,()=>jump(row)]);
        mapButton(418,top+4,61,31,"GPS",()=>guide(row));
      }
    }
  }
  return {enter,close,draw,backupView,replaceBackupView,get active(){return active;},get ready(){return ready;}};
})();
