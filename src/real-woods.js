// The map gives forest boundaries and clearings. Individual trees are seeded
// within those boundaries, so leaving an area and returning keeps every tree.
function buildRealWoods(group,T,woods,buildings,roads) {
  const size=144, step=9, band=24, radius=4;
  const rows=new Map(), active=new Map();
  const key=(a,b)=>a*65536+b;

  // Index only edges that can cross a ray in a given horizontal strip.
  // Keep the holes with their own outer ring, even if woods overlap.
  for(const polygon of woods) {
    const strips=new Map();
    for(const ring of polygon) {
      for(let i=0,j=ring.length-2;i<ring.length;j=i,i+=2) {
        const x=ring[j],z=ring[j+1],u=ring[i],v=ring[i+1];
        if(z===v)continue;
        const end=Math.floor(Math.max(z,v)/band);
        for(let row=Math.floor(Math.min(z,v)/band);row<=end;row++) {
          if(!strips.has(row))strips.set(row,[]);
          strips.get(row).push(x,z,u,v);
        }
      }
    }
    for(const [row,edges] of strips) {
      if(!rows.has(row))rows.set(row,[]);
      rows.get(row).push(edges);
    }
  }
  function inWoods(x,z) {
    const parts=rows.get(Math.floor(z/band));
    if(!parts)return false;
    for(const edges of parts) {
      let inside=false;
      for(let i=0;i<edges.length;i+=4) {
        const a=edges[i+1],b=edges[i+3];
        if((a>z)!==(b>z) && x<edges[i]+(edges[i+2]-edges[i])*(z-a)/(b-a))inside=!inside;
      }
      if(inside)return true;
    }
    return false;
  }

  // makeTrees has already photographed all four species. Reuse its models,
  // maps and shader hooks. Only the map camera and LOD centre move here.
  const source=scene.children.find(o=>o.geometry?.attributes.spot && o.geometry.attributes.kind &&
    o.material.map?.isRenderTargetTexture);
  const centre={value:new T.Vector2()}, eye={value:new T.Vector3()};
  const materials=new Map();
  function localMaterial(original) {
    if(materials.has(original))return materials.get(original);
    const copy=original.clone();
    copy.onBeforeCompile=(shader,renderer)=>{
      original.onBeforeCompile(shader,renderer);
      shader.uniforms.viewer=eye;
      shader.uniforms.lodCentre=centre;
    };
    copy.customProgramCacheKey=original.customProgramCacheKey.bind(original);
    materials.set(original,copy);
    return copy;
  }
  const far=localMaterial(source.material);
  far.onBeforeRender=(renderer,scene,camera)=>eye.value.copy(camera.position);
  // One candidate per cell. Even a single-species stand fits these buffers.
  const capacity=(Math.ceil(2*TREE_NEAR/step)+1)**2;
  const pose=new T.Object3D();
  const close=nearTrees.map(pair=>pair.map(original=>{
    const mesh=new T.InstancedMesh(original.geometry,localMaterial(original.material),capacity);
    if(original.customDepthMaterial)mesh.customDepthMaterial=localMaterial(original.customDepthMaterial);
    mesh.castShadow=mesh.receiveShadow=true;
    mesh.frustumCulled=false;
    mesh.count=0;
    group.add(mesh);
    return mesh;
  }));
  // Address each candidate by its 9 m cell. Collision tests can then
  // check a destination before the first frame after a map search.
  function candidate(i,j) {
    let seed=Math.imul(i,73856093)^Math.imul(j,19349663)^0x596f2d13;
    seed=Math.imul(seed^(seed>>>16),0x7feb352d);
    seed=Math.imul(seed^(seed>>>15),0x846ca68b);
    return seed^(seed>>>16);
  }
  const offset=n=>step*(.1+.8*(n&65535)/65536);
  function allowed(x,z) {
    if(x>=-28&&x<=24&&z>=-36&&z<=85)return false; // Keskväljak and the market
    // Scattered garden trees away from the market and both shop car parks.
    const garden=Math.abs(x)<430&&Math.abs(z)<620&&Math.abs(z+110)>45&&
      (candidate(Math.floor(x/step),Math.floor(z/step))&7)<2;
    return (garden||inWoods(x,z))&&!roads.nearRoad(x,z,2.8)&&!roads.isWater(x,z)&&!buildings.blockedAt(x,z,1.9);
  }
  function blockedAt(x,z,radius=0) {
    const r=radius+.3;
    for(let i=Math.floor((x-r)/step);i<=Math.floor((x+r)/step);i++){
      for(let j=Math.floor((z-r)/step);j<=Math.floor((z+r)/step);j++){
        const seed=candidate(i,j),u=i*step+offset(seed),v=j*step+offset(seed>>>16);
        const dx=x-u,dz=z-v;
        if(dx*dx+dz*dz<r*r&&allowed(u,v))return true;
      }
    }
    return false;
  }
  function plant(a,b) {
    let seed=Math.imul(a,73856093)^Math.imul(b,19349663)^0x62a59f31;
    function random() {
      seed=(Math.imul(seed,1664525)+1013904223)|0;
      return (seed>>>0)/4294967296;
    }
    const patch=random(), dominant=patch<.42?0:patch<.74?1:2;
    const positions=[], kinds=[];
    for(let i=a*size/step;i<(a+1)*size/step;i++)for(let j=b*size/step;j<(b+1)*size/step;j++) {
      const seed=candidate(i,j),x=i*step+offset(seed),z=j*step+offset(seed>>>16);
      if(!allowed(x,z))continue;
      const pick=random(),type=pick<.08?3:pick<.32?Math.floor(random()*3):dominant;
      positions.push(x,roads.heightAt(x,z),z);
      kinds.push([11,12,10,1.7][type]*(.68+.62*random()),type,random()*40);
    }
    if(!positions.length)return {a,b};
    // Keep each chunk independently disposable without freeing the game's quad.
    const geo=new T.InstancedBufferGeometry();
    geo.setIndex(source.geometry.index.clone());
    for(const name of ["position","normal","uv"])geo.setAttribute(name,source.geometry.attributes[name].clone());
    geo.setAttribute("spot",new T.InstancedBufferAttribute(new Float32Array(positions),3));
    geo.setAttribute("kind",new T.InstancedBufferAttribute(new Float32Array(kinds),3));
    geo.instanceCount=positions.length/3;
    geo.boundingSphere=new T.Sphere(new T.Vector3((a+.5)*size,6,(b+.5)*size),Math.hypot(size/Math.SQRT2,100)+12);
    const mesh=new T.Mesh(geo,far);
    group.add(mesh);
    return {a,b,mesh};
  }
  function remove(chunk) {
    if(!chunk.mesh)return;
    group.remove(chunk.mesh);
    chunk.mesh.geometry.dispose();
  }
  function nearby(x,z) {
    centre.value.set(x,z);
    for(const pair of close)for(const mesh of pair)mesh.count=0;
    for(const {a,b,mesh} of active.values()) {
      if(!mesh||Math.abs((a+.5)*size-x)>size/2+TREE_NEAR||Math.abs((b+.5)*size-z)>size/2+TREE_NEAR)continue;
      // Use the very same float coordinates as the atlas distance test.
      const {spot,kind}=mesh.geometry.attributes;
      for(let i=0;i<spot.count;i++) {
        const u=spot.getX(i),v=spot.getZ(i);
        if((u-x)**2+(v-z)**2>=TREE_NEAR**2)continue;
        const h=kind.getX(i),turn=kind.getZ(i),w=h*(.86+.3*(turn%1));
        pose.position.set(u,spot.getY(i),v);
        pose.rotation.set(Math.sin(turn*5)*.035,turn,Math.sin(turn*9)*.035);
        pose.scale.set(w,h,w);
        pose.updateMatrix();
        for(const m of close[kind.getY(i)])m.setMatrixAt(m.count++,pose.matrix);
      }
    }
    for(const pair of close)for(const mesh of pair) {
      mesh.visible=mesh.count>0;
      if(mesh.visible)mesh.instanceMatrix.needsUpdate=true;
    }
  }
  let lastA,lastB;
  function update(x,z) {
    const a=Math.floor(x/size),b=Math.floor(z/size);
    if(a===lastA&&b===lastB) {
      if((x-centre.value.x)**2+(z-centre.value.y)**2>=16)nearby(x,z);
      return;
    }
    lastA=a;lastB=b;
    for(const [id,chunk] of active) {
      if(Math.abs(chunk.a-a)<=radius&&Math.abs(chunk.b-b)<=radius)continue;
      remove(chunk);
      active.delete(id);
    }
    for(let i=-radius;i<=radius;i++)for(let j=-radius;j<=radius;j++) {
      const id=key(a+i,b+j);
      if(!active.has(id))active.set(id,plant(a+i,b+j));
    }
    nearby(x,z);
  }
  function dispose() {
    for(const chunk of active.values())remove(chunk);
    for(const pair of close)for(const mesh of pair) {
      group.remove(mesh);
      mesh.dispose();
    }
    for(const material of materials.values())material.dispose();
    active.clear();
    rows.clear();
  }
  return {update,blockedAt,dispose};
}
