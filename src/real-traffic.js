// Nearby cars on the metre-scale road network. They use the same car models
// and right-hand travel as the campaign without touching its traffic state.
function makeRealTraffic(group, graph, sources, clone = openingClone, heightAt = () => 0) {
  const members = [], limit = 4;
  // Through roads are at least 4.7 m wide. Keep enough separation for two cars.
  const laneOffset = 1.35;
  let nextSpawn = 0, origin = null, serial = 0;
  function lane(points) {
    return points.map(([x,z],i)=>{
      const a=points[Math.max(0,i-1)], b=points[Math.min(points.length-1,i+1)];
      const dx=b[0]-a[0], dz=b[1]-a[1], length=Math.hypot(dx,dz) || 1;
      return [x-dz*laneOffset/length,z+dx*laneOffset/length];
    });
  }
  function blocks(x,z,radius) {
    return members.some(({car,width,length})=>{
      const dx=x-car.position.x,dz=z-car.position.z;
      const c=Math.cos(car.rotation.y), s=Math.sin(car.rotation.y);
      const side=Math.max(0,Math.abs(dx*c-dz*s)-width);
      const fore=Math.max(0,Math.abs(dx*s+dz*c)-length);
      return side*side+fore*fore<radius*radius;
    });
  }
  function spawn(x,z) {
    if (!sources.length) return;
    for (const raw of graph.nearbyTraffic([x,z],limit)) {
      if (members.length >= limit) break;
      const path=lane(raw), [a,b]=path[0];
      if (blocks(a,b,13)) continue;
      const total=path.reduce((sum,p,i)=>i ? sum+Math.hypot(p[0]-path[i-1][0],p[1]-path[i-1][1]) : sum,0);
      if (total < 50) continue;
      const slot=serial++%sources.length, source=sources[slot], car=clone(source);
      const {width,length}=vehicleFootprint(source);
      const [, ,u,v]=along(path,0);
      car.name="Hiiumaa 1:1 · liiklus";
      car.visible=true;
      car.position.set(a,heightAt(a,b)+.075,b);
      car.rotation.set(0,-Math.atan2(u,-v),0);
      group.add(car);
      members.push({car,path,total,at:0,speed:5,cruise:10+slot%4,width,length});
    }
  }
  function tick(dt,x,z,playerDriving) {
    for(let i=members.length-1;i>=0;i--){
      const {car,at,total}=members[i];
      if(total-at>.08&&Math.hypot(car.position.x-x,car.position.z-z)<=365)continue;
      group.remove(car);
      members.splice(i,1);
    }
    const moved=!origin || Math.hypot(x-origin[0],z-origin[1])>145;
    nextSpawn-=dt;
    if(members.length<limit && (moved || nextSpawn<=0)){
      spawn(x,z);
      origin=[x,z];
      nextSpawn=6;
    }
    for(const member of members){
      const {car,path,total,at,cruise}=member;
      const [a,b,u,v]=along(path,Math.min(at,total-.001));
      const [,,nextU,nextV]=along(path,Math.min(at+8,total-.001));
      const bend=u*nextU+v*nextV;
      let target=Math.min(cruise,Math.sqrt(Math.max(0,(total-at)*7))), clearance=Infinity;
      if(bend<.8)target=Math.min(target,6);
      const carGap=playerDriving?5:3.3;
      function yieldFor(px,pz,gap,width){
        const dx=px-a, dz=pz-b, ahead=dx*u+dz*v;
        if(ahead<0 || ahead>24 || Math.abs(dx*v-dz*u)>width)return;
        const room=Math.max(0,ahead-gap);
        clearance=Math.min(clearance,room);
        target=Math.min(target,Math.sqrt(9*room));
        if(ahead<=gap+.3)member.speed=0;
      }
      yieldFor(x,z,carGap,playerDriving?2.14:1.75);
      for(const other of members)if(other!==member)yieldFor(other.car.position.x,other.car.position.z,5.1,2.1);
      const delta=target-member.speed;
      member.speed+=Math.max(-8*dt,Math.min(3.2*dt,delta));
      if(dt>0)member.speed=Math.min(member.speed,clearance/dt);
      member.at=Math.min(total,at+member.speed*dt);
      const [px,pz,dirX,dirZ]=along(path,Math.min(member.at,total-.001));
      groundRealCar(car,px,pz,dirX,dirZ,heightAt,.075);
      const heading = -Math.atan2(dirX,-dirZ), error = heading-car.rotation.y;
      car.rotation.y+=Math.atan2(Math.sin(error),Math.cos(error))*Math.min(1,dt*9);
    }
  }
  return {tick,blocks};
}
