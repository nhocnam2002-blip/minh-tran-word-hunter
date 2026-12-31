/* Isolated Node tests for client mount/orchestration with mock DOM and mock auth.
   This suite is not a browser rendering test, and does not validate production security. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
class MockElement {
  constructor(tag){this.tagName=tag;this.children=[];this.attrs={};this.events={};this.dataset={};this.style={setProperty:(k,v)=>this.style[k]=v};this.className='';this.hidden=false;this.clientWidth=1440;this.clientHeight=811;this.offsetWidth=250;this.offsetHeight=110;this.classList={contains:c=>this.className.split(' ').includes(c),add:(c)=>{if(!this.className.split(' ').includes(c))this.className+=' '+c;},remove:c=>{this.className=this.className.split(' ').filter(x=>x!==c).join(' ')},toggle:(c,on)=>on?this.classList.add(c):this.classList.remove(c)};}
  replaceChildren(...children){this.children=[];this.append(...children)}
  focus(){}
  animate(keyframes,options){this.lastAnimation={keyframes,options};const animation={playState:'running',cancel(){this.playState='idle'},finish(){this.playState='finished';this.onfinish?.()}};this.animation=animation;return animation;}
  append(...children){for(const child of children){child.parent=this;this.children.push(child)}}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this)}
  addEventListener(n,fn){(this.events[n]??=[]).push(fn)}
  setAttribute(k,v){this.attrs[k]=String(v)}
  removeAttribute(k){delete this.attrs[k]}
  emit(n,e={}){for(const f of this.events[n]||[])f(e)}
}
const find=(root,cls)=>[...(root.className.split(' ').includes(cls)?[root]:[]),...root.children.flatMap(c=>find(c,cls))];
global.HTMLElement=MockElement;global.document={createElement:t=>new MockElement(t),activeElement:null};
global.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
global.ResizeObserver=class{observe(){}disconnect(){}};
global.location={origin:'https://reasy.example'};
const flush=()=>new Promise(r=>setTimeout(r,510));
(async()=>{
  const css=fs.readFileSync(path.resolve(__dirname,'../reasy-adventure/map.css.txt'),'utf8');
  // Fullscreen image and hotspots must share a stage without contain/letterbox margins.
  assert.match(css,/\.ra-fullscreen\s+\.ra-stage\s*\{width:100cqw;height:100cqh;aspect-ratio:auto/);
  assert.match(css,/\.ra-fullscreen\s+\.ra-map-image\s*\{object-fit:fill\}/);
  assert.match(css,/width:max\(100cqw,740px,calc\(100cqh \* 1670 \/ 900\)\);height:auto;aspect-ratio:1670 \/ 900/);
  assert.doesNotMatch(css,/width:min\(100cqw,calc\(100cqh \* 1670 \/ 900\)\)/);
  const source=fs.readFileSync(path.resolve(__dirname,'../reasy-adventure/map.js.txt'),'utf8');
  const {mountAdventureMap,ADVENTURE_AREA_IDS}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
  assert.equal(new Set(ADVENTURE_AREA_IDS).size,11);
  const target=new MockElement('div');const actions=[];let role='student',flag=true;
  const opts={authorize:async()=>({allowed:flag,role}),navigate:async id=>actions.push(id),onExit:()=>actions.push('classic'),mapUrl:'https://reasy.example/map.webp',isAvailable:id=>id!=='escape-room'};
  for(const r of ['student','teacher','guest']){role=r;await assert.rejects(mountAdventureMap(target,opts),/unavailable/);assert.equal(target.children.length,0);}
  role='admin';flag=false;await assert.rejects(mountAdventureMap(target,opts));flag=true;
  await assert.rejects(mountAdventureMap(target,{...opts,mapUrl:'https://external.example/map.webp'}),/same-origin/);
  const handle=await mountAdventureMap(target,opts);
  const buttons=find(target,'ra-building');assert.equal(buttons.length,11);
  assert.equal(find(target,'ra-map-image').length,1);
  assert.equal(find(target,'ra-map-image')[0].width,3340);
  assert.equal(find(target,'ra-map-image')[0].height,1800);
  assert.equal(find(target,'ra-markers').length,0);assert.equal(find(target,'ra-area-marker').length,0);assert.equal(find(target,'ra-scenery').length,0);assert.equal(find(target,'ra-building-art').length,0);
  for(const button of buttons){button.emit('pointerenter',{pointerType:'mouse'});await flush();assert.equal(find(target,'ra-active').length,1);assert.equal(find(target,'ra-click-glow').length,0);assert.ok(button.attrs['aria-label'].startsWith(find(target,'ra-tooltip-title')[0].textContent));assert.equal(find(target,'ra-tooltip')[0].hidden,false);button.emit('pointerleave',{pointerType:'mouse'});assert.equal(find(target,'ra-tooltip')[0].hidden,true);}
  const area=id=>buttons.find(b=>b.dataset.area===id);
  handle.updateProgress({completed:['hunting-area'],recommended:'scanning-zone'});
  assert.match(area('hunting-area').attrs['aria-label'],/Challenge completed/);
  assert.match(area('scanning-zone').attrs['aria-label'],/Recommended next/);
  assert.equal(area('escape-room').attrs['aria-disabled'],'true');
  area('decoding-lab').emit('click',{detail:1,pointerType:'mouse'});assert.equal(find(target,'ra-click-glow').length,1);await flush();assert.equal(actions.at(-1),'decoding-lab');assert.equal(find(target,'ra-click-glow').length,0);
  area('escape-room').emit('click',{detail:1,pointerType:'mouse'});await flush();assert(!actions.includes('escape-room'));
  area('hunting-area').emit('pointerdown',{pointerType:'touch'});area('hunting-area').emit('click',{detail:1,pointerType:'touch'});await flush();assert(!actions.includes('hunting-area'));
  area('hunting-area').emit('click',{detail:1,pointerType:'touch'});await flush();assert(actions.includes('hunting-area'));
  handle.setMotion(false);assert.equal(find(target,'ra-motion-off').length,1);
  area('archive').emit('click',{detail:1,pointerType:'mouse'});assert.equal(find(target,'ra-click-glow').length,0);await flush();assert.equal(actions.at(-1),'archive');
  role='teacher';area('home').emit('click',{detail:0});await flush();assert.equal(target.children.length,0);assert.equal(actions.at(-1),'classic');
  // Granted students see language-specific labels and the entire bilingual guide.
  role='student';const localOptions={...opts,authorize:async()=>({allowed:true,role,granted:true}),language:'vi',fullscreen:true,autoGuide:true,onGuideSeen:()=>actions.push('guide-seen')};
  await mountAdventureMap(target,localOptions);
  assert.equal(find(target,'ra-fullscreen').length,1);
  assert.equal(find(target,'ra-local-label').length,11);
  assert.match(find(target,'ra-guide-title')[0].textContent,/Chào mừng/);
  const tourCat=find(target,'ra-tour-cat')[0];const patch=find(target,'ra-cat-home-patch')[0];
  assert.equal(tourCat.hidden,false);assert.equal(patch.hidden,false);assert.equal(tourCat.dataset.stop,'0');
  const stops=['library','hunting-area','scanning-zone','decoding-lab','critical-strike','training-ground','escape-room','battlefield','archive','mastery-hub'];
  for(let i=0;i<11;i++){
    const prev=tourCat.style.left+','+tourCat.style.top;
    find(target,'ra-guide-actions')[0].children.at(-1).emit('click');
    assert.equal(tourCat.dataset.stop,String(i+1));
    assert.notEqual(tourCat.style.left+','+tourCat.style.top,prev);
    assert(tourCat.lastAnimation.keyframes.length>=2);
    assert.equal(tourCat.lastAnimation.keyframes.at(-1).left,tourCat.style.left);
    assert.equal(tourCat.lastAnimation.keyframes.at(-1).top,tourCat.style.top);
    assert.equal(tourCat.lastAnimation.keyframes.at(-1).offset,1);
    assert(tourCat.lastAnimation.options.duration>=540);
    tourCat.animation.finish();
    assert.equal(find(target,'ra-stage')[0].dataset.tour,stops[i]);
  }
  assert.match(find(target,'ra-guide-title')[0].textContent,/Lời nhắn/);
  find(target,'ra-guide-actions')[0].children.at(-1).emit('click');
  assert.equal(find(target,'ra-guide-card').length,0);assert.equal(tourCat.hidden,true);assert.equal(patch.hidden,true);
  assert.equal(actions.at(-1),'guide-seen');
  const cat=find(target,'ra-cat-guide')[0];cat.emit('click');
  assert.match(find(target,'ra-guide-title')[0].textContent,/Chào mừng/);
  find(target,'ra-guide-top')[0].children.at(-1).emit('click');
  const scanning=find(target,'ra-building').find(b=>b.dataset.area==='scanning-zone');
  scanning.emit('pointerenter',{pointerType:'mouse'});await flush();
  assert.equal(find(target,'ra-tooltip-title')[0].textContent,'Quét thông tin');
  assert.match(find(target,'ra-tooltip-copy')[0].textContent,/Luyện skimming/);
  find(target,'ra-exit')[0].emit('click');await flush();
  role='admin';const en=await mountAdventureMap(target,{...opts,autoGuide:true,language:'en'});
  assert.match(find(target,'ra-guide-title')[0].textContent,/Welcome to Reasy Island/);
  find(target,'ra-guide-actions')[0].children.at(-1).emit('click');
  assert.match(find(target,'ra-guide-title')[0].textContent,/Build Your Foundation/);
  const enCat=find(target,'ra-tour-cat')[0];enCat.animation.finish();
  find(target,'ra-guide-actions')[0].children[0].emit('click');assert.equal(enCat.dataset.stop,'0');assert(enCat.lastAnimation.keyframes.length>2);
  en.setMotion(false);const before=enCat.lastAnimation;find(target,'ra-guide-actions')[0].children.at(-1).emit('click');assert.equal(enCat.dataset.stop,'1');assert.equal(enCat.lastAnimation,before);en.dispose();
  role='admin';const ac=new AbortController();await mountAdventureMap(target,{...opts,signal:ac.signal});ac.abort();assert.equal(target.children.length,0);
  // Simulate a deliberately slow WebGL load. Neither the image nor the
  // old hotspots may be visible or interactive during that wait.
  global.WebGLRenderingContext=function(){};
  const fakeModule='data:text/javascript;base64,'+Buffer.from(
    'export const createWorld=ctx=>globalThis.__reasyTestWorld(ctx);').toString('base64');
  const pendingSource=source.replace(/'\/reasy-world\/world\.js(?:\?[^']*)?'/,JSON.stringify(fakeModule));
  const {mountAdventureMap:mount3D}=await import('data:text/javascript;base64,'+Buffer.from(pendingSource).toString('base64'));
  let finish,worldContext,disposedWorld=0;
  global.__reasyTestWorld=ctx=>{worldContext=ctx;return new Promise(resolve=>{finish=resolve;});};
  const until=async predicate=>{for(let i=0;i<100&&!predicate();i++)await new Promise(r=>setTimeout(r,5));assert.ok(predicate());};
  const scene=mount3D(target,{...localOptions,autoGuide:false});
  await until(()=>finish);
  assert.equal(find(target,'rw-pending').length,1);
  assert.equal(find(target,'ra-stage-frame')[0].inert,true);
  assert.equal(find(target,'ra-map-image')[0].src,undefined);
  assert.equal(find(target,'rw-loading').length,1);
  worldContext.root.classList.add('rw-on');
  finish({dispose(){disposedWorld++},invalidate(){}});
  const mounted=await scene;
  assert.equal(find(target,'rw-on').length,1);
  assert.equal(find(target,'rw-pending').length,0);
  assert.equal(find(target,'ra-stage-frame')[0].inert,false);
  assert.equal(find(target,'ra-map-image')[0].src,undefined);
  mounted.dispose();assert.equal(disposedWorld,1);

  const media={matches:true,addEventListener(_,fn){this.changed=fn},removeEventListener(){}};
  global.matchMedia=()=>media;
  global.__reasyTestWorld=async ctx=>{worldContext=ctx;return {dispose(){},invalidate(){}};};
  const reduced=await mount3D(target,{...localOptions,language:'en',autoGuide:false});
  const resume=find(target,'ra-control').find(b=>b.textContent==='Resume effects');
  assert.equal(worldContext.motion(),false);
  assert.equal(resume.disabled,false,'3D viewers can resume with system reduced motion');
  resume.emit('click');
  assert.equal(worldContext.motion(),true);
  assert.equal(resume.textContent,'Pause effects');
  resume.emit('click');
  assert.equal(worldContext.motion(),false);
  resume.emit('click');
  media.matches=false;media.changed();
  media.matches=true;media.changed();
  assert.equal(worldContext.motion(),false,'respect a new system preference');
  resume.emit('click');
  worldContext.fallback();
  assert.equal(worldContext.motion(),false,'3D opt-in cannot carry into 2D');
  assert.equal(resume.disabled,true);
  reduced.dispose();
  media.matches=false;

  global.__reasyTestWorld=async()=>{throw Error('simulated WebGL failure');};
  const originalWarn=console.warn;console.warn=()=>{};
  try{
    const fallback=await mount3D(target,{...localOptions,autoGuide:false});
    assert.equal(find(target,'rw-pending').length,0);
    assert.equal(find(target,'ra-map-image')[0].src,'https://reasy.example/map.webp');
    assert.match(find(target,'ra-preview-label')[0].textContent,/2D/);
    fallback.dispose();
  }finally{console.warn=originalWarn;}

  finish=null;
  global.__reasyTestWorld=()=>new Promise(resolve=>{finish=resolve;});
  const abort=new AbortController();
  const cancelled=mount3D(target,{...localOptions,signal:abort.signal,autoGuide:true});
  await until(()=>finish);
  abort.abort();finish(undefined);await cancelled;
  assert.equal(target.children.length,0);
  delete global.WebGLRenderingContext;delete global.__reasyTestWorld;
  console.log('PASS: one 3340×1800 static map, no building effects or floating markers, click-only glow and guide path animation, 11 landmark descriptors, denied non-admin/disabled flag, same-origin asset, hover state, touch state, navigation callbacks, unavailable area, motion toggle, role loss, bilingual map, 12-step cat tutorial and abort cleanup (mock DOM).');
})().catch(e=>{console.error(e);process.exitCode=1});


