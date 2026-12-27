import * as T from './vendor/three/three.module.min.js';

const coatMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:.95});
const matte=(color,roughness=.88)=>new T.MeshStandardMaterial({color,roughness});
const color=value=>new T.Color(value);
const cream=color('#eee3d0'), ink=color('#292624');
const breeds={
 cow:{body:[.77,.39,.37],head:[.35,.32,.32],base:cream,marks:ink,tail:.29},
 tiger:{body:[.74,.35,.33],head:[.33,.32,.30],base:color('#cc8950'),marks:color('#86451c'),tail:.87},
 chubby:{body:[.84,.45,.44],head:[.37,.35,.39],base:color('#807773'),marks:color('#716763'),tail:.73}
};
const smooth=T.MathUtils.smoothstep;
const seed=(index)=>{const n=Math.sin(index*127.1+311.7)*43758.5453;return n-Math.floor(n);};

export function oval(parent,size,position,material,segments=24){
 const mesh=new T.Mesh(new T.SphereGeometry(1,segments,Math.ceil(segments*.65)),material);
 mesh.scale.set(...size);mesh.position.set(...position);mesh.castShadow=true;
 parent.add(mesh);return mesh;
}

function pattern(breed,kind,x,y,z){
 const profile=breeds[breed];
 const signal=Math.sin(x*17+y*5+Math.sin(z*8)*.71)*Math.sin(z*5-y*9);
 const tint=profile.base.clone();
 if(breed==='cow'){
  if(kind==='head'){
   const blaze=.14+.47*smooth(-y,-.12,.8);
   const black=smooth(Math.abs(z)+.07*signal,blaze,blaze+.12)*smooth(y,-.54,-.24);
   tint.lerp(ink,Math.max(black,smooth(y,.69,.87)*smooth(Math.abs(z),.19,.32)));
  }else if(kind==='ear'||kind==='tail')tint.copy(ink);
  else if(kind==='body')tint.lerp(ink,smooth(y+.26*Math.sin(x*6+z*2)+.19*Math.cos(z*6-x*4)+.08*signal,-.06,.07));
  else if(kind==='leg')tint.lerp(ink,smooth(y,.15,.65)*.85);
 }
 if(breed==='tiger'){
  const phase=kind==='head'?z*17+y*3:kind==='tail'?y*7:x*14+y*5+z*2;
  tint.lerp(profile.marks,.74*smooth(Math.cos(phase+.55*signal),.23,.91));
  if(kind==='head')tint.lerp(cream,Math.max(smooth(-y,.34,.52),1-smooth(Math.abs(z),.09,.27)));
  if(kind==='body')tint.lerp(cream,smooth(-y,.37,.69));
  if(kind==='leg')tint.lerp(cream,smooth(-y,-.35,.25));
  if(kind==='muzzle')tint.copy(cream);
 }
 if(breed==='chubby')tint.lerp(profile.marks,.22+.14*signal).multiplyScalar(1.04+y*.1);
 return tint.multiplyScalar(1+.048*signal-.035*Math.cos(90*x+37*y+58*z));
}

function furShape(parent,breed,kind,size,position,count=0){
 const mesh=oval(parent,size,position,coatMaterial,36);
 const vertices=mesh.geometry.attributes.position;
 const colors=[];
 for(let i=0;i<vertices.count;i++){
  const c=pattern(breed,kind,vertices.getX(i),vertices.getY(i),vertices.getZ(i));
  colors.push(c.r,c.g,c.b);
 }
 mesh.geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 if(count){
  const positions=[],hues=[];
  for(let i=1;i<=count;i++){
   const y=2*seed(i*3)-1, angle=2*Math.PI*seed(i*3+1), r=Math.sqrt(1-y*y);
   const x=r*Math.cos(angle),z=r*Math.sin(angle);
   const length=.012+seed(i*3+2)*.029;
   const c=pattern(breed,kind,x,y,z).multiplyScalar(.82+seed(i*7)*.49);
   positions.push(x*.998,y*.998,z*.998,x*(1+length)-length*.5,y*(1+length)-length*.29,z*(1+length));
   hues.push(c.r,c.g,c.b,c.r,c.g,c.b);
  }
  const fine=new T.BufferGeometry();
  fine.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  fine.setAttribute('color',new T.Float32BufferAttribute(hues,3));
  mesh.add(new T.LineSegments(fine,new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.43,depthWrite:false})));
 }
 return mesh;
}

function ear(parent,breed,side){
 const ear=new T.Group();parent.add(ear);
 ear.position.set(-.075,.22,side*.203);
 ear.rotation.x=side*.19;ear.scale.set(.93,.85,.91);
 const outer=new T.Shape();
 outer.moveTo(-.13,0);outer.bezierCurveTo(-.14,.09,-.09,.24,-.026,.31);
 outer.bezierCurveTo(.015,.35,.042,.305,.07,.228);outer.quadraticCurveTo(.11,.13,.125,0);outer.closePath();
 const geometry=new T.ExtrudeGeometry(outer,{depth:.057,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.025,bevelThickness:.029,curveSegments:10});
 geometry.rotateY(Math.PI/2);
 const shell=new T.Mesh(geometry,matte(pattern(breed,'ear',0,0,side)));ear.add(shell);shell.castShadow=true;
 const lining=new T.Mesh(geometry,matte(breed==='chubby'?'#887572':'#a97a6d'));
 lining.scale.set(.22,.72,.67);lining.position.set(.064,.022,0);ear.add(lining);
 return ear;
}

function whiskers(head,side){
 const points=[];
 for(let row=0;row<5;row++){
  const y=-.13+(row-2)*.017;
  for(let segment=0;segment<6;segment++){
   for(const step of [segment,segment+1]){
    const t=step/6;
    points.push(.276+t*.082,y+t*(.06-row*.027)-t*t*.026,side*(.117+t*(.22+(row%2)*.035)));
   }
  }
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
 head.add(new T.LineSegments(geometry,new T.LineBasicMaterial({color:'#fff4dc',transparent:true,opacity:.72})));
}

function stripeTexture(){
 const canvas=document.createElement('canvas');canvas.width=128;canvas.height=64;
 const ctx=canvas.getContext('2d');ctx.fillStyle='#d38163';ctx.fillRect(0,0,128,64);
 ctx.fillStyle='#ead7b6';for(let x=0;x<128;x+=32)ctx.fillRect(x,0,13,64);
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
 return map;
}

function wardrobe(body,profile){
 const wardrobe={};
 for(const [id,shade,trim] of [['tank','#698e9f','#e3d2b6'],['hoodie','#7f916e','#dcc6a4'],['jersey','#ffffff','#dfc2a2']]){
  const group=new T.Group();body.add(group);group.visible=false;wardrobe[id]=group;
  const cloth=matte(shade);
  if(id==='jersey')cloth.map=stripeTexture();
  const [x,y,z]=profile.body;
  const fabric=oval(group,[x*.82,y*1.013,z*1.066],[-.04,.025,0],cloth,40);
  fabric.rotation.z=.012;
  const collar=new T.Mesh(new T.TorusGeometry(z*.64,.035,9,32),matte(trim));
  collar.rotation.y=Math.PI/2;collar.position.set(x*.59,.06,0);collar.scale.x=1.04;group.add(collar);
  if(id==='hoodie'){
   const hood=oval(group,[.18,.19,z*.75],[.42,.29,0],cloth);
   hood.rotation.z=-.58;
   for(const side of [-1,1])oval(group,[.016,.092,.016],[.53,.028,side*.18],matte(trim));
  }
  if(id!=='tank')for(const side of [-1,1]){
   const sleeve=oval(group,[.15,.15,.14],[.38,-.22,side*(z*.72)],cloth);
   sleeve.rotation.x=side*.29;
  }
 }
 return wardrobe;
}

function skin(parent,breed,kind,radii){
 const sides=12,count=radii.length,positions=new Float32Array(count*sides*3),indices=[],colors=[];
 for(let ring=0;ring<count;ring++)for(let i=0;i<sides;i++){
  const a=ring*sides+i,b=ring*sides+(i+1)%sides;
  if(ring<count-1)indices.push(a,b,a+sides,b,b+sides,a+sides);
  const theta=i*Math.PI*2/sides,t=ring/(count-1);
  const shade=pattern(breed,kind,Math.sin(theta),kind==='tail'?t*4:1-2*t,Math.cos(theta));
  colors.push(shade.r,shade.g,shade.b);
 }
 const geometry=new T.BufferGeometry();
 geometry.setIndex(indices);geometry.setAttribute('position',new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 const mesh=new T.Mesh(geometry,coatMaterial);mesh.castShadow=true;mesh.frustumCulled=false;parent.add(mesh);
 const axis=new T.Vector3(0,0,1),n=new T.Vector3(),p=new T.Vector3(),v=new T.Vector3();
 return points=>{
  for(let ring=0;ring<count;ring++){
   const center=points[ring];
   v.subVectors(points[Math.min(count-1,ring+1)],points[Math.max(0,ring-1)]).normalize();
   n.crossVectors(axis,v).normalize();p.crossVectors(v,n);
   for(let i=0;i<sides;i++){
    const theta=i*Math.PI*2/sides,f=Math.cos(theta)*radii[ring],g=Math.sin(theta)*radii[ring];
    geometry.attributes.position.setXYZ(ring*sides+i,center.x+n.x*f+p.x*g,center.y+n.y*f+p.y*g,center.z+n.z*f+p.z*g);
   }
  }
  geometry.attributes.position.needsUpdate=true;geometry.computeVertexNormals();
 };
}

function sculptFace(head,breed,size){
 const face=furShape(head,breed,'head',size,[0,0,0],370);
 const vertices=face.geometry.attributes.position;
 for(let i=0;i<vertices.count;i++){
  const x=vertices.getX(i),y=vertices.getY(i),z=vertices.getZ(i);
  if(x<=0)continue;
  const nose=.22*Math.exp(-10*(y+.37)**2-19*z*z);
  const cheeks=.08*Math.exp(-19*(y+.50)**2-14*(Math.abs(z)-.29)**2);
  vertices.setX(i,x+(nose+cheeks)*x);
 }
 vertices.needsUpdate=true;face.geometry.computeVertexNormals();
 const loader=new T.TextureLoader();
 const textures=['open','closed'].map(pose=>{
  const texture=loader.load('/pet-art/'+breed+'-face-'+pose+'.webp');
  texture.colorSpace=T.SRGBColorSpace;return texture;
 });
 const expression={value:0};
 const faceMaterial=coatMaterial.clone();face.material=faceMaterial;
 faceMaterial.userData.faceTextures=textures;
 faceMaterial.customProgramCacheKey=()=> 'pet-face-projection';
 faceMaterial.onBeforeCompile=shader=>{
  shader.uniforms.petOpen={value:textures[0]};
  shader.uniforms.petClosed={value:textures[1]};
  shader.uniforms.petExpression=expression;
  shader.vertexShader='varying vec3 vPetSkull;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvPetSkull = position;');
  shader.fragmentShader='varying vec3 vPetSkull;\nuniform sampler2D petOpen;\nuniform sampler2D petClosed;\nuniform float petExpression;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec2 portraitUV = vec2(.50 - vPetSkull.z * .432, .492 + vPetSkull.y * .346);
   vec3 portrait = mix(texture2D(petOpen, portraitUV).rgb, texture2D(petClosed, portraitUV).rgb, petExpression);
   float browEdge = smoothstep(.58, .95, vPetSkull.y) * smoothstep(.47, .88, abs(vPetSkull.z));
   float faceBlend = smoothstep(.16, .63, vPetSkull.x) * (1.0 - smoothstep(.93, 1.0, abs(vPetSkull.y))) * (1.0 - browEdge);
   diffuseColor.rgb = mix(diffuseColor.rgb, portrait, faceBlend);
  `);
 };
 return expression;
}

export function createCat(breed){
 const profile=breeds[breed],group=new T.Group(),body=new T.Group();
 group.add(body);
 furShape(body,breed,'body',profile.body,[0,0,0],1900);
 furShape(body,breed,'body',[.43,profile.body[1]*.98,profile.body[2]*.89],[-.43,-.028,0],720);
 const neck=furShape(body,breed,'body',[.31,.36,profile.body[2]*.79],[.48,.11,0],470);
 neck.rotation.z=-.32;
 const head=new T.Group();body.add(head);
 const expression=sculptFace(head,breed,profile.head);
 const ears=[ear(head,breed,-1),ear(head,breed,1)];
 for(const side of [-1,1])whiskers(head,side);
 const clothes=wardrobe(body,profile);
 const legs=[];
 for(const front of [true,false])for(const side of [-1,1]){
  const radii=front?[.139,.133,.112,.092,.073,.068,.065,.066,.062]:[.186,.169,.139,.104,.091,.071,.067,.068,.063];
  const bend=skin(group,breed,'leg',radii);
  const paw=furShape(group,breed,breed==='chubby'?'leg':'muzzle',[.136,.081,.096],[0,0,0]);
  legs.push({front,side,bend,paw,rings:radii.map(()=>new T.Vector3())});
 }
 const tailPoints=Array.from({length:17},()=>new T.Vector3());
 const tail=skin(body,breed,'tail',tailPoints.map((_,i)=>
  (breed==='chubby'?.103:breed==='cow'?.074:.084)*Math.sqrt(1-(i/16)**4)*.985+.003
 ));
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
 const base=.79+(profile.body[1]-.39)*.65;

 function pose({time=0,gait=0,stride=0,crouch=0,roll=0,headDown=0,swat=0,sleep=0,chew=0,look=0,jump=0}={}){
  body.position.set(0,base-crouch*.32+Math.sin(gait*2)*stride*.042+Math.sin(time*2.5)*.011,0);
  body.rotation.set(roll,0,jump*.14-headDown*.08);
  head.position.set(.66+headDown*.07,.25-headDown*.23+Math.sin(time*2.3)*.011,look*.032);
  head.rotation.set(0,look*.66,-headDown*.54+swat*.19+Math.sin(chew*28)*chew*.036);
  const blinkCycle=time%4.7,blink=blinkCycle<.18?1-Math.sin(blinkCycle/.18*Math.PI)*.96:1;
  expression.value=Math.max(1-blink,sleep,headDown*.98);
  ears.forEach((e,i)=>{e.rotation.z=Math.sin(time*(i?1.8:2.1))*.046-sleep*.07;});
  for(const {front,side,bend,paw,rings} of legs){
   const phase=gait+(front?0:Math.PI*.83)+(side===1?0:Math.PI);
   const x=front?.47:-.55,z=side*profile.body[2]*.68;
   const restingY=roll?.74:.083;
   const step=Math.sin(phase)*stride*.26;
   const lift=Math.max(0,Math.cos(phase))*stride*.21;
   const reaching=front&&side===1?swat:0;
   a.set(x,body.position.y-.14,z).sub(body.position).applyEuler(body.rotation).add(body.position);
   c.set(x+(front?.045:-.14)+step+reaching*.39,restingY+lift+reaching*.67+jump*.23,z+roll*side*.14);
   if(sleep)c.set(x+(front?.29:.32),.10,z*.68);
   b.copy(a).lerp(c,.53);b.x+=(front?-.098:.185)*(1-crouch*.35);b.z+=side*.022;
   for(let i=0;i<rings.length;i++){
    const t=i/(rings.length-1);
    rings[i].copy(a).multiplyScalar((1-t)**2).addScaledVector(b,2*t*(1-t)).addScaledVector(c,t*t);
   }
   bend(rings);
   paw.position.copy(c);paw.rotation.z=reaching*.36;
  }
  tailPoints.forEach((next,i)=>{
   const t=i/(tailPoints.length-1),wave=Math.sin(time*2.2-t*2.6)*.16*t;
   if(breed==='cow')next.set(-.68-.235*Math.sin(t*Math.PI*.8),.02+.30*t,.04+wave*.32);
   else next.set(-.67-profile.tail*t*(1-.19*sleep),.025+.48*Math.sin(t*2.05)*(1-sleep)+.11*t, wave+(sleep?.56*t:0));
  });
  tail(tailPoints);
 }
 return {group,pose,outfit(id){for(const [name,mesh] of Object.entries(clothes))mesh.visible=name===id;}};
}
