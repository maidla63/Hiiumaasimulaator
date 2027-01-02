// Coordinates are east and south in metres. Polygon holes stay open for courtyards.
// The square's individually modelled buildings still use these collision outlines.
function buildRealBuildings(root, T, features, roofMeshes, heightAt=()=>0) {
  const special = new Set([215390004,1123673924,1124458195,1123423126,215388991,249448393,31299699,251781723,1304839791,709025969,213321292,211207815,213318718]);
  const cells = new Map(), visible = new Map(), size = 240;
  const key = (i,j) => i*4096+j;
  const cell = x => Math.floor(x/size);
  for (const feature of features) {
    const ring=feature[2];
    let left=Infinity, right=-Infinity, top=Infinity, bottom=-Infinity;
    for(let i=0;i<ring.length;i+=2){
      left=Math.min(left,ring[i]);right=Math.max(right,ring[i]);
      top=Math.min(top,ring[i+1]);bottom=Math.max(bottom,ring[i+1]);
    }
    const house={feature,left,right,top,bottom,base:heightAt((left+right)/2,(top+bottom)/2)};
    for(let i=cell(left-2);i<=cell(right+2);i++) for(let j=cell(top-2);j<=cell(bottom+2);j++){
      const id=key(i,j);
      if(!cells.has(id)) cells.set(id,[]);
      cells.get(id).push(house);
    }
    house.home=key(cell((left+right)/2),cell((top+bottom)/2));
  }
  function blockedAt(x,z,radius) {
    if((x+39755.73)**2+(z-6398.76)**2<(radius+3.2)**2||
       (x+9241.56)**2+(z+10460.55)**2<(radius+4.475)**2)return true;
    const list=cells.get(key(cell(x),cell(z)));
    if(!list) return false;
    for(const h of list) {
      if(h.feature[0]===1123673924)continue; // open ruin walls in detailKaina
      if(x<h.left-radius || x>h.right+radius || z<h.top-radius || z>h.bottom+radius) continue;
      if(gapSquared(h,x,z,radius*radius)===0)return true;
    }
    return false;
  }
  // Movement only needs a yes/no overlap. A search needs the actual gap
  // to the nearest segment, including the inside walls of courtyards.
  function gapSquared(h,x,z,stop=0){
    let inside=false,best=Infinity;
    for(let n=2;n<h.feature.length;n++){
      const ring=h.feature[n];
      for(let i=0,j=ring.length-2;i<ring.length;j=i,i+=2){
        const a=ring[j], b=ring[j+1], dx=ring[i]-a, dz=ring[i+1]-b;
        if((b>z)!==(ring[i+1]>z) && x<a+(z-b)*dx/dz) inside=!inside;
        const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)));
        const u=x-a-dx*t,v=z-b-dz*t;
        best=Math.min(best,u*u+v*v);
        if(best<stop)return 0;
      }
    }
    return inside?0:best;
  }
  // Unlike walking collisions, this query can reach past the 2 m cell padding.
  function nearest(x,z,limit){
    let distance=limit,feature=null;
    for(let i=cell(x-limit);i<=cell(x+limit);i++)for(let j=cell(z-limit);j<=cell(z+limit);j++){
      const list=cells.get(key(i,j));
      if(!list)continue;
      for(const h of list){
        if(x<h.left-distance||x>h.right+distance||z<h.top-distance||z>h.bottom+distance)continue;
        const gap=Math.sqrt(gapSquared(h,x,z));
        if(gap<distance){distance=gap;feature=h.feature;}
      }
    }
    return {distance,feature};
  }
  function wallDistance(x,z,limit=12){
    return nearest(x,z,limit).distance;
  }
  const school=[236.25,-23.74,.516,20];
  const fronts=new Map([["Kärdla Kool",school],["Kärdla Põhikool",school],
    ["Selver",[966.1,902.93,.336,18]],["Coop Hiiu Konsum",[11.1,-87.3,0,20]]]);
  function searchView(name,x,z,canStand){
    if(name.endsWith("tuletorn"))return null;
    const target=nearest(x,z,5).feature;
    if(!target)return null;
    function clear([a,b,angle,zoom]){
      const dx=Math.sin(angle),dz=-Math.cos(angle);
      if(wallDistance(a,b)<12||!canStand(a,b,1.5))return false;
      if(firstWall(a,b,dx,dz).hit!==target)return false;
      // The eye moves back by the zoom distance. Keep that whole path clear.
      return firstWall(a,b,-dx,-dz).best>zoom+1;
    }
    const front=fronts.get(name);
    if(front&&clear(front))return front;
    // The longest edge is where decorate places the door. Try shorter
    // facades too, for narrow streets, nearby buildings and waterfronts.
    const ring=target[2],edges=[];
    let area=0;
    for(let i=0,j=ring.length-2;i<ring.length;j=i,i+=2){
      const dx=ring[i]-ring[j],dz=ring[i+1]-ring[j+1],w=Math.hypot(dx,dz);
      area+=ring[j]*ring[i+1]-ring[i]*ring[j+1];
      if(w>0)edges.push({x:(ring[i]+ring[j])/2,z:(ring[i+1]+ring[j+1])/2,w,dx:dx/w,dz:dz/w});
    }
    edges.sort((a,b)=>b.w-a.w);
    const sign=area>0?1:-1;
    // Oblique views can look along a street when the opposite wall is close.
    for(const [d,offset,zoom] of [[18,0,18],[13,0,13],[16,.5,10],[16,-.5,10],[20,.75,10],[20,-.75,10]])for(const edge of edges){
      const angle=Math.atan2(-sign*edge.dz,-sign*edge.dx)+offset;
      const view=[edge.x-d*Math.sin(angle),edge.z+d*Math.cos(angle),angle,zoom];
      if(clear(view))return view;
    }
    return null;
  }
  const texture=canvasTexture(128,128,g=>{
    g.fillStyle="#fff";g.fillRect(0,0,128,128);
    g.fillStyle="#e9e9ea";
    for(let y=0;y<128;y+=6)g.fillRect(0,y,128,1);
    g.fillStyle="#aaa";g.fillRect(0,121,128,7);
    g.save();
    g.translate(64,60);g.scale(.68,.76);g.translate(-64,-60);
    g.fillStyle="#777";g.fillRect(30,26,68,72);
    g.fillStyle="#faf9f2";g.fillRect(30,24,66,71);
    for(let x=34;x<=64;x+=30){
      g.fillStyle="#587184";g.fillRect(x,28,28,63);
      g.fillStyle="#293943";g.fillRect(x,43,28,48);
      g.fillStyle="#eee";g.fillRect(x,40,28,3);
    }
    g.fillStyle="#eee";g.fillRect(26,94,74,4);
    g.restore();
  });
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  const walls=new T.MeshLambertMaterial({map:texture,vertexColors:true,side:T.DoubleSide});
  // The door replaces a window on the lowest floor. Mask the distant
  // window texture only in that bay, so nothing shows above the door.
  walls.onBeforeCompile=shader=>{
    shader.vertexShader="attribute float doorBay; varying float bay;\n"+shader.vertexShader.replace(
      "#include <uv_vertex>","#include <uv_vertex>\n bay=doorBay;");
    shader.fragmentShader="varying float bay;\n"+shader.fragmentShader.replace(
      "#include <map_fragment>","vec2 panelUv=vMapUv; if(bay>=0.0 && floor(panelUv.x)==bay && panelUv.y<1.0)panelUv.x=0.0;\n"+
      T.ShaderChunk.map_fragment.replaceAll("vMapUv","panelUv"));
  };
  const roofs=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  const palette=[0xffe6bc,0xcacdd0,0xf6efde,0xd7ac79,0xd8ded2,0xdfd7bf,0xc4d2da].map(c=>new T.Color(c));
  const tops=[0x724539,0x535960,0x8a5043,0x6a6d69,0x854237].map(c=>new T.Color(c));
  const brick=new T.Color(0x865042);
  function chunk(index, list) {
    const group=new T.Group();
    const doors=[], sides=[], caps=[], colours=[], tile=[], uv=[];
    for(const h of list) {
      const [id,measured,...rings]=h.feature;
      if(h.home!==index || special.has(id)) continue;
      const seed=Math.abs(id), width=h.right-h.left, depth=h.bottom-h.top;
      const small=width*depth<60;
      const height=Math.abs(measured);
      const wall=palette[seed%palette.length], roof=tops[seed%tops.length];
      const kit=roofMeshes[id];
      const eave=kit?kit[0][1]:height, floors=Math.max(1,Math.round(eave/3.2));
      h.facade=small||width*depth>2000?null:{eave,floors};
      const points=[];
      let longest=2.7,front=-1;
      const outer=rings[0];
      for(let i=0,j=outer.length-2;i<outer.length;j=i,i+=2){
        const w=Math.hypot(outer[i]-outer[j],outer[i+1]-outer[j+1]);
        if(w>longest){longest=w;front=i;}
      }
      if(h.facade)h.facade.front=front;
      for(const path of rings) {
        const shape=[];
        for(let i=0,j=path.length-2;i<path.length;j=i,i+=2){
          const x=path[j],z=path[j+1],a=path[i],b=path[i+1];
          const w=Math.hypot(a-x,b-z);
          const mid=heightAt((x+a)/2,(z+b)/2);
          const groundA=Math.min(h.base,mid,heightAt(x,z))-.18, groundB=Math.min(h.base,mid,heightAt(a,b))-.18;
          const top=h.base+eave;
          sides.push(x,groundA,z,a,groundB,b,a,top,b,x,groundA,z,a,top,b,x,top,z);
          const range=w<2||small||width*depth>2000?0:Math.round(w/3.7);
          const bay=range&&path===outer&&i===front?Math.floor(range/2):-1;
          doors.push(bay,bay,bay,bay,bay,bay);
          uv.push(0,0,range,0,range,floors,0,0,range,floors,0,floors);
          for(let n=0;n<6;n++) colours.push(wall.r,wall.g,wall.b);
          shape.push(new T.Vector2(a,b));
        }
        points.push(shape);
      }
      if(kit){
        // Blender positions relative to the first point, not the chunk centre.
        const [pos,tri]=kit, origin=rings[0];
        for(let i=0;i<tri.length;i+=4){
          const c=tri[i]===2?brick:tri[i]===1?roof:wall;
          for(let n=1;n<4;n++){
            const t=tri[i+n]*3;
            caps.push(origin[0]+pos[t],h.base+pos[t+1],origin[1]+pos[t+2]);
            tile.push(c.r,c.g,c.b);
          }
        }
      }else{
        const triangles=T.ShapeUtils.triangulateShape(points[0],points.slice(1)), flat=points.flat();
        for(const tri of triangles)for(const n of tri){
          caps.push(flat[n].x,h.base+height,flat[n].y);
          tile.push(roof.r,roof.g,roof.b);
        }
      }
    }
    function batch(pos,col,mat,tex){
      if(!pos.length)return;
      const geo=new T.BufferGeometry();
      geo.setAttribute("position",new T.Float32BufferAttribute(pos,3));
      geo.setAttribute("color",new T.Float32BufferAttribute(col,3));
      if(tex)geo.setAttribute("doorBay",new T.Float32BufferAttribute(doors,1));
      if(tex) geo.setAttribute("uv",new T.Float32BufferAttribute(tex,2));
      geo.computeVertexNormals();
      const mesh=new T.Mesh(geo,mat);
      mesh.castShadow=mesh.receiveShadow=true;
      group.add(mesh);
    }
    batch(sides,colours,walls,uv);
    batch(caps,tile,roofs);
    return group;
  }
  // Share each Blender mesh across the entire island. Refill the instance
  // buffers only on entering a different 16 m square, independently of roofs.
  const parts={}, pose=new T.Object3D();
  for(const [name,[positions,colors]] of Object.entries(realFacades)){
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(positions,3));
    geo.setAttribute("color",new T.Float32BufferAttribute(colors,3));
    geo.computeVertexNormals();
    const mesh=new T.InstancedMesh(geo,roofs,name==="door"?128:1200);
    mesh.count=0;
    mesh.receiveShadow=true;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    root.add(mesh);parts[name]=mesh;
  }
  function decorate(h,x,z) {
    if(!h.facade||h.left>x+74||h.right<x-74||h.top>z+74||h.bottom<z-74)return;
    const {eave,floors,front}=h.facade, storey=eave/floors, ring=h.feature[2];
    // Reserve room for the door and shell. Fill remaining bays with the
    // wall texture, keeping even apartment blocks within the detail budget.
    let budget=2000-3*ring.length/2-48-parts.door.geometry.attributes.position.count/3;
    let area=0;
    for(let i=0,j=ring.length-2;i<ring.length;j=i,i+=2){
      area+=ring[j]*ring[i+1]-ring[i]*ring[j+1];
    }
    const sign=area>0?1:-1;
    for(let i=0,j=ring.length-2;i<ring.length;j=i,i+=2){
      const dx=ring[i]-ring[j],dz=ring[i+1]-ring[j+1],w=Math.hypot(dx,dz);
      if(w<2)continue;
      const bays=Math.round(w/3.7);
      pose.rotation.y=Math.atan2(sign*dz,-sign*dx);
      for(let b=0;b<bays;b++){
        const u=(b+.5)/bays, a=ring[j]+dx*u, c=ring[j+1]+dz*u;
        if((a-x)**2+(c-z)**2>74*74)continue;
        for(let level=0;level<floors;level++){
          const door=i===front&&b===Math.floor(bays/2)&&level===0;
          const part=door?parts.door:floors>2?parts.modern:parts.wood;
          if(part.count===part.instanceMatrix.count)continue;
          if(!door){
            const cost=part.geometry.attributes.position.count/3;
            if(cost>budget)continue;
            budget-=cost;
          }
          pose.position.set(a,h.base+(door?.03:(level+.245)*storey),c);
          pose.scale.set(Math.min(1.35,w/bays*.34),door?Math.min(1,storey/2.6):storey*.34,1);
          pose.updateMatrix();
          part.setMatrixAt(part.count++,pose.matrix);
        }
      }
    }
  }
  let lastI,lastJ,lastX,lastZ;
  function refreshDetails(x,z){
    const u=Math.floor(x/16),v=Math.floor(z/16);
    if(u===lastX&&v===lastZ)return;
    lastX=u;lastZ=v;
    for(const name in parts)parts[name].count=0;
    for(let i=cell(x)-1;i<=cell(x)+1;i++)for(let j=cell(z)-1;j<=cell(z)+1;j++){
      const id=key(i,j),list=cells.get(id);
      if(list)for(const h of list)if(h.home===id)decorate(h,x,z);
    }
    for(const name in parts){
      parts[name].instanceMatrix.needsUpdate=true;
      parts[name].boundingSphere=null;
    }
  }
  function update(x,z) {
    const i=cell(x),j=cell(z);
    if(i===lastI && j===lastJ)return refreshDetails(x,z);
    lastI=i;lastJ=j;
    for(const [id,g] of visible)if(Math.abs(g.i-i)>4||Math.abs(g.j-j)>4){
      root.remove(g);
      for(const obj of g.children)obj.geometry.dispose();
      visible.delete(id);
    }
    for(let a=i-4;a<=i+4;a++)for(let b=j-4;b<=j+4;b++){
      const id=key(a,b);
      if(!cells.has(id)||visible.has(id))continue;
      const g=chunk(id,cells.get(id));g.i=a;g.j=b;
      root.add(g);visible.set(id,g);
    }
    refreshDetails(x,z);
  }
  // Inspect the first facade straight ahead. Only trace on an explicit request.
  function firstWall(x,z,dx,dz) {
    let best=120, hit=null;
    for(let i=cell(x-best);i<=cell(x+120);i++)for(let j=cell(z-120);j<=cell(z+120);j++){
      const list=cells.get(key(i,j));
      if(!list)continue;
      for(const {feature} of list){
        for(const ring of feature.slice(2)){
          for(let a=0,b=ring.length-2;a<ring.length;b=a,a+=2){
            const u=ring[b]-x,v=ring[b+1]-z,w=ring[a]-ring[b],h=ring[a+1]-ring[b+1];
            const det=dx*h-dz*w;
            if(!det)continue;
            const d=(u*h-v*w)/det, t=(u*dz-v*dx)/det;
            if(d>=0&&d<best&&t>=0&&t<=1){best=d;hit=feature;}
          }
        }
      }
    }
    return {best,hit};
  }
  function inspect(x,z,dx,dz){
    const {best,hit}=firstWall(x,z,dx,dz);
    if(!hit)return "Vaata maja poole kuni 120 meetri kauguselt.";
    let area=0;
    for(const ring of hit.slice(2)){
      for(let i=0,j=ring.length-2;i<ring.length;j=i,i+=2)
        area+=ring[j]*ring[i+1]-ring[i]*ring[j+1];
    }
    const height=hit[0]===249448393?-36:hit[1];
    return "Hoone "+hit[0]+"   ·   "+Math.round(best)+" m ees   ·   aluspind ≈ "+Math.round(Math.abs(area)/2)+
      " m²   ·   "+(height<0?"hinnanguline kõrgus ":"kaardile märgitud kõrgus ")+Math.abs(height).toFixed(1).replace(".",",")+" m";
  }
  return {update,blockedAt,inspect,wallDistance,searchView};
}

// The two iron lighthouses have point locations instead of building polygons.
// Keep the original Kõpu footprint for collision with its stone buttresses.
function realBeacons(root,T,names,heightAt=()=>0) {
  function tower(name,x,z,height,r,stone=false) {
    names[name]=[x,z];
    const group=new T.Group(), red=0xb6372b, white=0xf5f2e7, dark=0x293941;
    group.name=name;
    group.position.set(x,heightAt(x,z),z);
    root.add(group);
    const ristna=name.startsWith("Ristna"), base=height-7;
    const wall=ristna?red:white;
    function put(shape,color,y,offset=0,yaw=0) {
      const m=new T.Mesh(shape,new T.MeshLambertMaterial({color}));
      m.position.set(Math.sin(yaw)*offset,y,Math.cos(yaw)*offset);
      m.rotation.y=yaw;
      m.castShadow=m.receiveShadow=true;
      group.add(m);
    }
    function drum(top,bottom,y,h,c){
      put(new T.CylinderGeometry(top,bottom,h,32),c,y+h/2);
    }
    if(stone){
      group.rotation.y=-.073;
      const foot=Math.min(...[-1,1].flatMap(a=>[-1,1].map(b=>heightAt(x+a*8,z+b*8))));
      const foundation=Math.max(.22,group.position.y-foot+.18);
      put(new T.BoxGeometry(10.3,base+foundation,10.3),white,(base-foundation)/2);
      for(let i=0;i<4;i++){
        const yaw=i*Math.PI/2;
        const brace=new T.BoxGeometry(i===0?7:5,21,5);
        for(let j=0;j<brace.attributes.position.count;j++){
          const coords=brace.attributes.position;
          if(coords.getY(j)>0)coords.setZ(j,-2.5);
          else coords.setY(j,coords.getY(j)-foundation);
        }
        brace.computeVertexNormals();
        put(brace,white,10.5,7.53,yaw);
      }
      put(new T.BoxGeometry(10.7,.6,10.7),dark,base);
    }else{
      drum(ristna?1.46:2,r,0,base,wall);
      if(ristna){
        drum(1.7,3.2,0,3.4,red);
        for(let n=0;n<8;n++)put(new T.BoxGeometry(.23,base,.62),red,base/2,1.58,n*Math.PI/4);
        for(const y of [5,10,15])drum(1.94,1.94,y,.23,red);
      }else{
        for(let i=1;i<16;i++){
          const radius=r+(2-r)*i/16+.04;
          drum(radius,radius,base*i/16,.08,0xd4d7d2);
        }
      }
      for(let n=0;n<4;n++)for(let y=4;y<base-1;y+=5)
        put(new T.BoxGeometry(.52,1.12,.18),dark,y,r+((ristna?1.46:2)-r)*y/base,n*Math.PI/2+.39);
    }
    drum(2.5,1.9,base,.7,wall);
    drum(2.5,2.5,base+.7,2.5,wall);
    for(let i=0;i<16;i++)put(new T.BoxGeometry(.34,.48,.12),dark,base+2,2.5,i*Math.PI/8);
    drum(3.2,3.2,base+3.2,.25,dark);
    drum(1.7,1.7,base+3.45,2.1,0x64879a);
    for(let i=0;i<20;i++)put(new T.BoxGeometry(.07,1,.07),dark,base+3.95,3,i*Math.PI/10);
    put(new T.TorusGeometry(3,.055,6,36).rotateX(Math.PI/2),dark,base+4.4);
    drum(.12,1.95,base+5.55,1.45,ristna?white:red);
  }
  tower("Kõpu tuletorn",-31458,9084,36,5,true);
  tower("Ristna tuletorn",-39755.73,6398.76,27.2,1.7);
  tower("Tahkuna tuletorn",-9241.56,-10460.55,45.2,4.475);
}
