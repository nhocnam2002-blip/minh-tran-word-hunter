import * as T from './vendor/three/three.module.min.js';
import {createCat,oval} from './pet-model.mjs';

const clamp=T.MathUtils.clamp;
const ease=t=>t*t*(3-2*t);
const lowMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const material=(color,roughness=.88)=>new T.MeshStandardMaterial({color,roughness});
const wall='#dce7e8',ground='#ebeeeb';

function box(parent,size,at,mat){
 const object=new T.Mesh(new T.BoxGeometry(...size),mat);
 object.position.set(...at);object.castShadow=true;object.receiveShadow=true;parent.add(object);return object;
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
 const house=new T.Group();house.position.set(-1.58,0,-.69);
 const outer=arch(.82,1.48);
 outer.holes.push(arch(.64,1.21,.075));
 const hull=new T.Mesh(new T.ExtrudeGeometry(outer,{depth:1.68,bevelEnabled:true,bevelThickness:.045,bevelSize:.042,bevelSegments:3,curveSegments:24}),material('#63869a'));
 hull.position.z=-.98;hull.castShadow=true;hull.receiveShadow=true;house.add(hull);
 const inner=new T.Mesh(new T.ShapeGeometry(arch(.79,1.42)),new T.MeshStandardMaterial({color:'#4b6872',side:T.DoubleSide,roughness:1}));
 inner.position.z=-.97;house.add(inner);
 const rim=arch(.784,1.407,.018);rim.holes.push(arch(.65,1.22,.067));
 const trim=new T.Mesh(new T.ExtrudeGeometry(rim,{depth:.055,bevelEnabled:true,bevelThickness:.024,bevelSize:.025,bevelSegments:3}),material('#e4d3b4'));
 trim.position.z=.71;house.add(trim);
 oval(house,[.61,.086,.80],[0,.10,-.11],material('#c3a082'),36);
 for(const side of [-1,1]){
  const ear=oval(house,[.18,.28,.17],[side*.48,1.30,.12],material('#63869a'));
  ear.rotation.z=-side*.25;
 }
 return house;
}

function makeScratch(){
 const group=new T.Group();group.position.set(1.77,0,-.87);
 const wood=material('#9b7459'), rope=material('#d7bd91');
 cylinder(group,.43,.47,.11,[0,.055,0],wood);
 cylinder(group,.12,.15,.82,[0,.46,0],rope);
 for(let i=0;i<21;i++){
  const ring=new T.Mesh(new T.TorusGeometry(.15-i*.00145,.014,5,25),rope);
  ring.rotation.x=Math.PI/2;ring.position.y=.13+i*.033;group.add(ring);
 }
 cylinder(group,.38,.33,.12,[0,.9,0],wood);
 oval(group,[.34,.048,.34],[0,.97,0],rope);
 return group;
}

function toyAssets(scene){
 const ball=new T.Group(),mouse=new T.Group(),wand=new T.Group(),food=new T.Group();
 oval(ball,[.16,.16,.16],[0,.16,0],material('#d47c63'),30);
 const stripe=new T.Mesh(new T.TorusGeometry(.158,.018,8,32),material('#f5ddb4'));
 stripe.position.y=.16;stripe.rotation.x=1.2;ball.add(stripe);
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
 const handle=cylinder(wand,.022,.036,.90,[0,.46,0],material('#9b694e'));handle.rotation.z=-.71;
 handle.position.x=.29;
 const cord=new T.BufferGeometry().setFromPoints([new T.Vector3(.59,.80,0),new T.Vector3(.68,.39,.06),new T.Vector3(.71,.08,.10)]);
 wand.add(new T.Line(cord,new T.LineBasicMaterial({color:'#655753'})));
 for(const side of [-1,1]){
  const lure=oval(wand,[.075,.029,.16],[.71,.08,side*.06],material(side===1?'#ce9563':'#788e9d'));
  lure.rotation.y=side*.34;
 }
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
 return {objects,meal};
}

export function mountPetWorld(host,{onPet=()=>{},onBehavior=()=>{}}={}){
 const renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'});
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.7));
 renderer.shadowMap.enabled=true;
 renderer.shadowMap.type=T.PCFSoftShadowMap;
 renderer.setClearColor(wall);
 renderer.toneMapping=T.ACESFilmicToneMapping;
 renderer.toneMappingExposure=1.21;
 const canvas=renderer.domElement;
 canvas.setAttribute('aria-hidden','true');
 host.append(canvas);
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(37,1,.1,40);
 scene.fog=new T.Fog(wall,9,24);
 const ambient=new T.HemisphereLight('#f9faf3','#887c70',2.05);
 const key=new T.DirectionalLight('#fff0dd',2.6);key.position.set(2.7,5.5,4.4);key.castShadow=true;
 key.shadow.mapSize.set(1024,1024);
 Object.assign(key.shadow.camera,{left:-4,right:4,top:4,bottom:-4,near:.5,far:14});
 key.shadow.bias=-.00032;key.shadow.normalBias=.027;
 const fill=new T.DirectionalLight('#d7e8ff',.94);fill.position.set(-3,2,-4);
 scene.add(ambient,key,fill);
 const floor=new T.Mesh(new T.PlaneGeometry(64,64),material(ground));
 floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
 const rug=cylinder(scene,2.57,2.59,.03,[0,.009,.08],material('#b7ccd0'));
 rug.scale.z=.68;
 const edge=new T.Mesh(new T.TorusGeometry(2.47,.012,9,94),material('#d1dfdc'));
 edge.rotation.x=-Math.PI/2;edge.position.set(0,.026,.08);edge.scale.y=.68;scene.add(edge);
 const house=makeHouse(),scratch=makeScratch();scene.add(house,scratch);
 const water=new T.Group();water.position.set(1.94,0,.72);scene.add(water);
 cylinder(water,.20,.165,.085,[0,.042,0],material('#6b98ae'));
 oval(water,[.174,.015,.174],[0,.083,0],material('#a5d2e0',.19));
 const {objects,meal}=toyAssets(scene), cats=new Map();
 const target=new T.Vector3(0,.60,0), ray=new T.Raycaster(), groundPlane=new T.Plane(new T.Vector3(0,1,0),0);
 const worldPoint=new T.Vector3(), mouse=new T.Vector2(), cursor=new T.Vector3(.07,0,.55);
 let angle=.32, incline=.32, active=false,visible=false,disposed=false,lost=false,frame=0,lastTime=0,clock=1.9;
 let cat,id,placed={},hungry=false,sleeping=false,action=null,gait=0,idle=0,drag,look=0,pendingBehavior='';

 function setBehavior(name){
  if(pendingBehavior===name)return;
  pendingBehavior=name;host.dataset.petBehavior=name;onBehavior(name);
 }
 function cameraView(){
  const distance=camera.aspect<.95?7.45:6.76;
  camera.position.set(Math.sin(angle)*Math.cos(incline)*distance,Math.sin(incline)*distance+.58,Math.cos(angle)*Math.cos(incline)*distance);
  camera.lookAt(target);camera.updateMatrixWorld();
 }
 function resize(){
  const {clientWidth:w,clientHeight:h}=host;
  if(!w||!h)return;
  renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();cameraView();
 }
 const resizeObserver=new ResizeObserver(resize);resizeObserver.observe(host);
 const viewportObserver=new IntersectionObserver(entries=>{
  visible=entries[0].isIntersecting;
  schedule();
 });viewportObserver.observe(host);

 function update({breed,outfit,room,needsFood}){
  if(id!==breed){
   if(cat)scene.remove(cat.group);
   cat=cats.get(breed)||createCat(breed);cats.set(breed,cat);scene.add(cat.group);
   cat.group.scale.setScalar(breed==='chubby'?.68:breed==='tiger'?.69:.67);
   cat.group.position.copy(cursor);cat.group.rotation.y=-.27;
   action=null;sleeping=false;id=breed;idle=0;look=-.89;
  }
  cat.outfit(outfit);
  placed=room;hungry=needsFood;
  house.visible=!!placed.house;scratch.visible=!!placed.scratch;
  if(!house.visible&&sleeping){sleeping=false;cat.group.position.copy(cursor);}
 }
 function clearToys(){for(const prop of Object.values(objects))prop.visible=false;}
 function begin(type,item='',destination=null){
  if(!cat)return;
  clearToys();
  const start=cat.group.position.clone();
  const wasSleeping=sleeping;sleeping=false;
  if(wasSleeping&&type==='house')type='wake';
  let end=destination||start.clone();
  let seconds=1.1;
  if(type==='walk'||type==='run'){
   const distance=start.distanceTo(end);
   seconds=clamp(distance/(type==='run'?2.3:1.15),.22,2.3);
  }
  if(type==='jump'){seconds=.8;end.z=clamp(end.z-.32,-1.0,1.58);}
  if(type==='feed'){
   seconds=3.2;end=new T.Vector3(.2,0,.81);
   objects.food.visible=true;objects.food.position.set(1.05,0,.81);
   for(const serving of meal.children)serving.visible=serving.name===item;
   meal.scale.setScalar(1);
  }
  if(type==='drink'){seconds=2.8;end=new T.Vector3(1.13,0,.72);}
  if(type==='ball'||type==='mouse'||type==='wand'){
   seconds=type==='wand'?3.6:3.1;end=new T.Vector3(.63,0,.62);
   objects[type].visible=true;
   objects[type].position.set(.35,0,.91);
  }
  if(type==='scratch'){seconds=2.7;end=new T.Vector3(1.29,0,-.53);}
  if(type==='house'){seconds=2.7;end=new T.Vector3(-1.58,0,-.25);}
  if(type==='wake'){seconds=1.3;end=new T.Vector3(-1.58,0,.87);}
  action={type,seconds,start,end,elapsed:0};
  idle=0;setBehavior(type);
  schedule();
 }
 function turnToward(x,z,amount){
  const yaw=Math.atan2(-z,x);
  const rotation=cat.group.rotation;
  const delta=Math.atan2(Math.sin(yaw-rotation.y),Math.cos(yaw-rotation.y));
  rotation.y+=delta*amount;
 }
 function travel(from,to,t,dt){
  cat.group.position.lerpVectors(from,to,clamp(t,0,1));
  if(from.distanceToSquared(to)>.002)turnToward(to.x-from.x,to.z-from.z,Math.min(dt*12,1));
 }
 const door=new T.Vector3(-1.58,0,.86);
 const sleepPosition=new T.Vector3(-1.58,0,-.57);
 function animate(dt){
  clock+=dt;idle+=dt;
  const calm=lowMotion();
  let posture={time:clock,gait};
  if(!action){
   if(sleeping)posture={...posture,crouch:1,sleep:1,headDown:.42};
   else if(hungry)posture={...posture,crouch:.88,roll:Math.PI*.84,headDown:.09};
   else if(!calm&&idle>16){
    const next=new T.Vector3(.75*Math.sin(clock*1.8),0,.75+.42*Math.cos(clock));
    begin('walk','',next);
   }
  }else{
   const move=action;move.elapsed+=dt;
   const t=clamp(move.elapsed/move.seconds,0,1), soft=Math.min(dt*16,1);
   const {type,start,end}=move;
   if(type==='walk'||type==='run'||type==='wake'){
    travel(start,end,ease(t),dt);
    posture.stride=type==='run'?1.38:.78;
    gait+=dt*(type==='run'?19:11);
   }else if(type==='jump'){
    travel(start,end,t,dt);
    const leap=Math.sin(t*Math.PI);
    cat.group.position.y=calm?0:leap*.62;
    posture={...posture,jump:leap,crouch:(1-leap)*.65,swat:leap*.35};
   }else if(type==='house'){
    if(t<.61){
     travel(start,door,ease(t/.61),dt);
     gait+=dt*11;posture.stride=.81;
    }else if(t<.83){
     travel(door,sleepPosition,ease((t-.61)/.22),dt);
     gait+=dt*10;posture.stride=.53;posture.crouch=.6;
    }else{
     turnToward(0,1,soft);
     posture.crouch=1;posture.sleep=ease((t-.83)/.17);posture.headDown=.42*posture.sleep;
    }
   }else if(type==='feed'||type==='drink'){
    if(t<.27){travel(start,end,ease(t/.27),dt);posture.stride=.75;gait+=dt*11;}
    else{
     turnToward(1,0,soft);
     const dip=ease(clamp((t-.27)/.12,0,1));
     posture.crouch=.86*dip;posture.headDown=dip;posture.chew=move.elapsed-.86;
     if(type==='feed')meal.scale.setScalar(Math.max(.08,1-(t-.37)*1.4));
    }
   }else if(['ball','mouse','wand'].includes(type)){
    if(t<.31){travel(start,end,ease(t/.31),dt);gait+=dt*13;posture.stride=.95;}
    const p=clamp((t-.31)/.69,0,1);
    const swat=Math.pow(Math.max(0,Math.sin(p*Math.PI*3.4)),2.2);
    const toy=objects[type];
    if(type==='ball'){
     const roll=ease(clamp((p-.17)/.83,0,1));
     toy.position.set(1.27+roll*1.0,0,.65+roll*.63);
     toy.children.forEach(child=>child.rotation.z=-roll*8);
     cat.group.position.x=end.x+roll*.75;cat.group.position.z=end.z+roll*.44;
     gait+=dt*(roll>0?15:0);posture.stride=roll>0?.92:0;
    }else if(type==='mouse'){
     toy.position.set(1.26+p*.85,0,.76+Math.sin(p*6)*.42);
     toy.rotation.y=-Math.sin(p*7)*.75;
     if(t>=.31){cat.group.position.x=end.x+p*.73;cat.group.position.z=end.z+Math.sin(p*6)*.26;gait+=dt*16;posture.stride=.85;}
    }else{
     toy.position.set(.65+Math.sin(p*9)*.22,Math.max(0,Math.sin(p*12))*.52,.62+Math.sin(p*8)*.21);
     toy.rotation.z=Math.sin(p*9)*.34;
     if(t>=.31)cat.group.position.y=calm?0:swat*.28;
    }
    turnToward(toy.position.x-cat.group.position.x,toy.position.z-cat.group.position.z,soft);
    posture.swat=swat;
   }else if(type==='scratch'){
    if(t<.41){travel(start,end,ease(t/.41),dt);gait+=dt*11;posture.stride=.81;}
    else{turnToward(.57,-.49,soft);posture.swat=.68+.31*Math.sin(t*49);posture.jump=.41;}
   }else if(type==='pet'||type==='equip'){
    posture.look=Math.sin(t*Math.PI)*.9;posture.sleep=.42*Math.sin(t*Math.PI);
   }
   if(t===1){
    cat.group.position.y=0;clearToys();action=null;
    sleeping=type==='house';idle=0;
    setBehavior(sleeping?'sleep':hungry?'hungry':'idle');
   }
  }
  if(!action&&!sleeping){
   const yaw=Math.atan2(cat.group.position.z-camera.position.z,camera.position.x-cat.group.position.x);
   const relative=yaw-cat.group.rotation.y;
   const gaze=clamp(Math.atan2(Math.sin(relative),Math.cos(relative))/.66,-1,1);
   look+=(gaze-look)*Math.min(1,dt*4);
   posture.look=look;
  }else if(sleeping)posture.look=.43;
  posture.gait=gait;
  cat.pose(posture);
 }
 function schedule(){
  if(active&&visible&&!disposed&&!lost&&!frame)frame=requestAnimationFrame(tick);
 }
 function tick(ms){
  frame=0;
  if(disposed||!active||!visible||lost||!host.isConnected){lastTime=0;return;}
  const dt=lastTime?Math.min(.05,(ms-lastTime)/1000):.018;
  lastTime=ms;
  if(cat)animate(dt);
  renderer.render(scene,camera);schedule();
 }
 function findFloor(e){
  const rect=canvas.getBoundingClientRect();
  mouse.set((e.clientX-rect.left)*2/rect.width-1,1-(e.clientY-rect.top)*2/rect.height);
  ray.setFromCamera(mouse,camera);
 }
 canvas.addEventListener('pointerdown',e=>{if(e.button===0)drag={id:e.pointerId,x:e.clientX,y:e.clientY,angle,incline,moved:false};});
 canvas.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(Math.abs(dx)+Math.abs(dy)<8&&!drag.moved)return;
  drag.moved=true;canvas.setPointerCapture(e.pointerId);
  angle=drag.angle-dx*.009;incline=clamp(drag.incline+dy*.004,.19,.83);cameraView();
 });
 canvas.addEventListener('pointercancel',()=>{drag=null;});
 canvas.addEventListener('pointerup',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const {moved}=drag;drag=null;
  if(moved||!cat)return;
  findFloor(e);
  if(house.visible&&ray.intersectObject(house,true).length){begin('house');return;}
  if(ray.intersectObject(water,true).length){begin('drink');return;}
  if(ray.intersectObject(cat.group,true).some(hit=>hit.object.isMesh&&hit.object.visible)){onPet();return;}
  if(ray.ray.intersectPlane(groundPlane,worldPoint)){
   const point=new T.Vector3(clamp(worldPoint.x,-2.15,2.15),0,clamp(worldPoint.z,.20,1.62));
   begin('walk','',point);
  }
 });
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;host.dataset.worldLost='true';});
 canvas.addEventListener('webglcontextrestored',()=>{lost=false;delete host.dataset.worldLost;lastTime=0;schedule();});
 resize();
 return {
  update,
  active(value){active=value;lastTime=0;schedule();},
  interact(kind,id){
   if(kind==='play')begin(id);
   else if(kind==='run')begin('run','',new T.Vector3(cat.group.position.x<0?1.78:-1.78,0,.97));
   else if(['jump','feed','drink','equip','pet'].includes(kind))begin(kind,id);
  },
  dispose(){
   disposed=true;cancelAnimationFrame(frame);resizeObserver.disconnect();viewportObserver.disconnect();
   const geometries=new Set(),materials=new Set(),textures=new Set();
   for(const cat of cats.values())scene.add(cat.group);
   scene.traverse(object=>{
    if(object.geometry)geometries.add(object.geometry);
    if(object.material)materials.add(object.material);
   });
   for(const geometry of geometries)geometry.dispose();
   for(const mat of materials){
    if(mat.map)textures.add(mat.map);
    for(const texture of mat.userData.faceTextures||[])textures.add(texture);
    mat.dispose();
   }
   for(const texture of textures)texture.dispose();
   renderer.dispose();renderer.forceContextLoss();canvas.remove();
  }
 };
}
