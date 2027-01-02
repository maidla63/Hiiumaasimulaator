// Recreational boats use surveyed marina locations and the campaign hulls.
const realBoatHarbours=["Kärdla sadam","Orjaku sadam","Kalana sadam"];

function makeRealBoats(area,docks,roads,isDeck,canStand){
  const models=crafts.filter(one=>one.kind==="boat");
  const names=["Merike","Katariina","Leiger"], colours=[0x1f4e79,0xa8322a,0x1f6b52];
  const boats=realBoatHarbours.flatMap((port,i)=>{
    const dock=docks.get(port);
    if(!dock)return [];
    const obj=models[i]?openingClone(models[i].obj):boatModel(colours[i],names[i].toUpperCase());
    const boat={...dock,obj,top:models[i]?.top||craftRules.boat.top,
      name:names[i],port,home:dock.point.slice(),start:[dock.x,dock.z,dock.heading],speed:0,slip:0,roll:0,throttle:0};
    obj.visible=true;
    obj.name="Hiiumaa 1:1 · "+boat.name;
    area.add(obj);
    poseBoat(boat,0,0);
    return [boat];
  });
  const water=(x,z)=>Math.abs(x)<57000&&Math.abs(z)<53000&&roads.isWater(x,z)&&!isDeck(x,z);
  function near(x,z){
    return boats.find(({point:[a,b]})=>Math.hypot(x-a,z-b)<4.5);
  }
  function blocked(x,z,own,heading=own.heading){
    const u=Math.sin(heading),v=-Math.cos(heading);
    for(const across of [-.87,.87])for(const forward of [-2.4,0,2.4]){
      if(!water(x+u*forward-v*across,z+v*forward+u*across))return true;
    }
    return boats.some(o=>o!==own&&Math.hypot(x-o.x,z-o.z)<3.5);
  }
  function shore(boat){
    for(let d=2;d<=17;d+=1.5)for(let i=0;i<16;i++){
      const angle=i*Math.PI/8, x=boat.x+Math.sin(angle)*d, z=boat.z-Math.cos(angle)*d;
      if(canStand(x,z))return [x,z];
    }
    return null;
  }
  return {boats,near,water,blocked,shore};
}
