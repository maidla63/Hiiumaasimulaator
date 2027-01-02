// Coordinates are metres east and south of Keskväljak. A polygon contains its
// outside ring followed by any holes. Roads start with the highway type.
function buildRealRoads(group, T, roads, water, land, areas={}, elevation=null) {
  let terrain;
  const heightAt=(x,z)=>terrain?.height(x,z)??0;
  const size = 320, chunks = new Map(), active = new Map(), ground = new T.Group();
  group.add(ground);

  // One seamless grain for the whole island, anchored to the ground so the
  // surface doesn't change across joins or when a chunk comes back into view.
  const pixels = new Uint8Array(128 * 128 * 4);
  let seed = 41;
  for (let i = 0; i < pixels.length; i += 4) {
    seed = Math.imul(seed, 1664525) + 1013904223;
    pixels[i] = pixels[i + 1] = pixels[i + 2] = 206 + (seed >>> 0) % 50;
    pixels[i + 3] = 255;
  }
  const grain = new T.DataTexture(pixels, 128, 128);
  grain.wrapS = grain.wrapT = T.RepeatWrapping;
  grain.generateMipmaps = true;
  grain.needsUpdate = true;
  grain.minFilter = T.LinearMipmapLinearFilter;
  grain.magFilter = T.LinearFilter;
  const material = new T.MeshLambertMaterial({ map: grain, vertexColors: true, side: T.DoubleSide });
  // Large triangles spanning the Baltic lose depth precision near the eye.
  // Paint these three flat layers in geographical order, without writing to
  // the depth buffer used by the streets, buildings and characters.
  const background = material.clone();
  background.depthWrite = false;
  // Modulate green land only. Sample the campaign turf at two scales in
  // world coordinates, leaving waterways, sand and quays unchanged.
  const turf=photoTexture(turfPhoto);
  background.onBeforeCompile=shader=>{
    shader.uniforms.turf={value:turf};
    shader.fragmentShader="uniform sampler2D turf;\n"+shader.fragmentShader.replace(
      "#include <map_fragment>", `#include <map_fragment>
      if(vColor.g>vColor.r*1.12 && vColor.g>vColor.b*1.3) {
        vec3 grass=texture2D(turf,vMapUv*3.1).rgb;
        float turfTone=texture2D(turf,mat2(.8,.6,-.6,.8)*vMapUv*.54).g;
        diffuseColor.rgb*=clamp((grass+.12)*(.85+1.6*turfTone),.34,1.46);
      }`);
  };
  function floor(mesh,order) {
    mesh.material = background;
    mesh.renderOrder = order;
  }
  // Keep the paint above asphalt and shoulders even at a grazing camera angle.
  material.onBeforeCompile = shader => {
    shader.vertexShader = "attribute float paintHeight;\n" + shader.vertexShader.replace("#include <project_vertex>",
      "#include <project_vertex>\n gl_Position.z -= paintHeight * 0.00004 * gl_Position.w;");
  };
  const colours = new Map();
  function batch(drape=false) {
    const xyz = [], rgb = [], uv = [], paintHeight = [], indices = [];
    function point(x, y, z, tint) {
      if (!colours.has(tint)) colours.set(tint, new T.Color(tint));
      const c = colours.get(tint);
      xyz.push(x, y + (drape?heightAt(x,z):0), z);
      paintHeight.push(y);
      rgb.push(c.r, c.g, c.b);
      uv.push(x / 8, z / 8);
    }
    function finish() {
      const geometry = new T.BufferGeometry();
      geometry.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
      geometry.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
      geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
      geometry.setAttribute("paintHeight", new T.Float32BufferAttribute(paintHeight, 1));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      const mesh = new T.Mesh(geometry, material);
      mesh.receiveShadow = true;
      ground.add(mesh);
      return mesh;
    }
    return { point, indices, finish, count: () => xyz.length / 3 };
  }

  // Group crossing edges by northing. The water test only visits edges in
  // the current row, even when the main island has thousands of headlands.
  const coast = new Map(), lakes = new Map();
  function surfaces(polygons, rows, y, tint, order) {
    const buf = batch();
    for (const polygon of polygons) {
      const rings = [];
      for (const ring of polygon) {
        const points = [];
        for (let i = 0; i < ring.length; i += 2) points.push(new T.Vector2(ring[i], ring[i + 1]));
        if (points.length < 3) continue;
        rings.push(points);
        if(!rows)continue;
        for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
          const a = points[j], b = points[i];
          if (a.y === b.y) continue;
          const lo = Math.floor(Math.min(a.y, b.y) / 32), hi = Math.floor(Math.max(a.y, b.y) / 32);
          for (let r = lo; r <= hi; r++) {
            if (!rows.has(r)) rows.set(r, []);
            rows.get(r).push(a.x, a.y, b.x, b.y);
          }
        }
      }
      if (!rings.length || terrain) continue;
      const base = buf.count(), triangles = T.ShapeUtils.triangulateShape(rings[0], rings.slice(1));
      for (const ring of rings) for (const p of ring) buf.point(p.x, y, p.y, tint);
      // A positive winding in the x,z plane points down in Three.js.
      for (const [a,b,c] of triangles) buf.indices.push(base+a, base+c, base+b);
    }
    if (buf.indices.length) floor(buf.finish(), order);
  }
  function contains(rows, x, z) {
    const row = rows.get(Math.floor(z / 32));
    let inside = false;
    if (row) for (let i = 0; i < row.length; i += 4) {
      const a = row[i+1], b = row[i+3];
      if ((a > z) !== (b > z) && x < row[i] + (row[i+2] - row[i]) * (z-a) / (b-a)) inside = !inside;
    }
    return inside;
  }
  const sea = batch();
  for (const x of [-80000,80000]) for (const z of [-80000,80000]) sea.point(x,-.1,z,0x37859a);
  sea.indices.push(0,1,2,2,1,3);
  const ocean=sea.finish();
  floor(ocean, -30);
  const rippleTime={value:0};
  // The land contours mask the ocean. Infer a gently sloping seabed for the
  // campaign's foam shader from the nearest coastline, not from its heightmap.
  // Refresh only the visible patch, snapped to metres so foam never swims
  // when the camera moves. Leave its outer texel deep for clamp-to-edge.
  const extent=768, depth=new Uint8Array(extent*extent);
  const depths=new T.DataTexture(depth,extent,extent,T.RedFormat);
  depths.magFilter=depths.minFilter=T.LinearFilter;
  const origin=new T.Vector3(0,-.1,0);
  const waves=makeWaterMaterial(depths,origin,new T.Vector2(extent,extent),rippleTime);
  group.environment=scene.environment;
  waves.transparent=false;
  waves.depthWrite=false;
  function shallows({x,z,u,v,len}) {
    const radius=16;
    x-=origin.x+.5;
    z-=origin.z+.5;
    const left=Math.max(1,Math.floor(Math.min(x,x+u*len)-radius));
    const right=Math.min(extent-2,Math.ceil(Math.max(x,x+u*len)+radius));
    if(left>right)return;
    const top=Math.max(1,Math.floor(Math.min(z,z+v*len)-radius));
    const bottom=Math.min(extent-2,Math.ceil(Math.max(z,z+v*len)+radius));
    for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
      const dx=i-x,dz=j-z,t=Math.max(0,Math.min(len,dx*u+dz*v));
      const d=Math.sqrt((dx-u*t)**2+(dz-v*t)**2);
      // The shared depth texture encodes -0.5 to 4 m. The final wave breaks
      // in water shallower than 0.75 m, within three metres of the beach.
      const k=j*extent+i;
      depth[k]=Math.min(depth[k],Math.round((.5+d*4/radius)*255/4.5));
    }
  }
  ocean.material=waves;
  const palette={industrial:0x989893,commercial:0xb6b3a5,farmland:0xb4b36e,meadow:0x9ca960,
    grassland:0x9bad65,scrub:0x68894c,allotments:0x879353,park:0x709a58,cemetery:0x65894b,
    village_green:0x859e56,grass:0x94ae60,pitch:0x60915a,beach:0xe6d7ae,sand:0xd9c699};
  if(elevation)terrain=buildRealTerrain(group,T,elevation,land,water,areas,palette);
  surfaces(land, coast, 0, 0x85a559,-29);
  if(!terrain){
    let order=-28;
    for(const [kind,tint] of Object.entries(palette)){
      if(areas[kind])surfaces(areas[kind],null,0,tint,order++);
    }
  }
  surfaces(water, lakes, .015, 0x4a92a2,-1);

  const width = {
    motorway:7.6, trunk:7.3, primary:7.1, secondary:6.6, tertiary:6.1, major_road:6.6,
    residential:5.2, unclassified:4.7, living_street:4.2, service:3.5, track:3.1,
    cycleway:2.4, footway:1.7, sidewalk:1.6, path:1.5, steps:1.5, pedestrian:3.5,
    crossing:2.2, secondary_link:4.7, tertiary_link:4.4, pier:3, runway:30, taxiway:12,
    river:5, stream:2.2, ditch:1.1, canal:3.5, drain:1.2, shore:2
  };
  const streams = new Set(["stream", "river", "ditch", "canal", "drain"]);
  const key = (i,j) => i * 65536 + j;
  function line(kind, path, start) {
    const radius = (width[kind] || 5) / 2;
    let offset = 0;
    for (let i = start; i+3 < path.length; i += 2) {
      const dx = path[i+2]-path[i], dz = path[i+3]-path[i+1], length = Math.hypot(dx,dz);
      if (!length) continue;
      // The midpoint owns the segment. Split long straights so the ends
      // always lie within half a chunk of their owner.
      const count = Math.ceil(length / size), len = length / count;
      for (let n = 0; n < count; n++) {
        const x = path[i] + dx*n/count, z = path[i+1] + dz*n/count;
        const id = key(Math.floor((x+dx/(2*count))/size),Math.floor((z+dz/(2*count))/size));
        if (!chunks.has(id)) chunks.set(id, []);
        chunks.get(id).push({kind,x,z,u:dx/length,v:dz/length,len,offset,radius});
        offset += len;
      }
    }
  }
  for (const road of roads) if(road[0]!=="pier")line(road[0], road, 1);
  for (const polygon of land) for (const ring of polygon) {
    line("shore", ring, 0);
    line("shore", [ring.at(-2),ring.at(-1),ring[0],ring[1]], 0);
  }

  // Trees need thousands of clearance tests at once. Index a finer grid than
  // the render chunks, covering even wide carriageways on a cell boundary.
  const grid = new Map(), cell = 48;
  for (const paths of chunks.values()) for (const p of paths) {
    if (p.kind === "shore") continue;
    const x = p.x + p.u*p.len, z = p.z + p.v*p.len;
    const right = Math.floor((Math.max(p.x,x)+p.radius)/cell);
    const bottom = Math.floor((Math.max(p.z,z)+p.radius)/cell);
    for (let a = Math.floor((Math.min(p.x,x)-p.radius)/cell); a <= right; a++) {
      for (let b = Math.floor((Math.min(p.z,z)-p.radius)/cell); b <= bottom; b++) {
        const id = key(a,b);
        if (!grid.has(id)) grid.set(id, []);
        grid.get(id).push(p);
      }
    }
  }
  function lineAt(x,z,radius,surface=false) {
    let stream = false, loose = null;
    const right = Math.floor((x+radius)/cell), bottom = Math.floor((z+radius)/cell);
    for (let a = Math.floor((x-radius)/cell); a <= right; a++) {
      for (let b = Math.floor((z-radius)/cell); b <= bottom; b++) {
        const paths = grid.get(key(a,b));
        if (!paths) continue;
        for (const p of paths) {
          const dx = x-p.x, dz = z-p.z, t = Math.max(0, Math.min(p.len, dx*p.u + dz*p.v));
          const ex = dx-t*p.u, ez = dz-t*p.v, width = p.radius + radius;
          if (ex*ex + ez*ez > width*width) continue;
          if (!streams.has(p.kind)) {
            if(!surface)return "road"; // Bridges take priority.
            if(p.kind==="shore")loose??="sand";
            else if(p.kind==="track"||p.kind==="path")loose="gravel";
            else return "asphalt";
            continue;
          }
          stream = true;
        }
      }
    }
    return surface ? loose : stream ? "water" : null;
  }
  function nearRoad(x,z,radius = 0) {
    return lineAt(x,z,radius) === "road";
  }
  function isWater(x,z) {
    const line = lineAt(x,z,0);
    return line ? line === "water" : !contains(coast,x,z) || contains(lakes,x,z);
  }

  function build(paths) {
    const buf = batch(true);
    for (const {kind,x,z,u,v,len,offset,radius:r} of paths) {
      function polygon(points,y,tint) {
        function add(corners){
          const first=buf.count();
          for(const [east,south] of corners)buf.point(east,y,south,tint);
          for(let n=1;n+1<corners.length;n++)buf.indices.push(first,first+n,first+n+1);
        }
        if(terrain)onRealTerrain(points,add);
        else add(points);
      }
      function roadPoint(t,side){
        return [x+u*t-v*side,z+v*t+u*side];
      }
      function strip(left, right, y, tint, a = 0, b = len) {
        polygon([roadPoint(a,left),roadPoint(a,right),roadPoint(b,right),roadPoint(b,left)],y,tint);
      }
      // Half-octagons round the ends and close the gaps on the outside of bends.
      function ribbon(w, y, tint) {
        strip(-w,w,y,tint);
        for (const sign of [-1,1]) {
          const t = sign < 0 ? 0 : len, corners=[];
          for (let j = 0; j <= 4; j++) {
            const a = t + sign*w*Math.sin(j*Math.PI/4), b = sign*w*Math.cos(j*Math.PI/4);
            corners.push(roadPoint(a,b));
          }
          polygon(corners,y,tint);
        }
      }
      if (kind === "shore") {
        // The ocean is painted first. Wide blue strips would repaint dry
        // land on both sides of the line, especially on narrow breakwaters.
        ribbon(.44,.006,0xb7af94);
      } else if (streams.has(kind)) {
        ribbon(r+.5,.009,0x627d46);
        ribbon(r,.015,0x4a92a2);
      } else if (kind === "crossing") {
        for (let a = 0; a < len; a += .9) strip(-r,r,.057,0xf5f2e4,a,Math.min(a+.46,len));
      } else if (kind === "track") {
        ribbon(r,.024,0xb7a58d);
        strip(-.34,.34,.026,0x919859);
      } else if (r <= 1.2 || kind === "pedestrian") {
        ribbon(r,.028,kind === "path" ? 0xb7a58d : 0x9b9b93);
      } else {
        ribbon(r+.43,.033,0xb6b2a1);
        ribbon(r,.045,0x55595c);
        if (r >= 3) {
          strip(-r+.13,-r+.25,.055,0xe3e0ce);
          strip(r-.25,r-.13,.055,0xe3e0ce);
        }
        // The Rookopli stretch beside Keskväljak has a dashed centreline
        // despite being classed as a residential street in the map.
        const rookopli = kind === "residential" && Math.abs(x+u*len/2+30)<5 &&
          Math.abs(z+v*len/2)<101 && Math.abs(v)>.96;
        if (r >= 3 || rookopli) {
          for (let a = -(offset%9); a < len; a += 9) {
            if (a+3 > 0) strip(-.065,.065,.055,0xf5f2e4,Math.max(0,a),Math.min(len,a+3));
          }
        }
      }
    }
    const mesh=buf.finish();
    mesh.name="Hiiumaa 1:1 · sõiduteed";
    return mesh;
  }
  let lastX = Infinity, lastZ = Infinity;
  function update(x,z,dt=0) {
    rippleTime.value+=dt;
    terrain?.update(x,z);
    if (Math.hypot(x-lastX,z-lastZ) < 64) return;
    lastX = x;
    lastZ = z;
    origin.x=Math.floor(x)-extent/2;
    origin.z=Math.floor(z)-extent/2;
    depth.fill(255);
    ocean.visible=!contains(coast,x,z);
    // Keep an extra border for segment ends, plus hysteresis when turning back.
    const i = Math.floor(x/size), j = Math.floor(z/size);
    for (const [id,mesh] of active) {
      const c = mesh.geometry.boundingSphere;
      if (Math.hypot(c.center.x-x,c.center.z-z) > 1600+c.radius) {
        ground.remove(mesh);
        mesh.geometry.dispose();
        active.delete(id);
      }
    }
    for (let a = i-5; a <= i+5; a++) for (let b = j-5; b <= j+5; b++) {
      if (Math.hypot((a+.5)*size-x,(b+.5)*size-z) > 1400) continue;
      const id = key(a,b);
      const paths=chunks.get(id);
      if(!paths)continue;
      for(const path of paths)if(path.kind==="shore"){
        ocean.visible=true;
        shallows(path);
      }
      if (!active.has(id)) {
        const mesh = build(paths);
        mesh.geometry.computeBoundingSphere();
        active.set(id,mesh);
      }
    }
    if(ocean.visible)depths.needsUpdate=true;
  }
  function dispose() {
    group.remove(ground);
    terrain?.dispose();
    for (const mesh of ground.children) mesh.geometry.dispose();
    material.dispose();
    background.dispose();
    waves.dispose();
    depths.dispose();
    grain.dispose();
    active.clear();
    chunks.clear();
    grid.clear();
    coast.clear();
    lakes.clear();
    ground.clear();
  }
  update(0,0);
  return {update, isWater, nearRoad, surfaceAt:(x,z)=>lineAt(x,z,.45,true)||"grass", heightAt, dispose};
}
