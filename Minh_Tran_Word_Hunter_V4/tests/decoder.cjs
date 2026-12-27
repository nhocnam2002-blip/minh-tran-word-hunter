'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const R=require('../shared/decoder-rules.cjs'),create=require('../shared/decoding-lab.cjs');
const fs=require('node:fs'),localBankPath=require('node:path').resolve(__dirname,'../shared/decoder-content.json'),bank=fs.existsSync(localBankPath)?JSON.parse(fs.readFileSync(localBankPath,'utf8')):null;
const fail=(m,status=400)=>{throw Object.assign(Error(m),{status});};
const text='A The city library, which opened last year, serves local families. It offers free workshops.\n\nB Students can borrow books.';
const seg=R.segment(text),s=seg.sentences[0],answer=R.findSpan(text,'The city library, which opened last year,',s),verb=R.findSpan(text,'serves',s);
const task={id:'test-subject',skill:'subject',type:'span',prompt:'Select subject',range:{start:s.start,end:s.end},source:{testId:'cam-test',passageRef:seg.ref,sentenceId:s.id},accepted:[answer],hintRange:answer,hints:['Find the verb','Look here'],feedback:'The subject comes before the main verb.'};
const translate={...task,id:'test-translate',skill:'translation',type:'translate',reference:'Thư viện phục vụ gia đình địa phương.',accepted:undefined,hintRange:undefined};
const fake={passages:{'cam-test':{status:'published',revision:'v1',passageRef:seg.ref,annotations:[{...s,range:task.range,backbone:[{role:'S',...answer},{role:'V',...verb}],tasks:[task,translate]}],discourse:[]}},lessons:[],patterns:[]};
function fixture(enabled=true,adminOnly=false){
 const student={role:'student',sub:crypto.randomUUID()},other={role:'student',sub:crypto.randomUUID()},teacher={role:'teacher',sub:crypto.randomUUID()};
 const rows=new Map([['reading-test-cam-test',{published:true,title:'Orange test',source:'Orange',passageRef:seg.ref}],['reading-passage-'+seg.ref,{text}]]);
 const auth={requireUser:async(e,roles)=>{if(!e.user)fail('Sign in',401);if(!roles.includes(e.user.role))fail('Forbidden',403);return e.user;}};
 const db=async(table,query='',method='GET',body,ignore=false)=>{
  assert.equal(table,'wh_workspace');const p=new URLSearchParams(query);
  if(method==='POST'){if(!ignore||!rows.has(body.id))rows.set(body.id,structuredClone(body.data));return [{id:body.id}];}
  const field=(row,key)=>key.split(/->>?/).reduce((v,k)=>v?.[k],row);
  const match=(row,k,v)=>v.startsWith('eq.')?String(field(row,k))===v.slice(3):v.startsWith('like.')?field(row,k)?.startsWith(v.slice(5).replace(/\*$/,'')):v==='is.null'?field(row,k)==null:true;
  let selected=[...rows].map(([id,data])=>({id,data})).filter(r=>[...p].every(([k,v])=>match(r,k,v)));
  if(method==='PATCH'){for(const r of selected)rows.set(r.id,structuredClone(body.data));return selected;}
  if(method==='DELETE'){selected.forEach(r=>rows.delete(r.id));return [];}
  const fields=p.get('select')?.split(',');if(fields)selected=selected.map(r=>Object.fromEntries(fields.map(f=>{const [alias,k]=f.split(':');return [alias,field(r,k||alias)];})));
  return structuredClone(selected.slice(Number(p.get('offset')||0),Number(p.get('offset')||0)+Number(p.get('limit')||1000)));
 };
 const service=create({db,auth,fail,enabled,adminOnly,content:fake});
 const run=(a,b={},u=student,ctx)=>service.run(a,b,{user:u},ctx);
 const mutate=(a,v,answer,u)=>run('decoder'+a,{id:v.id,revision:v.revision,taskId:v.task.id,answer},u);
 return {run,mutate,rows,student,other,teacher,service};
}
test('real pilot covers both collections, exact span metadata and private answer keys',{skip:!bank},()=>{
 assert.equal(Object.keys(bank.passages).length,5);assert.ok(Object.keys(bank.passages).some(x=>x.startsWith('vol')));
 assert.equal(Object.values(bank.passages).reduce((n,p)=>n+p.annotations.length,0),164);
 for(const p of Object.values(bank.passages)){assert.match(p.passageRef,/^[a-f0-9]{64}$/);for(const a of p.annotations){for(const t of a.tasks){assert.equal(t.source.passageRef,p.passageRef);assert.ok(!Object.hasOwn(R.publicTask(t),'accepted'));assert.ok(!Object.hasOwn(R.publicTask(t),'reference'));if(t.accepted)for(const x of t.accepted)assert.ok(R.contained(x,t.range));}}}
 assert.equal(bank.lessons.length,6);assert.equal(bank.patterns.length,12);
});
test('UTF16 segmentation, strict range marking and punctuation tolerance',()=>{
 assert.equal(seg.paragraphs.length,2);assert.ok(text.slice(s.start,s.end).startsWith('The city'));assert.equal(R.grade(task,answer,text).correct,true);assert.equal(R.grade(task,verb,text).correct,false);assert.equal(R.grade(task,{start:-1,end:5},text).correct,false);
});
test('catalog/analysis and attempts require a valid account, publish and matching hash',async()=>{
 const f=fixture();
 await assert.rejects(f.run('decoderCatalog',{},null),{status:401});
 assert.equal((await f.run('decoderCatalog')).items[0].status,'ready');
 const p=await f.run('decoderPassage',{id:'cam-test'});assert.ok(!JSON.stringify(p).includes('accepted'));
 const a=await f.run('decoderStart',{id:'cam-test'});assert.ok(!JSON.stringify(a.task).includes('accepted'));
 await assert.rejects(f.run('decoderAttempt',{id:a.id},f.other),{status:404});
 f.rows.get('reading-test-cam-test').published=false;
 await assert.rejects(f.run('decoderAttempt',{id:a.id}),{status:404});
});
test('hint, retry, exact selection and translation keep first-attempt accuracy immutable',async()=>{
 const f=fixture();let a=await f.run('decoderStart',{id:'cam-test'});
 const old=a;
 a=await f.mutate('Submit',a,verb);assert.equal(a.progress.correct,0);assert.equal(a.progress.done,1);assert.equal(a.feedback.correct,false);
 const duplicate=await f.mutate('Submit',old,answer);assert.equal(duplicate.progress.done,1);
 a=await f.mutate('Retry',a);assert.equal(a.hintStage,2);
 a=await f.mutate('Submit',a,answer);assert.equal(a.feedback.correct,true);assert.equal(a.progress.correct,0);
 a=await f.mutate('Next',a);assert.equal(a.task.type,'translate');
 a=await f.mutate('Submit',a,'Bản dịch thử');assert.equal(a.feedback.selfCheck,true);assert.equal(a.progress.selfChecked,1);
 a=await f.mutate('Next',a);assert.equal(a.completed,true);assert.equal(a.progress.done,2);
});
test('prior exposure and hints never inflate independent score',async()=>{
 const f=fixture();await f.run('decoderAnalysis',{id:'cam-test',target:s.id});
 let a=await f.run('decoderStart',{id:'cam-test'});a=await f.mutate('Submit',a,answer);
 assert.equal(a.feedback.priorExposure,true);assert.equal(a.progress.unassisted,0);
 let b=await f.run('decoderStart',{id:'cam-test'},f.other);b=await f.mutate('Hint',b,undefined,f.other);assert.equal(b.hint.range,null);b=await f.mutate('Submit',b,answer,f.other);assert.equal(b.progress.assisted,1);assert.equal(b.progress.unassisted,0);
});
test('feature flag, assignment mismatch and stale content fail closed',async()=>{
 await assert.rejects(fixture(false).run('decoderCatalog'),{status:503});
 const f=fixture();await assert.rejects(f.run('decoderStart',{id:'cam-test'},f.student,{id:crypto.randomUUID(),revision:'old'}),{status:409});
 const context={id:crypto.randomUUID(),revision:'v1',assignmentId:crypto.randomUUID()};
 const a=await f.run('decoderStart',{id:'cam-test'},f.student,context);assert.equal(a.id,context.id);assert.equal(a.assignmentId,context.assignmentId);
 f.rows.get('reading-test-cam-test').passage='New version';
 await assert.rejects(f.run('decoderStart',{id:'cam-test'}),{status:409});
});

test('admin-only rollout permits only admin and the demo student',async()=>{
 const f=fixture(true,true);
 await assert.rejects(f.run('decoderCatalog'),{status:403});
 await assert.rejects(f.run('decoderCatalog',{},f.teacher),{status:403});
 const admin=await f.run('decoderCatalog',{},{role:'admin',sub:crypto.randomUUID()});
 const demo=await f.run('decoderCatalog',{},{...f.student,demoStudent:true});
 assert.equal(admin.items.length,1);
 assert.equal(demo.items.length,1);
 await assert.rejects(f.run('decoderTeacherProgress',{},{...f.student,demoStudent:true}),{status:403});
});
