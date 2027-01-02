// The shop shells use the mapped footprints and heights. Panes, materials,
// parking bays and the market square's three regulars are interpretations.
function detailShops(group, T, buildings, heightAt=()=>0) {
  const cream=0xf5f2e9, steel=0x465059, glass=0x456372, blue=0x17589b, red=0xb41f2d;
  const cube=new T.BoxGeometry(), matte=new T.MeshLambertMaterial();
  const neighbours=[], entrances=[];
  function shop(id, selver) {
    const [,height,ring]=buildings.find(b=>b[0]===id);
    const store=new T.Group(), shape=new T.Shape();
    store.position.y=selver?heightAt(978,865):heightAt(-6,-106);
    group.add(store);
    shape.moveTo(ring[0],-ring[1]);
    for(let i=2;i<ring.length;i+=2) shape.lineTo(ring[i],-ring[i+1]);
    shape.closePath();
    const shell=new T.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false}).rotateX(-Math.PI/2);
    store.add(new T.Mesh(shell,[
      new T.MeshLambertMaterial({color:0x626568}),
      new T.MeshLambertMaterial({color:selver?0xc1c4bf:0xe6d6bc})
    ]));

    // Every facade has a local frame. +z points out of the window, +x to
    // the right when looking at it from the pavement.
    const posts=[], dummy=new T.Object3D(), basis=new T.Matrix4();
    function edge(x,z,a,b) {
      basis.makeRotationY(Math.atan2(z-b,a-x)).setPosition((x+a)/2,0,(z+b)/2);
      return Math.hypot(a-x,b-z);
    }
    function box(col,x,y,z,w,h,d) {
      dummy.position.set(x,y,z);
      dummy.scale.set(w,h,d);
      dummy.updateMatrix();
      posts.push([col,new T.Matrix4().multiplyMatrices(basis,dummy.matrix)]);
    }
    function sign(text,bg,x,y,z,w,h) {
      const map=canvasTexture(1024,176,(g,width,hgt)=>{
        g.fillStyle=bg;
        g.fillRect(0,0,width,hgt);
        g.fillStyle="#fff";
        g.font="bold 130px Arial";
        g.textAlign="center";
        g.textBaseline="middle";
        g.fillText(text,width/2,hgt*.54,width*.9);
      });
      const face=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}));
      face.position.set(x,y,z);
      face.applyMatrix4(basis);
      store.add(face);
    }
    function windows(x,y,w,h,panes) {
      box(steel,x,y,.21,w+.16,h+.16,.14);
      for(let i=0;i<panes;i++){
        const span=w/panes, mid=x-w/2+(i+.5)*span;
        box(i%3===0?0x527381:glass,mid,y,.3,span-.065,h,.075);
        box(0x77919a,mid,y+h*.36,.35,span-.065,h*.24,.046);
      }
    }
    function entrance(x,accent) {
      windows(x,1.64,4,3.2,4);
      box(steel,x,3.62,1.1,6,.22,2.52);
      box(accent,x,3.7,2.37,6,.29,.12);
      box(cream,x,3.49,1.86,5.3,.06,.16);
      for(const side of [-1,1]){
        box(steel,x+side*2.7,1.8,2.07,.12,3.6,.12);
        box(cream,x+side*.97,1.54,.4,.06,2.97,.06);
        box(accent,x+side*.48,1.17,.41,.88,.12,.04);
      }
      sign("SISSEPÄÄS","#284758",x,2.84,.4,1.74,.34);
      const at=new T.Vector3(x,0,3.55).applyMatrix4(basis);
      entrances.push({name:selver?"Selver":"Hiiu Konsum",point:[at.x,at.z]});
    }
    function bays(x,z,n) {
      for(let i=0;i<=n;i++)box(cream,x+i*2.6,.042,z,.095,.01,4.7);
    }

    // Follow every turn of the parapet and plinth, including the loading dock.
    for(let i=0,j=ring.length-2;i<ring.length;j=i,i+=2){
      const w=edge(ring[j],ring[j+1],ring[i],ring[i+1]);
      box(steel,0,height-.15,0,w+.12,.3,.28);
      box(0x837f79,0,.24,0,w,.46,.17);
      if(w>12){
        for(let x=-w/2+2;x<w/2;x+=2)box(selver?0xadada9:0xd9c7aa,x,height*.5,0,.06,height-.4,.14);
      }
    }
    if(selver){
      // Long glazed frontage along the footway from the parking area.
      edge(943.15,875.85,1000.96,896.02);
      box(0x838682,0,.007,16,63,.021,31.7);
      box(0xccc9c0,0,.027,1.85,62,.015,4.1);
      bays(-25,11,4);bays(-8,11,4);bays(9,11,4);
      bays(-25,23,4);bays(-8,23,4);bays(9,23,4);
      box(red,0,6.6,.19,60.9,3.15,.42);
      sign("SELVER","#b41f2d",0,6.65,.43,15,2.9);
      box(steel,0,4.41,.7,60.9,.26,1.8);
      for(const side of [-1,1]){
        windows(side*10,2.2,13.2,3.52,9);
        windows(side*23,2.2,11.9,3.52,8);
      }
      entrance(0,red);
      // Parcel lockers and the letter box beside the sliding doors.
      for(const [x,col] of [[-18,0xed7139],[-8,0x235496]]){
        box(col,x,1.15,.8,3.4,2.22,.84);
        for(let j=0;j<6;j++)for(let k=0;k<4;k++)
          box(cream,x-1.4+j*.56,.4+k*.5,1.24,.53,.47,.045);
      }
      box(0xf28526,2.05,1.14,1.04,.61,.8,.42);
      box(steel,2.05,.42,1.04,.12,.84,.12);
      box(steel,2.05,1.31,1.26,.42,.075,.05);
      edge(938.68,870.77,959.03,840.6);
      windows(0,2.18,30,3.64,19);
      box(red,0,6.6,.19,36,3.15,.42);
      sign("SELVER","#b41f2d",0,6.65,.43,14,2.9);
      sign("Linnumäe Apteek","#348566",-5,3.06,.46,7,1.1);
    }else{
      edge(-23.19,-108.46,8.56,-108.46);
      box(0x898983,4,.008,12,43,.02,23.9);
      box(0xc8c6b9,4,.035,2.58,43,.045,5.27);
      bays(-4,11,5);bays(14,11,3);
      windows(0,2.1,30.5,3.2,18);
      for(const y of [7.6,10.8])windows(0,y,29.8,1.8,15);
      box(blue,0,4.99,.23,31.8,1.84,.51);
      sign("Hiiu Konsum","#17589b",3,5,.51,10.8,1.8);
      sign("Coop","#17589b",-9.8,5,.51,5,1.78);
      edge(8.72,-105.38,13.49,-105.23);
      entrance(0,blue);
      sign("Hiiu Konsum","#17589b",0,4.65,.31,4.6,.86);
      edge(-9,-106,-7,-106);
      for(let i=-1;i<=1;i++)box(0xa56839,0,.51,.16*i,2,.055,.14);
      for(const y of [.76,.95])box(0xa56839,0,y,-.29,2,.14,.065);
      for(const x of [-.77,.77]){
        box(steel,x,.32,0,.085,.52,.45);
        box(steel,x,.74,-.32,.085,.68,.07);
      }
      for(const [i,b] of beggars.entries()){
        const source=b.body, map=new Map(), g=openingClone(source.g,map);
        const limbs=source.limbs.map(({f,leg,shin,arm,fore})=>
          ({f,leg:map.get(leg),shin:map.get(shin),arm:map.get(arm),fore:map.get(fore)}));
        g.visible=true;
        g.position.set([-8,-6,-4.4][i],.11,i===1?-105.6:-106);
        g.rotation.set(0,[0,-.52,.38][i],0);
        store.add(g);
        neighbours.push({g,limbs,head:map.get(source.head),frame:map.get(source.frame),
          bottle:map.get(source.bottle),move:i===0?"sit":"drunkWait"});
      }
    }
    const parts=new T.InstancedMesh(cube,matte,posts.length);
    posts.forEach(([col,matrix],i)=>{
      parts.setMatrixAt(i,matrix);
      parts.setColorAt(i,new T.Color(col));
    });
    store.add(parts);
    return store;
  }
  const konsum=shop(31299699,false), selver=shop(251781723,true);
  let elapsed=0;
  function update(x,z,dt=0){
    const d=Math.hypot(x+6,z+106);
    konsum.visible=d<900;
    selver.visible=Math.hypot(x-978,z-865)<900;
    elapsed+=dt;
    for(let i=0;i<neighbours.length;i++){
      const rig=neighbours[i];
      rig.g.visible=d<130;
      if(rig.g.visible)setPose(rig,movePose(rig.move,elapsed+2*i));
    }
  }
  update(0,0);
  return {update,entrances};
}
