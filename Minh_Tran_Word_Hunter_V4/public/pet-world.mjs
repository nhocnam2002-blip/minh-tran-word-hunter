import * as T from './vendor/three/three.module.min.js';
import {createCat} from './pet-model.mjs?v=3';

const {clamp,lerp,damp}=T.MathUtils;
const ease=t=>t*t*(3-2*t);
const ramp=(value,start,end)=>ease(clamp((value-start)/(end-start),0,1));
const wave=t=>.5-.5*Math.cos(2*Math.PI*t);
const floorLevel=.026;
const point=(x,z,height=floorLevel)=>new T.Vector3(x,height,z);
const material=(color,roughness=.88)=>new T.MeshStandardMaterial({color,roughness});
const wall='#e1ebef';

function oval(parent,size,at,mat,segments=24){
 const object=new T.Mesh(new T.SphereGeometry(1,segments,Math.ceil(segments*.65)),mat);
 object.scale.set(...size);object.position.set(...at);
 object.castShadow=true;object.receiveShadow=true;parent.add(object);return object;
}

function cylinder(parent,top,bottom,height,at,mat){
 const object=new T.Mesh(new T.CylinderGeometry(top,bottom,height,32),mat);
 object.position.set(...at);object.castShadow=true;object.receiveShadow=true;parent.add(object);return object;
}

function arch(width,height,bottom=0){
 const path=new T.Shape();
 path.moveTo(-width,bottom);path.lineTo(width,bottom);path.lineTo(width,height*.46);
 path.bezierCurveTo(width,height*.79,width*.52,height,0,height);
 path.bezierCurveTo(-width*.52,height,-width,height*.79,-width,height*.46);
 path.closePath();return path;
}

function makeHouse(){
 const house=new T.Group();house.position.set(-1.37,floorLevel,-.77);
 const outer=arch(.82,1.48);
 outer.holes.push(arch(.64,1.21,.075));
 const fabric=material('#7193a2');
 const hull=new T.Mesh(new T.ExtrudeGeometry(outer,{depth:1.68,bevelEnabled:true,bevelThickness:.045,bevelSize:.042,bevelSegments:5,curveSegments:28}),fabric);
 hull.position.z=-.98;hull.castShadow=true;hull.receiveShadow=true;house.add(hull);
 const inner=new T.Mesh(new T.ShapeGeometry(arch(.79,1.42)),new T.MeshStandardMaterial({color:'#4b6872',side:T.DoubleSide,roughness:1}));
 inner.position.z=-.97;house.add(inner);
 const rim=arch(.784,1.407,.018);rim.holes.push(arch(.65,1.22,.067));
 const trim=new T.Mesh(new T.ExtrudeGeometry(rim,{depth:.055,bevelEnabled:true,bevelThickness:.024,bevelSize:.025,bevelSegments:4}),material('#ecdec8'));
 trim.position.z=.71;house.add(trim);
 oval(house,[.63,.093,.83],[0,.104,-.105],material('#d3ae8c'),36).userData.bedding=true;
 for(const side of [-1,1]){
  const ear=new T.Shape();
  ear.moveTo(-.22,0);ear.quadraticCurveTo(-.18,.17,.10,.39);
  ear.bezierCurveTo(.21,.46,.22,.16,.18,-.07);ear.closePath();
  const flap=new T.Mesh(new T.ExtrudeGeometry(ear,{depth:.115,bevelSize:.035,bevelThickness:.052,bevelSegments:5,curveSegments:15}),fabric);
  flap.position.set(side*.439,1.202,.3);flap.scale.x=side;flap.castShadow=true;house.add(flap);
 }
 return house;
}

function makeScratch(){
 const group=new T.Group();group.position.set(1.62,floorLevel,-.83);
 const wood=material('#9b7459'), rope=material('#d7bd91');
 cylinder(group,.43,.47,.11,[0,.055,0],wood);
 cylinder(group,.12,.15,.82,[0,.46,0],rope);
 const helix=[];
 for(let i=0;i<=400;i++){
  const t=i/400,angle=t*42*Math.PI,radius=.15-t*.026;
  helix.push(new T.Vector3(Math.cos(angle)*radius,.125+t*.711,Math.sin(angle)*radius));
 }
 group.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(helix),420,.016,7),rope));
 cylinder(group,.38,.33,.12,[0,.9,0],wood);
 oval(group,[.34,.048,.34],[0,.97,0],rope);
 return group;
}

function toyAssets(scene){
 const ball=new T.Group(),mouse=new T.Group(),wand=new T.Group(),food=new T.Group();
 oval(ball,[.155,.155,.155],[0,0,0],material('#d47c63'),32);
 const stripe=new T.Mesh(new T.TorusGeometry(.146,.012,9,40),material('#f5ddb4'));
 stripe.rotation.x=.55;ball.add(stripe);
 const mouseFur=material('#938780'),rose=material('#d59a8a');
 oval(mouse,[.163,.093,.094],[0,.083,0],mouseFur);
 oval(mouse,[.107,.070,.068],[.117,.068,0],mouseFur);
 for(const side of [-1,1]){
  oval(mouse,[.052,.045,.022],[.073,.143,side*.057],rose);
  oval(mouse,[.012,.013,.013],[.165,.093,side*.043],material('#302926'));
 }
 oval(mouse,[.02,.015,.02],[.222,.05,0],rose);
 const tail=new T.CatmullRomCurve3([new T.Vector3(-.11,.07,0),new T.Vector3(-.22,.044,.048),new T.Vector3(-.33,.028,.13),new T.Vector3(-.42,.025,.071)]);
 mouse.add(new T.Mesh(new T.TubeGeometry(tail,16,.013,6,false),rose));
 const handle=cylinder(wand,.027,.018,1.02,[.41,1.14,0],material('#aa744a'));
 handle.rotation.z=-.97;
 const grip=cylinder(wand,.044,.036,.23,[.738,1.375,0],material('#526b76'));grip.rotation.z=handle.rotation.z;
 const cordPath=new T.CatmullRomCurve3([new T.Vector3(-.012,.85,0),new T.Vector3(-.045,.54,0),new T.Vector3(0,0,0)]);
 wand.add(new T.Mesh(new T.TubeGeometry(cordPath,16,.006,6),material('#6c5b51')));
 const feathers=new T.Group();wand.add(feathers);
 for(let i=-1;i<=1;i++){
  const plume=oval(feathers,[.043,.124,.023],[i*.033,-.034,i*.035],material(['#e1af76','#b86654','#6897a2'][i+1]));
  plume.rotation.z=i*.52-.13;plume.rotation.x=i*.31;
 }
 oval(feathers,[.037,.04,.037],[0,.064,0],material('#a16a41'));
 const bowl=material('#7c9b9d');
 cylinder(food,.21,.167,.074,[0,.04,0],bowl);
 const lip=new T.Mesh(new T.TorusGeometry(.202,.022,10,30),bowl);
 lip.rotation.x=-Math.PI/2;lip.position.y=.084;food.add(lip);
 const meal=new T.Group();food.add(meal);
 const foods={kibble:'#9d683e',jerky:'#dbaf72',soup:'#efcd8b',pate:'#ce8770',shrimp:'#e78c69'};
 for(const [id,shade] of Object.entries(foods)){
  const servings=new T.Group();servings.name=id;meal.add(servings);
  const filling=material(shade);
  if(id==='soup'||id==='pate')oval(servings,[.17,.027,.17],[0,.081,0],filling);
  else for(let i=0;i<8;i++){
   const angle=i*2.4,d=.04+(i%4)*.029;
   const piece=oval(servings,id==='kibble'?[.035,.031,.035]:[.066,.025,.026],[Math.cos(angle)*d,.085+(i%3)*.018,Math.sin(angle)*d],filling,12);
   piece.rotation.y=angle;
  }
 }
 const objects={ball,mouse,wand,food};
 for(const object of Object.values(objects)){object.visible=false;scene.add(object);}
 return {objects,meal,feathers};
}

// A small studio environment gives the eyes and damp nose highlights even when the camera orbits.
function studioEnvironment(){
 const canvas=document.createElement('canvas');canvas.width=256;canvas.height=128;
 const ctx=canvas.getContext('2d');
 const gradient=ctx.createLinearGradient(0,0,0,128);
 gradient.addColorStop(0,'#b2c4d8');gradient.addColorStop(.55,'#75858c');gradient.addColorStop(1,'#59554e');
 ctx.fillStyle=gradient;ctx.fillRect(0,0,256,128);
 ctx.fillStyle='#fff9ef';ctx.fillRect(122,23,38,28);ctx.fillRect(158,23,10,28);
 ctx.fillStyle='#dfeaff';ctx.fillRect(206,46,17,16);ctx.fillRect(44,29,26,30);
 const map=new T.CanvasTexture(canvas);
 map.mapping=T.EquirectangularReflectionMapping;map.colorSpace=T.SRGBColorSpace;
 return map;
}

function addStudio(scene,mobile){
 scene.fog=new T.Fog(wall,7.4,17);
 scene.environment=studioEnvironment();
 const ambient=new T.HemisphereLight('#faf8f6','#afa499',1.03);
 const key=new T.DirectionalLight('#fff2dc',2.07);
 key.position.set(3.1,6.2,3.4);key.castShadow=true;
 key.shadow.mapSize.setScalar(mobile?512:1024);
 Object.assign(key.shadow.camera,{left:-3.25,right:3.25,top:3.25,bottom:-3.25,near:.3,far:14});
 key.shadow.camera.updateProjectionMatrix();
 key.shadow.bias=-.00018;key.shadow.normalBias=.012;
 const rim=new T.DirectionalLight('#e6f3ff',1.36);rim.position.set(-3.1,3.4,-3.8);
 const fill=new T.DirectionalLight('#e9f3ff',.58);fill.position.set(-4,2.4,3);
 scene.add(ambient,key,rim,fill);
 const floor=new T.Mesh(new T.PlaneGeometry(50,50),material('#e8ebea'));
 floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
 const rug=cylinder(scene,2.69,2.7,floorLevel,[0,floorLevel/2,.15],material('#acc4ca'));
 rug.scale.z=.72;
 const edge=new T.Mesh(new T.TorusGeometry(2.6,.011,8,130),material('#e6e6de'));
 edge.rotation.x=-Math.PI/2;edge.position.set(0,floorLevel,.15);edge.scale.y=.72;scene.add(edge);
 const mat=new T.MeshBasicMaterial({color:'#3d3028',transparent:true,depthWrite:false});
 const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=96;
 const ctx=shadowCanvas.getContext('2d'),gradient=ctx.createRadialGradient(48,48,0,48,48,48);
 gradient.addColorStop(0,'rgba(255,255,255,.95)');gradient.addColorStop(.47,'rgba(255,255,255,.65)');gradient.addColorStop(1,'rgba(255,255,255,0)');
 ctx.fillStyle=gradient;ctx.fillRect(0,0,96,96);mat.map=new T.CanvasTexture(shadowCanvas);
 const geometry=new T.PlaneGeometry(1,1);
 function contact(parent,x,z,width,depth,opacity){
  const shade=new T.Mesh(geometry,mat.clone());shade.rotation.x=-Math.PI/2;
  shade.raycast=()=>{};
  shade.position.set(x,.001,z);shade.scale.set(width,depth,1);shade.material.opacity=opacity;
  parent.add(shade);return shade;
 }
 return {key,contact};
}

const toyNames=['wand','mouse','ball'];
const v3=T.Vector3;
const forwardYaw=(from,to)=>Math.atan2(from.z-to.z,to.x-from.x);
const shortestAngle=theta=>Math.atan2(Math.sin(theta),Math.cos(theta));
const cameraStart={angle:.145,pitch:.275,zoom:1};

export function mountPetWorld(host,{onPet=()=>{},onDrink=()=>{},onBehavior=()=>{}}={}){
 const mobile=matchMedia('(max-width: 700px), (pointer: coarse)').matches;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'});
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,mobile?1.55:1.9));
 renderer.shadowMap.enabled=true;
 renderer.shadowMap.type=T.PCFSoftShadowMap;
 renderer.setClearColor(wall);
 renderer.toneMapping=T.ACESFilmicToneMapping;
 renderer.toneMappingExposure=1.02;
 const canvas=renderer.domElement;
 canvas.setAttribute('aria-hidden','true');
 host.append(canvas);
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(33,1,.065,37);
 const {key,contact}=addStudio(scene,mobile);
 const house=makeHouse(),scratch=makeScratch(),water=new T.Group();
 water.position.copy(point(1.82,.64));scene.add(house,scratch,water);
 cylinder(water,.201,.179,.103,[0,.053,0],material('#7195a3'));
 const waterSurface=oval(water,[.179,.012,.179],[0,.107,0],material('#a1c8cf',.18));
 const rim=new T.Mesh(new T.TorusGeometry(.197,.012,8,44),material('#eee4d5'));
 rim.rotation.x=-Math.PI/2;rim.position.y=.105;water.add(rim);
 contact(house,0,.05,2.38,2.31,.33);
 contact(scratch,0,0,1.34,1.32,.33);
 contact(water,0,0,.63,.59,.32);
 const {objects,meal,feathers}=toyAssets(scene);
 contact(objects.food,0,0,.59,.54,.34);
 const catShadow=contact(scene,0,0,1.66,.75,.31);
 const feet=['foreLeft3','foreRight3','hindLeft3','hindRight3'].map(name=>({
  name,shadow:contact(scene,0,0,.35,.26,.46)
 }));
 const toyShadow=contact(scene,0,0,.46,.36,.27);
 toyShadow.visible=false;
 const door=point(house.position.x,.88);
 const bed=point(house.position.x,-.785,.185);
 const anchor=point(.075,.79);
 const view={...cameraStart},aim=new v3(),target=new v3(0,.616,.15);
 let mood='relaxed',rumbleIn=1,currentPreview=null;
 // Short low, irregular pulses. Browser audio is only unlocked by a user gesture.
 let audio;
 function rumble(){
  if(audio?.state!=='running')return;
  for(const delay of [0,.24,.39]){
   const osc=audio.createOscillator(),gain=audio.createGain(),at=audio.currentTime+delay;
   osc.type='triangle';
   osc.frequency.setValueAtTime(132+Math.random()*32,at);
   osc.frequency.exponentialRampToValueAtTime(64,at+.22);
   gain.gain.setValueAtTime(0,at);
   gain.gain.linearRampToValueAtTime(.055,at+.05);
   gain.gain.linearRampToValueAtTime(0,at+.24);
   osc.connect(gain).connect(audio.destination);
   osc.start(at);osc.stop(at+.25);
  }
 }
 let cat,id,hungry=false,rest='idle',behavior='',action=null,afterExit=null;
 let active=false,visible=false,disposed=false,contextLost=false;
 let frame=0,lastTime=0,clock=.5,gait=0,idle=0,idleSequence=0,look=0;
 let highDetail=false,hasHouse=false,hasScratch=false,slowFrames=0;
 function setBehavior(name){
  if(behavior===name)return;
  behavior=name;
  host.dataset.petBehavior=name;onBehavior(name);
 }

 function setDetail(){
  const high=(!mobile&&canvas.width>=500&&slowFrames<6)||view.zoom>=1.4;
  if(high===highDetail)return;
  highDetail=high;cat?.setLOD(highDetail);
 }
 function resize(){
  const {clientWidth:w,clientHeight:h}=host;
  if(!w||!h)return;
  renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();setDetail();
 }
 const resizeObserver=new ResizeObserver(resize);resizeObserver.observe(host);
 const viewportObserver=new IntersectionObserver(entries=>{
  visible=entries[0].isIntersecting;
  if(!visible)lastTime=0;
  schedule();
 });viewportObserver.observe(host);
 // Cut away foreground furniture if the orbit crosses behind it.
 const line=new T.Ray(),chest=new v3(),hit=new v3();
 const houseBounds=new T.Box3(new v3(-2.23,0,-1.77),new v3(-.51,1.43,.06));
 const scratchBounds=new T.Box3(new v3(1.23,0,-1.21),new v3(2.01,1.02,-.45));
 function occluded(bounds){
  return line.intersectBox(bounds,hit)!==null&&
   hit.distanceToSquared(camera.position)<chest.distanceToSquared(camera.position);
 }
 function cameraView(dt){
  if(!cat)return;
  const position=cat.group.position;
  const atBed=rest==='sleep'||action?.type==='house'||action?.type==='wake';
  const factor=ramp(view.zoom,1,1.65);
  const focus=atBed?.87:lerp(hasHouse?.21:.43,.97,factor);
  aim.set(position.x*focus,lerp(.61,.59,focus),lerp(.14,position.z,focus));
  if(rest==='sleep'||rest==='lie')aim.y-=.24*focus;
  else if(action?.type==='feed'||action?.type==='drink')aim.y-=.18*focus;
  if(action?.type==='jump')aim.y+=Math.max(0,position.y-floorLevel)*.67;
  target.lerp(aim,1-Math.exp(-dt*8));
  const scale=(hasHouse?2.32:2.05)/Math.tan(camera.fov*Math.PI/360)/Math.min(camera.aspect,1.22);
  const distance=scale/(view.zoom*(atBed?1.13:1));
  camera.position.set(Math.sin(view.angle)*Math.cos(view.pitch),Math.sin(view.pitch),Math.cos(view.angle)*Math.cos(view.pitch));
  camera.position.multiplyScalar(distance).add(target);camera.lookAt(target);camera.updateMatrixWorld();
  chest.copy(position);chest.y+=.47;
  line.origin.copy(camera.position);
  line.direction.subVectors(chest,camera.position).normalize();
  scratch.visible=hasScratch&&!occluded(scratchBounds);
  const inDoor=position.z<.42&&position.x<-.83;
  const cutaway=inDoor?view.pitch>1.02||Math.abs(view.angle)>.8:occluded(houseBounds);
  house.visible=hasHouse&&(inDoor||!cutaway);
  for(const part of house.children)part.visible=!cutaway||!!part.userData.bedding;
 }

 function clearToys(){
  for(const prop of Object.values(objects))prop.visible=false;
  toyShadow.visible=false;
 }
 function update({breed,outfit,room,mood:nextMood,preview=null}){
  const needsFood=nextMood==='hungry';
  if(nextMood!==mood||breed!==id){idle=0;rumbleIn=1;idleSequence=0;}
  mood=nextMood;
  if(id!==breed){
   // State is held by the student service. Retain only the active GPU rig.
   cat?.dispose();
   cat=createCat(breed);scene.add(cat.group);cat.setLOD(highDetail);
   for(const foot of feet)foot.bone=cat.group.getObjectByName(foot.name);
   cat.group.scale.setScalar(.72);
   cat.group.position.copy(anchor);cat.group.rotation.y=-.81;
   action=null;afterExit=null;rest='idle';id=breed;idle=0;look=-.16;
   clearToys();
  }
  cat.outfit(outfit);
  // A full hunger interval can pass while the room is offscreen. Do not
  // resume a stale meal, toy, or nap over the newly hungry state.
  if((needsFood&&!hungry)||preview!==currentPreview){
   action=null;afterExit=null;rest='idle';idle=0;clearToys();
   cat.group.position.copy(anchor);cat.group.rotation.y=-.81;
  }
  currentPreview=preview;
  hungry=needsFood;hasHouse=!!room.house;hasScratch=!!room.scratch;
  if(!hasHouse&&(rest==='sleep'||action?.type==='house'||action?.type==='wake')){
   action=null;rest='idle';cat.group.position.copy(door);
   const next=afterExit;afterExit=null;
   if(next)begin(...next);
  }
  if(!hasScratch&&action?.type==='scratch')action=null;
  const current=action?.type??(hungry&&rest==='idle'?'hungry':rest);
  if(current===behavior)onBehavior(current);
  else setBehavior(current);
  schedule();
 }

 // Keep entrances clear. A cat coming out of the bed finishes crossing the doorway
 // before following its next command, even when that command comes from the inventory.
 function begin(type,item='',destination){
  if(!cat)return;
  if((type==='house'&&!hasHouse)||(type==='scratch'&&!hasScratch))return;
  const inBed=rest==='sleep'||(action?.type==='house'&&cat.group.position.z<.45);
  if(rest==='sleep'||action?.type==='house'||action?.type==='wake'){
   afterExit=['house','wake'].includes(type)?null:[type,item,destination];
   if(action?.type==='wake')return;
   if(inBed)type='wake';
   else afterExit=null;
  }
  clearToys();
  if(!inBed)cat.group.position.y=floorLevel;
  const start=cat.group.position.clone();
  const end=destination?.clone()||start.clone();
  let duration=1.24;
  if(type==='walk'||type==='run')duration=0;
  if(type==='jump')duration=.96;
  if(type==='sit'||type==='lie')duration=.8;
  if(type==='groom')duration=3.6;
  if(type==='feed'||type==='drink'){
   const bowl=type==='feed'?objects.food:water;
   if(type==='feed'){
    bowl.visible=true;bowl.position.copy(point(.90,.90));
    for(const serving of meal.children)serving.visible=serving.name===item;
    meal.scale.setScalar(1);
   }
   end.copy(bowl.position);end.x-=1.12*cat.group.scale.x;
   duration=type==='feed'?2.6:2.14;
  }
  if(toyNames.includes(type)){
   end.copy(point(-.58,1.04));
   objects[type].visible=true;toyShadow.visible=true;
   duration=type==='wand'?3.42:2.84;
  }
  if(type==='scratch'){end.copy(point(.755,-.45));duration=2.14;}
  if(type==='house'){end.copy(door);duration=2.18;}
  if(type==='wake'){if(inBed)end.copy(door);duration=.29;}
  let approach=0;
  if(end.distanceTo(start)>.035){
   const pace={energetic:1.22,relaxed:1,tired:.67,exhausted:.39,hungry:.3}[mood];
   const speed=(type==='run'?2.20:1.28)*pace;
   approach=.17+start.distanceTo(end)/speed;
  }
  action={type,start,end,elapsed:0,approach,duration};
  rest='idle';idle=0;setBehavior(type);schedule();
 }
 function face(yaw,dt){
  const rotation=cat.group.rotation;
  rotation.y+=shortestAngle(yaw-rotation.y)*(1-Math.exp(-dt*15));
 }

 // Advance the step cycle by actual floor distance so accelerating, stopping,
 // and changing frame rate do not cause a free-running trot in place.
 function travel(from,to,t,dt,posture,run=false){
  const position=cat.group.position;
  const beforeX=position.x,beforeZ=position.z;
  position.lerpVectors(from,to,t);
  const step=Math.hypot(position.x-beforeX,position.z-beforeZ);
  gait+=2*Math.PI*step/((run?1.80:1.18)*cat.group.scale.x);
  posture.stride=clamp(step/(dt*(run?1.84:1.03)),0,1);
  posture.run=run?posture.stride:0;
  if(from.distanceToSquared(to)>.001)face(forwardYaw(from,to),dt);
 }

 function chase(move,t,dt,posture){
  const {end,type}=move;
  const toy=objects[type];
  const engaged=move.elapsed>=move.approach;
  const scale=cat.group.scale.x;
  if(engaged)face(0,dt);
  if(type==='wand'){
   const beat=t*2*Math.PI*2.25;
   const leap=Math.max(0,Math.sin(beat-.35));
   const lift=leap**2*(1-ramp(t,.83,.98));
   const bounce=reduced.matches?0:.23*lift;
   if(engaged){
    cat.group.position.y=floorLevel+bounce;
    posture.swat=lift;posture.jump=lift*.48;
    posture.look=-.22+.13*Math.sin(beat);
   }
   toy.position.copy(end);
   toy.position.x+=.899+.095*Math.cos(beat);
   toy.position.z+=.182+Math.sin(beat*1.7)*.06;
   toy.position.y+=.32+lift*.211+bounce;
   toy.rotation.z=.12*Math.sin(beat);
   feathers.rotation.set(.55*Math.sin(beat),beat,.28*Math.cos(beat));
  }else{
   const swipe=ramp(t,.06,.18)*(1-ramp(t,.19,.31));
   const hit=clamp((t-.164)/.836,0,1);
   const roll=1-(1-hit)**2;
   const distance=1.31*roll;
   toy.position.copy(end);
   toy.position.x+=scale*(type==='ball'?1.067:.949)+distance;
   toy.position.z+=.165+.08*roll;
   if(type==='ball'){
    toy.position.y+=.155+.057*Math.sin(hit*Math.PI*3)**2*(1-hit);
    toy.rotation.z=-distance/.155;
   }else{
    toy.position.z+=.167*Math.sin(hit*12);
    toy.rotation.y=-.57*Math.cos(hit*12);
   }
   if(engaged){
    const progress=ramp(t,.26,.96);
    const finish=point(end.x+1.35,end.z+.09);
    travel(end,finish,progress,dt,posture,true);
    posture.swat=(type==='ball'?.387:.255)*swipe;
    posture.crouch=.36*swipe+.25*ramp(t,.81,.97);
    posture.look=(cat.group.position.z-toy.position.z)*.53;
    posture.headDown=.23;
   }
  }
  toyShadow.position.set(toy.position.x,floorLevel+.002,toy.position.z);
  toyShadow.material.opacity=type==='wand'?.085:.23;
 }

 function perform(move,dt,posture){
  move.elapsed+=dt;
  const {type,start,end,approach,duration}=move;
  const approaching=move.elapsed<approach;
  const t=duration?clamp((move.elapsed-approach)/duration,0,1):1;
  const position=cat.group.position;
  if(approaching||type==='run'||type==='walk'){
   travel(start,end,approach?ease(Math.min(move.elapsed/approach,1)):1,dt,posture,type==='run');
   if(type==='wake'){
    posture.crouch=.78*(1-ramp(position.z,.09,.84));
    posture.headDown=.39*posture.crouch;
   }
   // Turn back towards the room as the last stride slows, so the
   // next idle expression stays visible after running to either side.
   if((type==='walk'||type==='run')&&approach){
    const turn=ramp(move.elapsed/approach,.67,1);
    const yaw=end.x<0?-.99:-Math.PI+.99;
    cat.group.rotation.y+=shortestAngle(yaw-cat.group.rotation.y)*turn;
   }
   if(approaching){
    if(toyNames.includes(type))chase(move,0,dt,posture);
    return;
   }
  }
  if(toyNames.includes(type)){
   chase(move,t,dt,posture);
  }else if(type==='jump'){
   // The hind legs load up, then the centre of mass follows a ballistic arc.
   const phase=clamp((t-.19)/.60,0,1),arc=4*phase*(1-phase);
   const weight=id==='chubby'?1.22:id==='tiger'?.94:1;
   const height=reduced.matches?.075:.57/weight;
   position.y=floorLevel+arc*height;
   posture.crouch=.71*ramp(t,0,.14)*(1-ramp(t,.14,.25));
   posture.jump=arc;
   posture.landing=Math.min(1,.84*weight)*ramp(t,.735,.805)*(1-ramp(t,.808,1));
  }else if(type==='house'){
   if(t<.16)face(Math.PI/2,dt);
   else if(t<.75)travel(door,bed,ramp(t,.16,.75),dt,posture);
   else{
    position.copy(bed);
    face(-Math.PI/2,dt);
    posture.sleep=ramp(t,.81,1);
   }
   posture.crouch=.64*ramp(t,.15,.38)+.36*ramp(t,.72,.97);
   posture.headDown=.4*posture.crouch;
  }else if(type==='feed'||type==='drink'){
   position.copy(end);face(0,dt);
   const dip=ramp(t,.04,.23)*(1-ramp(t,.81,1));
   const lick=wave((t-.19)*(type==='drink'?9:7));
   posture.crouch=.15*dip;posture.headDown=dip*(.967+.033*lick);posture.chew=lick*dip;
   if(type==='feed')meal.scale.setScalar(1-.97*ramp(t,.25,.85));
   else waterSurface.scale.y=.012+posture.chew*.006;
  }else if(type==='scratch'){
   position.copy(end);
   face(forwardYaw(end,scratch.position)+.12,dt);
   const reach=ramp(t,.05,.22)*(1-ramp(t,.82,1));
   posture.swat=(.78+.22*wave(t*6))*reach;
  }else if(type==='pet'||type==='equip'){
   posture.pet=wave(t);posture.look=-.42*wave(t);
  }else if(type==='groom'){
   posture.sit=ramp(t,0,.14)*(1-ramp(t,.89,1));
   posture.groom=ramp(t,.099,.21)*(1-ramp(t,.8,.94));
  }else if(type==='lie')posture.crouch=ease(t);
  else if(type==='sit')posture.sit=ease(t);

  if(t<1)return;
  rest=type==='house'?'sleep':hungry?'idle':['sit','lie'].includes(type)?type:'idle';
  action=null;idle=0;clearToys();
  position.y=rest==='sleep'?bed.y:floorLevel;
  if(afterExit){
   const next=afterExit;afterExit=null;begin(...next);
  }else setBehavior(hungry&&rest==='idle'?'hungry':rest);
 }

 function animate(dt){
  clock+=dt;
  const posture={time:clock,mood};
  if(hungry&&rest==='idle'&&!action&&(rumbleIn-=dt)<=0){rumble();rumbleIn=16;}
  if(action)perform(action,dt,posture);
  else{
   idle+=dt;
   if(mood==='tired'&&rest!=='sleep'&&!reduced.matches)
    posture.yawn=Math.sin(Math.PI*clamp((idle-4)/2.2,0,1))**2;
   if(rest==='sleep')Object.assign(posture,{crouch:1,sleep:1,headDown:.4});
   else if(rest==='lie')posture.crouch=1;
   else if(rest==='sit')posture.sit=1;
   else if(hungry){
    posture.crouch=.94;
    posture.roll=Math.PI*.84*(reduced.matches?1:ramp(idle,.12,1.08));
   }
   if(!hungry&&rest!=='sleep'&&!reduced.matches&&idle>({energetic:4,relaxed:13,tired:18,exhausted:rest==='lie'?27:3}[mood])){
    const n=idleSequence++%4;
    if(mood==='energetic'){
     if(n%2)begin('jump');
     else begin('run','',point(cat.group.position.x<0?.91:-.91,1.03));
    }else if(mood==='exhausted')begin(rest==='lie'?'sit':'lie');
    else if(n===1)begin('groom');
    else if(n===0)begin('sit');
    else begin('walk','',n===2?point(-.88,1.16):anchor);
   }
  }
  const gaze=!action&&rest!=='sleep'&&!reduced.matches?
   -.17+.17*Math.sin(clock*.38)+.07*Math.cos(clock*1.2):0;
  look=damp(look,gaze,5,dt);
  posture.look??=look;
  posture.gait=gait;
  cat.pose(posture);
  const position=cat.group.position;
  const elevation=Math.max(0,position.y-floorLevel);
  catShadow.position.set(position.x,floorLevel+.002,position.z);
  catShadow.rotation.set(-Math.PI/2,cat.group.rotation.y,0,'YXZ');
  catShadow.material.opacity=.31/(1+elevation*7);
  for(const {shadow,bone} of feet){
   shadow.visible=!!bone;
   if(!bone)continue;
   bone.getWorldPosition(shadow.position);
   const clearance=shadow.position.y-floorLevel;
   shadow.material.opacity=.45*(1-ramp(clearance,.054,.22));
   shadow.position.y=floorLevel+.003;
   shadow.rotation.copy(catShadow.rotation);
  }
 }

 function schedule(){
  if(active&&visible&&!document.hidden&&!disposed&&!contextLost&&!frame)frame=requestAnimationFrame(tick);
 }
 function tick(ms){
  frame=0;
  if(disposed||!active||!visible||document.hidden||contextLost||!host.isConnected){
   lastTime=0;return;
  }
  const elapsed=lastTime?(ms-lastTime)/1000:1/60;
  const fps=action||pointers.size?60:reduced.matches?15:30;
  if(elapsed<1/fps-.0015&&lastTime){schedule();return;}
  if(!reduced.matches&&view.zoom<1.4&&slowFrames<6){
   slowFrames=elapsed>.067?slowFrames+1:Math.max(0,slowFrames-1);
   if(slowFrames===6)setDetail();
  }
  const dt=Math.min(.12,elapsed);
  lastTime=ms;
  if(cat)animate(dt);
  cameraView(dt);renderer.render(scene,camera);schedule();
 }

 const ray=new T.Raycaster(),groundPlane=new T.Plane(new v3(0,1,0),-floorLevel);
 const worldPoint=new v3(),mouse=new T.Vector2();
 const bounds=new T.Box3(new v3(-.81,0,-.4),new v3(1.08,1.63,.4));
 const localRay=new T.Ray(),inverse=new T.Matrix4();
 function select(e){
  if(!cat)return;
  const rect=canvas.getBoundingClientRect();
  mouse.set((e.clientX-rect.left)*2/rect.width-1,1-(e.clientY-rect.top)*2/rect.height);
  ray.setFromCamera(mouse,camera);
  // Test the cat in local coordinates instead of raycasting through thousands of strands.
  inverse.copy(cat.group.matrixWorld).invert();
  localRay.copy(ray.ray).applyMatrix4(inverse);
  bounds.max.y=rest==='sleep'||rest==='lie'||hungry?.88:1.63;
  if(localRay.intersectsBox(bounds)){onPet();return;}
  if(house.visible&&ray.intersectObject(house,true).length){begin('house');return;}
  if(scratch.visible&&ray.intersectObject(scratch,true).length){begin('scratch');return;}
  if(ray.intersectObject(water,true).length){onDrink();return;}
  if(ray.ray.intersectPlane(groundPlane,worldPoint)){
   const x=clamp(worldPoint.x,-1.57,1.12);
   const z=clamp(worldPoint.z,x<-.45&&hasHouse?.79:.43,1.43);
   begin('walk','',point(x,z));
  }
 }

 const pointers=new Map(),listeners=new AbortController();
 function listen(target,event,callback,options={}){
  target.addEventListener(event,callback,{...options,signal:listeners.signal});
 }
 function enableAudio(){
  if(!window.AudioContext)return;
  try{
   audio??=new AudioContext();
   if(audio.state==='suspended')audio.resume().catch(()=>{});
  }catch{/* Audio may be disabled by browser policy. */}
 }
 listen(host,'pointerdown',enableAudio);
 function zoomBy(factor){
  view.zoom=clamp(view.zoom*factor,.86,2.68);setDetail();schedule();
 }
 function pinchDistance(){
  const [a,b]=pointers.values();
  return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
 }
 listen(canvas,'pointerdown',e=>{
  if(e.button!==0)return;
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,moved:false});
  if(pointers.size>1)for(const p of pointers.values())p.moved=true;
 });
 listen(canvas,'pointermove',e=>{
  const p=pointers.get(e.pointerId);
  if(!p)return;
  const dx=e.clientX-p.x,dy=e.clientY-p.y;
  if(!p.moved&&Math.hypot(dx,dy)<6)return;
  const pinch=pointers.size===2?pinchDistance():0;
  p.x=e.clientX;p.y=e.clientY;p.moved=true;
  if(pinch)zoomBy(pinchDistance()/pinch);
  else if(pointers.size===1){
   view.angle=shortestAngle(view.angle-dx*.009);
   view.pitch=clamp(view.pitch+dy*.006,.034,Math.PI/2-.001);
   schedule();
  }
  idle=0;
 });
 listen(canvas,'pointercancel',e=>pointers.delete(e.pointerId));
 listen(canvas,'lostpointercapture',e=>pointers.delete(e.pointerId));
 listen(canvas,'pointerup',e=>{
  const p=pointers.get(e.pointerId);
  pointers.delete(e.pointerId);
  if(p&&!p.moved)select(e);
 });
 listen(canvas,'wheel',e=>{
  if(!e.ctrlKey)return;
  e.preventDefault();
  const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1);
  zoomBy(Math.exp(-clamp(delta*.002,-.34,.34)));
 },{passive:false});
 listen(document,'visibilitychange',()=>{lastTime=0;schedule();});
 listen(canvas,'webglcontextlost',e=>{e.preventDefault();contextLost=true;host.dataset.worldLost='true';});
 listen(canvas,'webglcontextrestored',()=>{contextLost=false;delete host.dataset.worldLost;lastTime=0;schedule();});

 resize();
 return {
  update,enableAudio,
  active(value){active=value;lastTime=0;schedule();},
  interact(kind,id){
   if(disposed||!cat)return;
   if(kind==='play')begin(id);
   else if(kind==='run')begin('run','',point(cat.group.position.x<0?1.16:-1.46,1.03));
   else if(kind==='zoomIn'||kind==='zoomOut')zoomBy(kind==='zoomIn'?1.25:.8);
   else if(kind==='reset'){Object.assign(view,cameraStart);setDetail();schedule();}
   else if(['jump','feed','drink','equip','pet','groom','lie','sit','wake'].includes(kind))begin(kind,id);
  },
  dispose(){
   if(disposed)return;
   disposed=true;cancelAnimationFrame(frame);
   resizeObserver.disconnect();viewportObserver.disconnect();listeners.abort();audio?.close().catch(()=>{});
   cat?.dispose();
   const geometries=new Set(),materials=new Set(),textures=new Set([scene.environment]);
   scene.traverse(object=>{
    if(object.geometry)geometries.add(object.geometry);
    if(object.material)materials.add(object.material);
   });
   for(const geometry of geometries)geometry.dispose();
   for(const mat of materials){
    if(mat.map)textures.add(mat.map);
    mat.dispose();
   }
   for(const texture of textures)texture.dispose();
   key.shadow.dispose();renderer.dispose();renderer.forceContextLoss();canvas.remove();
  }
 };
}
