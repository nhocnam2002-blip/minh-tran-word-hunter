'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const hash=array=>crypto.createHash('sha256').update(Buffer.from(array.buffer,array.byteOffset,array.byteLength)).digest('hex');
const channel=values=>values.reduce((acc,value)=>acc+value,0)/values.length;
function meshes(root){
  const list=[];
  root.traverse(mesh=>{if(mesh.isMesh)list.push(mesh)});
  return list;
}
function capture(mesh){
  const geometry=mesh.geometry,material=mesh.material,c=geometry.getAttribute('color');
  return {
    name:mesh.name,parent:mesh.parent.name,material:material.name,object:mesh,materialObject:material,
    geometry:Object.fromEntries(['position','normal','uv'].map(k=>[k,geometry.getAttribute(k)?hash(geometry.getAttribute(k).array):null])),
    index:geometry.index&&hash(geometry.index.array),
    position:mesh.position.toArray(),rotation:mesh.quaternion.toArray(),scale:mesh.scale.toArray(),
    settings:[material.opacity,material.transparent,material.roughness,material.metalness,material.map],
    rgba:hash(c.array),alpha:c.itemSize===4?hash(Float32Array.from({length:c.count},(_,i)=>c.getW(i))):null
  };
}
function mean(mesh){
  const a=mesh.geometry.getAttribute('color'),r=[],g=[],b=[];
  for(let i=0;i<a.count;i++){r.push(a.getX(i));g.push(a.getY(i));b.push(a.getZ(i))}
  return [channel(r),channel(g),channel(b)];
}
async function model(id){
  const T=await import('../public/vendor/three/three.module.min.js');
  const {GLTFLoader}=await import('../public/vendor/three/GLTFLoader.js');
  // Run the actual GLTFLoader in Node. Only image decoding needs a stub;
  // the original primitives, normalized vertex colours and names are real.
  global.self=globalThis;
  const loader=new GLTFLoader();
  loader.register(parser=>({name:'TestTexture',beforeRoot(){
    parser.textureLoader={load(_url,resolve){resolve(new T.Texture())}};
  }}));
  const bytes=fs.readFileSync(path.resolve(__dirname,'../reasy-world/assets/buildings',id+'.glb'));
  return (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene;
}
test('Reasy landmark palette retains the real GLB geometry, transparency, alpha and natural details',async()=>{
  const {applyBuildingPalette}=await import('../public/reasy-world/building-palette.js');
  for(const id of ['scanning-zone','decoding-lab']){
    const root=await model(id),objects=meshes(root),before=objects.map(capture);
    const glass=objects.find(o=>o.material.name===(id==='scanning-zone'?'Atrium glazing':'Low-E glazing'));
    const stone=objects.find(o=>o.material.name==='Ivory limestone');
    const oldGlass=mean(glass),oldStone=mean(stone);
    applyBuildingPalette('library',root);assert.deepEqual(objects.map(capture),before);
    applyBuildingPalette(id,root);
    assert.deepEqual(meshes(root),objects);
    const after=objects.map(capture);
    let changed=0;
    for(let i=0;i<before.length;i++){
      const {rgba:previous,...structure}=before[i],{rgba:next,...sameStructure}=after[i];
      assert.deepEqual(sameStructure,structure,id+' '+structure.material);
      if(previous!==next)changed++;
      if(['Garden','Honey oak','Lantern glass','Illuminated interior'].includes(structure.material))assert.equal(next,previous,structure.material);
    }
    assert.ok(changed>=8,id+' only '+changed+' surfaces changed');
    const newGlass=mean(glass),newStone=mean(stone);
    assert.ok(newGlass[2]>newGlass[0]&&newGlass[2]>oldGlass[2]*.9,'glass is blue');
    assert.ok(newStone[2]/newStone[0]>oldStone[2]/oldStone[0]+.15,'stone is cooler');
    if(id==='decoding-lab'){
      for(const amber of objects.filter(o=>o.material.name==='Amber glazing')){
        const p=amber.geometry.getAttribute('position'),c=amber.geometry.getAttribute('color');
        const front=amber.parent.userData.name.includes('Curtain wall');
        let violet=0,coral=0;
        for(let i=0;i<c.count;i++){
          const warm=front?p.getX(i)>3.67:p.getZ(i)<-1.20;
          if(warm){assert.ok(c.getX(i)>c.getZ(i));coral++}
          else{assert.ok(c.getZ(i)>c.getX(i));violet++}
        }
        assert.ok(violet&&coral);
      }
    }
    const colors=after.map(x=>x.rgba);
    applyBuildingPalette(id,root);
    assert.deepEqual(objects.map(o=>capture(o).rgba),colors,'idempotent recolour');
  }
});

test('hover and guide selection preserve both landmark palettes, including shared materials',async()=>{
  const {applyBuildingPalette}=await import('../public/reasy-world/building-palette.js');
  const {setBuildingHighlight}=await import('../public/reasy-world/world.js');
  for(const id of ['scanning-zone','decoding-lab']){
    const root=await model(id);
    applyBuildingPalette(id,root);
    const snapshot=()=>meshes(root).map(({geometry,material})=>[
      hash(geometry.getAttribute('color').array),material.color.toArray(),
      material.emissive.toArray(),material.emissiveIntensity
    ]);
    const original=snapshot();
    for(const active of [true,false,true,true,false]){
      setBuildingHighlight(id,root,active);
      assert.deepEqual(snapshot(),original,id+' active='+active);
    }
  }
});

test('other buildings glow only once and recover their own colour on pointer leave',async()=>{
  const T=await import('../public/vendor/three/three.module.min.js');
  const {setBuildingHighlight}=await import('../public/reasy-world/world.js');
  const root=new T.Group(),material=new T.MeshStandardMaterial({emissive:0x172a33});
  const geometry=new T.BoxGeometry();
  root.add(new T.Mesh(geometry,material),new T.Mesh(geometry,material));
  const base=material.emissive.clone(),lit=base.clone().add(new T.Color(0x51360e));
  for(const active of [true,true,false,true,false]){
    setBuildingHighlight('library',root,active);
    assert.deepEqual(material.emissive,active?lit:base);
  }
});
