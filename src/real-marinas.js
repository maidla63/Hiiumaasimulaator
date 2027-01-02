// Marina positions are mapped. The small craft are scenery, not a berth register.
// Find an open patch of sea next to shore rather than assuming a port label
// is in the water. Keep clear of the two modelled ferry terminals.
function addMarinas(root,T,data,roads,isDeck,views,canStand,workingHarbours=[]) {
  const hull=new T.BufferGeometry(), xyz=[], indices=[];
  const rail=[[-3.65,-.86],[-3,-1.12],[1.9,-1.12],[3.32,-.66],[4.32,0],[3.32,.66],[1.9,1.12],[-3,1.12],[-3.65,.86]];
  for(let i=0;i<rail.length;i++){
    const [x,z]=rail[i],j=i*2,k=(j+2)%(rail.length*2);
    xyz.push(x,.76,z,x*.86,-.18,z*.62);
    indices.push(j,j+1,k,k,j+1,k+1);
    if(i>0&&i<rail.length-1)indices.push(0,k,j);
  }
  hull.setAttribute("position",new T.Float32BufferAttribute(xyz,3));
  hull.setIndex(indices);hull.computeVertexNormals();
  const deck=new T.BoxGeometry(1,1,1), mast=new T.CylinderGeometry(1,1,1,8);
  const paint=new T.MeshLambertMaterial({side:T.DoubleSide});
  const pose=new T.Object3D(),boats=[],berths=[],docks=new Map();
  const afloat=(x,z)=>roads.isWater(x,z)&&!isDeck(x,z);
  for(const name of data.marinas){
    if(name.startsWith("Heltermaa")||name.startsWith("Sõru"))continue;
    const [x,z]=data.names[name];
    let best=null,bestDock=null,score=Infinity,number=0;
    for(let d=0;d<=100&&number<4;d+=8)for(let k=0;k<(d?16:1)&&number<4;k++){
      const a=k*Math.PI/8, u=x+d*Math.sin(a),v=z+d*Math.cos(a);
      if(!afloat(u,v)||berths.some(([m,n])=>(m-u)**2+(n-v)**2<105))continue;
      let shore=null;
      for(let j=0;j<12;j++){
        const yaw=j*Math.PI/6,dx=Math.sin(yaw),dz=Math.cos(yaw);
        for(let r=7;r<=23;r+=4){
          const m=u+dx*r,n=v+dz*r;
          if(afloat(m,n))continue;
          if(canStand(m,n,1.2)&&(!shore||shore[3]>r))shore=[m,n,yaw,r];
          break;
        }
      }
      if(!shore)continue;
      const [m,n,yaw,r]=shore;
      const dx=Math.cos(yaw),dz=-Math.sin(yaw);
      let clear=true;
      for(let p=-4;p<=4&&clear;p+=2)for(let q=-1;q<=1;q++){
        if(!afloat(u+p*dx-q*dz,v+p*dz+q*dx)){clear=false;break;}
      }
      if(!clear)continue;
      berths.push([u,v]);
      boats.push([u,v,yaw,number++]);
      if(d+r<score){
        score=d+r;
        best=[m,n,-yaw,27];
        bestDock={x:u,z:v,point:[m,n],heading:Math.atan2(u-m,n-v)};
      }
    }
    if(best&&!views[name])views[name]=best;
    if(bestDock&&workingHarbours.includes(name))docks.set(name,bestDock);
  }
  if(!boats.length)return docks;
  const white=0xeee7d6,slate=0x304355;
  const paints=[0x235378,0x942d25,0xf5ebca,0x235348];
  // One hull and two shared meshes for every visible boat.
  const shapes=new Map();
  function part(geometry,x,y,z,w,h,d,color,angle){
    pose.position.set(x,y,z);
    pose.scale.set(w,h,d);
    pose.rotation.y=angle;
    pose.updateMatrix();
    if(!shapes.has(geometry))shapes.set(geometry,[]);
    shapes.get(geometry).push([pose.matrix.clone(),new T.Color(color)]);
  }
  for(const [x,z,a,i] of boats){
    if([...docks.values()].some(d=>d.x===x&&d.z===z))continue;
    const c=Math.cos(a),s=Math.sin(a);
    const box=(u,y,v,w,h,d,tint)=>part(deck,x+u*c+v*s,y,z-u*s+v*c,w,h,d,tint,a);
    part(hull,x,0,z,1,1,1,paints[i],a);
    box(-.4,.74,0,6.12,.09,1.94,white);
    box(.38,1.05,0,2.7,.58,1.55,white);
    box(.38,1.48,0,2.38,.42,1.48,slate);
    box(.38,1.73,0,2.74,.12,1.69,white);
    box(-2.2,1.02,0,1.25,.25,1.35,0xa37c54);
    for(const side of [-1,1])box(-.55,.59,side*1.11,5.25,.09,.08,white);
    if(i!==1){
      part(mast,x+1.07*c,5.18,z-1.07*s,.043,7.5,.043,0xc3c7c9,a);
      box(-.57,2.18,0,3.32,.19,.19,0x315178);
      box(.67,8.58,0,.79,.27,.04,0xcb4b32);
    }
  }
  for(const [geo,items] of shapes){
    const mesh=new T.InstancedMesh(geo,paint,items.length);
    items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color);});
    root.add(mesh);
  }
  return docks;
}
