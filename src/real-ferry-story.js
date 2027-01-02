// Use public approach roads to the beach and ferry gates on the measured map.
const realFerryStart={name:"Leida · Sõru sadam",point:[-12920,33947]};
const realFerryStops=[
  {name:"Ristna lõunaranna parkla",point:[-40227.08,7999.97]},
  {name:"Heltermaa sadama sissesõit",point:[17193.28,14713.19]},
  {name:"Heltermaa praamikai",point:[17289,14617]},
];

function savedRealFerry(value,story){
  if(story!==5||!value||![0,1,2].includes(value.leg)||
    !Number.isFinite(value.left)||value.left<=0||value.left>9000)return null;
  const retry=Number.isFinite(value.retry)?Math.min(12,Math.max(0,value.retry)):0;
  return {leg:value.leg,left:value.left,driving:value.driving===true,retry,evaded:value.evaded===true};
}

function realFerryDeadline(metres,minimum,leg){
  return leg===2?Math.max(minimum,Math.ceil((metres/8+20)/5)*5):realKopuDeadline(metres,minimum);
}

function makeRealFerryActor(area,heightAt){
  const [x,z]=realFerryStart.point;
  const {frame,limbs}=makeFigure({coat:0x375369,legs:0x343d49,top:"jacket",long:true,slim:true,hair:0x726047});
  frame.name="Leida · Sõru sadam";
  frame.position.set(x-1.6,heightAt(x-1.6,z),z);
  frame.visible=false;
  for(const limb of limbs){
    limb.arm.rotation.z=limb.f*.10;
    limb.fore.rotation.x=-.19;
  }
  area.add(frame);
  return frame;
}
