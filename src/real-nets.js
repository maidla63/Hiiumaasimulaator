// Choose reachable buoys near the boat's berth on the actual coastline.
function realNetSites(boat,sea){
  const [x,z]=boat.start, size=6, queue=[[0,0]], seen=new Set(["0,0"]), sites=[];
  for(let i=0;i<queue.length;i++){
    const [a,b]=queue[i], u=x+a*size, v=z+b*size;
    const distance=Math.hypot(a,b)*size;
    if(distance>=48&&sites.every(([p,q])=>Math.hypot(p-u,q-v)>=44)&&
        [0,Math.PI/2].every(heading=>!sea.blocked(u,v,boat,heading))){
      sites.push([u,v]);
      if(sites.length===nets.length)return sites;
    }
    for(const [da,db] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const c=a+da,d=b+db,id=[c,d].join(",");
      if(Math.hypot(c,d)*size>210||seen.has(id))continue;
      const heading=Math.atan2(da,-db);
      if([.5,1].some(t=>sea.blocked(u+da*size*t,v+db*size*t,boat,heading)))continue;
      queue.push([c,d]);
      seen.add(id);
    }
  }
  return [];
}

function makeRealNets(area,sea){
  const floats=nets.map(source=>{
    const mesh=openingClone(source);
    area.add(mesh);
    return mesh;
  });
  let job=null;
  function start(boat){
    const from=boat.start.slice(0,2);
    if(Math.hypot(boat.x-from[0],boat.z-from[1])>=12||Math.abs(boat.speed)>=4)
      return "Võrkudele minekuks peatu oma kai juures.";
    const sites=realNetSites(boat,sea);
    if(!sites.length)return "Selle kai juures pole praegu vaba püügiala.";
    job={from,fish:0,remaining:sites.length,stops:sites.map((at,i)=>{
      const mesh=floats[i];
      mesh.position.set(at[0],0,at[1]);
      mesh.visible=true;
      return {at,mesh,hold:0};
    })};
    return "Sõida lipuga poi juurde ja aeglusta.";
  }
  function stop(){
    for(const mesh of floats)mesh.visible=false;
    job=null;
  }
  function tick(boat,dt,time){
    if(!job)return;
    for(const [i,one] of job.stops.entries()){
      if(!one.mesh.visible)continue;
      one.mesh.position.y=Math.sin(time*1.7+i)*.09;
      one.mesh.rotation.z=Math.sin(time*1.3+i*2)*.09;
      if(Math.hypot(boat.x-one.at[0],boat.z-one.at[1])>6.5||Math.abs(boat.speed)>5)continue;
      one.hold+=dt;
      if(one.hold<1.6)continue;
      one.mesh.visible=false;
      job.fish+=3+Math.floor(Math.random()*6);
      job.remaining--;
      bell();
    }
    if(job.remaining||Math.hypot(boat.x-job.from[0],boat.z-job.from[1])>=12||Math.abs(boat.speed)>=4)return;
    const pay=economy.nets+economy.fish*job.fish;
    stop();
    s.money+=pay;
    s.jobs++;
    bell();
    save();
    return "Saak maale toodud · +"+pay+" €";
  }
  function status(boat){
    const distance=([x,z])=>Math.hypot(boat.x-x,boat.z-z);
    const target=job.remaining
      ? job.stops.filter(one=>one.mesh.visible).map(one=>one.at).sort((a,b)=>distance(a)-distance(b))[0]
      : job.from;
    const directions=["otse","paremal ees","paremal","paremal taga","taga","vasakul taga","vasakul","vasakul ees"];
    const relative=Math.atan2(target[0]-boat.x,boat.z-target[1])-boat.heading;
    const direction=directions[(Math.round(relative*4/Math.PI)%8+8)%8];
    const label=job.remaining ? "Lähim võrk" : "Tagasi kai juurde";
    return ["Võrgud · "+(job.stops.length-job.remaining)+"/"+job.stops.length+" · "+job.fish+" kala",
      label+" "+Math.round(distance(target))+" m · "+direction];
  }
  return {start,stop,tick,status,active:()=>job!==null};
}
