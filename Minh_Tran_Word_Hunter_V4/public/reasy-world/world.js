import {festival} from "./festival.js?v=live-greeting-1";
import * as T from '../vendor/three/three.module.min.js';
import {GLTFLoader} from '../vendor/three/GLTFLoader.js';
import {landscape} from './environment/island.js';
import {orbit} from './camera/orbit.js';
import {applyBuildingPalette} from './building-palette.js';

const V=(...a)=>new T.Vector3(...a),pi=Math.PI;
const variants=['oak','pine','cherry','maple','apple','willow'].flatMap(kind=>[0,1,2].map(i=>'trees/'+kind+i));
function manifest(config){
  return [...new Set([...config.buildings.map(b=>'buildings/'+b.id),...config.props.map(p=>p[0]),...variants,
    'trees/hedge','grass/tuft','grass/reeds','furniture/fence','rocks/boulder0','rocks/boulder1','rocks/boulder2',
    ...['poppy','daisy','sun','rose','hydrangea','lily'].map(k=>'flowers/'+k)])]
}
function release(root){
  const all=new Set();
  root.traverse(o=>{
    if(o.isInstancedMesh)all.add(o);
    if(!o.geometry)return;
    all.add(o.geometry);
    for(const m of [o.material].flat()){
      all.add(m);
      if(m.map)all.add(m.map);
    }
  });
  for(const o of all){o.dispose();o.image?.close?.()}
}
const warmGlow=new T.Color(0x51360e);
const restingGlow=new WeakMap();
export function setBuildingHighlight(id,model,active){
  // The ring and name already indicate selection. Keep the custom glass
  // and masonry colours intact on pointer, keyboard, touch and guide focus.
  if(id==='scanning-zone'||id==='decoding-lab')return;
  model.traverse(mesh=>{
    const material=mesh.material;
    if(!material?.emissive)return;
    // Multiple meshes can share one material. Always start with its own
    // resting colour, never with a glow captured from another mesh.
    if(!restingGlow.has(material))restingGlow.set(material,material.emissive.clone());
    material.emissive.copy(restingGlow.get(material));
    if(active)material.emissive.add(warmGlow);
  });
}
export async function createWorld(ctx){
  const {stage,root,byId,localized,vi,signal}=ctx;
  const label=(a,b)=>vi?a:b;
  const canvas=document.createElement('canvas');
  canvas.className='rw-canvas';canvas.setAttribute('aria-hidden','true');
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-30,30,17,-17,.1,220);
  const world=new T.Group(),buildings=new Map(),assets=new Map(),clock={value:0},controller=new AbortController();
  const life=controller.signal;
  let frame,observer,disposed=false,dirty=true,bar;
  function dispose(){
    if(disposed)return;
    disposed=true;controller.abort();cancelAnimationFrame(frame);observer?.disconnect();
    release(scene);
    for(const o of assets.values())if(!o.parent)release(o);
    assets.clear();renderer.dispose();canvas.remove();bar?.remove();
    root.classList.remove('rw-on','rw-no-names');
    for(const button of byId.values()){button.textContent='';button.style.removeProperty('left');button.style.removeProperty('top');button.style.removeProperty('visibility')}
    signal?.removeEventListener('abort',dispose);
  }
  if(signal?.aborted){dispose();return}
  signal?.addEventListener('abort',dispose,{once:true});
  try{
    const file=ctx.file|| (async path=>{
      const response=await fetch('/reasy-world/'+path,{signal:life});
      if(!response.ok)throw Error('World asset '+path);
      return response.arrayBuffer();
    });
    const [layout,pack]=await Promise.all([file('maps/island.json'),file('island.bin')]);
    const config=JSON.parse(new TextDecoder().decode(layout));
    const stream=new Blob([pack]).stream().pipeThrough(new DecompressionStream('gzip'));
    const archive=await new Response(stream).arrayBuffer();
    const headerEnd=new Uint8Array(archive).indexOf(10);
    const index=JSON.parse(new TextDecoder().decode(archive.slice(0,headerEnd)));
    const loader=new GLTFLoader();
    // Decode embedded textures through img-src blob: without widening connect-src.
    loader.register(parser=>({
      name:'ReasyTexturePolicy',
      beforeRoot(){parser.textureLoader=new T.TextureLoader(parser.options.manager)}
    }));
    const queue=manifest(config);
    const jobs=Array.from({length:7},async()=>{
      while(queue.length&&!disposed){
        const name=queue.shift(),[offset,size]=index[name],start=headerEnd+1+offset;
        const data=archive.slice(start,start+size);
        const gltf=await loader.parseAsync(data,'');
        if(disposed){release(gltf.scene);return}
        assets.set(name,gltf.scene);
      }
    });
    await Promise.all(jobs);
    if(disposed)return;
    world.rotation.y=config.rotation;scene.add(world);
    let quality=matchMedia('(max-width: 760px)').matches?'low':'medium';
    try{const saved=localStorage.getItem('reasy-world-quality');if(['low','medium','high'].includes(saved))quality=saved}catch{}
    scene.background=new T.Color(0xb1e6ef);
    scene.fog=new T.Fog(0xbfeae9,99,134);
    const sun=new T.DirectionalLight(0xffebbe,2.23);
    sun.position.set(-16,34,26);
    sun.castShadow=true;
    Object.assign(sun.shadow.camera,{left:-37,right:37,top:35,bottom:-35,near:.5,far:99});
    sun.shadow.normalBias=.029;sun.shadow.bias=-.00015;sun.shadow.radius=2;
    scene.add(sun,new T.HemisphereLight(0xfff9e7,0xffdbba,1.73));
    const rim=new T.DirectionalLight(0xb7e8ff,.79);rim.position.set(12,12,-26);scene.add(rim);
    renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;
    for(const b of config.buildings){
      const obj=assets.get('buildings/'+b.id);
      applyBuildingPalette(b.id,obj);
      obj.name=b.id;obj.position.set(b.x,0,b.z);obj.rotation.y=b.yaw;obj.scale.setScalar(b.scale);
      obj.traverse(m=>{
        if(!m.isMesh)return;
        m.castShadow=!m.material.transparent;m.receiveShadow=true;
        m.userData.area=b.id;
        if(m.material.transparent)m.material.depthWrite=false;
      });
      world.add(obj);buildings.set(b.id,obj);
      obj.userData.height=new T.Box3().setFromObject(obj).max.y;
    }
    if(localized.some(b=>!buildings.has(b.id)))throw Error('Missing destination');
    const animate=landscape(world,config,clock,assets,quality);
    const scanner=buildings.get('scanning-zone').children.find(o=>o.name.includes('Scanner'));
    const scenery=world.children.filter(o=>o.isInstancedMesh&&o.name.startsWith('trees/')&&o.name!=='trees/hedge');
    for(const mesh of scenery)mesh.userData.original=mesh.instanceMatrix.array.slice();
    let lastClip='';
    function clipForeground(){
      // For close inspection, remove only landmarks between the subject and lens.
      const selected=controls.inspecting;
      const {a,h,zoom}=controls.pose,angle=a-world.rotation.y;
      const key=selected&&zoom>1.05?[selected.name,angle,h].join():']';
      if(lastClip===key)return;
      lastClip=key;
      const blocked=(x,z,r)=>{
        if(key===']')return false;
        const dx=x-selected.position.x,dz=z-selected.position.z;
        const distance=dx*Math.sin(angle)+dz*Math.cos(angle);
        return distance>4&&distance*Math.sin(h)<11&&Math.abs(dx*Math.cos(angle)-dz*Math.sin(angle))<r+4.9;
      };
      renderer.shadowMap.needsUpdate=true;
      for(const obj of buildings.values())obj.visible=!blocked(obj.position.x,obj.position.z,obj.name==='battlefield'?7:5);
      for(const batch of scenery){
        const data=batch.instanceMatrix.array;
        data.set(batch.userData.original);
        for(let i=0;i<data.length;i+=16)if(blocked(data[i+12],data[i+14],1.45))data[i+13]=-20;
        batch.instanceMatrix.needsUpdate=true;
      }
      world.userData.syncLights?.();
    }
    const ray=new T.Raycaster(),pos=new T.Vector2(),targets=[...buildings.values()];
    const highlight=new T.Mesh(new T.RingGeometry(.945,1,64),new T.MeshBasicMaterial({color:0xffed94,side:T.DoubleSide,transparent:true,opacity:.92}));
    highlight.rotation.x=-pi/2;highlight.visible=false;world.add(highlight);
    const invalidate=()=>{dirty=true};
    const pick=e=>{
      if(!e)return;
      const r=canvas.getBoundingClientRect();
      pos.set(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height);
      ray.setFromCamera(pos,camera);
      return ray.intersectObjects(targets.filter(obj=>obj.visible),true)[0]?.object.userData.area;
    };
    let hovered;
    const controls=orbit(canvas,camera,world,{
      invalidate,motion:ctx.motion,
      hover:e=>{
        const id=pick(e);canvas.style.cursor=id?'pointer':'grab';
        if(hovered!==id||id!==stage.dataset.active){hovered=id;ctx.hover(id);invalidate()}
      },
      click:e=>{const id=pick(e);if(id)ctx.activate(id,e.pointerType);else ctx.hover();invalidate()}
    },life);
    function resize(){
      renderer.setSize(canvas.clientWidth||1,canvas.clientHeight||1,false);
      controls.resize();invalidate();
    }
    let pixelLimit=1,windowStart=0,samples=0;
    function adaptResolution(t){
      if(quality==='high')return;
      if(!windowStart||t-windowStart>2300){windowStart=t;samples=0;return}
      samples++;
      if(t-windowStart<1200)return;
      const fps=samples*1000/(t-windowStart);
      const target=quality==='low'?30:60;
      const current=renderer.getPixelRatio();
      if(fps<target*.85&&current>.77){
        renderer.setPixelRatio(Math.max(.76,current*.86));invalidate()
      }else if(fps>=target*.98&&current<pixelLimit){
        renderer.setPixelRatio(Math.min(pixelLimit,current+.06));invalidate()
      }
      windowStart=t;samples=0;
    }
    function setQuality(q){
      quality=q;
      windowStart=0;pixelLimit=Math.min(devicePixelRatio,({low:1,medium:1.25,high:2})[q]);
      renderer.setPixelRatio(pixelLimit);
      renderer.shadowMap.enabled=q!=='low';
      const size=Math.min(renderer.capabilities.maxTextureSize,q==='high'?4096:2048);
      sun.shadow.mapSize.set(size,size);sun.shadow.map?.dispose();sun.shadow.map=null;
      renderer.shadowMap.needsUpdate=true;resize();
    }
    function focus(id,instant=false,offset=0){
      if(buildings.has(id))controls.focus(buildings.get(id),instant,offset);
      else controls.overview(instant)
    }
    bar=document.createElement('div');bar.className='rw-bar';
    function tool(title,icon,fn){
      const b=document.createElement('button');b.type='button';b.title=title;b.setAttribute('aria-label',title);
      b.textContent=icon;b.addEventListener('click',fn);bar.append(b);return b
    }
    function menu(title,items,fn){
      const m=document.createElement('select');m.title=title;m.setAttribute('aria-label',title);
      for(const [value,text] of items)m.add(new Option(text,value));
      m.addEventListener('change',()=>fn(m.value));bar.append(m);return m
    }
    const overview=label('Toàn cảnh','Overview');
    const areas=menu(label('Xem gần','Inspect'),[['',overview],...localized.map(b=>[b.id,b.title])],id=>{ctx.hover();focus(id)});
    tool(label('Xoay trái','Rotate left'),'↶',()=>controls.spin(-pi/6));
    tool(label('Xoay phải','Rotate right'),'↷',()=>controls.spin(pi/6));
    tool(label('Thu nhỏ','Zoom out'),'−',()=>controls.zoom(.8));
    tool(label('Phóng to','Zoom in'),'+',()=>controls.zoom(1.25));
    tool(label('Đổi góc nhìn','Tilt camera'),'◩',controls.tilt);
    tool(overview,'⌂',()=>{areas.value='';ctx.hover();controls.overview()});
    const qualityMenu=menu(label('Chất lượng','Quality'),[['low',label('Thấp','Low')],['medium',label('Vừa','Medium')],['high',label('Cao','High')]],q=>{
      try{localStorage.setItem('reasy-world-quality',q)}catch{}
      setQuality(q)
    });
    qualityMenu.value=quality;
    const names=tool(label('Tên địa điểm','Labels'),'Aa',()=>{root.classList.toggle('rw-no-names');invalidate()});
    names.className='rw-names';
    const help=tool(label('Cách điều khiển','Controls'), '？',()=>{
      hint.hidden=!hint.hidden;
      help.setAttribute('aria-expanded',String(!hint.hidden))
    });
    const hint=document.createElement('div');
    hint.className='rw-help';hint.hidden=true;help.setAttribute('aria-expanded','false');
    hint.textContent=label('Kéo để di chuyển. Giữ chuột phải để xoay và nghiêng. Cuộn để phóng gần. Trên điện thoại, dùng hai ngón để xoay hoặc thu phóng. Chọn tên trong danh sách để xem gần, chạm hai lần vào công trình để vào học.','Drag to pan. Right-drag to orbit or tilt. Scroll to zoom. On touch screens, pinch or twist with two fingers. Pick a name from the list to inspect, then click a building or tap twice to enter.');
    bar.append(hint);
    stage.prepend(canvas);stage.append(bar);
    for(const b of localized)byId.get(b.id).textContent=b.title;
    root.classList.add('rw-on');
    stage.parentElement.scrollLeft=0;
    observer=new ResizeObserver(resize);observer.observe(canvas);
    setQuality(quality);
    const cat=world.children.find(o=>o.name==='decorations/reasy');
    const home=cat.position.clone(),origin=V().fromArray(cat.instanceMatrix.array,12);
    let journey;
    function tour(){
      const id=stage.dataset.tour;
      const b=config.buildings.find(b=>b.id===id);
      const side=root.querySelector('.ra-guide-overlay')?.dataset.side;
      focus(id,false,stage.clientWidth>700?(side==='left'?-3.6:3.6):0);
      const goal=home.clone();
      if(b){
        const x=b.entry[0]-1.15,z=b.entry[1]+.83;
        goal.x=b.x+b.scale*(x*Math.cos(b.yaw)+z*Math.sin(b.yaw))-origin.x;
        goal.z=b.z+b.scale*(z*Math.cos(b.yaw)-x*Math.sin(b.yaw))-origin.z;
      }
      journey={from:cat.position.clone(),goal,start:performance.now()};
    }
    if(stage.dataset.tour)tour();
    const changes=new MutationObserver(records=>{
      if(records.some(r=>r.attributeName==='data-tour'))tour();
      invalidate()
    });
    changes.observe(stage,{attributes:true,attributeFilter:['data-active','data-tour','class']});
    life.addEventListener('abort',()=>changes.disconnect());
    canvas.addEventListener('webglcontextlost',()=>{dispose();ctx.fallback()},{signal:life});
    let previous,last=0,projectionKey;
    function lod(){
      const small=quality!=='high'&&controls.pose.zoom<1.35;
      for(const o of world.children)if(o.isInstancedMesh&&o.name){
        if(o.name==='grass/tuft'||o.name.startsWith('flowers/'))o.count=small?Math.ceil(o.instanceMatrix.count*(quality==='low'?.36:.75)):o.instanceMatrix.count;
        o.castShadow=quality!=='low'&&!/^(grass|flowers)/.test(o.name);
      }
    }
    function project(){
      const key=[camera.zoom,...Object.values(controls.pose),stage.dataset.tour,stage.dataset.active,canvas.clientWidth,canvas.clientHeight,quality,controls.inspecting?.name].join();
      if(key===projectionKey)return;
      projectionKey=key;
      lod();clipForeground();
      const active=stage.dataset.tour||stage.dataset.active;
      if(active!==previous){
        if(buildings.has(previous))setBuildingHighlight(previous,buildings.get(previous),false);
        if(buildings.has(active))setBuildingHighlight(active,buildings.get(active),true);
        previous=active;
        const obj=buildings.get(active);highlight.visible=!!obj;
        if(obj){highlight.position.copy(obj.position);highlight.position.y=.104;highlight.scale.setScalar(active==='battlefield'?7.25:5.4)}
      }
      const w=canvas.clientWidth,h=canvas.clientHeight,placed=[];
      const widths=new Map([...byId].map(([id,b])=>[id,b.offsetWidth]));
      for(const id of [active,...buildings.keys()].filter((v,i,a)=>v&&a.indexOf(v)===i)){
        const obj=buildings.get(id),p=obj.getWorldPosition(V());
        p.y=obj.userData.height+.75;
        p.project(camera);
        const button=byId.get(id),x=(p.x+1)*w/2,y=(1-p.y)*h/2;
        const half=widths.get(id)/2;
        const hidden=id!==active&&id!==controls.inspecting?.name&&(!obj.visible||x<half||x>w-half||y<12||y>h-53||placed.some(([px,py,pw])=>Math.abs(y-py)<29&&Math.abs(x-px)<half+pw+4));
        button.style.visibility=hidden?'hidden':'visible';
        button.style.left=Math.min(w-half-2,Math.max(half+2,x))+'px';
        button.style.top=Math.min(h-65,Math.max(16,y))+'px';
        if(!hidden)placed.push([x,y,half])
      }
      ctx.reposition();
    }
    const show=ctx.festivalApi?festival({clock,controls,ctx,stage,tool,scene,camera,sun,rim,world,buildings,life,invalidate,quality:()=>quality}):null;
    function draw(t){
      clock.value=t;animate(t);
      if(journey){
        const k=ctx.motion()?Math.min(1,(performance.now()-journey.start)/460):1;
        cat.position.lerpVectors(journey.from,journey.goal,k*k*(3-2*k));
        cat.position.y=2.6*Math.sin(Math.PI*k);
        if(k===1){journey=null;renderer.shadowMap.needsUpdate=true}
      }
      if(scanner)scanner.rotation.y=t*.76;
      show?.();project();renderer.render(scene,camera);
    }
    function loop(t){
      if(disposed)return;
      frame=requestAnimationFrame(loop);
      if(document.hidden||!canvas.clientWidth||!canvas.clientHeight)return;
      const moving=controls.tick(t);
      if(!moving&&!dirty&&(!ctx.motion()||t-last<(quality==='low'?26:12)))return;
      last=t;dirty=false;
      if(ctx.motion())adaptResolution(t);
      if(quality==='high'&&t-(loop.lastShadow||0)>125){renderer.shadowMap.needsUpdate=true;loop.lastShadow=t}
      draw(ctx.motion()?t*.001:clock.value);
    }
    if(canvas.clientWidth)draw(0);
    frame=requestAnimationFrame(loop);
    return {dispose,focus,invalidate,controls,draw,renderer,buildings,config,canvas};
  }catch(err){dispose();throw err}
}
