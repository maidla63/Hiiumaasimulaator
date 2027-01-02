// Rein waits by the ferry terminal access road, clear of the car lanes.
const realWrongKeyStops = [
  {name:"Rein · Heltermaa", point:[17289,14617]},
  {name:"Roheline WMB · Selver", point:[947,927]},
];

function savedRealWrongKey(value, story) {
  if(story!==4||!value||![0,1,2].includes(value.step)||
    !Number.isFinite(value.retry)||value.retry<0||value.retry>12)return null;
  const point=value.parked;
  const parked=Array.isArray(point)&&point.length===3&&point.every(Number.isFinite)&&
    Math.abs(point[0])<70000&&Math.abs(point[1])<70000 ? point.slice() : [...realWrongKeyStops[1].point,-1.26];
  return {step:value.step,retry:value.retry,driving:value.driving===true,parked};
}

function makeRealWrongKeyActors(area,heightAt) {
  const [x,z]=realWrongKeyStops[0].point;
  const {frame,limbs}=makeFigure({coat:0x8c4c3f,legs:0x333e47,top:"jacket",hair:0x514539});
  frame.name="Rein · Heltermaa";
  frame.position.set(x+2,heightAt(x+2,z),z);
  frame.visible=false;
  for(const limb of limbs){
    limb.arm.rotation.z=limb.f*.10;
    limb.fore.rotation.x=-.19;
  }
  area.add(frame);
  const plate=storyDrives[4].steps[0].take, original=findPlate(plate);
  const car=original?cloneRealCar(original):blenderCar(0x24603e,plate,"e36");
  car.visible=false;
  car.name="Vale võti · "+plate;
  area.add(car);
  return {rein:frame,car};
}
