// The fictional workshop sits by a service road in Kärdla's industrial area.
const realKopuStops = [
  {name:"Pompsude töökoda", point:[-1170,611]},
  {name:"Kõpu tuletorni parkla", point:[-31457,9047]},
];

function savedRealKopu(value, story) {
  if(story!==2||!value||![0,1].includes(value.leg)||
    !Number.isFinite(value.left)||value.left<=0||value.left>7200)return null;
  return {leg:value.leg,left:value.left,driving:value.driving===true};
}

function realKopuDeadline(metres, minimum) {
  // Budget for a 54 km/h average and two minutes for junctions and parking.
  return Math.max(minimum,Math.ceil((metres/15+120)/30)*30);
}

function makeRealKopuActors(area, heightAt) {
  function actor(name,look,x,z){
    const {frame,limbs}=makeFigure(look);
    frame.name=name;
    frame.position.set(x,heightAt(x,z),z);
    frame.visible=false;
    for(const limb of limbs){
      limb.arm.rotation.z=limb.f*.10;
      limb.fore.rotation.x=-.19;
    }
    area.add(frame);
    return frame;
  }
  const volli=actor("Volli",{coat:0x52654d,legs:0x31343b,top:"jacket",hair:0x3e3224},-1168.5,613.1);
  const keeper=actor("Majakavaht",{coat:0x99734d,legs:0x303743,top:"jacket",hair:0x9a9488},-31461,9047);
  const sass=actor("Sass",{coat:0x513a32,legs:0x35404c,top:"shirt",hair:0x3e3224},-1168.5,613.1);
  function update(enabled,task,x,z,story){
    for(const person of [volli,keeper,sass]){
      person.visible=enabled&&(story===3?person===sass:person===volli||(person===keeper&&task?.leg===0))&&
        Math.hypot(x-person.position.x,z-person.position.z)<140;
      if(person.visible)person.rotation.y=Math.atan2(x-person.position.x,z-person.position.z);
    }
  }
  return {update};
}
