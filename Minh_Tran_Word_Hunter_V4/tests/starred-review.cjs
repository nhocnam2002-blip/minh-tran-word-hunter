'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),vm=require('node:vm');
const create=require('../shared/starred-review.cjs');
const day=86400000,minute=60000,hash=s=>crypto.createHash('sha256').update(String(s)).digest(),digest=s=>hash(s).toString('hex');
function fixture(){
  const rows=new Map(),student={role:'student',sub:'alice'},other={role:'student',sub:'bob'},teacher={role:'teacher',sub:'teacher'};
  let now=1700000000000;
  const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
  const key1=digest('question1'),key2=digest('word1'),prefix=kind=>(kind==='question'?'star-':'vocab-')+digest(student.sub)+'-';
  rows.set(prefix('question')+key1,{key:key1,question:{prompt:'large',options:[{text:'big',correct:true}]}});
  rows.set(prefix('vocab')+key2,{key:key2,mode:'escape',term:'explore',meaning:'khám phá'});
  async function db(table,query='',method='GET',body,ignore=false){
    assert.equal(table,'wh_workspace');
    if(method==='POST'){if(ignore&&rows.has(body.id))return [];rows.set(body.id,structuredClone(body.data));return [body];}
    const p=new URLSearchParams(query);
    let list=[...rows.entries()].filter(([id,data])=>{
      for(const [k,v] of p){
        const value=k==='id'?id:k.startsWith('data->>')?data[k.slice(7)]:null;
        if(v.startsWith('eq.')&&String(value)!==v.slice(3))return false;
        if(v.startsWith('like.')&&!String(value).startsWith(v.slice(5,-1)))return false;
      }return true;
    }).sort(([a],[b])=>a.localeCompare(b));
    if(method==='PATCH'){for(const [id] of list)rows.set(id,structuredClone(body.data));return list.map(([id])=>({id,data:body.data}));}
    list=list.slice(Number(p.get('offset')||0),Number(p.get('offset')||0)+Number(p.get('limit')||200));
    return list.map(([id,data])=>Object.fromEntries((p.get('select')||'id,data').split(',').map(f=>{
      if(f==='id')return ['id',id];if(f==='data')return ['data',structuredClone(data)];
      const [alias,source]=f.split(':');return [alias,data[source.slice(7)]];
    })));
  }
  const auth={requireUser:async(event,roles)=>{if(!roles.includes(event.user.role))fail('Forbidden',403);return event.user;}};
  const run=create({db,auth,fail,hash,consumeBudget:async()=>{},clock:()=>now});
  return {rows,student,other,teacher,key1,key2,prefix,get now(){return now;},advance:ms=>{now+=ms;},run:(action,b={},user=student)=>run(action,b,{user})};
}
test('Decoding Lab practice keeps its own mode and the legacy question mode stays Word Hunter',async()=>{
  const f=fixture(),key=digest('lab');
  f.rows.set(f.prefix('question')+key,{key,mode:'decoder',question:{prompt:'historic',options:[]}});
  const {items}=await f.run('starredReviewList');
  assert.equal(items.find(x=>x.key===key).mode,'decoder');
  assert.equal(items.find(x=>x.key===f.key1).mode,'exam');
  assert.equal((await f.run('starredReviewRate',{kind:'question',key,rating:'good',version:0})).mode,'decoder');
});
test('existing stars appear due immediately, mode is preserved, and only owner sees cards',async()=>{
  const f=fixture(),list=await f.run('starredReviewList');
  assert.equal(list.items.length,2);
  assert.equal(list.items.find(x=>x.kind==='vocab').mode,'escape');
  assert.ok(list.items.every(x=>x.dueAt===0&&x.version===0));
  assert.equal((await f.run('starredReviewCard',{kind:'vocab',key:f.key2})).item.meaning,'khám phá');
  assert.equal((await f.run('starredReviewList',{},f.other)).items.length,0);
  await assert.rejects(f.run('starredReviewCard',{kind:'vocab',key:f.key2},f.other),{status:404});
  await assert.rejects(f.run('starredReviewList',{},f.teacher),{status:403});
});
test('ratings schedule by server clock, reject early and duplicate reviews, and advance or reset intervals',async()=>{
  const f=fixture(),body={kind:'question',key:f.key1},rate=(rating,version)=>f.run('starredReviewRate',{...body,rating,version});
  let r=await rate('good',0);assert.equal(r.dueAt,f.now+day);assert.equal(r.version,1);
  await assert.rejects(rate('good',0),{status:409});
  await assert.rejects(rate('easy',1),{status:409});
  f.advance(day);r=await rate('good',1);assert.equal(r.dueAt,f.now+3*day);
  f.advance(3*day);r=await rate('easy',2);assert.equal(r.dueAt,f.now+14*day);
  f.advance(14*day);r=await rate('again',3);assert.equal(r.level,0);assert.equal(r.dueAt,f.now+10*minute);
  f.advance(10*minute);r=await rate('hard',4);assert.equal(r.dueAt,f.now+day/2);
  assert.equal((await f.run('starredReviewList')).items.find(x=>x.key===f.key1).dueAt,r.dueAt);
  await assert.rejects(rate('invalid',5),{status:400});
});
test('concurrent writes are idempotent and removal hides schedule without deleting learning history',async()=>{
  const f=fixture(),b={kind:'vocab',key:f.key2,rating:'good',version:0};
  const attempts=await Promise.allSettled([f.run('starredReviewRate',b),f.run('starredReviewRate',b)]);
  assert.equal(attempts.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(attempts.find(x=>x.status==='rejected').reason.status,409);
  f.advance(day);
  const next=await Promise.allSettled([f.run('starredReviewRate',{...b,version:1}),f.run('starredReviewRate',{...b,version:1})]);
  assert.equal(next.filter(x=>x.status==='fulfilled').length,1);
  const saved=f.rows.get(f.prefix('vocab')+f.key2);
  f.rows.delete(f.prefix('vocab')+f.key2);
  assert.equal((await f.run('starredReviewList')).items.length,1);
  await assert.rejects(f.run('starredReviewRate',{...b,version:2}),{status:404});
  f.rows.set(f.prefix('vocab')+f.key2,saved);
  assert.equal((await f.run('starredReviewList')).items.find(x=>x.key===f.key2).version,2);
});
test('large bookmark libraries paginate safely',async()=>{
  const f=fixture();
  for(let i=0;i<401;i++){const key=digest('word'+i+'-extra');f.rows.set(f.prefix('vocab')+key,{key,mode:'scan',term:'word '+i});}
  assert.equal((await f.run('starredReviewList')).items.length,403);
});
test('review divider clamps drag/keyboard width, preserves DOM, and restores preferences',()=>{
  const source=fs.readFileSync(require.resolve('../public/reading.js'),'utf8');
  const fn=source.slice(source.indexOf('    function mountReviewDivider(){'),source.indexOf('    function renderReview(){'));
  const handlers={},values={},stored={},attrs={};
  let captured=null;
  const classes=new Set();
  const handle={addEventListener:(name,cb)=>handlers[name]=cb,setAttribute:(key,value)=>attrs[key]=value,focus(){},getBoundingClientRect:()=>({left:492,width:16}),setPointerCapture:id=>captured=id,hasPointerCapture:id=>captured===id,releasePointerCapture:()=>captured=null};
  const grid={querySelector:()=>handle,style:{setProperty:(k,v)=>values[k]=v},classList:{add:x=>classes.add(x),remove:x=>classes.delete(x)},getBoundingClientRect:()=>({left:0,width:1000})};
  const ctx=vm.createContext({root:{querySelector:()=>grid},localStorage:{getItem:k=>stored[k]??null,setItem:(k,v)=>stored[k]=v},getComputedStyle:()=>({columnGap:'4px'})});
  vm.runInContext(fn+'\nmountReviewDivider()',ctx);assert.equal(values['--review-left'],'50fr');
  const evt={isPrimary:true,button:0,pointerId:1,clientX:500,preventDefault(){}};
  handlers.pointerdown(evt);handlers.pointermove({...evt,clientX:999});assert.equal(values['--review-left'],'75fr');
  assert.ok(classes.has('read-review-dragging'));handlers.pointerup(evt);assert.equal(captured,null);
  assert.equal(stored['reasy-reading-review-split'],'75');
  handlers.keydown({key:'ArrowLeft',preventDefault(){}});assert.equal(attrs['aria-valuenow'],'70');
  vm.runInContext('mountReviewDivider()',ctx);assert.equal(values['--review-left'],'70fr');
  handlers.dblclick();assert.equal(values['--review-right'],'50fr');
});
