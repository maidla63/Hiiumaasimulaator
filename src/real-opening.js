// The first campaign job keeps its existing story index and reward. Only
// its anchors and driving deadline are specific to the metre-scale world.
const realOpeningStops = {
  giver: [966.1, 902.93],
  parking: [947, 927, -1.26],
  school: [264, -90],
};

function savedRealOpening(value, story) {
  function pose(point) {
    return Array.isArray(point) && point.length === 3 && point.every(Number.isFinite) &&
      Math.abs(point[0]) < 70000 && Math.abs(point[1]) < 70000;
  }
  if (story !== 0 || !value || ![0,1].includes(value.step) ||
      !pose(value.at) || !pose(value.parked)) return null;
  if (value.step === 1 && (!Number.isFinite(value.left) || value.left <= 0 || value.left > 600)) return null;
  return {step:value.step, left:value.step ? value.left : null,
    at:value.at.slice(), parked:value.parked.slice(), driving:value.step===1 && value.driving===true};
}

function makeRealOpeningActors(area, heightAt) {
  const {giver, school}=realOpeningStops;
  const plan=storyDrives[0], plate=plan.steps[0].take;
  const original=findPlate(plate);
  const car=original ? cloneRealCar(original) : blenderCar(0xa21823,plate,"e36");
  car.name="Esimene ots · "+plate;
  car.visible=false;
  area.add(car);
  function actor(name,look,at){
    const rig=makeFigure(look);
    const frame=rig.frame;
    frame.name=name;
    frame.position.set(at[0],heightAt(...at),at[1]);
    frame.visible=false;
    for(const limb of rig.limbs){
      limb.arm.rotation.z=limb.f*.10;
      limb.fore.rotation.x=-.19;
    }
    area.add(frame);
    return frame;
  }
  const joonas=actor("Joonas Teller",{coat:0xad292e,legs:0x313d48,top:"shirt",hair:0x403326},giver);
  const mari=actor("Õpetaja Mari",{coat:0x627f96,legs:0x293b4d,top:"jacket",long:true,slim:true,hair:0x714e3b},[266.8,-90.5]);
  const ring=new T.Mesh(new T.RingGeometry(.58,.68,24),
    new T.MeshBasicMaterial({color:0xffce68,side:T.DoubleSide}));
  ring.rotation.x=-Math.PI/2;
  ring.visible=false;
  area.add(ring);
  function update(enabled,task,x,z,driving){
    joonas.visible=enabled&&!task&&Math.hypot(x-giver[0],z-giver[1])<155;
    mari.visible=enabled&&task?.step===1&&Math.hypot(x-school[0],z-school[1])<155;
    for(const person of [joonas,mari]){
      if(person.visible)person.rotation.y=Math.atan2(x-person.position.x,z-person.position.z);
    }
    const target=enabled&&(task ? task.step ? school : task.parked : giver);
    ring.visible=!!target&&Math.hypot(x-target[0],z-target[1])<160;
    if(ring.visible)ring.position.set(target[0],heightAt(target[0],target[1])+.11,target[1]);
    car.visible=enabled&&!!task&&!driving&&Math.hypot(x-task.parked[0],z-task.parked[1])<275;
    if(car.visible){
      const [a,b,heading]=task.parked;
      car.rotation.y=-heading;
      groundRealCar(car,a,b,Math.sin(heading),-Math.cos(heading),heightAt,.12);
    }
  }
  return {car,update};
}
