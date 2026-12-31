import * as T from '../../vendor/three/three.module.min.js';
const clamp=T.MathUtils.clamp,V=(...a)=>new T.Vector3(...a);
export function orbit(canvas,camera,world,actions,signal){
  const pose={x:0,y:2,z:0,a:Math.PI/4,h:.67,zoom:1},pointers=new Map();
  let tween,w=1,h=1,span,drag=false,start,spread;
  function resize(){
    w=canvas.clientWidth||1;h=canvas.clientHeight||1;
    span=Math.max(61*h/w,36);
    if(w/h<1)span=Math.min(76,32*h/w);
    camera.top=span/2;camera.bottom=-span/2;camera.left=-span*w/h/2;camera.right=-camera.left;
    update();
  }
  // Leave room above the arena for shells without changing the user's pose.
  let festival=0;
  function frameFestival(amount){
    if(amount===festival)return;
    festival=amount;update();
  }
  function update(){
    const {x,y,z,a,h,zoom}=pose;
    camera.position.set(x+80*Math.sin(a)*Math.cos(h),y+80*Math.sin(h),z+80*Math.cos(a)*Math.cos(h));
    camera.lookAt(x,y,z);camera.zoom=zoom*(1-festival*Math.max(0,Math.min(1,2-zoom))*(w/h<1?.19:.28));camera.updateProjectionMatrix();camera.updateMatrixWorld()
  }
  function move(to,instant=false){
    const delta=to.a-pose.a;
    if(Number.isFinite(delta))to.a=pose.a+Math.atan2(Math.sin(delta),Math.cos(delta));
    if(instant||!actions.motion()){Object.assign(pose,to);tween=null;update()}
    else tween={from:{...pose},to,at:performance.now()};
    actions.invalidate();
  }
  function tick(t){
    if(!tween)return false;
    const k=clamp((t-tween.at)/470,0,1);
    for(const key in tween.to)pose[key]=T.MathUtils.lerp(tween.from[key],tween.to[key],k*k*(3-2*k));
    if(k===1)tween=null;
    update();return true;
  }
  let inspecting;
  function overview(instant=false){inspecting=null;move({x:0,y:2,z:0,a:Math.PI/4,h:.67,zoom:1},instant)}
  function focus(obj,instant=false,offset=0){
    inspecting=obj;
    const point=obj.getWorldPosition(V()),a=world.rotation.y+obj.rotation.y+.27;
    const zoom=span/Math.max(obj.name==='battlefield'?15.8:10.7,(obj.name==='battlefield'?18:14)*h/w);
    move({x:point.x+offset*Math.cos(a),z:point.z-offset*Math.sin(a),y:obj.name==='battlefield'?2.84:2.31,a,h:.41,zoom},instant)
  }
  function zoom(f){move({zoom:clamp(pose.zoom*f,.68,7)})}
  function spin(delta){move({a:pose.a+delta})}
  function tilt(){move({h:pose.h>.31?.072:.72})}
  function pan(dx,dy){
    inspecting=null;
    const scale=span/(h*camera.zoom),a=pose.a,d=dy/Math.max(.28,Math.sin(pose.h));
    pose.x=clamp(pose.x-scale*(dx*Math.cos(a)+d*Math.sin(a)),-31,31);
    pose.z=clamp(pose.z+scale*(dx*Math.sin(a)-d*Math.cos(a)),-31,31)
  }
  const listen=(type,fn)=>canvas.addEventListener(type,fn,{signal,passive:false});
  listen('contextmenu',e=>e.preventDefault());
  listen('wheel',e=>{e.preventDefault();tween=null;pose.zoom=clamp(pose.zoom*Math.exp(-e.deltaY*.0013),.68,7);update();actions.invalidate()});
  listen('pointerdown',e=>{
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,e);start=e;
    drag=pointers.size>1;spread=null;
  });
  listen('pointermove',e=>{
    const prev=pointers.get(e.pointerId);
    if(!prev){if(e.pointerType!=='touch')actions.hover(e);return}
    pointers.set(e.pointerId,e);
    if(Math.hypot(start.clientX-e.clientX,start.clientY-e.clientY)>5)drag=true;
    if(!drag)return;
    actions.hover(null);tween=null;
    const dx=e.clientX-prev.clientX,dy=e.clientY-prev.clientY;
    if(pointers.size===2){
      const [a,b]=pointers.values(),x=a.clientX-b.clientX,y=a.clientY-b.clientY;
      const now={length:Math.max(1,Math.hypot(x,y)),angle:Math.atan2(y,x)};
      if(spread){
        pose.zoom=clamp(pose.zoom*now.length/spread.length,.68,7);
        pose.a+=now.angle-spread.angle;
      }
      spread=now
    }else if(e.buttons===2||e.shiftKey){
      pose.a-=dx*.008;pose.h=clamp(pose.h+dy*.008,.055,1.49)
    }else pan(dx,dy);
    update();actions.invalidate()
  });
  listen('pointerup',e=>{if(pointers.delete(e.pointerId)&&!drag)actions.click(e)});
  listen('pointercancel',e=>pointers.delete(e.pointerId));
  listen('pointerleave',()=>actions.hover(null));
  resize();
  return {frameFestival,get inspecting(){return inspecting},resize,overview,focus,zoom,spin,tilt,tick,pose,update,move};
}
