// Both maps share progress, but compact-world coordinates have a different scale.
// Anchor a legacy position at a walkable spot near its closest known landmark.
function realSaveLandmarks(game) {
  const started=game.stage>0||game.story>0||game.seen?.length>1||game.gems?.length>0||game.journal?.task>0;
  if(!started||!Number.isFinite(game.x)||!Number.isFinite(game.y))return [];
  const anchors=[
    "Selver", "Kärdla Põhikool", "Pompsude töökoda", "Käina",
    "Kõpu tuletorn", "Tahkuna tuletorn", "Sõru sadam", "Heltermaa sadam",
    "Ristna lõunaranna parkla", "Kärdla-Nõmme metsatee",
  ];
  return anchors.map((name,index)=>{
    const [x,z]=places[index];
    return {name,gap:Math.hypot(game.x-x,game.y-z)};
  }).sort((a,b)=>a.gap-b.gap).map(row=>row.name);
}

function savedRealMapView(value){
  if(!value||!Number.isFinite(value.x)||!Number.isFinite(value.z)||
    Math.abs(value.x)>=70000||Math.abs(value.z)>=70000)return null;
  const bound=(number,max,fallback)=>Number.isFinite(number)&&number>=0&&number<=max?number:fallback;
  return {x:value.x,z:value.z,
    angle:Number.isFinite(value.angle)?Math.atan2(Math.sin(value.angle),Math.cos(value.angle)):Math.PI,
    zoom:bound(value.zoom,170,30),
    focus:typeof value.focus==="string"?value.focus.slice(0,100):"Kärdla Keskväljak",
    distance:bound(value.distance,1e9,0),
    islandSeconds:bound(value.islandSeconds,1e10,0)};
}
