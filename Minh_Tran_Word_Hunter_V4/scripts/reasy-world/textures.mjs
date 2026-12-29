// Extract the two shared base-color maps and keep a material catalogue for artists.
import fs from 'node:fs';
const dir='reasy-world/assets/';
fs.mkdirSync(dir+'textures',{recursive:true});
fs.mkdirSync(dir+'materials',{recursive:true});
const all={};
for(const file of fs.readdirSync(dir,{recursive:true}).filter(s=>s.endsWith('.glb')).sort()){
  const glb=fs.readFileSync(dir+file),length=glb.readUInt32LE(12);
  const model=JSON.parse(glb.toString('utf8',20,20+length));
  const materials=model.materials.map(({name,pbrMetallicRoughness:p,alphaMode,emissiveFactor})=>{
    const image=model.images?.[model.textures?.[p.baseColorTexture?.index]?.source];
    const texture=image&&(file.endsWith('decoding-lab.glb')?'lab-':'')+image.name;
    if(image){
      const {byteOffset,byteLength}=model.bufferViews[image.bufferView];
      const offset=28+length+byteOffset;
      if(!['wood','stone'].includes(image.name))throw Error('Unknown texture');
      const path=dir+'textures/'+texture+'.png';
      const data=glb.subarray(offset,offset+byteLength);
      if(fs.existsSync(path)&&!fs.readFileSync(path).equals(data))throw Error('Different texture with same name');
      fs.writeFileSync(path,data)
    }
    const {baseColorTexture,...properties}=p;
    return {name,...properties,alphaMode,emissiveFactor,texture}
  });
  all[file.replaceAll('\\','/')]=materials;
}
fs.writeFileSync(dir+'materials/catalog.json',JSON.stringify(all,null,2)+'\n')
