// Material art direction for the two authored landmarks. Their packed GLBs
// stay untouched: vertex tint carries the original contact shading and surface
// detail, so recolour in linear space rather than replacing the material.
const revision='island-blue-1';
const luminance=([r,g,b])=>.2126*r+.7152*g+.0722*b;
const linear=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
const rgb=hex=>[16,8,0].map(shift=>linear(((hex>>shift)&255)/255));
const tint=(source,target)=>{
  const value=rgb(target),reference=luminance(rgb(source));
  return {value,reference};
};

const scan={
  limestone:tint(0xffe5bf,0xe8f1ec),      // pale, cool ivory under the warm island sun
  podium:tint(0xffe5bf,0xd3e3e1),
  dome:tint(0xb0c7bb,0x59bfd7),           // turquoise observatory glazing
  frame:tint(0x627669,0x338697),
  trim:tint(0x456356,0x2b8994),
  roofLight:tint(0x58857e,0x4ca6ba),
  scanner:tint(0xe8ad55,0x6bacce)
};
const lab={
  limestone:tint(0xefdbc8,0xe5edf1),      // clean blue-grey masonry
  band:tint(0xf1dac6,0xcbdde8),           // separate the horizontal spandrels
  roof:tint(0x948a7c,0x7f9eae),
  frame:tint(0x4f6258,0x426d83),
  ceramic:tint(0x536960,0x407c9e),
  blueGlass:tint(0x79a394,0x4aadc9),
  violetGlass:tint(0xe2af71,0xa992d9),
  coralGlass:tint(0xe2af71,0xe88f88),
  puzzle:tint(0x6d8e2e,0x43ab91)
};

function sectionNames(mesh,model){
  const names=[];
  for(let node=mesh;node&&node!==model;node=node.parent){
    names.push(node.userData?.name||node.name||'');
  }
  return names.join(' ').replaceAll('_',' ').toLowerCase();
}

function selectRule(id,material,section){
  if(id==='scanning-zone'){
    if(material==='Ivory limestone'&&!section.includes('flower borders'))
      return section.includes('travertine podium')?scan.podium:scan.limestone;
    if(material==='Atrium glazing')return scan.dome;
    if(material==='Patinated bronze'&&(section.includes('glass dome')||section.includes('roof lights')))return scan.frame;
    if(material==='Glazed ceramic'&&section.includes('rotunda trim'))return scan.trim;
    if(material==='Glazed ceramic'&&section.includes('roof lights'))return scan.roofLight;
    if(material==='Brushed brass'&&section.includes('scanner'))return scan.scanner;
  }else if(id==='decoding-lab'){
    if(material==='Ivory limestone'&&!section.includes('garden edging'))
      return section.includes('sandstone spandrels')?lab.band:lab.limestone;
    if(material==='Roof'&&section.includes('roof parapets'))return lab.roof;
    if(material==='Patinated bronze'&&!section.includes('lobby'))return lab.frame;
    if(material==='Glazed ceramic')return lab.ceramic;
    if(material==='Low-E glazing')return lab.blueGlass;
    if(material==='Amber glazing')return lab.violetGlass;
    if(material==='Enamel'&&section.includes('puzzle seal'))return lab.puzzle;
  }
  return null;
}

function recolour(attribute,index,rule){
  // Keep the original shadows, highlights and face-to-face tonality. Using
  // luminance instead of RGB multiplication also restores blues that the old
  // ochre tint did not contain. Preserve the fourth (alpha) component.
  const old=[attribute.getX(index),attribute.getY(index),attribute.getZ(index)];
  const light=luminance(old)/rule.reference;
  const next=rule.value.map(v=>Math.min(1,Math.max(0,v*light)));
  attribute.setXYZ(index,...next);
}

/** Apply once per loaded model, before it enters the scene. No new draw calls,
 * textures, meshes or materials; preserve every position, index and UV. */
export function applyBuildingPalette(id,model){
  if(id!=='scanning-zone'&&id!=='decoding-lab')return;
  if(model.userData?.reasyPalette===revision)return;
  model.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.material||Array.isArray(mesh.material))return;
    const material=mesh.material,section=sectionNames(mesh,model);
    const rule=selectRule(id,material.name,section);
    const color=mesh.geometry?.getAttribute('color');
    if(!rule||!color)return;
    const position=mesh.geometry.getAttribute('position');
    const coloredGlass=id==='decoding-lab'&&material.name==='Amber glazing';
    for(let i=0;i<color.count;i++){
      // Alternate the two existing glass columns; the thresholds lie in
      // the gap between panels, so the corners of any pane stay one hue.
      const coral=coloredGlass&&position&&(section.includes('curtain wall')
        ?position.getX(i)>3.67
        :section.includes('east wing')&&position.getZ(i)<-1.20);
      recolour(color,i,coral?lab.coralGlass:rule);
    }
    color.needsUpdate=true;
    // Remove the old amber glow from the recoloured stained glass; keep all
    // real lanterns, reading-room lamps and their warm illumination.
    if(coloredGlass)material.emissive?.setHex(0x302b48);
  });
  model.userData.reasyPalette=revision;
}
