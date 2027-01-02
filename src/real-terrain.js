// Stream a continuous, measured ground surface in the same east/south
// metre grid as the roads. Tile textures keep the vector shoreline and
// land use boundaries at a finer scale than the height mesh.
const realTerrainStep=20;

// Keep overlays in a single terrain plane per triangle. Long strips that
// cut across a grid diagonal otherwise disappear on convex slopes.
function onRealTerrain(points,emit) {
  const step=realTerrainStep;
  function clip(input,distance) {
    if(!input.length)return input;
    const out=[];
    let a=input.at(-1), da=distance(a);
    for(const b of input){
      const db=distance(b);
      if((da<0)!==(db<0)){
        const t=da/(da-db);
        out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);
      }
      if(db>=0)out.push(b);
      a=b;da=db;
    }
    return out;
  }
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
  for(const [x,z] of points){
    x0=Math.min(x,x0);x1=Math.max(x,x1);
    z0=Math.min(z,z0);z1=Math.max(z,z1);
  }
  for(let x=Math.floor(x0/step)*step;x<=x1;x+=step){
    const column=clip(clip(points,p=>p[0]-x),p=>x+step-p[0]);
    for(let z=Math.floor(z0/step)*step;z<=z1;z+=step){
      const cell=clip(clip(column,p=>p[1]-z),p=>z+step-p[1]);
      if(cell.length<3)continue;
      const diagonal=p=>x+z+step-p[0]-p[1];
      for(const half of [clip(cell,diagonal),clip(cell,p=>-diagonal(p))]){
        if(half.length<3)continue;
        // A strip exactly on an edge can leave a zero-area polygon.
        let area=0;
        const [u,v]=half[0];
        for(let i=1;i+1<half.length;i++){
          area+=(half[i][0]-u)*(half[i+1][1]-v)-(half[i][1]-v)*(half[i+1][0]-u);
        }
        if(Math.abs(area)>1e-6)emit(half);
      }
    }
  }
}

function buildRealTerrain(root, T, elevation, land, water, areas, palette) {
  const size = 320, step = realTerrainStep, intervals = size / step, pixels = 192;
  const cells = new Map(), active = new Map(), group = new T.Group();
  group.name = "Hiiumaa 1:1 · maapind";
  root.add(group);
  const key = (i,j) => i * 65536 + j;
  const turf = photoTexture(turfPhoto);
  const material = new T.MeshLambertMaterial({alphaTest:.47, map:turf});

  material.onBeforeCompile = shader => {
    shader.uniforms.turf = {value:turf};
    shader.vertexShader = "varying vec2 terrainXZ;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>", "#include <begin_vertex>\n terrainXZ=position.xz;");
    shader.fragmentShader = "uniform sampler2D turf;\nvarying vec2 terrainXZ;\n" + shader.fragmentShader.replace(
      "#include <map_fragment>", `#include <map_fragment>
      if(diffuseColor.g>diffuseColor.r*1.12 && diffuseColor.g>diffuseColor.b*1.3) {
        vec3 grass=texture2D(turf,terrainXZ*.39).rgb;
        float turfTone=texture2D(turf,mat2(.8,.6,-.6,.8)*terrainXZ*.068).g;
        diffuseColor.rgb*=clamp((grass+.12)*(.85+1.6*turfTone),.34,1.46);
      }`);
  };

  function index(polygons, color, base) {
    for (const polygon of polygons) {
      const path = new Path2D();
      let left=Infinity, top=Infinity, right=-Infinity, bottom=-Infinity;
      for (const ring of polygon) {
        if (ring.length<6) continue;
        path.moveTo(ring[0],ring[1]);
        for(let i=0;i<ring.length;i+=2){
          const x=ring[i],z=ring[i+1];
          if(i)path.lineTo(x,z);
          left=Math.min(left,x);right=Math.max(right,x);
          top=Math.min(top,z);bottom=Math.max(bottom,z);
        }
        path.closePath();
      }
      const feature={path,color,base};
      for(let i=Math.floor(left/size);i<=Math.floor(right/size);i++){
        for(let j=Math.floor(top/size);j<=Math.floor(bottom/size);j++){
          const id=key(i,j);
          if(!cells.has(id))cells.set(id,[]);
          cells.get(id).push(feature);
        }
      }
    }
  }
  index(land,"#85a559",true);
  for(const [kind,color] of Object.entries(palette)){
    if(areas[kind])index(areas[kind],"#"+color.toString(16).padStart(6,"0"),false);
  }
  index(water,"#4a92a2",false);

  // The collision and camera sample the same triangles that are rendered.
  const sample=(x,z)=>Math.max(0,elevation.at(x,z)??0);
  function height(x,z){
    const u=Math.floor(x/step)*step, v=Math.floor(z/step)*step;
    const a=(x-u)/step,b=(z-v)/step;
    const side=sample(u+step,v)*a+sample(u,v+step)*b;
    if(a+b<=1)return sample(u,v)*(1-a-b)+side;
    return sample(u+step,v+step)*(a+b-1)+sample(u+step,v)*(1-b)+sample(u,v+step)*(1-a);
  }

  function build(i,j,features){
    if(!features?.some(f=>f.base))return null;
    const left=i*size,top=j*size;
    const canvas=document.createElement("canvas");
    canvas.width=canvas.height=pixels;
    const g=canvas.getContext("2d");
    g.setTransform(pixels/size,0,0,pixels/size,-i*pixels,-j*pixels);
    for(const f of features){
      g.globalCompositeOperation=f.base?"source-over":"source-atop";
      g.fillStyle=f.color;
      g.fill(f.path,"evenodd");
    }
    const texture=new T.CanvasTexture(canvas);
    texture.colorSpace=T.SRGBColorSpace;
    texture.anisotropy=4;
    const mat=material.clone();
    mat.map=texture;
    mat.onBeforeCompile=material.onBeforeCompile;
    mat.customProgramCacheKey=material.customProgramCacheKey;
    const positions=[], normals=[], uv=[], indices=[], stride=intervals+1;
    for(let b=0;b<=intervals;b++){
      for(let a=0;a<=intervals;a++){
        const x=left+a*step,z=top+b*step;
        positions.push(x,sample(x,z),z);
        const nx=sample(x-step,z)-sample(x+step,z), nz=sample(x,z-step)-sample(x,z+step);
        const n=Math.hypot(nx,2*step,nz);
        normals.push(nx/n,2*step/n,nz/n);
        uv.push(a/intervals,1-b/intervals);
        if(a<intervals && b<intervals){
          const v=b*stride+a;
          indices.push(v,v+stride,v+1,v+1,v+stride,v+stride+1);
        }
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute("normal",new T.Float32BufferAttribute(normals,3));
    geometry.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);
    const mesh=new T.Mesh(geometry,mat);
    mesh.receiveShadow=true;
    group.add(mesh);
    return mesh;
  }
  function forget(mesh){
    group.remove(mesh);
    mesh.material.map.dispose();
    mesh.material.dispose();
    mesh.geometry.dispose();
  }
  let lastI,lastJ;
  function update(x,z){
    const i=Math.floor(x/size),j=Math.floor(z/size);
    if(i===lastI && j===lastJ)return;
    lastI=i;lastJ=j;
    for(const [id,{a,b,mesh}] of active){
      if(Math.abs(a-i)<=5 && Math.abs(b-j)<=5)continue;
      if(mesh)forget(mesh);
      active.delete(id);
    }
    for(let a=i-5;a<=i+5;a++)for(let b=j-5;b<=j+5;b++){
      if(Math.hypot(a-i,b-j)>5.5)continue;
      const id=key(a,b);
      if(!active.has(id))active.set(id,{a,b,mesh:build(a,b,cells.get(id))});
    }
  }
  function dispose(){
    for(const {mesh} of active.values())if(mesh)forget(mesh);
    active.clear();
    material.dispose();
    root.remove(group);
  }
  return {height,update,dispose};
}

function cloneRealCar(source){
  const nodes=new Map();
  const clone=openingClone(source,nodes);
  const {kit,look,size,wheels}=source.userData;
  Object.assign(clone.userData,{kit,look,size,wheels:(wheels||[]).flatMap(({wheel,steer})=>{
    const mesh=nodes.get(wheel);
    return mesh?[{wheel:mesh,steer:nodes.get(steer)}]:[];
  })});
  return clone;
}

function groundRealCar(car,x,z,u,v,heightAt,clearance){
  const kit=car.userData.kit, axle=(kit?.base||2.6)/2, halfTrack=(kit?.W||.915)*.82;
  const front=heightAt(x+u*axle,z+v*axle), rear=heightAt(x-u*axle,z-v*axle);
  const left=heightAt(x+v*halfTrack,z-u*halfTrack), right=heightAt(x-v*halfTrack,z+u*halfTrack);
  car.position.set(x,Math.max(heightAt(x,z),(front+rear)/2)+clearance,z);
  car.rotation.order="YXZ";
  car.rotation.x=Math.atan2(front-rear,2*axle);
  car.rotation.z=Math.atan2(right-left,2*halfTrack);
}
