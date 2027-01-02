// The campaign aeroplane on the full-size map: same model and flight physics, real runway.
function makeRealPlane(area,rows,heightAt,isWater,canStand){
  const runways=rows.filter(row=>row[0]==="runway");
  if(!runways.length)return null;
  const span=row=>Math.hypot(row.at(-2)-row[1],row.at(-1)-row[2]);
  const strip=runways.reduce((a,b)=>span(b)>span(a)?b:a);
  const [ax,az,bx,bz]=[strip[1],strip[2],strip.at(-2),strip.at(-1)], length=span(strip);
  const ux=(bx-ax)/length, uz=(bz-az)/length;
  const start=[ax+ux*30,az+uz*30,Math.atan2(ux,-uz)];
  const obj=planeModel();
  obj.name="Hiiumaa 1:1 · Lennuk";
  obj.visible=true;
  area.add(obj);
  const plane={kind:"plane",obj,...craftRules.plane};
  let problem="";
  function reset(){
    Object.assign(plane,{x:start[0],z:start[1],heading:start[2],alt:heightAt(start[0],start[1])+.07,
      speed:0,slip:0,vy:0,pitch:0,roll:0,pitchRate:0,rollRate:0,throttle:0,power:0,air:0,was:null,controls:null});
    posePlane(plane,0,false,false,0);
  }
  const surface={
    ground:heightAt, dryGround:(x,z)=>!isWater(x,z), level:0,
    pavedAt:(x,z)=>{
      const t=Math.max(0,Math.min(length,(x-ax)*ux+(z-az)*uz));
      return Math.hypot(x-ax-ux*t,z-az-uz*t)<15;
    },
    // shortcut: every obstacle counts as 14 m tall, use roof and tree heights when the map has them.
    obstacle:(x,z,y,speed,airborne)=>(!airborne||y-heightAt(x,z)<14)&&!isWater(x,z)&&!canStand(x,z,1.5),
    trouble:text=>{problem=text;},
    landed:()=>{},
  };
  reset();
  return {
    plane, start,
    near:(x,z)=>Math.hypot(x-plane.x,z-plane.z)<plane.reach,
    // Somewhere to stand beside the parked plane, or null while it moves or flies.
    exit(){
      if(plane.air||Math.abs(plane.speed)>1.5)return null;
      for(let d=3;d<=12;d+=1.5)for(let i=0;i<16;i++){
        const a=plane.heading+Math.PI/2+i*Math.PI/8, x=plane.x+Math.sin(a)*d, z=plane.z-Math.cos(a)*d;
        if(canStand(x,z))return [x,z];
      }
      return null;
    },
    tick(turn,up,accelerate,brake,dt,time){
      problem="";
      const steps=Math.ceil(dt*120-1e-6);
      for(let i=0;i<steps&&!problem;i++)navigatePlane(plane,turn,up,accelerate,brake,dt/steps,surface);
      if(problem)reset();
      posePlane(plane,dt,true,brake,time);
      return problem;
    },
    park(){plane.speed=plane.throttle=plane.power=0;posePlane(plane,0,false,false,0);},
    reset,
  };
}
