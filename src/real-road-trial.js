// Four ordered checkpoints from the existing Pompsud test-drive story.
const realTrialStops = [
  {name:"Kärdla-Nõmme metsatee", point:[-2175.7,1435.92]},
  {name:"Kärdla-Nõmme ristmik", point:[-1381.99,933.27]},
  {name:"Selveri juurdesõit", point:[945.43,931.28]},
  realKopuStops[0],
];

function savedRealTrial(value, story) {
  if(story!==3||!value||!Number.isInteger(value.leg)||
    value.leg<0||value.leg>=4||!Number.isFinite(value.left)||value.left<=0||value.left>1200)return null;
  return {leg:value.leg,left:value.left,driving:value.driving===true};
}

function realTrialDeadline(metres, minimum) {
  // A 43 km/h average leaves time to slow down on the forest road.
  return Math.max(minimum,Math.ceil((metres/12+55)/5)*5);
}
