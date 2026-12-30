import * as T from './vendor/three/three.module.min.js';
import {bodyGeometry,tailGeometry,rig} from './pet-anatomy.mjs';
import {catProfile,createCoat} from './pet-coat.mjs';
import {createFace} from './pet-face.mjs?v=3';
import {createWardrobe} from './pet-outfit.mjs';

const {clamp,lerp,smoothstep}=T.MathUtils;
const {sin,cos,PI}=Math;
const tau=2*PI;

function paws({bones,limbs},p){
  const skin=new T.MeshStandardMaterial({color:p.padColor,roughness:.66});
  const shape=new T.SphereGeometry(1,14,9);
  for(const {indices} of limbs){
    function pad(x,z,width,depth){
      const mesh=new T.Mesh(shape,skin);
      mesh.scale.set(width,.012,depth).multiplyScalar(p.pawSize);
      mesh.position.set(x*p.pawSize,.020*p.pawSize-.077,z*p.pawSize);
      bones[indices[3]].add(mesh);
    }
    pad(.007,0,.049,.054);
    for(const side of [-1,1])pad(-.02,.033*side,.032,.027);
    for(const toe of [-1.5,-.5,.5,1.5])pad(.112-.014*toe*toe,toe*.046,.029,.017);
  }
}

function animator(r,p,frame,face,coat){
  const {base,bones,limbs,tailStart,offset}=r;
  const pos=base.map(v=>v.clone()),rot=base.map(()=>new T.Quaternion());
  const parents=bones.map(b=>bones.indexOf(b.parent));
  const tmp=new T.Quaternion(),angles=new T.Euler(),step=new T.Vector3();
  function turn(i,x,y,z){
    rot[i].setFromEuler(angles.set(x,y,z,'YZX'));
  }
  const state={look:0,sleep:0,sit:0,stride:0,swat:0,crouch:0,headDown:0,roll:0,
    groom:0,jump:0,run:0,landing:0,pet:0};
  const channels=Object.keys(state);
  let last;
  return (input={})=>{
    const {time:t=0,gait=0,chew=0}=input;
    const delta=last===undefined||t<last?1:Math.max(1/120,t-last);
    last=t;
    const blend=1-Math.exp(-delta/.055);
    for(const key of channels)state[key]=lerp(state[key],input[key]??0,blend);
    const {sleep,sit,stride,swat,headDown,roll,groom,jump,run,landing,pet,look}=state;
    const crouch=clamp(state.crouch+.44*landing,0,1),rollAmount=clamp(roll/2.61,0,1);
    const down=headDown*(1-sleep);
    const breath=(.009+.006*sleep)*sin(t*3.2);
    const idle=(1-stride)*(1-sleep)*(1-headDown)*(1-jump);
    const rock=idle*sin(t*1.75);
    const lick=(.5+.5*sin(t*9))*groom;
    const wipe=groom*(.5+.5*cos(t*4.5));
    const bob=stride*(-.027*cos(2*gait)+run*.041*cos(gait));
    const lift=offset*(1-crouch*.79);
    const rear=.81+lift+.6*breath-.41*crouch-.407*sit-.032*down-.05*jump+bob;
    const fore=.82+lift+breath-.42*crouch+.054*sit-.20*down+.057*jump+bob;
    const yaw=look*.87+.054*rock-.26*sleep-.32*groom;
    const arch=Math.atan2(fore-rear,.93);
    pos[1].set(-.53+.105*sit,rear,0);
    pos[2].set(-.09-.035*sit,(rear+fore)*.5+.039+.019*run*sin(gait),.019*stride*sin(gait));
    pos[3].set(.405-.148*sit+.047*down,fore,.032*swat);
    turn(1,0,0,.49*arch);turn(2,0,0,arch);turn(3,0,.10*yaw,.46*arch);
    const {mood='relaxed',yawn=0}=input;
    const bright=mood==='energetic',sad=mood==='hungry';
    const fatigue=sad?1:mood==='exhausted'?.85:mood==='tired'?.47:0;
    const pitch=.27*yawn-.135*fatigue*idle-.6*down-.14*sleep+.074*jump+.091*pet-.28*groom+.037*rock-.037*chew;
    const headX=.67-.19*sit+.09*crouch+.16*down-.085*sleep-.035*groom;
    const headY=1.145-.083*fatigue*idle+lift+breath*1.4+bob-.54*crouch+.034*sit-.606*down-.233*sleep
      -.026*chew-.106*groom-.038*lick+.068*jump+.023*rock;
    pos[5].set(headX,Math.max(.414-.081*sleep,headY-.217*rollAmount),-.119*sin(yaw)+.097*groom);
    pos[4].lerpVectors(pos[3],pos[5],.55);
    turn(4,0,yaw*.35,pitch*.65+.17*sit);
    turn(5,-.063*rock-.21*pet-.22*wipe-1.36*rollAmount+.14*sleep,yaw,pitch);

    // Feet are solved in body space. During contact the paw travels at a
    // constant speed relative to the spine, then arcs back on the swing.
    for(const {front,side,indices} of limbs){
      const [a,b,c,d]=indices;
      const phase=gait/tau+(front?0:lerp(.5,.47,run))+(side>0?lerp(.5,.135,run):0);
      const u=phase-Math.floor(phase);
      const contact=.50-.12*run;
      const swing=Math.max(0,(u-contact)/(1-contact));
      const strideX=stride*(.593+.192*run)*(u<contact?.5-u/contact:-.5*cos(swing*PI));
      const strideY=stride*(.137+.084*run)*sin(swing*PI);
      const z=base[d].z;
      const reach=front&&side>0?swat:0;
      const wash=front&&side>0?groom:0;
      const curl=rollAmount*(.82+.18*cos(3.2*t+side));
      const y=.077+strideY+.16*jump+.18*curl;
      if(front){
        pos[a].set(pos[3].x+.03+.17*strideX,fore-.019+.21*strideY,z);
        pos[b].set(.373+.42*strideX-.205*crouch-.11*sit-.132*down+.23*reach+.151*wash,
          .517*p.legLength-.352*crouch-.15*down+.6*strideY+.125*reach+.09*wash+.025*jump,z+.035*side*crouch);
        pos[d].set(.48+strideX+.35*crouch-.13*sit+.058*down+.563*reach+.22*jump-.567*rollAmount,
          y+.665*reach,z+(.053*crouch+.061*rollAmount)*side);
        if(wash){
          pos[d].lerp(step.set(headX+.368-.19*wipe,headY-.23+.28*wipe,.17+.117*wipe),wash);
        }
        pos[c].set(pos[d].x-.031-.15*crouch-.068*jump-.097*reach-.143*wash-.055*strideY,
          pos[d].y+.104-.073*crouch-.107*reach-.21*wash,z+(.055*crouch+.061*rollAmount)*side+.107*wash);
      }else{
        pos[a].set(pos[1].x+.124*strideX,rear+.1*strideY,z);
        pos[b].set(-.419+.48*strideX+.169*crouch+.243*sit+.14*jump,
          .526*p.legLength-.313*crouch-.202*sit+.65*strideY+.098*jump,z+side*.062*(sit+crouch));
        pos[c].set(-.611+.93*strideX+.108*crouch+.12*sit-.137*jump,
          .241*p.legLength-.125*crouch-.124*sit+.85*strideY+.085*jump+.132*curl,z+side*.068*(sit+crouch));
        pos[d].set(-.512+strideX+.229*crouch+.262*sit-.268*jump+.125*curl,y,z+side*.068*(sit+crouch));
      }
      for(let m=a;m<d;m++){
        const angle=points=>Math.atan2(points[m+1].y-points[m].y,points[m+1].x-points[m].x);
        turn(m,0,0,angle(pos)-angle(base));
      }
      turn(d,.35*wash,-side*.055,-.31*strideY-.43*jump-.52*reach+.73*wash-.42*curl);
    }

    const rest=Math.max(crouch,sit);
    pos[tailStart].set(pos[1].x-.212,rear+.044-.04*sit,0);
    for(let j=0;j<=12;j++){
      const f=j/12,k=tailStart+j;
      const motion=sin(t*2.1-3.5*f)*(.24+.052*stride)*(1-.8*fatigue)*(1-.82*sleep);
      const hook=p.id==='cow';
      const tailPitch=hook?.03+2.54*smoothstep(f,.11,1.18)+.08*motion:
        lerp(-.42+.75*f*f+.29*sin(2*t-f*3)+.47*jump-.24*run,-.68+.65*f,rest);
      const tailYaw=hook?.32*motion:lerp(.12+motion+.29*f,2.85*smoothstep(f,0,1)+.29+motion*.23,rest);
      const raised=hook?tailPitch+.48:1.24+.22*sin(t*3-f*3)-.33*f;
      const droop=hook?tailPitch-.63:-.73+.65*f;
      const angle=lerp(tailPitch,bright?raised:droop,(bright?1:fatigue)*(1-rest));
      turn(k,0,tailYaw,-angle);
      if(j<12){
        step.set(-p.tailLength/12,0,0).applyQuaternion(rot[k]);
        pos[k+1].copy(pos[k]).add(step);
      }
    }
    // Convert bind-space targets to local bone transforms just once, before
    // Three updates the palette shared by the coat, skin and clothes.
    for(let i=1;i<bones.length;i++){
      const parent=parents[i];
      tmp.copy(rot[parent]).invert();
      bones[i].position.subVectors(pos[i],pos[parent]).applyQuaternion(tmp);
      bones[i].quaternion.copy(tmp).multiply(rot[i]);
    }
    frame.rotation.x=roll;
    frame.position.set(0,(1-Math.cos(roll))*.416,-Math.sin(roll)*.416);
    const blink=Math.max(0,1-Math.abs((t+.31*sin(.68*t))%4.27-3.42)/.121);
    face({time:t,yawn,bright,sad,droop:fatigue,blink:Math.max(yawn,sad?.26:fatigue*.69,sleep,blink,.71*headDown+.24*chew,.66*groom,.8*pet),
      gazeX:-.57*look+.14*sin(t*.85),gazeY:-.61*headDown+.14*sin(t*1.35),
      chew:Math.max(chew,lick),smile:Math.max(pet,headDown,groom),
      earFlick:Math.max(pet,.85*Math.max(0,sin(2.8*t))**22)*(1-sleep)});
    coat.move(t,Math.max(stride,jump,swat,pet));
  };
}

export function createCat(id,overrides={}){
  const p=catProfile(id,overrides);
  const mobile=typeof matchMedia==='function'&&matchMedia('(max-width: 700px), (pointer: coarse)').matches;
  const group=new T.Group(),frame=new T.Group(),head=new T.Group();
  const r=rig(p);
  group.name='pet-'+id;head.name='head';
  const scale=new T.Group();
  group.add(scale);scale.scale.setScalar(p.size);scale.add(frame);
  frame.add(r.bones[0]);r.bones[5].add(head);
  const coat=createCoat(p,r.skeleton,mobile);
  const body=bodyGeometry(p,!mobile),tail=tailGeometry(p,r.offset);
  r.bind(body);r.bind(tail,true);
  coat.addFur(frame,body,'body',{length:.062,count:33000});
  coat.addFur(frame,tail,'tail',{length:.049,count:p.id==='cow'?2400:5100});
  const face=createFace(head,p,coat.addFur);
  paws(r,p);
  const pose=animator(r,p,frame,face,coat);
  const outfit=createWardrobe(frame,body,r,p,coat);
  pose();
  function dispose(){
    const resources=new Set();
    group.traverse(node=>{
      if(node.geometry)resources.add(node.geometry);
      if(!node.material)return;
      for(const mat of [node.material].flat()){
        resources.add(mat);
        for(const property of Object.values(mat))if(property?.isTexture)resources.add(property);
      }
    });
    for(const item of resources)item.dispose();
    r.skeleton.dispose();group.removeFromParent();
  }
  return {group,pose,outfit,setLOD:coat.detail,dispose};
}
