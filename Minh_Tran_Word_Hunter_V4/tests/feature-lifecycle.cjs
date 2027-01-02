'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {create,manifest}=require('../public/core/feature-loader.js');
const lifecycle=require('../public/core/feature-lifecycle.js');
const settled=()=>new Promise(resolve=>setImmediate(resolve));
const names=Object.values(manifest).flat().map(([src,key])=>({src,key}));
function loaderFixture(){
  const globals={},scripts=[];
  const document={
    createElement:()=>({remove(){this.removed=true;}}),
    head:{appendChild(script){scripts.push(script);}}
  };
  const loader=create({document,globals});
  function deliver(script,success=true,exported=true){
    if(!success){script.onerror();return;}
    if(exported){
      const {key}=names.find(asset=>asset.src===script.src);
      globals[key]={mount(){},unmount(){}};
    }
    script.onload();
  }
  return {globals,scripts,loader,deliver};
}

test('login entry defers feature files and each fixed manifest points to a shipped asset',()=>{
  const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
  assert.equal(names.length,20);
  assert.equal(new Set(names.map(a=>a.src)).size,20);
  const decoderGlobals=manifest.decoder.map(([,name])=>name);
  for(const name of ['WhConfusedLesson','WhWordEscape']){
    assert.ok(decoderGlobals.includes(name)&&decoderGlobals.indexOf(name)<decoderGlobals.indexOf('WhWordHub'));
  }
  for(const {src} of names){
    assert.match(src,/^\/[a-z-]+\.js\?v=[a-z0-9-]+$/);
    assert.ok(fs.existsSync(path.join(__dirname,'../public',src.split('?')[0])));
    assert.ok(!html.includes('<script src="'+src.split('?')[0]),'eager: '+src);
  }
  for(const file of ['reading-covers.js','board-delta.js','game-music.js','student-settings.js','celebrations.js']){
    assert.ok(html.includes('src="/'+file),file);
  }
});

test('Reading dependencies load in order; concurrent and repeated opens share the same files',async()=>{
  const f=loaderFixture();
  assert.equal(f.scripts.length,0);
  const first=f.loader.load('reading'),second=f.loader.load('reading');
  for (const [i,[src]] of manifest.reading.entries()){
    await settled();
    assert.equal(f.scripts.length,i+1);
    assert.equal(f.scripts[i].src,src);
    assert.equal(f.scripts[i].async,false);
    f.deliver(f.scripts[i]);
  }
  assert.equal(await first,f.globals.WhReading);
  assert.equal(await second,f.globals.WhReading);
  assert.equal(await f.loader.load('reading'),f.globals.WhReading);
  assert.equal(f.scripts.length,6);
  assert.deepEqual(manifest.reading.slice(-3).map(([,name])=>name),['WhReadingPlan','WhReadingFull','WhReading']);
  await assert.rejects(f.loader.load('constructor'),/Unknown feature/);
});

test('network and missing-export failures can retry without reloading successful dependencies',async()=>{
  const f=loaderFixture(),first=f.loader.load('scanning');
  const rejectFirst=assert.rejects(first,/Could not load/);
  await settled();f.deliver(f.scripts[0]);
  await settled();f.deliver(f.scripts[1],false);
  await rejectFirst;
  assert.equal(f.scripts[1].removed,true);
  const second=f.loader.load('scanning');
  const rejectSecond=assert.rejects(second,/Missing feature export/);
  await settled();assert.equal(f.scripts.length,3);
  f.deliver(f.scripts[2],true,false);await rejectSecond;
  assert.equal(f.scripts[2].removed,true);
  const third=f.loader.load('scanning');
  await settled();f.deliver(f.scripts[3]);assert.equal(await third,f.globals.WhScanningZone);
  assert.equal(f.scripts.filter(s=>s.src.includes('scanning-match')).length,1);
});

test('actual shipped lazy scripts evaluate and expose their lifecycle in browser order',async()=>{
  const globals={};
  const ctx=vm.createContext({window:globals,TextEncoder});
  const urls=[];
  const document={createElement:()=>({remove(){}}),head:{appendChild(script){
    urls.push(script.src);
    const source=fs.readFileSync(path.join(__dirname,'../public',script.src.split('?')[0]),'utf8');
    vm.runInContext(source,ctx,{filename:script.src});
    script.onload();
  }}};
  const loader=create({document,globals});
  for(const name of Object.keys(manifest)){
    const feature=await loader.load(name);
    assert.equal(typeof feature.mount,'function');
    assert.equal(typeof feature.unmount,'function');
  }
  assert.deepEqual(urls,names.map(a=>a.src));
});

function fixture(){
  const calls=[],reqs=[],errors=[];
  let generation=0;
  const authSession={snapshot:()=>({generation}),isCurrent:owner=>owner.generation===generation};
  const loader={load(name){return new Promise((resolve,reject)=>reqs.push({name,resolve,reject}));}};
  const ctl=lifecycle.create({loader,authSession,onError:error=>errors.push(error)});
  const feature=name=>({mount(root,options){calls.push(['mount',name,options,root]);},unmount(){calls.push(['unmount',name]);}});
  const root=()=>({innerHTML:'',isConnected:true,retry:null,querySelector(){return{addEventListener:(_,fn)=>{this.retry=fn;}};}});
  return {calls,reqs,errors,ctl,feature,root,changeAccount:()=>generation++};
}
test('rapid navigation and leaving during a pending download cannot mount stale routes',async()=>{
  const f=fixture(),a=f.root(),b=f.root();
  const one=f.ctl.enter('reading',a,{mode:'studio'}),two=f.ctl.enter('decision',b,{});
  assert.match(a.innerHTML,/aria-busy="true"/);
  f.reqs[1].resolve(f.feature('decision'));assert.equal(await two,true);
  f.reqs[0].resolve(f.feature('reading'));assert.equal(await one,false);
  assert.equal(f.calls[0][1],'decision');assert.equal(f.calls.length,1);
  const three=f.ctl.enter('scanning',a,{roomId:'r'});
  assert.deepEqual(f.calls[1],['unmount','decision']);
  f.ctl.leave();f.ctl.leave();
  f.reqs[2].resolve(f.feature('scanning'));assert.equal(await three,false);
  assert.equal(f.calls.length,2);
});

test('session change, detached roots and delayed cleanup are isolated',async()=>{
  const f=fixture(),a=f.root();
  const first=f.ctl.enter('reading',a,{});
  f.changeAccount();f.reqs[0].resolve(f.feature('reading'));assert.equal(await first,false);
  const second=f.ctl.enter('scanning',a,{});
  a.isConnected=false;f.reqs[1].resolve(f.feature('scanning'));assert.equal(await second,false);
  let requests=0;
  const third=f.ctl.enter('battlefield',f.root(),{api:async()=>++requests});
  f.reqs[2].resolve(f.feature('battlefield'));await third;
  const oldApi=f.calls[0][2].api;
  assert.equal(await oldApi('test'),1);
  f.changeAccount();await assert.rejects(oldApi('battleCancel'),{code:'SESSION_CHANGED'});
  f.ctl.leave();assert.equal(requests,1);
  assert.deepEqual(f.calls[1],['unmount','battlefield']);
});

test('failed entry retries the same route and mounted attempts cannot be refreshed accidentally',async()=>{
  const f=fixture(),root=f.root();
  const first=f.ctl.enter('reading',root,{mode:'escape',roomId:'room'});
  f.reqs[0].reject(Error('network'));assert.equal(await first,false);
  assert.match(root.innerHTML,/role="alert"/);
  assert.equal(typeof root.retry,'function');
  const retry=root.retry;retry();retry();assert.equal(f.reqs.length,2);
  f.reqs[1].resolve(f.feature('reading'));await settled();
  assert.equal(f.calls[0][2].roomId,'room');
  assert.equal(await f.ctl.refresh(),false);
  f.ctl.leave();retry();assert.equal(f.reqs.length,2);
  assert.deepEqual(f.calls[1],['unmount','reading']);
});

test('partially mounted modules are disposed and can retry after a setup exception',async()=>{
  const f=fixture(),root=f.root();
  const first=f.ctl.enter('decoder',root,{});
  let unmounted=0;
  f.reqs[0].resolve({mount(){throw Error('setup failed');},unmount(){unmounted++;}});
  assert.equal(await first,false);assert.equal(unmounted,1);
  const retry=f.ctl.refresh();f.reqs[1].resolve(f.feature('decoder'));assert.equal(await retry,true);
  f.ctl.leave();assert.equal(unmounted,1);
  assert.equal(f.errors.length,1);
});

test('leaving Critical Strike or Battlefield while joining cannot resurrect room polling',async()=>{
  for(const [file,key] of [['decision.js','WhDecision'],['battlefield.js','WhBattlefield']]){
    const intervals=[],routes=[],pending=[];
    const root={isConnected:true,innerHTML:'',addEventListener(){},querySelector:()=>null};
    const context=vm.createContext({window:{},document:{addEventListener(){},hidden:false},
      AbortController,URLSearchParams,location:{search:'',origin:'https://example.invalid'},
      history:{replaceState:(_,__,route)=>routes.push(route)},setInterval:(fn)=>{intervals.push(fn);return intervals.length;},
      clearInterval(){},clearTimeout(){},console});
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../public',file),'utf8'),context);
    const feature=context.window[key];
    feature.mount(root,{user:{role:'student'},roomId:'r',api:(...args)=>new Promise(resolve=>pending.push({args,resolve}))});
    assert.equal(pending.length,1,key);
    feature.unmount();
    root.isConnected=false;
    pending[0].resolve({room:{status:'waiting'}});
    await settled();
    assert.equal(intervals.length,0,key);
  }
});
