// Foot checkpoints on the measured museum plot and harbour approach.
const realPhotoStops = [
  {name:"Vello · Pikk Maja", point:[-18,-742]},
  {name:"Pika Maja fassaad", point:[-16,-752]},
  {name:"Kärdla sadama kai", point:[267,-1385]},
];

function savedRealPhoto(step, story) {
  return story===1 && [1,2,3].includes(step) ? step : 0;
}

function makeRealPhotoActor(area, heightAt) {
  const [x,z]=realPhotoStops[0].point;
  const {frame,limbs}=makeFigure({coat:0x52636c,legs:0x333e47,top:"jacket",hair:0x8b8b7e,cap:true});
  frame.name="Vello · Pikk Maja";
  frame.position.set(x,heightAt(x,z),z);
  frame.visible=false;
  for(const limb of limbs){
    limb.arm.rotation.z=limb.f*.10;
    limb.fore.rotation.x=-.19;
  }
  area.add(frame);
  return frame;
}
