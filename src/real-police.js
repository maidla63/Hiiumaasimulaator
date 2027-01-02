// Pursuit on the metre-scale road network, using the existing patrol vehicles.
function makeRealPolice(area, roadGraph, heightAt, canStand) {
  const patrols=[];
  let elapsed=0, nextSpawn=0, unseen=0, held=0;
  function clear(){
    for(const patrol of patrols)area.remove(patrol.car);
    patrols.length=0;
    elapsed=nextSpawn=unseen=held=0;
    sirenSound(0);
  }
  function spawn(x,z,level){
    for(const path of roadGraph.nearbyTraffic([x,z],level)){
      if(patrols.length>=level)break;
      const [a,b]=path[0];
      if(patrols.some(p=>Math.hypot(a-p.x,b-p.z)<38)||!canStand(a,b,1.15))continue;
      const {car,lights}=makePatrol(patrols.length);
      car.name="Hiiumaa 1:1 · politseipatrull";
      const yaw=Math.atan2(path[1][0]-a,b-path[1][1]);
      patrols.push({x:a,z:b,yaw,car,lights,speed:5,nextPlan:0});
      area.add(car);
    }
  }
  function follow(patrol,x,z,dt){
    if(elapsed>=patrol.nextPlan||!patrol.route?.length){
      const trip=roadGraph.find([patrol.x,patrol.z],[x,z]);
      patrol.route=trip?.points.slice(1)||[];
      patrol.nextPlan=elapsed+1.6;
    }
    const route=patrol.route;
    while(route.length>1&&Math.hypot(route[0][0]-patrol.x,route[0][1]-patrol.z)<8)route.shift();
    const [a,b]=route[0]||[x,z], desired=Math.atan2(a-patrol.x,patrol.z-b);
    const gap=Math.atan2(Math.sin(desired-patrol.yaw),Math.cos(desired-patrol.yaw));
    patrol.yaw+=Math.max(-1,Math.min(1,gap*2))*dt*2.15;
    const distance=Math.hypot(x-patrol.x,z-patrol.z);
    const top=distance<9?Math.max(0,(distance-3.5)*1.5):22;
    const wanted=top*(Math.abs(gap)>1?.42:1);
    patrol.speed+=(wanted-patrol.speed)*Math.min(1,dt*1.6);
    const dx=Math.sin(patrol.yaw),dz=-Math.cos(patrol.yaw);
    const frontX=patrol.x+dx*patrol.speed*dt, frontZ=patrol.z+dz*patrol.speed*dt;
    if(canStand(frontX,frontZ,1.15)){patrol.x=frontX;patrol.z=frontZ;}
    else{patrol.speed=0;patrol.nextPlan=0;}
    patrol.car.visible=true;
    patrol.car.rotation.y=-patrol.yaw;
    groundRealCar(patrol.car,patrol.x,patrol.z,dx,dz,heightAt,.075);
    turnWheels(patrol.car,patrol.speed*dt,gap*.38);
    const blink=Math.floor(elapsed*7)%2;
    patrol.lights.forEach((lamp,index)=>lamp.material.color.setRGB(.1,.24,index===blink?9:.25));
    return distance;
  }
  function tick(dt,x,z,speed,level){
    elapsed+=dt;
    if(elapsed>=nextSpawn&&patrols.length<level){
      spawn(x,z,level);
      nextSpawn=elapsed+4;
    }
    let distance=Infinity;
    for(const patrol of patrols)distance=Math.min(distance,follow(patrol,x,z,dt));
    held=distance<5.5&&Math.abs(speed)<2.5?held+dt:0;
    unseen=distance>=96?unseen+dt:0;
    sirenSound(Math.max(0,1-distance/90));
    if(held>3.4){clear();return "fine";}
    if(unseen>19&&elapsed>25){clear();return "escaped";}
    return null;
  }
  return {clear,tick};
}
