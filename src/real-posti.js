// A fictional neighbour on Posti. The source has the road but no house
// numbers. This garden and number plate are set dressing, not address data.
const postiSlot=Math.floor(Math.random()*12);
function postiWalkTime(seconds,slot,parked) {
  const phase=seconds%120;
  return parked&&Math.floor(seconds/120)%12===slot&&phase<100?phase:-1;
}

function detailPosti(root,T,names,views,roads) {
  const street=roads.find(r=>r[1]===161.32&&r[2]===-663.07&&r[3]===176.74);
  const x=street[3],z=street[4],dx=street[5]-x,dz=street[6]-z,len=Math.hypot(dx,dz);
  const ux=dx/len,uz=dz/len,yaw=Math.atan2(-uz,ux);
  const streetPos=(d,side)=>[x+d*ux-side*uz,z+d*uz+side*ux];
  // Retain the unrelated rural bus stop in search.
  names["Posti peatus"]=names.Posti;
  delete names.Posti;
  for(const name of ["Posti tänav","Posti tn 1","Kärdla Posti tänav"]){
    names[name]=streetPos(56,3.55);
    views[name]=[...names[name],Math.atan2(-uz,ux),name==="Posti tn 1"?7:14];
  }
  const verge=new T.Group();
  verge.position.set(x,0,z);verge.rotation.y=yaw;
  root.add(verge);
  const blocks=[],pose=new T.Object3D();
  function box(color,d,y,side,w,h,b){
    pose.position.set(d,y,side);pose.scale.set(w,h,b);pose.updateMatrix();
    blocks.push([pose.matrix.clone(),new T.Color(color)]);
  }
  function plate(text,d,y,side,w,h,angle=0) {
    const map=canvasTexture(512,128,g=>{
      g.fillStyle="#f8f6e8";g.fillRect(0,0,512,128);
      g.fillStyle="#20456b";g.fillRect(6,6,500,116);
      g.fillStyle="#fff";g.font="bold 95px Arial";g.textAlign="center";g.textBaseline="middle";
      g.fillText(text,256,69,460);
    });
    const sign=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,side:T.DoubleSide}));
    sign.position.set(d,y,side);sign.rotation.y=angle;
    verge.add(sign);
  }
  box(0xc0b197,74,.043,-3.95,132,.025,1.9);
  box(0xb9ae97,56,.036,-6.8,2.1,.03,4);
  pose.rotation.y=.31;
  box(0xb9ae97,55,.036,-11.65,2.05,.03,6.6);
  pose.rotation.y=0;
  for(const pos of [9,49,139]){
    box(0x536064,pos,1.32,-5.24,.083,2.64,.083);
    plate("Posti tn",pos,2.48,-5.18,1.75,.41);
  }
  for(const [a,b] of [[43,54],[58,65]]){
    box(0x5f7937,(a+b)/2,.51,-8,b-a,.96,.96);
    for(let i=a;i<=b;i+=.5)box(0x385d53,i,.55,-7.42,.15,1.1,.11);
    for(const y of [.35,.81])box(0x406860,(a+b)/2,y,-7.44,b-a,.085,.12);
  }
  box(0x584237,58,.81,-7.3,.19,1.62,.19);
  box(0x3e555a,58,1.02,-7.15,.42,.36,.23);
  plate("1",58,1.49,-7.18,.34,.27);
  const batch=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),blocks.length);
  blocks.forEach(([matrix,col],i)=>{batch.setMatrixAt(i,matrix);batch.setColorAt(i,col);});
  batch.castShadow=batch.receiveShadow=true;
  verge.add(batch);
  function blocked(a,b,r){
    const d=(a-x)*ux+(b-z)*uz,side=(b-z)*ux-(a-x)*uz;
    return Math.abs(side+7.82)<r+.65&&((d>43-r&&d<54+r)||(d>58-r&&d<65+r))||
      Math.abs(side+5.24)<r+.08&&(Math.abs(d-9)<r+.08||Math.abs(d-49)<r+.08||Math.abs(d-139)<r+.08);
  }
  // The campaign clerk and companion must remain where their missions put them.
  let walker,pet,leash;
  const hand=new T.Vector3(),collar=new T.Vector3();
  function prepare(){
    const source=z3Route.clerk, map=new Map(),g=openingClone(source.g,map);
    const limbs=source.limbs.map(({f,leg,shin,arm,fore})=>
      ({f,leg:map.get(leg),shin:map.get(shin),arm:map.get(arm),fore:map.get(fore)}));
    walker={g,limbs,head:map.get(source.head),frame:map.get(source.frame)};
    pet=makeDog();
    leash=new T.Line(new T.BufferGeometry().setFromPoints([hand,collar]),new T.LineBasicMaterial({color:0x742f20}));
    leash.frustumCulled=false;
    root.add(g,pet.dog,leash);
  }
  function tick(a,b){
    const t=postiWalkTime(clock,postiSlot,z3Route?.parked&&!!z3Route.clerk);
    const visible=t>=0&&Math.abs(a-250)<160&&Math.abs(b+640)<120;
    if(!walker&&visible)prepare();
    if(!walker)return;
    walker.g.visible=pet.dog.visible=leash.visible=visible;
    if(!visible)return;
    const d=12+t*1.24, side=-3.63;
    walker.g.position.set(x+d*ux-side*uz,.06,z+d*uz+side*ux);
    walker.g.rotation.set(0,Math.atan2(ux,uz),0);
    setPose(walker,movePose("walk",t));
    const ahead=d+1.1+.28*Math.sin(t*1.3),edge=-4.42+.18*Math.sin(t*2);
    pet.dog.position.set(x+ahead*ux-edge*uz,.06,z+ahead*uz+edge*ux);
    pet.dog.rotation.y=walker.g.rotation.y+.18*Math.cos(2*t);
    pet.tail.rotation.y=.56*Math.sin(7*t);
    for(const [paw,f] of pet.paws)paw.rotation.x=f*.62*Math.sin(9*t);
    walker.limbs[1].fore.localToWorld(hand.set(0,-.28,0));
    pet.dog.localToWorld(collar.set(0,.62,.23));
    root.worldToLocal(hand);root.worldToLocal(collar);
    const line=leash.geometry.attributes.position;
    line.setXYZ(0,hand.x,hand.y,hand.z);line.setXYZ(1,collar.x,collar.y,collar.z);
    line.needsUpdate=true;
  }
  return {blocked,tick};
}
